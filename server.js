import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-generator';
import { Room, cleanName } from './shared/room.js';
import { Tour } from './shared/tourney.js';
import { vapidKeys, sendPush, cleanSub } from './push.js';
import { Crew, okToken, idOf } from './crew.js';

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
    onChange: r => { saveSoon(); nudge(r); together(r); playing(r); if (r.s.tour) tours.get(r.s.tour.code)?.score(r.s.tour.match, r.wins(), r.games()); },
    canPing: p => subs.has(p.token),
    watch(make) { const w = lookers.get(code); if (!w?.size) return; const m = JSON.stringify(make()); for (const ws of w) if (ws.readyState === 1) ws.send(m); },
    eyes: () => [...lookers.get(code) || []].map(w => w.nick).filter(Boolean),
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

/* ---------- notifications ---------- */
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
// One place for every notification. Tells how it went, and forgets phones that are gone.
function ping(token, data, { ttl, topic }) {
  const sub = subs.get(token); if (!sub) return Promise.resolve(false);
  return sendPush(sub.sub, data, { keys: VAPID, subject: site || 'mailto:sueca@example.com', ttl, topic }).then(code => {
    if (code === 404 || code === 410) { if (subs.get(token) === sub) { subs.delete(token); saveSubs(); } }
    else if (code < 200 || code > 299) console.error(`notification not delivered (${code || 'no answer'})`);
    return code >= 200 && code < 300;
  });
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
  if (!sub || sub.turn === false) return;
  const away = p.on ? conns.get(`${room.code}:${p.token}`)?.away : !p.missed && s.deadline > 0;
  const key = `${s.handNo}:${s.played.length}:${s.turn}`;
  if (!away || pinged.get(room.code) === key) return;
  pinged.set(room.code, key);
  const n = s.deadline > 0 ? Math.round(s.deadline / 1000) : 0;
  const data = { title: 'Sueca', body: (PING[sub.lang] || PING.en)(room.code, n), url: `/t/${room.s.tour?.code || room.code}`, tag: `turn-${room.code}` };
  ping(p.token, data, { ttl: Math.max(30, n + 10), topic: `turn${room.code}` });
}

// Your round is about to start, and you are not looking.
const CALL = { en: n => [n || 'Sueca', 'Your next round is about to start. Come to the table!'], pt: n => [n || 'Sueca', 'A tua próxima ronda está quase a começar. Vem para a mesa!'] };
function callUp(code, token) {
  const sub = subs.get(token), ws = conns.get(`${code}:${token}`); if (!sub || (ws && !ws.away)) return;
  const [title, body] = (CALL[sub.lang] || CALL.en)(tours.get(code)?.s.name);
  ping(token, { title, body, url: `/t/${code}`, tag: `turn-${code}` }, { ttl: 60, topic: `call${code}` });
}

