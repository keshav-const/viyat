// The surface rover and its driving model. Throwaway sketch code.
// Six metal wheels on rocker-bogie suspension (each wheel follows the ground under it), a roll cage over two seats,
// a camera mast, a cargo deck. The physics: grip and braking follow gravity; wind pushes on it; small rocks are
// driven over, big ones and trees are hit; in water it wades, and in deep water it floats and drifts with the current.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, makeMaterials, Builder, label } from './parts.js';

const WHEEL_R = 0.5;
// x (side), z (along; forward is -Z), steering share (front +, rear −: four-wheel steering)
const WHEELS = [[-1.25, -1.75, 1], [1.25, -1.75, 1], [-1.25, 0.05, 0], [1.25, 0.05, 0], [-1.25, 1.7, -0.5], [1.25, 1.7, -0.5]];
const ROCKER = { z: -0.35, y: 0.98 }, BOGIE = { z: 0.88 };
export const SEAT = new THREE.Vector3(-0.42, 1.2, 0.0); // the driver's seat (its cushion top), in the rover's frame
// the steering wheel: hub centre, column tilt (about x; the wheel faces up and back at the driver), rim radius
export const WHEEL = { x: -0.42, y: 1.86, z: -0.52, tilt: -0.52, r: 0.19 };
const FW = 0.88; // the footwell floor
const GRIP = [Math.PI * 0.88, Math.PI * 0.12]; // where the hands hold the rim (angle from the wheel's right, counter-clockwise): a quarter to three
const WHEEL_TURN = 1.15; // the steering wheel's angle at full lock (rad)

let _mats = null;
// small canvas textures for the cockpit finishes
function tex(w, h, draw, rx = 1, ry = 1, srgb = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mats() {
  if (_mats) return _mats;
  const S = (o) => new THREE.MeshStandardMaterial(o);
  // brushed metal: fine streaks along one axis
  const brushed = tex(128, 128, (x, w, h) => { x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const v = 170 + Math.random() * 85; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 1); } }, 2, 2, true);
  // a diamond tread plate (bump)
  const tread = tex(64, 64, (x, w, h) => { x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8e8e8';
    for (const [cx, cy, r] of [[16, 16, 0.6], [48, 48, 0.6], [48, 16, -0.6], [16, 48, -0.6]]) { x.save(); x.translate(cx, cy); x.rotate(r); x.fillRect(-11, -2.5, 22, 5); x.restore(); } }, 14, 7);
  // seat fabric: quilted channels with a weave
  const quilt = tex(64, 64, (x, w, h) => { x.fillStyle = '#909090'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { const v = 120 + Math.random() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.fillStyle = '#3a3a3a'; for (let j = 0; j < h; j += 16) x.fillRect(0, j, w, 2); }, 3, 3);
  _mats = {
    accent: S({ color: 0xd93a2b, roughness: 0.5 }),
    rim: S({ color: 0x8d9296, roughness: 0.35, metalness: 0.9 }),
    grouser: S({ color: 0x55595d, roughness: 0.5, metalness: 0.8 }),
    fabric: S({ color: 0x232427, roughness: 0.95, bumpMap: quilt, bumpScale: 2.5 }),
    screen2: S({ color: 0x111111, emissive: 0x9fd6c8, emissiveIntensity: 0.6, roughness: 0.3 }),
    lightbar: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.34, 0.32) }),
    // the cockpit's finishes: white composite (MAT.white), dark grey trim, brushed metal, rubber, foam padding, tread plate
    trim: S({ color: 0x383b40, roughness: 0.62, metalness: 0.1 }),
    brushed: S({ color: 0xc4c8cc, map: brushed, roughness: 0.34, metalness: 0.9 }),
    rubber: S({ color: 0x1b1c1e, roughness: 0.92 }),
    pad: S({ color: 0x2e3035, roughness: 0.9, bumpMap: quilt, bumpScale: 1.2 }),
    tread: S({ color: 0xa4a8ac, roughness: 0.42, metalness: 0.85, bumpMap: tread, bumpScale: 3 }),
    harness: S({ color: 0xc8481e, roughness: 0.8 }),
    led: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    foot: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.18, 0.15) }), // footwell and dash light strips
  };
  return _mats;
}

// a metal wheel: an open rim with chevron grousers, flexure spokes and a cap (merged per material: five draw calls a wheel)
function wheel(side) {
  const M = mats(), W = new Builder();
  W.add(new THREE.CylinderGeometry(WHEEL_R - 0.03, WHEEL_R - 0.03, 0.38, 32, 1, true), M.rim, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [-0.19, 0.19]) W.add(new THREE.TorusGeometry(WHEEL_R - 0.03, 0.025, 6, 32), M.rim, x, 0, 0, 0, Math.PI / 2, 0);
  const blade = new THREE.BoxGeometry(0.21, 0.06, 0.035), N = 18, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const a = (i / N) * Math.PI * 2;
    q.setFromEuler(e.set(a, s * 0.45, 0, 'XYZ'));
    W.addM(blade, M.grouser, m.compose(new THREE.Vector3(s * 0.09, Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R), q, one));
  }
  W.add(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 16), MAT.darkAlu, 0, 0, 0, 0, 0, Math.PI / 2);
  for (let k = 0; k < 6; k++) W.add(new THREE.TorusGeometry(0.2, 0.014, 4, 10, Math.PI * 0.7), MAT.alu, 0, 0, 0, (k / 6) * Math.PI * 2, Math.PI / 2, 0);
  W.add(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 16), M.accent, side * 0.22, 0, 0, 0, 0, Math.PI / 2);
  return W.build();
}
// a unit beam, stretched between two points each frame (the suspension arms)
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8); beamGeo.rotateX(Math.PI / 2);
function beam(r, mat) { const m = new THREE.Mesh(beamGeo, mat); m.userData.r = r; m.castShadow = true; return m; }
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _zA = new THREE.Vector3(0, 0, 1);
function setBeam(m, a, b) {
  m.position.copy(a).add(b).multiplyScalar(0.5);
  _d.subVectors(b, a); const len = _d.length();
  m.quaternion.setFromUnitVectors(_zA, _d.divideScalar(Math.max(len, 1e-4)));
  m.scale.set(m.userData.r, m.userData.r, len);
}

