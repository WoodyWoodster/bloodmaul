// The bridge to the Blood module: hands over buffers, reads numbers back.
export async function wake(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports; e.__wasm_call_ctors?.();
  const P = n => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) throw new Error('out of memory'); return p; };
  const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n), u32 = (p, n) => new Uint32Array(e.memory.buffer, p, n), u8 = (p, n) => new Uint8Array(e.memory.buffer, p, n);
  const MAX = 14000, N = e.bm_models();
  const pInst = P(MAX * 48), pRuns = P(N * 8), pMarks = P(6000 * 48), pMats = P(256), pHud = P(256), pCue = P(1024), pStain = P(260 * 380 * 2), pWave = P(64);
  const scratch = (bytes, f) => { const p = P(bytes), r = f(p); e.blood_free(p, bytes); return r; };
  return {
    e,
    models() {
      const first = [], sizes = [], parts = []; let at = 0;
      scratch(12 * 4 * 110000, p => { for (let i = 0; i < N; i++) { const n = e.bm_model(i, p, 12 * 110000); first.push(at); sizes.push(n); at += n; parts.push(f32(p, n * 12).slice()); } });
      const data = new Float32Array(at * 12); let o = 0; for (const q of parts) { data.set(q, o); o += q.length; }
      return { count: N, first, sizes, data };
    },
    snow: () => scratch(262144, p => { e.bm_snow(p, 262144); return u8(p, 262144).slice(); }),
    catalog: () => scratch(24000, p => JSON.parse(new TextDecoder().decode(u8(p, e.bm_catalog(p, 24000)).slice()))),
    portrait(kind, level) { e.bm_portrait(kind, level, pInst, MAX * 12, pRuns, N * 2); return { inst: f32(pInst, 144).slice(), runs: u32(pRuns, N * 2).slice() }; },
    frame(h, t) { const marks = e.bm_frame(h, t, pInst, MAX * 12, pRuns, N * 2, pMarks, 72000, pMats, 64); return { marks, inst: f32(pInst, MAX * 12), runs: u32(pRuns, N * 2), mark: f32(pMarks, 72000), mats: f32(pMats, 64) }; },
    hud(h, cell) { e.bm_hud(h, cell, pHud, 64); return f32(pHud, 64); },
    stain(h, side) { e.bm_stain(h, side, pStain, 197600); return u8(pStain, 197600); },
    cues(h) { const n = e.bm_cues(h, pCue, 256), a = f32(pCue, 256), r = []; for (let i = 0; i < n; i++) r.push([a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]]); return r; },
    wave(seed, n) { e.bm_wave(seed, n, pWave, 16); const a = f32(pWave, 4); return { kind: a[0], elem: a[1], count: a[2], hp: a[3] }; },
    log: h => scratch(4 * 60000, p => Array.from(u32(p, e.bm_log(h, p, 60000)))),
    replay: (mode, seed, hard, tick, log) => scratch(4 * Math.max(log.length, 1), p => { u32(p, log.length).set(log); return e.bm_replay(mode, seed, hard, tick, p, log.length); }),
    effect: (id, sr) => scratch(4 * sr * 5, p => { const n = e.bm_effect(id, sr, p, sr * 5); return f32(p, n).slice(); }),
    room: sr => { const n = Math.floor(sr * 2.2) * 2; return scratch(4 * n, p => { e.bm_room(sr, p, n); return f32(p, n).slice(); }); },
    music(h, heat, n) { this.pm ??= P(n * 8); e.bm_music(h, heat, this.pm, n * 2); return f32(this.pm, n * 2); },
  };
}
