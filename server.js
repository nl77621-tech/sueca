import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-generator';
import { Room } from './shared/room.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(root, 'data');
const SCALE = Number(process.env.TIME_SCALE || 1);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

/* ---------- tables ---------- */
const rooms = new Map();
const conns = new Map(); // `${code}:${token}` -> socket
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(c)); return c; };

function wire(code) {
  return {
    timeScale: SCALE,
    send(i, m) {
      const p = rooms.get(code)?.s.seats[i];
      const ws = p?.token && conns.get(`${code}:${p.token}`);
      if (ws?.readyState === 1) ws.send(JSON.stringify(m));
    },
    onChange: saveSoon,
  };
}

let saveT = null;
function saveSoon() { saveT ||= setTimeout(save, 1500); }
function save() {
  clearTimeout(saveT); saveT = null;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    const f = path.join(DATA, 'tables.json');
    fs.writeFileSync(f + '.tmp', JSON.stringify([...rooms.values()]));
    fs.renameSync(f + '.tmp', f);
  } catch (e) { console.error('save failed:', e.message); }
}
try {
  for (const d of JSON.parse(fs.readFileSync(path.join(DATA, 'tables.json'), 'utf8'))) rooms.set(d.code, Room.restore(d, wire(d.code)));
  console.log(`restored ${rooms.size} table(s)`);
} catch { /* first run */ }

setInterval(() => {
  const now = Date.now();
  for (const [c, r] of rooms) {
    const idle = now - r.s.touched;
    if (!r.anyLive() && idle > (r.s.phase === 'lobby' ? 2 : 24) * 3600e3) { clearTimeout(r.timer); rooms.delete(c); saveSoon(); }
  }
}, 300e3).unref();

/* ---------- files ---------- */
const cache = new Map();
function file(p) {
  if (cache.has(p)) return cache.get(p);
  const body = fs.readFileSync(p), ext = path.extname(p);
  const zip = /\.(html|js|css|svg|webmanifest)$/.test(p) ? zlib.gzipSync(body) : null;
  const f = { body, zip, type: MIME[ext] || 'application/octet-stream', tag: `"${crypto.createHash('sha1').update(body).digest('base64url').slice(0, 16)}"` };
  if (process.env.NODE_ENV === 'production') cache.set(p, f);
  return f;
}
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws: wss:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p; try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  const out = (code, type, body, h = {}) => { res.writeHead(code, { ...SEC, 'Content-Type': type, ...h }); res.end(req.method === 'HEAD' ? undefined : body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return out(405, 'text/plain', 'Method not allowed');
  if (p === '/health') return out(200, 'application/json', JSON.stringify({ ok: true, tables: rooms.size, players: conns.size }));
  if (p === '/check') p = '/check.html';
  const origin = `${/^(localhost|127\.)/.test(req.headers.host || '') ? 'http' : 'https'}://${String(req.headers.host || '').replace(/[^\w.:-]/g, '')}`;
  const qr = p.match(/^\/qr\/([A-Z]{5})\.svg$/);
  if (qr) {
    const q = qrcode(0, 'M'); q.addData(`${origin}/t/${qr[1]}${/^[0-3]$/.test(url.searchParams.get('s') || '') ? `?s=${url.searchParams.get('s')}` : ''}`); q.make();
    return out(200, 'image/svg+xml', q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }));
  }
  const table = /^\/t\/[A-Za-z]{5}\/?$/.test(p);
  if (p === '/' || table) {
    const f = file(path.join(root, 'public/index.html'));
    return out(200, f.type, f.body.toString().replaceAll('__ORIGIN__', origin), { 'Cache-Control': 'no-cache' });
  }
  const base = p.startsWith('/shared/') ? root : path.join(root, 'public');
  const full = path.normalize(path.join(base, p));
  if (!full.startsWith(base + path.sep) || p.includes('\0')) return out(404, 'text/plain', 'Not found');
  let f; try { f = file(full); } catch { return out(404, 'text/plain', 'Not found'); }
  const h = { ETag: f.tag, 'Cache-Control': /woff2|png/.test(full) ? 'public, max-age=604800' : 'no-cache', Vary: 'Accept-Encoding' };
  if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
  if (f.zip && /gzip/.test(req.headers['accept-encoding'] || '')) return out(200, f.type, f.zip, { ...h, 'Content-Encoding': 'gzip' });
  out(200, f.type, f.body, h);
});

// Relay passes are short-lived and only handed to people sitting at a table.
function iceFor(token) {
  const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const { TURN_URL, TURN_SECRET } = process.env;
  if (TURN_URL && TURN_SECRET) {
    const username = `${Math.floor(Date.now() / 1000) + 12 * 3600}:${crypto.createHash('sha256').update(token).digest('hex').slice(0, 12)}`;
    ice.push({ urls: TURN_URL.split(','), username, credential: crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64') });
  }
  return ice;
}

/* ---------- live play ---------- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  let room = null, token = null, budget = 60, misses = 0;
  ws.alive = true;
  const refill = setInterval(() => { budget = Math.min(120, budget + 25); }, 1000);
  const say = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
  const seat = () => room ? room.s.seats.findIndex(p => p && p.token === token) : -1;
  const leave = gone => {
    if (!room) return;
    const k = `${room.code}:${token}`;
    if (conns.get(k) === ws) { conns.delete(k); const i = seat(); if (i >= 0) room.drop(i, gone); }
    room = null;
  };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    if (--budget < 0) return ws.close(1008, 'slow down');
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return say({ t: 'pong' });
    if (m.t === 'create' || m.t === 'join') {
      if (typeof m.token !== 'string' || !/^[\w-]{16,64}$/.test(m.token)) return;
      let r;
      if (m.t === 'create') {
        if (rooms.size > 3000) return say({ t: 'err', e: 'busy' });
        const code = newCode(); r = new Room({ code, ...wire(code) }); rooms.set(code, r);
      } else {
        r = rooms.get(String(m.code || '').toUpperCase());
        if (!r) { if (++misses > 12) ws.close(1008, 'too many tries'); return say({ t: 'err', e: 'notfound' }); }
      }
      if (room && room !== r) leave(true);
      const k = `${r.code}:${m.token}`, old = conns.get(k);
      conns.set(k, ws);
      room = r; token = m.token;
      if (r.join({ name: m.name, av: m.av, token, seat: m.seat }) < 0) { conns.delete(k); room = null; return say({ t: 'err', e: 'full' }); }
      if (old && old !== ws) { old.send(JSON.stringify({ t: 'err', e: 'elsewhere' })); old.close(4000); }
      return;
    }
    if (!room) return;
    if (m.t === 'leave') { leave(true); return say({ t: 'left' }); }
    const i = seat();
    if (i >= 0 && m.t === 'ice') return say({ t: 'ice', ice: iceFor(token) });
    if (i >= 0) room.handle(i, m);
  });
  ws.on('close', () => { clearInterval(refill); leave(false); });
});
const beat = setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 12000);

server.listen(PORT, () => console.log(`Sueca on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { save(); clearInterval(beat); for (const ws of wss.clients) ws.close(1012); setTimeout(() => process.exit(0), 300); });
