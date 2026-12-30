// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The Crew Crawler: a long open crew carrier for six, driven with the rover's driving model (createRoverSim).
// Eight metal wheels on four bogies (each wheel follows the ground under it, front and rear pairs steer), three rows
// of two bucket seats on a stepped floor (each row a little higher than the one in front, so everyone sees ahead),
// a roll cage over all of it with grab handles, side steps to climb in, the driver's station front-left with a
// steering wheel, a dash with screens and two pedals, a cargo rack at the back and a mast with a beacon.
// Lights: two headlamp spots and one cabin spill, the same as the rover (the two are swapped, and equal light counts
// mean no material has to rebuild).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, makeMaterials, Builder, label } from './parts.js';

const WHEEL_R = 0.6;
// x (side), z (along; forward is -Z), steering share (front and rear pairs steer opposite ways)
const WX = 1.45, WZ = [-2.55, -0.85, 0.85, 2.55], WSTEER = [1, 0.3, -0.3, -0.8];
const WHEELS = WZ.flatMap((z, i) => [[-WX, z, WSTEER[i]], [WX, z, WSTEER[i]]]);
const BOGIES = [{ z: -1.7, w: [0, 1] }, { z: 1.7, w: [2, 3] }]; // a bogie carries a pair of wheels (indices into WZ)
// three rows: the cushion-top height rises row by row (stadium style); x of the two seats
const ROWS = [{ z: -1.3, y: 1.2 }, { z: 0.25, y: 1.38 }, { z: 1.8, y: 1.56 }], SX = 0.55;
export const CSEATS = ROWS.flatMap((r) => [new THREE.Vector3(-SX, r.y, r.z), new THREE.Vector3(SX, r.y, r.z)]);
export const CEYE = new THREE.Vector3(-SX, 2.25, -1.36);
export const CRAWLER_HW = 1.75, CRAWLER_HL = 3.6;
const SEAT0 = CSEATS[0];
// the steering wheel, placed relative to the driver's seat as in the rover (hub 0.66 up and 0.52 ahead of the cushion)
const WHEEL = { x: -SX, y: SEAT0.y + 0.66, z: SEAT0.z - 0.52, tilt: -0.52, r: 0.19 };
const GRIP = [Math.PI * 0.88, Math.PI * 0.12];
const WHEEL_TURN = 1.15;

let _mats = null;
function tex(w, h, draw, rx = 1, ry = 1, srgb = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mats() {
  if (_mats) return _mats;
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const brushed = tex(128, 128, (x, w, h) => { x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const v = 170 + Math.random() * 85; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 40, 1); } });
  const tread = tex(64, 64, (x, w, h) => { x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8e8e8';
    for (const [cx, cy, r] of [[16, 16, 0.6], [48, 48, 0.6], [48, 16, -0.6], [16, 48, -0.6]]) { x.save(); x.translate(cx, cy); x.rotate(r); x.fillRect(-11, -2.5, 22, 5); x.restore(); } }, 14, 7);
  const quilt = tex(64, 64, (x, w, h) => { x.fillStyle = '#909090'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { const v = 120 + Math.random() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.fillStyle = '#3a3a3a'; for (let j = 0; j < h; j += 16) x.fillRect(0, j, w, 2); }, 3, 3);
  // a painted body panel: a warm sand-white with a faint orange-peel finish
  const peel = tex(128, 128, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { const v = 110 + Math.random() * 40; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, 4, 4);
  _mats = {
    paint: S({ color: 0xe9e2d2, roughness: 0.42, metalness: 0.05, bumpMap: peel, bumpScale: 0.4 }),
    accent: S({ color: 0xd2642a, roughness: 0.5 }),
    rim: S({ color: 0x8d9296, roughness: 0.35, metalness: 0.9 }),
    grouser: S({ color: 0x55595d, roughness: 0.5, metalness: 0.8 }),
    fabric: S({ color: 0x232427, roughness: 0.95, bumpMap: quilt, bumpScale: 2.5 }),
    trim: S({ color: 0x383b40, roughness: 0.62, metalness: 0.1 }),
    brushed: S({ color: 0xc4c8cc, map: brushed, roughness: 0.34, metalness: 0.9 }),
    rubber: S({ color: 0x1b1c1e, roughness: 0.92 }),
    pad: S({ color: 0x2e3035, roughness: 0.9, bumpMap: quilt, bumpScale: 1.2 }),
    tread: S({ color: 0xa4a8ac, roughness: 0.42, metalness: 0.85, bumpMap: tread, bumpScale: 3 }),
    harness: S({ color: 0xc8481e, roughness: 0.8 }),
    cage: S({ color: 0xc9cdd1, roughness: 0.38, metalness: 0.75 }),
    soft: S({ color: 0x2c2e33, roughness: 0.82 }),
    stitch: S({ color: 0xb8b2a6, roughness: 0.9 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 0.7) }),
  };
  return _mats;
}

