# Cópia de segurança semanal (Dropbox)

O plano grátis do Supabase não guarda backup do banco. Por isso o GitHub faz, toda semana,
uma cópia completa do site e guarda no Dropbox. Roda sozinho, sem gastar nada.

- **Fluxo:** `.github/workflows/backup-dropbox.yml` ("Backup semanal no Dropbox").
- **Quando:** domingo às 03:00 (horário de Recife). Também dá para rodar na hora em
  GitHub → Actions → "Backup semanal no Dropbox" → **Run workflow**.
- **Onde fica:** Dropbox → `Aplicativos/<nome do app>/AAAA-MM-DD/` (em inglês, `Apps/`).
- **Quantas cópias:** as 8 mais novas (2 meses). As mais velhas vão para "Arquivos excluídos"
  do Dropbox, onde ainda ficam 30 dias.
- **Conferência automática:** depois de enviar, o GitHub baixa o banco de volta do Dropbox,
  restaura num Supabase de teste (descartável) e confere se cada tabela voltou com todas as
  linhas. Se algo falhar, aparece ❌ em Actions e o GitHub avisa por e-mail.

## O que tem em cada pasta

| Arquivo | Conteúdo |
|---|---|
| `banco.tar.gz` | `roles.sql` (papéis), `schema.sql` (tabelas, funções, regras de acesso), `data.sql` (todos os dados, inclusive os logins de `auth.users`) e `contagens.tsv` (linhas por tabela) |
| `arquivos.tar.gz` | Fotos e anexos do Storage: buckets públicos (`gestao-imagens`, `notice-assets`) e privados (`anexos`, `contas-comprovantes`) |
| `codigo.zip` | O código do site (este repositório) no dia da cópia, inclusive as Edge Functions |
| `LEIA-ME.md` | Este guia |
| `SHA256SUMS.txt` | Impressões digitais dos arquivos, para conferir que não se corromperam |

**Anexos privados:** os buckets privados não têm endereço público. O fluxo grava no banco o hash de
uma senha aleatória de uso único (tabela `backup_tokens`, migração `20261214071800_backup_tokens.sql`) e
chama a Edge Function `backup-arquivos` com ela; a função confere a senha, apaga e devolve links
assinados de 30 minutos. Nenhuma chave extra. A função precisa estar publicada com
`verify_jwt` desligado (ela faz a própria conferência):
`supabase functions deploy backup-arquivos --no-verify-jwt`.

**Não entram** (anote em lugar seguro): os segredos das Edge Functions (token do Telegram,
WhatsApp etc.), as configurações de login do Supabase (e-mail SMTP, URLs de retorno) e as chaves
do projeto. Num projeto novo do Supabase as chaves mudam e o site precisa apontar para elas.

## Segredos que o fluxo usa

Ficam em GitHub → Settings → Secrets and variables → **Actions** (nunca no código):

| Segredo | De onde vem |
|---|---|
| `SUPABASE_DB_URL` | Supabase → **Connect** → *Session pooler* → URI, com a senha do banco no lugar de `[YOUR-PASSWORD]` |
| `DROPBOX_APP_KEY` | Dropbox App Console → seu app → Settings → *App key* |
| `DROPBOX_APP_SECRET` | Mesma tela → *App secret* |
| `DROPBOX_REFRESH_TOKEN` | Gerado uma vez (passo abaixo); não expira |

### Criar o app do Dropbox (uma vez)

1. Abra <https://www.dropbox.com/developers/apps/create>, escolha **Scoped access** e
   **App folder**, dê um nome (ex.: `Backup Gestao Sertania`) e crie.
2. Na aba **Permissions**, marque `files.metadata.read`, `files.content.write` e
   `files.content.read` e clique em **Submit**.
3. Na aba **Settings**, copie o *App key* e o *App secret*.
4. Abra, trocando `APP_KEY`:
   `https://www.dropbox.com/oauth2/authorize?client_id=APP_KEY&token_access_type=offline&response_type=code`
   e clique em **Permitir**. Copie o código que aparece (vale poucos minutos).
5. No terminal, trocando os três valores:

   ```bash
   curl -s https://api.dropboxapi.com/oauth2/token -d code=CODIGO -d grant_type=authorization_code -u APP_KEY:APP_SECRET
   ```

   O `refresh_token` da resposta é o segredo `DROPBOX_REFRESH_TOKEN`.

## Como restaurar

O jeito mais simples: peça ao Claude "restaure o backup de AAAA-MM-DD". Para fazer à mão:

1. Baixe a pasta do dia no Dropbox e extraia: `tar -xzf banco.tar.gz && tar -xzf arquivos.tar.gz`.
2. **Banco.** Restaure num projeto **vazio** do Supabase (novo, ou um que foi zerado). Restaurar por
   cima de um banco com dados duplica ou conflita. Pegue a URI do projeto de destino em
   **Connect → Session pooler** e rode (precisa do `psql`):

   ```bash
   psql "URI_DO_DESTINO" --single-transaction -v ON_ERROR_STOP=1 \
     -f banco/roles.sql -f banco/schema.sql \
     -c 'SET session_replication_role = replica' \
     -f banco/data.sql
   ```

   Se der erro de tabela interna do Supabase que não existe no destino (versões diferentes),
   rode sem `--single-transaction` e sem `ON_ERROR_STOP` e confira as contagens com
   `banco/contagens.tsv`. Para testar sem tocar em nada, há o script
   `tools/backup/conferir-restauracao.sh banco`, que restaura num Supabase local (Docker).
3. **Fotos e anexos.** Crie os buckets com o mesmo nome e o mesmo tipo (`gestao-imagens` e
   `notice-assets` públicos; `anexos` e `contas-comprovantes` privados) e envie o conteúdo de
   `arquivos/<bucket>/` para cada bucket (painel do Supabase → Storage, ou
   `supabase storage cp -r arquivos/gestao-imagens ss:///gestao-imagens --remote=REF_DO_PROJETO`).
4. **Código.** O site continua no GitHub; `codigo.zip` é a cópia de reserva. Republique as Edge
   Functions (`supabase functions deploy`) e recoloque os segredos delas.
5. Se o projeto do Supabase for novo, atualize no site o endereço e a chave pública do projeto.

## Manutenção

- Scripts em `tools/backup/`: `dropbox.py` (enviar, baixar, listar, limpar), `contagens.py`,
  `baixar_arquivos.py`, `conferir-restauracao.sh`.
- Trocou a senha do banco? Atualize o segredo `SUPABASE_DB_URL`.
- O repositório é público: o fluxo não imprime dados, nomes de arquivos nem segredos no log.
