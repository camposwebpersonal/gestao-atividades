#!/usr/bin/env bash
# Fecha com senha os sites de treino (pastas abaixo) na hora de publicar no GitHub Pages.
# Roda só no fluxo "Publicar site", na cópia que vai para o ar: o repositório não muda.
# A senha vem do segredo SENHA_SITES_TREINO (Settings → Secrets and variables → Actions).
# Sem o segredo, as páginas dessas pastas saem como "Acesso fechado" (nunca abertas).
set -euo pipefail

PASTAS=(sys88 system system2 testsys testsys2 tricard investimento-dashboard)
# Sal fixo (não é segredo): mantém o "Lembrar neste aparelho" válido entre publicações.
SAL="7c3e1a9b5d2f48e6a0b4c8d1e9f3a7b2"

existentes=()
for p in "${PASTAS[@]}"; do [ -d "$p" ] && existentes+=("$p"); done
[ ${#existentes[@]} -eq 0 ] && { echo "Nenhuma pasta de treino encontrada."; exit 0; }

if [ -z "${SENHA_SITES_TREINO:-}" ]; then
  echo "::warning::Segredo SENHA_SITES_TREINO não cadastrado: os sites de treino foram publicados como 'Acesso fechado'."
  pagina='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acesso fechado</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;color:#f8fafc;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px}h1{font-size:26px;margin:0 0 8px;color:#ffffff}p{margin:0;color:#e2e8f0}</style></head><body><main><h1>🔒 Área de treino fechada</h1><p>Este site só abre com senha.</p></main></body></html>'
  while IFS= read -r -d '' f; do printf '%s\n' "$pagina" > "$f"; done \
    < <(find "${existentes[@]}" -type f \( -name '*.html' -o -name '*.htm' \) -print0)
  exit 0
fi

export STATICRYPT_PASSWORD="$SENHA_SITES_TREINO"
npx --yes staticrypt@3 "${existentes[@]}" -r -d . -c false --short -s "$SAL" --remember 30 \
  --template-title "Área de treino" \
  --template-instructions "Este site é de treino e só abre com senha." \
  --template-placeholder "Senha" \
  --template-button "ENTRAR" \
  --template-remember "Lembrar neste aparelho por 30 dias" \
  --template-error "Senha errada. Tente de novo." \
  --template-toggle-show "Mostrar senha" \
  --template-toggle-hide "Esconder senha" \
  --template-color-primary "#1d4ed8" \
  --template-color-secondary "#0f172a"
echo "Sites de treino fechados com senha: ${existentes[*]}"
