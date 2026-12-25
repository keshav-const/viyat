// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// People for the games: an athletic human figure, eight heads tall, made as one continuous skinned mesh per kit
// (the same geometry for every figure in that kit, the paints shared too). The body is swept from measured
// profiles: a skull with a jaw, brow, nose, ears and simple eyes; a neck that rises out of the trapezius; a chest,
// waist and hips; deltoids that move with the arms; upper arms with biceps and triceps, forearms that taper to the
// wrist; hands with a palm, four jointed fingers and a thumb (or batting or keeping gloves); thighs, knees, calves
// and ankles; shoes with a sole, a toe-spring and studs. The kit is part of the skin: a shirt that hangs over the
// trousers or shorts with a collar and hemmed sleeves, socks, pads, a cap, a helmet with its grille, or hair.
// Elbows and knees bend through a half-angle bone, so they keep their volume, and the shoulders and hips are domes
// that turn inside the body, so no pose opens a gap.
//
// Poses are procedural: each frame a game asks for one or more (idle, run, bat, bowl, field, throw, catch, keep,
// goalkeeper set and dive, kick, cheer); they are blended into the joints, the hips settle so the standing foot is
// on the ground, a hand can be sent to a point by a two-bone reach, and a foot by a two-bone leg solve (running,
// batting and bowling plant their feet this way, so they don't slide). Running is a real gait: stride length and
// cadence come from the speed, the stance foot moves back at exactly the body's speed, the hips rise and dip, the
// pelvis and chest counter-rotate, the arms swing against the legs, the head stays level, and the body leans
// forward as it speeds up and into a curve as it turns.
//
// A figure is about 1.8 m tall (each one a little different) with its feet at y = 0, facing +z, its left hand at
// +x. Joint angles follow three.js: a limb hangs along -y; rotating a shoulder or hip about x by a negative angle
// swings it forward, a knee or elbow bends with + (knee, shin goes back) or - (elbow, forearm comes forward).
import * as THREE from 'three';

const HIP_Y = 0.95, THIGH = 0.44, SHIN = 0.42, FOOT = 0.07, UARM = 0.29, FARM = 0.26, PALM = 0.075;
export const BODY = { HIP_Y, THIGH, SHIN, UARM, FARM, PALM, REACH: UARM + FARM + PALM };
const JOINTS = ['hips', 'spine', 'neck', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, sstep = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const sst = (a, b, x) => sstep((x - a) / (b - a)), gau = (x, s) => Math.exp(-(x * x) / (2 * s * s));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (s, k) => { const x = Math.sin((s + 1) * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- the skeleton ----------
// bones: name, parent, offset from the parent at rest. ("eh"/"kh" are half-angle helpers at the elbow and knee,
// "fg"/"fd" the fingers' two segments, "tb" the thumb.) ls lengthens the hand for gloves.
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'ehL', 'elL', 'haL', 'fgL', 'fdL', 'tbL', 'shR', 'ehR', 'elR', 'haR', 'fgR', 'fdR', 'tbR', 'thL', 'khL', 'knL', 'ftL', 'thR', 'khR', 'knR', 'ftR'];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
function layout(ls = 1) {
  const L = { hips: [null, 0, HIP_Y, 0], spine: ['hips', 0, 0.08, 0], chest: ['spine', 0, 0.2, 0], neck: ['chest', 0, 0.27, -0.012], head: ['neck', 0, 0.1, 0.012] };
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    L['sh' + S] = ['chest', x * 0.178, 0.205, -0.012]; L['eh' + S] = ['sh' + S, 0, -UARM, 0]; L['el' + S] = ['sh' + S, 0, -UARM, 0]; L['ha' + S] = ['el' + S, 0, -FARM, 0];
    L['fg' + S] = ['ha' + S, 0, -0.092 * ls, 0]; L['fd' + S] = ['fg' + S, 0, -0.044 * ls, 0]; L['tb' + S] = ['ha' + S, -x * 0.009, -0.026 * ls, 0.026 * Math.sqrt(ls)];
    L['th' + S] = ['hips', x * 0.09, -0.02, 0]; L['kh' + S] = ['th' + S, 0, -THIGH, 0]; L['kn' + S] = ['th' + S, 0, -THIGH, 0]; L['ft' + S] = ['kn' + S, 0, -SHIN, 0];
  }
  const W = {}; for (const n of BONES) { const [p, x, y, z] = L[n]; W[n] = p ? [W[p][0] + x, W[p][1] + y, W[p][2] + z] : [x, y, z]; }
  return { L, W };
}

// ---------- building the mesh ----------
// A builder collects skinned vertices (position and up to four bone weights) and triangles per paint slot; parts
// are rows of points joined into bands (tubes, shells, caps), each triangle turned to face outward.
const SLOTS = ['skin', 'shirt', 'pants', 'socks', 'shoe', 'sole', 'hair', 'hat', 'glove', 'pad', 'steel', 'eyeW', 'iris', 'lip', 'trim'];
const SL = Object.fromEntries(SLOTS.map((n, i) => [n, i]));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
class Builder {
  constructor() { this.P = []; this.W = []; this.I = SLOTS.map(() => []); }
  v(p, w) { this.P.push(p.x, p.y, p.z); this.W.push(w); return this.P.length / 3 - 1; }
  tri(slot, a, b, c, out) {
    if (out) { // turn it to face out (out: a direction, or a function of the triangle's centre giving one)
      const P = this.P, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const o = typeof out === 'function' ? out((ax + P[b * 3] + P[c * 3]) / 3, (ay + P[b * 3 + 1] + P[c * 3 + 1]) / 3, (az + P[b * 3 + 2] + P[c * 3 + 2]) / 3) : out;
      if (nx * o.x + ny * o.y + nz * o.z < 0) { const t = b; b = c; c = t; }
    }
    this.I[slot].push(a, b, c);
  }
  // rows: arrays of vertex indices (a row of one is a point: a cap); joins row k to row k+1, wrapping round if closed
  band(rows, slot, out, closed = true) {
    for (let k = 0; k + 1 < rows.length; k++) {
      const a = rows[k], b = rows[k + 1];
      if (a.length === 1 || b.length === 1) { const p = a.length === 1 ? a[0] : b[0], r = a.length === 1 ? b : a, n = r.length; for (let i = 0; i < (closed ? n : n - 1); i++) this.tri(slot, p, r[i], r[(i + 1) % n], out); continue; }
      const n = a.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const i2 = (i + 1) % n; this.tri(slot, a[i], b[i], b[i2], out); this.tri(slot, a[i], b[i2], a[i2], out); }
    }
  }
  geometry() {
    const n = this.P.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = this.W[i].slice().sort((p, q) => q[1] - p[1]).slice(0, 4), s = w.reduce((t, e) => t + e[1], 0) || 1;
      w.forEach(([b, x], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = x / s; });
    }
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    this.I.forEach((l, s) => { if (l.length) { g.addGroup(idx.length, l.length, s); for (const v of l) idx.push(v); } });
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
const W1 = (b) => [[BI[b], 1]];
const Wm = (a, b, e) => (e <= 0 ? W1(a) : e >= 1 ? W1(b) : [[BI[a], 1 - e], [BI[b], e]]);

// A swept tube: rings along an axis (frame O, A along, U across, F front); each ring is { t, rx (or [rx toward -U,
// rx toward +U]), rf (front), rb (back), x, z (centre offsets), sq (squareness), w (weights), m (paint slot), cap }.
// A change of paint starts a new band on a repeated ring (a hard edge: a hem or a cuff). The ends are capped.
function tubeC(B, { O, A, U, F, n, rings, slot = SL.skin, cap0 = true, cap1 = true, wave = null }) {
  const pt = (r, th) => {
    let s = Math.sin(th), c = Math.cos(th);
    if (r.sq) { const e = 1 - r.sq * 0.55; s = Math.sign(s) * Math.abs(s) ** e; c = Math.sign(c) * Math.abs(c) ** e; }
    const rx = Array.isArray(r.rx) ? (s < 0 ? r.rx[0] : r.rx[1]) : r.rx, k = wave ? 1 + wave(th, r) : 1;
    return O.clone().addScaledVector(A, r.t).addScaledVector(U, s * rx * k + (r.x || 0)).addScaledVector(F, c * (c >= 0 ? r.rf : r.rb) * k + (r.z || 0));
  };
  const ctr = (r) => O.clone().addScaledVector(A, r.t).addScaledVector(U, r.x || 0).addScaledVector(F, r.z || 0);
  // the outward direction at a point: away from the axis at the nearest ring (or along it, past the ends)
  const tr0 = rings[0].t, tr1 = rings[rings.length - 1].t, tlo = Math.min(tr0, tr1), thi = Math.max(tr0, tr1);
  const out = (x, y, z) => { const p = V3(x, y, z), t = p.clone().sub(O).dot(A), tc = clamp(t, tlo, thi); let best = rings[0];
    for (const r of rings) if (Math.abs(r.t - tc) < Math.abs(best.t - tc)) best = r; const d = p.sub(ctr(best)), rad = d.clone().addScaledVector(A, -d.dot(A));
    return rad.lengthSq() < 1e-8 ? A.clone().multiplyScalar(t > (tr0 + tr1) / 2 === tr1 > tr0 ? 1 : -1) : rad; };
  const wt = (r, p) => (typeof r.w === 'function' ? r.w(p) : r.w); // (weights may depend on where the point is)
  const row = (r) => { const a = []; for (let i = 0; i < n; i++) { const p = pt(r, i / n * Math.PI * 2); a.push(B.v(p, wt(r, p))); } return a; };
  // (the segment up to a ring takes that ring's paint; where it changes, the ring before is made twice)
  let band = [], bslot = rings[rings.length > 1 ? 1 : 0].m ?? slot, first = null, last = null;
  rings.forEach((r, k) => {
    const s = r.m ?? slot;
    if (k && s !== bslot) { if (band.length > 1) B.band(band, bslot, out); band = [row(rings[k - 1]), row(r)]; bslot = s; }
    else band.push(row(r));
    if (!k) first = band[0];
  });
  if (band.length > 1) B.band(band, bslot, out); last = band[band.length - 1];
  const cap = (r, rw, dir) => { const cp = ctr(r).addScaledVector(A, dir * (r.cap || 0)), c = B.v(cp, wt(r, cp)), d = A.clone().multiplyScalar(dir); for (let i = 0; i < n; i++) B.tri(r.m ?? slot, c, rw[i], rw[(i + 1) % n], d); };
  if (cap0) cap(rings[0], first, tr1 > tr0 ? -1 : 1); if (cap1) cap(rings[rings.length - 1], last, tr1 > tr0 ? 1 : -1);
}
// a sweep along a path of points (small round bars: the grille, studs, piping)
function sweep(B, pts, r, n, slot, w) {
  const rows = [], up = V3(0, 1, 0);
  pts.forEach((p, k) => {
    const t = (k + 1 < pts.length ? pts[k + 1].clone().sub(p) : p.clone().sub(pts[k - 1])).normalize();
    let u = up.clone().cross(t); if (u.lengthSq() < 1e-4) u = V3(1, 0, 0).cross(t); u.normalize(); const f = t.clone().cross(u);
    const row = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; row.push(B.v(p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r), w)); } rows.push(row);
  });
  const c0 = B.v(pts[0], w), c1 = B.v(pts[pts.length - 1], w);
  const out = (x, y, z) => { const q = V3(x, y, z); let best = pts[0], bd = 1e9; for (const p of pts) { const d = p.distanceToSquared(q); if (d < bd) { bd = d; best = p; } } return q.sub(best); };
  B.band([[c0], ...rows, [c1]], slot, out);
}
// an ellipsoid (radii rx ry rz) at c, turned by euler e, all on one bone; shape(p, x, y, z) may bend it
function blob(B, c, rx, ry, rz, slot, w, nu = 8, nv = 6, e = null, shape = null) {
  const q = e ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)) : null, rows = [];
  const P = (x, y, z) => { const p = V3(x * rx, y * ry, z * rz); if (shape) shape(p, x, y, z); if (q) p.applyQuaternion(q); return p.add(c); };
  rows.push([B.v(P(0, 1, 0), w)]);
  for (let j = 1; j < nv; j++) { const a = j / nv * Math.PI, row = []; for (let i = 0; i < nu; i++) { const b = i / nu * Math.PI * 2; row.push(B.v(P(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)), w)); } rows.push(row); }
  rows.push([B.v(P(0, -1, 0), w)]);
  B.band(rows, slot, (x, y, z) => V3(x, y, z).sub(c));
}

