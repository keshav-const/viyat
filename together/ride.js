// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Riding together: walk up to a friend's vehicle while they are in the driving seat and press E for a seat. The rover
// has two (the driver's and one beside it), the Crew Crawler six. The driver's game hands out the seats (first come,
// front to back) and lists who sits where in what it sends; a passenger is carried with the vehicle as their screen
// draws it, so everyone sees the same people in the same seats. E again steps down. If the driver gets out, the
// passengers step down beside it.
const SEATS = { rover: 2, crawler: 6 };
const RANGE = { rover: 4.6, crawler: 6.8 }; // how near the vehicle's centre you must be to climb in
const NAMEV = { rover: 'rover', crawler: 'Crew Crawler' };

export function createRide({ net, av, opts, toast }) {
  let seats = [];     // as the driver: seats[i] = pid in seat i (0 is me)
  let riding = null;  // as a passenger: { pid, n, at, vk }
  let pending = null; // asked for a seat: { pid, at }

  const mineNow = () => opts.local();
  function decorate(s) { // add the seats to what I send
    if (s.ph === 'drive' && s.rv) { const v = opts.vehicle(); s.rv.vk = v.kind; const cap = SEATS[v.kind] || 2; s.rv.ps = Array.from({ length: cap }, (_, i) => (i === 0 ? net.me : seats[i] || 0)); }
    else if (seats.length) seats = [];
    if (riding) s.rd = [riding.pid, riding.n];
    return s;
  }
  // E on foot near a friend's vehicle: ask for a seat. ownD: how far my own parked vehicle is (it wins if nearer)
  function tryBoard(ownD = Infinity) {
    const R = net.room, mine = mineNow(); if (!R || !mine || mine.ph !== 'walk' || riding) return false;
    let best = null;
    for (const m of R.members) {
      if (m.pid === net.me) continue; const s = av.latest(m.pid); if (!s || s.ph !== 'drive' || s.w !== mine.w || !s.p || !s.rv) continue;
      const vk = s.rv.vk || 'rover', d = Math.hypot(s.p[0] - mine.p[0], s.p[2] - mine.p[2]);
      if (d < RANGE[vk] && d < ownD && (!best || d < best.d)) best = { m, d, vk };
    }
    if (!best) return false;
    if (pending && performance.now() - pending.at < 3000) return true;
    pending = { pid: best.m.pid, at: performance.now() }; net.send(best.m.pid, { t: 'seat?' });
    toast(`Climbing into ${best.m.name}'s ${NAMEV[best.vk]}…`, { ms: 1600 }); return true;
  }
  function getOff(why) {
    if (!riding) return false; const r = riding; riding = null;
    net.send(r.pid, { t: 'seat-off' });
    const T = opts.seatOf(r.pid, r.n), side = T && T.side; opts.unride(side);
    if (why) toast(why, { ms: 2800 }); return true;
  }
  function msg(pid, d) {
    const m = net.member(pid);
    if (d.t === 'seat?') {
      const mine = mineNow(), v = opts.vehicle();
      if (!mine || mine.ph !== 'drive') { net.send(pid, { t: 'seat', n: -1, why: 'out' }); return true; }
      if (Math.abs(opts.speed()) > 3) { net.send(pid, { t: 'seat', n: -1, why: 'moving' }); return true; }
      const cap = SEATS[v.kind] || 2; let n = seats.indexOf(pid);
      if (n < 1) { n = -1; for (let i = 1; i < cap; i++) if (!seats[i]) { n = i; break; } }
      if (n < 0) { net.send(pid, { t: 'seat', n: -1, why: 'full' }); return true; }
      seats[n] = pid; net.send(pid, { t: 'seat', n, vk: v.kind });
      if (m) toast(`${m.name} climbed in · seat ${n + 1} of ${cap}`, { ms: 2400 }); return true;
    }
    if (d.t === 'seat') {
      if (!pending || pending.pid !== pid) return true; pending = null;
      if (d.n < 0) { toast({ full: `No seat free in ${m ? m.name : 'their'}'s vehicle`, moving: `${m ? m.name : 'They'} must stop first`, out: `${m ? m.name : 'They'} got out` }[d.why] || 'No seat', { ms: 2600 }); return true; }
      const mine = mineNow(); if (!mine || mine.ph !== 'walk') { net.send(pid, { t: 'seat-off' }); return true; }
      const s = av.latest(pid); riding = { pid, n: d.n, at: performance.now(), vk: d.vk };
      opts.ride(s && s.rv ? s.rv.y : 0);
      toast(`Riding with ${m ? m.name : 'a friend'} · seat ${d.n + 1} · E to get out`, { ms: 3200 }); return true;
    }
    if (d.t === 'seat-off') { const i = seats.indexOf(pid); if (i > 0) { seats[i] = 0; if (m) toast(`${m.name} got out`, { ms: 2000 }); } return true; }
    return false;
  }
  function frame(dt) {
    // as the driver: drop seats whose sitter has gone (left the room, or no longer riding with me after a moment)
    for (let i = 1; i < seats.length; i++) { const pid = seats[i]; if (!pid) continue; const s = av.latest(pid);
      if (!net.member(pid) || (s && s.ph !== 'ride' && s.ph !== 'walk')) seats[i] = 0; }
    if (!riding) return;
    const m = net.member(riding.pid), q = av.now(riding.pid), mine = mineNow(), name = m ? m.name : 'The driver';
    if (!m) { getOff(`${name} left the room · you stepped down`); return; }
    if (q && q.s && (q.s.ph !== 'drive' || (mine && q.s.w !== mine.w))) { getOff(`${name} got out · you stepped down`); return; }
    if (q && q.s && q.s.rv && q.s.rv.ps && q.s.rv.ps[riding.n] !== net.me && performance.now() - riding.at > 2500) { getOff('Your seat was taken back · you stepped down'); return; }
    const T = opts.seatOf(riding.pid, riding.n); if (T) opts.rideFrame(T.pos, T.quat, dt);
  }
  function clear() { if (riding) getOff(); seats = []; pending = null; }
  return { decorate, tryBoard, getOff, msg, frame, clear, get riding() { return riding; }, get seats() { return seats; } };
}
export { SEATS as SEAT_COUNT };
