// The drawing half of the host. Blood decides what to draw and where; this file only
// feeds its numbers to the GPU. No engine, no libraries.
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform mat4 uCam, uSun; uniform vec3 uEye, uL; uniform float uTime, uDirect, uSide;
uniform sampler2DShadow uShade;
const vec3 SUN = vec3(0.86, 0.56, 0.42), SKY = vec3(0.125, 0.165, 0.33), BOUNCE = vec3(0.12, 0.10, 0.17);
const vec3 FOG = vec3(0.115, 0.115, 0.215);
float shade(vec3 w, float nl) {
  if (uDirect > 0.5) return 1.0;
  vec4 s = uSun * vec4(w, 1.0); vec3 p = s.xyz * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
  p.z -= 0.0022 + 0.004 * (1.0 - nl);
  float e = 0.85 / float(textureSize(uShade, 0).x);
  return 0.25 * (texture(uShade, p + vec3(e, e, 0)) + texture(uShade, p + vec3(-e, e, 0)) + texture(uShade, p + vec3(e, -e, 0)) + texture(uShade, p + vec3(-e, -e, 0)));
}
// Light from the braziers, the gate and the Heart, worked out from where they stand.
vec3 lamps(vec3 w, vec3 n) {
  if (uDirect > 0.5) return vec3(0.0);
  float ox = floor(w.x / 40.0 + 0.5) * 40.0; vec3 q = vec3(w.x - ox, w.y, w.z), c = vec3(0.0);
  float i = clamp(floor((q.z - 0.3) / 4.1 + 0.5), 0.0, 4.0), z = 0.3 + 4.1 * i;
  float f = 0.86 + 0.14 * sin(uTime * 11.0 + i * 2.7) * sin(uTime * 7.3 + i);
  for (int s = 0; s < 2; s++) {
    vec3 d = vec3(s == 0 ? -0.42 : 11.42, 1.45, z) - q; float r = dot(d, d);
    c += vec3(1.5, 0.46, 0.11) * f * 0.8 * (0.25 + 0.75 * max(dot(n, d) / sqrt(r), 0.0)) / (1.0 + r * 1.1);
  }
  vec3 g = vec3(5.5, 1.1, -0.4) - q; float r = dot(g, g); c += vec3(1.5, 0.04, 0.09) / (1.0 + r * 1.3) * smoothstep(0.1, 1.6, r);
  vec3 h = vec3(5.5, 1.2, 18.2) - q; r = dot(h, h); c += vec3(1.7, 0.05, 0.10) / (1.0 + r * 1.3) * smoothstep(1.0, 3.2, r);
  return c;
}
vec3 haze(vec3 c, vec3 w) {
  if (uDirect > 0.5) return c;
  vec2 d = vec2(w.x - (5.5 + uSide * 40.0), w.z - 8.5) / vec2(1.0, 1.25);
  float f = smoothstep(9.0, 20.0, length(d));
  vec3 fog = mix(FOG, vec3(0.36, 0.16, 0.20), smoothstep(6.0, -12.0, w.z) * 0.55);
  return mix(c, fog, f * 0.94);
}
vec3 tone(vec3 c) { c *= 0.98; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;
const MOVE = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=3) in vec2 aMove;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
void pose(out vec3 p, out vec3 n) {
  p = aPos; n = aNor; float k = aMove.x, m = aMove.y, f = iB.y;
  if (k == 1.0) { float a = sin(f) * 0.75 * sign(m), y = p.y - abs(m), c = cos(a), s = sin(a), z = p.z; p.y = abs(m) + y * c + z * s; p.z = z * c - y * s; }
  else if (k == 2.0) { p.y += abs(p.x) * sin(f) * m; }
  else if (k == 3.0) { float t = f + p.x * 0.7 + p.z * 1.3; p.x += sin(t * 9.0 + p.y * 9.0) * 0.045 * m; p.z += cos(t * 7.0 + p.y * 8.0) * 0.035 * m; p.y += sin(t * 13.0) * 0.05 * m; }
  else if (k == 4.0) { float a = f * m, c = cos(a), s = sin(a); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz; p.y += sin(f * 1.7 + aPos.x * 3.0) * 0.02; }
  else if (k == 5.0) { p.y += sin(f * 2.0) * 0.035; }
  else if (k == 6.0) { float s = sin(f) * 0.14; p.xz *= 1.0 + s; p.y *= 1.0 - s; }
  else if (k == 7.0) { p += n * clamp(f, 0.0, 3.0) * 0.06 * m; }
  else if (k == 8.0) { p.x += sin(f + p.z * 7.0) * m; }
  p.y *= iC.w; p *= iB.x; float c = cos(iA.w), s = sin(iA.w);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + iA.xyz; n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
}`;
const V_BODY = COMMON + MOVE + `
out vec3 vW, vN; out vec4 vC; out vec4 vI; out vec3 vT; out vec3 vL;
void main() { vec3 p, n; pose(p, n); vW = p; vN = n; vC = aCol; vI = vec4(iB.z, iB.w, aMove.x, iB.y); vT = iC.rgb; vL = aPos; gl_Position = uCam * vec4(p, 1.0); }`;
const F_BODY = COMMON + `
in vec3 vW, vN; in vec4 vC; in vec4 vI; in vec3 vT; in vec3 vL; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vW); if (uDirect > 0.5) v = normalize(vec3(0.0, 0.5, 1.0));
  if (vI.y < -0.5) { vec2 g = floor(gl_FragCoord.xy); if (mod(g.x + g.y, 2.0) < 0.5) discard; }
  float nl = max(dot(n, uL), 0.0), s = shade(vW, nl);
  vec3 alb = vC.rgb, glow = vec3(0.0);
  if (vC.a < 0.0) { alb = vT * 0.25; glow = vT * 1.5; } else glow = vC.rgb * vC.a * 1.5;
  if (vI.z == 9.0) { vec2 d = vL.xy - vec2(5.5, 1.1); float r = length(d), a = atan(d.y, d.x);
    float w = sin(a * 3.0 + r * 9.0 - uTime * 4.0) * 0.5 + 0.5; w *= sin(a * 5.0 - r * 14.0 + uTime * 2.6) * 0.5 + 0.7;
    glow = mix(vec3(0.05, 0.0, 0.01), vec3(2.6, 0.06, 0.14), w * smoothstep(0.0, 0.5, r)) + vec3(2.2, 0.35, 0.2) * smoothstep(0.86, 1.02, r); alb = vec3(0.0); }
  float chill = max(vI.y, 0.0); alb = mix(alb, vec3(0.38, 0.62, 0.85), chill * 0.75);
  vec3 amb = mix(BOUNCE, SKY, n.y * 0.5 + 0.5);
  float key = uDirect > 0.5 ? 2.6 : 1.0;
  vec3 c = alb * (SUN * nl * s + amb * 1.15 + lamps(vW, n)) * key;
  vec3 h = normalize(uL + v); c += SUN * pow(max(dot(n, h), 0.0), 34.0) * 0.16 * s;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0); c += rim * (vec3(0.22, 0.27, 0.46) * (0.35 + n.y * 0.5) + vT * step(vC.a, -0.5) * 0.3 + vec3(0.3, 0.7, 1.0) * chill);
  c += glow + vec3(1.5, 0.35, 0.3) * vI.x * 0.55 * step(-0.5, vI.y);
  if (vI.y < -1.5) c = c * 0.35 + vec3(1.1, 0.03, 0.05); else if (vI.y < -0.5) c = c * 0.9 + vec3(0.1, 0.16, 0.24);
  c = haze(c, vW); o = uDirect > 0.5 ? vec4(tone(c), 1.0) : vec4(c, 1.0);
}`;
const V_DARK = COMMON + MOVE + `
flat out float vG; void main() { vec3 p, n; pose(p, n); vG = iB.w; gl_Position = uSun * vec4(p, 1.0); }`;
const F_DARK = COMMON + `flat in float vG; void main() { if (vG < -0.5) discard; }`;
const F_LAND = COMMON + `
in vec3 vW, vN; in vec4 vC; in vec4 vI; in vec3 vT; in vec3 vL; out vec4 o;
uniform sampler2D uSnow, uStain; uniform vec4 uRing; uniform vec3 uCell; uniform float uGrid;
void main() {
  vec3 w = vW; float ox = floor(w.x / 40.0 + 0.5) * 40.0; vec2 q = vec2(w.x - ox, w.z);
  vec2 fq = fwidth(w.xz); float fr = max(fq.x, fq.y);
  vec4 a = texture(uSnow, w.xz * 0.085), b = texture(uSnow, w.zx * 0.31 + 0.37);
  vec2 st = (q + 1.0) * 20.0 / vec2(260.0, 380.0), px = 1.0 / vec2(260.0, 380.0); vec2 m = vec2(0.0), mx = m, mz = m;
  bool own = abs(ox - floor(uSide + 0.5) * 40.0) < 1.0 && all(greaterThan(st, vec2(0.0))) && all(lessThan(st, vec2(1.0)));
  vec2 g2 = vec2(0.0);
  if (own) { m = texture(uStain, st).rg; vec2 k = vec2(0.4, 0.42);
    mx = vec2(dot(k, texture(uStain, st + vec2(px.x * 1.5, 0)).rg), dot(k, texture(uStain, st - vec2(px.x * 1.5, 0)).rg)); mz = vec2(dot(k, texture(uStain, st + vec2(0, px.y * 1.5)).rg), dot(k, texture(uStain, st - vec2(0, px.y * 1.5)).rg));
    g2 = clamp(vec2(mx.x - mx.y, mz.x - mz.y), -0.4, 0.4); }
  // Blood soaks along the grain of the snow, so its edge is ragged.
  float grain = b.b - 0.5, wet = smoothstep(0.16, 0.42, m.r + grain * 0.34), deep = smoothstep(0.45, 1.0, m.r + grain * 0.2);
  float trod = smoothstep(0.08, 0.8, m.g);
  vec3 n = normalize(vN + vec3((a.r - 0.5) * 0.55 + (b.r - 0.5) * 0.5, 0.0, (a.g - 0.5) * 0.55 + (b.g - 0.5) * 0.5) * (1.0 - 0.4 * wet)
    + vec3(g2.x, 0.0, g2.y) * 0.75);
  vec3 alb = vC.rgb * (0.86 + 0.2 * a.b); alb = mix(alb, vec3(0.40, 0.45, 0.60), trod * 0.62);
  alb = mix(alb, mix(vec3(0.62, 0.075, 0.09), vec3(0.23, 0.004, 0.012), deep), wet);
  vec3 v = normalize(uEye - w); float nl = max(dot(n, uL), 0.0), s = shade(w, nl);
  vec3 c = alb * (SUN * nl * s + mix(BOUNCE, SKY, n.y * 0.5 + 0.5) * 1.12 + lamps(w, n));
  vec3 h = normalize(uL + v); c += SUN * s * pow(max(dot(n, h), 0.0), mix(18.0, 60.0, wet)) * mix(0.05, 0.4 * (0.2 + deep), wet);
  float gl = b.a * step(0.55, fract(a.b * 17.0 + dot(v, vec3(23.0, 17.0, 31.0)))); c += vec3(1.1, 1.0, 1.1) * gl * s * (1.0 - wet) * 0.8;
  if (own && uGrid > 0.0 && q.x > 0.0 && q.x < 11.0 && q.y > 0.0 && q.y < 17.0) {
    vec2 g = abs(fract(q) - 0.5), fw = fq * 1.1; float ln = max(smoothstep(0.5 - fw.x, 0.5, g.x), smoothstep(0.5 - fw.y, 0.5, g.y));
    c = mix(c, vec3(0.10, 0.12, 0.28), ln * 0.4 * uGrid);
    if (uCell.z > 0.0 && all(equal(floor(q), uCell.xy))) c = mix(c, uCell.z > 1.5 ? vec3(1.3, 0.04, 0.07) : vec3(0.5, 0.85, 1.25), 0.45);
  }
  if (own && uRing.z > 0.0) { float d = length(q - uRing.xy), fw = fr;
    c += vec3(1.0, 0.16, 0.2) * uRing.w * (smoothstep(uRing.z, uRing.z - 0.03, d) * 0.1 + smoothstep(fw * 1.6, 0.0, abs(d - uRing.z)) * 1.1); }
  o = vec4(haze(c, w), 1.0);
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
  if (vS < 0.5) { float g = exp(-d * d * 1.1) + 0.9 * smoothstep(0.75, 0.2, d); o = vec4(vC.rgb * g * vC.a, 0.0); return; }
  float m = smoothstep(1.0, 0.75, d) * vC.a;
  vec3 c = vC.rgb; if (vS < 1.5) { float h = clamp(0.5 - vP.y / vR * 0.5, 0.0, 1.0); c = c * (0.9 + h) + vec3(0.7) * smoothstep(0.45, 0.0, length(vec2(vP.x - x, vP.y) / vR - vec2(-0.3, 0.35))) * 0.5; }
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
in vec2 uv; out vec4 o; uniform sampler2D uT, uB; uniform float uHurt;
void main() { vec3 c = texture(uT, uv).rgb + texture(uB, uv).rgb * 0.55; vec2 d = uv - 0.5; float v = dot(d, d);
  c *= 1.0 - v * 0.62; c = mix(c, vec3(0.9, 0.01, 0.03), smoothstep(0.12, 0.55, v) * uHurt); c = tone(c);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.35); o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5) / 255.0, 1.0); }`;

export function makeRenderer(canvas, blood) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const CF = hdr ? gl.RGBA16F : gl.RGBA8, CT = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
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

  // Models: one buffer, one entry per model.
  const { count, first, sizes, data } = blood.models();
  const vbo = gl.createBuffer(), ibo = gl.createBuffer(), mbo = gl.createBuffer(), qbo = gl.createBuffer();
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 2, 40]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, o); });
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo);
  for (let i = 4; i < 7; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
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
  const snow = texture(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, blood.snow(), gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.generateMipmap(gl.TEXTURE_2D);
  const stain = texture(260, 380, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
  const SH = Math.min(innerWidth, innerHeight) < 700 ? 1536 : 2048;
  const shade = texture(SH, SH, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  let W = 0, H = 0, ms, main, chain = [], junk = [];
  const target = (w, h) => { const t = texture(w, h, CF, gl.RGBA, CT, null, gl.LINEAR, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); junk.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w, h }; };
  const resize = (w, h) => {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; junk.forEach(f => f()); junk = [];
    ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, CF, w, h);
    const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    const f = ms; junk.push(() => { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); });
    main = target(w, h); chain = []; let a = w, b = h;
    for (let i = 0; i < 5 && Math.min(a, b) > 24; i++) { a = a >> 1; b = b >> 1; chain.push(target(a, b)); }
  };
  const LAND = count - 1, LITE = count - 11;
  const at = off => { gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 48, off); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 48, off + 16); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 48, off + 32); };
  const run = (runs, m) => { const n = runs[m * 2 + 1]; if (!n) return; at(runs[m * 2] * 48); gl.drawArraysInstanced(gl.TRIANGLES, first[m], sizes[m], n); };
  const tex = (u, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); };
  const common = (g, s) => { gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uCam, false, s.mats.subarray(0, 16)); if (g.u.uSun) gl.uniformMatrix4fv(g.u.uSun, false, s.mats.subarray(16, 32));
    if (g.u.uEye) gl.uniform3fv(g.u.uEye, s.mats.subarray(32, 35)); if (g.u.uL) gl.uniform3fv(g.u.uL, s.mats.subarray(35, 38));
    if (g.u.uTime) gl.uniform1f(g.u.uTime, s.time); if (g.u.uDirect) gl.uniform1f(g.u.uDirect, s.direct ? 1 : 0); if (g.u.uSide) gl.uniform1f(g.u.uSide, s.side || 0); if (g.u.uShade) tex(g.u.uShade, 0, shade); };
  const fill = (g, f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  return {
    gl, resize, hdr,
    stain(d) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, stain); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 260, 380, gl.RG, gl.UNSIGNED_BYTE, d); },
    draw(s) {
      let n = 0; for (let m = 0; m < count; m++) n += s.runs[m * 2 + 1];
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibo); gl.bufferData(gl.ARRAY_BUFFER, s.inst.subarray(0, n * 12), gl.DYNAMIC_DRAW);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.useProgram(dark.p); gl.uniformMatrix4fv(dark.u.uSun, false, s.mats.subarray(16, 32));
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); for (let m = 0; m < LAND; m++) if (m < LITE || m >= LITE + 9 || s.runs[m * 2 + 1] < 700) run(s.runs, m); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, W, H); gl.clearColor(0.22, 0.13, 0.20, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      common(body, s); for (let m = 0; m < LAND; m++) run(s.runs, m);
      common(land, s); tex(land.u.uSnow, 1, snow); tex(land.u.uStain, 2, stain); gl.uniform4fv(land.u.uRing, s.ring); gl.uniform3fv(land.u.uCell, s.cell); gl.uniform1f(land.u.uGrid, s.grid); run(s.runs, LAND);
      if (s.marks) { gl.bindVertexArray(mvao); gl.bindBuffer(gl.ARRAY_BUFFER, mbo); gl.bufferData(gl.ARRAY_BUFFER, s.mark.subarray(0, s.marks * 12), gl.DYNAMIC_DRAW);
        common(mark, s); gl.uniform1f(mark.u.uAspect, W / H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.marks); gl.depthMask(true); gl.disable(gl.BLEND); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(none);
      gl.useProgram(down.p); let src = main;
      chain.forEach((c, i) => { tex(down.u.uT, 0, src.t); gl.uniform1f(down.u.uCut, i ? 0 : (hdr ? 1.0 : 0.8)); fill(down, c.f, c.w, c.h); src = c; });
      gl.useProgram(up.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = chain.length - 1; i > 0; i--) { tex(up.u.uT, 0, chain[i].t); fill(up, chain[i - 1].f, chain[i - 1].w, chain[i - 1].h); }
      gl.disable(gl.BLEND); gl.useProgram(last.p); tex(last.u.uT, 0, main.t); tex(last.u.uB, 1, chain[0].t); gl.uniform1f(last.u.uHurt, s.hurt || 0); fill(last, null, W, H);
    },
    // Small pictures of towers and creeps for the interface, drawn from the same models.
    portrait(inst, runs, tall, px) {
      const f = gl.createFramebuffer(), r = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), t = texture(px, px, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, px, px);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, px, px);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      gl.bindFramebuffer(gl.FRAMEBUFFER, r); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const k = 1.72 / tall, a = 0.42, C = Math.cos(a), S = Math.sin(a), my = tall * 0.47;
      const mats = new Float32Array(38); mats.set([k, 0, 0, 0, 0, k * C, -S * 0.3, 0, 0, -k * S, -C * 0.3, 0, 0, -my * C * k, 0, 1]); mats.set([0, 1, 3, -0.45, 0.72, 0.53], 32); mats[16] = mats[21] = mats[26] = mats[31] = 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, px, px); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibo); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.DYNAMIC_DRAW);
      common(body, { mats, time: 0.4, direct: true }); for (let m = 0; m < LAND; m++) run(runs, m);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r); gl.blitFramebuffer(0, 0, px, px, 0, 0, px, px, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, r); const b = new Uint8ClampedArray(px * px * 4); gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, b);
      const e = document.createElement('canvas'); e.width = e.height = px; const x = e.getContext('2d'), im = x.createImageData(px, px);
      for (let y = 0; y < px; y++) for (let i = 0; i < px; i++) { const p = (y * px + i) * 4, q = ((px - 1 - y) * px + i) * 4, al = b[q + 3]; for (let j = 0; j < 3; j++) im.data[p + j] = al ? Math.min(255, b[q + j] * 255 / al) : 0; im.data[p + 3] = al; }
      x.putImageData(im, 0, 0); [f, r].forEach(v => gl.deleteFramebuffer(v)); [c, d].forEach(v => gl.deleteRenderbuffer(v)); gl.deleteTexture(t); return e.toDataURL();
    },
  };
}
