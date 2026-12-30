// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Archery in the Fort's courtyard on Ekatva: a target range down the courtyard's west side, shot in first person.
// Three ends of three arrows, at 18, 28 and 38 m. Aim with the mouse (or W A S D), hold the mouse button or Space to
// draw, let go to loose. The arrow flies under the world's gravity and is pushed by its wind (the planet's own wind,
// a little stronger or weaker and turned a little each end; the flag by the target and the dial show it), and sticks
// where it lands. Rings score 10 (the gold's middle) down to 1; the best total is kept.
//
// The range lives in the Fort's own frame (as buildings/ekatva.js builds it): its gate is at +z, the courtyard paving
// at y = 1.5; the shooting line is at z = 30 on x = -8 and you shoot toward -z.
import * as THREE from 'three';
import { FORT } from '../fields.js';
import { records } from './records.js';
import { tutorial } from './kit.js';
import { ach } from '../achievements.js';

const [FX, FZ] = FORT, RY = Math.atan2(-FX, -FZ), FY = 34, YC = 1.5;
const LX = -8, LZ = 30, EYE = 1.62, DIST = [18, 28, 38], ARROWS = 3, FACE = 0.61, BOSS = 0.66, TC = 1.3; // the face's radius (a 122 cm face), the boss, the gold's height
const RING = ['#f4f1e8', '#f4f1e8', '#1d1d1f', '#1d1d1f', '#2a7fc0', '#2a7fc0', '#d8352a', '#d8352a', '#f4c430', '#f4c430']; // 1 .. 10
const sstep = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// small sounds of its own: the string's twang and the thud into straw (or the knock on stone)
function makeBowSound() {
  let ac = null;
  return (kind) => { try {
    ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime;
    const env = (node, gain, dur, at = 0.003) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + at); g.gain.exponentialRampToValueAtTime(0.001, t + dur); node.connect(g).connect(ac.destination); };
    const noise = (dur, f, q, gain) => { const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; s.connect(bp); env(bp, gain, dur); s.start(t); };
    if (kind === 'loose') { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.25); env(o, 0.35, 0.3); o.start(t); o.stop(t + 0.32); noise(0.35, 2400, 0.7, 0.12); }
    if (kind === 'thud') { noise(0.16, 260, 1.2, 0.8); const o = ac.createOscillator(); o.frequency.value = 85; env(o, 0.5, 0.14); o.start(t); o.stop(t + 0.16); }
    if (kind === 'knock') noise(0.12, 1500, 2, 0.4);
    if (kind === 'draw') noise(0.6, 900, 3, 0.05);
  } catch {} };
}

