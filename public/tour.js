// Everything a tournament shows: sign-up, the bracket, the standings, the champions. Only draws; app.js handles the taps.
import { t } from './i18n.js';
import { avatarSVG } from './cards.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cup = '<svg class="cup" viewBox="0 0 64 64" aria-hidden="true"><path d="M17 12H6c0 12 5 18 13 19M47 12h11c0 12-5 18-13 19" fill="none" stroke="url(#amb)" stroke-width="4" stroke-linecap="round"/><path d="M15 7h34v13c0 13-7 20-17 20S15 33 15 20Z" fill="url(#amb)"/><path d="M28 39h8v8h-8z" fill="#B87714"/><path d="M19 47h26v8H19z" fill="url(#amb)"/><path d="M22 12c0 9 1 15 5 20" stroke="#FFF1CF" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/></svg>';
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';

const who = (T, q) => typeof q === 'number' ? T.people.find(p => p.id === q) || { name: '?', av: 0, on: false } : { name: q.bot, av: q.av, on: true, bot: true };
const team = (T, id) => T.teams.find(x => x.id === id);
export const teamName = (T, id) => { const x = team(T, id); return x ? x.m.map(q => who(T, q).name).join(' & ') : t('tTbd'); };
const mine = T => T.teams.find(x => x.m.includes(T.you));
export const title = T => T.name || t('tDefault', { n: T.hostName });
export const roundName = l => l.format === 'ko' ? (l.left === 0 ? t('tFinal') : l.left === 1 ? t('tSemi') : l.left === 2 ? t('tQuarter') : t('tRound', { n: l.r + 1 })) : t('tRound', { n: l.r + 1 });
const discs = (T, id) => `<span class="discs">${team(T, id).m.map(q => { const p = who(T, q); return `<i class="${p.on ? '' : 'off'}">${avatarSVG(p.av, p.name)}</i>`; }).join('')}</span>`;

