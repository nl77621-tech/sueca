import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-generator';
import { Room } from './shared/room.js';
import { Tour } from './shared/tourney.js';
import { vapidKeys, sendPush, cleanSub } from './push.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(root, 'data');
const SCALE = Number(process.env.TIME_SCALE || 1);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

/* ---------- tables ---------- */
const rooms = new Map();
const tours = new Map(); // tournaments share the same kind of code as tables
const lookers = new Map(); // table code -> sockets watching it
const conns = new Map(); // `${code}:${token}` -> socket
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(c) || tours.has(c)); return c; };

function wire(code) {
  return {
    timeScale: SCALE,
    send(i, m) {
      const p = rooms.get(code)?.s.seats[i];
      const ws = p?.token && conns.get(`${code}:${p.token}`);
      if (ws?.readyState === 1) ws.send(JSON.stringify(m));
    },
    onChange: r => { saveSoon(); nudge(r); if (r.s.tour) tours.get(r.s.tour.code)?.score(r.s.tour.match, r.wins(), r.games()); },
    canPing: p => subs.has(p.token),
    watch(make) { const w = lookers.get(code); if (!w?.size) return; const m = JSON.stringify(make()); for (const ws of w) if (ws.readyState === 1) ws.send(m); },
    onOver: matchOver,
  };
}

/* ---------- tournaments ---------- */
const TOUR_HOOKS = code => ({
  send(token, m) { const ws = conns.get(`${code}:${token}`); if (ws?.readyState === 1) ws.send(JSON.stringify(m.t === 'tour' ? { ...m, at: ws.where?.() || null } : m)); },
  open(match, seats, T) { // a round is starting: set a table, and bring over everyone who is here
    const c = newCode(), o = T.s.opts, names = [match.a, match.b].map(id => T.teamName(id));
    const r = Room.match({ code: c, ...wire(c), seats, opts: { level: o.level, clock: o.clock, signals: o.signals, renuncia: o.renuncia, tie: o.tie, count: o.count, speed: seats.every(p => p.bot) ? 'fast' : 'normal' }, tour: { code, match: match.id, need: o.best === 3 ? 2 : 1, names, label: T.label(match) } });
    rooms.set(c, r); r.newHand();
    for (const p of seats) if (p.token) { const ws = conns.get(`${code}:${p.token}`); if (ws) ws.sit(r); }
    return c;
  },
  close(c) { const r = rooms.get(c); if (r) clearTable(r); },
  soon(tokens) { for (const k of tokens) callUp(code, k); },
  onChange: () => saveSoon(),
});
function matchOver(r) {
  const T = tours.get(r.s.tour.code), w = r.wins(), g = r.games(); clearTable(r);
  T?.result(r.s.tour.match, w[1] > w[0] ? 1 : 0, w, g);
}
function clearTable(r) { // everyone goes back to the bracket
  clearTimeout(r.timer); rooms.delete(r.code); pinged.delete(r.code);
  for (const p of r.s.seats) if (p?.token) { const k = `${r.code}:${p.token}`, ws = conns.get(k); conns.delete(k); ws?.stand(r); }
  for (const ws of lookers.get(r.code) || []) ws.stand(r);
  lookers.delete(r.code); saveSoon();
}
const activeRoom = (T, token) => [...rooms.values()].find(r => r.s.tour?.code === T.code && r.s.seats.some(p => p.token === token));

