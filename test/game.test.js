import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../shared/engine.js';
import { Room } from '../shared/room.js';
const C = (s, r) => 'SHDC'.indexOf(s) * 10 + E.RANKS.indexOf(r);

test('deck is 40 cards worth 120', () => {
  const d = E.deal(2); const all = d.hands.flat();
  assert.equal(new Set(all).size, 40);
  assert.equal(all.reduce((a, c) => a + E.ptsOf(c), 0), 120);
  assert.ok(d.hands[2].includes(d.trumpCard));
});
test('order is A 7 K J Q 6 5 4 3 2, trump beats all', () => {
  const o = ['A', '7', 'K', 'J', 'Q', '6', '5', '4', '3', '2'];
  for (let i = 1; i < 10; i++) assert.equal(E.winnerIndex([C('H', o[i]), C('H', o[i - 1])], 0), 1);
  assert.equal(E.winnerIndex([C('H', 'A'), C('S', '2'), C('D', 'A')], 0), 1);
  assert.equal(E.winnerIndex([C('H', '2'), C('D', 'A'), C('C', 'A')], 0), 0);
});
test('must follow suit', () => {
  assert.deepEqual(E.legal([C('H', '2'), C('S', 'A')], 1), [C('H', '2')]);
  assert.equal(E.legal([C('C', '2'), C('S', 'A')], 1).length, 2);
});
test('scoring 61/91/120', () => { assert.deepEqual([60, 61, 90, 91, 119, 120].map(E.gamesFor), [0, 1, 1, 2, 2, 4]); });

function table(opts = {}, n = 1) {
  const sent = [];
  const r = new Room({ code: 'T', send: (i, m) => sent.push([i, m]) });
  for (let i = 0; i < n; i++) r.join({ name: 'P' + i, token: 't' + i });
  r.handle(r.s.host, { t: 'opts', opts });
  r.arm = () => {}; // drive by hand
  r.handle(r.s.host, { t: 'start' });
  return { r, sent };
}
test('200 full hands: turn order, totals, tally', () => {
  const { r } = table(); const s = r.s; let hands = 0;
  while (hands < 200) {
    const dealer = s.dealer; s.phase = 'play';
    assert.equal(s.turn, (dealer + 1) % 4);
    while (s.phase !== 'handEnd') {
      if (s.phase === 'trick') { r.clearTrick(); continue; }
      r.play(s.turn, E.heuristic(s.hands[s.turn], s.trick, s.trump));
    }
    assert.equal(s.pts[0] + s.pts[1], 120); assert.equal(s.took[0] + s.took[1], 10);
    const t = s.tally.at(-1); assert.ok(t.pts[0] <= 4 && t.pts[1] <= 4);
    assert.equal(t.won, t.pts[0] === 4 ? 0 : t.pts[1] === 4 ? 1 : -1);
    hands++; r.newHand(); assert.equal(s.dealer, (dealer + 1) % 4);
  }
});
test('illegal, out-of-turn and foreign cards are refused', () => {
  const { r } = table({}, 2); const s = r.s; s.phase = 'play';
  const other = E.next(s.turn);
  r.play(other, s.hands[other][0]); assert.equal(s.trick.length, 0);
  r.play(s.turn, s.hands[other][0]); assert.equal(s.trick.length, 0);
  s.hands[s.turn] = [C('H', '3')]; s.hands[other] = [C('H', '4'), C('S', 'A')];
  r.play(s.turn, C('H', '3')); r.play(other, C('S', 'A')); assert.equal(s.trick.length, 1);
});
test("nobody is sent another player's cards", () => {
  const { r } = table({}, 2); const s = r.s;
  for (const i of [0, 2]) {
    const flat = JSON.stringify(r.snapshot(i));
    assert.ok(!flat.includes('"hands"') && !flat.includes('token') && !flat.includes('revokes') && !flat.includes('voids'));
    assert.deepEqual(r.snapshot(i).hand, s.hands[i]);
  }
});
test('renúncia: true call wins the match, false call loses it', () => {
  for (const guilty of [true, false]) {
    const { r } = table({ renuncia: true }); const s = r.s; s.phase = 'play';
    const a = s.turn, b = E.next(a);
    s.hands[a] = [C('H', '3')]; s.hands[b] = guilty ? [C('H', '4'), C('S', 'A')] : [C('S', 'A')];
    r.play(a, C('H', '3')); r.play(b, C('S', 'A')); assert.equal(s.trick.length, 2);
    r.accuse(a);
    assert.equal(s.result.win, guilty ? E.teamOf(a) : E.teamOf(b));
    assert.equal(s.tally[0].won, s.result.win);
  }
});
test('60-60 can double the next hand', () => {
  const { r } = table({ tie: 'double' }); r.finish({ win: -1, base: 0, kind: 'tie' });
  assert.equal(r.s.mult, 2); r.newHand(); r.s.pts = [70, 50]; r.finish({ win: 0, base: 1, kind: 'single' });
  assert.equal(r.s.tally[0].pts[0], 2); assert.equal(r.s.mult, 1);
});
test('leaving hands the seat to a bot; returning takes it back', () => {
  const { r } = table({}, 2);
  r.drop(2); assert.equal(r.join({ name: 'x', token: 't1' }), 2);
  r.drop(2, true); assert.ok(r.s.seats[2].bot);
  assert.ok(r.join({ name: 'New', token: 'zz' }) > 0);
});
test('survives a save and restore', () => {
  const { r } = table(); const q = Room.restore(JSON.parse(JSON.stringify(r)), {});
  assert.equal(q.join({ token: 't0' }), 0); assert.deepEqual(q.s.hands, r.s.hands); clearTimeout(q.timer);
});

