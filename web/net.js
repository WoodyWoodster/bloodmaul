// Who else is here. On claude.ai the page's own room carries everything; on its own site, the
// server does; and with neither, other tabs of the same browser stand in for other players.
// Either way a player only ever publishes their own current state, and reads everyone else's.
export const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const isCode = (s, n) => typeof s === 'string' && s.length === n && /^[abcdefghjkmnpqrstuvwxyz23456789]+$/.test(s);

// `links` says that a game can be reached by a link, which takes a site and a server of its own.
export const connect = async () => {
  if (!window.claude?.use) {
    const hall = wire('hall'); if (await hall.ready) return { lobby: hall, join: async n => { const r = wire(n); if (!await r.ready) { r.leave(); throw new Error('no answer'); } return r; }, name: '', links: true };
    hall.leave(); return /^(localhost|127\.0\.0\.1|)$/.test(location.hostname) ? { lobby: tabs('lobby'), join: async name => tabs(name), name: '' } : null;
  }
  const [room, user] = await Promise.all([window.claude.use('room'), window.claude.use('user')]); if (!room) return null;
  let name = ''; try { name = ((await user?.me())?.name || '').split(' ')[0]; } catch {}
  return { lobby: room, join: n => room.join(n), name };
};

// The same calls as a claude.ai room, over a socket to the server. The frames are described in
// server/room/room.blood. A lost line comes back by itself, as the same player.
const HELLO = 1, PATCH = 2, HERE = 3, LEFT = 4, YOU = 5, AGAIN = 6, SECRET = crypto.getRandomValues(new Uint8Array(16));
const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const wires = new Map(), MOVED = 4006, FULL = 4004;
// One line to a room, however many parts of the page ask for it.
const wire = name => { let w = wires.get(name); if (!w) wires.set(name, w = dial(name)); return w; };
const dial = name => {
  const all = new Map(), ears = new Set(), sad = new Set(), mine = {}, dirty = new Set(); let me = '', list = [], ws = null, open = true, fresh = null, tries = 0, sent = 0, due = 0, again = 0, answer, since = 0, asked = 0;
  const ready = new Promise(r => { answer = r; setTimeout(r, 5000, false); });
  // Listeners hear of it in a moment, not at once: they often publish something in answer.
  let telling = false; const changed = () => { list = [...all.values()]; if (telling) return; telling = true; queueMicrotask(() => { telling = false; if (open) ears.forEach(f => f({ peers: list, joined: [], left: [], updated: [] })); }); };
  const put = (peer, presence) => all.set(peer, Object.freeze({ peer, by: null, isMe: peer === me, sameTab: peer === me, kind: 'viewer', guest: false, presence, updatedAt: Date.now() }));
  const frame = (head, keys) => { const parts = [head]; for (const k of keys) { const key = enc.encode(k), gone = !(k in mine), v = gone ? [] : enc.encode(JSON.stringify(mine[k])), n = gone ? 0xffff : v.length; parts.push([key.length], key, [n & 255, n >> 8], v); } return Uint8Array.from(parts.flatMap(p => [...p])); };
  const read = (b, onto) => { const out = { ...onto }; for (let i = 0; i < b.length;) { const n = b[i++], k = dec.decode(b.subarray(i, i += n)), l = b[i] | b[i + 1] << 8; i += 2; if (l === 0xffff) { delete out[k]; continue; } try { out[k] = JSON.parse(dec.decode(b.subarray(i, i + l))); } catch {} i += l; } return out; };
  const hello = () => { dirty.clear(); sent = performance.now(); ws.send(frame([HELLO, ...SECRET], Object.keys(mine))); };
  // Only the latest state matters, so what changes while a line is busy waits and goes as one.
  const flush = () => { due = 0; if (!me || fresh || ws?.readyState !== 1 || !dirty.size) return; if (ws.bufferedAmount > 30000) { due = setTimeout(flush, 66); return; } const keys = [...dirty]; dirty.clear(); sent = performance.now(); ws.send(frame([PATCH], keys)); };
  const heard = b => {
    const kind = b[0], id = kind === AGAIN ? '' : hex(b.subarray(1, 9)), body = b.subarray(9);
    if (kind === AGAIN) { hello(); return; }
    if (kind === YOU) { me = id; all.clear(); for (const [k, v] of fresh) put(k, v); fresh = null; put(me, { ...mine }); tries = 0; since = 0; answer(true); changed(); flush(); return; }
    if (fresh) { if (kind === LEFT) fresh.delete(id); else fresh.set(id, read(body, kind === PATCH ? fresh.get(id) : null)); return; }
    if (kind === LEFT) { if (!all.delete(id)) return; } else put(id, read(body, kind === PATCH ? all.get(id)?.presence : null));
    changed();
  };
  const call = () => {
    clearTimeout(again); again = 0; if (!open) return; since ||= performance.now(); let line; try { line = new WebSocket(location.origin.replace(/^http/, 'ws') + '/room/' + name); } catch { answer(false); return; }
    ws = line; line.binaryType = 'arraybuffer'; fresh = new Map(); asked = 0;
    line.onopen = () => { if (ws === line) hello(); };
    line.onmessage = ev => { if (ws !== line) return; asked = 0; if (typeof ev.data !== 'string') heard(new Uint8Array(ev.data)); };
    line.onclose = ev => { if (ws !== line) return; ws = null; if (!me) answer(false); if (ev?.code === MOVED || ev?.code === FULL) { bye(); sad.forEach(f => f()); return; } if (since && performance.now() - since > 25000) sad.forEach(f => f()); if (open) again = setTimeout(call, Math.min(400 * 2 ** tries++, 6000) * (0.7 + Math.random() * 0.6)); };
  };
  const drop = () => { const w = ws; if (!w) return; w.onclose(); w.onclose = null; try { w.close(); } catch {} };
  // A line can die without a word, most of all on a phone that was locked.
  const timer = setInterval(() => { if (asked) drop(); else if (ws?.readyState === 1) { asked = 1; ws.send('ping'); } }, 9000);
  const back = () => { if (document.hidden) return; if (again) { tries = 0; call(); } else if (ws?.readyState === 1) { asked = 1; ws.send('ping'); setTimeout(() => { if (asked && open) drop(); }, 2500); } };
  const bye = () => { if (!open) return; open = false; wires.delete(name); clearInterval(timer); clearTimeout(again); clearTimeout(due); removeEventListener('online', back); document.removeEventListener('visibilitychange', back); ws?.close(); };
  addEventListener('online', back); document.addEventListener('visibilitychange', back); call();
  return { name, ready, presence: async patch => { for (const k in patch) { if (patch[k] === null ? !(k in mine) : false) continue; patch[k] === null ? delete mine[k] : mine[k] = patch[k]; dirty.add(k); } if (me) { put(me, { ...mine }); changed(); } due ||= setTimeout(flush, Math.max(0, 66 - (performance.now() - sent))); }, peers: () => list, onPeers: (f, sadly) => { ears.add(f); if (sadly) sad.add(sadly); queueMicrotask(() => f({ peers: list, joined: list, left: [], updated: [] })); return () => ears.delete(f); }, connected: () => !!me && !fresh, leave: async () => bye() };
};