/* ---------- who's up for a game? ---------- */
const crewFile = path.join(DATA, 'crew.json');
let crewT = null, crewWas = [];
try { crewWas = JSON.parse(fs.readFileSync(crewFile, 'utf8')); } catch { /* first run */ }
const saveCrew = () => { clearTimeout(crewT); crewT = null; try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(crewFile + '.tmp', JSON.stringify({ people: crew.toJSON(), moves: [...crew.moves] }), { mode: 0o600 }); fs.renameSync(crewFile + '.tmp', crewFile); } catch (e) { console.error('crew save failed:', e.message); } };
const sockets = token => [...wss.clients].filter(w => w.readyState === 1 && w.token?.() === token);
const crew = new Crew({ saved: crewWas.people || [], reach: t => !!subs.get(t)?.calls, live: t => sockets(t).some(w => !w.away), onChange: () => { crewT ||= setTimeout(saveCrew, 1500); } });
for (const [k, m] of crewWas.moves || []) crew.moves.set(k, m);
const metAt = new WeakMap(); // table -> the people already noted there
function together(r) {
  if (r.s.phase === 'lobby') return;
  const s = r.s.seats.filter(p => p?.token), key = s.map(p => p.token + p.name).sort().join();
  if (s.length > 1 && metAt.get(r) !== key) { metAt.set(r, key); crew.met(s); }
}
for (const r of rooms.values()) if (crewWas.people === undefined) together(r); // people who played before there was a list
// A table starts, or starts up again after a long break: the crew of whoever is playing hears about it.
const FRESH = 45 * 60e3;
function playing(r) {
  const s = r.s, now = Date.now(); if (s.phase === 'lobby' || s.tour) return;
  if (s.opts.watch === false) for (const w of [...lookers.get(r.code) || []]) w.shut?.('watchOff');
  if (!r.anyLive()) return;
  const cold = !s.activeAt || now - s.activeAt > FRESH; s.activeAt = now; if (!cold) return;
  const free = s.seats.filter(p => !p || p.bot).length, watch = s.opts.watch !== false; if (!free && !watch) return;
  for (const [to, names] of crew.audience(s.seats.filter(p => p?.token && p.on).map(p => p.token))) {
    const sub = subs.get(to); if (!sub?.starts || asleep(sub.tz) || sockets(to).some(w => !w.away) || !crew.mayTell(to, r.code)) continue;
    const w = words(to);
    ping(to, { title: w.play(names), body: w.come2(free, watch), url: `/t/${r.code}?c=${watch ? 2 : 1}`, tag: `on-${r.code}`, news: true, acts: [free && { action: 'sit', title: w.sit }, watch && { action: 'watch', title: w.look }].filter(Boolean) }, { ttl: 900, topic: `on${r.code}` });
  }
}
const asleep = tz => { try { const h = +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(); return h >= 23 || h < 8; } catch { return false; } };
const liveFor = token => { // tables where someone from your crew is playing right now
  const mine = new Set(crew.mates(token).map(m => m.id)); if (!mine.size) return [];
  const out = [];
  for (const r of rooms.values()) {
    const s = r.s; if (s.phase === 'lobby' || s.tour || !r.anyLive() || s.seats.some(p => p?.token === token && p.on)) continue;
    const names = s.seats.filter(p => p?.token && p.on && mine.has(idOf(p.token)) && crew.people.get(p.token)?.tell !== false).map(p => p.name), free = s.seats.filter(p => !p || p.bot).length, watch = s.opts.watch !== false;
    if (names.length && (free || watch)) out.push({ code: r.code, names, free, watch });
  }
  return out;
};
const seatsFor = (code, token) => { const s = rooms.get(code)?.s; return !s || s.tour || !s.seats.some(p => p && !p.bot) ? 0 : s.seats.some(p => p?.token === token && p.on) ? 0 : s.seats.filter(p => !p || p.bot).length; };
const list = (a, and) => a.length < 2 ? a[0] : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`;
const WORDS = {
  en: { want: n => `${n} wants a game of Sueca`, seats: k => `${k === 1 ? '1 seat' : `${k} seats`} open. Tap to sit down.`, yes: "I'm in", no: 'Not now', sat: n => `${n} sat down`, come: 'Your table is waiting for you.', play: a => `${list(a, 'and')} ${a.length > 1 ? 'are' : 'is'} playing Sueca`, come2: (k, w) => (k ? `${k === 1 ? '1 seat' : `${k} seats`} free. ` : '') + (k && w ? 'Tap to watch or sit down.' : k ? 'Tap to sit down.' : 'Tap to watch.'), sit: 'Sit down', look: 'Watch' },
  pt: { want: n => `${n} quer jogar à Sueca`, seats: k => `${k === 1 ? 'Há 1 lugar' : `Há ${k} lugares`} à mesa. Toca para te sentares.`, yes: 'Vou já', no: 'Agora não', sat: n => `${n} sentou-se`, come: 'A tua mesa está à tua espera.', play: a => `${list(a, 'e')} ${a.length > 1 ? 'estão' : 'está'} a jogar à Sueca`, come2: (k, w) => (k ? `${k === 1 ? 'Há 1 lugar livre' : `Há ${k} lugares livres`}. ` : '') + (k && w ? 'Toca para ver ou sentar.' : k ? 'Toca para te sentares.' : 'Toca para ver.'), sit: 'Sentar', look: 'Ver' },
};
const words = token => WORDS[subs.get(token)?.lang] || WORDS.en;
function tellCaller(code) { const c = crew.calls.get(code); if (!c) return; for (const by of new Set([...c.to.values()].map(e => e.by))) { const ws = conns.get(`${code}:${by}`); if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'called', to: crew.status(code, by) })); } }
function ring(room, token, ids) {
  const code = room.code, name = room.s.seats.find(p => p?.token === token)?.name || 'Sueca';
  for (const { token: to, key } of crew.call(token, code, ids)) {
    const w = words(to), busy = sockets(to).filter(x => !x.away), sub = subs.get(to);
    if (busy.length) { for (const x of busy) x.send(JSON.stringify({ t: 'calling', name, code })); } // already in the game: say it there
    if (busy.length && !sub?.calls) continue;
    if (!sub?.calls) { crew.mark(code, to, 'nopush'); continue; }
    if (busy.length) continue;
    ping(to, { title: w.want(name), body: w.seats(Math.max(1, seatsFor(code, to))), url: `/t/${code}?c=1`, tag: `call-${code}`, yes: w.yes, no: w.no, key }, { ttl: 900, topic: `ring${code}` }).then(ok => { if (!ok && crew.mark(code, to, 'nopush')) tellCaller(code); });
  }
  tellCaller(code);
}
function answered(room, token) { // someone who was called sat down
  if (!crew.mark(room.code, token, 'in')) return;
  tellCaller(room.code);
  const by = crew.calls.get(room.code).to.get(token).by, ws = conns.get(`${room.code}:${by}`);
  if (subs.get(by)?.calls && (!ws || ws.away)) { const w = words(by); ping(by, { title: w.sat(room.s.seats.find(p => p?.token === token)?.name || ''), body: w.come, url: `/t/${room.code}?c=1`, tag: `call-${room.code}` }, { ttl: 600, topic: `ring${room.code}` }); }
}
function setSub(token, m) {
  const sub = m.sub === null ? null : cleanSub(m.sub);
  if (sub) subs.set(token, { sub, lang: m.lang === 'pt' ? 'pt' : 'en', turn: m.turn !== false, calls: m.calls === true, starts: m.starts === true, tz: String(m.tz || '').slice(0, 40), at: Date.now() }); else if (m.sub === null) subs.delete(token); else return;
  if (subs.size > 20000) subs.delete(subs.keys().next().value);
  saveSubs();
}
// Small requests from the front page, where there is no table to be connected to.
const POSTS = {
  '/crew'(m) { crew.person(m.token, m); if (m.key) { crew.leaveKey(m.token, m.key); crew.onChange(); } return { mates: crew.mates(m.token), calls: crew.waiting(m.token, seatsFor), live: liveFor(m.token) }; },
  '/crew/push'(m) { setSub(m.token, m); return { ok: true }; },
  '/crew/forget'(m) { crew.forget(m.token, String(m.id)); return { mates: crew.mates(m.token) }; },
};
const hits = new Map(); setInterval(() => hits.clear(), 60e3).unref();
async function post(p, req) {
  const who = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0]; hits.set(who, (hits.get(who) || 0) + 1);
  if (hits.get(who) > 240) return [429, { e: 'slow' }];
  let body = ''; for await (const c of req) { body += c; if (body.length > 8192) return [413, { e: 'big' }]; }
  let m; try { m = JSON.parse(body); } catch { return [400, { e: 'json' }]; }
  if (!m || typeof m !== 'object') return [400, { e: 'json' }];
  if (p === '/crew/no') { const c = typeof m.key === 'string' && crew.no(m.key); if (c) tellCaller(c.code); return [200, { ok: !!c }]; }
  if (p === '/crew/move') { const x = typeof m.key === 'string' && crew.takeKey(m.key); if (x) crew.onChange(); return [x ? 200 : 404, x || {}]; }
  if (!okToken(m.token)) return [400, { e: 'token' }];
  return [200, POSTS[p](m)];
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

// People looking on at a table everyone has left are sent home after a minute.
const empty = new Map();
setInterval(() => { for (const [c, set] of lookers) { const r = rooms.get(c); if (!set.size) { lookers.delete(c); empty.delete(c); } else if (r && !r.s.tour && !r.anyLive()) { if (!empty.has(c)) empty.set(c, Date.now()); else if (Date.now() - empty.get(c) > 60e3) for (const w of [...set]) w.shut('watchEnd'); } else empty.delete(c); } }, 15000).unref();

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
  if (req.method === 'POST' && (Object.hasOwn(POSTS, p) || p === '/crew/no' || p === '/crew/move')) return void post(p, req).then(([c, b]) => out(c, 'application/json', JSON.stringify(b), { 'Cache-Control': 'no-store' }), () => out(400, 'text/plain', 'Bad request'));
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
  const key = url.searchParams.get('k') || ''; // see leaveKey in crew.js
  if (p === '/manifest.webmanifest' && /^[\w-]{20,40}$/.test(key)) { const f = JSON.parse(file(path.join(root, 'public/manifest.webmanifest')).body); f.start_url = `/?k=${key}`; return out(200, MIME['.webmanifest'], JSON.stringify(f), { 'Cache-Control': 'no-store' }); }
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
  const unlook = () => { if (looking) { const r = looking; looking = null; lookers.get(r.code)?.delete(ws); if (ws.nick) { ws.nick = ''; r.broadcast(); } } };
  ws.shut = e => { if (!looking) return; unlook(); say({ t: 'err', e }); };
  const quit = gone => { // out of the tournament altogether
    unlook(); leave(gone);
    if (!tour) return;
    const k = `${tour.code}:${token}`, T = tour; tour = null;
    if (conns.get(k) === ws) { conns.delete(k); T.drop(token, gone); }
  };
  ws.token = () => token;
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
    if (m.t === 'watch') { // look on at a friend's table
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!okToken(m.token)) return;
      if (!r || r.s.tour) { if (++misses > 12) ws.close(1008, 'too many tries'); return say({ t: 'err', e: 'notfound' }); }
      if (r.s.phase === 'lobby' || r.s.seats.some(p => p?.token === m.token)) m.t = 'join';
      else {
        if (r.s.opts.watch === false) return say({ t: 'err', e: 'watchOff' });
        if ((lookers.get(r.code)?.size || 0) >= 20) return say({ t: 'err', e: 'full' });
        quit(true); token = m.token; looking = r; ws.nick = cleanName(m.name) || '?';
        if (!lookers.has(r.code)) lookers.set(r.code, new Set()); lookers.get(r.code).add(ws);
        return r.broadcast();
      }
    }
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
      unlook();
      if (room && room !== r) leave(true);
      const k = `${r.code}:${m.token}`, old = conns.get(k);
      conns.set(k, ws);
      room = r; token = m.token;
      if (r.join({ name: m.name, av: m.av, token, seat: m.seat, coach: m.coach }) < 0) { conns.delete(k); room = null; return say({ t: 'err', e: 'full' }); }
      if (old && old !== ws) { old.send(JSON.stringify({ t: 'err', e: 'elsewhere' })); old.close(4000); }
      answered(r, token); const cs = crew.status(r.code, token); if (cs.length) say({ t: 'called', to: cs });
      return;
    }
    if (looking && !tour && (m.t === 'unlook' || m.t === 'leave')) { unlook(); return say({ t: 'left' }); }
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
      setSub(token, m); return;
    }
    if (m.t === 'call') { if (i >= 0 && !room.s.tour && !room.s.seats[i].bot) { crew.person(token, room.s.seats[i]); ring(room, token, m.to); } return; }
    if (i >= 0) { room.handle(i, m); if (tour && m.t === 'coach') { const p = tour.person(token); if (p) p.coach = !!m.on; } }
  });
  ws.moved = () => { room = tour = null; unlook(); };
  ws.on('close', () => { clearInterval(refill); quit(false); });
});
const beat = setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 12000);

server.listen(PORT, () => console.log(`Sueca on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { save(); saveCrew(); clearInterval(beat); for (const ws of wss.clients) ws.close(1012); setTimeout(() => process.exit(0), 300); });
