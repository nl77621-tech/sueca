// Web Push without extra packages: VAPID (RFC 8292) and aes128gcm encryption (RFC 8291) with Node's own crypto.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(String(s), 'base64url');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

// Only the browsers' own push services: the server never posts to an address a phone made up.
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export function cleanSub(sub) {
  try {
    if (!sub || typeof sub !== 'object') return null;
    const u = new URL(String(sub.endpoint));
    if (u.protocol !== 'https:' || u.username || u.password || u.port || !HOSTS.test(u.hostname) || sub.endpoint.length > 1024) return null;
    const p256dh = unb64u(sub.keys?.p256dh), auth = unb64u(sub.keys?.auth);
    if (p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return null;
    return { endpoint: u.href, keys: { p256dh: b64u(p256dh), auth: b64u(auth) } };
  } catch { return null; }
}

// Keys: from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY if set, otherwise made once and kept next to the saved tables.
export function vapidKeys(dir) {
  const env = process.env;
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { pub: env.VAPID_PUBLIC_KEY, priv: env.VAPID_PRIVATE_KEY };
  const f = path.join(dir, 'vapid.json');
  try { const k = JSON.parse(fs.readFileSync(f, 'utf8')); if (k.pub && k.priv) return k; } catch { /* first run */ }
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const k = { pub: b64u(ecdh.getPublicKey()), priv: b64u(ecdh.getPrivateKey()) };
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(k), { mode: 0o600 }); } catch (e) { console.error('could not keep push keys:', e.message); }
  return k;
}

function signingKey({ pub, priv }) {
  const P = unb64u(pub);
  return crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64u(P.subarray(1, 33)), y: b64u(P.subarray(33, 65)), d: priv } });
}

export function vapidAuth(endpoint, keys, subject, now = Date.now()) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: signingKey(keys), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.pub}`;
}

// RFC 8291. salt and the sender's key pair can be passed in only so the RFC's worked example can be checked.
export function encrypt(sub, text, { salt = crypto.randomBytes(16), ecdh } = {}) {
  if (!ecdh) { ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); }
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth), as = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(ua);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const sealed = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([as.length]), as, sealed]);
}

// Resolves to the push service's status code, or 0 if it could not be reached.
export async function sendPush(sub, data, { keys, subject, ttl = 60, topic } = {}) {
  const headers = {
    TTL: String(ttl), Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    Authorization: vapidAuth(sub.endpoint, keys, subject),
  };
  if (topic) headers.Topic = topic;
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', headers, body: encrypt(sub, JSON.stringify(data)), signal: AbortSignal.timeout(10000), redirect: 'error' });
    return r.status;
  } catch { return 0; }
}
