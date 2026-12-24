// Draws the app icons and the link-preview picture from the same card art. Run the server first.
import { chromium } from 'playwright-core';
const at = process.env.URL || 'http://localhost:3999';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const p = await b.newPage(); await p.goto(at + '/health');
async function shot(name, w, h, html) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<base href="${at}/"><style>@font-face{font-family:Bowlby;src:url(/fonts/bowlby.woff2)}@font-face{font-family:Sora;src:url(/fonts/sora.woff2);font-weight:100 800}*{margin:0;box-sizing:border-box}body{background:#0E1116;width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:Sora;color:#fff}.nx{font:800 27px Sora;letter-spacing:-.04em}.c{position:absolute;filter:drop-shadow(0 ${w * .012}px ${w * .02}px #06144399)}.c svg,.t svg{display:block;width:100%}</style><div id="x"></div>`);
  await p.evaluate(async h => { const m = await import('/cards.js'); window.m = m; m.setDeck('night'); x.innerHTML = m.defs() + h.replace(/\{(\d+)\}/g, (_, c) => m.cardSVG(+c)).replace(/\{b\}/g, m.tileURL('#2450C4', '#17389A', '#17389A').replace(/"/g, "'")); await document.fonts.ready; }, html);
  await p.waitForTimeout(250); await p.screenshot({ path: 'public/icons/' + name });
}
const icon = k => `<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 35%,#3A4558,#10141B 75%)"></div>${[[-17, 18], [15, 17]].map(([r, c], i) => `<div class="c" style="width:${k}%;left:${50 - k / 2 + (i ? 11 : -11)}%;top:${50 - k * .7 + (i ? 3 : 0)}%;transform:rotate(${r}deg)">{${c}}</div>`).join('')}`;
for (const n of [180, 192, 512]) await shot(`icon-${n}.png`, n, n, icon(50));
await shot('maskable-512.png', 512, 512, icon(38));
await shot('share.png', 1200, 630, `<div style="position:absolute;inset:0;background:radial-gradient(circle at 74% 45%,#364155,#10141B 60%)"></div>${[19, 8, 27, 36, 15].map((c, i) => `<div class="c" style="width:185px;left:815px;top:165px;transform-origin:50% 135%;transform:rotate(${(i - 2) * 15}deg)">{${c}}</div>`).join('')}<div style="position:absolute;left:70px;top:190px;font:800 150px/1.1 Sora;letter-spacing:-.055em;background:linear-gradient(#fff 12%,#D9D4C7 52%,#8C877B 92%);-webkit-background-clip:text;color:transparent">Sueca</div><div style="position:absolute;left:78px;top:372px;font:600 34px/1.3 Sora;color:#F5A524;width:500px">There's a seat for you at the table</div>`);
await b.close();
