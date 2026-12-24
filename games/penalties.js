// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Penalties in the Grand Arena on The Arena: you take five from the spot at the stadium's east goal against a keeper
// who reads you better with every kick, then it is sudden death: every goal counts until you miss. Aim with the mouse
// or A D W S, hold Space (or the mouse button) to wind up and let go to shoot: too much power and it goes over.
// The stadium's big screens show the shootout; the best one is kept.
//
// The game lives in the stadium's own frame (as buildings/arena.js builds it): the pitch runs along x, the goal is at
// x = 52.5 with its posts at z = ±3.72 and the bar at 2.44 m, the spot 11 m out; y is up from the turf's base.
import * as THREE from 'three';
import { GRAND, GROUND, A_BY } from '../fields.js';
import { records } from './records.js';
import { figure, makeSound } from './kit.js';

const [BX, BZ] = GRAND, RY = Math.atan2(GROUND[0] - BX, GROUND[1] - BZ);
const GOAL_X = 52.5, POST = 3.72, BAR = 2.44, SPOT = GOAL_X - 11, R = 0.11, G = 9.81, TURF = 0.16, KICKS = 5;

export function createPenalties({ toast, onTask = () => {} }) {
  let S = null, root = null, ball, keeper, reticle, st = null;
  const sound = makeSound();
  const hud = document.createElement('div'); hud.id = 'pens'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="pn-score">0</b><span class="pn-of"></span><span class="pn-best"></span></div>
    <div class="ck-balls mono pn-dots"></div><div class="ck-flash serif"></div>
    <div class="pn-power"><i></i></div>
    <div class="ck-hint mono small">Mouse or A D W S · aim &nbsp; hold Space or the mouse button · power, let go · shoot &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Shootout over</span><h2 class="serif pn-end-t"></h2><p class="mono small pn-end-s"></p>
      <div class="ck-end-b"><button type="button" class="pn-again">Again · R</button><button type="button" class="pn-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  const $ = (c) => hud.querySelector(c);

  function build() {
    root = new THREE.Group(); root.name = 'penalties'; root.position.set(BX, A_BY, BZ); root.rotation.y = RY; S.scene.add(root);
    // the ball: white panels with dark patches, drawn once
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#1c1c1c'; for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const cx = i * 43 + (j % 2) * 21 + 10, cy = 20 + j * 44; x.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; x.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10); } x.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45 })); ball.castShadow = true; root.add(ball);
    keeper = figure(0x1a1a1a, 0xff8a1f); root.add(keeper);
    // gloves, so the dive reads
    for (const s of [-1, 1]) { const gl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9be04a, roughness: 0.6 })); gl.position.set(0, 1.55, s * 0.42); gl.name = 'glove'; keeper.add(gl); }
    reticle = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 32), new THREE.MeshBasicMaterial({ color: 0xffb200, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })); reticle.rotation.y = -Math.PI / 2; root.add(reticle);
  }

  // ---------- a kick ----------
  // 'aim' (wind up with Space), 'flight', 'after' (a pause before the next)
  const K = { phase: 'aim', t: 0, ty: 1.0, tz: 0, power: 0, charging: false, p: new THREE.Vector3(), v: new THREE.Vector3(), dive: 0, diveT: 0, kz: 0, result: null, done: false };
  const fresh = () => ({ goals: 0, taken: 0, streak: 0, run: 0, dots: [], sudden: false, over: false });
  function publish(last) { records.setPens({ goals: st.goals, taken: st.taken, of: st.sudden ? 'sudden death' : `${KICKS}`, last }); drawHud(); }
  function ready() {
    Object.assign(K, { phase: 'aim', t: 0, power: 0, charging: false, dive: 0, diveT: 0, kz: 0, result: null, done: false });
    K.p.set(SPOT, TURF + R, 0); K.v.set(0, 0, 0); flash('');
  }
  function shoot() {
    if (K.phase !== 'aim') return;
    const pw = Math.max(0.15, K.power), speed = 17 + pw * 15, rnd = Math.random;
    // the harder you hit it the less exact it is, and past 85 % it climbs
    const err = 0.12 + pw * 0.35, ty = K.ty + (rnd() - 0.5) * err + Math.max(0, pw - 0.85) * 9 * (0.6 + rnd() * 0.6), tz = K.tz + (rnd() - 0.5) * err * 1.4;
    const tf = (GOAL_X - SPOT) / speed;
    K.v.set(speed, (ty - (TURF + R) + 0.5 * G * tf * tf) / tf, tz / tf); K.phase = 'flight'; K.t = 0; K.charging = false; sound('kick');
    // the keeper: reads you more often as the shootout goes on, otherwise guesses; dives as you strike
    const read = rnd() < Math.min(0.72, 0.28 + st.taken * 0.07);
    K.dive = read ? THREE.MathUtils.clamp(tz + (rnd() - 0.5) * 1.2, -3.2, 3.2) : [-2.6, 0, 2.6][Math.floor(rnd() * 3)];
    K.diveUp = read ? ty : 1 + rnd(); K.diveT = 0.08 + rnd() * 0.12;
  }
  function settle(res) {
    if (K.done) return; K.done = true; K.result = res; K.phase = 'after'; K.t = 0; st.taken++;
    const goal = res === 'goal';
    if (goal) { st.goals++; st.run++; st.streak = Math.max(st.streak, st.run); sound('cheer'); } else { st.run = 0; sound(res === 'post' || res === 'bar' ? 'post' : 'groan'); }
    st.dots.push(goal ? '●' : '✕');
    flash({ goal: 'Goal!', saved: 'Saved!', post: 'Off the post', bar: 'Off the bar', over: 'Over the bar', wide: 'Wide' }[res], goal ? 'big' : 'out');
    if (goal && st.goals === 5) onTask('pens5');
    if (st.taken >= KICKS && !st.sudden) { st.sudden = true; if (goal) toast('Sudden death · every goal counts until you miss', { ms: 2800 }); }
    publish(goal ? 'GOAL' : res.toUpperCase());
    if (st.sudden && !goal) st.ending = true;
  }

  // ---------- each frame ----------
  const _w = new THREE.Vector3(), _l = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), keys = new Set(); let mouse = null;
  const world = (x, y, z, v) => v.set(x, y, z).applyMatrix4(root.matrixWorld);
  function frame(dt, s) {
    if (!st) return; S = s; dt = Math.min(dt, 0.05); K.t += dt; root.updateMatrixWorld();
    if (K.phase === 'aim') {
      const ax = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), ay = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      if (ax || ay) { K.tz += ax * dt * 3.2; K.ty += ay * dt * 2.2; mouse = null; } else if (mouse) { K.tz += (mouse[0] - K.tz) * Math.min(1, dt * 12); K.ty += (mouse[1] - K.ty) * Math.min(1, dt * 12); }
      K.tz = THREE.MathUtils.clamp(K.tz, -POST - 0.6, POST + 0.6); K.ty = THREE.MathUtils.clamp(K.ty, 0.15, BAR + 0.5);
      if (K.charging) K.power = Math.min(1, K.power + dt / 1.1);
    } else if (K.phase === 'flight') {
      const px = K.p.x; K.v.y -= G * dt; K.p.addScaledVector(K.v, dt);
      if (K.p.y < TURF + R) { K.p.y = TURF + R; K.v.y *= -0.5; K.v.x *= 0.8; K.v.z *= 0.8; }
      if (px < GOAL_X - 0.3 && K.p.x >= GOAL_X - 0.3) { // at the keeper's line: within reach of the dive?
        const reach = Math.abs(K.p.z - K.kz) < (K.dive ? 1.05 : 0.75) && K.p.y < (K.dive ? Math.max(1.4, K.diveUp + 0.5) : 2.35);
        if (reach && Math.abs(K.p.z) < POST + 0.3 && K.p.y < BAR + 0.2) { K.v.set(-K.v.x * 0.3, Math.abs(K.v.y) * 0.4 + 2, (Math.random() - 0.5) * 6); settle('saved'); }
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
      if (K.t > 2.2) { if (st.ending) return endShootout(); ready(); }
    }
    // the keeper: on his line, bouncing on his toes, then the dive
    const diving = K.phase !== 'aim' && K.t > K.diveT;
    const dk = diving ? Math.min(1, (K.t - K.diveT) / 0.42) : 0, ez = 1 - (1 - dk) ** 2;
    K.kz = K.dive * ez;
    keeper.position.set(GOAL_X - 0.3, TURF + (diving ? Math.sin(dk * Math.PI) * (K.dive ? 0.5 : 0.9) : Math.abs(Math.sin(K.t * 5)) * 0.06), K.kz);
    keeper.rotation.set(-Math.sign(K.dive) * ez * (K.dive ? 1.25 : 0), -Math.PI / 2, 0);
    ball.position.copy(K.p); ball.rotation.z -= K.v.x * dt * 3;
    reticle.visible = K.phase === 'aim'; reticle.position.set(GOAL_X - 0.05, K.ty, K.tz); reticle.scale.setScalar(1 + K.power * 0.8); reticle.material.color.set(K.power > 0.85 ? 0xff5a3a : 0xffd27a);
    $('.pn-power i').style.width = `${Math.round(K.power * 100)}%`; $('.pn-power').classList.toggle('hot', K.power > 0.85);
    // the camera: low behind the ball, looking at the goal; it follows the ball a little after the kick
    const follow = K.phase === 'aim' ? 0 : Math.min(1, K.t * 1.5);
    world(SPOT - 4.2 + follow * 3.5, TURF + 1.7, K.phase === 'aim' ? 0 : K.p.z * 0.3, _w); camPos.lerp(_w, Math.min(1, dt * 5)); s.camera.position.copy(camPos);
    world(GOAL_X, 0.55, K.phase === 'aim' ? K.tz * 0.25 : K.p.z * 0.5, _l); camLook.lerp(_l, Math.min(1, dt * 6)); s.camera.up.set(0, 1, 0); s.camera.lookAt(camLook);
    if (s.astro) s.astro.visible = false;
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
    const better = records.finishPens({ goals: st.goals, taken: st.taken, streak: st.streak });
    if (st.goals >= 8) onTask('pens8');
    $('.ck-end').hidden = false; $('.pn-end-t').textContent = `${st.goals} from ${st.taken}`;
    $('.pn-end-s').textContent = `longest run of goals ${st.streak}${better ? ' · your best shootout' : ` · best ${records.pensBest.goals}`}`;
  }
  $('.pn-again').addEventListener('click', () => start(S));
  $('.pn-leave').addEventListener('click', () => stop());

  // ---------- input ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st || PASS.has(e.code)) return; e.stopImmediatePropagation(); e.preventDefault(); keys.add(e.code);
    if (e.code === 'Escape') stop(); else if (e.code === 'Space' && !e.repeat && K.phase === 'aim') K.charging = true; else if (e.code === 'KeyR' && !e.repeat && st.over) start(S);
  }, true);
  addEventListener('keyup', (e) => { if (!st) return; keys.delete(e.code); if (e.code === 'Space' && K.charging) shoot(); }, true);
  addEventListener('blur', () => { keys.clear(); K.charging = false; });
  hud.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; if (K.phase === 'aim') K.charging = true; });
  hud.addEventListener('pointerup', () => { if (K.charging) shoot(); });
  hud.addEventListener('pointermove', (e) => { mouse = [(e.clientX / innerWidth - 0.5) * 2 * (POST + 0.6), THREE.MathUtils.clamp((0.62 - e.clientY / innerHeight) * 6 + 1.2, 0.15, BAR + 0.5)]; });

  // ---------- start and stop ----------
  let saved = null;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) root.removeFromParent(); build(); }
    root.visible = true; if (!saved) saved = s.st.pos.clone();
    st = fresh(); ready(); K.tz = 0; K.ty = 1.0; keys.clear();
    root.updateMatrixWorld(); world(SPOT - 4.2, TURF + 1.7, 0, camPos); world(GOAL_X, 0.55, 0, camLook);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing'); publish('');
    toast('Penalties in the Grand Arena · five, then sudden death', { ms: 2600 });
  }
  function stop() {
    if (!st) return; if (!st.over && st.taken) records.finishPens({ goals: st.goals, taken: st.taken, streak: st.streak }); else records.setPens(null);
    st = null; hud.hidden = true; document.body.classList.remove('playing'); if (root) root.visible = false;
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