const spy = (opts, n) => { const { r, sent } = table(opts, n); r.s.phase = 'play'; sent.length = 0; return { r, s: r.s, sent, sigs: () => sent.filter(x => x[1].t === 'sig').map(x => x[0]).sort() }; };
test('signals: off sends nothing, partner stays private, open reaches everyone', () => {
  const people = r => [0, 1, 2, 3].filter(i => r.isLive(i));
  let x = spy({}, 4); x.r.handle(0, { t: 'sig', g: 5 }); assert.deepEqual(x.sigs(), []);
  x = spy({ signals: 'partner' }, 4); x.r.handle(0, { t: 'sig', g: 5 }); assert.deepEqual(x.sigs(), [0, 2]);
  x = spy({ signals: 'open' }, 4); x.r.handle(0, { t: 'sig', g: 5 }); assert.deepEqual(x.sigs(), people(x.r));
  x = spy({ signals: 'partner' }, 4); for (const g of [-1, 12, 1.5, '3', null]) x.r.handle(0, { t: 'sig', g }); assert.deepEqual(x.sigs(), []);
  for (const i of [1, 3]) assert.ok(!/wish|known/.test(JSON.stringify(x.r.snapshot(i))));
});
test('a bot partner acts on signals', () => {
  const { r, s } = spy({ signals: 'partner' }, 1);
  s.hands[2] = [C('H', '3'), C('C', '4'), C('D', '5')]; s.trump = 0; s.trick = []; s.turn = 2;
  r.signal(0, 2); assert.equal(E.suitOf(E.botPick(r.view(2), 'hard')), 3); // looking up: clubs
  s.wish[0] = null; s.trick = [C('H', 'A'), C('H', '2')]; s.hands[2] = [C('H', '3'), C('H', 'K')];
  r.s.seats[0].sigs = []; r.signal(0, 9); assert.equal(E.botPick(r.view(2), 'hard'), C('H', 'K')); // knock: fill it
  r.s.seats[0].sigs = []; r.signal(0, 0); r.s.seats[0].sigs = []; r.signal(0, 5); assert.ok(s.known[0].includes(C('H', '7')));
});
test('a bot signals the 7 after the ace of that suit', () => {
  const { r, s, sent } = spy({ signals: 'partner' }, 1);
  s.turn = s.leader = 0; s.hands[0] = [C('D', 'A')]; s.hands[2] = [C('D', '7')]; r.play(0, C('D', 'A'));
  assert.deepEqual(sent.filter(x => x[1].t === 'sig').map(x => [x[1].seat, x[1].g]), [[2, 5]]);
});
test('a guest takes the exact bot chair they were invited to, cards and all', () => {
  const { r, s } = spy({}, 2); const cards = s.hands[3].slice();
  assert.equal(r.join({ name: 'Rui', token: 'g1', seat: 3 }), 3); assert.deepEqual(r.snapshot(3).hand, cards);
  assert.equal(r.join({ name: 'Ana', token: 'g2', seat: 0 }), 1); // that chair is a person's: next bot chair instead
  assert.equal(r.join({ name: 'Zed', token: 'g3', seat: 1 }), -1);
});
test('the host can turn signals on mid-game but not change the renúncia rule', () => {
  const { r, s } = spy({}, 2); r.handle(s.host, { t: 'opts', opts: { signals: 'open', renuncia: true } });
  assert.equal(s.opts.signals, 'open'); assert.equal(s.opts.renuncia, false);
});

