// One table. Runs on the server for online games and inside the phone for solo games.
import { advise, deal, legal, suitOf, ptsOf, teamOf, next, winnerIndex, gamesFor, botPick } from './engine.js';

export const BOT_NAMES = ['Zé', 'Dona Fátima', 'Sr. Américo', 'Tia Lurdes', 'Quim', 'Graça', 'Toino', 'Avó Rosa'];
export const PHRASES = 12;
// The twelve traditional signals, by index: four suits, five cards, knock, cut, nothing.
export const SIGNALS = [{ suit: 1 }, { suit: 2 }, { suit: 3 }, { suit: 0 }, { rank: 9 }, { rank: 8 }, { rank: 7 }, { rank: 6 }, { rank: 5 }, { knock: true }, { cut: true }, { none: true }];
export const DEFAULT_OPTS = { level: 'normal', count: true, renuncia: false, tie: 'none', clock: 60, speed: 'normal', signals: 'off', watch: true };
const ALLOWED = {
  level: ['easy', 'normal', 'hard'], count: [true, false], renuncia: [true, false],
  tie: ['none', 'double'], clock: [0, 30, 60], speed: ['normal', 'fast'], signals: ['off', 'partner', 'open'], watch: [true, false],
};
// These can change while a game is running; the rest would be unfair to switch halfway.
const ANYTIME = ['level', 'speed', 'clock', 'count', 'signals', 'watch'];
const GRACE = 20000, HOLD = 100000, TOUR_PAUSE = 120000;
export const cleanName = (n, max = 14) => String(n ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, '').trim().slice(0, max);
export const cleanAv = a => Number.isInteger(a) && a >= 0 && a < 8 ? a : 0;

// How long a result stays up: the beads land, a moment to read it, then the next deal.
const showFor = r => 3800 + 420 * r.gain + (r.match >= 0 ? 2000 : 0) + (r.over ? 1500 : 0) + (r.kind === 'renuncia' ? 1200 : 0);

export class Room {
  constructor({ code, send, onChange, canPing, onOver, watch, eyes, timeScale = 1 }) {
    this.eyes = eyes || (() => []); // names of the people looking on
    this.onOver = onOver || (() => {}); this.watch = watch || null; // a tournament table reports its result, and others may look on
    this.code = code; this.send = send || (() => {}); this.onChange = onChange || (() => {});
    this.canPing = canPing || (() => false); // does this player get a ping when it's their turn
    this.k = timeScale; this.timer = null; this.cid = 0;
    this.s = {
      phase: 'lobby', host: -1, opts: { ...DEFAULT_OPTS },
      seats: [null, null, null, null], tally: [], dealer: -1, handNo: 0, mult: 1, touched: Date.now(),
    };
  }

  // A tournament table: four fixed seats, first pair to `need` matches.
  static match({ seats, opts, tour, ...o }) {
    const r = new Room(o), s = r.s;
    Object.assign(s.opts, opts); s.tour = tour; s.dealer = (Math.random() * 4) | 0; s.tally = [{ marks: [], pts: [0, 0], won: -1 }];
    s.seats = seats.map(p => p.bot ? { name: p.name, av: p.av, bot: true, on: true, token: null, cid: 0 } : { name: p.name, av: p.av, token: p.token, bot: false, on: false, left: p.gone ? 1 : Date.now(), missed: !!p.gone, coach: p.coach, cid: 0 });
    return r;
  }
  wins() { return [0, 1].map(t => this.s.tally.filter(m => m.won === t).length); }
  games() { return [0, 1].map(t => this.s.tally.reduce((a, m) => a + m.pts[t], 0)); }

  /* ---- people ---- */
  isLive(i) { const p = this.s.seats[i]; return !!(p && !p.bot && p.on); }
  anyLive() { return [0, 1, 2, 3].some(i => this.isLive(i)); }

