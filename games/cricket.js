// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Cricket at the Ground on The Arena: you bat at the crease of the real pitch, a bowling machine at the far end bowls
// two overs, nine fielders chase the ball, and the scoreboards round the ground (and the Grand Arena's screen) show
// the innings as it goes. Aim with A D or the arrows (or the mouse), hold Shift to go over the top, Space or a click to
// swing: timing is everything. Bowled or caught and you are out; three wickets end it early. A good innings is
// lettered on the Hall of Fame boards in the Pavilion.
//
// Everything is in the Ground's own frame: x across the pitch, z along it (the batter at +z, facing -z), y up from
// the ground's base height; the stumps stand at z = ±10.06 as in buildings/arena.js.
import * as THREE from 'three';
import { GROUND, A_GY } from '../fields.js';
import { records } from './records.js';
import { figure, makeSound } from './kit.js';

const [GX, GZ] = GROUND;
const OVERS = 2, WICKETS = 3, BALLS = OVERS * 6;
const STUMPS = 10.06, BAT_Z = 8.9, R_BALL = 0.06, G = 9.81;
const RX = 76 * 1.12, RZ = 76; // the boundary rope: an ellipse round the ground's centre
const POS = [ // fielders: [angle from straight down the ground (+ to the batter's right, +x), metres from the batter]
  [-22, 30], [22, 30], [-62, 32], [64, 30], [-100, 26], [98, 30], [-28, 66], [32, 64], [-150, 44], [180, 4.5], [-168, 8]];
const KEEPER = 9;

