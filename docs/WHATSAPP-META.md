# Avisos: Telegram (em uso) e API oficial do WhatsApp (Meta)

A função `whatsapp-notify` escolhe o serviço pela variável `WHATSAPP_PROVIDER`:

- `callmebot` (padrão): serviço grátis, só para uso pessoal; desde 13/11/2026 responde
  "You have 0 messages left … Message not sent" e não entrega mais. Agora isso fica como **erro** no histórico.
- `telegram`: bot grátis do Telegram. É o escolhido (12/12/2026). Basta criar o segredo `TELEGRAM_BOT_TOKEN`
  (sem `WHATSAPP_PROVIDER`, o Telegram liga sozinho quando o token existe). A função configura o webhook ao abrir o
  painel 🔔 Avisos; cada destinatário recebe um link `t.me/<bot>?start=<telegram_code>`, toca em Iniciar e o
  `telegram_chat_id` fica gravado (o código troca depois de usado). Migração `20261212003000_whatsapp_telegram.sql`.
- `meta`: API oficial do WhatsApp Cloud (paga). Não precisa de chave por destinatário.

## Segredos da Meta (Supabase › Edge Functions › Secrets)

| Nome | O que é |
| --- | --- |
| `WHATSAPP_PROVIDER` | `meta` |
| `META_WA_TOKEN` | token permanente do usuário de sistema (Business Settings › Usuários do sistema) |
| `META_WA_PHONE_ID` | "Phone number ID" do número em WhatsApp › API Setup |
| `META_WA_TEMPLATE` | nome do modelo aprovado, ex.: `aviso_lancamento` |
| `META_WA_LANG` | idioma do modelo (padrão `pt_BR`) |

## Modelo (categoria Utilidade, idioma Português BR)

Corpo sugerido, com duas variáveis:

```
Aviso do Gestão de Atividades da Prefeitura de Sertânia: {{1}}. Abra no sistema: {{2}}
```

`{{1}}` recebe o nome do lançamento (ou "N lançamentos · grupo") e `{{2}}` o link que abre o lançamento.
Parâmetros de modelo não aceitam quebra de linha, por isso a mensagem detalhada continua só na prévia e no histórico.

## Custo (tabela da Meta para o Brasil, conferida em 12/12/2026)

Modelo de utilidade: cerca de R$ 0,035 por mensagem entregue. Mensagem não entregue não é cobrada.

## Depois de configurar

`supabase functions deploy whatsapp-notify --no-verify-jwt` e, no painel 🔔 Avisos WhatsApp, 🧪 Enviar teste.
