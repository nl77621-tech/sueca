// A tournament: sign-up, partners, the draw, and who plays whom next. The server gives it real tables to play on.
import { shuffle } from './engine.js';
import { cleanName, cleanAv } from './room.js';

export const MAX_PEOPLE = 64;
export const TOUR_OPTS = { format: 'ko', pairing: 'pairs', best: 1, bots: false, clock: 60, signals: 'off', renuncia: false, tie: 'none', count: true, level: 'normal' };
const ALLOWED = {
  format: ['ko', 'rr'], pairing: ['pairs', 'draw'], best: [1, 3], bots: [true, false], clock: [30, 60],
  signals: ['off', 'partner', 'open'], renuncia: [true, false], tie: ['none', 'double'], count: [true, false], level: ['easy', 'normal', 'hard'],
};
const BOTS = ['Zé', 'Dona Fátima', 'Sr. Américo', 'Tia Lurdes', 'Quim', 'Graça', 'Toino', 'Avó Rosa', 'Manel', 'Micas', 'Xico', 'Lena', 'Ti Jaquim', 'Albertina', 'Nando', 'Bia', 'Tó', 'Dona Amélia', 'Neca', 'Celeste'];
const FIRST = 15000, BETWEEN = 12000;

// Where each seed sits in a bracket, so that byes are spread out and never meet each other early.
export function slots(size) { let o = [1]; while (o.length < size) o = o.flatMap(x => [x, o.length * 2 + 1 - x]); return o; }

export function knockout(ids) {
  let size = 2; while (size < ids.length) size *= 2;
  const at = slots(size).map(n => ids[n - 1] ?? null), ms = [];
  const total = Math.log2(size); let id = 0;
  for (let r = 0, n = size / 2; r < total; r++, n /= 2) for (let i = 0; i < n; i++) ms.push({ id: id++, r, i, a: r ? null : at[i * 2], b: r ? null : at[i * 2 + 1], w: [0, 0], g: [0, 0], room: null, win: null, st: 'wait', at: 0 });
  return ms;
}
export function roundRobin(ids) {
  const t = ids.slice(), ms = []; if (t.length % 2) t.push(null);
  const n = t.length; let id = 0;
  for (let r = 0; r < n - 1; r++) {
    let i = 0;
    for (let k = 0; k < n / 2; k++) { const a = t[k], b = t[n - 1 - k]; if (a !== null && b !== null) ms.push({ id: id++, r, i: i++, a: r % 2 ? b : a, b: r % 2 ? a : b, w: [0, 0], g: [0, 0], room: null, win: null, st: 'wait', at: 0 }); }
    t.splice(1, 0, t.pop());
  }
  return ms;
}
// Most rounds won, then game difference, then games won, then the match between the two.
export function standings(teams, matches) {
  const rows = teams.map(x => ({ id: x.id, p: 0, w: 0, l: 0, gf: 0, ga: 0 })), by = new Map(rows.map(r => [r.id, r]));
  for (const m of matches) if (m.st === 'done') for (const [t, k] of [[m.a, 0], [m.b, 1]]) {
    const r = by.get(t); r.p++; m.win === t ? r.w++ : r.l++; r.gf += m.g[k]; r.ga += m.g[1 - k];
  }
  const beat = (x, y) => matches.some(m => m.st === 'done' && m.win === x && (m.a === y || m.b === y));
  return rows.sort((x, y) => y.w - x.w || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || (beat(y.id, x.id) ? 1 : beat(x.id, y.id) ? -1 : 0) || x.id - y.id);
}

export class Tour {
  /* hooks: send(token, msg), open(match, seats) -> table code, close(tableCode), soon(tokens), onChange() */
  constructor({ code, hooks = {}, timeScale = 1 }) {
    this.code = code; this.h = { send() {}, open() { return null; }, close() {}, soon() {}, onChange() {}, ...hooks }; this.k = timeScale; this.timer = null;
    this.s = { name: '', host: null, phase: 'signup', opts: { ...TOUR_OPTS }, people: [], teams: [], matches: [], champion: null, nid: 1, touched: Date.now(), ended: false };
  }
  person(token) { return this.s.people.find(p => p.token === token); }
  by(id) { return this.s.people.find(p => p.id === id); }
  teamOf(pid) { return this.s.teams.find(x => x.m.includes(pid)); }
  anyLive() { return this.s.people.some(p => p.on); }

