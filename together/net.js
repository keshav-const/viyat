// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Rooms for playing together, with no server of our own and nothing stored: browsers talk to each other directly
// (WebRTC, through PeerJS; its free public broker only introduces them). A room is a code of 8 letters and digits.
// - The host holds the room's "door" (a broker id made from the code): a newcomer knocks there, the host lets them in
//   (or not: locked, full, removed, over), tells everyone, and the newcomer then connects to every member directly.
//   With six at most, everyone talks to everyone (a mesh), so nothing is relayed and losing one player loses only them.
// - The room's state (who is in, their numbers and colours, when it ends, locked or not) is kept by the host and
//   copied to everyone, so if the host leaves, the longest-joined member (a fair draw if two joined together) takes
//   over, opens the door again, and the room carries on to the same end.
// - The room ends at its time (the host can extend it once), or when the last player leaves. Then the code is dead.
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I to misread
export const MAX = 6;
export const CODE_LEN = 8;
const DOOR = (code) => `viyat-room-${code.toLowerCase()}`;
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHA[b % ALPHA.length]).join('');
export const newCode = () => rand(CODE_LEN);
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
// a deterministic draw: every member works out the same new host when two joined at the same moment
const draw = (pid, code) => { let h = 2166136261; for (const c of pid + code) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

let PeerLib = null;
async function loadPeer() {
  if (PeerLib) return PeerLib;
  const m = await import('https://esm.sh/peerjs@1.5.4?bundle');
  return (PeerLib = m.Peer || (m.default && m.default.Peer) || m.default);
}

// on(type, fn): 'state' (room), 'msg' (pid, data), 'joined' (pid), 'left' (pid, why), 'end' (why), 'host' (am I host)
export function createNet() {
  const ev = {}; const emit = (k, ...a) => (ev[k] || []).forEach((f) => f(...a));
  let peer = null, door = null, me = null, room = null, conns = new Map(), timer = 0, ending = false, doorRetry = 0;
  const pending = new Map(); // connections from players the state does not list yet (the host's word may be on its way)

  const isHost = () => !!room && room.host === me;
  const member = (pid) => room && room.members.find((m) => m.pid === pid);
  function send(c, data) { try { if (c && c.open) c.send(data); } catch {} }
  function broadcast(data) { for (const c of conns.values()) send(c, data); }
  function shareState() { if (!isHost()) return; room.sent = Date.now(); broadcast({ t: 'state', room }); emit('state', room); }

  // ---- the broker ----
  async function open() {
    const Peer = await loadPeer();
    return new Promise((res, rej) => {
      const p = new Peer(undefined, { debug: 0 });
      const to = setTimeout(() => rej(new Error('The matchmaker did not answer')), 15000);
      p.on('open', (id) => { clearTimeout(to); res(p); });
      p.on('error', (e) => { clearTimeout(to); rej(e); });
    });
  }
  function wire(c) {
    c.on('data', (d) => onData(c, d));
    c.on('close', () => dropped(c.peer));
    c.on('error', () => dropped(c.peer));
  }
  function connectTo(pid) {
    if (pid === me || conns.has(pid)) return;
    const c = peer.connect(pid, { reliable: true, metadata: { code: room.code } });
    c.on('open', () => { conns.set(pid, c); wire(c); emit('joined', pid); });
  }

  // ---- the door (host only) ----
  async function openDoor() {
    if (!isHost() || door) return;
    const Peer = await loadPeer();
    if (!isHost() || door) return; // (the room may have ended while the library loaded)
    const d = new Peer(DOOR(room.code), { debug: 0 });
    d.on('open', () => { door = d; doorRetry = 0; });
    d.on('error', (e) => { // the id is still held by the host who left: try again for a while
      try { d.destroy(); } catch {}
      if (String(e.type) === 'unavailable-id' && isHost() && doorRetry++ < 30) setTimeout(openDoor, 4000);
    });
    d.on('connection', (c) => {
      c.on('data', (d2) => {
        if (!d2 || d2.t !== 'knock') return;
        const why = !room ? 'over' : room.banned.includes(d2.pid) ? 'removed' : room.locked ? 'locked' : room.members.length >= MAX ? 'full' : Date.now() >= room.expires ? 'over' : null;
        if (why) { send(c, { t: 'no', why }); setTimeout(() => c.close(), 500); return; }
        const used = new Set(room.members.map((m) => m.num)); let num = 1; while (used.has(num)) num++;
        const taken = new Set(room.members.map((m) => m.color));
        const color = !taken.has(d2.color) ? d2.color : (d2.palette || []).find((x) => !taken.has(x)) || d2.color;
        room.members.push({ pid: d2.pid, name: uniqueName(d2.name), color, num, joined: Date.now(), meta: d2.meta || {} });
        shareState();
        send(c, { t: 'yes', room }); setTimeout(() => c.close(), 1500);
      });
    });
  }
  function closeDoor() { if (door) { try { door.destroy(); } catch {} door = null; } }
  function uniqueName(n) { const names = new Set(room.members.map((m) => m.name)); let s = n, k = 2; while (names.has(s)) s = `${n} ${k++}`; return s; }

  // ---- messages ----
  function onData(c, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'state') { // only the host's word counts
      if (!room || c.peer !== room.host) return;
      const was = room.members.map((m) => m.pid);
      room = d.room; emit('state', room);
      if (!member(me)) { finish('removed'); return; }
      for (const m of room.members) if (!was.includes(m.pid) && pending.has(m.pid)) { const p = pending.get(m.pid); pending.delete(m.pid); conns.set(m.pid, p); wire(p); emit('joined', m.pid); }
      return;
    }
    if (d.t === 'kick') { if (room && c.peer === room.host) finish('removed'); return; }
    if (d.t === 'end') { if (room && c.peer === room.host) finish(d.why || 'over'); return; }
    if (d.t === 'bye') { dropped(c.peer, true); return; }
    emit('msg', c.peer, d);
  }
  function dropped(pid, said) {
    if (ending) return; // closing everything on the way out is not anyone leaving
    const c = conns.get(pid); if (!c) return; conns.delete(pid); try { c.close(); } catch {}
    if (!room) return;
    const was = member(pid), wasHost = room.host === pid;
    emit('left', pid, said ? 'left' : 'lost');
    if (wasHost) { // the host has gone: everyone works out the same successor
      room.members = room.members.filter((m) => m.pid !== pid);
      if (!room.members.length) return;
      const first = Math.min(...room.members.map((m) => m.joined));
      const ties = room.members.filter((m) => m.joined - first < 1500).sort((a, b) => draw(a.pid, room.code) - draw(b.pid, room.code));
      room.host = ties[0].pid; emit('host', isHost(), was);
      if (isHost()) { shareState(); openDoor(); } else emit('state', room);
    } else if (isHost() && was) { room.members = room.members.filter((m) => m.pid !== pid); shareState(); }
  }
  function finish(why) {
    if (ending) return; ending = true;
    clearInterval(timer); closeDoor();
    for (const c of conns.values()) { try { c.close(); } catch {} } conns.clear(); pending.clear();
    try { peer && peer.destroy(); } catch {}
    peer = null; room = null; me = null; ending = false;
    emit('end', why);
  }
  // the host's clock: the room ends on time, with or without anyone watching
  function tick() { if (room && isHost() && Date.now() >= room.expires) { broadcast({ t: 'end', why: 'over' }); setTimeout(() => finish('over'), 300); } }

  async function start(code) {
    peer = await open(); me = peer.id;
    peer.on('connection', (c) => {
      if (!room || !c.metadata || c.metadata.code !== room.code) { c.close(); return; }
      c.on('open', () => { if (member(c.peer)) { conns.set(c.peer, c); wire(c); emit('joined', c.peer); } else pending.set(c.peer, c); setTimeout(() => { if (pending.get(c.peer) === c) { pending.delete(c.peer); c.close(); } }, 8000); });
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
    timer = setInterval(tick, 1000);
  }

  return {
    on(k, f) { (ev[k] || (ev[k] = [])).push(f); },
    get me() { return me; }, get room() { return room; }, get host() { return isHost(); }, member,
    // host a new room: lifetime in hours (up to 4)
    async create({ name, color, hours, meta }) {
      const code = newCode(); await start(code);
      const now = Date.now();
      room = { code, created: now, expires: now + Math.min(4, hours) * 3600e3, extended: false, locked: false, host: me, banned: [],
        members: [{ pid: me, name, color, num: 1, joined: now, meta: meta || {} }] };
      await openDoor(); shareState(); return room;
    },
    // knock on a room's door; resolves with the room or rejects with why not
    async join(code, { name, color, palette, meta }) {
      code = cleanCode(code); if (code.length !== CODE_LEN) throw new Error('A room code is 8 letters and digits');
      await start(code);
      const r = await new Promise((res, rej) => {
        const c = peer.connect(DOOR(code), { reliable: true });
        const to = setTimeout(() => rej(new Error('No room answered with that code (it may have ended)')), 12000);
        c.on('open', () => send(c, { t: 'knock', pid: me, name, color, palette, meta }));
        c.on('data', (d) => { clearTimeout(to); if (d.t === 'yes') res(d.room); else rej(new Error({ locked: 'The room is locked to new players', full: 'The room is full (6 players)', removed: 'The host removed you from this room', over: 'That room has ended' }[d.why] || 'The room said no')); });
        peer.once('error', (e) => { if (String(e.type) === 'peer-unavailable') { clearTimeout(to); rej(new Error('No room answered with that code (it may have ended)')); } });
      }).catch((e) => { finish('failed'); throw e; });
      room = r; emit('state', room);
      for (const m of room.members) connectTo(m.pid);
      return room;
    },
    leave() { if (!room) return; broadcast({ t: 'bye' }); setTimeout(() => finish('left'), 200); },
    send(pid, data) { send(conns.get(pid), data); },
    broadcast,
    // host only
    lock(v) { if (!isHost()) return; room.locked = !!v; shareState(); },
    extend(hours) { if (!isHost() || room.extended) return false; room.expires += Math.max(1, Math.min(3, hours)) * 3600e3; room.extended = true; shareState(); return true; },
    remove(pid) { if (!isHost() || pid === me) return; send(conns.get(pid), { t: 'kick' }); room.banned.push(pid); room.members = room.members.filter((m) => m.pid !== pid); shareState(); setTimeout(() => dropped(pid), 400); },
    // my own details changed (name tag meta: title, badges, tasks): the host keeps them in the room's state
    meta(m) { if (!room) return; const me_ = member(me); if (me_) me_.meta = m; if (isHost()) shareState(); else { const h = conns.get(room.host); send(h, { t: 'meta', meta: m }); } },
    hostMeta(pid, m) { if (!isHost()) return; const x = member(pid); if (x) { x.meta = m; shareState(); } },
    shareState,
  };
}