// the cockpit screens: canvas textures redrawn a few times a second by poseRover
function makeScreens() {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { c, x: c.getContext('2d'), t, mat: new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1) }) }; };
  return { cluster: mk(512, 200), nav: mk(320, 208), t: 0, i: 0 };
}
const FONT = '"JetBrains Mono", ui-monospace, monospace';
function drawCluster(S, s, wheelA, night) {
  const { x, c, t } = S, W = c.width, H = c.height;
  x.fillStyle = '#060808'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#1d2a26'; x.lineWidth = 3; x.strokeRect(4, 4, W - 8, H - 8);
  // speed: a big readout with an arc gauge
  const kmh = Math.abs(s.speed) * 3.6, top = 72;
  x.lineWidth = 12; x.strokeStyle = '#1a1f1d'; x.beginPath(); x.arc(110, 112, 78, Math.PI * 0.8, Math.PI * 2.2); x.stroke();
  x.strokeStyle = kmh > 50 ? '#ff6a3a' : '#ffb21e'; x.beginPath(); x.arc(110, 112, 78, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * Math.min(1, kmh / top))); x.stroke();
  x.fillStyle = '#ffcf6a'; x.font = `700 58px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kmh.toFixed(0), 110, 106);
  x.fillStyle = '#8a7a52'; x.font = `500 17px ${FONT}`; x.fillText('KM/H', 110, 148);
  // gear and the steering bar
  const gear = s.float ? 'F' : s.speed < -0.3 ? 'R' : (s.thr || 0) > 0.05 || s.speed > 0.3 ? 'D' : 'N';
  x.fillStyle = '#d8efe6'; x.font = `700 40px ${FONT}`; x.fillText(gear, 256, 64);
  x.fillStyle = '#1a2420'; x.fillRect(196, 112, 120, 10); x.fillStyle = '#7fe0c0'; const k = wheelA / WHEEL_TURN; x.fillRect(256 + Math.min(0, k) * 60, 112, Math.abs(k) * 60, 10); x.fillStyle = '#d8efe6'; x.fillRect(255, 106, 2, 22);
  x.fillStyle = '#6e8a80'; x.font = `500 15px ${FONT}`; x.fillText('STEER', 256, 142);
  // heading, power, odometer
  const hdg = ((-s.yaw * 180 / Math.PI) % 360 + 360) % 360;
  x.textAlign = 'left'; x.fillStyle = '#d8efe6'; x.font = `600 26px ${FONT}`; x.fillText(`HDG ${hdg.toFixed(0).padStart(3, '0')}`, 340, 50);
  const pwr = Math.max(8, 97 - (s.odo || 0) / 300);
  x.fillStyle = '#1a2420'; x.fillRect(340, 80, 140, 14); x.fillStyle = pwr > 25 ? '#7fd68a' : '#ff6a3a'; x.fillRect(340, 80, 140 * pwr / 100, 14);
  x.fillStyle = '#6e8a80'; x.font = `500 15px ${FONT}`; x.fillText(`PWR ${pwr.toFixed(0)}%`, 340, 110);
  x.fillText(`ODO ${((s.odo || 0) / 1000).toFixed(2)} KM`, 340, 132);
  // warning lamps along the bottom
  const lamps = [['LAMP', night > 0.25, '#7fd68a'], ['BRAKE', s.brk > 0.3, '#ff4a30'], ['TILT', Math.abs(s.roll) > 0.22 || Math.abs(s.pitch) > 0.3, '#ffb21e'], ['FLOAT', s.float, '#7fe0c0'], ['IMPACT', s.bump > 0.2, '#ff4a30']];
  x.font = `600 14px ${FONT}`; x.textAlign = 'center';
  lamps.forEach(([n, on, col], i) => { const cx = 60 + i * 98; x.fillStyle = on ? col : '#151a18'; x.fillRect(cx - 40, 168, 80, 22); x.fillStyle = on ? '#060808' : '#3a4642'; x.fillText(n, cx, 180); });
  t.needsUpdate = true;
}
function drawNav(S, s, night) {
  const { x, c, t } = S, W = c.width, H = c.height;
  x.fillStyle = '#060808'; x.fillRect(0, 0, W, H);
  // attitude: a horizon ball, pitch and roll
  x.save(); x.beginPath(); x.arc(78, 104, 62, 0, Math.PI * 2); x.clip();
  x.translate(78, 104); x.rotate(-s.roll); const py = s.pitch * 120;
  x.fillStyle = '#2f5a52'; x.fillRect(-90, -150 + py, 180, 150); x.fillStyle = '#5a4428'; x.fillRect(-90, py, 180, 150);
  x.strokeStyle = '#e8f0ea'; x.lineWidth = 2; x.beginPath(); x.moveTo(-90, py); x.lineTo(90, py); x.stroke();
  x.restore(); x.strokeStyle = '#ffb21e'; x.lineWidth = 3; x.beginPath(); x.moveTo(50, 104); x.lineTo(70, 104); x.moveTo(86, 104); x.lineTo(106, 104); x.stroke();
  x.strokeStyle = '#2a3632'; x.lineWidth = 2; x.beginPath(); x.arc(78, 104, 62, 0, Math.PI * 2); x.stroke();
  // compass rose: north up, the rover's heading as the needle
  const cx = 236, cy = 92, r = 60;
  x.strokeStyle = '#2a3632'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#8fb0a4'; x.font = `600 15px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  [['N', 0], ['E', 1], ['S', 2], ['W', 3]].forEach(([n, k]) => x.fillText(n, cx + Math.sin(k * Math.PI / 2) * (r - 12), cy - Math.cos(k * Math.PI / 2) * (r - 12)));
  const h = -s.yaw; x.save(); x.translate(cx, cy); x.rotate(h); x.fillStyle = '#ffb21e'; x.beginPath(); x.moveTo(0, -r + 22); x.lineTo(9, 12); x.lineTo(0, 5); x.lineTo(-9, 12); x.closePath(); x.fill(); x.restore();
  x.fillStyle = '#d8efe6'; x.font = `500 14px ${FONT}`; x.textAlign = 'left';
  x.fillText(`X ${s.pos.x.toFixed(0)}  Z ${s.pos.z.toFixed(0)}`, 168, 172);
  x.fillText(`PITCH ${(s.pitch * 57.3).toFixed(0)}°  ROLL ${(s.roll * 57.3).toFixed(0)}°`, 14, 192);
  t.needsUpdate = true;
}