/* ---------- sign-up ---------- */
export function signup(T, pick, ui) {
  const { icon, seg, optRow } = ui, o = T.opts, dis = !T.host, me = T.people.find(p => p.id === T.you);
  const inTeam = new Set(T.teams.flatMap(x => x.m)), play = T.people.filter(p => p.play), loose = play.filter(p => !inTeam.has(p.id)), out = T.people.filter(p => !p.play);
  let n = Math.ceil(play.length / 2); if (o.bots) { let want = 4; while (want < n && o.format === 'ko') want *= 2; n = Math.max(n, want); }
  let size = 2; while (size < n) size *= 2; const byes = o.format === 'ko' && n > 1 ? size - n : 0;
  const canPair = o.pairing === 'pairs' && (T.host || loose.some(p => p.id === T.you));
  const chip = p => { const tap = canPair && p.play && !inTeam.has(p.id) && (T.host || p.id !== T.you);
    return `<div class="chip ${p.on ? '' : 'off'} ${p.id === T.you ? 'me' : ''} ${pick === p.id ? 'pick' : ''}"><${tap ? 'button' : 'div'} class="ch" ${tap ? `data-a="tPick" data-i="${p.id}" aria-pressed="${pick === p.id}"` : ''}><i>${avatarSVG(p.av, p.name)}</i><span>${esc(p.name)}</span></${tap ? 'button' : 'div'}>${T.host && p.id !== T.you ? `<button class="cx" data-a="tKick" data-i="${p.id}" aria-label="${t('tRemove', { n: esc(p.name) })}">${X}</button>` : ''}</div>`; };
  const yes = [[false, t('off')], [true, t('yes')]];
  const facts = [n >= 2 ? t('tStartS', { n }) : '', byes === 1 ? t('tByes1') : byes > 1 ? t('tByes', { n: byes }) : '', play.length % 2 ? t('tOdd') : ''].filter(Boolean).join('. ');
  return `<div class="wrap twrap">
    <div class="top"><button class="link" data-a="tAskLeave">${t('tLeave')}</button><button class="round" data-a="settings" aria-label="${t('settings')}">${icon('gear')}</button></div>
    ${T.host ? `<input class="field tname" id="tn" maxlength="30" enterkeyhint="done" autocomplete="off" aria-label="${t('tName')}" placeholder="${esc(title({ ...T, name: '' }))}" value="${esc(T.name)}">` : `<h1 class="th">${esc(title(T))}</h1>`}
    <div class="ticket"><p>${t('tCode')}</p><b>${T.code}</b><img src="/qr/${T.code}.svg" alt="QR"><button class="btn" data-a="tShare">${icon('share')}${t('tInvite')}</button></div>
    <h2 class="sec">${play.length === 1 ? t('tIn1') : t('tIn', { n: play.length })}</h2>
    ${o.pairing === 'pairs' ? `${T.teams.length ? `<h3 class="sub">${t('tTeams')}</h3><div class="pairlist">${T.teams.map(x => { const [a, b] = x.m.map(q => who(T, q)); return `<div class="pairup ${x.m.includes(T.you) ? 'me' : ''}">${discs(T, x.id)}<span>${esc(a.name)} & ${esc(b.name)}</span>${T.host || x.m.includes(T.you) ? `<button class="cx" data-a="tSplit" data-i="${x.id}" aria-label="${t('tSplit', { a: esc(a.name), b: esc(b.name) })}">${X}</button>` : ''}</div>`; }).join('')}</div>` : ''}
      ${loose.length ? `<h3 class="sub">${t('tLoose')}</h3><div class="chips">${loose.map(chip).join('')}</div>` : ''}<p class="tip">${t(T.host ? 'tPickHost' : 'tPick')}</p>`
      : `<div class="chips">${play.map(chip).join('')}</div><p class="tip">${t('tDrawS')}</p>`}
    ${out.length ? `<h3 class="sub">${t('tWatching')}</h3><div class="chips">${out.map(chip).join('')}</div>` : ''}
    ${ui.ping || ''}
    <div class="opts tset">
      ${optRow(t('tFormat'), t(o.format === 'ko' ? 'tKoS' : 'tRrS'), '')}${seg('tour.format', o.format, [['ko', t('tKo')], ['rr', t('tRr')]], dis)}
      ${optRow(t('tPairing'), '', seg('tour.pairing', o.pairing, [['pairs', t('tPairs')], ['draw', t('tDraw')]], dis))}
      ${optRow(t('tBest'), '', seg('tour.best', o.best, [[1, t('tBest1')], [3, t('tBest3')]], dis))}
      ${optRow(t('tBots'), t('tBotsS'), seg('tour.bots', o.bots, yes, dis))}
      ${T.host ? optRow(t('tPlay'), t('tPlayS'), seg('tplay', !!me?.play, yes)) : ''}
      ${optRow(t('clock'), '', seg('tour.clock', o.clock, [[30, '30 s'], [60, '60 s']], dis))}
      ${optRow(t('level'), '', seg('tour.level', o.level, [['easy', t('easy')], ['normal', t('normal')], ['hard', t('hard')]], dis))}
      ${optRow(t('signals'), t('signalsS'), '')}${seg('tour.signals', o.signals, [['off', t('sOff')], ['partner', t('sPartner')], ['open', t('sOpen')]], dis)}
      ${optRow(t('count'), t('countS'), seg('tour.count', o.count, yes, dis))}
      ${optRow(t('renuncia'), t('renunciaS'), seg('tour.renuncia', o.renuncia, yes, dis))}
      ${optRow(t('tie'), t('tieS'), seg('tour.tie', o.tie, [['none', t('tnone')], ['double', t('tdouble')]], dis))}
    </div>
    ${T.host ? `<div class="startbar"><p>${n < 2 ? t('tNeed') : facts}</p><button class="btn main" data-a="tStart" ${n < 2 ? 'disabled' : ''}>${t('tStart')}</button></div>` : `<div class="startbar"><p>${t('tWaitHost', { n: esc(T.hostName) })}</p></div>`}</div>`;
}

