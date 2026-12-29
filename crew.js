// Who has played with whom, and the "who's up for a game?" calls between them.
// People are known to each other by a public id; a player's token is their key to their seat and never leaves the server.
import crypto from 'node:crypto';
import { cleanName, cleanAv } from './shared/room.js';

const DAY = 864e5, MAX_MATES = 60, CALL_LIFE = 45 * 60e3;
export const idOf = token => crypto.createHash('sha256').update('sueca:' + token).digest('base64url').slice(0, 16);
export const okToken = t => typeof t === 'string' && /^[\w-]{16,64}$/.test(t);

export class Crew {
  constructor({ reach = () => false, live = () => false, now = Date.now, saved = [], onChange = () => {} } = {}) {
    this.reach = reach; // can this person get a call as a notification
    this.live = live;   // are they connected right now
    this.now = now; this.onChange = onChange;
    this.people = new Map(); this.ids = new Map(); this.calls = new Map(); this.moves = new Map();
    for (const [t, p] of saved) if (okToken(t) && p) { this.people.set(t, { ...p, mates: new Map(p.mates) }); this.ids.set(idOf(t), t); }
  }
  toJSON() { return [...this.people].filter(([, p]) => p.mates.size || this.now() - p.seen < 30 * DAY).map(([t, p]) => [t, { ...p, mates: [...p.mates] }]); }

  person(token, who) {
    let p = this.people.get(token);
    if (!p) { p = { name: '', av: 0, seen: 0, mates: new Map() }; this.people.set(token, p); this.ids.set(idOf(token), token); }
    if (who) { const n = cleanName(who.name); if (n) p.name = n; if (who.av !== undefined) p.av = cleanAv(who.av); if (typeof who.tell === 'boolean') p.tell = who.tell; }
    p.seen = this.now(); return p;
  }
  // These people are playing at the same table: they can call each other from now on.
  met(seats) {
    const s = seats.filter(x => okToken(x.token)); if (s.length < 2) return;
    for (const x of s) this.person(x.token, x);
    for (const a of s) for (const b of s) if (a.token !== b.token) {
      const m = this.people.get(a.token).mates; m.set(idOf(b.token), this.now());
      if (m.size > MAX_MATES) m.delete([...m].sort((x, y) => x[1] - y[1])[0][0]);
    }
    this.onChange();
  }
  mates(token) {
    return [...this.people.get(token)?.mates || []].sort((a, b) => b[1] - a[1]).map(([id]) => ({ id, t: this.ids.get(id) }))
      .filter(x => x.t && this.people.has(x.t)).map(x => { const p = this.people.get(x.t); return { id: x.id, name: p.name, av: p.av, ping: this.reach(x.t), here: this.live(x.t) }; });
  }
  forget(token, id) { // goes both ways: neither can call the other
    const other = this.ids.get(id); this.people.get(token)?.mates.delete(id); if (other) this.people.get(other)?.mates.delete(idOf(token));
    this.onChange();
  }

  // Who should hear that these people are playing, and whose names mean something to them.
  audience(tokens) {
    const out = new Map();
    for (const t of tokens) { const p = this.people.get(t); if (!p || p.tell === false) continue; for (const id of p.mates.keys()) { const to = this.ids.get(id); if (to && !tokens.includes(to)) out.set(to, [...out.get(to) || [], p.name]); } }
    return out;
  }
  // At most one "they're playing" every 20 minutes, and not about a table they were already called to.
  mayTell(to, code) { const p = this.people.get(to), now = this.now(); if (!p || now - (p.heard || 0) < 20 * 60e3 || this.calls.get(code)?.to.has(to)) return false; p.heard = now; this.onChange(); return true; }

  /* ---- calls ---- */
  // Returns the people to notify. Nobody is called twice for the same table within 3 minutes, or more than 6 times an hour by one person.
  call(token, code, ids) {
    const p = this.people.get(token), now = this.now(); if (!p || !Array.isArray(ids)) return [];
    const c = this.calls.get(code) || { code, by: token, at: now, to: new Map() }; c.at = now; this.calls.set(code, c);
    const out = [];
    for (const id of new Set(ids.slice(0, MAX_MATES))) {
      const to = typeof id === 'string' && p.mates.has(id) && this.ids.get(id); if (!to || to === token) continue;
      const was = c.to.get(to); if (was && (was.st === 'in' || now - was.at < 180e3)) continue;
      p.rung = (p.rung || []).filter(r => now - r[1] < 3600e3); if (p.rung.filter(r => r[0] === id).length >= 6) continue;
      p.rung.push([id, now]);
      const e = { st: 'sent', at: now, key: crypto.randomBytes(12).toString('base64url'), by: token }; c.to.set(to, e); out.push({ token: to, key: e.key });
    }
    return out;
  }
  mark(code, token, st) { const e = this.calls.get(code)?.to.get(token); if (!e || e.st === st || e.st === 'in') return false; e.st = st; return true; }
  no(key) { // "not now", from the notification or the banner
    for (const c of this.calls.values()) for (const [t, e] of c.to) if (e.key === key) return this.mark(c.code, t, 'no') ? c : null;
    return null;
  }
  status(code, by) { const c = this.calls.get(code); return c ? [...c.to].filter(([, e]) => e.by === by).map(([t, e]) => ({ name: this.people.get(t)?.name || '', av: this.people.get(t)?.av || 0, st: e.st })) : []; }
  // Open calls waiting for this person. `room` says how many seats a table still has, or null if it is gone.
  waiting(token, room) {
    const out = [];
    for (const [code, c] of this.calls) {
      if (this.now() - c.at > CALL_LIFE) { this.calls.delete(code); continue; }
      const e = c.to.get(token), free = e && (e.st === 'sent' || e.st === 'nopush') ? room(code, token) : 0, p = e && this.people.get(e.by);
      if (free && p) out.push({ code, name: p.name, av: p.av, free, key: e.key });
    }
    return out.sort((a, b) => this.calls.get(b.code).at - this.calls.get(a.code).at);
  }

  /* ---- moving to the Home Screen ---- */
  // On iPhone the Home Screen app starts with empty storage. The page leaves a one-use key in the app's start address,
  // and the app trades it for this player's identity the first time it opens.
  leaveKey(token, key) { if (!/^[\w-]{20,40}$/.test(key || '')) return; for (const [k, m] of this.moves) if (m.t === token || this.now() - m.at > 60 * DAY) this.moves.delete(k); if (this.moves.size < 20000) this.moves.set(key, { t: token, at: this.now() }); }
  takeKey(key) { const m = this.moves.get(key); if (!m) return null; this.moves.delete(key); const p = this.people.get(m.t); return this.now() - m.at < 60 * DAY ? { token: m.t, name: p?.name || '', av: p?.av || 0 } : null; }
}
