// Cloudflare's side of the server: sockets in, sockets out. What a room does is decided in
// room/room.blood, which this file runs as WebAssembly.
import { DurableObject } from 'cloudflare:workers';
import code from './room.wasm';
import { daily } from './board.js';
export { Board } from './board.js';

const FRAME = 8192, NAME = /^\/room\/([a-z0-9-]{1,40})$/;

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.lines = new Map(); this.next = 1;
    const js = {
      js_send: (to, p, n) => this.try(to, ws => ws.send(new Uint8Array(this.e.memory.buffer, p >>> 0, n).slice())),
      js_close: (to, why) => { this.try(to, ws => ws.close(why)); this.lines.delete(to); },
      js_keep: (to, id) => this.try(to, ws => ws.serializeAttachment({ line: to, id: BigInt.asUintN(64, id) })),
      js_now: () => Date.now(),
    };
    const e = this.e = new WebAssembly.Instance(code, { env: js }).exports; e.__wasm_call_ctors?.();
    this.room = e.rm_new(); this.mail = e.blood_alloc(FRAME + 1, 16) >>> 0;
    // Answered by the network itself, so an idle room can sleep.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    const woken = ctx.getWebSockets(); for (const ws of woken) this.recall(ws); if (woken.length) e.rm_wake(this.room);
  }
  try(to, f) { const ws = this.lines.get(to); if (ws) try { f(ws); } catch {} }
  recall(ws) {
    const { line, id } = ws.deserializeAttachment(); this.next = Math.max(this.next, line + 1); this.lines.set(line, ws);
    id ? this.e.rm_recall(this.room, line, id) : this.e.rm_open(this.room, line);
  }
  // A fault in the room must not outlive the message that caused it: drop everything, and
  // everyone comes back on a new line.
  run(f) { try { return f(this.e); } catch (err) { console.error(err); this.ctx.abort('room fault'); } }

  fetch() {
    const [theirs, ws] = Object.values(new WebSocketPair()), line = this.next++;
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ line, id: 0n }); this.lines.set(line, ws);
    this.run(e => e.rm_open(this.room, line));
    return new Response(null, { status: 101, webSocket: theirs });
  }
  webSocketMessage(ws, m) {
    const { line } = ws.deserializeAttachment(), b = typeof m === 'string' ? new Uint8Array(0) : new Uint8Array(m, 0, Math.min(m.byteLength, FRAME + 1));
    new Uint8Array(this.e.memory.buffer, this.mail, b.length).set(b); this.run(e => e.rm_hear(this.room, line, this.mail, b.length));
  }
  webSocketClose(ws) {
    const { line } = ws.deserializeAttachment(); if (!this.lines.has(line)) this.recall(ws);
    this.lines.delete(line); this.run(e => e.rm_left(this.room, line)); try { ws.close(); } catch {}
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}

export default {
  fetch(req, env) {
    const url = new URL(req.url), room = NAME.exec(url.pathname);
    if (url.pathname.startsWith('/daily/')) return daily(req, env, url);
    if (!room) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    // Only this site's own pages.
    let from = ''; try { from = new URL(req.headers.get('Origin')).host; } catch {}
    if (from !== url.host) return new Response('Forbidden', { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(room[1])).fetch(req);
  },
};
