// Cards are integers 0-39: suit = floor(c/10), rank = c%10 (weakest to strongest).
export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS = ['2', '3', '4', '5', '6', 'Q', 'J', 'K', '7', 'A'];
export const POINTS = [0, 0, 0, 0, 0, 2, 3, 4, 10, 11];
export const suitOf = c => (c / 10) | 0;
export const rankOf = c => c % 10;
export const ptsOf = c => POINTS[c % 10];
export const teamOf = s => s & 1;
export const next = s => (s + 1) & 3; // seats are numbered in playing order: counter-clockwise

export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// Trumps on the left, high to low, then the other suits alternating colour.
export function sortHand(hand, trump) {
  const order = [[0, 1, 3, 2], [1, 0, 2, 3], [2, 0, 1, 3], [3, 1, 0, 2]][trump];
  return [...hand].sort((a, b) =>
    order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)) || rankOf(b) - rankOf(a));
}

export function deal(dealer, rnd) {
  const deck = shuffle([...Array(40).keys()], rnd);
  const hands = [0, 1, 2, 3].map(i => deck.slice(i * 10, i * 10 + 10));
  const trumpCard = hands[dealer][9];
  const trump = suitOf(trumpCard);
  return { hands: hands.map(h => sortHand(h, trump)), trumpCard, trump };
}

export function legal(hand, led) {
  if (led < 0) return hand;
  const f = hand.filter(c => suitOf(c) === led);
  return f.length ? f : hand;
}

const power = (c, trump, led) => {
  const s = suitOf(c);
  return s === trump ? 100 + rankOf(c) : s === led ? 50 + rankOf(c) : 0;
};

// cards: the trick in order played. Returns the index of the winning card.
export function winnerIndex(cards, trump) {
  const led = suitOf(cards[0]);
  let b = 0;
  for (let i = 1; i < cards.length; i++) if (power(cards[i], trump, led) > power(cards[b], trump, led)) b = i;
  return b;
}

// What a hand is worth, for the side that took `p` of the 120 points.
export const gamesFor = p => p >= 120 ? 4 : p >= 91 ? 2 : p >= 61 ? 1 : 0;

/* ---------- bots ---------- */

const cheap = (c, trump) => ptsOf(c) * 4 + rankOf(c) + (suitOf(c) === trump ? 14 : 0);
const minBy = (a, f) => { let b = a[0], v = f(b); for (const c of a) { const w = f(c); if (w < v) { v = w; b = c; } } return b; };

// Fast rule-of-thumb player: also the policy used inside the simulations.
export function heuristic(hand, trick, trump) {
  if (!trick.length) {
    let ace = -1, best = null, bv = 1e9;
    const len = [0, 0, 0, 0];
    for (const c of hand) len[suitOf(c)]++;
    for (const c of hand) {
      const s = suitOf(c);
      if (rankOf(c) === 9 && s !== trump && len[s] <= 5) ace = c;
      const v = cheap(c, trump) * 2 - len[s] + (rankOf(c) === 8 ? 20 : 0);
      if (v < bv) { bv = v; best = c; }
    }
    return ace >= 0 ? ace : best;
  }
  const led = suitOf(trick[0]);
  const opts = legal(hand, led);
  if (opts.length === 1) return opts[0];
  const wi = winnerIndex(trick, trump);
  const top = power(trick[wi], trump, led);
  const last = trick.length === 3;
  const partner = (trick.length - wi) === 2;
  let pot = 0; for (const c of trick) pot += ptsOf(c);
  if (partner && (last || top >= 100 || top === 59)) {
    const give = opts.filter(c => suitOf(c) !== trump || led === trump);
    if (give.length) return minBy(give, c => -ptsOf(c) * 10 + rankOf(c) + (rankOf(c) === 9 && !last ? 3 : 0));
    return minBy(opts, c => cheap(c, trump));
  }
  const beats = opts.filter(c => power(c, trump, led) > top);
  if (beats.length && !partner) {
    const following = suitOf(beats[0]) === led;
    if (following && led !== trump) {
      if (last) return minBy(beats, c => -ptsOf(c));
      const a = beats.find(c => rankOf(c) === 9);
      if (a !== undefined) return a;
      const safe = beats.filter(c => rankOf(c) !== 8);
      if (safe.length && pot > 0) return minBy(safe, c => ptsOf(c));
    } else if (pot + (last ? 0 : 3) >= 4) {
      return minBy(beats, c => cheap(c, trump));
    }
  }
  return minBy(opts, c => cheap(c, trump));
}