  /* ---- people ---- */
  join({ name, av, token, coach }) {
    const s = this.s; let p = this.person(token);
    if (!p) {
      if (s.people.length >= MAX_PEOPLE) return null;
      const base = cleanName(name) || 'Jogador'; let n = base, k = 2; while (s.people.some(q => q.name === n)) n = `${base.slice(0, 11)} ${k++}`;
      p = { id: s.nid++, token, name: n, av: cleanAv(av), play: s.phase === 'signup' }; // arrive late and you can still watch
      s.people.push(p);
    }
    p.on = true; p.left = 0; p.gone = false; p.coach = coach === true;
    if (!s.host) s.host = token;
    this.update(); return p;
  }
  drop(token, gone = false) {
    const s = this.s, p = this.person(token); if (!p) return;
    p.on = false; p.left = Date.now();
    if (gone) {
      if (s.phase === 'running') p.gone = true;
      else { s.people = s.people.filter(q => q !== p); if (s.phase === 'signup') s.teams = s.teams.filter(x => !x.m.includes(p.id)); }
      if (s.host === token) s.host = s.people.find(q => q.on)?.token || null;
    }
    this.update();
  }
  // Nobody is left waiting for an organizer whose phone died.
  checkHost() {
    const s = this.s, h = this.person(s.host); if (h && (h.on || Date.now() - h.left < 120000)) return;
    const n = s.people.find(q => q.on); if (n && n.token !== s.host) { s.host = n.token; this.update(); }
  }

  handle(token, m) {
    const s = this.s, me = this.person(token), host = s.host === token; if (!me) return;
    s.touched = Date.now();
    const signup = s.phase === 'signup', loose = id => { const p = this.by(id); return p && p.play && !this.teamOf(id); };
    switch (m.k) {
      case 'opts': if (!host || !signup || !m.opts || typeof m.opts !== 'object') return;
        for (const k in ALLOWED) if (Object.hasOwn(m.opts, k) && ALLOWED[k].includes(m.opts[k])) s.opts[k] = m.opts[k];
        if (s.opts.pairing === 'draw') s.teams = [];
        break;
      case 'name': if (!host || typeof m.name !== 'string') return; s.name = cleanName(m.name, 30); break;
      case 'play': if (!signup) return; me.play = !!m.on; if (!me.play) s.teams = s.teams.filter(x => !x.m.includes(me.id)); break;
      case 'pair':
        if (!signup || s.opts.pairing !== 'pairs' || m.a === m.b || !loose(m.a) || !loose(m.b) || (!host && m.a !== me.id && m.b !== me.id)) return;
        s.teams.push({ id: s.nid++, m: [m.a, m.b] }); break;
      case 'split': { const x = s.teams.find(q => q.id === m.team); if (!signup || !x || (!host && !x.m.includes(me.id))) return; s.teams = s.teams.filter(q => q !== x); break; }
      case 'kick': if (!host || !signup || m.id === me.id || !this.by(m.id)) return; { const p = this.by(m.id); this.h.send(p.token, { t: 'err', e: 'removed' }); this.drop(p.token, true); } return;
      case 'start': if (!host || !signup) return; return this.start(token);
      case 'cancel': if (!host || s.phase !== 'running') return; return this.end(null, true);
      case 'again': if (!host || s.phase !== 'done') return;
        Object.assign(s, { phase: 'signup', teams: [], matches: [], champion: null, ended: false }); s.people = s.people.filter(p => p.on); s.people.forEach(p => { p.play = p.play || p.token !== s.host; }); break;
      default: return;
    }
    this.update();
  }