let saveT = null;
function saveSoon() { saveT ||= setTimeout(save, 1500); }
function save() {
  clearTimeout(saveT); saveT = null;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    const f = path.join(DATA, 'tables.json');
    fs.writeFileSync(f + '.tmp', JSON.stringify([...rooms.values()]));
    fs.renameSync(f + '.tmp', f);
    const g = path.join(DATA, 'tours.json');
    fs.writeFileSync(g + '.tmp', JSON.stringify([...tours.values()]));
    fs.renameSync(g + '.tmp', g);
  } catch (e) { console.error('save failed:', e.message); }
}
try {
  for (const d of JSON.parse(fs.readFileSync(path.join(DATA, 'tables.json'), 'utf8'))) rooms.set(d.code, Room.restore(d, wire(d.code)));
  console.log(`restored ${rooms.size} table(s)`);
} catch { /* first run */ }
try {
  for (const d of JSON.parse(fs.readFileSync(path.join(DATA, 'tours.json'), 'utf8'))) tours.set(d.code, Tour.restore(d, { hooks: TOUR_HOOKS(d.code), timeScale: SCALE }));
  console.log(`restored ${tours.size} tournament(s)`);
} catch { /* none yet */ }

/* ---------- turn pings ---------- */
// Each phone that switched them on in Settings: its player token -> its push subscription and language.
const VAPID = vapidKeys(DATA);
const subs = new Map();
const subsFile = path.join(DATA, 'push.json');
try { for (const [k, v] of JSON.parse(fs.readFileSync(subsFile, 'utf8'))) subs.set(k, v); } catch { /* none yet */ }
let subsT = null;
function saveSubs() {
  clearTimeout(subsT);
  subsT = setTimeout(() => { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(subsFile + '.tmp', JSON.stringify([...subs])); fs.renameSync(subsFile + '.tmp', subsFile); } catch (e) { console.error('push save failed:', e.message); } }, 500);
}
let site = process.env.VAPID_SUBJECT || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '');
const pinged = new Map(); // table code -> the turn already pinged
const PING = {
  en: (c, n) => `Your turn at table ${c}.${n ? ` A bot plays for you in ${n} seconds.` : ''}`,
  pt: (c, n) => `É a tua vez na mesa ${c}.${n ? ` Um bot joga por ti daqui a ${n} segundos.` : ''}`,
};
// Ping whoever is up, once per turn, if they are away: app in the background, or just dropped off.
function nudge(room) {
  const s = room.s;
  if (s.phase !== 'play' || s.paused || s.turn < 0) return;
  const p = s.seats[s.turn], sub = p && !p.bot && subs.get(p.token);
  if (!sub) return;
  const away = p.on ? conns.get(`${room.code}:${p.token}`)?.away : !p.missed && s.deadline > 0;
  const key = `${s.handNo}:${s.played.length}:${s.turn}`;
  if (!away || pinged.get(room.code) === key) return;
  pinged.set(room.code, key);
  const n = s.deadline > 0 ? Math.round(s.deadline / 1000) : 0;
  const data = { title: 'Sueca', body: (PING[sub.lang] || PING.en)(room.code, n), url: `/t/${room.s.tour?.code || room.code}`, tag: `turn-${room.code}` };
  sendPush(sub.sub, data, { keys: VAPID, subject: site || 'mailto:sueca@example.com', ttl: Math.max(30, n + 10), topic: `turn${room.code}` }).then(code => {
    if (code === 404 || code === 410) { if (subs.get(p.token) === sub) { subs.delete(p.token); saveSubs(); } }
    else if (code < 200 || code > 299) console.error(`turn ping not delivered (${code || 'no answer'})`);
  });
}

// Your round is about to start, and you are not looking.
const CALL = { en: n => [n || 'Sueca', 'Your next round is about to start. Come to the table!'], pt: n => [n || 'Sueca', 'A tua próxima ronda está quase a começar. Vem para a mesa!'] };
function callUp(code, token) {
  const sub = subs.get(token), ws = conns.get(`${code}:${token}`); if (!sub || (ws && !ws.away)) return;
  const [title, body] = (CALL[sub.lang] || CALL.en)(tours.get(code)?.s.name);
  sendPush(sub.sub, { title, body, url: `/t/${code}`, tag: `turn-${code}` }, { keys: VAPID, subject: site || 'mailto:sueca@example.com', ttl: 60, topic: `call${code}` }).then(c => { if ((c === 404 || c === 410) && subs.get(token) === sub) { subs.delete(token); saveSubs(); } });
}
// After a restart, tournaments pick up where they were.
for (const T of tours.values()) T.wakeUp(c => rooms.has(c));
for (const r of [...rooms.values()]) if (r.s.tour) { if (tours.get(r.s.tour.code)?.s.matches.some(m => m.room === r.code)) r.arm(); else rooms.delete(r.code); }
setInterval(() => { for (const T of tours.values()) if (T.s.phase !== 'running' || T.anyLive()) T.checkHost(); }, 20000).unref();

