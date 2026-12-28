'use strict';
/* Stand-alone online play: gives the game the same "room" it has on claude.ai, but over a direct
   browser-to-browser link (WebRTC). The public PeerJS server only introduces the two players. */
{
  const field = document.getElementById('code'), ID = c => 'fourfold-duel-v5-' + c, LET = 'ABCDEFGHJKMNPRSTUVWXYZ', me = Math.random().toString(36).slice(2, 12);
  const read = () => field.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  field.value = (location.hash.slice(1) || Array.from({ length: 5 }, () => LET[Math.random() * LET.length | 0]).join('')).toUpperCase(); field.value = read();
  const web = location.protocol.startsWith('http'), invited = web && location.hash.length > 1, inviteUrl = () => location.origin + location.pathname + '#' + read(), btn = document.getElementById('invite');
  if (btn && web) { btn.hidden = false; btn.onclick = async () => { const u = inviteUrl(); history.replaceState(null, '', u); try { await navigator.clipboard.writeText(u); btn.textContent = 'Link copied'; } catch { btn.textContent = u; btn.style.userSelect = 'text'; } setTimeout(() => btn.textContent = 'Copy invite link', 4000); }; }
  if (invited) document.getElementById('online').textContent = 'Join the duel';
  let mine = {}, theirs = null, peer = null, conn = null, on = false, seq = 0, seen = 0, heard = 0, dirty = false, retry = 0, run = 0; const cbs = [];
  const net = window.p2p = { status: '' }, list = () => [{ peer: me, sameTab: true, isMe: true, kind: 'viewer', presence: mine }, ...(theirs ? [theirs] : [])], tell = () => cbs.forEach(f => f({ peers: list() }));
  const again = (ms, why) => { net.status = why; clearTimeout(retry); if (on) retry = setTimeout(start, ms + Math.random() * 1200); };
  function drop() { conn = null; if (theirs) { theirs = null; tell(); } }
  function attach(c, guest) {
    conn = c; seen = 0; let up = false; heard = Date.now();
    c.on('open', () => { up = true; heard = Date.now(); net.status = ''; post(); });
    c.on('data', d => { if (c !== conn || !d || typeof d !== 'object' || !(d.n > seen) || typeof d.p !== 'object' || !d.p) return; seen = d.n; heard = Date.now(); theirs = { peer: String(d.id).slice(0, 20), sameTab: false, isMe: false, kind: 'viewer', presence: d.p }; tell(); });
    const end = () => { if (c !== conn) return; drop(); if (guest) again(800, 'Connection lost. Reconnecting...'); else net.status = waiting(); };
    c.on('close', end); c.on('error', end);
    setTimeout(() => { if (c === conn && !up) { c.close(); drop(); again(2500, 'Found your friend, but the direct connection failed. Trying again. If this repeats, one of you should try another network, such as a phone hotspot.'); } }, 15000);
  }
  const waiting = () => `Room ${read()} is open. ${web ? 'Waiting for your friend to open the link.' : 'Your friend needs the same code and the same version (5).'} The bot will keep you busy.`;
  function start() { // whoever takes the room name first waits in it, the other one calls
    const r = ++run, code = read(); peer?.destroy(); drop(); if (!on) return; net.status = 'Connecting...';
    const opt = { debug: 0, ...(window.P2P_TEST || {}) }, mk = id => { const p = id ? new Peer(id, opt) : new Peer(opt); p.on('error', e => { if (r === run) fail(e, id); }); p.on('disconnected', () => { if (r === run && !p.destroyed) setTimeout(() => { if (r === run && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); }); return p; };
    const fail = (e, id) => {
      if (e.type === 'unavailable-id' && id) { peer = mk(); peer.on('open', () => { if (r === run) { net.status = 'Found the room. Connecting to your friend...'; attach(peer.connect(ID(code), { reliable: false, serialization: 'json' }), true); } }); return; }
      if (conn?.open) return; // the introduction server is not needed once connected
      again(e.type === 'peer-unavailable' ? 1500 : 3000, e.type === 'peer-unavailable' ? 'Connecting...' : 'Cannot reach the matchmaking server. Trying again...');
    };
    peer = mk(ID(code)); peer.on('open', () => { if (r === run && !conn) net.status = waiting(); }); peer.on('connection', c => { if (r !== run || conn?.open) { c.on('open', () => c.close()); return; } attach(c, false); });
  }
  const post = () => { dirty = false; if (conn?.open) try { conn.send({ n: ++seq, id: me, p: mine }); } catch { } };
  setInterval(() => { if (conn?.open && theirs && Date.now() - heard > 6000) conn.close(); }, 1000);
  const room = {
    hint: invited ? `You are invited to room ${read()}. Pick a fighter and press Join the duel.` : web ? 'Copy the invite link, send it to your friend, then press Play online.' : 'Version 5. Both need this version of the file. Enter the same room code, then both press Play online.', peers: list, onPeers: f => { cbs.push(f); setTimeout(tell, 0); },
    presence: async p => {
      mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k];
      const want = mine.on === 1; if (want && !on) { on = true; field.value = read(); start(); } else if (!want && on) { post(); on = false; clearTimeout(retry); net.status = ''; const q = peer; run++; setTimeout(() => { q?.destroy(); if (!on) drop(); }, 250); }
      if (!dirty) { dirty = true; setTimeout(post, 30); }
    }
  };
  window.claude = { use: async n => n === 'room' ? room : null };
}