  join({ name, av, token, seat, coach }) {
    const s = this.s;
    let i = s.seats.findIndex(p => p && !p.bot && p.token === token);
    if (i < 0 && s.tour) return -1; // these seats belong to the people in the draw
    if (i < 0) {
      const w = [0, 1, 2, 3].includes(seat) ? s.seats[seat] : undefined; // the invite was for this chair
      if (w && w.bot || w === null) i = seat;
      if (i < 0 && s.phase === 'lobby') i = [0, 2, 1, 3].find(k => !s.seats[k]) ?? -1; // the second to arrive sits opposite: partners
      if (i < 0) i = s.seats.findIndex(p => p && p.bot);
      if (i < 0) i = s.seats.findIndex(p => p && !p.bot && !p.on && Date.now() - p.left > 120000);
      if (i < 0) return -1;
      s.seats[i] = { name: this.unique(cleanName(name) || 'Jogador', i), av: cleanAv(av), token, bot: false };
    }
    const p = s.seats[i];
    if (s.phase === 'handEnd' && !this.anyLive()) s.endAt = Math.max(s.endAt || 0, Date.now() + 5000); // time to read the result
    p.coach = coach === true;
    p.on = true; p.left = 0; p.hold = 0; p.missed = false; p.cid = ++this.cid; p.mic = false; p.cam = false;
    if (!s.tour && (s.host < 0 || !this.isLive(s.host))) s.host = i;
    this.update();
    return i;
  }
  unique(name, me) {
    const taken = n => this.s.seats.some((p, i) => p && i !== me && p.name === n);
    let n = name, k = 2; while (taken(n)) n = `${name.slice(0, 11)} ${k++}`;
    return n;
  }
  drop(i, gone = false) {
    const s = this.s, p = s.seats[i];
    if (!p || p.bot) return;
    p.on = false; p.left = Date.now(); p.mic = p.cam = false;
    if (gone && s.tour) { p.left = 1; p.missed = true; } // a bot covers for them from the next turn, and the seat stays theirs
    else if (gone) s.seats[i] = s.phase === 'lobby' ? null : this.bot(i);
    if (s.host === i) { const h = [0, 1, 2, 3].find(k => this.isLive(k)); if (h !== undefined) s.host = h; }
    this.update();
  }
  bot(i) {
    const used = this.s.seats.map(p => p && p.name);
    const free = BOT_NAMES.filter(n => !used.includes(n));
    const name = free[(Math.random() * free.length) | 0];
    return { name, av: BOT_NAMES.indexOf(name) % 8, bot: true, on: true, token: null, cid: 0 };
  }

