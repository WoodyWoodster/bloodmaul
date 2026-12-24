// Plays what Blood synthesizes. Effects are made the first time they are needed; the score is
// asked for a quarter of a second at a time, with how tense the field is right now.
export function makeSound(blood) {
  let ac, out, wet, dry, score, next = 0, bufs = {}, lastAt = {}, on = true, music = true, mg;
  const start = () => {
    if (ac) { if (ac.state !== 'running') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); ac.resume();
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; out = ac.createGain(); out.gain.value = on ? 0.8 : 0; out.connect(lim); lim.connect(ac.destination);
    dry = ac.createGain(); dry.connect(out); wet = ac.createGain(); wet.gain.value = 0.5; const cv = ac.createConvolver(), sr = ac.sampleRate, r = blood.room(sr), n = r.length / 2, b = ac.createBuffer(2, n, sr);
    b.copyToChannel(r.subarray(0, n), 0); b.copyToChannel(r.subarray(n), 1); cv.buffer = b; wet.connect(cv); cv.connect(out);
    mg = ac.createGain(); mg.gain.value = music ? 0.62 : 0; mg.connect(dry); const mw = ac.createGain(); mw.gain.value = 0.5; mg.connect(mw); mw.connect(wet);
    score = blood.e.bm_score(sr); next = ac.currentTime + 0.12;
    const ids = [1, 2, 12, 20, 3, 4, 5, 6, 7, 8, 11, 14, 30, 23, 21, 22, 31, 13]; const warm = () => { const id = ids.shift(); if (id === undefined) return; get(id); setTimeout(warm, 90); }; setTimeout(warm, 400);
  };
  const get = id => { if (bufs[id]) return bufs[id]; const d = blood.effect(id, ac.sampleRate), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); return bufs[id] = b; };
  const LOUD = { 1: 0.26, 2: 0.5, 3: 0.28, 4: 0.34, 5: 0.26, 6: 0.26, 7: 0.26, 8: 0.34, 11: 0.55, 12: 0.5, 13: 0.9, 14: 0.9, 20: 0.7, 21: 0.6, 22: 0.6, 23: 0.6, 30: 0.62, 31: 0.85, 32: 0.6, 33: 0.8, 34: 0.8, 40: 0.35 };
  const play = (id, x = 5.5, gain = 1) => {
    if (!ac || !on || id === 0) return; const t = ac.currentTime, gap = id < 10 ? 0.055 : id === 12 ? 0.04 : 0.02; if (t - (lastAt[id] ?? -1) < gap) return; lastAt[id] = t;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = get(id); s.playbackRate.value = id < 20 ? 0.9 + Math.random() * 0.2 : 1; g.gain.value = (LOUD[id] ?? 0.5) * Math.min(gain, 1.2);
    s.connect(g); let o = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, (x - 5.5) / 8)); g.connect(p); o = p; } o.connect(dry); o.connect(wet); s.start();
  };
  const tick = heat => {
    if (!ac || ac.state !== 'running') return; if (next < ac.currentTime) next = ac.currentTime + 0.05; if (!music || !on || next > ac.currentTime + 0.7) return;
    const n = Math.floor(ac.sampleRate / 4), d = blood.music(score, heat, n), b = ac.createBuffer(2, n, ac.sampleRate); b.copyToChannel(d.subarray(0, n), 0); b.copyToChannel(d.subarray(n), 1);
    const s = ac.createBufferSource(); s.buffer = b; s.connect(mg); s.start(next); next += n / ac.sampleRate;
  };
  return { start, play, tick, get on() { return on; }, set on(v) { on = v; if (out) out.gain.value = v ? 0.8 : 0; }, get music() { return music; }, set music(v) { music = v; if (mg) mg.gain.value = v ? 0.62 : 0; }, rest(v) { if (ac) v ? ac.suspend() : ac.resume(); } };
}
