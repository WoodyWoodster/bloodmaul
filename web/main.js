// The host: turns fingers into commands and numbers into panels. Every rule lives in Blood.
import { wake } from './blood.js';
import { makeRenderer } from './gl.js';
import { makeSound } from './sound.js';
import { WASM } from './wasm.js';
import { $, show, text, make, store, calm, tune, move, cascade, slide, roll, grab } from './ui.js';

const MAUL = 0, WAR = 1, BATH = 2, DEMO = 3, NONE = 99, OUT = 999;
const TINT = ['#d4213d', '#e4d3a8', '#f2bb35', '#67bfe6', '#ff8226', '#9a56f5'], BEATS = e => (e + 1) % 6, FEARS = e => (e + 5) % 6;
const HARD = [['Very easy', 100], ['Easy', 40], ['Normal', 20], ['Hard', 10], ['Perfection', 1]];
const WHY = ['', 'That spot is taken', 'Not enough gold', 'You need that element first', 'That would seal the maze. Leave them one way through.', 'A creep is standing there'];
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>';

const boot = async saved => {
  const raw = Uint8Array.from(atob(WASM), c => c.charCodeAt(0));
  const blood = await wake(raw), e = blood.e, cat = blood.catalog(), canvas = $('c'); tune(blood);
  await blood.cast(p => { $('bar2').firstChild.style.transform = `scaleX(${p})`; });
  const gfx = makeRenderer(canvas, blood); if (!gfx) { text($('waitS'), 'This browser has WebGL 2 turned off, and the game needs it.'); return; }
  const sound = makeSound(blood); sound.on = store.get('sound') ?? true; sound.music = store.get('music') ?? true;
  const pics = {}, pic = (k, l = 1) => pics[k + '.' + l] ??= (() => { const p = blood.portrait(k, l); return gfx.portrait(p.inst, p.runs, k >= 100 ? [1, 0.8, 0.5, 1.2, 1.05, 0.8, 0.55, 0.95, 2.4][k - 100] : [1, 1.2, 1.62, 1.72][cat.towers[k].role] + (k > 23 ? 0.3 : 0), 168); })();

  let h = 0n, mode = DEMO, seed = 1, hard = store.get('hard') ?? 2, hud = new Float32Array(64), speed = 1, sheet = null, tab = 'build', me = 0, looking = 0;
  let stainAt = -9, ghost = NONE, picked = OUT, cell = -1, why = 0, time = 0, acc = 0, hurt = 0, lastLives = 0, shopKey = '', selKey = '', overSeen = 0, doneSeen = 0, bars = [0, 0];
  const meter = { sim: 0, frame: 0, fps: 60 };

  const open = (m, s, hd, run) => {
    if (h) e.bm_close(h); mode = m; seed = s; hard = hd; h = run ? blood.replay(m, s, hd, run.tick, run.log) : e.bm_open(m, s, hd); me = looking = 0;
    ghost = NONE; picked = OUT; cell = -1; acc = 0; hurt = 0; speed = 1; tab = 'build'; shopKey = selKey = ''; overSeen = 0; stainAt = -9; hud = blood.hud(h, me, OUT).slice(); lastLives = hud[4]; doneSeen = hud[20];
    const play = m !== DEMO; for (const id of ['top', 'dock']) show($(id), play); show($('title'), !play); show($('fields'), m === WAR); show($('tabs'), m === WAR); show($('speed'), m !== BATH); closeSheet(); text($('speed'), '1x');
    if (m === BATH) command(9, 10, 0); layout();
    if (play) { move($('top'), { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: 'translateY(-60px)', opacity: 0 } }); move($('dock'), { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: 'translateY(170px)', opacity: 0 } }); } else titleScreen(true);
  };
  const command = (op, a = 0, c = 0) => e.bm_command(h, op, a, c);
  const toast = s => {
    const box = $('toast'), el = make('div', { textContent: s }); for (const o of box.children) move(o, { transform: 'translateY(-14px) scale(.94)', opacity: 0 }, 'quick', { done: () => o.remove() });
    box.append(el); move(el, { transform: 'translateY(0) scale(1)', opacity: 1 }, 'snap', { from: { transform: 'translateY(-22px) scale(.9)', opacity: 0 } });
    clearTimeout(toast.t); toast.t = setTimeout(() => move(el, { transform: 'translateY(-14px) scale(.96)', opacity: 0 }, 'quick', { done: () => el.remove() }), 2000 + s.length * 14);
  };
  const save = () => { if (mode !== MAUL || hud[1] === 2 || hud[3] < 1) return; store.set('run', { v: 3, seed, hard, tick: hud[2], level: hud[3], lives: hud[4], log: blood.log(h) }); };

  // ── Layout and sharpness ──
  // When frames run long, trade detail before sharpness, and take the trade back if it bought
  // nothing: a phone saving battery holds 30 frames whatever is drawn.
  const STEPS = [[2, 1], [1, 1], [1, 0.84], [0, 0.7], [0, 0.58]]; let grade = 0, seen = 0, pace = 16, before = 0, settled = false;
  const layout = () => {
    const w = innerWidth, hh = innerHeight, r = Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.5) * STEPS[grade][1]; gfx.resize(Math.round(w * r), Math.round(hh * r));
    bars = mode === DEMO ? [hh * 0.2, hh * 0.24] : [$('top').offsetHeight, $('tray').offsetHeight + parseFloat(getComputedStyle($('dock')).paddingBottom)];
  };
  const judge = dt => {
    if (dt > 0.2 || document.hidden) return; pace += (dt * 1000 - pace) * 0.04; seen++;
    if (before) { if (seen > 110) { if (pace > before * 0.86) { grade--; settled = true; layout(); } before = 0; seen = 0; } return; }
    if (seen > 90 && !settled && pace > (grade ? 26 : 21) && grade < STEPS.length - 1) { before = pace; grade++; seen = 0; layout(); }
    if (settled && pace > 48) { settled = false; seen = 0; }
  };
  addEventListener('resize', layout);

  // ── Title ──
  const titleScreen = enter => {
    const box = $('hard'); if (!box.firstChild) { const bar = make('i'); box.append(bar, ...HARD.map(([n, l], i) => make('button', { onclick() { hard = i; store.set('hard', i); titleScreen(); sound.start(); sound.play(40); } }, make('b', { textContent: l }), n))); }
    [...box.children].slice(1).forEach((b, i) => { b.classList.toggle('on', i === hard); b.setAttribute('aria-pressed', i === hard); }); slide(box.firstChild, box.children[hard + 1]);
    let run = store.get('run'); if (run && run.v !== 3) { store.set('run', null); run = null; } const b = $('resume'), first = document.querySelector('[data-mode="0"]'); show(b, !!run); first.classList.toggle('main', !run);
    if (run) b.replaceChildren(make('b', { textContent: 'Continue at level ' + run.level }), make('small', { textContent: `${HARD[run.hard][0]}, ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left` }));
    if (enter) { cascade($('modes').children, 40, 40); move(document.querySelector('#title header'), { transform: 'translateY(0) scale(1)', opacity: 1 }, 'glide', { from: { transform: 'translateY(-24px) scale(1.06)', opacity: 0 } }); }
  };
  const fresh = () => (Math.random() * 1e9) >>> 0;
  $('resume').onclick = () => { sound.start(); const run = store.get('run'); if (!run) return; text($('waitS'), 'Replaying your run'); show($('wait'), true); setTimeout(() => { open(MAUL, run.seed, run.hard, run); show($('wait'), false); pause(); }, 60); };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sound.start(); sound.play(15); open(+b.dataset.mode, fresh(), hard); });

  // ── Sheets ──
  const card = (name, ...kids) => {
    const was = sheet; sheet = name; const c = $('card'); c.replaceChildren(make('div', { class: 'grab' }), ...kids.filter(Boolean)); show($('sheet'), true); c.scrollTop = 0;
    if (was) return; move($('veil'), { opacity: 0.6 }, 'settle', { from: { opacity: 0 } }); move(c, { transform: 'translateY(0)' }, 'settle', { from: { transform: `translateY(${c.offsetHeight + 40}px)` } }); cascade(c.querySelectorAll('.els>*,.modes>*,dl'), 24, 30);
    if (name === 'pause') grabSheet(c);
  };
  const closeSheet = () => { if (!sheet) { show($('sheet'), false); return; } sheet = null; const c = $('card'); move($('veil'), { opacity: 0 }, 'settle'); move(c, { transform: `translateY(${c.offsetHeight + 40}px)` }, 'settle', { done: () => { if (!sheet) show($('sheet'), false); } }); };
  // The pause sheet follows a finger down and goes away if it is flung or taken far enough.
  const grabSheet = c => { const g = c.querySelector('.grab'); let y0 = null, y = 0, v = 0, t = 0; g.onpointerdown = ev => { y0 = ev.clientY; y = v = 0; t = ev.timeStamp; g.setPointerCapture(ev.pointerId); c._go?.cancel(); };
    g.onpointermove = ev => { if (y0 === null) return; const d = ev.clientY - y0, n = d < 0 ? d * 0.18 : d; v = (n - y) / Math.max(ev.timeStamp - t, 1); t = ev.timeStamp; y = n; c.style.transform = `translateY(${y}px)`; $('veil').style.opacity = 0.6 * (1 - Math.max(0, y) / c.offsetHeight); };
    g.onpointerup = g.onpointercancel = () => { if (y0 === null) return; y0 = null; if (v > 0.5 || y > c.offsetHeight * 0.35) closeSheet(); else { move(c, { transform: 'translateY(0)' }, 'snap'); move($('veil'), { opacity: 0.6 }, 'snap'); } }; };
  $('veil').onclick = () => { if (sheet === 'pause') closeSheet(); };
  const big = (label, note, on, main) => make('button', { class: 'mode key' + (main ? ' main' : ''), onclick: on }, make('b', { textContent: label }), note ? make('small', { textContent: note }) : '');
  const choose = () => {
    const have = i => hud[11 + i], first = !hud.slice(11, 17).some(Boolean);
    const rows = cat.elems.map((el, i) => {
      const lv = have(i), duo = lv ? [] : cat.towers.map((t, k) => [t, k]).filter(([t, k]) => k > 23 && (t.a === i && have(t.b) || t.b === i && have(t.a))).map(([t]) => t.name);
      const p = make('span', { class: 'pips' }, ...[1, 2, 3].map(j => make('i', { class: j <= lv ? 'on' : '' }))); p.style.setProperty('--c', TINT[i]);
      return make('button', { class: 'el key', disabled: lv >= 3, onclick() { sound.start(); if (command(6, i) === 0) { sound.play(21); closeSheet(); if (hud[3] > 0 && !store.get('infuse')) { store.set('infuse', 1); toast('Build a bigger tower over an old one. The old price counts toward it.'); } shopKey = ''; refresh(); if (hud[10] > 0) choose(); } } },
        make('span', { class: 'quad' }, ...[0, 1, 2, 3].map(r => make('img', { src: pic(i * 4 + r), alt: '' }))),
        make('span', {}, make('b', { textContent: el.name }), make('small', { textContent: lv === 1 ? `Unlocks ${cat.towers[i * 4 + 3].name}, and level 2.` : lv ? 'Raises its towers to level 3.' : el.text }), make('small', { textContent: `Beats ${cat.elems[BEATS(i)].name}, fears ${cat.elems[FEARS(i)].name}` }), duo.length ? make('small', { class: 'duo', textContent: 'Unlocks ' + duo.join(', ') }) : ''), first ? '' : p);
    });
    card('pick', make('h2', { textContent: first ? 'Choose your element' : 'Choose an element' }), make('p', { textContent: first ? 'Each has four towers of its own. You choose again every five levels, and two elements join into a dual tower.' : 'Take a new one to unlock dual towers, or raise one you have.' }), make('div', { class: 'els' }, ...rows));
  };
  const fillHood = () => { const d = $('hood'); if (!d) return; const ms = v => v < 1 ? Math.round(v * 1000) + ' µs' : v.toFixed(1) + ' ms', rows = [['Simulation tick', ms(meter.sim)], ['Laying out a frame', ms(meter.frame)], ['Creeps alive', Math.round(hud[8]).toLocaleString()], ['Triangles sculpted', Math.round(blood.models.index.length / 3).toLocaleString()], ['Whole game, compiled', Math.round(raw.length / 1024) + ' KB'], ['Asset files', '0']]; d.replaceChildren(...rows.flatMap(([a, b]) => [make('dt', { textContent: a }), make('dd', { textContent: b })])); };
  const pause = () => {
    save(); const flip = (k, label) => big(`${label} ${sound[k] ? 'on' : 'off'}`, '', ev => { sound.start(); sound[k] = !sound[k]; store.set(k === 'on' ? 'sound' : k, sound[k]); ev.currentTarget.firstChild.textContent = `${label} ${sound[k] ? 'on' : 'off'}`; });
    card('pause', make('h2', { textContent: 'Paused' }), make('p', { textContent: 'What Blood is doing under the hood' }), make('dl', { id: 'hood' }), make('div', { class: 'modes' }, big('Resume', '', closeSheet, true), make('div', { class: 'two' }, flip('on', 'Sound'), flip('music', 'Music')),
      make('claude-share', { style: 'justify-self:center' }), big('Leave to title', mode === MAUL ? 'Your run is saved' : '', () => { save(); open(DEMO, fresh(), hard); }))); fillHood();
  };
  const finish = () => {
    const won = hud[1] === 1, lv = hud[3]; if (mode === MAUL) { store.set('run', null); const best = store.get('best') ?? {}; if (lv > (best[hard] ?? 0)) { best[hard] = lv; store.set('best', best); } }
    const best = (store.get('best') ?? {})[hard];
    card('over', make('h2', { textContent: won ? (mode === WAR ? 'Their Heart stopped' : 'The Heart still beats') : 'The Heart has stopped' }),
      make('p', { textContent: mode === WAR ? (won ? 'Your sends broke through.' : 'Their sends broke through.') : won ? `All 30 levels on ${HARD[hard][0]}, with ${hud[4]} ${hud[4] === 1 ? 'life' : 'lives'} left.` : `You reached level ${lv} on ${HARD[hard][0]}.` }),
      make('dl', {}, ...[['Creeps killed', hud[9]], ['Creeps leaked', hud[22]], ['Towers standing', hud[21]], ['Steps through your maze', Math.round(hud[26])], mode === MAUL && best ? ['Best level on ' + HARD[hard][0], best] : null].filter(Boolean).flatMap(([a, b]) => [make('dt', { textContent: a }), make('dd', { textContent: b.toLocaleString() })])),
      make('div', { class: 'modes' }, won && mode === MAUL ? big('Keep going', 'Endless levels, same maze', () => { command(8); overSeen = 0; closeSheet(); }, true) : '', big('Play again', '', () => open(mode, fresh(), hard), !(won && mode === MAUL)), big('Title', '', () => open(DEMO, fresh(), hard))));
  };

  // ── Dock ──
  const cap = k => { const t = cat.towers[k], a = hud[11 + t.a]; if (t.b < 6) return Math.min(a, hud[11 + t.b]); return !a ? 0 : t.role === 0 ? 1 : t.role === 1 ? 3 : t.role === 3 && a < 2 ? 0 : a; };
  const inShop = k => cap(k) > 0 || cat.towers[k].role === 3 && hud[11 + cat.towers[k].a] > 0;
  const dots = t => make('em', {}, ...[t.a, t.b].filter(x => x < 6).map(x => { const s = make('span', { class: 'dot' }); s.style.background = TINT[x]; return s; }));
  const traits = t => [t.chain && 'chains', t.slow && 'slows', t.splash && 'splashes', t.burn && 'burns', t.bleed && 'bleeds', t.crit && 'impales', t.drain && 'drains', t.ground && 'ground only'].filter(Boolean).join(', ');
  const told = {}, cap1 = s => s.replace(/^./, c => c.toUpperCase()), tiles = new Map(); let carried = null;
  const tileFor = k => {
    const t = cat.towers[k], cost = make('span'), b = make('button', { class: 'tile key' }, make('img', { src: pic(k), alt: '', draggable: false }), dots(t), make('b', { textContent: t.name }), cost);
    const shut = () => cap(k) === 0, no = () => toast(`${t.name} needs ${cat.elems[t.a].name} at level 2`);
    b.onclick = () => { if (performance.now() - (b._dragged ?? -999) < 250) return; sound.start(); sound.play(40); if (shut()) { no(); return; } arm(ghost === k ? NONE : k); if (ghost === k && !told[k]) { told[k] = 1; toast(t.text ?? cap1(traits(t)) + '.'); } };
    // Pull a tower straight up out of the tray and drop it on the field.
    grab(b, { start() { if (shut() || looking !== me) return false; sound.start(); arm(k); carried = b; b.classList.add('away'); move($('tray'), { transform: 'translateY(58%)' }, 'settle'); return true; }, drag(ev) { aim(ev.clientX, ev.clientY - 62); },
      drop(ev, lost) { carried = null; b.classList.remove('away'); move($('tray'), { transform: 'translateY(0)' }, 'snap'); if (!lost && cell >= 0) place(cell); arm(NONE); } });
    b._cost = cost; return b;
  };
  const drawShop = () => {
    const list = cat.towers.map((t, k) => k).filter(inShop), key = list.join(), row = $('shop');
    if (key !== shopKey) { shopKey = key; const old = new Set(row.children); row.replaceChildren(...list.map(k => { let b = tiles.get(k); if (!b) tiles.set(k, b = tileFor(k)); return b; })); cascade([...row.children].filter(b => !old.has(b)), 30, 34); }
    for (const k of list) { const t = cat.towers[k], b = tiles.get(k), shut = cap(k) === 0, s = (shut ? 1 : 0) + (hud[5] < t.cost ? 2 : 0) + (k === ghost ? 4 : 0); if (b._s === s) continue; b._s = s; b.classList.toggle('poor', s % 4 > 0); b.classList.toggle('on', s > 3); text(b._cost, shut ? cat.elems[t.a].name + ' 2' : String(t.cost)); b.setAttribute('aria-label', `${t.name}, ${shut ? 'locked' : t.cost + ' gold'}. ${t.text ?? traits(t)}`); }
  };
  const drawSends = () => { const row = $('sends');
    if (!row.firstChild) row.append(...cat.sends.map((s, i) => make('button', { class: 'tile key', onclick() { const r = command(7, i); r ? toast(WHY[2]) : (sound.play(40), toast(`${s.count} ${cat.creeps[s.kind]} sent. Income up ${s.income}.`)); } }, make('img', { src: pic(100 + s.kind), alt: '', draggable: false }), make('b', { textContent: `${s.count} ${cat.creeps[s.kind]}` }), make('span', { textContent: s.cost }))));
    cat.sends.forEach((s, i) => row.children[i].classList.toggle('poor', hud[5] < s.cost)); };
  const drawSel = () => {
    const k = hud[33], t = cat.towers[k], lv = hud[34], up = hud[38], key = [picked, k, lv, hud[5] >= up, hud[39], hud[40], hud[41], hud[42].toFixed(1), hud[43]].join(); if (key === selKey) return; selKey = key;
    const el = $('sel'), wall = t.role === 0, locked = up && hud[43] <= lv, stat = wall ? t.text + ' Build on top of it any time; its price counts.' : `Level ${lv} of 3. ${Math.round(hud[35])} damage every ${hud[36].toFixed(1)} s, reach ${hud[37].toFixed(1)}`, close = make('button', { class: 'x key', onclick() { picked = OUT; refresh(); } }); close.innerHTML = X; close.setAttribute('aria-label', 'Close');
    el.replaceChildren(make('img', { src: pic(k, lv), alt: '' }), make('div', {}, make('h2', { textContent: t.name }), make('p', { textContent: stat }), wall ? '' : make('p', { textContent: [t.text?.replace(/\.$/, '') ?? cap1(traits(t)), hud[42] > 0.02 && `+${Math.round(hud[42] * 100)}% from bloody snow`, `${hud[41]} kills`].filter(Boolean).join('. ') })), close,
      make('div', { class: 'acts' }, wall ? '' : make('button', { class: 'act main key', disabled: !up || locked, onclick() { const r = command(2, 0, picked); if (r) toast(WHY[r]); }, textContent: !up ? 'Fully raised' : locked ? (t.b < 6 ? 'Raise both elements' : `Needs more ${cat.elems[t.a].name}`) : `Upgrade for ${Math.round(up)}` }), wall ? '' : make('button', { class: 'act key', onclick() { command(4, (hud[40] + 1) % 3, picked); }, textContent: ['First', 'Toughest', 'Closest'][hud[40]] }), make('button', { class: 'act key', onclick() { if (command(3, 0, picked) === 0) { picked = OUT; } }, textContent: `Sell for ${Math.round(hud[39])}` })));
  };
  // One panel at a time in the tray; the new one comes from the side it belongs to.
  let panel = 'shop'; const ORDER = ['shop', 'sends', 'sel'];
  const flipTo = p => { if (p === panel) return; const from = $(panel), to = $(p), up = p === 'sel' || panel === 'sel', dir = ORDER.indexOf(p) > ORDER.indexOf(panel) ? 1 : -1, off = d => up ? `translateY(${d * 26}px) scale(.97)` : `translateX(${d * 60}px)`; panel = p;
    show(to, true); move(to, { transform: 'translate(0,0)', opacity: 1 }, 'settle', { from: { transform: off(dir), opacity: 0 } }); move(from, { transform: off(-dir), opacity: 0 }, 'quick', { done: () => { if (panel !== from.id) show(from, false); } }); };
  const arm = k => { ghost = k; picked = OUT; cell = -1; if (k === NONE) e.bm_ghost(h, me, NONE, OUT); if (k !== NONE && looking !== me) lookAt(me); refresh(); };
  const lookAt = s => { looking = s; stainAt = -9; refresh(); };
  const place = c => { const r = command(1, ghost, c); if (r) toast(WHY[r]); else navigator.vibrate?.(8); return r; };
  $('tabs').onclick = ev => { const t = ev.target.dataset.t; if (!t) return; tab = t; arm(NONE); sound.play(40); };
  $('speed').onclick = () => { speed = speed % 3 + 1; text($('speed'), speed + 'x'); };
  $('menu').onclick = () => { sound.start(); pause(); };
  $('call').onclick = () => { sound.start(); if (mode === BATH) { command(9, 10, 0); return; } if (command(5)) toast('Wait until they are all through the gate'); };

  const label = (el, a, b) => { const k = a + '|' + b; if (el._k === k) return; const first = !el._k; el._k = k; el.replaceChildren(make('b', { textContent: a }), make('small', { textContent: b })); if (first) return; };
  const refresh = () => {
    hud = blood.hud(h, me, picked).slice(); if (mode === DEMO) return;
    roll($('livesN'), mode === BATH ? '∞' : String(Math.max(0, hud[4]))); if (hud[4] < lastLives) { hurt = 1; const l = $('lives'); l.animate(calm.matches ? [{ background: '#b3122a' }, {}] : [{ background: '#b3122a', transform: 'scale(1.16)' }, { transform: 'scale(.97)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' }); navigator.vibrate?.(30); } lastLives = hud[4];
    roll($('gold'), mode === BATH ? '∞' : Math.floor(hud[5]).toLocaleString('en-US'));
    const lv = hud[3], next = blood.wave(seed, lv + 1), el = next.elem < 6 ? ', ' + cat.elems[next.elem].name : '', desc = `${next.count} ${next.count === 1 ? (lv + 1 === 30 ? 'Red Duke' : 'Colossus') : cat.creeps[next.kind]}${el}${next.kind === 4 ? ', flying' : ''}`, call = $('call');
    if (mode === BATH) { text($('lvlN'), `${hud[8].toLocaleString()} creeps`); text($('lvlS'), `${meter.sim.toFixed(1)} ms a tick, ${Math.round(meter.fps)} fps`); call.disabled = false; label(call, 'Pour in 1,000 more', 'Tap as fast as you like'); }
    else {
      text($('lvlN'), lv < 1 ? (mode === WAR ? 'Before level 1' : 'Level 1 of 30') : lv > 30 || hud[28] || mode === WAR ? `Level ${lv}` : `Level ${lv} of 30`);
      const cur = blood.wave(seed, Math.max(lv, 1)), weak = cur.elem < 6 ? `, weak to ${cat.elems[FEARS(cur.elem)].name}` : '';
      text($('lvlS'), mode === WAR ? `+${Math.round(hud[6])} gold in ${Math.ceil(hud[18])} s` : hud[8] > 0 || hud[17] > 0 ? `${hud[8]} left${weak}` : lv < 1 ? 'Build your maze' : 'Clear');
      const early = Math.floor(Math.max(0, hud[7]) * 0.6), busy = mode === WAR || hud[17] > 0;
      call.disabled = busy; label(call, mode === WAR ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : lv < 1 ? 'Start level 1' : hud[7] > 0 ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : busy ? `Level ${lv + 1} is next` : `Call level ${lv + 1} early`, desc + (early && !busy && lv > 0 ? `. Call now for +${early}` : ''));
    }
    if (mode === WAR) drawFields();
    if (picked !== OUT && !hud[32]) picked = OUT; const sel = picked !== OUT;
    if (mode === WAR) { for (const b of $('tabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === tab); slide($('tabs').firstChild, $('tabs').querySelector('.on')); }
    if (sel) drawSel(); else { selKey = ''; tab === 'send' ? drawSends() : drawShop(); } flipTo(sel ? 'sel' : tab === 'send' ? 'sends' : 'shop');
    if (hud[20] > doneSeen) { doneSeen = hud[20]; if (hud[19] && mode !== BATH) toast(`Level ${hud[20]} clear. +${Math.round(hud[19])} gold.`); save(); }
    if (hud[1] && !overSeen) { overSeen = 1; setTimeout(finish, 1500); }
    if (hud[10] > 0 && !sheet && !hud[1] && mode !== BATH) choose(); if (sheet === 'pause') fillHood();
  };
  const drawFields = () => { const box = $('fields'), n = 2; while (box.children.length < n) { const i = box.children.length; box.append(make('button', { class: 'key', onclick() { arm(NONE); lookAt(i); sound.play(40); } }, make('span'), make('b'))); }
    for (let i = 0; i < n; i++) { const b = box.children[i]; b.classList.toggle('on', i === looking); text(b.children[0], i === me ? 'You' : 'Rival'); text(b.children[1], String(Math.max(0, i === me ? hud[4] : hud[23]))); } };

  // ── Touch ──
  const fingers = new Map(); let pinched = false, moved = 0, startAt = null, was = null, wasT = 0;
  const nx = x => x / innerWidth * 2 - 1, ny = y => 1 - y / innerHeight * 2, cellAt = (x, y) => e.bm_pick(h, nx(x), ny(y));
  const aim = (x, y) => { const c = cellAt(x, y); if (c !== cell && c >= 0 && ghost !== NONE && cell >= 0) navigator.vibrate?.(3); cell = c; why = ghost !== NONE ? e.bm_ghost(h, me, ghost, c < 0 ? OUT : c) : 0; };
  // Once a finger starts to slide, the tower rises clear of it so the spot stays in view.
  const lifted = ev => ev.pointerType === 'mouse' ? 0 : Math.min(1, Math.max(0, moved - 9) / 46) * 58;
  const center = () => { const p = [...fingers.values()]; if (p.length < 2) return [p[0][0], p[0][1], 0]; return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; };
  canvas.addEventListener('pointerdown', ev => { if (mode === DEMO) return; sound.start(); canvas.setPointerCapture?.(ev.pointerId); fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); was = center(); wasT = ev.timeStamp; if (fingers.size === 1) { pinched = false; moved = 0; startAt = [ev.clientX, ev.clientY]; if (ghost !== NONE && looking === me) aim(ev.clientX, ev.clientY); } else { pinched = true; if (ghost !== NONE) { e.bm_ghost(h, me, ghost, OUT); cell = -1; } } });
  canvas.addEventListener('pointermove', ev => {
    if (mode === DEMO) return; if (!fingers.has(ev.pointerId)) { if (ev.pointerType === 'mouse' && ghost !== NONE && looking === me) aim(ev.clientX, ev.clientY); return; }
    fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); moved = Math.max(moved, Math.hypot(ev.clientX - startAt[0], ev.clientY - startAt[1]));
    if (ghost !== NONE && looking === me && !pinched) { aim(ev.clientX, ev.clientY - lifted(ev)); return; }
    if (!pinched && moved < 9) { was = center(); return; }
    const now = center(), dt = Math.max(ev.timeStamp - wasT, 1) / 1000; e.bm_drag(h, nx(was[0]), ny(was[1]), nx(now[0]), ny(now[1]), was[2] && now[2] ? now[2] / was[2] : 1, dt); was = now; wasT = ev.timeStamp;
  });
  const lift = ev => {
    if (!fingers.delete(ev.pointerId) || mode === DEMO) return; if (fingers.size) { was = center(); return; } e.bm_release(h); if (ev.type === 'pointercancel' || pinched) return;
    if (ghost !== NONE && looking === me) {
      const c = cellAt(ev.clientX, ev.clientY - lifted(ev)); if (c < 0) { arm(NONE); return; } const taken = blood.hud(h, me, c)[32], r = moved < 9 && taken && command(1, ghost, c) === 1 ? 1 : moved < 9 && taken ? 0 : place(c);
      if (r === 1 && taken && moved < 9) { arm(NONE); picked = c; refresh(); return; } if (ev.pointerType !== 'mouse') { cell = -1; e.bm_ghost(h, me, ghost, OUT); } else aim(ev.clientX, ev.clientY); refresh();
    } else if (moved < 9 && looking === me) { const c = cellAt(ev.clientX, ev.clientY), at = c >= 0 && blood.hud(h, me, c)[32]; picked = at && c !== picked ? c : OUT; if (at) sound.play(40); refresh(); }
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); let wheel = 0;
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); if (mode === DEMO) return; const x = nx(ev.clientX), y = ny(ev.clientY); e.bm_drag(h, x, y, x, y, Math.exp(-ev.deltaY * 0.0016), 0.016); clearTimeout(wheel); wheel = setTimeout(() => e.bm_release(h), 90); }, { passive: false });
  document.addEventListener('gesturestart', ev => ev.preventDefault());
  addEventListener('keydown', ev => {
    if (mode === DEMO || ev.metaKey || ev.ctrlKey || ev.target.tagName === 'INPUT') return; const k = ev.key.toLowerCase();
    if (k === 'escape') { if (sheet === 'pause') closeSheet(); else if (ghost !== NONE || picked !== OUT) arm(NONE); else if (!sheet) pause(); return; }
    if (sheet) return; if (k === ' ' && ev.target === document.body) { ev.preventDefault(); pause(); } if (k === 'g') $('call').click(); if (k === 'f') $('speed').click(); if (k === 'u' && picked !== OUT) command(2, 0, picked); if (k === 'x' && picked !== OUT) command(3, 0, picked);
    if (k >= '1' && k <= '9') { const list = cat.towers.map((t, i) => i).filter(i => cap(i) > 0), t = list[+k - 1]; if (t !== undefined) { tab = 'build'; arm(t); } }
  });
  document.addEventListener('visibilitychange', () => { sound.rest(document.hidden); if (document.hidden) { save(); if (mode !== DEMO && !sheet && !hud[1]) pause(); } }); addEventListener('pagehide', save);

  // ── The loop ──
  const ring = new Float32Array(4), spot = new Float32Array(3), DT = 1 / 60; let last = performance.now(), n = 0;
  const frame = now => { requestAnimationFrame(frame); const dt = (now - last) / 1000; last = now; judge(dt); step(Math.min(dt, 0.1)); };
  const step = dt => {
    time += dt; n++; meter.fps += ((dt ? 1 / dt : 60) - meter.fps) * 0.05;
    if (!sheet || mode === DEMO) {
      acc += dt * (mode === DEMO ? 1 : speed); let k = Math.floor(acc / DT); acc -= k * DT; k = Math.min(k, mode === BATH ? 3 : 12);
      if (k) { const t = performance.now(); e.bm_step(h, k); meter.sim += ((performance.now() - t) / k - meter.sim) * 0.08; }
    }
    if (n % 6 === 0 || n < 3) refresh(); if (mode === DEMO && hud[1]) open(DEMO, fresh(), hard);
    e.bm_window(h, innerWidth, innerHeight, bars[0], bars[1], calm.matches ? 1 : 0); e.bm_look(h, looking, sheet ? 1 : 0);
    const t = performance.now(), f = blood.frame(h, me, time, dt, STEPS[grade][0]); meter.frame += (performance.now() - t - meter.frame) * 0.08;
    const heard = blood.cues(h); if (mode !== DEMO) for (const [id, x, g, s] of heard) if (s === looking || id === 14 || id > 29) sound.play(id, x, s === looking ? g : g * 0.4);
    if (n - stainAt > 3) { stainAt = n; gfx.stain(blood.stain(h, looking)); }
    const r = ghost !== NONE && cell >= 0 ? [cell, cat.towers[ghost].range] : picked !== OUT ? [picked, hud[37]] : null;
    if (r) { ring[0] = r[0] % 11 + 0.5; ring[1] = Math.floor(r[0] / 11) + 0.5; ring[2] = r[1]; ring[3] = 1; } else ring[2] = 0;
    spot[2] = 0; if (ghost !== NONE && cell >= 0) { spot[0] = cell % 11; spot[1] = Math.floor(cell / 11); spot[2] = why ? 2 : 1; } else if (picked !== OUT) { spot[0] = picked % 11; spot[1] = Math.floor(picked / 11); spot[2] = 1; }
    hurt = Math.max(0, hurt - dt * 1.6); gfx.draw({ ...f, time, side: f.side, ring, cell: spot, grid: ghost !== NONE ? 1 : 0.16, hurt }); sound.tick(mode === DEMO ? 0.15 : sheet ? hud[27] * 0.3 : hud[27]);
  };
  const hot = window.claude?.hot; hot?.snapshot(() => { save(); return mode === MAUL && hud[3] > 0 ? { v: 3, seed, hard, tick: hud[2], log: blood.log(h) } : {}; });
  if (saved?.log && saved.v === 3) { open(MAUL, saved.seed, saved.hard, saved); pause(); } else open(DEMO, 7, hard);
  move($('wait'), { opacity: 0 }, 'glide', { from: { opacity: 1 }, done: () => { show($('wait'), false); $('wait').style.opacity = 1; } }); requestAnimationFrame(t => { last = t; frame(t); });
  window.bloodmaul = { gfx, step, open, blood, command, get h() { return h; }, get hud() { return hud; }, arm, refresh, stop() { window.requestAnimationFrame = () => 0; }, pick: c => { picked = c; refresh(); }, choose, closeSheet, set side(v) { lookAt(v); }, pause };
};
const go = d => boot(d).catch(err => { console.error(err); text($('waitS'), 'The game could not start: ' + err.message); show($('wait'), true); });
window.claude?.hot?.ready ? window.claude.hot.ready(go) : go(window.claude?.hot?.data);
