// The drawing half of the host. Blood decides what to draw, where, in which pose and how it is
// lit; this file only feeds its numbers to the GPU. No engine, no libraries.
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform mat4 uCam, uSun; uniform vec3 uEye, uL; uniform float uTime, uDirect;
// Where the haze and the light on the ground lie: a place, then how far they reach.
uniform vec4 uFoc, uLamp; uniform float uMist;
// The map: floor, wilds, road, and how much light gets past what stands there.
uniform sampler2D uPave;
vec4 lie(vec2 q) { return textureLod(uPave, (q + 16.0) / vec2(80.0, 152.0), 0.0); }
uniform sampler2DShadow uShade; uniform sampler2D uLight; uniform sampler2DArray uTile;
const vec3 BAD = vec3(0.0);
const vec3 MOON = vec3(0.86, 0.99, 1.30), SKY = vec3(0.060, 0.076, 0.128), BOUNCE = vec3(0.045, 0.036, 0.050), FOG = vec3(0.030, 0.034, 0.060);
#ifdef FRAG
const vec2 DISC[9] = vec2[9](vec2(0.0), vec2(0.92, 0.12), vec2(-0.90, 0.24), vec2(0.18, 0.95), vec2(-0.10, -0.94), vec2(0.50, -0.42), vec2(-0.48, -0.44), vec2(0.46, 0.50), vec2(-0.44, 0.52));
float shade(vec3 w, float nl) {
  if (uDirect > 0.5) return 1.0;
  vec4 s = uSun * vec4(w, 1.0); vec3 p = s.xyz * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
  p.z -= 0.0007 + 0.0022 * (1.0 - nl);
  float e = 1.0 / float(textureSize(uShade, 0).x), a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), c = cos(a), q = sin(a), t = 0.0; mat2 turn = mat2(c, q, -q, c);
  // The edge is sharp where a thing stands and spreads as its shadow falls further away. A tap a
  // little nearer the moon tells the two apart.
  float far = 1.0 - texture(uShade, p - vec3(0.0, 0.0, 0.022)), wide = mix(1.1, 2.3, far) * e;
  for (int i = 0; i < 9; i++) t += texture(uShade, p + vec3(turn * DISC[i] * wide, 0.0));
  return t / 9.0;
}
#endif
vec3 lampAt(vec2 q) { return textureLod(uLight, (q - uLamp.xy) * uLamp.zw, 0.0).rgb; }
vec3 calm(vec3 l) { float m = max(l.r, max(l.g, l.b)); return l / (1.0 + m * 0.32); }
// Firelight: brighter on the side that faces it, fading with height.
vec3 lamps(vec3 w, vec3 n) {
  if (uDirect > 0.5) return vec3(1.0, 0.42, 0.16) * 1.9 * max(dot(n, vec3(0.80, 0.10, 0.58)), 0.0);
  vec3 a = lampAt(w.xz + n.xz * 0.55), b = lampAt(w.xz - n.xz * 0.55);
  return calm(max(a * 1.35 - b * 0.35, a * 0.25)) * exp(-max(w.y - 0.7, 0.0) * 0.55) * (0.8 + 0.2 * n.y);
}
// Mist: thin, close to the ground, drifting with the wind, and lit by whatever burns in it.
vec3 mist(vec3 c, vec3 w) {
  vec2 q = w.xz + vec2(uTime * 0.23, uTime * 0.10); float d = textureLod(uTile, vec3(q * 0.021, 9.0), 2.0).r * 0.6 + textureLod(uTile, vec3(q.yx * 0.052 - uTime * 0.004, 9.0), 1.0).r * 0.4;
  float f = smoothstep(0.462, 0.535, d) * exp(-max(w.y, 0.0) * 1.7) * 0.34 * uMist; vec3 l = lampAt(w.xz); l /= 1.0 + max(l.r, max(l.g, l.b)) * 0.8;
  return mix(c, vec3(0.105, 0.128, 0.185) + l * 0.34, f);
}
vec3 haze(vec3 c, vec3 w) {
  if (uDirect > 0.5) return c;
  c = mist(c, w);
  vec2 d = (w.xz - uFoc.xy) / vec2(1.0, 1.3) / uFoc.z;
  float f = max(smoothstep(9.0, 19.0, length(d)), lie(w.xz).g * 0.95);
  return mix(c, FOG, f * 0.96);
}
// Microfacet shine: rough stone hardly glints, wet meat and iron do.
float ggx(float nh, float nv, float nl, float r) { float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; float k = (r + 1.0); k = k * k * 0.125; return a2 / (3.1416 * d * d) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); }
vec3 tone(vec3 c) { c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;
const MOVE = `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec4 aCol; layout(location=3) in uvec4 aBone;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iD; layout(location=8) in vec4 iE;
uniform highp sampler2D uPose; uniform float uCheap;
mat4x3 bone(uint b, int row) { int x = int(b) * 3; vec4 p = texelFetch(uPose, ivec2(x, row), 0), q = texelFetch(uPose, ivec2(x + 1, row), 0), r = texelFetch(uPose, ivec2(x + 2, row), 0);
  return mat4x3(p.x, q.x, r.x, p.y, q.y, r.y, p.z, q.z, r.z, p.w, q.w, r.w); }
mat4x3 lerp(mat4x3 a, mat4x3 b, float t) { return mat4x3(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
// Rest pose to world: where the point goes, and how its axes turned.
void pose(out vec3 p, out mat3 m) {
  p = aPos; m = mat3(1.0); vec3 n = aNor.xyz; uint b = aBone.y; float t = uTime + iD.w;
  if (iB.z >= 0.0 && b < 200u) {
    // The top of the second bone's number says which breakable piece this belongs to.
    uint g = aBone.z >> 5, c = aBone.z & 31u;
    if (iE.w > 0.5 ? float(g) != iE.w : g > 0u && iE.z > float(g) * 0.125) { p = vec3(0.0, -40.0, 0.0); return; }
    int f = int(iB.z); mat4x3 k = bone(b, f);
    if (uCheap < 0.5) {
      float u = fract(iB.z), w = float(aBone.w) / 255.0; k = lerp(k, bone(b, f + 1), u); if (w > 0.02) k = lerp(k, lerp(bone(c, f), bone(c, f + 1), u), w);
      if (iE.w < 0.5 && iE.y > 0.004) {
        int q = int(iE.x); float z = fract(iE.x); mat4x3 e = lerp(bone(b, q), bone(b, q + 1), z); if (w > 0.02) e = lerp(e, lerp(bone(c, q), bone(c, q + 1), z), w);
        k = lerp(k, e, iE.y);
      }
    }
    p = k * vec4(p, 1.0); m = mat3(k[0], k[1], k[2]);
    if (iE.w > 0.5) { // Loose in the air: turning over its own middle.
      vec3 o = k * vec4(iC.rgb, 1.0), a = vec3(0.89, 0.28, 0.36), d = p - o; float s = sin(iE.x), h = cos(iE.x); p = o + d * h + cross(a, d) * s + a * dot(a, d) * (1.0 - h);
      for (int i = 0; i < 3; i++) m[i] = m[i] * h + cross(a, m[i]) * s + a * dot(a, m[i]) * (1.0 - h);
    }
  } else if (b >= 200u) {
    if (b == 201u) { m = rotY(t * 1.1); p = m * p; }
    else if (b == 206u) { m = rotY(-t * 1.7); p = m * p; }
    else if (b == 207u) { m = rotY(t * 3.4); p = m * p; }
    if (b == 202u || b == 201u || b >= 206u) p.y += sin(t * 2.1 + float(b)) * 0.03;
    if (b == 204u) { float k; if (iB.z < -9.0) k = -10.0 - iB.z; else { float u = fract(t * 1.2); k = exp(-(u - 0.08) * (u - 0.08) * 260.0) + 0.65 * exp(-(u - 0.3) * (u - 0.3) * 260.0); } p += n * k * (iB.z < -9.0 ? 0.045 : 0.018); }
  }
  // Cloth hangs from its top edge, and the wind runs down it.
  if (b == 208u) { float k = float(aBone.w) / 255.0, a = t * 2.6 - k * 4.2 + p.x * 1.6; p.z += k * (0.05 + 0.15 * sin(a) + 0.05 * sin(a * 2.3 + 1.0)); p.x += k * 0.05 * sin(a * 0.7); m = mat3(1.0, 0.0, -0.24 * k * cos(a), 0.0, 1.0, 0.0, 0.24 * k * cos(a), 0.0, 1.0); }
  else if (iB.z == -2.0 && aBone.x == 5u) p.xz += vec2(sin(t * 0.9 + p.y), cos(t * 0.7 + p.y * 1.3)) * 0.014 * p.y;
  p.y *= iB.y; p *= iB.x; p.xz += iD.xy * p.y;
  mat3 r = rotY(iA.w); p = r * p; p += iA.xyz; m = r * m;
}`;
const V_BODY = COMMON + MOVE + `
out vec3 vW, vL, vX, vY, vM; flat out uint vMat; out vec4 vC; out float vAO; flat out vec4 vI; flat out vec3 vT; flat out float vCast, vH;
void main() { vec3 p; mat3 m; pose(p, m); p.xz -= vec2(0.0); vW = p; vL = aPos; vX = m[0]; vY = m[1]; vM = aNor.xyz; vC = vec4(aCol.rgb * aCol.rgb, aCol.a > 0.998 ? -1.0 : aCol.a * 4.0); vAO = aNor.w; vMat = aBone.x;
  vI = vec4(iB.w, iC.w, iD.z, iB.z); vT = iC.rgb; vH = iB.z >= 0.0 && iE.w < 0.5 ? iE.z : 0.0; vCast = aBone.y == 205u ? 1.0 : aBone.y == 208u ? -1.0 : 0.0; gl_Position = uCam * vec4(p, 1.0); }`;
const F_BODY = COMMON + `
in vec3 vW, vL, vX, vY, vM; flat in uint vMat; in vec4 vC; in float vAO; flat in vec4 vI; flat in vec3 vT; flat in float vCast, vH; out vec4 o;
// Tile size, how deep its relief is, metalness, roughness scale. One row a material, in Blood's order.
const vec4 STUFF[10] = vec4[10](vec4(1.05, 1.0, 0.0, 1.0), vec4(1.5, 0.8, 0.0, 0.85), vec4(2.6, 0.75, 0.0, 0.92), vec4(1.7, 0.6, 0.88, 0.85), vec4(1.6, 1.0, 0.0, 1.0),
  vec4(2.1, 0.9, 0.0, 1.0), vec4(1.1, 0.45, 0.0, 1.0), vec4(1.9, 1.0, 0.0, 0.85), vec4(2.3, 0.4, 0.95, 0.7), vec4(0.6, 0.0, 0.0, 0.4));
void main() {
  if (vI.y < -0.5) { vec2 g = floor(gl_FragCoord.xy); if (mod(g.x + g.y, 2.0) < 0.5) discard; }
  vec4 st = STUFF[vMat]; vec3 rn = normalize(vM), w3 = pow(abs(rn), vec3(5.0)); w3 /= w3.x + w3.y + w3.z;
  // Small creatures have finer skin than their masters.
  vec3 q = vL * st.x * (vMat == 2u && vI.w >= 0.0 && vI.w < 680.0 ? 2.1 : 1.0); float lod = log2(max(length(fwidth(q)) * 256.0 * 0.72, 1.0)), lay = vMat == 8u ? 3.0 : float(vMat);
  // Wrap the tile on from three sides, bending the surface by its slope.
  vec4 t = vec4(0.0); vec3 bend = vec3(0.0);
  if (w3.x > 0.08) { vec4 s = textureLod(uTile, vec3(q.zy, lay), lod); t += s * w3.x; bend += vec3(0.0, s.z - 0.5, s.y - 0.5) * w3.x; }
  if (w3.y > 0.08) { vec4 s = textureLod(uTile, vec3(q.xz, lay), lod); t += s * w3.y; bend += vec3(s.y - 0.5, 0.0, s.z - 0.5) * w3.y; }
  if (w3.z > 0.08) { vec4 s = textureLod(uTile, vec3(q.xy, lay), lod); t += s * w3.z; bend += vec3(s.y - 0.5, s.z - 0.5, 0.0) * w3.z; }
  rn = normalize(rn + bend * 2.3 * st.y); mat3 m = mat3(vX, vY, cross(vX, vY)); vec3 n = normalize(m * rn), v = normalize(uEye - vW); if (uDirect > 0.5) v = normalize(vec3(0.0, 0.42, 1.0));
  float ao = clamp(vAO * 1.02, 0.0, 1.0); ao *= ao; float metal = st.z, rough = clamp(t.a * st.w, 0.09, 1.0);
  vec3 alb = vC.rgb * t.r * 2.0, glow = vec3(0.0);
  if (vMat == 9u) { alb = vC.rgb * 0.5; rough = 0.16; }
  if (vC.a < -0.5) { alb = vT * 0.2; glow = vT * 1.25; } else glow = vC.rgb * vC.a;
  if (vMat == 6u) {
    // Ice: look through the face at what is caught inside it, three depths down. Cracks are thin bright sheets, and cloud hangs in the middle.
    vec3 r = transpose(m) * refract(-v, n, 0.76), c = vec3(0.0); float white = 0.0, thick = 0.0;
    for (int i = 0; i < 3; i++) {
      float d = 0.035 + 0.075 * float(i); vec3 p = vL + r * d; float a = textureLod(uTile, vec3(p.xy * 1.3 + p.z * 0.7, 6.0), 2.5).r, b = textureLod(uTile, vec3(p.zy * 1.9 - p.x * 0.6, 0.0), 2.0).r;
      float s = dot(p, vec3(7.1, 4.3, -5.7)) + a * 3.2, q = dot(p, vec3(-4.9, 6.7, 6.1)) + b * 2.6;
      white += (smoothstep(0.955, 1.0, sin(s * 2.1)) * b + smoothstep(0.965, 1.0, sin(q * 2.7)) * a) * (0.95 - 0.25 * float(i)); thick += smoothstep(0.42, 0.66, a * 0.55 + b * 0.45);
    }
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0); vec3 deep = vC.rgb * vC.rgb * 1.15 + vec3(0.004, 0.014, 0.030);
    alb = mix(deep, vC.rgb * 1.25 + 0.06, clamp(white * 0.62 + thick * 0.13, 0.0, 1.0)); rough = mix(0.10, 0.40, clamp(thick * 0.3, 0.0, 1.0)); rough = mix(rough, 0.6, smoothstep(0.55, 0.75, t.r));
    glow += vC.rgb * (rim * 0.40 + white * 0.10 + pow(max(dot(-v, uL), 0.0), 3.0) * 0.5);
  }
  if (vMat == 5u && vCast < -0.5) {
    // Woven, worn thin, and eaten away at the foot.
    float hole = textureLod(uTile, vec3(vL.xy * 0.62, 1.0), 1.0).r * 0.6 + textureLod(uTile, vec3(vL.yx * 1.7 + 0.3, 5.0), 1.0).r * 0.4; if (hole < smoothstep(1.75, 0.85, vL.y) * 0.44 - 0.06) discard;
    vec2 w = vL.xy * 210.0; float far = clamp(1.0 - length(fwidth(w)) * 0.45, 0.0, 1.0), k = (sin(w.x) * sin(w.y) * 0.5 + 0.5) * far + 0.5 * (1.0 - far); n = normalize(vM); n = normalize(m * normalize(n + bend * 0.7));
    alb = vC.rgb * (0.62 + 0.55 * k) * (0.72 + 0.55 * hole); rough = 0.86; alb = mix(alb, vC.rgb * 0.22 + vec3(0.012, 0.008, 0.007), smoothstep(0.52, 0.30, hole) * 0.8);
  }
  if (vCast > 0.5) { vec2 d = vL.xy - vec2(0.0, 1.12); float r = length(d * vec2(1.0, 0.9)), a = atan(d.y, d.x);
    float k = sin(a * 3.0 + r * 9.0 - uTime * 3.4) * 0.5 + 0.5; k *= sin(a * 5.0 - r * 14.0 + uTime * 2.2) * 0.5 + 0.7;
    glow = mix(vec3(0.02, 0.0, 0.003), vec3(1.5, 0.03, 0.05), k * smoothstep(0.05, 0.7, r)) + vec3(1.7, 0.16, 0.08) * smoothstep(0.82, 1.1, r); alb = vec3(0.0); ao = 1.0; }
  // Snow settles on what faces up, thickest where the surface is rough.
  float snow = 0.0; if (vI.w < -1.5 && vI.w > -9.0 && vMat != 9u && vMat != 7u) { snow = smoothstep(0.46, 0.60, n.y + (t.r - 0.5) * 0.9 + (textureLod(uTile, vec3(vW.xz * 0.9, 9.0), 2.0).r - 0.47) * 3.2) * 0.92; if (vMat == 5u) snow *= vCast < -0.5 ? 0.0 : 0.16; n = normalize(mix(n, normalize(m * normalize(vM)), snow * 0.8)); alb = mix(alb, vec3(0.62, 0.66, 0.74), snow); rough = mix(rough, 0.75, snow); metal *= 1.0 - snow; }
  // Hurt, it opens up: the low places in the skin go first, wet inside and dark round the edge.
  if (vH > 0.04 && (vMat == 2u || vMat == 5u)) {
    bool big = vI.w >= 680.0; vec3 y = vL * (big ? 7.0 : 17.0); y += 0.55 * sin(y.yzx * 2.3 + 1.1); float f = 0.5 + 0.23 * (sin(y.x + 2.1 * sin(y.z * 0.8 + y.y * 0.5)) + sin(y.y * 1.1 + 1.7 * sin(y.x * 0.9 - y.z)));
    // Torn along the grain of the skin, so the edge is ragged and flaps are left standing.
    f = f * 0.60 + (1.0 - t.r) * 0.62 - 0.05; float e = 1.02 - vH * 0.52, k = smoothstep(e - 0.022, e + 0.022, f), rim = smoothstep(e - 0.13, e - 0.01, f) * (1.0 - k), deep = smoothstep(e, e + 0.24, f);
    vec3 meat = mix(vec3(0.300, 0.010, 0.012), vec3(0.075, 0.002, 0.003), deep); meat = mix(meat, vec3(0.52, 0.17, 0.11), smoothstep(0.58, 0.82, t.r) * 0.6);
    alb = mix(alb * (1.0 - 0.72 * rim), meat, k); rough = mix(mix(rough, 0.42, rim), 0.15 + 0.22 * t.r, k); ao *= 1.0 - 0.5 * deep;
  }
  float chill = max(vI.y, 0.0); alb = mix(alb, vec3(0.30, 0.52, 0.72) * (0.6 + t.r * 0.8), chill * 0.8); rough = mix(rough, 0.18, chill * 0.7); metal *= 1.0 - chill;
  // Blood thrown over a tower runs and dries.
  float gore = max(-vI.z, 0.0); if (gore > 0.0 && vMat != 9u) { float k = smoothstep(0.78 - gore * 0.5, 0.86 - gore * 0.46, t.r * 0.62 + 0.38 * (0.5 + 0.5 * sin(vL.x * 13.0 + 2.0 * sin(vL.z * 9.0 + vL.y * 4.0)) * sin(vL.y * 11.0 + vL.z * 7.0))); alb = mix(alb, vec3(0.15, 0.004, 0.008), k); rough = mix(rough, 0.16, k); metal *= 1.0 - k; }
  float burnt = max(vI.z, 0.0); alb *= 1.0 - burnt * 0.85; if (burnt > 0.0) glow += vec3(1.5, 0.32, 0.04) * smoothstep(0.62, 0.8, t.r) * burnt * (0.7 + 0.3 * sin(uTime * 9.0 + vL.y * 20.0));
  float nl = max(dot(n, uL), 0.0), nv = max(dot(n, v), 0.02), s = shade(vW, nl); vec3 h = normalize(uL + v); float nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
  vec3 f0 = mix(vec3(0.045), alb, metal), dif = alb * (1.0 - metal), F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  vec3 lamp = lamps(vW, n), amb = mix(BOUNCE, SKY, n.y * 0.5 + 0.5) * (uDirect > 0.5 ? 2.2 : 1.0);
  // Light bleeds a little way round flesh.
  float soft = vCast < -0.5 ? 0.8 : vMat == 2u || vMat == 7u || vMat == 1u ? 0.22 : 0.0; float wrap = max((dot(n, uL) + soft) / (1.0 + soft), 0.0);
  // Light that goes in one side and comes out the other: thin and pale things glow against it.
  float thru = vMat == 6u ? 1.0 : vMat == 7u ? 0.42 : vMat == 2u ? 0.17 : vMat == 1u ? 0.14 : 0.0; vec3 deepc = vec3(0.0);
  if (thru > 0.0) { float back = pow(clamp(dot(v, -normalize(uL + n * 0.35)) * 0.5 + 0.55, 0.0, 1.0), 2.5) + 0.35 * pow(1.0 - nv, 2.0); vec3 stain = vMat == 6u ? (alb.r > alb.b ? vec3(1.0, 0.16, 0.18) : vec3(0.35, 0.75, 1.0)) : normalize(alb + 0.02) * vec3(1.2, 0.42, 0.36);
    deepc = stain * thru * (MOON * back * 0.30 * (0.3 + 0.7 * s) + (uDirect > 0.5 ? vec3(0.35) : lamps(vW - n * 0.5, -n)) * 0.42) * (0.35 + 0.65 * ao) * (vMat == 6u ? 0.8 : 0.9); }
  if (vI.w >= 0.0) { dif *= 1.45; dif += 0.012; }
  vec3 c = deepc + dif * (MOON * wrap * mix(s, 1.0, soft * 0.4) + (amb + lamp) * ao) + MOON * s * nl * F * min(ggx(nh, nv, max(nl, 0.05), rough), vMat == 5u ? 0.8 : 9.0);
  // What the surface reflects: the fires around it, and a slip of sky.
  vec3 r = reflect(-v, n), env; if (uDirect > 0.5) env = SKY * 2.5 * (r.y * 0.5 + 0.5) + vec3(1.0, 0.42, 0.16) * 1.6 * pow(max(dot(r, vec3(0.80, 0.10, 0.58)), 0.0), 4.0);
  else env = lamps(vW + vec3(r.x, 0.0, r.z) * (0.4 + rough * 0.5), r) * 0.75 + mix(BOUNCE, SKY * 1.7, r.y * 0.5 + 0.5);
  c += env * (f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0)) * ao * (1.0 - rough * 0.55) * (vMat == 5u ? 0.5 : 1.5);
  // A cold edge from the moon behind, so shapes read against the dark. Hair and cloth hardly take it.
  float rim = (vMat == 5u ? 0.28 : 1.0) * pow(1.0 - nv, 3.0) * smoothstep(-0.35, 0.6, dot(n, normalize(vec3(uL.x, 0.35, uL.z)))); c += rim * (vec3(0.20, 0.27, 0.42) * (vI.w >= 0.0 ? 2.7 : 0.5) + vec3(0.2, 0.5, 0.8) * chill) * ao;
  if (vI.w >= 0.0) c += vT * pow(1.0 - nv, 2.2) * 0.13;
  c += glow * (1.0 - burnt * 0.6) + vec3(1.2, 0.22, 0.14) * clamp(vI.x, 0.0, 1.4) * 0.42 * (0.3 + 0.7 * pow(1.0 - nv, 1.5)) * step(-0.5, vI.y);
  if (vI.y < -1.5) c = c * 0.3 + vec3(0.75, 0.015, 0.02); else if (vI.y < -0.5) c = c * 1.3 + vec3(0.05, 0.10, 0.18);
  c = haze(c, vW); if (!(dot(c, c) < 1e6)) c = vec3(BAD); o = uDirect > 0.5 ? vec4(tone(c * 1.15), 1.0) : vec4(c, 1.0);
}`;
const V_DARK = COMMON + MOVE + `
flat out float vG; void main() { vec3 p; mat3 m; pose(p, m); vG = min(iC.w, aBone.y == 205u ? -1.0 : 0.0); gl_Position = uSun * vec4(p, 1.0); }`;
const F_DARK = COMMON + `flat in float vG; void main() { if (vG < -0.5) discard; }`;
const F_LAND = COMMON + `
in vec3 vW, vL, vX, vY, vM; flat in uint vMat; in vec4 vC; in float vAO; flat in vec4 vI; flat in vec3 vT; flat in float vCast; out vec4 o;
uniform highp sampler2DArray uStain; uniform vec4 uPlan; uniform float uCols, uMine, uAt[15]; uniform vec4 uRing; uniform vec3 uCell; uniform float uGrid, uRich;
// How deep the snow lies over the ground, in meters: what shows between it is that far down.
const float DEEP = 0.075;
float hsh(uint i) { uint h = i * 374761393u + 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 65535u) / 65535.0; }
// The slab at a place: how far it is to the joint, and two numbers of its own.
vec3 slab(vec2 x) { vec2 u = x * vec2(0.25, 0.2) + vec2(0.02, 0.1); float row = floor(u.y * 5.0); vec2 l = vec2((u.x + hsh(uint(mod(row, 5.0)) * 17u + 3u)) * 4.0, u.y * 5.0), f = fract(l); l = floor(l); float one = fract(sin(dot(l, vec2(127.1, 311.7))) * 43758.5); return vec3(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y) * 0.8), one, fract(one * 91.7)); }
// The part of the snow's depth that changes over a hand's width.
float heap(vec2 x, float lod, float fine, float pav) {
  float b = textureLod(uTile, vec3(x * 0.029 + 0.21, 9.0), max(lod - 5.0, 0.0)).r, a = textureLod(uTile, vec3(x * 0.13, 9.0), max(lod - 2.9, 0.0)).r, c = textureLod(uTile, vec3(x.yx * 0.41 + 0.37, 9.0), max(lod - 1.3, 0.0)).r, d = textureLod(uTile, vec3(x * 1.35, 9.0), max(lod + 0.4, 0.0)).r, h = pav > 0.0 ? textureLod(uTile, vec3(x * vec2(0.25, 0.2) + vec2(0.02, 0.1), 8.0), max(lod - 2.0, 0.0)).r : 0.31; vec3 k = slab(x);
  return (b - 0.47) * 13.0 + (a - 0.47) * 5.0 + (c - 0.47) * 1.7 + (d - 0.47) * 1.5 * fine - pav * ((h * 2.0 - 0.62) * 0.5 + (k.z - 0.45) * 0.13 * smoothstep(0.02, 0.13, k.x) - smoothstep(0.12, 0.02, k.x) * 0.10);
}
void main() {
  // Whose field this is, and where on it. Fields lie on a grid, some squares of it empty.
  vec3 w = vW; vec2 sq = floor((w.xz + uPlan.zw) / uPlan.xy), q = w.xz - sq * uPlan.xy; float who = sq.x >= 0.0 && sq.x < uCols && sq.y >= 0.0 && sq.y < 5.0 ? uAt[int(min(sq.y * uCols + sq.x, 14.0))] : -1.0;
  vec2 fq = fwidth(w.xz); float fr = max(fq.x, fq.y);
  vec2 st = (q + 1.0) * 20.0 / vec2(260.0, 440.0), px = 1.5 / vec2(260.0, 440.0); vec2 m = vec2(0.0), slope = m;
  bool own = who >= 0.0, mine = own && abs(who - uMine) < 0.5; bool spots = own && all(greaterThan(st, vec2(0.0))) && all(lessThan(st, vec2(1.0)));
  if (spots) { m = texture(uStain, vec3(st, who)).rg; m *= smoothstep(20.95, 19.7, q.y); vec2 k = vec2(0.34, 0.5);
    slope = clamp(vec2(dot(k, texture(uStain, vec3(st + vec2(px.x, 0), who)).rg - texture(uStain, vec3(st - vec2(px.x, 0), who)).rg), dot(k, texture(uStain, vec3(st + vec2(0, px.y), who)).rg - texture(uStain, vec3(st - vec2(0, px.y), who)).rg)), -0.45, 0.45); }
  vec4 sn = texture(uTile, vec3(w.xz * 0.13, 9.0)), s2 = texture(uTile, vec3(w.zx * 0.41 + 0.37, 9.0)), broad = texture(uTile, vec3(w.xz * 0.029 + 0.21, 9.0));
  // Edges wander, so nothing on the ground is ruled.
  if (spots) m.g = texture(uStain, vec3(clamp(st + ((sn.yz - 0.5) * 1.3 + (broad.yz - 0.5) * 1.2) * vec2(0.077, 0.045), 0.0, 1.0), who)).g * smoothstep(20.95, 19.7, q.y);
  vec4 at = lie(w.xz + (broad.yz - 0.5) * 3.4 + (sn.yz - 0.5) * 2.0); float field = at.r, road = clamp(at.b * 1.15 + (broad.r - 0.47) * 3.4 + (sn.r - 0.47) * 1.6, 0.0, 1.0) * smoothstep(0.02, 0.35, at.b), near = lie(w.xz).a;
  // Old paving under the snow. Wind has bared some of it, more on slabs that stand proud and less
  // in the joints; feet and falling stone bare the rest.
  float trod = smoothstep(0.04, 0.95, m.g * (1.0 + (s2.r - 0.47) * 1.5 + (sn.r - 0.47) * 2.6)), floored = max(field, road * (0.42 + (broad.r - 0.47) * 4.0)), lod = log2(max(fr * 256.0, 0.004)), fine = smoothstep(0.05, 0.015, fr);
  // Out on the open ground the wind has swept some of it down to black ice.
  float sheet = smoothstep(0.478, 0.505, texture(uTile, vec3(w.zx * 0.021 + 0.77, 9.0)).r + (sn.r - 0.47) * 0.10) * (1.0 - smoothstep(0.1, 0.5, floored));
  float pav = smoothstep(0.1, 0.5, floored), base = 0.35 - trod * 0.8 - smoothstep(0.35, 0.8, m.r) * 1.7 + (1.0 - floored) * 1.6 - sheet * 3.1, cover = base + heap(w.xz, lod, fine, pav);
  float snow = smoothstep(0.26, 0.32 + min(fr * 3.0, 0.2), cover), lip = clamp((cover - 0.12) / 0.7, 0.0, 1.0), wall = 0.0, sunk = 0.0;
  // Look down past the edge of the snow. The eye either reaches the ground some way further on, or
  // meets the side of the snow first.
  vec3 v = normalize(uEye - w); vec2 low = w.xz;
  if (snow < 0.99 && cover > -1.6 && fr < 0.03 && uRich > 0.5) {
    vec2 go = -v.xz / max(v.y, 0.28) * DEEP; low += go;
    float was = cover - 0.29; for (int i = 1; i < 4; i++) { float u = float(i) * 0.3334, c = base + heap(w.xz + go * u, lod, fine, pav) - 0.29 + u * 0.035; if (c > 0.0) { wall = max(u - 0.3334 * c / max(c - was, 0.001), 0.004); break; } was = min(c, 0.0); }
    // And the moon has to clear the edge on the other side.
    vec2 sun = uL.xz / max(uL.y, 0.3) * DEEP; sunk = smoothstep(0.20, 0.36, base + heap(low + sun * 0.75, lod, fine, pav)) * smoothstep(0.03, 0.015, fr) * step(wall, 0.0);
    snow = max(snow, step(0.001, wall) * smoothstep(0.03, 0.02, fr));
  }
  vec3 sb = slab(low); float joint = sb.x, one = sb.y, two = sb.z, inner = smoothstep(0.02, 0.13, joint), stone = 1.0, fb = 0.47, split = 0.0, grit = 0.5, chip = 0.5; vec4 fl = vec4(0.5), fa = vec4(0.47, 0.5, 0.5, 0.0);
  // Frost has split some of the slabs: thin wandering cracks, wider where two of them meet.
  if (snow < 0.995) {
    fl = textureLod(uTile, vec3(low * vec2(0.25, 0.2) + vec2(0.02, 0.1), 8.0), max(lod - 2.0, 0.0)); stone = fl.r * 2.0;
    fa = textureLod(uTile, vec3(low * 0.37 + vec2(one, two) * 7.0, 9.0), max(lod - 1.4, 0.0)); fb = textureLod(uTile, vec3(low * 0.93 + two * 5.0, 9.0), max(lod - 0.1, 0.0)).r; grit = textureLod(uTile, vec3(low * 0.83, 0.0), max(lod - 0.3, 0.0)).r;
    if (fr < 0.03) { chip = textureLod(uTile, vec3(low * 2.3, 0.0), max(lod + 1.2, 0.0)).r; float line = abs(fa.r - 0.47 + (fb - 0.47) * 0.32); split = (smoothstep(0.011 + fr * 0.5, 0.002, line) * step(0.34, one) + smoothstep(0.05, 0.0, line) * 0.22) * inner * smoothstep(0.035, 0.012, fr); }
  }
  // The wind lays the open snow in long drifts, and ripples it.
  // Each drift climbs slowly and drops away sharply on its lee side.
  float bare = 1.0 - floored * 0.8, ph = (w.z * 0.83 - w.x * 0.56) * 0.31 + (broad.r - 0.47) * 7.0 + (sn.r - 0.47) * 0.9, saw = fract(ph), tide = 0.10 + 1.4 * smoothstep(0.44, 0.56, texture(uTile, vec3(w.xz * 0.019 + 0.6, 9.0)).r);
  float ramp = mix(0.24, -0.62, smoothstep(0.60, 0.78, saw)) * smoothstep(0.0, 0.10, saw) * smoothstep(1.0, 0.9, saw) * tide;
  float p2 = ph * 5.3 + (s2.r - 0.47) * 3.0, rip = sin(p2 * 6.2832) * 0.085 * tide * smoothstep(0.09, 0.03, fr);
  vec2 dv = vec2(-0.56, 0.83) * (rip - ramp) * bare;
  vec2 bs = ((sn.yz - 0.5) * 0.7 + (s2.zy - 0.5) * 0.45) * mix(0.40, 0.17, floored) + dv, bf = (fl.yz - 0.5) * 2.1 + (vec2(one, two) - 0.5) * 0.16 + (fa.yz - 0.5) * (0.5 + split * 2.0) * inner;
  vec4 grain = fine > 0.0 ? textureLod(uTile, vec3(w.zx * 1.9, 9.0), max(lod + 0.9, 0.0)) : vec4(0.47, 0.5, 0.5, 0.0); bs += (grain.yz - 0.5) * 0.42 * fine;
  // Trampled: snow packed and churned, with prints over it that bunch up and thin out.
  if (road > 0.02) {
    vec4 lump = texture(uTile, vec3(mat2(0.80, 0.60, -0.60, 0.80) * w.xz * 0.27 + 0.11, 9.0)), clod = texture(uTile, vec3(mat2(0.28, -0.96, 0.96, 0.28) * w.xz * 0.56 + 0.73, 9.0));
    vec2 dent = vec2(0.0), warp = w.xz + (sn.yz - 0.5) * 2.6 + (broad.yz - 0.5) * 2.0; float crowd = road * clamp(0.42 + (sn.r - 0.47) * 5.0 + (broad.g - 0.5) * 3.0, 0.0, 0.95);
    for (int i = 0; i < 3; i++) {
      float t = 0.55 + float(i) * 1.13; mat2 r = mat2(cos(t), sin(t), -sin(t), cos(t)); vec2 g = r * warp * (1.7 + float(i) * 0.47) + float(i) * 17.3, c = floor(g);
      float k = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), j = fract(k * 57.3), a = (fract(k * 91.7) - 0.5) * 1.5, big = 0.72 + 0.5 * fract(k * 23.9); vec2 d = (fract(g) - vec2(0.32 + 0.36 * k, 0.32 + 0.36 * j)) * r;
      d = vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)) * vec2(1.6, 1.0) / big; float l = length(d); dent += (d / max(l, 0.05)) * smoothstep(0.32, 0.18, l) * smoothstep(0.03, 0.16, l) * step(1.0 - crowd, fract(k * 311.1));
    }
    float deep = smoothstep(0.02, 0.9, road) * smoothstep(0.09, 0.035, fr); bs += (dent * 0.34 + ((lump.yz - 0.5) * 1.9 + (clod.yz - 0.5) * 1.1) * clamp(0.75 + (sn.r - 0.47) * 4.0, 0.25, 1.4)) * deep;
  }
  // Snow has thickness: its edge is a soft lip that catches the moon on one side. The tiles know
  // their own slopes, so how fast it thins out is worked out from those.
  bs += 6.0 * lip * (1.0 - lip) * ((sn.yz - 0.5) * 4.1 + (broad.yz - 0.5) * 2.4 + (s2.zy - 0.5) * 1.1) * 0.34 * smoothstep(0.11, 0.03, fr);
  float wet = smoothstep(0.10, 0.40, m.r + (s2.r - 0.47) * 2.2 + (0.6 - stone) * 0.10), deep = smoothstep(0.30, 0.95, m.r), soak = smoothstep(0.02, 0.24, m.r + (sn.r - 0.47) * 1.2) * snow, pool = smoothstep(0.16, 0.03, joint) * field;
  // Blood fills a joint level with the slabs beside it.
  bf *= 1.0 - 0.92 * smoothstep(0.02, 0.5, pool) * wet;
  float icy = (1.0 - snow) * smoothstep(0.55, 0.25, floored) * step(0.001, sheet); bf = mix(bf, (grain.yz - 0.5) * 0.10 + (sn.yz - 0.5) * 0.12, icy); stone = mix(stone, 1.0, icy); pool *= 1.0 - icy;
  vec3 n = normalize(vM + vec3(mix(bf, bs, snow) * (1.0 - 0.55 * wet * deep), 0.0).xzy * vec3(1.0, 0.0, 1.0) - vec3(slope.x, 0.0, slope.y) * -0.8 * (0.35 + snow));
  vec3 rock = mix(vec3(0.100, 0.102, 0.120), vec3(0.128, 0.110, 0.100), two) * stone * (0.55 + 0.75 * one) * (1.0 - min(split, 1.0) * 0.86) * (0.50 + 0.75 * grit) * (0.72 + 0.56 * chip);
  // Rime along the edges, and a skin of ice in the hollows that fire slides across.
  float rime = smoothstep(0.17, 0.03, joint + (fb - 0.47) * 0.5) * 0.55 * (1.0 - trod) * (1.0 - icy), glaze = smoothstep(0.50, 0.44, fb + (fa.r - 0.47) * 0.8) * smoothstep(0.03, 0.015, fr); rock = mix(rock, vec3(0.17, 0.19, 0.235) * (0.6 + 0.8 * chip), rime);
  // Black ice: what is caught in it lies at three depths under a wet face.
  float veil = 0.0;
  if (icy > 0.01) { for (int i = 0; i < 3; i++) { vec2 y = w.xz - v.xz / max(v.y, 0.3) * (0.02 + 0.07 * float(i)); float a = textureLod(uTile, vec3(y * 0.31 + float(i) * 0.37, 9.0), max(lod - 1.7, 0.0)).r, c = textureLod(uTile, vec3(y.yx * 0.87 + float(i) * 0.21, 9.0), max(lod - 0.2, 0.0)).r; veil += (smoothstep(0.0045 + fr * 0.28, 0.0005, abs(a - 0.47 + (c - 0.47) * 0.25)) * 0.70 + smoothstep(0.53, 0.66, c) * 0.05) * (1.0 - float(i) * 0.27); }
    rock = mix(rock, mix(vec3(0.007, 0.018, 0.032), vec3(0.17, 0.25, 0.33), clamp(veil * 0.85, 0.0, 1.0)), icy); }
  vec3 alb = mix(rock, vec3(0.235, 0.262, 0.325) * (0.55 + 0.95 * sn.r), snow); alb = mix(alb, alb * vec3(0.62, 0.66, 0.78), trod * snow);
  alb = mix(alb, alb * vec3(0.62, 0.58, 0.55) * (0.45 + 1.1 * s2.r), road * road * snow * 0.5); alb = mix(alb, vec3(0.36, 0.13, 0.14), soak * 0.38);
  if (wall > 0.0) alb *= mix(vec3(0.90, 0.92, 0.96), vec3(0.30, 0.32, 0.37), smoothstep(0.0, 1.0, wall)) * (0.75 + 0.5 * grain.r); float rough = mix(mix(mix(0.74, 0.30, glaze), 0.13, icy), 0.68, snow);
  float fresh = smoothstep(0.32, 0.66, m.r + (sn.r - 0.47) * 1.6);
  vec3 gore = mix(vec3(0.078, 0.009, 0.007), mix(vec3(0.23, 0.006, 0.009), vec3(0.090, 0.0015, 0.003), deep), fresh);
  alb = mix(alb, mix(gore, gore * 0.45, pool * 0.8), wet * mix(0.66, 0.94, max(fresh * 0.8, pool))); rough = mix(rough, mix(0.62, mix(0.36, 0.13, deep), fresh), wet);
  float nl = max(dot(n, uL), 0.0), nv = max(dot(n, v), 0.02), s = shade(w, nl), ao = mix(0.55 + 0.45 * smoothstep(0.1, 0.7, stone), 1.0, max(snow, wet * 0.6)) * near; s *= 0.45 + 0.55 * near; s *= 1.0 - 0.72 * sunk * (1.0 - snow); ao *= (1.0 - 0.45 * sunk * (1.0 - snow)) * (1.0 - 0.45 * wall);
  vec3 lamp = lamps(w, n), h = normalize(uL + v);
  vec3 c = alb * (MOON * nl * s + (mix(BOUNCE, SKY, n.y * 0.5 + 0.5) + lamp) * ao);
  c += MOON * s * nl * (0.04 + 0.96 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * min(ggx(max(dot(n, h), 0.0), nv, max(nl, 0.05), rough), 8.0);
  vec3 r = reflect(-v, n); c += (calm(lampAt(w.xz + r.xz * 0.7)) * 0.8 + SKY * 1.4) * (0.05 + 0.9 * pow(1.0 - nv, 5.0)) * (1.0 - rough) * 1.9;
  // So is swept ice, with the fires drawn out across it.
  if (icy > 0.02) { vec3 f = vec3(0.0); vec2 y = normalize(r.xz + 1e-4) * 0.8 + n.xz * 0.6; for (int i = 1; i < 5; i++) f += calm(lampAt(w.xz + y * float(i))) * (1.0 - float(i) * 0.17); c += (f * 0.075 + SKY * 0.22) * icy * (0.25 + 1.2 * pow(1.0 - nv, 3.0)) * (1.0 - 0.6 * min(veil, 1.0)); }
  // Standing blood is a dark mirror: the fires beyond it stretch across it, broken by ripples.
  if (wet * deep * fresh > 0.02) { vec3 f = vec3(0.0); vec2 step1 = normalize(r.xz + 1e-4) * 0.75 + n.xz * 0.9; for (int i = 1; i < 5; i++) f += calm(lampAt(w.xz + step1 * float(i))) * (1.0 - float(i) * 0.18); c += (f * 0.030 + MOON * 0.006) * wet * deep * fresh * (0.4 + 1.4 * smoothstep(0.50, 0.62, s2.r + n.x * 0.25)); }
  vec2 gc = floor(w.xz * 38.0); float gh = fract(sin(dot(gc, vec2(127.1, 311.7))) * 43758.5); c += (MOON * s * 0.5 + lamp) * step(0.988, gh) * smoothstep(0.35, 1.0, sin(gh * 9000.0 + dot(v, vec3(40.0, 60.0, 50.0)) + uTime * 0.7)) * smoothstep(0.32, 0.1, length(fract(w.xz * 38.0) - 0.5)) * snow * (1.0 - wet) * smoothstep(0.03, 0.012, fr) * 1.5;
  if (own && uGrid > 0.0 && q.x > 0.0 && q.x < 11.0 && q.y > 0.0 && q.y < 17.0) {
    vec2 g = abs(fract(q) - 0.5), fw = fq * 1.1; float ln = max(smoothstep(0.5 - fw.x, 0.5, g.x), smoothstep(0.5 - fw.y, 0.5, g.y));
    c += vec3(0.10, 0.17, 0.34) * ln * (mine ? uGrid : min(uGrid, 0.16));
    if (mine && uCell.z > 0.0 && all(equal(floor(q), uCell.xy))) c = mix(c, uCell.z > 1.5 ? vec3(0.75, 0.012, 0.02) : vec3(0.16, 0.36, 0.66), 0.5);
  }
  if (mine && uRing.z > 0.0) { float d = length(q - uRing.xy), k = smoothstep(uRing.z, uRing.z * 0.55, d);
    c += uRing.w * (vec3(0.9, 0.09, 0.08) * smoothstep(fr * 2.0, 0.0, abs(d - uRing.z)) + vec3(0.30, 0.02, 0.02) * step(d, uRing.z) * (1.0 - k) * 0.55); }
  c = haze(c, w); if (!(dot(c, c) < 1e6)) c = vec3(BAD); o = vec4(c, 1.0);
}`;
const V_MARK = COMMON + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 mA; layout(location=2) in vec4 mB; layout(location=3) in vec4 mC;
uniform float uAspect; out vec2 vP; out float vLen; flat out float vR, vS; out vec4 vC;
void main() {
  vec4 a = uCam * vec4(mA.xyz, 1.0), b = uCam * vec4(mB.xyz, 1.0);
  vec2 A = a.xy / a.w * vec2(uAspect, 1.0), B = b.xy / b.w * vec2(uAspect, 1.0), d = B - A; float l = length(d);
  vec2 t = l > 1e-5 ? d / l : vec2(1.0, 0.0), k = vec2(-t.y, t.x);
  float r = mA.w * uCam[1][1] / 0.52 / a.w; vS = mB.w; float e = vS < 0.5 ? r * 2.4 : r;
  vec2 p = aQ.x < 0.0 ? A : B; p += t * e * aQ.x + k * e * aQ.y;
  vP = vec2(aQ.x < 0.0 ? -e : l + e, e * aQ.y); vLen = l; vR = r; vC = mC;
  vec4 w = aQ.x < 0.0 ? a : b; gl_Position = vec4(p / vec2(uAspect, 1.0) * w.w, w.z - (vS > 1.5 ? 0.9 : 0.05), w.w);
}`;
const F_MARK = COMMON + `
in vec2 vP; in float vLen; flat in float vR, vS; in vec4 vC; out vec4 o;
void main() {
  float x = clamp(vP.x, 0.0, vLen), d = length(vP - vec2(x, 0.0)) / vR;
  // Drops trail off behind.
  if (vS > 0.5 && vS < 1.5) d /= 1.0 - 0.8 * x / max(vLen, 1e-4);
  if (vS < 0.5) { float g = exp(-d * d * 1.1) + 0.9 * smoothstep(0.75, 0.2, d); o = vec4(vC.rgb * g * vC.a, 0.0); return; }
  float m = smoothstep(1.0, 0.75, d) * vC.a;
  vec3 c = vC.rgb; if (vS < 1.5) { float h = clamp(0.5 - vP.y / vR * 0.5, 0.0, 1.0); c = c * (0.18 + 0.42 * h) + vec3(0.16, 0.17, 0.20) * smoothstep(0.30, 0.0, length(vec2(vP.x - x, vP.y) / vR - vec2(-0.25, 0.4))); }
  o = vec4(c * m, m);
}`;
const V_FULL = `#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const F_DOWN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT; uniform float uCut;
void main() { vec2 p = 1.0 / vec2(textureSize(uT, 0)); vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) c += texture(uT, uv + p * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0)).rgb; c *= 0.25;
  if (uCut > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uCut, uCut + 0.7, l); c = min(c, vec3(6.0)); } o = vec4(c, 1.0); }`;
const F_UP = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT;
void main() { vec2 p = 1.0 / vec2(textureSize(uT, 0)); vec3 c = texture(uT, uv).rgb * 4.0;
  c += (texture(uT, uv + vec2(p.x, 0)).rgb + texture(uT, uv - vec2(p.x, 0)).rgb + texture(uT, uv + vec2(0, p.y)).rgb + texture(uT, uv - vec2(0, p.y)).rgb) * 2.0;
  c += texture(uT, uv + p).rgb + texture(uT, uv - p).rgb + texture(uT, uv + vec2(p.x, -p.y)).rgb + texture(uT, uv + vec2(-p.x, p.y)).rgb; o = vec4(c / 16.0, 1.0); }`;
