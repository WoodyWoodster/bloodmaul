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
  let ac, out, wet, dry, bufs = {}, lastAt = {}, on = true, music = true, mg, duck, tone, bed, track, zero = 0, now = null, moodAt = 0, want = 0, muffled = false, voices = 0, ear, trouble = '', clock = 0, clockAt = 0, askedAt = 0;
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
    try { hearth(); } catch (err) { trouble = 'bed ' + err; }
    // A phone can say its sound is running when it has stopped for good: then the clock stands
    // still. The only cure is to throw it away and begin again, which has to happen in a touch.
    if (ac && ac.state === 'running') { const n = performance.now(); if (n - clockAt < 900) return; const stuck = clockAt && ac.currentTime === clock; clock = ac.currentTime; clockAt = n; if (!stuck) return; trouble = 'stuck'; drop(); }
    else if (ac && ac.state !== 'closed') {
      const n = performance.now(); clockAt = 0; if (!askedAt || n - askedAt < 1500) { askedAt ||= n; ac.resume().then(() => { askedAt = 0; }, err => { trouble = 'resume ' + err; }); return; }
      trouble = 'would not resume, ' + ac.state; drop();
    }
    // Never leave it half built, or no later touch would try again.
    try { build(); } catch (err) { trouble = 'build ' + err; console.warn(err); drop(); }
  };
  const drop = () => { const old = ac; ac = null; now = null; voices = 0; clockAt = askedAt = 0; try { old?.close().catch(() => {}); } catch {} };
  const build = () => {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) { trouble = 'none'; return; } ac = new C(); ac.resume().catch(err => { trouble = 'resume ' + err; });
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 9; lim.attack.value = 0.004; lim.release.value = 0.16; out = ac.createGain(); out.gain.value = on ? 0.9 : 0; out.connect(lim); lim.connect(ac.destination); ear = ac.createAnalyser(); ear.fftSize = 2048; lim.connect(ear);
    dry = ac.createGain(); dry.connect(out); wet = ac.createGain(); wet.gain.value = 0.42; const cv = ac.createConvolver(), sr = ac.sampleRate; cv.buffer = stereo(blood.room(sr)); wet.connect(cv); cv.connect(out);
    mg = ac.createGain(); mg.gain.value = music ? 0.78 : 0; duck = ac.createGain(); tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.5; mg.connect(duck); duck.connect(tone); tone.connect(out);
    // Some phones only open up once something has been played from inside a touch.
    const tick0 = ac.createBufferSource(); tick0.buffer = ac.createBuffer(1, 1, sr); tick0.connect(ac.destination); tick0.start();
    if (!track) loadTrack().then(b => ac.decodeAudioData(b)).then(b => { track = b; zero = ac.currentTime + 0.1; }).catch(err => { trouble = 'track ' + err; console.warn('No soundtrack:', err); });
    const ids = [20, 15, 12, 50, 40, 11, 30, 23, 21, 22, 51, 52, 53, 54, 55, 56, 57, 14, 41, 42, 17, 16, 26, 63, 66, 67, 59, 31, 58, 13, 70, 71, 72, 73, 64, 65, 68, 69, 60, 61, 62, 35]; const warm = () => { const id = ids.shift(); if (id === undefined) return; get(id); setTimeout(warm, 60); }; setTimeout(warm, 500);
  };
  const stereo = d => { const n = d.length / 2, b = ac.createBuffer(2, n, ac.sampleRate); b.copyToChannel(d.subarray(0, n), 0); b.copyToChannel(d.subarray(n), 1); return b; };
  // An attack comes in several takes. The first is made when it is needed and the rest soon after.
  const attack = id => id >= 100, dies = id => id >= 50 && id < 58, takes = id => dies(id) || id >= 140 ? 4 : id === 11 || (id < 124 && id % 4 === 3) ? 3 : 5, many = id => attack(id) || dies(id) || id === 11 || id === 12, last = {};
  const next = id => { if (!many(id)) return id; const n = takes(id); let k = last[id] === undefined ? 0 : (last[id] + 1 + Math.floor(Math.random() * (n - 1))) % n; if (last[id] === undefined) for (let i = 1; i < n; i++) setTimeout(() => get(id | i << 8), 120 * i); else if (!bufs[id | k << 8]) k = 0; last[id] = k; return id | k << 8; };
  const get = id => { if (bufs[id]) return bufs[id]; const d = blood.effect(id, ac.sampleRate), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); return bufs[id] = b; };
  // How loud, and how much of the room it is heard in, for lights, cores, heavies and hits.
  const SIZE = id => id >= 140 ? 3 : id === 119 ? 0 : id >= 124 ? 1 : [1, 0, 1, 2][id % 4], FORCE = [0.5, 0.8, 1.25, 0.42], ROOM = [0.1, 0.3, 0.75, 0.12];
  const LOUD = { 11: 0.75, 12: 0.4, 13: 0.8, 14: 0.9, 15: 0.62, 16: 0.7, 17: 0.62, 20: 0.4, 21: 0.6, 22: 0.6, 23: 0.5, 24: 0.7, 25: 0.6, 26: 0.7, 30: 0.62, 31: 0.75, 32: 0.6, 33: 0.8, 34: 0.8, 35: 1.05, 40: 0.35, 41: 0.8, 42: 0.8, 50: 0.5, 51: 0.5, 52: 0.32, 53: 0.72, 54: 0.4, 55: 0.6, 56: 0.38, 57: 0.5, 58: 0.8, 59: 0.75, 60: 0.8, 61: 0.6, 62: 0.75, 63: 0.75, 64: 0.55, 65: 0.8, 66: 0.6, 67: 0.95, 68: 0.55, 69: 0.75, 70: 0.6, 71: 0.95, 72: 0.85, 73: 0.8 };
  const GAP = id => id >= 140 ? 0.07 : id === 119 ? 0.16 : id >= 100 ? 0.05 : id === 12 ? 0.045 : id === 17 ? 0.09 : id >= 50 && id < 58 ? 0.11 : 0.02;
  let crowd = 0, crowdAt = 0;
  const play = (id, x = 5.5, gain = 1) => {
    if (!ac || !on || !id) return; const t = ac.currentTime, a = attack(id), z = a ? SIZE(id) : 0;
    // When there is too much to hear, the small and the many give way first.
    if (t - (lastAt[id] ?? -1) < GAP(id) || voices > (!a ? 30 : [16, 22, 28, 12][z])) return; lastAt[id] = t; crowd = crowd * Math.exp((crowdAt - t) * 5) + (a && z !== 2 ? 1 : 0); crowdAt = t;
    const s = ac.createBufferSource(), g = ac.createGain(), v = !a && (id < 20 || id >= 50); s.buffer = get(next(id));
    // Bigger towers sound a little lower. The takes differ by themselves, so a small shift is enough.
    s.playbackRate.value = a ? 1.08 - Math.min(gain, 0.6) * 0.22 + (Math.random() - 0.5) * 0.08 : dies(id) ? 0.88 + Math.random() * 0.13 : v ? 0.88 + Math.random() * 0.24 : 1;
    g.gain.value = (a ? FORCE[z] / Math.sqrt(1 + (z === 2 ? 0 : crowd) * 0.3) : LOUD[id] ?? 0.5) * Math.min(gain, 1.2) * (a || v ? 0.85 + Math.random() * 0.3 : 1);
    s.connect(g); let o = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.75, Math.min(0.75, (x - 5.5) / 7.5)); g.connect(p); o = p; } o.connect(dry); if (a) { const w = ac.createGain(); w.gain.value = ROOM[z]; o.connect(w); w.connect(wet); } else o.connect(wet);
    voices++; s.onended = () => voices--; s.start(a && z !== 2 ? t + Math.random() * 0.014 : 0);
    // Everything makes way for the end of a Heart.
    if (id === 35) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.1, t, 0.06); duck.gain.setTargetAtTime(1, t + 0.96, 0.01); }
    // Big moments push the music back for a breath.
    if (id === 13 || id === 14 || id === 59 || id === 34 || id > 59 && id < 74 && id !== 66 && id !== 70) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(id === 14 ? 0.5 : 0.35, t, 0.03); duck.gain.setTargetAtTime(1, t + (id === 14 ? 0.35 : 1.3), 0.35); }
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
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, () => start(), { capture: true, passive: true });
  return {
    start, play, tick, end() { if (track && ac?.state === 'running') cue('end', ac.currentTime + 0.05); },
    // Behind a panel the music sounds as if from the next room.
    muffle(v) { if (!ac || v === muffled) return; muffled = v; tone.frequency.cancelScheduledValues(ac.currentTime); tone.frequency.setTargetAtTime(v ? 480 : 20000, ac.currentTime, v ? 0.12 : 0.2); },
    get on() { return on; }, set on(v) { on = v; if (bed) v ? hearth() : bed.pause(); if (out) out.gain.setTargetAtTime(v ? 0.9 : 0, ac.currentTime, 0.05); }, get music() { return music; }, set music(v) { music = v; if (mg) mg.gain.setTargetAtTime(v ? 0.78 : 0, ac.currentTime, 0.1); },
    rest(v) { if (!ac) return; if (v) { ac.suspend(); bed?.pause(); } else { ac.resume().catch(() => {}); clockAt = askedAt = 0; try { hearth(); } catch {} } }, get state() { return { ready: !!track, part: now?.name, time: ac?.currentTime }; }, get bed() { return bed; },
    // What the sound is doing, for `?sound` in the address.
    get report() { let level = 0; if (ear) { const f = new Float32Array(2048); ear.getFloatTimeDomainData(f); for (const v of f) level = Math.max(level, Math.abs(v)); } return [`sound ${on ? 'on' : 'off'}, music ${music ? 'on' : 'off'}`, `context ${ac?.state ?? 'none'} ${ac ? ac.sampleRate + ' ' + ac.currentTime.toFixed(1) : ''}`, `level ${level.toFixed(3)}, playing ${now?.name ?? 'nothing'}, voices ${voices}`, `track ${track ? 'ready' : 'no'}`, `bed ${bed ? (bed.paused ? 'paused' : 'playing') + ' ' + bed.currentTime.toFixed(1) + ' ' + (bed.error?.message ?? '') : 'none'}`, `session ${navigator.audioSession ? navigator.audioSession.type + ' ' + (navigator.audioSession.state ?? '') : 'none'}`, `trouble ${trouble || 'none'}`]; },
  };
}
