// Who else is here. On claude.ai the page's own room carries everything; anywhere else, other
// tabs of the same browser stand in for other players. Either way a player only ever publishes
// their own current state, and reads everyone else's.
export const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

export const connect = async () => {
  if (!window.claude?.use) return { lobby: tabs('lobby'), join: async name => tabs(name), name: '' };
  const [room, user] = await Promise.all([window.claude.use('room'), window.claude.use('user')]); if (!room) return null;
  let name = ''; try { name = ((await user?.me())?.name || '').split(' ')[0]; } catch {}
  return { lobby: room, join: n => room.join(n), name };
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
