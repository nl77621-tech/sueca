import test from 'node:test';
import assert from 'node:assert/strict';
import { Crew, idOf } from '../crew.js';
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32);
const make = () => { let t = 1e12; const x = new Crew({ now: () => t, reach: k => k !== C }); x.tick = n => { t += n; }; x.met([{ token: A, name: 'Ana', av: 1 }, { token: B, name: 'Rui', av: 2 }, { token: C, name: 'Zé', av: 3 }, { token: null, name: 'bot' }]); return x; };

test('people who played together are on each other’s list, and no token ever leaves', () => {
  const x = make(), m = x.mates(A);
  assert.deepEqual(m.map(p => p.name).sort(), ['Rui', 'Zé']);
  assert.equal(m.find(p => p.name === 'Zé').ping, false);
  for (const k of [A, B, C]) assert.ok(!JSON.stringify([x.mates(A), x.waiting(B, () => 2)]).includes(k));
  assert.deepEqual(x.mates(D), []);
});
test('calls reach only your own crew, and not over and over', () => {
  const x = make(); x.person(D, { name: 'Estranho' });
  assert.deepEqual(x.call(D, 'TABLE', [idOf(A), idOf(B)]), []);
  assert.deepEqual(x.call(A, 'TABLE', [idOf(B), idOf(B), idOf(D), idOf(A), 7, null]).map(e => e.token), [B]);
  assert.equal(x.call(A, 'TABLE', [idOf(B)]).length, 0);
  x.tick(181e3); assert.equal(x.call(A, 'TABLE', [idOf(B)]).length, 1);
  for (let i = 0; i < 9; i++) x.call(A, 'TBL' + i, [idOf(B)]);
  assert.equal(x.call(A, 'OTHER', [idOf(B)]).length, 0, 'six an hour');
  x.tick(3601e3); assert.equal(x.call(A, 'OTHER', [idOf(B)]).length, 1);
});
test('answers: waiting, not now, sat down', () => {
  const x = make(), [e] = x.call(A, 'TABLE', [idOf(B)]);
  assert.deepEqual(x.waiting(B, () => 2).map(w => [w.code, w.name, w.free]), [['TABLE', 'Ana', 2]]);
  assert.deepEqual(x.waiting(B, () => 0), []); assert.deepEqual(x.waiting(C, () => 2), []);
  assert.equal(x.no('nonsense'), null); assert.equal(x.no(e.key).code, 'TABLE');
  assert.deepEqual(x.status('TABLE', A).map(q => q.st), ['no']); assert.deepEqual(x.waiting(B, () => 2), []);
  assert.ok(x.mark('TABLE', B, 'in')); assert.equal(x.no(e.key), null, 'already sitting');
  assert.deepEqual(x.status('TABLE', B), []);
});
test('removing someone works both ways, saving keeps the list', () => {
  const x = make(), y = new Crew({ saved: JSON.parse(JSON.stringify(x.toJSON())) });
  assert.equal(y.mates(A).length, 2); y.forget(A, idOf(B));
  assert.deepEqual(y.mates(A).map(p => p.name), ['Zé']); assert.deepEqual(y.mates(B).map(p => p.name), ['Zé']);
  assert.deepEqual(y.call(B, 'TABLE', [idOf(A)]), []);
});
test('the Home Screen key works once', () => {
  const x = make(), k = 'k'.repeat(24); x.leaveKey(A, 'short'); x.leaveKey(A, k);
  assert.equal(x.takeKey('z'.repeat(24)), null);
  assert.deepEqual(x.takeKey(k), { token: A, name: 'Ana', av: 1 }); assert.equal(x.takeKey(k), null);
});
test('who hears that a game has started', () => {
  const x = make();
  assert.deepEqual([...x.audience([A, B])], [[C, ['Ana', 'Rui']]]);
  x.person(A, { tell: false }); assert.deepEqual([...x.audience([A, B])], [[C, ['Rui']]]);
  assert.ok(x.mayTell(C, 'T1')); assert.ok(!x.mayTell(C, 'T2'), 'not twice in 20 minutes'); x.tick(21 * 60e3); assert.ok(x.mayTell(C, 'T2'));
  x.tick(21 * 60e3); x.call(A, 'T3', [idOf(C)]); assert.ok(!x.mayTell(C, 'T3'), 'already called to that table');
});
