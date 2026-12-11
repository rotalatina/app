/**
 * send-notifications — consumidor do dispatch de e-mails do Bachatas do Caribe 2027.
 *
 * Decisões 53–56 e 65 (10/12/2026):
 * - 53: provedor Resend (API HTTP POST /emails, plano Free US$ 0 — 3.000/mês,
 *   100/dia; preço confirmado em resend.com/pricing em 10/12/2026).
 * - 54: Edge Function + pg_cron + pg_net.
 * - 55: o job roda a cada 5 minutos (revisado por Max em 10/12 — era 15).
 * - 56: falha tenta até 3 vezes (max_attempts=3, já existe no banco) e depois
 *   fica `failed` para o Max reprocessar (retry manual já existe).
 * - 65: remetente `Rota Latina <contato@rotalatina.com.br>`.
 *
 * Ciclo (um por execução, sem loop de retry dentro da mesma execução):
 * 1. Verifica o segredo compartilhado CRON_SECRET no cabeçalho `x-cron-secret`.
 *    Sem ele, ninguém chama a URL por fora. A função é publicada com
 *    verify_jwt = false (mesmo padrão das outras funções do projeto) e a
 *    autenticação é só o CRON_SECRET — ver README.md.
 * 2. Se RESEND_API_KEY não estiver configurado, falha de forma explícita
 *    (HTTP 500) ANTES de chamar o dispatch — nada é reclamado da fila.
 * 3. Chama `bdc2027_notification_dispatch` (limite 20) via RPC com a chave de
 *    serviço (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, variáveis padrão do
 *    ambiente de Edge Functions — nunca hardcoded).
 * 4. Para cada item do outbox, chama POST https://api.resend.com/emails com
 *    from, to, subject, body (html) e o cabeçalho de idempotência
 *    `Idempotency-Key` com a idempotency_key (`event_type:event_key`).
 * 5. Chama `bdc2027_notification_finish` por item: `sent` com o
 *    provider_message_id do Resend, ou `failed` com o erro (ex. 429 / limite
 *    de 100 por dia). A próxima execução do cron tenta de novo até o limite
 *    de 3 tentativas; não há retry dentro desta execução.
 *
 * Regras duras respeitadas aqui: nada é enviado sem o gateway confirmar a
 * compra (o emit só enfileira o que o sistema já decidiu); o crédito interno
 * de R$ 350 NUNCA aparece para o cliente (o corpo do e-mail já vem pronto
 * da fila — esta função não monta corpo nem preço).
 *
 * Lacuna conhecida (não é desta função resolver): se a execução morrer entre
 * o dispatch e o finish (ex. timeout da função), o item fica `processing` e
 * o dispatch não o pega mais — só o retry manual (`bdc2027_notification_retry`)
 * o traz de volta. Ver README.md.
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

const RESEND_URL = "https://api.resend.com/emails";
// Decisão 65 — remetente fixo, de domínio verificado no Resend.
const FROM = "Rota Latina <contato@rotalatina.com.br>";
const ACTOR = "send-notifications";
const DISPATCH_LIMIT = 20;

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Comparação sem atalho por tamanho/posição (evita vazamento por tempo).
function secretsEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function truncate(text: string, max = 300): string {
  return text.length > max ? text.slice(0, max) + "…" : text;
}

function resendErrorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as { message?: string; error?: string };
    if (typeof parsed.message === "string" && parsed.message) return parsed.message;
    if (typeof parsed.error === "string" && parsed.error) return parsed.error;
  } catch {
    // Corpo não é JSON — usa o texto cru.
  }
  return text ? truncate(text) : "Resend respondeu sem corpo.";
}

async function rpc(fn: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`RPC ${fn} falhou (HTTP ${res.status}): ${truncate(text)}`);
  }
  return JSON.parse(text) as unknown;
}

async function finish(
  id: string,
  outcome: "sent" | "failed",
  errorCode: string | null,
  errorMessage: string | null,
  providerMessageId: string | null,
): Promise<void> {
  await rpc("bdc2027_notification_finish", {
    p_id: id,
    p_outcome: outcome,
    p_error_code: errorCode,
    p_error_message: errorMessage,
    p_provider: "resend",
    p_provider_message_id: providerMessageId,
    p_actor: ACTOR,
  });
}

type OutboxItem = {
  id: string;
  to: string;
  subject: string;
  body: string;
  template_id?: string | null;
  variables?: Record<string, unknown> | null;
  idempotency_key: string;
};

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    if (req.method !== "POST") {
      return json({ error: "Use POST." }, 405);
    }

    // (a) Segredo compartilhado — sem ele, nada acontece.
    if (!CRON_SECRET) {
      return json(
        { error: "CRON_SECRET não configurado na função. Configure o segredo e tente de novo." },
        500,
      );
    }
    const provided = req.headers.get("x-cron-secret") ?? "";
    if (!secretsEqual(provided, CRON_SECRET)) {
      return json({ error: "Não autorizado." }, 401);
    }

    // (b) Sem a chave do Resend, falha explícita ANTES do dispatch:
    // nenhum item é reclamado da fila e nenhum e-mail é tentado.
    if (!RESEND_API_KEY) {
      return json(
        { error: "RESEND_API_KEY não configurado na função. Crie a conta no Resend, gere a chave e configure o segredo." },
        500,
      );
    }
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return json(
        { error: "SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausente no ambiente da função." },
        500,
      );
    }

    // (c) Dispatch — separa até 20 itens e marca como `processing`.
    const dispatch = await rpc("bdc2027_notification_dispatch", {
      p_limit: DISPATCH_LIMIT,
      p_actor: ACTOR,
    }) as {
      locked?: boolean;
      processed?: number;
      awaiting_provider?: number;
      outbox?: OutboxItem[];
    };

    if (dispatch.locked) {
      return json({ locked: true, processed: 0, sent: 0, failed: 0, finish_errors: 0 });
    }
    const awaitingProvider = dispatch.awaiting_provider ?? 0;
    const outbox: OutboxItem[] = Array.isArray(dispatch.outbox) ? dispatch.outbox : [];
    if (outbox.length === 0) {
      return json({
        locked: false,
        processed: 0,
        awaiting_provider: awaitingProvider,
        sent: 0,
        failed: 0,
        finish_errors: 0,
      });
    }

    // (d) Um envio por item + finish por item. Sem retry dentro da execução:
    // o erro vira `failed` e a próxima execução do cron tenta de novo
    // (Decisão 56 — até max_attempts=3).
    let sent = 0;
    let failed = 0;
    let finishErrors = 0;
    const errors: Array<{ id: string; error_code: string }> = [];

    for (const item of outbox) {
      if (!item?.id || !item?.to || !item?.subject || typeof item.body !== "string") {
        try {
          await finish(
            item?.id ?? "",
            "failed",
            "INVALID_ITEM",
            "Item do outbox sem id, destinatário, assunto ou corpo.",
            null,
          );
        } catch (e) {
          console.error("finish INVALID_ITEM falhou:", e);
          finishErrors += 1;
        }
        failed += 1;
        errors.push({ id: item?.id ?? "(sem id)", error_code: "INVALID_ITEM" });
        continue;
      }

      try {
        const res = await fetch(RESEND_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json",
            "Idempotency-Key": item.idempotency_key || item.id,
          },
          body: JSON.stringify({
            from: FROM,
            to: item.to,
            subject: item.subject,
            html: item.body,
          }),
        });
        const text = await res.text();

        if (res.ok) {
          let providerMessageId: string | null = null;
          try {
            providerMessageId = (JSON.parse(text) as { id?: string }).id ?? null;
          } catch {
            providerMessageId = null;
          }
          try {
            await finish(item.id, "sent", null, null, providerMessageId);
          } catch (e) {
            // O e-mail saiu, mas o finish falhou: o item fica `processing`.
            // Não há como reverter o envio — registra e segue.
            console.error(`finish sent falhou para ${item.id}:`, e);
            finishErrors += 1;
          }
          sent += 1;
        } else {
          const code = res.status === 429
            ? "RESEND_RATE_LIMITED"
            : `RESEND_HTTP_${res.status}`;
          const message = `Resend HTTP ${res.status}: ${resendErrorMessage(text)}`;
          try {
            await finish(item.id, "failed", code, truncate(message), null);
          } catch (e) {
            console.error(`finish failed falhou para ${item.id}:`, e);
            finishErrors += 1;
          }
          failed += 1;
          errors.push({ id: item.id, error_code: code });
        }
      } catch (e) {
        const message = `Falha de rede ao chamar o Resend: ${truncate(String(e))}`;
        try {
          await finish(item.id, "failed", "RESEND_NETWORK_ERROR", message, null);
        } catch (finishErr) {
          console.error(`finish failed falhou para ${item.id}:`, finishErr);
          finishErrors += 1;
        }
        failed += 1;
        errors.push({ id: item.id, error_code: "RESEND_NETWORK_ERROR" });
      }
    }

    return json({
      locked: false,
      processed: outbox.length,
      awaiting_provider: awaitingProvider,
      sent,
      failed,
      finish_errors: finishErrors,
      errors,
    });
  } catch (e) {
    console.error("send-notifications falhou:", e);
    return json(
      { error: "Falha interna no consumidor de e-mails. Verifique os logs da função." },
      500,
    );
  }
});
