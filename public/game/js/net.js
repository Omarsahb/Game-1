// js/net.js - online rooms. Every player shares one small state object; the host's also carries the rivals.
let room = null, lobby = null, listeners = [];
export const net = {
  ready: null, code: null, peers: [], me: 'solo',
  init() { this.ready ??= (window.claude?.use ? window.claude.use('room') : phpServer().then(s => s || ownServer())).then(r => (lobby = r)).catch(() => null); return this.ready; },
  async join(code) {
    const l = await this.init(); if (!l) throw new Error('offline');
    const until = Date.now() + 6000; while (!l.connected() && Date.now() < until) await new Promise(r => setTimeout(r, 100));
    if (!l.connected()) throw new Error('offline');
    room = await l.join('dc-' + code.toLowerCase()); this.code = code;
    listeners.push(room.onPeers(c => this.take(c.peers), () => { this.lost?.(); }));
    // give everyone already inside a moment to appear before deciding who hosts
    await new Promise(r => setTimeout(r, 1800)); this.take(room.peers());
  },
  take(ps) { this.peers = ps.filter(p => p.kind === 'viewer'); const m = ps.find(p => p.sameTab); if (m) this.me = m.peer; this.changed?.(); },
  send(state) { room?.presence(state).catch(() => {}); },
  // voice: the sound track to send, and what to do with the ones that arrive
  voice: { track: null, onTrack() {}, onGone() {} }, setTrack(t) { this.voice.track = t; room?.track?.(t); }, canTalk: () => !!room?.track, link: k => room?.link?.(k) || 'server',
  live: () => !!room && room.connected(), stats: () => room?.stats?.() || [], inRoom: () => !!room,
  leave() { listeners.forEach(f => f()); listeners = []; room?.leave().catch(() => {}); room = null; this.code = null; this.peers = []; this.me = 'solo'; },
};
// compact numbers: two printable characters hold 0..7920
const A = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter(c => !'"\\<>&'.includes(c)).join(''), N = A.length;
export const RANGE = N * N;
export const enc = v => { v = Math.max(0, Math.min(RANGE - 1, Math.round(v))); return A[Math.floor(v / N)] + A[v % N]; };
export const dec = (s, i) => A.indexOf(s[i]) * N + A.indexOf(s[i + 1]);
export const encPos = v => enc((v + 90) / 180 * (RANGE - 1)), decPos = (s, i) => dec(s, i) / (RANGE - 1) * 180 - 90;
export const digit = n => A[n], undigit = c => A.indexOf(c);

// When the game runs on its own server (server.js), rooms go through a WebSocket instead of claude.ai.
function ownServer() {
  return new Promise(ok => {
    if (!/^http/.test(location.protocol)) return ok(null); let ws; const url = location.origin.replace('http', 'ws') + '/ws'; try { ws = new WebSocket(url); } catch { return ok(null); }
    const t = setTimeout(() => ok(null), 5000); ws.onerror = () => { clearTimeout(t); ok(null); }; ws.onopen = () => { clearTimeout(t); ws.close(); ok({ connected: () => true, join: name => joinOwn(url, name) }); };
  });
}
function joinOwn(url, name) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url), P = new Map(), H = new Set(); let me = null, mine = {}, dirty = false, timer; const fire = () => H.forEach(h => h({ peers: [...P.values()] })), put = (peer, presence) => P.set(peer, { peer, presence, kind: 'viewer', sameTab: peer === me, isMe: peer === me });
    ws.onopen = () => ws.send(JSON.stringify({ join: name })); ws.onerror = () => no(new Error('offline')); ws.onclose = () => { clearInterval(timer); for (const k of [...P.keys()]) if (k !== me) P.delete(k); fire(); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { me = m.id; put(me, {}); for (const [k, v] of Object.entries(m.all)) put(k, v); timer = setInterval(() => { if (dirty && ws.readyState === 1) { dirty = false; ws.send(JSON.stringify({ p: mine })); } }, 40); ok({ connected: () => ws.readyState === 1, peers: () => [...P.values()], onPeers: h => { H.add(h); fire(); return () => H.delete(h); }, presence: async p => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; put(me, mine); dirty = true; }, leave: async () => ws.close() }); } else if (m.gone) { P.delete(m.gone); fire(); } else if (m.from) { put(m.from, m.p); fire(); } };
  });
}

