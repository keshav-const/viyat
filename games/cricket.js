// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Cricket at the Ground on The Arena: you bat at the crease of the real pitch, a bowler runs in from the far end and
// bowls two overs, the fielders go after the ball (the nearest one or two chase, the rest walk in a few steps and
// watch), and the scoreboards round the ground (and the Grand Arena's screen) show the innings as it goes. Aim with
// A D or the arrows (or the mouse), hold Shift to go over the top, Space or a click to swing: timing is everything.
// X switches between batting right- and left-handed. Bowled or caught and you are out; three wickets end it early.
// A good innings is lettered on the Hall of Fame boards in the Pavilion.
//
// Everything is in the Ground's own frame: x across the pitch, z along it (the batter at +z, facing -z), y up from
// the ground's base height; the stumps stand at z = ±10.06 as in buildings/arena.js.
import * as THREE from 'three';
import { GROUND, A_GY } from '../fields.js';
import { records } from './records.js';
import { makeSound, tutorial } from './kit.js';
import { makePerson, pose, KITS } from './people.js';
import { ach } from '../achievements.js';

const [GX, GZ] = GROUND;
const OVERS = 2, WICKETS = 3, BALLS = OVERS * 6;
const STUMPS = 10.06, BAT_Z = 8.9, R_BALL = 0.06, G = 9.81;
const RX = 76 * 1.12, RZ = 76; // the boundary rope: an ellipse round the ground's centre
const POS = [ // fielders: [angle from straight down the ground (+ toward the off side), metres from the batter's stumps]
  [-22, 30], [22, 30], [-62, 32], [64, 30], [-100, 26], [98, 30], [-28, 66], [32, 64], [-150, 44], [180, 4.5], [168, 8]];
const KEEPER = 9;
// the bowler: a 13 m run-up from behind the far stumps, the leap and delivery stride, then the follow-through
const RUN_D = 13, T_RU = 2.3, T_DA = 0.62, BOWL_X = 0.55, Z_ACT = -STUMPS - 1.7, Z_END = -STUMPS + 0.9, T_REL = T_RU + pose.REL * T_DA;
const MARK_Z = Z_ACT - RUN_D, GAP = 1.9, GAP_MAX = 5.2; // his mark; the pause between balls, and the longest it waits for him to walk back
const sstep = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// the bat's grip (top of the handle) and its line (handle to toe) in the batter's own frame (feet at the origin,
// facing +z, the bowler at +x): standing, the backlift, at the ball, the follow-through; tw turns the chest, st strides
const BK = [
  { G: [-0.08, 0.86, 0.3], d: [-0.08, -0.94, 0.3], tw: 0, st: 0 },
  { G: [-0.2, 1.2, 0.12], d: [-0.55, 0.75, -0.3], tw: -0.3, st: 0.25 },
  { G: [0.14, 0.9, 0.3], d: [0.2, -0.93, 0.28], tw: 0.25, st: 1 },
  { G: [0.22, 1.42, 0.12], d: [0.05, 0.5, -0.85], tw: 0.9, st: 1 },
];

