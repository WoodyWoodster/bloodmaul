// node tools/daily.mjs: a bot's runs of today's maze against a server started with `npm run dev`:
// honest ones must land on the board in the right order, and doctored ones must not.
import { execSync } from 'child_process';
import { randomBytes } from 'crypto';
const at = process.env.AT || 'http://127.0.0.1:8787', rest = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (what, v, more = '') => { console.log(v ? 'ok  ' : 'BAD ', what, more); if (!v) { bad++; process.exitCode = 1; } };
const player = () => randomBytes(16).toString('hex'), look = async key => (await fetch(at + '/daily/', { headers: { 'X-Player': key } })).json();
const hand = async (key, day, body, origin = at) => { for (;;) { const t = Date.now(), r = await fetch(at + '/daily/' + day, { method: 'POST', headers: { 'X-Player': key, Origin: origin }, body: JSON.stringify(body) }); if (r.status === 429) { await rest(1000); continue; } const text = await r.text(); let b = {}; try { b = JSON.parse(text); } catch {} return { s: r.status, ms: Date.now() - t, ...b }; } };
const A = player(), B = player(), { day, rules } = await look(A), had = (await look(A)).all;
const runs = d => JSON.parse(execSync('blood run --release maul.sample.main', { input: String(d), stdio: ['pipe', 'pipe', 'ignore'] })), run = runs(day), cut = n => run.log.slice(0, run.log.length - n * 3);
let r = await hand(A, day, { ...run, name: 'Anna\u200b' }); ok('an honest run counts', r.s === 200 && r.me?.n === 'Anna' && r.all === had + 1, `${r.me?.levels} levels, ${run.log.length / 3} moves, judged in ${r.ms} ms`); const full = r.me;
r = await hand(B, day, { ...run, log: cut(Math.floor(run.log.length / 4)), name: 'Ben' }); ok('a worse run ranks below it', r.s === 200 && r.me?.rank > full?.rank, `${r.me?.levels} levels, place ${r.me?.rank} of ${r.all}`);
r = await hand(A, day, { ...run, log: cut(Math.floor(run.log.length / 5)), name: 'Anna' }); ok('the best run stays', r.me?.levels === full?.levels && r.me?.seconds === full?.seconds && r.all === had + 2);
const no = async (what, why, body, d = day, key = B) => { const x = await hand(key, d, { ...run, name: 'Cheat', ...body }); ok(what, x.why === why, x.why ?? x.s); };
const log = run.log, edit = f => { const l = [...log]; f(l); return { log: l }; };
await no('a tower never paid for', 'bad', edit(l => { l[4] = 1 | 38 << 8; }));
await no('moves out of order', 'bad', edit(l => { l[l.length - 3] = 1; }));
await no('a log that is not one', 'bad', edit(l => { l.pop(); }));
await no('a run that never starts', 'bad', { log: [] });
await no("another day's run", 'bad', { log: runs(day + 1).log });
await no('two days ago', 'closed', {}, day - 2); if (Date.now() / 1000 % 86400 < 3500) { const x = await hand(B, day - 1, { ...runs(day - 1), name: 'Ben' }); ok('yesterday, just after midnight', x.s === 200, `${x.me?.levels} levels`); } else await no('yesterday', 'closed', {}, day - 1); await no('tomorrow', 'closed', {}, day + 1);
await no('other rules', 'stale', { rules: rules + 1 });
await no('too many moves', 'long', { log: Array(60003).fill(0) });
await no('no name', 'bad', { name: ' \u200b ' });
r = await hand(B, day, { ...run, name: 'Ben' }, 'http://elsewhere.example'); ok('another site', r.s === 403);
r = await fetch(at + '/daily/' + day, { method: 'POST', headers: { 'X-Player': B, Origin: at }, body: 'nonsense' }); while (r.status === 429) { await rest(1000); r = await fetch(at + '/daily/' + day, { method: 'POST', headers: { 'X-Player': B, Origin: at }, body: 'nonsense' }); } ok('nonsense', r.status === 400);
r = await look(B); ok('the board is as it was', r.all === had + 2 && r.me?.n === 'Ben' && r.top.filter(x => x.me).length <= 1 && !JSON.stringify(r).includes(A), r.top.map(x => `${x.n} ${x.levels}`).join(', '));
process.exit();