export function buildRover() {
  makeMaterials(); const M = mats(), scr = makeScreens();
  const B = new Builder(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // ---- chassis and body: a tub with a footwell in front of the seats ----
  B.add(new RoundedBoxGeometry(1.95, 0.12, 4.0, 3, 0.05), MAT.hull, 0, 0.84, 0);
  B.add(new RoundedBoxGeometry(1.95, 0.27, 2.22, 3, 0.08), MAT.hull, 0, 0.985, 0.89); // rear deck, under the seats
  B.add(new RoundedBoxGeometry(1.95, 0.27, 0.9, 3, 0.08), MAT.hull, 0, 0.985, -1.55); // front deck, under the dash
  for (const x of [-1, 1]) B.add(new RoundedBoxGeometry(0.13, 0.27, 0.96, 3, 0.04), MAT.hull, x * 0.91, 0.985, -0.66); // sills
  B.add(new THREE.BoxGeometry(1.7, 0.014, 0.9), M.tread, 0, FW, -0.66); // the floor pan: tread plate
  for (const x of [-1, 1]) B.add(new THREE.BoxGeometry(0.012, 0.22, 0.88), M.trim, x * 0.843, FW + 0.11, -0.66); // kick panels
  B.add(new THREE.BoxGeometry(1.7, 0.2, 0.012), M.trim, 0, FW + 0.1, -0.215); // seat riser face
  B.add(new RoundedBoxGeometry(2.0, 0.08, 4.05, 2, 0.03), M.accent, 0, 0.8, 0);
  B.add(new THREE.BoxGeometry(1.7, 0.1, 3.7), MAT.darkAlu, 0, 0.74, 0);
  // the prow: sloped, with a light bar and a skid plate
  B.add(new RoundedBoxGeometry(1.9, 0.5, 0.8, 3, 0.1), MAT.hull, 0, 1.1, -1.95, -0.35, 0, 0);
  B.add(new THREE.BoxGeometry(1.5, 0.08, 0.06), M.lightbar, 0, 1.08, -2.36, -0.35, 0, 0);
  B.add(new THREE.BoxGeometry(1.7, 0.1, 0.5), MAT.darkAlu, 0, 0.72, -2.2, 0.35, 0, 0);
  // side lockers with handles
  for (const x of [-1, 1]) for (const z of [-0.9, 0.9]) { B.add(new THREE.BoxGeometry(0.06, 0.26, 0.9), MAT.white, x * 0.99, 0.98, z); B.add(new THREE.BoxGeometry(0.03, 0.03, 0.3), MAT.darkAlu, x * 1.03, 1.02, z); }
  // fenders over the wheels
  for (const [x, z] of WHEELS) B.add(new THREE.CylinderGeometry(WHEEL_R + 0.12, WHEEL_R + 0.12, 0.44, 18, 1, true, Math.PI / 2 - 0.9, 1.8), MAT.white, x, WHEEL_R + 0.05, z, 0, 0, Math.PI / 2);

  // ---- the cockpit ----
  // parts placed in a local frame (a tilted panel, the steering column): frame(x, y, z, rx, ry) -> add(geo, mat, lx, ly, lz, rx, ry, rz)
  const frame = (x, y, z, rx = 0, ry = 0) => { const F = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return (geo, mat, lx = 0, ly = 0, lz = 0, a = 0, b = 0, c = 0) => B.addM(geo, mat, F.clone().multiply(new THREE.Matrix4().compose(V(lx, ly, lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c)), new THREE.Vector3(1, 1, 1)))); };
  const DRV = SEAT.x, PAS = -SEAT.x;
  // dashboard: a white composite body, a dark padded top, an instrument binnacle behind the wheel, a centre stack
  B.add(new RoundedBoxGeometry(1.78, 0.56, 0.42, 3, 0.06), MAT.white, 0, 1.38, -1.3);
  B.add(new RoundedBoxGeometry(1.84, 0.06, 0.5, 2, 0.025), MAT.white, 0, 1.675, -1.28, 0.1, 0, 0);
  B.add(new RoundedBoxGeometry(1.76, 0.03, 0.06, 2, 0.012), M.pad, 0, 1.67, -1.06);
  B.add(new THREE.BoxGeometry(1.6, 0.012, 0.012), M.foot, 0, 1.105, -1.095); // footwell light strip under the dash
  const bin = frame(DRV, 1.84, -1.12, -0.36); // the instrument pod sits on the dash, over the wheel's rim, facing the driver's eye
  B.add(new RoundedBoxGeometry(0.2, 0.12, 0.12, 2, 0.03), M.trim, DRV, 1.72, -1.17); // its stand
  bin(new RoundedBoxGeometry(0.52, 0.24, 0.14, 2, 0.03), M.trim);
  bin(new RoundedBoxGeometry(0.56, 0.035, 0.12, 2, 0.012), M.trim, 0, 0.13, 0.04); // its hood
  bin(new THREE.PlaneGeometry(0.42, 0.165), scr.cluster.mat, 0, 0, 0.071);
  for (const sx of [-1, 1]) bin(new THREE.TorusGeometry(0.03, 0.006, 6, 20), M.brushed, sx * 0.235, -0.07, 0.07); // bezel knobs
  const stack = frame(-0.02, 1.47, -1.075, -0.35, -0.28); // centre stack: the navigation screen, turned to the driver
  stack(new RoundedBoxGeometry(0.36, 0.25, 0.05, 2, 0.02), M.trim);
  stack(new THREE.PlaneGeometry(0.31, 0.2), scr.nav.mat, 0, 0, 0.026);
  const pasS = frame(PAS, 1.5, -1.08, -0.35);
  pasS(new RoundedBoxGeometry(0.32, 0.2, 0.04, 2, 0.015), M.trim);
  pasS(new THREE.PlaneGeometry(0.27, 0.15), M.screen2, 0, 0, 0.021);
  // switch panels with toggles (the indicator lights above the driver's are lit by poseRover)
  const sw = (x, n) => { const P = frame(x, 1.33, -1.088, -0.2); P(new THREE.BoxGeometry(0.06 * n + 0.06, 0.12, 0.016), M.trim);
    for (let i = 0; i < n; i++) { const lx = (i - (n - 1) / 2) * 0.06; P(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 10), M.brushed, lx, -0.02, 0.012, Math.PI / 2, 0, 0);
      P(new THREE.CylinderGeometry(0.004, 0.005, 0.032, 6), M.brushed, lx, -0.012, 0.028, 1.0, 0, 0); P(new THREE.BoxGeometry(0.03, 0.008, 0.002), MAT.white, lx, -0.05, 0.009); } };
  sw(DRV, 6); sw(PAS + 0.04, 4);
  // passenger grab handle on the dash
  B.add(new THREE.TorusGeometry(0.15, 0.018, 8, 20, Math.PI), M.brushed, PAS, 1.7, -1.17);
  B.add(new THREE.TorusGeometry(0.15, 0.026, 8, 10, Math.PI * 0.5), M.rubber, PAS, 1.7, -1.17, 0, 0, Math.PI * 0.25);
  // the steering column: a shroud from the dash to the wheel hub
  const col = frame(WHEEL.x, WHEEL.y, WHEEL.z, WHEEL.tilt);
  col(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12), M.brushed, 0, 0, -0.17, Math.PI / 2, 0, 0);
  col(new RoundedBoxGeometry(0.11, 0.1, 0.42, 2, 0.03), M.trim, 0, -0.01, -0.5);
  col(new THREE.BoxGeometry(0.16, 0.012, 0.04), M.brushed, 0, 0.0, -0.32); // a stalk
  // centre console between the seats: a tunnel with the drive lever and two switches
  B.add(new RoundedBoxGeometry(0.22, 0.46, 0.82, 2, 0.04), M.trim, 0, FW + 0.21, -0.63);
  B.add(new THREE.BoxGeometry(0.17, 0.012, 0.5), M.brushed, 0, FW + 0.445, -0.6);
  B.add(new THREE.BoxGeometry(0.03, 0.014, 0.2), M.rubber, 0, FW + 0.452, -0.55); // the lever's gate
  // pedal box rest
  B.add(new THREE.BoxGeometry(0.12, 0.06, 0.2), M.rubber, DRV - 0.26, FW + 0.03, -0.98, 0.5, 0, 0);
  // two bucket seats: a trim shell, quilted cushions and bolsters, a backrest open for the life-support pack, a headrest, a harness
  for (const x of [DRV, PAS]) {
    for (const dx of [-0.24, 0.24]) B.add(new THREE.BoxGeometry(0.04, 0.04, 0.52), M.brushed, x + dx, 1.13, -0.05);
    B.add(new RoundedBoxGeometry(0.62, 0.05, 0.56, 2, 0.02), M.trim, x, 1.155, -0.05);
    B.add(new RoundedBoxGeometry(0.44, 0.07, 0.5, 3, 0.03), M.fabric, x, 1.2, -0.06);
    for (const dx of [-0.265, 0.265]) B.add(new RoundedBoxGeometry(0.1, 0.13, 0.52, 3, 0.04), M.fabric, x + dx, 1.225, -0.06);
    const bk = frame(x, 1.68, 0.5, 0.07);
    bk(new RoundedBoxGeometry(0.66, 1.02, 0.06, 2, 0.025), M.trim);
    for (const dx of [-0.29, 0.29]) bk(new RoundedBoxGeometry(0.11, 0.8, 0.16, 3, 0.04), M.fabric, dx, -0.05, -0.08);
    bk(new RoundedBoxGeometry(0.46, 0.22, 0.1, 3, 0.04), M.fabric, 0, -0.36, -0.07); // lumbar
    for (const dx of [-0.1, 0.1]) bk(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), M.brushed, dx, 0.6, -0.06, -0.2, 0, 0); // headrest posts
    bk(new RoundedBoxGeometry(0.32, 0.2, 0.12, 3, 0.05), M.fabric, 0, 0.74, -0.12);
    // the harness: shoulder straps over the bolsters, a lap belt and a buckle
    for (const dx of [-0.17, 0.17]) bk(new THREE.BoxGeometry(0.05, 0.86, 0.012), M.harness, dx, 0.02, -0.165 + (dx < 0 ? 0 : 0.001));
    for (const dx of [-0.17, 0.17]) bk(new THREE.BoxGeometry(0.05, 0.012, 0.2), M.harness, dx, 0.45, -0.07);
    for (const dx of [-0.2, 0.2]) B.add(new THREE.BoxGeometry(0.2, 0.012, 0.05), M.harness, x + dx, 1.243, 0.2);
    B.add(new RoundedBoxGeometry(0.08, 0.02, 0.06, 1, 0.006), M.brushed, x, 1.247, 0.2);
  }
  // side storage boxes beside the seats (padded lids double as arm rests), with latches
  for (const s of [-1, 1]) {
    B.add(new RoundedBoxGeometry(0.17, 0.28, 0.62, 2, 0.03), MAT.white, s * 0.875, 1.26, 0.06);
    B.add(new RoundedBoxGeometry(0.18, 0.045, 0.6, 2, 0.02), M.pad, s * 0.875, 1.418, 0.06);
    B.add(new THREE.BoxGeometry(0.008, 0.05, 0.08), M.brushed, s * 0.788, 1.33, 0.06);
  }
  // ---- roll cage: two hoops and a spine, padded where a helmet could meet it, with grab handles ----
  const hoop = (z, h, w) => { const pts = [V(-w, 1.05, z), V(-w, 1.05 + h * 0.8, z), V(-w * 0.75, 1.05 + h, z), V(w * 0.75, 1.05 + h, z), V(w, 1.05 + h * 0.8, z), V(w, 1.05, z)]; B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 8), MAT.darkAlu); };
  hoop(-0.75, 1.6, 0.92); hoop(0.62, 1.7, 0.92);
  for (const x of [-0.72, 0.72]) { B.beam(V(x, 2.75, 0.62), V(x, 2.65, -0.75), 0.035, MAT.darkAlu); B.beam(V(x, 2.743, 0.45), V(x, 2.666, -0.6), 0.06, M.pad, 10); }
  B.beam(V(-0.72, 2.7, -0.1), V(0.72, 2.7, -0.1), 0.03, MAT.darkAlu);
  B.beam(V(-0.55, 2.65, -0.75), V(0.55, 2.65, -0.75), 0.052, M.pad, 10);
  for (const x of [-0.92, 0.92]) { B.beam(V(x, 1.55, 0.62), V(x, 2.25, 0.62), 0.052, M.pad, 10); B.beam(V(x, 1.6, -0.75), V(x, 2.2, -0.75), 0.052, M.pad, 10);
    // a grab handle inside each front post
    B.beam(V(x * 0.94, 1.62, -0.75), V(x * 0.85, 1.62, -0.71), 0.012, M.brushed); B.beam(V(x * 0.94, 2.02, -0.75), V(x * 0.85, 2.02, -0.71), 0.012, M.brushed);
    B.beam(V(x * 0.85, 1.6, -0.71), V(x * 0.85, 2.04, -0.71), 0.02, M.rubber, 10); }
  // a sample rack on the rear hoop, between the seats: two brushed shelves holding capped tubes
  for (const y of [1.5, 1.86]) B.add(new THREE.BoxGeometry(0.22, 0.025, 0.09), M.brushed, 0, y, 0.68);
  for (const dx of [-0.105, 0.105]) B.add(new THREE.BoxGeometry(0.012, 0.42, 0.09), M.brushed, dx, 1.68, 0.68);
  for (let i = 0; i < 4; i++) { const x = -0.072 + i * 0.048; B.add(new THREE.CylinderGeometry(0.019, 0.019, 0.34, 10), MAT.white, x, 1.69, 0.68); B.add(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 10), i % 2 ? M.accent : M.harness, x, 1.875, 0.68); }
  // hand tools in clamps on the rear hoop's outer posts: a long-handled scoop and a hammer
  for (const s of [-1, 1]) {
    B.beam(V(s * 1.0, 1.18, 0.7), V(s * 1.0, 2.3, 0.7), 0.016, M.brushed);
    for (const y of [1.45, 2.05]) B.add(new THREE.BoxGeometry(0.1, 0.04, 0.06), M.rubber, s * 0.97, y, 0.68);
    if (s > 0) B.add(new RoundedBoxGeometry(0.08, 0.12, 0.05, 2, 0.015), M.trim, s * 1.0, 1.14, 0.7);
    else B.add(new RoundedBoxGeometry(0.04, 0.05, 0.14, 2, 0.01), M.trim, s * 1.0, 2.32, 0.7);
  }
  // cables: dash to console, along the sill, up the rear hoop to the mast
  const cable = (pts, r = 0.012) => B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 24, r, 5), M.rubber);
  cable([[-0.6, 1.12, -1.09], [-0.75, 1.0, -0.95], [-0.83, 0.95, -0.6], [-0.83, 1.0, -0.3], [-0.8, 1.14, -0.24]]);
  cable([[0.12, 1.25, -1.09], [0.1, 1.1, -1.05]], 0.01);
  cable([[0.88, 1.12, 0.6], [0.88, 1.45, 0.66], [0.8, 1.66, 0.82], [0.75, 1.75, 0.85]], 0.014);
  // ---- rear deck: a foil-wrapped equipment bay, sample cases, radiators, a solar panel over it all ----
  B.add(new THREE.BoxGeometry(1.7, 0.55, 1.05), MAT.gold, 0, 1.38, 1.4);
  for (const x of [-0.55, 0, 0.55]) B.add(new RoundedBoxGeometry(0.42, 0.22, 0.3, 2, 0.03), MAT.white, x, 1.25, 0.95);
  B.panel(1.9, 1.25, MAT.solar, MAT.alu, 0, 1.75, 1.5, 0.06, 0, 0);
  for (const x of [-0.97, 0.97]) B.add(new THREE.BoxGeometry(0.03, 0.45, 0.9), MAT.rad, x, 1.38, 1.4);
  for (const x of [-1.25, 1.25]) B.add(new THREE.BoxGeometry(0.4, 0.4, 0.03), MAT.black, x, 0.55, 2.15);
  B.beam(V(-0.9, 1.6, 1.95), V(-0.9, 2.9, 1.95), 0.012, MAT.alu); B.light(MAT.beacon, -0.9, 2.92, 1.95, 0.045, 'beacon', 0.4);
  const g = B.build();
  g.children.forEach((c) => { if (c.isMesh && !c.material.isMeshBasicMaterial) { c.castShadow = true; c.receiveShadow = true; } });
  for (const s of [-1, 1]) { const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.18), label('K.№ 02', { w: 512, h: 128, size: 64, color: '#1b1a18' })); tag.position.set(s * 0.982, 1.0, -0.15); tag.rotation.y = s * Math.PI / 2; g.add(tag); }
  // ---- the cockpit's moving parts: the steering wheel, the pedals, the drive lever, indicator lights, footwell glow ----
  const colG = new THREE.Group(); colG.position.set(WHEEL.x, WHEEL.y, WHEEL.z); colG.rotation.x = WHEEL.tilt; g.add(colG);
  const SW = new Builder(), R = WHEEL.r;
  SW.add(new THREE.TorusGeometry(R, 0.024, 10, 44), M.rubber);
  for (const a of GRIP) SW.add(new THREE.TorusGeometry(R, 0.03, 10, 12, 0.6), M.rubber, 0, 0, 0, 0, 0, a - 0.3); // thicker grips at ten and two
  SW.add(new THREE.TorusGeometry(R, 0.026, 10, 6, 0.16), M.accent, 0, 0, 0, 0, 0, Math.PI * 0.5 - 0.08); // the top-centre marker
  for (const a of [0, Math.PI, -Math.PI * 0.5]) SW.add(new THREE.BoxGeometry(R - 0.04, 0.034, 0.016), M.brushed, Math.cos(a) * (R / 2 + 0.02), Math.sin(a) * (R / 2 + 0.02), -0.012, 0, 0, a);
  SW.add(new THREE.CylinderGeometry(0.06, 0.066, 0.05, 20), M.trim, 0, 0, -0.01, Math.PI / 2, 0, 0);
  SW.add(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 20), M.accent, 0, 0, 0.017, Math.PI / 2, 0, 0);
  for (const sx of [-1, 1]) SW.add(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10), M.brushed, sx * 0.1, 0.012, 0.0, Math.PI / 2, 0, 0); // thumb buttons
  const spin = SW.build(); colG.add(spin);
  // pedals, hinged at the floor under the driver's feet: the accelerator (right) and the brake
  const pedal = (x, w) => { const P = new Builder(); P.add(new RoundedBoxGeometry(w, 0.15, 0.025, 2, 0.008), M.rubber, 0, 0.1, 0); P.add(new THREE.BoxGeometry(0.02, 0.1, 0.02), M.rubber, 0, 0.03, 0.005);
    const p = P.build(); p.position.set(x, FW + 0.01, -0.98); p.rotation.x = 0.75; g.add(p); return p; };
  const pedals = [pedal(DRV + 0.11, 0.07), pedal(DRV - 0.09, 0.1)];
  // the drive lever on the console: a T-handle that moves with the throttle
  const lever = new THREE.Group(); lever.position.set(0, FW + 0.45, -0.55); g.add(lever);
  { const L = new Builder(); L.add(new THREE.CylinderGeometry(0.009, 0.012, 0.14, 8), M.brushed, 0, 0.07, 0); L.add(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12), M.rubber, 0, 0.145, 0, 0, 0, Math.PI / 2);
    L.add(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), M.accent, 0, 0.165, 0); lever.add(L.build()); }
  // indicator lights: a row of LEDs over the driver's switch panel, two on the console
  const ledPos = [];
  { const F = new THREE.Matrix4().compose(V(DRV, 1.405, -1.083), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0)), new THREE.Vector3(1, 1, 1));
    for (let i = 0; i < 6; i++) ledPos.push(V((i - 2.5) * 0.06, 0, 0).applyMatrix4(F)); ledPos.push(V(-0.05, FW + 0.453, -0.82), V(0.05, FW + 0.453, -0.82)); }
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 0.012, 0.008), M.led, ledPos.length);
  ledPos.forEach((p, i) => { leds.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(i < 6 ? -0.2 : -Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1))); leds.setColorAt(i, new THREE.Color(0, 0, 0)); });
  g.add(leds);
  // a warm glow over the floor pan at night (no light source: an additive quad)
  const glowT = tex(128, 64, (x, w, h) => { for (const cx of [0.27, 0.73]) { const gr = x.createRadialGradient(cx * w, 0, 2, cx * w, 0, w * 0.32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.globalCompositeOperation = 'lighter'; x.fillRect(0, 0, w, h); } }, 1, 1);
  const glowM = new THREE.MeshBasicMaterial({ map: glowT, color: 0xffb070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.88), glowM); glow.rotation.x = -Math.PI / 2; glow.position.set(0, FW + 0.009, -0.66); glow.renderOrder = 2; g.add(glow);
  const cockpit = { spin, pedals, lever, leds, ledN: ledPos.length, glowM, scr, foot: M.foot, wheelA: 0, grip: [new THREE.Vector3(), new THREE.Vector3()], colG };
  // ---- camera mast: it looks where you steer ----
  const mast = new THREE.Group(); mast.position.set(0.72, 1.66, 0.85); g.add(mast);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 10), MAT.alu); pole.position.y = 0.65; mast.add(pole);
  const head = new THREE.Group(); head.position.y = 1.36; mast.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.2, 0.22, 2, 0.04), MAT.white));
  for (const x of [-0.14, 0.14]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), MAT.glass); lens.rotation.x = Math.PI / 2; lens.position.set(x, 0, -0.13); head.add(lens); }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 8, 0, Math.PI * 2, 0, 0.9), MAT.white); dish.position.set(0, 0.22, 0.12); dish.rotation.x = -1.0; head.add(dish);
  mast.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // headlamps
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.3, 0.28) }), lamps = [];
  for (const x of [-0.62, 0.62]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), lampM); l.position.set(x, 0.98, -2.37); l.rotation.set(0.35, Math.PI, 0); g.add(l); }
  for (const x of [-0.6, 0.6]) { const sp = new THREE.SpotLight(0xfff3e0, 0, 110, 0.55, 0.5, 1.5); sp.position.set(x, 1.0, -2.45); sp.target.position.set(x * 2, -0.8, -24); g.add(sp, sp.target); lamps.push(sp); }
  // ---- wheels and the rocker-bogie arms ----
  const wheels = WHEELS.map(([x, z, steer]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, WHEEL_R, z); g.add(pivot);
    const w = wheel(Math.sign(x)); pivot.add(w);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.12), MAT.darkAlu); fork.position.set(-Math.sign(x) * 0.25, 0.2, 0); pivot.add(fork); fork.castShadow = true;
    return { pivot, w, x, z, steer, travel: 0 };
  });
  const arms = [];
  for (const sx of [-1, 1]) {
    const a = { side: sx, rf: beam(0.055, MAT.darkAlu), rb: beam(0.055, MAT.darkAlu), bm: beam(0.05, MAT.darkAlu), br: beam(0.05, MAT.darkAlu), joint: new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.accent) };
    for (const k of ['rf', 'rb', 'bm', 'br', 'joint']) g.add(a[k]);
    arms.push(a);
  }
  g.userData = { ...g.userData, wheels, arms, lampM, lamps, head, cockpit };
  return g;
}

