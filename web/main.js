// The host: turns fingers into commands and numbers into panels. Every rule lives in Blood.
import { wake } from './blood.js';
import { makeRenderer } from './gl.js';
import { makeSound } from './sound.js';
import { WASM } from './wasm.js';
import { makeOnline, SIDES, laneOf } from './online.js';
import { makeDaily, holds } from './daily.js';
import { asked, stayed, stay } from './invite.js';
import { watchLabel, askFor, sayHave, isOver, verdict } from './watch.js';
import { $, show, text, make, store, calm, tune, move, cascade, slide, roll, grab } from './ui.js';

const MAUL = 0, WAR = 1, BATH = 2, DEMO = 3, TOGETHER = 4, VERSUS = 5, NONE = 99, OUT = 999;
const TINT = ['#d4213d', '#e4d3a8', '#f2bb35', '#67bfe6', '#ff8226', '#9a56f5'], BEATS = e => (e + 1) % 6, FEARS = e => (e + 5) % 6;
const HARD = [['Very easy', 100], ['Easy', 40], ['Normal', 20], ['Hard', 10], ['Perfection', 1]];
const WHY = ['', 'That spot is taken', 'Not enough gold', 'Element not unlocked', 'That would seal the maze', 'A creep is in the way'];
const HEART = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21C5 15.500 2 12 2 8a5.200 5.200 0 0 1 10-2.200A5.200 5.200 0 0 1 22 8c0 4-3 7.500-10 13z"/></svg>';
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>';

