/**
 * app_bdc2027_infinitepay — Edge Function de cobrança do Bachatas do Caribe 2027.
 *
 * Decisões 67–68, 70–77 (gateway-infinitepay-desenho.md §9 e §12), 79–82
 * (pix-parcelado-desenho.md §3): uma função só, slug com a grafia certa do
 * InfinitePay, com `?action=charge`, `?action=webhook` e `?action=status`.
 * A função antiga `app_0f0364d332_infinitypay` NÃO é tocada.
 *
 * Contrato da API InfinitePay — CONFIRMADO na documentação oficial
 * (infinitepay.io/checkout-documentacao, §12 do desenho; o §2 fica como
 * registro de fontes secundárias):
 * - Criar link: POST https://api.checkout.infinitepay.io/links com
 *   { handle, items: [{ description, price (CENTAVOS, int), quantity }],
 *     order_nsu, redirect_url, webhook_url, customer?, address? } -> { url }.
 *   Itens só levam description, price, quantity.
 * - Criar o link NÃO precisa de chave — só a handle basta. A chave é
 *   obrigatória SÓ para `options` (assured_installments,
 *   require_delivery_address, single_payment, valid_until,
 *   payment_methods_enabled, discounts); vai no header `X-Api-Key`, só no
 *   servidor. Com a chave, a handle é opcional; se as duas forem enviadas,
 *   precisam ser da MESMA conta, senão 403.
 * - Confirmar pagamento: POST https://api.checkout.infinitepay.io/payment_check
 *   com { handle, order_nsu, transaction_nsu, slug } — SÓ o order_nsu NÃO
 *   basta; slug e transaction_nsu chegam no webhook (como invoice_slug e
 *   transaction_nsu) e na redirect_url. Resposta:
 *   { success, paid, amount, paid_amount, installments, capture_method }.
 *   paid_amount pode ser MAIOR que amount (taxas de parcelamento) — valida
 *   `paid === true` E `paid_amount >= esperado` (em centavos), NUNCA
 *   igualdade exata.
 * - Webhook NÃO tem assinatura — o pedido só é liberado quando o
 *   /payment_check responder paid: true. Responder 200 rápido (de
 *   preferência < 1s); fora de 2xx o aviso é reenviado. A webhook_url é
 *   definida na criação de cada link e não pode ser editada. A API não tem
 *   consulta de link pelo order_nsu — a URL da resposta é guardada nos logs.
 * - Link aceita VÁRIOS pagamentos por padrão (sem options.single_payment:
 *   true, que exige chave). Link nunca expira por padrão; não existe
 *   cancelamento de link via API.
 * - Retorno: o cliente precisa tocar em "Continuar" para voltar pela
 *   redirect_url (com receipt_url, order_nsu, slug, capture_method,
 *   transaction_nsu); os dados da URL de retorno NÃO liberam o pedido —
 *   só o /payment_check libera.
 * - Erros documentados: external_checkout_not_enabled (checkout não
 *   habilitado ou handle errada) e 403 (chave e handle de contas
 *   diferentes). Sem sandbox (a prova é compra real, mínimo R$ 1,00 no
 *   Pix); sem estorno via API (só pelo App); sem QR Code Pix devolvido;
 *   sem recorrência/split. Checkout mostra até 12x, desde que cada parcela
 *   fique em pelo menos R$ 1,00. Pix taxa zero.
 * - NÃO VERIFICADO na fonte oficial: formato exato do payload do webhook
 *   por evento (sem campo discriminador confirmado); subcampos exatos de
 *   address; exemplo JSON do /payment_check; rate limits. O código é
 *   tolerante a variações nesses pontos (não assume campos além dos
 *   confirmados acima).
 *
 * Handle e chave:
 * - Handle: lida de `app_bdc2027_settings` (chave `infinitepay_handle`) via
 *   service role a cada chamada. NUNCA há literal da handle no código.
 *   Sem handle -> { ok: false, code: 'INTEGRATION_NOT_CONFIGURED' }.
 * - Chave INFINITEPAY_API_KEY (segredo do projeto; propósito NÃO
 *   confirmado — o Max confirma se começa com `inchk_`): a função funciona
 *   SEM ela. Se definida, tenta a criação do link COM chave +
 *   options { single_payment: true }; em 403/401, tenta UMA vez SEM chave
 *   e SEM options; registra nos logs qual caminho foi usado. O valor da
 *   chave NUNCA vai para os logs.
 *
 * Banco (migrações 2026-12-10-gateway-*):
 * - bdc2027_pending_checkout_touch(nsu, payload, amount_cents, method,
 *   installments, pix_quantity, session_token) — upsert idempotente por NSU.
 * - bdc2027_confirm_order_from_payment(p_nsu, p_payload, p_payment) ->
 *   { ok, order_id, order_code, order_status, reservation_status,
 *     already_exists, reason }. Recusas sem criar nada: AMOUNT_MISMATCH e
 *   ROOM_UNAVAILABLE (ambos com admin_review: true + auditoria).
 * - bdc2027_preview_payment_plan_for_cart(p_payload, p_method,
 *   p_installments) -> prévia sem pedido; bdc2027_quote_cart(p_payload) ->
 *   precificação interna a partir do catálogo.
 * - bdc2027_gateway_apply_result(p_order_id, p_reference, p_event_type,
 *   p_amount, p_sequence, p_payload, p_sequences) — parcelas posteriores.
 *
 * Decisões de implementação onde o desenho/API deixava em aberto:
 * 1. transaction_nsu/slug: a tabela app_bdc2027_pending_checkouts NÃO tem
 *    colunas para eles — são guardados DENTRO do envelope JSON do pendente
 *    (payload.gateway = { transaction_nsu, slug, ... }), via PATCH com
 *    service role. Nenhuma migração nova foi criada para isso.
 * 2. /payment_check sem chave primeiro; em 401/403, UMA tentativa com a
 *    chave no header X-Api-Key (a doc não confirma se o check exige chave).
 * 3. Parcela posterior: a referência do evento é transaction_nsu (SEM
 *    sufixo) + p_sequences=[seq] — a RPC monta a referência final como
 *    gateway_reference || ':seq:' || sequence (ex.: GW-XXX:seq:2), igual
 *    ao padrão da RPC de confirmação. Passar a referência já com sufixo
 *    E p_sequences duplicaria o sufixo dentro desta versão da RPC.
 * 4. Prévia do plano: bdc2027_preview_payment_plan_for_cart exige
 *    auth.uid(), então é chamada com o JWT do usuário (não com service
 *    role). Se ela falhar, há fallback em TypeScript com as MESMAS regras
 *    documentadas (Pix >1x: +1%; parcelas iguais, última absorve o resto;
 *    cartão máx 12; Pix máx 6 até 31/12/2026 e 5 a partir de 01/01/2027),
 *    registrado no log como preview_fallback: true.
 * 5. Pix parcelado: os itens do link são as linhas do carrinho
 *    escalonadas proporcionalmente para o valor da(s) parcela(s)
 *    (arredondamento inteiro, resto na última linha), para a soma ser
 *    exatamente o valor cobrado. Se alguma linha zerasse, cai para um
 *    item único de 1ª parcela.
 * 6. verify_jwt: false (padrão do projeto). O charge de novo pedido e o
 *    status exigem o JWT do usuário no header Authorization e validam o
 *    usuário via Auth (/auth/v1/user); o webhook NÃO tem JWT — é validado
 *    pelo /payment_check, nunca pela origem do POST.
 *
 * Publicação: verify_jwt=false. Segredos só via env/settings, nunca em
 * código. Logs estruturados, sem segredos e sem o valor da handle
 * (só handle_configured: true/false).
 */