export function createCricket({ toast, onTask = () => {} }) {
  let S = null; // the surface being played on
  let root = null, ball, bat, batO, batP, bowler, aimLine, fielders = [];
  let hand = (() => { try { return localStorage.getItem('viyat-rec-hand') === 'left' ? -1 : 1; } catch { return 1; } })(); // +1 right-handed, -1 left
  const hud = document.createElement('div'); hud.id = 'cricket'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="ck-score">0/0</b><span class="ck-ov">0.0 ov</span><span class="ck-tg"></span></div>
    <div class="ck-balls mono"></div><div class="ck-flash serif"></div><div class="ck-speed mono"></div>
    <div class="ck-hint mono small">A D / ← → or mouse · aim &nbsp; Shift · over the top &nbsp; Space or click · swing &nbsp; X · <span class="ck-hand"></span> &nbsp; H · how to play &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Innings over</span><h2 class="serif ck-end-t"></h2><p class="mono small ck-end-s"></p>
      <form class="ck-name" hidden><label class="mono small">Your name for the Hall of Fame</label><input maxlength="14" autocomplete="off" spellcheck="false"><button type="submit">Letter it</button></form>
      <div class="ck-end-b"><button type="button" class="ck-again">Bat again · R</button><button type="button" class="ck-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  const $ = (c) => hud.querySelector(c);
  const sound = makeSound();
  const tut = tutorial(hud, { flag: 'viyat-tut-cricket', title: 'Cricket', steps: [
    { h: 'Bat at the Ground', p: '<p>The bowler runs in from the far end and bowls you two overs: twelve balls. Score as many runs as you can; lose three wickets and the innings is over.</p><p>His run-up is your warning: watch him leap, and the ball leaves his hand as his arm comes over.</p>' },
    { h: 'Aim', p: '<p><kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd>, or the mouse, swing the yellow line round to where you want to hit it: left and right as you see them.</p><p>Hold <kbd>Shift</kbd> to go over the top: lofted shots can clear the rope for six, but they can be caught.</p>' },
    { h: 'Swing', p: '<p><kbd>Space</kbd> or a click swings the bat. Timing is everything: start the swing just before the ball reaches you. Too early or too late and you miss it, or edge it behind.</p><p>Miss one on the stumps and you are bowled. Wide ones are best left alone.</p>' },
    { h: 'Runs', p: '<p>Along the ground over the rope is four, over it on the full is six; otherwise you run while the fielders chase it and throw it in.</p><p><kbd>X</kbd> switches you between right- and left-handed. Beat your best and your name is lettered on the Hall of Fame in the Pavilion. <kbd>H</kbd> shows this again, <kbd>Esc</kbd> leaves.</p>' },
  ] });
  const drawHand = () => { $('.ck-hand').textContent = hand > 0 ? 'bat left-handed' : 'bat right-handed'; };
  drawHand();

  // ---------- the scene: ball, you and your bat at the crease, the bowler, the fielders, an aiming line ----------
  const L = (x, y, z, v = new THREE.Vector3()) => v.set(GX + x, A_GY + y, GZ + z);
  const turf = (x, z) => (S ? S.groundAt(GX + x, GZ + z, A_GY + 3) - A_GY : 0);
  function build() {
    root = new THREE.Group(); root.name = 'cricket'; S.scene.add(root);
    ball = new THREE.Mesh(new THREE.SphereGeometry(R_BALL, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.35, emissive: 0x3a0505 })); ball.castShadow = true; root.add(ball);
    // the batter: an outer group that mirrors for a left-hander, the figure inside it side-on (facing the off side)
    batO = new THREE.Group(); root.add(batO); batP = makePerson(KITS.batter, 0.31); batP.g.rotation.y = Math.PI / 2; batO.add(batP.g);
    bat = new THREE.Group(); { const wood = new THREE.MeshStandardMaterial({ color: 0xd9bb83, roughness: 0.6 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.56, 0.042), wood); blade.position.y = -0.5; bat.add(blade);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.03), wood); spine.position.set(0, -0.47, -0.03); bat.add(spine);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0x1d2b22, roughness: 0.9 })); grip.position.y = -0.1; bat.add(grip);
      bat.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
    batP.g.add(bat);
    bowler = { P: makePerson(KITS.bowler, 0.77), t: -1, mode: 'mark', x: BOWL_X, z: MARK_Z, x0: BOWL_X, z0: MARK_Z }; root.add(bowler.P.g);
    fielders = POS.map((p, i) => { const P = makePerson(i === KEEPER ? KITS.keeper : KITS.fielder, (i * 0.137 + 0.05) % 1); root.add(P.g); return { P, i, home: [0, 0], x: 0, z: 0, yaw: 0, sp: 0, role: 'watch', tx: 0, tz: 0, wx: 0, wz: 0, u: 0 }; });
    aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 14), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false })); aimLine.rotation.x = -Math.PI / 2; root.add(aimLine);
  }
  // put everyone in their places; the field is set for the batter's hand (slips on the off side)
  function place(keepBowler = false) {
    L(-0.38 * hand, turf(-0.38 * hand, BAT_Z + 0.5), BAT_Z + 0.5, batO.position); batO.scale.x = hand;
    POS.forEach(([a, d], i) => { const th = a * Math.PI / 180; fielders[i].home = [Math.sin(th) * d * hand, STUMPS - Math.cos(th) * d]; });
    for (const f of fielders) { f.x = f.wx = f.tx = f.home[0]; f.z = f.wz = f.tz = f.home[1]; f.role = 'watch'; f.sp = 0; f.v = 0; f.yaw = Math.atan2(-f.x, BAT_Z - f.z); }
    if (!keepBowler) Object.assign(bowler, { t: -1, mode: 'mark', x: BOWL_X, z: MARK_Z, x0: BOWL_X, z0: MARK_Z });
    resetBat();
  }

  // ---------- the innings ----------
  let st = null;
  const fresh = () => ({ runs: 0, wkts: 0, balls: 0, extras: 0, sixes: 0, fours: 0, lastWkt: null, over: [], batter: (records.name || 'YOU').toUpperCase(), target: (records.best() || { runs: -1 }).runs + 1 });
  // a ball: 'wait' (the bowler runs in), 'flight' (to the batter), 'hit' (out in the field), 'dead' (a pause)
  const B = { phase: 'dead', t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), bounced: false, swingT: -1, aim: 0, loft: false, hitT: 0, fielded: null, done: false, crossed: false, speed: 0, result: '', catcher: null, thrown: null, assignT: 0, runs: 0 };
  function publish(last) { records.setLive({ runs: st.runs, wkts: st.wkts, balls: st.balls, extras: st.extras, lastWkt: st.lastWkt, batter: st.batter, last }); drawHud(); }
  function nextBall() {
    if (st.balls >= BALLS || st.wkts >= WICKETS) return endInnings();
    Object.assign(B, { phase: 'wait', t: 0, bounced: false, swingT: -1, fielded: null, done: false, crossed: false, result: '', catcher: null, thrown: null, hitT: 0 });
    // nobody is put back: the fielders are still walking in to their places (and keep going as he runs in), and he
    // runs up from wherever he got to (his mark, unless the wait for him ran out)
    for (const f of fielders) { f.wx = f.home[0]; f.wz = f.home[1]; f.role = 'watch'; }
    if (bowler.z > Z_ACT - 3) { bowler.x = BOWL_X; bowler.z = MARK_Z; } // (never far enough back to run in from: start at the mark)
    Object.assign(bowler, { t: 0, mode: 'run', x0: bowler.x, z0: bowler.z }); bt.swung = false; if (bt.mode !== 'stance') bt.mode = 'recover';
    ball.visible = true; flash(''); $('.ck-speed').textContent = '';
  }
  // the ball leaves the bowler's hand (h, in the ground's frame) at the speed, line and length for this ball
  function release(h) {
    const over = Math.floor(st.balls / 6), rnd = Math.random;
    const kmh = 105 + over * 12 + rnd() * 22; B.speed = kmh; const v = kmh / 3.6;
    const x0 = h.x, y0 = h.y, z0 = h.z, zb = 1.5 + rnd() * 5.5; // where it pitches: short (1.5 m) to full (7 m)
    const wide = rnd() < 0.07, xEnd = wide ? (rnd() < 0.5 ? -1 : 1) * (1.25 + rnd() * 0.4) : (rnd() - 0.5) * 0.95; // the line at the stumps: about four in ten would hit them
    const t1 = (zb - z0) / v, vy = (R_BALL - y0 + 0.5 * G * t1 * t1) / t1;
    const tAll = (STUMPS - z0) / v * 1.08;
    B.p.set(x0, y0, z0); B.v.set((xEnd - x0) / tAll, vy, v); B.phase = 'flight'; B.t = 0; B.wide = wide; B.zb = zb;
    sound('bowl'); $('.ck-speed').textContent = `${Math.round(kmh)} km/h`;
  }
  function swing() { if (B.phase === 'flight' && B.swingT < 0) B.swingT = B.t; } // one swing a ball
  function contact(quality) {
    const rnd = Math.random; sound('hit');
    let dir, speed, elev;
    if (quality < 0.22) { dir = Math.PI + (rnd() - 0.5) * 0.6; speed = 9 + rnd() * 8; elev = 0.12 + rnd() * 0.25; } // an edge, behind
    else { const err = (1 - quality) * (rnd() - 0.5) * 1.2; dir = B.aim + err; speed = 16 + quality * 26 + B.speed / 3.6 * 0.15; elev = B.loft ? 0.42 + rnd() * 0.25 : 0.05 + rnd() * 0.1; }
    const h = speed * Math.cos(elev);
    B.v.set(Math.sin(dir) * h, speed * Math.sin(elev), -Math.cos(dir) * h); B.phase = 'hit'; B.hitT = 0; B.bounced = false;
    assign(true);
  }
  function settle(runs, kind) { // the ball is over: count it, say it, and bowl the next
    if (B.done) return; B.done = true; B.phase = 'dead'; B.t = 0;
    for (const f of fielders) if (f.role === 'chase') { f.role = 'watch'; f.wx = f.x; f.wz = f.z; } // everyone stops where they are
    if (kind !== 'bowled' && !B.hitT && B.p.z > STUMPS) { const kp = fielders[KEEPER]; kp.role = 'catch'; kp.u = 0.5; B.catcher = kp; } // past the bat: the keeper takes it
    if (kind === 'wide') { st.runs += 1; st.extras += 1; st.over.push('wd'); flash('Wide'); publish('WIDE'); return; }
    st.balls++;
    if (kind === 'bowled' || kind === 'caught') { st.wkts++; st.lastWkt = st.runs; st.over.push('W'); flash(kind === 'bowled' ? 'Bowled!' : 'Caught!', 'out'); sound('wicket'); dispatchEvent(new CustomEvent('viyat-cheer', { detail: { k: 0.7 } })); publish(kind.toUpperCase()); }
    else { st.runs += runs; if (runs === 6) { st.sixes++; onTask('six'); if (st.sixes === 3) ach('sixes'); } if (runs === 4) st.fours++; st.over.push(runs ? String(runs) : '·');
      flash(runs === 6 ? 'Six!' : runs === 4 ? 'Four!' : runs ? `${runs} run${runs > 1 ? 's' : ''}` : kind === 'beaten' ? 'Beaten' : 'Dot ball', runs >= 4 ? 'big' : '');
      if (runs >= 4) { sound('cheer'); dispatchEvent(new CustomEvent('viyat-cheer', { detail: { k: runs === 6 ? 1 : 0.8 } })); } publish(runs === 6 ? 'SIX' : runs === 4 ? 'FOUR' : String(runs)); }
    if (st.balls % 6 === 0 && st.balls < BALLS) setTimeout(() => { if (st) st.over = []; drawHud(); }, 1600);
  }

  // ---------- the field: who goes after the ball ----------
  // The ball's path for the next few seconds (the frame's own physics, in 0.1 s steps), and for each fielder the
  // soonest he could be where the ball is low enough to stop. The quickest one chases; a second backs him up if he is
  // nearly as quick or the ball is running a long way. The keeper only goes for balls going behind. The rest walk a
  // few steps toward the ball's line, then stop and watch it.
  function assign(first) {
    const pts = []; let px = B.p.x, py = B.p.y, pz = B.p.z, vx = B.v.x, vy = B.v.y, vz = B.v.z, bounced = B.bounced;
    for (let i = 1; i <= 80; i++) {
      const d = 0.1; vy -= G * d; px += vx * d; py += vy * d; pz += vz * d;
      if (py < R_BALL) { py = R_BALL; if (vy < -1.5) { vy *= -0.38; vx *= 0.72; vz *= 0.72; } else { vy = 0; const sp = Math.hypot(vx, vz), k = Math.max(0, sp - 4.5 * d) / (sp || 1); vx *= k; vz *= k; } bounced = true; }
      pts.push([i * d, px, py, pz]);
      if ((px / RX) ** 2 + (pz / RZ) ** 2 >= 1 || (bounced && Math.hypot(vx, vz) < 0.3)) break;
    }
    const end = pts[pts.length - 1], behind = B.v.z > 1 || end[3] > STUMPS + 1.5;
    const cand = [];
    for (const f of fielders) {
      if (f.role === 'throw' || f.role === 'catch') continue;
      if (f.i === KEEPER && !behind) continue;
      const vm = f.i === KEEPER ? 6 : 7.2; let best = null;
      for (const [t, x, y, z] of pts) { if (y > 2.3) continue; if (Math.hypot(x - f.x, z - f.z) - 1 <= vm * t) { best = [t, x, z]; break; } }
      if (!best) best = [end[0] + Math.hypot(end[1] - f.x, end[3] - f.z) / vm, end[1], end[3]];
      cand.push([best[0], f, best[1], best[2]]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const chase = new Set(); if (cand[0]) chase.add(cand[0][1]);
    if (cand[1] && (cand[1][0] - cand[0][0] < 0.7 || cand[0][0] > 3)) chase.add(cand[1][1]);
    for (const [, f, x, z] of cand) if (chase.has(f)) { f.role = 'chase'; f.tx = x; f.tz = z; }
    for (const f of fielders) {
      if (chase.has(f) || f.role === 'throw' || f.role === 'catch') continue;
      if (f.role === 'chase') { f.role = 'watch'; f.wx = f.x; f.wz = f.z; continue; } // no longer needed: stop
      if (!first) continue;
      // a few steps toward the nearest point of the ball's line
      let nx = f.x, nz = f.z, nd = 1e9; for (const [, x, , z] of pts) { const d = Math.hypot(x - f.x, z - f.z); if (d < nd) { nd = d; nx = x; nz = z; } }
      const step = f.i === KEEPER ? 0 : Math.min(3, Math.max(0, nd - 4)); f.role = 'watch';
      f.wx = f.x + (nx - f.x) / (nd || 1) * step; f.wz = f.z + (nz - f.z) / (nd || 1) * step;
    }
    B.assignT = 0;
  }
  // a fielder has it: he gets down, comes up and throws (animate() lets the ball go at the throw)
  function field(f) {
    if (!f) return; B.fielded = f; B.fieldT = B.hitT; f.role = 'throw'; f.u = 0;
    for (const o of fielders) if (o !== f && o.role === 'chase') { o.role = 'watch'; o.wx = o.x; o.wz = o.z; }
    B.runs = Math.min(3, Math.floor((B.fieldT + Math.hypot(f.x, f.z - STUMPS) / 30) / 3.1)); // the batters run while it comes in
  }

  // ---------- each frame ----------
  const _c = new THREE.Vector3(), _l = new THREE.Vector3(), _h = new THREE.Vector3(), _h2 = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let keys = new Set(), mouseAim = null, clock = 0;
  const toLocal = (w, v) => v.set(w.x - GX, w.y - A_GY, w.z - GZ);
  function frame(dt, s) {
    if (!st) return;
    S = s; dt = Math.min(dt, 0.05);
    const live = !tut.isOpen; // the tutorial pauses play
    if (live) { simulate(dt); clock += dt; } else keys.clear();
    animate(live ? dt : 0);
    // place the ball and the aiming line
    L(B.p.x, B.p.y, B.p.z, ball.position);
    aimLine.visible = !st.over_ && (B.phase === 'wait' || B.phase === 'flight');
    L(Math.sin(B.aim) * 7.6, turf(0, BAT_Z) + 0.12, BAT_Z - Math.cos(B.aim) * 7.6, aimLine.position); aimLine.rotation.set(-Math.PI / 2, 0, -B.aim); aimLine.material.opacity = B.loft ? 0.6 : 0.32; aimLine.material.color.set(B.loft ? 0xff9a3a : 0xffd27a);
    // the camera: behind the stumps (on the batter's leg side) while the ball comes; up and following once it is hit
    const cam = s.camera;
    if (B.phase === 'hit' || (B.phase === 'dead' && B.hitT > 0 && B.t < 1.2)) {
      const bp = ball.position; _c.set(GX + B.p.x * 0.35, A_GY + 9 + Math.min(18, Math.hypot(B.p.x, B.p.z - STUMPS) * 0.25), GZ + STUMPS + 12 + B.p.z * 0.1); camPos.lerp(_c, Math.min(1, dt * 2.5)); camLook.lerp(bp, Math.min(1, dt * 5));
    } else { L(-1.25 * hand, turf(-1.25 * hand, STUMPS + 3.4) + 1.75, STUMPS + 3.4, _c); camPos.lerp(_c, Math.min(1, dt * 4)); L(0.15 * hand, 0.75, -4, _l); camLook.lerp(_l, Math.min(1, dt * 4)); B.hitT = 0; }
    cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camLook);
    const dc = window.__dbg && window.__dbg.cricket && window.__dbg.cricket.cam; if (dc) { L(dc[0], dc[1], dc[2], cam.position); cam.lookAt(L(dc[3], dc[4], dc[5], _l)); } // tests: a fixed camera
    ball.scale.setScalar(THREE.MathUtils.clamp(ball.position.distanceTo(cam.position) / 9, 0.6, 1.7)); // larger far off, so it can be seen from the crease
    if (s.astro) s.astro.visible = false;
  }

  function simulate(dt) {
    // aim: keys turn it, the mouse sets it
    const turn = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (turn) { B.aim = THREE.MathUtils.clamp(B.aim + turn * dt * 1.6, -1.35, 1.35); mouseAim = null; } else if (mouseAim !== null) B.aim += (mouseAim - B.aim) * Math.min(1, dt * 10);
    B.loft = keys.has('ShiftLeft') || keys.has('ShiftRight');
    B.t += dt;
    if (B.phase === 'flight') {
      const prevZ = B.p.z; B.v.y -= G * dt; B.p.addScaledVector(B.v, dt);
      const gy = turf(B.p.x, B.p.z) + 0.09 + R_BALL; if (B.p.y < gy && B.v.y < 0) { B.p.y = gy; B.v.y *= -0.58; B.v.z *= 0.9; B.v.x += (Math.random() - 0.5) * 0.8; B.bounced = true; }
      if (prevZ < BAT_Z && B.p.z >= BAT_Z) { // the ball reaches the bat: was the swing timed, and could the bat reach it?
        B.crossed = true;
        if (B.wide && B.swingT < 0) { /* left alone */ }
        else if (B.swingT >= 0 && Math.abs(B.p.x - 0.1 * hand) < 0.95 && B.p.y < 1.7) {
          const sweet = B.swingT + 0.13, q = 1 - Math.abs(B.t - sweet) / 0.12;
          if (q > 0) { contact(q); return; }
        }
      }
      if (prevZ < STUMPS && B.p.z >= STUMPS) { if (Math.abs(B.p.x) < 0.13 + R_BALL && B.p.y < 0.72 + R_BALL) { settle(0, 'bowled'); return; } }
      if (B.p.z > Math.max(STUMPS + 2.5, fielders[KEEPER].z - 0.4)) { settle(0, B.wide ? 'wide' : B.swingT >= 0 ? 'beaten' : 'dot'); return; }
    } else if (B.phase === 'hit') {
      B.hitT += dt;
      if (!B.fielded) {
        B.v.y -= G * dt; B.p.addScaledVector(B.v, dt);
        const gy = turf(B.p.x, B.p.z) + R_BALL;
        if (B.p.y < gy) { B.p.y = gy; if (B.v.y < -1.5) { B.v.y *= -0.38; B.v.x *= 0.72; B.v.z *= 0.72; } else { B.v.y = 0; const sp = Math.hypot(B.v.x, B.v.z), k = Math.max(0, sp - 4.5 * dt) / (sp || 1); B.v.x *= k; B.v.z *= k; } B.bounced = true; }
        if ((B.p.x / RX) ** 2 + (B.p.z / RZ) ** 2 >= 1) { settle(B.bounced ? 4 : 6); return; }
        B.assignT += dt; if (B.assignT > 0.3) assign(false);
        // caught? any fielder under it before it bounces. Stopped? whoever reaches it once it is low.
        let near = null, nd = 1e9;
        for (const f of fielders) { const d = Math.hypot(f.x - B.p.x, f.z - B.p.z); if (d < nd) { nd = d; near = f; } }
        if (near && nd < 1.4 && !B.bounced && B.p.y < 2.6 && B.p.y > 0.15) { near.role = 'catch'; near.u = 0; B.catcher = near; settle(0, 'caught'); return; }
        if (near && nd < 1.2 && B.p.y < 1.2 && (B.bounced || B.p.y < 0.3)) field(near);
        else if (B.hitT > 9) field(near);
      } else if (B.thrown) {
        // the throw in, flat and quick, to the keeper over the stumps
        const T = B.thrown; T.s += dt; const k = Math.min(1, T.s / T.dur);
        B.p.lerpVectors(T.a, T.b, k); B.p.y += Math.sin(k * Math.PI) * T.dur * 2.2;
        if (k >= 1) { fielders[KEEPER].role = 'catch'; fielders[KEEPER].u = 0.6; settle(T.runs); }
      }
    } else if (B.phase === 'dead') {
      if (B.t > 1.6 && B.catcher !== fielders[KEEPER] && !B.thrown) ball.visible = false; // tossed back in, out of sight
      if (B.t > GAP && st && !st.over_ && (bowler.mode === 'mark' || B.t > GAP_MAX || st.balls >= BALLS || st.wkts >= WICKETS)) nextBall(); // (the innings' end needn't wait for him)
    }
  }

  // ---------- the people ----------
  const bt = { mode: 'stance', s: 0, swung: false, G: new THREE.Vector3(), d: new THREE.Vector3(), tw: 0, st: 0, foot: 1 };
  const _g = new THREE.Vector3(), _d = new THREE.Vector3(), _qb = new THREE.Quaternion(), _qr = new THREE.Quaternion(), UPY = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
  function resetBat() { const k = BK[0]; bt.foot = 1; bt.mode = 'stance'; bt.G.fromArray(k.G); bt.d.fromArray(k.d).normalize(); bt.tw = 0; bt.st = 0; }
  // the bat at batting progress bp (0 stance, 1 backlift, 2 at the ball, 3 follow-through), turned toward the aim
  function batAt(bp, aimL) {
    const i = Math.min(2, Math.floor(bp)), e = bp - i, a = BK[i], b = BK[i + 1];
    _g.fromArray(a.G).lerp(_h.fromArray(b.G), e); _d.fromArray(a.d).lerp(_h.fromArray(b.d), e).normalize();
    const turnA = THREE.MathUtils.clamp(bp - 1, 0, 1) * -aimL * 0.6; _g.applyAxisAngle(UPY, turnA); _d.applyAxisAngle(UPY, turnA);
    return { tw: a.tw + (b.tw - a.tw) * e + Math.max(0, bp - 1.5) * aimL * 0.3, st: a.st + (b.st - a.st) * e };
  }
  function animate(dt) {
    const aimL = hand * B.aim; // the aim in the batter's own frame (+ toward the side he faces)

    // ---- the bowler: run-up, leap, delivery, follow-through; he watches the ball, then walks back to his mark ----
    const w = bowler, P = w.P; if (w.t >= 0) w.t += dt;
    const t = w.t; let x = w.x, z = w.z, yaw = P.g.rotation.y, snap = false;
    const T = P.begin();
    if (w.mode === 'mark') { x = BOWL_X; z = MARK_Z; yaw = 0; pose.idle(T, clock); } // at his mark, turned to bowl
    else if (w.mode === 'back') { // back to his mark: a jog that eases to a walk, then he turns round at the mark
      const dx = BOWL_X - w.x, dz = MARK_Z - w.z, d = Math.hypot(dx, dz), sp = Math.min(6, 0.9 + d * 1.3), stp = Math.min(d, sp * dt);
      if (d > 0.03) { x = w.x + dx / d * stp; z = w.z + dz / d * stp; }
      if (d > 0.35) yaw = Math.atan2(dx, dz); else yaw = 0;
      if (d > 0.08) { P.step(dt, sp); pose.run(T, P.ph, sp); } else pose.idle(T, clock);
      let dy0 = P.g.rotation.y; dy0 = Math.atan2(Math.sin(dy0), Math.cos(dy0));
      if (d <= 0.08 && Math.abs(dy0) < 0.2) w.mode = 'mark';
    } else if (t < T_RU) { // the run-up (from his mark, or from where he got to), gathering into the leap at the end
      const u = t / T_RU, D = Z_ACT - w.z0, sp = D * (0.5 + u) / T_RU, e = 0.5 * u + 0.5 * u * u; z = w.z0 + D * e; x = w.x0 + (BOWL_X - w.x0) * Math.min(1, e * 1.6);
      P.step(dt, sp); pose.run(T, P.ph, sp); yaw = 0;
      const g = sstep((t - (T_RU - 0.22)) / 0.22); P.mix((T2) => pose.bowl(T2, 0, Z_END - Z_ACT), g); pose.bowlArms(P, 0, g); snap = true;
    } else if (t < T_RU + T_DA) { // the action: bound, delivery stride, arm over, release
      const u = (t - T_RU) / T_DA; x = BOWL_X; z = Z_ACT + (Z_END - Z_ACT) * pose.travel(u); pose.bowl(T, u, Z_END - Z_ACT); pose.bowlArms(P, u, 1); snap = true; yaw = 0;
    } else { // the follow-through: running on, veering off the pitch, slowing to a stop, then watching the ball
      const f = t - T_RU - T_DA, F = 1.4, ff = Math.min(f, F), sp = 3 * (1 - ff / F); z = Z_END + 3 * (ff - ff * ff / (2 * F)); x = BOWL_X + 1.6 * sstep(f / F);
      P.step(dt, sp); if (sp > 0.3) pose.run(T, P.ph, sp); else pose.watch(T, clock);
      const g = 1 - sstep(f / 0.45); P.mix((T2) => pose.bowl(T2, 1, Z_END - Z_ACT), g); pose.bowlArms(P, 1, g); snap = f < 0.45;
      yaw = f < 1.5 ? 0.35 * sstep(f / F) : Math.atan2(ball.position.x - P.g.position.x, ball.position.z - P.g.position.z);
      if (f > 0.9 && B.phase === 'dead' && B.t > 0.25) w.mode = 'back'; // the ball is dead: he turns and goes back
    }
    w.x = x; w.z = z;
    L(x, turf(x, z), z, P.g.position);
    let dyw = yaw - P.g.rotation.y; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw)); P.g.rotation.y += dyw * Math.min(1, dt * (w.mode === 'back' ? 4 : 5));
    P.end(snap ? 1 : Math.min(1, dt * 10 + 0.05));
    // the ball sits in his hand until the arm comes over, then goes
    if (B.phase === 'wait') { toLocal(P.hand('R', _h), B.p); if (t >= T_REL) release(toLocal(P.hand('R', _h), _h2)); }

    // ---- the batter: stance, backlift as the bowler gathers, the swing, then back into his stance ----
    if (B.swingT >= 0 && !bt.swung) { bt.mode = 'swing'; bt.s = 0; bt.swung = true; bt.foot = (B.zb || 5) > 4.4 ? 1 : -1; } // forward to a full ball, back to a short one
    if (bt.mode === 'stance' && B.phase === 'wait' && w.t > T_RU - 0.3) bt.mode = 'lift';
    if (bt.mode === 'lift' && B.phase === 'dead' && B.t > 0.8) bt.mode = 'recover';
    let bp = 0, k = Math.min(1, dt * 7);
    if (bt.mode === 'swing') { bt.s += dt; const sw = bt.s / 0.3; bp = sw < 0.43 ? 1 + sstep(sw / 0.43) : 2 + (1 - (1 - Math.min(1, (sw - 0.43) / 0.57)) ** 2); k = bt.s < 0.05 ? 0.5 : 1; if (bt.s > 1.4) bt.mode = 'recover'; }
    else if (bt.mode === 'lift') bp = 1;
    else k = Math.min(1, dt * 3.5);
    const bk = batAt(bp, aimL); if (bt.foot < 0) _g.x -= 0.16 * bk.st; // on the back foot the hands go back with him
    bt.G.lerp(_g, k); bt.d.lerp(_d, k).normalize(); bt.tw += (bk.tw - bt.tw) * k; bt.st += (bk.st - bt.st) * k;
    if (bt.mode === 'recover' && bt.G.distanceTo(_g) < 0.02) bt.mode = 'stance';
    // the bat: handle at the grip, along its line, its face turned to the bowler (and round toward the aim)
    bat.position.copy(bt.G); _qb.setFromUnitVectors(DOWN, bt.d); _qr.setFromAxisAngle(UPY, Math.PI / 2 - THREE.MathUtils.clamp(bp - 1, 0, 1) * aimL * 0.7); bat.quaternion.copy(_qb).multiply(_qr);
    const Tb = batP.begin(); pose.bat(Tb, bt.tw, bt.st * bt.foot, clock);
    batP.reach('L', bt.G.x + bt.d.x * 0.03, bt.G.y + bt.d.y * 0.03, bt.G.z + bt.d.z * 0.03, [1, -0.4, -0.2]); // top hand
    batP.reach('R', bt.G.x + bt.d.x * 0.14, bt.G.y + bt.d.y * 0.14, bt.G.z + bt.d.z * 0.14, [-0.5, -1, 0.1]); // bottom hand
    batP.end(Math.min(1, dt * 12 + 0.02));

    // ---- the fielders ----
    for (const f of fielders) {
      const Pf = f.P, keeper = f.i === KEEPER; let tx = f.x, tz = f.z, vm = 0;
      // the ball is dead: once they have stopped, thrown or held the catch a moment, everyone walks back to his place
      if (B.phase === 'dead' && st && !st.over_ && ((f.role === 'watch' || f.role === 'chase') && B.t > 0.6 || f.role === 'throw' && f.u >= 1 && B.t > 0.5 || f.role === 'catch' && B.t > (keeper ? 0.7 : 1.2))) f.role = 'return';
      if (B.phase === 'wait' || B.phase === 'flight') {
        // walking in a couple of steps as the bowler runs up (the keeper stays down behind the stumps); anyone still on
        // his way back from the last ball jogs
        const kIn = keeper ? 0 : 1.6 * sstep((w.t - 0.4) / 1.7), hx = f.home[0], hz = f.home[1], dl = Math.hypot(hx, BAT_Z - hz) || 1;
        tx = hx - hx / dl * kIn; tz = hz + (BAT_Z - hz) / dl * kIn; const far = Math.hypot(tx - f.x, tz - f.z); vm = far > 3 ? Math.min(5.5, 2 + far * 0.35) : 2;
      } else if (f.role === 'return') { // walking back (jogging if it is a long way), easing into his place
        tx = f.home[0]; tz = f.home[1]; const far = Math.hypot(tx - f.x, tz - f.z); vm = far > 7 ? Math.min(5, 2 + far * 0.15) : Math.max(0.5, Math.min(1.7, far * 1.2));
      } else if (f.role === 'chase') {
        const dB = Math.hypot(B.p.x - f.x, B.p.z - f.z);
        if (B.p.y < 2.3 && dB < 3) { tx = B.p.x + B.v.x * 0.15; tz = B.p.z + B.v.z * 0.15; } else { tx = f.tx; tz = f.tz; }
        vm = keeper ? 6 : 7.2;
      } else if (f.role === 'watch') { tx = f.wx; tz = f.wz; vm = 2.2; }
      if (keeper && B.fielded && B.fielded !== f && f.role !== 'catch') { tx = 0.35 * hand; tz = STUMPS + 0.9; vm = 4; } // up to the stumps for the throw
      // (they speed up and slow down like runners: up to 8 m/s² away, easing in so they arrive without a skid)
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), want = Math.min(vm, Math.sqrt(2 * 9 * Math.max(0, d - 0.05)));
      const v0 = f.v || 0; f.v = want > v0 ? Math.min(want, v0 + 8 * dt) : Math.max(want, v0 - 12 * dt); const stp = Math.min(f.v * dt, d);
      if (d > 0.02 && stp > 0) { f.x += dx / d * stp; f.z += dz / d * stp; }
      if (dt > 0) f.sp += (stp / dt - f.sp) * Math.min(1, dt * 8);
      // which way he faces: where he runs, at the stumps to throw, at the batter while the ball is bowled, else the ball
      let yw;
      if (f.role === 'throw') yw = Math.atan2(-f.x, STUMPS - f.z);
      else if (f.sp > 0.6 && d > 0.05) yw = Math.atan2(dx, dz);
      else if (B.phase === 'wait' || B.phase === 'flight' || f.role === 'return') yw = Math.atan2(-f.x, BAT_Z - f.z); // settled: facing the batter
      else yw = Math.atan2(ball.position.x - (GX + f.x), ball.position.z - (GZ + f.z));
      let dy = yw - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); f.yaw += dy * Math.min(1, dt * 7);
      // the pose
      const Tf = Pf.begin();
      if (f.role === 'throw') { f.u = Math.min(1, f.u + dt / 0.75); pose.throw(Tf, f.u); }
      else if (f.role === 'catch') { f.u = Math.min(1, f.u + dt * 2); pose.catch(Tf, f.u); }
      else if (f.sp > 0.35) { Pf.step(dt, f.sp); pose.run(Tf, Pf.ph, f.sp); }
      else if (keeper && (B.phase === 'wait' || B.phase === 'flight')) pose.keeper(Tf, B.phase === 'flight' ? Math.min(1, B.t * 1.6) : 0);
      else if ((B.phase === 'wait' && w.t > T_RU - 0.3) || B.phase === 'flight') pose.ready(Tf, clock + f.i);
      else if (B.phase === 'hit') pose.watch(Tf, clock + f.i);
      else pose.idle(Tf, clock + f.i);
      L(f.x, turf(f.x, f.z), f.z, Pf.g.position); Pf.g.rotation.y = f.yaw;
      Pf.end(Math.min(1, dt * 9 + 0.03));
    }
    // the ball in a fielder's hand: picked up, then thrown in at the moment of the throw; or held after a catch
    const ff = B.fielded;
    if (B.phase === 'hit' && ff && !B.thrown) {
      if (ff.u > 0.25) toLocal(ff.P.hand('R', _h), B.p);
      if (ff.u >= pose.THROW) { const kp = fielders[KEEPER], a = B.p.clone(), b = new THREE.Vector3(kp.x, turf(kp.x, kp.z) + 1.1, kp.z - 0.4); B.thrown = { a, b, s: 0, dur: a.distanceTo(b) / 28 + 0.12, runs: B.runs }; }
    }
    if (B.phase === 'dead' && B.catcher) { const c = B.catcher.P; c.hand('L', _h); c.hand('R', _h2); toLocal(_h.add(_h2).multiplyScalar(0.5), B.p); }
    else if (B.phase === 'dead' && B.thrown) toLocal(fielders[KEEPER].P.hand('R', _h), B.p);
  }

  // ---------- the HUD ----------
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); } }
  function drawHud() {
    if (!st) return;
    $('.ck-score').textContent = `${st.runs}/${st.wkts}`;
    $('.ck-ov').textContent = `${Math.floor(st.balls / 6)}.${st.balls % 6} of ${OVERS} overs`;
    $('.ck-tg').textContent = st.target > 0 ? `Target ${st.target} (your best + 1)` : 'First innings: set the target';
    const b = $('.ck-balls'); b.textContent = ''; for (const o of st.over) { const i = document.createElement('i'); i.textContent = o; if (o === 'W') i.className = 'w'; if (o === '4' || o === '6') i.className = 'b'; b.append(i); }
  }
  function endInnings() {
    st.over_ = true; B.phase = 'over'; ball.visible = false; aimLine.visible = false;
    dispatchEvent(new CustomEvent('viyat-game-end', { detail: { game: 'cricket', v: st.runs, text: `${st.runs} for ${st.wkts}` } })); // for a head-to-head (Together)
    onTask('bat'); if (st.runs >= 30) onTask('thirty'); if (st.runs >= 50) ach('fifty');
    const e = $('.ck-end'); e.hidden = false;
    $('.ck-end-t').textContent = `${st.runs} for ${st.wkts}`;
    const best = records.best(), beat = !best || st.runs > best.runs;
    $('.ck-end-s').textContent = `${st.balls} balls · ${st.fours} fours · ${st.sixes} sixes${best ? beat ? ` · a new best (was ${best.runs})` : ` · best ${best.runs}` : ''}`;
    const form = $('.ck-name');
    if (records.qualifies(st.runs)) { form.hidden = false; const inp = form.querySelector('input'); inp.value = records.name || ''; setTimeout(() => inp.focus(), 50); }
    else { form.hidden = true; records.finish(inn()); }
  }
  const inn = () => ({ runs: st.runs, wkts: st.wkts, balls: st.balls, extras: st.extras, sixes: st.sixes, lastWkt: st.lastWkt, batter: st.batter });
  $('.ck-name').addEventListener('submit', (ev) => {
    ev.preventDefault(); const name = ev.target.querySelector('input').value.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 14) || 'YOU';
    records.name = name; st.batter = name.toUpperCase(); const ok = records.finish(inn(), name); ev.target.hidden = true;
    if (ok) { onTask('hof'); toast(`Lettered on the Hall of Fame · ${name.toUpperCase()} ${st.runs}`, { keep: true, ms: 4500 }); }
  });
  $('.ck-again').addEventListener('click', () => start(S));
  $('.ck-leave').addEventListener('click', () => stop());
  // switch the batter's hand (between balls): the stance, the bat, the field and the camera all mirror
  function switchHand() {
    if (B.phase === 'flight' || B.phase === 'hit') return;
    hand = -hand; try { localStorage.setItem('viyat-rec-hand', hand > 0 ? 'right' : 'left'); } catch {}
    place(true);
    drawHand(); flash(hand > 0 ? 'Right-handed' : 'Left-handed');
  }

  // ---------- input: while batting the game's keys are the bat's ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st) return;
    if (e.target instanceof HTMLInputElement) { if (e.code === 'Escape') { e.target.blur(); } else return; }
    if (PASS.has(e.code)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (tut.key(e)) return; // the tutorial has the keys while it shows
    keys.add(e.code);
    if (e.code === 'Escape') stop();
    else if (e.code === 'Space' && !e.repeat) swing();
    else if (e.code === 'KeyX' && !e.repeat) switchHand();
    else if (e.code === 'KeyH' && !e.repeat) tut.show(0);
    else if (e.code === 'KeyR' && !e.repeat && st.over_) start(S);
  }, true);
  addEventListener('keyup', (e) => { keys.delete(e.code); }, true);
  addEventListener('blur', () => keys.clear());
  hud.addEventListener('pointerdown', (e) => { if (tut.isOpen || e.target.closest('button, input, form, .tut')) return; swing(); });
  hud.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) mouseAim = THREE.MathUtils.clamp((e.clientX / innerWidth - 0.5) * 2.7, -1.35, 1.35); });

  // ---------- start and stop ----------
  let saved = null;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) root.removeFromParent(); build(); }
    root.visible = true; place();
    if (!saved) saved = { pos: s.st.pos.clone() };
    st = fresh(); B.aim = 0; B.hitT = 0; keys.clear();
    L(-1.25 * hand, turf(-1.25 * hand, STUMPS + 3.4) + 1.75, STUMPS + 3.4, camPos); L(0.15 * hand, 0.75, -4, camLook);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing');
    publish(''); B.phase = 'dead'; B.done = true; B.catcher = null; B.thrown = null; B.t = 0.6; ball.visible = false;
    if (window.__dbg) window.__dbg.cricket = { B, bt, bowler, tut, get fielders() { return fielders; }, get st() { return st; }, get hand() { return hand; } }; // screenshot tests only
    sound('bed'); // the crowd's murmur
    tut.maybe();
    toast('Cricket at the Ground · two overs, three wickets', { ms: 2600 });
  }
  function stop() {
    if (!st) return;
    if (!st.over_ && st.balls > 0) records.finish(inn()); else records.setLive(null);
    st = null; hud.hidden = true; document.body.classList.remove('playing'); if (root) root.visible = false; sound('bed-off');
    if (tut.isOpen) tut.close();
    if (S && saved) { S.st.pos.copy(saved.pos); S.st.vel.set(0, 0, 0); } saved = null;
    if (S && S.astro) S.astro.visible = true;
  }
  // you can bat when you stand on the Ground, inside the rope
  const canPlay = (s) => s && s.key === 'arena' && s.st.phase === 'walk' && ((s.st.pos.x - GX) / RX) ** 2 + ((s.st.pos.z - GZ) / RZ) ** 2 < 1;
  return { start, stop, frame, canPlay, get active() { return !!st; } };
}