// ---------- the head ----------
// a point on the head (head-centre frame) for a unit direction: a skull fuller at the back, a narrower jaw and chin,
// the nape tucked into the neck, a flatter face with a brow, eye sockets, cheekbones and the angle of the jaw
function headPt(x, y, z, out = V3()) {
  let X = 0.0745 * x, Y = 0.113 * y, Z = 0.097 * z;
  const lo = sst(0.05, -1, y), ax = Math.abs(x), sx = Math.sign(x), fr = sst(0.55, 0.95, z);
  X *= (1 - 0.22 * lo ** 1.5) * (1 + 0.05 * gau(y - 0.4, 0.3)); Y *= 1 - 0.07 * sst(0.55, 1, y);
  if (z < 0) Z *= 1 - 0.44 * lo + 0.07 * gau(y - 0.15, 0.35); else Z /= Math.max(0.42, Math.sqrt(Math.max(0, 1 - y * y))) ** (y < 0 ? 0.8 : 0.35) * (1 + 0.1 * lo); // the face nearly upright, chin under the brow
  if (z > 0) Z -= 0.011 * sst(0.5, 1, z) * (1 - lo * 0.6);
  Z += 0.007 * gau(y - 0.3, 0.09) * fr * gau(ax - 0.3, 0.32);
  Z -= 0.008 * gau(y - 0.13, 0.075) * fr * gau(ax - 0.37, 0.13);
  X += sx * 0.0045 * gau(y + 0.02, 0.14) * sst(0.2, 0.7, z);
  X += sx * 0.008 * gau(y + 0.56, 0.14) * gau(z - 0.05, 0.4);
  Z += 0.01 * gau(y + 0.88, 0.12) * sst(0.6, 1, z);
  Y -= 0.006 * gau(y + 0.9, 0.15) * sst(0.4, 1, z);
  return out.set(X, Y, Z);
}
const hdir = (x, y, z) => V3(x, y, z).normalize();
// rows over the head above a hairline yl(x, z) (a height, for the azimuth's x and z), lifted off the scalp by
// th(v, x, z) (v 0 at the hairline .. 1 at the crown); positions in the head-centre frame
function shellRows(yl, th, nu = 22, nv = 6, lip = 0) {
  const rows = [];
  const at = (phi, v, lift) => { const x = Math.sin(phi), z = Math.cos(phi), e0 = Math.asin(clamp(yl(x, z), -0.95, 0.95)), e = e0 + (Math.PI / 2 - e0) * v, d = hdir(Math.cos(e) * x, Math.sin(e), Math.cos(e) * z);
    return headPt(d.x, d.y, d.z).add(d.multiplyScalar(lift)); };
  if (lip) { const r = []; for (let i = 0; i < nu; i++) r.push(at(i / nu * Math.PI * 2, 0, 0.0012)); rows.push(r); }
  for (let j = 0; j < nv; j++) { const v = j / nv, r = []; for (let i = 0; i < nu; i++) { const phi = i / nu * Math.PI * 2; r.push(at(phi, v, th(v, Math.sin(phi), Math.cos(phi)))); } rows.push(r); }
  rows.push([at(0, 1, th(1, 0, 1))]);
  return rows;
}

// ---------- paints ----------
const paints = new Map();
export function paint(hex, rough = 0.78) {
  const k = hex + ':' + rough; if (!paints.has(k)) paints.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));
  return paints.get(k);
}
export const SKIN = [0x8d5a3b, 0xc58c64, 0x6b4128, 0xe0ad86, 0xa66c45, 0x4f2f1d];
const HAIR = [0x1d1610, 0x2a1c12, 0x120d09, 0x3b2616];
export const KITS = {
  // whites, the batter's helmet, gloves and pads in green
  batter: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'long', collar: true, hat: 'helmet', hatCol: 0x1f5a36, gloves: 0x1f5a36, gloveSize: 1.4, glove: 'bat', pads: 0xf6f4ee, shoe: 0xf2f2f2, sole: 0xcfcfcf, trim: 0x1f5a36 },
  fielder: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'short', collar: true, hat: 'cap', hatCol: 0x23324a, shoe: 0xf2f2f2, sole: 0xcfcfcf, trim: 0x23324a },
  bowler: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'short', collar: true, hat: 'hair', shoe: 0xf2f2f2, sole: 0xcfcfcf, trim: 0x23324a },
  keeper: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'long', collar: true, hat: 'cap', hatCol: 0x7a1a1c, gloves: 0x7a1a1c, gloveSize: 1.75, glove: 'keep', pads: 0xf6f4ee, shoe: 0xf2f2f2, sole: 0xcfcfcf, trim: 0x7a1a1c },
  // a goalkeeper in a bright kit with big gloves
  goalie: { shirt: 0xff8a1f, pants: 0x161616, sleeves: 'long', shorts: true, socks: 0xff8a1f, hat: 'hair', gloves: 0x9be04a, gloveSize: 1.9, glove: 'keep', shoe: 0x1a1a1a, sole: 0x9be04a, studs: true, trim: 0x161616 },
  // the penalty taker: an outfield kit, white shirt, navy shorts, white socks, black boots
  taker: { shirt: 0xf5f5f2, pants: 0x1b2a55, sleeves: 'short', shorts: true, socks: 0xf0f0ea, hat: 'hair', shoe: 0x0e0e0e, sole: 0xe8e8e8, studs: true, trim: 0x1b2a55 },
};