// Deal the unseen cards to the other three players in a way that fits everything seen so far.
function sampleWorld(v, unseen) {
  for (let tries = 0; tries < 14; tries++) {
    const hands = [[], [], [], []];
    hands[v.seat] = v.hand.slice();
    const room = v.counts.slice(); room[v.seat] = 0;
    let pool = unseen;
    if (v.trumpCard >= 0 && v.trumpCard !== null && v.dealer !== v.seat && unseen.includes(v.trumpCard)) {
      hands[v.dealer].push(v.trumpCard); room[v.dealer]--;
      pool = unseen.filter(c => c !== v.trumpCard);
    }
    for (const c of v.known || []) { // cards partner has signalled holding
      const p = (v.seat + 2) & 3;
      if (tries < 10 && room[p] > 0 && pool.includes(c) && !v.voids[p][suitOf(c)]) { hands[p].push(c); room[p]--; pool = pool.filter(x => x !== c); }
    }
    const useVoids = tries < 12;
    const ok = (s, c) => !useVoids || !v.voids[s][suitOf(c)];
    const list = shuffle(pool.slice());
    if (useVoids) {
      const n = [0, 1, 2, 3].map(su => [0, 1, 2, 3].filter(s => s !== v.seat && !v.voids[s][su]).length);
      list.sort((a, b) => n[suitOf(a)] - n[suitOf(b)]);
    }
    let good = true;
    for (const c of list) {
      let tot = 0;
      for (let s = 0; s < 4; s++) if (room[s] > 0 && ok(s, c)) tot += room[s];
      if (!tot) { good = false; break; }
      let r = Math.random() * tot, pick = -1;
      for (let s = 0; s < 4; s++) if (room[s] > 0 && ok(s, c)) { pick = s; r -= room[s]; if (r < 0) break; }
      hands[pick].push(c); room[pick]--;
    }
    if (good) return hands;
  }
  return null;
}

const utility = p => (p >= 61 ? gamesFor(p) : -gamesFor(120 - p)) + (p - 60) / 90;

function playOut(hands, trick, turn, trump, pts, me) {
  let mine = pts[teamOf(me)];
  let left = hands[0].length + hands[1].length + hands[2].length + hands[3].length;
  const t = trick.slice();
  for (;;) {
    if (t.length === 4) {
      const w = (turn + winnerIndex(t, trump)) & 3; // after 4 plays, turn is back at the leader
      if (teamOf(w) === teamOf(me)) for (const c of t) mine += ptsOf(c);
      turn = w; t.length = 0;
      if (!left) return mine;
    }
    const h = hands[turn];
    const c = heuristic(h, t, trump);
    h.splice(h.indexOf(c), 1);
    t.push(c); left--; turn = next(turn);
  }
}

// What a bot does about a signal its partner has just made.
function obey(v, opts, led) {
  const w = v.wish; if (!w) return -1;
  const plain = opts.filter(c => suitOf(c) !== v.trump);
  if (led < 0) {
    const s = w.suit ?? (w.knock ? w.back : undefined);
    const of = opts.filter(c => suitOf(c) === s);
    return of.length ? minBy(of, c => cheap(c, v.trump) + (rankOf(c) === 8 && !w.seven ? 40 : 0)) : -1;
  }
  if (w.knock && v.trick.length >= 2) { // "enche": put points on it, without taking it off partner if we can help it
    const mate = v.trick.length - 2, give = (led === v.trump ? opts : plain).filter(c => ptsOf(c) > 0);
    if (winnerIndex(v.trick, v.trump) === mate && give.length) return minBy(give, c => -ptsOf(c));
  }
  if (w.cut && suitOf(opts[0]) !== led) {
    const cuts = opts.filter(c => suitOf(c) === v.trump && winnerIndex([...v.trick, c], v.trump) === v.trick.length);
    if (cuts.length) return minBy(cuts, c => cheap(c, v.trump));
  }
  return -1;
}

/* view: { seat, hand, trick:[cards], trump, trumpCard, dealer, counts, voids, played:Set|Array, pts } */
export function botPick(v, level = 'normal') {
  const led = v.trick.length ? suitOf(v.trick[0]) : -1;
  const opts = legal(v.hand, led);
  if (opts.length === 1) return opts[0];
  const told = obey(v, opts, led); if (told >= 0) return told;
  if (level === 'easy') return Math.random() < 0.22 ? opts[(Math.random() * opts.length) | 0] : heuristic(v.hand, v.trick, v.trump);
  const worlds = level === 'hard' ? 110 : 14;
  const seen = new Set([...v.played, ...v.hand]);
  const unseen = []; for (let c = 0; c < 40; c++) if (!seen.has(c)) unseen.push(c);
  const score = opts.map(() => 0);
  for (let w = 0; w < worlds; w++) {
    const world = sampleWorld(v, unseen);
    if (!world) return heuristic(v.hand, v.trick, v.trump);
    opts.forEach((c, i) => {
      const hands = world.map(h => h.slice());
      hands[v.seat].splice(hands[v.seat].indexOf(c), 1);
      score[i] += utility(playOut(hands, [...v.trick, c], next(v.seat), v.trump, v.pts, v.seat));
    });
  }
  let b = 0;
  for (let i = 1; i < opts.length; i++) {
    const d = (score[i] - score[b]) / worlds;
    if (d > 1e-9 || (Math.abs(d) < 1e-9 && cheap(opts[i], v.trump) < cheap(opts[b], v.trump))) b = i;
  }
  return opts[b];
}

