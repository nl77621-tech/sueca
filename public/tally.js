// The score sheet: three strokes across a centre line per match. Our circles go on the top
// tips, theirs on the bottom, filled left to right. The fourth game rings the row, an x closes it.
const rnd = seed => { let a = seed * 9301 + 49297; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280 - .5; }; };
const loop = (cx, cy, rx, ry, r, turns = 1.12) => {
  const n = 22, a0 = -2 + r(); let d = '';
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 * turns, k = 1 + (i / n - .5) * .13;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rx * k + r() * .5).toFixed(1)} ${(cy + Math.sin(a) * ry * k + r() * .5).toFixed(1)}`;
  }
  return d;
};
const W = 80, GAP = 28;
/* draw: { from:[a,b] } animates everything the last hand added to the last match */
export function tallySVG(tally, you, o = {}) { return document.body.dataset.look === 'night' ? beads(tally, you, o) : pen(tally, you, o); }
// Night look: chalk rods, amber beads for us, blue beads for them.
function beads(tally, you, { show = 2, names = null, draw = null } = {}) {
  const list = tally.slice(Math.max(0, tally.length - show)), me = you & 1, x0 = names ? 62 : 8;
  let out = '', delay = draw ? .5 : 0;
  list.forEach((m, k) => {
    const x = x0 + k * (W + GAP), end = k === list.length - 1;
    for (let i = 0; i < 3; i++) out += `<rect x="${x + 13.5 + i * 24}" y="15" width="5" height="70" rx="2.5" fill="url(#cyl)"/>`;
    out += `<rect x="${x}" y="47.8" width="${W}" height="4.4" rx="2.2" fill="url(#cylh)"/>`;
    for (const row of [0, 1]) {
      const team = row ? 1 - me : me, n = m.pts[team], y = row ? 85 : 15, c = row ? 'blu' : 'amb', line = row ? '#6AA8FF' : '#F5A524';
      const old = draw && end ? draw.from[team] : 9;
      for (let i = 0; i < 3; i++) {
        const cx = x + 16 + i * 24, on = i < n, fresh = on && i >= old;
        if (!on) { out += `<circle cx="${cx}" cy="${y}" r="3.4" fill="#4A5465"/>`; continue; }
        out += `<g${fresh ? ` class="bead" style="--d:${delay.toFixed(2)}s"` : ''}><circle cx="${cx}" cy="${y}" r="16" fill="url(#${c}g)"/><circle cx="${cx}" cy="${y}" r="9" fill="url(#${c})"/></g>`; if (fresh) delay += .42;
      }
      if (n >= 4) {
        const a = draw && end, st = a ? ` class="ring" style="--d:${delay.toFixed(2)}s"` : ''; if (a) delay += .5;
        out += `<rect${st} pathLength="1" x="${x + .5}" y="${y - 14.5}" width="79" height="29" rx="14.5" fill="none" stroke="${line}" stroke-width="2.6"/>`;
        const cx = x + W + GAP / 2; out += `<g${a ? ` class="bead" style="--d:${delay.toFixed(2)}s"` : ''} stroke="#E8E4DA" stroke-width="4" stroke-linecap="round"><path d="M${cx - 6} 44L${cx + 6} 56M${cx + 6} 44L${cx - 6} 56"/></g>`;
      }
    }
  });
  if (names) out += `<text class="tn" x="0" y="20" fill="#F5A524">${names[0].toUpperCase()}</text><text class="tn" x="0" y="90" fill="#6AA8FF">${names[1].toUpperCase()}</text>`;
  const w = x0 + list.length * (W + GAP) - (names ? 4 : 18);
  return { svg: `<svg viewBox="0 -4 ${w} 108" role="img" aria-label="${names ? names.join(', ') : 'Score'}">${out}</svg>`, time: delay };
}
function pen(tally, you, { show = 2, names = null, draw = null } = {}) {
  const base = Math.max(0, tally.length - show), list = tally.slice(base), me = you & 1;
  const x0 = names ? 50 : 6; let out = '', delay = draw ? .55 : 0;
  const ink = (d, w, anim) => { const s = `<path class="ink${anim ? ' draw' : ''}" pathLength="1" d="${d}"${w ? ` style="stroke-width:${w}${anim ? `;--d:${delay.toFixed(2)}s` : ''}"` : anim ? ` style="--d:${delay.toFixed(2)}s"` : ''}/>`; if (anim) delay += .42; return s; };
  list.forEach((m, k) => {
    const r = rnd(base + k + 3), x = x0 + k * (W + GAP), lastOne = k === list.length - 1;
    out += ink(`M${x} ${50 + r() * 2}Q${x + 40} ${50 + r() * 4} ${x + W} ${50 + r() * 2}`, 2.8);
    for (let i = 0; i < 3; i++) out += ink(`M${x + 16 + i * 24 + r() * 3} ${16 + r() * 3}L${x + 16 + i * 24 + r() * 3} ${84 + r() * 3}`, 2.6);
    for (const row of [0, 1]) {
      const team = row === 0 ? me : 1 - me, n = m.pts[team], y = row ? 85 : 15;
      const old = draw && lastOne ? draw.from[team] : n;
      for (let i = 0; i < Math.min(3, n); i++) out += ink(loop(x + 16 + i * 24, y, 7.5, 7.5, r), 2.8, i >= old);
      if (n >= 4) {
        const a = draw && lastOne;
        out += ink(loop(x + 40, y, 39, 13.5, r, 1.06), 2.6, a);
        const cx = x + W + GAP / 2 - 1;
        out += ink(`M${cx - 6} 42L${cx + 6} 58`, 2.8, a) + ink(`M${cx + 6} 42L${cx - 6} 58`, 2.8, a);
      }
    }
  });
  if (names) out += `<text class="hand-t" x="2" y="26">${names[0]}</text><text class="hand-t" x="2" y="92">${names[1]}</text>`;
  const w = x0 + list.length * (W + GAP) - (names ? 4 : 10);
  return { svg: `<svg viewBox="0 -2 ${w} 104" role="img" aria-label="${names ? names.join(', ') : 'Score'}">${out}</svg>`, time: delay };
}