// On ordinary web hosting (room.php) players find each other through the server, then send positions straight to each other.
// If two players cannot connect directly, their positions go through room.php instead: a little slower, but it works.
const API = window.__offline?'':new URL('../room.php', import.meta.url).href, ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const call = async b => { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), keepalive: b.a === 'leave' }); if (!r.ok) throw new Error('server ' + r.status); return r.json(); };
async function phpServer() { if (!/^http/.test(location.protocol)) return null; try { const j = await call({ a: 'ping' }); return j.game === 'dawn' ? { connected: () => true, join: joinPhp } : null; } catch { return null; } }
async function joinPhp(name) {
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(v => v.toString(16).padStart(2, '0')).join(''), id = hex(8), key = hex(12), P = new Map(), L = new Map(), H = new Set(); let mine = {}, open = true, dirty = false, seq = 0, misses = 0, out = [], timer = 0;
  const fire = () => H.forEach(h => h({ peers: [...P.values()] })), put = (peer, presence, n) => { const o = P.get(peer); if (o && n !== undefined && n <= o.n) return false; P.set(peer, { peer, presence, n: n ?? o?.n ?? 0, kind: 'viewer', sameTab: peer === id, isMe: peer === id }); return true; }, drop = k => { L.get(k)?.pc.close(); L.delete(k); P.delete(k); net.voice.onGone(k); }, voiceOn = l => { const t = l.pc.getTransceivers().find(t => t.receiver.track?.kind === 'audio'); if (!t) return; l.tx = t; t.direction = 'sendrecv'; t.sender.replaceTrack(net.voice.track).catch(() => {}); }, speech = s => s.replace(/(a=fmtp:\d+ minptime=10;useinbandfec=1)/g, '$1;usedtx=1;maxaveragebitrate=32000');
  const wire = (l, dc) => { l.dc = dc; dc.onmessage = e => { try { const m = JSON.parse(e.data); if (m.bye) { drop(l.id); fire(); } else if (m.p && typeof m.p === 'object' && put(l.id, m.p, +m.n || 0)) fire(); } catch {} }; dc.onopen = () => { try { dc.send(JSON.stringify({ n: seq, p: mine })); } catch {} }; dc.onclose = () => { if (L.get(l.id) === l) { l.pc.close(); L.delete(l.id); } }; };
  const gathered = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 1800); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
  const link = k => { const pc = new RTCPeerConnection({ iceServers: ICE }), l = { id: k, pc, dc: null, born: Date.now() }; L.set(k, l); pc.ondatachannel = e => wire(l, e.channel); pc.ontrack = e => { if (e.track.kind === 'audio') net.voice.onTrack(k, e.track); }; pc.onconnectionstatechange = () => { if (/failed|closed/.test(pc.connectionState) && L.get(k) === l) { L.delete(k); pc.close(); net.voice.onGone(k); } }; return l; };
  const offer = async k => { const l = link(k); wire(l, l.pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 })); l.pc.addTransceiver('audio', { direction: 'sendrecv' }); voiceOn(l); await l.pc.setLocalDescription(await l.pc.createOffer()); await gathered(l.pc); out.push({ to: k, s: speech(l.pc.localDescription.sdp), t: 'offer' }); };
  const signal = async (from, m) => { if (m.t === 'offer') { L.get(from)?.pc.close(); const l = link(from); await l.pc.setRemoteDescription({ type: 'offer', sdp: m.s }); voiceOn(l); await l.pc.setLocalDescription(await l.pc.createAnswer()); await gathered(l.pc); out.push({ to: from, s: speech(l.pc.localDescription.sdp), t: 'answer' }); } else if (m.t === 'answer') { const l = L.get(from); if (l && l.pc.signalingState === 'have-local-offer') await l.pc.setRemoteDescription({ type: 'answer', sdp: m.s }); } };
  const direct = k => L.get(k)?.dc?.readyState === 'open', tried = new Map();
  const poll = async () => { if (!open) return; const send = out.splice(0); try { const j = await call({ a: 'poll', room: name, id, key, n: seq, p: mine, sig: send }); if (!open) return; if (j.full) throw new Error('full'); misses = 0; const seen = new Set([id]); let ch = false; for (const q of j.peers || []) { seen.add(q.id); if (!P.has(q.id)) ch = true; if (!direct(q.id) && put(q.id, q.p || {}, q.n)) ch = true; else if (!P.has(q.id)) put(q.id, q.p || {}, q.n); } for (const k of [...P.keys()]) if (!seen.has(k)) { drop(k); ch = true; } if (ch) fire(); for (const m of j.sig || []) signal(m.from, m).catch(() => {}); for (const k of P.keys()) if (k !== id && id < k && window.RTCPeerConnection && !L.has(k) && (tried.get(k) || 0) < 3 && Date.now() - (link['t' + k] || 0) > 4000) { tried.set(k, (tried.get(k) || 0) + 1); link['t' + k] = Date.now(); offer(k).catch(() => {}); } } catch { out.unshift(...send); if (++misses > 12) open = false; }
    if (open) { const relay = [...P.keys()].some(k => k !== id && !direct(k)), busy = out.length || [...L.values()].some(l => l.dc?.readyState !== 'open'); timer = setTimeout(poll, misses ? 600 : relay ? (mine.g ? 140 : 450) : busy ? 400 : P.size > 1 ? 1800 : 900); } };
  put(id, {}); await call({ a: 'poll', room: name, id, key, n: 0, p: {}, sig: [] }).then(j => { if (j.full) throw new Error('full'); for (const q of j.peers || []) if (q.id !== id) put(q.id, q.p || {}, q.n); }); poll();
  const tick = setInterval(() => { if (!dirty) return; dirty = false; const s = JSON.stringify({ n: seq, p: mine }); for (const l of L.values()) if (l.dc?.readyState === 'open' && l.dc.bufferedAmount < 60000) { try { l.dc.send(s); } catch {} } }, 40), bye = () => { if (!open) return; open = false; clearTimeout(timer); clearInterval(tick); for (const l of L.values()) { try { l.dc?.send('{"bye":1}'); } catch {} setTimeout(() => l.pc.close(), 150); } call({ a: 'leave', room: name, id, key }).catch(() => {}); }; addEventListener('pagehide', bye);
  return { track: t => { for (const l of L.values()) l.tx?.sender.replaceTrack(t).catch(() => {}); }, link: k => direct(k) ? 'direct' : 'server', connected: () => open, peers: () => [...P.values()], onPeers: h => { H.add(h); fire(); return () => H.delete(h); }, presence: async p => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; seq++; put(id, mine); dirty = true; }, leave: async () => { removeEventListener('pagehide', bye); bye(); }, stats: () => [...P.keys()].filter(k => k !== id).map(k => direct(k) ? 'direct' : 'server') };
}
