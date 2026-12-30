import { Room } from '/shared/room.js';
import { suitOf, rankOf, teamOf, SUITS, ptsOf } from '/shared/engine.js';
import { cardSVG, backSVG, suitSVG, suitPath, suitColor, avatarSVG, tileURL, defs, setLetters, setDeck, cardName, DECKS } from './cards.js';
import { tallySVG } from './tally.js';
import { play as snd, buzz, unlock, setSound, audio } from './sound.js';
import { t, list, SAY, setLang, lang } from './i18n.js';
import { gesture, TRAY } from './signals.js';
import * as rtc from './rtc.js';
import * as tourUI from './tour.js';
import * as crewUI from './crew.js';
import { bake, picture, painted, onReady } from './bake.js';
import { drawTable } from './table3d.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('sueca.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v === null ? localStorage.removeItem('sueca.' + k) : localStorage.setItem('sueca.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const uid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const me = Object.assign({ name: '', av: Math.floor(Math.random() * 8), token: uid(), lang: /^pt/i.test(navigator.language) ? 'pt' : 'en', sound: true, letters: 'KQJ', oneTap: false, look: 'night', ping: false, calls: false, coach: 'off', tell: true, view: 'flat' }, store.get('me', {}));
me.starts ??= me.calls; // hear when your crew starts playing: comes with being callable
const saveMe = () => store.set('me', me);
// Themes: a table (the whole screen) and a deck, each saved on this phone. The old Look setting becomes one of each.
const TABLES = ['night', 'tasca', 'tile'];
if (!TABLES.includes(me.table)) me.table = me.look === 'tile' ? 'tile' : 'night';
if (!DECKS.includes(me.deck)) me.deck = me.look === 'tile' ? 'classic' : 'modern';
if (/[?&]view=(3d|flat)\b/.test(location.search)) { me.view = RegExp.$1; history.replaceState(null, '', location.pathname); }
saveMe(); setLang(me.lang); setSound(me.sound); setLetters(me.letters);
function applyLook() { me.look = me.table === 'tile' && me.view !== '3d' ? 'tile' : 'night'; document.body.dataset.look = me.look; document.body.dataset.table = me.table; setDeck(me.deck, me.look); $('#defs').innerHTML = defs(); }
const stats = Object.assign({ p: 0, w: 0, b: 0 }, store.get('stats', {}));

const ICON = {
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4M12 5V3.500"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1"/>',
  chat: '<path d="M4 5h16v11h-9l-5 4v-4H4z"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  cam: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 11 6-3.5v9L15 13"/>',
  micoff: '<path d="M9 9v2a3 3 0 0 0 4.5 2.6M15 10V6a3 3 0 0 0-5.7-1.3M5.5 11.5a6.5 6.5 0 0 0 10 5.5M18.5 11.5c0 1-.2 2-.6 2.800M12 18v3M4 3l16 18"/>', camoff: '<path d="M7 6h6a2 2 0 0 1 2 2v3l6-3.5v9l-4-2.300M15 15v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8c0-.8.4-1.4 1-1.7M3 3l18 18"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.4"/>', go: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', bulb: '<path d="M9 17h6M10 20.5h4M8.5 14.5A6 6 0 1 1 15.5 14.5L15 17H9z"/>', hand: '<path d="M8 13V6.5a1.6 1.6 0 0 1 3.2 0V11M11.2 10.5V4.6a1.6 1.6 0 0 1 3.2 0v6M14.4 11V6.2a1.6 1.6 0 0 1 3.2 0V14c0 4-2.4 6.5-6 6.5-3 0-4.4-1.4-5.9-4.2L4 13.2c-.6-1.2 1-2.3 2-1.3L8 14"/>', flag: '<path d="M6 21V4h12l-3 4 3 4H6"/>', back: '<path d="m15 5-7 7 7 7"/>', fwd: '<path d="m9 5 7 7-7 7"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

let T = null;            // the tournament this phone is in, if any
let S = null;            // latest table state from the server (or the local solo room)
let ws = null, solo = null, session = store.get('session', null), wantOpen = false, tries = 0;
const linkSeat = /[?&]s=([0-3])\b/.test(location.search) ? +RegExp.$1 : undefined;
const linkCode = (location.pathname.match(/^\/t\/([A-Za-z]{5})/) || [])[1]?.toUpperCase();
const lostPointer = matchMedia('(prefers-reduced-motion:reduce)');

/* ---------- small UI helpers ---------- */
let toastT; function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 3200); }
function show(id) { for (const s of ['home', 'lobby', 'tour', 'game']) $('#' + s).hidden = s !== id; document.body.dataset.at = id; document.querySelector('meta[name=theme-color]').content = me.table === 'tasca' ? '#1A110A' : me.look === 'night' ? '#0B0D11' : id === 'game' ? '#0A4634' : '#17389A'; }
const sheet = $('#sheet');
function openSheet(html, kind = '') { sheet.dataset.kind = kind; sheet.innerHTML = `<div class="sh">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function closeSheet() { if (sheet.open) sheet.close(); }
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
const seg = (k, val, items, dis) => `<div class="seg" role="group">${items.map(([v, l]) => `<button data-seg="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${v === val}" ${dis ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
const optRow = (label, small, ctl) => `<div class="opt"><div><b>${label}</b>${small ? `<small>${small}</small>` : ''}</div>${ctl}</div>`;

/* ---------- connection ---------- */
function connect(first) {
  wantOpen = true;
  if (ws && ws.readyState < 2) { if (first && ws.readyState === 1) ws.send(JSON.stringify(first)); else if (first) ws.first = first; return; }
  const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  sock.first = first || (session && { t: session.watch ? 'watch' : 'join', code: session.code, name: me.name, av: me.av, token: me.token, coach: me.coach !== 'off' });
  sock.seen = Date.now();
  sock.onopen = () => { tries = 0; $('#net').hidden = true; if (sock.first) sock.send(JSON.stringify(sock.first)); };
  sock.onmessage = e => { sock.seen = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  sock.onclose = () => {
    if (ws !== sock) return; ws = null;
    if (!wantOpen) return;
    if (session || S || T) { $('#net').textContent = t('reconnect'); $('#net').hidden = false; }
    setTimeout(() => wantOpen && !ws && connect(), Math.min(5000, 300 * 2 ** tries++));
  };
}
function hangUp() { wantOpen = false; const w = ws; ws = null; w?.close(); $('#net').hidden = true; }
setInterval(() => {
  if (ws?.readyState !== 1) return;
  if (Date.now() - ws.seen > 21000) { const w = ws; w.onclose(); w.close(); return; }
  ws.send('{"t":"ping"}');
}, 8000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  wake(); unlock();
  if (wantOpen && ws?.readyState === 1) { ws.seen = Math.min(ws.seen, Date.now() - 14000); ws.send('{"t":"ping"}'); setTimeout(() => { if (ws && Date.now() - ws.seen > 14000) { const w = ws; w.onclose(); w.close(); } }, 2500); }
  else if (wantOpen && !ws) { tries = 0; connect(); }
});
// Tell the table when this phone goes to the background, so a turn ping can go out. Clear old pings on the way back.
document.addEventListener('visibilitychange', () => {
  if (!solo && ws?.readyState === 1) ws.send(JSON.stringify({ t: 'vis', h: document.hidden }));
  if (!document.hidden) navigator.serviceWorker?.getRegistration().then(r => r?.getNotifications?.()).then(ns => ns?.forEach(n => n.close())).catch(() => {});
});

/* ---------- turn pings (web push) ---------- */
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const granted = () => pushOK() && Notification.permission === 'granted';
const pingOn = () => me.ping && granted(), callsOn = () => me.calls && granted(), startsOn = () => !!me.starts && granted();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pushSub(make) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const { key } = await (await fetch('/push.json')).json();
  if (sub && sub.options?.applicationServerKey && b64u(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
  if (!sub && make) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
  return sub;
}
// The server keeps this phone's choices: pings on your turn, calls from your crew.
const post = async (path, body) => { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
async function tellPush() {
  const on = pingOn() || callsOn() || startsOn(); if (!on && !me.told) return;
  let sub = null;
  if (on) { try { sub = (await pushSub(true))?.toJSON(); } catch { /* asked again next time */ } if (!sub) return; }
  try { await post('/crew/push', { token: me.token, sub, turn: pingOn(), calls: callsOn(), starts: startsOn(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: me.lang }); me.told = on; saveMe(); } catch { /* next time */ }
}
async function setPing(on, which = ['ping']) { // 'ping': my turn. 'calls': my crew wants a game
  me.pingAsked = true; if (which.includes('calls')) me.callsAsked = true;
  if (on) {
    const perm = await Notification.requestPermission(); // straight from the tap, before anything else, or iPhone ignores it
    let ok = perm === 'granted';
    if (ok) { try { ok = !!(await pushSub(true)); } catch { ok = false; } }
    for (const k of which) me[k] = ok; saveMe();
    toast(t(ok ? (which.includes('calls') ? 'cDone' : which.includes('starts') ? 'cStDone' : 'pingDone') : perm === 'granted' ? 'pingFail' : 'pingDenied'));
  } else {
    for (const k of which) me[k] = false; saveMe();
    if (!me.ping && !me.calls && !me.starts) { try { await (await pushSub(false))?.unsubscribe(); } catch { /* already gone */ } }
  }
  if (sheet.open && sheet.dataset.kind === 'settings') settingsSheet(); else if (sheet.open && sheet.dataset.kind === 'crew') crewSheet();
  if (S && S.phase === 'lobby') lobby(); else if (!S && T) drawTour(T); else if (!S) drawStrip();
  tellPush();
}
function pingRow() {
  if (!pushOK()) return isIOS() && !standalone() ? optRow(t('ping'), t('pingIOS'), '') : '';
  const denied = Notification.permission === 'denied';
  const row = (k, l, s, on) => optRow(t(l), t(denied ? 'pingBlocked' : s), seg('me.' + k, on, [[false, t('off')], [true, t('yes')]], denied && !me[k]));
  return row('ping', 'ping', 'pingS', pingOn()) + (denied ? '' : row('calls', 'cAsk', 'cSetS', callsOn()) + row('starts', 'cSt', 'cStS', startsOn()));
}
// Asked once, at an online table, in the app opened from the home screen.
const pingAsk = () => !S?.solo && pushOK() && standalone() && !me.ping && !me.calls && !me.pingAsked && Notification.permission === 'default';

function send(m) {
  if (solo) { solo.handle(solo.s.host, m); return true; }
  if (ws?.readyState !== 1) { if (wantOpen && !ws) { tries = 0; connect(); } return false; }
  ws.send(JSON.stringify(m)); return true;
}
rtc.init(send); rtc.media.onchange = () => S && (S.phase === 'lobby' ? lobby() : (drawSeats(), drawDock()));

let lock; async function wake() { try { if ((S || T) && !document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } }

function onMsg(m) {
  if (m.t === 'state') return onState(m);
  if (m.t === 'tour') return onTour(m);
  if (m.t === 'note') return toast(t(m.k));
  if (m.t === 'say') return bubble(m.seat, SAY[m.p][0]);
  if (m.t === 'rtc') return rtc.signal(m.from, m.cid, m.d);
  if (m.t === 'sig') return showSignal(m.seat, m.g);
  if (m.t === 'inviting') return S?.seats[m.seat] && toast(t('inviting', { n: S.seats[m.seat].name }));
  if (m.t === 'ice') return rtc.gotIce(m.ice);
  if (m.t === 'called') { called = m.to; if (S?.phase === 'lobby') lobby(); return; }
  if (m.t === 'calling') { toast(t('cCalling', { n: m.name, c: m.code })); buzz([30, 60, 30]); return; }
  if (m.t === 'advice') return gotAdvice(m);
  if (m.t === 'hint') { const c = els.get(m.c); if (c) { c.el.classList.add('hint'); setTimeout(() => c.el.classList.remove('hint'), 2600); } return; }
  if (m.t === 'err') { endSession(); if (m.e !== 'elsewhere') home.skip = true; home(); toast(t(m.e)); }
}
function endSession() { session = null; called = []; ringUp = null; T = null; store.set('session', null); S = null; rtc.stop(); hangUp(); lock?.release?.().catch?.(() => {}); if (location.pathname !== '/') history.replaceState(null, '', '/'); }

function startSolo(saved) {
  const o = { send: (i, m) => queueMicrotask(() => onMsg(m)), onChange: r => store.set('solo', r.s.phase === 'lobby' ? null : r) };
  solo = saved ? Room.restore(saved, o) : new Room({ code: 'SOLO', ...o });
  solo.solo = true; solo.join({ name: me.name || t('you'), av: me.av, token: me.token });
}
function leave() {
  home.skip = true; // the invite you came in on is done
  closeSheet();
  if (solo) { clearTimeout(solo.timer); solo.send = () => {}; solo = null; S = null; store.set('solo', null); }
  else { send({ t: 'leave' }); endSession(); }
  home();
}

/* ---------- your crew: people you have played with ---------- */
let mates = store.get('crew', []), waiting = [], playing = [], unseen = new Set(), called = [], ringUp = null, pick = new Set();
async function loadCrew() {
  if (!me.name) return;
  const key = isIOS() && !standalone() ? (me.move ||= uid()) : undefined; // so the Home Screen app knows it's you
  try { const r = await post('/crew', { token: me.token, name: me.name, av: me.av, key, tell: me.tell }); mates = r.mates; waiting = r.calls; playing = r.live || []; store.set('crew', mates); saveMe(); if (key) $('link[rel=manifest]').href = '/manifest.webmanifest?k=' + key; } catch { return; }
  if (document.body.dataset.at === 'home') drawStrip();
}
setInterval(() => { if (!document.hidden && document.body.dataset.at === 'home') loadCrew(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; D3?.wake(); if (document.body.dataset.at === 'home') loadCrew(); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'call' && document.body.dataset.at === 'home') loadCrew(); });
const needsHome = () => !pushOK() && isIOS() && !standalone(); // iPhone only allows notifications from the Home Screen
const canOffer = () => (needsHome() || (pushOK() && Notification.permission !== 'denied')) && !callsOn();
function drawStrip() { // one line at the top of the front page: a call waiting, or the switch to be callable
  const e = $('#strip'); if (!e) return;
  const c = waiting.find(x => x.code !== linkCode || home.skip);
  const l = playing.find(x => !unseen.has(x.code));
  const h = c ? crewUI.banner(c, { icon }) : l ? crewUI.live(l, { icon }) : canOffer() && !me.callsAsked && mates.length ? crewUI.offer(needsHome(), { icon }) : '';
  if (e.h !== h) { if (c && e.seen !== c.code) { e.seen = c.code; snd('turn'); buzz([30, 60, 30]); } e.innerHTML = e.h = h; }
  e.hidden = !h; $('#home').classList.toggle('strip', !!h);
}
function crewSheet() {
  const keep = sheet.open && sheet.dataset.kind === 'crew' ? sheet.scrollTop : 0;
  openSheet(crewUI.sheet(mates, pick, { icon, atTable: !!S, ask: canOffer() ? `<div class="askme"><p>${t('cYou')}</p><button class="btn" data-a="${needsHome() ? 'cHow' : 'cOn'}">${icon('bell')}${t(needsHome() ? 'cHowB' : 'cOnB')}</button></div>` : '' }), 'crew'); sheet.scrollTop = keep;
}
async function openCrew() { pick = new Set(mates.filter(crewUI.canCall).map(p => p.id)); crewSheet(); const was = JSON.stringify(mates); await loadCrew(); if (sheet.open && sheet.dataset.kind === 'crew' && JSON.stringify(mates) !== was) { pick = new Set(mates.filter(crewUI.canCall).map(p => p.id)); crewSheet(); } }

/* ---------- home ---------- */
function home() {
  S = null; T = null; clearTable(); show('home');
  const invite = linkCode && !home.skip;
  const saved = store.get('solo', null);
  $('#home').innerHTML = `<div class="wrap">
    <div class="top"><button class="link" data-a="lang">${lang() === 'pt' ? 'English' : 'Português'}</button><button class="round" data-a="settings" aria-label="${t('settings')}">${icon('gear')}</button></div>
    <div id="strip" hidden></div>
    <div class="hero"><div class="fan">${[9, 8, 7, 6, 5].map((r, i) => `<div class="card" style="--i:${i - 2};animation-delay:${i * .05}s">${cardSVG([1, 0, 2, 3, 1][i] * 10 + r)}</div>`).join('')}</div></div>
    <div class="txt"><h1>Sueca</h1><p class="lede">${invite ? (home.tour ? t('tInvited', { n: esc(home.tour) }) : t('invited', { c: linkCode })) : stats.p ? t(stats.b ? 'statsB' : 'stats', stats) : t('lede')}</p></div>
    <div class="acts"><div class="who"><button class="pick" data-a="tile" aria-label="${t('pickTile')}">${avatarSVG(me.av, me.name)}</button><input class="field" id="nm" maxlength="14" autocomplete="nickname" enterkeyhint="done" placeholder="${t('name')}" aria-label="${t('name')}" value="${esc(me.name)}"></div>
    ${invite ? `<div class="stack"><button class="btn main" data-a="sit">${t(home.tour ? 'tSign' : 'sit')}</button></div><div class="foot"><button class="link" data-a="skip">${t('notMine')}</button><button class="link" data-a="coachInfo">${t('coachQ')}</button></div>` : `
    <div class="stack"><button class="btn main" data-a="crew">${icon('bell')}${t('cUp')}</button>
      <div class="trio"><button class="btn" data-a="new">${t('newS')}</button><button class="btn" data-a="solo">${t(saved ? 'resumeS' : 'soloS')}</button><button class="btn" data-a="tNew">${t('tour')}</button></div>
      <div class="pair"><input class="field code-in" id="cd" maxlength="5" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="${t('code')}" aria-label="${t('tableCode')}"><button class="btn" data-a="join">${t('join')}</button></div></div>
    <div class="foot"><button class="link" data-a="rules">${t('rules')}</button><button class="link" data-a="coachInfo">${t(me.coach === 'off' ? 'coachQ' : 'coach')}</button></div>`}</div></div>`;
  drawStrip(); loadCrew();
}
// An invite says what it is for: a table, or a tournament by name.
async function lookUp() {
  if (!linkCode || home.skip) return;
  try { const w = await (await fetch('/what/' + linkCode)).json(); if (w.kind === 'tour') { home.tour = w.name || t('tDefault', { n: w.host }); if (document.body.dataset.at === 'home' && !home.skip) { const n = $('#nm').value; home(); $('#nm').value = n; } } } catch { /* offline */ }
}
const named = () => { me.name = $('#nm').value.trim().slice(0, 14); saveMe(); if (!me.name) { toast(t('needName')); $('#nm').focus(); return false; } return true; };
const hello = x => ({ name: me.name, av: me.av, token: me.token, coach: me.coach !== 'off', ...x });
const watchTable = c => { session = { code: c, watch: true }; connect(hello({ t: 'watch', code: c })); };
const sitIn = i => { if (i >= 0) send(hello({ t: 'join', code: S.code, seat: i })); }; // from looking on into a bot's chair
function joinCode(c) { if (!named()) return; session = null; connect(hello({ t: 'join', code: c, seat: c === linkCode ? linkSeat : undefined })); }

/* ---------- lobby ---------- */
function lobby() {
  show('lobby'); const host = S.you === S.host, dis = !host, o = S.opts, keep = $('#lobby').scrollTop;
  const pos = [[50, 86], [86, 48], [50, 13], [14, 48]];
  const empties = S.seats.filter(x => !x).length;
  $('#lobby').innerHTML = `<div class="wrap">
    <div class="top"><button class="link" data-a="${S.solo ? 'leaveNow' : 'askLeave'}">${t('leave')}</button><button class="link" data-a="rules">${t('rules')}</button></div>
    ${S.solo ? '' : `<div class="ticket"><p>${t('tableCode')}</p><b>${S.code}</b><img src="/qr/${S.code}.svg" alt="QR"><div class="two"><button class="btn" data-a="share">${icon('share')}${t('shareS')}</button><button class="btn" data-a="crew">${icon('bell')}${t('cUpS')}</button></div></div>
    ${called.length ? crewUI.answers(called, { icon }) : ''}
    <div class="round-table">${pos.map(([x, y], r) => { const i = (S.you + r) & 3, p = S.seats[i];
      return `<button class="chair k${r & 1} ${p ? '' : 'empty'} ${r ? '' : 'me'} ${p && !p.on ? 'off' : ''}" style="left:${x}%;top:${y}%" data-a="sitAt" data-i="${i}"><div class="face" data-face="${i}">${p ? avatarSVG(p.av, p.name) : icon('plus')}</div><span>${p ? esc(p.name) : t('empty')}</span></button>`; }).join('')}</div>
    <p class="note" style="margin:0 0 18px">${t(host ? 'partnersHost' : 'partners')}</p>
    ${pingAsk() ? `<div class="talk"><div><b>${t('pingQ')}</b><small>${t('pingQS')}</small></div><button class="tb on" data-a="pingYes">${t('pingYes')}</button><button class="tb" data-a="pingNo">${t('notNow')}</button></div>` : ''}
    <div class="talk"><div><b>${t('talk')}</b><small>${t('talkS')}</small></div>${['mic', 'cam'].map(k => `<button class="tb ${rtc.media[k] ? 'on' : ''}" data-a="${k}" aria-pressed="${rtc.media[k]}">${icon(rtc.media[k] ? k : k + 'off')}${t(k)}</button>`).join('')}</div>`}
    <div class="opts mine">${optRow(t('coach'), t('coachS'), '')}${coachSeg()}</div>
    <div class="opts">
      ${optRow(t('level'), '', seg('level', o.level, [['easy', t('easy')], ['normal', t('normal')], ['hard', t('hard')]], dis))}
      ${optRow(t('speed'), '', seg('speed', o.speed, [['normal', t('slow')], ['fast', t('fast')]], dis))}
      ${S.solo ? '' : optRow(t('clock'), '', seg('clock', o.clock, [[0, t('off')], [30, '30 s'], [60, '60 s']], dis))}
      ${optRow(t('signals'), t('signalsS'), seg('signals', o.signals, [['off', t('sOff')], ['partner', t('sPartner')], ['open', t('sOpen')]], dis))}
      ${optRow(t('count'), t('countS'), seg('count', o.count, [[false, t('off')], [true, t('yes')]], dis))}
      ${S.solo ? '' : optRow(t('gOpt'), t('gOptS'), seg('watch', o.watch !== false, [[false, t('off')], [true, t('yes')]], dis))}
      ${optRow(t('renuncia'), t('renunciaS'), seg('renuncia', o.renuncia, [[false, t('off')], [true, t('yes')]], dis))}
      ${optRow(t('tie'), t('tieS'), seg('tie', o.tie, [['none', t('tnone')], ['double', t('tdouble')]], dis))}
    </div>
    ${host ? `<button class="btn main startbtn" data-a="start">${t(empties && !S.solo ? 'startBots' : 'start')}</button>` : `<p class="note">${t('waitHost', { n: esc(S.seats[S.host]?.name) })}</p>`}</div>`;
  $('#lobby').scrollTop = keep;
  if (!S.solo) S.seats.forEach((p, i) => { const f = $(`#lobby [data-face="${i}"]`); if (p && f) attach(i, p, f); });
}
async function share(seat) {
  const url = `${location.origin}/t/${S.code}${Number.isInteger(seat) ? `?s=${seat}` : ''}`;
  if (S.phase !== 'lobby') send({ t: 'hold' }); // the table waits while you are in another app
  try { if (navigator.share) return await navigator.share({ title: 'Sueca', text: t('shareText'), url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { toast(url); }
}

/* ---------- the table ---------- */
const els = new Map(); // card id -> { el, loc }
let G = {}, order = [], lifted = -1, pending = -1, drag = null, overT = null, handSeen = 0, countT = null;
const rel = i => (i - S.you + 4) & 3; // 0 me, 1 right, 2 opposite, 3 left

const cardW = (W, H) => W > H && H < 560 ? Math.min(W * .105, H * .28 / 1.4) : Math.min(W * .235, H * .195 / 1.4, 132);
const paint = async () => { if ($('#game').hidden) measure(); await bake(`${me.deck}:${me.letters}`, cardW(innerWidth, innerHeight)); }; // done ahead of time, so the first deal doesn't wait
onReady(() => { els.forEach((o, c) => dress(o.el, c)); if (D3) { D3.atlas(painted); crest(); } else if (stage.next) raise(); }); // cards already on the table swap to the sharp picture
function dress(el, c) { // the sharp picture if it is ready, the drawing until then
  for (const [q, k] of [['.f', c], ['.b', 'b']]) { const box = el.querySelector(q); if (!box) continue; const p = picture(k); if (p) box.replaceChildren(p); else if (!box.firstChild) box.innerHTML = k === 'b' ? backSVG() : cardSVG(k); }
}
/* The 3D table (scene.js). D3 is the live scene, or null while the flat table is showing. The flat table is always underneath,
   so if 3D can't start, or the phone can't keep up, the game simply carries on without it. */
let D3 = null, stageJob = 0; if (store.get('keep3d', false)) window.sueca3d = () => D3; // for the tests
async function stage() {
  const job = ++stageJob; if (me.view !== '3d') { if (D3) unstage(); return; }
  if (D3) { measure(); D3.atlas(painted); crest(); return; }
  try {
    const { Scene3D, texture } = await import('./scene.js'); if (job !== stageJob) return;
    const old = $('#stage'), cv = old.cloneNode(); old.replaceWith(cv);
    const art = await new Promise((f, no) => { const i = new Image(512, 512); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(i, 0, 0, 512, 512); f(c); }; i.onerror = no; i.src = tileURL('#1F45AE', '#F0AE1C', '#F7FAFF').slice(5, -2); });
    if (job !== stageJob) return;
    const d = new Scene3D(cv, { still: lostPointer.matches, keep: !!store.get('keep3d', false), onSlow: () => flat3('d3Slow'), onLost: () => { unstage(); if (stage.lost !== 2) { stage.lost = (stage.lost || 0) + 1; setTimeout(stage, 1500); } else flat3('d3No'); } });
    d.art = texture(art); stage.next = d; measure(); d.resize(G, me.table, d.art); await paint(); raise();
  } catch (e) { console.warn('3D:', e); stage.next = null; flat3('d3No'); }
}
function raise() { // the scene goes live once the cards are painted
  const d = stage.next; if (!d || !d.atlas(painted)) return; stage.next = null; D3 = d; D3.fresh = true; $('#game').classList.add('d3'); measure();
  if (S && S.phase !== 'lobby' && !$('#game').hidden) { els.forEach((o, c) => { if (!S.hand.includes(c)) { o.el.remove(); els.delete(c); } }); D3.snap(st3()); D3.fresh = false; crest(); drawSeats(); }
}
function unstage() { D3?.dispose(); D3 = stage.next = null; air.clear(); $('#game').classList.remove('d3'); measure(); if (S && S.phase !== 'lobby' && !$('#game').hidden) { handSeen = S.handNo; render(S); } }
function flat3(why) { me.view = 'flat'; saveMe(); stageJob++; unstage(); applyLook(); paint(); toast(t(why)); if (sheet.open && sheet.dataset.kind === 'settings') settingsSheet(); }
const crest = () => { if (D3 && S && S.trump >= 0) D3.trump(suitPath(S.trump), suitColor(S.trump), `${S.trump}${me.deck}`); };
const air = new Set(); // cards of mine still flying in from the deal
const onGlass = p => p && ({ x: p.x, y: p.y, w: G.w * p.s, r: p.r });
function st3(dealing) { // the table as the scene wants it: seats counted from me, teams as ours and theirs
  const a = teamOf(S.you), took = [S.took[a], S.took[1 - a]], me0 = meSeat(); if (S.trick.length === 4 && S.last && S.phase !== 'play') took[rel(S.last.winner) & 1]--;
  const cut = (c, i) => i > 0 && suitOf(c) === S.trump && suitOf(S.trick[0]) !== S.trump;
  return { hand: dealing ? order : S.hand, n: [0, 1, 2, 3].map(r => S.seats[(S.you + r) & 3]?.n || 0), trick: S.trick.map((c, i) => ({ c, r: rel((S.leader + i) & 3), cut: cut(c, i) })), up: S.trumpUp && S.dealer !== me0 ? { c: S.trumpCard, r: rel(S.dealer) } : null,
    took, winner: S.last ? rel(S.last.winner) : 0, dealer: rel(S.dealer), watch: !!S.watch, pending, dealing, push: S.phase === 'handEnd' || S.phase === 'deal' ? 0 : S.trickNo >= 9 ? 1 : S.trick.some(cut) ? .5 : 0 };
}
function surface(t, rad) {
  const lit = on => $('#game').classList.toggle('lit', on);
  if (D3) return lit(true);
  if (me.look !== 'night') return lit(false);
  if (drawTable($('#surface'), { W: G.W, H: G.H, t, tilt: 24, rad, look: me.table }, () => lit(me.look === 'night'))) lit(true); else if (!$('#surface').src) lit(false);
}
function measure() {
  const night = me.look === 'night', b = $('#game'), W = b.clientWidth || innerWidth, H = b.clientHeight || innerHeight, c = getComputedStyle($('#safe'));
  const st = parseFloat(c.paddingTop), sr = parseFloat(c.paddingRight), sb = parseFloat(c.paddingBottom), sl = parseFloat(c.paddingLeft);
  const land = W > H && H < 560, bar = (land ? 56 : 68) + st;
  const w = cardW(W, H), h = w * 1.4;
  const handY = H - Math.max(sb, 6) - h / 2 - (land ? 2 : 6), dock = land ? 0 : 56;
  const tableTop = bar + (land ? 6 : 92), tableBot = handY - h / 2 - dock - 14;
  const cy = land ? (bar + handY - h / 2) / 2 + 4 : (tableTop + tableBot) / 2;
  const room = land ? handY - h / 2 - bar - 8 : tableBot - tableTop;
  const ts = Math.min(1.08, room / (h * 2.05), (W - sl - sr - 156) / (w * 2.98));
  G = { tilt: night ? 24 : 0, W, H, w, h, land, bar, handY, cy, cx: W / 2, ts, sl, sr, sb };
  const top = land ? { x: W / 2 + w * ts * (D3 ? 1.95 : 1.5) + (D3 ? 52 : 40), y: bar + 36 } : { x: W / 2, y: bar + 50 };
  G.seat = [land ? { x: sl + 44, y: H - sb - 96 } : { x: 44 + sl, y: handY - h / 2 - 38 }, { x: W - 42 - sr, y: cy }, top, { x: 42 + sl, y: cy }];
  const tb = $('#table').style, tT = land ? bar + 26 : bar + 44, tB = handY - h / 2 - (land ? -30 : 88);
  tb.left = (land ? W * .1 : 26) + sl + 'px'; tb.right = (land ? W * .1 : 26) + sr + 'px'; tb.top = tT + 'px'; tb.height = tB - tT + 'px'; b.style.setProperty('--cy', cy + 'px'); b.style.setProperty('--iw', Math.min(W, tB - tT) * .36 + 'px');
  { const x = (land ? W * .1 : 26) + sl, wd = W - x - (land ? W * .1 : 26) - sr; surface({ x, y: tT, w: wd, h: tB - tT }, Math.min(land ? 90 : Math.min(W * .24, 110), (tB - tT) / 2, wd / 2)); }
  if (D3) { D3.resize(G, me.table, D3.art); D3.wake(); }
  b.classList.toggle('land', land); b.style.setProperty('--cw', w + 'px');
  for (const [id, x] of [['#pause', 10], ['#eyes', 62]]) { const q = $(id).style; q.left = x + sl + 'px'; q.top = bar + (night ? 6 : 14) + 'px'; }
  $('#sig').style.bottom = (land ? sb + 10 : H - handY + h / 2 + 70) + 'px'; $('#sig').style.right = land ? sr + 112 + 'px' : '';
  { const c = $('#coach').style; c.bottom = Math.max(sb, 6) + 'px'; c.width = Math.min(land ? W - sl - sr - 230 : W - 16, 540) + 'px'; }
  document.documentElement.style.setProperty('--tb', H - handY + h / 2 + dock + 24 + 'px');
  const d = $('#dock').style;
  if (land) { d.left = sl + 14 + 'px'; d.width = Math.max(120, W * .17) + 'px'; d.top = H - sb - 62 + 'px'; $('#tools').style.cssText = `position:fixed;right:${sr + 10}px;bottom:${sb + 10}px;display:grid;grid-template-columns:auto auto`; }
  else { d.left = 84 + sl + 'px'; d.width = W - 96 - sl - sr + 'px'; d.top = handY - h / 2 - 64 + 'px'; $('#tools').style.cssText = ''; }
}
const wob = (c, k) => (((c * 37 + k * 17) % 13) - 6) / 6; // small, repeatable untidiness
function spot(loc, c, i = 0, n = 1) {
  const g = G;
  if (loc === 'hand') {
    const span = Math.min(g.w * .74 * (n - 1), g.W - g.w - (g.land ? Math.max(300, g.W * .36) : 18)), k = n > 1 ? i / (n - 1) - .5 : 0;
    const up = c === lifted ? (g.land ? 16 : 26) : 0, a = k * Math.min(12, n * 1.3);
    return { x: g.cx + k * span, y: g.handY + k * k * 4 * (g.land ? 5 : 11) - 4 - up, r: a, s: c === lifted ? 1.05 : 1, z: 100 + i };
  }
  if (loc[0] === 't') { // trick position by relative seat
    const r = +loc[1], dx = [0, 1, 0, -1][r] * g.w * g.ts, dy = [.52, 0, -.52, 0][r] * g.h * g.ts;
    return { x: g.cx + dx + wob(c, 1) * 2, y: g.cy + dy + wob(c, 2) * 3, r: wob(c, 3) * 3 + [0, 3, 0, -3][r], s: g.ts, z: 20 + i, tilt: g.tilt };
  }
  if (loc[0] === 'u') { // the turned-up trump, lying in front of the dealer
    const r = +loc[1], p = g.seat[r], s = .62; if (r === 0) return S?.watch ? (g.land ? { x: p.x + 70, y: p.y - 4, r: 5, s: .6, z: 5 } : { x: g.W - g.sr - 44, y: p.y + 12, r: 5, s: .62, z: 5 }) : { x: g.cx, y: g.handY - g.h * .1, r: 3, s: .85, z: 5 };
    return r === 2 ? { x: g.land ? p.x + 78 : p.x + 84, y: p.y + (g.land ? 8 : 4), r: 7, s, z: 5, tilt: g.tilt } : { x: p.x + (r === 1 ? -4 : 4), y: p.y + (g.land ? 74 : 104), r: r === 1 ? -7 : 7, s, z: 5, tilt: g.tilt };
  }
  const p = g.seat[+loc[1]]; return { x: p.x, y: p.y, r: wob(c, 4) * 30, s: .3, z: 4 };
}
// Turning over: the card swings round, and the back gives way to the face when it is edge-on.
const flipAt = (o, d) => { o.el.firstChild.style.transitionDelay = d ? d + 's' : ''; const b = o.el.querySelector('.b'); if (b) b.style.transitionDelay = d ? d + .2 + 's' : ''; };
function put(o, p, { delay = 0, dur } = {}) {
  const s = o.el.style; o.p = p;
  s.transitionDelay = delay ? delay + 's' : ''; s.transitionDuration = dur ? dur + 's' : '';
  s.zIndex = p.z; flipAt(o, delay);
  s.transform = `translate(${p.x - G.w / 2}px,${p.y - G.h / 2}px)${p.tilt ? ' scaleY(.93)' : ' scaleY(1)'} rotate(${p.r}deg) scale(${p.s})`;
}
// A card in the air: it lifts towards you, its shadow slides away and softens, then it lands.
function fly(o, { up = .16, dur = .42, delay = 0 } = {}) {
  if (lostPointer.matches || !o.el.animate) return;
  const opt = { duration: dur * 1000, delay: delay * 1000, easing: 'cubic-bezier(.3,.6,.35,1)' };
  o.el.firstChild.animate({ scale: ['1', String(1 + up), '1'], offset: [0, .42, 1] }, opt);
  o.el.querySelector('.sd')?.animate({ translate: ['0 0', `0 ${G.h * up * 1.500}px`, '0 0'], scale: ['1', '1.120', '1'], opacity: ['1', '.5', '1'], offset: [0, .42, 1] }, opt);
}
function make(c, at, down) {
  const el = document.createElement('button'); el.className = 'card' + (down ? ' down' : ''); el.dataset.c = c; el.tabIndex = -1;
  el.innerHTML = '<div class="in"><div class="f"></div><div class="b"></div></div><i class="sd"></i>'; dress(el, c);
  const o = { el, loc: at.loc || '' }; put(o, at); $('#cards').append(el); els.set(c, o); void el.offsetWidth; return o;
}
function clearTable() { D3?.halt(); air.clear(); $('#coach').hidden = true; sigs.clear(); els.forEach(o => o.el.remove()); els.clear(); $('#marks').innerHTML = ''; $('#cards').innerHTML = ''; clearTimeout(overT); $('#over').hidden = true; $('#over').innerHTML = ''; order = []; lifted = pending = -1; drag = null; handSeen = 0; }

const remember = code => {
  const w = !!S?.watch && !S.tour;
  if (session?.code !== code || !!session.watch !== w) { session = { code, watch: w }; store.set('session', session); }
  if (location.pathname !== '/t/' + code) history.replaceState(null, '', '/t/' + code);
};
const meSeat = () => S.watch ? -1 : S.you; // someone watching has no seat of their own

/* ---------- tournaments ---------- */
let tPick = null, tSeen = '', tClock = null;
function onTour(m) {
  const first = !T, was = T; T = m; T.got = Date.now(); remember(T.code);
  if (first) { tellPush(); wake(); }
  if (tPick && (T.phase !== 'signup' || !T.people.some(p => p.id === tPick) || T.teams.some(x => x.m.includes(tPick)))) tPick = null;
  if (S && T.at === S.code) { if (sheet.open && sheet.dataset.kind === 'board') boardSheet(); return; } // at a table: the bracket updates quietly
  if (S) { S = null; clearTable(); closeSheet(); rtc.stop(); }
  drawTour(was);
}
function drawTour(was) {
  const box = $('#tour'), y = box.scrollTop, x = box.querySelector('.bk')?.scrollLeft, typing = document.activeElement?.id === 'tn' ? [$('#tn').value, $('#tn').selectionStart] : null, fresh = box.hidden || was?.phase !== T.phase;
  show('tour');
  const ping = pingAsk() ? `<div class="talk"><div><b>${t('pingQ')}</b><small>${t('pingQS')}</small></div><button class="tb on" data-a="pingYes">${t('pingYes')}</button><button class="tb" data-a="pingNo">${t('notNow')}</button></div>` : '';
  box.innerHTML = T.phase === 'signup' ? tourUI.signup(T, tPick, { icon, seg, optRow, ping }) : tourUI.running(T, { icon });
  if (typing) { const e = $('#tn'); if (e) { e.value = typing[0]; e.focus(); e.setSelectionRange(typing[1], typing[1]); } }
  const bk = box.querySelector('.bk');
  if (fresh) { box.scrollTop = 0; if (bk) toRound(bk); } else { box.scrollTop = y; if (bk) { const now = (was?.matches || []).filter(m => m.st === 'done').length !== T.matches.filter(m => m.st === 'done').length; bk.scrollLeft = x || 0; if (now) toRound(bk, true); } }
  tickTour();
  const key = `${T.code}:${T.champion}`;
  if (T.phase === 'done' && T.champion !== null && tSeen !== key) { tSeen = key; snd('big'); party(); buzz([40, 60, 40, 60, 120]); }
}
function toRound(bk, smooth) { // bring the round being played into view
  const r = Math.min(...T.matches.filter(m => m.st !== 'done' && m.st !== 'bye').map(m => m.r), Math.max(...T.matches.map(m => m.r)));
  const c = bk.querySelector(`[data-r="${r}"]`); if (c) bk.scrollTo({ left: c.offsetLeft - 22, behavior: smooth ? 'smooth' : 'auto' });
}
function tickTour() {
  clearInterval(tClock);
  const f = () => document.querySelectorAll('[data-in]').forEach(e => { e.textContent = t(e.dataset.k, { s: Math.max(0, Math.ceil((+e.dataset.in - (Date.now() - T.got)) / 1000)) }); });
  if (T) { f(); tClock = setInterval(() => T ? f() : clearInterval(tClock), 500); }
}
function boardSheet() { const keep = sheet.open && sheet.dataset.kind === 'board' ? [sheet.scrollTop, sheet.querySelector('.bk')?.scrollLeft] : null; openSheet(`<h2>${esc(tourUI.title(T))}</h2>${tourUI.board(T, false)}<button class="btn main" data-a="close" style="margin-top:18px">${t('done')}</button>${T.host && T.phase === 'running' ? `<button class="btn ghost" data-a="tAskCancel" style="margin-top:12px">${t('tCancel')}</button>` : ''}`, 'board'); const bk = sheet.querySelector('.bk'); if (keep) { sheet.scrollTop = keep[0]; if (bk) bk.scrollLeft = keep[1]; } else if (bk) toRound(bk); tickTour(); }
async function shareTour() {
  const url = `${location.origin}/t/${T.code}`;
  try { if (navigator.share) return await navigator.share({ title: 'Sueca', text: t('tShare'), url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { toast(url); }
}
const tell = m => send({ t: 'tour', ...m });

function onState(n) {
  let p = S; S = n;
  if (p && !!p.watch !== !!S.watch && !S.tour) { if (p.phase !== 'lobby') clearTable(); p = null; closeSheet(); } // from looking on to playing
  if (p && p.code === S.code) for (const x of S.eyes || []) if (!(p.eyes || []).includes(x)) toast(t('gIn', { n: x }));
  if (!S.solo) {
    if (!p || p.code !== S.code) { if (p) called = []; if (ringUp) { send({ t: 'call', to: ringUp }); ringUp = null; } }
    remember(S.tour?.code || S.code);
    if (!S.tour && (!p || p.code !== S.code)) tellPush();
    if (S.tour && (!p || p.code !== S.code)) { closeSheet(); toast(`${tourUI.roundName(S.tour.label)}: ${S.tour.names.join(' – ')}`); }
    if (!S.watch) rtc.sync(S.you, S.seats);
    if (p && p.code === S.code && p.you === S.you) S.seats.forEach((x, i) => {
      const y = p.seats[i]; if (i === S.you || !x || x.bot) return;
      if (!y || y.bot) toast(`${x.name} ${t('joined')}`); else if (y.on && !x.on) toast(`${x.name} ${t('gone')}`); else if (!y.on && x.on) toast(`${x.name} ${t('back')}`);
    });
  }
  if (!p) wake();
  if (!p && S.watch && !S.tour) toast(t('gWatching'));
  if (p && p.phase !== 'lobby' && S.phase !== 'lobby' && p.opts.signals !== S.opts.signals && (p.opts.signals === 'off' || S.opts.signals === 'off')) toast(t(S.opts.signals === 'off' ? 'sigOff' : 'sigOn'));
  if (S.phase === 'lobby') return lobby();
  if (sheet.open && sheet.dataset.kind === 'replay') drawReplay(p);
  const fresh = $('#game').hidden; if (fresh) { show('game'); measure(); }
  render(p && p.phase !== 'lobby' ? p : null);
}

function render(p) {
  const newHand = S.handNo !== handSeen, dealing = newHand && S.phase === 'deal';
  if (newHand) { if (D3 && !handSeen) D3.fresh = true; clearTable(); handSeen = S.handNo; order = S.hand.slice(); if (D3) dealing ? deal3() : D3.snap(st3()); else if (dealing) dealIn(); crest(); }
  order = order.filter(c => S.hand.includes(c)); S.hand.forEach(c => { if (!order.includes(c)) order.push(c); });
  const myTurn = S.phase === 'play' && S.turn === meSeat();
  if (pending >= 0 && (!S.hand.includes(pending) || (myTurn && p && p.trick.length !== S.trick.length))) pending = -1;
  if (!S.hand.includes(lifted)) lifted = -1;

  if (D3) { // everything but my own hand lives in the scene
    const at = new Map([...els].map(([c, o]) => [c, onGlass(o.p)])); els.forEach((o, c) => { if (!S.hand.includes(c) && c !== pending) { o.el.remove(); els.delete(c); } });
    if (!newHand) D3.sync(st3(S.phase === 'deal'), c => at.get(c) || onGlass(spot('hand', c, 0, 1))).forEach(x => p && played(x.c, S.trick.indexOf(x.c), (S.you + x.r) & 3));
    if (p?.phase === 'trick' && S.phase !== 'trick') snd('sweep');
  } else {
  // cards leaving the trick go to whoever won it
  const want = new Set([...S.hand, ...S.trick]); if (S.trumpUp && S.dealer !== meSeat()) want.add(S.trumpCard);
  const w = S.last ? rel(S.last.winner) : 0; let swept = false;
  let nth = 0;
  els.forEach((o, c) => {
    if (want.has(c) || c === pending) return;
    els.delete(c); o.el.classList.remove('mine', 'win', 'up'); swept = true;
    const late = p?.phase === 'trick' ? nth++ * .04 : 0; put(o, spot('s' + w, c), { dur: .4, delay: late }); o.el.style.opacity = 0; setTimeout(() => o.el.remove(), 460 + late * 1000);
  });
  if (swept && p?.phase === 'trick') snd('sweep');

  if (S.trumpUp && S.dealer !== meSeat()) {
    const loc = 'u' + rel(S.dealer); let o = els.get(S.trumpCard);
    if (!o) o = make(S.trumpCard, dealing ? spot('s' + rel(S.dealer), 0) : spot(loc, 0), dealing);
    o.loc = loc; o.el.classList.remove('down'); put(o, spot(loc, S.trumpCard), { delay: dealing ? 1.5 : 0 });
  }
  S.trick.forEach((c, i) => {
    const seat = (S.leader + i) & 3, r = rel(seat); let o = els.get(c);
    const isNew = !o || o.loc[0] !== 't';
    if (!o) o = make(c, spot('s' + r, c), true);
    o.loc = 't' + r; o.el.classList.remove('down', 'mine', 'no', 'up', 'hint', 'drag'); o.el.tabIndex = -1;
    put(o, spot('t' + r, c, i)); if (isNew && !o.quiet) fly(o, { up: .3 });
    if (isNew && p && !o.quiet) played(c, i, seat); o.quiet = false;
  });
  }
  if (!dealing) layHand();

  const g = $('#game'); g.classList.toggle('turn', myTurn && pending < 0); g.classList.toggle('watch', !!S.watch);
  if (S.phase === 'trick' && (!p || p.phase !== 'trick')) {
    const c = S.last.cards[(S.last.winner - S.last.leader + 4) & 3];
    setTimeout(() => { if (D3) { if (S?.phase === 'trick') { D3.shine(c); if (S.last.pts && S.opts.count) plus(S.last.winner, S.last.pts); } return; } const o = els.get(c); if (o && S?.phase === 'trick') { o.el.classList.add('win'); o.el.style.zIndex = 60; if (S.last.pts && S.opts.count) plus(S.last.winner, S.last.pts); } }, 420);
  }
  if (myTurn && (!p || p.turn !== S.turn || p.phase !== 'play')) { snd('turn'); buzz(25); }
  drawBar(); drawSeats(); drawDock(); spotlight(); drawPause(); coachTurn();
  if (S.paused && !p?.paused && p && S.paused.by !== S.you) snd('say');
  if (S.phase === 'handEnd') { const again = p?.phase === 'handEnd'; if (again) drawOver(false); else { clearTimeout(overT); overT = setTimeout(() => S?.phase === 'handEnd' && drawOver(true), p ? 650 : 0); } }
  else { clearTimeout(overT); $('#over').hidden = true; }
}
function played(c, i, seat) {
  const cut = i > 0 && suitOf(c) === S.trump && suitOf(S.trick[0]) !== S.trump;
  setTimeout(() => {
    snd(cut ? 'cut' : 'card');
    if (cut) { buzz(40); const g = $('#game'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); setTimeout(() => g.classList.remove('shake'), 400); }
    else if (seat === S?.you) buzz(12);
  }, seat === S.you ? 90 : 250);
}
function deal3() {
  snd('deal'); air.clear(); order.forEach(c => air.add(c)); layHand();
  const land = c => { air.delete(c); els.get(c)?.el.classList.remove('air'); };
  D3.deal(st3(true), i => onGlass(spot('hand', order[i], i, order.length)), land); D3.fresh = false;
  clearTimeout(deal3.t); deal3.t = setTimeout(() => air.forEach(land), 3400); // whatever happens in the scene, my cards are there
}
function dealIn() {
  snd('deal'); const from = spot('s' + rel(S.dealer), 0);
  order.forEach((c, i) => { const o = make(c, { ...from, z: 90 + i }, true); o.loc = 'hand'; put(o, spot('hand', c, i, order.length), { delay: .15 + i * .13 }); fly(o, { up: .2, delay: .15 + i * .13 }); flipAt(o, .5 + i * .13); o.el.classList.remove('down'); });
  for (let r = 1; r < 4; r++) for (let k = 0; k < 5; k++) {
    if (((S.you + r) & 3) === S.dealer) continue;
    const el = document.createElement('div'); el.className = 'card'; el.innerHTML = '<div class="in"><div class="b flat"></div></div><i class="sd"></i>'; dress(el, 0);
    const o = { el }; put(o, from); $('#cards').append(el); void el.offsetWidth;
    put(o, { ...spot('s' + r, k), s: .4 }, { delay: .1 + k * .26 + r * .06 }); setTimeout(() => el.remove(), 750 + k * 260);
  }
  setTimeout(() => { if (S?.phase !== 'lobby') els.forEach(o => { o.el.style.transitionDelay = ''; flipAt(o, 0); }); }, 2300);
}
function layHand() {
  const myTurn = S.phase === 'play' && S.turn === S.you, list = order.filter(c => c !== pending);
  list.forEach((c, i) => {
    let o = els.get(c); if (!o) { o = make(c, spot('hand', c, i, list.length), false); }
    o.loc = 'hand'; const cl = o.el.classList; cl.add('mine'); cl.remove('down');
    cl.toggle('no', myTurn && !S.legal.includes(c)); cl.toggle('up', c === lifted);
    o.el.tabIndex = 0; o.el.setAttribute('aria-label', cardName(c));
    if (D3) cl.toggle('air', air.has(c));
    if (drag?.c !== c || !drag.moved) put(o, spot('hand', c, i, list.length));
  });
}
function drawBar() {
  $('#slip').innerHTML = tallySVG(S.tally, S.you, { show: G.W < 480 && !G.land ? (S.tally.length > 1 ? 2 : 1) : 4 }).svg; $('#slip').setAttribute('aria-label', t('review'));
  const nm = t(SUITS[S.trump]);
  $('#call').hidden = !S.opts.renuncia; $('#call').setAttribute('aria-label', t('callQ'));
  $('#inlay').innerHTML = suitSVG(S.trump); $('#inlay').className = S.trump === 1 || S.trump === 2 ? 'r' : '';
  $('#trump').innerHTML = `${suitSVG(S.trump)}<span>${t('trump')}</span>`; $('#trump').title = t('trumpIs', { s: nm });
}
function seatHTML(p, i) {
  const act = S.turn === i && S.phase === 'play';
  return `<div class="face" data-face="${i}">${avatarSVG(p.av, p.name)}${i === S.dealer ? '<div class="deal">D</div>' : ''}${p.coach && i !== meSeat() ? `<div class="learn" title="${t('coachBadge')}">${icon('bulb')}</div>` : ''}${p.mic ? `<div class="mute">${icon('mic')}</div>` : !p.bot && !S.solo && !S.watch ? `<div class="mute no">${icon('micoff')}</div>` : p.bot && !S.solo && !S.tour ? `<div class="mute add">${icon('plus')}</div>` : ''}</div><div class="nm">${esc(p.name)}</div><div class="n">${'<i></i>'.repeat(p.n)}</div>`;
}
const vids = new Map();
function drawSeats() {
  const box = $('#seats');
  S.seats.forEach((p, i) => {
    const r = rel(i); let e = box.querySelector(`[data-s="${i}"]`);
    if (!e) { e = document.createElement('div'); e.dataset.s = i; box.append(e); }
    const html = seatHTML(p, i); if (e.h !== html) { e.innerHTML = e.h = html; }
    const st = i === S.you ? rtc.media.local : rtc.media.streams.get(i), cam = p.cam && st?.getVideoTracks().length;
    e.className = `seat r${r} k${r & 1}${e.classList.contains('big') && cam ? ' big' : ''}${S.turn === i && S.phase === 'play' ? ' act' : ''}${p.on ? '' : ' off'}${p.bot && !S.solo && !S.tour ? ' bot' : ''}${cam ? ' cam' : ''}`;
    e.style.left = G.seat[r].x + 'px'; e.style.top = G.seat[r].y + 'px';
    attach(i, p, e.firstChild);
  });
}
// Puts a player's live picture and voice on their seat, in the lobby and at the table.
function attach(i, p, box) {
  const st = i === S.you ? rtc.media.local : rtc.media.streams.get(i), cam = p.cam && st?.getVideoTracks().length;
  let v = vids.get(i);
  if (st && !p.bot) {
    if (!v) { v = document.createElement('video'); v.autoplay = v.playsInline = true; v.setAttribute('playsinline', ''); vids.set(i, v); }
    v.muted = i === S.you; if (v.srcObject !== st) v.srcObject = st; v.style.opacity = cam ? 1 : 0;
    if (v.parentNode !== box) box.insertBefore(v, box.firstChild.nextSibling);
    v.style.scale = i === S.you ? '-1 1' : ''; if (v.paused) v.play?.().catch(() => {});
  } else if (v) { v.srcObject = null; v.remove(); vids.delete(i); }
}
setInterval(() => { // green ring around whoever is talking
  if (!S || S.solo) return;
  S.seats.forEach((p, i) => {
    const on = p && !p.bot && p.mic && rtc.speaking(audio(), i, i === S.you ? rtc.media.local : rtc.media.streams.get(i));
    document.querySelectorAll(`[data-face="${i}"]`).forEach(f => f.classList.toggle('talks', !!on));
  });
}, 120);
addEventListener('pointerdown', () => vids.forEach(v => v.paused && v.play().catch(() => {})));
function spotlight() {
  const i = S.phase === 'trick' ? S.last.winner : S.phase === 'play' ? S.turn : S.dealer, p = G.seat[rel(i)], b = $('#beam');
  b.style.transform = `translate(${rel(i) ? p.x : G.cx}px,${rel(i) ? p.y : G.handY - G.h / 2}px)`; b.className = rel(i) & 1 ? 'b' : 'a';
}
function drawDock() {
  const a = teamOf(S.you), nm = i => esc(S.seats[i].name), st = $('#status'); clearInterval(countT);
  let m = '';
  if (S.phase === 'deal') m = S.dealer === meSeat() ? t('dealingYou') : t('dealing', { n: nm(S.dealer) });
  else if (S.phase === 'play') m = S.turn === meSeat() ? `<b>${t('yourTurn')}</b>` : t('theirTurn', { n: nm(S.turn) });
  else if (S.last) m = S.last.winner === meSeat() ? t('takesYou') : t('takes', { n: nm(S.last.winner) });
  const sub = S.watch ? (S.pts ? `${S.pts[0]} – ${S.pts[1]}` : '') : S.pts ? t('points', { a: S.pts[a], b: S.pts[1 - a] }) : t('tricks', { a: S.took[a], b: S.took[1 - a] });
  st.className = S.phase === 'play' && S.turn === meSeat() ? 'go' : '';
  st.innerHTML = `<div class="ln"><span>${m}</span><i id="clk"></i></div><small>${sub}${S.mult > 1 ? `. ${t('double')}` : ''}</small>`;
  if (S.left && S.phase === 'play') { const end = Date.now() + S.left; const f = () => { const s = Math.ceil((end - Date.now()) / 1000), k = $('#clk'); if (k) k.textContent = s <= 15 && s >= 0 ? ` ${s}` : ''; }; f(); countT = setInterval(f, 500); }
  const b = (a2, ic, l, on) => `<button class="round ${on ? 'on' : ''}" data-a="${a2}" aria-label="${l}">${icon(ic)}</button>`;
  const h = (S.opts.signals !== 'off' ? b('sig', 'hand', t('signals'), !$('#sig').hidden) : '') + (S.solo ? (me.coach === 'off' ? b('hint', 'bulb', t('adviseMe')) : '') : b('mic', rtc.media.mic ? 'mic' : 'micoff', t('mic'), rtc.media.mic) + b('cam', rtc.media.cam ? 'cam' : 'camoff', t('cam'), rtc.media.cam) + b('say', 'chat', t('say')));
  { const e = $('#gallery'), on = S.watch && !S.tour, x = on ? crewUI.gallery(S) : ''; if (e.h !== x) e.innerHTML = e.h = x; e.hidden = !on; const y = $('#eyes'), k = S.eyes?.length || 0; y.hidden = !k; if (y.n !== k) y.innerHTML = `${icon('eye')}${y.n = k}`; }
  if (S.watch) { const w = b('tStopLook', 'back', t('tStopWatch')); const q = $('#tools'); if (q.h !== w) q.innerHTML = q.h = w; $('#sig').hidden = true; return; }
  if (S.opts.signals === 'off') $('#sig').hidden = true;
  const tl = $('#tools'); if (tl.h !== h) tl.innerHTML = tl.h = h;
}
function bubble(i, txt) {
  if (!S || S.phase === 'lobby') return; snd('say');
  const r = rel(i), p = G.seat[r], e = document.createElement('div'); e.className = 'bubble'; e.textContent = txt;
  e.style.left = p.x + [-26, 26, 0, -26][r] + 'px'; e.style.top = p.y + [-88, 48, 48, 48][r] + 'px'; e.style.setProperty('--tx', ['0', '-100%', '-50%', '0'][r]);
  $('#marks').append(e); $('#marks').style.zIndex = 30; setTimeout(() => e.remove(), 2600);
}
/* ---------- beginner mode: what to play, and why ---------- */
const tip = { at: '', a: null, hide: '', wait: '' }; // advice belongs to one turn; `at` says which
const coachSeg = () => seg('me.coach', me.coach, [['off', t('coachOff')], ['ask', t('coachAsk')], ['always', t('coachAlways')]]);
const turnKey = () => S && S.phase === 'play' && S.turn === meSeat() && !S.paused && pending < 0 ? `${S.handNo}:${10 - S.hand.length}` : '';
function askAdvice() { const k = turnKey(); if (!k) return S && toast(t('notTurn')); tip.hide = ''; tip.wait = k; send({ t: 'advise' }); drawCoach(); }
function gotAdvice(m) {
  if (!turnKey() || !S.hand.includes(m.a.c)) return;
  tip.at = turnKey(); tip.wait = ''; tip.a = m.a; lifted = m.a.c; layHand(); drawCoach(); snd('sign');
}
function coachTurn() { // called whenever the table changes
  const k = turnKey();
  if (k && me.coach === 'always' && tip.at !== k && tip.hide !== k && tip.wait !== k) return askAdvice();
  drawCoach();
}
const spoken = cardName;
function reason(a) {
  const nm = i => esc(S.seats[i].name), su = x => t(SUITS[x]);
  const v = { c: spoken(a.c), s: su(a.s), p: a.p, mate: nm(a.mate), pot: a.pot, top: a.top === undefined ? '' : spoken(a.top), save: a.save === undefined ? '' : spoken(a.save), led: a.led === undefined ? '' : su(a.led), foes: (a.foes || []).map(nm).join(` ${t('andOr')} `), foe: a.foe === undefined ? '' : nm(a.foe) };
  return `${t('w_' + a.k, v)}${a.tip ? `<span class="more"> ${t('tip_' + a.tip, v)}</span>` : ''}`;
}
function drawCoach() {
  const e = $('#coach'), k = turnKey(), on = k && tip.at === k && tip.hide !== k;
  const html = !k || !$('#over').hidden ? '' : on ? `<div class="tipbox"><i>${icon('bulb')}</i><p><b>${t('advice', { c: spoken(tip.a.c) })}</b> ${reason(tip.a)}</p><button data-a="coachHide" aria-label="${t('close')}">${icon('x')}</button></div>`
    : tip.wait === k ? `<div class="pill">${icon('bulb')}${t('thinking')}</div>` : me.coach !== 'off' ? `<button class="pill" data-a="coachAsk">${icon('bulb')}${t('adviseMe')}</button>` : '';
  if (e.h !== html) e.innerHTML = e.h = html; e.hidden = !html;
  if (on) { // never cover the numbers on the cards: smaller type first, then drop the extra tip
    const x = e.firstChild, more = x.querySelector('.more'), tall = () => e.offsetTop < G.handY - G.h / 2 + (G.land ? 30 : 32);
    x.classList.remove('sm'); if (more) more.hidden = false;
    if (tall()) x.classList.add('sm');
    if (tall() && more) { more.hidden = true; x.classList.remove('sm'); if (tall()) x.classList.add('sm'); }
  }
  els.forEach((o, c) => o.el.classList.toggle('tip', !!on && c === tip.a.c));
}

/* ---------- hand signals ---------- */
const sigs = new Map(); // seat -> the signal currently showing there
function showSignal(i, g) {
  if (!S || S.phase === 'lobby') return;
  const mine = i === S.you, r = rel(i), told = mine || r === 2, p = G.seat[r]; let o = sigs.get(i);
  const pairs = o && o.list.length === 1 && o.list[0] < 9 && g < 9 && (o.list[0] < 4) !== (g < 4); // a suit and a card go together
  if (o) clearTimeout(o.end);
  if (!pairs) { o?.el.remove(); o = { el: document.createElement('div'), list: [] }; sigs.set(i, o); $('#marks').append(o.el); }
  o.list.push(g); o.list.sort((a, b) => (b < 4) - (a < 4));
  // The other team sees the gesture, not what it means.
  o.el.className = `sigb r${r}${mine ? ' mine' : ''}`;
  o.el.innerHTML = o.list.map(x => `<div>${gesture(x, true)}${told ? `<span>${list('sg')[x]}</span>` : ''}</div>`).join('');
  o.el.style.left = p.x + 'px'; o.el.style.top = (mine && !$('#sig').hidden ? $('#sig').offsetTop - 8 : p.y + [-34, -30, 34, -30][r]) + 'px'; $('#marks').style.zIndex = 30;
  snd({ 9: 'knock2', 4: 'tap2', 5: 'tap1' }[g] || 'sign'); if (!mine) buzz(g === 9 ? [30, 60, 30] : 18);
  o.end = setTimeout(() => { o.el.remove(); if (sigs.get(i) === o) sigs.delete(i); }, mine ? 1900 : 3800);
}
function drawTray() {
  $('#sig').innerHTML = TRAY.map(g => `<button data-a="sigIt" data-i="${g}" aria-label="${list('sgd')[g]}">${gesture(g)}<span>${list('sg')[g]}</span></button>`).join('');
}
function plus(seat, n) { const p = G.seat[rel(seat)], e = document.createElement('div'); e.className = 'plus'; e.textContent = '+' + n; const r = rel(seat); e.style.left = p.x + [0, -8, 0, 8][r] + 'px'; e.style.top = p.y - (r === 2 ? -58 : 58) + 'px'; $('#marks').style.zIndex = 30; $('#marks').append(e); setTimeout(() => e.remove(), 1300); }

/* ---------- end of a hand ---------- */
function matchCount() { const a = teamOf(S.you); return { a: S.tally.filter(m => m.won === a).length, b: S.tally.filter(m => m.won === 1 - a).length }; }
function drawOver(first) {
  const r = S.result, a = teamOf(S.you), won = r.win === a, over = r.match >= 0, box = $('#over'), nm = i => esc(S.seats[i].name);
  const title = r.kind === 'tie' ? t('tied') : r.kind === 'renuncia' ? t(won ? 'renW' : 'renL') : r.kind === 'bandeira' ? t(won ? 'bandeira' : 'bandeiraL') : over ? t(won ? 'matchW' : 'matchL') : r.kind === 'double' ? t(won ? 'dbl' : 'dblL') : t(won ? 'wonHand' : 'lostHand');
  const mc = matchCount(), nmT = k => S.tour ? esc(S.tour.names[k] || '') : `${nm(k)} & ${nm(k + 2)}`, us = S.watch ? nmT(0) : t('us'), them = S.watch ? nmT(1) : t('them');
  const head = r.win < 0 ? title : S.watch ? t(r.over ? 'tWonRound' : over ? 'tWonMatch' : 'tWonHand', { n: nmT(r.win) }) : r.over ? t(won ? 'tRoundW' : 'tRoundL') : title;
  const text = r.kind === 'tie' ? t(S.mult > 1 ? 'tieD' : 'tieT') : r.kind === 'renuncia' ? (r.hit ? t('renHit', { a: nm(r.caller), b: nm(r.hit.seat), c: cardName(r.hit.c), s: t(SUITS[r.hit.suit]) }) : t('renMiss', { a: nm(r.caller) })) : r.worth === 1 ? t('worth1') : t('worthN', { n: r.worth });
  if (first) {
    const T = tallySVG(S.tally, S.you, { show: 3, names: S.watch ? null : [t('us'), t('them')], draw: r.win >= 0 ? { from: r.from } : null });
    box.innerHTML = `<div class="sheetpaper ${won ? '' : 'bad'}"><div><h2>${head}</h2>
      ${r.kind === 'renuncia' ? '' : `<div class="score"><div class="k0 ${r.win === 1 - a ? 'lose' : ''}"><small>${us}</small>${r.pts[a]}</div><div class="k1 ${won ? 'lose' : ''}"><small>${them}</small>${r.pts[1 - a]}</div></div>`}
      <p>${text}${over && !S.watch && !(S.tour && S.tour.need === 1) ? ` ${t('matches', mc)}` : ''}</p></div>
      <div class="bigtally">${T.svg}</div>
      <div class="ctl"></div></div>`;
    box.hidden = false; closeSheet();
    if (r.win >= 0) for (let i = 0; i < Math.max(1, r.gain); i++) setTimeout(() => S?.phase === 'handEnd' && snd('pen'), 550 + i * 420);
    if (!S.watch && won && (over || r.kind === 'bandeira')) { snd('big'); party(); buzz([40, 60, 40, 60, 120]); } else snd(won ? 'good' : r.win < 0 ? 'turn' : 'bad');
    if (over && !S.watch) {
      const key = `${S.code}:${S.handNo}`;
      if (store.get('counted', '') !== key) { store.set('counted', key); stats.p++; if (won) stats.w++; if (won && r.kind === 'bandeira') stats.b++; store.set('stats', stats); }
    }
  }
  // Underneath: a bar that runs down to the next deal, or who paused.
  const ctl = box.querySelector('.ctl'); if (!ctl) return;
  if (first) box.total = S.left || 1;
  const key = S.paused ? 'p' + S.paused.name : 'r'; if (!first && ctl.k === key) return; ctl.k = key;
  ctl.innerHTML = S.paused ? `<p class="who">${pausedBy()}</p>${S.watch ? '' : `<button class="btn main" data-a="resume">${icon('go')}${t('resume')}</button>`}`
    : `<div class="next"><span>${t(r.over ? 'tBackSoon' : over ? 'nextMatch' : 'nextHand')}</span><i><b style="--f:${Math.min(1, (S.left || 0) / box.total)};animation-duration:${S.left || 0}ms"></b></i></div>`;
  ctl.innerHTML += `<div class="pairs">${S.paused || S.watch || r.over ? '' : `<button class="btn ghost" data-a="pause">${t('pause')}</button>`}${S.prev && !S.watch ? `<button class="btn ghost" data-a="replay">${t('replayHand')}</button>` : ''}</div>`;
}
const pausedBy = () => S.paused.by === meSeat() ? t('pausedYou') : t('pausedBy', { n: esc(S.paused.name) });
function drawPause() {
  const on = !!S.paused, mid = on && S.phase !== 'handEnd', e = $('#paused');
  $('#game').classList.toggle('stopped', mid); $('#pause').hidden = !!S.watch; $('#pause').innerHTML = icon(on ? 'go' : 'pause'); $('#pause').setAttribute('aria-label', t(on ? 'resume' : 'pause'));
  e.hidden = !mid; if (mid) e.innerHTML = `<div class="pcard"><span class="big">${icon('pause')}</span><h2>${t('pausedT')}</h2><p>${S.solo ? t('pausedSolo') : `<b>${pausedBy()}.</b> ${t(S.tour ? 'pausedTour' : 'pausedS')}`}</p>${S.watch ? '' : `<button class="btn main" data-a="resume">${icon('go')}${t('resume')}</button>`}</div>`;
}
function party() { // shards of tile
  if (lostPointer.matches) return;
  const c = $('#fx'), x = c.getContext('2d'), d = Math.min(2, devicePixelRatio), W = c.width = innerWidth * d, H = c.height = innerHeight * d;
  const col = me.look === 'night' ? ['#F5A524', '#FFC861', '#E8E4DA', '#6AA8FF', '#8A560C', '#fff'] : ['#17389A', '#F0AE1C', '#fff', '#C4162A', '#1F7A56', '#8FB0F5'];
  const ps = Array.from({ length: 130 }, (_, i) => ({ x: W * (i % 2 ? .02 : .98), y: H * .7, vx: (i % 2 ? 1 : -1) * (4 + Math.random() * 13) * d, vy: -(9 + Math.random() * 17) * d, r: Math.random() * 6, vr: (Math.random() - .5) * .3, s: (7 + Math.random() * 11) * d, c: col[i % 6], k: 3 + (i % 3) }));
  let n = 0, last = performance.now();
  (function f(now) {
    const dt = Math.min(2.5, (now - last) / 16.7 || 1); last = now; x.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += .42 * d * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.cos(p.r * 1.7)); x.fillStyle = p.c; x.beginPath();
      for (let i = 0; i < p.k; i++) { const a = i / p.k * 6.283; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * p.s, Math.sin(a) * p.s); } x.fill(); x.restore();
    }
    if ((n += dt) < 260) requestAnimationFrame(f); else x.clearRect(0, 0, W, H);
  })(last);
}

/* ---------- playing a card: tap twice, or throw it ---------- */
function playCard(c) {
  if (S.paused) return false;
  if (S.phase !== 'play' || S.turn !== S.you) { toast(t('notTurn')); return false; }
  if (pending >= 0) return false;
  if (!S.legal.includes(c)) { toast(t('mustFollow', { s: t(SUITS[suitOf(S.trick[0])]) })); buzz([20, 40, 20]); return false; }
  const o = els.get(c); pending = c; lifted = -1;
  if (D3) { const led = S.trick.length ? suitOf(S.trick[0]) : suitOf(c); D3.play(c, 0, S.trick.length, onGlass(o.p), { cut: suitOf(c) === S.trump && led !== S.trump }); o.el.remove(); els.delete(c); $('#game').classList.remove('turn'); played2(c); layHand(); } else {
  o.loc = 't0'; o.quiet = true; o.el.classList.remove('mine', 'up', 'hint', 'drag'); $('#game').classList.remove('turn');
  put(o, spot('t0', c, S.trick.length), { dur: .3 }); fly(o, { up: .14, dur: .3 }); played2(c); layHand(); }
  send({ t: 'play', c }); drawCoach();
  setTimeout(() => { if (pending === c && S?.hand.includes(c)) { pending = -1; render(S); } }, 6000);
  return true;
}
function played2(c) { const led = S.trick.length ? suitOf(S.trick[0]) : suitOf(c), cut = suitOf(c) === S.trump && led !== S.trump; snd(cut ? 'cut' : 'card'); buzz(cut ? 40 : 12); }
$('#cards').addEventListener('pointerdown', e => {
  const el = e.target.closest('.card.mine'); if (!el || drag || !S) return;
  const c = +el.dataset.c, i = order.indexOf(c), p = spot('hand', c, i, order.length);
  drag = { c, id: e.pointerId, x: e.clientX, y: e.clientY, ox: p.x, oy: p.y, moved: false, el, t: performance.now() };
  try { el.setPointerCapture(e.pointerId); } catch { /* fine */ }
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, o = els.get(drag.c);
  if (!o) { drag = null; return; }
  if (!drag.moved && Math.hypot(dx, dy) < 9) return;
  if (!drag.moved) { drag.moved = true; lifted = -1; snd('lift'); drag.el.classList.add('drag'); layHand(); }
  drag.dx = dx; drag.dy = dy;
  if (!drag.raf) { const d = drag; d.vx = 0; d.lx = dx; const f = () => { if (drag !== d) return; d.vx += ((d.dx - d.lx) - d.vx) * .28; d.lx = d.dx; put(o, { x: d.ox + d.dx, y: d.oy + d.dy, r: Math.max(-18, Math.min(18, d.vx * 1.3 + d.dx * .02)), s: 1.1, z: 900 }); d.raf = requestAnimationFrame(f); }; f(); }
  if (dy > -G.h * .45) { // sliding along the hand re-arranges it
    const n = order.length, list = order.filter(c => c !== drag.c);
    let k = 0; while (k < n - 1 && drag.ox + dx > spot('hand', -1, k, n).x + (spot('hand', -1, 1, Math.max(2, n)).x - spot('hand', -1, 0, Math.max(2, n)).x) / 2) k++;
    list.splice(k, 0, drag.c); if (list.join() !== order.join()) { order = list; layHand(); }
  }
});
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null; d.el.classList.remove('drag'); if (!S || !els.has(d.c)) return;
  if (e.type === 'pointercancel') return layHand();
  if (d.moved) {
    const flick = d.dy / Math.max(1, performance.now() - d.t) < -.55 && d.dy < -36;
    if ((d.dy < -G.h * .5 || flick) && playCard(d.c)) return;
    return layHand();
  }
  tap(d.c);
}
function tap(c) {
  if ((lifted === c || me.oneTap) && S.phase === 'play' && S.turn === S.you) { if (!playCard(c)) { lifted = -1; layHand(); } return; }
  lifted = lifted === c ? -1 : c; snd('lift'); layHand();
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
$('#cards').addEventListener('keydown', e => { const el = e.target.closest('.card.mine'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(+el.dataset.c); } });
$('#seats').addEventListener('click', e => { const bot = e.target.closest('.seat.bot'); if (bot) return S.watch ? sitIn(+bot.dataset.s) : inviteSheet(+bot.dataset.s); const s = e.target.closest('.seat.cam'); if (!s) return; const was = s.classList.contains('big'); $('#seats').querySelectorAll('.big').forEach(x => x.classList.remove('big')); s.classList.toggle('big', !was); });
$('#felt').addEventListener('pointerdown', () => { if (!$('#sig').hidden) { $('#sig').hidden = true; drawDock(); } if (S && lifted >= 0) { lifted = -1; layHand(); } });

/* ---------- themes ---------- */
function themes() {
  const keep = me.deck, peek = k => { setDeck(k, me.look); const h = [37, 29].map((c, i) => `<div class="pc" style="--i:${i}">${cardSVG(c)}</div>`).join(''); return h; };
  const decks = DECKS.map(k => `<button data-seg="me.deck" data-v='"${k}"' aria-pressed="${k === me.deck}"><span class="sw dk">${peek(k)}</span><span>${t('deck_' + k)}</span></button>`).join('');
  setDeck(keep, me.look);
  const tables = TABLES.map(k => `<button data-seg="me.table" data-v='"${k}"' aria-pressed="${k === me.table}"><span class="sw tt tt-${k}"><i></i></span><span>${t('table_' + k)}</span></button>`).join('');
  return `<h3 class="swh">${t('viewT')}</h3><div class="swatches two">${['flat', '3d'].map(k => `<button data-seg="me.view" data-v='"${k}"' aria-pressed="${k === me.view}"><span class="sw vw vw-${k}"><i></i></span><span>${t('view_' + k)}</span></button>`).join('')}</div><h3 class="swh">${t('tableT')}</h3><div class="swatches">${tables}</div><h3 class="swh">${t('deckT')}</h3><div class="swatches">${decks}</div>`;
}

/* ---------- replay: step through a hand trick by trick ---------- */
// 'now' is this hand so far: only tricks everyone has already seen. 'prev' is the last finished hand,
// which may also show every player's cards, since that hand is over.
const rp = { w: 'prev', i: 0, shown: null };
function rpData(w) {
  if (!S) return null;
  if (w === 'prev') return S.prev;
  return S.tricks && { tricks: S.tricks, deal: null, names: S.seats.map(p => p.name), trump: S.trump, trumpCard: S.trumpCard, dealer: S.dealer, revokes: [], live: true };
}
function replay(w, i) {
  if (!rpData(w) || (w === 'now' && !S.tricks.length)) { w = w === 'now' ? 'prev' : 'now'; i = undefined; }
  const P = rpData(w); if (!P || !P.tricks.length) return toast(t('rpNone'));
  rp.w = w; rp.i = i ?? P.tricks.length; rp.shown = null;
  openSheet('', 'replay'); drawReplay();
}
function step(d) { const P = rpData(rp.w); if (!P) return; const lo = P.deal ? 0 : 1, n = Math.max(lo, Math.min(P.tricks.length, rp.i + d)); if (n !== rp.i) { rp.i = n; drawReplay(); snd('lift'); } }
function drawReplay(before) {
  if (!S || !sheet.open || sheet.dataset.kind !== 'replay') return;
  let P = rpData(rp.w);
  if (!P && rp.w === 'now') { rp.w = 'prev'; P = rpData('prev'); }
  if (P && rp.w === 'now' && !P.tricks.length && S.prev) { rp.w = 'prev'; rp.i = 0; P = S.prev; } // a new hand has just begun
  if (!P || !P.tricks.length) return closeSheet();
  if (rp.w === 'now' && before?.tricks && rp.i === before.tricks.length && P.tricks.length > rp.i) rp.i = P.tricks.length; // watching live: follow along
  const N = P.tricks.length, lo = P.deal ? 0 : 1; rp.i = Math.max(lo, Math.min(N, rp.i));
  const k = rp.i, x = k ? P.tricks[k - 1] : null, us = teamOf(S.you), nm = i => esc(P.names[i] ?? '');
  const id = `${rp.w}:${P.no ?? S.handNo}:${k}`, tabsOn = !!(S.prev && S.tricks?.length && S.phase !== 'handEnd');
  if (before && rp.shown === `${id}:${N}:${tabsOn}`) return; // nothing new to draw
  const fresh = !rp.shown?.startsWith(id + ':'); rp.shown = `${id}:${N}:${tabsOn}`;
  let a = 0, b = 0; for (const q of P.tricks.slice(0, k)) if (q.w >= 0) teamOf(q.w) === us ? a += q.p : b += q.p;
  const totals = !S.watch && (!P.live || S.opts.count);
  const seats = [0, 1, 2, 3].map(r => {
    const seat = (S.you + r) & 3, o = x ? (seat - x.l + 4) & 3 : -1, c = x ? (o < x.c.length ? x.c[o] : -1) : seat === P.dealer ? P.trumpCard : -1;
    const rev = c >= 0 && P.revokes.some(v => v.seat === seat && v.c === c);
    return `<div class="rp-s r${r} k${r & 1} ${x && x.w === seat ? 'w' : ''}" style="--o:${o}"><div class="rp-c ${c < 0 ? 'empty' : ''}">${c >= 0 ? `${cardSVG(c)}${x ? `<i>${o + 1}</i>` : ''}${rev ? `<em>${t('rpRev')}</em>` : ''}` : ''}</div><span>${seat === meSeat() ? t('you') : nm(seat)}</span></div>`;
  }).join('');
  const line = !x ? t(P.dealer === meSeat() ? 'rpDealYou' : 'rpDeal', { n: nm(P.dealer), c: cardName(P.trumpCard), s: t(SUITS[P.trump]) })
    : x.w < 0 ? t('rpStop', { n: P.caller === meSeat() ? t('you') : nm(P.caller) })
      : `${t(x.w === meSeat() ? 'rpTookYou' : 'rpTook', { n: nm(x.w), p: x.p })}${totals ? ` ${t('points', { a, b })}.` : ''}`;
  let hands = '';
  if (P.deal) {
    const gone = new Set(P.tricks.slice(0, Math.max(0, k - 1)).flatMap(q => q.c)), now = new Set(x ? x.c : []);
    hands = `<div class="rp-h"><h3>${t('rpHands')}</h3>${[0, 2, 1, 3].map(r => { const seat = (S.you + r) & 3;
      return `<div class="row k${r & 1}"><b>${seat === meSeat() ? t('you') : nm(seat)}</b><div>${P.deal[seat].filter(c => !gone.has(c)).map(c => `<span class="${now.has(c) ? 'go' : ''}">${cardSVG(c)}</span>`).join('')}</div></div>`; }).join('')}${x ? `<small>${t('rpHandsS')}</small>` : ''}</div>`;
  }
  const tabs = tabsOn ? `<div class="seg rp-tabs" role="group">${['prev', 'now'].map(w => `<button data-a="rpTab" data-w="${w}" aria-pressed="${w === rp.w}">${t(w === 'prev' ? 'rpPrev' : 'rpNow')}</button>`).join('')}</div>` : '';
  const dots = Array.from({ length: N - lo + 1 }, (_, j) => j + lo).map(j => `<button data-a="rpGo" data-i="${j}" aria-label="${j ? t('rpGo', { k: j }) : t('rpDealH')}" aria-current="${j === k}"><span class="${j ? '' : 'd0'}"></span></button>`).join('');
  sheet.firstChild.innerHTML = `<h2>${t('replay')}</h2>${tabs}
    <div class="rp ${fresh ? '' : 'still'}"><div class="rp-a">
      <div class="rp-head"><b>${k ? t('rpTrick', { k, n: 10 }) : t('rpDealH')}</b><span class="tr">${suitSVG(P.trump)}${t('trump')}</span></div>
      <div class="rp-t" data-swipe>${suitSVG(P.trump)}${seats}</div>
      <p class="rp-line" aria-live="polite">${line}</p>
      <div class="rp-nav"><button class="round" data-a="rpStep" data-d="-1" aria-label="${t('rpBack')}" ${k <= lo ? 'disabled' : ''}>${icon('back')}</button><div class="rp-dots">${dots}</div><button class="round" data-a="rpStep" data-d="1" aria-label="${t('rpNext')}" ${k >= N ? 'disabled' : ''}>${icon('fwd')}</button></div>
    </div>${hands}</div>
    <button class="btn main" data-a="close">${t('done')}</button>`;
}
sheet.addEventListener('pointerdown', e => { const z = e.target.closest('[data-swipe]'); if (z) rp.sx = e.clientX; else rp.sx = null; });
sheet.addEventListener('pointerup', e => { if (rp.sx == null || sheet.dataset.kind !== 'replay') return; const dx = e.clientX - rp.sx; rp.sx = null; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); });
addEventListener('keydown', e => { if (sheet.open && sheet.dataset.kind === 'replay' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } });

/* ---------- sheets ---------- */
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
const standalone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone;
function settingsSheet() {
  const ios = isIOS(), and = /Android/.test(navigator.userAgent);
  const inGame = S && S.phase !== 'lobby';
  openSheet(`<h2>${t('settings')}</h2>${themes()}<div class="opts">
    ${optRow(t('sound'), '', seg('me.sound', me.sound, [[false, t('off')], [true, t('yes')]]))}
    ${optRow(t('coach'), t('coachS'), '')}${coachSeg()}
    ${optRow(t('oneTap'), t('oneTapS'), seg('me.oneTap', me.oneTap, [[false, t('off')], [true, t('yes')]]))}
    ${pingRow()}
    ${optRow(t('cTell'), t('cTellS'), seg('me.tell', me.tell, [[false, t('off')], [true, t('yes')]]))}
    ${optRow(t('letters'), '', seg('me.letters', me.letters, [['KQJ', 'K Q J'], ['RDV', 'R D V']]))}
    ${optRow(t('lang'), '', seg('me.lang', me.lang, [['en', 'English'], ['pt', 'Português']]))}</div>
    ${standalone() || !(ios || and || installEvt) ? '' : `<h3>${t('install')}</h3>${installEvt ? `<button class="btn" data-a="install">${t('installBtn')}</button>` : `<p>${t(ios ? 'installIOS' : 'installAnd')}</p>`}`}
    <div class="stack" style="margin-top:18px">
    ${inGame ? `<button class="btn" data-a="last">${t('last')}</button>${S.prev ? `<button class="btn" data-a="replay">${t('replayLast')}</button>` : ''}${S.tour ? `<button class="btn" data-a="tBoard">${t(T?.opts.format === 'rr' ? 'tBoardRr' : 'tBoard')}</button>` : ''}${S.solo || S.tour || S.watch ? '' : `<button class="btn" data-a="inviteAny">${t('invite')}</button>`}${meSeat() === S.host ? `<button class="btn" data-a="options">${t('tableOpts')}</button>` : ''}<button class="btn" data-a="rules">${t('rules')}</button>${S.watch ? `<button class="btn" data-a="tStopLook">${t('tStopWatch')}</button>` : ''}<button class="btn warn" ${S.watch && !S.tour ? 'hidden' : ''} data-a="${S.tour ? 'tAskLeave' : 'askLeave'}">${t(S.tour ? 'tLeave' : 'leave')}</button>` : ''}
    <button class="btn main" data-a="close">${t('done')}</button></div>`, 'settings');
}
function inviteSheet(seat) {
  if (!S || S.solo) return;
  const bots = S.seats.map((p, i) => p.bot ? i : -1).filter(i => i >= 0);
  if (!bots.length) return toast(t('inviteFull'));
  if (bots.length === 1) seat = bots[0];
  const one = bots.includes(seat);
  openSheet(`<h2>${one ? t('inviteQ', { n: esc(S.seats[seat].name) }) : t('inviteAny')}</h2><p>${t('inviteS')}</p><button class="btn main" data-a="sendInvite" ${one ? `data-i="${seat}"` : ''} style="margin:16px 0 12px">${icon('share')}${t('sendInvite')}</button><button class="btn" data-a="crew" style="margin-bottom:20px">${icon('bell')}${t('cUpS')}</button><p>${t('orCode')}</p><div class="invite"><b>${S.code}</b><img src="/qr/${S.code}.svg${one ? `?s=${seat}` : ''}" alt="QR"></div><button class="btn" data-a="close">${t('close')}</button>`);
}
function optionsSheet() {
  const o = S.opts;
  openSheet(`<h2>${t('tableOpts')}</h2><div class="opts">
    ${optRow(t('signals'), t('signalsWho'), '')}${seg('signals', o.signals, [['off', t('sOff')], ['partner', t('sPartner')], ['open', t('sOpen')]])}
    ${optRow(t('level'), '', seg('level', o.level, [['easy', t('easy')], ['normal', t('normal')], ['hard', t('hard')]]))}
    ${optRow(t('speed'), '', seg('speed', o.speed, [['normal', t('slow')], ['fast', t('fast')]]))}
    ${S.solo ? '' : optRow(t('clock'), '', seg('clock', o.clock, [[0, t('off')], [30, '30 s'], [60, '60 s']]))}
    ${optRow(t('count'), t('countS'), seg('count', o.count, [[false, t('off')], [true, t('yes')]]))}
    ${S.solo ? '' : optRow(t('gOpt'), t('gOptS'), seg('watch', o.watch !== false, [[false, t('off')], [true, t('yes')]]))}</div><p>${t('tableOptsS')}</p><button class="btn main" data-a="close" style="margin-top:12px">${t('done')}</button>`);
}
const rulesSheet = () => openSheet(`<h2>${t('rules')}</h2><h3>${t('r1h')}</h3><p>${t('r1')}</p><h3>${t('r2h')}</h3><div class="order">${[9, 8, 7, 6, 5].map(r => `<div>${cardSVG(10 + r)}${ptsOf(r)}</div>`).join('')}</div><p>${t('r2')}</p><h3>${t('r3h')}</h3><p>${t('r3')}</p><h3>${t('r4h')}</h3><p>${t('r4')}</p><h3>${t('r5h')}</h3><p>${t('r5')}</p><h3>${t('r6h')}</h3><p>${t('r6')}</p><div class="siglist">${TRAY.map(g => `<div>${gesture(g)}<span>${list('sgd')[g]}</span></div>`).join('')}</div><button class="btn main" data-a="close" style="margin-top:14px">${t('done')}</button>`);

const sure = (q, s, yes, act, no, i) => openSheet(`<h2>${q}</h2>${s ? `<p>${s}</p>` : ''}<div class="stack" style="margin-top:14px"><button class="btn warn" data-a="${act}" ${i ? `data-i="${i}"` : ''}>${yes}</button><button class="btn main" data-a="close">${no}</button></div>`);
const ACT = {
  tNew() { if (named()) { session = null; connect(hello({ t: 'create', tour: true })); } },
  tShare: shareTour, tStart() { tell({ k: 'start' }); }, tAgain() { tell({ k: 'again' }); }, tBoard: boardSheet,
  tPick(b) { const i = +b.dataset.i; if (!T.host) return tell({ k: 'pair', a: T.you, b: i }); if (tPick === i) tPick = null; else if (tPick) { tell({ k: 'pair', a: tPick, b: i }); tPick = null; } else tPick = i; snd('lift'); drawTour(T); },
  tSplit(b) { tell({ k: 'split', team: +b.dataset.i }); },
  tKick(b) { const p = T.people.find(x => x.id === +b.dataset.i); if (p) sure(t('tRemoveQ', { n: esc(p.name) }), '', t('tRemoveB'), 'tKickNow', t('keep'), p.id); }, tKickNow(b) { closeSheet(); tell({ k: 'kick', id: +b.dataset.i }); },
  tLook(b) { send({ t: 'look', match: +b.dataset.i }); }, tStopLook() { closeSheet(); if (!T) return leave(); send({ t: 'unlook' }); },
  tAskLeave() { sure(t('tLeaveQ'), t('tLeaveS'), t('tLeave'), 'tLeaveNow', t('stay')); }, tLeaveNow() { leave(); },
  tAskCancel() { sure(t('tCancelQ'), t('tCancelS'), t('tCancel'), 'tCancelNow', t('tGoOn')); }, tCancelNow() { closeSheet(); tell({ k: 'cancel' }); },
  lang() { me.lang = me.lang === 'pt' ? 'en' : 'pt'; saveMe(); setLang(me.lang); if (!$('#nm').value !== !me.name) me.name = $('#nm').value.trim(); home(); },
  tile() { me.name = $('#nm').value.trim(); me.av = (me.av + 1) % 8; saveMe(); $('.pick').innerHTML = avatarSVG(me.av, me.name); snd('lift'); },
  settings: settingsSheet, rules: rulesSheet, close: closeSheet,
  cWatch(b) { if (named()) watchTable(b.dataset.i); }, cLiveNo(b) { unseen.add(b.dataset.i); drawStrip(); },
  gSit() { sitIn(S.seats.findIndex(p => p.bot)); }, eyes() { toast(t('gWho', { n: S.eyes.join(', ') })); },
  crew() { if (S || named()) openCrew(); },
  cPick(b) { const i = b.dataset.i; if (pick.has(i)) pick.delete(i); else pick.add(i); snd('lift'); crewSheet(); },
  cDrop(b) { const p = mates.find(x => x.id === b.dataset.i); if (p) sure(t('cDropQ', { n: esc(p.name) }), t('cDropS'), t('cDropB'), 'cDropNow', t('keep'), p.id); },
  async cDropNow(b) { try { mates = (await post('/crew/forget', { token: me.token, id: b.dataset.i })).mates; store.set('crew', mates); pick.delete(b.dataset.i); } catch { toast(t('reconnect')); } crewSheet(); },
  cCall() { const to = [...pick]; closeSheet(); if (S) { send({ t: 'call', to }); if (S.phase !== 'lobby') toast(t('cSent')); return; } session = null; ringUp = to; connect(hello({ t: 'create' })); },
  cOpen() { closeSheet(); ACT.new(); }, cOn() { setPing(true, ['ping', 'calls', 'starts']); }, cOffLater() { me.callsAsked = true; saveMe(); drawStrip(); },
  cHow() { me.callsAsked = true; saveMe(); openSheet(`<h2>${t('cHowT')}</h2><ol class="steps"><li>${t('cHow1')}</li><li>${t('cHow2')}</li><li>${t('cHow3')}</li></ol><p>${t('cHow4')}</p><button class="btn main" data-a="close" style="margin-top:14px">${t('done')}</button>`); drawStrip(); },
  cSit(b) { joinCode(b.dataset.i); }, cNo(b) { waiting = waiting.filter(c => c.key !== b.dataset.i); drawStrip(); post('/crew/no', { key: b.dataset.i }).catch(() => {}); },
  new() { if (named()) { session = null; connect(hello({ t: 'create' })); } },
  solo() { me.name = $('#nm').value.trim().slice(0, 14); saveMe(); if (!session) hangUp(); startSolo(store.get('solo', null)); },
  join() { const c = $('#cd').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) { toast(t('needCode')); $('#cd').focus(); return; } joinCode(c); },
  sit() { joinCode(linkCode); }, skip() { home.skip = true; history.replaceState(null, '', '/'); home(); },
  share() { share(); }, inviteAny() { inviteSheet(-1); }, options: optionsSheet,
  async sendInvite(b) { await share(b.dataset.i === undefined ? undefined : +b.dataset.i); closeSheet(); },
  sig() { const x = $('#sig'); x.hidden = !x.hidden; if (!x.hidden) drawTray(); drawDock(); },
  sigIt(b) { send({ t: 'sig', g: +b.dataset.i }); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); },
  start() { send({ t: 'start' }); },
  sitAt(b) { const i = +b.dataset.i; if (i !== S.you && (!S.seats[i] || S.you === S.host)) send({ t: 'sit', seat: i }); },
  askLeave() { openSheet(`<h2>${t('leaveQ')}</h2>${S?.phase !== 'lobby' && !S?.solo ? `<p>${t('leaveS')}</p>` : ''}<div class="stack" style="margin-top:14px"><button class="btn warn" data-a="leaveNow">${t('leave')}</button><button class="btn main" data-a="close">${t('stay')}</button></div>`); },
  leaveNow: leave,
  pause() { closeSheet(); send({ t: S.paused ? 'resume' : 'pause' }); }, resume() { send({ t: 'resume' }); },
  hint() { askAdvice(); }, coachAsk() { askAdvice(); }, coachHide() { tip.hide = turnKey(); drawCoach(); },
  coachInfo() { openSheet(`<h2>${t('coach')}</h2><p>${t('coachS')}</p><div class="opts" style="margin:20px 0 14px">${coachSeg()}</div><p>${t('coachNote')}</p><button class="btn main" data-a="close" style="margin-top:14px">${t('done')}</button>`, 'coach'); },
  say() { openSheet(`<h2>${t('say')}</h2><div class="says">${SAY.map(([a, b], i) => `<button class="btn" data-a="sayIt" data-i="${i}">${a}${lang() === 'en' && b ? `<small>${b}</small>` : ''}</button>`).join('')}</div>`); },
  sayIt(b) { closeSheet(); send({ t: 'say', p: +b.dataset.i }); },
  async mic() { try { await rtc.toggle('mic'); } catch { toast(t('noMedia')); } }, async cam() { try { await rtc.toggle('cam'); } catch { toast(t('noMedia')); } },
  askCall() { if (S.phase === 'play' || S.phase === 'trick') openSheet(`<h2>${t('callQ')}</h2><p>${t('callS')}</p><div class="stack" style="margin-top:14px"><button class="btn main" data-a="call">${t('call')}</button><button class="btn" data-a="close">${t('stay')}</button></div>`); },
  call() { closeSheet(); send({ t: 'renuncia' }); },
  last() {
    if (S.tricks) { if (!S.tricks.length) return toast(t('noLast')); return replay('now'); }
    if (!S.last) return toast(t('noLast'));
    openSheet(`<h2>${t('last')}</h2><div class="lastcards">${S.last.cards.map((c, i) => { const s = (S.last.leader + i) & 3; return `<div class="${s === S.last.winner ? 'w' : ''}">${cardSVG(c)}<span>${esc(S.seats[s].name)}</span></div>`; }).join('')}</div><p style="margin:14px 0">${t('lastBy', { n: esc(S.seats[S.last.winner].name), p: S.last.pts })}</p><button class="btn main" data-a="close">${t('done')}</button>`);
  },
  replay() { replay('prev', 0); },
  rpTab(b) { replay(b.dataset.w); },
  rpGo(b) { rp.i = +b.dataset.i; drawReplay(); },
  rpStep(b) { step(+b.dataset.d); },
  async install() { closeSheet(); installEvt?.prompt(); installEvt = null; },
  pingYes() { setPing(true, ['ping', 'calls', 'starts']); }, pingNo() { me.pingAsked = true; saveMe(); if (S) lobby(); else if (T) drawTour(T); },
};
addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-seg]'); if (!b || b.disabled) return;
  if (b.dataset.seg) {
    const k = b.dataset.seg, v = JSON.parse(b.dataset.v);
    if (k.startsWith('tour.')) return tell({ k: 'opts', opts: { [k.slice(5)]: v } });
    if (k === 'tplay') return tell({ k: 'play', on: v });
    if (!k.startsWith('me.')) { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return send({ t: 'opts', opts: { [k]: v } }); }
    if (k === 'me.ping' || k === 'me.calls' || k === 'me.starts') return setPing(v, [k.slice(3)]);
    me[k.slice(3)] = v; saveMe();
    if (k === 'me.coach') { // sits on this phone; the table only learns that a badge is due
      b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); send({ t: 'coach', on: v !== 'off' });
      if (S && S.phase !== 'lobby') { tip.at = tip.hide = ''; drawDock(); coachTurn(); } else if (!S) { const f = $('#home [data-a=coachInfo]'); if (f && !linkCode) f.textContent = t(v === 'off' ? 'coachQ' : 'coach'); }
      return;
    } setLang(me.lang); setSound(me.sound); setLetters(me.letters); applyLook(); settingsSheet();
    if (k === 'me.view' || (k === 'me.table' && me.view === '3d')) stage();
    if (k === 'me.tell') loadCrew();
    if (k === 'me.lang') tellPush(); // pings come in your language
    if (S && S.phase !== 'lobby') { show('game'); measure(); $('#seats').innerHTML = ''; els.forEach((o, c) => { o.el.querySelectorAll('.f,.b').forEach(x => x.replaceChildren()); dress(o.el, c); }); paint(); $('#tools').h = ''; render(S); } else if (S) { lobby(); paint(); } else if (T) drawTour(T); else { const n = $('#nm').value; home(); $('#nm').value = n; paint(); }
    return;
  }
  ACT[b.dataset.a]?.(b);
});
$('#slip').onclick = () => { const T = tallySVG(S.tally, S.you, { show: 5, names: S.watch ? null : [t('us'), t('them')] }); openSheet(`<h2>${t('sheet')}</h2><div class="bigtally">${T.svg}</div><p>${t('sheetS')} ${t('matches', matchCount())}</p><button class="btn main" data-a="close" style="margin-top:12px">${t('done')}</button>`); };
$('#call').innerHTML = icon('flag'); $('#pause').innerHTML = icon('pause'); $('#menu').innerHTML = icon('menu'); $('#menu').onclick = settingsSheet;
addEventListener('change', e => { if (e.target.id === 'tn') tell({ k: 'name', name: e.target.value }); });
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tn') e.target.blur(); if (e.key === 'Enter' && e.target.id === 'cd') ACT.join(); if (e.key === 'Enter' && e.target.id === 'nm') e.target.blur(); });
addEventListener('pointerdown', unlock, { capture: true }); addEventListener('touchend', unlock, { capture: true, passive: true });
document.addEventListener('gesturestart', e => e.preventDefault());
new ResizeObserver(() => { if (S && S.phase !== 'lobby' && !$('#game').hidden) { measure(); drag = null; els.forEach((o, c) => { if (o.loc[0] === 't') put(o, spot(o.loc, c, S.trick.indexOf(c))); else if (o.loc[0] === 'u') put(o, spot(o.loc, c)); }); if (S.phase !== 'deal') layHand(); drawBar(); drawSeats(); } }).observe($('#game'));

