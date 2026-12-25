// The channel, the list of games, and the lobby where a match is set up. The host's page owns
// the lobby; everyone else publishes what they want and reads what the host decided.
import { $, make, text, store, move, cascade, slide } from './ui.js';
import { connect, code, isCode } from './net.js';
import { linkTo, share, stay } from './invite.js';
import { makeHolds, isViewer } from './watch.js';

export const TOGETHER = 4, VERSUS = 5;
const TEAM = ['#d4213d', '#4f9be8', '#e8b65a', '#5fb87a'], HARD = ['Very easy', 'Easy', 'Normal', 'Hard', 'Perfection'], BOT = { 11: 'Easy bot', 12: 'Bot', 13: 'Hard bot' }, MOST = 9;
// Pages with other rules can't share a match, so they don't share a list of games either.
const RULES = 3, ROOM = 'g' + RULES + '-';
const OPEN = 0, SHUT = 1, MAN = 2, isBot = t => t > 10;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, '').slice(0, n) : '', int = (v, a, b, d = a) => Number.isInteger(v) && v >= a && v <= b ? v : d;

export const makeOnline = ({ sound, spots, plans, toast, card, closeSheet, start, resume, onChat }) => {
  let hub = null, state = 'off', me = '', game = null, view = null, trying = null, said = 0, found = null;
  const talk = { hall: [], game: [] }, heard = new Map(), lines = { hall: [], game: [] };
  // This tab's own key, so a reload finds its seat again.
  let key; try { key = sessionStorage.getItem('bloodmaul.key') || code(8); sessionStorage.setItem('bloodmaul.key', key); } catch { key = code(8); }

  const go = () => trying ??= (async () => {
    state = 'connecting'; draw();
    try { hub = await connect(); } catch (err) { console.warn(err); hub = null; }
    if (!hub) { state = 'none'; trying = null; draw(); return false; }
    state = 'on'; me = str(store.get('name') || hub.name, 14) || 'Mauler' + Math.floor(Math.random() * 900 + 100);
    hub.lobby.presence({ n: me }); hub.lobby.onPeers(() => { listen('hall', hub.lobby); draw(); }, () => { state = 'none'; trying = null; draw(); }); draw(); found = find(); return true;
  })();
  const rename = n => { const was = me; me = str(n, 14).trim() || me; if (me !== was && hosting() && game.lob.n === was + "'s game") { game.lob.n = me + "'s game"; publish(); } store.set('name', me); hub?.lobby.presence({ n: me }); game?.room.presence({ n: me }); };

  // ── Chat: each player keeps their last few lines on show, and everyone collects them ──
  const say = (where, m) => { m = str(m, 120).trim(); if (!m || !hub || (where === 'game' && !game)) return; const l = lines[where]; l.push([++said, m]); while (l.length > (playing() ? 2 : 5)) l.shift(); (where === 'hall' ? hub.lobby : game.room).presence({ c: [...l] }); listen(where, where === 'hall' ? hub.lobby : game.room); draw(); };
  const listen = (where, room) => {
    for (const p of room.peers()) { const c = p.presence.c; if (!Array.isArray(c)) continue; const id = where + p.peer; let top = heard.get(id) ?? 0;
      for (const l of c.slice(-6)) { const i = int(l?.[0], 1, 1e9, 0), m = str(l?.[1], 120); if (i <= top || !m) continue; top = i; const line = { n: str(p.presence.n, 14) || 'Someone', m, mine: p.sameTab }; talk[where].push(line); if (talk[where].length > 80) talk[where].shift(); if (!line.mine) onChat(where, line); }
      heard.set(id, top); }
  };
  const note = (where, m) => { talk[where].push({ m }); if (talk[where].length > 80) talk[where].shift(); };

  // ── The lobby ──
  const playing = () => !!game?.live, hosting = () => game?.lob?.h === key;
  const others = () => game.room.peers().filter(p => p.kind === 'viewer' && !p.sameTab);
  const publish = () => { const l = game.lob; l.r++; game.room.presence({ lob: playing() ? { h: l.h, r: l.r, go: l.go } : { ...l } }); advertise(); };
  const advertise = () => { const l = game?.lob; if (!hub) return; if (!l || !hosting()) { hub.lobby.presence({ g: null }); return; } const men = l.s.filter(s => s[0] === MAN).length; hub.lobby.presence({ g: { v: RULES, id: game.id, n: l.n, m: l.m, d: l.d, p: men, of: men + l.s.filter(s => s[0] === OPEN).length, on: l.go ? 1 : 0 } }); };
  const enter = async (id, lob, back, watch) => {
    let room; try { room = await hub.join(ROOM + id); } catch { toast('Could not join'); return false; }
    talk.game.length = 0; lines.game.length = 0; game = { id, room, lob, live: null, played: 0, lost: new Map(), asked: new Map(), likes: new Map(), since: performance.now(), back, watch, holds: makeHolds() }; for (const k of [...heard.keys()]) if (k.startsWith('game')) heard.delete(k);
    await room.presence({ n: me, k: watch ? null : key, w: watch ? 0 : null, y: 0, t: null, at: null, c: null, lob: null, p0: null, p1: null, p2: null, q: null }); room.onPeers(() => { if (game?.room !== room) return; listen('game', room); follow(); draw(); }, () => { if (game?.room === room) { toast('Connection lost'); leave(); } }); game.timer = setInterval(follow, 400); return true;
  };
  // Someone else's match: everything of it to see, and nothing to touch.
  const watch = async g => {
    sound.play(20); if (!await enter(g.id, null, true, true)) return; const mine = game, t = performance.now();
    while (game === mine && !mine.lob?.go && performance.now() - t < 5000) { follow(); await new Promise(r => setTimeout(r, 80)); }
    if (game !== mine) return; if (!mine.lob?.go) { toast('That match is over'); leave(); draw.k = ''; draw(); return; }
    const go = mine.lob.go; mine.live = { ...go, seat: -1 }; view = null; start({ ...setup(go), seat: 0, watch: 1, joining: 1, room: mine.room });
  };
  const create = async () => { sound.play(20); const men = [MAN, key, me, 0], lob = { h: key, r: 0, n: me + "'s game", m: TOGETHER, d: 2, f: 12, s: [men, ...Array.from({ length: 5 }, () => [OPEN, '', '', 0])], go: null }; if (await enter(code(8), lob)) { publish(); show('lobby'); } };
  const join = async g => { if (await enter(g.id, null)) { stay(g.id); show('lobby'); sound.play(20); } };
  // Straight into a lobby, from a link or after a reload. The host's phone may be asleep, which
  // looks the same as the game being gone, so an ear stays on the door for a while.
  const invited = async (id, again) => {
    if (!isCode(id, 8)) return; view = 'lobby'; frame(); const waiting = () => view === 'lobby' && !game, rest = ms => new Promise(r => setTimeout(r, ms)), stop = m => { stay(null); if (m) toast(m); if (view) show('hall'); };
    if (!await go()) { view = null; closeSheet(); toast('Could not connect'); return; }
    if (await found) { stay(null); view = null; closeSheet(); toast('Your match is still on'); return; } if (!waiting()) { stay(null); return; }
    let room; try { room = await hub.join(ROOM + id); } catch { stop('Could not join'); return; }
    const lob = () => { const p = room.peers().find(p => !p.sameTab && p.presence.lob?.h && p.presence.lob.h === p.presence.k); return p?.presence.lob; };
    for (let t = 0; !lob() && t < 4000 && waiting(); t += 100) await rest(100);
    if (!waiting()) { stay(null); if (game?.room !== room) room.leave(); return; }
    if (!lob()) { stop(again ? '' : 'That game is gone'); if (!again) for (let t = 0; !lob() && t < 120000 && view === 'hall' && !game; t += 500) await rest(500); if (again || !lob() || view !== 'hall' || game) { if (game?.room !== room) room.leave(); return; } }
    const l = lob(), s = Array.isArray(l.s) ? l.s : [], full = !s.some(x => x?.[0] === OPEN || x?.[1] === key);
    if (l.go) { stay(null); await watch({ id }); return; }
    if (full) { room.leave(); stop('That game is full'); return; }
    if (await enter(id, null)) { stay(id); show('lobby'); sound.play(20); } else stop('');
  };
  const leave = () => { stay(null); if (!game) return; const g = game; game = null; clearInterval(g.timer); store.set('match', null); hub?.lobby.presence({ g: null }); g.room.leave(); };

  // Runs whenever anything changes, and a couple of times a second besides.
  const follow = () => {
    if (!game) return; const g = game, peers = g.room.peers(); let best = null; g.holds.see(peers);
    for (const p of peers) { const l = p.presence.lob; if (!p.sameTab && l && typeof l === 'object' && l.h === p.presence.k && g.holds.owns(p) && int(l.r, 0, 1e9, -1) >= 0 && (!best || l.r > best.r)) best = l; }
    // Two hosts after a split: the busier record wins, then the lower key.
    if (best && (!g.lob || !hosting() || best.r > g.lob.r || (best.r === g.lob.r && best.h < key))) { if (hosting() && best.h !== key) g.room.presence({ lob: null }); const old = g.lob; g.lob = clean(best, old); }
    if (!g.lob) { if (performance.now() - g.since > 6000) { toast('That game is gone'); leave(); if (view) show('hall'); } return; }
    if (!hosting()) {
      const host = peers.some(p => p.presence.k === g.lob.h); g.hostless = host ? 0 : g.hostless || performance.now();
      if (g.hostless && performance.now() - g.hostless > 1800) { const next = g.lob.s.map(s => s[0] === MAN && s[1]).filter(k => k && k !== g.lob.h && peers.some(p => p.presence.k === k))[0]; if (next === key) { g.lob.h = key; g.hostless = 0; note('game', 'You are the host now'); publish(); } }
      if (g.hostless && performance.now() - g.hostless > 30000 && !g.lob.go && !g.lob.s.some(s => s[1] === key)) { toast('That game is gone'); leave(); if (view) show('hall'); return; }
    }
    if (hosting() && !playing()) tidy(peers);
    const seat = g.lob.go?.s.findIndex(s => s[1] === key) ?? -1;
    if (g.lob.go && g.lob.go.x !== g.played && seat >= 0 && !g.live && !g.back) begin(seat, false);
    if (!hosting() && !g.lob.go && !g.live && !g.lob.s.some(s => s[1] === key) && performance.now() - g.since > 5000 && g.lob.s.every(s => s[0] !== OPEN)) { toast('That game is full'); leave(); if (view) show('hall'); }
    if (g.kicked = Array.isArray(g.lob.out) && g.lob.out.includes(key)) { toast('The host removed you'); leave(); if (view) show('hall'); }
  };
  const clean = (l, old) => {
    const go = l.go && Array.isArray(l.go.s) ? { x: int(l.go.x, 1, 2 ** 32), m: l.go.m === VERSUS ? VERSUS : TOGETHER, d: int(l.go.d, 0, 4, 2), s: l.go.s.slice(0, MOST).map(s => [int(s?.[0], 0, 3), str(s?.[1], 12), str(s?.[2], 14), int(s?.[3], 0, 3)]) } : null;
    // During a match the host only repeats who is playing.
    if (!Array.isArray(l.s)) return { ...(old ?? { n: '', m: go?.m ?? TOGETHER, d: go?.d ?? 2, f: 12, s: (go?.s ?? []).map(s => s[0] ? [go.m === VERSUS ? 10 + s[0] : OPEN, '', '', s[3]] : [MAN, s[1], s[2], s[3]]) }), h: str(l.h, 12), r: l.r, go };
    return { h: str(l.h, 12), r: l.r, n: str(l.n, 24), m: l.m === VERSUS ? VERSUS : TOGETHER, d: int(l.d, 0, 4, 2), out: Array.isArray(l.out) ? l.out.slice(0, 16) : [], f: int(l.f, 11, 13, 12), s: l.s.slice(0, MOST).map(s => [int(s?.[0], 0, 13), str(s?.[1], 12), str(s?.[2], 14), int(s?.[3], 0, 3)]), go };
  };
  // The host seats whoever has come, frees the seats of those who left, and copies names and teams.
  const tidy = peers => {
    const l = game.lob, now = performance.now(); let did = false; const here = new Map(peers.filter(p => p.kind === 'viewer' && !isViewer(p) && game.holds.owns(p)).map(p => [str(p.presence.k, 12), p.presence]));
    l.s.forEach(s => { if (s[0] !== MAN) return; const p = here.get(s[1]); if (!p) { const t = game.lost.get(s[1]) ?? now; game.lost.set(s[1], t); if (now - t > 2500) { note('game', `${s[2]} left`); s.splice(0, 4, OPEN, '', '', s[3]); did = true; } return; } game.lost.delete(s[1]); const n = str(p.n, 14) || 'Someone', t = int(p.t, 0, 3, s[3]); if (s[2] !== n || (s[1] !== key && s[3] !== t)) { s[2] = n; if (s[1] !== key) s[3] = t; did = true; } });
    for (const [k, p] of here) { if (!k || l.s.some(s => s[1] === k) || l.out?.includes(k)) continue; const i = l.s.findIndex(s => s[0] === OPEN); if (i < 0) break; const n = str(p.n, 14) || 'Someone'; l.s[i] = [MAN, k, n, l.m === VERSUS ? i % 2 : 0]; note('game', `${n} joined`); sound.play(24); did = true; }
    // Someone tapped an open spot. Each tap counts once, so an old one can't move them back later.
    if (l.m === TOGETHER) for (const [k, p] of here) { const [to, n] = Array.isArray(p.at) ? p.at : []; if (!n || k === key || game.asked.get(k) === n) continue; game.asked.set(k, n); if (stand(k, to)) did = true; }
    if (did) publish(); else advertise.t = (advertise.t ?? 0) + 1;
  };
  // In a shared match a place in the list is a spot on the map.
  const spotAt = (n, i) => plans[n - 1][i][0], seatOf = (n, spot) => plans[n - 1].findIndex(p => p[0] === spot);
  const stand = (k, spot) => { const s = game.lob.s, a = s.findIndex(x => x[1] === k && x[0] === MAN), b = seatOf(s.length, spot); if (a < 0 || b < 0 || s[b][0] !== OPEN) return false; game.likes.set(k, spot); [s[a], s[b]] = [s[b], s[a]]; return true; };
  // Everyone keeps their spot if a team of `n` has it, and takes the first open one if not. The spot
  // they had is remembered, for when the team grows again.
  const muster = n => { const l = game.lob, was = l.s, men = was.map((s, i) => [s, l.m === TOGETHER && i < was.length ? spotAt(was.length, i) : -1]).filter(([s]) => s[0] === MAN); n = Math.max(2, men.length, Math.min(MOST, n)); const s = Array.from({ length: n }, () => [OPEN, '', '', 0]), left = [];
    for (const [m, spot] of men) { if (spot >= 0 && !game.likes.has(m[1])) game.likes.set(m[1], spot); const i = seatOf(n, game.likes.get(m[1]) ?? -1); m[3] = 0; if (i >= 0 && s[i][0] === OPEN) s[i] = m; else left.push(m); } for (const m of left) s[s.findIndex(x => x[0] === OPEN)] = m; l.s = s; };
  const ready = k => others().some(p => p.presence.k === k && p.presence.y);
  const canStart = () => { const s = game.lob.s, men = s.filter(x => x[0] === MAN), all = s.filter(x => x[0] === MAN || isBot(x[0])); return men.every(x => x[1] === key || ready(x[1])) && (game.lob.m === TOGETHER || new Set(all.map(x => x[3])).size > 1); };
  const launch = () => { const l = game.lob, crew = l.m === TOGETHER ? l.s.map(x => x[0] === MAN ? x : [l.f, '', '', 0]) : l.s.filter(x => x[0] === MAN || isBot(x[0])); l.go = { x: (Math.random() * 4e9 >>> 0) + 1, m: l.m, d: l.d, s: crew.map(x => [isBot(x[0]) ? x[0] - 10 : 0, x[1] ?? '', x[2] ?? '', l.m === VERSUS ? x[3] ?? 0 : 0]) }; const seat = l.go.s.findIndex(s => s[1] === key); begin(seat, false); };
  const begin = (seat, joining) => { stay(null); const go = game.lob.go; game.y = 0; game.played = go.x; game.live = { ...go, seat }; lines.game = lines.game.slice(-2); game.room.presence({ y: 0, c: lines.game.length ? [...lines.game] : null }); if (hosting()) publish(); store.set('match', { id: game.id, k: key, at: Date.now() }); view = null; start({ ...setup(go), seat, joining, room: game.room }); };
  const setup = go => ({ mode: go.m, seed: go.x, hard: go.d, seats: go.s.map(s => s[0] | s[3] << 4), names: go.s.map(s => s[0] ? BOT[10 + s[0]] : s[2]), keys: go.s.map(s => s[1]), holds: game.holds });
  // After a match: back to the lobby, everyone still in their places.
  const after = () => { if (!game) return; game.live = null; game.back = false; game.room.presence({ p0: null, p1: null, p2: null, q: null }); store.set('match', null); if (hosting()) { game.lob.go = null; publish(); } else stay(game.id); show('lobby'); };
  // Was this tab in the middle of something?
  const find = async () => {
    const m = store.get('match'); if (!m || game || Date.now() - m.at > 3 * 3600e3) return; const mineK = key; let room; try { room = await hub.join(ROOM + m.id); } catch { return; } await new Promise(r => setTimeout(r, 2500));
    const on = room.peers().some(p => !p.sameTab && p.presence.q && p.presence.lob?.go?.s?.some?.(s => s?.[1] === m.k)) && !room.peers().some(p => !p.sameTab && p.presence.k === m.k); if (!on) { if (!game) room.leave(); store.set('match', null); return false; }
    key = m.k; try { sessionStorage.setItem('bloodmaul.key', key); } catch {} resume(async () => { if (!await enter(m.id, null, true)) { key = mineK; return; } const t = performance.now(); while (game && !game.lob?.go && performance.now() - t < 5000) { follow(); await new Promise(r => setTimeout(r, 100)); } const seat = game?.lob?.go?.s.findIndex(s => s[1] === key) ?? -1; if (seat < 0) { toast('That match is over'); leave(); return; } begin(seat, true); }); return true;
  };

  // ── Drawing ──
  const list = () => (hub?.lobby.peers() ?? []).map(p => p.presence.g).filter(g => g && typeof g === 'object' && g.v === RULES && str(g.id, 8)).map(g => ({ id: str(g.id, 8), n: str(g.n, 24), m: g.m === VERSUS ? VERSUS : TOGETHER, d: int(g.d, 0, 4, 2), p: int(g.p, 0, MOST), of: int(g.of, 0, MOST), on: g.on ? 1 : 0 })).sort((a, b) => a.on - b.on || b.p - a.p);
  const show = v => { const was = view; view = v; frame(); if (!was) cascade($('card').querySelectorAll('.rise'), 34, 30); };
  const chatBox = where => { const log = make('div', { class: 'log', id: 'log' }), box = make('input', { id: 'chatIn', placeholder: 'Message', maxLength: 120, autocomplete: 'off', enterKeyHint: 'send' }), f = make('form', { class: 'sayer' }, box, make('button', { class: 'key', type: 'submit', textContent: 'Send' })); f.onsubmit = ev => { ev.preventDefault(); if (box.value.trim()) { say(where, box.value); box.value = ''; } }; box.setAttribute('aria-label', 'Message'); return [log, f]; };
  const seg = (id, names, on, pick) => { const box = make('div', { class: 'pick slim', id }, make('i'), ...names.map((n, i) => make('button', { textContent: n, onclick() { pick(i); sound.play(40); } }))); return box; };
  const frame = () => {
    const x = make('button', { class: 'x key', onclick: view === 'hall' ? () => { view = null; closeSheet(); } : () => { leave(); show('hall'); } }); x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>'; x.setAttribute('aria-label', view === 'hall' ? 'Close' : 'Leave game');
    if (view === 'hall') {
      const name = make('input', { class: 'who', id: 'who', value: me, maxLength: 14, autocomplete: 'off', spellcheck: false }); name.setAttribute('aria-label', 'Your name'); name.onchange = () => { rename(name.value); name.value = me; }; name.onkeydown = ev => { if (ev.key === 'Enter') name.blur(); };
      card('online', make('div', { class: 'head' }, make('h2', { textContent: 'Online' }), name, x), make('div', { class: 'games rise', id: 'games' }), make('button', { class: 'mode main key rise', id: 'createB', onclick: create }, make('b', { textContent: 'Create game' })), ...chatBox('hall'));
    } else {
      const both = make('div', { class: 'slots rise', id: 'slots' });
      card('online', make('div', { class: 'head' }, make('h2', { id: 'gameN' }), x), make('div', { class: 'opts rise' }, seg('modeS', ['Together', 'Versus'], 0, i => { if (!hosting()) return; const l = game.lob, to = i ? VERSUS : TOGETHER; if (l.m === to) return; if (i) { l.m = to; l.s.sort((a, b) => (b[0] === MAN) - (a[0] === MAN)).forEach((s, j) => { s[3] = j % 2; }); } else { muster(Math.max(6, l.s.length)); l.m = to; } publish(); draw(); }), seg('hardS', HARD, 2, i => { if (hosting()) { game.lob.d = i; publish(); draw(); } }), make('div', { class: 'crew', id: 'crew' })), both, ...chatBox('game'), make('div', { class: 'go' }, make('button', { class: 'mode key', id: 'inviteB', hidden: true, onclick: () => { if (game) share(linkTo(game.id), toast); } }, make('b', { textContent: 'Invite' })), make('button', { class: 'mode main key', id: 'goB', onclick() { if (hosting()) { if (canStart()) { sound.play(25); launch(); } } else if (game) { game.y = game.y ? 0 : 1; game.room.presence({ y: game.y }); sound.play(40); draw(); } } }, make('b'))));
    }
    $('card').classList.add('tall'); draw.k = draw.l = draw.s = ''; draw();
  };
  const ownName = was => { const name = make('input', { class: 'own', value: was, maxLength: 14, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); name.setAttribute('aria-label', 'Your name'); name.onfocus = () => name.select(); name.onblur = () => { rename(name.value); name.value = me; draw.s = ''; draw(); }; name.onkeydown = ev => { if (ev.key === 'Enter') name.blur(); }; return name; };
  // The map: gates along the top, the Heart at the foot, and a line down each way a leak can go.
  const COL = [1, 2, 3, 1, 3, 2, 1, 3, 2], ROW = [1, 1, 1, 2, 2, 2, 3, 3, 3]; let plea = '';
  const drawMap = (l, host, k) => {
    if (draw.s === k || $('slots').contains(document.activeElement?.closest('input')) || $('crew').contains(document.activeElement?.closest('select'))) return; draw.s = k; const n = l.s.length, plan = plans[n - 1], men = l.s.filter(s => s[0] === MAN).length;
    const flat = !plan.some(p => ROW[p[0]] === 2), row = p => flat && ROW[p] === 3 ? 2 : ROW[p], rows = flat ? 2 : 3, box = $('slots'), old = new Map([...box.querySelectorAll('.spot')].map(b => [b.dataset.who, b.getBoundingClientRect()]));
    const x = p => (COL[p] - .5) / 3 * 100, y = p => (row(p) - .5) / rows * 100, ways = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + plan.flatMap(([p, ...to]) => to.map(t => { const q = plan[t][0]; return `<path d="M${x(p)} ${y(p)}L${x(q)} ${y(q)}"/>`; })).join('') + '</svg>';
    box.className = 'slots map'; box.innerHTML = ways; box.style.setProperty('--rows', rows);
    l.s.forEach((s, i) => {
      const p = plan[i][0], man = s[0] === MAN, own = man && s[1] === key, ok = man && (s[1] === l.h || (own ? game.y : ready(s[1]))), asks = plea && plea === s[1];
      const act = () => { if (!man) { if (host) { if (stand(key, p)) publish(); } else game.room.presence({ at: [p, game.wish = (game.wish ?? Math.floor(Math.random() * 1e6)) + 1] }); sound.play(20); draw(); return; }
        if (asks) { l.out = [...(l.out ?? []), s[1]].slice(-16); s.splice(0, 4, OPEN, '', '', 0); plea = ''; publish(); draw(); return; } plea = s[1]; draw(); setTimeout(() => { if (plea === s[1]) { plea = ''; draw(); } }, 2600); };
      const t = make(own ? 'div' : 'button', { class: 'spot' + (own ? ' me' : ' key') + (man ? '' : ' empty') + (asks ? ' asks' : ''), ...(own ? {} : { disabled: man && !host, onclick: act }) }, make('small', { textContent: spots[p] }), own ? ownName(s[2]) : make('b', { textContent: asks ? 'Remove?' : man ? s[2] : 'Open' }));
      if (man) { t.append(make('i', { class: ok ? 'ok' : '' })); t.dataset.who = s[1]; } if (!own) t.setAttribute('aria-label', man ? `${spots[p]}: ${s[2]}${ok ? ', ready' : ''}` : `Take ${spots[p]}`); t.style.gridArea = `${row(p)}/${COL[p]}`; box.append(t);
      const from = man && old.get(s[1]); if (from) { const now = t.getBoundingClientRect(), dx = from.left - now.left, dy = from.top - now.top; if (Math.abs(dx) + Math.abs(dy) > 2) move(t, { transform: 'translate(0,0)' }, 'settle', { from: { transform: `translate(${dx}px,${dy}px)` } }); }
    });
    const step = (d, name, sign) => make('button', { class: 'key', textContent: sign, 'aria-label': name, disabled: !host || n + d < Math.max(2, men) || n + d > MOST, onclick() { muster(n + d); sound.play(40); publish(); draw(); } }), bots = n - men;
    const fill = make('select', { disabled: !host, onchange() { l.f = +fill.value; fill.blur(); publish(); draw(); } }, ...[[11, 'easy bot'], [12, 'bot'], [13, 'hard bot']].map(([v, m]) => make('option', { value: v, textContent: `${bots} ${m}${bots === 1 ? '' : 's'}`, selected: v === l.f }))); fill.setAttribute('aria-label', 'Bots in open spots'); fill.hidden = !bots;
    $('crew').hidden = false; $('crew').replaceChildren(make('div', { class: 'count' }, step(-1, 'Smaller team', '\u2212'), make('b', { textContent: `Team of ${n}` }), step(1, 'Bigger team', '+')), fill);
  };
  const draw = () => {
    const here = hub ? hub.lobby.peers().filter(p => p.kind === 'viewer').length : 0, b = $('online'); if (b) { b.disabled = state === 'none'; text(b.lastChild, state === 'none' ? 'Not available here' : state === 'connecting' ? 'Connecting' : state === 'on' ? `${here} here` : 'Play with friends'); }
    if (!view || !$('log')) return; const where = view === 'hall' ? 'hall' : 'game', log = $('log'), lk = where + talk[where].length + (talk[where].at(-1)?.m ?? '');
    if (draw.l !== lk) { const end = log.scrollHeight - log.scrollTop - log.clientHeight < 60 || !draw.l; draw.l = lk; log.replaceChildren(...talk[where].map(l => l.n ? make('p', { class: l.mine ? 'mine' : '' }, make('b', { textContent: l.n }), ' ' + l.m) : make('p', { class: 'note', textContent: l.m }))); if (end) log.scrollTop = 1e6; }
    if (view === 'hall') { const gs = list(), k = JSON.stringify(gs); if (draw.k === k) return; draw.k = k; const box = $('games'), old = new Set([...box.children].map(c => c.dataset.id)); box.replaceChildren(...(gs.length ? gs.map(g => { const r = make('button', { class: 'game key', disabled: !g.on && g.p >= g.of, onclick: () => g.on ? watch(g) : join(g) }, make('span', {}, make('b', { textContent: g.n }), make('small', { textContent: g.m === VERSUS ? 'Versus' : `Together, ${HARD[g.d]}` })), make('em', { textContent: g.on ? 'Watch' : `${g.p}/${g.of}` })); r.dataset.id = g.id; return r; }) : [make('p', { class: 'none', textContent: 'No open games' })])); cascade([...box.children].filter(c => c.dataset.id && !old.has(c.dataset.id)), 30, 16); return; }
    const l = game?.lob; text($('gameN'), l?.n || 'Joining'); if (!l) return; $('inviteB').hidden = !hub.links; const host = hosting();
    const pickAt = (id, i) => { const box = $(id); [...box.children].slice(1).forEach((c, j) => { c.classList.toggle('on', i === j); c.disabled = !host; }); slide(box.firstChild, box.children[i + 1]); }; pickAt('modeS', l.m === VERSUS ? 1 : 0); $('hardS').hidden = l.m === VERSUS; if (l.m !== VERSUS) pickAt('hardS', l.d);
    const st = l.s.map(s => [...s, s[0] === MAN && (s[1] === l.h ? 'h' : s[1] === key ? game.y : ready(s[1]) ? 1 : 0)]), k = JSON.stringify([st, host, l.m]);
    if (l.m === TOGETHER) { drawMap(l, host, k + l.f + plea); } else if (draw.s !== k && !$('slots').contains(document.activeElement?.closest('select,input'))) { draw.s = k; $('crew').hidden = true; $('slots').className = 'slots'; $('slots').replaceChildren(...l.s.map((s, i) => {
      const man = s[0] === MAN, own = s[1] === key, dot = make('button', { class: 'team key', disabled: l.m !== VERSUS || !(own || host && isBot(s[0])) || s[0] < 2, onclick() { const t = ((s[3] ?? 0) + 1) % 4; if (host) { s[3] = t; publish(); draw(); } else game.room.presence({ t }); } }); dot.style.setProperty('--c', l.m === VERSUS && s[0] > 1 ? TEAM[s[3] ?? 0] : 'transparent'); dot.setAttribute('aria-label', 'Team'); dot.hidden = l.m !== VERSUS;
      let end = ''; if (man) end = make('em', { textContent: s[1] === l.h ? 'Host' : (own ? game.y : ready(s[1])) ? 'Ready' : '', class: s[1] !== l.h ? 'ok' : '' });
      const row = make('div', { class: 'slot' + (s[0] < 2 ? ' empty' : '') }, dot);
      if (host && !man) { const sel = make('select', { onchange() { s[0] = +sel.value; s[1] = s[2] = ''; s[3] ??= l.m === VERSUS ? i % 2 : 0; publish(); draw.s = ''; sel.blur(); draw(); } }, ...[[OPEN, 'Open'], [SHUT, 'Closed'], [11, 'Easy bot'], [12, 'Bot'], [13, 'Hard bot']].map(([v, n]) => make('option', { value: v, textContent: n, selected: v === s[0] }))); sel.setAttribute('aria-label', 'Slot ' + (i + 1)); row.append(sel); }
      else if (own) row.append(ownName(s[2]));
      else row.append(make('b', { textContent: man ? s[2] : BOT[s[0]] ?? (s[0] === SHUT ? 'Closed' : 'Open') }));
      row.append(end); if (host && man && !own) { const kick = make('button', { class: 'kick key', textContent: 'Remove', onclick() { l.out = [...(l.out ?? []), s[1]].slice(-16); s.splice(0, 4, OPEN, '', '', s[3]); publish(); draw(); } }); row.append(kick); } return row; }),
      host && l.s.length < MOST ? make('button', { class: 'slot more key', textContent: 'Add slot', onclick() { l.s.push([OPEN, '', '', l.s.length % 2]); publish(); draw(); } }) : ''); }
    const b2 = $('goB'), ok = !host || canStart(); b2.disabled = !ok; text(b2.firstChild, host ? (ok ? 'Start' : l.m === VERSUS && new Set(l.s.filter(x => x[0] > 1).map(x => x[3])).size < 2 ? 'Needs two teams' : 'Waiting for players') : l.go ? 'Match in progress' : game.y ? 'Not ready' : 'Ready'); b2.classList.toggle('main', host || !game.y); if (l.go && !host) b2.disabled = true;
  };
  return { open() { go().then(ok => { if (ok) show(game ? 'lobby' : 'hall'); }); }, leave, after, say: m => say('game', m), get talk() { return talk.game; }, get key() { return key; }, get hosting() { return hosting(); }, get game() { return game; }, draw, warm: go, invited, closed() { view = null; } };
};