export function createCricket({ toast, onTask = () => {} }) {
  let S = null; // the surface being played on
  let root = null, ball, bat, batter, machine, machineLamp, aimLine, fielders = [];
  const hud = document.createElement('div'); hud.id = 'cricket'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="ck-score">0/0</b><span class="ck-ov">0.0 ov</span><span class="ck-tg"></span></div>
    <div class="ck-balls mono"></div><div class="ck-flash serif"></div><div class="ck-speed mono"></div>
    <div class="ck-hint mono small">A D / ← → or mouse · aim &nbsp; Shift · over the top &nbsp; Space or click · swing &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Innings over</span><h2 class="serif ck-end-t"></h2><p class="mono small ck-end-s"></p>
      <form class="ck-name" hidden><label class="mono small">Your name for the Hall of Fame</label><input maxlength="14" autocomplete="off" spellcheck="false"><button type="submit">Letter it</button></form>
      <div class="ck-end-b"><button type="button" class="ck-again">Bat again · R</button><button type="button" class="ck-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  const $ = (c) => hud.querySelector(c);

  const sound = makeSound();

  // ---------- the scene: ball, bat, you at the crease, the machine, the fielders, an aiming line ----------
  const L = (x, y, z, v = new THREE.Vector3()) => v.set(GX + x, A_GY + y, GZ + z);
  const turf = (x, z) => (S ? S.groundAt(GX + x, GZ + z, A_GY + 3) - A_GY : 0);
  function build() {
    root = new THREE.Group(); root.name = 'cricket'; S.scene.add(root);
    ball = new THREE.Mesh(new THREE.SphereGeometry(R_BALL, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.35, emissive: 0x3a0505 })); ball.castShadow = true; ball.scale.setScalar(1.7); root.add(ball); // drawn larger than it is, so it can be seen from the crease
    batter = figure(0x1f5a36); root.add(batter);
    bat = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0xd8b77a, roughness: 0.6 }); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.04), m); blade.position.y = -0.48; bat.add(blade);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x222222 })); h.position.y = -0.08; bat.add(h); }
    root.add(bat);
    machine = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.4 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), m); base.position.y = 0.45; machine.add(base);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.3, 12), m); arm.position.set(0, 1.4, 0.1); arm.rotation.x = -0.25; machine.add(arm);
      machineLamp = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 20), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb200, emissiveIntensity: 0 })); machineLamp.position.set(0, 2.02, 0.28); machineLamp.rotation.x = -0.25; machine.add(machineLamp);
      const plate = document.createElement('canvas'); plate.width = 256; plate.height = 64; const c = plate.getContext('2d'); c.fillStyle = '#ffb200'; c.font = 'bold 34px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('VIYAT-1', 128, 34);
      const tx = new THREE.CanvasTexture(plate); tx.colorSpace = THREE.SRGBColorSpace; const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); lab.position.set(0, 0.6, 0.46); machine.add(lab); }
    root.add(machine);
    fielders = POS.map(([a, d], i) => { const f = figure(i === KEEPER ? 0x7a1a1c : 0x23324a); root.add(f); const th = a * Math.PI / 180; return { f, home: [Math.sin(th) * d, STUMPS - Math.cos(th) * d], x: 0, z: 0 }; });
    aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 14), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false })); aimLine.rotation.x = -Math.PI / 2; root.add(aimLine);
  }
  function place() {
    L(0, turf(0, -STUMPS - 1.6), -STUMPS - 1.6, machine.position);
    L(0.42, turf(0.42, BAT_Z + 0.55), BAT_Z + 0.55, batter.position); batter.rotation.y = Math.PI / 2; // side-on, facing the off side
    for (const p of fielders) { p.x = p.home[0]; p.z = p.home[1]; L(p.x, turf(p.x, p.z), p.z, p.f.position); p.f.lookAt(L(0, turf(0, BAT_Z), BAT_Z)); p.f.rotation.x = p.f.rotation.z = 0; }
  }

  // ---------- the innings ----------
  let st = null;
  const fresh = () => ({ runs: 0, wkts: 0, balls: 0, extras: 0, sixes: 0, fours: 0, lastWkt: null, over: [], batter: (records.name || 'YOU').toUpperCase(), target: (records.best() || { runs: -1 }).runs + 1 });
  // a ball: 'wait' (the machine's lamp warms), 'flight' (to the batter), 'hit' (out in the field), 'dead' (a pause)
  const B = { phase: 'dead', t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), bounced: false, swingT: -1, aim: 0, loft: false, hitT: 0, fielded: null, done: false, crossed: false, speed: 0, result: '' };
  function publish(last) { records.setLive({ runs: st.runs, wkts: st.wkts, balls: st.balls, extras: st.extras, lastWkt: st.lastWkt, batter: st.batter, last }); drawHud(); }
  function nextBall() {
    if (st.balls >= BALLS || st.wkts >= WICKETS) return endInnings();
    Object.assign(B, { phase: 'wait', t: 0, bounced: false, swingT: -1, fielded: null, done: false, crossed: false, result: '' });
    for (const p of fielders) { p.x = p.home[0]; p.z = p.home[1]; }
    ball.visible = false; flash('');
  }
  function release() {
    const over = Math.floor(st.balls / 6), rnd = Math.random;
    const kmh = 105 + over * 12 + rnd() * 22; B.speed = kmh; const v = kmh / 3.6;
    const z0 = -STUMPS - 1.2, y0 = 2.05, zb = 1.5 + rnd() * 5.5; // where it pitches: short (1.5 m from the batter's crease … ) to full
    const wide = rnd() < 0.07, xEnd = wide ? (rnd() < 0.5 ? -1 : 1) * (1.25 + rnd() * 0.4) : (rnd() - 0.5) * 0.95; // the line at the stumps: about four in ten would hit them
    const t1 = (zb - z0) / v, vy = (R_BALL - y0 + 0.5 * G * t1 * t1) / t1;
    const tAll = (STUMPS - z0) / v * 1.08;
    B.p.set(0, y0, z0); B.v.set((xEnd - 0) / tAll, vy, v); B.phase = 'flight'; B.t = 0; B.wide = wide;
    ball.visible = true; sound('bowl'); $('.ck-speed').textContent = `${Math.round(kmh)} km/h`;
  }
  function swing() { if (B.phase === 'flight' && B.swingT < 0) { B.swingT = B.t; } else if (B.phase === 'wait' || B.phase === 'flight') { /* one swing a ball */ } }
  function contact(quality) {
    const rnd = Math.random; sound('hit');
    let dir, speed, elev;
    if (quality < 0.22) { dir = Math.PI + (rnd() - 0.5) * 0.6; speed = 9 + rnd() * 8; elev = 0.12 + rnd() * 0.25; } // an edge, behind
    else { const err = (1 - quality) * (rnd() - 0.5) * 1.2; dir = B.aim + err; speed = 16 + quality * 26 + B.speed / 3.6 * 0.15; elev = B.loft ? 0.42 + rnd() * 0.25 : 0.05 + rnd() * 0.1; }
    const h = speed * Math.cos(elev);
    B.v.set(Math.sin(dir) * h, speed * Math.sin(elev), -Math.cos(dir) * h); B.phase = 'hit'; B.hitT = 0; B.bounced = false;
  }
  function settle(runs, kind) { // the ball is over: count it, say it, and bowl the next
    if (B.done) return; B.done = true; B.phase = 'dead'; B.t = 0;
    if (kind === 'wide') { st.runs += 1; st.extras += 1; st.over.push('wd'); flash('Wide'); publish('WIDE'); return; }
    st.balls++;
    if (kind === 'bowled' || kind === 'caught') { st.wkts++; st.lastWkt = st.runs; st.over.push('W'); flash(kind === 'bowled' ? 'Bowled!' : 'Caught!', 'out'); sound('wicket'); publish(kind.toUpperCase()); }
    else { st.runs += runs; if (runs === 6) { st.sixes++; onTask('six'); } if (runs === 4) st.fours++; st.over.push(runs ? String(runs) : '·');
      flash(runs === 6 ? 'Six!' : runs === 4 ? 'Four!' : runs ? `${runs} run${runs > 1 ? 's' : ''}` : kind === 'beaten' ? 'Beaten' : 'Dot ball', runs >= 4 ? 'big' : '');
      if (runs >= 4) sound('cheer'); publish(runs === 6 ? 'SIX' : runs === 4 ? 'FOUR' : String(runs)); }
    if (st.balls % 6 === 0 && st.balls < BALLS) setTimeout(() => { if (st) st.over = []; drawHud(); }, 1600);
  }

  // ---------- each frame ----------
  const _c = new THREE.Vector3(), _l = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let keys = new Set(), mouseAim = null;
  function frame(dt, s) {
    if (!st) return;
    S = s; dt = Math.min(dt, 0.05);
    // aim: keys turn it, the mouse sets it
    const turn = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (turn) { B.aim = THREE.MathUtils.clamp(B.aim + turn * dt * 1.6, -1.35, 1.35); mouseAim = null; } else if (mouseAim !== null) B.aim += (mouseAim - B.aim) * Math.min(1, dt * 10);
    B.loft = keys.has('ShiftLeft') || keys.has('ShiftRight');
    B.t += dt;
    if (B.phase === 'wait') { machineLamp.material.emissiveIntensity = (Math.sin(B.t * 18) > 0 ? 2.5 : 0.3) * Math.min(1, B.t / 0.6); if (B.t > 1.1) { machineLamp.material.emissiveIntensity = 0; release(); } }
    else if (B.phase === 'flight') {
      const prevZ = B.p.z; B.v.y -= G * dt; B.p.addScaledVector(B.v, dt);
      const gy = turf(B.p.x, B.p.z) + 0.09 + R_BALL; if (B.p.y < gy && B.v.y < 0) { B.p.y = gy; B.v.y *= -0.58; B.v.z *= 0.9; B.v.x += (Math.random() - 0.5) * 0.8; B.bounced = true; }
      if (prevZ < BAT_Z && B.p.z >= BAT_Z) { // the ball reaches the bat: was the swing timed, and could the bat reach it?
        B.crossed = true;
        if (B.wide && B.swingT < 0) { /* left alone */ }
        else if (B.swingT >= 0 && Math.abs(B.p.x - 0.1) < 0.95 && B.p.y < 1.7) {
          const sweet = B.swingT + 0.13, q = 1 - Math.abs(B.t - sweet) / 0.12;
          if (q > 0) { contact(q); return; }
        }
      }
      if (prevZ < STUMPS && B.p.z >= STUMPS) { if (Math.abs(B.p.x) < 0.13 + R_BALL && B.p.y < 0.72 + R_BALL) { settle(0, 'bowled'); return; } }
      if (B.p.z > STUMPS + 2.5) { settle(0, B.wide ? 'wide' : B.swingT >= 0 ? 'beaten' : 'dot'); return; }
    } else if (B.phase === 'hit') {
      B.hitT += dt;
      if (!B.fielded) {
        B.v.y -= G * dt; B.p.addScaledVector(B.v, dt);
        const gy = turf(B.p.x, B.p.z) + R_BALL;
        if (B.p.y < gy) { B.p.y = gy; if (B.v.y < -1.5) { B.v.y *= -0.38; B.v.x *= 0.72; B.v.z *= 0.72; } else { B.v.y = 0; const sp = Math.hypot(B.v.x, B.v.z), k = Math.max(0, sp - 4.5 * dt) / (sp || 1); B.v.x *= k; B.v.z *= k; } B.bounced = true; }
        if ((B.p.x / RX) ** 2 + (B.p.z / RZ) ** 2 >= 1) { settle(B.bounced ? 4 : 6); return; }
        // the fielders run to where the ball is going: an aerial ball to where it will come down, a ground ball to it
        let tx = B.p.x, tz = B.p.z;
        if (!B.bounced && B.v.y > -30) { const a = 0.5 * G, b = B.v.y, c = B.p.y - R_BALL, tl = (b + Math.sqrt(b * b + 4 * a * c)) / (2 * a); tx = B.p.x + B.v.x * tl; tz = B.p.z + B.v.z * tl; }
        let near = null, nd = 1e9;
        for (let i = 0; i < fielders.length; i++) { const f = fielders[i], d = Math.hypot(f.x - B.p.x, f.z - B.p.z); if (d < nd) { nd = d; near = f; } }
        for (const f of fielders) { const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), sp = (f === fielders[KEEPER] ? 4 : 7.2) * dt; if (d > 0.3) { f.x += dx / d * Math.min(sp, d); f.z += dz / d * Math.min(sp, d); } }
        if (near && nd < 1.4) {
          if (!B.bounced && B.p.y < 2.6) { settle(0, 'caught'); return; }
          if (B.p.y < 1.2) { B.fielded = near; B.fieldT = B.hitT; }
        }
        if (B.hitT > 9) { B.fielded = near; B.fieldT = B.hitT; }
      } else {
        // fielded: the throw comes in; the batters run while it does
        const f = B.fielded; B.p.set(f.x, turf(f.x, f.z) + 1.1, f.z);
        const throwT = Math.hypot(f.x, f.z - STUMPS) / 30;
        if (B.hitT > B.fieldT + 0.6) settle(Math.min(3, Math.floor((B.fieldT + throwT) / 3.1)));
      }
    } else if (B.phase === 'dead') { if (B.t > 1.9 && st && !st.over_) nextBall(); }

    // place things
    L(B.p.x, B.p.y, B.p.z, ball.position);
    for (const f of fielders) { L(f.x, turf(f.x, f.z), f.z, f.f.position); f.f.lookAt(_l.set(ball.position.x, f.f.position.y, ball.position.z)); }
    const sw = B.swingT >= 0 ? Math.min(1, (B.t - B.swingT) / 0.3) : 0, swingA = B.phase === 'flight' || B.phase === 'hit' ? Math.sin(sw * Math.PI * 0.95) : 0;
    L(0.2, turf(0.2, BAT_Z + 0.35) + 1.05, BAT_Z + 0.35, bat.position); bat.rotation.set(-0.3 - swingA * 1.4, B.aim * 0.5 + swingA * 1.8, 0.25);
    aimLine.visible = B.phase === 'wait' || B.phase === 'flight';
    L(Math.sin(B.aim) * 7.6, turf(0, BAT_Z) + 0.12, BAT_Z - Math.cos(B.aim) * 7.6, aimLine.position); aimLine.rotation.set(-Math.PI / 2, 0, -B.aim); aimLine.material.opacity = B.loft ? 0.6 : 0.32; aimLine.material.color.set(B.loft ? 0xff9a3a : 0xffd27a);
    // the camera: behind the stumps while the ball comes; up and following once it is hit
    const cam = s.camera;
    if (B.phase === 'hit' || (B.phase === 'dead' && B.hitT > 0 && B.t < 1.2 && B.result !== 'x')) {
      const bp = ball.position; _c.set(GX + B.p.x * 0.35, A_GY + 9 + Math.min(18, Math.hypot(B.p.x, B.p.z - STUMPS) * 0.25), GZ + STUMPS + 12 + B.p.z * 0.1); camPos.lerp(_c, Math.min(1, dt * 2.5)); camLook.lerp(bp, Math.min(1, dt * 5));
    } else { L(-1.25, turf(-1.25, STUMPS + 3.4) + 1.75, STUMPS + 3.4, _c); camPos.lerp(_c, Math.min(1, dt * 4)); L(0.15, 0.75, -4, _l); camLook.lerp(_l, Math.min(1, dt * 4)); B.hitT = 0; }
    cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camLook);
    if (s.astro) s.astro.visible = false;
  }

  // ---------- the HUD ----------
  let flashT = 0;
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); } clearTimeout(flashT); }
  function drawHud() {
    if (!st) return;
    $('.ck-score').textContent = `${st.runs}/${st.wkts}`;
    $('.ck-ov').textContent = `${Math.floor(st.balls / 6)}.${st.balls % 6} of ${OVERS} overs`;
    $('.ck-tg').textContent = st.target > 0 ? `Target ${st.target} (your best + 1)` : 'First innings: set the target';
    const b = $('.ck-balls'); b.textContent = ''; for (const o of st.over) { const i = document.createElement('i'); i.textContent = o; if (o === 'W') i.className = 'w'; if (o === '4' || o === '6') i.className = 'b'; b.append(i); }
  }
  function endInnings() {
    st.over_ = true; B.phase = 'over'; ball.visible = false; aimLine.visible = false;
    onTask('bat'); if (st.runs >= 30) onTask('thirty');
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

  // ---------- input: while batting the game's keys are the bat's ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st) return;
    if (e.target instanceof HTMLInputElement) { if (e.code === 'Escape') { e.target.blur(); } else return; }
    if (PASS.has(e.code)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Escape') stop();
    else if (e.code === 'Space' && !e.repeat) swing();
    else if (e.code === 'KeyR' && !e.repeat && st.over_) start(S);
  }, true);
  addEventListener('keyup', (e) => { keys.delete(e.code); }, true);
  addEventListener('blur', () => keys.clear());
  hud.addEventListener('pointerdown', (e) => { if (e.target.closest('button, input, form')) return; swing(); });
  hud.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) mouseAim = THREE.MathUtils.clamp((e.clientX / innerWidth - 0.5) * 2.7, -1.35, 1.35); });

  // ---------- start and stop ----------
  let saved = null;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) root.removeFromParent(); build(); }
    root.visible = true; place();
    if (!saved) saved = { pos: s.st.pos.clone() };
    st = fresh(); B.aim = 0; B.hitT = 0; keys.clear();
    L(-1.25, turf(-1.25, STUMPS + 3.4) + 1.75, STUMPS + 3.4, camPos); L(0.15, 0.75, -4, camLook);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing');
    publish(''); B.phase = 'dead'; B.t = 0.6;
    if (window.__dbg) window.__dbg.cricket = { B, get st() { return st; } }; // screenshot tests only
    toast('Cricket at the Ground · two overs, three wickets', { ms: 2600 });
  }
  function stop() {
    if (!st) return;
    if (!st.over_ && st.balls > 0) records.finish(inn()); else records.setLive(null);
    st = null; hud.hidden = true; document.body.classList.remove('playing'); if (root) root.visible = false;
    if (S && saved) { S.st.pos.copy(saved.pos); S.st.vel.set(0, 0, 0); } saved = null;
    if (S && S.astro) S.astro.visible = true;
  }
  // you can bat when you stand on the Ground, inside the rope
  const canPlay = (s) => s && s.key === 'arena' && s.st.phase === 'walk' && ((s.st.pos.x - GX) / RX) ** 2 + ((s.st.pos.z - GZ) / RZ) ** 2 < 1;
  return { start, stop, frame, canPlay, get active() { return !!st; } };
}