// ---------- the body, built once per kit shape ----------
const geoCache = new Map();
function bodyGeometry(kit, hairStyle) {
  const key = [kit.sleeves, kit.shorts, !!kit.pads, kit.hat, kit.gloves ? kit.gloveSize : 0, kit.glove, kit.studs, kit.collar, kit.hat === 'hair' ? hairStyle : ''].join('|');
  if (geoCache.has(key)) return geoCache.get(key);
  const gsz = kit.gloves ? kit.gloveSize || 1.4 : 1, ls = 1 + (gsz - 1) * 0.25, { W } = layout(ls), B = new Builder(), at = (n) => V3(...W[n]);
  const shorts = !!kit.shorts, longS = kit.sleeves === 'long', Y = V3(0, 1, 0), X = V3(1, 0, 0), Z = V3(0, 0, 1), D = V3(0, -1, 0);

  // --- the trousers or shorts round the pelvis: from the crotch to above the waist (the shirt hangs over the top)
  { const rings = [
      [0.8, 0.03, 0.03, 0.03, 0], [0.815, 0.075, 0.05, 0.055, 0], [0.84, 0.13, 0.08, 0.092, 0], [0.88, 0.152, 0.094, 0.108, 0],
      [0.93, 0.155, 0.098, 0.11, 0], [0.98, 0.15, 0.096, 0.1, 0], [1.03, 0.134, 0.088, 0.088, 0.3], [1.065, 0.124, 0.084, 0.084, 0.5]]
      .map(([t, rx, rf, rb, e]) => ({ t, rx, rf, rb, z: -0.004, w: Wm('hips', 'spine', e) }));
    rings[rings.length - 1].cap = -0.01;
    tubeC(B, { O: V3(), A: Y, U: X, F: Z, n: 16, rings, slot: SL.pants, cap0: false }); }

  // --- the shirt: the hem over the trousers, waist, ribs, chest, the lats under the arms, the trapezius to the collar
  { const sh = [ // y, half-width, front, back, z, weights
      [0.905, 0.182, 0.118, 0.128, -0.004, ['hips', 'hips', 0]], [0.94, 0.176, 0.113, 0.123, -0.004, ['hips', 'hips', 0]], [0.99, 0.16, 0.105, 0.11, -0.004, ['hips', 'spine', 0.3]],
      [1.04, 0.141, 0.099, 0.099, -0.003, ['hips', 'spine', 0.75]], [1.1, 0.143, 0.101, 0.096, -0.002, ['spine', 'spine', 0]], [1.17, 0.153, 0.109, 0.099, 0, ['spine', 'chest', 0.45]],
      [1.24, 0.168, 0.121, 0.105, 0.004, ['spine', 'chest', 0.85]], [1.31, 0.178, 0.125, 0.109, 0.004, ['chest', 'chest', 0]], [1.37, 0.186, 0.116, 0.108, 0, ['chest', 'chest', 0]],
      [1.415, 0.196, 0.1, 0.1, -0.005, ['chest', 'chest', 0]], [1.45, 0.196, 0.086, 0.09, -0.009, ['chest', 'chest', 0]], [1.472, 0.162, 0.074, 0.08, -0.01, ['chest', 'neck', 0.05]],
      [1.492, 0.098, 0.063, 0.069, -0.01, ['chest', 'neck', 0.2]], [1.51, 0.068, 0.057, 0.061, -0.01, ['chest', 'neck', 0.35]]];
    // the outer shoulder rides with the arm a little (a shrug when it is raised), the rest stays with the chest
    const shw = (base) => (p) => { const e = 0.55 * sst(0.11, 0.19, Math.abs(p.x)) * sst(1.3, 1.42, p.y); if (e <= 0) return base; const b = base.map(([i, x]) => [i, x * (1 - e)]); b.push([BI[p.x > 0 ? 'shL' : 'shR'], e]); return b; };
    const rings = sh.map(([t, rx, rf, rb, z, w]) => ({ t, rx, rf, rb, z, w: t > 1.28 ? shw(Wm(...w)) : Wm(...w) }));
    rings.unshift({ t: 0.9, rx: 0.168, rf: 0.106, rb: 0.115, z: -0.004, w: W1('hips') }); // the hem turned under
    if (kit.collar) rings.push({ t: 1.53, rx: 0.068, rf: 0.06, rb: 0.064, z: -0.008, w: Wm('chest', 'neck', 0.5) }, { t: 1.548, rx: 0.064, rf: 0.057, rb: 0.062, z: -0.006, w: Wm('chest', 'neck', 0.55) },
      { t: 1.548, rx: 0.053, rf: 0.048, rb: 0.051, z: -0.006, w: Wm('chest', 'neck', 0.55) });
    else rings.push({ t: 1.52, rx: 0.061, rf: 0.053, rb: 0.057, z: -0.01, w: Wm('chest', 'neck', 0.45), m: SL.trim }, { t: 1.53, rx: 0.057, rf: 0.05, rb: 0.054, z: -0.01, w: Wm('chest', 'neck', 0.45), m: SL.trim },
      { t: 1.53, rx: 0.05, rf: 0.044, rb: 0.047, z: -0.01, w: Wm('chest', 'neck', 0.45), m: SL.trim });
    tubeC(B, { O: V3(), A: Y, U: X, F: Z, n: 18, rings, slot: SL.shirt, cap0: false, cap1: false }); }

  // --- the neck, out of the collar into the skull
  tubeC(B, { O: V3(), A: Y, U: X, F: Z, n: 12, cap0: false, rings: [
    { t: 1.45, rx: 0.058, rf: 0.054, rb: 0.058, z: -0.012, w: W1('chest') }, { t: 1.5, rx: 0.055, rf: 0.05, rb: 0.056, z: -0.01, w: Wm('chest', 'neck', 0.4) },
    { t: 1.55, rx: 0.052, rf: 0.047, rb: 0.054, z: -0.006, w: Wm('neck', 'head', 0.1) }, { t: 1.6, rx: 0.05, rf: 0.046, rb: 0.05, z: 0.002, w: Wm('neck', 'head', 0.5) },
    { t: 1.64, rx: 0.04, rf: 0.04, rb: 0.04, z: 0.006, w: W1('head'), cap: 0.01 }] });

  // --- the head
  const HC = at('head').add(V3(0, 0.072, 0.01)), wH = W1('head');
  { const rows = [], nu = 20, nv = 13;
    rows.push([B.v(headPt(0, 1, 0).add(HC), wH)]);
    for (let j = 1; j < nv; j++) { const a = j / nv * Math.PI, row = []; for (let i = 0; i < nu; i++) { const b = i / nu * Math.PI * 2; row.push(B.v(headPt(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)).add(HC), wH)); } rows.push(row); }
    rows.push([B.v(headPt(0, -1, 0).add(HC), wH)]);
    B.band(rows, SL.skin, (x, y, z) => V3(x, y, z).sub(HC)); }
  const onHead = (x, y, z, lift = 0) => { const d = hdir(x, y, z); return headPt(d.x, d.y, d.z).add(d.multiplyScalar(lift)).add(HC); };
  for (const s of [-1, 1]) {
    // eyes: the white and a dark iris, set into the socket; a brow above
    const e = onHead(s * 0.355, 0.12, 0.92, -0.0022); blob(B, e, 0.0138, 0.0064, 0.0052, SL.eyeW, wH, 8, 4, [0, s * 0.35, 0]);
    blob(B, e.clone().add(V3(-s * 0.0008, 0, 0.0046)), 0.0048, 0.0052, 0.0022, SL.iris, wH, 6, 3, [0, s * 0.35, 0]);
    blob(B, onHead(s * 0.37, 0.3, 0.9, 0.001), 0.019, 0.0035, 0.005, SL.hair, wH, 6, 4, [0, s * 0.35, s * -0.12]);
    // ears: a flattened shell, its rim turned out behind, tilted back
    blob(B, onHead(s, 0.02, -0.1, -0.004), 0.009, 0.03, 0.019, SL.skin, wH, 7, 5, [0.12, 0, s * 0.08], (p, x, y, z) => { p.x += s * 0.006 * (1 - Math.abs(y)) * (z < 0 ? 1 : 0.2); });
  }
  // the nose: a bridge from the brow down to the tip, the nostrils wider
  tubeC(B, { O: onHead(0, 0.2, 1, -0.006), A: V3(0, -1, 0.12).normalize(), U: X, F: V3(0, 0.12, 1).normalize(), n: 7, rings: [
    { t: 0, rx: 0.0055, rf: 0.003, rb: 0.003, z: 0 }, { t: 0.016, rx: 0.006, rf: 0.006, rb: 0.003, z: 0.001 }, { t: 0.03, rx: 0.0075, rf: 0.0095, rb: 0.003, z: 0.002 },
    { t: 0.04, rx: 0.0115, rf: 0.0115, rb: 0.004, z: 0.002 }, { t: 0.046, rx: 0.0095, rf: 0.007, rb: 0.004, z: 0.002, cap: 0.002 }].map((r) => ({ ...r, w: wH })) });
  // lips: a little fuller than the skin, a shade darker
  blob(B, onHead(0, -0.5, 1, -0.0038), 0.0175, 0.0042, 0.0055, SL.lip, wH, 6, 4, [0.1, 0, 0]);
  blob(B, onHead(0, -0.585, 1, -0.0045), 0.016, 0.0046, 0.0055, SL.lip, wH, 6, 4, [-0.15, 0, 0]);
  // hair, or a cap over cropped hair, or a helmet
  const shell = (yl, th, slot, nu, nv, lip) => { const rows = shellRows(yl, th, nu, nv, lip).map((r) => r.map((p) => B.v(p.add(HC), wH))); B.band(rows, slot, (x, y, z) => V3(x, y, z).sub(HC)); };
  const hairline = (x, z) => -0.42 + 0.88 * sst(-0.25, 0.95, z) + 0.12 * gau(Math.abs(x) - 1, 0.25) * sst(-0.2, 0.3, z) - 0.25 * gau(Math.abs(x) - 0.95, 0.1) * gau(z - 0.15, 0.12);
  // a peak (cap or helmet): from the front edge out and down, a top, an underside and a rim
  const peak = (yl, lift, len, droop, a0, N, thick) => { const top = [], bot = [];
    for (let j = 0; j <= 3; j++) { const rt = [], rb = []; for (let i = 0; i <= N; i++) { const phi = -a0 + 2 * a0 * i / N, x = Math.sin(phi), z = Math.cos(phi), e = Math.asin(yl(x, z)), d = hdir(Math.cos(e) * x, Math.sin(e), Math.cos(e) * z), f = j / 3;
      const p = headPt(d.x, d.y, d.z).add(d.clone().multiplyScalar(lift)).add(HC).addScaledVector(V3(x, 0, z), len * f * Math.max(0, Math.cos(phi * 1.35)) ** 0.7).add(V3(0, -droop * f * f - 0.004 * f, 0));
      rt.push(B.v(p.clone().add(V3(0, thick, 0)), wH)); rb.push(B.v(p.clone().add(V3(0, -thick, 0)), wH)); } top.push(rt); bot.push(rb); }
    B.band(top, SL.hat, Y, false); B.band(bot, SL.hat, D, false); B.band([top[3], bot[3]], SL.hat, (x, y, z) => V3(x - HC.x, 0, z - HC.z), false); };
  if (kit.hat === 'hair' || kit.hat === 'cap') {
    const style = kit.hat === 'cap' ? 'buzz' : hairStyle, vol = { crop: 0.009, top: 0.016, buzz: 0.0045 }[style];
    shell(hairline, (v, x, z) => 0.0028 + vol * sst(0, 0.45, v) * (1 + (style === 'top' ? 0.4 * sst(0.2, 1, z) : 0)), SL.hair, 20, 6, 1);
  }
  if (kit.hat === 'cap') {
    const yl = (x, z) => 0.04 + 0.3 * sst(-0.7, 1, z);
    shell(yl, (v) => 0.0105 + 0.002 * v, SL.hat, 20, 5, 1);
    peak(yl, 0.0105, 0.075, 0.014, 0.98, 12, 0.0025);
    blob(B, onHead(0, 1, 0, 0.0125), 0.008, 0.004, 0.008, SL.hat, wH, 6, 3);
  }
  if (kit.hat === 'helmet') {
    const yl = (x, z) => -0.36 + 0.66 * sst(-0.5, 1, z) - 0.06 * gau(Math.abs(x) - 1, 0.3);
    shell(yl, (v) => 0.02 + 0.006 * v, SL.hat, 20, 5, 1);
    peak(yl, 0.02, 0.05, 0.022, 1.05, 10, 0.003);
    // the grille: two bars round the face and three uprights, on side mounts
    const arc = (y, R, a0, a1, n = 9) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1); return HC.clone().add(V3(Math.sin(a) * R * 0.86, y, Math.cos(a) * R)); });
    sweep(B, arc(-0.012, 0.132, -1.25, 1.25), 0.0036, 5, SL.steel, wH); sweep(B, arc(-0.062, 0.128, -1.1, 1.1), 0.0036, 5, SL.steel, wH);
    for (const a of [-0.32, 0, 0.32]) sweep(B, [HC.clone().add(V3(Math.sin(a) * 0.132 * 0.86, 0.01, Math.cos(a) * 0.132)), HC.clone().add(V3(Math.sin(a) * 0.126 * 0.86, -0.075, Math.cos(a) * 0.123))], 0.0032, 4, SL.steel, wH);
    for (const s of [-1, 1]) blob(B, HC.clone().add(V3(s * 0.098, -0.03, 0.05)), 0.008, 0.03, 0.016, SL.hat, wH, 6, 4);
  }

  // --- arms: a deltoid dome round the shoulder, biceps and triceps, the elbow (on its half-angle bone), the forearm
  for (const [S, sx] of [['L', 1], ['R', -1]]) {
    const O = at('sh' + S), U = V3(sx, 0, 0), sh = 'sh' + S, eh = 'eh' + S, el = 'el' + S, ha = 'ha' + S;
    const sl = longS ? 0.5 : 0.135, cl = longS ? 0.007 : 0.009;
    const prof = [ // t, rx [in, out], front, back, x, weights
      [-0.034, [0.012, 0.012], 0.012, 0.012, 0.0, W1(sh)], [-0.026, [0.032, 0.034], 0.034, 0.034, 0.002, W1(sh)], [-0.012, [0.044, 0.047], 0.046, 0.046, 0.004, W1(sh)],
      [0.0, [0.047, 0.051], 0.049, 0.049, 0.004, W1(sh)], [0.1, [0.043, 0.045], 0.045, 0.047, 0.001, W1(sh)],
      [0.15, [0.041, 0.043], 0.05, 0.046, 0, W1(sh)], [0.2, [0.039, 0.041], 0.046, 0.044, 0, W1(sh)], [0.245, [0.036, 0.038], 0.04, 0.041, 0, Wm(sh, eh, 0.5)],
      [0.29, [0.034, 0.036], 0.036, 0.039, 0, W1(eh)], [0.325, [0.036, 0.039], 0.039, 0.037, 0, Wm(eh, el, 0.55)], [0.36, [0.035, 0.038], 0.042, 0.037, 0, W1(el)],
      [0.49, [0.024, 0.025], 0.03, 0.024, 0, W1(el)], [0.54, [0.021, 0.021], 0.026, 0.02, 0, Wm(el, ha, 0.3)],
      [0.565, [0.019, 0.019], 0.023, 0.018, 0, Wm(el, ha, 0.7)]];
    const rings = [];
    for (const [t, rx, rf, rb, x, w] of prof) {
      const inS = t <= sl, c = inS ? cl : 0, m = inS ? SL.shirt : SL.skin, pv = rings[rings.length - 1];
      if (pv && pv.m === SL.shirt && !inS) { // the hem: the sleeve's edge turned in to the arm
        const th = sl + 0.002, cuff = longS ? 0.004 : 0.003;
        rings.push({ t: th, rx: [pv.rx[0] + cuff - 0.001, pv.rx[1] + cuff - 0.001], rf: pv.rf + cuff, rb: pv.rb + cuff, x: pv.x, w: pv.w, m: SL.shirt },
          { t: th + 0.001, rx: [pv.rx[0] - 0.009, pv.rx[1] - 0.009], rf: pv.rf - 0.009, rb: pv.rb - 0.009, x: pv.x, w: pv.w, m: SL.shirt });
      }
      rings.push({ t, rx: [rx[0] + c, rx[1] + c], rf: rf + c, rb: rb + c, x, w, m });
    }
    rings[rings.length - 1].cap = 0.004;
    tubeC(B, { O, A: D, U, F: Z, n: 12, rings });

    // the hand (or glove): the palm faces the body (-U), the thumb is in front
    const H = at(ha), gl = !!kit.gloves, ws = gl ? 1 + (gsz - 1) * 0.55 : 1, ts = gl ? 1 + (gsz - 1) * 0.95 : 1, slot = gl ? SL.glove : SL.skin, keepG = kit.glove === 'keep';
    if (gl) tubeC(B, { O: H, A: D, U, F: Z, n: 12, slot, rings: [ // the gauntlet over the wrist
      { t: -0.075, rx: 0.031 * ts, rf: 0.036 * ws, rb: 0.034 * ws, w: W1(el) }, { t: -0.06, rx: 0.034 * ts, rf: 0.039 * ws, rb: 0.037 * ws, w: W1(el) },
      { t: -0.012, rx: 0.031 * ts, rf: 0.037 * ws, rb: 0.035 * ws, w: Wm(el, ha, 0.5) }, { t: 0.01, rx: 0.024 * ts, rf: 0.032 * ws, rb: 0.03 * ws, w: W1(ha) }] });
    { const p = (t, th, wf, wb, w) => ({ t: t * ls, rx: [th[0] * ts, th[1] * ts], rf: wf * ws, rb: wb * ws, w, sq: gl ? 0.5 : 0.35 });
      tubeC(B, { O: H, A: D, U, F: Z, n: 10, slot, rings: [p(-0.018, [0.019, 0.019], 0.026, 0.024, W1(ha)), p(0.012, [0.018, 0.017], 0.034, 0.031, W1(ha)), p(0.045, [0.017, 0.0155], 0.041, 0.038, W1(ha)),
        p(0.08, [0.0155, 0.014], 0.043, 0.04, W1(ha)), p(0.094, [0.0125, 0.0115], 0.04, 0.037, Wm(ha, 'fg' + S, 0.2)), p(0.1, [0.008, 0.008], 0.03, 0.028, Wm(ha, 'fg' + S, 0.3))] }); }
    // four fingers on the two finger bones (the knuckle line runs front to back, so they curl together toward the palm)
    const fg = 'fg' + S, fd = 'fd' + S, j0 = 0.092 * ls, j1 = 0.044 * ls;
    [[0.028, 0.092, 0.076, 0.0098], [0.0095, 0.095, 0.084, 0.0102], [-0.0095, 0.093, 0.079, 0.0096], [-0.027, 0.088, 0.064, 0.0086]].forEach(([fz, k0, len, r]) => {
      const L0 = k0 * ls, Ln = len * ls * (keepG ? 1.08 : 1), R = r * ts * (keepG ? 1.08 : 1), Wd = r * ws * (gl ? 1.05 : 1);
      const rings = [0, 0.03, 0.044, 0.064].map((f) => f / 0.084 * Ln).concat([Ln - 0.003]).map((t) => {
        const tt = L0 + t, a = tt - j0, e = sst(j1 - 0.012, j1 + 0.008, a), tip = sst(Ln * 0.7, Ln, t), k = (1 - 0.15 * t / Ln) * (1 - 0.35 * tip);
        return { t: tt, rx: R * (1 - 0.25 * t / Ln) * (1 - 0.4 * tip), rf: Wd * k, rb: Wd * k, z: fz * ws, w: a < 0 ? Wm('ha' + S, fg, sst(-0.01, 0.004, a)) : Wm(fg, fd, e), sq: gl ? 0.35 : 0.15 };
      });
      rings[rings.length - 1].cap = R * 0.7;
      tubeC(B, { O: H, A: D, U, F: Z, n: 5, rings, slot });
    });
    // the thumb: from the heel of the palm, down and forward and in toward the palm
    { const T0 = at('tb' + S), d = V3(-sx * 0.34, -0.74, 0.58).normalize(), u = V3(0, 0, 1).cross(d).normalize(), f = d.clone().cross(u).normalize();
      const R = 0.0115 * ts, Wd = 0.012 * ws, Ln = 0.066 * ls, tb = 'tb' + S;
      const rings = [[-0.022, 1.3, W1('ha' + S)], [0, 1.15, Wm('ha' + S, tb, 0.6)], [0.03, 0.97, W1(tb)], [Ln - 0.008, 0.75, W1(tb)], [Ln, 0.4, W1(tb)]]
        .map(([t, k, w]) => ({ t, rx: R * k, rf: Wd * k, rb: Wd * k, w, sq: gl ? 0.3 : 0.1 }));
      rings[rings.length - 1].cap = 0.003;
      tubeC(B, { O: T0, A: d, U: u, F: f, n: 5, rings, slot });
      if (keepG) tubeC(B, { O: H.clone().add(V3(-sx * 0.004, 0, 0)), A: D, U, F: Z, n: 8, slot, rings: [ // the webbing from the thumb to the first finger
        { t: 0.03 * ls, rx: 0.006, rf: 0.045 * ws, rb: 0.01, z: 0.02 * ws, w: W1('ha' + S) }, { t: 0.07 * ls, rx: 0.005, rf: 0.05 * ws, rb: 0.01, z: 0.026 * ws, w: Wm('ha' + S, tb, 0.5) },
        { t: 0.105 * ls, rx: 0.004, rf: 0.02 * ws, rb: 0.008, z: 0.03 * ws, w: W1(tb) }] });
    }
  }

  // --- legs: a dome in the hip, the thigh (quadriceps in front, hamstrings behind), the knee on its half-angle bone,
  // the calf (its inner head lower and fuller), the ankle; trousers loose over it all, or shorts with socks
  for (const [S, sx] of [['L', 1], ['R', -1]]) {
    const O = at('th' + S), th = 'th' + S, kh = 'kh' + S, kn = 'kn' + S, ft = 'ft' + S, U = V3(sx, 0, 0);
    const prof = [ // t, rx [in, out], front, back, x, weights
      [-0.075, [0.02, 0.02], 0.02, 0.02, -0.005, W1(th)], [-0.055, [0.054, 0.054], 0.056, 0.06, 0, W1(th)], [-0.02, [0.07, 0.068], 0.075, 0.08, 0, W1(th)],
      [0.04, [0.075, 0.08], 0.083, 0.086, 0.002, W1(th)], [0.2, [0.067, 0.07], 0.076, 0.07, 0.002, W1(th)],
      [0.3, [0.058, 0.058], 0.067, 0.06, 0, W1(th)], [0.37, [0.05, 0.051], 0.06, 0.052, 0, Wm(th, kh, 0.35)], [0.415, [0.047, 0.047], 0.054, 0.047, 0, Wm(th, kh, 0.8)],
      [0.44, [0.046, 0.046], 0.051, 0.045, 0, W1(kh)], [0.468, [0.045, 0.045], 0.047, 0.045, 0, Wm(kh, kn, 0.6)], [0.51, [0.045, 0.044], 0.045, 0.05, 0, W1(kn)],
      [0.575, [0.05, 0.044], 0.042, 0.058, 0, W1(kn)], [0.69, [0.038, 0.034], 0.035, 0.041, 0, W1(kn)],
      [0.81, [0.026, 0.025], 0.03, 0.027, 0, W1(kn)], [0.85, [0.029, 0.029], 0.031, 0.031, 0, Wm(kn, ft, 0.5)], [0.875, [0.025, 0.025], 0.027, 0.027, 0, W1(ft)]];
    const rings = [];
    if (!shorts) { // trousers: looser, the calves lost in the cloth, a fall over the top of the shoe
      for (const [t, rx, rf, rb, x, w] of prof) { if (t > 0.8) break; const c = t < 0 ? 0.001 : t < 0.42 ? 0.012 : 0.016, lo = t > 0.48;
        rings.push({ t, rx: [rx[0] * (lo ? 0.92 : 1) + c, rx[1] * (lo ? 0.95 : 1) + c], rf: rf + c, rb: (lo ? lerp(rb, 0.047, 0.5) : rb) + c, x, w, m: SL.pants }); }
      rings.push({ t: 0.82, rx: [0.041, 0.042], rf: 0.046, rb: 0.044, z: 0.004, w: Wm(kn, ft, 0.15), m: SL.pants }, { t: 0.862, rx: [0.044, 0.045], rf: 0.052, rb: 0.044, z: 0.008, w: Wm(kn, ft, 0.5), m: SL.pants },
        { t: 0.864, rx: [0.03, 0.03], rf: 0.034, rb: 0.03, z: 0.004, w: Wm(kn, ft, 0.5), m: SL.pants }, { t: 0.875, rx: 0.025, rf: 0.027, rb: 0.027, w: W1(ft), m: SL.pants });
    } else {
      const hem = 0.235, sock = 0.505;
      for (const [t, rx, rf, rb, x, w] of prof) {
        if (t <= hem) { const c = t < 0.06 ? 0.002 : 0.01; rings.push({ t, rx: [rx[0] + c, rx[1] + c + 0.002], rf: rf + c, rb: rb + c, x, w, m: SL.pants }); continue; }
        const pv = rings[rings.length - 1];
        if (pv.m === SL.pants) rings.push({ t: hem, rx: [pv.rx[0] + 0.002, pv.rx[1] + 0.003], rf: pv.rf + 0.002, rb: pv.rb + 0.002, x: pv.x, w: pv.w, m: SL.pants }, { t: hem + 0.001, rx: [0.06, 0.061], rf: 0.069, rb: 0.062, w: pv.w, m: SL.pants });
        if (t > sock && pv.m === SL.skin) rings.push({ t: sock, rx: [0.047, 0.046], rf: 0.047, rb: 0.052, w: W1(kn), m: SL.skin }, { t: sock + 0.002, rx: [0.054, 0.053], rf: 0.056, rb: 0.058, w: W1(kn), m: SL.socks });
        const sk = t > sock ? 0.005 : 0, shin = t > sock && t < 0.78 ? 0.006 : 0;
        rings.push({ t, rx: [rx[0] + sk, rx[1] + sk], rf: rf + sk + shin, rb: rb + sk, x, w, m: t > sock ? SL.socks : SL.skin });
      }
    }
    rings[rings.length - 1].cap = 0.006;
    tubeC(B, { O, A: D, U, F: Z, n: 12, rings, cap0: true });

    // pads: a front shell over the shin and knee, with a knee roll and upright bolsters, its flap over the thigh, straps
    if (kit.pads) {
      const K = at('kn' + S), wv = (a) => { const c = Math.cos(a); return c > 0.1 ? 0.055 * Math.abs(Math.cos(a * 3.2)) * sst(0.1, 0.6, c) : 0; };
      const rings = [[-0.215, 0.05, 0.03, 0.06, W1(th), 0.01], [-0.19, 0.066, 0.046, 0.058, W1(th)], [-0.07, 0.071, 0.056, 0.06, Wm(th, kh, 0.3)], [-0.025, 0.074, 0.076, 0.066, Wm(th, kh, 0.85)],
        [0.035, 0.072, 0.072, 0.066, Wm(kh, kn, 0.6)], [0.1, 0.069, 0.064, 0.058, W1(kn)], [0.25, 0.067, 0.06, 0.054, W1(kn)], [0.37, 0.063, 0.057, 0.054, W1(kn)], [0.41, 0.059, 0.052, 0.062, Wm(kn, ft, 0.25)], [0.43, 0.04, 0.03, 0.066, Wm(kn, ft, 0.3), 0.01]]
        .map(([t, rx, rf, z, w, cap]) => ({ t, rx, rf, rb: 0.022, z, w, cap, sq: 0.35 }));
      tubeC(B, { O: K, A: D, U, F: Z, n: 12, rings, slot: SL.pad, wave: wv });
      for (const y of [0.2]) sweep(B, Array.from({ length: 7 }, (_, i) => { const a = -1.9 + 3.8 * i / 6; return K.clone().add(V3(Math.sin(a) * 0.075 * sx, -y, 0.048 + Math.cos(a) * 0.07)); }), 0.006, 4, SL.trim, W1(kn));
    }

    // the shoe: heel, the collar round the ankle, the instep, the ball of the foot, a toe with a little spring; a sole
    // under it, studs for boots, a stripe of the trim colour along its side
    const A0 = at(ft), wF = W1(ft);
    const sp = [[-0.078, 0.026, 0.03, 0.03, -0.035], [-0.066, 0.035, 0.045, 0.036, -0.034], [-0.035, 0.041, 0.056, 0.036, -0.034], [0.0, 0.043, 0.052, 0.036, -0.034],
      [0.045, 0.047, 0.04, 0.036, -0.034], [0.1, 0.05, 0.029, 0.036, -0.034], [0.15, 0.046, 0.024, 0.034, -0.036], [0.19, 0.037, 0.019, 0.026, -0.042], [0.212, 0.022, 0.012, 0.014, -0.05]];
    tubeC(B, { O: A0, A: Z, U: V3(sx, 0, 0), F: Y, n: 12, slot: SL.shoe, rings: sp.map(([t, rx, up, dn, y], k) => ({ t, rx: [rx * (t > 0.05 ? 0.96 : 1), rx], rf: up, rb: dn, z: y, w: wF, sq: 0.3, cap: k === 8 ? 0.004 : 0 })) });
    const sole = sp.map(([t, rx, , dn, y]) => ({ t, rx: rx + 0.0035, rf: 0.0065, rb: 0.0065, z: y - dn + 0.006, w: wF, sq: 0.85 }));
    sole[0].t -= 0.003; sole[sole.length - 1].t += 0.004;
    tubeC(B, { O: A0, A: Z, U: V3(sx, 0, 0), F: Y, n: 6, slot: SL.sole, rings: sole });
    if (kit.studs) for (const [t, x] of [[-0.055, 0], [0.07, -0.026], [0.07, 0.022], [0.15, 0]]) {
      const c = A0.clone().add(V3(sx * x, -0.07, t)); sweep(B, [c.clone().add(V3(0, 0.004, 0)), c.clone().add(V3(0, -0.009, 0))], 0.0075, 5, SL.sole, wF); }
    sweep(B, [[-0.05, -0.03], [0.0, -0.036], [0.05, -0.042], [0.09, -0.05]].map(([t, y], i) => A0.clone().add(V3(sx * (0.043 + 0.004 * i), y, t))), 0.0035, 4, SL.trim, wF);
  }
  const g = B.geometry(); geoCache.set(key, g); return g;
}
// bone rest inverses for a hand length (the geometry is made in this layout)
const invCache = new Map();
function restInverses(ls) {
  const k = ls.toFixed(3); if (invCache.has(k)) return invCache.get(k);
  const { W } = layout(ls), inv = BONES.map((n) => new THREE.Matrix4().makeTranslation(-W[n][0], -W[n][1], -W[n][2]));
  invCache.set(k, inv); return inv;
}