// The same calls as a claude.ai room, over a BroadcastChannel. `window.weather` adds lag (in
// milliseconds) and loss (0 to 1) for testing.
const ME = code(12);
const tabs = name => {
  const ch = new BroadcastChannel('bloodmaul.' + name), all = new Map(), ears = new Set(); let mine = {}, dirty = true, list = [], open = true;
  const sender = peer => ({ peer, by: null, isMe: peer === ME, sameTab: peer === ME, kind: 'viewer', guest: false });
  const changed = () => { list = [...all.values()].map(v => v.p); ears.forEach(f => f({ peers: list, joined: [], left: [], updated: [] })); };
  const set = (peer, presence) => { all.set(peer, { at: performance.now(), p: Object.freeze({ ...sender(peer), presence, updatedAt: Date.now() }) }); changed(); };
  const post = m => { const w = window.weather ?? {}; if (Math.random() < (w.loss ?? 0)) return; const s = JSON.stringify(m); if (m.d && s.length > 4096 + 60) throw new Error('presence too large: ' + s.length); setTimeout(() => { if (open || m.bye) ch.postMessage(s); }, (w.lag ?? 0) * (0.5 + Math.random())); };
  ch.onmessage = ev => { const m = JSON.parse(ev.data); if (m.bye) { if (all.delete(m.from)) changed(); return; } if (!all.has(m.from)) dirty = true; const was = all.get(m.from); if (was && JSON.stringify(was.p.presence) === JSON.stringify(m.d)) was.at = performance.now(); else set(m.from, m.d); };
  let beat = 0; const timer = setInterval(() => { const now = performance.now(); if (dirty || now - beat > 800) { dirty = false; beat = now; post({ from: ME, d: mine }); } for (const [k, v] of all) if (k !== ME && now - v.at > 4000) { all.delete(k); changed(); } }, 33);
  const bye = () => { if (!open) return; open = false; clearInterval(timer); ch.postMessage(JSON.stringify({ from: ME, bye: 1 })); setTimeout(() => ch.close(), 50); }; addEventListener('pagehide', bye); set(ME, mine);
  return { name, presence: async patch => { mine = { ...mine }; for (const k in patch) patch[k] === null ? delete mine[k] : mine[k] = patch[k]; dirty = true; set(ME, mine); }, peers: () => list, onPeers: f => { ears.add(f); queueMicrotask(() => f({ peers: list, joined: list, left: [], updated: [] })); return () => ears.delete(f); }, connected: () => true, leave: async () => bye() };
};
