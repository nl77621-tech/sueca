// Voice and video straight between phones. The server only passes the introductions.
let ice = null, stream = null, send = () => {}, me = -1;
const peers = new Map(); // seat -> { pc, cid, polite, ... }
export const media = { mic: false, cam: false, streams: new Map(), onchange: () => {} };

export function init(sender) { send = sender; }
let iceAt = 0, waiting = [];
export function gotIce(list) { ice = list; iceAt = Date.now(); waiting.splice(0).forEach(f => f()); }
async function config() {
  if (!ice || Date.now() - iceAt > 6 * 3600e3) {
    send({ t: 'ice' });
    await Promise.race([new Promise(r => waiting.push(r)), new Promise(r => setTimeout(r, 4000))]);
  }
  return { iceServers: ice || [] };
}
// Small picture, small bill: a face at avatar size does not need more than this.
function thrift(pc) {
  for (const s of pc.getSenders()) if (s.track?.kind === 'video') {
    const p = s.getParameters(); if (!p.encodings?.length || p.encodings[0].maxBitrate) continue;
    p.encodings[0].maxBitrate = 260000; s.setParameters(p).catch(() => {});
  }
}

function close(seat) { const p = peers.get(seat); if (p) { p.dead = true; p.pc?.close(); peers.delete(seat); media.streams.delete(seat); media.onchange(); } }
async function open(seat, cid) {
  let p = peers.get(seat);
  if (p && p.cid === cid) { await p.ready; return p; }
  close(seat);
  p = { cid, polite: me > seat, making: false, ignore: false, queue: Promise.resolve() };
  peers.set(seat, p);
  p.ready = (async () => {
    const pc = p.pc = new RTCPeerConnection(await config());
    pc.onicecandidate = e => e.candidate && send({ t: 'rtc', to: seat, d: { c: e.candidate } });
    pc.onnegotiationneeded = async () => {
      try { p.making = true; await pc.setLocalDescription(); send({ t: 'rtc', to: seat, d: { s: pc.localDescription } }); }
      catch { /* renegotiates on the next change */ } finally { p.making = false; }
    };
    pc.ontrack = e => {
      const s = media.streams.get(seat) || new MediaStream();
      s.getTracks().filter(t => t.kind === e.track.kind).forEach(t => s.removeTrack(t));
      s.addTrack(e.track); media.streams.set(seat, s); media.onchange();
    };
    pc.oniceconnectionstatechange = () => { if (pc.iceConnectionState === 'failed') pc.restartIce(); if (pc.iceConnectionState === 'connected') thrift(pc); };
    if (p.dead) return pc.close();
    stream?.getTracks().forEach(t => pc.addTrack(t, stream));
  })();
  await p.ready; return p;
}
export async function signal(from, cid, d) {
  const p = await open(from, cid);
  p.queue = p.queue.then(async () => {
    const { pc } = p;
    if (d.s) {
      const clash = d.s.type === 'offer' && (p.making || pc.signalingState !== 'stable');
      p.ignore = !p.polite && clash; if (p.ignore) return;
      await pc.setRemoteDescription(d.s); thrift(pc);
      if (d.s.type === 'offer') { await pc.setLocalDescription(); send({ t: 'rtc', to: from, d: { s: pc.localDescription } }); }
    } else if (d.c) { try { await pc.addIceCandidate(d.c); } catch (e) { if (!p.ignore) throw e; } }
  }).catch(() => {});
}
// Keep connections matched to who is actually sitting at the table.
export function sync(you, seats) {
  if (you !== me) { [...peers.keys()].forEach(close); me = you; }
  seats.forEach((s, i) => {
    const here = i !== you && s && !s.bot && s.on;
    const p = peers.get(i);
    if (p && (!here || p.cid !== s.cid)) close(i);
    if (here && stream && !peers.has(i)) open(i, s.cid);
  });
}
export async function toggle(kind) {
  const want = !media[kind];
  if (want) {
    const s = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: { echoCancellation: true, noiseSuppression: true } } : { video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 320 }, frameRate: { ideal: 20 } } });
    stream ||= new MediaStream();
    for (const t of s.getTracks()) { stream.addTrack(t); for (const p of peers.values()) p.pc?.addTrack(t, stream); }
  } else {
    for (const t of kind === 'mic' ? stream.getAudioTracks() : stream.getVideoTracks()) {
      for (const p of peers.values()) { const s = p.pc?.getSenders().find(x => x.track === t); if (s) p.pc.removeTrack(s); }
      t.stop(); stream.removeTrack(t);
    }
  }
  media[kind] = want;
  if (stream && !stream.getTracks().length) stream = null;
  media.local = stream;
  send({ t: 'av', mic: media.mic, cam: media.cam });
  media.onchange();
}
export function stop() {
  [...peers.keys()].forEach(close); stream?.getTracks().forEach(t => t.stop());
  stream = null; media.local = null; media.mic = media.cam = false; me = -1;
}

// Who is talking right now? Lights up the speaker's picture.
const meters = new Map();
export function speaking(ctx, seat, st) {
  const tr = st?.getAudioTracks()[0]; let m = meters.get(seat);
  if (!ctx || ctx.state !== 'running' || !tr) { if (m) { m.src.disconnect(); meters.delete(seat); } return false; }
  if (!m || m.id !== tr.id) {
    m?.src.disconnect();
    const an = ctx.createAnalyser(); an.fftSize = 256; const src = ctx.createMediaStreamSource(new MediaStream([tr])); src.connect(an);
    m = { id: tr.id, src, an, buf: new Uint8Array(an.fftSize), hold: 0 }; meters.set(seat, m);
  }
  m.an.getByteTimeDomainData(m.buf); let e = 0; for (const v of m.buf) e += (v - 128) ** 2;
  if (Math.sqrt(e / m.buf.length) > 4.5) m.hold = 3; else if (m.hold) m.hold--;
  return m.hold > 0;
}
