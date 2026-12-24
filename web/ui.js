// Small helpers for the page around the field. Every movement here runs on a curve that Blood
// worked out from the same springs that move the towers and the camera.
export const $ = id => document.getElementById(id);
export const show = (el, v) => { if (el.hidden === v) el.hidden = !v; };
export const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };
export const make = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in props) k === 'class' ? e.className = props[k] : k in e && k !== 'style' ? e[k] = props[k] : e.setAttribute(k, props[k]);
  e.append(...kids.filter(k => k !== '' && k != null && k !== false)); return e;
};
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('bloodmaul.' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('bloodmaul.' + k) : localStorage.setItem('bloodmaul.' + k, JSON.stringify(v)); } catch {} },
};
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

const SPRINGS = ['quick', 'snap', 'settle', 'thud', 'sway', 'kick', 'glide'], curve = {};
export const tune = blood => {
  SPRINGS.forEach((n, i) => { curve[n] = blood.ease(i); });
  const s = document.documentElement.style; for (const n of ['quick', 'snap', 'settle']) { s.setProperty('--' + n, curve[n].css); s.setProperty(`--${n}-ms`, curve[n].ms + 'ms'); }
};
// Move an element to a new transform (and opacity) from wherever it is right now, so a movement
// can be turned round halfway without a jump.
export const move = (el, to, spring = 'settle', { from, delay = 0, done } = {}) => {
  const now = getComputedStyle(el), a = from ?? { transform: now.transform === 'none' ? 'translate(0,0)' : now.transform, opacity: now.opacity }, c = curve[spring] ?? { ms: 200, css: 'ease-out' };
  el._go?.cancel(); const keys = [{}, {}];
  for (const k in to) { keys[0][k] = a[k] ?? now[k]; keys[1][k] = to[k]; el.style[k] = to[k]; }
  if (calm.matches) { delete keys[0].transform; delete keys[1].transform; }
  const go = el._go = el.animate(keys, { duration: calm.matches ? 120 : c.ms, easing: calm.matches ? 'linear' : c.css, delay, fill: 'backwards' });
  go.onfinish = () => { if (el._go === go) el._go = null; done?.(); }; return go;
};
// Bring a list in, each a moment after the last.
export const cascade = (els, gap = 26, y = 26) => { [...els].forEach((el, i) => { if (!el.hidden) move(el, { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: `translateY(${y + i * 5}px)`, opacity: 0 }, delay: i * gap }); }); };
// The highlight that slides behind a row of choices. Its leading edge leaves first, so it
// stretches toward where it is going.
export const slide = (bar, to) => {
  if (!to) return; const L = to.offsetLeft, W = to.offsetWidth, was = bar._at; bar._at = [L, W]; bar.style.left = L + 'px'; bar.style.width = W + 'px';
  if (!was || (was[0] === L && was[1] === W) || calm.matches || !W) return; const l0 = Math.min(was[0], L), r0 = Math.max(was[0] + was[1], L + W), c = curve.snap;
  bar._go?.cancel(); bar._go = bar.animate([{ left: was[0] + 'px', width: was[1] + 'px' }, { left: l0 + 'px', width: r0 - l0 + 'px', offset: 0.28, easing: c.css }, { left: L + 'px', width: W + 'px' }], { duration: c.ms * 1.35, easing: 'cubic-bezier(.3,0,.6,1)' });
};
// A number whose digits roll to their new places.
export const roll = (el, s) => {
  if (el._s === s) return; const old = el._s; el._s = s; el.setAttribute('aria-label', s); if (!/^[\d,]+$/.test(s)) { el.className = ''; el.textContent = s; el._n = 0; return; }
  el.className = 'roll'; const cs = [...s]; if (el._n !== cs.length || !/^[\d,]+$/.test(old ?? '')) { el._n = cs.length; el.replaceChildren(...cs.map(c => c === ',' ? make('i', { class: 'c', textContent: ',' }) : make('i', {}, make('span', {}, ...'0123456789'.split('').map(d => make('span', { textContent: d, style: 'display:block' })))))); }
  cs.forEach((c, i) => { if (c !== ',') el.children[i].firstChild.style.transform = `translateY(${-c * 10}%)`; });
};
// Finger down and up on something that can also be dragged out of its row.
export const grab = (el, { start, drag, drop }) => {
  let id = null, from, live = false;
  el.addEventListener('pointerdown', ev => { if (ev.button) return; id = ev.pointerId; from = [ev.clientX, ev.clientY]; live = false; });
  const on = ev => { if (ev.pointerId !== id) return; const dx = ev.clientX - from[0], dy = ev.clientY - from[1];
    if (!live && -dy > 10 && -dy > Math.abs(dx) * 0.9 && start(ev)) { live = true; el.setPointerCapture?.(id); } if (live) { ev.preventDefault(); drag(ev); } };
  const off = ev => { if (ev.pointerId !== id) return; id = null; if (live) { live = false; el._dragged = performance.now(); drop(ev, ev.type === 'pointercancel'); } };
  el.addEventListener('pointermove', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off);
  el.addEventListener('touchmove', ev => { if (live) ev.preventDefault(); }, { passive: false });
};
