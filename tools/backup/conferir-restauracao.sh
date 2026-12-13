#!/usr/bin/env bash
# Restaura um backup num Supabase LOCAL (descartável) e confere a contagem de linhas de cada tabela.
#   uso: conferir-restauracao.sh <pasta com roles.sql, schema.sql, data.sql e contagens.tsv>
# Nunca toca no banco de produção. Precisa de Docker e do Supabase CLI.
# Imprime só nomes de tabelas e números (o log do GitHub é público).
set -euo pipefail
B=$(cd "$1" && pwd)
for f in roles.sql schema.sql data.sql contagens.tsv; do test -s "$B/$f" || { echo "::error::Falta $f no backup"; exit 1; }; done

W=$(mktemp -d)
cd "$W"
supabase init > /dev/null 2>&1 || supabase init
trap 'cd "$W" && supabase stop --no-backup > /dev/null 2>&1 || true' EXIT
# Só o banco, o login (gotrue) e o Storage: é o que cria os esquemas auth e storage.
supabase start -x realtime,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor > /dev/null
DB="postgresql://postgres:postgres@127.0.0.1:54322/postgres"

echo "Restaurando papéis, estrutura e dados no Supabase local..."
set +e
psql "$DB" -q -v ON_ERROR_STOP=0 \
  -f "$B/roles.sql" \
  -f "$B/schema.sql" \
  -c 'SET session_replication_role = replica' \
  -f "$B/data.sql" > /dev/null 2> erros.txt
set -e
nerros=$(grep -c 'ERROR:' erros.txt || true)
echo "avisos de erro durante a restauração: $nerros"
if [ "$nerros" != "0" ]; then
  echo "::group::Tipos de erro (sem dados)"
  grep 'ERROR:' erros.txt | sed -E 's/^psql:[^ ]* //; s/: ".*$/: "…"/; s/\(.*\)=\(.*\)/(…)=(…)/' | cut -c1-140 | sort | uniq -c | sort -rn | head -25
  echo "::endgroup::"
fi

echo
printf '%-55s %10s %10s\n' "tabela" "no backup" "restaurado"
falhas=0; avisos=0
while IFS=$'\t' read -r tabela esperado; do
  esq=${tabela%%.*}; nome=${tabela#*.}
  obtido=$(psql "$DB" -At -c "select count(*) from \"${esq//\"/\"\"}\".\"${nome//\"/\"\"}\"" 2>/dev/null || echo "erro")
  marca="ok"
  if [ "$obtido" != "$esperado" ]; then
    case "$tabela" in
      public.*|auth.users|storage.objects) marca="FALHOU"; falhas=$((falhas+1));;
      *) marca="aviso"; avisos=$((avisos+1));;
    esac
  fi
  printf '%-55s %10s %10s  %s\n' "$tabela" "$esperado" "$obtido" "$marca"
done < "$B/contagens.tsv"

echo
if [ "$falhas" -gt 0 ]; then
  echo "::error::$falhas tabela(s) importantes não voltaram com todas as linhas."
  exit 1
fi
if [ "$avisos" -gt 0 ]; then
  echo "::warning::$avisos tabela(s) internas do Supabase não bateram (normal quando a versão local é diferente)."
fi
echo "Restauração conferida: todas as tabelas do site, os logins e a lista de arquivos voltaram completos."
