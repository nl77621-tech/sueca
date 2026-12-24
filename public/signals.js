// The traditional table signals, drawn as little moving faces and hands.
const INK = '#2A1A06', SK = 'url(#skin)', LN = `stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
const eye = (x, y = 21) => `<circle cx="${x}" cy="${y}" r="2.1" fill="${INK}"/>`;
const white = (x, dx, dy, cls) => `<ellipse cx="${x}" cy="21" rx="4.2" ry="4.6" fill="#fff" ${LN} stroke-width="1.2"/><g class="${cls}"><circle cx="${x + dx}" cy="${21 + dy}" r="2.1" fill="${INK}"/></g>`;
const smile = `<path d="M18 31Q24 35 30 31" fill="none" ${LN}/>`;
const face = inner => `<circle cx="24" cy="24" r="17.5" fill="${SK}" ${LN}/>${inner}`;
const table = `<path d="M5 41H43" stroke="#E8E4DA" stroke-width="3" stroke-linecap="round"/>`;
const arm = `<path d="M28 1H43V14H28Z" fill="#2C5FC4" ${LN}/>`;
const finger = (x, y, w = 6, h = 15) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${SK}" ${LN}/>`;
const fist = `<rect x="13" y="6" width="24" height="17" rx="6.5" fill="${SK}" ${LN}/>`;
const thumb = `<path d="M20 15H28" fill="none" ${LN}/>`;
const poke = (x, y, r) => `<g class="g-poke"><g transform="translate(${x} ${y}) rotate(${r})"><rect x="-3" y="-1" width="6" height="14" rx="3" fill="${SK}" ${LN}/><rect x="-7" y="10" width="14" height="11" rx="4.5" fill="${SK}" ${LN}/></g></g>`;

const ART = [
  face(eye(18) + eye(30) + `<g class="g-mouth"><ellipse cx="24" cy="32" rx="4.5" ry="3" fill="#C4162A" ${LN}/></g>`),
  face(`<g class="g-wink"><circle cx="18" cy="21" r="2.1" fill="${INK}"/></g><path class="g-lid" d="M14.5 22Q18 19 21.5 22" fill="none" ${LN}/>` + eye(30) + smile),
  face(white(17.5, 0, -2.4, 'g-up') + white(30.5, 0, -2.4, 'g-up') + `<path d="M20 33H28" ${LN}/>`),
  face(white(17.5, 2.2, 0, 'g-side') + white(30.5, 2.2, 0, 'g-side') + `<path d="M20 33H28" ${LN}/>`),
  table + `<g class="g-tap">${arm}${finger(13.5, 18, 7, 21)}${finger(22, 18, 7, 21)}${fist}${thumb}</g>`,
  table + `<g class="g-tap">${arm}${finger(15, 18, 7, 21)}${fist}${thumb}</g>`,
  face(eye(18) + eye(30) + smile) + poke(24, 38, -28),
  face(eye(18) + eye(30) + smile) + poke(39, 24, -72),
  `<path d="M7 46V38C8 31 15 29 24 29S40 31 41 38V46Z" fill="#2C5FC4" ${LN}/><circle cx="24" cy="16" r="11" fill="${SK}" ${LN}/><circle cx="20" cy="15" r="1.6" fill="${INK}"/><circle cx="28" cy="15" r="1.6" fill="${INK}"/><path d="M20.5 20Q24 22.5 27.5 20" fill="none" ${LN}/><g class="g-poke"><rect x="19" y="33" width="17" height="9" rx="4.5" fill="${SK}" ${LN}/><path d="M23 33.500V37M27 33.500V37" fill="none" ${LN}/></g>`,
  table + `<path class="g-hit" d="M8 34L4 31M40 34L44 31M6 37H3M42 37H45" stroke="#F5A524" stroke-width="2.4" stroke-linecap="round"/><g class="g-knock"><path d="M26 4H42V24H26Z" fill="#2C5FC4" ${LN}/><rect x="12" y="18" width="24" height="20" rx="7" fill="${SK}" ${LN}/><path d="M18 31V37M24 31V37M30 31V37" fill="none" ${LN}/></g>`,
  table + `<path d="M8 46H36M36 46L32 43.500M36 46L32 48" fill="none" stroke="#F5A524" stroke-width="2.2" stroke-linecap="round"/><g class="g-slide">${arm}${finger(15, 18, 7, 21)}${fist}${thumb}</g>`,
  `<path d="M6 45H42" stroke="#E8E4DA" stroke-width="3" stroke-linecap="round"/><g class="g-low"><g fill="#fff" ${LN}><rect x="13" y="10" width="14" height="21" rx="2.5" transform="rotate(-16 20 30)"/><rect x="17" y="8" width="14" height="21" rx="2.5"/><rect x="21" y="10" width="14" height="21" rx="2.5" transform="rotate(16 28 30)"/></g><rect x="14" y="25" width="20" height="12" rx="5.5" fill="${SK}" ${LN}/></g>`,
];
export const gesture = (g, live) => `<svg class="gest${live ? ' live' : ''}" viewBox="0 0 48 50" aria-hidden="true">${ART[g]}</svg>`;
// order they appear in the tray: what suit, then what card
export const TRAY = [0, 1, 2, 3, 9, 10, 4, 5, 6, 7, 8, 11];
