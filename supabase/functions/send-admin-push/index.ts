/**
 * send-admin-push — Web Push do painel admin (19/12/2026).
 * Fila: app_bdc2027_admin_push_events/deliveries (dedupe no banco).
 * Chamada pelo pg_net na hora do fato e pelo cron de 1 minuto, sempre
 * com x-cron-secret. VAPID nos secrets: VAPID_PUBLIC_KEY,
 * VAPID_PRIVATE_KEY (d cru base64url), VAPID_SUBJECT.
 * Criptografia RFC 8291 (aes128gcm) + JWT VAPID ES256, sem dependências.
 */
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@rotalatina.com.br";

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function secretsEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4);
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64url(bytes: Uint8Array): string {
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0; for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
async function rpc(fn: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`RPC ${fn} HTTP ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

let vapidKey: CryptoKey | null = null;
async function getVapidKey(): Promise<CryptoKey> {
  if (vapidKey) return vapidKey;
  const pub = b64urlToBytes(VAPID_PUBLIC);
  const jwk = {
    kty: "EC", crv: "P-256",
    x: bytesToB64url(pub.slice(1, 33)), y: bytesToB64url(pub.slice(33, 65)),
    d: VAPID_PRIVATE, ext: true,
  };
  vapidKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return vapidKey;
}
async function vapidHeader(endpoint: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = bytesToB64url(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = bytesToB64url(new TextEncoder().encode(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUBJECT,
  })));
  const unsigned = `${header}.${payload}`;
  const sig = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, await getVapidKey(), new TextEncoder().encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64url(sig)}, k=${VAPID_PUBLIC}`;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info }, key, len * 8));
}

async function encryptPayload(plaintext: Uint8Array, p256dh: string, auth: string): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(p256dh);
  const authSecret = b64urlToBytes(auth);
  const asKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const keyInfo = concat(new TextEncoder().encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const padded = concat(plaintext, new Uint8Array([2])); // delimitador final RFC 8291
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

type Delivery = {
  delivery_id: string; title: string; body: string; url: string; tag: string;
  endpoint: string; p256dh: string; auth: string;
};

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    if (req.method !== "POST") return json({ error: "Use POST." }, 405);
    if (!CRON_SECRET || !secretsEqual(req.headers.get("x-cron-secret") ?? "", CRON_SECRET)) {
      return json({ error: "Não autorizado." }, 401);
    }
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !VAPID_PUBLIC || !VAPID_PRIVATE) {
      return json({ error: "Segredos do push não configurados." }, 500);
    }
    const dispatch = await rpc("bdc2027_admin_push_dispatch", { p_limit: 20 });
    const deliveries: Delivery[] = Array.isArray(dispatch?.deliveries) ? dispatch.deliveries : [];
    let sent = 0, failed = 0, gone = 0;
    for (const d of deliveries) {
      try {
        const payload = new TextEncoder().encode(JSON.stringify({
          title: d.title, body: d.body, url: d.url, tag: d.tag,
        }));
        const encrypted = await encryptPayload(payload, d.p256dh, d.auth);
        const res = await fetch(d.endpoint, {
          method: "POST",
          headers: {
            Authorization: await vapidHeader(d.endpoint),
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            TTL: "86400", Urgency: "high", Topic: (d.tag || "rotalatina-admin").slice(0, 32),
          },
          body: encrypted,
        });
        if (res.status === 201 || res.status === 200 || res.status === 202) {
          await rpc("bdc2027_admin_push_finish", { p_delivery_id: d.delivery_id, p_outcome: "sent" });
          sent++;
        } else if (res.status === 404 || res.status === 410) {
          await rpc("bdc2027_admin_push_finish", { p_delivery_id: d.delivery_id, p_outcome: "gone", p_error: `HTTP ${res.status}` });
          gone++;
        } else {
          const text = (await res.text()).slice(0, 300);
          await rpc("bdc2027_admin_push_finish", { p_delivery_id: d.delivery_id, p_outcome: "failed", p_error: `HTTP ${res.status} ${text}` });
          failed++;
        }
      } catch (e) {
        try {
          await rpc("bdc2027_admin_push_finish", {
            p_delivery_id: d.delivery_id, p_outcome: "failed",
            p_error: String((e as Error)?.message ?? e).slice(0, 300),
          });
        } catch (_) { /* próxima rodada tenta de novo */ }
        failed++;
      }
    }
    return json({ ok: true, deliveries: deliveries.length, sent, failed, gone });
  } catch (e) {
    console.error("send-admin-push", e);
    return json({ error: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
