"""Makes the link preview and the home screen icons in web/, from the game's own models.

    python3 -m http.server -d web 8000 &
    python3 tools/pictures.py [http://localhost:8000]     # needs playwright and Pillow

The scene is a real field with a lane cleared through it. A cast of creatures is set down in the
lane, and the camera goes where it never goes in play. FONT=file.woff2 supplies the title's face
where Google Fonts can't be reached.
"""
import base64, io, os, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

AT = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8000'
WEB = Path(__file__).resolve().parent.parent / 'web'

# Creature, x, z, turn, where in its stride, size, height.
CAST = [
    [8, 5.45, 5.4, .05, .3, 1.45, 0],
    [3, 3.1, 5.6, .2, .4, 1.15, 0], [3, 7.9, 5.0, -.2, .8, 1.15, 0],
    [0, 3.9, 9.6, .15, .12, 1.05, 0], [0, 6.9, 8.6, -.2, .6, 1, 0], [0, 3.2, 7.6, .1, .8, 1, 0], [0, 7.4, 7.2, 0, .35, 1, 0],
    [1, 6.7, 11.1, -.12, .62, 1.1, 0], [2, 4.9, 11.3, .2, .1, 1.1, 0],
    [4, 2.9, 6.5, .2, .3, 1, 2.5], [4, 8.4, 5.6, -.2, .7, 1, 2.7],
]

SCENE = """cast => {
  const e = bloodmaul.blood.e, h = e.bm_open(2, 4, 2), sell = c => e.bm_command(h, 3, 0, c);
  for (let z = 0; z < 17; z++) for (let x = 0; x < 11; x++) if ((x > 2 && x < 8) || (x + z * 2) % 3 === 0) sell(z * 11 + x);
  e.bm_window(h, 1200, 630, 0, 0, 0); for (let i = 0; i < 60; i++) { e.bm_step(h, 4); bloodmaul.blood.frame(h, 0, i / 15, .066, 2); }
  const stain = new Uint8Array(260 * 440 * 2); let r = 9; const R = () => (r = r * 16807 % 2147483647) / 2147483647;
  const splash = (x, z, size, a) => { const cx = (x + 1) * 20, cz = (z + 1) * 20, p = size * 20; for (let j = Math.max(0, cz - p | 0); j < cz + p; j++) for (let i = Math.max(0, cx - p | 0); i < cx + p; i++) { const d = ((i - cx) ** 2 + (j - cz) ** 2) / p / p, k = (j * 260 + i) * 2; if (d < 1) stain[k] = Math.min(255, stain[k] + a * (1 - d) * 255); } };
  for (let i = 0; i < 150; i++) { const x = 5.5 + (R() - .5) * 4.6, z = R() * 17; splash(x, z, .08 + R() * .35, .5 + R() * .4); for (let k = 0; k < 6; k++) splash(x + (R() - .5) * 1.2, z + (R() - .5) * 1.2, .03 + R() * .07, .9); }
  window.scene = { h, cast, stain };
}"""

SHOOT = """async ([eye, at, fov, W, H, warm, title]) => {
  const { h, cast, stain } = scene, B = bloodmaul, T = 20, f = B.blood.frame(h, 0, T, .016, 2);
  // Put the cast in among what is already there.
  const n = f.runs.length / 2, add = Array.from({ length: n }, () => []), inst = [], runs = new Uint32Array(n * 2);
  for (const [kind, x, z, yaw, stride, size, y] of cast) add[kind].push([x, y, z, yaw, size, 1, kind * 85 + stride * 24, 0, .95, .2, .12, 0, 0, 0, 0, x + z]);
  for (let m = 0, to = 0; m < n; m++) { const from = f.runs[m * 2], c = f.runs[m * 2 + 1]; inst.push(...f.inst.subarray(from * 16, (from + c) * 16), ...add[m].flat()); runs[m * 2] = to; to += runs[m * 2 + 1] = c + add[m].length; }
  // A lamp behind the camera, so the faces read.
  const light = f.light.map(v => v * 1.7); for (let z = 0; z < 92; z++) for (let x = 0; x < 60; x++) { const i = (z * 60 + x) * 3, k = Math.max(0, 1 - Math.hypot(x - 30, (z - 58) * .8) / 18) ** 2 * warm; light[i] += k * 1.5; light[i + 1] += k * .66; light[i + 2] += k * .46; }
  const sub = (a, b) => a.map((v, i) => v - b[i]), unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = unit(sub(eye, at)), x = unit(cross([0, 1, 0], z)), y = cross(z, x), k = 1 / Math.tan(fov / 2), near = .3, far = 160, d = (far + near) / (near - far), mats = Float32Array.from(f.mats);
  [0, 1, 2, 3].forEach(c => { const v = c < 3 ? [x[c], y[c], z[c]] : [-dot(x, eye), -dot(y, eye), -dot(z, eye)]; mats.set([k * H / W * v[0], k * v[1], d * v[2] + (c === 3 ? 2 * far * near / (near - far) : 0), -v[2]], c * 4); }); mats.set(eye, 32);
  B.gfx.resize(W, H); B.gfx.stain(stain); B.gfx.draw({ ...f, inst: Float32Array.from(inst), runs, light, mats, time: T, ring: new Float32Array(4), cell: new Float32Array(3), grid: 0, hurt: 0 });
  const out = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = out.getContext('2d'); g.filter = 'brightness(1.12) contrast(1.06)'; g.drawImage(document.getElementById('c'), 0, 0); g.filter = 'none';
  if (title) {
    await document.fonts.load('800 220px "Grenze Gotisch"'); g.textAlign = 'center'; g.font = '800 ' + title + 'px "Grenze Gotisch"';
    g.shadowColor = '#000'; g.shadowBlur = 60; g.shadowOffsetY = 18; g.fillStyle = '#c9b9b4'; g.fillText('Bloodmaul', W / 2, 224); g.shadowColor = 'transparent'; g.fillText('Bloodmaul', W / 2, 228); g.fillStyle = '#f0ebe8'; g.fillText('Bloodmaul', W / 2, 224);
  }
  return out.toDataURL('image/png').split(',')[1];
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 1200, 'height': 720})
    if os.environ.get('FONT'):
        face = base64.b64encode(Path(os.environ['FONT']).read_bytes()).decode()
        page.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(content_type='text/css', body="@font-face{font-family:'Grenze Gotisch';font-weight:800;src:url(data:font/woff2;base64,%s)}" % face))
    page.goto(AT); page.wait_for_function('window.bloodmaul', timeout=120000); page.evaluate('bloodmaul.stop()'); page.wait_for_timeout(300)
    page.evaluate(SCENE, CAST)
    shoot = lambda *a: Image.open(io.BytesIO(base64.b64decode(page.evaluate(SHOOT, list(a))))).convert('RGB')
    shoot([5.9, .8, 14.6], [5.35, 3.0, 1], .64, 1200, 630, 1, 248).save(WEB / 'preview.jpg', quality=88, optimize=True, progressive=True)
    # For the icon, the big one alone, smaller, so that its head stands before the open gate.
    page.evaluate('cast => { scene.cast = cast; }', [[8, 5.5, 2.6, .05, .3, 1, 0]])
    face = shoot([5.53, 2.42, 6.2], [5.53, 1.68, 2.6], .25, 1024, 1024, 1.4, 0)
    for size in (512, 192, 180): face.resize((size, size), Image.LANCZOS).save(WEB / f'icon-{size}.png', optimize=True)
    browser.close()
