// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Penalties in the Grand Arena on The Arena: you take five from the spot at the stadium's east goal against a keeper
// who reads you better with every kick, then it is sudden death: every goal counts until you miss. Aim with the mouse
// or A D W S, hold Space (or the mouse button) to wind up and let go to shoot: too much power and it goes over.
// The stadium's big screens show the shootout; the best one is kept.
//
// The keeper is a whole figure (people.js) and what he saves is what his body reaches: as you strike he picks a
// spot (reading you, or guessing a side), and after a short reaction he dives for it, his body rolling over toward
// that side and flying out with both arms stretched past his head. Each frame the ball is tested against where his
// gloves, head, body and legs actually are, so a keeper who went the wrong way cannot save it, one who stayed in the
// middle only stops what comes near him, and a hard shot can beat him before he is fully stretched.
//
// The game lives in the stadium's own frame (as buildings/arena.js builds it): the pitch runs along x, the goal is at
// x = 52.5 with its posts at z = ±3.72 and the bar at 2.44 m, the spot 11 m out; y is up from the turf's base.
import * as THREE from 'three';
import { GRAND, GROUND, A_BY } from '../fields.js';
import { records } from './records.js';
import { makeSound, tutorial } from './kit.js';
import { makePerson, pose, KITS } from './people.js';
import { ach } from '../achievements.js';

const [BX, BZ] = GRAND, RY = Math.atan2(GROUND[0] - BX, GROUND[1] - BZ);
const GOAL_X = 52.5, POST = 3.72, BAR = 2.44, SPOT = GOAL_X - 11, R = 0.11, G = 9.81, TURF = 0.16, KICKS = 5;
const KX = GOAL_X - 0.45, STRETCH = 2.05, DIVE_T = pose.DIVE_T; // the keeper's line; feet to fingertips with the arms up; how long a dive takes to full stretch
// the taker (right-footed): where he waits (a few steps back, off to his left of the ball, beside the camera's line of
// sight), where winding up walks him to, and where he plants to strike (his kicking foot meets the ball)
const TK0 = [SPOT - 2.4, -1.05], TK1 = [SPOT - 1.35, -0.7], // the taker waits two strides back, just left of the line of sight
     CB = 6.4, CH = 2.15; // the camera: far enough behind him that he is a figure in the scene, not a wall at the edge
