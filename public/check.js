// Sends a short message to ourselves, first directly and then only through the relay.
const token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
async function loop(ice, policy) {
  const o = { iceServers: ice, iceTransportPolicy: policy }, a = new RTCPeerConnection(o), b = new RTCPeerConnection(o), t0 = performance.now();
  a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => {}); b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
  const ch = a.createDataChannel('x');
  const done = new Promise((ok, no) => { b.ondatachannel = e => { e.channel.onmessage = () => ok(Math.round(performance.now() - t0)); }; ch.onopen = () => ch.send('olá'); setTimeout(no, 15000); });
  await a.setLocalDescription(); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(); await a.setRemoteDescription(b.localDescription);
  try { return `works (${await done} ms)`; } catch { return 'no connection'; } finally { a.close(); b.close(); }
}
ws.onopen = () => ws.send(JSON.stringify({ t: 'create', token, name: 'Check' }));
ws.onmessage = async e => {
  const m = JSON.parse(e.data);
  if (m.t === 'state' && !ws.asked) { ws.asked = true; ws.send('{"t":"ice"}'); }
  if (m.t !== 'ice') return;
  document.getElementById('direct').textContent = 'Direct connection: ' + await loop(m.ice, 'all');
  document.getElementById('relay').textContent = 'Relay: ' + (m.ice.length > 1 ? await loop(m.ice, 'relay') : 'not set up');
  ws.send('{"t":"leave"}'); ws.close();
};
