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