// ---------- a figure ----------
export function makePerson(kitIn = {}, seed = Math.random()) {
  const kit = { skin: SKIN[Math.floor(seed * 997) % SKIN.length], hair: HAIR[Math.floor(seed * 613) % HAIR.length], shoe: 0x222222, sole: 0xdddddd, trim: 0x333333, ...kitIn };
  const hairStyle = ['crop', 'top', 'buzz'][Math.floor(hash(seed, 3) * 3)];
  const geo = bodyGeometry(kit, hairStyle), gsz = kit.gloves ? kit.gloveSize || 1.4 : 1, ls = 1 + (gsz - 1) * 0.25, { L } = layout(ls);
  const lip = new THREE.Color(kit.skin).multiplyScalar(0.8).lerp(new THREE.Color(0x8a3b35), 0.18);
  const mats = [paint(kit.skin, 0.62), paint(kit.shirt, 0.82), paint(kit.pants, 0.85), paint(kit.socks ?? kit.pants, 0.85), paint(kit.shoe, 0.45), paint(kit.sole, 0.6), paint(kit.hair, 0.92),
    paint(kit.hatCol ?? kit.hair, kit.hat === 'helmet' ? 0.38 : 0.75), paint(kit.gloves ?? kit.skin, 0.7), paint(kit.pads ?? kit.pants, 0.8), paint(0x8a8f96, 0.32), paint(0xe9e4da, 0.35), paint(0x24170f, 0.25),
    paint(lip.getHex(), 0.55), paint(kit.trim, 0.7)];
  const g = new THREE.Group(), j = {}, bones = [];
  for (const n of BONES) { const b = new THREE.Bone(); b.name = n; const [p, x, y, z] = L[n]; b.position.set(x, y, z); (p ? j[p] : g).add(b); j[n] = b; bones.push(b); }
  // each figure a little different: its height, and the breadth of its shoulders
  const broad = (hash(seed, 2) - 0.5) * 0.022; g.scale.setScalar(0.955 + 0.08 * hash(seed, 1)); j.shL.position.x += broad; j.shR.position.x -= broad;
  const mesh = new THREE.SkinnedMesh(geo, mats); mesh.castShadow = true; g.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, restInverses(ls)), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); // wherever it is posed (a dive's stretch included)
  return new Person(g, j, kit, seed, mesh);
}

