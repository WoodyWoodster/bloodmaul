// One day's board. A run counts once src/daily.blood, as WebAssembly, has played it again.
import { DurableObject } from 'cloudflare:workers';
import code from './judge.wasm';
import { decent } from './names.js';

const MOST = 3000, TOP = 20, MOVES = 20000, BODY = 900000, REST = 4000, WHY = ['', 'bad', 'closed', 'stale', 'long', 'bad', 'bad', 'bad'];
const start = () => { const e = new WebAssembly.Instance(code, {}).exports; e.__wasm_call_ctors?.(); return e; };
const { jd_rules, jd_open } = start(), RULES = jd_rules(), DAY = 86400;
const now = () => Date.now() / 1000, today = () => Math.floor(now() / DAY);
const say = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const clean = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, '').trim().slice(0, 14) : '';

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.seen = new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS best (id TEXT PRIMARY KEY, name TEXT, hi INTEGER, lo INTEGER, won INTEGER, levels INTEGER, lives INTEGER, kills INTEGER, seconds INTEGER, rules INTEGER, at INTEGER)');
    // The fourth rules only made the last boss tougher, so the day's scores stand.
    this.sql.exec('UPDATE best SET rules = ?1 WHERE rules = 3 AND ?1 = 4', RULES);
  }
  // The day's leaders, and this player's own place.
  table(id) {
    const row = r => ({ n: r.name, won: r.won, levels: r.levels, lives: r.lives, kills: r.kills, seconds: r.seconds, me: r.id === id ? 1 : undefined });
    const all = this.sql.exec('SELECT COUNT(*) AS n FROM best WHERE rules = ?', RULES).one().n, mine = this.sql.exec('SELECT * FROM best WHERE id = ? AND rules = ?', id, RULES).toArray()[0];
    const rank = mine && 1 + this.sql.exec('SELECT COUNT(*) AS n FROM best WHERE rules = ?1 AND (hi > ?2 OR hi = ?2 AND (lo > ?3 OR lo = ?3 AND at < ?4))', RULES, mine.hi, mine.lo, mine.at).one().n;
    return { all, top: this.sql.exec('SELECT * FROM best WHERE rules = ? ORDER BY hi DESC, lo DESC, at LIMIT ?', RULES, TOP).toArray().map(row), me: mine ? { ...row(mine), rank } : null };
  }
  async fetch(req) {
    const id = req.headers.get('X-Id'), from = req.headers.get('X-From'), day = +req.headers.get('X-Day');
    if (req.method === 'GET') return say({ day, rules: RULES, ...this.table(id) });
    // One run at a time, and a moment between them, for a player and for where they are.
    const t = Date.now(); for (const k of [id, from]) if (k && t - (this.seen.get(k) ?? 0) < REST) return say({ why: 'slow' }, 429); if (this.seen.size > 5000) this.seen.clear(); this.seen.set(id, t).set(from, t);
    let run; try { const raw = await req.text(); if (raw.length > BODY) return say({ why: 'long' }, 413); run = JSON.parse(raw); } catch { return say({ why: 'bad' }, 400); }
    const log = run?.log, said = clean(run?.name), name = said && !decent(said) ? 'Someone' : said; if (!name || !Array.isArray(log) || !log.every(v => Number.isInteger(v) && v >= 0 && v <= 0xffffffff)) return say({ why: 'bad' }, 400);
    if (log.length > MOVES * 3) return say({ why: 'long' }, 413);
    const [why, s] = this.judge(day, run.rules >>> 0, log); if (why) return say({ why: WHY[why] ?? 'bad' }, why === 3 ? 409 : 422);
    const [won, levels, lives, kills, seconds, hi, lo] = s, had = this.sql.exec('SELECT hi, lo, rules, name FROM best WHERE id = ?', id).toArray()[0];
    if (!had || had.rules !== RULES || hi > had.hi || hi === had.hi && lo > had.lo) {
      if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm((day + 8) * DAY * 1000);
      this.sql.exec('INSERT OR REPLACE INTO best VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, name, hi, lo, won, levels, lives, kills, seconds, RULES, t);
      // A full board has no room for its last place.
      if (!had && this.sql.exec('SELECT COUNT(*) AS n FROM best').one().n > MOST) this.sql.exec('DELETE FROM best WHERE id = (SELECT id FROM best ORDER BY rules, hi, lo, at DESC LIMIT 1)');
    } else if (had.name !== name) this.sql.exec('UPDATE best SET name = ? WHERE id = ?', name, id);
    return say({ day, rules: RULES, ...this.table(id) });
  }
  judge(day, rules, log) {
    const e = start(), p = e.blood_alloc(log.length * 4 + 4, 16) >>> 0, o = e.blood_alloc(32, 16) >>> 0; new Uint32Array(e.memory.buffer, p, log.length).set(log);
    try { const why = e.jd_judge(day, rules, now(), p, log.length, o, 7) >>> 0; return [why, [...new Uint32Array(e.memory.buffer, o, 7)]]; } catch (err) { console.error(err); return [1, []]; }
  }
  // A week later the day is forgotten.
  async alarm() { await this.ctx.storage.deleteAll(); }
}

// GET /daily/ is today's board; POST /daily/<day> hands in a run. The player's secret comes in a
// header and only its hash goes any further.
export const daily = async (req, env, url) => {
  const post = req.method === 'POST', at = /^\/daily\/(\d{1,6})?$/.exec(url.pathname); if (!at || !(post ? at[1] : req.method === 'GET')) return new Response('Not found', { status: 404 });
  if (post) { let from = ''; try { from = new URL(req.headers.get('Origin')).host; } catch {} if (from !== url.host) return new Response('Forbidden', { status: 403 }); if (!(+(req.headers.get('Content-Length') ?? NaN) <= BODY)) return say({ why: 'long' }, 413); }
  const key = req.headers.get('X-Player') ?? '', day = post ? +at[1] : today(); if (post ? !/^[0-9a-f]{32}$/.test(key) : key && !/^[0-9a-f]{32}$/.test(key)) return say({ why: 'bad' }, 400);
  if (post && !jd_open(day, now())) return say({ why: 'closed' }, 422);
  const id = key && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bloodmaul ' + key))).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  return env.BOARD.get(env.BOARD.idFromName('day-' + day)).fetch(new Request(url, { method: req.method, body: post ? req.body : null, headers: { 'X-Id': id, 'X-Day': String(day), 'X-From': req.headers.get('CF-Connecting-IP') ?? '' } }));
};