const F_LAST = COMMON + `
in vec2 uv; out vec4 o; uniform sampler2D uT, uB; uniform float uHurt; uniform vec2 uGore;
float rnd(float n) { return fract(sin(n * 91.345) * 47453.5453); }
// Blood on the glass: thick round the edges, each blot with its own ragged rim and flung drops, and
// the heavy ones running down as time goes on. Returns how thick it is.
float blots(vec2 q, float asp) { float m = 0.0; vec2 s = vec2(q.x * asp, q.y);
  for (int i = 0; i < 30; i++) { float f = float(i), a = rnd(f + 1.0) * 6.2832, e = 0.35 + 0.22 * rnd(f + 40.0), r = 0.005 + 0.05 * pow(rnd(f + 80.0), 2.6); vec2 c = vec2((0.5 + cos(a) * e) * asp, 0.5 + sin(a) * e * 1.05), d = s - c; float l = length(d);
    if (l < r * 3.2) { float t = atan(d.y, d.x), rim = r * (1.0 + 0.13 * sin(t * 3.0 + f * 7.0) + 0.09 * sin(t * 5.0 + f * 3.0) + 0.06 * sin(t * 11.0 + f)); m = max(m, smoothstep(1.0, 0.62, l / rim));
      for (int j = 0; j < 5; j++) { float g = f * 5.0 + float(j), b = rnd(g + 200.0) * 6.2832, u = r * (1.25 + 1.5 * rnd(g + 300.0)); vec2 y = d - vec2(cos(b), sin(b)) * u; m = max(m, smoothstep(1.0, 0.5, length(y) / (r * (0.07 + 0.16 * rnd(g + 400.0))))); } }
    float run = min(uGore.y * (0.02 + 0.12 * rnd(f + 120.0)), 0.42) * step(0.017, r), w = 0.0013 + r * 0.075, y = d.y + r * 0.6, x = d.x + sin(s.y * 19.0 + f) * 0.0028 + sin(s.y * 47.0 + f * 2.0) * 0.0009;
    if (run > 0.0 && y < 0.0 && y > -run - w * 3.0) { float k = smoothstep(-run + 0.025, -run, y); m = max(m, smoothstep(1.0, 0.45, length(vec2(x, min(y + run, 0.0) * 0.7)) / (w * (0.75 + 1.1 * k))) * (0.55 + 0.45 * k)); } }
  return m; }
void main() { vec3 c = texture(uT, uv).rgb + texture(uB, uv).rgb * 0.42; vec2 d = uv - 0.5; float v = dot(d, d);
  if (uGore.x > 0.0) { float asp = float(textureSize(uT, 0).x) / float(textureSize(uT, 0).y), m = blots(uv, asp), up = blots(uv + vec2(0.0018, 0.0034), asp); vec3 g = mix(c * vec3(0.62, 0.05, 0.05) + vec3(0.10, 0.001, 0.003), vec3(0.036, 0.0008, 0.0016), smoothstep(0.25, 1.0, m)); c = mix(c, g, smoothstep(0.0, 0.3, m) * 0.96 * uGore.x) + vec3(0.42, 0.20, 0.19) * pow(max(m - up, 0.0), 1.6) * uGore.x; }
  c *= 1.0 - v * 1.05; { float k = smoothstep(0.05, 0.42, v) * uHurt; c = c * mix(vec3(1.0), vec3(0.50, 0.045, 0.055), k) + vec3(0.050, 0.0, 0.002) * k; } c = tone(c * 1.12);
  float g = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c * vec3(0.94, 0.98, 1.08), c * vec3(1.05, 0.99, 0.93), smoothstep(0.1, 0.6, g));   c = mix(c, c * c * (3.0 - 2.0 * c), 0.35); o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5) / 255.0, 1.0); }`;