test('the table waits while someone is away sending an invite', () => {
  const r = new Room({ code: 'T' }); r.join({ name: 'A', token: 'a' }); r.join({ name: 'B', token: 'b' }); r.handle(0, { t: 'start' });
  const s = r.s; s.phase = 'play'; s.turn = 0; const real = globalThis.setTimeout; let ms = 0;
  globalThis.setTimeout = (f, n) => { ms = n; return real(() => {}, 0); };
  try {
    r.drop(0); assert.ok(ms <= 20000); r.join({ token: 'a' });
    r.handle(0, { t: 'hold' }); r.drop(0); assert.ok(ms > 90000);
    r.join({ token: 'a' }); r.drop(0); assert.ok(ms <= 20000); // back again: normal patience
  } finally { globalThis.setTimeout = real; clearTimeout(r.timer); }
});
test('a hand never gets stuck on someone who dropped off', () => {
  const real = globalThis.setTimeout; const timers = [];
  globalThis.setTimeout = (f, n) => { timers.push([f, n]); return real(() => {}, 0); };
  try {
    const r = new Room({ code: 'T' }); r.join({ name: 'A', token: 'a' }); r.join({ name: 'B', token: 'b' }); r.handle(0, { t: 'start' });
    const s = r.s; const end = () => { s.pts = [58, 62]; r.finish({ win: 1, base: 1, kind: 'single' }); };
    // A is ready, then B's phone drops: the next hand must start at once
    end(); let n = s.handNo; r.handle(0, { t: 'ready' }); assert.equal(s.handNo, n); r.drop(2);
    timers.at(-1)[1] <= 1500 && timers.at(-1)[0](); assert.equal(s.handNo, n + 1);
    // B flickering on and off must not keep pushing the deadline back
    r.join({ token: 'b' }); end(); s.endAt = Date.now() - 1000;
    r.drop(2); r.join({ token: 'b' }); assert.ok(timers.at(-1)[1] <= 1500, `still waiting ${timers.at(-1)[1]} ms`);
    clearTimeout(r.timer);
  } finally { globalThis.setTimeout = real; }
});

test('replay: every trick is logged, and the finished hand keeps the deal', () => {
  const { r } = table(); const s = r.s; s.phase = 'play'; const deal = s.hands.map(h => h.slice());
  const seen = [];
  while (s.phase !== 'handEnd') {
    if (s.phase === 'trick') { r.clearTrick(); continue; }
    // mid-hand, the trick log only ever holds cards that are already on the table
    const snap = r.snapshot(0); for (const x of snap.tricks) for (const c of x.c) assert.ok(s.played.includes(c));
    assert.equal(snap.prev, null);
    r.play(s.turn, E.heuristic(s.hands[s.turn], s.trick, s.trump));
  }
  const p = r.snapshot(0).prev;
  assert.equal(p.tricks.length, 10); assert.deepEqual(p.deal, deal);
  assert.equal(p.tricks.reduce((a, x) => a + x.p, 0), 120);
  p.tricks.forEach((x, k) => { assert.equal(x.w, (x.l + E.winnerIndex(x.c, p.trump)) & 3); if (k) assert.equal(x.l, p.tricks[k - 1].w); seen.push(...x.c); });
  assert.equal(new Set(seen).size, 40);
  r.newHand(); assert.equal(r.snapshot(1).prev.no, p.no); assert.equal(r.snapshot(1).tricks.length, 0);
});
test('replay: a hand stopped by a renúncia call keeps the half-played trick', () => {
  const { r } = table({ renuncia: true }); const s = r.s; s.phase = 'play';
  const a = s.turn, b = E.next(a);
  s.hands[a] = [C('H', '3')]; s.hands[b] = [C('H', '4'), C('S', 'A')];
  r.play(a, C('H', '3')); r.play(b, C('S', 'A')); r.accuse(a);
  const p = s.prev; assert.equal(p.kind, 'renuncia');
  assert.deepEqual(p.tricks.at(-1), { c: [C('H', '3'), C('S', 'A')], l: a, w: -1, p: 0 });
  assert.deepEqual(p.revokes, [{ seat: b, c: C('S', 'A') }]);
});
test('replay: tables saved by the older version still load', () => {
  const { r } = table(); const d = JSON.parse(JSON.stringify(r)); delete d.s.tricks; delete d.s.prev; delete d.s.dealt;
  const q = Room.restore(d, {}); assert.deepEqual(q.s.tricks, []); assert.equal(q.snapshot(0).prev, null); clearTimeout(q.timer);
});

