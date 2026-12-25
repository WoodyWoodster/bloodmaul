// Watching, and telling who is who in a room. A viewer publishes one number, `w`: how much of
// the match they have. The players answer with what is missing, and hear nothing else from them.
import { $, show, text, make } from './ui.js';

// Everyone in a room can read everyone's key, so a key alone proves nothing. It belongs to
// whoever showed it first, for as long as they stay and, once they play, keep playing.
export const makeHolds = () => {
  const held = new Map(); let owners = new Map();
  return {
    see(peers) {
      const now = performance.now(), by = new Map(); owners = new Map();
      for (const p of peers) { const k = p.presence.k; if (typeof k === 'string' && k) by.has(k) ? by.get(k).push(p) : by.set(k, [p]); }
      for (const [k, all] of by) {
        const h = held.get(k), cur = h && all.find(p => p.peer === h.peer), q = cur?.presence.q; if (cur && h.q !== q) { h.q = q; h.at = now; }
        const own = cur && (all.length < 2 || q == null || now - h.at < 4000) ? cur : all.find(p => p !== cur) ?? cur; if (own !== cur) held.set(k, { peer: own.peer, q: own.presence.q, at: now }); owners.set(k, own);
      }
      for (const k of held.keys()) if (!by.has(k)) held.delete(k);
      return owners;
    },
    owns: p => owners.get(p.presence.k)?.peer === p.peer,
  };
};

export const isViewer = p => Number.isInteger(p.presence.w) && p.presence.w >= 0 && p.presence.w < 2 ** 31;

// The small label that says someone is watching.
export const watchLabel = (n, watching) => { const s = n > 1 || n && !watching ? `${n} watching` : watching ? 'Watching' : ''; text($('watchS'), s); show($('watch'), !!s); };

// Tell the players which viewers are here and how much each of them has.
export const askFor = (p, peers, e, h) => {
  p.eyes ??= new Map(); let n = 0;
  for (const q of peers) { if (!isViewer(q)) continue; n++; if (p.watch || q.sameTab) continue; if (!p.eyes.has(q.peer)) p.eyes.set(q.peer, p.eyes.size); e.bm_ask(h, p.eyes.get(q.peer), q.presence.w); }
  return n;
};
// A viewer says how much they have: often while it is still coming in, and seldom after.
export const sayHave = (p, table, now) => { const have = table[10]; if (have === p.have || now - p.sent < (table[3] ? 100 : 300)) return; p.sent = now; p.have = have; p.room.presence({ w: have }); };
// Nothing more is coming: the players have gone back to the lobby, or gone altogether.
export const isOver = (p, table, lob) => table[3] ? performance.now() - p.from > 15000 && table[4] === 0 : table[2] > 1.5 && lob?.go?.x !== p.seed || table[2] > 20;

// How it ended, for someone who had no side in it.
export const verdict = (p, versus, results) => {
  if (!versus) return results[0] === 1 ? 'Victory' : 'Defeat'; const won = p.names.filter((_, s) => results[s] === 1);
  return won.length ? `${won.length > 1 ? won.slice(0, -1).join(', ') + ' and ' + won.at(-1) : won[0]} won` : 'No one won';
};