  /* ---- the draw ---- */
  start(token) {
    const s = this.s, players = s.people.filter(p => p.play), names = shuffle(BOTS.slice());
    const bot = () => { const n = names.pop() || 'Bot'; return { bot: n, av: Math.max(0, BOTS.indexOf(n)) % 8 }; };
    const teams = s.opts.pairing === 'pairs' ? s.teams.slice() : [];
    const loose = shuffle(players.filter(p => !teams.some(x => x.m.includes(p.id))).map(p => p.id));
    while (loose.length) teams.push({ id: s.nid++, m: [loose.pop(), loose.length ? loose.pop() : bot()] }); // an odd one out plays with a bot
    if (s.opts.bots) { let want = 4; while (want < teams.length && s.opts.format === 'ko') want *= 2; while (teams.length < want) teams.push({ id: s.nid++, m: [bot(), bot()] }); }
    if (teams.length < 2) return this.h.send(token, { t: 'note', k: 'tFew' });
    if (s.opts.format === 'rr' && teams.length > 8) return this.h.send(token, { t: 'note', k: 'tMany' });
    shuffle(teams); s.teams = teams;
    s.matches = (s.opts.format === 'ko' ? knockout : roundRobin)(teams.map(x => x.id));
    s.phase = 'running'; s.champion = null;
    for (const m of s.matches) if (s.opts.format === 'ko' && m.r === 0 && (m.a === null || m.b === null)) { m.st = 'bye'; m.win = m.a ?? m.b; this.advance(m); }
    this.schedule(FIRST); this.update();
  }
  advance(m) { // the winner moves along the bracket
    if (this.s.opts.format !== 'ko') return;
    const n = this.s.matches.find(x => x.r === m.r + 1 && x.i === m.i >> 1); if (n) n[m.i & 1 ? 'b' : 'a'] = m.win;
  }
  schedule(wait) {
    const s = this.s, soon = [];
    for (const m of s.matches) {
      if (m.st !== 'wait' || m.a === null || m.b === null) continue;
      if (s.matches.some(x => x.r < m.r && x.st !== 'done' && x.st !== 'bye' && [x.a, x.b].some(q => q === m.a || q === m.b))) continue;
      m.st = 'soon'; m.at = Date.now() + wait * this.k;
      for (const id of [m.a, m.b]) for (const q of s.teams.find(x => x.id === id).m) if (typeof q === 'number') soon.push(this.by(q).token);
    }
    if (soon.length) this.h.soon(soon);
  }
  arm() {
    clearTimeout(this.timer); this.timer = null;
    const next = this.s.phase === 'running' ? this.s.matches.filter(m => m.st === 'soon').sort((a, b) => a.at - b.at)[0] : null; if (!next) return;
    this.timer = setTimeout(() => this.tick(), Math.max(0, next.at - Date.now()) + 5); this.timer.unref?.();
  }
  tick() {
    const now = Date.now();
    for (const m of this.s.matches) if (m.st === 'soon' && m.at <= now) { m.st = 'live'; m.w = [0, 0]; m.g = [0, 0]; m.room = this.h.open(m, this.seats(m), this); }
    this.update();
  }
  seats(m) { // partners sit opposite each other: 0 and 2 against 1 and 3
    const x = id => this.s.teams.find(q => q.id === id).m, [a, b] = [x(m.a), x(m.b)];
    return [a[0], b[0], a[1], b[1]].map(q => { if (typeof q !== 'number') return { bot: true, name: q.bot, av: q.av }; const p = this.by(q); return { bot: false, name: p.name, av: p.av, token: p.token, gone: !!p.gone, coach: !!p.coach }; });
  }
  label(m) { const last = Math.max(...this.s.matches.map(x => x.r)); return { format: this.s.opts.format, r: m.r, left: last - m.r }; }
  teamName(id) { const x = this.s.teams.find(q => q.id === id); return x ? x.m.map(q => typeof q === 'number' ? this.by(q)?.name ?? '?' : q.bot).join(' & ') : ''; }
  score(id, w, g) { // a table reports how it stands
    const m = this.s.matches.find(x => x.id === id); if (!m || m.st !== 'live' || String([m.w, m.g]) === String([w, g])) return;
    m.w = w; m.g = g; this.update();
  }
  result(id, side, w, g) {
    const s = this.s, m = s.matches.find(x => x.id === id); if (!m || m.st !== 'live') return;
    Object.assign(m, { st: 'done', win: side ? m.b : m.a, w, g, room: null, done: Date.now() });
    this.advance(m); s.touched = Date.now();
    if (s.matches.every(x => x.st === 'done' || x.st === 'bye')) return this.end(s.opts.format === 'ko' ? m.win : standings(s.teams, s.matches)[0].id);
    this.schedule(BETWEEN); this.update();
  }
  end(champion, cancelled = false) {
    const s = this.s; for (const m of s.matches) if (m.room) { const c = m.room; m.room = null; if (m.st === 'live') m.st = 'wait'; this.h.close(c); }
    s.phase = 'done'; s.champion = champion; s.ended = cancelled; this.update();
  }

  update() { this.arm(); this.broadcast(); this.h.onChange(this); }
  view(token) {
    const s = this.s, me = this.person(token), now = Date.now();
    return {
      t: 'tour', code: this.code, name: s.name, phase: s.phase, opts: s.opts, you: me?.id ?? 0, host: s.host === token, hostName: this.person(s.host)?.name || '', champion: s.champion, ended: s.ended,
      people: s.people.map(p => ({ id: p.id, name: p.name, av: p.av, on: !!p.on, play: !!p.play, host: p.token === s.host })),
      teams: s.teams, table: s.phase !== 'signup' && s.opts.format === 'rr' ? standings(s.teams, s.matches) : null,
      matches: s.matches.map(m => ({ id: m.id, r: m.r, i: m.i, a: m.a, b: m.b, w: m.w, g: m.g, win: m.win, st: m.st, in: m.st === 'soon' ? Math.max(0, m.at - now) : 0 })),
    };
  }
  broadcast() { for (const p of this.s.people) if (p.on) this.h.send(p.token, this.view(p.token)); }

  toJSON() { return { code: this.code, s: this.s }; }
  static restore(d, o) {
    const t = new Tour({ code: d.code, ...o }); t.s = d.s; t.s.opts = { ...TOUR_OPTS, ...t.s.opts };
    t.s.people.forEach(p => { p.on = false; p.left = Date.now(); }); return t;
  }
  // After a restart: tables that were saved carry on; any that were lost are played again.
  wakeUp(has) { for (const m of this.s.matches) if (m.st === 'live' && !has(m.room)) { m.st = 'soon'; m.at = Date.now() + FIRST * this.k; m.room = null; } this.arm(); }
}