/* ---------- beginner mode ---------- */
// Which card, and the reason for it, using only what this player can know: their own cards and what
// has been played. `k` names the reason; the rest are the facts its sentence mentions.
export const REASONS = ['only', 'forced', 'signal', 'leadAce', 'leadBoss', 'leadTrumpBoss', 'leadTrump', 'leadCut', 'leadLow', 'leadSim',
  'fillLast', 'fill', 'hold', 'mateHas', 'overLast', 'overtake', 'cutLast', 'cut', 'winLast', 'winSure', 'winBoss', 'winTry', 'bet', 'mateNext', 'cantWin', 'duck', 'sim'];
export function advise(v) {
  const { hand, trick, trump, seat } = v, mate = (seat + 2) & 3;
  const led = trick.length ? suitOf(trick[0]) : -1, opts = legal(hand, led);
  const c = botPick(v, 'hard'), s = suitOf(c), p = ptsOf(c);
  const seen = new Set([...v.played, ...hand]);
  const boss = x => { for (let r = rankOf(x) + 1; r < 10; r++) if (!seen.has(suitOf(x) * 10 + r)) return false; return true; }; // nobody else can hold a stronger one
  const others = hand.filter(x => x !== c), a = { c, s, p, mate };
  const leftTrumps = []; for (let r = 0; r < 10; r++) if (!seen.has(trump * 10 + r)) leftTrumps.push(r);
  const canCut = (i, su) => v.voids[i][su] && !v.voids[i][trump] && leftTrumps.length > 0 && v.counts[i] > 0;
  const done = k => {
    a.k = k;
    // One extra thing worth learning, when it is true
    const foe = [next(seat), (seat + 3) & 3].find(i => led < 0 && s !== trump && canCut(i, s));
    if (['leadAce', 'leadBoss'].includes(k) && foe !== undefined) { a.tip = 'risk'; a.foe = foe; }
    else if (s !== trump && others.length && !others.some(x => suitOf(x) === s) && others.some(x => suitOf(x) === trump) && !['only', 'forced', 'signal'].includes(k)) a.tip = 'void';
    return a;
  };
  if (hand.length === 1) return done('only');
  if (opts.length === 1) { a.s = led; return done('forced'); }
  if (v.wish && obey(v, opts, led) === c) return done('signal');

  if (led < 0) {
    if (s === trump) return done(boss(c) ? 'leadTrumpBoss' : 'leadTrump');
    if (rankOf(c) === 9) return done('leadAce');
    if (boss(c)) return done('leadBoss');
    if (canCut(mate, s)) return done('leadCut');
    return done(p === 0 ? 'leadLow' : 'leadSim');
  }

  const n = trick.length, last = n === 3, wi = winnerIndex(trick, trump), mine = winnerIndex([...trick, c], trump) === n;
  const mateWins = wi === n - 2, after = [];
  for (let i = 1; i < 4 - n; i++) after.push((seat + i) & 3);
  const foes = after.filter(i => teamOf(i) !== teamOf(seat)), mateNext = after.includes(mate);
  const beat = opts.filter(x => winnerIndex([...trick, x], trump) === n);
  Object.assign(a, { top: trick[wi], pot: trick.reduce((t, x) => t + ptsOf(x), 0) + p, led, foes });
  if (mine) {
    if (mateWins) return done(last ? 'overLast' : 'overtake');
    const cutting = s === trump && led !== trump;
    if (cutting) return done(last ? 'cutLast' : 'cut');
    if (last) return done('winLast');
    if (boss(c)) return done(s === trump ? 'winSure' : 'winBoss');
    return done('winTry');
  }
  if (mateWins) {
    if (p > 0) return done(last ? 'fillLast' : 'fill');
    return done(!last && opts.some(x => ptsOf(x) > 0) ? 'hold' : 'mateHas');
  }
  if (mateNext && p > 0 && opts.some(x => ptsOf(x) < p)) return done('bet');
  if (!beat.length) return done(p === Math.min(...opts.map(ptsOf)) ? (mateNext ? 'mateNext' : 'cantWin') : 'sim');
  a.save = minBy(beat, x => cheap(x, trump));
  return done(cheap(c, trump) < cheap(a.save, trump) ? 'duck' : 'sim');
}
