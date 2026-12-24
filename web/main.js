import { wake } from './blood.js';
import { makeRenderer } from './gl.js';
import { makeSound } from './sound.js';
import { WASM } from './wasm.js';

const $ = id => document.getElementById(id), show = (el, v) => { if (el.hidden === v) el.hidden = !v; };
const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const make = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k === 'class' ? e.className = props[k] : k in e && k !== 'style' ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids); return e; };
const store = { get(k) { try { return JSON.parse(localStorage.getItem('bloodmaul.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('bloodmaul.' + k) : localStorage.setItem('bloodmaul.' + k, JSON.stringify(v)); } catch {} } };
const MAUL = 0, WAR = 1, BATH = 2, DEMO = 3, NONE = 99, OUT = 999;
const TINT = ['#e0203f', '#ead9ae', '#ffcf3a', '#6fd0f5', '#ff8a2b', '#a45cff'], BEATS = e => (e + 1) % 6, FEARS = e => (e + 5) % 6;
const HARD = [['Very easy', 100], ['Easy', 40], ['Normal', 20], ['Hard', 10], ['Perfection', 1]];
const WHY = ['', 'That spot is taken', 'Not enough gold', 'You need that element first', 'That would seal the maze. Leave them one way through.', 'A creep is standing there'];

const boot = async saved => {
  const raw = Uint8Array.from(atob(WASM), c => c.charCodeAt(0));
  const blood = await wake(raw), e = blood.e, cat = blood.catalog(), canvas = $('c');
  const gfx = makeRenderer(canvas, blood); if (!gfx) { text($('waitS'), 'This browser has WebGL 2 turned off, and the game needs it.'); return; }
  const sound = makeSound(blood); sound.on = store.get('sound') ?? true; sound.music = store.get('music') ?? true;
  const pics = {}, pic = (k, l = 1) => pics[k + '.' + l] ??= (() => { const p = blood.portrait(k, l); return gfx.portrait(p.inst, p.runs, k >= 100 ? [1, 0.75, 0.42, 1.1, 1.05, 0.75, 0.5, 0.85, 2.1][k - 100] : [0.8, 1.15, 1.5, 1.62][cat.towers[k].role] + (k > 23 ? 0.35 : 0), 168); })();

  let h = 0n, mode = DEMO, seed = 1, hard = store.get('hard') ?? 2, hud = new Float32Array(64), speed = 1, paused = false, sheet = null, tab = 'build';
  let stainAt = -9, ghost = NONE, picked = OUT, cell = -1, why = 0, zoom = 1, panX = 0, panZ = 0, side = 0, wantSide = 0, time = 0, acc = 0, hurt = 0, lastLives = 0, shopKey = '', selKey = '', overSeen = 0, doneSeen = 0, scale = 1;
  const meter = { sim: 0, frame: 0, fps: 60 };

  const open = (m, s, hd, run) => {
    if (h) e.bm_close(h); mode = m; seed = s; hard = hd; h = run ? blood.replay(m, s, hd, run.tick, run.log) : e.bm_open(m, s, hd);
    ghost = NONE; picked = OUT; cell = -1; zoom = 1; panX = panZ = 0; side = wantSide = 0; acc = 0; hurt = 0; $('toast').classList.remove('on'); speed = 1; paused = false; tab = 'build'; shopKey = selKey = ''; overSeen = 0; stainAt = -9; hud = blood.hud(h, OUT).slice(); lastLives = hud[4]; doneSeen = hud[20];
    const play = m !== DEMO; for (const id of ['top', 'dock', 'call']) show($(id), play); show($('title'), !play); show($('rival'), m === WAR); show($('tabs'), m === WAR); show($('speed'), m !== BATH); closeSheet(); text($('speed'), '1x');
    if (m === BATH) command(9, 10, 0); if (!play) titleScreen(); layout();
  };
  const command = (op, a = 0, c = 0) => e.bm_command(h, op, a, c);
  const toast = s => { const t = $('toast'); t.style.marginTop = mode === WAR ? '52px' : 0; text(t, s); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1900); };
  const save = () => { if (mode !== MAUL || hud[1] === 2 || hud[3] < 1) return; store.set('run', { v: 2, seed, hard, tick: hud[2], level: hud[3], lives: hud[4], log: blood.log(h) }); };

  // ── Layout ──
  const layout = () => {
    const w = innerWidth, hh = innerHeight, r = Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.5) * scale; gfx.resize(Math.round(w * r), Math.round(hh * r));
  };
  addEventListener('resize', layout);
  const insets = () => mode === DEMO ? [innerHeight * 0.2, innerHeight * 0.2] : [$('top').getBoundingClientRect().bottom, innerHeight - $('dock').getBoundingClientRect().top];

  // ── Title ──
  const titleScreen = () => {
    const box = $('hard'); box.replaceChildren(...HARD.map(([n, l], i) => { const b = make('button', { class: i === hard ? 'on' : '', onclick() { hard = i; store.set('hard', i); titleScreen(); sound.start(); sound.play(40); } }, make('b', { textContent: l }), n); b.setAttribute('aria-pressed', i === hard); return b; }));
    let run = store.get('run'); if (run && run.v !== 2) { store.set('run', null); run = null; } const b = $('resume'); show(b, !!run); if (run) { b.replaceChildren(make('b', { textContent: 'Continue at level ' + run.level }), make('small', { textContent: `${HARD[run.hard][0]}, ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left` })); document.querySelector('[data-mode="0"]').classList.toggle('main', false); } else document.querySelector('[data-mode="0"]').classList.add('main');
  };
  const fresh = () => (Math.random() * 1e9) >>> 0;
  $('resume').onclick = () => { sound.start(); const run = store.get('run'); if (!run) return; text($('waitS'), 'Replaying your run'); show($('wait'), true); setTimeout(() => { open(MAUL, run.seed, run.hard, run); show($('wait'), false); pause(); }, 60); };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sound.start(); sound.play(20); open(+b.dataset.mode, fresh(), hard); });

  // ── Sheets ──
  const card = (name, ...kids) => { sheet = name; $('card').replaceChildren(...kids.filter(Boolean)); show($('sheet'), true); };
  const closeSheet = () => { sheet = null; show($('sheet'), false); };
  const big = (label, note, on, main) => make('button', { class: 'mode' + (main ? ' main' : ''), onclick: on }, make('b', { textContent: label }), note ? make('small', { textContent: note }) : '');
  const choose = () => {
    const have = i => hud[11 + i], first = !hud.slice(11, 17).some(Boolean);
    const rows = cat.elems.map((el, i) => {
      const lv = have(i), duo = lv ? [] : cat.towers.map((t, k) => [t, k]).filter(([t, k]) => k > 23 && (t.a === i && have(t.b) || t.b === i && have(t.a))).map(([t]) => t.name);
      const p = make('span', { class: 'pips' }, ...[1, 2, 3].map(j => make('i', { class: j <= lv ? 'on' : '' }))); p.style.setProperty('--c', TINT[i]);
      return make('button', { class: 'el', disabled: lv >= 3, onclick() { sound.start(); if (command(6, i) === 0) { sound.play(21); closeSheet(); if (hud[3] > 0 && !store.get('infuse')) { store.set('infuse', 1); toast('Build a bigger tower over an old one. The old price counts toward it.'); } shopKey = ''; refresh(); if (hud[10] > 0) choose(); } } },
        make('span', { class: 'quad' }, ...[0, 1, 2, 3].map(r => make('img', { src: pic(i * 4 + r), alt: '' }))),
        make('span', {}, make('b', { textContent: el.name }), make('small', { textContent: lv === 1 ? `Unlocks ${cat.towers[i * 4 + 3].name}, and level 2.` : lv ? 'Raises its towers to level 3.' : el.text }), make('small', { textContent: `Beats ${cat.elems[BEATS(i)].name}, fears ${cat.elems[FEARS(i)].name}` }), duo.length ? make('small', { class: 'duo', textContent: 'Unlocks ' + duo.join(', ') }) : ''), first ? '' : p);
    });
    card('pick', make('h2', { textContent: first ? 'Choose your element' : 'Choose an element' }), make('p', { textContent: first ? 'Each has four towers of its own. You choose again every five levels, and two elements join into a dual tower.' : 'Take a new one to unlock dual towers, or raise one you have.' }), make('div', { class: 'els' }, ...rows));
  };
  const hood = () => { const d = make('dl', { id: 'hood' }); return d; };
  const fillHood = () => { const d = $('hood'); if (!d) return; const rows = [['Simulation tick', meter.sim < 1 ? Math.round(meter.sim * 1000) + ' µs' : meter.sim.toFixed(1) + ' ms'], ['Laying out a frame', meter.frame < 1 ? Math.round(meter.frame * 1000) + ' µs' : meter.frame.toFixed(1) + ' ms'], ['Creeps alive', Math.round(hud[8]).toLocaleString()], ['Whole game, compiled', Math.round(raw.length / 1024) + ' KB'], ['Asset files', '0']]; d.replaceChildren(...rows.flatMap(([a, b]) => [make('dt', { textContent: a }), make('dd', { textContent: b })])); };
  const pause = () => {
    save();
    card('pause', make('h2', { textContent: 'Paused' }), make('p', { textContent: 'What Blood is doing under the hood' }), hood(), make('div', { class: 'modes' }, big('Resume', '', closeSheet, true),
      make('div', { class: 'two' }, big(sound.on ? 'Sound is on' : 'Sound is off', '', () => { sound.start(); sound.on = !sound.on; store.set('sound', sound.on); pause(); }), big(sound.music ? 'Music is on' : 'Music is off', '', () => { sound.start(); sound.music = !sound.music; store.set('music', sound.music); pause(); })),
      make('claude-share', { style: 'justify-self:center' }), big('Leave to title', mode === MAUL ? 'Your run is saved' : '', () => { save(); open(DEMO, fresh(), hard); })));
    fillHood();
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
  const told = {}, cap1 = s => s.replace(/^./, c => c.toUpperCase());
  const drawShop = () => {
    const list = cat.towers.map((t, k) => k).filter(inShop), key = list.join() + '|' + list.map(k => +(hud[5] >= cat.towers[k].cost)).join('') + '|' + ghost;
    if (key === shopKey) return; const grew = shopKey.split('|')[0] !== list.join(), row = $('shop'), x = row.scrollLeft; shopKey = key;
    row.replaceChildren(...list.map(k => { const t = cat.towers[k], shut = cap(k) === 0; const b = make('button', { class: 'tile' + (shut || hud[5] < t.cost ? ' poor' : '') + (k === ghost ? ' on' : ''), onclick() { sound.start(); sound.play(40); if (shut) { toast(`${t.name} needs ${cat.elems[t.a].name} at level 2`); return; } arm(ghost === k ? NONE : k); if (ghost === k && !told[k]) { told[k] = 1; toast(t.text ?? cap1(traits(t)) + '.'); } } }, make('img', { src: pic(k), alt: '', draggable: false }), dots(t), make('b', { textContent: t.name }), make('span', { textContent: shut ? cat.elems[t.a].name + ' 2' : t.cost })); b.setAttribute('aria-label', `${t.name}, ${shut ? 'locked' : t.cost + ' gold'}. ${t.text ?? traits(t)}`); return b; }));
    row.scrollLeft = grew && list.length > 5 && x > 0 ? x : x;
  };
  const drawSends = () => { const key = cat.sends.map(s => +(hud[5] >= s.cost)).join(''); if (drawSends.k === key && $('sends').childElementCount) return; drawSends.k = key; const x = $('sends').scrollLeft;
    $('sends').replaceChildren(...cat.sends.map((s, i) => make('button', { class: 'tile' + (hud[5] < s.cost ? ' poor' : ''), onclick() { const r = command(7, i); r ? toast(WHY[2]) : (sound.play(40), toast(`${s.count} ${cat.creeps[s.kind]} sent. Income up ${+s.income.toFixed(1)}.`)); } }, make('img', { src: pic(100 + s.kind), alt: '', draggable: false }), make('b', { textContent: `${s.count} ${cat.creeps[s.kind]}` }), make('span', { textContent: s.cost })))); $('sends').scrollLeft = x; };
  const drawSel = () => {
    const k = hud[33], t = cat.towers[k], lv = hud[34], up = hud[38], key = [picked, k, lv, hud[5] >= up, hud[39], hud[40], hud[41], hud[42].toFixed(1), hud[43]].join(); if (key === selKey) return; selKey = key;
    const el = $('sel'), wall = t.role === 0, locked = up && hud[43] <= lv, stat = wall ? t.text + ' Build on top of it any time; its price counts.' : `Level ${lv} of 3. ${Math.round(hud[35])} damage every ${hud[36].toFixed(1)} s, reach ${hud[37].toFixed(1)}`;
    el.replaceChildren(make('img', { src: pic(k, lv), alt: '' }), make('div', {}, make('h2', { textContent: t.name }), make('p', { textContent: stat }), wall ? '' : make('p', { textContent: [t.text?.replace(/\.$/, '') ?? cap1(traits(t)), hud[42] > 0.02 && `+${Math.round(hud[42] * 100)}% from bloody snow`, `${hud[41]} kills`].filter(Boolean).join('. ') })),
      make('div', { class: 'acts' }, wall ? '' : make('button', { class: 'act main', disabled: !up || locked, onclick() { const r = command(2, 0, picked); if (r) { toast(WHY[r]); } } , textContent: !up ? 'Fully raised' : locked ? (t.b < 6 ? 'Raise both elements' : `Needs more ${cat.elems[t.a].name}`) : `Upgrade for ${Math.round(up)}` }), wall ? '' : make('button', { class: 'act', onclick() { command(4, (hud[40] + 1) % 3, picked); }, textContent: ['First', 'Toughest', 'Closest'][hud[40]] }), make('button', { class: 'act', onclick() { if (command(3, 0, picked) === 0) { picked = OUT; } }, textContent: `Sell for ${Math.round(hud[39])}` })));
  };
  const drawBath = () => { if ($('sends').dataset.bath) return; $('sends').dataset.bath = 1; };
  const arm = k => { ghost = k; picked = OUT; cell = -1; if (k === NONE) e.bm_ghost(h, NONE, OUT); };
  $('tabs').onclick = ev => { const t = ev.target.dataset.t; if (!t) return; tab = t; arm(NONE); picked = OUT; sound.play(40); };
  $('rival').onclick = () => { wantSide = wantSide ? 0 : 1; arm(NONE); picked = OUT; zoom = 1; panX = panZ = 0; };
  $('speed').onclick = () => { speed = speed % 3 + 1; text($('speed'), speed + 'x'); };
  $('menu').onclick = () => { sound.start(); pause(); };
  $('call').onclick = () => { sound.start(); if (mode === BATH) { command(9, 10, 0); return; } if (command(5)) toast('Wait until they are all through the gate'); };

  const refresh = () => {
    const live = blood.hud(h, picked); hud = live.slice(); if (mode === DEMO) return;
    text($('livesN'), mode === BATH ? '∞' : String(Math.max(0, hud[4]))); if (hud[4] < lastLives) { hurt = 1; const l = $('lives'); l.classList.remove('hit'); void l.offsetWidth; l.classList.add('hit'); } lastLives = hud[4];
    text($('gold'), mode === BATH ? '∞' : Math.floor(hud[5]).toLocaleString());
    const lv = hud[3], next = blood.wave(seed, lv + 1), el = next.elem < 6 ? ', ' + cat.elems[next.elem].name : '', desc = `${next.count} ${next.count === 1 ? (lv + 1 === 30 ? 'Red Duke' : 'Colossus') : cat.creeps[next.kind]}${el}${next.kind === 4 ? ', flying' : ''}`, call = $('call');
    if (mode === BATH) { text($('lvlN'), `${hud[8].toLocaleString()} creeps`); text($('lvlS'), `${meter.sim.toFixed(1)} ms a tick, ${Math.round(meter.fps)} fps`); if (call.dataset.k !== 'b') { call.dataset.k = 'b'; call.disabled = false; call.replaceChildren(make('b', { textContent: 'Pour in 1,000 more' }), make('small', { textContent: 'Tap as fast as you like' })); } }
    else {
      text($('lvlN'), lv < 1 ? (mode === WAR ? 'Before level 1' : 'Level 1 of 30') : lv > 30 || hud[28] || mode === WAR ? `Level ${lv}` : `Level ${lv} of 30`);
      const cur = blood.wave(seed, Math.max(lv, 1)), weak = cur.elem < 6 ? `, weak to ${cat.elems[FEARS(cur.elem)].name}` : '';
      text($('lvlS'), mode === WAR ? `+${Math.round(hud[6])} gold in ${Math.ceil(hud[18])} s` : hud[8] > 0 || hud[17] > 0 ? `${hud[8]} left${weak}` : lv < 1 ? 'Build your maze' : 'Clear');
      const early = Math.floor(Math.max(0, hud[7]) * 0.6), busy = mode === WAR || hud[17] > 0, head = mode === WAR ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : lv < 1 ? 'Start level 1' : hud[7] > 0 ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : busy ? `Level ${lv + 1} is next` : `Call level ${lv + 1} early`, note = desc + (early && !busy && lv > 0 ? `. Call now for +${early}` : ''), k = head + note + busy;
      if (call.dataset.k !== k) { call.dataset.k = k; call.disabled = busy; call.replaceChildren(make('b', { textContent: head }), make('small', { textContent: note })); }
      if (mode === WAR) { const r = $('rival'), s = wantSide ? 'Back to your field' : `Rival has ${Math.max(0, hud[23])} lives`; if (r.dataset.k !== s) { r.dataset.k = s; text(r, s); } }
    }
    if (picked !== OUT && !hud[32]) picked = OUT; const sel = picked !== OUT;
    show($('sel'), sel); show($('shop'), !sel && tab === 'build'); show($('sends'), !sel && tab === 'send'); if (mode === WAR) for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === tab);
    sel ? drawSel() : tab === 'send' ? drawSends() : drawShop(); if (!sel) selKey = '';
    if (hud[20] > doneSeen) { doneSeen = hud[20]; if (hud[19] && mode !== BATH) toast(`Level ${hud[20]} clear. +${Math.round(hud[19])} gold.`); save(); }
    if (hud[1] && !overSeen) { overSeen = 1; setTimeout(finish, 1500); }
    if (hud[10] > 0 && !sheet && !hud[1] && mode !== BATH) choose(); if (sheet === 'pause') fillHood();
  };

  // ── Touch ──
  const fingers = new Map(); let pinch = 0, moved = false, startAt = null;
  const cellAt = (x, y) => e.bm_pick(h, x / innerWidth * 2 - 1, 1 - y / innerHeight * 2);
  const aim = ev => { const c = cellAt(ev.clientX, ev.clientY); if (c !== cell) { cell = c; } why = ghost !== NONE ? e.bm_ghost(h, ghost, c < 0 ? OUT : c) : 0; };
  const clampPan = () => { const mx = 5.5 * (1 - 1 / zoom), mz = 9 * (1 - 1 / zoom); panX = Math.max(-mx, Math.min(mx, panX)); panZ = Math.max(-mz, Math.min(mz, panZ)); };
  canvas.addEventListener('pointerdown', ev => { if (mode === DEMO) return; sound.start(); canvas.setPointerCapture?.(ev.pointerId); fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); moved = false; startAt = [ev.clientX, ev.clientY]; if (fingers.size === 1 && ghost !== NONE && !wantSide) aim(ev); if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ghost !== NONE) { e.bm_ghost(h, ghost, OUT); cell = -1; } } });
  canvas.addEventListener('pointermove', ev => {
    if (mode === DEMO) return; const was = fingers.get(ev.pointerId); if (!was) { if (ev.pointerType === 'mouse' && ghost !== NONE && !wantSide) aim(ev); return; }
    const dx = ev.clientX - was[0], dy = ev.clientY - was[1]; if (Math.hypot(ev.clientX - startAt[0], ev.clientY - startAt[1]) > 9) moved = true; fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    const per = 13 / innerWidth / zoom * (innerWidth > innerHeight ? 2.2 : 1);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom = Math.max(1, Math.min(3, zoom * d / (pinch || d))); pinch = d; panX -= dx * per * 0.5; panZ -= dy * per * 0.6; moved = true; clampPan(); }
    else if (ghost !== NONE && !wantSide) aim(ev); else if (zoom > 1) { panX -= dx * per; panZ -= dy * per * 1.2; clampPan(); }
  });
  const lift = ev => {
    if (!fingers.delete(ev.pointerId) || mode === DEMO) return; if (ev.type === 'pointercancel' || fingers.size > 0 || pinch) { if (!fingers.size) pinch = 0; return; }
    const c = cellAt(ev.clientX, ev.clientY); if (wantSide) return;
    if (ghost !== NONE) { if (c < 0) { arm(NONE); return; } const r = command(1, ghost, c); if (r === 1) { const at = blood.hud(h, c); if (at[32]) { arm(NONE); picked = c; return; } } if (r) toast(WHY[r]); if (ev.pointerType !== 'mouse') { cell = -1; e.bm_ghost(h, ghost, OUT); } else aim(ev); }
    else if (!moved) { const at = c >= 0 && blood.hud(h, c)[32]; picked = at && c !== picked ? c : OUT; if (at) sound.play(40); }
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); zoom = Math.max(1, Math.min(3, zoom * Math.exp(-ev.deltaY * 0.0012))); clampPan(); }, { passive: false });
  document.addEventListener('gesturestart', ev => ev.preventDefault());
  addEventListener('keydown', ev => {
    if (mode === DEMO || ev.metaKey || ev.ctrlKey) return; const k = ev.key.toLowerCase();
    if (k === 'escape') { if (sheet === 'pause') closeSheet(); else if (ghost !== NONE || picked !== OUT) { arm(NONE); picked = OUT; } else if (!sheet) pause(); return; }
    if (sheet) return; if (k === ' ' && ev.target === document.body) { ev.preventDefault(); pause(); } if (k === 'g') $('call').click(); if (k === 'f') $('speed').click(); if (k === 'u' && picked !== OUT) command(2, 0, picked); if (k === 'x' && picked !== OUT) command(3, 0, picked);
    if (k >= '1' && k <= '9') { const list = cat.towers.map((t, i) => i).filter(i => cap(i) > 0), t = list[+k - 1]; if (t !== undefined) { tab = 'build'; arm(t); } }
  });
  document.addEventListener('visibilitychange', () => { sound.rest(document.hidden); if (document.hidden) { save(); if (mode !== DEMO && !sheet && !hud[1]) pause(); } }); addEventListener('pagehide', save);

  // ── The loop ──
  const ring = new Float32Array(4), spot = new Float32Array(3), DT = 1 / 60; let last = performance.now(), n = 0, slow = 0;
  const frame = now => {
    requestAnimationFrame(frame); step(Math.min((now - last) / 1000, 0.1)); last = now;
  };
  const step = dt => {
    time += dt; n++; meter.fps += ((dt ? 1 / dt : 60) - meter.fps) * 0.05;
    if (!sheet || mode === DEMO) {
      acc += dt * (mode === DEMO ? 1 : speed); let k = Math.floor(acc / DT); acc -= k * DT; k = Math.min(k, mode === BATH ? 3 : 12);
      if (k) { const t = performance.now(); e.bm_step(h, k); meter.sim += ((performance.now() - t) / k - meter.sim) * 0.08; }
    }
    if (n % 6 === 0 || n < 3) refresh(); if (mode === DEMO && hud[1]) open(DEMO, fresh(), hard);
    side += (wantSide - side) * Math.min(1, dt * 5); if (Math.abs(wantSide - side) < 0.002) side = wantSide;
    const [top, bottom] = insets(); e.bm_view(h, innerWidth, innerHeight, top, bottom, zoom, panX, panZ, side);
    const t = performance.now(), f = blood.frame(h, time); meter.frame += (performance.now() - t - meter.frame) * 0.08;
    const heard = blood.cues(h); if (mode !== DEMO) for (const [id, x, g, s] of heard) if (s === wantSide || id === 14 || id > 29) sound.play(id, x, s === wantSide ? g : g * 0.4);
    if (n - stainAt > 3) { stainAt = n; gfx.stain(blood.stain(h, side > 0.5 ? 1 : 0)); }
    const r = ghost !== NONE && cell >= 0 ? [cell, cat.towers[ghost].range] : picked !== OUT ? [picked, hud[37]] : null;
    if (r) { ring[0] = r[0] % 11 + 0.5; ring[1] = Math.floor(r[0] / 11) + 0.5; ring[2] = r[1]; ring[3] = 1; } else ring[2] = 0;
    spot[2] = 0; if (ghost !== NONE && cell >= 0) { spot[0] = cell % 11; spot[1] = Math.floor(cell / 11); spot[2] = why ? 2 : 1; } else if (picked !== OUT) { spot[0] = picked % 11; spot[1] = Math.floor(picked / 11); spot[2] = 1; }
    hurt = Math.max(0, hurt - dt * 1.6); gfx.draw({ ...f, time, side, ring, cell: spot, grid: ghost !== NONE ? 1 : 0.22, hurt }); if (mode !== DEMO) sound.tick(sheet ? hud[27] * 0.3 : hud[27]); else sound.tick(0.15);
    // Give up a little sharpness before giving up speed.
    if (dt > 0.03 && dt < 0.1) slow++; else slow = Math.max(0, slow - 0.5); if (slow > 45 && scale > 0.55) { scale -= 0.15; slow = 0; layout(); }
  };
  const hot = window.claude?.hot; hot?.snapshot(() => { save(); return mode === MAUL && hud[3] > 0 ? { v: 2, seed, hard, tick: hud[2], log: blood.log(h) } : {}; });
  if (saved?.log && saved.v === 2) { open(MAUL, saved.seed, saved.hard, saved); pause(); } else open(DEMO, 7, hard);
  show($('wait'), false); requestAnimationFrame(t => { last = t; frame(t); }); window.bloodmaul = { step, open, blood, command, get h() { return h; }, get hud() { return hud; }, arm, refresh, stop() { window.requestAnimationFrame = () => 0; }, pick: c => { picked = c; }, choose, closeSheet, set side(v) { wantSide = side = v; } };
};
const go = d => boot(d).catch(err => { console.error(err); text($('waitS'), 'The game could not start: ' + err.message); show($('wait'), true); });
window.claude?.hot?.ready ? window.claude.hot.ready(go) : go(window.claude?.hot?.data);