export function createArchery({ toast, onTask = () => {} }) {
  let S = null, root = null, target = null, face = null, flag = null, vm = null, bow = null, held = null, cam = null;
  const sound = makeBowSound();
  const hud = document.createElement('div'); hud.id = 'archery'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="ar-score">0</b><span class="ar-of"></span><span class="ar-best"></span></div>
    <div class="ck-balls mono ar-dots"></div><div class="ck-flash serif"></div><i class="ar-dot"></i>
    <div class="ar-wind mono small"><canvas width="96" height="96"></canvas><span></span></div>
    <canvas class="ar-face" width="180" height="180"></canvas>
    <div class="pn-power ar-power"><i></i></div>
    <div class="ck-hint mono small">Mouse or W A S D · aim &nbsp; hold the mouse button or Space · draw, let go · loose &nbsp; H · how to play &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">Three ends shot</span><h2 class="serif ar-end-t"></h2><p class="mono small ar-end-s"></p>
      <div class="ck-end-b"><button type="button" class="ar-again">Again · R</button><button type="button" class="ar-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  if (!document.getElementById('archery-css')) { const c = document.createElement('style'); c.id = 'archery-css'; c.textContent = `
#archery { cursor: none; } #archery .ck-end, #archery .tut, #archery button { cursor: default; }
#archery .ar-dot { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px; background: rgba(255,178,0,0.9); border-radius: 50%; box-shadow: 0 0 0 1px rgba(0,0,0,0.5); pointer-events: none; }
#archery .ar-wind { position: absolute; left: 22px; bottom: 60px; display: grid; justify-items: center; gap: 4px; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); padding: 8px 10px; color: var(--dim, #B8B6B0); }
#archery .ar-face { position: absolute; right: 22px; top: 18px; width: 150px; height: 150px; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); }`; document.head.append(c); }
  const $ = (c) => hud.querySelector(c);
  const tut = tutorial(hud, { flag: 'viyat-tut-archery', title: 'Archery', steps: [
    { h: 'Archery', p: '<p>A target range in the Fort\'s courtyard. Three ends of three arrows: at 18, 28 and 38 metres. The gold\'s middle scores 10, the outer white ring 1. Your best total is kept.</p>' },
    { h: 'Draw and loose', p: '<p>Move the mouse (or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>) to aim: the dot is where you look. Hold the mouse button or <kbd>Space</kbd> to draw the bow, and let go to loose. A full draw flies fastest and flattest; hold it too long and your arms start to shake.</p>' },
    { h: 'Gravity and wind', p: '<p>The arrow drops on its way (aim higher the farther the target), and the wind pushes it sideways. The dial shows the wind across the range and its speed; the flag by the target shows it too. It changes a little each end.</p><p><kbd>H</kbd> shows this again, <kbd>Esc</kbd> leaves.</p>' },
  ] });

  // ---------- the range and the bow ----------
  const M = (o) => new THREE.MeshStandardMaterial(o);
  function faceTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = 256;
    x.fillStyle = '#d9c48c'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 10; i++) { const rr = r * (10 - i) / 10; x.fillStyle = RING[i]; x.beginPath(); x.arc(r, r, rr, 0, Math.PI * 2); x.fill(); x.strokeStyle = i === 2 || i === 3 ? '#e8e6e1' : '#1d1d1f'; x.lineWidth = 1.5; x.stroke(); }
    x.strokeStyle = '#1d1d1f'; x.lineWidth = 1; x.beginPath(); x.moveTo(r - 6, r); x.lineTo(r + 6, r); x.moveTo(r, r - 6); x.lineTo(r, r + 6); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function build() {
    root = new THREE.Group(); root.name = 'archery'; root.position.set(FX, FY, FZ); root.rotation.y = RY; S.scene.add(root);
    const wood = M({ color: 0x7a5132, roughness: 0.8 }), straw = M({ color: 0xc8ad6a, roughness: 1 }), paint = M({ color: 0xf2efe6, roughness: 0.7 });
    // the target: a straw boss on a three-legged stand, leaning back a little, the face pinned on it
    target = new THREE.Group(); root.add(target);
    face = new THREE.Group(); face.position.set(0, TC, 0); face.rotation.x = -0.2; target.add(face);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(BOSS, BOSS, 0.3, 40), straw); boss.rotation.x = Math.PI / 2; boss.position.z = -0.15; boss.castShadow = boss.receiveShadow = true; face.add(boss);
    const fm = new THREE.Mesh(new THREE.CircleGeometry(FACE, 64), M({ map: faceTexture(), roughness: 0.85 })); fm.position.z = 0.002; face.add(fm);
    for (const [x, z, a] of [[-0.55, 0.15, 0.12], [0.55, 0.15, -0.12]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.2, 0.07), wood); l.position.set(x, 1.0, z); l.rotation.set(-0.2, 0, a); target.add(l); }
    { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.07), wood); l.position.set(0, 0.95, -0.55); l.rotation.x = 0.42; target.add(l); }
    { const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.08), wood); b.position.set(0, 0.62, 0.0); target.add(b); }
    // a distance board and the wind flag beside the target
    flag = new THREE.Group(); flag.position.set(1.9, 0, 0); target.add(flag);
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 3.2, 8), paint); p.position.y = 1.6; flag.add(p); }
    const fg = new THREE.PlaneGeometry(0.7, 0.42, 8, 2); fg.translate(0.35, 0, 0);
    const cloth = new THREE.Mesh(fg, M({ color: 0xffb200, roughness: 0.9, side: THREE.DoubleSide })); cloth.position.y = 2.95; flag.add(cloth); flag.userData.cloth = cloth; flag.userData.base = fg.attributes.position.array.slice();
    // the shooting line: a white line across the paving and a rack for the arrows
    { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 0.012, 0.08), paint); m.position.set(LX, YC + 0.008, LZ - 0.5); root.add(m); }
    { const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.12), wood); r.position.set(LX + 1.4, YC + 0.4, LZ + 0.1); root.add(r); }
    // the bow and arms, in the camera's frame (moved to the camera each frame): x right, y up, -z ahead
    vm = new THREE.Group(); vm.name = 'archery-vm'; S.scene.add(vm);
    const suit = M({ color: 0xd9dbdc, roughness: 0.75 }), glove = M({ color: 0x26272a, roughness: 0.85 }), band = M({ color: 0xffb200, roughness: 0.6 });
    const limb = M({ color: 0x2b2c2f, roughness: 0.45, metalness: 0.2 }), riser = M({ color: 0x6b4a2e, roughness: 0.55 }), shaft = M({ color: 0x3a3b3d, roughness: 0.5 }), fletch = M({ color: 0xffb200, roughness: 0.8, side: THREE.DoubleSide });
    bow = new THREE.Group(); bow.position.set(-0.06, -0.12, -0.66); bow.rotation.z = 0.12; vm.add(bow);
    bow.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.05), riser));
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BufferGeometry(), limb); m.userData.side = s; bow.add(m); }
    const str = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: 0xe8e6e1 })); bow.add(str); bow.userData.str = str;
    // the nocked arrow: a shaft with a point and three vanes, along -z from the nock
    held = arrowMesh(shaft, fletch); bow.add(held);
    // the left arm reaches to the grip, the right hand holds the string
    const arm = (len, r, mat) => { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.userData.L = len + 2 * r; return m; };
    const armL = arm(0.5, 0.045, suit); vm.add(armL); const cuffL = arm(0.02, 0.05, band); vm.add(cuffL); const handL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.07), glove); bow.add(handL); handL.position.set(-0.012, -0.02, 0.012);
    const armR = arm(0.34, 0.05, suit); vm.add(armR); const handR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.09), glove); vm.add(handR);
    vm.userData = { armL, cuffL, armR, handR };
    vm.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 2; } });
    cam = S.camera;
  }
  function arrowMesh(shaft, fletch) {
    const g = new THREE.Group();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.76, 6), shaft); s.rotation.x = Math.PI / 2; s.position.z = -0.38; g.add(s);
    const p = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.035, 6), M({ color: 0xb8bcc0, metalness: 0.9, roughness: 0.3 })); p.rotation.x = -Math.PI / 2; p.position.z = -0.775; g.add(p);
    for (let k = 0; k < 3; k++) { const v = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.016), fletch); v.position.z = -0.06; v.rotation.set(0, Math.PI / 2, k * Math.PI * 2 / 3); v.position.x = Math.cos(k * Math.PI * 2 / 3 + Math.PI / 2) * 0; g.add(v); v.translateY(0.009); }
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.014, 6), M({ color: 0xffb200 })); n.rotation.x = Math.PI / 2; g.add(n);
    return g;
  }
  // the bow's limbs and string for a draw from 0 to 1 (bow frame: y up, the archer at +z)
  const NOCK0 = 0.2, PULL = 0.5;
  function shapeBow(d) {
    const tipY = 0.74 - 0.05 * d, tipZ = 0.16 + 0.1 * d;
    for (const m of bow.children) if (m.userData.side) {
      const s = m.userData.side, pts = [];
      for (let i = 0; i <= 10; i++) { const u = i / 10; const y = 0.17 + (tipY - 0.17) * u; let z = tipZ * Math.pow(u, 1.7); if (u > 0.85) z -= (u - 0.85) * 0.25; pts.push(new THREE.Vector3(0, s * y, z)); }
      m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 6); m.userData.tip = pts[10];
    }
    const a = bow.userData.str.geometry.attributes.position, nz = NOCK0 + PULL * d, tz = tipZ - 0.0375;
    a.setXYZ(0, 0, tipY - 0.01, tz); a.setXYZ(1, 0, 0.0, nz); a.setXYZ(2, 0, -tipY + 0.01, tz); a.needsUpdate = true; bow.userData.str.geometry.computeBoundingSphere();
    held.position.set(0.0, 0.0, nz); // the nock on the string
  }

  // ---------- an end, an arrow ----------
  const A = { yaw: 0, pitch: 0.02, draw: 0, drawing: false, full: 0, phase: 'aim', t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), fly: null };
  const wind = new THREE.Vector2(); // across the range (x) and along it (z), in m/s, in the fort's frame
  let st = null, stuck = [];
  const fresh = () => ({ end: 0, arrow: 0, score: 0, ends: [[], [], []], hits: [], tens: 0, over: false });
  const g = () => (S ? S.gravity : 1.08) * 9.81;
  function setEnd(e) {
    const d = DIST[e]; target.position.set(LX, YC, LZ - d); target.rotation.y = 0;
    for (const a of stuck) a.removeFromParent(); stuck = []; st.hits = [];
    // the planet's wind (its own direction, in the fort's frame), a little stronger or weaker and turned a little
    const W = S.W || {}, wd = W.windDir || [1, 0], base = (W.wind ?? 0.4) * 8, a0 = Math.atan2(wd[1], wd[0]) + RY + (Math.random() - 0.5) * 1.2;
    const sp = Math.max(0.6, base * (0.55 + Math.random() * 0.8)); wind.set(Math.cos(a0) * sp, Math.sin(a0) * sp);
    A.yaw = 0; A.pitch = 0.02 + d * 0.0004; drawFace(); drawWind(); publish();
  }
  function publish() {
    $('.ar-score').textContent = `${st.score}`;
    $('.ar-of').textContent = st.over ? 'done' : `end ${st.end + 1} of 3 · ${DIST[st.end]} m · arrow ${Math.min(st.arrow + 1, ARROWS)} of ${ARROWS}`;
    const b = records.gameBest('archery'); $('.ar-best').textContent = b ? `best ${b.v}` : '';
    const d = $('.ar-dots'); d.textContent = ''; for (const e of st.ends) for (const v of e) { const i = document.createElement('i'); i.textContent = v ? String(v) : 'M'; i.className = v >= 9 ? 'b' : v ? '' : 'w'; d.append(i); }
  }
  function loose() {
    if (A.phase !== 'aim' || A.draw < 0.2) { A.drawing = false; A.draw = 0; return; }
    const d = A.draw, speed = 22 + 38 * Math.pow(d, 1.3); // m/s (a full draw: 60)
    root.updateMatrixWorld(); const eye = new THREE.Vector3(LX, YC + EYE - 0.08, LZ - 0.4), dir = aimDir(new THREE.Vector3());
    A.p.copy(eye).addScaledVector(dir, 0.3); A.v.copy(dir).multiplyScalar(speed); A.phase = 'fly'; A.t = 0; A.drawing = false; A.relax = d; A.draw = 0;
    const m = arrowMesh(held.children[0].material, held.children[2].material); root.add(m); A.fly = m; orient(m, A.p, A.v);
    held.visible = false; sound('loose');
  }
  const aimDir = (v) => v.set(Math.sin(A.yaw) * Math.cos(A.pitch), Math.sin(A.pitch), -Math.cos(A.yaw) * Math.cos(A.pitch));
  const _q = new THREE.Quaternion(), _f = new THREE.Vector3(0, 0, -1), _n = new THREE.Vector3();
  function orient(m, p, v) { m.position.copy(p); m.quaternion.setFromUnitVectors(_f, _n.copy(v).normalize()); }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3(), _inv = new THREE.Matrix4();
  function settle(score, at) {
    A.phase = 'after'; A.t = 0; st.ends[st.end].push(score); st.score += score; st.arrow++; if (score === 10) { st.tens++; onTask('archery10'); if (st.tens === 3) ach('golds'); }
    if (at) st.hits.push(at); drawFace();
    flash(score ? String(score) : 'Miss', score >= 9 ? 'big' : score ? '' : 'out'); publish();
  }

  // ---------- each frame ----------
  const keys = new Set(); let mouse = null, clock = 0;
  function frame(dt, s) {
    if (!st) return; S = s; dt = Math.min(dt, 0.05); clock += dt; root.updateMatrixWorld();
    const live = !tut.isOpen && !st.over; if (!live) { keys.clear(); A.drawing = false; }
    const pdt = live ? dt : 0;
    // aim: the mouse sets it directly, the keys nudge it; the hold sways a little, more after a few seconds at full draw
    const ax = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), ay = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    if (ax || ay) { A.yaw += ax * pdt * 0.18; A.pitch += ay * pdt * 0.12; mouse = null; } else if (mouse && live) { A.yaw += (mouse[0] - A.yaw) * Math.min(1, dt * 14); A.pitch += (mouse[1] - A.pitch) * Math.min(1, dt * 14); }
    A.yaw = THREE.MathUtils.clamp(A.yaw, -0.35, 0.35); A.pitch = THREE.MathUtils.clamp(A.pitch, -0.12, 0.3);
    if (A.phase === 'aim') { if (A.drawing) { A.draw = Math.min(1, A.draw + pdt / 0.9); if (A.draw >= 1) A.full += pdt; } else { A.draw = Math.max(0, A.draw - pdt * 3); A.full = 0; } }
    const shake = 0.0012 + Math.max(0, A.full - 3) * 0.004, sy = Math.sin(clock * 1.3) * shake + Math.sin(clock * 7.1) * shake * 0.4, sx = Math.cos(clock * 0.9) * shake * 0.8 + Math.sin(clock * 5.3) * shake * 0.35;
    const yaw0 = A.yaw, pit0 = A.pitch; A.yaw += sx; A.pitch += sy; // (the shot goes where you are pointing at that moment)
    if (A.phase === 'fly') {
      const F = A.fly; _a.copy(A.p);
      A.v.y -= g() * pdt; A.v.x += wind.x * 0.4 * pdt; A.v.z += wind.y * 0.4 * pdt; A.p.addScaledVector(A.v, pdt); A.t += pdt;
      orient(F, A.p, A.v);
      // into the face's plane? (in the face's own frame: the face at z = 0, the shooter's side +z)
      face.updateMatrixWorld(); _inv.copy(face.matrixWorld).invert();
      const p0 = _b.copy(root.localToWorld(_a.clone())).applyMatrix4(_inv), p1 = _c.copy(root.localToWorld(A.p.clone())).applyMatrix4(_inv);
      if (p0.z > 0 && p1.z <= 0) {
        const k = p0.z / (p0.z - p1.z), hx = p0.x + (p1.x - p0.x) * k, hy = p0.y + (p1.y - p0.y) * k, r = Math.hypot(hx, hy);
        if (r < BOSS) { // it sticks: into the face's frame, a third of its length in the straw
          face.attach(F); const dl = _n.copy(p1).sub(p0).normalize(); F.position.set(hx, hy, 0).addScaledVector(dl, 0.22 - 0.775); F.quaternion.setFromUnitVectors(_f, dl); // (its origin is the nock)
          F.scale.set(2.2, 2.2, 1); stuck.push(F); A.fly = null; sound('thud'); settle(r <= FACE ? Math.min(10, 10 - Math.floor(r / (FACE / 10))) : 0, [hx, hy]); // (fattened a little so they read from the line)
        }
      }
      if (A.fly && (A.p.y < YC + 0.02 || A.p.z < -36 || A.t > 4 || Math.abs(A.p.x - LX) > 16)) { // into the paving or past the range
        if (A.p.y < YC + 0.02) { A.p.y = YC + 0.02; orient(F, A.p, A.v); F.translateZ(0.5); stuck.push(F); } else F.removeFromParent();
        A.fly = null; sound('knock'); settle(0, null);
      }
    } else if (A.phase === 'after') {
      A.t += pdt;
      if (A.t > 1.6) {
        if (st.arrow >= ARROWS) { if (st.end === 0) onTask('archery1'); st.end++; st.arrow = 0; if (st.end >= DIST.length) return finish(); setEnd(st.end); flash(`${DIST[st.end]} m`); }
        A.phase = 'aim'; held.visible = true; publish();
      }
    }
    // the camera at the shooting line; it narrows a little as you come to full draw
    const eye = root.localToWorld(_a.set(LX, YC + EYE, LZ));
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(root.localToWorld(_b.set(LX, YC + EYE, LZ).add(aimDir(_c))));
    const fov = 55 - 18 * sstep(A.draw); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    A.yaw = yaw0; A.pitch = pit0;
    const dc = window.__dbg && window.__dbg.archery && window.__dbg.archery.cam; if (dc) { cam.position.copy(root.localToWorld(_a.set(dc[0], dc[1], dc[2]))); cam.lookAt(root.localToWorld(_b.set(dc[3], dc[4], dc[5]))); } // tests: a fixed camera
    // the bow comes up and the string back as you draw; after the loose the arm relaxes for a moment
    const d = A.phase === 'aim' ? A.draw : 0; shapeBow(d);
    vm.position.copy(cam.position); vm.quaternion.copy(cam.quaternion); vm.updateMatrixWorld();
    bow.position.set(-0.14 + 0.01 * d, -0.12 + 0.02 * d, -0.8); bow.rotation.z = 0.2 - 0.04 * d;
    if (A.phase !== 'aim') { const k = Math.max(0, 1 - A.t * 2); bow.position.z -= 0.03 * k; bow.rotation.x = 0.05 * k; } else bow.rotation.x = 0;
    bow.updateMatrixWorld();
    const U = vm.userData, grip = vm.worldToLocal(bow.localToWorld(_a.set(0, -0.02, 0.03))), sh = _b.set(-0.2, -0.4, -0.06);
    limbBetween(U.armL, sh, grip); limbBetween(U.cuffL, _c.copy(grip).lerp(sh, 0.1), _e.copy(grip).lerp(sh, 0.16));
    const nock = vm.worldToLocal(bow.localToWorld(_c.set(0, 0, NOCK0 + PULL * d))), shR = _b.set(0.26, -0.45, 0.2);
    U.handR.position.copy(nock).add(_n.set(0.01, -0.03, 0.03)); U.handR.quaternion.copy(bow.quaternion); limbBetween(U.armR, shR, U.handR.position);
    U.handR.visible = U.armR.visible = A.phase === 'aim' && d < 0.45; // (at full draw the hand is at the chin, out of sight)
    for (let k = 2; k < 5; k++) held.children[k].visible = d < 0.45;
    // the flag streams with the wind, flapping
    const ws = wind.length(), wa = Math.atan2(-wind.y, wind.x); flag.rotation.y = wa; const cl = flag.userData.cloth, pa = cl.geometry.attributes.position, b0 = flag.userData.base;
    for (let i = 0; i < pa.count; i++) { const x = b0[i * 3], droop = 1 - Math.min(1, ws / 6); pa.setY(i, b0[i * 3 + 1] - x * x * droop * 0.9); pa.setZ(i, Math.sin(x * 9 - clock * (4 + ws * 1.5)) * 0.05 * x * (0.3 + Math.min(1, ws / 4))); }
    pa.needsUpdate = true; cl.geometry.computeVertexNormals();
    $('.ar-power i').style.width = `${Math.round(A.draw * 100)}%`; $('.ar-power').classList.toggle('hot', A.full > 3);
    drawWind();
    if (s.astro) s.astro.visible = false;
  }
  // a capsule (made along z) from a to b
  const _d = new THREE.Vector3();
  function limbBetween(m, a, b) { m.position.copy(a).add(b).multiplyScalar(0.5); _q.setFromUnitVectors(_f, _d.copy(b).sub(a).normalize()); m.quaternion.copy(_q); m.scale.set(1, 1, a.distanceTo(b) / m.userData.L); }

  // ---------- the HUD ----------
  function drawWind() {
    const c = $('.ar-wind canvas'), x = c.getContext('2d'), w = c.width, r = w / 2 - 8; x.clearRect(0, 0, w, w);
    x.strokeStyle = '#3A3B3D'; x.lineWidth = 1; x.beginPath(); x.arc(w / 2, w / 2, r, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#B8B6B0'; x.font = '10px JetBrains Mono, monospace'; x.textAlign = 'center'; x.fillText('target', w / 2, 12);
    // up the dial is down the range (-z); the arrow shows where the wind blows to, relative to where you face
    const vx = wind.x * Math.cos(A.yaw) + wind.y * Math.sin(A.yaw), vz = -wind.x * Math.sin(A.yaw) + wind.y * Math.cos(A.yaw), sp = Math.hypot(vx, vz), k = Math.min(1, sp / 6) * r * 0.85 + 6;
    const ux = vx / (sp || 1), uy = vz / (sp || 1), cx = w / 2, cy = w / 2 + 4;
    x.strokeStyle = '#FFB200'; x.fillStyle = '#FFB200'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx - ux * k, cy - uy * k); x.lineTo(cx + ux * k, cy + uy * k); x.stroke();
    x.beginPath(); x.moveTo(cx + ux * (k + 6), cy + uy * (k + 6)); x.lineTo(cx + ux * k - uy * 6, cy + uy * k + ux * 6); x.lineTo(cx + ux * k + uy * 6, cy + uy * k - ux * 6); x.fill();
    const t = `wind ${wind.length().toFixed(1)} m/s`; const sp2 = $('.ar-wind span'); if (sp2.textContent !== t) sp2.textContent = t;
  }
  function drawFace() {
    const c = $('.ar-face'), x = c.getContext('2d'), w = c.width, r = w / 2 - 8; x.clearRect(0, 0, w, w);
    for (let i = 0; i < 10; i++) { x.fillStyle = RING[i]; x.beginPath(); x.arc(w / 2, w / 2, r * (10 - i) / 10, 0, Math.PI * 2); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.35)'; x.stroke(); }
    if (!st) return; st.hits.forEach(([hx, hy], i) => { const px = w / 2 + hx / FACE * r, py = w / 2 - hy / FACE * r; x.fillStyle = '#111214'; x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(px, py, 4.5, 0, Math.PI * 2); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.font = '10px JetBrains Mono, monospace'; x.fillText(String(i + 1), px + 6, py - 5); });
  }
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { void f.offsetWidth; f.classList.add('go'); } }
  function finish() {
    st.over = true; A.phase = 'over'; held.visible = false; publish();
    dispatchEvent(new CustomEvent('viyat-game-end', { detail: { game: 'archery', v: st.score, text: `${st.score} of 90` } })); // for a head-to-head (Together)
    const better = records.setGameBest('archery', st.score); if (st.score >= 50) onTask('archery50');
    $('.ck-end').hidden = false; $('.ar-end-t').textContent = `${st.score} of 90`;
    $('.ar-end-s').textContent = `ends ${st.ends.map((e) => e.reduce((a, b) => a + b, 0)).join(' · ')}${st.tens ? ` · ${st.tens} ten${st.tens > 1 ? 's' : ''}` : ''}${better ? ' · your best' : ` · best ${records.gameBest('archery').v}`}`;
  }
  $('.ar-again').addEventListener('click', (e) => { e.currentTarget.blur(); start(S); });
  $('.ar-leave').addEventListener('click', () => stop());

  // ---------- input ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  const pull = () => { if (A.phase === 'aim' && !A.drawing && st && !st.over) { A.drawing = true; sound('draw'); } };
  addEventListener('keydown', (e) => {
    if (!st || PASS.has(e.code)) return; e.stopImmediatePropagation(); e.preventDefault();
    if (tut.key(e)) return;
    keys.add(e.code);
    if (e.code === 'Escape') stop(); else if (e.code === 'Space' && !e.repeat) pull(); else if (e.code === 'KeyH' && !e.repeat) { A.drawing = false; A.draw = 0; tut.show(0); }
    else if (e.code === 'KeyR' && !e.repeat && st.over) start(S);
  }, true);
  addEventListener('keyup', (e) => { if (!st) return; keys.delete(e.code); if (e.code === 'Space' && A.drawing) loose(); }, true);
  addEventListener('blur', () => { keys.clear(); A.drawing = false; });
  hud.addEventListener('pointerdown', (e) => { if (tut.isOpen || e.target.closest('button, .tut, .ck-end')) return; pull(); });
  hud.addEventListener('pointerup', () => { if (A.drawing && !tut.isOpen) loose(); });
  // the pointer's place on the screen sets the aim (the middle of the screen looks straight down the range)
  hud.addEventListener('pointermove', (e) => { mouse = [(e.clientX / innerWidth - 0.5) * 0.6, (0.5 - e.clientY / innerHeight) * 0.36 + 0.06]; });

  // ---------- start and stop ----------
  let saved = null, fov0 = 60;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) { root.removeFromParent(); vm.removeFromParent(); } build(); }
    root.visible = vm.visible = true; if (!saved) { saved = s.st.pos.clone(); fov0 = s.camera.fov; }
    st = fresh(); A.phase = 'aim'; A.draw = 0; A.drawing = false; A.full = 0; held.visible = true; mouse = null; keys.clear(); setEnd(0);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing'); shapeBow(0);
    if (window.__dbg) window.__dbg.archery = { A, wind, loose, setEnd, tut, get st() { return st; }, aim(y, p) { A.yaw = y; A.pitch = p; mouse = null; }, draw(v) { A.drawing = true; A.draw = v; } }; // tests only
    tut.maybe(); toast('Archery at the Fort · three ends of three arrows', { ms: 2600 });
  }
  function stop() {
    if (!st) return; if (!st.over && st.arrow + st.end * ARROWS > 0 && st.end >= 1) records.setGameBest('archery', st.score);
    st = null; hud.hidden = true; document.body.classList.remove('playing'); if (root) { root.visible = false; vm.visible = false; } if (A.fly) { A.fly.removeFromParent(); A.fly = null; }
    if (tut.isOpen) tut.close();
    if (S) { S.camera.fov = fov0; S.camera.updateProjectionMatrix(); if (saved) { S.st.pos.copy(saved); S.st.vel.set(0, 0, 0); } if (S.astro) S.astro.visible = true; } saved = null;
  }
  return { start, stop, frame, get active() { return !!st; } };
}