// a metal wheel like the rover's, a size up: an open rim with chevron grousers, flexure spokes and a cap
function wheel(side) {
  const M = mats(), W = new Builder(), R = WHEEL_R;
  W.add(new THREE.CylinderGeometry(R - 0.03, R - 0.03, 0.42, 36, 1, true), M.rim, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [-0.21, 0.21]) W.add(new THREE.TorusGeometry(R - 0.03, 0.028, 5, 28), M.rim, x, 0, 0, 0, Math.PI / 2, 0);
  const blade = new THREE.BoxGeometry(0.23, 0.07, 0.04), N = 20, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const a = (i / N) * Math.PI * 2; q.setFromEuler(e.set(a, s * 0.45, 0, 'XYZ'));
    W.addM(blade, M.grouser, m.compose(new THREE.Vector3(s * 0.1, Math.cos(a) * R, Math.sin(a) * R), q, one));
  }
  W.add(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 16), MAT.darkAlu, 0, 0, 0, 0, 0, Math.PI / 2);
  for (let k = 0; k < 6; k++) W.add(new THREE.TorusGeometry(0.25, 0.016, 4, 10, Math.PI * 0.7), MAT.alu, 0, 0, 0, (k / 6) * Math.PI * 2, Math.PI / 2, 0);
  W.add(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 16), M.accent, side * 0.24, 0, 0, 0, 0, Math.PI / 2);
  return W.build();
}
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8); beamGeo.rotateX(Math.PI / 2);
function beam(r, mat) { const m = new THREE.Mesh(beamGeo, mat); m.userData.r = r; m.castShadow = true; return m; }
const _d = new THREE.Vector3(), _zA = new THREE.Vector3(0, 0, 1);
function setBeam(m, a, b) {
  m.position.copy(a).add(b).multiplyScalar(0.5);
  _d.subVectors(b, a); const len = _d.length();
  m.quaternion.setFromUnitVectors(_zA, _d.divideScalar(Math.max(len, 1e-4)));
  m.scale.set(m.userData.r, m.userData.r, len);
}

// the dash screen: speed, heading of the wheels and the seats, redrawn a few times a second
const FONT = '"JetBrains Mono", ui-monospace, monospace';
function drawDash(S, s, night) {
  const { x, c } = S, W = c.width, H = c.height;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1214'); g.addColorStop(1, '#040707'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#1f2e2a'; x.lineWidth = 4; x.strokeRect(3, 3, W - 6, H - 6);
  x.fillStyle = '#5f7a72'; x.font = `500 22px ${FONT}`; x.textBaseline = 'top'; x.fillText('CREW CRAWLER', 20, 16); x.fillText('6 SEATS', W - 120, 16);
  const kmh = Math.abs(s.speed || 0) * 3.6;
  x.fillStyle = '#d8efe6'; x.font = `600 92px ${FONT}`; x.fillText(kmh.toFixed(0).padStart(2, '0'), 20, 52); x.fillStyle = '#5f7a72'; x.font = `500 24px ${FONT}`; x.fillText('KM/H', 150, 118);
  // a bar for the speed against its top
  x.fillStyle = '#18201e'; x.fillRect(20, 160, W - 40, 14); x.fillStyle = s.speed < -0.3 ? '#ffb21e' : '#7fe0c0'; x.fillRect(20, 160, (W - 40) * Math.min(1, kmh / 60), 14);
  // the six seats, seen from above
  for (let i = 0; i < 6; i++) { const r = Math.floor(i / 2), col = i % 2; x.strokeStyle = i === 0 ? '#ffb21e' : '#7fe0c0'; x.lineWidth = 3; x.strokeRect(W - 150 + col * 52, 60 + r * 30, 40, 22); }
  x.fillStyle = '#5f7a72'; x.font = `500 18px ${FONT}`; x.fillText(night > 0.3 ? 'LAMPS ON' : 'DAY', 20, 186 > H - 26 ? H - 26 : 186);
  S.t.needsUpdate = true;
}