  /* ---- messages from a player ---- */
  handle(i, m) {
    const s = this.s, me = s.seats[i];
    if (!me || !m || typeof m !== 'object') return;
    s.touched = Date.now();
    const host = i === s.host;
    switch (m.t) {
      case 'sit': { // move to another seat, swapping with whoever is there
        const j = m.seat;
        if (s.phase !== 'lobby' || ![0, 1, 2, 3].includes(j) || j === i) return;
        if (s.seats[j] && !host) return;
        this.onSwap?.(i, j);
        [s.seats[i], s.seats[j]] = [s.seats[j], s.seats[i]];
        if (s.host === i) s.host = j; else if (s.host === j) s.host = i;
        return this.update();
      }
      case 'opts':
        if (!host || !m.opts || typeof m.opts !== 'object') return;
        for (const k in ALLOWED) if ((s.phase === 'lobby' || ANYTIME.includes(k)) && Object.hasOwn(m.opts, k) && ALLOWED[k].includes(m.opts[k])) s.opts[k] = m.opts[k];
        return this.update();
      case 'start':
        if (!host || s.phase !== 'lobby') return;
        for (let k = 0; k < 4; k++) if (!s.seats[k]) s.seats[k] = this.bot(k);
        s.dealer = (Math.random() * 4) | 0;
        s.tally = [{ marks: [], pts: [0, 0], won: -1 }];
        return this.newHand();
      case 'play': return this.play(i, m.c);
      case 'renuncia': return this.accuse(i);
      case 'pause': // freezes the table for everyone; anyone sitting there can start it again
        if (s.phase === 'lobby' || s.paused || s.over) return;
        if (s.tour) { if ((me.pauses || 0) >= 2) return this.send(i, { t: 'note', k: 'pauseMax' }); me.pauses = (me.pauses || 0) + 1; }
        s.paused = { by: i, name: me.name, at: Date.now() };
        return this.update();
      case 'resume': return this.resume();
      case 'ready': if (s.tour) return; // phones still running an older version have a button for this
        if (s.phase !== 'handEnd' || s.paused) return;
        me.ready = true;
        if ([0, 1, 2, 3].every(k => !this.isLive(k) || s.seats[k].ready)) return this.newHand();
        return this.update();
      case 'say':
        if (!Number.isInteger(m.p) || m.p < 0 || m.p >= PHRASES) return;
        if (Date.now() - (me.said || 0) < 1200) return;
        me.said = Date.now();
        for (let k = 0; k < 4; k++) if (this.isLive(k)) this.send(k, { t: 'say', seat: i, p: m.p });
        return;
      case 'sig': return this.signal(i, m.g);
      case 'hold': // off to another app to invite someone: the table waits instead of a bot stepping in
        if (s.tour || s.phase === 'lobby' || Date.now() - (me.held || 0) < 30000 || !s.seats.some(p => p && p.bot)) return;
        me.held = Date.now(); me.hold = Date.now() + HOLD;
        for (let k = 0; k < 4; k++) if (k !== i && this.isLive(k)) this.send(k, { t: 'inviting', seat: i });
        return this.update();
      case 'av': me.mic = !!m.mic; me.cam = !!m.cam; return this.update();
      case 'rtc':
        if ([0, 1, 2, 3].includes(m.to) && m.to !== i && this.isLive(m.to)) this.send(m.to, { t: 'rtc', from: i, cid: me.cid, d: m.d });
        return;
      case 'coach': // beginner mode, this player only. The table sees a small badge.
        if (me.coach === !!m.on) return;
        me.coach = !!m.on; return this.broadcast();
      case 'advise': { // the same question on the same turn always gets the same answer
        if (s.phase !== 'play' || s.paused || s.turn !== i) return;
        const key = `${s.handNo}:${s.played.length}:${s.wish[(i + 2) & 3]?.at || 0}`;
        if (this.tip?.key !== key) this.tip = { key, a: advise(this.view(i)) };
        return this.send(i, { t: 'advice', at: s.played.length, a: this.tip.a });
      }
      case 'hint':
        if (!this.solo || s.phase !== 'play' || s.turn !== i) return;
        return this.send(i, { t: 'hint', c: botPick(this.view(i), 'hard') });
    }
  }

  resume() {
    const s = this.s, p = s.paused; if (!p) return;
    const now = Date.now(), gap = now - p.at; s.paused = null; // every clock picks up where it stopped
    if (s.turnAt) s.turnAt += gap;
    if (s.phase === 'handEnd') s.endAt = now + Math.max(2000, (s.endAt || 0) - p.at);
    for (const q of s.seats) if (q && !q.bot) { if (!q.on && q.left > 1) q.left = now; if (q.hold > p.at) q.hold += gap; }
    this.update();
  }
  signal(i, g, asBot = false) {
    const s = this.s, me = s.seats[i], sig = SIGNALS[g], mate = (i + 2) & 3;
    if (s.paused || !Number.isInteger(g) || !sig || !['partner', 'open'].includes(s.opts.signals) || !['deal', 'play', 'trick'].includes(s.phase)) return;
    const now = Date.now(); me.sigs = (me.sigs || []).filter(x => now - x < 10000);
    if (!asBot && (me.sigs.length >= 10 || now - (me.sigs.at(-1) || 0) < 250)) return;
    me.sigs.push(now);
    for (let k = 0; k < 4; k++) if (this.isLive(k) && (k === i || k === mate || s.opts.signals === 'open')) this.send(k, { t: 'sig', seat: i, g });
    // A bot partner reads it too. Bots on the other side never look.
    const w = s.wish[i] && now - s.wish[i].at < 4000 ? s.wish[i] : {};
    Object.assign(w, sig, { at: now });
    const lead = s.led[i];
    if (sig.knock) w.back = lead;
    if (w.rank !== undefined && w.rank >= 0) {
      const suit = w.suit ?? (s.trick.length ? suitOf(s.trick[0]) : s.last ? suitOf(s.last.cards[0]) : undefined);
      if (suit !== undefined) { const c = suit * 10 + w.rank; (s.known[i] ||= []).includes(c) || s.known[i].push(c); if (w.rank === 8) w.seven = true; }
    }
    s.wish[i] = w;
  }
  botSignals(i, c) { // what a bot tells its human partner after a card lands
    const s = this.s; if (!this.s.opts.signals || s.opts.signals === 'off') return;
    for (const b of [0, 1, 2, 3]) {
      if (!s.seats[b].bot || !this.isLive((b + 2) & 3)) continue;
      const su = suitOf(c);
      if (c % 10 === 9 && teamOf(i) === teamOf(b) && s.hands[b].includes(su * 10 + 8)) this.signal(b, 5, true); // ace down, I hold the 7
      else if (i === b && s.trick.length && s.trick.length < 3 && su === s.trump && c % 10 === 9) this.signal(b, 9, true); // nothing beats this: fill it
    }
  }

