// Plays the soundtrack, cut to fit the fight, and the effects that Blood synthesizes.
//
// The track runs at 120 beats a minute, so a bar lasts two seconds. Each part of it is a loop,
// and a change of mood waits for the next bar. Times are in seconds into the file.
const BAR = 2, PARTS = {
  calm: { at: 0.25, from: 0, to: 16 }, groove: { at: 16.75, from: 0, to: 32 }, heavy: { at: 49.25, from: 0, to: 32 },
  // The drop, once, and then the loudest stretch round and round.
  peak: { at: 81.75, from: 20, to: 36 }, end: { at: 118.25, once: 8 },
}, LEVEL = { calm: 0.8, groove: 0.62, heavy: 0.66, peak: 0.8, end: 0.8 }, MOOD = ['calm', 'groove', 'heavy', 'peak'];

export function makeSound(blood, loadTrack) {
  let ac, out, wet, dry, bufs = {}, lastAt = {}, on = true, music = true, mg, duck, tone, bed, track, zero = 0, now = null, moodAt = 0, want = 0, muffled = false, voices = 0;
  // An iPhone lets its ring switch silence Web Audio but not a playing <audio> element, and while
  // one plays the rest is heard too. So the crackle of the fires comes from one.
  const wav = (d, sr, k) => {
    const n = d.length / 2, v = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, d[c * n + i] * k)) * 32767, true); return new Blob([v], { type: 'audio/wav' });
  };
  const hearth = () => {
    if (!bed) { bed = new Audio(); bed.loop = true; bed.playsInline = true; bed.src = URL.createObjectURL(wav(blood.bed(22050), 22050, 0.6)); if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Bloodmaul' }); }
    if (on && bed.paused && !document.hidden) bed.play().catch(() => {});
  };
  const start = () => {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    hearth(); if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); ac.resume();
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 9; lim.attack.value = 0.004; lim.release.value = 0.16; out = ac.createGain(); out.gain.value = on ? 0.9 : 0; out.connect(lim); lim.connect(ac.destination);
    dry = ac.createGain(); dry.connect(out); wet = ac.createGain(); wet.gain.value = 0.42; const cv = ac.createConvolver(), sr = ac.sampleRate; cv.buffer = stereo(blood.room(sr)); wet.connect(cv); cv.connect(out);
    mg = ac.createGain(); mg.gain.value = music ? 0.78 : 0; duck = ac.createGain(); tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.5; mg.connect(duck); duck.connect(tone); tone.connect(out);
    // Some phones only open up once something has been played from inside a touch.
    const tick0 = ac.createBufferSource(); tick0.buffer = ac.createBuffer(1, 1, sr); tick0.connect(ac.destination); tick0.start();
    loadTrack().then(b => ac.decodeAudioData(b)).then(b => { track = b; zero = ac.currentTime + 0.1; }).catch(err => console.warn('No soundtrack:', err));
    const ids = [20, 15, 12, 50, 1, 3, 4, 5, 6, 7, 8, 40, 11, 30, 23, 21, 22, 51, 52, 53, 54, 55, 56, 57, 14, 41, 42, 70, 71, 72, 73, 74, 75, 17, 2, 16, 26, 63, 66, 67, 59, 31, 58, 13, 64, 65, 68, 69, 60, 61, 62]; const warm = () => { const id = ids.shift(); if (id === undefined) return; get(id); setTimeout(warm, 60); }; setTimeout(warm, 500);
  };
  const stereo = d => { const n = d.length / 2, b = ac.createBuffer(2, n, ac.sampleRate); b.copyToChannel(d.subarray(0, n), 0); b.copyToChannel(d.subarray(n), 1); return b; };
  const get = id => { if (bufs[id]) return bufs[id]; const d = blood.effect(id, ac.sampleRate), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); return bufs[id] = b; };
  const LOUD = { 1: 0.24, 2: 0.5, 3: 0.24, 4: 0.3, 5: 0.24, 6: 0.24, 7: 0.24, 8: 0.32, 11: 0.55, 12: 0.4, 13: 0.8, 14: 0.9, 15: 0.62, 16: 0.7, 17: 0.62, 20: 0.4, 21: 0.6, 22: 0.6, 23: 0.5, 24: 0.7, 25: 0.6, 26: 0.7, 30: 0.62, 31: 0.75, 32: 0.6, 33: 0.8, 34: 0.8, 40: 0.35, 41: 0.8, 42: 0.8, 50: 0.4, 51: 0.38, 52: 0.4, 53: 0.55, 54: 0.4, 55: 0.42, 56: 0.36, 57: 0.42, 58: 0.8, 59: 0.75, 60: 0.8, 61: 0.6, 62: 0.75, 63: 0.75, 64: 0.55, 65: 0.8, 66: 0.6, 67: 0.95, 68: 0.55, 69: 0.75, 70: 0.42, 71: 0.6, 72: 0.55, 73: 0.5, 74: 0.45, 75: 0.5 };
  const GAP = id => id < 10 ? 0.055 : id === 12 ? 0.045 : id === 17 ? 0.09 : id >= 50 && id < 58 ? 0.11 : id >= 70 ? 0.09 : 0.02;
  const play = (id, x = 5.5, gain = 1) => {
    if (!ac || !on || !id) return; const t = ac.currentTime; if (t - (lastAt[id] ?? -1) < GAP(id) || voices > 26) return; lastAt[id] = t;
    const s = ac.createBufferSource(), g = ac.createGain(), v = id < 20 || id >= 50; s.buffer = get(id); s.playbackRate.value = v ? 0.88 + Math.random() * 0.24 : 1; g.gain.value = (LOUD[id] ?? 0.5) * Math.min(gain, 1.2) * (v ? 0.85 + Math.random() * 0.3 : 1);
    s.connect(g); let o = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.75, Math.min(0.75, (x - 5.5) / 7.5)); g.connect(p); o = p; } o.connect(dry); o.connect(wet); voices++; s.onended = () => voices--; s.start();
    // Big moments push the music back for a breath.
    if (id === 13 || id === 14 || id === 59 || id === 34 || id > 59 && id < 70 && id !== 66) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(id === 14 ? 0.5 : 0.35, t, 0.03); duck.gain.setTargetAtTime(1, t + (id === 14 ? 0.35 : 1.3), 0.35); }
  };
  // Start a part on the bar and let the one before it go.
  const cue = (name, t) => {
    const p = PARTS[name], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = track; if (!p.once) { s.loop = true; s.loopStart = p.at + p.from; s.loopEnd = p.at + p.to; }
    g.gain.setValueAtTime(name === 'calm' ? 0 : LEVEL[name], Math.max(t - 0.001, 0)); if (name === 'calm') g.gain.linearRampToValueAtTime(LEVEL.calm, t + 1.2); s.connect(g); g.connect(mg); p.once ? s.start(t, p.at, p.once) : s.start(t, p.at);
    if (now) { now.g.gain.setValueAtTime(LEVEL[now.name], t); now.g.gain.linearRampToValueAtTime(0, t + (name === 'calm' ? 1.6 : 0.03)); now.s.stop(t + 2); } now = { name, s, g, t };
  };
  const tick = mood => {
    if (!ac || ac.state !== 'running' || !track) return; const t = ac.currentTime;
    // Trouble is heard at once; relief has to last a few seconds before the music believes it.
    if (mood !== want) { want = mood; moodAt = t; } const cur = now ? MOOD.indexOf(now.name) : -1; if (now?.name === 'end' && t < now.t + PARTS.end.once) return;
    if (want === cur || (now && t < now.t + 0.1)) return; if (cur > want && t - moodAt < (want === 0 ? 1.2 : 5)) return;
if (!now) { zero = t + 0.05; cue(MOOD[want], zero); return; }
    const next = zero + Math.ceil((t + 0.06 - zero) / BAR) * BAR; if (next - t < 0.35) cue(MOOD[want], next);
  };
  // Only some touches count as permission to play, and which ones differs between phones, so
  // every one of them tries until the sound is running.
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, () => { if (!ac || ac.state !== 'running' || (on && bed?.paused)) start(); }, { capture: true, passive: true });
  return {
    start, play, tick, end() { if (track && ac?.state === 'running') cue('end', ac.currentTime + 0.05); },
    // Behind a panel the music sounds as if from the next room.
    muffle(v) { if (!ac || v === muffled) return; muffled = v; tone.frequency.cancelScheduledValues(ac.currentTime); tone.frequency.setTargetAtTime(v ? 480 : 20000, ac.currentTime, v ? 0.12 : 0.2); },
    get on() { return on; }, set on(v) { on = v; if (bed) v ? hearth() : bed.pause(); if (out) out.gain.setTargetAtTime(v ? 0.9 : 0, ac.currentTime, 0.05); }, get music() { return music; }, set music(v) { music = v; if (mg) mg.gain.setTargetAtTime(v ? 0.78 : 0, ac.currentTime, 0.1); },
    rest(v) { if (!ac) return; if (v) { ac.suspend(); bed?.pause(); } else { ac.resume().catch(() => {}); hearth(); } }, get state() { return { ready: !!track, part: now?.name, time: ac?.currentTime }; }, get bed() { return bed; },
  };
}
