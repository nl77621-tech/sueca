// The "who's up for a game?" screens: your crew, who to call, and who answered. Drawing only; app.js does the talking.
import { t } from './i18n.js';
import { avatarSVG } from './cards.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const state = p => p.here ? 'cHere' : p.ping ? 'cPing' : 'cNoPing';
export const canCall = p => p.ping || p.here;
export function sheet(crew, pick, { icon, ask, atTable }) {
  const n = crew.filter(p => pick.has(p.id)).length;
  if (!crew.length) return `<h2>${t('cUp')}</h2><p>${t('cEmpty')}</p>${ask}<div class="stack" style="margin-top:18px"><button class="btn main" data-a="${atTable ? 'share' : 'cOpen'}">${t(atTable ? 'share' : 'cOpenLink')}</button><button class="btn" data-a="close">${t('close')}</button></div>`;
  return `<h2>${t('cUp')}</h2><p>${t('cPick')}</p><div class="crew">${crew.map(p => `<div class="mate ${pick.has(p.id) ? 'on' : ''}"><button class="mk" data-a="cPick" data-i="${p.id}" aria-pressed="${pick.has(p.id)}" ${canCall(p) ? '' : 'disabled'}><i class="av">${avatarSVG(p.av, p.name)}</i><span><b>${esc(p.name)}</b><small>${t(state(p))}</small></span>${canCall(p) ? `<i class="tick">${icon('check')}</i>` : ''}</button><button class="mx" data-a="cDrop" data-i="${p.id}" aria-label="${t('cDropL', { n: esc(p.name) })}">${icon('x')}</button></div>`).join('')}</div>${ask}
    <div class="stack" style="margin-top:18px"><button class="btn main" data-a="cCall" ${n ? '' : 'disabled'}>${icon('bell')}${n ? t(n === 1 ? 'cCall1' : 'cCallN', { n: n === 1 ? esc(crew.find(p => pick.has(p.id)).name) : n }) : t('cCall0')}</button>
    <button class="btn" data-a="${atTable ? 'share' : 'cOpen'}">${t(atTable ? 'cLink' : 'cOpenLink')}</button></div>`;
}
export const answers = (to, { icon }) => `<div class="calls"><b>${t('cCalled')}</b>${to.map(p => `<div class="ans ${p.st}"><i class="av">${avatarSVG(p.av, p.name)}</i><span>${esc(p.name)}</span><em>${p.st === 'in' ? icon('check') : ''}${t('cs_' + p.st)}</em></div>`).join('')}</div>`;
export const banner = (c, { icon }) => `<div class="ringing" role="status"><i class="av">${avatarSVG(c.av, c.name)}</i><div><b>${t('cWants', { n: esc(c.name) })}</b><small>${t(c.free === 1 ? 'cSeat1' : 'cSeats', { n: c.free })}</small></div><button class="go" data-a="cSit" data-i="${c.code}">${t('sit')}</button><button class="mx" data-a="cNo" data-i="${c.key}" aria-label="${t('notNow')}">${icon('x')}</button></div>`;
const names = a => a.length < 2 ? esc(a[0]) : `${a.slice(0, -1).map(esc).join(', ')} ${t('andOr2')} ${esc(a.at(-1))}`;
export const live = (l, { icon }) => `<div class="ringing quiet two-row"><i class="av">${icon('eye')}</i><div><b>${t(l.names.length > 1 ? 'cPlayN' : 'cPlay1', { n: names(l.names) })}</b><small>${l.free ? t(l.free === 1 ? 'cSeat1' : 'cSeats', { n: l.free }) : t('cFull')}</small></div><button class="mx" data-a="cLiveNo" data-i="${l.code}" aria-label="${t('close')}">${icon('x')}</button><p>${l.watch ? `<button class="go ${l.free ? 'alt' : ''}" data-a="cWatch" data-i="${l.code}">${t('tWatch')}</button>` : ''}${l.free ? `<button class="go" data-a="cSit" data-i="${l.code}">${t('sit')}</button>` : ''}</p></div>`;
export const gallery = S => `${S.seats.some(p => p.bot) ? `<button class="btn main" data-a="gSit">${t('sit')}</button>` : ''}<button class="btn" data-a="tStopLook">${t('gStop')}</button>`;
export const offer = (how, { icon }) => `<div class="ringing quiet"><i class="av">${icon('bell')}</i><div><b>${t('cAsk')}</b><small>${t(how ? 'cAskIOS' : 'cAskS')}</small></div><button class="go" data-a="${how ? 'cHow' : 'cOn'}">${t(how ? 'cHowB' : 'pingYes')}</button><button class="mx" data-a="cOffLater" aria-label="${t('notNow')}">${icon('x')}</button></div>`;