// __PURE_HELPERS_START__
// Bloco puro (JS válido, sem anotações de tipo): é extraído por
// ~/workspace/rotalatina/test-gateway-edge-function.js e testado em node.
// Não usar Deno, fetch ou variáveis de ambiente aqui dentro.
function toCents(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

function isValidNsu(nsu) {
  return typeof nsu === "string" && nsu.length >= 1 && nsu.length <= 128 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(nsu);
}

// Erro de configuração (handle / redirect_url de settings). null = ok.
function configError(handle, redirectUrl) {
  if (!handle || typeof handle !== "string" || handle.trim() === "") {
    return { code: "INTEGRATION_NOT_CONFIGURED", error: "InfinitePay não configurado: handle ausente em app_bdc2027_settings (infinitepay_handle)." };
  }
  if (!redirectUrl || typeof redirectUrl !== "string" || redirectUrl.trim() === "") {
    return { code: "INTEGRATION_NOT_CONFIGURED", error: "InfinitePay não configurado: minha_conta_url ausente em app_bdc2027_settings." };
  }
  return null;
}

// Plano calculado localmente (fallback da prévia — MESMAS regras da
// bdc2027_preview_payment_plan_for_cart, conforme o desenho §1.1 do
// pix-parcelado: Pix >1x soma 1%; parcelas iguais, última absorve o resto;
// cartão máx 12; Pix máx 6 até 31/12/2026, 5 a partir de 01/01/2027).
function computePlanFallback(totalReais, method, installments, nowIso) {
  const day = String(nowIso || new Date().toISOString()).slice(0, 10);
  const max = method === "card" ? 12 : (day <= "2026-12-31" ? 6 : 5);
  const count = Math.min(Math.max(1, parseInt(installments, 10) || 1), max);
  const baseCents = toCents(totalReais);
  if (baseCents === null || baseCents <= 0) return null;
  const surchargeCents = method === "pix" && count > 1 ? Math.round(baseCents * 0.01) : 0;
  const totalCents = baseCents + surchargeCents;
  const each = Math.round(totalCents / count);
  const last = totalCents - each * (count - 1);
  return {
    planInstallments: count,
    maxInstallments: max,
    baseCents,
    surchargeCents,
    totalCents,
    firstInstallmentCents: each,
    lastInstallmentCents: last,
  };
}

// Valor da cobrança a partir da cotação + prévia (ou do fallback).
// Pix à vista / cartão -> total. Pix parcelado -> 1ª parcela x pix_quantity.
function computeChargeAmount(quote, preview, method, installments, pixQuantity) {
  const totalCents = preview ? toCents(preview.total) : null;
  const firstCents = preview ? toCents(preview.first_installment_amount) : null;
  const planInstallments = preview ? parseInt(preview.installments, 10) : null;
  if (totalCents === null || firstCents === null || !planInstallments) {
    const plan = computePlanFallback(quote && quote.total, method, installments, new Date().toISOString());
    if (!plan) return null;
    return {
      amountCents: method === "pix" && plan.planInstallments > 1
        ? plan.firstInstallmentCents * (pixQuantity || 1)
        : plan.totalCents,
      totalCents: plan.totalCents,
      firstInstallmentCents: plan.firstInstallmentCents,
      planInstallments: plan.planInstallments,
      usedFallback: true,
    };
  }
  return {
    amountCents: method === "pix" && planInstallments > 1
      ? firstCents * (pixQuantity || 1)
      : totalCents,
    totalCents,
    firstInstallmentCents: firstCents,
    planInstallments,
    usedFallback: false,
  };
}

// Linhas do carrinho a partir da cotação (preços do catálogo, nunca do
// navegador). O desconto do quarto compartilhado é absorvido na linha do
// pacote — sem mencionar o crédito de R$ 350 em nenhuma descrição.
function buildChargeLines(quote) {
  const isExtra = quote.purchase_kind === "extra";
  const subtotalCents = toCents(quote.subtotal);
  const discountCents = toCents(quote.discount_total || 0) || 0;
  const packageCents = (subtotalCents === null ? 0 : subtotalCents) - discountCents;
  if (!isExtra && packageCents <= 0) throw new Error("Pacote sem valor para cobrar.");
  const n = quote.participant_count || 1;
  const lines = isExtra ? [] : [{
    description: "Pacote " + quote.package_name + " — " + n + (n === 1 ? " participante" : " participantes"),
    price: packageCents,
    quantity: 1,
  }];
  const addons = Array.isArray(quote.addons) ? quote.addons : [];
  for (const a of addons) {
    const price = toCents(a.price);
    const qty = parseInt(a.quantity, 10) || 1;
    if (price === null || price <= 0 || qty < 1) continue;
    lines.push({
      description: String(a.name) + " — " + qty + (qty === 1 ? " unidade" : " unidades"),
      price,
      quantity: qty,
    });
  }
  const lodgingCents = toCents(quote.lodging_total || 0);
  if (lodgingCents !== null && lodgingCents > 0 && quote.lodging) {
    lines.push({
      description: "Hospedagem — " + quote.lodging.inn_name + " - " + quote.lodging.room_name,
      price: lodgingCents,
      quantity: 1,
    });
  }
  if (!lines.length) throw new Error("Compra sem valor para cobrar.");
  return lines;
}

function sumItems(items) {
  return items.reduce((s, it) => s + (it.price || 0) * (it.quantity || 1), 0);
}

// Monta os items do link: 1 item por linha do carrinho; a soma tem que ser
// exatamente amountCents. Se o valor cobrado for menor que o total (Pix
// parcelado: só a 1ª parcela), as linhas são escalonadas proporcionalmente
// com o resto na última linha. Se alguma linha zerasse, usa item único.
function buildItems(quote, amountCents) {
  const lines = buildChargeLines(quote);
  const total = sumItems(lines);
  if (total === amountCents) return lines;
  if (total <= 0 || amountCents <= 0) throw new Error("Valor da cobrança inválido.");
  let acc = 0;
  const scaled = lines.map((line, i) => {
    const lineTotal = line.price * line.quantity;
    if (i === lines.length - 1) {
      return { description: line.description, price: amountCents - acc, quantity: 1 };
    }
    const v = Math.round((lineTotal * amountCents) / total);
    acc += v;
    return { description: line.description, price: v, quantity: 1 };
  });
  if (scaled.some((it) => it.price <= 0) || sumItems(scaled) !== amountCents) {
    return [{
      description: quote.purchase_kind === "extra"
        ? "1ª parcela — Compra adicional"
        : "1ª parcela — Pacote " + quote.package_name,
      price: amountCents,
      quantity: 1,
    }];
  }
  return scaled;
}

// Items da cobrança de parcela posterior: um por sequence pedida.
function buildInstallmentItems(orderCode, sequences, amountsBySeq) {
  return sequences.map((seq) => ({
    description: "Parcela " + seq + " — Pedido " + orderCode,
    price: amountsBySeq[seq],
    quantity: 1,
  }));
}

// Soma, em centavos, as sequences pedidas a partir das parcelas abertas
// lidas no servidor. Retorna null se alguma sequence não estiver aberta.
function installmentChargeAmount(openInstallments, sequences) {
  const bySeq = {};
  for (const inst of openInstallments || []) {
    if (inst.status === "pending" && inst.method === "pix") {
      bySeq[inst.sequence] = toCents(inst.amount);
    }
  }
  const amounts = {};
  let total = 0;
  for (const seq of sequences || []) {
    const v = bySeq[seq];
    if (v === null || v === undefined || v <= 0) return null;
    amounts[seq] = v;
    total += v;
  }
  return { totalCents: total, amountsBySeq: amounts };
}

function buildPendingEnvelopeNewOrder(cart, lock) {
  if (lock && typeof lock === "object") return { kind: "new_order", cart, lock };
  return { kind: "new_order", cart };
}

function buildPendingEnvelopeInstallment(orderId, sequences) {
  return { kind: "installment", order_id: orderId, sequences: (sequences || []).slice() };
}

// Parse tolerante do webhook (formato exato por evento NÃO verificado na
// fonte oficial — aceita as grafias confirmadas e variações óbvias).
function parseWebhook(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const str = (v) => (v === null || v === undefined ? "" : String(v));
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    orderNsu: str(body.order_nsu || body.orderNsu || body.orderNSU || ""),
    transactionNsu: str(body.transaction_nsu || body.transactionNsu || ""),
    slug: str(body.invoice_slug || body.slug || body.invoiceSlug || ""),
    amount: num(body.amount),
    paidAmount: num(body.paid_amount !== undefined ? body.paid_amount : body.paidAmount),
    installments: body.installments !== undefined && body.installments !== null
      ? parseInt(body.installments, 10) || null
      : null,
    captureMethod: str(body.capture_method || body.captureMethod || ""),
    receiptUrl: str(body.receipt_url || body.receiptUrl || ""),
  };
}