  /* ---- the game ---- */
  newHand() {
    const s = this.s;
    if (s.handNo) s.dealer = next(s.dealer);
    if (s.tally.at(-1).won >= 0) s.tally.push({ marks: [], pts: [0, 0], won: -1 });
    if (s.tally.length > 40) s.tally.shift();
    const d = deal(s.dealer);
    Object.assign(s, d, { dealt: d.hands.map(h => h.slice()), tricks: [],
      phase: 'deal', handNo: s.handNo + 1, turn: next(s.dealer), leader: next(s.dealer),
      trick: [], last: null, trickNo: 0, pts: [0, 0], took: [0, 0], played: [], result: null,
      voids: [0, 1, 2, 3].map(() => [false, false, false, false]),
      revokes: [], proven: [], wish: [null, null, null, null], known: [[], [], [], []], led: [null, null, null, null],
    });
    s.seats.forEach(p => { if (p) p.ready = false; });
    this.update();
  }

  play(i, c, auto = false) {
    const s = this.s;
    if (s.phase !== 'play' || s.paused || s.turn !== i || !Number.isInteger(c)) return;
    const h = s.hands[i], led = s.trick.length ? suitOf(s.trick[0]) : -1;
    if (!h.includes(c)) return;
    const follows = led < 0 || suitOf(c) === led || !h.some(x => suitOf(x) === led);
    if (!follows && (!s.opts.renuncia || auto)) return;
    if (!follows) s.revokes.push({ seat: i, trick: s.trickNo, c, suit: led });
    // Playing a suit you earlier failed to follow proves a renúncia to the whole table.
    if (s.voids[i][suitOf(c)] && !s.proven.includes(i)) s.proven.push(i);
    if (led < 0) s.led[i] = suitOf(c);
    s.seats[i].hold = 0; s.wish[(i + 2) & 3] = null; // partner's signal has been acted on
    if (led >= 0 && suitOf(c) !== led) s.voids[i][led] = true;
    h.splice(h.indexOf(c), 1);
    s.trick.push(c); s.played.push(c);
    s.touched = Date.now(); if (!auto) s.seats[i].idle = 0;
    if (s.trick.length < 4) s.turn = next(i);
    else {
      const w = (s.leader + winnerIndex(s.trick, s.trump)) & 3;
      const p = s.trick.reduce((a, x) => a + ptsOf(x), 0);
      s.pts[teamOf(w)] += p; s.took[teamOf(w)]++;
      s.last = { cards: s.trick.slice(), leader: s.leader, winner: w, pts: p };
      (s.tricks ||= []).push({ c: s.last.cards, l: s.leader, w, p });
      s.phase = 'trick'; s.turn = -1;
    }
    this.update(); this.botSignals(i, c);
  }

  clearTrick() {
    const s = this.s, w = s.last.winner;
    s.trick = []; s.trickNo++;
    if (s.trickNo === 10) {
      const win = s.pts[0] === s.pts[1] ? -1 : s.pts[0] > s.pts[1] ? 0 : 1;
      const base = win < 0 ? 0 : gamesFor(s.pts[win]);
      return this.finish({ win, base, kind: win < 0 ? 'tie' : base === 4 ? 'bandeira' : base === 2 ? 'double' : 'single' });
    }
    s.phase = 'play'; s.leader = s.turn = w;
    this.update();
  }