test('away with turn pings on: one patient turn, then the bot carries on', () => {
  const real = globalThis.setTimeout; const timers = [];
  globalThis.setTimeout = (f, n) => { timers.push([f, n]); return real(() => {}, 0); };
  try {
    const r = new Room({ code: 'T', canPing: p => p.token === 'a' }); r.join({ name: 'A', token: 'a' }); r.join({ name: 'B', token: 'b' });
    r.handle(0, { t: 'opts', opts: { clock: 30 } }); r.handle(0, { t: 'start' });
    const s = r.s; s.phase = 'play'; s.turn = 0; s.trick = []; s.leader = 0;
    r.drop(0); const [f, ms] = timers.at(-1);
    assert.ok(ms > 25000 && ms <= 30000, `waited ${ms}`); assert.equal(s.deadline, ms); // the table's own turn time, not 20 s
    f(); assert.equal(s.seats[0].missed, true); // nobody came: the bot played for A
    s.seats[0].left = Date.now() - 60000; s.turn = 0; s.trick = []; s.leader = 0; r.arm(); assert.ok(timers.at(-1)[1] < 1000); // and keeps going without waiting again
    r.join({ token: 'a' }); assert.equal(s.seats[0].missed, false); // back: the next absence gets its ping again
    // someone without pings keeps the old 20 s
    s.turn = 2; r.drop(2); assert.ok(timers.at(-1)[1] <= 20000);
    clearTimeout(r.timer);
  } finally { globalThis.setTimeout = real; }
});

test('advice: thousands of real situations, always legal and always true', async () => {
  const seen = {}; const { r } = table({}, 1); const s = r.s;
  for (let h = 0; h < 130; h++) {
    s.phase = 'play';
    while (s.phase !== 'handEnd') {
      if (s.phase === 'trick') { r.clearTrick(); continue; }
      const i = s.turn, v = r.view(i), led = v.trick.length ? E.suitOf(v.trick[0]) : -1, opts = E.legal(v.hand, led), n = v.trick.length;
      if ((h * 7 + s.played.length) % 3 === 0) {
        const a = E.advise(v), win = E.winnerIndex([...v.trick, a.c], v.trump) === n && n > 0, wi = n ? E.winnerIndex(v.trick, v.trump) : -1, mate = n >= 2 && wi === n - 2;
        seen[a.k] = (seen[a.k] || 0) + 1;
        assert.ok(E.REASONS.includes(a.k)); assert.ok(opts.includes(a.c), 'illegal advice');
        const higherOut = [0, 1, 2, 3].some(j => j !== i && s.hands[j].some(x => E.suitOf(x) === E.suitOf(a.c) && E.rankOf(x) > E.rankOf(a.c)));
        if (['leadBoss', 'leadTrumpBoss', 'winBoss', 'winSure', 'leadAce'].includes(a.k)) assert.ok(!higherOut, a.k);
        if (['fill', 'fillLast', 'hold', 'mateHas', 'overtake', 'overLast'].includes(a.k)) assert.ok(mate, a.k);
        if (['cut', 'cutLast', 'winLast', 'winSure', 'winBoss', 'winTry', 'overtake', 'overLast'].includes(a.k)) assert.ok(win, a.k);
        if (['cantWin', 'mateNext'].includes(a.k)) assert.ok(!opts.some(x => E.winnerIndex([...v.trick, x], v.trump) === n), a.k);
        if (['fillLast', 'winLast', 'cutLast', 'overLast'].includes(a.k)) assert.equal(n, 3);
        if (a.k === 'forced') assert.equal(opts.length, 1);
        if (a.k === 'duck') assert.ok(E.winnerIndex([...v.trick, a.save], v.trump) === n && !win && opts.includes(a.save));
        if (a.k === 'leadCut') assert.ok(!s.hands[a.mate].some(x => E.suitOf(x) === a.s));
        if (['leadLow', 'hold', 'mateHas'].includes(a.k)) assert.equal(a.p, 0);
        if (a.pot !== undefined) assert.equal(a.pot, [...v.trick, a.c].reduce((q, x) => q + E.ptsOf(x), 0));
        if (a.tip === 'void') assert.ok(v.hand.filter(x => E.suitOf(x) === E.suitOf(a.c)).length === 1 && v.hand.some(x => E.suitOf(x) === v.trump));
        if (a.tip === 'risk') assert.ok(!s.hands[a.foe].some(x => E.suitOf(x) === a.s));
      }
      r.play(i, E.heuristic(s.hands[i], s.trick, s.trump));
    }
    r.newHand();
  }
});
test('advice: only on your turn, only to you, and stable', () => {
  const { r, s, sent } = spy({}, 2); const me = s.turn = s.leader = 0; void me;
  r.handle(2, { t: 'advise' }); assert.equal(sent.length, 0);
  for (let k = 0; k < 4; k++) r.handle(0, { t: 'advise' });
  const got = sent.filter(x => x[1].t === 'advice'); assert.equal(got.length, 4); assert.ok(got.every(x => x[0] === 0 && x[1].a.c === got[0][1].a.c));
  r.handle(0, { t: 'coach', on: true }); assert.equal(r.snapshot(2).seats[0].coach, true); assert.equal(r.snapshot(0).seats[2].coach, false);
});