// Sem transaction_nsu/slug não há como rodar o /payment_check: não confirma.
function canConfirmPayment(parsed) {
  return !!parsed && !!parsed.orderNsu && !!parsed.transactionNsu && !!parsed.slug;
}

function buildPaymentCheckBody(handle, orderNsu, transactionNsu, slug) {
  return { handle, order_nsu: orderNsu, transaction_nsu: transactionNsu, slug };
}

// A prova do pagamento: paid === true E paid_amount >= esperado (centavos).
// paid_amount pode ser MAIOR que amount — nunca igualdade exata.
function isPaidEnough(check, expectedCents) {
  if (!check || check.paid !== true) return false;
  const paid = Number(check.paid_amount);
  if (!Number.isFinite(paid)) return false;
  return paid >= expectedCents;
}

// Método efetivo pago no gateway: 'pix' só se capture_method for pix.
function resolveMethod(captureMethod) {
  return captureMethod === "pix" ? "pix" : "card";
}

// Erro transitório no /payment_check -> responder 5xx para o aviso ser
// reenviado. Erro definitivo (4xx) -> 200 + log.
function shouldRetryPaymentCheck(kind) {
  return kind === "network" || kind === "http5xx" || kind === "http429";
}

function buildConfirmPayment(opts) {
  return {
    method: opts.method,
    amount_cents: opts.amountCents,
    installments: opts.installments,
    gateway_reference: opts.gatewayReference,
    event_type: "captured",
    sequences: (opts.sequences || []).slice(),
    session_token: opts.sessionToken || null,
  };
}

// Decisão de duplicata: pedido já existe para este NSU.
// 'confirm' = seguir o caminho normal (a RPC devolve already_exists);
// 'already' = mesmo transaction_nsu reenviado, nada a fazer;
// 'duplicate' = transaction_nsu NOVO no mesmo link -> registrar para
// revisão administrativa, NÃO criar nada.
function decideDuplicate(existingOrder, storedTransactionNsu, newTransactionNsu) {
  if (!existingOrder) return "confirm";
  if (storedTransactionNsu && storedTransactionNsu === newTransactionNsu) return "already";
  if (storedTransactionNsu && storedTransactionNsu !== newTransactionNsu) return "duplicate";
  return "confirm";
}
// __PURE_HELPERS_END__

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const INFINITEPAY_API_KEY = Deno.env.get("INFINITEPAY_API_KEY") ?? "";

const LINKS_URL = "https://api.checkout.infinitepay.io/links";
const PAYMENT_CHECK_URL = "https://api.checkout.infinitepay.io/payment_check";
const FUNCTION_SLUG = "app_bdc2027_infinitepay";
const ACTOR = "app_bdc2027_infinitepay";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

function truncate(text: string, max = 300): string {
  return text.length > max ? text.slice(0, max) + "…" : text;
}

// Log estruturado, sem segredos e sem o valor da handle.
function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ actor: ACTOR, event, ...fields }));
}

function serviceHeaders(): Record<string, string> {
  return {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };
}

function errorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as { message?: string; error?: string; msg?: string };
    if (typeof parsed.message === "string" && parsed.message) return parsed.message;
    if (typeof parsed.error === "string" && parsed.error) return parsed.error;
    if (typeof parsed.msg === "string" && parsed.msg) return parsed.msg;
  } catch {
    // Corpo não é JSON — usa o texto cru.
  }
  return text ? truncate(text) : "Resposta sem corpo.";
}

async function restGet(path: string): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: "GET",
    headers: serviceHeaders(),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PostgREST GET ${path} falhou (HTTP ${res.status}): ${truncate(text)}`);
  return JSON.parse(text) as unknown;
}

async function restPatch(path: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: "PATCH",
    headers: { ...serviceHeaders(), Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PostgREST PATCH ${path} falhou (HTTP ${res.status}): ${truncate(text)}`);
  return JSON.parse(text) as unknown;
}