const TKP = [SPOT - 0.45, -0.12];
const sstep = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export function createPenalties({ toast, onTask = () => {} }) {
  let S = null, root = null, ball, kp, keeper, reticle, taker, st = null;
  const tk = { x: TK0[0], z: TK0[1], sp: 0, mode: 'set', s: 0, dur: 0.35, x0: 0, z0: 0, fade: 1, mats: [] };
  const sound = makeSound();
  const hud = document.createElement('div'); hud.id = 'pens'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="pn-score">0</b><span class="pn-of"></span><span class="pn-best"></span></div>
    <div class="ck-balls mono pn-dots"></div><div class="ck-flash serif"></div>
    <div class="pn-power"><i></i></div>
    <div class="ck-hint mono small">Mouse or A D W S · aim &nbsp; hold Space or the mouse button · power, let go · shoot &nbsp; H · how to play &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Shootout over</span><h2 class="serif pn-end-t"></h2><p class="mono small pn-end-s"></p>
      <div class="ck-end-b"><button type="button" class="pn-again">Again · R</button><button type="button" class="pn-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  const $ = (c) => hud.querySelector(c);
  const tut = tutorial(hud, { flag: 'viyat-tut-pens', title: 'Penalties', steps: [
    { h: 'Penalties', p: '<p>Five kicks from the spot against the keeper, then sudden death: every goal counts until you miss. Your best shootout is kept and shown on the stadium\'s screens.</p>' },
    { h: 'Aim', p: '<p>Move the mouse, or use <kbd>A</kbd> <kbd>D</kbd> <kbd>W</kbd> <kbd>S</kbd> (or the arrows), to put the ring where you want the ball to go.</p><p>The corners are hardest to reach; the middle of the goal is where he stands.</p>' },
    { h: 'Shoot', p: '<p>Hold <kbd>Space</kbd> or the mouse button to build power, and let go to shoot. Harder gives him less time, but it is less exact, and past the red the ball climbs over the bar.</p>' },
    { h: 'The keeper', p: '<p>As you strike he guesses a side, or reads you (more often as the shootout goes on), and dives after a moment\'s reaction. He only saves what his gloves or body actually reach: send him the wrong way and it is in.</p><p><kbd>H</kbd> shows this again, <kbd>Esc</kbd> leaves.</p>' },
  ] });

  function build() {
    root = new THREE.Group(); root.name = 'penalties'; root.position.set(BX, A_BY, BZ); root.rotation.y = RY; S.scene.add(root);
    // the ball: white panels with dark patches, drawn once
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#1c1c1c'; for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const cx = i * 43 + (j % 2) * 21 + 10, cy = 20 + j * 44; x.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; x.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10); } x.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45 })); ball.castShadow = true; root.add(ball);
    // the keeper: kp is the dive's pivot at his feet (it rolls about the pitch's length, toward the side he dives);
    // the figure inside faces the kicker (-x), so his left hand is toward +z
    kp = new THREE.Group(); root.add(kp); keeper = makePerson(KITS.goalie, 0.42); keeper.g.rotation.y = -Math.PI / 2; kp.add(keeper.g);
    // the taker, in his own copies of the paints so he alone can fade when he would hide the ring or the ball
    taker = makePerson(KITS.taker, 0.63); root.add(taker.g);
    tk.mats = []; taker.g.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); tk.mats.push(...[].concat(o.material)); } });
    reticle = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 32), new THREE.MeshBasicMaterial({ color: 0xffb200, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })); reticle.rotation.y = -Math.PI / 2; root.add(reticle);
  }

  // ---------- a kick ----------
  // 'aim' (wind up with Space), 'flight', 'after' (a pause before the next)
  const K = { phase: 'aim', t: 0, ty: 1.0, tz: 0, power: 0, charging: false, p: new THREE.Vector3(), v: new THREE.Vector3(), result: null, done: false,
    dive: null, crouch: 0, shuffle: 0, touch: null, kt: 0, cross: [0, 1] };
  const fresh = () => ({ goals: 0, taken: 0, streak: 0, run: 0, dots: [], sudden: false, over: false });
  function publish(last) { records.setPens({ goals: st.goals, taken: st.taken, of: st.sudden ? 'sudden death' : `${KICKS}`, last }); drawHud(); }
  function ready() {
    tk.mode = 'set'; tk.s = 0;
    Object.assign(K, { phase: 'aim', t: 0, power: 0, charging: false, result: null, done: false, dive: null, touch: null });
    K.p.set(SPOT, TURF + R, 0); K.v.set(0, 0, 0); flash('');
  }
  // letting go: he runs in (two or three strides from wherever winding up took him) and the ball goes when his foot
  // meets it, under half a second later
  function shoot() {
    if (K.phase !== 'aim') return;
    K.pw = Math.max(0.15, K.power); K.phase = 'strike'; K.ss = 0; K.charging = false;
    tk.mode = 'run'; tk.s = 0; tk.x0 = tk.x; tk.z0 = tk.z; tk.dur = Math.min(0.42, 0.2 + Math.hypot(TKP[0] - tk.x, TKP[1] - tk.z) * 0.1);
  }
  // the ball leaves the spot (at the moment of contact)
  function launch() {
    if (K.phase !== 'aim' && K.phase !== 'strike') return;
    tk.mode = 'follow'; tk.s = 0;
    const pw = K.pw || Math.max(0.15, K.power), speed = 17 + pw * 15, rnd = Math.random;
    // the harder you hit it the less exact it is, and past 85 % it climbs
    const err = 0.12 + pw * 0.35, ty = K.ty + (rnd() - 0.5) * err + Math.max(0, pw - 0.85) * 9 * (0.6 + rnd() * 0.6), tz = K.tz + (rnd() - 0.5) * err * 1.4;
    const tf = (GOAL_X - SPOT) / speed;
    K.v.set(speed, (ty - (TURF + R) + 0.5 * G * tf * tf) / tf, tz / tf); K.phase = 'flight'; K.t = 0; K.kt = 0; K.charging = false; sound('kick');
    // the keeper's choice: he reads the shot more often as the shootout goes on (and more closely), otherwise he
    // guesses left, right or staying up. Where it will cross his line, from the strike:
    const tl = (KX - SPOT) / speed, cz = K.v.z * tl, cy = TURF + R + K.v.y * tl - 0.5 * G * tl * tl - TURF;
    K.cross = [cz, cy];
    const read = rnd() < Math.min(0.72, 0.28 + st.taken * 0.07), miss = Math.max(0.3, 1 - st.taken * 0.08);
    let az, ay;
    if (read) { az = cz + (rnd() - 0.5) * miss * 1.6; ay = THREE.MathUtils.clamp(cy + (rnd() - 0.5) * miss, 0.15, 2.3); }
    else { az = [-2.5, 0, 2.5][Math.floor(rnd() * 3)] + (rnd() - 0.5) * 0.8; ay = 0.25 + rnd() * 1.8; }
    plan(az, ay, THREE.MathUtils.clamp(0.24 - st.taken * 0.012, 0.13, 0.24) + rnd() * 0.06);
  }
  // the dive for a point (z across the goal, y up from the turf), after a reaction of react seconds. The body rolls
  // over by phi so that, feet to fingertips, it lines up with the point; the feet push off sideways for the rest.
  function plan(az, ay, react) {
    const side = Math.sign(az) || 1, dz = Math.abs(az);
    if (dz < 0.7) { // staying up he watches the real ball and goes for it, but only as far as a step and his arms reach
      const [cz, cy] = K.cross, z = K.shuffle + THREE.MathUtils.clamp(cz - K.shuffle, -1.05, 1.05);
      K.dive = { stay: true, side, az: z, ay: THREE.MathUtils.clamp(cy, 0.3, 2.3), react, phi: 0, zf: K.shuffle + THREE.MathUtils.clamp(cz - K.shuffle, -0.45, 0.45), yf: 0 }; return; }
    const yf = THREE.MathUtils.clamp(ay * 0.32 - 0.05, 0.1, 0.5), phi = Math.acos(THREE.MathUtils.clamp((ay - yf) / STRETCH, 0.06, 1));
    const zf = side * THREE.MathUtils.clamp(dz - STRETCH * Math.sin(phi), -0.2, 1.35);
    K.dive = { stay: false, side, az, ay, react, phi, zf, yf };
  }
  function settle(res) {
    if (K.done) return; K.done = true; K.result = res; K.phase = 'after'; K.t = 0; st.taken++;
    const goal = res === 'goal';
    if (goal) { st.goals++; st.run++; st.streak = Math.max(st.streak, st.run); sound('cheer'); } else { st.run = 0; sound(res === 'post' || res === 'bar' ? 'post' : 'groan'); if (res === 'post' || res === 'bar') sound('ooh'); }
    st.dots.push(goal ? '●' : '✕');
    flash({ goal: 'Goal!', saved: 'Saved!', post: 'Off the post', bar: 'Off the bar', over: 'Over the bar', wide: 'Wide' }[res], goal ? 'big' : 'out');
    dispatchEvent(new CustomEvent('viyat-cheer', { detail: { k: goal ? 1 : res === 'saved' ? 0.55 : 0 } })); // the stands rise
    if (goal && st.goals === 5) onTask('pens5');
    if (st.taken >= KICKS && !st.sudden) { st.sudden = true; if (goal) toast('Sudden death · every goal counts until you miss', { ms: 2800 }); }
    publish(goal ? 'GOAL' : res.toUpperCase());
    if (st.sudden && !goal) st.ending = true;
  }

  // ---------- the keeper: pose him for this moment, then say where his body is ----------
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3(), _l = new THREE.Vector3();
  let clock = 0;
  function poseKeeper(dt) {
    const P = keeper, T = P.begin(), D = K.dive;
    let zf = K.shuffle, yf = 0, phi = 0, side = 1, reachW = 0;
    if (K.phase === 'aim' || K.phase === 'strike') {
      // on his toes, shuffling a little along his line, sinking into his set as you wind up and run in
      K.crouch += ((K.charging || K.phase === 'strike' ? 1 : 0) - K.crouch) * Math.min(1, dt * 4);
      if (!K.charging) K.shuffle = Math.sin(clock * 1.3) * 0.25 * (1 - K.crouch);
      zf = K.shuffle; pose.gkSet(T, clock, K.crouch);
    } else if (D) {
      const td = K.kt - D.react;
      if (td < 0) { // the set-hop as the ball is struck
        pose.gkSet(T, 0, 1); T.lift = 0.09 * Math.sin(Math.PI * THREE.MathUtils.clamp(K.kt / D.react, 0, 1));
      } else if (D.stay) { // staying up: a step and the gloves to the ball
        const e = sstep(td / 0.25); zf = K.shuffle + (D.zf - K.shuffle) * e; pose.gkSet(T, 0, 1 - e * 0.6); reachW = e;
        if (D.ay > 1.9) T.lift = 0.3 * Math.sin(Math.PI * THREE.MathUtils.clamp(td / 0.6, 0, 1));
      } else { // the dive: off the near foot, roll over toward the side, fly out, stretch, come down on his side, get up
        const r = pose.dive(T, P, D, td, K.shuffle); side = r.side; phi = r.phi; zf = r.zf; yf = r.yf; reachW = r.reach;
      }
    } else pose.gkSet(T, clock, 0);
    // (getting up between kicks is eased; the dive itself is followed exactly, since the save test reads it)
    if (K.phase === 'aim' || K.phase === 'strike') { const e = Math.min(1, dt * 6); kp.position.lerp(_l.set(KX, TURF + yf, zf), e); kp.rotation.x += (side * phi - kp.rotation.x) * e; }
    else { kp.position.set(KX, TURF + yf, zf); kp.rotation.set(side * phi, 0, 0); }
    // the gloves go for his chosen point (as far as his arms allow), a hand's width apart
    if (D && reachW > 0) {
      kp.updateMatrixWorld(true);
      for (const [s, o] of [['L', 0.1], ['R', -0.1]]) {
        keeper.g.worldToLocal(root.localToWorld(_w.set(KX - 0.15, TURF + D.ay + (D.stay ? 0 : o * 0.5), D.az + o)));
        P.reach(s, _w.x, _w.y, _w.z, [s === 'L' ? 1 : -1, -0.6, -0.4], reachW);
      }
    }
    P.end(K.phase === 'aim' ? Math.min(1, dt * 10 + 0.05) : D && K.kt > D.react ? 0.5 : Math.min(1, dt * 14 + 0.05));
  }
  // the parts of him that can stop a ball, in the stadium's frame: [a, b, radius] capsules (a point when a = b)
  function bodyParts() {
    kp.updateMatrixWorld(true);
    const j = keeper.j, at = (o, x = 0, y = 0, z = 0) => root.worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z)));
    return [
      [at(j.haL, 0, -0.08), at(j.haL, 0, -0.08), 0.14], [at(j.haR, 0, -0.08), at(j.haR, 0, -0.08), 0.14], // the gloves
      [at(j.elL), at(j.haL), 0.07], [at(j.elR), at(j.haR), 0.07], // forearms
      [at(j.head, 0, 0.075, 0.01), at(j.head, 0, 0.075, 0.01), 0.13], // the head
      [at(j.hips), at(j.chest, 0, 0.22), 0.18], // the body
      [at(j.thL), at(j.ftL), 0.1], [at(j.thR), at(j.ftR), 0.1], // the legs
    ];
  }
  // the nearest distance from point p to the segment a-b
  const segDist = (p, a, b) => { _a.subVectors(b, a); const l2 = _a.lengthSq(); const t = l2 ? THREE.MathUtils.clamp(_b.subVectors(p, a).dot(_a) / l2, 0, 1) : 0; return _b.copy(a).addScaledVector(_a, t).distanceTo(p); };
  const _prev = new THREE.Vector3(), _s = new THREE.Vector3();
  function touches(from, to) {
    const parts = bodyParts();
    for (let i = 1; i <= 6; i++) { _s.lerpVectors(from, to, i / 6); for (const [a, b, r] of parts) if (segDist(_s, a, b) < r + R) return _s.clone(); }
    return null;
  }

  // ---------- each frame ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), keys = new Set(); let mouse = null;
  const world = (x, y, z, v) => v.set(x, y, z).applyMatrix4(root.matrixWorld);
  function frame(dt, s) {
    if (!st) return; S = s; dt = Math.min(dt, 0.05); root.updateMatrixWorld();
    const live = !tut.isOpen; if (!live) { dt = 0; keys.clear(); K.charging = false; } // the tutorial pauses play
    K.t += dt; K.kt += dt; clock += dt; // K.kt: time since the kick, the keeper's clock
    if (K.phase === 'aim') {
      const ax = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), ay = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      if (ax || ay) { K.tz += ax * dt * 3.2; K.ty += ay * dt * 2.2; mouse = null; } else if (mouse && live) { K.tz += (mouse[0] - K.tz) * Math.min(1, dt * 12); K.ty += (mouse[1] - K.ty) * Math.min(1, dt * 12); }
      K.tz = THREE.MathUtils.clamp(K.tz, -POST - 0.6, POST + 0.6); K.ty = THREE.MathUtils.clamp(K.ty, 0.15, BAR + 0.5);
      if (K.charging) K.power = Math.min(1, K.power + dt / 1.1);
      poseKeeper(dt);
    } else if (K.phase === 'strike') { // the run-up: the ball waits on the spot for his foot
      K.ss += dt; poseKeeper(dt); if (K.ss >= tk.dur) launch();
    } else if (K.phase === 'flight') {
      _prev.copy(K.p); const px = K.p.x; K.v.y -= G * dt; K.p.addScaledVector(K.v, dt);
      if (K.p.y < TURF + R) { K.p.y = TURF + R; K.v.y *= -0.5; K.v.x *= 0.8; K.v.z *= 0.8; }
      poseKeeper(dt);
      // does it meet him? the ball's path this frame against where his gloves and body are now
      if (dt > 0 && K.p.x > KX - 1.2 && _prev.x < GOAL_X && Math.abs(K.p.z) < POST + 0.4 && K.p.y < BAR + 0.3) {
        const hit = touches(_prev, K.p);
        if (hit) { K.p.copy(hit); const sd = Math.sign(hit.z - kp.position.z) || 1; K.v.set(-Math.abs(K.v.x) * 0.28, Math.abs(K.v.y) * 0.35 + 1.8, K.v.z * 0.3 + sd * (2 + Math.random() * 3)); K.touch = hit; settle('saved'); }
      }
      if (px < GOAL_X && K.p.x >= GOAL_X && !K.done) { // the goal line
        const az = Math.abs(K.p.z);
        if (az < POST - R && K.p.y < BAR - R) settle('goal');
        else if (az < POST + R + 0.06 && az > POST - R - 0.06 && K.p.y < BAR) { K.v.x *= -0.4; K.v.z *= -0.6; settle('post'); }
        else if (az < POST && Math.abs(K.p.y - BAR) < R + 0.06) { K.v.x *= -0.4; K.v.y = -Math.abs(K.v.y) * 0.4; settle('bar'); }
        else settle(K.p.y >= BAR ? 'over' : 'wide');
      }
      if (K.t > 3 && !K.done) settle('wide');
    } else if (K.phase === 'after') {
      if (K.p.x > GOAL_X + 1.8 && K.result === 'goal') { K.v.multiplyScalar(0.1); K.p.x = GOAL_X + 1.8; } // in the net
      K.v.y -= G * dt; K.p.addScaledVector(K.v, dt); if (K.p.y < TURF + R) { K.p.y = TURF + R; K.v.y *= -0.4; K.v.x *= 0.85; K.v.z *= 0.85; }
      poseKeeper(dt);
      if (K.t > 2.2) { if (st.ending) return endShootout(); ready(); }
    } else poseKeeper(dt);
    poseTaker(dt);
    ball.position.copy(K.p); ball.rotation.z -= K.v.x * dt * 3;
    const pre = K.phase === 'aim' || K.phase === 'strike';
    reticle.visible = pre; reticle.position.set(GOAL_X - 0.05, K.ty, K.tz); reticle.scale.setScalar(1 + K.power * 0.8); reticle.material.color.set(K.power > 0.85 ? 0xff5a3a : 0xffd27a);
    $('.pn-power i').style.width = `${Math.round(K.power * 100)}%`; $('.pn-power').classList.toggle('hot', K.power > 0.85);
    // the camera: low behind the ball, looking at the goal; it follows the ball a little after the kick
    // (after the kick it moves up and in, but stays behind the taker and high enough to see the ball over him)
    const bz = THREE.MathUtils.clamp(K.p.z, -POST - 0.8, POST + 0.8); // (a wide one is followed only so far, keeping the goal and the taker in view)
    const follow = pre ? 0 : Math.min(1, K.t * 1.5), cl = Math.min(1, (dt || 0.016) * 5);
    world(SPOT - CB + follow * 1.8, TURF + CH + follow * 0.55, pre ? 0 : bz * 0.12 + follow * 0.35, _w); camPos.lerp(_w, cl); s.camera.position.copy(camPos);
    world(GOAL_X, 0.55, pre ? K.tz * 0.25 : bz * 0.4, _l); camLook.lerp(_l, Math.min(1, cl * 1.2)); s.camera.up.set(0, 1, 0); s.camera.lookAt(camLook);
    const dc = window.__dbg && window.__dbg.pens && window.__dbg.pens.cam; if (dc) { world(dc[0], dc[1], dc[2], s.camera.position); s.camera.lookAt(world(dc[3], dc[4], dc[5], _l)); } // tests: a fixed camera
    fadeTaker(dt, s.camera);
    if (s.astro) s.astro.visible = false;
  }

  // ---------- the taker: waiting, winding up, the run-up and strike, the follow-through, then his reaction ----------
  const lerpA = (a, b, e) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * e;
  let tkYaw = Math.PI / 2;
  function poseTaker(dt) {
    const P = taker, T = P.begin(), FWD = Math.PI / 2; let yaw = tkYaw, k = Math.min(1, dt * 10 + 0.05);
    if (tk.mode === 'set') {
      // waiting behind the ball; winding up he leans in and steps toward it (and between kicks he walks back here)
      const e = sstep(K.power), tx = TK0[0] + (TK1[0] - TK0[0]) * e, tz = TK0[1] + (TK1[1] - TK0[1]) * e;
      const dx = tx - tk.x, dz = tz - tk.z, d = Math.hypot(dx, dz), sp = Math.min(2.2, d * 4), stp = Math.min(d, sp * dt);
      if (d > 0.01) { tk.x += dx / d * stp; tk.z += dz / d * stp; }
      tk.sp += ((dt ? stp / dt : 0) - tk.sp) * Math.min(1, dt * 8);
      const back = dx < -0.05 && d > 0.6; // walking back after a kick: he faces the way he goes
      yaw = back ? Math.atan2(dx, dz) : Math.atan2(SPOT - tk.x, -tk.z);
      if (tk.sp > 0.25) { P.step(dt, tk.sp); pose.run(T, P.ph, tk.sp); }
      else { pose.idle(T, clock); const w = K.power;
        T.spine[0] += 0.08 + w * 0.22; T.neck[0] -= w * 0.15; T.knL[0] += w * 0.25; T.knR[0] += w * 0.35; T.thL[0] -= w * 0.1; T.thR[0] += w * 0.15; T.shL[2] += w * 0.25; T.shR[2] -= w * 0.25; }
    } else if (tk.mode === 'run') {
      // two or three quick strides on a curve in to the plant, the body coming round square to the goal
      tk.s += dt; const u = Math.min(1, tk.s / tk.dur), e = u * (1.25 - 0.25 * u), dist = Math.hypot(TKP[0] - tk.x0, TKP[1] - tk.z0);
      tk.x = tk.x0 + (TKP[0] - tk.x0) * e; tk.z = tk.z0 + (TKP[1] - tk.z0) * e; tk.sp = dist / tk.dur;
      yaw = lerpA(Math.atan2(TKP[0] - tk.x0, TKP[1] - tk.z0), FWD, sstep(u * 1.4 - 0.4));
      P.step(dt, Math.min(6, tk.sp)); pose.run(T, P.ph, Math.min(6, tk.sp));
      const kt = tk.s - (tk.dur - 0.17); // the backswing and the swing through, timed to meet the ball at launch
      if (kt > -0.06) P.mix((T2) => pose.kick(T2, pose.KICK * THREE.MathUtils.clamp(kt / 0.17, 0, 1)), sstep((kt + 0.06) / 0.1));
      k = 1;
    } else { // 'follow': through the ball and on a step, then his reaction once he sees where it went
      tk.s += dt; const f = sstep(tk.s / 0.6);
      tk.x = TKP[0] + 0.65 * f; tk.z = TKP[1] - 0.12 * f; yaw = FWD; tk.sp = 0;
      pose.kick(T, pose.KICK + (1 - pose.KICK) * Math.min(1, tk.s / 0.5));
      const res = K.result, r = res ? sstep((tk.s - 0.55) / 0.35) : 0;
      if (r > 0 && res === 'goal') { P.mix((T2) => pose.cheer(T2, clock), r); T.lift += 0.05 * Math.abs(Math.sin(clock * 7)) * r; }
      else if (r > 0) { // hands on his head
        P.mix((T2) => { pose.idle(T2, clock); set(T2, 'spine', -0.05); set(T2, 'neck', 0.12); }, r);
        P.reach('L', 0.11, 1.8, 0.02, [1, 0.3, -0.3], r); P.reach('R', -0.11, 1.8, 0.02, [-1, 0.3, -0.3], r);
      }
      k = tk.s < 0.5 ? 1 : Math.min(1, dt * 8 + 0.03);
    }
    tkYaw = tk.mode === 'set' ? lerpA(tkYaw, yaw, Math.min(1, dt * 6)) : yaw;
    P.g.position.set(tk.x, TURF, tk.z); P.g.rotation.y = tkYaw;
    P.end(k);
  }
  const set = (T, n, x = 0, y = 0, z = 0) => { T[n][0] = x; T[n][1] = y; T[n][2] = z; };
  // fade him out while he stands between the camera and the ring (aiming) or the ball (after the kick)
  const _cm = new THREE.Vector3(), _tg = new THREE.Vector3(), _pt = new THREE.Vector3();
  function fadeTaker(dt, cam) {
    root.worldToLocal(_cm.copy(cam.position));
    if (K.phase === 'aim' || K.phase === 'strike') _tg.set(GOAL_X, K.ty, K.tz); else _tg.copy(K.p);
    _a.subVectors(_tg, _cm); const l2 = _a.lengthSq(); let dmin = 9;
    for (const y of [0.9, 1.3, 1.65, 1.95]) {
      _pt.set(tk.x, TURF + y, tk.z); const t = _b.subVectors(_pt, _cm).dot(_a) / l2;
      if (t > 0 && t < 1) dmin = Math.min(dmin, _b.copy(_cm).addScaledVector(_a, t).distanceTo(_pt));
    }
    if (_pt.set(tk.x, _cm.y, tk.z).distanceTo(_cm) < 0.9) dmin = 0;
    const target = THREE.MathUtils.clamp((dmin - 0.3) / 0.4, 0.35, 1);
    tk.fade += (target - tk.fade) * Math.min(1, (dt || 0.016) * 12);
    const op = tk.fade > 0.985 ? 1 : tk.fade, tr = op < 1;
    for (const m of tk.mats) { m.opacity = op; if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } }
  }

  // ---------- the HUD ----------
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { void f.offsetWidth; f.classList.add('go'); } }
  function drawHud() {
    $('.pn-score').textContent = `${st.goals} goal${st.goals === 1 ? '' : 's'}`;
    $('.pn-of').textContent = st.sudden ? `sudden death · kick ${st.taken + 1}` : `kick ${Math.min(st.taken + 1, KICKS)} of ${KICKS}`;
    const b = records.pensBest; $('.pn-best').textContent = b ? `best ${b.goals}` : '';
    const d = $('.pn-dots'); d.textContent = ''; for (const o of st.dots.slice(-12)) { const i = document.createElement('i'); i.textContent = o; i.className = o === '●' ? 'b' : 'w'; d.append(i); }
  }
  function endShootout() {
    st.over = true; K.phase = 'over'; reticle.visible = false;
    dispatchEvent(new CustomEvent('viyat-game-end', { detail: { game: 'pens', v: st.goals, text: `${st.goals} from ${st.taken}` } })); // for a head-to-head (Together)
    const better = records.finishPens({ goals: st.goals, taken: st.taken, streak: st.streak });
    if (st.goals >= 8) onTask('pens8'); if (st.goals >= 10) ach('tenpens'); onTask('pens'); // pens: any shootout taken to the end (for missions)
    $('.ck-end').hidden = false; $('.pn-end-t').textContent = `${st.goals} from ${st.taken}`;
    $('.pn-end-s').textContent = `longest run of goals ${st.streak}${better ? ' · your best shootout' : ` · best ${records.pensBest.goals}`}`;
  }
  $('.pn-again').addEventListener('click', () => start(S));
  $('.pn-leave').addEventListener('click', () => stop());

  // ---------- input ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st || PASS.has(e.code)) return; e.stopImmediatePropagation(); e.preventDefault();
    if (tut.key(e)) return; // the tutorial has the keys while it shows
    keys.add(e.code);
    if (e.code === 'Escape') stop(); else if (e.code === 'Space' && !e.repeat && K.phase === 'aim') K.charging = true; else if (e.code === 'KeyH' && !e.repeat) { K.charging = false; K.power = 0; tut.show(0); }
    else if (e.code === 'KeyR' && !e.repeat && st.over) start(S);
  }, true);
  addEventListener('keyup', (e) => { if (!st) return; keys.delete(e.code); if (e.code === 'Space' && K.charging) shoot(); }, true);
  addEventListener('blur', () => { keys.clear(); K.charging = false; });
  hud.addEventListener('pointerdown', (e) => { if (tut.isOpen || e.target.closest('button, .tut')) return; if (K.phase === 'aim') K.charging = true; });
  hud.addEventListener('pointerup', () => { if (K.charging && !tut.isOpen) shoot(); });
  hud.addEventListener('pointermove', (e) => { mouse = [(e.clientX / innerWidth - 0.5) * 2 * (POST + 0.6), THREE.MathUtils.clamp((0.62 - e.clientY / innerHeight) * 6 + 1.2, 0.15, BAR + 0.5)]; });

  // ---------- start and stop ----------
  let saved = null;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) root.removeFromParent(); build(); }
    root.visible = true; if (!saved) saved = s.st.pos.clone();
    st = fresh(); ready(); K.tz = 0; K.ty = 1.0; K.crouch = 0; K.shuffle = 0; keys.clear();
    if (kp) { kp.position.set(KX, TURF, 0); kp.rotation.set(0, 0, 0); }
    tk.x = TK0[0]; tk.z = TK0[1]; tk.sp = 0; tk.fade = 1; tkYaw = Math.atan2(SPOT - tk.x, -tk.z);
    root.updateMatrixWorld(); world(SPOT - CB, TURF + CH, 0, camPos); world(GOAL_X, 0.55, 0, camLook);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing'); publish('');
    if (window.__dbg) window.__dbg.pens = { K, keeper, plan, shoot, kick: launch, taker, tk, tut, bodyParts: () => bodyParts().map(([a, b, r]) => [a.toArray().map((v) => +v.toFixed(2)), b.toArray().map((v) => +v.toFixed(2)), r]), get st() { return st; } }; // tests only
    sound('bed'); // the stands' murmur
    tut.maybe();
    toast('Penalties in the Grand Arena · five, then sudden death', { ms: 2600 });
  }
  function stop() {
    if (!st) return; if (!st.over && st.taken) records.finishPens({ goals: st.goals, taken: st.taken, streak: st.streak }); else records.setPens(null);
    st = null; hud.hidden = true; document.body.classList.remove('playing'); if (root) root.visible = false; sound('bed-off');
    if (tut.isOpen) tut.close();
    if (S && saved) { S.st.pos.copy(saved); S.st.vel.set(0, 0, 0); } saved = null; if (S && S.astro) S.astro.visible = true;
  }
  // you can take penalties standing on the Grand Arena's pitch or its track
  const canPlay = (s) => {
    if (!s || s.key !== 'arena' || s.st.phase !== 'walk' || Math.abs(s.st.pos.y - A_BY) > 3) return false;
    const dx = s.st.pos.x - BX, dz = s.st.pos.z - BZ, c = Math.cos(RY), n = Math.sin(RY), lx = dx * c - dz * n, lz = dx * n + dz * c;
    return Math.abs(lz) < 47 && Math.abs(lx) < 42.2 + Math.sqrt(Math.max(0, 47 * 47 - lz * lz));
  };
  return { start, stop, frame, canPlay, get active() { return !!st; } };
}