export function buildCrawler() {
  makeMaterials(); const M = mats();
  const B = new Builder(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const frame = (x, y, z, rx = 0, ry = 0) => { const F = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return (geo, mat, lx = 0, ly = 0, lz = 0, a = 0, b = 0, c = 0) => B.addM(geo, mat, F.clone().multiply(new THREE.Matrix4().compose(V(lx, ly, lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c)), new THREE.Vector3(1, 1, 1)))); };

  // ---- chassis: a long spine with a belly pan, a coloured stripe and the deck plate ----
  B.add(new RoundedBoxGeometry(2.2, 0.12, 6.7, 3, 0.05), MAT.hull, 0, 0.84, 0);
  B.add(new RoundedBoxGeometry(2.26, 0.08, 6.76, 2, 0.03), M.accent, 0, 0.8, 0);
  B.add(new THREE.BoxGeometry(1.9, 0.1, 6.3), MAT.darkAlu, 0, 0.74, 0);
  // ---- the stepped floor: each row's footwell in tread plate, the seat platforms and risers between levels ----
  const FWs = ROWS.map((r) => r.y - 0.32);
  ROWS.forEach((r, i) => {
    const fw = FWs[i], z0 = r.z - 1.02, z1 = r.z - 0.24; // the footwell runs from the feet to the cushion's front edge
    if (i > 0) B.add(new THREE.BoxGeometry(2.1, fw - 0.84, z1 - z0 + 0.1), MAT.hull, 0, (fw + 0.84) / 2, (z0 + z1) / 2); // raised floor block
    B.add(new THREE.BoxGeometry(2.0, 0.014, z1 - z0), M.tread, 0, fw + 0.007, (z0 + z1) / 2);
    // the seat platform under the cushions (to the back of the row), its riser face
    B.add(new RoundedBoxGeometry(2.1, r.y - 0.84 - 0.08, 0.86, 3, 0.05), MAT.hull, 0, (r.y - 0.08 + 0.84) / 2, r.z + 0.19);
    B.add(new THREE.BoxGeometry(2.0, r.y - 0.08 - fw, 0.012), M.trim, 0, (r.y - 0.08 + fw) / 2, z1 + 0.006);
  });
  // ---- body sides: painted panels along each side, stepped down to the rows' sills, with side steps between the wheels ----
  for (const s of [-1, 1]) {
    ROWS.forEach((r, i) => {
      const z0 = r.z - 1.05, z1 = r.z + 0.6, top = r.y + 0.12;
      B.add(new RoundedBoxGeometry(0.1, top - 0.84, z1 - z0, 3, 0.04), M.paint, s * 1.1, (top + 0.84) / 2, (z0 + z1) / 2);
      B.add(new RoundedBoxGeometry(0.16, 0.05, z1 - z0, 2, 0.02), M.pad, s * 1.1, top + 0.02, (z0 + z1) / 2); // padded sill
      // storage box beside each seat (its padded lid an arm rest)
      B.add(new RoundedBoxGeometry(0.16, 0.26, 0.6, 2, 0.03), MAT.white, s * 0.96, r.y + 0.05, r.z + 0.06);
      B.add(new RoundedBoxGeometry(0.17, 0.045, 0.58, 2, 0.02), M.pad, s * 0.96, r.y + 0.2, r.z + 0.06);
      B.add(new THREE.BoxGeometry(0.008, 0.05, 0.08), M.brushed, s * 0.877, r.y + 0.1, r.z + 0.06);
      // a step outboard, between the wheels: tread plate on two brackets
      const sz = [-1.7, 0, 1.7][i];
      B.add(new THREE.BoxGeometry(0.32, 0.03, 0.42), M.tread, s * 1.3, 0.56, sz);
      for (const dz of [-0.16, 0.16]) B.beam(V(s * 1.15, 0.78, sz + dz), V(s * 1.38, 0.55, sz + dz), 0.02, MAT.darkAlu);
    });
    // fenders over the wheels
    for (const z of WZ) B.add(new THREE.CylinderGeometry(WHEEL_R + 0.12, WHEEL_R + 0.12, 0.48, 18, 1, true, Math.PI / 2 - 0.9, 1.8), M.paint, s * WX, WHEEL_R + 0.06, z, 0, 0, Math.PI / 2);
  }
  // ---- the prow: a sloped nose with the headlamps, a light bar and a skid plate ----
  B.add(new RoundedBoxGeometry(2.2, 0.62, 0.95, 3, 0.1), M.paint, 0, 1.12, -3.0, -0.3, 0, 0);
  B.add(new RoundedBoxGeometry(2.24, 0.1, 0.5, 2, 0.03), M.accent, 0, 0.86, -3.3);
  B.add(new THREE.BoxGeometry(1.8, 0.06, 0.4), MAT.darkAlu, 0, 0.66, -3.25, 0.35, 0, 0);
  B.add(new RoundedBoxGeometry(1.0, 0.07, 0.06, 2, 0.02), M.trim, 0, 1.42, -3.32);
  for (const x of [-0.75, 0.75]) B.add(new THREE.CylinderGeometry(0.14, 0.15, 0.08, 20), M.trim, x, 1.0, -3.46, Math.PI / 2 + 0.3, 0, 0); // lamp housings

  // ---- the driver's station ----
  const fz = ROWS[0].z, fw0 = FWs[0];
  // the dash: a full-width panel across the front of the cab, soft-touch top, a hood over the driver's screen
  B.add(new RoundedBoxGeometry(2.1, 0.5, 0.4, 3, 0.06), M.trim, 0, fw0 + 0.42, fz - 1.18);
  B.add(new RoundedBoxGeometry(2.12, 0.05, 0.46, 2, 0.02), M.soft, 0, fw0 + 0.7, fz - 1.16);
  const scrMk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return { c, x: c.getContext('2d'), t, mat: new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1), toneMapped: false }) }; };
  const dash = scrMk(512, 224);
  const pod = frame(-SX, fw0 + 0.82, fz - 1.12, -0.35);
  pod(new RoundedBoxGeometry(0.62, 0.28, 0.14, 3, 0.04), M.trim);
  pod(new RoundedBoxGeometry(0.68, 0.04, 0.2, 2, 0.015), M.soft, 0, 0.155, 0.03);
  pod(new THREE.BoxGeometry(0.56, 0.245, 0.004), M.brushed, 0, 0, 0.071);
  pod(new THREE.PlaneGeometry(0.54, 0.235), dash.mat, 0, 0, 0.074);
  // a passenger screen on the right, and a row of switches on the left
  const ps = frame(SX, fw0 + 0.68, fz - 1.0, -0.5);
  ps(new RoundedBoxGeometry(0.34, 0.2, 0.05, 2, 0.02), M.trim);
  ps(new THREE.PlaneGeometry(0.3, 0.16), MAT.lit, 0, 0, 0.026);
  const sw = frame(-SX - 0.42, fw0 + 0.66, fz - 0.99, -0.5);
  for (let i = 0; i < 4; i++) { sw(new RoundedBoxGeometry(0.04, 0.06, 0.03, 1, 0.008), M.rubber, -0.07 + i * 0.05, 0, 0); sw(new THREE.BoxGeometry(0.02, 0.008, 0.006), M.led, -0.07 + i * 0.05, 0.045, 0); }
  // grab bar across the dash in front of the right-hand seat
  B.beam(V(SX - 0.3, fw0 + 0.82, fz - 0.92), V(SX + 0.3, fw0 + 0.82, fz - 0.92), 0.02, M.rubber, 10);
  for (const dx of [-0.3, 0.3]) B.beam(V(SX + dx, fw0 + 0.72, fz - 0.98), V(SX + dx, fw0 + 0.82, fz - 0.92), 0.012, M.brushed);
  // the steering column up to the wheel
  const col = frame(WHEEL.x, WHEEL.y, WHEEL.z, WHEEL.tilt);
  col(new RoundedBoxGeometry(0.11, 0.1, 0.42, 2, 0.03), M.trim, 0, -0.01, -0.28);
  col(new THREE.BoxGeometry(0.16, 0.012, 0.04), M.brushed, 0, 0, -0.1);
  // a centre console between the front seats, a cupholder box between each pair behind
  B.add(new RoundedBoxGeometry(0.22, 0.42, 0.8, 2, 0.04), M.trim, 0, fw0 + 0.2, fz - 0.62);
  B.add(new THREE.BoxGeometry(0.17, 0.012, 0.5), M.brushed, 0, fw0 + 0.415, fz - 0.6);
  for (let i = 1; i < 3; i++) B.add(new RoundedBoxGeometry(0.18, 0.2, 0.36, 2, 0.03), M.trim, 0, ROWS[i].y + 0.02, ROWS[i].z + 0.1);
  B.add(new THREE.BoxGeometry(0.12, 0.06, 0.2), M.rubber, -SX - 0.26, fw0 + 0.03, fz - 0.98, 0.5, 0, 0); // foot rest
  // footrests for the passengers (a bar across each footwell)
  ROWS.forEach((r, i) => { if (i) B.beam(V(-0.95, FWs[i] + 0.08, r.z - 0.95), V(0.95, FWs[i] + 0.08, r.z - 0.95), 0.02, M.brushed); });

  // ---- six bucket seats, as in the rover: a trim shell, quilted cushion and bolsters, a backrest open for the pack ----
  for (const p of CSEATS) {
    const { x, y, z } = p;
    for (const dx of [-0.24, 0.24]) B.add(new THREE.BoxGeometry(0.04, 0.04, 0.52), M.brushed, x + dx, y - 0.07, z - 0.05);
    B.add(new RoundedBoxGeometry(0.62, 0.05, 0.56, 2, 0.02), M.trim, x, y - 0.045, z - 0.05);
    B.add(new RoundedBoxGeometry(0.44, 0.07, 0.5, 2, 0.03), M.fabric, x, y, z - 0.06);
    for (const dx of [-0.265, 0.265]) { B.add(new RoundedBoxGeometry(0.1, 0.13, 0.52, 2, 0.04), M.fabric, x + dx, y + 0.025, z - 0.06); B.add(new THREE.BoxGeometry(0.006, 0.004, 0.46), M.stitch, x + dx, y + 0.091, z - 0.06); }
    B.add(new THREE.BoxGeometry(0.44, 0.004, 0.006), M.stitch, x, y + 0.036, z + 0.17);
    const bk = frame(x, y + 0.48, z + 0.5, 0.07);
    bk(new RoundedBoxGeometry(0.66, 1.02, 0.06, 2, 0.025), M.trim);
    for (const dx of [-0.29, 0.29]) bk(new RoundedBoxGeometry(0.11, 0.8, 0.16, 2, 0.04), M.fabric, dx, -0.05, -0.08);
    bk(new RoundedBoxGeometry(0.46, 0.22, 0.1, 2, 0.04), M.fabric, 0, -0.36, -0.07);
    for (const dx of [-0.1, 0.1]) bk(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), M.brushed, dx, 0.6, -0.06, -0.2, 0, 0);
    bk(new RoundedBoxGeometry(0.32, 0.2, 0.12, 2, 0.05), M.fabric, 0, 0.74, -0.12);
    for (const dx of [-0.17, 0.17]) bk(new THREE.BoxGeometry(0.05, 0.86, 0.012), M.harness, dx, 0.02, -0.165);
    for (const dx of [-0.17, 0.17]) bk(new THREE.BoxGeometry(0.05, 0.012, 0.2), M.harness, dx, 0.45, -0.07);
    for (const dx of [-0.2, 0.2]) B.add(new THREE.BoxGeometry(0.2, 0.012, 0.05), M.harness, x + dx, y + 0.043, z + 0.2);
    B.add(new RoundedBoxGeometry(0.08, 0.02, 0.06, 1, 0.006), M.brushed, x, y + 0.047, z + 0.2);
    // a seat number on the back of the shell, for whoever sits behind
    // (drawn as small plates below)
  }

  // ---- roll cage: four hoops stepped up with the rows, rails along the top, padding over the heads ----
  const cageM = M.cage, HZ = [-2.15, -0.68, 0.9, 2.5], HT = [2.86, 2.98, 3.14, 3.22], HW = 1.06;
  const hoop = (z, top, r) => { const pts = [V(-HW, 0.95, z), V(-HW, top - 0.45, z), V(-HW * 0.8, top, z), V(HW * 0.8, top, z), V(HW, top - 0.45, z), V(HW, 0.95, z)];
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, r, 8), cageM); };
  HZ.forEach((z, i) => hoop(z, HT[i], i === 0 ? 0.034 : 0.04));
  for (const x of [-HW * 0.8, HW * 0.8]) for (let i = 0; i < 3; i++) B.beam(V(x, HT[i], HZ[i]), V(x, HT[i + 1], HZ[i + 1]), 0.032, cageM, 10);
  for (let i = 0; i < 3; i++) { const zm = (HZ[i] + HZ[i + 1]) / 2, ym = (HT[i] + HT[i + 1]) / 2; B.beam(V(-HW * 0.8, ym, zm), V(HW * 0.8, ym, zm), 0.024, cageM, 10); }
  for (let i = 0; i < 4; i++) B.beam(V(-0.62, HT[i] - 0.01, HZ[i]), V(0.62, HT[i] - 0.01, HZ[i]), 0.048, M.pad, 12); // padding across each hoop's top
  for (const s of [-1, 1]) B.beam(V(s * HW, 1.0, HZ[0]), V(s * 0.95, fw0 + 0.7, fz - 1.0), 0.026, cageM, 10); // braces to the dash
  // grab handles on the hoop posts for each row of passengers, and a shade canopy over the back row
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) {
    const z = HZ[i], y0 = ROWS[Math.min(2, i - 1)].y + 0.5;
    B.beam(V(s * (HW - 0.07), y0, z), V(s * (HW - 0.07), y0 + 0.42, z), 0.024, M.rubber, 10);
    B.beam(V(s * HW, y0 - 0.04, z), V(s * (HW - 0.07), y0, z), 0.012, M.brushed); B.beam(V(s * HW, y0 + 0.46, z), V(s * (HW - 0.07), y0 + 0.42, z), 0.012, M.brushed);
  }

  // ---- the back: a cargo rack with cases in foil and white, a solar panel over it, tail lamps, a mast with a beacon ----
  const RZ = 2.95, RY = ROWS[2].y - 0.1;
  B.add(new RoundedBoxGeometry(2.2, RY - 0.84, 1.1, 3, 0.05), M.paint, 0, (RY + 0.84) / 2, RZ + 0.05);
  B.add(new THREE.BoxGeometry(2.0, 0.014, 0.98), M.tread, 0, RY + 0.007, RZ + 0.05);
  for (const s of [-1, 1]) { B.beam(V(s * 1.0, RY, RZ - 0.42), V(s * 1.0, RY + 0.36, RZ - 0.42), 0.02, M.brushed); B.beam(V(s * 1.0, RY, RZ + 0.52), V(s * 1.0, RY + 0.36, RZ + 0.52), 0.02, M.brushed);
    B.beam(V(s * 1.0, RY + 0.36, RZ - 0.42), V(s * 1.0, RY + 0.36, RZ + 0.52), 0.02, M.brushed); }
  B.beam(V(-1.0, RY + 0.36, RZ + 0.52), V(1.0, RY + 0.36, RZ + 0.52), 0.02, M.brushed);
  B.add(new THREE.BoxGeometry(0.9, 0.42, 0.7), MAT.gold, -0.45, RY + 0.21, RZ + 0.08);
  for (const [x, w] of [[0.32, 0.5], [0.78, 0.36]]) { B.add(new RoundedBoxGeometry(w, 0.3, 0.5, 2, 0.03), MAT.white, x, RY + 0.15, RZ + 0.08); B.add(new THREE.BoxGeometry(w * 0.6, 0.02, 0.04), M.accent, x, RY + 0.2, RZ - 0.18); }
  B.add(new RoundedBoxGeometry(0.62, 0.05, 0.26, 2, 0.015), M.rubber, 0.2, RY + 0.33, RZ + 0.08); // a strap across the cases
  B.panel(2.0, 1.1, MAT.solar, MAT.alu, 0, HT[3] + 0.08, RZ - 0.05, 0.05, 0, 0);
  for (const s of [-1, 1]) B.beam(V(s * 0.9, HT[3], HZ[3]), V(s * 0.9, HT[3] + 0.07, RZ + 0.4), 0.02, cageM);
  for (const x of [-0.95, 0.95]) B.add(new THREE.BoxGeometry(0.03, 0.4, 0.8), MAT.rad, x * 1.12, 1.15, RZ + 0.05);
  B.add(new THREE.BoxGeometry(2.1, 0.08, 0.04), MAT.darkAlu, 0, 0.9, RZ + 0.62);
  for (const x of [-1.45, 1.45]) B.add(new THREE.BoxGeometry(0.42, 0.42, 0.03), MAT.black, x, 0.62, RZ + 0.2); // mud flaps
  B.beam(V(-1.0, RY + 0.36, RZ + 0.45), V(-1.0, HT[3] + 0.6, RZ + 0.45), 0.014, MAT.alu); B.light(MAT.beacon, -1.0, HT[3] + 0.62, RZ + 0.45, 0.05, 'beacon', 0.4);

  const g = B.build();
  g.children.forEach((c) => { if (c.isMesh && !c.material.isMeshBasicMaterial) { c.castShadow = true; c.receiveShadow = true; } });
  // name plates: on both sides of the nose, and across the back
  for (const s of [-1, 1]) {
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.2), label('CREW CRAWLER', { w: 768, h: 128, size: 72, color: '#1b1a18' })); tag.position.set(s * 1.156, 1.08, -1.95); tag.rotation.y = s * Math.PI / 2; g.add(tag);
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), label('6 SEATS', { w: 512, h: 128, size: 72, color: '#b24a1c' })); n.position.set(s * 1.156, 1.08, -0.75); n.rotation.y = s * Math.PI / 2; g.add(n);
  }
  { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.2), label('CREW CRAWLER · 6', { w: 1024, h: 128, size: 72, color: '#1b1a18' })); b.position.set(-0.1, (RY + 0.84) / 2, RZ + 0.605); g.add(b); }
  // seat numbers on the seat backs (2 to 6 can be read from the row behind; 1 is the driver)
  CSEATS.forEach((p, i) => { if (!i) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), label(String(i + 1), { w: 128, h: 128, size: 96, color: '#d8d2c4' }));
    m.position.set(p.x + 0.24, p.y + 0.9, p.z + 0.54); g.add(m); });

  // ---- moving parts: the steering wheel, the pedals, the brake lamps ----
  const colG = new THREE.Group(); colG.position.set(WHEEL.x, WHEEL.y, WHEEL.z); colG.rotation.x = WHEEL.tilt; g.add(colG);
  const SW = new Builder(), R = WHEEL.r;
  SW.add(new THREE.TorusGeometry(R, 0.021, 12, 56), M.rubber);
  for (const a of GRIP) SW.add(new THREE.TorusGeometry(R, 0.028, 12, 14, 0.75), M.pad, 0, 0, 0, 0, 0, a - 0.375);
  SW.add(new THREE.TorusGeometry(R, 0.025, 10, 6, 0.16), M.accent, 0, 0, 0, 0, 0, Math.PI * 0.5 - 0.08);
  for (const sx of [-1, 1]) { const sp = new THREE.CylinderGeometry(0.012, 0.022, R - 0.05, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.5); SW.add(sp, M.trim, sx * (R / 2 + 0.03), -0.005, -0.012); }
  SW.add(new THREE.BoxGeometry(0.022, R - 0.05, 0.012), M.brushed, 0, -R / 2, -0.014);
  SW.add(new RoundedBoxGeometry(0.13, 0.1, 0.05, 3, 0.02), M.trim, 0, -0.005, -0.01);
  SW.add(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 20), M.accent, 0, 0, 0.017, Math.PI / 2, 0, 0);
  const spin = SW.build(); colG.add(spin);
  const pedal = (x, w) => { const P = new Builder(); P.add(new RoundedBoxGeometry(w, 0.15, 0.025, 2, 0.008), M.rubber, 0, 0.1, 0); P.add(new THREE.BoxGeometry(0.02, 0.1, 0.02), M.rubber, 0, 0.03, 0.005);
    const p = P.build(); p.position.set(x, fw0 + 0.01, fz - 0.98); p.rotation.x = 0.75; g.add(p); return p; };
  const pedals = [pedal(-SX + 0.11, 0.07), pedal(-SX - 0.09, 0.1)];
  const tailM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.03, 0.02) });
  for (const x of [-0.85, 0.85]) { const l = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.08, 0.03, 2, 0.01), tailM); l.position.set(x, 1.05, RZ + 0.61); g.add(l); }
  // the cabin's spill light (screens and footwell at night)
  const spill = new THREE.PointLight(0xcfe6ff, 0, 1.9, 2); spill.position.set(-SX, fw0 + 1.0, fz - 0.9); g.add(spill);
  const cockpit = { spill, spin, pedals, dash, dashT: 0, wheelA: 0, grip: [new THREE.Vector3(), new THREE.Vector3()], colG };
  // headlamps: two lit discs and two spots
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.3, 0.28) }), lamps = [];
  for (const x of [-0.75, 0.75]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), lampM); l.position.set(x, 1.0, -3.505); l.rotation.set(0.3, Math.PI, 0); g.add(l); }
  for (const x of [-0.72, 0.72]) { const sp = new THREE.SpotLight(0xfff3e0, 0, 110, 0.55, 0.5, 1.5); sp.position.set(x, 1.0, -3.6); sp.target.position.set(x * 2, -0.8, -26); g.add(sp, sp.target); lamps.push(sp); }
  // ---- wheels on four bogies ----
  const wheels = WHEELS.map(([x, z, steer]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, WHEEL_R, z); g.add(pivot);
    const w = wheel(Math.sign(x)); pivot.add(w);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.14), MAT.darkAlu); fork.position.set(-Math.sign(x) * 0.27, 0.22, 0); pivot.add(fork); fork.castShadow = true;
    return { pivot, w, x, z, steer, travel: 0 };
  });
  const bogies = [];
  for (const sx of [-1, 1]) for (const b of BOGIES) {
    const o = { side: sx, b, strut: beam(0.07, MAT.darkAlu), a0: beam(0.055, MAT.darkAlu), a1: beam(0.055, MAT.darkAlu), joint: new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mats().accent) };
    for (const k of ['strut', 'a0', 'a1', 'joint']) g.add(o[k]);
    bogies.push(o);
  }
  g.userData = { ...g.userData, wheels, bogies, lampM, lamps, tailM, cockpit, beam: 'dipped', seats: CSEATS };
  return g;
}

