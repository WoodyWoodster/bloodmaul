// film sculpt -> game mesh: fewer triangles, spent where the surface turns, the color changes or the eye goes
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer'; import fs from 'fs'; import zlib from 'zlib';
const [, , src, dst, tris] = process.argv; await S.ready; await E.ready; S.useExperimentalFeatures = true;
const b = fs.readFileSync(src), nv = b.readUInt32LE(0), ni = b.readUInt32LE(4), a = b.buffer.slice(b.byteOffset + 8, b.byteOffset + b.length);
const V = new Uint32Array(a, 0, nv * 6), I = new Uint32Array(a, nv * 24, ni), F = new Float32Array(a, 0, nv * 6), A = new Float32Array(nv * 6), P = new Float32Array(nv * 3);
const s8 = x => (x << 24 >> 24) / 127; for (let i = 0; i < nv; i++) { P.set(F.subarray(i * 6, i * 6 + 3), i * 3); const n = V[i * 6 + 3], c = V[i * 6 + 4]; A.set([s8(n), s8(n >> 8), s8(n >> 16), (c & 255) / 255, (c >> 8 & 255) / 255, (c >> 16 & 255) / 255], i * 6); }
const cut = how => S.simplifyWithAttributes(I, P, 3, A, 6, [.32, .32, .32, .22, .22, .22], null, Math.min(tris * 3, ni), 1, how);
let [x, err] = cut(['Prune']); if (x.length < tris * 0.9) [x, err] = cut([]); // a heap of loose pieces: leave them all in
console.log('tris', x.length / 3, 'error', err.toFixed(5));
x = x.slice(); const [remap, n] = E.reorderMesh(x, true, true); const O = new Uint32Array(n * 6); for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) O.set(V.subarray(i * 6, i * 6 + 6), remap[i] * 6);
const out = Buffer.concat([Buffer.from(new Uint32Array([n, x.length]).buffer), Buffer.from(O.buffer), Buffer.from(x.buffer, x.byteOffset, x.byteLength)]); fs.writeFileSync(dst, out); console.log(n, 'verts', out.length, 'bytes', zlib.gzipSync(out).length, 'gz');
