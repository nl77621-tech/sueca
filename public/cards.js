// All card art is drawn here, in code: Portuguese faience colours, tile-patterned courts, a tiled back.
// Three decks: classic (azulejo courts, tiled back), modern (big clean pips) and four-colour (modern, one colour per suit).
import { SUITS, RANKS, suitOf, rankOf } from '/shared/engine.js';

let RED = '#C4162A', INK = '#15224F', COB = '#1F45AE', OCH = '#F0AE1C', night = false, four = false, darkUI = false;
const GLZ = '#FFFFFF', SKIN = '#F6D5B4';
export const DECKS = ['classic', 'modern', 'four'];
// deck: how the cards look. look: the rest of the screen (only the avatars here depend on it).
export function setDeck(deck, look = 'night') {
  night = deck !== 'classic'; four = deck === 'four'; darkUI = look === 'night';
  [RED, INK, COB, OCH] = night ? ['#D81E3A', '#151A22', '#2C5FC4', '#F5A524'] : ['#C4162A', '#15224F', '#1F45AE', '#F0AE1C'];
}
const FOUR = ['#151A22', '#D81E3A', '#1C5FD6', '#13824A'];
const SHAPE = [
  'M50 8C58 27 88 41 88 63C88 80 66 84 55 71C56 82 60 89 67 93H33C40 89 44 82 45 71C34 84 12 80 12 63C12 41 42 27 50 8Z',
  'M50 92C40 76 9 58 9 33C9 9 40 5 50 28C60 5 91 9 91 33C91 58 60 76 50 92Z',
  'M50 5C59 23 71 38 87 50C71 62 59 77 50 95C41 77 29 62 13 50C29 38 41 23 50 5Z',
  'M50 7C63 7 73 18 71 31C69 37 66 41 62 45C75 38 92 46 92 62C92 80 67 85 55 70C56 82 60 89 67 93H33C40 89 44 82 45 70C33 85 8 80 8 62C8 46 25 38 38 45C34 41 31 37 29 31C27 18 37 7 50 7Z',
];
export const suitColor = s => (four ? FOUR[s] : s === 1 || s === 2 ? RED : INK);
export const suitPath = s => SHAPE[s];
export const suitSVG = (s, fill) => `<svg class="suit" viewBox="0 0 100 100" aria-hidden="true"><path d="${SHAPE[s]}" fill="${fill || suitColor(s)}"/></svg>`;
const INKS = [...new Set([...FOUR, '#C4162A', '#15224F'])];
const mix = (h, k) => '#' + [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0'); }).join('');
const inkOf = s => `url(#pg${suitColor(s).slice(1)})`;
const pip = (s, x, y, w, flip, fill) => `<path class="pp" d="${SHAPE[s]}" fill="${fill || inkOf(s)}" transform="translate(${x} ${y}) ${flip ? 'rotate(180)' : ''} scale(${w / 100}) translate(-50 -50)"/>`;

const L = 35, R = 69, M = 52, T = 27, B = 113, H = 70;
const PIPS = {
  '2': [[M, T], [M, B, 1]],
  '3': [[M, T], [M, H], [M, B, 1]],
  '4': [[L, T], [R, T], [L, B, 1], [R, B, 1]],
  '5': [[L, T], [R, T], [M, H], [L, B, 1], [R, B, 1]],
  '6': [[L, T], [R, T], [L, H], [R, H], [L, B, 1], [R, B, 1]],
  '7': [[L, T], [R, T], [M, 48.5], [L, H], [R, H], [L, B, 1], [R, B, 1]],
};


// Court figures. Flat shapes first, then light: every figure is lit from the top left.
function bust(kind, s) {
  const red = s === 1 || (s === 2 && !four), A = red ? RED : COB, D = red ? '#6B0A17' : '#0D1A3E';
  const hair = ['#3A2418', '#8A4B1E', '#C98A2B', '#1E1A22'][s], G = 'url(#gold)', ST = 'url(#steel)', LN = `stroke="${D}" stroke-linejoin="round" stroke-linecap="round"`;
  const lit = mix(hair, .42), dim = mix(hair, -.45);
  const robePath = 'M13 71V62C15 52 27 47 40 45H60C73 47 85 52 87 62V71Z';
  const robe = `<path d="${robePath}" fill="url(#cloth${red ? 'R' : 'B'}${s % 2})"/><path d="${robePath}" fill="url(#folds)"/>
    <path d="M24 71C24 63 26 57 30 52M33 71C33 65 34 60 36 56M76 71C76 63 74 57 70 52M67 71C67 65 66 60 64 56" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1.5"/><path d="M25.400 71C25.400 63 27.400 57 31.200 52.500M74.200 70C74.200 63 72.600 57.500 69 53" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width=".7"/>
    <path d="${robePath}" fill="none" ${LN} stroke-width="1.1"/><path d="M14.600 69V62.400C16.400 53.600 27.600 48.600 40.300 46.600" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".8"/>`;
  const face = `<path d="M43 37H57V48C57 53 43 53 43 48Z" fill="#D9A076"/><path d="M43 41.500C46 46 54 46 57 41.500V45C54 49 46 49 43 45Z" fill="#A9683F" fill-opacity=".5"/>
    <path d="M38 24C38 15 62 15 62 24V32C62 40 55 44.500 50 44.500C45 44.500 38 40 38 32Z" fill="url(#skinl)"/><path d="M62 24V32C62 40 55 44.500 50 44.500C56 42 58.500 36 58 24Z" fill="#B06A3E" fill-opacity=".26"/>
    <ellipse cx="42.600" cy="34" rx="2.900" ry="2" fill="#E8674F" fill-opacity=".3"/><ellipse cx="57.400" cy="34" rx="2.900" ry="2" fill="#E8674F" fill-opacity=".3"/>`;
  const eyes = `<g fill="#fff"><path d="M42.300 29.200Q45 26.300 47.700 29.200Q45 31.300 42.300 29.200Z"/><path d="M52.300 29.200Q55 26.300 57.700 29.200Q55 31.300 52.300 29.200Z"/></g><g fill="${['#4B2E1C', '#2F5B36', '#2C5FA8', '#33241A'][s]}"><circle cx="45.100" cy="29" r="1.450"/><circle cx="55.100" cy="29" r="1.450"/></g><g fill="#0B0D14"><circle cx="45.100" cy="29" r=".75"/><circle cx="55.100" cy="29" r=".75"/></g><g fill="#fff"><circle cx="44.600" cy="28.500" r=".4"/><circle cx="54.600" cy="28.500" r=".4"/></g>
    <path d="M42.100 29Q45 25.900 47.900 29M52.100 29Q55 25.900 57.900 29" stroke="#2A170E" stroke-width=".85" fill="none" stroke-linecap="round"/><path d="M41.800 25.300Q45 23.200 47.900 25M52.100 25Q55 23.200 58.200 25.300" stroke="${dim}" stroke-width="1.250" fill="none" stroke-linecap="round"/>
    <path d="M50.600 27.500C50.200 30 49.600 32 48.500 33.400Q50 34.600 51.700 33.500" stroke="#B4714A" stroke-width=".85" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M49.500 26.500V31.500" stroke="#fff" stroke-opacity=".5" stroke-width=".9" stroke-linecap="round"/>`;
  const gem = (x, y, q, c) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${c}" stroke="${D}" stroke-width=".5"/><circle cx="${x - q * .3}" cy="${y - q * .35}" r="${q * .34}" fill="#fff" fill-opacity=".85"/>`;
  if (kind === 'K') return `
    <path d="M36 26C32 38 34 47 39 51H61C66 47 68 38 64 26Z" fill="${hair}"/><path d="M36.500 30C34.500 38 36 45 39.500 49M63.500 30C65.500 38 64 45 60.500 49" stroke="${lit}" stroke-width="1" fill="none"/>${robe}
    <path d="M34.500 47L50 71L65.500 47L58 44.500H42Z" fill="#fff"/><path d="M34.500 47L50 71L65.500 47L58 44.500H42Z" fill="url(#folds)" fill-opacity=".7"/><path d="M34.500 47L50 71L65.500 47" fill="none" ${LN} stroke-width="1"/>
    <g fill="${INK}"><path d="M41.500 48.500l1 2.600h-2ZM58.500 48.500l1 2.600h-2ZM46 53l1 2.600h-2ZM54 53l1 2.600h-2ZM50 58l1 2.600h-2ZM45.500 47.500l.8 2h-1.600ZM54.500 47.500l.8 2h-1.600Z"/></g>
    ${face}${eyes}
    <path d="M37.800 29.500C37 43 43.500 54.500 50 55.500C56.500 54.500 63 43 62.200 29.500C60.500 34.800 56 35.400 50 35.400C44 35.400 39.500 34.800 37.800 29.500Z" fill="${hair}"/>
    <path d="M40 36C41 43 45 50 48 52.500M43.500 37.500C44.500 43 46.500 48 49 51.500M60 36C59 43 55 50 52 52.500M56.500 37.500C55.500 43 53.500 48 51 51.500M50 41.500V53" stroke="${lit}" stroke-opacity=".75" stroke-width=".7" fill="none" stroke-linecap="round"/>
    <path d="M42.500 37.600Q46.500 34.600 50 36.700Q53.500 34.600 57.500 37.600Q53.500 38.400 50 37.700Q46.500 38.400 42.500 37.600Z" fill="${dim}"/><path d="M47 39.300Q50 41.200 53 39.300Q50 38.500 47 39.300Z" fill="#B9473C"/>
    <path d="M35 21.500L32.500 6L41.500 13L50 2.500L58.500 13L67.500 6L65 21.500Z" fill="${A}"/><path d="M35 21.500L32.500 6L41.500 13L50 2.500L58.500 13L67.500 6L65 21.500Z" fill="${G}" fill-opacity=".93" ${LN} stroke-width="1.1"/><path d="M36.500 16L35 9.500L41.500 14.700L50 5L52 7.500" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/>
    <path d="M34.500 17.500C44 15.500 56 15.500 65.500 17.500L65 22.500C56 20.300 44 20.300 35 22.500Z" fill="${G}" ${LN} stroke-width=".9"/>${gem(41.5, 19.2, 1.5, A)}${gem(50, 18.5, 1.9, red ? '#1D6FE0' : RED)}${gem(58.5, 19.2, 1.5, A)}${gem(32.5, 5.6, 1.4, '#fff')}${gem(50, 2.6, 1.6, '#fff')}${gem(67.5, 5.6, 1.4, '#fff')}
    <g transform="translate(79.500 41)"><path d="M0 -36L2.300 -31V15H-2.300V-31Z" fill="${ST}" ${LN} stroke-width=".8"/><path d="M0 -33V14" stroke="#5E6C86" stroke-width=".6"/><path d="M-8 14.500Q0 12.500 8 14.500V18.500Q0 16.500 -8 18.500Z" fill="${G}" ${LN} stroke-width=".8"/><path d="M-1.800 18H1.800V30H-1.800Z" fill="${A}" ${LN} stroke-width=".8"/>${gem(0, 16.2, 1.5, red ? '#1D6FE0' : RED)}</g>`;
  if (kind === 'Q') { const veil = 'M50 6.500C31 6.500 28.500 22 28.500 36C28.500 45 25.500 50 23.500 54H76.500C74.500 50 71.500 45 71.500 36C71.500 22 69 6.500 50 6.500Z'; return `
    <path d="${veil}" fill="${red ? G : A}"/><path d="${veil}" fill="url(#folds)"/><path d="M32 20C30 30 31.500 42 28 52M68 20C70 30 68.500 42 72 52" stroke="#000" stroke-opacity=".22" stroke-width="1.600" fill="none"/><path d="M33.500 18C36 11.500 42 8.800 49 8.500" stroke="#fff" stroke-opacity=".65" stroke-width="1.100" fill="none" stroke-linecap="round"/><path d="${veil}" fill="none" ${LN} stroke-width="1.1"/>
    <path d="M50 11C35.500 11 33.500 24 34.500 42H65.500C66.500 24 64.500 11 50 11Z" fill="${hair}"/><path d="M36.500 26C36 32 36.500 37 36.800 41M63.500 26C64 32 63.500 37 63.200 41" stroke="${lit}" stroke-width="1.100" fill="none"/>${robe}
    <path d="M34.500 48Q50 67 65.500 48L58 44.500H42Z" fill="url(#skinl)"/><path d="M43 46C46 51 54 51 57 46L58 49C54 54 46 54 42 49Z" fill="#A9683F" fill-opacity=".32"/><path d="M34.500 48Q50 67 65.500 48" fill="none" stroke="#fff" stroke-width="2.600"/><path d="M34.500 48Q50 67 65.500 48" fill="none" stroke="${D}" stroke-width=".8" stroke-dasharray="1.200 1.200"/>${face}
    <path d="M37.300 29C37.600 18 45 14.500 50 14.500C55 14.500 62.400 18 62.700 29C59 25.500 54.500 22 50 18.300C45.500 22 41 25.500 37.300 29Z" fill="${hair}"/><path d="M39 25C40.500 20.500 45 17.400 49 16.600M61 25C59.500 20.500 55 17.400 51.500 16.600M41.500 23.800C43 20.800 46 18.800 48.500 18" stroke="${lit}" stroke-width=".8" fill="none" stroke-linecap="round"/>${eyes}
    <path d="M42 28.600L40.800 27.500M58 28.600L59.200 27.500" stroke="#2A170E" stroke-width=".8" stroke-linecap="round"/><path d="M46.400 38.300Q48.500 36.600 50 37.400Q51.500 36.600 53.600 38.300Q50 41.600 46.400 38.300Z" fill="#C9203A"/><path d="M47.500 38.300Q50 39.100 52.500 38.300" stroke="#7E0C1B" stroke-width=".5" fill="none"/><path d="M48.600 39.600Q50 40.300 51.400 39.600" stroke="#fff" stroke-opacity=".6" stroke-width=".5" fill="none"/>
    <path d="M37 14L38.500 6.500L43.500 10L50 3L56.500 10L61.500 6.500L63 14L60.500 17.500Q50 11 39.500 17.500Z" fill="${G}" ${LN} stroke-width=".9"/>${gem(50, 9.8, 1.9, A)}${gem(43, 12.2, 1.1, '#fff')}${gem(57, 12.2, 1.1, '#fff')}${gem(50, 3, 1.2, '#fff')}
    ${gem(37, 38, 2.1, OCH)}${gem(63, 38, 2.1, OCH)}<path d="M41.500 49.500Q50 58.500 58.500 49.500" fill="none" stroke="${G}" stroke-width="1.500"/>
    <g transform="translate(50 60.500) scale(.092) translate(-50 -30)"><path d="${SHAPE[1]}" fill="${G}" stroke="${D}" stroke-width="8"/><path d="M24 26C26 18 34 18 38 24" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/></g>
    <g transform="translate(20 45)"><path d="M0 22C-1 11 0 4 0 -2" stroke="#17633F" stroke-width="1.900" fill="none"/><path d="M0 12C-5 11 -7 7 -7.500 4C-3 4 0 7 0 12Z" fill="#2B9A63" stroke="#0F4A2D" stroke-width=".6"/><g fill="${red ? '#fff' : RED}" ${LN} stroke-width=".6"><circle cx="0" cy="-8.600" r="3.600"/><circle cx="-4.600" cy="-5" r="3.600"/><circle cx="4.600" cy="-5" r="3.600"/><circle cx="-2.900" cy="0" r="3.600"/><circle cx="2.900" cy="0" r="3.600"/></g>${gem(0, -4, 2.3, OCH)}</g>`; }
  const hat = 'M31.500 22C30 8 43 4.500 53 5.500C66 6.700 71 13 68.500 22Z'; return `
    <path d="M35.500 22C33 34 33 43 37 47H63C67 43 67 34 64.500 22Z" fill="${hair}"/><path d="M36.500 27C35.200 35 35.500 41 38 45.500M63.500 27C64.800 35 64.500 41 62 45.500" stroke="${lit}" stroke-width="1.100" fill="none"/>${robe}
    <path d="M39 46L50 59L61 46L57 44.500H43Z" fill="#fff" ${LN} stroke-width=".8"/><path d="M39 46L50 59L61 46" fill="none" stroke="${G}" stroke-width="3"/><path d="M50 58V71" stroke="${G}" stroke-width="3"/>${[61.5, 66.5].map(y => gem(50, y, 1.3, A)).join('')}${face}${eyes}
    <path d="M37.300 28C37.600 20 44 18.500 62.700 21V29C56.500 23 46 22.500 37.300 28Z" fill="${hair}"/><path d="M39.500 25.500C44 22 53 21.600 60.500 24" stroke="${lit}" stroke-width=".9" fill="none"/><path d="M46.400 38.300Q50.600 40.900 54 37.500" stroke="#A8483C" stroke-width="1.400" fill="none" stroke-linecap="round"/>
    <path d="${hat}" fill="${A}"/><path d="${hat}" fill="url(#folds)"/><path d="M36 13C39 9 46 7.400 52 7.600" stroke="#fff" stroke-opacity=".55" stroke-width="1.200" fill="none" stroke-linecap="round"/><path d="${hat}" fill="none" ${LN} stroke-width="1.1"/><path d="M30.500 20C42 17.500 58 17.500 69.500 20V24.500C58 22 42 22 30.500 24.500Z" fill="${G}" ${LN} stroke-width=".9"/>${gem(43, 20.6, 1.1, '#fff')}${gem(57, 20.6, 1.1, '#fff')}
    <path d="M63 19C73 16.500 82 9 81 .5C72 1.500 62.500 8.500 61 18Z" fill="#fff" ${LN} stroke-width=".8"/><path d="M62.500 18C69 13.500 74.500 8.500 78.500 3.500M66 11.500L69.500 11.800M69.500 8L73.300 8.300M65.500 15.600L73 14.500" stroke="${D}" stroke-opacity=".55" stroke-width=".6" fill="none"/>${gem(62.5, 18.2, 2, OCH)}
    <g transform="translate(20 38)"><path d="M0 -24V34" stroke="#5B3517" stroke-width="2.700"/><path d="M-.6 -24V34" stroke="#C98B4B" stroke-width=".7"/><path d="M0 -37L5.500 -25L0 -20L-5.500 -25Z" fill="${ST}" ${LN} stroke-width=".8"/><path d="M0 -36V-21" stroke="#5E6C86" stroke-width=".5"/><path d="M1.200 -18.500C6 -21 10 -16 16 -18.500L12.500 -12.500L16 -6.500C10 -4 6 -9 1.200 -6.500Z" fill="${red ? OCH : RED}" ${LN} stroke-width=".7"/><path d="M2 -16.500C6 -18.500 9 -15 13 -16" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none"/></g>`;
}

function court(kind, s) {
  const c = suitColor(s), half = `<g clip-path="url(#half)">${bust(kind, s)}</g>`;
  return `<rect x="24" y="9" width="68" height="122" rx="3.500" fill="url(#panel)"/><rect x="24" y="9" width="68" height="122" rx="3.500" fill="url(#engrave)" fill-opacity=".55"/><g transform="translate(9.5 11.5) scale(.97 .835)">
    ${half}<g transform="rotate(180 50 70)">${half}</g></g>
    <rect x="24.600" y="68.200" width="66.800" height="3.600" fill="${INK}"/><rect x="24.600" y="69" width="66.800" height="2" fill="url(#gold)"/><rect x="24" y="9" width="68" height="122" rx="3.500" fill="none" stroke="${c}" stroke-width="1.300"/><rect x="25.800" y="10.800" width="64.400" height="118.400" rx="2.200" fill="none" stroke="url(#gold)" stroke-width=".7"/>`;
}

function ace(s) {
  const c = suitColor(s), red = s === 1 || (s === 2 && !four);
  let petals = '';
  for (let i = 0; i < 8; i++) petals += `<path d="M0 -46C6 -40 6 -33 0 -29C-6 -33 -6 -40 0 -46Z" fill="${i % 2 ? OCH : red ? '#E9A9A5' : '#A9BDEB'}" transform="rotate(${i * 45})"/>`;
  return `<g transform="translate(57 74) scale(.95)">${petals}<circle r="27.5" fill="${GLZ}" stroke="${c}" stroke-width="1.4"/><circle r="30.6" fill="none" stroke="${OCH}" stroke-width="1.4"/></g>${pip(s, 57, 74, 38)}`;
}

let letters = 'KQJ';
export const setLetters = l => { letters = l; };
const face = r => r === 'K' ? letters[0] : r === 'Q' ? letters[1] : r === 'J' ? letters[2] : r;
export const corner = c => ({ txt: face(RANKS[rankOf(c)]), col: suitColor(suitOf(c)), x: night ? ('KQJ'.includes(RANKS[rankOf(c)]) ? 12.5 : 15.5) : 12.5, y: night ? 27 : 24, night });
export const cardName = c => face(RANKS[rankOf(c)]) + '♠♥♦♣'[suitOf(c)];

export function cardSVG(c) {
  const s = suitOf(c), r = RANKS[rankOf(c)], col = suitColor(s);
  const art = r === 'A' ? ace(s) : 'KQJ'.includes(r) ? court(r, s) : PIPS[r].map(([x, y, f]) => pip(s, x + 6, y, 23, f)).join('');
  if (night) {
    const big = r === 'A' ? `${pip(s, 55, 80, 78)}<path d="${SHAPE[s]}" fill="url(#engraveW)" fill-opacity=".3" transform="translate(55 80) scale(.78) translate(-50 -50)"/><path d="${SHAPE[s]}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.400" transform="translate(55 80) scale(.68) translate(-50 -50)"/>` : 'KQJ'.includes(r) ? `<g transform="translate(0 3)">${court(r, s)}</g>` : pip(s, 63, 97, 58);
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="9" fill="url(#cardface)"/><rect width="100" height="140" rx="9" fill="url(#linen)"/>${big}<text x="${'KQJ'.includes(r) ? 12.5 : 15.5}" y="27" text-anchor="middle" class="ix nx" fill="${col}">${face(r)}</text>${pip(s, 'KQJ'.includes(r) ? 12.5 : 15.5, 41, 17)}<rect x=".5" y=".5" width="99" height="139" rx="8.6" fill="none" stroke="#AEB6C4" stroke-opacity=".55" stroke-width=".7"/></svg>`;
  }
  const idx = `<text x="12.5" y="24" text-anchor="middle" class="ix" fill="${col}">${face(r)}</text>${pip(s, 12.5, 36, 15.5)}`;
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="8" fill="#fff"/><rect width="100" height="140" rx="8" fill="url(#linen)"/>${art}${idx}<rect x=".5" y=".5" width="99" height="139" rx="7.6" fill="none" stroke="#C3CCE0" stroke-width="1"/></svg>`;
}
export const backSVG = () => night ? `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="9" fill="#F2F3F5"/><rect x="4" y="4" width="92" height="132" rx="6" fill="#141A25"/><rect x="4" y="4" width="92" height="132" rx="6" fill="url(#nback)"/><rect x="4" y="4" width="92" height="132" rx="6" fill="url(#backlight)"/><rect x="7.500" y="7.500" width="85" height="125" rx="4" fill="none" stroke="url(#gold)" stroke-width="1.300"/><rect x="10" y="10" width="80" height="120" rx="2.500" fill="none" stroke="url(#gold)" stroke-width=".5"/><circle cx="50" cy="70" r="20" fill="#10151E" stroke="url(#gold)" stroke-width="1.200"/><g fill="url(#gold)">${[0, 1, 2, 3].map(i => `<path d="${SHAPE[i]}" transform="translate(50 70) rotate(${i * 90}) translate(0 -10.500) scale(.105) translate(-50 -50)"/>`).join('')}</g><circle cx="50" cy="70" r="3.200" fill="url(#amb)"/></svg>` : `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="8" fill="#fff"/><rect x="5" y="5" width="90" height="130" rx="4" fill="url(#tile)"/><rect x="5" y="5" width="90" height="130" rx="4" fill="none" stroke="${COB}" stroke-width="2"/></svg>`;

// One azulejo, used for the card backs, the walls and the avatars.
const TILE = (a, b, g) => `<rect width="30" height="30" fill="${g}"/><g fill="${a}"><path d="M15 2C19 7 19 11 15 15C11 11 11 7 15 2Z"/><path d="M15 28C19 23 19 19 15 15C11 19 11 23 15 28Z"/><path d="M2 15C7 11 11 11 15 15C11 19 7 19 2 15Z"/><path d="M28 15C23 11 19 11 15 15C19 19 23 19 28 15Z"/><path d="M0 0H8A8 8 0 0 1 0 8ZM30 0V8A8 8 0 0 1 22 0ZM0 30V22A8 8 0 0 1 8 30ZM30 30H22A8 8 0 0 1 30 22Z"/></g><g fill="${b}"><circle cx="15" cy="15" r="2.6"/><path d="M0 0H4A4 4 0 0 1 0 4ZM30 0V4A4 4 0 0 1 26 0ZM0 30V26A4 4 0 0 1 4 30ZM30 30H26A4 4 0 0 1 30 26Z"/><path d="M6.5 6.5L10.5 8L8 10.5ZM23.5 6.5L19.5 8L22 10.5ZM6.5 23.5L10.5 22L8 19.5ZM23.5 23.5L19.5 22L22 19.5Z"/></g>`;
export const defs = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <pattern id="tile" width="30" height="30" patternUnits="userSpaceOnUse" x="5" y="10">${TILE(COB, OCH, '#F7FAFF')}</pattern>
  <pattern id="clothB0" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${COB}"/><path d="M5 1L9 5L5 9L1 5Z" fill="${OCH}"/><circle cx="5" cy="5" r="1.5" fill="${INK}"/></pattern>
  <pattern id="clothB1" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${INK}"/><circle cx="4.5" cy="4.5" r="2.6" fill="#8FB0F5"/><circle cx="4.5" cy="4.5" r="1" fill="${OCH}"/></pattern>
  <pattern id="clothR0" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${RED}"/><path d="M0 4.5H9M4.5 0V9" stroke="${OCH}" stroke-width="1.5"/><circle cx="4.5" cy="4.5" r="1.8" fill="#fff"/></pattern>
  <pattern id="clothR1" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${RED}"/><path d="M5 1.4C8 4 8 6 5 8.6C2 6 2 4 5 1.4Z" fill="#fff"/><circle cx="5" cy="5" r="1.2" fill="${COB}"/></pattern>
  <pattern id="nback" width="12" height="12" patternUnits="userSpaceOnUse" x="50" y="70"><path d="M0 0L12 12M12 0L0 12" stroke="#40506C" stroke-width=".7"/><path d="M6 1.500C7.500 4 8 4.500 10.500 6C8 7.500 7.500 8 6 10.500C4.500 8 4 7.500 1.500 6C4 4.500 4.500 4 6 1.500Z" fill="#2B3850" stroke="#5A7096" stroke-width=".35"/><circle cx="6" cy="6" r="1.100" fill="#6AA8FF"/><circle cx="0" cy="0" r=".9" fill="#C98A2B"/><circle cx="12" cy="0" r=".9" fill="#C98A2B"/><circle cx="0" cy="12" r=".9" fill="#C98A2B"/><circle cx="12" cy="12" r=".9" fill="#C98A2B"/></pattern>
  <radialGradient id="backlight" cx=".4" cy=".25" r="1"><stop offset="0" stop-color="#9FC2FF" stop-opacity=".26"/><stop offset=".5" stop-color="#9FC2FF" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3C4"/><stop offset=".28" stop-color="#F6BE45"/><stop offset=".55" stop-color="#C07D12"/><stop offset=".72" stop-color="#FFD978"/><stop offset="1" stop-color="#A3650A"/></linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8794AC"/><stop offset=".35" stop-color="#fff"/><stop offset=".55" stop-color="#C5CFDF"/><stop offset="1" stop-color="#76839B"/></linearGradient>
  <radialGradient id="skinl" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#FFEBD6"/><stop offset=".5" stop-color="#F7CDA4"/><stop offset="1" stop-color="#DB9D70"/></radialGradient>
  <linearGradient id="folds" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset=".22" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".46"/></linearGradient>
  <linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFDF6"/><stop offset="1" stop-color="#EEF1F8"/></linearGradient>
  <pattern id="engrave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M3 .6C3.700 2 4 2.300 5.400 3C4 3.700 3.700 4 3 5.400C2.300 4 2 3.700 .6 3C2 2.300 2.300 2 3 .6Z" fill="none" stroke="#B9C4DC" stroke-width=".3"/></pattern>
  <pattern id="engraveW" width="17" height="17" patternUnits="userSpaceOnUse" x="50" y="50"><g fill="none" stroke="#fff" stroke-width="1.100"><path d="M8.500 1C10.500 5 12 6.500 16 8.500C12 10.500 10.500 12 8.500 16C6.500 12 5 10.500 1 8.500C5 6.500 6.500 5 8.500 1Z"/><circle cx="8.500" cy="8.500" r="1.800"/><circle cx="0" cy="0" r="3"/><circle cx="17" cy="0" r="3"/><circle cx="0" cy="17" r="3"/><circle cx="17" cy="17" r="3"/></g></pattern>
  <pattern id="linen" width="1.600" height="1.600" patternUnits="userSpaceOnUse"><path d="M0 .4H1.600" stroke="#5B6785" stroke-opacity=".02" stroke-width=".4"/><path d="M.4 0V1.600" stroke="#5B6785" stroke-opacity=".016" stroke-width=".4"/></pattern>
  ${INKS.map(h => `<linearGradient id="pg${h.slice(1)}" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${mix(h, .24)}"/><stop offset=".45" stop-color="${h}"/><stop offset="1" stop-color="${mix(h, -.3)}"/></linearGradient>`).join('')}
  <radialGradient id="skin" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#FFE2AE"/><stop offset="1" stop-color="#EBA94B"/></radialGradient>
  <linearGradient id="cardface" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E9EBEF"/></linearGradient>
  <linearGradient id="cyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#CFCABD"/><stop offset="1" stop-color="#7B766B"/></linearGradient>
  <linearGradient id="cylh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#CFCABD"/><stop offset="1" stop-color="#7B766B"/></linearGradient>
  <radialGradient id="amb" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#FFF1CF"/><stop offset=".4" stop-color="#F5A524"/><stop offset="1" stop-color="#8A560C"/></radialGradient>
  <radialGradient id="blu" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#F0F6FF"/><stop offset=".4" stop-color="#6AA8FF"/><stop offset="1" stop-color="#234E8E"/></radialGradient>
  <radialGradient id="ambg"><stop offset=".3" stop-color="#F5A524" stop-opacity=".55"/><stop offset="1" stop-color="#F5A524" stop-opacity="0"/></radialGradient>
  <radialGradient id="blug"><stop offset=".3" stop-color="#6AA8FF" stop-opacity=".55"/><stop offset="1" stop-color="#6AA8FF" stop-opacity="0"/></radialGradient>
  ${DISC.map(([a, b], i) => `<radialGradient id="disc${i}" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}
  <clipPath id="half"><rect x="16.500" y="-3" width="67.500" height="73"/></clipPath></defs></svg>`;

const AV = [[COB, OCH], [RED, OCH], ['#1F7A56', OCH], ['#5F2C6B', '#F2B8C6'], ['#C96A12', COB], ['#0E7C8C', '#F7D774'], [INK, RED], ['#8A2F4F', '#8FD0B5']];
const DISC = [['#7FA8FF', '#2749A8'], ['#FF8A8A', '#A11D33'], ['#6FE0B4', '#0F6B4C'], ['#D59BFF', '#5C2A92'], ['#FFC27A', '#A9560C'], ['#7FE3F0', '#0B6273'], ['#C9D2E0', '#3A4558'], ['#FF9FCB', '#8C1F5A']];
export const avatarSVG = (i, name = '') => { if (darkUI) { return `<svg viewBox="0 0 60 60" aria-hidden="true"><rect width="60" height="60" fill="url(#disc${i % 8})"/><text x="30" y="40" text-anchor="middle" class="mono">${(name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()}</text></svg>`; } const [a, b] = AV[i % 8]; return `<svg viewBox="0 0 30 30" aria-hidden="true">${TILE(a, b, '#F7FAFF')}</svg>`; };
export const tileURL = (a, b, g) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30">${TILE(a, b, g)}</svg>`)}")`;
export { SUITS };