test('every reason has its sentence in both languages', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');
  for (const k of E.REASONS) assert.equal(src.split(`w_${k}:`).length, 3, k);
  for (const k of ['void', 'risk']) assert.equal(src.split(`tip_${k}:`).length, 3, k);
});

test('the next hand deals itself a few seconds after the result', () => {
  const real = globalThis.setTimeout; const timers = []; globalThis.setTimeout = (f, n) => { timers.push([f, n]); return real(() => {}, 0); };
  try {
    const r = new Room({ code: 'T' }); r.join({ name: 'A', token: 'a' }); r.join({ name: 'B', token: 'b' }); r.handle(0, { t: 'start' }); const s = r.s;
    const over = (win, pts, base, kind) => { s.pts = pts; r.finish({ win, base, kind }); const [f, ms] = timers.at(-1); const n = s.handNo; f(); assert.equal(s.handNo, n + 1); assert.equal(s.phase, 'deal'); return ms; };
    assert.ok(over(1, [58, 62], 1, 'single') <= 4300); assert.ok(over(-1, [60, 60], 0, 'tie') <= 4300);
    const m = over(1, [0, 120], 4, 'bandeira'); assert.ok(m > 6000 && m < 8000, String(m));
  } finally { globalThis.setTimeout = real; }
});
test('pause freezes everything, and every clock picks up where it stopped', () => {
  const real = globalThis.setTimeout, now = Date.now; let at = now(), pending = null; Date.now = () => at;
  globalThis.setTimeout = (f, n) => { pending = [f, n]; return real(() => {}, 0); };
  const armed = f => { pending = null; f(); return pending; };
  try {
    const r = new Room({ code: 'T' }); r.join({ name: 'A', token: 'a' }); r.join({ name: 'B', token: 'b' });
    r.handle(0, { t: 'pause' }); assert.ok(!r.s.paused); // nothing to pause in the lobby
    r.handle(0, { t: 'start' }); const s = r.s; s.phase = 'play'; s.turn = s.leader = 0; s.turnKey = ''; r.arm(); at += 20000;
    assert.equal(armed(() => r.handle(2, { t: 'pause' })), null); assert.deepEqual(r.snapshot(0).paused, { by: 2, name: 'B' });
    const c = s.hands[0][0]; r.handle(0, { t: 'play', c }); assert.equal(s.trick.length, 0);
    assert.equal(armed(() => { r.drop(2); at += 600000; r.join({ token: 'b' }); }), null); // still frozen after someone leaves and returns
    const back = armed(() => r.handle(0, { t: 'resume' })); assert.equal(back[1], 40000); // 20 of 60 seconds were used
    r.handle(0, { t: 'play', c }); assert.equal(s.trick.length, 1);
    s.turn = 3; r.arm(); assert.equal(armed(() => r.handle(0, { t: 'pause' })), null); assert.ok(armed(() => r.handle(2, { t: 'resume' }))); // bots stop and start too
    s.pts = [58, 62]; r.finish({ win: 1, base: 1, kind: 'single' }); at += 1000; assert.equal(armed(() => r.handle(0, { t: 'pause' })), null);
    at += 900000; const left = armed(() => r.handle(0, { t: 'resume' }))[1]; assert.ok(left >= 2000 && left < 4300);
  } finally { globalThis.setTimeout = real; Date.now = now; }
});

