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
export const suitSVG = (s, fill) => `<svg class="suit" viewBox="0 0 100 100" aria-hidden="true"><path d="${SHAPE[s]}" fill="${fill || suitColor(s)}"/></svg>`;
const pip = (s, x, y, w, flip, fill) => `<path class="pp" d="${SHAPE[s]}" fill="${fill || suitColor(s)}" transform="translate(${x} ${y}) ${flip ? 'rotate(180)' : ''} scale(${w / 100}) translate(-50 -50)"/>`;

const L = 35, R = 69, M = 52, T = 27, B = 113, H = 70;
const PIPS = {
  '2': [[M, T], [M, B, 1]],
  '3': [[M, T], [M, H], [M, B, 1]],
  '4': [[L, T], [R, T], [L, B, 1], [R, B, 1]],
  '5': [[L, T], [R, T], [M, H], [L, B, 1], [R, B, 1]],
  '6': [[L, T], [R, T], [L, H], [R, H], [L, B, 1], [R, B, 1]],
  '7': [[L, T], [R, T], [M, 48.5], [L, H], [R, H], [L, B, 1], [R, B, 1]],
};

function bust(kind, s) {
  const red = s === 1 || (s === 2 && !four), A = red ? RED : COB, D = red ? '#7E0C1B' : INK;
  const hair = ['#3A2418', '#8A4B1E', '#C98A2B', '#1E1A22'][s];
  const cloth = `url(#cloth${red ? 'R' : 'B'}${s % 2})`;
  const robe = `<path d="M13 70V62C15 52 27 47 40 45H60C73 47 85 52 87 62V70Z" fill="${cloth}" stroke="${D}" stroke-width="1.2"/>`;
  const face = `<path d="M43 37H57V48C57 52 43 52 43 48Z" fill="#E8BF99"/><path d="M38 24C38 16 62 16 62 24V32C62 40 55 44 50 44C45 44 38 40 38 32Z" fill="${SKIN}"/>`;
  const eyes = `<g fill="${INK}"><ellipse cx="45" cy="29" rx="1.5" ry="1.9"/><ellipse cx="55" cy="29" rx="1.5" ry="1.9"/></g><path d="M42.4 25.6Q45 24 47.4 25.4M52.6 25.4Q55 24 57.6 25.6" stroke="${hair}" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M48.7 33Q50 34.4 51.3 33" stroke="#C98F66" stroke-width="1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (kind === 'K') return `
    <path d="M36 26C33 38 35 46 39 50H61C65 46 67 38 64 26Z" fill="${hair}"/>${robe}
    <path d="M36 47L50 70L64 47L58 45H42Z" fill="${GLZ}" stroke="${D}" stroke-width="1"/>
    <g fill="${INK}"><circle cx="42" cy="50" r="1"/><circle cx="58" cy="50" r="1"/><circle cx="46" cy="55" r="1"/><circle cx="54" cy="55" r="1"/><circle cx="50" cy="60" r="1"/></g>
    ${face}${eyes}
    <path d="M38 30C38 44 44 53 50 54C56 53 62 44 62 30C60 35 56 35.5 50 35.5C44 35.5 40 35 38 30Z" fill="${hair}"/><path d="M46.5 39.2H53.5" stroke="${red ? RED : '#A8483C'}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M35 21L33 6L42 13L50 3L58 13L67 6L65 21Z" fill="${OCH}" stroke="${D}" stroke-width="1.2" stroke-linejoin="round"/><path d="M35 17.5H65V22H35Z" fill="${A}" stroke="${D}" stroke-width="1"/><g fill="${GLZ}"><circle cx="42" cy="19.8" r="1.2"/><circle cx="50" cy="19.8" r="1.2"/><circle cx="58" cy="19.8" r="1.2"/></g>
    <g transform="translate(79 41)"><path d="M-1.6 -31H1.6L1.6 16H-1.6Z" fill="#DDE5F2" stroke="${D}" stroke-width=".9"/><path d="M-7 15H7V19H-7Z" fill="${OCH}" stroke="${D}" stroke-width=".9"/><path d="M-1.6 19H1.6V29H-1.6Z" fill="${D}"/></g>`;
  if (kind === 'Q') return `
    <path d="M50 7C32 7 29 22 29 36C29 45 26 50 24 54H76C74 50 71 45 71 36C71 22 68 7 50 7Z" fill="${red ? OCH : A}" stroke="${D}" stroke-width="1.2"/>
    <path d="M50 11C36 11 34 24 35 40H65C66 24 64 11 50 11Z" fill="${hair}"/>${robe}
    <path d="M35 48Q50 66 65 48L58 45H42Z" fill="${SKIN}" stroke="${D}" stroke-width="1"/>${face}
    <path d="M37.6 28C38 18 45 15 50 15C55 15 62 18 62.4 28C58 25 54 21 50 18.5C46 21 42 25 37.6 28Z" fill="${hair}"/>${eyes}
    <path d="M46.6 38Q50 41 53.4 38Q50 36.4 46.6 38Z" fill="${RED}"/>
    <path d="M38 13Q50 6 62 13L60 17Q50 11 40 17Z" fill="${OCH}" stroke="${D}" stroke-width=".9"/><circle cx="50" cy="11.2" r="1.7" fill="${A}"/>
    <g fill="${OCH}" stroke="${D}" stroke-width=".6"><circle cx="37" cy="37" r="2.1"/><circle cx="63" cy="37" r="2.1"/></g>
    <path d="M41 50Q50 60 59 50" fill="none" stroke="${OCH}" stroke-width="1.5"/>
    <g transform="translate(50 60) scale(.085) translate(-50 -30)"><path d="${SHAPE[1]}" fill="${OCH}" stroke="${D}" stroke-width="9"/></g>
    <g transform="translate(20 46)"><path d="M0 20C-1 10 0 4 0 -2" stroke="#1F7A56" stroke-width="1.7" fill="none"/><g fill="${red ? GLZ : RED}" stroke="${D}" stroke-width=".7"><circle cx="0" cy="-8" r="3.2"/><circle cx="-4" cy="-4" r="3.2"/><circle cx="4" cy="-4" r="3.2"/><circle cx="-2.4" cy="0" r="3.2"/><circle cx="2.4" cy="0" r="3.2"/></g><circle cx="0" cy="-3.6" r="2" fill="${OCH}"/></g>`;
  return `
    <path d="M36 22C34 34 34 42 37 46H63C66 42 66 34 64 22Z" fill="${hair}"/>${robe}
    <path d="M40 46L50 58L60 46" fill="none" stroke="${OCH}" stroke-width="3"/><path d="M50 58V70" stroke="${OCH}" stroke-width="3"/>${face}${eyes}
    <path d="M37.6 27C38 20 44 19 62.4 21V27C56 22.5 46 22 37.6 27Z" fill="${hair}"/><path d="M46.6 38.4Q50.6 40.4 53.6 37.6" stroke="#A8483C" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M32 22C31 9 43 6 53 7C65 8 70 14 68 22Z" fill="${A}" stroke="${D}" stroke-width="1.2"/><path d="M31 20.5H69V24.5H31Z" fill="${OCH}" stroke="${D}" stroke-width="1"/>
    <path d="M64 19C73 16 81 9 80 2C72 3 63 9 62 18Z" fill="${GLZ}" stroke="${D}" stroke-width="1"/><path d="M63.5 18C69 14 74 9 78 4.5" stroke="${D}" stroke-width=".7" fill="none"/>
    <g transform="translate(20 38)"><path d="M0 -26V32" stroke="${D}" stroke-width="2.4"/><path d="M0 -36L5 -24L0 -20L-5 -24Z" fill="#DDE5F2" stroke="${D}" stroke-width=".9"/><path d="M1 -18H15L11 -12L15 -6H1Z" fill="${red ? OCH : RED}" stroke="${D}" stroke-width=".8"/></g>`;
}

function court(kind, s) {
  const c = suitColor(s), half = `<g clip-path="url(#half)">${bust(kind, s)}</g>`;
  return `<rect x="24" y="9" width="68" height="122" rx="3" fill="#F3F6FC"/><g transform="translate(9.5 11.5) scale(.97 .835)">
    ${half}<g transform="rotate(180 50 70)">${half}</g></g>
    <path d="M24 70H92" stroke="${OCH}" stroke-width="2"/><rect x="24" y="9" width="68" height="122" rx="3" fill="none" stroke="${c}" stroke-width="1.3"/>`;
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
export const cardName = c => face(RANKS[rankOf(c)]) + '♠♥♦♣'[suitOf(c)];

export function cardSVG(c) {
  const s = suitOf(c), r = RANKS[rankOf(c)], col = suitColor(s);
  const art = r === 'A' ? ace(s) : 'KQJ'.includes(r) ? court(r, s) : PIPS[r].map(([x, y, f]) => pip(s, x + 6, y, 23, f)).join('');
  if (night) {
    const big = r === 'A' ? pip(s, 55, 80, 74) : 'KQJ'.includes(r) ? `<g transform="translate(0 3)">${court(r, s)}</g>` : pip(s, 63, 97, 58);
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="9" fill="url(#cardface)"/>${big}<text x="${'KQJ'.includes(r) ? 12.5 : 15.5}" y="27" text-anchor="middle" class="ix nx" fill="${col}">${face(r)}</text>${pip(s, 'KQJ'.includes(r) ? 12.5 : 15.5, 41, 17)}<rect x=".5" y=".5" width="99" height="139" rx="8.6" fill="none" stroke="#fff" stroke-opacity=".9"/></svg>`;
  }
  const idx = `<text x="12.5" y="24" text-anchor="middle" class="ix" fill="${col}">${face(r)}</text>${pip(s, 12.5, 36, 15.5)}`;
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="8" fill="#fff"/>${art}${idx}<rect x=".5" y=".5" width="99" height="139" rx="7.6" fill="none" stroke="#C3CCE0" stroke-width="1"/></svg>`;
}
export const backSVG = () => night ? `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="9" fill="#F2F3F5"/><rect x="4" y="4" width="92" height="132" rx="6" fill="url(#nback)"/><rect x="8.5" y="8.5" width="83" height="123" rx="3.5" fill="none" stroke="#F5A524" stroke-width="1"/><circle cx="50" cy="70" r="14" fill="#151A22" stroke="#F5A524"/><circle cx="50" cy="70" r="8.5" fill="url(#amb)"/></svg>` : `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="8" fill="#fff"/><rect x="5" y="5" width="90" height="130" rx="4" fill="url(#tile)"/><rect x="5" y="5" width="90" height="130" rx="4" fill="none" stroke="${COB}" stroke-width="2"/></svg>`;

// One azulejo, used for the card backs, the walls and the avatars.
const TILE = (a, b, g) => `<rect width="30" height="30" fill="${g}"/><g fill="${a}"><path d="M15 2C19 7 19 11 15 15C11 11 11 7 15 2Z"/><path d="M15 28C19 23 19 19 15 15C11 19 11 23 15 28Z"/><path d="M2 15C7 11 11 11 15 15C11 19 7 19 2 15Z"/><path d="M28 15C23 11 19 11 15 15C19 19 23 19 28 15Z"/><path d="M0 0H8A8 8 0 0 1 0 8ZM30 0V8A8 8 0 0 1 22 0ZM0 30V22A8 8 0 0 1 8 30ZM30 30H22A8 8 0 0 1 30 22Z"/></g><g fill="${b}"><circle cx="15" cy="15" r="2.6"/><path d="M0 0H4A4 4 0 0 1 0 4ZM30 0V4A4 4 0 0 1 26 0ZM0 30V26A4 4 0 0 1 4 30ZM30 30H26A4 4 0 0 1 30 26Z"/><path d="M6.5 6.5L10.5 8L8 10.5ZM23.5 6.5L19.5 8L22 10.5ZM6.5 23.5L10.5 22L8 19.5ZM23.5 23.5L19.5 22L22 19.5Z"/></g>`;
export const defs = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <pattern id="tile" width="30" height="30" patternUnits="userSpaceOnUse" x="5" y="10">${TILE(COB, OCH, '#F7FAFF')}</pattern>
  <pattern id="clothB0" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${COB}"/><path d="M5 1L9 5L5 9L1 5Z" fill="${OCH}"/><circle cx="5" cy="5" r="1.5" fill="${INK}"/></pattern>
  <pattern id="clothB1" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${INK}"/><circle cx="4.5" cy="4.5" r="2.6" fill="#8FB0F5"/><circle cx="4.5" cy="4.5" r="1" fill="${OCH}"/></pattern>
  <pattern id="clothR0" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${RED}"/><path d="M0 4.5H9M4.5 0V9" stroke="${OCH}" stroke-width="1.5"/><circle cx="4.5" cy="4.5" r="1.8" fill="#fff"/></pattern>
  <pattern id="clothR1" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${RED}"/><path d="M5 1.4C8 4 8 6 5 8.6C2 6 2 4 5 1.4Z" fill="#fff"/><circle cx="5" cy="5" r="1.2" fill="${COB}"/></pattern>
  <pattern id="nback" width="12" height="12" patternUnits="userSpaceOnUse" x="50" y="70"><rect width="12" height="12" fill="#1B2230"/><path d="M0 0L12 12M12 0L0 12" stroke="#39465C" stroke-width="1"/><circle cx="6" cy="6" r="1.3" fill="#6AA8FF"/></pattern>
  <radialGradient id="skin" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#FFE2AE"/><stop offset="1" stop-color="#EBA94B"/></radialGradient>
  <linearGradient id="cardface" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E9EBEF"/></linearGradient>
  <linearGradient id="cyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#CFCABD"/><stop offset="1" stop-color="#7B766B"/></linearGradient>
  <linearGradient id="cylh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#CFCABD"/><stop offset="1" stop-color="#7B766B"/></linearGradient>
  <radialGradient id="amb" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#FFF1CF"/><stop offset=".4" stop-color="#F5A524"/><stop offset="1" stop-color="#8A560C"/></radialGradient>
  <radialGradient id="blu" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#F0F6FF"/><stop offset=".4" stop-color="#6AA8FF"/><stop offset="1" stop-color="#234E8E"/></radialGradient>
  <radialGradient id="ambg"><stop offset=".3" stop-color="#F5A524" stop-opacity=".55"/><stop offset="1" stop-color="#F5A524" stop-opacity="0"/></radialGradient>
  <radialGradient id="blug"><stop offset=".3" stop-color="#6AA8FF" stop-opacity=".55"/><stop offset="1" stop-color="#6AA8FF" stop-opacity="0"/></radialGradient>
  ${DISC.map(([a, b], i) => `<radialGradient id="disc${i}" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}
  <clipPath id="half"><rect x="14" y="-3" width="72" height="73"/></clipPath></defs></svg>`;

const AV = [[COB, OCH], [RED, OCH], ['#1F7A56', OCH], ['#5F2C6B', '#F2B8C6'], ['#C96A12', COB], ['#0E7C8C', '#F7D774'], [INK, RED], ['#8A2F4F', '#8FD0B5']];
const DISC = [['#7FA8FF', '#2749A8'], ['#FF8A8A', '#A11D33'], ['#6FE0B4', '#0F6B4C'], ['#D59BFF', '#5C2A92'], ['#FFC27A', '#A9560C'], ['#7FE3F0', '#0B6273'], ['#C9D2E0', '#3A4558'], ['#FF9FCB', '#8C1F5A']];
export const avatarSVG = (i, name = '') => { if (darkUI) { return `<svg viewBox="0 0 60 60" aria-hidden="true"><rect width="60" height="60" fill="url(#disc${i % 8})"/><text x="30" y="40" text-anchor="middle" class="mono">${(name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()}</text></svg>`; } const [a, b] = AV[i % 8]; return `<svg viewBox="0 0 30 30" aria-hidden="true">${TILE(a, b, '#F7FAFF')}</svg>`; };
export const tileURL = (a, b, g) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30">${TILE(a, b, g)}</svg>`)}")`;
export { SUITS };
