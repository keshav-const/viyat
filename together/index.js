// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Together: rooms of up to six friends exploring at once (K opens it). Everyone is drawn in their own suit colour
// with a name plate; a radar shows who is near and which way they are heading, a list shows everyone else's world;
// a player's card has their title and badges and a Go to button that brings you to them. In a room the planets
// keep the host's clock, a world's weather follows the host (or whoever has been in the room longest on that
// world), and you land where your friends' sky is, so day and night match.
import { createNet, MAX, cleanCode, CODE_LEN } from './net.js';
import { createAvatars } from './avatars.js';
import { createWheel, BY_ID } from './wheel.js';
import { createVoice } from './voice.js';
import { createFriendSound } from './sound.js';
import { createRide } from './ride.js';
import { createDuel, DUELS } from './duel.js';

export const PALETTE = [['#e0a030', 'Saffron'], ['#2a9d8f', 'Teal'], ['#c8372a', 'Crimson'], ['#7d8a2e', 'Olive'], ['#3f6fd0', 'Cobalt'], ['#ecebe6', 'White'], ['#c9a46a', 'Sand'], ['#55585e', 'Graphite']];
const LIFE = [[0.5, '30 min'], [1, '1 h'], [2, '2 h'], [3, '3 h'], [4, '4 h']];
const WN = { technova: 'Technova', ekatva: 'Ekatva', arena: 'The Arena', cosmos: 'Cosmos', space: 'in space', station: 'at the station' };
const load = () => { try { return JSON.parse(localStorage.getItem('viyat-together')) || {}; } catch { return {}; } };
const save = (v) => { try { localStorage.setItem('viyat-together', JSON.stringify(v)); } catch {} };
const fmtCode = (c) => c.slice(0, 4) + '-' + c.slice(4);
const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const left = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BAD = /\b(fuck|shit|cunt|bitch|nigg|fag|rape|porn|dick|cock|pussy|slut|whore)/i;
export const cleanName = (s) => { const n = String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); return n.length >= 2 && !BAD.test(n) ? n : null; };