// ---------- the driving model ----------
// env: { g (in g), drag, heightAt(x,z), solids: [{x,z,r,top,wall}], query(p, rad, out), bound, water (level or null),
//        current(x, z, out) (water flow, m/s), wind() (Vector3, m/s) }
export function createRoverSim(env) {
  const G = env.g * 9.81, grip = THREE.MathUtils.clamp(env.g * 8, 1.4, 9), traction0 = THREE.MathUtils.clamp(env.g * 1.15, 0.35, 1);
  const s = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, yaw: 0, steer: 0, speed: 0, pitch: 0, roll: 0, air: false, float: false, depth: 0,
    spin: 0, bump: 0, hit: 0, splash: 0, msg: '', msgT: 0, thr: 0, brk: 0, odo: 0 };
  const fwdV = new THREE.Vector3(), cur = new THREE.Vector3(), aw = new THREE.Vector3(), near = [], obstacles = [], bumps = [];
  const corners = [[-1.2, -1.75], [1.2, -1.75], [-1.2, 1.7], [1.2, 1.7]];
  // small rocks are driven over: each adds a dome to the ground
  const rockLift = (x, z) => { let l = 0; for (const r of bumps) { const dx = x - r.x, dz = z - r.z, d2 = (dx * dx + dz * dz) / (r.r * r.r * 1.4); if (d2 < 1) l = Math.max(l, r.h * (1 - d2)); } return l; };
  const groundAt = (x, z) => env.heightAt(x, z) + rockLift(x, z);
  function ground(x, z, yaw) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    return corners.map(([lx, lz]) => groundAt(x + lx * c + lz * sn, z - lx * sn + lz * c));
  }
  function place(x, z, yaw) { s.pos.set(x, env.heightAt(x, z), z); s.yaw = yaw; s.vel.set(0, 0, 0); s.vy = 0; s.speed = 0; s.air = false; s.float = false; }
  const say = (m) => { s.msg = m; s.msgT = 2.5; };
  // what is nearby, refreshed once a frame: rocks low enough to climb over, and things to hit
  function survey() {
    env.query(s.pos, 14, near); obstacles.length = 0; bumps.length = 0;
    for (const r of near) { const h = r.top - env.heightAt(r.x, r.z); if (h < 0.75 && !r.tall) bumps.push({ x: r.x, z: r.z, r: r.r, h }); else obstacles.push(r); }
  }
  function collide() {
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (const lz of [-1.5, 0, 1.5]) { // the body as three circles, nose to tail, as wide as the wheels
      const cx = s.pos.x + lz * sn, cz = s.pos.z + lz * c, R = 1.4;
      for (const list of [obstacles, env.solids]) for (const o of list) {
        if (o.top !== undefined && s.pos.y > o.top) continue;
        const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz), m = o.r + R;
        if (d >= m || (o.wall && d < o.r - 4)) continue;
        const nx = dx / Math.max(d, 1e-3), nz = dz / Math.max(d, 1e-3);
        s.pos.x += nx * (m - d); s.pos.z += nz * (m - d);
        const vn = s.vel.x * nx + s.vel.z * nz;
        if (vn < 0) { // a knock: most of the speed into the obstacle is lost, a little bounces back, the body twists
          s.vel.x -= 1.25 * vn * nx; s.vel.z -= 1.25 * vn * nz;
          s.yaw += lz * (nx * c - nz * sn) * vn * 0.012;
          const hit = -vn; if (hit > 2.5) { s.bump = Math.min(1, hit * 0.07); s.hit = hit; if (hit > 6) say('Impact · slow down near rocks'); }
        }
      }
    }
  }
  function step(dt, inp) {
    fwdV.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    const base = env.heightAt(s.pos.x, s.pos.z);
    s.depth = env.water === null ? 0 : Math.max(0, env.water - base);
    if (env.water !== null) env.current(s.pos.x, s.pos.z, cur); else cur.set(0, 0, 0);
    const wind = env.wind();
    if (s.depth > 1.1 && !s.float && !s.air) { s.float = true; say('Afloat · the wheels paddle, the current carries you'); }
    if (s.float) {
      // afloat: the wheels paddle slowly, the water drags toward its own flow, the wind pushes on the body
      s.vel.addScaledVector(fwdV, (inp.fwd > 0 ? 1.7 * inp.fwd : inp.fwd < 0 ? 1.0 * inp.fwd : 0) * dt);
      const k = 1 - Math.exp(-dt * 0.7); s.vel.x += (cur.x - s.vel.x) * k; s.vel.z += (cur.z - s.vel.z) * k;
      s.vel.x += (wind.x - s.vel.x) * env.drag * 0.12 * dt; s.vel.z += (wind.z - s.vel.z) * env.drag * 0.12 * dt;
      s.speed = s.vel.x * fwdV.x + s.vel.z * fwdV.z;
      s.yaw -= inp.turn * 0.35 * (0.4 + Math.min(1, Math.abs(s.speed) / 2.5)) * dt;
      s.steer += (inp.turn * 0.3 - s.steer) * (1 - Math.exp(-dt * 6));
      s.vy += ((env.water - 0.45 - s.pos.y) * 9 - s.vy * 3.5) * dt; s.pos.y += s.vy * dt;
      s.pitch *= 1 - dt * 2; s.roll *= 1 - dt * 2;
      s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt;
      collide();
      if (s.depth < 1.0) { s.float = false; s.vy = 0; say('Wheels on the bottom'); }
      s.splash = Math.abs(s.speed) * 0.6 + 0.2;
    } else {
      const wade = s.depth > 0.2 ? Math.min(1, s.depth / 1.1) : 0, traction = traction0 * (1 - wade * 0.2);
      const h = ground(s.pos.x, s.pos.z, s.yaw), grade = ((h[0] + h[1]) - (h[2] + h[3])) / 2 / 3.45, th = Math.atan(grade);
      // the wheels can push (or brake) only as hard as friction allows: friction × gravity × cos(slope);
      // the motors give strong pull at low speed and less as speed rises (power-limited)
      const grip0 = (0.95 - wade * 0.25) * G * Math.cos(th), motor = Math.min(7, 70 / Math.max(Math.abs(s.speed), 1));
      const top = inp.boost ? 20 : 13, rev = 5;
      let a = 0;
      if (inp.fwd > 0) a = s.speed < top ? Math.min(motor, grip0) * inp.fwd : -1.5;
      else if (inp.fwd < 0) a = s.speed > 0.5 ? -grip0 * 0.9 : s.speed > -rev ? Math.min(motor, grip0) * 0.6 * inp.fwd : 0;
      else a = -Math.sign(s.speed) * Math.min(Math.abs(s.speed) / dt, 1.0);
      if (inp.brake) a = -Math.sign(s.speed) * Math.min(Math.abs(s.speed) / dt, grip0);
      if (s.air) a = 0;
      if (!s.air) a -= G * Math.sin(th);
      // water holds the rover back, with the square of speed, more the deeper it is
      if (wade) a -= s.speed * Math.abs(s.speed) * 0.06 * wade + s.speed * 0.6 * wade;
      // wind: a head or tail wind changes the speed a little; across, it pushes the rover sideways
      // along the heading the rover is slim (little drag); across it, its side catches the wind
      aw.copy(wind).sub(s.vel);
      const awF = (aw.x * fwdV.x + aw.z * fwdV.z) * env.drag * 0.25, awS = (-aw.x * fwdV.z + aw.z * fwdV.x) * env.drag * 0.9;
      aw.set(fwdV.x * awF - fwdV.z * awS, 0, fwdV.z * awF + fwdV.x * awS);
      if (!s.air) s.yaw -= awS * 0.004 * dt * (1 - Math.min(1, Math.abs(s.speed) / 25)); // and turns it a little, like a vane
      s.speed += (a + (s.air ? 0 : awF)) * dt;
      s.steer += (inp.turn * 0.55 / (1 + Math.abs(s.speed) / 10) - s.steer) * (1 - Math.exp(-dt * 6));
      if (!s.air) s.yaw -= (s.speed * Math.tan(s.steer) / 2.5) * dt;
      fwdV.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
      if (!s.air) { // sideways motion dies away with grip (less in low gravity and in water); the wheels set the speed along the heading
        const along = s.vel.x * fwdV.x + s.vel.z * fwdV.z, k = Math.exp(-dt * grip * (1 - wade * 0.5));
        const lx = (s.vel.x - fwdV.x * along) * k + (aw.x - fwdV.x * awF) * dt + cur.x * wade * 0.4 * dt;
        const lz = (s.vel.z - fwdV.z * along) * k + (aw.z - fwdV.z * awF) * dt + cur.z * wade * 0.4 * dt;
        s.vel.set(fwdV.x * s.speed + lx, 0, fwdV.z * s.speed + lz);
      } else { s.vel.x += aw.x * dt; s.vel.z += aw.z * dt; }
      s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt;
      collide();
      s.speed = s.vel.x * fwdV.x + s.vel.z * fwdV.z;
      // vertical: follow the ground, or leave it over a crest when it falls away faster than gravity can pull
      const g2 = ground(s.pos.x, s.pos.z, s.yaw), gy = (g2[0] + g2[1] + g2[2] + g2[3]) / 4;
      if (s.air) {
        s.vy -= G * dt; s.pos.y += s.vy * dt;
        const onWater = s.depth > 1.1 && env.water - 0.45 > gy;
        if (onWater && s.pos.y <= env.water - 0.45) { s.air = false; s.float = true; s.vy *= 0.3; s.splash = 6 + Math.abs(s.speed); s.bump = 0.5; say('Splashdown · afloat'); }
        else if (s.pos.y <= gy) { s.pos.y = gy; s.bump = Math.min(0.8, -s.vy * 0.06); s.vy = 0; s.air = false; }
      } else {
        const cap = Math.abs(s.speed) * 0.45 + 0.5, vyG = THREE.MathUtils.clamp((gy - s.pos.y) / dt, -cap, cap);
        if (vyG < s.vy - G * dt * 2.5 && Math.abs(s.speed) > 5) { s.air = true; s.vy = Math.max(s.vy, 0) * 0.7 - G * dt; s.pos.y += s.vy * dt; }
        else { s.vy += (vyG - s.vy) * 0.35; s.pos.y = gy; }
      }
      if (!s.air) {
        const tp = Math.atan2((g2[0] + g2[1]) - (g2[2] + g2[3]), 2 * 3.45), tr = Math.atan2((g2[1] + g2[3]) - (g2[0] + g2[2]), 2 * 2.4);
        s.pitch += (tp - s.pitch) * (1 - Math.exp(-dt * 10)); s.roll += (tr - s.roll) * (1 - Math.exp(-dt * 10));
      }
      s.splash = wade > 0 ? Math.abs(s.speed) * wade : 0;
      // wheels spin faster than the ground passes when they slip (pulling away on low-grip ground)
      s.spin += (inp.fwd && !s.air ? inp.fwd * (1 - traction) * 5 : 0) / WHEEL_R * dt;
    }
    // pushing but not moving (a bank too steep, a rock): say so once in a while
    s.stuckT = inp.fwd && Math.abs(s.speed) < 0.4 && !s.air ? (s.stuckT || 0) + dt : 0;
    if (s.stuckT > 2.5) { s.stuckT = 0; say(s.depth > 0.3 || s.float ? 'Too steep to climb out · let the current carry you to a ford' : 'Too steep · try another way'); }
    s.pos.x = THREE.MathUtils.clamp(s.pos.x, -env.bound, env.bound); s.pos.z = THREE.MathUtils.clamp(s.pos.z, -env.bound, env.bound);
    s.spin += (s.speed / WHEEL_R) * dt;
    s.bump = Math.max(0, s.bump - dt * 1.5);
  }
  return {
    s, place, groundAt,
    update(dt, inp) { const kk = 1 - Math.exp(-dt * 10); s.thr += ((inp.fwd || 0) - s.thr) * kk; s.brk += ((inp.brake || (inp.fwd < 0 && s.speed > 0.5) ? 1 : 0) - s.brk) * kk; s.odo += Math.abs(s.speed) * dt; survey(); const n = Math.max(1, Math.ceil(dt / (1 / 120))); for (let i = 0; i < n; i++) step(dt / n, inp); s.msgT = Math.max(0, s.msgT - dt); s.hit = Math.max(0, s.hit - dt * 4); },
  };
}

