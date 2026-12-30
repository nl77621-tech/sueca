// Paints every card once, at this screen's full resolution, and hands out copies.
// Moving a finished picture is cheap for the phone, and it stays sharp however small the card started out.
import { cardSVG, backSVG, defs, corner } from './cards.js';

export const PAD = 3; // clear edge around the card, in card units, so tilted edges come out smooth
const VW = 100 + PAD * 2, VH = 143 + PAD * 2, done = new Map();
let key = '', px = 0, job = 0, ready = () => {};
export const onReady = f => { ready = f; };
const inner = s => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

export async function bake(k, cssW) {
  const want = Math.min(460, Math.round(cssW * 1.1 * Math.min(3, devicePixelRatio || 1)));
  if (k === key && Math.abs(want - px) < px * .08) return;
  const mine = ++job; key = k; px = want; done.forEach(p => URL.revokeObjectURL(p.src)); done.clear();
  try { await Promise.all([document.fonts.load('800 27px Sora'), document.fonts.load('23px Bowlby')]); } catch { /* the text falls back */ }
  const D = inner(defs());
  const list = ['b', ...Array.from({ length: 40 }, (_, i) => i)], arts = new Map(list.map(c => [c, [c === 'b' ? backSVG() : cardSVG(c), c === 'b' ? null : corner(c)]]));
  for (const [c, [svg, tx]] of arts) {
    const img = new Image(), w = Math.round(px * VW / 100), h = Math.round(px * VH / 100), u = px / 100;
    const body = inner(svg).replace(/<text[^>]*>[^<]*<\/text>/, '');
    // the card's edge, seen from just below: this is what gives it thickness
    const edge = '<rect y="3" width="100" height="140" rx="9" fill="#7E8796"/><rect y="1.700" width="100" height="140" rx="9" fill="#C3C9D3"/>';
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-PAD} ${-PAD} ${VW} ${VH}">${D}${edge}${body}</svg>`);
    try { await img.decode(); } catch { continue; }
    if (mine !== job) return;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    if (tx) { g.setTransform(u, 0, 0, u, PAD * u, PAD * u); g.font = tx.night ? '800 27px Sora,sans-serif' : '23px Bowlby,Impact,sans-serif'; if ('letterSpacing' in g && tx.night) g.letterSpacing = '-1.08px'; g.textAlign = 'center'; g.fillStyle = tx.col; g.fillText(tx.txt, tx.x, tx.y); }
    const pic = new Image(); pic.decoding = 'sync'; pic.alt = ''; pic.draggable = false;
    const blob = await new Promise(f => cv.toBlob(f)); if (mine !== job) return; if (!blob) continue;
    pic.src = URL.createObjectURL(blob); try { await pic.decode(); } catch { continue; } if (mine !== job) return;
    done.set(c, pic);
    if (done.size % 3 === 0) await new Promise(f => setTimeout(f)); // let the game breathe between cards
  }
  if (mine === job) ready();
}
// A copy of the finished picture, or null while it is still being painted.
export const picture = c => done.get(c)?.cloneNode() || null;
// The picture itself, for the 3D scene to copy from. (Safari doesn't count a fresh copy of an image as loaded.)
export const painted = c => done.get(c);