setInterval(() => {
  const now = Date.now();
  for (const [c, T] of tours) if (!T.anyLive() && now - T.s.touched > (T.s.phase === 'running' ? 6 : 24) * 3600e3) { if (T.s.phase === 'running') T.end(null, true); clearTimeout(T.timer); tours.delete(c); saveSoon(); }
  for (const [c, r] of rooms) {
    const idle = now - r.s.touched;
    if (!r.s.tour && !r.anyLive() && idle > (r.s.phase === 'lobby' ? 2 : 24) * 3600e3) { clearTimeout(r.timer); rooms.delete(c); pinged.delete(c); saveSoon(); }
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
  if (p === '/health') return out(200, 'application/json', JSON.stringify({ ok: true, tables: rooms.size, tournaments: tours.size, players: new Set(conns.values()).size }));
  if (p === '/check') p = '/check.html';
  const origin = `${/^(localhost|127\.)/.test(req.headers.host || '') ? 'http' : 'https'}://${String(req.headers.host || '').replace(/[^\w.:-]/g, '')}`;
  if (p === '/push.json') { if (!site && origin.startsWith('https://')) site = origin; return out(200, 'application/json', JSON.stringify({ key: VAPID.pub }), { 'Cache-Control': 'no-cache' }); }
  const qr = p.match(/^\/qr\/([A-Z]{5})\.svg$/);
  if (qr) {
    const q = qrcode(0, 'M'); q.addData(`${origin}/t/${qr[1]}${/^[0-3]$/.test(url.searchParams.get('s') || '') ? `?s=${url.searchParams.get('s')}` : ''}`); q.make();
    return out(200, 'image/svg+xml', q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }));
  }
  const what = p.match(/^\/what\/([A-Z]{5})$/); // so an invite can say what it is for
  if (what) { const T = tours.get(what[1]); return out(200, 'application/json', JSON.stringify(T ? { kind: 'tour', name: T.s.name, host: T.person(T.s.host)?.name || '' } : { kind: rooms.has(what[1]) && !rooms.get(what[1]).s.tour ? 'table' : 'none' }), { 'Cache-Control': 'no-store' }); }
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
  let room = null, tour = null, looking = null, token = null, budget = 60, misses = 0;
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
  const unlook = () => { if (looking) { lookers.get(looking.code)?.delete(ws); looking = null; } };
  const quit = gone => { // out of the tournament altogether
    unlook(); leave(gone);
    if (!tour) return;
    const k = `${tour.code}:${token}`, T = tour; tour = null;
    if (conns.get(k) === ws) { conns.delete(k); T.drop(token, gone); }
  };
  ws.where = () => (room || looking)?.code;
  ws.sit = r => { unlook(); if (room && room !== r) leave(false); room = r; conns.set(`${r.code}:${token}`, ws); r.join({ token, coach: tour?.person(token)?.coach }); };
  ws.stand = r => { if (room === r) room = null; if (looking === r) looking = null; };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    if (--budget < 0) return ws.close(1008, 'slow down');
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return say({ t: 'pong' });
    if (m.t === 'create' || m.t === 'join') {
      if (typeof m.token !== 'string' || !/^[\w-]{16,64}$/.test(m.token)) return;
      const T = m.t === 'create' ? null : tours.get(String(m.code || '').toUpperCase());
      if (T || (m.t === 'create' && m.tour)) {
        let q = T;
        if (!q) { if (tours.size > 500) return say({ t: 'err', e: 'busy' }); const code = newCode(); q = new Tour({ code, hooks: TOUR_HOOKS(code), timeScale: SCALE }); tours.set(code, q); }
        if (tour !== q || token !== m.token) quit(true);
        token = m.token; const k = `${q.code}:${token}`, old = conns.get(k);
        conns.set(k, ws); tour = q;
        if (old && old !== ws) { old.moved?.(); old.send(JSON.stringify({ t: 'err', e: 'elsewhere' })); old.close(4000); }
        const mine = activeRoom(q, token); if (mine && room !== mine) ws.sit(mine);
        if (!q.join({ name: m.name, av: m.av, token, coach: m.coach })) { conns.delete(k); tour = null; return say({ t: 'err', e: 'full' }); }
        return;
      }
      let r;
      if (m.t === 'create') {
        if (rooms.size > 3000) return say({ t: 'err', e: 'busy' });
        const code = newCode(); r = new Room({ code, ...wire(code) }); rooms.set(code, r);
      } else {
        r = rooms.get(String(m.code || '').toUpperCase()); if (r?.s.tour) r = null;
        if (!r) { if (++misses > 12) ws.close(1008, 'too many tries'); return say({ t: 'err', e: 'notfound' }); }
      }
      if (tour) quit(true);
      if (room && room !== r) leave(true);
      const k = `${r.code}:${m.token}`, old = conns.get(k);
      conns.set(k, ws);
      room = r; token = m.token;
      if (r.join({ name: m.name, av: m.av, token, seat: m.seat, coach: m.coach }) < 0) { conns.delete(k); room = null; return say({ t: 'err', e: 'full' }); }
      if (old && old !== ws) { old.send(JSON.stringify({ t: 'err', e: 'elsewhere' })); old.close(4000); }
      return;
    }
    if (!room && !tour) return;
    if (m.t === 'leave') { quit(true); return say({ t: 'left' }); }
    if (tour && m.t === 'tour') return tour.handle(token, m);
    if (tour && m.t === 'look') { // watch another table while you are not playing
      if (room) return;
      const x = tour.s.matches.find(q => q.id === m.match), r = x?.room && rooms.get(x.room); if (!r) return;
      unlook(); looking = r; if (!lookers.has(r.code)) lookers.set(r.code, new Set()); lookers.get(r.code).add(ws);
      return say(r.snapshot(0, true));
    }
    if (tour && m.t === 'unlook') { unlook(); return say({ ...tour.view(token), at: ws.where() || null }); }
    const i = seat();
    if (i >= 0 && m.t === 'ice') return say({ t: 'ice', ice: iceFor(token) });
    if (m.t === 'vis') { ws.away = !!m.h; if (i >= 0) nudge(room); return; }
    if (m.t === 'push') { // switched on or off in Settings on this phone
      const sub = m.sub === null ? null : cleanSub(m.sub);
      if (sub) subs.set(token, { sub, lang: m.lang === 'pt' ? 'pt' : 'en', at: Date.now() }); else if (m.sub === null) subs.delete(token); else return;
      if (subs.size > 20000) subs.delete(subs.keys().next().value);
      saveSubs(); return;
    }
    if (i >= 0) { room.handle(i, m); if (tour && m.t === 'coach') { const p = tour.person(token); if (p) p.coach = !!m.on; } }
  });
  ws.moved = () => { room = tour = null; unlook(); };
  ws.on('close', () => { clearInterval(refill); quit(false); });
});
const beat = setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 12000);

server.listen(PORT, () => console.log(`Sueca on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { save(); clearInterval(beat); for (const ws of wss.clients) ws.close(1012); setTimeout(() => process.exit(0), 300); });
