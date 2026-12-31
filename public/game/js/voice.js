// js/voice.js - room voice chat. Your microphone goes through noise cancellation here, then straight to the other players
// Noise cancellation: GTCRN by Xiaobin Rong, packaged by sapphi-red (both MIT). See js/voice-worklet.js
const KEY = 'dawn-voice', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, saved = load();
const clamp01 = v => Math.max(0, Math.min(1, +v || 0));
export const voice = {
  on: false, muted: false, deaf: false, held: false, busy: false, error: '', level: 0, talking: false, testing: false, ready: 'off', track: null, peers: new Map(), devices: [],
  mode: saved.mode === 'ptt' ? 'ptt' : 'open', nr: [0, 1, 2].includes(saved.nr) ? saved.nr : 2, vol: saved.vol ?? 1, device: saved.device || '', wanted: !!saved.wanted, changed: () => {}, sender: () => {}, duck: () => {},
  supported: () => !!(navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection && window.AudioWorkletNode),
  save() { try { localStorage.setItem(KEY, JSON.stringify({ mode: this.mode, nr: this.nr, vol: this.vol, device: this.device, wanted: this.wanted })); } catch {} },
  // what the others see beside your name: 0 no microphone, 1 live, 2 muted
  state() { return !this.on ? 0 : this.muted ? 2 : 1; },
  open() { return this.on && !this.muted && (this.mode === 'open' || this.held); },
  async start() {
    if (this.busy) return this.on; if (!this.supported()) { this.error = 'This browser has no microphone support here.'; this.changed(); return false; } this.busy = true; this.error = ''; this.changed();
    try {
      const own = this.nr === 1, mic = extra => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, autoGainControl: true, noiseSuppression: own, channelCount: 1, ...extra } });
      let s; try { s = await mic(this.device ? { deviceId: { exact: this.device } } : {}); } catch (e) { if (!this.device || e.name === 'NotAllowedError') throw e; this.device = ''; s = await mic({}); }
      this.close(); this.stream = s; this.C ??= new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); await this.C.resume(); const C = this.C;
      let n = C.createMediaStreamSource(s); const link = x => { n.connect(x); n = x; this.nodes.push(x); return x; }; this.nodes = [n];
      const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85; link(hp); this.ready = own ? 'standard' : 'off';
      if (this.nr === 2) try { this.mod ??= Promise.all([C.audioWorklet.addModule(new URL('./voice-worklet.js', import.meta.url).href), fetch(new URL('../a/gtcrn.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); })]); const [, wasmBinary] = await this.mod;
        const o = { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }; link(new AudioWorkletNode(C, '@sapphi-red/web-noise-suppressor/gtcrn', { ...o, processorOptions: { maxChannels: 1, wasmBinary } })); link(new AudioWorkletNode(C, '@sapphi-red/web-noise-suppressor/noise-gate', { ...o, processorOptions: { openThreshold: -46, closeThreshold: -52, holdMs: 280, maxChannels: 1 } })); this.ready = 'ai'; } catch (e) { this.mod = null; console.warn('voice', e); await s.getAudioTracks()[0].applyConstraints({ echoCancellation: true, autoGainControl: true, noiseSuppression: true }).catch(() => {}); this.ready = 'standard'; }
      const cp = link(C.createDynamicsCompressor()); cp.threshold.value = -26; cp.ratio.value = 3.5; cp.attack.value = .004; cp.release.value = .18; this.meter = C.createAnalyser(); this.meter.fftSize = 1024; n.connect(this.meter);
      this.gate = link(C.createGain()); this.gate.gain.value = 0; const out = C.createMediaStreamDestination(); out.channelCount = 1; n.connect(out); this.out = out; this.track = out.stream.getAudioTracks()[0]; try { this.track.contentHint = 'speech'; } catch {}
      s.getAudioTracks()[0].onended = () => { if (this.stream === s) { this.stop(); this.error = 'The microphone was disconnected.'; this.changed(); } };
      this.on = true; this.wanted = true; this.save(); this.sync(); this.sender(this.track); this.list(); this.tick();
    } catch (e) { this.close(); this.on = false; this.error = e.name === 'NotAllowedError' ? 'The microphone is blocked. Click the icon next to the web address and allow the microphone.' : e.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : e.name === 'NotReadableError' ? 'Another app is using the microphone. Close it and try again.' : 'The microphone could not start.'; this.sender(null); }
    this.busy = false; this.changed(); return this.on;
  },
  close() { for (const n of this.nodes || []) { try { if (n.port) n.port.postMessage('destroy'); n.disconnect(); } catch {} } this.nodes = []; if (this.stream) for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); } this.stream = this.track = null; },
  stop(forget) { this.test(false); this.close(); this.on = this.talking = false; this.level = 0; if (forget) { this.wanted = false; this.save(); } this.sender(null); this.changed(); },
  sync() { if (this.on && this.gate) this.gate.gain.setTargetAtTime(this.open() || this.testing ? 1 : 0, this.C.currentTime, .012); },
  toggle() { if (!this.on) return void this.start(); this.muted = !this.muted; this.sync(); this.changed(); },
  hold(v) { if (this.held === v) return; this.held = v; this.sync(); this.changed(); },
  setDeaf(v) { this.deaf = v; this.mix(); this.changed(); },
  set(k, v) { this[k] = v; this.save(); if (k === 'vol') this.mix(); else if ((k === 'nr' || k === 'device') && this.on) return void this.start(); this.sync(); this.changed(); },
  // hear yourself, exactly as the others hear you
  async test(v) { if (v && !this.on && !await this.start()) return; this.testing = !!v; if (v) { this.echo ??= new Audio(); this.echo.srcObject = this.out.stream; this.echo.play().catch(() => {}); this.sender(null); } else if (this.echo) { this.echo.srcObject = null; if (this.on) this.sender(this.track); } this.sync(); this.changed(); },
  async list() { try { this.devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId).map((d, i) => ({ id: d.deviceId, name: d.label || 'Microphone ' + (i + 1) })); this.changed(); } catch {} },
  /* the others */
  peer(id) { let p = this.peers.get(id); if (!p) this.peers.set(id, p = { el: null, meter: null, level: 0, talking: false, muted: false, vol: 1, last: 0 }); return p; },
  remote(id, track) { const p = this.peer(id), s = new MediaStream([track]); p.el ??= new Audio(); p.el.autoplay = true; p.el.srcObject = s; p.el.play().catch(() => { addEventListener('pointerdown', () => p.el?.play().catch(() => {}), { once: true }); addEventListener('keydown', () => p.el?.play().catch(() => {}), { once: true }); }); try { this.C ??= new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); this.C.resume(); p.src?.disconnect(); p.src = this.C.createMediaStreamSource(s); p.meter = this.C.createAnalyser(); p.meter.fftSize = 1024; p.src.connect(p.meter); } catch {} this.mix(); this.tick(); },
  gone(id) { const p = this.peers.get(id); if (!p) return; try { p.src?.disconnect(); } catch {} p.src = p.meter = null; if (p.el) { p.el.srcObject = null; } p.level = 0; p.talking = false; },
  leave() { for (const k of [...this.peers.keys()]) this.gone(k); this.peers.clear(); this.held = false; const w = this.wanted; this.stop(); this.wanted = w; this.muted = false; this.duck(false); },
  mix() { for (const p of this.peers.values()) if (p.el) { p.el.volume = clamp01(this.vol * p.vol); p.el.muted = this.deaf || p.muted; } },
  tick() {
    if (this.timer) return; const b = new Float32Array(1024), rms = m => { m.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };
    this.timer = setInterval(() => { const now = performance.now(); let any = false, flip = false; if (this.on && this.meter) { const r = rms(this.meter); this.level = Math.max(clamp01(Math.sqrt(r) * 1.9), this.level * .75); if (r > .012 && (this.open() || this.testing)) this.last = now; const t = now - (this.last || -1e4) < 320; if (t !== this.talking) this.talking = t, flip = true; }
      for (const p of this.peers.values()) { if (!p.meter) continue; const r = rms(p.meter); p.level = Math.max(clamp01(Math.sqrt(r) * 1.9), p.level * .75); if (r > .009) p.last = now; const t = now - p.last < 320 && !p.muted && !this.deaf; if (t !== p.talking) p.talking = t, flip = true; any ||= t; } this.duck(any); this.meters?.(); if (flip) this.changed(); if (!this.on && !this.peers.size) { clearInterval(this.timer); this.timer = null; } }, 80);
  },
};
navigator.mediaDevices?.addEventListener?.('devicechange', () => voice.on && voice.list());