// opts: toast, local() → my state, meta() → {title, stripe, badges, tasks}, catchUp(sec), clock() → s, goTo(state),
//       weather: { kind(), set(k) }, gesture(kind), beacons() → {w, list}, photo(), audio() → {ctx, master}, air() → 0..1,
//       vehicle() → {kind}, speed(), localSeat(n) → {pos, quat, side}, ride(yaw), rideFrame(pos, quat, dt), unride(side),
//       duelHere() → a game kind or null, gamesBusy(), duelStart(kind)
export function createTogether(opts) {
  const net = createNet(), av = createAvatars(), voice = createVoice(() => (opts.audio() || {}).ctx), fsound = createFriendSound();
  let follow = null, beaconKey = '', beaconT = 0, gpT = null;
  // a seat, mine or a friend's vehicle's, as drawn on this screen
  const seatOf = (pid, n) => (pid === net.me ? opts.localSeat(n) : av.seatWorld(pid, n));
  const ride = createRide({ net, av, opts: Object.assign(Object.create(opts), { seatOf }), toast: opts.toast });
  const duel = createDuel({ net, av, opts, voice, toast: opts.toast });
  // the wheel: a gesture for you, and a phrase said on every friend's screen
  const wheel = createWheel((it) => {
    opts.gesture(it.gesture);
    if (it.say && net.room) { net.broadcast({ t: 'say', id: it.id }); const me = net.member(net.me); voice.alert({ color: me && me.color, num: me && me.num, name: 'You', text: it.say, ms: 2400 }); }
    else if (it.say) opts.toast(`${it.say} · in a room, friends hear this (K)`, { ms: 2200 });
  });
  const pref = Object.assign({ name: '', color: PALETTE[0][0] }, load());
  let sendT = 0, metaT = 0, wxT = 0, warned = {}, lastRoomKey = '';

  // ---------- the panel ----------
  const el = document.createElement('aside'); el.id = 'tg'; el.hidden = true; el.setAttribute('aria-label', 'Together'); document.body.append(el);
  const card = document.createElement('aside'); card.id = 'tg-card'; card.hidden = true; document.body.append(card);
  const hud = document.createElement('div'); hud.id = 'tg-hud'; hud.hidden = true;
  hud.innerHTML = '<canvas width="320" height="320" aria-label="Radar of players near you"></canvas><ul></ul>'; document.body.append(hud);
  const radar = hud.querySelector('canvas'), rc = radar.getContext('2d'), list = hud.querySelector('ul');
  let busy = false, err = '';

  function draw() {
    const R = net.room; el.textContent = '';
    const head = document.createElement('div'); head.className = 'tg-head';
    head.innerHTML = `<span class="mono dim small">Together<span class="kb-only"> · K</span></span>`;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'tg-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.onclick = () => toggle(false); head.append(x); el.append(head);
    if (!R) {
      const f = document.createElement('div'); f.className = 'tg-form';
      f.innerHTML = `<label class="mono small dim">Your name<input class="tg-name" maxlength="16" placeholder="2 to 16 letters" value="${esc(pref.name)}"></label>
        <span class="mono small dim">Suit colour</span><div class="tg-sw" role="radiogroup" aria-label="Suit colour"></div>
        <h4 class="mono small">Host a room</h4><div class="tg-life" role="radiogroup" aria-label="How long the room lasts"></div>
        <button type="button" class="tg-go tg-host">Host a room</button>
        <h4 class="mono small">Join a room</h4><div class="tg-join"><input class="tg-code mono" maxlength="9" placeholder="XXXX-XXXX" autocomplete="off" spellcheck="false"><button type="button" class="tg-go tg-j">Join</button></div>
        <p class="tg-err mono small"></p>
        <p class="mono dim small">Up to ${MAX} players. Browsers connect directly to each other (PeerJS's free matchmaker only introduces them); nothing is stored, and the room ends at its time.</p>`;
      el.append(f);
      const sw = f.querySelector('.tg-sw');
      for (const [c, n] of PALETTE) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', n); b.title = n; b.style.background = c; b.setAttribute('aria-checked', String(c === pref.color)); b.onclick = () => { pref.color = c; save(pref); draw(); }; sw.append(b); }
      const life = f.querySelector('.tg-life'); pref.hours = pref.hours || 2;
      for (const [h, n] of LIFE) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.className = 'mono small'; b.textContent = n; b.setAttribute('aria-checked', String(h === pref.hours)); b.onclick = () => { pref.hours = h; save(pref); draw(); }; life.append(b); }
      const nameIn = f.querySelector('.tg-name'), codeIn = f.querySelector('.tg-code');
      nameIn.oninput = () => { pref.name = nameIn.value; save(pref); };
      codeIn.value = pref.pendingCode ? fmtCode(pref.pendingCode) : '';
      codeIn.oninput = () => { const c = cleanCode(codeIn.value); codeIn.value = c.length > 4 ? fmtCode(c) : c; };
      for (const i of [nameIn, codeIn]) i.addEventListener('keydown', (e) => e.stopPropagation()); // typing is not flying
      f.querySelector('.tg-err').textContent = err;
      const ready = () => { const n = cleanName(nameIn.value); if (!n) { err = 'Pick a name of 2 to 16 letters'; draw(); return null; } pref.name = n; save(pref); return n; };
      f.querySelector('.tg-host').onclick = async () => { const n = ready(); if (!n || busy) return; await go(() => net.create({ name: n, color: pref.color, hours: pref.hours, meta: opts.meta() })); };
      f.querySelector('.tg-j').onclick = async () => { const n = ready(); if (!n || busy) return; const c = cleanCode(codeIn.value); if (c.length !== CODE_LEN) { err = 'A room code is 8 letters and digits'; draw(); return; }
        await go(() => net.join(c, { name: n, color: pref.color, palette: PALETTE.map((p) => p[0]), meta: opts.meta() })); };
      if (busy) for (const b of f.querySelectorAll('.tg-go')) { b.disabled = true; b.textContent = 'Connecting…'; }
      return;
    }
    const me = net.member(net.me), host = net.host;
    const top = document.createElement('div'); top.className = 'tg-room';
    top.innerHTML = `<span class="mono small dim">Room code</span><b class="mono tg-bigcode">${fmtCode(R.code)}</b>
      <div class="tg-row"><button type="button" class="tg-copy mono small">Copy link</button><button type="button" class="tg-copyc mono small">Copy code</button></div>
      <span class="mono small tg-time"></span>`;
    el.append(top);
    top.querySelector('.tg-copy').onclick = () => copy(`${location.origin}${location.pathname}?room=${R.code}`, 'Link copied');
    top.querySelector('.tg-copyc').onclick = () => copy(fmtCode(R.code), 'Code copied');
    if (host) {
      const h = document.createElement('div'); h.className = 'tg-hostc';
      h.innerHTML = `<h4 class="mono small">You are the host</h4><div class="tg-row"><button type="button" class="tg-lock mono small" aria-pressed="${R.locked}">${R.locked ? 'Locked · unlock' : 'Lock to new players'}</button></div>
        <div class="tg-row tg-ext">${R.extended ? '<span class="mono small dim">Extended once already</span>' : '<span class="mono small dim">Extend once:</span>' + [1, 2, 3].map((n) => `<button type="button" class="mono small" data-h="${n}">+${n} h</button>`).join('')}</div>`;
      el.append(h);
      h.querySelector('.tg-lock').onclick = () => net.lock(!R.locked);
      for (const b of h.querySelectorAll('[data-h]')) b.onclick = () => { if (net.extend(+b.dataset.h)) opts.toast(`Room extended by ${b.dataset.h} h · it now ends at ${hhmm(net.room.expires)}`, { ms: 3500 }); };
    }
    const hl = document.createElement('h4'); hl.className = 'mono small'; hl.textContent = `Players · ${R.members.length}/${MAX}${R.locked ? ' · locked' : ''}`; el.append(hl);
    const ul = document.createElement('ul'); ul.className = 'tg-list';
    for (const m of [...R.members].sort((a, b) => a.num - b.num)) {
      const li = document.createElement('li'); li.style.setProperty('--c', m.color);
      li.innerHTML = `<i class="mono">${m.num}</i><b></b><span class="mono small dim"></span>`;
      li.querySelector('b').textContent = m.name + (m.pid === R.host ? ' · host' : '') + (m.pid === net.me ? ' · you' : '');
      li.querySelector('span').textContent = whereOf(m);
      if (m.pid !== net.me) { li.tabIndex = 0; li.onclick = () => showCard(m.pid); li.onkeydown = (e) => { if (e.key === 'Enter') showCard(m.pid); }; }
      if (host && m.pid !== net.me) { const r = document.createElement('button'); r.type = 'button'; r.className = 'mono small'; r.textContent = 'Remove'; r.onclick = (e) => { e.stopPropagation(); if (confirm(`Remove ${m.name} from the room?`)) net.remove(m.pid); }; li.append(r); }
      ul.append(li);
    }
    el.append(ul);
    const row = document.createElement('div'); row.className = 'tg-row tg-acts';
    const gp = document.createElement('button'); gp.type = 'button'; gp.className = 'mono small'; gp.textContent = 'Call a group photo'; gp.disabled = R.members.length < 2 || !!gpT; gp.onclick = () => { callPhoto(); toggle(false); };
    const lv = document.createElement('button'); lv.type = 'button'; lv.className = 'tg-leave mono small'; lv.textContent = 'Leave room'; lv.onclick = () => net.leave();
    row.append(gp, lv); el.append(row);
    const tip = document.createElement('p'); tip.className = 'mono dim small'; tip.innerHTML = '<span class="kb-only">Hold Z for gestures and phrases (a tap still waves).</span><span class="tc-only">Emotes in the menu: gestures and phrases.</span> Click a player for their card: Go to, Follow.'; el.append(tip);
    void me; timeLine();
  }
  function timeLine() { const t = el.querySelector('.tg-time'); if (t && net.room) t.textContent = `Ends at ${hhmm(net.room.expires)} · ${left(net.room.expires - Date.now())} left`; }
  async function go(fn) {
    busy = true; err = ''; draw();
    try { await fn(); pref.pendingCode = null; save(pref); opts.toast(`In room ${fmtCode(net.room.code)} · ${net.host ? 'share the code or the link with friends' : 'say hello'}`, { keep: true, ms: 4200 }); }
    catch (e) { err = (e && e.message) || 'Could not connect'; if (/Could not connect to peer|Lost connection/i.test(err)) err = 'Could not reach the room'; }
    busy = false; draw();
  }
  function copy(s, said) { (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => opts.toast(said, { ms: 1800 }), () => prompt('Copy this:', s)); }
  function toggle(on = el.hidden) { el.hidden = !on; if (on) draw(); else card.hidden = true; }

  // where a member is, for the lists
  function whereOf(m) {
    if (m.pid === net.me) { const l = opts.local(); return l ? (WN[l.w] || l.w) + (l.at ? ' · ' + l.at : '') : ''; }
    const s = av.latest(m.pid); if (!s) return 'joining…';
    const mine = opts.local(), same = mine && s.w === mine.w && s.p && mine.p;
    const d = same ? Math.hypot(s.p[0] - mine.p[0], s.p[1] - mine.p[1], s.p[2] - mine.p[2]) : null;
    return (same ? av.fmt(d) : WN[s.w] || s.w) + (s.at ? ' · ' + s.at : s.ph === 'drive' ? ' · driving' : '');
  }

  // ---------- the card ----------
  let cardPid = null;
  function showCard(pid) {
    const m = net.member(pid); if (!m) { card.hidden = true; return; }
    cardPid = pid; const meta = m.meta || {};
    card.innerHTML = `<div class="tg-head"><i class="mono tg-num" style="--c:${m.color}">${m.num}</i><b class="serif"></b><button type="button" class="tg-x" aria-label="Close">×</button></div>
      <dl class="mono small"><dt>Title</dt><dd class="tg-title"></dd><dt>Where</dt><dd class="tg-where"></dd><dt>Badges</dt><dd>${+meta.badges || 0} / ${+meta.badgesOf || 19}</dd><dt>Journal</dt><dd>${+meta.tasks || 0} / ${+meta.tasksOf || 0} tasks</dd><dt>In the room</dt><dd>${left(Date.now() - m.joined)}</dd></dl>
      <div class="tg-row"><button type="button" class="tg-goto">Go to ${esc(m.name)}</button><button type="button" class="tg-follow mono small">${follow === pid ? 'Stop following' : 'Follow'}</button><button type="button" class="tg-duel mono small">${opts.duelHere() ? `Challenge · ${DUELS[opts.duelHere()].name}` : 'Challenge'}</button>${net.host ? '<button type="button" class="tg-rm mono small">Remove</button>' : ''}</div>`;
    card.querySelector('b').textContent = m.name + (m.pid === net.room.host ? ' · host' : '');
    const t = card.querySelector('.tg-title'); t.textContent = meta.title || 'Explorer'; if (meta.stripe) t.style.setProperty('--s', meta.stripe), t.classList.add('striped');
    card.querySelector('.tg-where').textContent = whereOf(m);
    card.querySelector('.tg-x').onclick = () => { card.hidden = true; cardPid = null; };
    card.querySelector('.tg-goto').onclick = () => { const s = av.latest(pid); if (!s) return; card.hidden = true; opts.goTo(s, m); };
    card.querySelector('.tg-follow').onclick = () => { setFollow(follow === pid ? null : pid); card.hidden = true; };
    card.querySelector('.tg-duel').onclick = () => { duel.challenge(pid); card.hidden = true; };
    const rm = card.querySelector('.tg-rm'); if (rm) rm.onclick = () => { if (confirm(`Remove ${m.name} from the room?`)) { net.remove(pid); card.hidden = true; } };
    card.hidden = false;
  }

  // ---------- the radar and the list of everyone ----------
  function drawHud(mine, fwd) {
    const R = net.room; hud.hidden = !R; if (!R) return;
    const S = 320, c = S / 2, others = R.members.filter((m) => m.pid !== net.me);
    radar.hidden = !mine || mine.w === 'space' || mine.w === 'station'; // the radar is for the ground: in space the plates show where ships are
    rc.clearRect(0, 0, S, S);
    // reach: enough to show everyone on this world, from 100 m to 2 km
    let far = 40; const near = [];
    for (const m of others) { const q = av.now(m.pid); const s = q && q.s; if (!s || !mine || s.w !== mine.w || !q.p || mine.w === 'space' || mine.w === 'station') continue;
      const dx = q.p[0] - mine.p[0], dz = q.p[2] - mine.p[2], d = Math.hypot(dx, dz); far = Math.max(far, Math.min(2000, d * 1.25)); near.push({ m, dx, dz, d, s }); }
    const reach = [50, 100, 200, 400, 800, 1600, 2000].find((r) => far <= r) || 2000;
    rc.fillStyle = 'rgba(14,15,17,0.78)'; rc.beginPath(); rc.arc(c, c, c - 2, 0, Math.PI * 2); rc.fill();
    rc.strokeStyle = 'rgba(255,255,255,0.14)'; rc.lineWidth = 2; for (const k of [0.5, 1]) { rc.beginPath(); rc.arc(c, c, (c - 8) * k, 0, Math.PI * 2); rc.stroke(); }
    rc.fillStyle = 'rgba(255,255,255,0.45)'; rc.font = '20px "JetBrains Mono", monospace'; rc.textAlign = 'center'; rc.fillText(`${reach >= 1000 ? reach / 1000 + ' km' : reach + ' m'}`, c, 30);
    // you, at the middle, looking up the radar
    rc.fillStyle = '#e0a030'; rc.beginPath(); rc.moveTo(c, c - 14); rc.lineTo(c - 9, c + 10); rc.lineTo(c + 9, c + 10); rc.closePath(); rc.fill();
    const fx = fwd[0], fz = fwd[1]; // the way you look, flat: up the radar; right of it is (-fz, fx)
    const turn = (x, z) => [x * -fz + z * fx, -(x * fx + z * fz)];
    for (const { m, dx, dz, d, s } of near) {
      const [rx, ry] = turn(dx, dz);
      let k = (c - 14) / reach, px = rx * k, py = ry * k; const r = Math.hypot(px, py), edge = r > c - 16; if (edge) { px *= (c - 16) / r; py *= (c - 16) / r; }
      const X = c + px, Y = c + py;
      // which way they are going
      if (s.v && Math.hypot(s.v[0], s.v[2]) > 0.4) { const [vx, vy] = turn(s.v[0], s.v[2]), vl = Math.hypot(vx, vy);
        rc.strokeStyle = m.color; rc.lineWidth = 4; rc.beginPath(); rc.moveTo(X, Y); rc.lineTo(X + vx / vl * 24, Y + vy / vl * 24); rc.stroke(); }
      rc.fillStyle = m.color; rc.beginPath(); rc.arc(X, Y, edge ? 11 : 14, 0, Math.PI * 2); rc.fill();
      rc.fillStyle = '#111'; rc.font = 'bold 18px "JetBrains Mono", monospace'; rc.textBaseline = 'middle'; rc.fillText(String(m.num), X, Y + 1); rc.textBaseline = 'alphabetic';
      void d;
    }
    // the list: everyone else, with distance (same world) or where they are
    const key = R.code + ':' + others.map((m) => `${m.pid}${m.num}${m.name}${m.color}${whereOf(m)}`).join('|');
    if (key !== lastRoomKey) {
      lastRoomKey = key; list.textContent = '';
      for (const m of [...others].sort((a, b) => a.num - b.num)) {
        const li = document.createElement('li'); li.style.setProperty('--c', m.color); li.tabIndex = 0;
        li.innerHTML = '<i class="mono"></i><b></b><span class="mono small"></span>';
        li.querySelector('i').textContent = m.num; li.querySelector('b').textContent = m.name; li.querySelector('span').textContent = whereOf(m);
        li.onclick = () => showCard(m.pid); li.onkeydown = (e) => { if (e.key === 'Enter') showCard(m.pid); };
        list.append(li);
      }
      if (!others.length) { const li = document.createElement('li'); li.className = 'mono small dim tg-alone'; li.textContent = `Room ${fmtCode(R.code)} · waiting for friends (K)`; list.append(li); }
    }
  }

  // ---------- the network's news ----------
  net.on('state', (R) => { av.members(R.members, net.me); lastRoomKey = ''; if (!el.hidden) draw(); if (cardPid) showCard(cardPid); });
  net.on('joined', (pid) => { const m = net.member(pid); if (m) opts.toast(`${m.name} joined · player ${m.num}`, { ms: 2600 }); sendMeta(true); beaconKey = ''; });
  net.on('left', (pid, why) => { const m = net.member(pid); av.drop(pid); fsound.drop(pid); if (follow === pid) setFollow(null, true); if (m) opts.toast(`${m.name} ${why === 'lost' ? 'lost the connection' : 'left'}`, { ms: 2600 }); if (cardPid === pid) card.hidden = true; });
  net.on('host', (am, was) => { const R = net.room; const h = R && net.member(R.host); opts.toast(am ? `${was ? was.name + ' left · ' : ''}you are now the host` : `${h ? h.name : 'Someone'} is now the host`, { keep: true, ms: 3600 }); if (!el.hidden) draw(); });
  net.on('end', (why) => {
    ride.clear(); duel.clear(); av.clear(); fsound.clear(); hud.hidden = true; card.hidden = true; warned = {}; lastRoomKey = ''; setFollow(null, true);
    opts.toast({ over: 'The room has ended · its time is up', removed: 'The host removed you from the room', left: 'You left the room', failed: null }[why] || (why === 'failed' ? '' : 'The room has ended'), { keep: true, ms: 3600 });
    if (!el.hidden) draw();
  });
  net.on('msg', (pid, d) => {
    if (d.t === 's') { av.push(pid, d.s); if (d.s.c !== undefined && net.room && pid === net.room.host && !net.host) syncClock(d.s.c); return; }
    if (d.t === 'meta' && net.host) { net.hostMeta(pid, d.meta); return; }
    if (ride.msg(pid, d) || duel.msg(pid, d)) return;
    if (d.t === 'say') { const it = BY_ID[d.id], m = net.member(pid); if (!it || !it.say || !m) return; av.bubble(pid, it.say); voice.chime(1 + (m.num % 3) * 0.06); setTimeout(() => voice.say(it.say, m.num), 180);
      voice.alert({ color: m.color, num: m.num, name: m.name, text: it.say, sub: whereOf(m) }); return; }
    if (d.t === 'bc') { av.beacons(pid, d.w, d.list); return; }
    if (d.t === 'gp') { const m = net.member(pid); if (m) startPhoto(m, false); return; }
    if (d.t === 'wx') { const mine = opts.local(); if (mine && mine.w === d.w && leaderOf(d.w) === pid && opts.weather.kind() !== d.k) opts.weather.set(d.k); return; }
  });
  // follow a friend on foot: main walks you toward them (stops a few metres off), until you move yourself or Esc
  function setFollow(pid, quiet) {
    follow = pid; const m = pid && net.member(pid);
    if (!quiet) opts.toast(m ? `Following ${m.name} · move or Esc to stop` : 'Stopped following', { ms: 2400 });
    document.body.classList.toggle('tg-following', !!m);
  }
  function followTarget() {
    if (!follow || !net.room) return null; const m = net.member(follow), q = av.now(follow), mine = opts.local();
    if (!m || !q || !q.p) return null;
    if (!mine || q.s.w !== mine.w) { opts.toast(`${m.name} is ${WN[q.s.w] || 'elsewhere'} now · Go to from their card`, { ms: 3000 }); setFollow(null, true); return null; }
    return { p: q.p, name: m.name, drive: q.s.ph === 'drive' };
  }
  // a group photo: everyone is told, a countdown runs, everyone cheers at zero and the caller's camera takes it
  function callPhoto() { if (!net.room || gpT) return; net.broadcast({ t: 'gp' }); startPhoto(net.member(net.me), true); }
  function startPhoto(m, mine) {
    if (gpT) return; let n = 5;
    voice.alert({ color: m.color, num: m.num, name: mine ? 'You' : m.name, text: 'Group photo! Gather round.', sub: mine ? 'Frame everyone in your view' : `${whereOf(m)} · face their camera`, ms: 5200 });
    voice.chime(1.12); if (!mine) setTimeout(() => voice.say('Group photo! Gather round.', m.num), 200);
    gpT = setInterval(() => { n--; if (n > 0) { opts.toast(`Group photo in ${n}…`, { ms: 900 }); return; }
      clearInterval(gpT); gpT = null; opts.gesture('cheer'); if (mine) setTimeout(() => opts.photo(), 450); }, 1000);
  }
  function syncClock(c) { const diff = c - opts.clock(); if (Math.abs(diff) > 2) opts.catchUp(diff); /* a little lag is fine: nudging back and forth would jitter the sky */ }
  function sendMeta(force) { const m = opts.meta(); const k = JSON.stringify(m); if (force || k !== sendMeta.k) { sendMeta.k = k; net.meta(m); } }

  // the weather on world w is set by the host if they are there, otherwise by whoever has been in the room longest
  function leaderOf(w) {
    const R = net.room; if (!R) return null; const mine = opts.local();
    const on = R.members.filter((m) => (m.pid === net.me ? mine && mine.w === w : (av.latest(m.pid) || {}).w === w));
    if (!on.length) return null; const h = on.find((m) => m.pid === R.host); if (h) return h.pid;
    return on.sort((a, b) => a.joined - b.joined)[0].pid;
  }

  // ---------- every frame ----------
  function frame(dt, t, view) {
    if (!net.room) return;
    const R = net.room, now = performance.now(), mine = opts.local();
    // my state, twelve times a second (four in space, where there is less to see)
    if (mine && now - sendT > (mine.w === 'space' || mine.w === 'station' ? 250 : 83)) {
      sendT = now; const s = ride.decorate({ ...mine }); if (net.host) s.c = +opts.clock().toFixed(2);
      net.broadcast({ t: 's', s });
    }
    if (now - metaT > 5000) { metaT = now; sendMeta(false); timeLine(); }
    // the weather here, if it is mine to set
    if (mine && opts.weather.kind() && now - wxT > 2000) { wxT = now; if (leaderOf(mine.w) === net.me) net.broadcast({ t: 'wx', w: mine.w, k: opts.weather.kind() }); }
    // the time left
    const rem = R.expires - Date.now();
    for (const [k, ms, msg] of [['5', 5 * 60e3, '5 minutes left in the room'], ['1', 60e3, '1 minute left in the room']]) if (rem < ms && rem > ms - 30e3 && !warned[k]) { warned[k] = true; opts.toast(msg + (net.host && !R.extended ? ' · the host can extend it once (K)' : ''), { keep: true, ms: 5000 }); }
    // my beacons, when they change (and now and then for anyone who joined since)
    if (now - beaconT > 1000) { beaconT = now; const b = opts.beacons(); const k = JSON.stringify(b); if (k !== beaconKey) { beaconKey = k; net.broadcast({ t: 'bc', ...b }); } }
    view.seatOf = seatOf; const shown = av.frame(dt, t, view);
    ride.frame(dt); duel.frame();
    const A = opts.audio(); if (A && A.ctx) { fsound.setup(A.ctx, A.master); if (view.camera && view.surface) fsound.frame(dt, view.camera, shown.filter((x) => x.q.s.w === view.where), opts.air()); else fsound.frame(dt, view.camera || { position: { x: 0, y: 0, z: 0 }, getWorldDirection: (v) => v }, [], 0); }
    drawHud(mine, view.fwd || [0, -1]);
  }

  // the site on world key that friends there already have: land under the same sky
  function siteFor(key) {
    const R = net.room; if (!R) return null;
    const on = R.members.filter((m) => m.pid !== net.me).map((m) => ({ m, s: av.latest(m.pid) })).filter((x) => x.s && x.s.w === key && x.s.site).sort((a, b) => a.m.joined - b.m.joined);
    return on.length ? on[0].s.site : null;
  }

  // a link with ?room=CODE: open the panel ready to join
  const q = new URLSearchParams(location.search).get('room');
  if (q && cleanCode(q).length === CODE_LEN) { pref.pendingCode = cleanCode(q); save(pref); setTimeout(() => toggle(true), 1200); }

  return {
    toggle, frame, siteFor, _debug: { net, av },
    // the wheel: Z held, Z let go, or a touch button
    wheelOpen: () => wheel.show(), wheelRelease: () => wheel.release(), wheelToggle: () => (wheel.open ? wheel.hide() : wheel.show()), get wheelShown() { return wheel.open; },
    // riding: E near a friend's vehicle asks for a seat (ownD: my own vehicle's distance, which wins if nearer); E again gets out
    tryBoard: (ownD) => ride.tryBoard(ownD), getOff: () => ride.getOff(), get riding() { return ride.riding && (net.member(ride.riding.pid) || {}).name; },
    get duelOn() { return duel.active; },
    followTarget, stopFollow: () => { if (follow) setFollow(null); }, get following() { return !!follow; },
    // the names of friends in view (for a photo's caption)
    inView: () => av.shown.filter((x) => x.d < 300).map((x) => (net.member(x.pid) || {}).name).filter(Boolean),
    get inRoom() { return !!net.room; },
    // in a room, only the weather's leader on this world changes it
    weatherLocked(w) { const L = net.room && leaderOf(w); return !!L && L !== net.me; },
    surfaceGone: () => av.surfaceGone(),
    myColor: () => (net.room ? (net.member(net.me) || {}).color : null),
    get open() { return !el.hidden; },
  };
}
