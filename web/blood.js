// The bridge to the Blood module: hands over buffers, reads numbers back.
export async function wake(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports; e.__wasm_call_ctors?.();
  const P = n => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) throw new Error('out of memory'); return p; };
  const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n), u32 = (p, n) => new Uint32Array(e.memory.buffer, p, n), u8 = (p, n) => new Uint8Array(e.memory.buffer, p, n);
  const MAX = 14000, N = e.bm_models(), LIGHT = 60 * 92 * 3;
  const pInst = P(MAX * 64), pRuns = P(N * 8), pMarks = P(6000 * 48), pMats = P(512), pHud = P(256), pCue = P(1024), pStain = P(260 * 440 * 2), pWave = P(64), pLight = P(LIGHT * 4);
  const scratch = (bytes, f) => { const p = P(bytes), r = f(p); e.blood_free(p, bytes); return r; };
  return {
    e, models: null, surfaces: [], poses: null,
    // Sculpt everything, giving the page a moment to breathe whenever a slice of time is up.
    async cast(progress) {
      const V = 24 * 40000, I = 4 * 200000, pv = P(V), pi = P(I), pz = P(8), first = [], sizes = [], vs = [], is = []; let nv = 0, ni = 0, t = performance.now();
      for (let m = 0; m < N; m++) {
        e.bm_cast(m, pv, V / 4, pi, I / 4, pz, 2); const [v, n] = u32(pz, 2), x = u32(pi, n).slice(); for (let k = 0; k < n; k++) x[k] += nv;
        vs.push(u8(pv, v * 24).slice()); is.push(x); first.push(ni); sizes.push(n); nv += v; ni += n;
        if (performance.now() - t > 40) { progress((m + 1) / N); await new Promise(r => setTimeout(r)); t = performance.now(); }
      }
      const verts = new Uint8Array(nv * 24), index = new Uint32Array(ni); let o = 0; for (const q of vs) { verts.set(q, o); o += q.length; } o = 0; for (const q of is) { index.set(q, o); o += q.length; }
      e.blood_free(pv, V); e.blood_free(pi, I); e.blood_free(pz, 8); this.models = { count: N, first, sizes, verts, index };
      this.poses = scratch(4 * 288 * 1400, p => f32(p, e.bm_poses(p, 288 * 1400)).slice());
      for (let l = 0; l < 10; l++) this.surfaces.push(scratch(262144, p => { e.bm_surface(l, p, 262144); return u8(p, 262144).slice(); }));
    },
    // One of Blood's springs as a CSS timing, so the page moves the way the field does.
    ease: id => scratch(4 * 40, p => { const s = e.bm_ease(id, p, 40); return { ms: Math.round(s * 1000), css: 'linear(0,' + [...f32(p, 40)].map((v, i) => i === 39 ? 1 : +v.toFixed(3)).join() + ')' }; }),
    catalog: () => scratch(24000, p => JSON.parse(new TextDecoder().decode(u8(p, e.bm_catalog(p, 24000)).slice()))),
    portrait(kind, level) { e.bm_portrait(kind, level, pInst, MAX * 16, pRuns, N * 2); return { inst: f32(pInst, 160).slice(), runs: u32(pRuns, N * 2).slice() }; },
    frame(h, me, t, dt, fine) { const marks = e.bm_frame(h, me, t, dt, fine, pInst, MAX * 16, pRuns, N * 2, pMarks, 72000, pMats, 128, pLight, LIGHT); return { marks, side: f32(pMats, 128)[38], inst: f32(pInst, MAX * 16), runs: u32(pRuns, N * 2), mark: f32(pMarks, 72000), mats: f32(pMats, 128), light: f32(pLight, LIGHT) }; },
    hud(h, me, cell) { e.bm_hud(h, me, cell, pHud, 64); return f32(pHud, 64); },
    party: (mode, seed, hard, me, joining, seats) => scratch(64, p => { u32(p, seats.length).set(seats); return e.bm_party(mode, seed, hard, me, joining ? 1 : 0, p, seats.length); }),
    watch: (mode, seed, hard, seats) => scratch(64, p => { u32(p, seats.length).set(seats); return e.bm_watch(mode, seed, hard, p, seats.length); }),
    paving: (n, war) => scratch(240 * 456 * 4, p => { e.bm_paving(n, war ? 1 : 0, p, 240 * 456 * 4); return u8(p, 240 * 456 * 4).slice(); }),
    table(h) { this.pt ??= P(352); e.bm_table(h, this.pt, 88); return f32(this.pt, 88).slice(); },
    // Packets travel as text.
    pack(h) { this.pp ??= P(2400); const n = e.bm_pack(h, this.pp, 600); let s = ''; for (const c of u8(this.pp, n * 4)) s += String.fromCharCode(c); return btoa(s); },
    hear(h, seat, d) { let s; try { s = atob(d); } catch { return; } const n = s.length >> 2; if (!n || n > 600) return; this.ph ??= P(2400); const b = u8(this.ph, n * 4); for (let i = 0; i < n * 4; i++) b[i] = s.charCodeAt(i); e.bm_hear(h, seat, this.ph, n); },
    stain(h, side) { e.bm_stain(h, side, pStain, 228800); return u8(pStain, 228800); },
    cues(h) { const n = e.bm_cues(h, pCue, 256), a = f32(pCue, 256), r = []; for (let i = 0; i < n; i++) r.push([a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]]); return r; },
    wave(h, who, n) { e.bm_wave(h, who, n, pWave, 16); const a = f32(pWave, 4); return { kind: a[0], elem: a[1], count: a[2], hp: a[3] }; },
    // How a finished run is scored, or null while it is still going.
    score: h => scratch(32, p => { if (!e.bm_score(h, p, 7)) return null; const [won, levels, lives, kills, seconds] = u32(p, 7); return { won, levels, lives, kills, seconds }; }),
    log: h => scratch(4 * 60000, p => Array.from(u32(p, e.bm_log(h, p, 60000)))),
    replay: (mode, seed, hard, tick, log) => scratch(4 * Math.max(log.length, 1), p => { u32(p, log.length).set(log); return e.bm_replay(mode, seed, hard, tick, p, log.length); }),
    effect: (id, sr) => scratch(4 * sr * 6, p => { const n = e.bm_effect(id, sr, p, sr * 6); return f32(p, n).slice(); }),
    room: sr => { const n = Math.floor(sr * 2.2) * 2; return scratch(4 * n, p => { e.bm_room(sr, p, n); return f32(p, n).slice(); }); },
bed: sr => { const n = Math.floor(sr * 9) * 2; return scratch(4 * n, p => { e.bm_bed(sr, p, n); return f32(p, n).slice(); }); },
  };
}