/* the cards on the front page lean towards your finger */
addEventListener('pointermove', e => { const f = document.querySelector('.hero .fan'); if (f && me.look === 'night' && !lostPointer.matches) { f.style.setProperty('--ry', (e.clientX / innerWidth - .5) * 34 + 'deg'); f.style.setProperty('--rx', 14 - (e.clientY / innerHeight - .5) * 22 + 'deg'); } });

/* ---------- start ---------- */
applyLook();
document.documentElement.style.setProperty('--tiles', tileURL('#1F45AE', '#F0AE1C', '#F7FAFF'));
document.documentElement.style.setProperty('--grain', `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>')}")`);
const elsewhere = linkCode && session && session.code !== linkCode; if (elsewhere) session = null;
const arrive = new URLSearchParams(location.search);
async function moveIn() { // first time in the Home Screen app on iPhone: pick up who you were in Safari
  if (!arrive.get('k')) return; history.replaceState(null, '', location.pathname);
  if (me.name || session) return;
  try { const w = await post('/crew/move', { key: arrive.get('k') }); if (!me.name && !S && !T) { me.token = w.token; me.name = w.name; me.av = w.av; saveMe(); home(); } } catch { /* start fresh */ }
}
home(); lookUp(); moveIn(); tellPush();
(window.requestIdleCallback || (f => setTimeout(f, 300)))(() => paint().then(stage)); addEventListener('resize', () => { clearTimeout(paint.t); paint.t = setTimeout(paint, 400); });
if (session) connect(); else if (linkCode && arrive.get('c') && me.name && !elsewhere) (arrive.get('c') === '2' ? watchTable : joinCode)(linkCode); // came from a call: straight to the seat
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