export function makeRenderer(canvas, blood) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const CF = hdr ? gl.RGBA16F : gl.RGBA8, CT = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs.replace('300 es\n', '300 es\n#define FRAG\n')]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  };
  const body = program(V_BODY, F_BODY), land = program(V_BODY, F_LAND), dark = program(V_DARK, F_DARK), mark = program(V_MARK, F_MARK);
  const down = program(V_FULL, F_DOWN), up = program(V_FULL, F_UP), last = program(V_FULL, F_LAST);

  // Models: one buffer of corners, one of triangles, one entry per model.
  const { count, first, sizes } = blood.models; let { verts, index } = blood.models;
  const vbo = gl.createBuffer(), ebo = gl.createBuffer(), ibo = gl.createBuffer(), mbo = gl.createBuffer(), qbo = gl.createBuffer();
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 24, 20);
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo);
  for (let i = 4; i < 9; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
  const mvao = gl.createVertexArray(); gl.bindVertexArray(mvao);
  gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mbo);
  for (let i = 1; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
  const none = gl.createVertexArray(); gl.bindVertexArray(null);

  const texture = (w, h, inf, f, t, d, filt, wrap) => {
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, inf, w, h, 0, f, t, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return x;
  };
  const L = blood.surfaces.length, tiles = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tiles); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, 256, 256, L);
  blood.surfaces.forEach((d, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 256, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, d)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameteri(gl.TEXTURE_2D_ARRAY, af.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  const poses = texture(72, blood.poses.length / 288, gl.RGBA32F, gl.RGBA, gl.FLOAT, blood.poses, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const light = texture(60, 92, gl.R11F_G11F_B10F, gl.RGB, gl.FLOAT, new Float32Array(60 * 92 * 3), gl.LINEAR, gl.CLAMP_TO_EDGE);
  // Blood and tracks, a layer for each player's field, and the map.
  const stain = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, stain); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG8, 260, 440, 9);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); const pave = texture(240, 456, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(240 * 456 * 4), gl.LINEAR, gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const SH = Math.min(innerWidth, innerHeight) < 700 ? 1536 : 2048;
  const shade = texture(SH, SH, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  let W = 0, H = 0, ms, main, chain = [], junk = [];
  const target = (w, h) => { const t = texture(w, h, CF, gl.RGBA, CT, null, gl.LINEAR, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); junk.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w, h }; };
  let rich = 1; // 0 once the phone has had to step down: the ground goes flat.
  const resize = (w, h, fine = true) => {
    rich = fine ? 1 : 0;
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; junk.forEach(f => f()); junk = [];
    ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, CF, w, h);
    const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    const f = ms; junk.push(() => { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); });
    main = target(w, h); chain = []; let a = w, b = h;
    for (let i = 0; i < 5 && Math.min(a, b) > 24; i++) { a = a >> 1; b = b >> 1; chain.push(target(a, b)); }
  };
  const PLAIN = count - 1, SZ = 80;
  const at = off => { for (let i = 0; i < 5; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, SZ, off + i * 16); };
  const run = (runs, m, g) => { const n = runs[m * 2 + 1]; if (!n || !sizes[m]) return; at(runs[m * 2] * SZ); if (g) gl.uniform1f(g.u.uCheap, m >= 24 && m < 36 ? 1 : 0); gl.drawElementsInstanced(gl.TRIANGLES, sizes[m], gl.UNSIGNED_INT, first[m] * 4, n); };
  const tex = (u, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); };
  const common = (g, s) => { gl.useProgram(g.p); if (g.u.uCam) gl.uniformMatrix4fv(g.u.uCam, false, s.mats.subarray(0, 16)); if (g.u.uSun) gl.uniformMatrix4fv(g.u.uSun, false, s.mats.subarray(16, 32));
    if (g.u.uEye) gl.uniform3fv(g.u.uEye, s.mats.subarray(32, 35)); if (g.u.uL) gl.uniform3fv(g.u.uL, s.mats.subarray(35, 38));
    if (g.u.uTime) gl.uniform1f(g.u.uTime, s.time); if (g.u.uDirect) gl.uniform1f(g.u.uDirect, s.direct ? 1 : 0); if (g.u.uFoc && s.mats.length > 95) { gl.uniform4fv(g.u.uFoc, s.mats.subarray(40, 44)); gl.uniform4fv(g.u.uLamp, s.mats.subarray(44, 48)); } if (g.u.uMist) gl.uniform1f(g.u.uMist, s.still ? 0 : 1); if (g.u.uShade) tex(g.u.uShade, 0, shade); if (g.u.uTile) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tiles); gl.uniform1i(g.u.uTile, 1); }
    if (g.u.uPave) tex(g.u.uPave, 5, pave); if (g.u.uLight) tex(g.u.uLight, 3, light); if (g.u.uPose) tex(g.u.uPose, 4, poses); };
  const fill = (g, f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  return {
    gl, resize, hdr,
    // Put finer models in place of some of these: [which, corners, triangles] for each.
    swap(list) {
      let nv = verts.length, ni = index.length; for (const [, v, x] of list) { nv += v.length; ni += x.length; }
      const a = new Uint8Array(nv), b = new Uint32Array(ni); a.set(verts); b.set(index); let o = verts.length, q = index.length;
      for (const [m, v, x] of list) { a.set(v, o); const from = o / 24; for (let i = 0; i < x.length; i++) b[q + i] = x[i] + from; first[m] = q; sizes[m] = x.length; o += v.length; q += x.length; }
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b, gl.STATIC_DRAW); gl.bindVertexArray(null); verts = a; index = b;
    },
    stain(d, who = 0) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, stain); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, who, 260, 440, 1, gl.RG, gl.UNSIGNED_BYTE, d); },
    pave(d) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pave); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 240, 456, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); },
    draw(s) {
      let n = 0; for (let m = 0; m < count; m++) n += s.runs[m * 2 + 1];
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibo); gl.bufferData(gl.ARRAY_BUFFER, s.inst.subarray(0, n * 20), gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, light); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 60, 92, gl.RGB, gl.FLOAT, s.light);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); common(dark, s);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.1, 2); for (let m = 0; m < PLAIN; m++) if (m < 24 || m >= 36 || s.runs[m * 2 + 1] < 700) run(s.runs, m, dark); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, W, H); gl.clearColor(0.045, 0.02, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      common(body, s); for (let m = 0; m < PLAIN; m++) run(s.runs, m, body);
      common(land, s); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, stain); gl.uniform1i(land.u.uStain, 2); gl.uniform4fv(land.u.uPlan, s.mats.subarray(48, 52)); gl.uniform1f(land.u.uCols, s.mats[52]); gl.uniform1f(land.u.uMine, s.mats[39]); gl.uniform1fv(land.u['uAt[0]'], s.mats.subarray(56, 71)); gl.uniform4fv(land.u.uRing, s.ring); gl.uniform3fv(land.u.uCell, s.cell); gl.uniform1f(land.u.uGrid, s.grid); gl.uniform1f(land.u.uRich, rich); run(s.runs, PLAIN, land);
      if (s.marks) { gl.bindVertexArray(mvao); gl.bindBuffer(gl.ARRAY_BUFFER, mbo); gl.bufferData(gl.ARRAY_BUFFER, s.mark.subarray(0, s.marks * 12), gl.DYNAMIC_DRAW);
        common(mark, s); gl.uniform1f(mark.u.uAspect, W / H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.marks); gl.depthMask(true); gl.disable(gl.BLEND); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(none);
      gl.useProgram(down.p); let src = main;
      chain.forEach((c, i) => { tex(down.u.uT, 0, src.t); gl.uniform1f(down.u.uCut, i ? 0 : (hdr ? 1.0 : 0.8)); fill(down, c.f, c.w, c.h); src = c; });
      gl.useProgram(up.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = chain.length - 1; i > 0; i--) { tex(up.u.uT, 0, chain[i].t); fill(up, chain[i - 1].f, chain[i - 1].w, chain[i - 1].h); }
      gl.disable(gl.BLEND); gl.useProgram(last.p); tex(last.u.uT, 0, main.t); tex(last.u.uB, 1, chain[0].t); gl.uniform1f(last.u.uHurt, s.hurt || 0); gl.uniform2f(last.u.uGore, s.mats[54] || 0, s.mats[55] || 0); fill(last, null, W, H);
    },
    // Small pictures of towers and creeps for the interface, drawn from the same models.
    portrait(inst, runs, tall, px) {
      const f = gl.createFramebuffer(), r = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), t = texture(px, px, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, px, px);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, px, px);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      gl.bindFramebuffer(gl.FRAMEBUFFER, r); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const k = 1.72 / tall, a = 0.42, C = Math.cos(a), S = Math.sin(a), my = tall * 0.47;
      const mats = new Float32Array(38); mats.set([k, 0, 0, 0, 0, k * C, -S * 0.3, 0, 0, -k * S, -C * 0.3, 0, 0, -my * C * k, 0, 1]); mats.set([0, 1, 3, -0.62, 0.62, 0.48], 32); mats[16] = mats[21] = mats[26] = mats[31] = 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, px, px); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibo); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.DYNAMIC_DRAW);
      common(body, { mats, time: 0.4, direct: true }); for (let m = 0; m < PLAIN; m++) run(runs, m, body);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r); gl.blitFramebuffer(0, 0, px, px, 0, 0, px, px, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, r); const b = new Uint8ClampedArray(px * px * 4); gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, b);
      const e = document.createElement('canvas'); e.width = e.height = px; const x = e.getContext('2d'), im = x.createImageData(px, px);
      for (let y = 0; y < px; y++) for (let i = 0; i < px; i++) { const p = (y * px + i) * 4, q = ((px - 1 - y) * px + i) * 4, al = b[q + 3]; for (let j = 0; j < 3; j++) im.data[p + j] = al ? Math.min(255, b[q + j] * 255 / al) : 0; im.data[p + 3] = al; }
      x.putImageData(im, 0, 0); [f, r].forEach(v => gl.deleteFramebuffer(v)); [c, d].forEach(v => gl.deleteRenderbuffer(v)); gl.deleteTexture(t); return e.toDataURL();
    },
  };
}
