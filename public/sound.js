let ctx, out, on = true, noise;
export const audio = () => ctx;
export const setSound = v => { on = v; };
export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* no audio on this device */ }
}
function hiss(t, dur, f, q, g, type = 'bandpass') {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), v = ctx.createGain();
  s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(b).connect(v).connect(out); s.start(t, Math.random() * .7, dur + .02);
}
function tone(t, f, dur, g, type = 'triangle', to) {
  const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(v).connect(out); o.start(t); o.stop(t + dur + .03);
}
// A Portuguese-guitar style pluck: two slightly detuned strings per note.
const pluck = (t, f, g = .14) => { tone(t, f, .9, g, 'triangle'); tone(t + .006, f * 1.004, .9, g * .7, 'triangle'); tone(t, f * 2, .35, g * .35, 'sine'); };
const N = { D: 293.66, A: 440, B: 493.88, d: 587.33, e: 659.25, f: 739.99, a: 880, b: 987.77, dd: 1174.66 };
const FX = {
  card: t => { hiss(t, .07, 2300, .8, .5); tone(t, 170, .07, .3, 'sine', 80); },
  cut: t => { hiss(t, .12, 1500, .6, .9); tone(t, 150, .16, .7, 'sine', 48); hiss(t + .02, .25, 400, .7, .4); },
  lift: t => hiss(t, .03, 4200, 1.2, .12),
  deal: t => { for (let i = 0; i < 14; i++) hiss(t + i * .11, .05, 2600 + Math.random() * 900, .9, .26); },
  sweep: t => { hiss(t, .22, 1200, .7, .22); },
  turn: t => { pluck(t, N.a, .1); pluck(t + .09, N.dd, .09); },
  good: t => [N.d, N.f, N.a, N.dd].forEach((f, i) => pluck(t + i * .11, f)),
  bad: t => [N.b, N.a, N.f, N.d].forEach((f, i) => pluck(t + i * .16, f / 2, .12)),
  big: t => { [N.D, N.A, N.d, N.f, N.a, N.dd, N.b, N.dd, N.a, N.dd].forEach((f, i) => pluck(t + i * .12, f, .17)); [N.d, N.f, N.a, N.dd].forEach(f => pluck(t + 1.3, f, .16)); },
  pen: t => hiss(t, .32, 5200, 2.5, .1),
  tap1: t => { tone(t, 210, .07, .5, 'sine', 120); hiss(t, .03, 1800, .8, .3); },
  tap2: t => { for (const d of [0, .16]) { tone(t + d, 210, .07, .5, 'sine', 120); hiss(t + d, .03, 1800, .8, .3); } },
  knock2: t => { for (const d of [0, .2]) { tone(t + d, 135, .12, .8, 'sine', 70); hiss(t + d, .05, 700, .7, .6); } },
  sign: t => tone(t, 520, .08, .07, 'sine', 700),
  say: t => tone(t, 620, .09, .1, 'sine', 880),
};
export function play(k) { if (!on || !ctx || ctx.state !== 'running') return; try { FX[k](ctx.currentTime + .005); } catch { /* ignore */ } }
export function buzz(p) { try { if (on) navigator.vibrate?.(p); } catch { /* ignore */ } }