async function restInsert(path: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: "POST",
    headers: { ...serviceHeaders(), Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PostgREST POST ${path} falhou (HTTP ${res.status}): ${truncate(text)}`);
  return JSON.parse(text) as unknown;
}

async function rpc(
  fn: string,
  body: Record<string, unknown>,
  auth?: { apikey: string; token: string },
): Promise<unknown> {
  const headers: Record<string, string> = auth
    ? { apikey: auth.apikey, Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" }
    : serviceHeaders();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`RPC ${fn} falhou (HTTP ${res.status}): ${errorMessage(text)}`);
  }
  return JSON.parse(text) as unknown;
}

type Settings = { handle: string | null; minhaContaUrl: string | null };

async function loadSettings(): Promise<Settings> {
  const rows = (await restGet(
    "app_bdc2027_settings?select=key,value&key=in.(infinitepay_handle,minha_conta_url)",
  )) as Array<{ key: string; value: unknown }>;
  let handle: string | null = null;
  let minhaContaUrl: string | null = null;
  for (const row of rows || []) {
    // value é jsonb: string JSON (ex.: "minha-handle") ou texto cru.
    const v = typeof row.value === "string" ? row.value : null;
    if (row.key === "infinitepay_handle") handle = v;
    if (row.key === "minha_conta_url") minhaContaUrl = v;
  }
  return { handle, minhaContaUrl };
}

async function getUserFromJwt(jwt: string): Promise<{ id: string; email: string } | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: ANON_KEY || SERVICE_ROLE_KEY,
        Authorization: `Bearer ${jwt}`,
      },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string; email?: string };
    if (!user?.id) return null;
    return { id: user.id, email: user.email ?? "" };
  } catch {
    return null;
  }
}

function bearerJwt(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1] : null;
}

async function readJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (!text) return null;
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ---------- InfinitePay ----------

function infinitePayErrorCode(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { error?: unknown; code?: unknown; message?: unknown };
    for (const v of [parsed.error, parsed.code, parsed.message]) {
      if (typeof v === "string" && v) return v;
      if (v && typeof v === "object") {
        const inner = (v as { code?: unknown; message?: unknown }).code ??
          (v as { message?: unknown }).message;
        if (typeof inner === "string" && inner) return inner;
      }
    }
  } catch {
    // Corpo não é JSON.
  }
  return null;
}

type LinkResult =
  | { ok: true; url: string; usedKey: boolean }
  | { ok: false; httpStatus: number; code: string | null; message: string };

async function createInfinitePayLink(args: {
  handle: string;
  items: Array<{ description: string; price: number; quantity: number }>;
  orderNsu: string;
  redirectUrl: string;
  webhookUrl: string;
  useKey: boolean;
}): Promise<LinkResult> {
  const body: Record<string, unknown> = {
    handle: args.handle,
    items: args.items,
    order_nsu: args.orderNsu,
    redirect_url: args.redirectUrl,
    webhook_url: args.webhookUrl,
  };
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (args.useKey) {
    headers["X-Api-Key"] = INFINITEPAY_API_KEY;
    body.options = { single_payment: true };
  }
  let res: Response;
  try {
    res = await fetch(LINKS_URL, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (e) {
    return { ok: false, httpStatus: 0, code: "NETWORK_ERROR", message: `Falha de rede ao criar o link: ${truncate(String(e))}` };
  }
  const text = await res.text();
  if (res.ok) {
    try {
      const parsed = JSON.parse(text) as { url?: string };
      if (typeof parsed.url === "string" && parsed.url.startsWith("https://")) {
        return { ok: true, url: parsed.url, usedKey: args.useKey };
      }
    } catch {
      // Cai no erro abaixo.
    }
    return { ok: false, httpStatus: res.status, code: "INVALID_LINK_RESPONSE", message: "InfinitePay respondeu sem URL de checkout." };
  }
  return {
    ok: false,
    httpStatus: res.status,
    code: infinitePayErrorCode(text),
    message: errorMessage(text),
  };
}

// Criação do link com fallback de chave: com chave + single_payment; em
// 401/403, UMA vez sem chave e sem options. Sem chave, direto sem options.
async function createLinkWithKeyFallback(args: {
  handle: string;
  items: Array<{ description: string; price: number; quantity: number }>;
  orderNsu: string;
  redirectUrl: string;
  webhookUrl: string;
}): Promise<LinkResult & { keyPath: "with_key" | "without_key" | "no_key_configured" }> {
  if (INFINITEPAY_API_KEY) {
    const withKey = await createInfinitePayLink({ ...args, useKey: true });
    if (withKey.ok) return { ...withKey, keyPath: "with_key" };
    if (withKey.httpStatus === 401 || withKey.httpStatus === 403) {
      log("link_create_key_rejected", { nsu: args.orderNsu, http_status: withKey.httpStatus, code: withKey.code });
      const withoutKey = await createInfinitePayLink({ ...args, useKey: false });
      return { ...withoutKey, keyPath: "without_key" };
    }
    return { ...withKey, keyPath: "with_key" };
  }
  const result = await createInfinitePayLink({ ...args, useKey: false });
  return { ...result, keyPath: "no_key_configured" };
}

function linkErrorResponse(result: { httpStatus: number; code: string | null; message: string }): Response {
  if (result.code === "external_checkout_not_enabled") {
    return json({
      ok: false,
      code: "CHECKOUT_NOT_ENABLED",
      error: "Checkout Integrado não habilitado no InfinitePay (ou handle incorreta). Habilite em Vendas → Checkout → Configurações no app InfinitePay.",
    }, 502);
  }
  return json({
    ok: false,
    code: "LINK_CREATE_FAILED",
    error: `InfinitePay recusou a criação do link (HTTP ${result.httpStatus || "?"}): ${truncate(result.message, 200)}`,
  }, 502);
}

type PaymentCheckResult =
  | { ok: true; check: Record<string, unknown>; keyPath: "without_key" | "with_key" }
  | { ok: false; kind: "network" | "http5xx" | "http429" | "http4xx"; httpStatus: number; message: string };

async function paymentCheck(args: {
  handle: string;
  orderNsu: string;
  transactionNsu: string;
  slug: string;
}): Promise<PaymentCheckResult> {
  const body = buildPaymentCheckBody(args.handle, args.orderNsu, args.transactionNsu, args.slug);
  const attempts: Array<{ useKey: boolean; keyPath: "without_key" | "with_key" }> = [{ useKey: false, keyPath: "without_key" }];
  if (INFINITEPAY_API_KEY) attempts.push({ useKey: true, keyPath: "with_key" });
  // Sem chave primeiro (a doc lista só handle no corpo); em 401/403, uma
  // tentativa com a chave no header X-Api-Key.
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (attempt.useKey) headers["X-Api-Key"] = INFINITEPAY_API_KEY;
    let res: Response;
    try {
      res = await fetch(PAYMENT_CHECK_URL, { method: "POST", headers, body: JSON.stringify(body) });
    } catch (e) {
      return { ok: false, kind: "network", httpStatus: 0, message: `Falha de rede no /payment_check: ${truncate(String(e))}` };
    }
    const text = await res.text();
    if (res.ok) {
      try {
        return { ok: true, check: JSON.parse(text) as Record<string, unknown>, keyPath: attempt.keyPath };
      } catch {
        return { ok: false, kind: "http5xx", httpStatus: res.status, message: "payment_check respondeu sem JSON." };
      }
    }
    if ((res.status === 401 || res.status === 403) && i === 0 && attempts.length > 1) continue;
    if (res.status === 429) return { ok: false, kind: "http429", httpStatus: 429, message: errorMessage(text) };
    if (res.status >= 500) return { ok: false, kind: "http5xx", httpStatus: res.status, message: errorMessage(text) };
    return { ok: false, kind: "http4xx", httpStatus: res.status, message: errorMessage(text) };
  }
  return { ok: false, kind: "http4xx", httpStatus: 0, message: "payment_check sem resposta." };
}

// ---------- Banco (service role) ----------

type PendingCheckout = {
  nsu: string;
  payload: Record<string, unknown>;
  amount_cents: number;
  method: string | null;
  installments: number | null;
  pix_quantity: number | null;
  session_token: string | null;
  status: string;
  order_id: string | null;
};

async function loadPending(nsu: string): Promise<PendingCheckout | null> {
  const rows = (await restGet(
    `app_bdc2027_pending_checkouts?nsu=eq.${encodeURIComponent(nsu)}&select=nsu,payload,amount_cents,method,installments,pix_quantity,session_token,status,order_id`,
  )) as PendingCheckout[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function loadOrderByNsu(nsu: string): Promise<{ id: string; code: string; status: string; buyer_user_id: string | null } | null> {
  const rows = (await restGet(
    `app_bdc2027_orders?gateway_nsu=eq.${encodeURIComponent(nsu)}&select=id,code,status,buyer_user_id`,
  )) as Array<{ id: string; code: string; status: string; buyer_user_id: string | null }>;
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function loadOrderById(orderId: string): Promise<{ id: string; code: string; status: string; buyer_user_id: string | null } | null> {
  const rows = (await restGet(
    `app_bdc2027_orders?id=eq.${encodeURIComponent(orderId)}&select=id,code,status,buyer_user_id`,
  )) as Array<{ id: string; code: string; status: string; buyer_user_id: string | null }>;
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function loadOpenInstallments(orderId: string): Promise<Array<{ sequence: number; amount: number; status: string; method: string }>> {
  const rows = (await restGet(
    `app_bdc2027_installments?order_id=eq.${encodeURIComponent(orderId)}&select=sequence,amount,status,method&order=sequence.asc`,
  )) as Array<{ sequence: number; amount: number; status: string; method: string }>;
  return Array.isArray(rows) ? rows : [];
}

// Guarda transaction_nsu/slug DENTRO do envelope JSON do pendente (a tabela
// não tem colunas para eles — decisão documentada no cabeçalho).
async function storeGatewayRefs(nsu: string, pending: PendingCheckout, transactionNsu: string, slug: string, extra: Record<string, unknown>): Promise<void> {
  const envelope = { ...(pending.payload || {}), gateway: { transaction_nsu: transactionNsu, slug, ...extra } };
  await restPatch(
    `app_bdc2027_pending_checkouts?nsu=eq.${encodeURIComponent(nsu)}`,
    { payload: envelope },
  );
}

async function recordDuplicateEvent(orderId: string, transactionNsu: string, nsu: string, paidAmount: number | null): Promise<void> {
  await restInsert("app_bdc2027_payment_events", {
    order_id: orderId,
    event_type: "webhook_received",
    amount: paidAmount !== null ? paidAmount / 100 : null,
    gateway: "infinitepay",
    gateway_reference: `${transactionNsu}:duplicate`,
    payload: {
      source: "gateway_webhook",
      duplicate: true,
      nsu,
      transaction_nsu: transactionNsu,
      received_at: new Date().toISOString(),
      note: "Pagamento duplicado no mesmo link: pedido já confirmado para este NSU. Nada criado; revisão administrativa.",
    },
  });
}

// Caminho de confirmação compartilhado por webhook e status. Recebe o
// resultado do /payment_check (paid: true) e o pendente gravado no charge.
// Retorna { confirmed, alreadyExists, duplicate, orderId, orderCode,
// orderStatus, reason } — nunca lança para recusas de negócio da RPC.
async function confirmPaidCheckout(args: {
  nsu: string;
  pending: PendingCheckout;
  check: Record<string, unknown>;
  transactionNsu: string;
  slug: string;
}): Promise<{
  confirmed: boolean;
  alreadyExists: boolean;
  duplicate: boolean;
  orderId: string | null;
  orderCode: string | null;
  orderStatus: string | null;
  reason: string | null;
  adminReview: boolean;
}> {
  const { nsu, pending, check, transactionNsu, slug } = args;
  const paidAmount = Number(check.paid_amount);
  const expected = pending.amount_cents;
  if (!Number.isFinite(paidAmount) || paidAmount < expected) {
    log("paid_amount_below_expected", { nsu, expected_cents: expected, paid_amount: paidAmount });
    return { confirmed: false, alreadyExists: false, duplicate: false, orderId: null, orderCode: null, orderStatus: null, reason: "AMOUNT_BELOW_EXPECTED", adminReview: true };
  }

  const envelope = (pending.payload || {}) as Record<string, unknown>;
  const storedGateway = (envelope.gateway || {}) as Record<string, unknown>;
  const storedTxn = typeof storedGateway.transaction_nsu === "string" ? storedGateway.transaction_nsu : null;
  const existingOrder = await loadOrderByNsu(nsu);
  const decision = decideDuplicate(existingOrder, storedTxn, transactionNsu);
  if (decision === "already") {
    return { confirmed: true, alreadyExists: true, duplicate: false, orderId: existingOrder!.id, orderCode: existingOrder!.code, orderStatus: existingOrder!.status, reason: null, adminReview: false };
  }
  if (decision === "duplicate" && existingOrder) {
    await recordDuplicateEvent(existingOrder.id, transactionNsu, nsu, Number.isFinite(paidAmount) ? paidAmount : null);
    log("duplicate_payment_recorded", { nsu, order_id: existingOrder.id, transaction_nsu_suffix: ":duplicate" });
    return { confirmed: true, alreadyExists: true, duplicate: true, orderId: existingOrder.id, orderCode: existingOrder.code, orderStatus: existingOrder.status, reason: null, adminReview: true };
  }

  // Guarda transaction_nsu/slug no envelope antes de confirmar.
  try {
    await storeGatewayRefs(nsu, pending, transactionNsu, slug, {
      paid_amount: paidAmount,
      capture_method: typeof check.capture_method === "string" ? check.capture_method : null,
      installments: typeof check.installments === "number" ? check.installments : null,
      checked_at: new Date().toISOString(),
    });
  } catch (e) {
    // Não bloqueia a confirmação: o envelope é registro auxiliar.
    log("store_gateway_refs_failed", { nsu, error: truncate(String(e)) });
  }

  const method = resolveMethod(typeof check.capture_method === "string" ? check.capture_method : "");
  const checkInstallments = typeof check.installments === "number" ? check.installments : null;

  if (envelope.kind === "installment") {
    const orderId = envelope.order_id as string;
    const sequences = Array.isArray(envelope.sequences) ? (envelope.sequences as number[]) : [];
    // Valor por sequence, lido do servidor (nunca do webhook).
    const open = await loadOpenInstallments(orderId);
    const calc = installmentChargeAmount(open, sequences);
    for (const seq of sequences) {
      const seqAmountReais = calc ? (calc.amountsBySeq as Record<number, number>)[seq] / 100 : null;
      // Referência SEM sufixo + p_sequences=[seq]: a RPC monta o evento
      // como gateway_reference || ':seq:' || sequence (ex.: GW-XXX:seq:2).
      await rpc("bdc2027_gateway_apply_result", {
        p_order_id: orderId,
        p_reference: transactionNsu,
        p_event_type: "captured",
        p_amount: seqAmountReais,
        p_sequence: null,
        p_payload: { method: "pix" },
        p_sequences: [seq],
      });
    }
    const order = await loadOrderById(orderId);
    return { confirmed: true, alreadyExists: false, duplicate: false, orderId, orderCode: order?.code ?? null, orderStatus: order?.status ?? null, reason: null, adminReview: false };
  }

  // Novo pedido: a RPC confirma (idempotente por NSU) ou recusa sem criar
  // nada (AMOUNT_MISMATCH / ROOM_UNAVAILABLE, com auditoria no banco).
  const cart = (envelope.cart || {}) as Record<string, unknown>;
  const pendingInstallments = typeof pending.installments === "number" ? pending.installments : null;
  const pendingPixQty = typeof pending.pix_quantity === "number" ? pending.pix_quantity : 1;
  const sequences: number[] = method === "pix" && (pendingInstallments ?? 1) > 1
    ? Array.from({ length: pendingPixQty }, (_, i) => i + 1)
    : [];
  const payment = buildConfirmPayment({
    method,
    amountCents: paidAmount,
    installments: checkInstallments ?? pendingInstallments ?? 1,
    gatewayReference: transactionNsu,
    sequences,
    sessionToken: pending.session_token,
  });
  const result = (await rpc("bdc2027_confirm_order_from_payment", {
    p_nsu: nsu,
    p_payload: cart,
    p_payment: payment,
  })) as {
    ok?: boolean;
    already_exists?: boolean;
    order_id?: string;
    order_code?: string;
    order_status?: string;
    reason?: string;
    admin_review?: boolean;
  };
  if (result?.ok === false) {
    log("confirm_refused", { nsu, reason: result.reason ?? null, admin_review: result.admin_review ?? false });
    return { confirmed: false, alreadyExists: false, duplicate: false, orderId: null, orderCode: null, orderStatus: null, reason: result.reason ?? "CONFIRM_REFUSED", adminReview: result.admin_review ?? false };
  }
  return {
    confirmed: true,
    alreadyExists: result?.already_exists ?? false,
    duplicate: false,
    orderId: (result?.order_id as string) ?? null,
    orderCode: (result?.order_code as string) ?? null,
    orderStatus: (result?.order_status as string) ?? null,
    reason: null,
    adminReview: false,
  };
}

// ---------- Ações ----------

async function handleCharge(req: Request, body: Record<string, unknown>): Promise<Response> {
  const jwt = bearerJwt(req);
  if (!jwt) return json({ ok: false, code: "UNAUTHORIZED", error: "Login necessário para criar a cobrança." }, 401);
  const user = await getUserFromJwt(jwt);
  if (!user) return json({ ok: false, code: "UNAUTHORIZED", error: "Sessão inválida. Faça login de novo." }, 401);

  const settings = await loadSettings();
  const cfgErr = configError(settings.handle, settings.minhaContaUrl);
  if (cfgErr) return json({ ok: false, ...cfgErr });
  const handle = settings.handle!;
  const redirectUrl = settings.minhaContaUrl!;
  const webhookUrl = `${SUPABASE_URL}/functions/v1/${FUNCTION_SLUG}?action=webhook`;

  const nsu = body.nsu;
  if (!isValidNsu(nsu as string)) {
    return json({ ok: false, code: "INVALID_NSU", error: "NSU da cobrança inválido." }, 400);
  }
  const nsuStr = nsu as string;
  const sessionToken = typeof body.session_token === "string" ? body.session_token : null;

  // --- Parcela posterior (Minha Conta) ---
  if (body.kind === "installment") {
    const orderId = body.order_id;
    const sequencesRaw = body.sequences;
    if (typeof orderId !== "string" || !orderId) {
      return json({ ok: false, code: "INVALID_REQUEST", error: "order_id obrigatório para pagar parcela." }, 400);
    }
    if (!Array.isArray(sequencesRaw) || sequencesRaw.length === 0 || sequencesRaw.some((s) => !Number.isInteger(s) || (s as number) < 1)) {
      return json({ ok: false, code: "INVALID_REQUEST", error: "sequences deve ser uma lista de números de parcela." }, 400);
    }
    const sequences = (sequencesRaw as number[]).slice().sort((a, b) => a - b);
    const order = await loadOrderById(orderId);
    if (!order) return json({ ok: false, code: "ORDER_NOT_FOUND", error: "Pedido não encontrado." }, 404);
    if (order.buyer_user_id !== user.id) {
      return json({ ok: false, code: "FORBIDDEN", error: "Este pedido não é seu." }, 403);
    }
    if (order.status !== "partially_paid" && order.status !== "pending_payment" && order.status !== "suspended") {
      return json({ ok: false, code: "ORDER_NOT_PAYABLE", error: `Pedido ${order.status}: não há parcelas a pagar por aqui.` }, 400);
    }
    const open = await loadOpenInstallments(orderId);
    const calc = installmentChargeAmount(open, sequences);
    if (!calc) {
      return json({ ok: false, code: "INVALID_SEQUENCES", error: "Uma das parcelas pedidas não está pendente (Pix)." }, 400);
    }
    const envelope = buildPendingEnvelopeInstallment(orderId, sequences);
    const touched = (await rpc("bdc2027_pending_checkout_touch", {
      p_nsu: nsuStr,
      p_payload: envelope,
      p_amount_cents: calc.totalCents,
      p_method: "pix",
      p_installments: sequences.length,
      p_pix_quantity: sequences.length,
      p_session_token: sessionToken,
    })) as { ok?: boolean; reason?: string };
    if (touched?.ok === false) {
      return json({ ok: false, code: touched.reason === "NSU_ALREADY_FINAL" ? "NSU_ALREADY_FINAL" : "PENDING_TOUCH_FAILED", error: "Este NSU já foi finalizado." }, 409);
    }
    const items = buildInstallmentItems(order.code, sequences, calc.amountsBySeq);
    if (sumItems(items) !== calc.totalCents) {
      return json({ ok: false, code: "ITEMS_MISMATCH", error: "Soma dos itens divergiu do valor da cobrança." }, 500);
    }
    const link = await createLinkWithKeyFallback({ handle, items, orderNsu: nsuStr, redirectUrl, webhookUrl });
    log("link_created", { nsu: nsuStr, kind: "installment", order_id: orderId, amount_cents: calc.totalCents, sequences, key_path: link.keyPath, handle_configured: true });
    if (!link.ok) return linkErrorResponse(link);
    return json({ ok: true, url: link.url, nsu: nsuStr });
  }

  // --- Novo pedido ---
  const payload = body.payload as Record<string, unknown> | undefined;
  const payment = body.payment as Record<string, unknown> | undefined;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ ok: false, code: "INVALID_REQUEST", error: "payload do carrinho obrigatório." }, 400);
  }
  if (!payment || typeof payment !== "object") {
    return json({ ok: false, code: "INVALID_REQUEST", error: "payment { method, installments, pix_quantity } obrigatório." }, 400);
  }
  const method = payment.method === "card" ? "card" : payment.method === "pix" ? "pix" : null;
  if (!method) return json({ ok: false, code: "INVALID_REQUEST", error: "payment.method deve ser 'pix' ou 'card'." }, 400);
  const installmentsReq = Number.isInteger(payment.installments) ? (payment.installments as number) : 1;
  const pixQuantity = Number.isInteger(payment.pix_quantity) ? (payment.pix_quantity as number) : 1;
  if (installmentsReq < 1 || pixQuantity < 1) {
    return json({ ok: false, code: "INVALID_REQUEST", error: "installments e pix_quantity devem ser >= 1." }, 400);
  }
  if (method !== "pix" && pixQuantity !== 1) {
    return json({ ok: false, code: "INVALID_PIX_QUANTITY", error: "pix_quantity só vale para Pix parcelado." }, 400);
  }
  const buyer = payload.buyer as Record<string, unknown> | undefined;
  const buyerEmail = typeof buyer?.email === "string" ? (buyer.email as string).trim().toLowerCase() : "";
  if (!buyerEmail || buyerEmail !== user.email.trim().toLowerCase()) {
    return json({ ok: false, code: "INVALID_BUYER", error: "O e-mail do comprador tem que ser o da conta logada." }, 403);
  }
  if (!payload.package_code || typeof payload.package_code !== "string") {
    return json({ ok: false, code: "INVALID_REQUEST", error: "payload.package_code obrigatório." }, 400);
  }

  // Preço SEMPRE no servidor: cotação do catálogo + prévia do plano.
  // Nenhum valor vindo do frontend é usado. O quote também confere a
  // disponibilidade em vagas ANTES do link (18/12/2026); o session_token
  // vai no payload para a própria trava de seleção não contar contra si.
  const payloadWithToken = sessionToken
    ? { ...payload, session_token: sessionToken }
    : payload;
  let quote: Record<string, unknown>;
  try {
    quote = (await rpc("bdc2027_quote_cart", { p_payload: payloadWithToken }, {
      apikey: ANON_KEY || SERVICE_ROLE_KEY,
      token: jwt,
    })) as Record<string, unknown>;
  } catch (e) {
    return json({ ok: false, code: "INVALID_CART", error: truncate(String(e).replace(/^RPC \S+ falhou \(HTTP \d+\): /, ""), 300) }, 400);
  }
  let preview: Record<string, unknown> | null = null;
  let usedFallback = false;
  try {
    preview = (await rpc("bdc2027_preview_payment_plan_for_cart", {
      p_payload: payloadWithToken,
      p_method: method,
      p_installments: installmentsReq,
    }, { apikey: ANON_KEY || SERVICE_ROLE_KEY, token: jwt })) as Record<string, unknown>;
  } catch (e) {
    usedFallback = true;
    log("preview_fallback", { nsu: nsuStr, error: truncate(String(e), 200) });
  }
  const charge = computeChargeAmount(
    quote as never,
    preview as never,
    method,
    installmentsReq,
    pixQuantity,
  );
  if (!charge || charge.amountCents <= 0) {
    return json({ ok: false, code: "QUOTE_FAILED", error: "Não foi possível calcular o valor da cobrança no servidor." }, 500);
  }
  if (method === "pix" && charge.planInstallments > 1 && pixQuantity > charge.planInstallments) {
    return json({ ok: false, code: "INVALID_PIX_QUANTITY", error: "pix_quantity maior que o total de parcelas do plano." }, 400);
  }
  if (method !== "pix" && pixQuantity !== 1) {
    return json({ ok: false, code: "INVALID_PIX_QUANTITY", error: "pix_quantity só vale para Pix parcelado." }, 400);
  }

  // Envelope do pendente: o carrinho carrega o plano EFETIVO (installments
  // da prévia + payment_method), para a confirmação usar os mesmos valores.
  const cart = { ...payloadWithToken, installments: charge.planInstallments, payment_method: method };
  const lock = body.lock && typeof body.lock === "object" ? (body.lock as Record<string, unknown>) : null;
  const envelope = buildPendingEnvelopeNewOrder(cart, lock);
  let touched: { ok?: boolean; reason?: string };
  try {
    touched = (await rpc("bdc2027_pending_checkout_touch", {
      p_nsu: nsuStr,
      p_payload: envelope,
      p_amount_cents: charge.amountCents,
      p_method: method,
      p_installments: charge.planInstallments,
      p_pix_quantity: method === "pix" && charge.planInstallments > 1 ? pixQuantity : 1,
      p_session_token: sessionToken,
    })) as { ok?: boolean; reason?: string };
  } catch (e) {
    // Disponibilidade revalidada no touch: sem vaga, nenhum link nasce.
    return json({ ok: false, code: "ROOM_UNAVAILABLE", error: truncate(String(e).replace(/^RPC \S+ falhou \(HTTP \d+\): /, ""), 300) }, 409);
  }
  if (touched?.ok === false) {
    return json({ ok: false, code: touched.reason === "NSU_ALREADY_FINAL" ? "NSU_ALREADY_FINAL" : "PENDING_TOUCH_FAILED", error: "Este NSU já foi finalizado." }, 409);
  }

  let items: Array<{ description: string; price: number; quantity: number }>;
  try {
    items = buildItems(quote as never, charge.amountCents);
  } catch (e) {
    return json({ ok: false, code: "ITEMS_FAILED", error: truncate(String(e), 200) }, 500);
  }
  if (sumItems(items) !== charge.amountCents) {
    return json({ ok: false, code: "ITEMS_MISMATCH", error: "Soma dos itens divergiu do valor da cobrança." }, 500);
  }
  const link = await createLinkWithKeyFallback({ handle, items, orderNsu: nsuStr, redirectUrl, webhookUrl });
  log("link_created", {
    nsu: nsuStr,
    kind: "new_order",
    method,
    plan_installments: charge.planInstallments,
    pix_quantity: pixQuantity,
    amount_cents: charge.amountCents,
    total_cents: charge.totalCents,
    used_fallback: usedFallback || charge.usedFallback,
    key_path: link.keyPath,
    handle_configured: true,
    link_url_saved: link.ok,
  });
  if (!link.ok) return linkErrorResponse(link);
  return json({ ok: true, url: link.url, nsu: nsuStr });
}

async function handleWebhook(req: Request): Promise<Response> {
  const body = await readJsonBody(req);
  if (!body) {
    log("webhook_unparseable_body", {});
    return json({ ok: true, ignored: "unparseable_body" });
  }
  const parsed = parseWebhook(body);
  if (!parsed) {
    log("webhook_unparseable_body", {});
    return json({ ok: true, ignored: "unparseable_body" });
  }
  if (!parsed.orderNsu) {
    log("webhook_missing_order_nsu", {});
    return json({ ok: true, ignored: "missing_order_nsu" });
  }
  if (!canConfirmPayment(parsed)) {
    // Sem transaction_nsu/slug não há como rodar o /payment_check.
    // 200 + log: o caminho de status na Minha Conta cobre depois.
    log("webhook_missing_payment_check_fields", { nsu: parsed.orderNsu });
    return json({ ok: true, ignored: "missing_transaction_nsu_or_slug" });
  }

  const settings = await loadSettings();
  if (!settings.handle) {
    log("webhook_no_handle", { nsu: parsed.orderNsu });
    return json({ ok: true, ignored: "integration_not_configured" });
  }
  const checkResult = await paymentCheck({
    handle: settings.handle,
    orderNsu: parsed.orderNsu,
    transactionNsu: parsed.transactionNsu,
    slug: parsed.slug,
  });
  if (!checkResult.ok) {
    if (shouldRetryPaymentCheck(checkResult.kind)) {
      // Transitório (rede/5xx/429): 5xx para o aviso ser reenviado.
      log("webhook_payment_check_retryable", { nsu: parsed.orderNsu, kind: checkResult.kind, http_status: checkResult.httpStatus });
      return json({ ok: false, code: "PAYMENT_CHECK_UNAVAILABLE", error: "Confirmação indisponível no momento; o aviso será reenviado." }, 502);
    }
    // Definitivo (4xx): 200 + log; o status na Minha Conta cobre depois.
    log("webhook_payment_check_failed", { nsu: parsed.orderNsu, kind: checkResult.kind, http_status: checkResult.httpStatus });
    return json({ ok: true, ignored: "payment_check_failed" });
  }
  const check = checkResult.check;
  log("webhook_payment_check", {
    nsu: parsed.orderNsu,
    paid: check.paid === true,
    paid_amount: typeof check.paid_amount === "number" ? check.paid_amount : null,
    amount: typeof check.amount === "number" ? check.amount : null,
    capture_method: typeof check.capture_method === "string" ? check.capture_method : null,
    key_path: checkResult.keyPath,
  });
  if (check.paid !== true) {
    return json({ ok: true, paid: false, status: "pending" });
  }

  const pending = await loadPending(parsed.orderNsu);
  if (!pending) {
    const existing = await loadOrderByNsu(parsed.orderNsu);
    if (existing) {
      return json({ ok: true, paid: true, already_exists: true, order_id: existing.id, order_code: existing.code, order_status: existing.status });
    }
    log("webhook_pending_not_found", { nsu: parsed.orderNsu });
    return json({ ok: true, paid: true, confirmed: false, reason: "PENDING_NOT_FOUND" });
  }
  try {
    const result = await confirmPaidCheckout({
      nsu: parsed.orderNsu,
      pending,
      check,
      transactionNsu: parsed.transactionNsu,
      slug: parsed.slug,
    });
    if (!result.confirmed) {
      // Recusa de negócio (AMOUNT_MISMATCH / ROOM_UNAVAILABLE /
      // AMOUNT_BELOW_EXPECTED): nada criado, a RPC já auditou; 200 + log.
      // O dinheiro está com o Max no gateway; devolução manual.
      log("webhook_confirm_refused", { nsu: parsed.orderNsu, reason: result.reason, admin_review: result.adminReview });
      return json({ ok: true, paid: true, confirmed: false, reason: result.reason, admin_review: result.adminReview });
    }
    log("webhook_confirmed", {
      nsu: parsed.orderNsu,
      order_id: result.orderId,
      order_code: result.orderCode,
      order_status: result.orderStatus,
      already_exists: result.alreadyExists,
      duplicate: result.duplicate,
    });
    return json({
      ok: true,
      paid: true,
      confirmed: true,
      already_exists: result.alreadyExists,
      duplicate: result.duplicate,
      order_id: result.orderId,
      order_code: result.orderCode,
      order_status: result.orderStatus,
    });
  } catch (e) {
    // Erro transitório na confirmação (ex.: RPC fora): 5xx para o aviso
    // ser reenviado — a confirmação é idempotente por NSU.
    log("webhook_confirm_error", { nsu: parsed.orderNsu, error: truncate(String(e), 300) });
    return json({ ok: false, code: "CONFIRM_FAILED", error: "Confirmação indisponível no momento; o aviso será reenviado." }, 502);
  }
}

async function handleStatus(req: Request, body: Record<string, unknown>): Promise<Response> {
  const jwt = bearerJwt(req);
  if (!jwt) return json({ ok: false, code: "UNAUTHORIZED", error: "Login necessário para consultar o status." }, 401);
  const user = await getUserFromJwt(jwt);
  if (!user) return json({ ok: false, code: "UNAUTHORIZED", error: "Sessão inválida. Faça login de novo." }, 401);

  const nsu = body.nsu;
  if (!isValidNsu(nsu as string)) {
    return json({ ok: false, code: "INVALID_NSU", error: "NSU inválido." }, 400);
  }
  const nsuStr = nsu as string;
  const transactionNsu = typeof body.transaction_nsu === "string" ? body.transaction_nsu : null;
  const slug = typeof body.slug === "string" ? body.slug : null;

  const existing = await loadOrderByNsu(nsuStr);
  if (existing) {
    if (existing.buyer_user_id && existing.buyer_user_id !== user.id) {
      return json({ ok: false, code: "FORBIDDEN", error: "Este pedido não é seu." }, 403);
    }
    return json({ ok: true, paid: true, order_id: existing.id, order_code: existing.code, order_status: existing.status });
  }

  if (!transactionNsu || !slug) {
    return json({ ok: true, paid: false, status: "pending" });
  }

  // Retorno do gateway: os parâmetros da URL NÃO liberam o pedido — só o
  // /payment_check com paid: true, pelo MESMO caminho do webhook.
  const settings = await loadSettings();
  if (!settings.handle) {
    return json({ ok: false, code: "INTEGRATION_NOT_CONFIGURED", error: "InfinitePay não configurado." }, 502);
  }
  const checkResult = await paymentCheck({
    handle: settings.handle,
    orderNsu: nsuStr,
    transactionNsu,
    slug,
  });
  if (!checkResult.ok) {
    if (shouldRetryPaymentCheck(checkResult.kind)) {
      return json({ ok: false, code: "PAYMENT_CHECK_UNAVAILABLE", error: "Confirmação indisponível no momento. Tente de novo." }, 502);
    }
    return json({ ok: true, paid: false, status: "pending" });
  }
  if (checkResult.check.paid !== true) {
    return json({ ok: true, paid: false, status: "pending" });
  }
  const pending = await loadPending(nsuStr);
  if (!pending) {
    return json({ ok: true, paid: true, confirmed: false, reason: "PENDING_NOT_FOUND" });
  }
  try {
    const result = await confirmPaidCheckout({
      nsu: nsuStr,
      pending,
      check: checkResult.check,
      transactionNsu,
      slug,
    });
    if (!result.confirmed) {
      return json({ ok: true, paid: true, confirmed: false, reason: result.reason, admin_review: result.adminReview });
    }
    return json({
      ok: true,
      paid: true,
      confirmed: true,
      already_exists: result.alreadyExists,
      duplicate: result.duplicate,
      order_id: result.orderId,
      order_code: result.orderCode,
      order_status: result.orderStatus,
    });
  } catch (e) {
    log("status_confirm_error", { nsu: nsuStr, error: truncate(String(e), 300) });
    return json({ ok: false, code: "CONFIRM_FAILED", error: "Confirmação indisponível no momento. Tente de novo." }, 502);
  }
}

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (req.method !== "POST") {
      return json({ error: "Método não permitido." }, 405);
    }
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return json({ ok: false, code: "MISCONFIGURED", error: "SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausente no ambiente da função." }, 500);
    }
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "";
    if (action === "charge") {
      const body = await readJsonBody(req);
      if (!body) return json({ ok: false, code: "INVALID_REQUEST", error: "Corpo JSON obrigatório." }, 400);
      return await handleCharge(req, body);
    }
    if (action === "webhook") {
      return await handleWebhook(req);
    }
    if (action === "status") {
      const body = await readJsonBody(req);
      if (!body) return json({ ok: false, code: "INVALID_REQUEST", error: "Corpo JSON obrigatório." }, 400);
      return await handleStatus(req, body);
    }
    return json({ ok: false, code: "UNKNOWN_ACTION", error: "Ação desconhecida. Use ?action=charge, ?action=webhook ou ?action=status." }, 400);
  } catch (e) {
    console.error("app_bdc2027_infinitepay falhou:", e);
    return json({ ok: false, code: "INTERNAL_ERROR", error: "Falha interna. Verifique os logs da função." }, 500);
  }
}

if (typeof Deno !== "undefined") {
  Deno.serve(handler);
}