  accuse(i) {
    const s = this.s;
    if (s.paused || !s.opts.renuncia || (s.phase !== 'play' && s.phase !== 'trick')) return;
    const hit = s.revokes.find(r => teamOf(r.seat) !== teamOf(i));
    const win = hit ? teamOf(i) : 1 - teamOf(i);
    this.finish({ win, base: 4, kind: 'renuncia', caller: i, hit: hit || null });
  }

  finish(r) {
    const s = this.s, t = s.tally.at(-1);
    const gain = r.kind === 'renuncia' ? 4 : r.base * s.mult;
    r.from = t.pts.slice(); r.mult = r.kind === 'renuncia' ? 1 : s.mult; r.gain = Math.min(gain, r.win < 0 ? 0 : 4 - t.pts[r.win]);
    r.worth = gain; r.pts = s.pts.slice();
    if (r.win >= 0) {
      t.pts[r.win] = Math.min(4, t.pts[r.win] + gain);
      if (t.pts[r.win] >= 4) t.won = r.win;
      s.mult = 1;
    } else if (s.opts.tie === 'double') s.mult = Math.min(4, s.mult * 2);
    r.match = t.won;
    if (s.tour && t.won >= 0 && this.wins()[t.won] >= s.tour.need) s.over = r.over = true;
    const tricks = (s.tricks || []).slice();
    if (s.phase === 'play' && s.trick.length) tricks.push({ c: s.trick.slice(), l: s.leader, w: -1, p: 0 }); // stopped mid-trick by a renúncia call
    // The replay of a finished hand. Everything in it is open now the hand is over.
    s.prev = {
      no: s.handNo, dealer: s.dealer, trump: s.trump, trumpCard: s.trumpCard, tricks, deal: s.dealt || null,
      names: s.seats.map(p => p.name), revokes: s.revokes.map(x => ({ seat: x.seat, c: x.c })),
      kind: r.kind, win: r.win, pts: s.pts.slice(), caller: r.caller ?? -1,
    };
    s.result = r; s.phase = 'handEnd'; s.endAt = Date.now() + showFor(r); s.turn = -1; s.trick = [];
    s.seats.forEach(p => { p.ready = false; });
    this.update();
  }

  view(i) {
    const s = this.s;
    return {
      seat: i, hand: s.hands[i], trick: s.trick, trump: s.trump, dealer: s.dealer,
      trumpCard: s.trumpCard, counts: s.hands.map(h => h.length), voids: s.voids, played: s.played, pts: s.pts,
      known: s.known[(i + 2) & 3], wish: s.wish[(i + 2) & 3],
    };
  }

  /* ---- clockwork: one timer decides what happens next ---- */
  update() { this.arm(); this.broadcast(); this.onChange(this); }

  arm() {
    clearTimeout(this.timer); this.timer = null;
    const s = this.s; s.deadline = 0;
    const go = (ms, f) => { this.timer = setTimeout(f, ms * this.k); this.timer.unref?.(); };
    if (s.phase === 'lobby') return;
    if (s.paused) { if (s.tour) go(Math.max(500, s.paused.at + TOUR_PAUSE - Date.now()), () => this.resume()); return; }
    if (!s.tour && !this.anyLive()) return; // a tournament never waits for an empty table
    const quick = s.opts.speed === 'fast' ? 0.55 : 1;
    if (s.phase === 'deal') return go(2700, () => { s.phase = 'play'; this.update(); });
    if (s.phase === 'handEnd') { // the result plays, then the next deal starts by itself
      const here = [0, 1, 2, 3].filter(k => this.isLive(k)), all = here.every(k => s.seats[k].ready);
      const wait = all ? 600 : Math.max(1000, (s.endAt || 0) - Date.now());
      s.deadline = all ? 0 : wait; return go(wait, () => { if (s.phase !== 'handEnd') return; if (s.over) this.onOver(this); else this.newHand(); });
    }
    // Bots spot a renúncia only when it has been proven in the open.
    if (s.opts.renuncia) {
      const by = [0, 1, 2, 3].find(k => s.seats[k].bot && s.proven.some(q => teamOf(q) !== teamOf(k)));
      if (by !== undefined) return go(1300, () => this.accuse(by));
    }
    if (s.phase === 'trick') return go((s.trickNo === 9 ? 2100 : 1700) * quick, () => this.clearTrick());
    const p = s.seats[s.turn], seat = s.turn;
    const auto = () => { if (s.phase === 'play' && s.turn === seat) { if (!p.bot && !p.on) p.missed = true; else if (!p.bot) p.idle = (p.idle || 0) + 1; this.play(seat, botPick(this.view(seat), s.opts.level), true); } };
    const listening = ['partner', 'open'].includes(s.opts.signals) && this.isLive((seat + 2) & 3); // leave partner time to signal
    if (p.bot) return go((listening ? 2300 + Math.random() * 500 : 750 + Math.random() * 650) * quick, auto);
    const hold = (p.hold || 0) - Date.now();
    s.turnKey === `${s.handNo}:${s.played.length}` || (s.turnKey = `${s.handNo}:${s.played.length}`, s.turnAt = Date.now());
    if (!p.on) {
      // Away with turn pings on: the ping goes out, and the first turn waits as long as the clock would. Miss it and the bot carries on.
      const ping = this.canPing(p) && !p.missed ? (s.opts.clock || 60) * 1000 - (Date.now() - s.turnAt) : 0;
      const wait = Math.max(900, GRACE - (Date.now() - p.left), hold, ping);
      if (ping > 0) s.deadline = wait;
      return go(wait, auto);
    }
    if (s.opts.clock && !this.solo) {
      const left = Math.max(1500, (s.tour && p.idle >= 2 ? 8 : s.opts.clock) * 1000 - (Date.now() - s.turnAt), hold);
      s.deadline = left; go(left, auto);
    }
  }