/* ---------- the bracket and the tables ---------- */
const nums = (T, m) => T.opts.best === 3 ? m.w : m.g;
function card(T, m, look) {
  const x = mine(T), row = (id, k) => { const win = (m.st === 'done' || m.st === 'bye') && m.win === id && id !== null;
    if (m.st === 'bye' && id === null) return `<div class="tm nil"><span>${t('tBye')}</span></div>`;
    return `<div class="tm ${win ? 'win' : m.st === 'done' ? 'lost' : ''} ${id === null ? 'nil' : ''} ${x && x.id === id ? 'me' : ''}">${id === null ? '' : discs(T, id)}<span>${esc(teamName(T, id))}</span>${m.st === 'live' || m.st === 'done' ? `<b>${nums(T, m)[k]}</b>` : ''}</div>`; };
  const foot = m.st === 'live' ? `<span class="lv">${t('tLive')}</span>${look && !(x && (m.a === x.id || m.b === x.id)) ? `<button class="wt" data-a="tLook" data-i="${m.id}">${t('tWatch')}</button>` : ''}` : m.st === 'soon' ? `<span data-in="${m.in}" data-k="tStarts"></span>` : '';
  return `<div class="mt ${m.st}">${row(m.a, 0)}${row(m.b, 1)}${foot ? `<div class="ft">${foot}</div>` : ''}</div>`;
}
export function board(T, look = true) {
  const last = Math.max(...T.matches.map(m => m.r)), rounds = [...Array(last + 1).keys()], label = r => roundName({ format: T.opts.format, r, left: last - r });
  if (T.opts.format === 'ko') return `<div class="bk" tabindex="0">${rounds.map(r => `<div class="col" data-r="${r}"><h3>${label(r)}</h3><div class="slots">${T.matches.filter(m => m.r === r).map(m => `<div class="slot">${card(T, m, look)}</div>`).join('')}</div></div>`).join('')}</div>`;
  const x = mine(T);
  return `<h2 class="sec">${t('tPos')}</h2><table class="pos"><thead><tr><th></th><th>${t('tTeam')}</th><th>${t('tW')}</th><th>${t('tL')}</th><th>${t('tD')}</th></tr></thead><tbody>${T.table.map((r, i) => `<tr class="${x && x.id === r.id ? 'me' : ''}"><td>${i + 1}</td><td>${esc(teamName(T, r.id))}</td><td>${r.w}</td><td>${r.l}</td><td>${r.gf}–${r.ga}</td></tr>`).join('')}</tbody></table><p class="tip">${t('tRules')}</p>
    ${rounds.map(r => `<h3 class="sub">${label(r)}</h3><div class="rr">${T.matches.filter(m => m.r === r).map(m => card(T, m, look)).join('')}</div>`).join('')}`;
}
function status(T) {
  const x = mine(T), say = (a, b, cls = '') => `<div class="now ${cls}">${a}${b ? `<small>${b}</small>` : ''}</div>`;
  if (!x) return say(t('tLook'), T.matches.some(m => m.st === 'live') ? t('tOutS') : '');
  const ours = T.matches.filter(m => m.a === x.id || m.b === x.id), vs = m => esc(teamName(T, m.a === x.id ? m.b : m.a));
  const soon = ours.find(m => m.st === 'soon'), live = ours.find(m => m.st === 'live'), next = ours.find(m => m.st === 'wait');
  if (live) return say(t('tOpening'), t('tVs', { n: vs(live) }), 'go');
  if (soon) return say(`<span data-in="${soon.in}" data-k="tSoon"></span>`, t('tVs', { n: vs(soon) }), 'go');
  if (next && T.opts.format === 'rr') return say(t('tNextUp', { n: vs(next) }), t('tNextUpS'));
  if (next) { const f = T.matches.find(m => m.r === next.r - 1 && m.i === next.i * 2 + (next.a === x.id ? 1 : 0)); return say(t('tWaitFor'), f && f.a !== null && f.b !== null ? t('tWaitForS', { a: esc(teamName(T, f.a)), b: esc(teamName(T, f.b)) }) : ''); }
  return T.opts.format === 'rr' ? say(t('tDoneAll'), t('tOutS')) : say(t('tOut'), T.matches.some(m => m.st === 'live') ? t('tOutS') : '');
}
export function running(T, ui) {
  const done = T.phase === 'done', x = mine(T), champ = done && T.champion !== null;
  return `<div class="wrap twrap">
    <div class="top"><button class="link" data-a="${done ? 'tLeaveNow' : 'tAskLeave'}">${t('tLeave')}</button><button class="round" data-a="settings" aria-label="${t('settings')}">${ui.icon('gear')}</button></div>
    <h1 class="th">${esc(title(T))}</h1>
    ${champ ? `<div class="champ">${cup}<p>${x && x.id === T.champion ? t('tChampYou') : t('tChamp')}</p><h2>${esc(teamName(T, T.champion))}</h2>${discs(T, T.champion)}</div>` : done ? `<div class="now">${t('tCancelled')}</div>` : status(T)}
    ${T.matches.length ? board(T, !done) : ''}
    <div class="stack tend">${done ? (T.host ? `<button class="btn main" data-a="tAgain">${t('tAgain')}</button>` : '') : T.host ? `<button class="btn ghost" data-a="tAskCancel">${t('tCancel')}</button>` : ''}</div></div>`;
}
