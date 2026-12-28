'use strict';
/* Stand-alone online play: gives the game the same "room" it has on claude.ai, but over a direct
   browser-to-browser link (WebRTC). The public PeerJS server only introduces the players.
   Where two networks refuse a direct link, the same messages go through a public MQTT relay instead, encrypted with a key made from the room code. */
{
  const field = document.getElementById('code'), ID = c => 'fourfold-duel-v9-' + c, LET = 'ABCDEFGHJKMNPRSTUVWXYZ';
  function idOf(text) { // SHA-256, first 16 hex digits (crypto.subtle is missing on some pages opened from a file)
    const K = [], H = [], rot = (x, n) => x >>> n | x << 32 - n, frac = x => (x - Math.floor(x)) * 4294967296 | 0; for (let n = 2; K.length < 64; n++) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false; if (prime) { if (H.length < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); } }
    const b = new TextEncoder().encode(text), m = new Uint8Array((b.length + 72 >> 6) * 64), v = new DataView(m.buffer); m.set(b); m[b.length] = 128; v.setUint32(m.length - 4, b.length * 8);
    for (let o = 0; o < m.length; o += 64) {
      const w = Array.from({ length: 16 }, (_, i) => v.getInt32(o + i * 4)); let [a, B, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { if (i > 15) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + (rot(x, 7) ^ rot(x, 18) ^ x >>> 3) + (rot(y, 17) ^ rot(y, 19) ^ y >>> 10) | 0; } const t = h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, u = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & B ^ a & c ^ B & c) | 0; h = g; g = f; f = e; e = d + t | 0; d = c; c = B; B = a; a = t + u | 0; }
      [a, B, c, d, e, f, g, h].forEach((x, i) => H[i] = H[i] + x | 0);
    }
    return H.slice(0, 2).map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''), me = idOf(secret); // my id is made from my secret, so only I can claim it, also at a new hub
  const read = () => field.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  field.value = (location.hash.slice(1) || Array.from({ length: 5 }, () => LET[Math.random() * LET.length | 0]).join('')).toUpperCase(); field.value = read();
  const web = location.protocol.startsWith('http'), invited = web && location.hash.length > 1, inviteUrl = () => location.origin + location.pathname + '#' + read(), btn = document.getElementById('invite');
  if (btn && web) { btn.hidden = false; btn.onclick = async () => { const u = inviteUrl(); history.replaceState(null, '', u); try { await navigator.clipboard.writeText(u); btn.textContent = 'Link copied'; } catch { btn.textContent = u; btn.style.userSelect = 'text'; } setTimeout(() => btn.textContent = 'Copy invite link', 4000); }; }
  if (invited) document.getElementById('online').textContent = 'Join the duel';
  /* Up to 4 players in a star: whoever holds the room name is the hub, the others (guests) connect to it and it passes states on.
     guest -> hub    { hi: secret } once, then { n, p }          the hub works out the sender's id from the secret, so nobody can speak for somebody else
     hub -> guest    { s: [[id, n, presence], ...], r: [ids] }   only states that are new for this guest; r = everyone in the room; or { full: 1 }
     n only grows, so the newest state wins whatever the order. PeerJS channels resend lost packets; to keep that from piling up,
     a state waits while older data is still queued (JAM), and then the newest one goes. Big states (LARGE) travel alone and only on
     an empty line, so that on a bad network the leader's monsters do not hold up everybody's movements. */
  const MAX = 4, TICK = 30, BEAT = 500, QUIET = 3500, LINGER = 1500, HOLD = 12000, JAM = 8000, LARGE = 1500, BIG = 6000, PACK = 12000; // ms, then bytes (PeerJS refuses messages over 16300)
  let mine = {}, seq = 0, peer = null, link = null, hub = false, on = false, retry = 0, run = 0, known = false, full = false, lastOut = 0, hurry = false; const cbs = [], others = new Map(), guests = new Set();
  const net = window.p2p = { status: '', max: MAX, get hub() { return hub; } }, list = () => [{ peer: me, sameTab: true, isMe: true, kind: 'viewer', presence: mine }, ...[...others].map(([id, o]) => ({ peer: id, sameTab: false, isMe: false, kind: 'viewer', presence: o.p }))], tell = () => cbs.forEach(f => f({ peers: list() }));
  const enc = new TextEncoder(), bytes = o => enc.encode(JSON.stringify(o)).length, isObj = o => !!o && typeof o === 'object' && !Array.isArray(o), here = p => p.on === 1 || p.dg === 1;
  const jammed = (c, size) => (c.dataChannel?.bufferedAmount || 0) > (size > LARGE ? 1000 : JAM), send = (c, o) => { try { c.send(o); return true; } catch { return false; } }, seated = () => [...guests].filter(g => g.id && g.c.open);
  const again = (ms, why) => { net.status = why; clearTimeout(retry); if (on) retry = setTimeout(start, ms); }, soon = ms => ms + Math.random() * 1200;
  function learn(id, n, p, size) { // a newer state of another player
    if (id === me || !Number.isSafeInteger(n) || !isObj(p)) return false; const o = others.get(id); if (o) { o.gone = 0; if (n <= o.n) return false; } others.set(id, { n, p, size: size || bytes(p), gone: 0 }); return true;
  }
  const leaveAt = (id, ms) => { const o = others.get(id); if (o && !o.gone) o.gone = Date.now() + ms; };
  function cut() { for (const g of guests) { g.dead = true; g.c.close(); } guests.clear(); unwire(); const l = link; link = null; hub = false; l?.c.close(); }
  function unlink(l, ms, why) { if (l !== link) return; link = null; l.c.close(); leaveAt(l.hubId, LINGER); for (const id of others.keys()) leaveAt(id, HOLD); again(ms, why); } // the others are probably looking for a new hub too: keep them listed for a while

  function flush(force) {
    const now = Date.now(); lastOut = now;
    if (link?.c.open) { if ((link.sent !== seq || now - link.at >= BEAT) && (force || hurry || !(link.c.next > now || jammed(link.c, mySize))) && send(link.c, { n: seq, p: mine })) { link.sent = seq; link.at = now; } }
    if (!hub) { hurry = false; return; } const r = [me, ...others.keys()], all = [[me, seq, mine, mySize], ...[...others].map(([id, o]) => [id, o.n, o.p, o.size])];
    for (const g of guests) {
      if (!g.id || !g.c.open || (!force && !hurry && (g.c.next > now || jammed(g.c, 0)))) continue; const clear = force || !jammed(g.c, BIG), news = all.filter(s => s[0] !== g.id && g.sent.get(s[0]) !== s[1] && (clear || s[3] <= LARGE)).sort((a, b) => a[3] - b[3]); if (!news.length && now - g.at < BEAT) continue;
      let s = [], size = 0; const out = () => { if (send(g.c, { s, r })) { g.at = now; for (const x of s) g.sent.set(x[0], x[1]); } s = []; size = 0; };
      for (const x of news) { if (s.length && (x[3] > LARGE || size + x[3] > PACK)) out(); s.push(x.slice(0, 3)); size += x[3]; } if (s.length || !news.length) out();
    }
    hurry = false;
  }
  const pong = (c, d) => { if (typeof d.e === 'number') { send(c, { f: d.e }); return true; } if (typeof d.f !== 'number') return false; const v = Date.now() - d.f; if (v >= 0 && v < 5000) net.ping = net.ping === undefined ? v : net.ping + (v - net.ping) * .3; return true; };
  setInterval(() => { const e = Date.now(); if (link?.since && link.c.open) send(link.c, { e }); else if (hub) for (const g of guests) if (g.id && g.c.open) { send(g.c, { e }); } if (!link?.since && !seated().length) net.ping = undefined; }, 1000);
  const kick = () => { if (Date.now() - lastOut >= TICK) flush(); }; // incoming data drives the relay too, because timers of a hidden tab run only once a second
  let mySize = 2;

  /* The relay. A "wire" is one socket to one public MQTT server (3.1.1, QoS 0); over it, conn() makes objects that behave like PeerJS connections.
     Topics: base/h for the hub, base/<guest> for each guest. Every message is iv + AES-GCM({ c: guest, k: o|d|x, d }): o = open, d = data, x = closed. */
  const SERVERS = window.P2P_RELAY || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'], RELAY_TICK = 45, hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');
  function conn(put, buffered) {
    const on = {}, c = { open: false, relay: true, dead: false, next: 0, on: (e, f) => { (on[e] = on[e] || []).push(f); }, emit: (e, x) => { for (const f of on[e] || []) f(x); }, send: d => { if (!c.open) throw new Error('closed'); if (d.s || d.p) c.next = Date.now() + RELAY_TICK; put('d', d); }, close: () => { if (c.dead) return; c.dead = true; c.open = false; put('x'); c.emit('close'); }, dataChannel: { get bufferedAmount() { return buffered(); } } };
    return c;
  }
  async function wire(url, code, inbox, onUp, onMsg, onDown) { // returns { put(topic, message), stop, buffered }
    const base = 'ffd8/' + idOf('topic ' + code), key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('fourfold duel key ' + code)), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const str = t => { const b = enc.encode(t); return [b.length >> 8, b.length & 255, ...b]; }, frame = (type, head, body) => { let n = head.length + (body ? body.length : 0); const l = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; l.push(d); } while (n); const out = new Uint8Array(1 + l.length + head.length + (body ? body.length : 0)); out[0] = type; out.set(l, 1); out.set(head, 1 + l.length); if (body) out.set(body, 1 + l.length + head.length); return out; };
    let up = false, dead = false, outQ = Promise.resolve(), inQ = Promise.resolve(), left = new Uint8Array(0), waitingOut = 0; const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    const raw = b => { if (ws.readyState === 1) ws.send(b); }, ping = setInterval(() => raw(new Uint8Array([0xc0, 0])), 25000), down = () => { if (dead) return; dead = true; up = false; clearInterval(ping); ws.close(); onDown?.(); };
    ws.onopen = () => raw(frame(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('ffd' + hex(9))])); ws.onclose = ws.onerror = down;
    const packet = (type, b) => {
      if (type >> 4 === 2) { if (b[1]) down(); else raw(frame(0x82, [0, 1, ...str(base + '/' + inbox), 0])); } else if (type >> 4 === 9) { if (b[2] === 128) down(); else if (!up) { up = true; onUp?.(); } }
      else if (type >> 4 === 3) { const body = b.slice(2 + (b[0] << 8 | b[1]) + (type & 6 ? 2 : 0)); if (body.length < 29 || body.length > 20000) return; inQ = inQ.then(async () => { try { const m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(0, 12) }, key, body.slice(12)))); if (!dead && isObj(m)) onMsg(m); } catch { } }); } // not ours, or damaged: ignored
    };
    ws.onmessage = e => { const a = new Uint8Array(e.data), b = new Uint8Array(left.length + a.length); b.set(left); b.set(a, left.length); let i = 0; while (b.length - i >= 2) { let n = 0, k = 1, m = 1, d; do { d = b[i + k++]; if (d === undefined) break; n += (d & 127) * m; m *= 128; } while (d & 128 && k < 5); if (d === undefined || b.length - i < k + n) break; packet(b[i], b.slice(i + k, i + k + n)); i += k + n; } left = b.slice(i); };
    return { put: (to, m) => { waitingOut++; outQ = outQ.then(async () => { try { const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(m)))), body = new Uint8Array(12 + x.length); body.set(iv); body.set(x, 12); raw(frame(0x30, str(base + '/' + to), body)); } finally { waitingOut--; } }); return outQ; }, stop: () => { outQ.then(() => { if (ws.readyState === 1) raw(new Uint8Array([0xe0, 0])); down(); }); }, buffered: () => ws.bufferedAmount + waitingOut * 500, get up() { return up; } };
  }
  let wires = [], serving = false, relayed = false; // relayed: this computer has needed the relay before, so it does not wait for a direct link again
  const unwire = () => { for (const w of wires) w.then(x => x.stop(), () => { }); wires = []; serving = false; };
  function serve(code, r) { // the hub listens on the relay as soon as one guest cannot get through directly
    if (serving || !crypto.subtle) return; serving = true;
    SERVERS.forEach((url, i) => { const go = () => { if (r !== run || !hub) return; const seats = new Map(); let w; const mineW = wires[i] = wire(url, code, 'h', null, m => {
      if (r !== run || !hub || typeof m.c !== 'string' || !/^[0-9a-f]{16}$/.test(m.c)) return; let c = seats.get(m.c);
      if (m.k === 'o') { if (!c) { if (seats.size > 24) return; c = conn((k, d) => { if (k === 'x') seats.delete(m.c); w.put(m.c, { c: m.c, k, d }); }, () => w.buffered()); c.open = true; seats.set(m.c, c); host(c); } w.put(m.c, { c: m.c, k: 'o' }); }
      else if (!c) return; else if (m.k === 'd') c.emit('data', m.d); else if (m.k === 'x') c.close();
    }, () => { for (const c of [...seats.values()]) c.close(); setTimeout(() => { if (wires[i] === mineW) go(); }, 3000); }); mineW.then(x => { w = x; }, () => { }); }; go(); });
  }
  function dial(code) { // the guest's side: asks on every relay at once, the first one where the hub answers wins
    const me = hex(8), ws = []; let won = null, over = false; const c = conn((k, d) => { won?.put('h', { c: me, k, d }); if (k === 'x') { over = true; clearInterval(ask); for (const w of ws) w.stop(); } }, () => won ? won.buffered() : 0);
    const ask = setInterval(() => { if (!won) for (const w of ws) if (w.up) w.put('h', { c: me, k: 'o' }); }, 600);
    if (crypto.subtle) SERVERS.forEach((url, i) => setTimeout(() => { if (over || won) return; let w; wire(url, code, me, () => w?.put('h', { c: me, k: 'o' }), m => {
      if (over || m.c !== me) return; if (m.k === 'o' && !won) { won = w; clearInterval(ask); for (const x of ws) if (x !== w) x.stop(); c.open = true; c.emit('open'); } else if (won !== w) return; else if (m.k === 'd') c.emit('data', m.d); else if (m.k === 'x') c.close();
    }, () => { if (won === w && won) c.close(); }).then(x => { w = x; if (over || won) x.stop(); else ws.push(x); }, () => { }); }, i * 4500));
    return c;
  }

  function host(c) { // a guest calls the hub
    if (guests.size >= MAX + 8) { c.close(); return; }
    const g = { c, id: '', at: 0, heard: Date.now(), sent: new Map(), dead: false }; guests.add(g);
    c.on('data', d => {
      if (g.dead || !isObj(d)) return; g.heard = Date.now();
      if (!g.id) {
        if (typeof d.hi !== 'string' || d.hi.length !== 32) return; const id = idOf(d.hi); if (id === me) { end(); return; }
        const old = [...guests].find(x => x.id === id); if (!old && seated().length >= MAX - 1) { g.dead = true; send(c, { full: 1 }); setTimeout(end, 1000); return; }
        if (old) { old.dead = true; guests.delete(old); old.c.close(); } g.id = id; if (c.relay) { relayed = true; net.via = 'relay'; } else net.via = 'direct'; net.status = ''; flush(); return;
      }
      if (pong(c, d)) return; if (!isObj(d.p)) return; const size = bytes(d.p); const was = others.get(g.id)?.p.ev, top = e => Array.isArray(e) && e.length ? e[e.length - 1]?.[0] || 0 : 0; if (size <= BIG && learn(g.id, d.n, d.p, size)) { if (guests.size > 1 && top(d.p.ev) > top(was)) hurry = true; tell(); if (hurry) flush(); else kick(); }
    });
    const end = () => { if (!guests.delete(g)) return; g.dead = true; c.close(); if (g.id) leaveAt(g.id, LINGER); if (hub && !seated().length) net.status = waiting(); };
    g.end = end; c.on('close', end); c.on('error', () => { if (!c.open) end(); });
  }
  function call(direct, code) { // a guest's side of the same
    const l = link = { c: direct, hubId: '', at: 0, sent: -1, heard: Date.now(), since: 0 };
    const attach = c => {
    c.on('open', () => { if (l !== link) return; if (l.c !== c) { if (c.relay) return; const slow = l.c; l.c = c; slow.close(); net.ping = undefined; } l.heard = l.since = Date.now(); if (c.relay) relayed = true; net.via = c.relay ? 'relay' : 'direct'; send(c, { hi: secret }); flush(); });
    c.on('data', d => {
      if (l !== link || l.c !== c || !isObj(d)) return; l.heard = Date.now();
      if (pong(c, d)) return; if (d.full) { full = true; unlink(l, soon(1500), `This room is full (${MAX} players). You will join when a place is free.`); return; }
      if (!Array.isArray(d.s) || !Array.isArray(d.r)) return; known = true; full = false; net.status = ''; l.hubId = String(d.r[0]); let news = false;
      for (const s of d.s.slice(0, MAX * 2)) if (Array.isArray(s) && typeof s[0] === 'string' && s[0].length <= 20) news = learn(s[0], s[1], s[2]) || news;
      for (const [id, o] of others) if (d.r.includes(id)) o.gone = 0; else if (!o.gone) { if (Date.now() - l.since > 5000) { others.delete(id); news = true; } else leaveAt(id, 5000); } // just after a change of hub, give the rest time to come back
      if (news) tell();
    });
    const end = () => l.c === c && unlink(l, known ? Math.random() * 400 : soon(800), 'Connection lost. Reconnecting...'); c.on('close', end); c.on('error', () => { if (!c.open) end(); });
    }; attach(direct);
    setTimeout(() => { if (l !== link || l.since) return; if (!full && !known) net.status = 'Found the room. No direct path, connecting through a relay...'; const old = l.c; l.c = dial(code); attach(l.c); setTimeout(() => { if (l.c !== old) old.close(); }, 20000); }, relayed ? 0 : 4000);
    setTimeout(() => { if (l === link && !l.since) unlink(l, soon(known ? 300 : 1500), known ? 'Connection lost. Reconnecting...' : 'Found the room, but neither a direct link nor the relay got through. Trying again. A VPN or a strict network can cause this.'); }, 16000);
  }
  const waiting = () => `Room ${read()} is open. ${web ? 'Waiting for your friends to open the link.' : 'Your friends need the same code and the same version (9).'}${mine.on === 1 ? ' The bot will keep you busy.' : ''}`;
  function start() { // whoever takes the room name first is the hub, the others call
    const r = ++run, code = read(); clearTimeout(retry); cut(); peer?.destroy(); peer = null; if (!on) return; if (!full && !known) net.status = 'Connecting...';
    const opt = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }, ...(window.P2P_TEST || {}) }, mk = id => { const p = id ? new Peer(id, opt) : new Peer(opt); p.on('error', e => { if (r === run && p === peer) fail(e, id); }); p.on('disconnected', () => { if (r === run && !p.destroyed) setTimeout(() => { if (r === run && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); }); return p; };
    const fail = (e, id) => {
      if (link?.c.open || seated().length) return; // the introduction server is not needed once connected
      if (e.type === 'unavailable-id' && id && !hub) { peer.destroy(); peer = mk(); peer.on('open', () => { if (r !== run || link) return; if (!full && !known) net.status = 'Found the room. Connecting...'; call(peer.connect(ID(code), { reliable: false, serialization: 'json' }), code); }); return; }
      const wait = e.type === 'peer-unavailable' || e.type === 'unavailable-id'; again(soon(wait ? known ? 200 : 1500 : 3000), full ? net.status : wait ? 'Connecting...' : 'Cannot reach the matchmaking server. Trying again...');
    };
    peer = mk(ID(code)); peer.on('open', () => { if (r === run) { hub = true; full = false; if (!seated().length) net.status = waiting(); } }); peer.on('connection', c => { if (r !== run) { c.close(); return; } host(c); setTimeout(() => { if (!c.open && r === run && hub) serve(code, r); }, 1000); });
  }
  setInterval(() => flush(), 33);
  let lastCheck = Date.now();
  setInterval(() => {
    const now = Date.now(), gap = now - lastCheck; lastCheck = now; if (gap > 3000) { for (const g of guests) g.heard = now; if (link) link.heard = now; return; } // this computer was asleep, not they
    for (const g of [...guests]) if (now - g.heard > (g.id ? QUIET : 25000)) g.end();
    if (link?.since && now - link.heard > QUIET) unlink(link, Math.random() * 400, 'Connection lost. Reconnecting...');
    let news = false; for (const [id, o] of others) if (o.gone && now > o.gone) { others.delete(id); news = true; } if (news) tell();
  }, 500);
  const room = {
    hint: invited ? `You are invited to room ${read()}. Press Join the duel, or Enter the dungeon to go down with your friends.` : web ? 'Copy the invite link, send it to your friend, then press Duel online.' : 'Version 9. Everyone needs this version of the file. Enter the same room code, then all press Duel online.', peers: list, onPeers: f => { cbs.push(f); setTimeout(tell, 0); },
    presence: async p => {
      const next = { ...mine, ...p }; for (const k in next) if (next[k] === null) delete next[k];
      const size = bytes(next); if (size > BIG) throw new Error(`presence is too big: ${size} bytes, the limit is ${BIG}`); const last = q => q.ev?.length ? q.ev[q.ev.length - 1][0] : 0; if (last(next) > last(mine)) hurry = true; mine = next; mySize = size; seq++; // a spell does not wait for its turn
      const want = here(mine); if (want && !on) { on = true; known = full = false; field.value = read(); start(); }
      else if (!want && on) { flush(true); on = false; clearTimeout(retry); net.status = ''; const q = peer, r = ++run; setTimeout(() => { q?.destroy(); if (r === run) { cut(); peer = null; others.clear(); tell(); } }, 250); }
      else if (hurry) flush(); else kick();
    }
  };
  addEventListener('pagehide', () => { if (on) { room.presence({ on: null, dg: null }); peer?.destroy(); } }); // closing or reloading frees my place, or the room name, at once
  window.claude = { use: async n => n === 'room' ? room : null };
}