const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _w = new THREE.Vector3(), _l = new THREE.Vector3(), _hub = [new THREE.Vector3(), new THREE.Vector3()], _piv = new THREE.Vector3(), _bog = new THREE.Vector3();
export function poseCrawler(g, s, groundAt, night, t, dt) {
  g.position.copy(s.pos);
  const shake = s.bump * 0.03, bob = s.float ? 1 : 0;
  g.position.y += Math.sin(t * 31) * shake + bob * Math.sin(t * 1.3) * 0.05;
  g.quaternion.setFromEuler(_e.set(s.pitch + Math.sin(t * 23) * shake * 0.5 + bob * Math.sin(t * 1.1) * 0.03, s.yaw, s.roll + bob * Math.sin(t * 0.9) * 0.04, 'YXZ'));
  g.updateMatrixWorld(true);
  _m.copy(g.matrixWorld).invert();
  const { wheels, bogies, lampM, lamps, tailM, cockpit: ck } = g.userData;
  const spin = s.spin * 0.5 / WHEEL_R;
  for (const w of wheels) {
    _w.set(w.x, 0, w.z).applyMatrix4(g.matrixWorld);
    const want = s.air || s.float ? -0.3 : THREE.MathUtils.clamp(_l.set(_w.x, groundAt(_w.x, _w.z), _w.z).applyMatrix4(_m).y, -0.32, 0.38);
    w.travel += (want - w.travel) * (1 - Math.exp(-dt * 25));
    w.pivot.position.y = WHEEL_R + w.travel;
    w.w.rotation.x = -spin;
    w.pivot.rotation.y = -s.steer * w.steer;
  }
  // each bogie: a strut down from the chassis to its pivot, an arm out to each of its two hubs
  for (const o of bogies) {
    const x = o.side * 1.12, side = o.side < 0 ? 0 : 1;
    o.b.w.forEach((wi, i) => { const w = wheels[wi * 2 + side]; _hub[i].set(o.side * (WX - 0.27), w.pivot.position.y + 0.2, w.z); });
    _bog.set(x, (_hub[0].y + _hub[1].y) / 2 + 0.18, o.b.z); _piv.set(x, 0.86, o.b.z);
    setBeam(o.strut, _piv, _bog); setBeam(o.a0, _bog, _hub[0]); setBeam(o.a1, _bog, _hub[1]); o.joint.position.copy(_bog);
  }
  // the steering wheel turns with the steering, the grip points follow it (relative to the driver's seat)
  const want = THREE.MathUtils.clamp(s.steer * (s.float ? 1 / 0.3 : (1 + Math.abs(s.speed) / 10) / 0.55), -1, 1) * WHEEL_TURN;
  ck.wheelA += (want - ck.wheelA) * (1 - Math.exp(-dt * 14));
  ck.spin.rotation.z = -ck.wheelA;
  ck.colG.updateMatrix();
  for (let i = 0; i < 2; i++) { const a = GRIP[i] - ck.wheelA; ck.grip[i].set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0).applyMatrix4(ck.colG.matrix).sub(SEAT0); }
  ck.pedals[0].rotation.x = 0.75 - Math.max(0, s.thr || 0) * 0.32;
  ck.pedals[1].rotation.x = 0.75 - (s.brk || 0) * 0.26;
  ck.spill.intensity = night * 0.5;
  ck.dash.mat.color.setScalar(1 - night * 0.25);
  ck.dashT -= dt; if (ck.dashT <= 0) { ck.dashT = 0.25; drawDash(ck.dash, s, night); }
  tailM.color.setRGB((s.brk || 0) > 0.3 ? 3 : 0.35 + night * 0.8, 0.03, 0.02);
  lampM.color.setScalar(0.3 + night * 6);
  const hb = g.userData.beam === 'high';
  for (const l of lamps) { l.decay = 0.7; l.intensity = night * (hb ? 95 : 36); l.distance = hb ? 190 : 80; l.angle = hb ? 0.28 : 0.34; l.penumbra = hb ? 0.4 : 0.55;
    l.target.position.set(Math.sign(l.position.x) * (hb ? 1.1 : 1.8), hb ? 0.1 : -1.4, hb ? -44 : -30); }
}
