// Cut every fine sculpt down to size and pack them into the one script the page loads for them.
import { execFileSync as x } from 'child_process'; import fs from 'fs'; import zlib from 'zlib';
import { MeshoptEncoder as E, MeshoptDecoder as D } from 'meshoptimizer';
// A model that wasn't sculpted again keeps the shape it was last shipped with.
const had = new Map(); await D.ready;
if (fs.existsSync('web/flesh.js')) {
  const b = zlib.gunzipSync(Buffer.from(/'([^']+)'/.exec(fs.readFileSync('web/flesh.js', 'utf8'))[1], 'base64')); let o = 4;
  for (let i = b.readUInt32LE(0); i > 0; i--) { const [m, nv, ni, a, c] = [0, 4, 8, 12, 16].map(k => b.readUInt32LE(o + k)), up = q => q + (4 - q % 4) % 4; had.set(m, { ni, part: b.subarray(o, o + 20 + up(a) + up(c)) }); o += 20 + up(a) + up(c); }
}
const G = 'cast/', out = [], add = (m, f, t) => { const p = G + f + '.pack'; if (!fs.existsSync(p)) { if (had.has(m)) out.push([m, null]); else console.log('missing', f); return; } const d = `cast/_${m}.bin`; if (!process.env.KEEP || !fs.existsSync(d)) x('node', ['tools/slim.mjs', p, d, String(t)]); out.push([m, d]); };
// demons: one up close, one for a crowd
[[0, 18000, 3200], [1, 16000, 2600], [2, 9000, 2100], [3, 34000, 7000], [4, 9000, 1500], [5, 8000, 1800], [6, 5000, 1200], [7, 7000, 1500], [9, 44000, 13000], [10, 50000, 10000], [11, 52000, 8000]].forEach(([k, a, b]) => { add(k, 'demon' + k, a); add(12 + k, 'demon' + k, b); });
// and one for when the whole map is in view
[600, 560, 520, 1100, 420, 480, 360, 420, 2600, 2400, 2000, 1800].forEach((t, k) => { if (k !== 4 && k !== 2) add(24 + k, 'demon' + k, t); });
add(8, 'demon8', 70000); add(20, 'demon8', 14000);
for (let l = 1; l < 4; l++) { add(35 + l, 'plinth' + l, 4200); add(86 + l, 'plinth' + l, 1300); }
for (let k = 0; k < 24; k++) { add(39 + k, 'trunk' + k, 4800); add(90 + k, 'trunk' + k, 1400); if (k % 4) { add(63 + k, 'head' + k, 4800); add(114 + k, 'head' + k, 1400); } }
add(140, 'heart0', 16000);
for (const [i, t] of [[2, 1900], [3, 1500], [4, 1100], [5, 1700], [6, 1100], [7, 4500], [8, 9000], [9, 9000], [10, 2000], [11, 2800], [19, 5000], [20, 7000], [21, 900], [22, 4000]]) add(141 + i, 'prop' + i, t);
for (const [i, t] of [[138, 260], [139, 1400], [167, 300], [168, 5000], [169, 5000]]) add(i, 'odd' + i, t);
for (let i = 0; i < 15; i++) { add(170 + i, 'crown' + i, 5800); add(185 + i, 'crown' + i, 1500); }
await E.ready;
// Corners to a quarter of a millimeter, then each stream coded for what it is, then the lot zipped.
const parts = [Buffer.from(new Uint32Array([out.length]).buffer)]; let raw = 0, tri = 0;
for (const [m, d] of out) {
  if (!d) { const h = had.get(m); parts.push(h.part); tri += h.ni / 3; continue; }
  const b = fs.readFileSync(d); raw += b.length; const nv = b.readUInt32LE(0), ni = b.readUInt32LE(4), a = b.buffer.slice(b.byteOffset + 8, b.byteOffset + b.length), F = new Float32Array(a, 0, nv * 6), I = new Uint32Array(a, nv * 24, ni); tri += ni / 3;
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) F[i * 6 + k] = Math.round(F[i * 6 + k] * 4096) / 4096;
  const v = Buffer.from(E.encodeVertexBuffer(new Uint8Array(a, 0, nv * 24), nv, 24)), x = Buffer.from(E.encodeIndexBuffer(new Uint8Array(a.slice(nv * 24, nv * 24 + ni * 4)), ni, 4));
  const pad = q => Buffer.concat([q, Buffer.alloc((4 - q.length % 4) % 4)]); parts.push(Buffer.from(new Uint32Array([m, nv, ni, v.length, x.length]).buffer), pad(v), pad(x));
}
const all = Buffer.concat(parts), z = zlib.gzipSync(all, { level: 9 }); console.log(out.length, 'models', tri, 'tris', raw, '->', all.length, '->', z.length);
fs.writeFileSync('web/flesh.js', "// The fine sculpts, cast from src/*.blood and cut down for the screen.\nexport const FLESH = '" + z.toString('base64') + "';\n");
