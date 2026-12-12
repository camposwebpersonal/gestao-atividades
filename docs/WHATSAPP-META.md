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

## Resumos diário, semanal e mensal (Telegram)

Gestores (secretários, coordenadores, prefeita, vice) podem receber só um resumo organizado em vez de uma mensagem
por lançamento. No painel 🔔 Avisos › ✏️ Editar: **Como recebe** (a cada lançamento, só os resumos ou os dois),
quais resumos e de quais secretarias ou grupos. Os horários ficam no cartão **🗞️ Resumos automáticos**
(padrão: diário 18:00, semanal sexta 17:00, mensal no último dia do mês 17:00, horário de Recife).

Cada resumo traz: números do período (novos, atualizados, concluídos) e comparação com o período anterior, movimento
por secretaria, grupos com mais movimento, os lançamentos do dia com link para abrir, concluídos, quem mais lançou
(importações do sistema ficam de fora) e quantos estão com prazo vencido agora. Sai pela função `avisos-resumos`,
que o `pg_cron` chama só quando um horário venceu. O botão **🗞️ Testar resumo** manda um exemplo só para a pessoa.