// a pose target: an [x, y, z] angle for each joint, how far the hips lift (and shift across and forward), whether the
// feet keep to the ground and stay flat (and how far each foot pitches, toes down +), how much each hand grips
function blank(T = {}) {
  for (const k of JOINTS) { if (T[k]) T[k][0] = T[k][1] = T[k][2] = 0; else T[k] = [0, 0, 0]; }
  T.lift = 0; T.ground = true; T.flat = true; T.shift = T.shift || [0, 0]; T.shift[0] = T.shift[1] = 0; T.pitch = T.pitch || [0, 0]; T.pitch[0] = T.pitch[1] = 0;
  T.gripL = 0.3; T.gripR = 0.3; return T;
}
const blendT = (T, B, e) => {
  for (const k of JOINTS) for (let n = 0; n < 3; n++) T[k][n] += (B[k][n] - T[k][n]) * e;
  T.lift += (B.lift - T.lift) * e; for (let n = 0; n < 2; n++) { T.shift[n] += (B.shift[n] - T.shift[n]) * e; T.pitch[n] += (B.pitch[n] - T.pitch[n]) * e; }
  T.gripL += (B.gripL - T.gripL) * e; T.gripR += (B.gripR - T.gripR) * e; if (e > 0.5) { T.ground = B.ground; T.flat = B.flat; }
};
const _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _qid = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);

class Person {
  constructor(g, j, kit, seed, mesh) {
    this.g = g; this.j = j; this.kit = kit; this.seed = seed; this.mesh = mesh; this.ph = seed * 6.28; this.T = blank(); this.B = blank(); this.ik = []; this.first = true;
    this.R = { spine: [0, 0, 0], neck: [0, 0, 0] }; this.grip = [0.3, 0.3]; this.acc = 0; this.turn = 0; this._yaw = null; this._sp = 0; this._stepped = false;
    this.gmax = kit.gloves ? (kit.glove === 'keep' ? 0.45 : 0.85) : 1;
  }
  // advance the stride for running or walking at sp m/s over dt (the cadence follows from the stride length, which
  // grows with speed), keeping track of how fast it speeds up and turns (for the lean)
  step(dt, sp) {
    this.ph += dt * (sp / strideLen(sp)) * Math.PI * 2; this._stepped = true;
    if (dt > 0) {
      this.acc += (clamp((sp - this._sp) / dt, -8, 8) - this.acc) * Math.min(1, dt * 5); this._sp = sp;
      const y = this.g.rotation.y; if (this._yaw !== null) this.turn += (clamp(wrap(y - this._yaw) / dt, -4, 4) - this.turn) * Math.min(1, dt * 6); this._yaw = y;
    }
    return this.ph;
  }
  // start a frame's pose
  begin() { blank(this.T); this.T.P = this; this.ik.length = 0; if (!this._stepped) { this.acc *= 0.9; this.turn *= 0.9; this._sp *= 0.8; this._yaw = null; } this._stepped = false; return this.T; }
  // blend another pose into the target: fb writes a pose into a scratch target, e is how much of it to take
  mix(fb, e) { if (e <= 0) return; const B = blank(this.B); B.P = this; fb(B); blendT(this.T, B, Math.min(1, e)); }
  // send a hand (side 'L' or 'R') to a point in the figure's own frame, the elbow bending toward pole; w blends it in
  reach(side, x, y, z, pole, w = 1, rel = false) { this.ik.push({ side, at: [x, y, z], pole, w, rel }); }
  // apply: k is how fast the joints follow the target (1 = at once)
  end(k = 1) {
    const T = this.T, j = this.j; if (this.first) { k = 1; this.first = false; }
    if (T.flat) for (const [S, i] of [['L', 0], ['R', 1]]) { T['ft' + S][0] = -(T.hips[0] + T['th' + S][0] + T['kn' + S][0]) + T.pitch[i]; T['ft' + S][2] = -T['th' + S][2] - T.hips[2]; }
    for (const n of JOINTS) {
      const t = T[n];
      if (n === 'spine' || n === 'neck') { const r = this.R[n]; for (let i = 0; i < 3; i++) r[i] += (t[i] - r[i]) * k; continue; }
      const r = j[n].rotation; r.x += (t[0] - r.x) * k; r.y += (t[1] - r.y) * k; r.z += (t[2] - r.z) * k;
    }
    // the bend of the back is shared by the lower and the upper spine, the turn of the head by the neck and the skull
    const s = this.R.spine, nk = this.R.neck; j.spine.rotation.set(s[0] * 0.45, s[1] * 0.45, s[2] * 0.45); j.chest.rotation.set(s[0] * 0.55, s[1] * 0.55, s[2] * 0.55);
    j.neck.rotation.set(nk[0] * 0.45, nk[1] * 0.4, nk[2] * 0.45); j.head.rotation.set(nk[0] * 0.55, nk[1] * 0.6, nk[2] * 0.55);
    // the hips come down as far as the longer leg allows, so the standing foot is on the ground and never in it
    let y = HIP_Y + T.lift;
    if (T.ground) { const a = j.hips.rotation.x, leg = (S) => { const th = j['th' + S].rotation, a1 = a + th.x; return 0.02 + (THIGH * Math.cos(a1) + SHIN * Math.cos(a1 + j['kn' + S].rotation.x)) * Math.cos(th.z) * Math.cos(j.hips.rotation.z) + FOOT; };
      y = Math.max(leg('L'), leg('R')) + T.lift; }
    const hk = Math.min(1, k * 1.5 + 0.2); j.hips.position.y += (y - j.hips.position.y) * hk;
    j.hips.position.x += (T.shift[0] - j.hips.position.x) * hk; j.hips.position.z += (T.shift[1] - j.hips.position.z) * hk;
    // hands: the fingers curl and the thumb folds across as the grip closes
    const gk = Math.min(1, k * 1.3); this.grip[0] += (Math.min(this.gmax, T.gripL) - this.grip[0]) * gk; this.grip[1] += (Math.min(this.gmax, T.gripR) - this.grip[1]) * gk;
    for (const [S, i, sx] of [['L', 0, 1], ['R', 1, -1]]) { const gr = this.grip[i];
      j['fg' + S].rotation.set(0, 0, -sx * (0.12 + gr * 1.35)); j['fd' + S].rotation.set(0, 0, -sx * (0.1 + gr * 1.55)); j['tb' + S].rotation.set(gr * 0.35, -sx * (0.15 + gr * 0.85), -sx * gr * 0.3); }
    if (this.ik.length) { this.g.updateMatrixWorld(true); for (const r of this.ik) this._reach(r); }
    // the half-angle bones at the elbows and knees
    for (const S of ['L', 'R']) { j['eh' + S].quaternion.copy(_qid).slerp(j['el' + S].quaternion, 0.5); j['kh' + S].quaternion.copy(_qid).slerp(j['kn' + S].quaternion, 0.5); }
  }
  // the two-bone reach, worked in the shoulder's parent frame (so it is right whatever the spine is doing)
  _reach({ side, at, pole, w, rel }) {
    const sh = this.j['sh' + side], el = this.j['el' + side], par = sh.parent;
    _m.copy(par.matrixWorld).invert().multiply(this.g.matrixWorld);
    if (rel) { _t.setFromMatrixPosition(sh.matrixWorld); this.g.worldToLocal(_t); _t.x += at[0]; _t.y += at[1]; _t.z += at[2]; } else _t.set(at[0], at[1], at[2]);
    _t.applyMatrix4(_m); _p.set(pole[0], pole[1], pole[2]).transformDirection(_m);
    const a = UARM, b = FARM + PALM; _u.copy(_t).sub(sh.position); let d = _u.length(); _u.divideScalar(d || 1); d = clamp(d, 0.1, a + b - 0.004);
    const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    _p.addScaledVector(_u, -_p.dot(_u)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1).addScaledVector(_u, -_u.z); _p.normalize();
    _e.copy(_u).multiplyScalar(Math.cos(A)).addScaledVector(_p, Math.sin(A)); // the upper arm's direction
    _q.setFromUnitVectors(DOWN, _e); _q0.copy(sh.quaternion); sh.quaternion.copy(_q0).slerp(_q, w);
    _f.copy(_u).multiplyScalar(d).addScaledVector(_e, -a).normalize().applyQuaternion(_qi.copy(_q).invert()); // the forearm's, in the upper arm's frame
    _q.setFromUnitVectors(DOWN, _f); _q0.copy(el.quaternion); el.quaternion.copy(_q0).slerp(_q, w);
  }
  // where a hand holds a ball (the palm, a little off it on the palm side), in world space
  hand(side, v = new THREE.Vector3()) { const sx = side === 'L' ? 1 : -1, gl = this.kit.gloves ? 1 : 0; return this.j['ha' + side].localToWorld(v.set(-sx * (0.022 + 0.012 * gl), -0.068 - 0.01 * gl, 0.004)); }
}

