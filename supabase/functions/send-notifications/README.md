# send-notifications — consumidor do dispatch de e-mails

Edge Function (Deno, sem dependências externas) que faz o ciclo completo:
dispatch → envio pelo Resend → finish por item. Decisões 53–56 e 65
(10/12/2026). Documento de desenho:
`~/workspace/rotalatina/email-provedor-consumidor-desenho.md` (§2 e §3).

## O que ela faz

1. Verifica o segredo compartilhado `CRON_SECRET` no cabeçalho
   `x-cron-secret` (401 sem ele; 500 se o segredo não estiver configurado).
2. Se `RESEND_API_KEY` não estiver configurado, falha com 500 explícito
   **antes** do dispatch — nada é reclamado da fila.
3. Chama `bdc2027_notification_dispatch` (limite 20) via RPC com a chave de
   serviço (`SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, variáveis padrão
   do ambiente de Edge Functions).
4. Para cada item do outbox: `POST https://api.resend.com/emails` com
   `from: Rota Latina <contato@rotalatina.com.br>`, `to`, `subject`, `html`
   (o corpo já vem renderizado da fila) e `Idempotency-Key` com a
   `idempotency_key` (`event_type:event_key`).
5. Chama `bdc2027_notification_finish` por item: `sent` com o
   `provider_message_id` do Resend, ou `failed` com o erro. Erro do Resend
   (ex. 429 / limite de 100 por dia no plano Free) vira `failed` com
   `error_code` (`RESEND_RATE_LIMITED` / `RESEND_HTTP_<status>` /
   `RESEND_NETWORK_ERROR`) — a próxima execução do cron tenta de novo, até
   `max_attempts=3` (Decisão 56). **Não há retry dentro da mesma execução.**

## Autenticação — por que só o CRON_SECRET

A função é publicada com `verify_jwt = false` (mesmo padrão das outras
funções do projeto: `app_bdc2027_bootstrap_admin`,
`app_bdc2027_partner_staff_manage`, `app_0f0364d332_infinitypay`) e confia
só no `CRON_SECRET`. A alternativa seria manter `verify_jwt = true` e
passar a chave anon no `Authorization` do job — mas isso colocaria a chave
anon (credencial do projeto inteiro) no comando do job, no banco, e o ganho
seria nenhum: o `CRON_SECRET` já é um segredo de uso único, girável sem
tocar em nenhuma outra parte do sistema. Quem chama sem o segredo recebe
401 antes de qualquer leitura do banco.

## Segredos (nunca no código, nunca no chat)

| Segredo | Origem | Status |
|---|---|---|
| `RESEND_API_KEY` | Max cria a conta no Resend, verifica o domínio `rotalatina.com.br` (DNS: SPF, DKIM, DMARC) e gera a chave (`re_...`) | **Pendente — depende do Max** |
| `CRON_SECRET` | Gerado na hora do deploy (32 bytes hex) e guardado como segredo da função + no comando do job pg_cron | Configurado no deploy de 10/12/2026 |

Configurar / girar (CLI, na pasta do projeto; precisa de login):

```bash
supabase secrets set CRON_SECRET=<valor-gerado> --project-ref dsiyqphktrpjohzpixyx
supabase secrets set RESEND_API_KEY=re_... --project-ref dsiyqphktrpjohzpixyx
```

Girar o `CRON_SECRET` exige atualizar também o comando do job pg_cron
(`bdc2027_send_notifications`) com o mesmo valor — ver a migração
`~/workspace/rotalatina/backend-ficha/migration-2026-12-10-email-consumer-cron.sql`.

## Deploy

### Via API de gerenciamento (caminho usado em 10/12/2026 — sem CLI instalada)

```bash
# POST https://api.supabase.com/v1/projects/dsiyqphktrpjohzpixyx/functions/deploy?slug=send-notifications
# multipart/form-data, com:
#   metadata = {"name": "send-notifications", "verify_jwt": false, "entrypoint_path": "index.ts"}
#   file     = index.ts
# Autenticação: Personal Access Token do Supabase (o mesmo da conexão
# custom.supabase-mgmt). O deploy cria a função se não existir e atualiza
# se já existir. Confirmar com GET /v1/projects/{ref}/functions/{slug}.
```

### Via CLI (alternativa, precisa instalar e logar)

```bash
npm install -g supabase   # ou: npx supabase@latest
supabase login            # abre o navegador; usa um Personal Access Token
supabase link --project-ref dsiyqphktrpjohzpixyx
supabase functions deploy send-notifications --project-ref dsiyqphktrpjohzpixyx
# O verify_jwt=false vem do supabase/config.toml ([functions.send-notifications]).
```

### Invocar à mão (teste)

```bash
curl -X POST https://dsiyqphktrpjohzpixyx.supabase.co/functions/v1/send-notifications \
  -H 'Content-Type: application/json' \
  -H 'x-cron-secret: <CRON_SECRET>' \
  -d '{}'
# Sem o segredo: 401. Sem RESEND_API_KEY: 500 explícito, antes do dispatch.
```

## Job pg_cron

`bdc2027_send_notifications`, `*/15 * * * *`, criado **inativo** pela migração
`migration-2026-12-10-email-consumer-cron.sql` (o job chama
`net.http_post` para a URL da função com o cabeçalho `x-cron-secret`).
Ativar só depois de configurar a `RESEND_API_KEY` e ativar o provedor
(`bdc2027_notification_activate_provider`) — antes disso o job só geraria
uma invocação falha a cada 15 min:

```sql
select cron.alter_job(jobid, active := true)
from cron.job where jobname = 'bdc2027_send_notifications';
```

## Lacunas conhecidas

- **Item preso em `processing`:** se a execução morrer entre o dispatch e
  o finish (ex. timeout), o item fica `processing` e o dispatch não o pega
  mais. Só o retry manual (`bdc2027_notification_retry`, botão Reprocessar
  da futura aba Comunicações) o traz de volta. Não há um "reaper" de
  `processing` antigo — fica para uma próxima frente, se o Max pedir.
- **Alerta de falha:** o `finish(failed)` tenta emitir `notification_failed`
  para o admin, mas o template está inativo (Decisão 66) — o aviso some. O
  Max vê as falhas na aba Comunicações (Decisão 57, ainda não construída).
- **Resend Free:** 100 e-mails por dia. Num dia de pico, o 101º falha com
  `RESEND_RATE_LIMITED` e fica `failed` após 3 tentativas — o Max
  reprocessa no dia seguinte ou assina o Pro (US$ 20/mês, sem limite diário;
  preço confirmado em resend.com/pricing em 10/12/2026).
