// node tools/online.mjs [players] [seconds]: the page's own connection code, many times over,
// against a server started with `npm run dev`. Lines are cut at random and the room is left
// alone long enough to sleep; everyone must still end up seeing exactly what everyone shows.
import { setTimeout as rest } from 'timers/promises';
const n = +process.argv[2] || 8, secs = +process.argv[3] || 20, at = process.env.AT || 'http://127.0.0.1:8787', socks = new Set();
const Real = globalThis.WebSocket; globalThis.WebSocket = class extends Real { constructor(u) { super(u, { headers: { Origin: at } }); socks.add(this); this.addEventListener('close', () => socks.delete(this)); } };
globalThis.window = globalThis; globalThis.location = new URL(at); globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} }; globalThis.addEventListener = globalThis.removeEventListener = () => {};
const R = k => Math.floor(Math.random() * k), P = [], name = 't-' + R(1e9);
for (let i = 0; i < n; i++) { const net = await import('../web/net.js?' + i), hub = await net.connect(); if (!hub) throw new Error('no server at ' + at); const room = await hub.join(name); room.onPeers(() => {}); await room.presence({ k: i, n: 'player ' + i }); P.push({ i, room, mine: { k: i, n: 'player ' + i } }); }
const check = async what => {
  const wrong = () => P.flatMap(p => { const by = new Map(p.room.peers().map(q => [q.presence.k, q.presence])); return P.filter(q => JSON.stringify(Object.entries(by.get(q.i) ?? {}).sort()) !== JSON.stringify(Object.entries(q.mine).sort())).map(q => `${p.i} misses ${q.i}`).concat(by.size === n && p.room.peers().length === n ? [] : [`${p.i} sees ${p.room.peers().length}`]); });
  const from = Date.now(); while (wrong().length && Date.now() - from < 12000) await rest(50); const w = wrong(); console.log(w.length ? 'BAD ' : 'ok  ', what, `(${Date.now() - from} ms to settle)`, w.slice(0, 6).join(', ')); if (w.length) process.exitCode = 1;
};
await check('everyone in');
let said = 0, cuts = 0; for (const end = Date.now() + secs * 1000; Date.now() < end; await rest(10)) {
  const p = P[R(n)], k = 'abcdq'[R(5)], v = R(5) === 0 ? null : 'x'.repeat(R(900)) + '\u00e9' + R(1e6); v === null ? delete p.mine[k] : p.mine[k] = v; p.room.presence({ [k]: v }); said++;
  if (R(80) === 0 && socks.size) { [...socks][R(socks.size)].close(); cuts++; }
}
await check(`${said} changes, ${cuts} cut lines`);
await rest(+process.env.IDLE || 14000); P[0].room.presence({ q: P[0].mine.q = 'awake' }); await check('after a quiet spell');
if (process.env.PAUSE) { console.log('restart the server now'); await rest(+process.env.PAUSE); P.forEach(p => p.room.presence({ q: p.mine.q = 'back' + p.i })); await check('after a restart'); }
for (const p of P.slice(1)) await p.room.leave(); await rest(500); console.log(P[0].room.peers().length === 1 ? 'ok   ' : 'BAD  ', 'everyone else left'); process.exit();