/* ---------- tournaments ---------- */
import { Tour, knockout, roundRobin, standings, slots } from '../shared/tourney.js';
test('brackets: every size from 2 to 32 gives one champion and no team meets a bye twice', () => {
  assert.deepEqual(slots(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  for (let n = 2; n <= 32; n++) {
    const ms = knockout([...Array(n).keys()].map(i => i + 1)); const first = ms.filter(m => m.r === 0);
    assert.ok(first.every(m => m.a !== null || m.b !== null)); assert.equal(first.flatMap(m => [m.a, m.b]).filter(x => x !== null).length, n);
    assert.equal(ms.filter(m => m.r > 0 || (m.a !== null && m.b !== null)).length, n - 1);
  }
  for (let n = 2; n <= 8; n++) {
    const ms = roundRobin([...Array(n).keys()]), pairs = new Set(ms.map(m => [m.a, m.b].sort().join()));
    assert.equal(ms.length, n * (n - 1) / 2); assert.equal(pairs.size, ms.length);
    for (let r = 0; r < n; r++) { const t = ms.filter(m => m.r === r).flatMap(m => [m.a, m.b]); assert.equal(new Set(t).size, t.length); }
  }
});
test('standings: rounds, then game difference, then games won, then the match between them', () => {
  const m = (a, b, win, g) => ({ a, b, win, g, st: 'done' });
  assert.deepEqual(standings([{ id: 1 }, { id: 2 }, { id: 3 }], [m(1, 2, 1, [4, 3]), m(2, 3, 2, [4, 0]), m(3, 1, 3, [4, 3])]).map(r => r.id), [2, 1, 3]);
  assert.equal(standings([{ id: 1 }, { id: 2 }], [m(1, 2, 2, [2, 4])])[0].id, 2);
});
function tourney(n, opts = {}) {
  const real = globalThis.setTimeout; const open = new Map(), sent = [], soon = []; let c = 0;
  const T = new Tour({ code: 'TTTTT', hooks: { send: (k, m) => sent.push([k, m]), open: (m, seats) => { const code = 'R' + c++; open.set(code, { m, seats }); return code; }, close: x => open.delete(x), soon: x => soon.push(...x) } });
  T.arm = () => {}; for (let i = 0; i < n; i++) T.join({ name: 'P' + i, token: 'k' + i }); T.handle('k0', { k: 'opts', opts });
  const go = () => { T.s.matches.forEach(m => { if (m.st === 'soon') m.at = 0; }); T.tick(); };
  const all = pick => { let guard = 0; while (T.s.phase === 'running' && guard++ < 200) { go(); for (const [code, x] of [...open]) { open.delete(code); const side = pick(x); T.result(x.m.id, side, side ? [0, 1] : [1, 0], side ? [2, 4] : [4, 1]); } } };
  void real; return { T, open, sent, soon, go, all };
}
test('tournament: pairs, a random draw and odd numbers all play through to a champion', () => {
  for (const format of ['ko', 'rr']) for (const n of [3, 4, 7, 8, 11, 16]) for (const pairing of ['pairs', 'draw']) {
    const { T, all, open } = tourney(n, { format, pairing }); if (pairing === 'pairs') T.handle('k0', { k: 'pair', a: 1, b: 2 });
    T.handle('k1', { k: 'start' }); assert.equal(T.s.phase, 'signup'); // only the organizer
    T.handle('k0', { k: 'start' });
    assert.equal(T.s.teams.length, Math.ceil(n / 2)); const seated = T.s.teams.flatMap(x => x.m).filter(x => typeof x === 'number'); assert.equal(new Set(seated).size, n);
    if (pairing === 'pairs') assert.ok(T.s.teams.some(x => x.m.includes(1) && x.m.includes(2)));
    all(() => Math.random() < .5 ? 0 : 1); assert.equal(T.s.phase, 'done', `${format} ${n}`); assert.ok(T.s.teams.some(x => x.id === T.s.champion)); assert.equal(open.size, 0);
  }
});
test('tournament: seats partners opposite, tells who plays next, and hides tokens', () => {
  const { T, go, open, soon, sent } = tourney(4); T.handle('k0', { k: 'pair', a: 1, b: 3 }); T.handle('k0', { k: 'start' });
  assert.equal(soon.length, 4); go(); const seats = [...open.values()][0].seats.map(x => x.name); assert.equal(Math.abs(seats.indexOf('P0') - seats.indexOf('P2')), 2);
  assert.ok(sent.every(([, m]) => !JSON.stringify(m).includes('token') && !/"k\d"/.test(JSON.stringify(m))));
});
test('tournament: rules about who may do what', () => {
  const { T } = tourney(6); T.handle('k1', { k: 'opts', opts: { best: 3 } }); assert.equal(T.s.opts.best, 1);
  T.handle('k1', { k: 'pair', a: 3, b: 4 }); assert.equal(T.s.teams.length, 0); T.handle('k1', { k: 'pair', a: 2, b: 4 }); assert.equal(T.s.teams.length, 1);
  T.handle('k2', { k: 'pair', a: 3, b: 4 }); assert.equal(T.s.teams.length, 1); T.handle('k2', { k: 'split', team: T.s.teams[0].id }); assert.equal(T.s.teams.length, 1);
  T.handle('k0', { k: 'kick', id: 4 }); assert.equal(T.s.people.length, 5); assert.equal(T.s.teams.length, 0);
  T.handle('k0', { k: 'play', on: false }); T.handle('k0', { k: 'start' }); assert.equal(T.s.teams.length, 2); assert.ok(!T.s.teams.some(x => x.m.includes(1)));
  T.join({ name: 'Late', token: 'zz' }); assert.equal(T.person('zz').play, false);
  const solo = tourney(1); solo.T.handle('k0', { k: 'start' }); assert.equal(solo.T.s.phase, 'signup'); solo.T.handle('k0', { k: 'opts', opts: { bots: true } }); solo.T.handle('k0', { k: 'start' }); assert.equal(solo.T.s.teams.length, 4);
});
test('tournament table: plays with nobody there, stops at the winner, keeps strangers out, shows watchers no cards', () => {
  const real = globalThis.setTimeout; let pending = null; globalThis.setTimeout = (f, n) => { pending = [f, n]; return real(() => {}, 0); };
  try {
    let done = null; const looks = [];
    const seats = [{ name: 'A', token: 'a' }, { name: 'B', bot: true, av: 1 }, { name: 'C', token: 'c' }, { name: 'D', bot: true, av: 2 }];
    const r = Room.match({ code: 'M', seats, opts: { level: 'easy' }, tour: { code: 'TTTTT', match: 0, need: 2 }, onOver: x => { done = x; }, watch: f => looks.push(f()) });
    assert.equal(r.join({ name: 'X', token: 'x' }), -1); r.newHand(); r.join({ token: 'a' });
    for (const v of looks) { assert.equal(v.watch, true); assert.deepEqual(v.hand, []); assert.deepEqual(v.legal, []); }
    r.handle(0, { t: 'pause' }); assert.ok(pending[1] <= 120000 && pending[1] > 119000); pending[0](); assert.ok(!r.s.paused); r.handle(0, { t: 'pause' }); r.resume(); r.handle(0, { t: 'pause' }); assert.ok(!r.s.paused);
    r.drop(0, true); assert.equal(r.s.seats[0].token, 'a'); assert.ok(!r.s.seats[0].bot);
    let n = 0; while (!done && n++ < 40000) { const f = pending[0]; pending = null; f(); } assert.ok(done, 'never finished'); assert.equal(Math.max(...r.wins()), 2); assert.equal(r.join({ token: 'a' }), 0);
  } finally { globalThis.setTimeout = real; }
});
test('tournament: a restart keeps everything, and lost tables are played again', () => {
  const { T, go } = tourney(8); T.handle('k0', { k: 'start' }); go(); const q = Tour.restore(JSON.parse(JSON.stringify(T)), {}); q.arm = () => {};
  q.wakeUp(c => c === 'R0'); assert.equal(q.s.matches[0].st, 'live'); assert.equal(q.s.matches[1].st, 'soon'); assert.equal(q.join({ token: 'k3' }).name, 'P3');
});
