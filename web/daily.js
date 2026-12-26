// The daily maze: one a day, the same for everyone, with a board. It is only offered when the
// server answers; everything else on the page goes on without it.
import { $, make, show, text, store, move } from './ui.js';

const DAY = 86400000, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WHY = { closed: 'That maze has closed', stale: 'Reload to get the latest version', long: 'That run was too long for the board', bad: 'That run could not be counted' };
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const date = d => { const t = new Date(d * DAY); return `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}`; };
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, levels = n => `${n} ${n === 1 ? 'level' : 'levels'}`;
const result = r => r.won ? `Won, ${r.lives} ${r.lives === 1 ? 'life' : 'lives'}` : levels(r.levels);
// Does a saved run still play out the same? Nothing since the second rules has touched a level before 30.
export const holds = (r, now) => r.rules === now || r.rules > 1 && r.rules < now && r.level < 30;
const clean = s => s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, '').trim().slice(0, 14);

export const makeDaily = ({ blood, sound, card, big, open, home, state }) => {
  const rules = blood.e.bm_rules();
  // A secret that makes this browser one player. The board only ever knows its fingerprint.
  let key = store.get('player'); if (!/^[0-9a-f]{32}$/.test(key ?? '')) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); store.set('player', key); }
  let board = null, asked = -1e9;
  const ask = async (path, body, wait) => {
    const r = await fetch('/daily/' + path, { method: body ? 'POST' : 'GET', headers: { 'X-Player': key }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(wait) });
    if (!/json/.test(r.headers.get('Content-Type') ?? '')) throw new Error('no board here'); const b = await r.json(); return r.ok ? b : { why: b.why ?? 'bad' };
  };
  const saved = () => { const r = store.get('daily'); if (!r) return null; if (!holds(r, rules) || !blood.e.bm_daily || (board && r.day !== board.day && !r.done)) { store.set('daily', null); return null; } return r; };

  // ── Title ──
  const draw = () => {
    const b = $('daily'), was = b.hidden, on = !!board && !board.why; show(b, on); if (!on) return; const run = saved(), me = board.me, best = board.top[0];
    text(b.lastChild, run?.done ? 'Finish your run' : run ? 'Continue at level ' + run.level : me ? `${result(me)}, ${nth(me.rank)}` : best ? `${best.n}: ${result(best)}` : 'Be the first today');
    if (was) move(b, { transform: 'scale(1)', opacity: 1 }, 'settle', { from: { transform: 'scale(.92)', opacity: 0 } });
  };
  const title = async () => {
    draw(); if (window.claude?.use || !/^http/.test(location.protocol) || performance.now() - asked < 45000) return; asked = performance.now();
    try { board = await ask('', null, 6000); } catch { board = null; } draw();
  };

  // ── The board ──
  const rows = (b, most) => {
    const line = (r, i) => make('li', { class: r.me ? 'mine' : '' }, make('i', { textContent: i }), make('b', { textContent: r.n }), make('span', { textContent: result(r) }), make('em', { textContent: clock(r.seconds) }));
    const top = b.top.slice(0, most); if (!top.length) return make('p', { class: 'none', textContent: 'No one is on the board yet.' });
    return make('ol', { class: 'board' }, ...top.map((r, i) => line(r, i + 1)), b.me && b.me.rank > top.length ? line({ ...b.me, me: 1 }, b.me.rank) : '');
  };
  const show_ = () => {
    sound.start(); const run = saved(), left = (board.day + 1) * DAY - Date.now(), h = Math.floor(left / 3600000), when = left < 0 ? '' : h ? ` Next in ${h} h.` : ` Next in ${Math.max(1, Math.round(left / 60000))} min.`;
    card('pause', make('h2', { textContent: 'Daily maze' }), make('p', { textContent: `${date(board.day)}, the same for everyone.${when}` }), rows(board, 8),
      make('div', { class: 'modes' }, run ? big(run.done ? 'Finish your run' : 'Continue at level ' + run.level, run.done ? '' : `${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, () => start(run), true) : '', big(run ? 'Start over' : board.me ? 'Play again' : 'Play', board.me ? 'Your best run counts' : 'Normal, 20 lives', () => start(null), !run)));
  };
  const start = run => { sound.start(); sound.play(15); if (!run) store.set('daily', null); const day = run?.day ?? board.day, go = () => { open(day, blood.e.bm_daily(day) >>> 0, run); $('wait').hidden = true; }; if (!run) { go(); return; } text($('waitS'), 'Loading'); show($('wait'), true); setTimeout(go, 60); };

  // ── A run ──
  const save = () => { const { h, hud, day } = state(); if (hud[3] < 1) return; store.set('daily', { rules, day, tick: hud[2], level: hud[3], lives: hud[4], done: hud[1] ? 1 : 0, log: blood.log(h) }); };
  const finish = () => {
    const { h, day } = state(), s = blood.score(h); if (!s) return; save(); const log = blood.log(h), box = make('div', { class: 'dailyend' });
    const say = (m, ...more) => box.replaceChildren(make('p', { class: 'none', textContent: m }), ...more);
    const send = async (name, again) => {
      say('Checking your run'); let r; try { r = await ask(day, { rules, name, log }, 45000); if (r.why === 'slow' && !again) { await new Promise(f => setTimeout(f, 4500)); return send(name, true); } } catch { r = null; }
      if (!r || r.why === 'slow') { say('Could not reach the board.', big('Try again', '', () => send(name), true)); return; }
      store.set('daily', null); if (r.why) { say(WHY[r.why] + '.'); return; }
      board = r; asked = performance.now(); const best = r.me.won === s.won && r.me.levels === s.levels && r.me.lives === s.lives && r.me.kills === s.kills && r.me.seconds === s.seconds; if (best) sound.play(23);
      box.replaceChildren(make('p', { class: 'place' }, make('b', { textContent: best ? `${nth(r.me.rank)} of ${r.all}` : `Your best is still ${nth(r.me.rank)}` })), rows(r, 6));
    };
    const name = clean(store.get('name') ?? '');
    if (name) send(name); else {
      const who = make('input', { placeholder: 'Your name', maxLength: 14, autocomplete: 'off', enterKeyHint: 'done' }), f = make('form', { class: 'sayer' }, who, make('button', { class: 'key', type: 'submit', textContent: 'Join the board' })); who.setAttribute('aria-label', 'Your name');
      f.onsubmit = ev => { ev.preventDefault(); const n = clean(who.value); if (!n) return; store.set('name', n); who.blur(); send(n); }; box.append(f);
    }
    card('over', make('h2', { textContent: s.won ? 'The Heart still beats' : 'Defeat' }), make('p', { textContent: 'Daily maze, ' + date(day) }),
      make('dl', {}, ...[['Levels cleared', s.levels], s.won ? ['Lives left', s.lives] : ['Killed', s.kills], ['Time', clock(s.seconds)]].flatMap(([a, b]) => [make('dt', { textContent: a }), make('dd', { textContent: b.toLocaleString() })])), box,
      make('div', { class: 'modes' }, make('div', { class: 'two' }, big('Play again', '', () => { store.set('daily', null); start({ day, tick: 0, log: [] }); }), big('Title', '', home))));
  };
  $('daily').onclick = show_;
  return { title, save, finish, get board() { return board; } };
};