const boot = async saved => {
  const raw = Uint8Array.from(atob(WASM), c => c.charCodeAt(0));
  const blood = await wake(raw), e = blood.e, cat = blood.catalog(), canvas = $('c'); tune(blood);
  await blood.cast(p => { $('bar2').firstChild.style.transform = `scaleX(${p})`; });
  const gfx = makeRenderer(canvas, blood); if (!gfx) { text($('waitS'), 'This browser has WebGL 2 turned off, and the game needs it.'); return; }
  // The finest sculpts come after the game is up, so nobody waits for them.
  const flesh = async () => {
    const [{ FLESH }, { MeshoptDecoder: M }] = await Promise.all([import('./flesh.js'), import('./meshopt.js')]), z = Uint8Array.from(atob(FLESH), c => c.charCodeAt(0)); await M.ready;
    const d = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), u = new Uint32Array(d), list = []; let o = 1, t = performance.now();
    for (let k = u[0]; k > 0; k--) {
      const [m, nv, ni, a, b] = u.subarray(o, o + 5), v = new Uint8Array(nv * 24), x = new Uint32Array(ni); o += 5;
      M.decodeVertexBuffer(v, nv, 24, new Uint8Array(d, o * 4, a)); o += a + 3 >> 2; M.decodeIndexBuffer(new Uint8Array(x.buffer), ni, 4, new Uint8Array(d, o * 4, b)); o += b + 3 >> 2; list.push([m, v, x]);
      if (performance.now() - t > 8) { await new Promise(r => setTimeout(r)); t = performance.now(); }
    }
    gfx.swap(list);
  };
  setTimeout(() => flesh().catch(() => {}), 600);
  const sound = makeSound(blood, async () => { const { TRACK } = await import('./track.js'); return Uint8Array.from(atob(TRACK), c => c.charCodeAt(0)).buffer; }); sound.on = store.get('sound') ?? true; sound.music = store.get('music') ?? true;
  const pics = {}, pic = (k, l = 1) => pics[k + '.' + l] ??= (() => { const p = blood.portrait(k, l); return gfx.portrait(p.inst, p.runs, k >= 100 ? [1, 0.8, 0.5, 1.2, 1.05, 0.8, 0.55, 0.95, 2.4, 2.1, 2.15, 2.95][k - 100] : [1, 1.2, 1.62, 1.72][cat.towers[k].role] + (k > 23 ? 0.3 : 0), 168); })();

  let h = 0n, mode = DEMO, seed = 1, hard = store.get('hard') ?? 2, hud = new Float32Array(64), speed = 1, sheet = null, tab = 'build', me = 0, looking = 0;
  let stainAt = -9, stainOf = 0; const sight = { s: 0, t: 0 }; let ghost = NONE, picked = OUT, cell = -1, why = 0, time = 0, acc = 0, hurt = 0, lastLives = 0, shopKey = '', selKey = '', overSeen = 0, doneSeen = 0, bars = [0, 0], party = null, table = new Float32Array(88);
  const fights = () => mode === WAR || mode === VERSUS, joined = () => mode === TOGETHER || fights(), solo = () => !party, nameOf = s => party ? (s === me && !party.watch ? 'You' : party.names[s]) : s === me ? 'You' : 'Rival';

  // Which day's maze this is, or 0 for any other game.
  let day = 0;
  const open = (m, s, hd, run, team, d = 0) => {
    if (day && !d) hd = store.get('hard') ?? 2; day = d;
    if (h) e.bm_close(h); mode = m; seed = s; hard = hd; party = team ?? null; h = team?.watch ? blood.watch(m, s, hd, team.seats) : team ? blood.party(m, s, hd, team.seat, team.joining, team.seats) : run ? blood.replay(m, s, hd, run.tick, run.log) : e.bm_open(m, s, hd); me = looking = sight.s = team?.seat ?? 0; sight.t = time + 0.5; const fields = team ? team.seats.length : m === WAR ? 2 : 1; for (let s = 0; s < fields; s++) gfx.stain(blood.stain(h, s), s); gfx.pave(blood.paving(fields, fights()));
    ghost = NONE; picked = OUT; cell = -1; acc = 0; hurt = 0; speed = 1; tab = 'build'; shopKey = selKey = ''; overSeen = 0; stainAt = -9; hud = blood.hud(h, me, OUT).slice(); lastLives = hud[4]; doneSeen = hud[20];
    const play = m !== DEMO; for (const id of ['dock', 'fields', 'top']) { $(id)._go?.cancel(); $(id).style.opacity = ''; } for (const id of ['top', 'dock']) show($(id), play); show($('title'), !play); show($('fields'), m === WAR || !!team); $('lives').firstElementChild.style.fill = m === WAR || m === VERSUS ? SIDES[m === VERSUS && team && !team.watch && team.seat >= fields / 2 ? 1 : 0][1] : '#d42642'; $('fields').replaceChildren(); show($('tabs'), fights()); show($('speed'), m !== BATH && !team); show($('chatB'), !!team); $('chatB').classList.remove('new'); $('menu').setAttribute('aria-label', team ? 'Menu' : 'Pause'); $('menu').classList.toggle('lines', !!team); closeSheet(); text($('speed'), '1x');
    if (team?.watch) show($('dock'), false); watchLabel(0, !!team?.watch);
    if (m === BATH) command(9, 10, 0); layout();
    if (play) { move($('top'), { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: 'translateY(-60px)', opacity: 0 } }); move($('dock'), { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: 'translateY(170px)', opacity: 0 } }); } else titleScreen(true);
  };
  const command = (op, a = 0, c = 0) => party ? e.bm_say(h, op, a, c) : e.bm_command(h, op, a, c);
  const nope = r => { if (!WHY[r]) return; toast(WHY[r]); sound.play(26); };
  const toast = s => {
    const box = $('toast'), el = make('div', { textContent: s }); for (const o of box.children) move(o, { transform: 'translateY(-14px) scale(.94)', opacity: 0 }, 'quick', { done: () => o.remove() });
    box.append(el); move(el, { transform: 'translateY(0) scale(1)', opacity: 1 }, 'snap', { from: { transform: 'translateY(-22px) scale(.9)', opacity: 0 } });
    clearTimeout(toast.t); toast.t = setTimeout(() => move(el, { transform: 'translateY(-14px) scale(.96)', opacity: 0 }, 'quick', { done: () => el.remove() }), 2000 + s.length * 14);
  };
  const save = () => { if (day) { daily.save(); return; } if (mode !== MAUL || hud[1] === 2 || hud[3] < 1) return; store.set('run', { v: 3, rules: e.bm_rules(), seed, hard, tick: hud[2], level: hud[3], lives: hud[4], log: blood.log(h) }); };

  // ── Layout and sharpness ──
  // When frames run long, trade detail before sharpness, and take the trade back if it bought
  // nothing: a phone saving battery holds 30 frames whatever is drawn.
  const STEPS = [[2, 1], [1, 1], [1, 0.84], [0, 0.7], [0, 0.58]]; let grade = 0, seen = 0, pace = 16, before = 0, settled = false;
  const layout = () => {
    const w = innerWidth, hh = innerHeight, r = Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.5) * STEPS[grade][1]; gfx.resize(Math.round(w * r), Math.round(hh * r), STEPS[grade][0] > 0);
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
    let run = store.get('run'); if (run && (run.v !== 3 || !holds(run, e.bm_rules()))) { store.set('run', null); run = null; } const b = $('resume'), first = document.querySelector('[data-mode="0"]'); show(b, !!run); first.classList.toggle('main', !run);
    if (run) b.replaceChildren(make('b', { textContent: 'Continue at level ' + run.level }), make('small', { textContent: `${HARD[run.hard][0]}, ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left` }));
    daily.title();
    if (enter) { cascade($('modes').children, 40, 40); move(document.querySelector('#title header'), { transform: 'translateY(0) scale(1)', opacity: 1 }, 'glide', { from: { transform: 'translateY(-24px) scale(1.06)', opacity: 0 } }); }
  };
  const daily = makeDaily({ blood, sound, card: (...a) => card(...a), big: (...a) => big(...a), open: (d, s, run) => { open(MAUL, s, 2, run, null, d); if (run?.tick && !run.done) pause(); }, home: () => open(DEMO, fresh(), hard), state: () => ({ h, hud, day }) });
  const fresh = () => (Math.random() * 1e9) >>> 0;
  $('resume').onclick = () => { sound.start(); const run = store.get('run'); if (!run) return; text($('waitS'), 'Loading'); show($('wait'), true); setTimeout(() => { open(MAUL, run.seed, run.hard, run); show($('wait'), false); pause(); }, 60); };
  $('online').onclick = () => { sound.start(); sound.play(40); online.open(); };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sound.start(); sound.play(15); open(+b.dataset.mode, fresh(), hard); });

  // ── Sheets ──
  const card = (name, ...kids) => {
    const was = sheet; sheet = name; $('title').classList.add('behind'); $('card').classList.remove('tall'); if (!was) sound.play(41); const c = $('card'); c.replaceChildren(make('div', { class: 'grab' }), ...kids.filter(Boolean)); show($('sheet'), true); c.scrollTop = 0;
    if (was) return; move($('veil'), { opacity: 0.6 }, 'settle', { from: { opacity: 0 } }); move(c, { transform: 'translateY(0)' }, 'settle', { from: { transform: `translateY(${c.offsetHeight + 40}px)` } }); cascade(c.querySelectorAll('.els>*,.modes>*,dl'), 24, 30);
    if (name === 'pause' || name === 'chat') grabSheet(c);
  };
  const closeSheet = () => { if (!sheet) { show($('sheet'), false); $('title').classList.remove('behind'); return; } sheet = null; $('title').classList.remove('behind'); online.closed(); sound.play(42); const c = $('card'); move($('veil'), { opacity: 0 }, 'settle'); move(c, { transform: `translateY(${c.offsetHeight + 40}px)` }, 'settle', { done: () => { if (!sheet) show($('sheet'), false); } }); };
  // The pause sheet follows a finger down and goes away if it is flung or taken far enough.
  const grabSheet = c => { const g = c.querySelector('.grab'); let y0 = null, y = 0, v = 0, t = 0; g.onpointerdown = ev => { y0 = ev.clientY; y = v = 0; t = ev.timeStamp; g.setPointerCapture(ev.pointerId); c._go?.cancel(); };
    g.onpointermove = ev => { if (y0 === null) return; const d = ev.clientY - y0, n = d < 0 ? d * 0.18 : d; v = (n - y) / Math.max(ev.timeStamp - t, 1); t = ev.timeStamp; y = n; c.style.transform = `translateY(${y}px)`; $('veil').style.opacity = 0.6 * (1 - Math.max(0, y) / c.offsetHeight); };
    g.onpointerup = g.onpointercancel = () => { if (y0 === null) return; y0 = null; if (v > 0.5 || y > c.offsetHeight * 0.35) closeSheet(); else { move(c, { transform: 'translateY(0)' }, 'snap'); move($('veil'), { opacity: 0.6 }, 'snap'); } }; };
  $('veil').onclick = () => { if (sheet === 'pause' || sheet === 'chat') closeSheet(); };
  const big = (label, note, on, main) => make('button', { class: 'mode key' + (main ? ' main' : ''), onclick: on }, make('b', { textContent: label }), note ? make('small', { textContent: note }) : '');
  const choose = () => {
    const have = i => hud[11 + i], first = !hud.slice(11, 17).some(Boolean);
    const rows = cat.elems.map((el, i) => {
      const lv = have(i), duo = lv ? [] : cat.towers.map((t, k) => [t, k]).filter(([t, k]) => k > 23 && (t.a === i && have(t.b) || t.b === i && have(t.a))).map(([t]) => t.name);
      const p = make('span', { class: 'pips' }, ...[1, 2, 3].map(j => make('i', { class: j <= lv ? 'on' : '' }))); p.style.setProperty('--c', TINT[i]);
      return make('button', { class: 'el key', disabled: lv >= 3, onclick() { sound.start(); if (command(6, i) === 0) { choose.t = performance.now(); sound.play(21); closeSheet(); if (hud[3] > 0 && !store.get('infuse')) { store.set('infuse', 1); toast('Build over old towers. Their price counts.'); } shopKey = ''; refresh(); if (hud[10] > 0 && !party) choose(); } } },
        make('span', { class: 'quad' }, make('img', { src: pic(i * 4 + (i === 1 ? 2 : 3), 3), alt: '' })),
        make('span', {}, make('b', { textContent: el.name }), make('small', { textContent: lv === 1 ? `Level 2, and ${cat.towers[i * 4 + 3].name}` : lv ? 'Level 3' : el.text }), make('small', { textContent: `Beats ${cat.elems[BEATS(i)].name}` }), duo.length ? make('small', { class: 'duo', textContent: '+ ' + duo.join(', ') }) : ''), first ? '' : p);
    });
    card('pick', make('h2', { textContent: first ? 'Choose your element' : 'Choose an element' }), make('p', { textContent: first ? 'You pick again every five levels.' : 'Add one, or raise one you have.' }), make('div', { class: 'els' }, ...rows));
  };
  const pause = () => {
    save(); const flip = (k, label) => big(`${label} ${sound[k] ? 'on' : 'off'}`, '', ev => { sound.start(); sound[k] = !sound[k]; store.set(k === 'on' ? 'sound' : k, sound[k]); ev.currentTarget.firstChild.textContent = `${label} ${sound[k] ? 'on' : 'off'}`; });
    card('pause', make('h2', { textContent: party ? 'Menu' : 'Paused' }), make('div', { class: 'modes' }, big('Resume', '', closeSheet, true), make('div', { class: 'two' }, flip('on', 'Sound'), flip('music', 'Music')),
      make('claude-share', { style: 'justify-self:center' }), big(party ? 'Leave match' : 'Leave to title', mode === MAUL ? 'Saved' : '', () => { save(); if (party?.watch) { stopWatching(); return; } if (party) online.leave(); open(DEMO, fresh(), hard); })));
  };
  // A Heart takes a while to die, and nothing should cover it: clear the screen, and hit the end
  // of the music as it bursts.
  const ruined = () => { if (mode === DEMO || !joined() && hud[1] !== 2 || mode === TOGETHER && hud[1] === 1) return false; const was = h; arm(NONE); for (const id of ['dock', 'fields', 'top']) move($(id), { opacity: 0 }, 'settle'); setTimeout(() => { if (h === was) { sound.end(); if (!calm.matches) navigator.vibrate?.([90, 40, 160]); } }, 960); return true; };
  // What comes after the end waits for the Heart to have burst on screen, however slow the phone.
  let ending = null; const after = (slow, f) => { if (slow) ending = { f, at: performance.now() }; else setTimeout(f, 1500); };
  const finish = () => {
    if (party) { finishParty(); return; }
    if (day) { daily.finish(); return; }
    const won = hud[1] === 1, lv = hud[3]; if (mode === MAUL) { store.set('run', null); const best = store.get('best') ?? {}; if (lv > (best[hard] ?? 0)) { best[hard] = lv; store.set('best', best); } }
    const best = (store.get('best') ?? {})[hard];
    card('over', make('h2', { textContent: won ? (mode === WAR ? 'Victory' : 'The Heart still beats') : 'Defeat' }),
      make('p', { textContent: mode === WAR ? `Level ${lv}` : `Level ${lv}, ${HARD[hard][0]}` }),
      make('dl', {}, ...[['Killed', hud[9]], ['Leaked', hud[22]], mode === MAUL && best ? ['Best level', best] : null].filter(Boolean).flatMap(([a, b]) => [make('dt', { textContent: a }), make('dd', { textContent: b.toLocaleString() })])),
      make('div', { class: 'modes' }, won && mode === MAUL ? big('Keep going', 'Endless levels', () => { command(8); overSeen = 0; closeSheet(); }, true) : '', big('Play again', '', () => open(mode, fresh(), hard), !(won && mode === MAUL)), big('Title', '', () => open(DEMO, fresh(), hard))));
  };

  const stopWatching = why => { online.leave(); open(DEMO, fresh(), hard); online.open(); if (why) toast(why); };
  const finishParty = () => {
    const won = hud[1] === 1, rows = party.names.map((n, s) => [s, table[16 + s * 8 + 6], table[16 + s * 8 + 7]]);
    card('over', make('h2', { textContent: party.watch ? verdict(mode === VERSUS && SIDES, party.names.map((_, s) => blood.hud(h, s, OUT)[1])) : won ? 'Victory' : 'Defeat' }), make('p', { textContent: mode === TOGETHER ? `Level ${hud[3]}, ${HARD[hard][0]}` : `Level ${hud[3]}` }),
      make('dl', { class: 'three' }, make('dt', { textContent: '' }), make('dd', { textContent: 'Killed' }), make('dd', { textContent: 'Leaked' }), ...rows.flatMap(([s, k, l]) => [make('dt', { textContent: nameOf(s) }), make('dd', { textContent: k.toLocaleString() }), make('dd', { textContent: String(l) })])),
      party.watch ? make('div', { class: 'modes' }, big('Back', '', () => stopWatching(), true)) : make('div', { class: 'modes' }, big('Lobby', '', () => { const o = online; open(DEMO, fresh(), hard); o.after(); }, true), big('Title', '', () => { online.leave(); open(DEMO, fresh(), hard); })));
  };

  // ── Playing with others ──
  const startParty = cfg => { sound.start(); open(cfg.mode, cfg.seed, cfg.hard, null, { ...cfg, heard: new Map(), beat: 0, sent: 0, look: 0, from: performance.now(), hold: '' }); };
  const online = makeOnline({ sound, spots: cat.spots, plans: cat.plans, toast: s => toast(s), card: (...a) => card(...a), closeSheet: () => closeSheet(), start: startParty,
    resume: back => { const b = $('rejoin'); show(b, true); b.onclick = () => { sound.start(); show(b, false); back(); }; },
    onChat: (where, l) => { if (where !== 'game' || !party) return; sound.play(24); if (sheet === 'chat') chat(); else { toast(`${l.n}: ${l.m}`); $('chatB').classList.add('new'); } } });
  const chat = () => {
    const box = make('input', { placeholder: 'Message', maxLength: 120, autocomplete: 'off', enterKeyHint: 'send' }), f = make('form', { class: 'sayer' }, box, make('button', { class: 'key', type: 'submit', textContent: 'Send' })), was = document.activeElement?.closest?.('.sayer'), draft = was?.firstChild.value ?? '';
    f.onsubmit = ev => { ev.preventDefault(); if (box.value.trim()) { online.say(box.value); box.value = ''; closeSheet(); } }; box.setAttribute('aria-label', 'Message'); $('chatB').classList.remove('new');
    card('chat', make('h2', { textContent: 'Chat' }), make('div', { class: 'log short' }, ...online.talk.slice(-30).map(l => l.n ? make('p', { class: l.mine ? 'mine' : '' }, make('b', { textContent: l.n }), ' ' + l.m) : make('p', { class: 'note', textContent: l.m }))), f); const log = $('card').querySelector('.log'); log.scrollTop = 1e6; box.value = draft; if (was) box.focus();
  };
  $('chatB').onclick = () => { sound.start(); chat(); };
  // One beat of a shared match: read what has come, let time pass, say what is new.
  const playParty = dt => {
    const p = party, now = performance.now(), peers = p.room.peers(), who = p.holds.see(peers);
    for (const q of peers) { if (q.sameTab || p.heard.get(q.peer) === q.presence.q || q.presence.q == null) continue; p.heard.set(q.peer, q.presence.q); const s = p.keys.indexOf(q.presence.k); if (s >= 0 && (p.watch || s !== p.seat) && who.get(p.keys[s]) === q) blood.hear(h, s, [q.presence.p0, q.presence.p1, q.presence.p2].filter(x => typeof x === 'string').join('')); }
    if (now - p.look > 300) { p.look = now; p.keys.forEach((k, s) => { if (!k || s === p.seat) return; const here = peers.some(q => !q.sameTab && q.presence.k === k && (q.presence.q != null || now - p.from < 9000)); e.bm_seen(h, s, here ? 1 : 0); }); }
    e.bm_pass(h, Math.min(dt, 1.6)); table = blood.table(h);
    watchLabel(askFor(p, peers, e, h), p.watch);
    if (p.watch) { sayHave(p, table, now); if (isOver(p, table, online.game?.lob) && !overSeen) { stopWatching('That match is over'); return; } }
    else if (now - p.sent > 32) { p.sent = now; const d = blood.pack(h), cut = i => d.slice(i * 1000, i * 1000 + 1000) || null; p.room.presence({ q: ++p.beat, p0: cut(0), p1: cut(1), p2: cut(2) }); }
    // Out of step: take the match again from the host's log.
    if (table[5]) { const keep = { ...p, joining: 1, from: now }; open(mode, seed, hard, null, keep); }
    if (p.joining && !table[3]) { p.joining = 0; }
    const late = table[3] ? `Joining, ${Math.round(table[4] * 100)}%` : table[2] > 1 && p.watch ? 'Waiting' : table[2] > 1 ? 'Waiting for ' + p.names.filter((_, s) => table[1] >> s & 1).join(', ') : ''; if (late !== p.hold) { p.hold = late; text($('holdS'), late); show($('hold'), !!late); }
    if (!p.watch && table[3] && now - p.from > 15000 && table[4] === 0) { toast('That match is over'); online.leave(); open(DEMO, fresh(), hard); }
  };
  setInterval(() => { if (party && document.hidden) playParty(Math.min((performance.now() - last) / 1000, 1.6)), last = performance.now(); }, 250);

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
    grab(b, { start() { if (shut() || looking !== me || hud[46]) return false; sound.start(); arm(k); carried = b; b.classList.add('away'); move($('tray'), { transform: 'translateY(58%)' }, 'settle'); return true; }, drag(ev) { aim(ev.clientX, ev.clientY - 62); },
      drop(ev, lost) { carried = null; b.classList.remove('away'); move($('tray'), { transform: 'translateY(0)' }, 'snap'); if (!lost && cell >= 0) place(cell); arm(NONE); } });
    b._cost = cost; return b;
  };
  const drawShop = () => {
    const list = cat.towers.map((t, k) => k).filter(inShop), key = list.join(), row = $('shop');
    if (key !== shopKey) { shopKey = key; const old = new Set(row.children); row.replaceChildren(...list.map(k => { let b = tiles.get(k); if (!b) tiles.set(k, b = tileFor(k)); return b; })); cascade([...row.children].filter(b => !old.has(b)), 30, 34); }
    for (const k of list) { const t = cat.towers[k], b = tiles.get(k), shut = cap(k) === 0, s = (shut ? 1 : 0) + (hud[5] < t.cost ? 2 : 0) + (k === ghost ? 4 : 0); if (b._s === s) continue; b._s = s; b.classList.toggle('poor', s % 4 > 0); b.classList.toggle('on', s > 3); text(b._cost, shut ? cat.elems[t.a].name + ' 2' : String(t.cost)); b.setAttribute('aria-label', `${t.name}, ${shut ? 'locked' : t.cost + ' gold'}. ${t.text ?? traits(t)}`); }
  };
  // Which lane a pack goes to: the one being looked at, or the one across.
  const sentTo = () => { const k = table[0] / 2, i = (looking !== me && table[16 + looking * 8 + 5] !== table[16 + me * 8 + 5] ? looking : me) % k; return k > 1 ? ` to the ${laneOf(k, i)} lane` : ''; };
  const drawSends = () => { const row = $('sends');
    if (!row.firstChild) row.append(...cat.sends.map((s, i) => make('button', { class: 'tile key', onclick() { const r = command(7, i | (party && looking !== me ? looking + 1 << 4 : 0)); r ? nope(2) : (sound.play(40), toast(`Sent${sentTo()}, +${s.income} income`)); } }, make('img', { src: pic(100 + s.kind), alt: '', draggable: false }), make('b', { textContent: `${s.count} ${cat.creeps[s.kind]}` }), make('span', { textContent: s.cost }))));
    cat.sends.forEach((s, i) => row.children[i].classList.toggle('poor', hud[5] < s.cost)); };
  const drawSel = () => {
    const k = hud[33], t = cat.towers[k], lv = hud[34], up = hud[38], key = [picked, k, lv, hud[5] >= up, hud[39], hud[40], hud[41], hud[42].toFixed(1), hud[43], hud[45] > 0].join(); if (key === selKey) return; selKey = key;
    const el = $('sel'), wall = t.role === 0, locked = up && hud[43] <= lv, stat = wall ? t.text.replace('Wall. ', '') : `Level ${lv}, ${Math.round(hud[35])} damage, reach ${hud[37].toFixed(1)}${hud[45] > 0 ? ', stunned' : ''}`, close = make('button', { class: 'x key', onclick() { picked = OUT; refresh(); } }); close.innerHTML = X; close.setAttribute('aria-label', 'Close');
    el.replaceChildren(make('img', { src: pic(k, lv), alt: '' }), make('div', {}, make('h2', { textContent: t.name }), make('p', { textContent: stat }), wall ? '' : make('p', { textContent: t.text ?? cap1(traits(t)) + '.' })), close,
      make('div', { class: 'acts' }, wall ? '' : make('button', { class: 'act main key', disabled: !up || locked, onclick() { const r = command(2, 0, picked); if (r) nope(r); }, textContent: !up ? 'Fully raised' : locked ? (t.b < 6 ? 'Raise both elements' : `Needs more ${cat.elems[t.a].name}`) : `Upgrade for ${Math.round(up)}` }), wall ? '' : make('button', { class: 'act key', onclick() { command(4, (hud[40] + 1) % 3, picked); }, textContent: ['First', 'Toughest', 'Closest'][hud[40]] }), make('button', { class: 'act key', onclick() { if (command(3, 0, picked) === 0) { picked = OUT; } }, textContent: `Sell for ${Math.round(hud[39])}` })));
  };
  // Looking at a teammate's field: help them out.
  const drawAlly = () => { const k = looking + ':' + (hud[5] >= 50) + (hud[5] >= 200), el = $('ally'); if (el._k === k) return; el._k = k; const give = n => make('button', { class: 'act key', disabled: hud[5] < n, textContent: `Give ${n} gold`, onclick() { if (!command(12, n / 10, looking)) { sound.play(23); toast(`Gave ${nameOf(looking)} ${n} gold`); } } }); el.replaceChildren(make('h2', { textContent: nameOf(looking) }), make('div', { class: 'acts' }, give(50), give(200)), make('button', { class: 'act key', textContent: 'Back to your field', onclick() { lookAt(me); } })); };
  // One panel at a time in the tray; the new one comes from the side it belongs to.
  let panel = 'shop'; const ORDER = ['shop', 'sends', 'ally', 'sel'];
  const flipTo = p => { if (p === panel) return; const from = $(panel), to = $(p), up = p === 'sel' || panel === 'sel', dir = ORDER.indexOf(p) > ORDER.indexOf(panel) ? 1 : -1, off = d => up ? `translateY(${d * 26}px) scale(.97)` : `translateX(${d * 60}px)`; panel = p;
    show(to, true); move(to, { transform: 'translate(0,0)', opacity: 1 }, 'settle', { from: { transform: off(dir), opacity: 0 } }); move(from, { transform: off(-dir), opacity: 0 }, 'quick', { done: () => { if (panel !== from.id) show(from, false); } }); };
  const arm = k => { ghost = k; picked = OUT; cell = -1; if (k === NONE) e.bm_ghost(h, me, NONE, OUT); if (k !== NONE && looking !== me) lookAt(me); refresh(); };
  const lookAt = s => { looking = s; if (party?.watch && me !== s) { me = s; picked = OUT; hud = blood.hud(h, me, OUT).slice(); lastLives = hud[4]; } stainAt = -9; refresh(); };
  const place = c => { const r = command(1, ghost, c); if (r) nope(r); else navigator.vibrate?.(8); return r; };
  $('tabs').onclick = ev => { const t = ev.target.dataset.t; if (!t) return; tab = t; if (looking !== me && t === 'build') lookAt(me); arm(NONE); sound.play(40); };
  $('speed').onclick = () => { speed = speed % 3 + 1; text($('speed'), speed + 'x'); };
  $('menu').onclick = () => { sound.start(); pause(); };
  $('call').onclick = () => { sound.start(); if (mode === BATH) { command(9, 10, 0); return; } if (command(5)) toast('More are still coming'); };

  const label = (el, a, b) => { const k = a + '|' + b; if (el._k === k) return; const first = !el._k; el._k = k; el.replaceChildren(make('b', { textContent: a }), b && make('small', { textContent: b })); };
  // A boss is announced once, by name, and its health stays in view until it is gone.
  const bossName = (k, last) => k === 8 && last ? 'Red Duke' : cat.creeps[k]; let guest = '', fell = -9;
  const drawBoss = () => {
    const k = hud[48], el = $('boss'), key = k ? k + ':' + hud[3] : ''; show(el, !!k); if (!k) { if (guest) fell = time; guest = ''; return; }
    if (key !== guest) { guest = key; const n = 'The ' + bossName(k, !!hud[50]); text($('bossN'), n); move(el, { transform: 'translateY(0)', opacity: 1 }, 'settle', { from: { transform: 'translateY(-24px)', opacity: 0 } });
      const b = $('herald'); text(b, n); show(b, true); move(b, { transform: 'scale(1)', opacity: 1 }, 'glide', { from: { transform: calm.matches ? 'none' : 'scale(1.35)', opacity: 0 } }); clearTimeout(drawBoss.t); drawBoss.t = setTimeout(() => move(b, { transform: 'scale(1)', opacity: 0 }, 'glide', { done: () => show(b, false) }), 2300); }
    $('bossH').style.transform = `scaleX(${hud[49]})`;
  };
  const refresh = () => {
    hud = blood.hud(h, me, picked).slice(); if (mode === DEMO) { show($('boss'), false); return; } drawBoss();
    roll($('livesN'), mode === BATH ? '∞' : String(Math.max(0, hud[4]))); if (hud[4] < lastLives) { hurt = 1; const l = $('lives'); l.animate(calm.matches ? [{ background: '#b3122a' }, {}] : [{ background: '#b3122a', transform: 'scale(1.16)' }, { transform: 'scale(.97)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' }); navigator.vibrate?.(30); } lastLives = hud[4];
    roll($('gold'), mode === BATH ? '∞' : Math.floor(hud[5]).toLocaleString('en-US'));
    const lv = hud[3], next = blood.wave(h, me, lv + 1), el = next.elem < 6 ? ', ' + cat.elems[next.elem].name : '', desc = `${next.kind > 7 ? 'The ' + bossName(next.kind, lv + 1 === 30) : (next.count ? next.count + ' ' : '') + cat.creeps[next.kind]}${el}${next.kind === 4 ? ', flying' : ''}`, call = $('call');
    if (!party) table = blood.table(h);
    if (mode === BATH) { text($('lvlN'), `${hud[8].toLocaleString()} creeps`); text($('lvlS'), `${hud[9].toLocaleString()} killed`); call.disabled = false; label(call, '1,000 more', ''); }
    else {
      text($('lvlN'), lv < 1 ? (party ? 'Level 1' : fights() ? 'Build your maze' : 'Level 1 of 30') : lv > 30 || hud[28] || fights() ? `Level ${lv}` : party ? `Level ${lv}` : `Level ${lv} of 30`);
      const cur = blood.wave(h, me, Math.max(lv, 1)), weak = cur.elem < 6 ? `, weak to ${cat.elems[FEARS(cur.elem)].name}` : '';
      text($('lvlS'), fights() ? `+${Math.round(hud[6])} gold in ${Math.ceil(hud[18])} s` : hud[8] > 0 || hud[17] > 0 ? `${hud[8]} left${weak}` : lv < 1 ? 'Build your maze' : 'Clear');
      // On a narrow phone there is only room for what to build.
      if (weak && (hud[8] > 0 || hud[17] > 0) && !fights() && $('lvlS').offsetWidth > $('lvl').clientWidth - 12) text($('lvlS'), 'Weak' + weak.slice(6));
      const early = Math.floor(Math.max(0, hud[7]) * 0.6), asked = !!party && !!table[16 + me * 8 + 4], waits = party ? party.names.filter((_, s) => !table[16 + s * 8 + 4] && !table[16 + s * 8 + 1]).length : 0, spawn = hud[17] > 0, busy = fights() && !(mode === VERSUS && lv < 1) || spawn;
      call.disabled = busy || asked; label(call, asked && waits ? `Waiting for ${waits}` : mode === VERSUS && lv < 1 && !asked ? 'Ready' : fights() ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : lv < 1 ? (party && waits > 1 ? 'Ready for level 1' : 'Start level 1') : hud[7] > 0 ? `Level ${lv + 1} in ${Math.ceil(hud[7])} s` : busy ? `Level ${lv + 1} is next` : `Call level ${lv + 1} early`, desc + (early && !busy && lv > 0 ? `, +${early} gold` : ''));
    }
    if (mode === WAR || party) drawFields();
    if (party?.watch) { const p = party; if (hud[1] && !overSeen) { overSeen = 1; const slow = ruined(); if (!slow) sound.end(); after(slow, () => party === p && finish()); } return; }
    const gone = !!table[16 + me * 8 + 1] && !!party, ally = looking !== me && !(fights() && table[16 + looking * 8 + 5] !== table[16 + me * 8 + 5]) && !!party; hud[46] = gone ? 1 : 0; if (gone && ghost !== NONE) arm(NONE);
    if (picked !== OUT && !hud[32]) picked = OUT; const sel = picked !== OUT;
    if (fights()) { for (const b of $('tabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === (looking !== me ? 'send' : tab)); slide($('tabs').firstChild, $('tabs').querySelector('.on')); }
    const foeField = looking !== me && fights() && !ally, sends = tab === 'send' || foeField; if (ally) drawAlly(); else if (sel) drawSel(); else { selKey = ''; sends ? drawSends() : drawShop(); } flipTo(ally ? 'ally' : sel ? 'sel' : sends ? 'sends' : 'shop');
    if (hud[20] > doneSeen) { doneSeen = hud[20]; if (hud[19] && mode !== BATH) toast(`Level ${hud[20]} clear, +${Math.round(hud[19])} gold`); save(); }
    if (hud[1] && !overSeen) { overSeen = 1; const slow = ruined(), was = h; if (!slow) sound.end(); after(slow, () => { if (h === was) finish(); }); }
    if (sheet === 'pick' && hud[10] < 1) closeSheet();
    // Let a boss finish falling before anything covers it.
    if (hud[10] > 0 && !sheet && time - fell > 2.8 && !hud[1] && !hud[46] && mode !== BATH && !(party && performance.now() - (choose.t ?? 0) < 4000)) choose(); 
  };
  // With company, the map of the match in small: a square for each maze where it really lies, how many
  // creeps are in it, and whose it is once it is the one being looked at.
  const COL = [1, 2, 3, 1, 3, 2, 1, 3, 2], ROW = [1, 1, 1, 2, 2, 2, 3, 3, 3];
  const drawFields = () => { const box = $('fields'), n = table[0], vs = fights(), k = n / 2, team = i => table[16 + i * 8 + 5];
    if (box.children.length !== n + 1) { const spot = i => cat.plans[n - 1][i][0], flat = !vs && ![...Array(n)].some((_, i) => ROW[spot(i)] === 2);
      box.style.setProperty('--cols', vs ? k : 3); box.replaceChildren(...[...Array(n)].map((_, i) => { const b = make('button', { onclick() { arm(NONE); lookAt(i); sound.play(40); } }, make('b')); b.style.gridArea = vs ? `${2 - team(i)}/${i % k + 1}` : `${flat && ROW[spot(i)] === 3 ? 2 : ROW[spot(i)]}/${COL[spot(i)]}`; if (vs) b.style.setProperty('--c', SIDES[team(i)][1]); return b; }), make('span', { id: 'whose' })); }
    for (let i = 0; i < n; i++) { const o = 16 + i * 8, b = box.children[i], live = table[o + 3], where = vs ? laneOf(k, i % k) : cat.spots[cat.plans[n - 1][i][0]]; b.classList.toggle('on', i === looking); b.classList.toggle('mine', i === me && !party?.watch); b.classList.toggle('hot', live > 0); b.classList.toggle('inc', table[o + 2] > 0); text(b.firstChild, live ? String(live) : ''); b.setAttribute('aria-label', `${nameOf(i)}${where ? ', ' + where : ''}, ${live} creeps`); }
    if (vs) { const inc = table[18 + me * 8]; if (inc > (drawFields.inc ?? 0) && !drawFields.inc && !party?.watch) { toast(k > 1 ? 'A pack is coming at your lane' : 'A pack is coming'); sound.play(32); } drawFields.inc = inc; }
    const i = looking, foe = vs ? 1 - (party?.watch ? 0 : team(me)) : 0, lives = vs ? Math.max(0, table[16 + foe * k * 8]) : 0, where = vs ? (k > 1 ? `${SIDES[team(i)][0]} ${laneOf(k, i % k)}` : SIDES[team(i)][0]) : cat.spots[cat.plans[n - 1][i][0]], w = $('whose'), key = [nameOf(i), where, lives].join();
    if (w._k === key) return; w._k = key; w.replaceChildren(make('u', { textContent: nameOf(i) }), make('small', { textContent: where })); if (vs) { const h = make('em', { innerHTML: HEART }); h.style.setProperty('--c', SIDES[foe][1]); h.append(String(lives)); h.title = `${SIDES[foe][0]} lives`; w.append(h); } };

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
    } else if (moved < 9 && joined() && e.bm_over(h, nx(ev.clientX), ny(ev.clientY)) !== me) { const s = e.bm_over(h, nx(ev.clientX), ny(ev.clientY)); if (s >= 0 && s !== looking) { sound.play(40); lookAt(s); } else if (picked !== OUT) { picked = OUT; refresh(); } }
    else if (moved < 9 && (looking === me || joined())) { if (looking !== me) lookAt(me); const c = cellAt(ev.clientX, ev.clientY), at = c >= 0 && blood.hud(h, me, c)[32]; picked = at && c !== picked ? c : OUT; if (at) sound.play(40); refresh(); }
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); let wheel = 0;
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); if (mode === DEMO) return; const x = nx(ev.clientX), y = ny(ev.clientY); e.bm_drag(h, x, y, x, y, Math.exp(-ev.deltaY * 0.0016), 0.016); clearTimeout(wheel); wheel = setTimeout(() => e.bm_release(h), 90); }, { passive: false });
  document.addEventListener('gesturestart', ev => ev.preventDefault());
  addEventListener('keydown', ev => {
    if (mode === DEMO || ev.metaKey || ev.ctrlKey || ev.target.tagName === 'INPUT') return; const k = ev.key.toLowerCase();
    if (k === 'escape') { if (sheet === 'pause' || sheet === 'chat') closeSheet(); else if (ghost !== NONE || picked !== OUT) arm(NONE); else if (!sheet) pause(); return; }
    if (sheet || party?.watch) return; if (k === ' ' && ev.target === document.body) { ev.preventDefault(); pause(); } if (k === 'g') $('call').click(); if (k === 'f') $('speed').click(); if (k === 'u' && picked !== OUT) command(2, 0, picked); if (k === 'x' && picked !== OUT) command(3, 0, picked);
    if (k >= '1' && k <= '9') { const list = cat.towers.map((t, i) => i).filter(i => cap(i) > 0), t = list[+k - 1]; if (t !== undefined) { tab = 'build'; arm(t); } }
  });
  document.addEventListener('visibilitychange', () => { sound.rest(document.hidden); if (document.hidden) { save(); if (!party && mode !== DEMO && !sheet && !hud[1]) pause(); } }); addEventListener('pagehide', save);

  // ── The loop ──
  const ring = new Float32Array(4), spot = new Float32Array(3), DT = 1 / 60; let last = performance.now(), n = 0;
  const frame = now => { requestAnimationFrame(frame); const dt = (now - last) / 1000; last = now; judge(dt); step(Math.min(dt, 0.1)); };
  const step = dt => {
    time += dt; n++;
    if (party) playParty(dt); else if (!sheet || mode === DEMO) {
      acc += dt * (mode === DEMO ? 1 : speed); let k = Math.floor(acc / DT); acc -= k * DT; k = Math.min(k, mode === BATH ? 3 : 12);
      if (k) e.bm_step(h, k);
    }
    if (n % 6 === 0 || n < 3) refresh(); if (mode === DEMO && hud[1]) open(DEMO, fresh(), hard);
    e.bm_window(h, innerWidth, innerHeight, bars[0], bars[1], calm.matches ? 1 : 0); 
    // A drag across the map ends on some field, and that is then the one being looked at.
    if (joined() && !fingers.size && time > sight.t) { const f = e.bm_focus(h); if (f !== sight.s && f !== looking && looking === sight.s) lookAt(f); } e.bm_look(h, looking, sheet ? 1 : 0); sight.s = looking;
    const f = blood.frame(h, me, time, dt, STEPS[grade][0]);
    if (ending && (f.mats[55] > 3.5 || performance.now() - ending.at > 15000)) { const e = ending; ending = null; e.f(); }
    const heard = blood.cues(h); if (mode !== DEMO) for (const [id, x, g, s] of heard) if (s === looking || id === 14 || id > 29) sound.play(id, x, s === looking ? g : g * 0.4);
    if (n - stainAt > 3) { const now = stainAt < 0; stainAt = n; let s = looking; if (joined() && !now) { do stainOf = (stainOf + 1) % table[0]; while (!f.mats[72 + stainOf] && stainOf !== looking); s = stainOf; } gfx.stain(blood.stain(h, s), s); }
    const r = ghost !== NONE && cell >= 0 ? [cell, cat.towers[ghost].range] : picked !== OUT ? [picked, hud[37]] : null;
    if (r) { ring[0] = r[0] % 11 + 0.5; ring[1] = Math.floor(r[0] / 11) + 0.5; ring[2] = r[1]; ring[3] = 1; } else ring[2] = 0;
    spot[2] = 0; if (ghost !== NONE && cell >= 0) { spot[0] = cell % 11; spot[1] = Math.floor(cell / 11); spot[2] = why ? 2 : 1; } else if (picked !== OUT) { spot[0] = picked % 11; spot[1] = Math.floor(picked / 11); spot[2] = 1; }
    hurt = Math.max(0, hurt - dt * 1.6, f.mats[54] ? 0.8 - f.mats[55] * 0.7 : 0); gfx.draw({ ...f, time, side: f.side, ring, cell: spot, grid: ghost !== NONE ? 1 : 0.16, hurt }); sound.tick(hud[47]); sound.muffle(!!sheet && mode !== DEMO);
  };
  const hot = window.claude?.hot; hot?.snapshot(() => { save(); return mode === MAUL && hud[3] > 0 ? { v: 3, rules: e.bm_rules(), seed, hard, tick: hud[2], log: blood.log(h) } : {}; });
  if (saved?.log && saved.v === 3 && saved.rules === e.bm_rules()) { open(MAUL, saved.seed, saved.hard, saved); pause(); } else open(DEMO, 7, hard);
  move($('wait'), { opacity: 0 }, 'glide', { from: { opacity: 1 }, done: () => { show($('wait'), false); $('wait').style.opacity = 1; } }); requestAnimationFrame(t => { last = t; frame(t); }); 
  const link = window.claude?.use ? null : asked(), back = window.claude?.use ? null : stayed(); if (link || back) online.invited(link ?? back, !link); else { stay(null); if (window.claude?.use || store.get('match')) online.warm(); }
  if (new URLSearchParams(location.search).has('sound')) { const el = make('pre', { style: 'position:fixed;left:8px;right:8px;top:30%;z-index:99;margin:0;padding:10px;background:#000c;color:#fff;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none;border-radius:8px' }); document.body.append(el); setInterval(() => { el.textContent = sound.report.join('\n'); }, 250); }
  window.bloodmaul = { online, daily, get table() { return table; }, get party() { return party; }, gfx, sound, step, open, blood, command, get h() { return h; }, get hud() { return hud; }, arm, refresh, stop() { window.requestAnimationFrame = () => 0; }, pick: c => { picked = c; refresh(); }, choose, closeSheet, set side(v) { lookAt(v); }, pause };
};
const go = d => boot(d).catch(err => { console.error(err); text($('waitS'), 'The game could not start: ' + err.message); show($('wait'), true); });
window.claude?.hot?.ready ? window.claude.hot.ready(go) : go(window.claude?.hot?.data);