// ---------- posing: body, wheels reaching for the ground, the arms that hold them ----------
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _w = new THREE.Vector3(), _l = new THREE.Vector3(), _m = new THREE.Matrix4();
const _col = new THREE.Color(), _hub = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _piv = new THREE.Vector3(), _bog = new THREE.Vector3();
export function poseRover(g, s, groundAt, night, t, dt) {
  g.position.copy(s.pos);
  const shake = s.bump * 0.04, bob = s.float ? 1 : 0;
  g.position.y += Math.sin(t * 37) * shake + bob * Math.sin(t * 1.3) * 0.05;
  g.quaternion.setFromEuler(_e.set(s.pitch + Math.sin(t * 29) * shake * 0.5 + bob * Math.sin(t * 1.1) * 0.03, s.yaw, s.roll + bob * Math.sin(t * 0.9) * 0.04, 'YXZ'));
  g.updateMatrixWorld(true);
  _m.copy(g.matrixWorld).invert();
  const { wheels, arms, lampM, lamps, head } = g.userData;
  for (const w of wheels) {
    // where is the ground under this wheel, in the rover's own frame? the wheel reaches down to it
    _w.set(w.x, 0, w.z).applyMatrix4(g.matrixWorld);
    const want = s.air || s.float ? -0.28 : THREE.MathUtils.clamp(_l.set(_w.x, groundAt(_w.x, _w.z), _w.z).applyMatrix4(_m).y, -0.3, 0.35);
    w.travel += (want - w.travel) * (1 - Math.exp(-dt * 25));
    w.pivot.position.y = WHEEL_R + w.travel;
    w.w.rotation.x = -s.spin;
    w.pivot.rotation.y = -s.steer * w.steer;
  }
  // rocker from the body pivot to the front wheel and to the bogie; bogie to the middle and rear wheels
  for (const a of arms) {
    const ws = a.side < 0 ? [wheels[0], wheels[2], wheels[4]] : [wheels[1], wheels[3], wheels[5]], x = a.side * 1.0;
    ws.forEach((w, i) => _hub[i].set(x, w.pivot.position.y + 0.15, w.z));
    _piv.set(x, ROCKER.y, ROCKER.z); _bog.set(x, (_hub[1].y + _hub[2].y) / 2 + 0.22, BOGIE.z);
    setBeam(a.rf, _piv, _hub[0]); setBeam(a.rb, _piv, _bog); setBeam(a.bm, _bog, _hub[1]); setBeam(a.br, _bog, _hub[2]);
    a.joint.position.copy(_piv);
  }
  // the cockpit: the wheel turns with the steering (clockwise for a right turn), the hands' grip points follow it
  const ck = g.userData.cockpit;
  const want = THREE.MathUtils.clamp(s.steer * (s.float ? 1 / 0.3 : (1 + Math.abs(s.speed) / 10) / 0.55), -1, 1) * WHEEL_TURN;
  ck.wheelA += (want - ck.wheelA) * (1 - Math.exp(-dt * 14));
  ck.spin.rotation.z = -ck.wheelA;
  ck.colG.updateMatrix();
  for (let i = 0; i < 2; i++) { const a = GRIP[i] - ck.wheelA; ck.grip[i].set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0.0).applyMatrix4(ck.colG.matrix).sub(SEAT); }
  ck.pedals[0].rotation.x = 0.75 - Math.max(0, s.thr) * 0.32;
  ck.pedals[1].rotation.x = 0.75 - s.brk * 0.26;
  ck.lever.rotation.x += (-s.thr * 0.5 - ck.lever.rotation.x) * (1 - Math.exp(-dt * 12));
  // indicator lights: power, lamps, brake, tilt warning (blinks), afloat, beacon (blinks); on the console: drive and reverse
  const warn = (Math.abs(s.roll) > 0.22 || Math.abs(s.pitch) > 0.3 || s.bump > 0.2) && (t % 0.6) < 0.3;
  const on = [[0.3, 1, 0.4], night > 0.25 ? [0.4, 1, 0.5] : null, s.brk > 0.3 ? [1, 0.15, 0.08] : null, warn ? [1, 0.6, 0.05] : null, s.float ? [0.3, 1, 0.8] : null, ((t + 0.4) % 1.6) < 0.14 ? [1, 0.12, 0.08] : null,
    s.speed > 0.3 || s.thr > 0.05 ? [0.3, 1, 0.4] : null, s.speed < -0.3 ? [1, 0.6, 0.05] : null];
  const L = 1.6 + night * 1.6; // brighter than the lit surfaces, and more so in the dark
  for (let i = 0; i < ck.ledN; i++) { const c = on[i]; _col.setRGB(c ? c[0] * L : 0.03, c ? c[1] * L : 0.03, c ? c[2] * L : 0.03); ck.leds.setColorAt(i, _col); }
  ck.leds.instanceColor.needsUpdate = true;
  ck.foot.color.setRGB(0.2 + night * 2.2, 0.17 + night * 1.5, 0.13 + night * 0.9);
  ck.glowM.opacity = night * 0.5;
  ck.scr.cluster.mat.color.setScalar(1 + night * 0.4); ck.scr.nav.mat.color.setScalar(1 + night * 0.4);
  // the screens redraw a few times a second, one at a time
  ck.scr.t -= dt; if (ck.scr.t <= 0) { ck.scr.t = 0.12; if ((ck.scr.i ^= 1)) drawCluster(ck.scr.cluster, s, ck.wheelA, night); else drawNav(ck.scr.nav, s, night); }
  head.rotation.y += (-s.steer * 1.4 + Math.sin(t * 0.3) * 0.15 - head.rotation.y) * (1 - Math.exp(-dt * 3));
  lampM.color.setScalar(0.3 + night * 6);
  // dipped (default): aimed down and close, no glare off the near ground; high beam: far and narrow
  const hb = g.userData.beam === 'high';
  for (const l of lamps) { l.decay = 1; l.intensity = night * (hb ? 520 : 200); l.distance = hb ? 190 : 75; l.angle = hb ? 0.36 : 0.62; l.penumbra = hb ? 0.35 : 0.6; // a gentle falloff, so the grass under the nose does not flare white
    l.target.position.set(Math.sign(l.position.x) * (hb ? 1.1 : 2.4), hb ? -0.1 : -1.5, hb ? -42 : -15); }
}