// ---------- gait and leg solving ----------
// stride length (both feet) for a speed: about 1.5 m walking at 1.4 m/s, 2.7 m jogging, 4.4 m sprinting
function strideLen(sp) { return clamp(0.75 + 0.55 * sp, 0.8, 4.4); }
const _E = new THREE.Euler(), _Q = new THREE.Quaternion(), _V = new THREE.Vector3();
// put the ankle of leg S at (ax, ay, az) in the figure's frame, with the hips at height hy (plus T.shift), turned as T.hips
function legIK(T, S, ax, ay, az, hy) {
  const sx = S === 'L' ? 1 : -1; _E.set(T.hips[0], T.hips[1], T.hips[2]); _Q.setFromEuler(_E);
  _V.set(sx * 0.09, -0.02, 0).applyQuaternion(_Q); const hx = T.shift[0] + _V.x, hj = hy + _V.y, hz = T.shift[1] + _V.z;
  _V.set(ax - hx, ay - hj, az - hz).applyQuaternion(_Q.invert());
  let X = _V.x, Y = _V.y, Z = _V.z, D = Math.hypot(X, Y, Z); const Dm = THIGH + SHIN - 0.003;
  if (D > Dm) { const s = Dm / D; X *= s; Y *= s; Z *= s; D = Dm; }
  const ck = clamp((D * D - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1), k = Math.acos(ck), m = THIGH + SHIN * ck;
  const b = Math.asin(clamp(X / m, -1, 1)), y0 = -Math.cos(b) * m, z0 = -SHIN * Math.sin(k);
  T['th' + S][0] = wrap(Math.atan2(Z, Y) - Math.atan2(z0, y0)); T['th' + S][2] = b; T['kn' + S][0] = k;
}
// how high the hips can be with the ankle at (dz forward, ya up) under the hip joint
const reachH = (dz, ya) => ya + Math.sqrt(Math.max(0.01, (THIGH + SHIN - 0.01) ** 2 - dz * dz)) + 0.02;
// one foot through the stride: s0 in 0..1 (0 = touchdown); c the contact length, beta the share of time on the ground.
// Returns [z forward of the hip, ankle height, pitch (toes down +), on the ground?, progress through the phase]
function footAt(s0, c, beta, run, r) {
  if (s0 < beta) { // stance: the ankle moves back under the hip at the body's speed; the heel rolls up at the end
    const s = s0 / beta, z = c * (0.36 - s);
    const y = FOOT + lerp(0.004 * (1 - sst(0, 0.3, s)), 0.02 * (1 - sst(0, 0.35, s)), run) + lerp(0.1, 0.14, run) * sst(0.55, 1, s) ** 1.5;
    const p = lerp(-0.22 * (1 - sst(0, 0.18, s)), 0.15 * (1 - sst(0, 0.3, s)), run) + lerp(0.62, 0.85, run) * sst(0.5, 1, s) ** 1.3;
    return [z, y, p, true, s];
  }
  // swing: up off the toe, the heel kicked up behind (higher the faster), through under the hip, reaching out to land
  const s = (s0 - beta) / (1 - beta), z = c * (-0.64 + 1.0 * sstep(clamp((s - 0.04 - 0.2 * run) / (0.9 - 0.2 * run), 0, 1))) - 0.08 * run * Math.sin(Math.PI * clamp(s / 0.45, 0, 1));
  const lift = lerp(0.06, 0.14 + 0.3 * clamp(r, 0, 1), run), y = FOOT + lerp(0.1, 0.14, run) * (1 - sst(0, 0.25, s)) + lift * Math.sin(Math.PI * clamp(s, 0, 1) ** lerp(0.72, 0.55, run)) ** 1.2;
  const p = lerp(lerp(0.62, 0.85, run), 0.15, sst(0.05, 0.6, s)) - lerp(0.37, 0, run) * sst(0.6, 1, s);
  return [z, y, p, false, s];
}

// ---------- poses: each writes joint angles into a target T ----------
const set = (T, k, x = 0, y = 0, z = 0) => { T[k][0] = x; T[k][1] = y; T[k][2] = z; };
// step through keyframes (each a pose function) at u in 0..1, easing between neighbours
function keyed(T, u, keys) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, f0] = keys[i], [u1, f1] = keys[i + 1], e = sstep((u - u0) / (u1 - u0 || 1)), B = blank({}); B.P = T.P;
  f0(T); f1(B); blendT(T, B, e);
}
const bowlTravel = (u) => 1.6 * u - 0.6 * u * u; // how far through the action's run the bowler is (0..1 of its length)