  // Each phone is only ever told its own cards.
  snapshot(i, look = false) { // look: someone watching, who sees no cards but the ones on the table
    const s = this.s, live = s.phase !== 'lobby';
    const o = {
      t: 'state', code: this.code, you: i, host: s.host, phase: s.phase, opts: s.opts, solo: !!this.solo,
      seats: s.seats.map((p, k) => p && ({ name: p.name, av: p.av, bot: p.bot, on: p.on, cid: p.cid, mic: !!p.mic, cam: !!p.cam, coach: !p.bot && !!p.coach, ready: !!p.ready, n: live ? s.hands[k].length : 0 })),
    };
    if (s.tour) o.tour = { ...s.tour, wins: this.wins(), over: !!s.over };
    if (look) o.watch = true;
    const eyes = this.eyes(); if (eyes.length) o.eyes = eyes;
    if (!live) return o;
    const mine = look ? [] : s.hands[i], led = s.trick.length ? suitOf(s.trick[0]) : -1;
    const upTrump = s.trickNo === 0 && s.phase !== 'handEnd' && !s.played.includes(s.trumpCard);
    return Object.assign(o, {
      hand: mine, legal: s.phase === 'play' && s.turn === i && !look ? (s.opts.renuncia ? mine : legal(mine, led)) : [],
      trick: s.trick, leader: s.leader, turn: s.turn, trump: s.trump, trumpCard: s.trumpCard, trumpUp: upTrump,
      dealer: s.dealer, handNo: s.handNo, trickNo: s.trickNo, last: s.last, tricks: s.tricks || [], prev: s.prev || null,
      pts: s.opts.count || s.phase === 'handEnd' ? s.pts : null, took: s.took, mult: s.mult, tally: s.tally, result: s.result, left: s.deadline, paused: s.paused ? { by: s.paused.by, name: s.paused.name } : null,
    });
  }
  broadcast() {
    for (let i = 0; i < 4; i++) if (this.isLive(i)) this.send(i, this.snapshot(i));
    this.watch?.(() => this.snapshot(0, true));
  }

  toJSON() { return { code: this.code, s: this.s, cid: this.cid }; }
  static restore(d, o) {
    const r = new Room({ code: d.code, ...o }); r.s = d.s; r.cid = d.cid;
    r.s.opts = { ...DEFAULT_OPTS, ...r.s.opts }; // tables saved by an older version
    r.s.wish ||= [null, null, null, null]; r.s.tricks ||= []; r.s.prev ||= null; r.s.known ||= [[], [], [], []]; r.s.led ||= [null, null, null, null];
    r.s.seats.forEach(p => { if (p && !p.bot) { p.on = false; p.left = Date.now(); } });
    return r;
  }
}