export const pose = {
  // standing at ease, breathing, the weight a little more on one leg
  idle(T, t = 0) {
    const b = Math.sin(t * 1.7), w = T.P ? (hash(T.P.seed, 5) - 0.5) * 2 : 0.5;
    set(T, 'hips', 0.02, 0.04 * w, 0.03 * w); set(T, 'spine', 0.02 + b * 0.012, -0.03 * w, -0.04 * w); set(T, 'neck', -0.02, 0, 0.012 * w);
    set(T, 'shL', 0.03, 0, 0.11 + b * 0.01); set(T, 'shR', 0.03, 0, -0.11 - b * 0.01); set(T, 'elL', -0.22); set(T, 'elR', -0.22); set(T, 'haL', 0, -0.2, 0); set(T, 'haR', 0, 0.2, 0);
    set(T, 'thL', -0.02, 0.06, 0.05 - 0.03 * w); set(T, 'thR', 0.02, -0.06, -0.05 - 0.03 * w); set(T, 'knL', 0.05 + 0.06 * Math.max(0, -w)); set(T, 'knR', 0.05 + 0.06 * Math.max(0, w));
    T.gripL = T.gripR = 0.32;
  },
  // walking to sprinting, by speed in m/s; ph is the stride phase (radians), advanced by the caller (Person.step)
  run(T, ph, sp) {
    const P = T.P, acc = P ? P.acc : 0, turn = P ? P.turn : 0, r = clamp(sp / 7, 0, 1.15), run = sst(1.8, 3.0, sp);
    const L = strideLen(sp), c = lerp(Math.min(0.76, 0.66 * L), lerp(0.8, 0.9, clamp((sp - 3) / 4, 0, 1)), run), beta = clamp(c / L, 0.18, 0.66);
    const s0 = ((ph / (Math.PI * 2)) % 1 + 1) % 1, fl = footAt(s0, c, beta, run, r), fr = footAt((s0 + 0.5) % 1, c, beta, run, r);
    // the body: pelvis and chest counter-rotate with the legs, it leans forward with speed and as it speeds up, and
    // into a turn (the feet stay under it, out to the side)
    const twist = (fl[0] - fr[0]) / (c || 1) * 0.8, lean = clamp(Math.atan(sp * turn / 9.81), -0.4, 0.4) * 0.85, fwd = clamp(acc * 0.035, -0.12, 0.2);
    set(T, 'hips', 0.04 + 0.06 * run + fwd * 0.5, -0.16 * twist * (1 - 0.3 * run), -lean + 0.035 * Math.sin(s0 * Math.PI * 4) * (1 - run));
    set(T, 'spine', 0.03 + 0.12 * r + fwd * 0.8, 0.26 * twist * (1 - 0.2 * run), -lean * 0.3);
    set(T, 'neck', -(T.hips[0] + T.spine[0]) * 0.85 - 0.02, -(T.hips[1] + T.spine[1]) * 0.9, lean * 0.9);
    // the hips' height: held by the stance leg's reach (walking vaults over it); running dips on landing and flies between
    let H = HIP_Y - 0.01 - 0.025 * run - 0.015 * r;
    const st = [fl, fr].filter((f) => f[3]);
    if (run > 0) { if (st.length) H -= 0.026 * run * Math.sin(Math.PI * st[0][4]) * (0.6 + 0.4 * r); else { const fs = s0 < 0.5 ? (s0 - beta) / (0.5 - beta) : (s0 - 0.5 - beta) / (0.5 - beta); H += 0.045 * run * Math.sin(Math.PI * clamp(fs, 0, 1)) * (0.5 + 0.5 * r); } }
    for (const f of st) H = Math.min(H, reachH(f[0], f[1]));
    const tw = lerp(0.085, 0.045, run);
    legIK(T, 'L', tw, fl[1], fl[0], H); legIK(T, 'R', -tw, fr[1], fr[0], H);
    T.ground = false; T.lift = H - HIP_Y; T.flat = true; T.pitch[0] = fl[2]; T.pitch[1] = fr[2];
    // arms against the legs: further forward than back, elbows bent more the faster (and as the arm comes forward)
    const A = lerp(0.32, 0.85, r), bias = 0.04 + 0.12 * r, aL = A * ((fl[0] + 0.14 * c) / (c * 0.5)) - bias, aR = A * ((fr[0] + 0.14 * c) / (c * 0.5)) - bias;
    set(T, 'shL', aL, 0.1 * r, 0.09 + 0.05 * r); set(T, 'shR', aR, -0.1 * r, -0.09 - 0.05 * r);
    set(T, 'elL', -(0.22 + 1.2 * r) - 0.35 * r * Math.max(0, -aL)); set(T, 'elR', -(0.22 + 1.2 * r) - 0.35 * r * Math.max(0, -aR));
    set(T, 'haL', 0, -0.3, 0.1); set(T, 'haR', 0, 0.3, -0.1); T.gripL = T.gripR = lerp(0.35, 0.55, r);
  },
  // a fielder set as the ball is bowled: knees bent, weight forward on the balls of the feet, hands low and ready
  ready(T, t = 0) {
    set(T, 'hips', 0.12); set(T, 'spine', 0.36 + Math.sin(t * 2) * 0.01); set(T, 'neck', -0.42);
    set(T, 'thL', -0.5, 0.1, 0.17); set(T, 'thR', -0.5, -0.1, -0.17); set(T, 'knL', 0.82); set(T, 'knR', 0.82);
    set(T, 'shL', -0.72, 0, 0.12); set(T, 'shR', -0.72, 0, -0.12); set(T, 'elL', -0.5); set(T, 'elR', -0.5); set(T, 'haL', 0, -0.6, 0); set(T, 'haR', 0, 0.6, 0);
    T.pitch[0] = T.pitch[1] = 0.12; T.gripL = T.gripR = 0.18;
  },
  // watching the ball go, upright, hands on the hips
  watch(T, t = 0) { pose.idle(T, t); set(T, 'spine', 0.06); set(T, 'shL', -0.1, 0.25, 0.42); set(T, 'shR', -0.1, -0.25, -0.42); set(T, 'elL', -1.25); set(T, 'elR', -1.25); set(T, 'haL', 0, -0.9, 0.3); set(T, 'haR', 0, 0.9, -0.3); T.gripL = T.gripR = 0.5; },
  // the wicketkeeper squatting behind the stumps (rise 0..1 brings him up into a half crouch), gloves open together
  keeper(T, rise = 0) {
    set(T, 'hips', 0.18 - rise * 0.06); set(T, 'spine', 0.46 - rise * 0.1); set(T, 'neck', -0.55 + rise * 0.1);
    set(T, 'thL', -1.45 + rise * 0.9, 0.12, 0.36 - rise * 0.15); set(T, 'thR', -1.45 + rise * 0.9, -0.12, -0.36 + rise * 0.15);
    set(T, 'knL', 2.15 - rise * 1.2); set(T, 'knR', 2.15 - rise * 1.2);
    set(T, 'shL', -0.95 - rise * 0.3, 0, -0.16); set(T, 'shR', -0.95 - rise * 0.3, 0, 0.16); set(T, 'elL', -0.3); set(T, 'elR', -0.3); set(T, 'haL', 0, -1.2, 0); set(T, 'haR', 0, 1.2, 0);
    T.pitch[0] = T.pitch[1] = 0.35 * (1 - rise); T.gripL = T.gripR = 0.08;
    if (T.P) { const y = 0.2 + rise * 0.45, z = 0.45 - rise * 0.05; T.P.reach('L', 0.075, y, z, [1, -0.5, -0.3]); T.P.reach('R', -0.075, y, z, [-1, -0.5, -0.3]); }
  },
  // the batter's legs and body (the arms are sent to the bat by reach): twist turns the hips and chest, stride is the
  // footwork: + a front-foot stride down the pitch (toward +x, the bowler), - back and across toward the stumps.
  // Both feet are planted by the leg solve, the weight goes onto the striding foot, the head stays over it.
  bat(T, twist = 0, stride = 0, t = 0) {
    const b = Math.sin(t * 1.5) * 0.008, f = Math.max(0, stride), k = Math.max(0, -stride);
    T.shift[0] = 0.17 * f - 0.11 * k; T.shift[1] = 0.03 * f + 0.05 * k;
    const H = 0.885 - 0.075 * f + 0.02 * k + b * 0.3;
    set(T, 'hips', 0.1 + 0.08 * f, twist * 0.35 - 0.15 * k, -0.06 * f);
    set(T, 'spine', 0.28 + b + f * 0.1 - k * 0.12, twist * 0.65, -0.18 * f + 0.06 * k);
    set(T, 'neck', -0.2 - f * 0.1 + k * 0.1, 1.3 - twist * 0.95, 0.1 * f);
    // feet: shoulder width, toes to the off side; the front foot strides to the ball's pitch, the back foot rolls on its toe
    const fx = 0.2 + 0.5 * f - 0.02 * k, fz = 0.03 + 0.1 * f + 0.02 * k, bx = -0.19 - 0.24 * k + 0.02 * f, bz = -0.02 + 0.12 * k;
    legIK(T, 'L', fx, FOOT + 0.02 * k, fz, H); legIK(T, 'R', bx, FOOT + 0.05 * f, bz, H);
    T.ftL[1] = 0.55 * f + 0.2; T.ftR[1] = -0.15 - 0.5 * f + 0.4 * k;
    T.ground = false; T.lift = H - HIP_Y; T.pitch[0] = 0.05 * k; T.pitch[1] = 0.55 * f; T.gripL = T.gripR = 1;
  },
  // the bowler's action: u runs 0..1 from the leap (gather) through the delivery stride to the follow-through;
  // release is at u = REL. D is how far the body travels through the action (the caller moves him travel(u) of it);
  // the back foot lands side-on and the front foot blocks, each planted where it lands so it stays put while he goes
  // over it. The arms go by reach (bowlArms) so the bowling arm turns over in the line of the run.
  REL: 0.58, travel: bowlTravel,
  bowl(T, u, D = 2.6) {
    const at = (x) => bowlTravel(x) * D, here = at(u);
    // where each foot is planted (along the run, from where the action starts), and when
    const rDown = 0.36, rUp = 0.66, lDown = 0.49, lUp = 0.92, rZ = at(0.4) + 0.08, lZ = at(0.5) + 0.72, rZ2 = at(0.98) + 0.55;
    let rz, ry, lz, ly, rp = 0, lp = 0;
    if (u < rDown) { const s = u / rDown; rz = lerp(at(0) - 0.35, rZ, sstep(s)); ry = FOOT + 0.3 * Math.sin(Math.PI * s) * (1 - s * 0.5); rp = 0.5 * (1 - s); }
    else if (u < rUp) { rz = rZ; ry = FOOT + 0.1 * sst(rUp - 0.12, rUp, u); rp = 0.7 * sst(rUp - 0.14, rUp, u); }
    else { const s = (u - rUp) / (1 - rUp); rz = lerp(rZ, rZ2, sstep(s)); ry = FOOT + 0.1 * (1 - s) + 0.28 * Math.sin(Math.PI * s); rp = 0.7 * (1 - s); }
    if (u < lDown) { const s = u / lDown; lz = lerp(at(0) + 0.35, lZ, sstep(s)); ly = FOOT + 0.42 * Math.sin(Math.PI * Math.min(1, s * 1.15)) * (1 - 0.4 * s); lp = -0.1; }
    else if (u < lUp) { lz = lZ; ly = FOOT + 0.06 * sst(lUp - 0.1, lUp, u); lp = 0.5 * sst(lUp - 0.12, lUp, u); }
    else { const s = (u - lUp) / (1 - lUp); lz = lZ + 0.2 * s; ly = FOOT + 0.06 + 0.1 * s; lp = 0.5; }
    // the body: the bound high, back-foot contact side-on and leaning back, the front leg braced at release, then
    // the chest drives down and through
    keyed(T, u, [
      [0, (T) => { set(T, 'spine', 0.06, -0.35); set(T, 'hips', 0, -0.25); set(T, 'neck', -0.05, 0.3); T.lift = 0.06; }],
      [0.22, (T) => { set(T, 'spine', -0.1, -0.95); set(T, 'hips', -0.02, -0.75); set(T, 'neck', 0.05, 1.25); T.lift = 0.22; }],
      [0.4, (T) => { set(T, 'spine', -0.12, -0.95, 0.12); set(T, 'hips', -0.05, -0.85); set(T, 'neck', 0.05, 1.3); T.lift = -0.06; }],
      [0.5, (T) => { set(T, 'spine', -0.05, -0.7, 0.18); set(T, 'hips', 0, -0.55); set(T, 'neck', 0, 1.0); T.lift = -0.07; }],
      [0.58, (T) => { set(T, 'spine', 0.32, -0.05, -0.05); set(T, 'hips', 0.08, -0.15); set(T, 'neck', -0.2, 0.15); T.lift = -0.04; }],
      [0.78, (T) => { set(T, 'spine', 0.78, 0.4, -0.12); set(T, 'hips', 0.2, 0.25); set(T, 'neck', -0.55, -0.25); T.lift = -0.13; }],
      [1, (T) => { set(T, 'spine', 0.5, 0.3); set(T, 'hips', 0.08, 0.15); set(T, 'neck', -0.35, -0.2); T.lift = -0.06; }],
    ]);
    const H = HIP_Y + T.lift; T.shift[0] = 0; T.shift[1] = 0;
    legIK(T, 'R', -0.07, ry, rz - here, H); legIK(T, 'L', 0.06, ly, lz - here, H);
    // the back foot lands parallel to the crease, the front foot points down the pitch
    T.ftR[1] = u > 0.25 && u < rUp + 0.05 ? -1.25 : -0.3; T.ftL[1] = u > 0.4 ? -0.25 : 0;
    T.pitch[0] = lp; T.pitch[1] = rp; T.ground = false; T.flat = true; T.gripR = 0.62; T.gripL = 0.25;
  },
  bowlArms(P, u, w = 1) {
    if (w <= 0) return;
    // the bowling (right) arm turns over on a circle about the shoulder: psi 0 is hanging, PI straight up
    const R = BODY.REACH - 0.01, psi = u < 0.25 ? 1.9 - u * 3 : u < 0.42 ? 1.15 - (u - 0.25) / 0.17 * 0.75 : u < pose.REL ? 0.4 + (u - 0.42) / (pose.REL - 0.42) * (Math.PI + 0.22 - 0.4) : Math.PI + 0.22 + (u - pose.REL) / (1 - pose.REL) * 3.1;
    const cock = u < 0.42 ? 1 - u / 0.42 : 0; // at the gather the hand is up by the chin, the arm bent
    const across = u > pose.REL ? sstep((u - pose.REL) / (1 - pose.REL)) * 0.32 : 0, rr = R * (1 - cock * 0.45);
    P.reach('R', across + cock * 0.12, -Math.cos(psi) * rr, -Math.sin(psi) * rr + cock * 0.15, [-1, -0.3, -0.5], w, true);
    // the front (left) arm reaches up toward the batter at the gather, then pulls down past the hip
    const pull = sstep((u - 0.38) / 0.3), fx = 0.05 + pull * 0.05, fy = 0.52 - pull * 0.95, fz = 0.32 - pull * 0.5;
    P.reach('L', fx, fy, fz, [1, -0.4, -0.3], w, true);
  },
  // a fielder gets down to the ball (knees and hips bent, the throwing hand to it beside the right foot), comes up
  // with a crow-hop onto the right foot side-on, the left foot striding at the target, and throws over the top
  // (u 0..1; the ball leaves the hand at u = 0.74)
  THROW: 0.74,
  throw(T, u) {
    keyed(T, u, [
      [0, (T) => pose.ready(T)],
      [0.28, (T) => { set(T, 'hips', 0.55); set(T, 'spine', 0.75, 0.1); set(T, 'neck', -0.95); set(T, 'thL', -1.25, 0.1, 0.2); set(T, 'thR', -0.65, -0.1, -0.22); set(T, 'knL', 1.55); set(T, 'knR', 1.3);
        set(T, 'shR', -0.95, 0, -0.08); set(T, 'elR', -0.2); set(T, 'shL', -0.75, 0, 0.25); set(T, 'elL', -0.4); T.gripR = 0.15; T.gripL = 0.2; T.pitch[1] = 0.2; }],
      [0.42, (T) => { set(T, 'hips', 0.2, -0.3); set(T, 'spine', 0.3, -0.4); set(T, 'neck', -0.3, 0.5); set(T, 'thL', -0.55, 0, 0.12); set(T, 'thR', -0.4, 0, -0.1); set(T, 'knL', 0.7); set(T, 'knR', 0.75);
        set(T, 'shR', -0.5, 0, -0.2); set(T, 'elR', -1.0); set(T, 'shL', -0.6, 0, 0.2); set(T, 'elL', -0.8); T.gripR = 0.6; }],
      [0.52, (T) => { set(T, 'hips', 0.05, -0.85); set(T, 'spine', 0.05, -0.6); set(T, 'neck', -0.1, 1.2); set(T, 'thL', -0.75, 0, 0.1); set(T, 'thR', 0.1, 0, -0.05); set(T, 'knL', 0.9); set(T, 'knR', 0.45);
        set(T, 'shR', 1.4, 0, -0.6); set(T, 'elR', -1.1); set(T, 'shL', -1.3, 0, 0.3); set(T, 'elL', -0.3); T.ground = false; T.lift = 0.12; T.gripR = 0.6; T.pitch[0] = 0.3; T.pitch[1] = 0.5; }],
      [0.62, (T) => { set(T, 'hips', 0.0, -1.0); set(T, 'spine', -0.08, -0.65); set(T, 'neck', 0, 1.35); set(T, 'thL', -0.55, 0, 0.12); set(T, 'knL', 0.3); set(T, 'thR', 0.25, 0, -0.08); set(T, 'knR', 0.5);
        set(T, 'shR', 2.2, 0, -0.45); set(T, 'elR', -1.5); set(T, 'shL', -1.6, 0, 0.25); set(T, 'elL', -0.15); T.gripR = 0.6; }],
      [0.74, (T) => { set(T, 'spine', 0.4, 0.2); set(T, 'hips', 0.05, 0.1); set(T, 'neck', -0.25, 0.1); set(T, 'thL', -0.5, 0, 0.08); set(T, 'knL', 0.35); set(T, 'thR', 0.4); set(T, 'knR', 0.45);
        set(T, 'shR', -2.3, 0, -0.1); set(T, 'elR', -0.45); set(T, 'shL', 0.35, 0, 0.3); set(T, 'elL', -0.7); T.gripR = 0.2; T.pitch[1] = 0.5; }],
      [1, (T) => { set(T, 'spine', 0.55, 0.4); set(T, 'hips', 0.08, 0.2); set(T, 'neck', -0.35); set(T, 'thL', -0.25); set(T, 'knL', 0.4); set(T, 'thR', -0.15); set(T, 'knR', 0.75);
        set(T, 'shR', -0.7, 0, 0.25); set(T, 'elR', -0.35); set(T, 'shL', 0.3, 0, 0.2); set(T, 'elL', -0.55); T.gripR = 0.3; }],
    ]);
    // at the pick-up the hand goes right down to the ball beside the right foot
    const pk = Math.max(0, 1 - Math.abs(u - 0.28) / 0.12); if (T.P && pk > 0) T.P.reach('R', -0.12, 0.12, 0.5, [-0.5, -0.4, -0.6], sstep(pk));
  },
  // taking a catch: hands cupped together in front of the face, palms up to the ball, then giving with it into the
  // chest (u 0..1)
  catch(T, u = 0) {
    set(T, 'spine', 0.1 + u * 0.18); set(T, 'neck', -0.15 - u * 0.2); set(T, 'thL', -0.25, 0, 0.1); set(T, 'thR', 0.08, 0, -0.1); set(T, 'knL', 0.38 + u * 0.15); set(T, 'knR', 0.32 + u * 0.15);
    set(T, 'shL', -1.75 + u * 0.6, 0, -0.32); set(T, 'shR', -1.75 + u * 0.6, 0, 0.32); set(T, 'elL', -0.45 - u * 0.9); set(T, 'elR', -0.45 - u * 0.9); set(T, 'haL', -0.5, 1.2, 0); set(T, 'haR', -0.5, -1.2, 0);
    T.gripL = T.gripR = 0.3 + 0.25 * sst(0.25, 0.6, u);
    if (T.P) { const y = 1.42 - u * 0.3, z = 0.42 - u * 0.24; T.P.reach('L', 0.055, y, z, [1, -1, -0.3]); T.P.reach('R', -0.055, y, z, [-1, -1, -0.3]); }
  },
  // a right-footed kick (u 0..1): the last stride, the plant beside the ball and the backswing (hip back, knee folded),
  // contact at u = KICK with the instep, the follow-through with the kicking leg high across the body, then landing
  // on it; the left arm goes out wide for balance and the body leans back a little over the planted foot
  KICK: 0.4,
  kick(T, u) {
    keyed(T, u, [
      [0, (T) => { set(T, 'spine', 0.12); set(T, 'thL', -0.5); set(T, 'knL', 0.3); set(T, 'thR', 0.5); set(T, 'knR', 1.25); set(T, 'shL', -0.45, 0, 0.6); set(T, 'shR', 0.45, 0, -0.25); set(T, 'elL', -0.6); set(T, 'elR', -0.7); T.pitch[1] = 0.5; }],
      [0.22, (T) => { set(T, 'spine', -0.08, -0.3, 0.12); set(T, 'hips', 0, -0.25, 0.08); set(T, 'neck', 0.14, 0.25); set(T, 'thL', -0.25, 0.1, 0.02); set(T, 'knL', 0.42); set(T, 'thR', 0.85, 0, -0.05); set(T, 'knR', 2.0);
        set(T, 'shL', -0.3, 0, 1.25); set(T, 'shR', 0.6, 0, -0.5); set(T, 'elL', -0.35); set(T, 'elR', -0.55); T.pitch[1] = 0.7; }],
      [0.4, (T) => { set(T, 'spine', 0.15, 0.12, 0.1); set(T, 'hips', 0, 0.05, 0.06); set(T, 'neck', -0.15); set(T, 'thL', -0.12, 0.05, 0.04); set(T, 'knL', 0.38); set(T, 'thR', -0.55, 0.1); set(T, 'knR', 0.32);
        set(T, 'shL', 0.05, 0, 1.05); set(T, 'shR', -0.35, 0, -0.55); set(T, 'elL', -0.3); set(T, 'elR', -0.55); T.pitch[1] = 0.85; }],
      [0.65, (T) => { set(T, 'spine', 0.2, 0.35); set(T, 'hips', 0, 0.25); set(T, 'neck', -0.1); set(T, 'thL', -0.02, 0, 0.04); set(T, 'knL', 0.3); set(T, 'thR', -1.35, 0.25, -0.1); set(T, 'knR', 0.22);
        set(T, 'shL', 0.35, 0, 0.85); set(T, 'shR', -0.6, 0, -0.4); set(T, 'elL', -0.4); set(T, 'elR', -0.6); T.lift = 0.04; T.pitch[0] = 0.35; T.pitch[1] = 0.6; }],
      [1, (T) => { set(T, 'spine', 0.1, 0.1); set(T, 'thL', 0.3); set(T, 'knL', 0.35); set(T, 'thR', -0.35); set(T, 'knR', 0.3); set(T, 'shL', 0.1, 0, 0.3); set(T, 'shR', -0.2, 0, -0.25); set(T, 'elL', -0.4); set(T, 'elR', -0.4); T.pitch[0] = 0.4; }],
    ]);
  },
  // a scorer's celebration: both arms up with clenched fists, chest out, looking up
  cheer(T, t = 0) {
    pose.idle(T, t); const b = Math.sin(t * 9) * 0.08;
    set(T, 'spine', -0.16); set(T, 'neck', 0.22); set(T, 'shL', -2.85 + b, 0, 0.38); set(T, 'shR', -2.85 - b, 0, -0.38); set(T, 'elL', -0.25); set(T, 'elR', -0.25); T.gripL = T.gripR = 1;
  },
  // a goalkeeper set for a penalty: feet wide, knees bent, weight forward on the toes, arms out low with the gloves open
  gkSet(T, t = 0, crouch = 0) {
    const b = Math.abs(Math.sin(t * 5)) * (1 - crouch);
    set(T, 'hips', 0.08 + crouch * 0.08); set(T, 'spine', 0.2 + crouch * 0.12); set(T, 'neck', -0.24 - crouch * 0.12);
    set(T, 'thL', -0.34 - crouch * 0.22, 0.12, 0.2); set(T, 'thR', -0.34 - crouch * 0.22, -0.12, -0.2); set(T, 'knL', 0.58 + crouch * 0.42 - b * 0.15); set(T, 'knR', 0.58 + crouch * 0.42 - b * 0.15);
    set(T, 'shL', -0.4, 0, 0.62); set(T, 'shR', -0.4, 0, -0.62); set(T, 'elL', -0.62); set(T, 'elR', -0.62); set(T, 'haL', 0, -1.1, 0.2); set(T, 'haR', 0, 1.1, -0.2);
    T.pitch[0] = T.pitch[1] = 0.12 + 0.08 * crouch; T.gripL = T.gripR = 0.1;
  },
  // the dive's limbs (the body's roll and flight are the caller's: see dive below). side +1 is the keeper's left (+x).
  // e: 0 at the push-off .. 1 at full stretch; land: 0..1 coming down on his side; rise: 0..1 getting back up.
  gkDive(T, side = 1, e = 1, land = 0, rise = 0) {
    const N = side > 0 ? 'L' : 'R', F = side > 0 ? 'R' : 'L', z = side, push = sst(0, 0.3, e);
    // the push: the near leg drives (bent, then straight), the far leg swings up and across; arms up toward the ball
    set(T, 'spine', -0.12, 0.05 * z, -0.12 * z); set(T, 'neck', 0.1, 0.1 * z, -0.2 * z);
    set(T, 'sh' + N, -2.95, 0, 0.25 * z); set(T, 'el' + N, -0.08); set(T, 'sh' + F, -2.8, 0, 0.4 * z); set(T, 'el' + F, -0.2);
    set(T, 'th' + N, lerp(-0.45, 0.12, push), 0, lerp(0.2, 0.08, push) * z); set(T, 'kn' + N, lerp(0.95, 0.15, push));
    set(T, 'th' + F, lerp(-0.2, -0.75, push), 0, lerp(-0.05, 0.22, push) * z); set(T, 'kn' + F, lerp(0.6, 1.05, push));
    set(T, 'haL', 0, -1.0, 0); set(T, 'haR', 0, 1.0, 0); T.gripL = T.gripR = 0.12;
    T.ground = false; T.flat = false; set(T, 'ft' + N, 0.6 * push); set(T, 'ft' + F, 0.4);
    if (land > 0) { // down on his side: the arms come in round the ball, the knees come up
      const B = blank({}); B.P = T.P;
      set(B, 'spine', 0.35, 0, -0.1 * z); set(B, 'neck', -0.2, 0, -0.15 * z);
      set(B, 'sh' + N, -1.5, 0, 0.1 * z); set(B, 'el' + N, -1.3); set(B, 'sh' + F, -1.2, 0, 0.25 * z); set(B, 'el' + F, -1.4);
      set(B, 'th' + N, -0.75, 0, 0.1 * z); set(B, 'kn' + N, 1.1); set(B, 'th' + F, -0.95, 0, 0.12 * z); set(B, 'kn' + F, 1.3);
      set(B, 'ftL', 0.3); set(B, 'ftR', 0.3); B.gripL = B.gripR = 0.5; B.ground = false; B.flat = false; blendT(T, B, land);
    }
    if (rise > 0) { // getting up: onto a knee, then into his set again
      const B = blank({}); B.P = T.P; pose.gkSet(B, 0, 0.6 * (1 - rise));
      const kneel = Math.sin(Math.PI * rise); set(B, 'th' + N, -0.3 - 1.0 * kneel, 0, 0.15 * z); set(B, 'kn' + N, 0.6 + 1.5 * kneel); set(B, 'spine', 0.3 + 0.3 * kneel);
      blendT(T, B, sstep(rise * 1.3));
    }
  },
  // a whole dive for a goalkeeper on his line, from its plan D (side; phi, how far he rolls over; zf, yf, where his
  // feet fly to, across and up) at td seconds after he reacts, from shuffle (where he stood). Poses T (his set blended
  // into the dive's limbs) and returns where his feet go and how far he rolls, for the caller's pivot: the body
  // launches off the near foot and flies out (this part times the save), comes down on its side, then gets up.
  DIVE_T: 0.5,
  dive(T, P, D, td, shuffle = 0) {
    const DT = pose.DIVE_T, e = 1 - (1 - clamp(td / DT, 0, 1)) ** 2, fall = sstep((td - DT) / 0.35), rise = sstep((td - 1.3) / 0.75);
    const side = D.side, big = D.phi > 0.45; let phi = D.phi * e, zf = shuffle + (D.zf - shuffle) * e, yf = D.yf * e + 0.22 * Math.sin(Math.PI * e) * Math.min(1, D.phi);
    if (fall > 0) { phi += ((big ? Math.max(D.phi, 1.45) : D.phi) - phi) * fall; yf += ((big ? 0.13 : 0) - yf) * fall; }
    if (rise > 0) { phi *= 1 - sstep(rise * 1.15); yf *= 1 - rise; }
    pose.gkSet(T, 0, 1); P.mix((T2) => pose.gkDive(T2, side, e, big ? fall : fall * 0.3, rise), Math.min(1, e * 1.6));
    return { zf, yf, phi, side, reach: e * (1 - fall * 0.85) };
  },
};
