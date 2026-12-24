// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// People for the games: a low-poly but proper human figure (head with a cap, helmet or hair, neck, a torso that
// widens to the shoulders, two-piece arms with hands or gloves, hips, two-piece legs with shoes, pads if wanted)
// made from shapes shared by every figure, dressed in a kit and jointed so it can be posed. Poses are procedural:
// each frame a game asks for one or more (idle, run, bowl, bat, field, keep, goalkeeper set and dive, catch, throw),
// they are blended into the joints, the hips are lowered so the standing foot stays on the ground, and an arm can be
// sent to a point with a two-bone reach (the batter's hands on the bat, the bowler's arm over the top).
//
// A figure is about 1.8 m tall with its feet at y = 0, facing +z, its left hand at +x. Joint angles follow
// three.js: a limb hangs along -y; rotating a shoulder or hip about x by a negative angle swings it forward, a knee
// or elbow bends with + (knee, shin goes back) or - (elbow, forearm comes forward).
import * as THREE from 'three';

const HIP_Y = 0.95, THIGH = 0.44, SHIN = 0.42, FOOT = 0.07, UARM = 0.3, FARM = 0.27, PALM = 0.06;
export const BODY = { HIP_Y, THIGH, SHIN, UARM, FARM, PALM, REACH: UARM + FARM + PALM };
const JOINTS = ['hips', 'spine', 'neck', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
const clamp = THREE.MathUtils.clamp, sstep = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ---------- shapes and paints, made once and shared ----------
let G = null;
function shapes() {
  if (G) return G;
  const cap = (r, l, rs = 8) => new THREE.CapsuleGeometry(r, l, 3, rs);
  const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
  G = {
    // the torso as a turned profile: narrow waist, chest, shoulders rounding into the neck
    torso: new THREE.LatheGeometry(V([[0, -0.1], [0.115, -0.095], [0.14, -0.03], [0.132, 0.08], [0.15, 0.22], [0.168, 0.33], [0.158, 0.4], [0.1, 0.455], [0.045, 0.47], [0, 0.475]]), 12),
    pelvis: new THREE.LatheGeometry(V([[0, -0.13], [0.09, -0.125], [0.145, -0.06], [0.152, 0.01], [0.132, 0.08], [0.1, 0.11], [0, 0.115]]), 12), thigh: cap(0.078, 0.3), shin: cap(0.058, 0.32), shorts: cap(0.088, 0.12), pad: cap(0.085, 0.36),
    uarm: cap(0.05, 0.22), farm: cap(0.042, 0.2), delt: new THREE.SphereGeometry(0.058, 10, 7), hand: new THREE.SphereGeometry(0.05, 8, 6),
    thumb: new THREE.SphereGeometry(0.022, 6, 4), shoe: cap(0.045, 0.16), neck: new THREE.CylinderGeometry(0.048, 0.054, 0.12, 8, 1, true),
    head: new THREE.SphereGeometry(0.105, 14, 10), nose: new THREE.BoxGeometry(0.026, 0.04, 0.03), ear: new THREE.SphereGeometry(0.022, 6, 4),
    hair: new THREE.SphereGeometry(0.112, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    dome: new THREE.SphereGeometry(0.116, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    brim: new THREE.CylinderGeometry(0.1, 0.1, 0.012, 12, 1, false, -Math.PI / 2, Math.PI),
    helmet: new THREE.SphereGeometry(0.128, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.6),
    grille: new THREE.TorusGeometry(0.122, 0.006, 4, 12, Math.PI), bar: new THREE.BoxGeometry(0.008, 0.08, 0.008),
  };
  G.shoe.rotateX(Math.PI / 2); G.grille.rotateX(Math.PI / 2);
  return G;
}
const paints = new Map();
export function paint(hex, rough = 0.78) {
  const k = hex + ':' + rough; if (!paints.has(k)) paints.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));
  return paints.get(k);
}
export const SKIN = [0x8d5a3b, 0xc58c64, 0x6b4128, 0xe0ad86, 0xa66c45, 0x4f2f1d];
export const KITS = {
  // whites, the batter's helmet, gloves and pads in green
  batter: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'long', hat: 'helmet', hatCol: 0x1f5a36, gloves: 0x1f5a36, gloveSize: 1.4, pads: 0xf6f4ee, shoe: 0xf2f2f2 },
  fielder: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'short', hat: 'cap', hatCol: 0x23324a, shoe: 0xf2f2f2 },
  bowler: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'short', hat: 'hair', shoe: 0xf2f2f2 },
  keeper: { shirt: 0xf3f0e6, pants: 0xeeeadf, sleeves: 'long', hat: 'cap', hatCol: 0x7a1a1c, gloves: 0x7a1a1c, gloveSize: 1.75, pads: 0xf6f4ee, shoe: 0xf2f2f2 },
  // a goalkeeper in a bright kit with big gloves
  goalie: { shirt: 0xff8a1f, pants: 0x161616, sleeves: 'long', shorts: true, socks: 0xff8a1f, hat: 'hair', gloves: 0x9be04a, gloveSize: 1.9, shoe: 0x1a1a1a },
  // the penalty taker: an outfield kit, white shirt, navy shorts, white socks, black boots
  taker: { shirt: 0xf5f5f2, pants: 0x1b2a55, sleeves: 'short', shorts: true, socks: 0xf0f0ea, hat: 'hair', shoe: 0x0e0e0e },
};

// ---------- a figure ----------
export function makePerson(kitIn = {}, seed = Math.random()) {
  const s = shapes(), kit = { skin: SKIN[Math.floor(seed * 997) % SKIN.length], hair: 0x1d1610, shoe: 0x222222, ...kitIn };
  const m = { shirt: paint(kit.shirt), pants: paint(kit.pants), skin: paint(kit.skin, 0.6), shoe: paint(kit.shoe, 0.5), hair: paint(kit.hair, 0.9) };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; };
  const grp = (parent, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  const g = new THREE.Group(), j = {};
  j.hips = grp(g, 0, HIP_Y, 0); j.hips.add(mesh(s.pelvis, m.pants, 0, 0, 0, 1.08, 1, 0.74));
  j.spine = grp(j.hips, 0, 0.06, 0); j.spine.add(mesh(s.torso, m.shirt, 0, 0, 0, 1.12, 1, 0.68));
  j.neck = grp(j.spine, 0, 0.45, 0); j.neck.add(mesh(s.neck, m.skin, 0, 0.04, 0));
  const head = grp(j.neck, 0, 0.08, 0); j.head = head;
  head.add(mesh(s.head, m.skin, 0, 0.1, 0, 0.9, 1.12, 1)); head.add(mesh(s.nose, m.skin, 0, 0.085, 0.1));
  for (const x of [-1, 1]) head.add(mesh(s.ear, m.skin, x * 0.094, 0.095, -0.005, 0.5, 1, 0.8));
  if (kit.hat === 'cap' || kit.hat === 'hair') head.add(mesh(s.hair, m.hair, 0, 0.11, -0.012, 0.94, 1.08, 1.02));
  if (kit.hat === 'cap') { const c = paint(kit.hatCol, 0.7); head.add(mesh(s.dome, c, 0, 0.125, -0.004, 0.94, 0.9, 1.02)); head.add(mesh(s.brim, c, 0, 0.135, 0.07, 1, 1, 0.95)); }
  if (kit.hat === 'helmet') { const c = paint(kit.hatCol, 0.4), steel = paint(0x8a8f96, 0.35);
    head.add(mesh(s.helmet, c, 0, 0.09, -0.008, 0.98, 1, 1.04)); head.add(mesh(s.brim, c, 0, 0.12, 0.085, 1.05, 1, 0.7));
    for (const y of [0.06, 0.005]) head.add(mesh(s.grille, steel, 0, y, 0, 0.95, 1, 1.1)); head.add(mesh(s.bar, steel, 0, 0.03, 0.134)); }
  // arms: a shoulder ball, the upper arm, the elbow, the forearm and the hand (a mitten, or a glove with a thumb)
  const sleeveLo = kit.sleeves === 'long' ? m.shirt : m.skin;
  const glove = kit.gloves ? paint(kit.gloves, 0.7) : null, gs = kit.gloveSize || 1;
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const sh = grp(j.spine, x * 0.178, 0.385, 0); j['sh' + S] = sh;
    sh.add(mesh(s.delt, m.shirt)); sh.add(mesh(s.uarm, m.shirt, 0, -0.15, 0));
    const el = grp(sh, 0, -UARM, 0); j['el' + S] = el; el.add(mesh(s.farm, sleeveLo, 0, -0.13, 0));
    const ha = grp(el, 0, -FARM, 0); j['ha' + S] = ha;
    if (glove) { ha.add(mesh(s.hand, glove, 0, -0.045 * gs, 0, 0.8 * gs, 1.1 * gs, 0.6 * gs)); ha.add(mesh(s.thumb, glove, -x * 0.035 * gs, -0.03 * gs, 0.025 * gs, gs, gs, gs)); }
    else ha.add(mesh(s.hand, m.skin, 0, -0.05, 0, 0.72, 1.15, 0.48));
  }
  // legs: thigh, knee, shin (trousers, or socks under shorts), and a shoe that sits flat on the ground at y = 0
  const shinMat = kit.shorts ? paint(kit.socks) : m.pants, thighMat = kit.shorts ? m.skin : m.pants, pad = kit.pads ? paint(kit.pads, 0.85) : null;
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const th = grp(j.hips, x * 0.092, -0.02, 0); j['th' + S] = th; th.add(mesh(s.thigh, thighMat, 0, -0.22, 0));
    if (kit.shorts) th.add(mesh(s.shorts, m.pants, 0, -0.06, 0));
    const kn = grp(th, 0, -THIGH, 0); j['kn' + S] = kn; kn.add(mesh(s.shin, shinMat, 0, -0.2, 0));
    if (pad) kn.add(mesh(s.pad, pad, 0, -0.17, 0.035, 1, 1, 0.66));
    const ft = grp(kn, 0, -SHIN, 0); j['ft' + S] = ft; ft.add(mesh(s.shoe, m.shoe, 0, -0.035, 0.05, 1.05, 0.8, 1));
  }
  return new Person(g, j, kit, seed);
}

// a pose target: an [x, y, z] angle for each joint, how far the hips lift, and whether the feet keep to the ground
function blank(T = {}) { for (const k of JOINTS) { if (T[k]) T[k][0] = T[k][1] = T[k][2] = 0; else T[k] = [0, 0, 0]; } T.lift = 0; T.ground = true; T.flat = true; return T; }
const _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);

class Person {
  constructor(g, j, kit, seed) { this.g = g; this.j = j; this.kit = kit; this.seed = seed; this.ph = seed * 6.28; this.T = blank(); this.B = blank(); this.ik = []; this.first = true; }
  // start a frame's pose
  begin() { blank(this.T); this.ik.length = 0; return this.T; }
  // blend another pose into the target: fb writes a pose into a scratch target, e is how much of it to take
  mix(fb, e) {
    if (e <= 0) return; const B = blank(this.B); fb(B); const T = this.T; if (e >= 1) { for (const k of JOINTS) T[k].splice(0, 3, ...B[k]); T.lift = B.lift; T.ground = B.ground; T.flat = B.flat; return; }
    for (const k of JOINTS) for (let i = 0; i < 3; i++) T[k][i] += (B[k][i] - T[k][i]) * e;
    T.lift += (B.lift - T.lift) * e; if (e > 0.5) { T.ground = B.ground; T.flat = B.flat; }
  }
  // send a hand (side 'L' or 'R') to a point in the figure's own frame, the elbow bending toward pole; w blends it in
  reach(side, x, y, z, pole, w = 1, rel = false) { this.ik.push({ side, at: [x, y, z], pole, w, rel }); }
  // apply: k is how fast the joints follow the target (1 = at once)
  end(k = 1) {
    const T = this.T, j = this.j; if (this.first) { k = 1; this.first = false; }
    if (T.flat) for (const S of ['L', 'R']) { T['ft' + S][0] = -(T.hips[0] + T['th' + S][0] + T['kn' + S][0]); T['ft' + S][2] = -T['th' + S][2]; }
    for (const n of JOINTS) { const r = j[n].rotation, t = T[n]; r.x += (t[0] - r.x) * k; r.y += (t[1] - r.y) * k; r.z += (t[2] - r.z) * k; }
    // the hips come down as far as the longer leg allows, so the standing foot is on the ground and never in it
    let y = HIP_Y + T.lift;
    if (T.ground) { const a = j.hips.rotation.x, leg = (S) => { const th = j['th' + S].rotation, a1 = a + th.x; return 0.02 + (THIGH * Math.cos(a1) + SHIN * Math.cos(a1 + j['kn' + S].rotation.x)) * Math.cos(th.z) + FOOT; };
      y = Math.max(leg('L'), leg('R')) + T.lift; }
    j.hips.position.y += (y - j.hips.position.y) * Math.min(1, k * 1.5 + 0.2);
    if (this.ik.length) { this.g.updateMatrixWorld(true); for (const r of this.ik) this._reach(r); }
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
  // where a hand is (the middle of the palm), in world space
  hand(side, v = new THREE.Vector3()) { return this.j['ha' + side].localToWorld(v.set(0, -0.05, 0)); }
}

// ---------- poses: each writes joint angles into a target T ----------
const set = (T, k, x = 0, y = 0, z = 0) => { T[k][0] = x; T[k][1] = y; T[k][2] = z; };
// step through keyframes (each a pose function) at u in 0..1, easing between neighbours
function keyed(T, u, keys) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, f0] = keys[i], [u1, f1] = keys[i + 1], e = sstep((u - u0) / (u1 - u0 || 1)), B = blank({});
  f0(T); f1(B); for (const k of JOINTS) for (let n = 0; n < 3; n++) T[k][n] += (B[k][n] - T[k][n]) * e; T.lift += (B.lift - T.lift) * e; if (e > 0.5) T.ground = B.ground;
}

export const pose = {
  // standing at ease, breathing
  idle(T, t = 0) {
    const b = Math.sin(t * 1.7);
    set(T, 'spine', 0.03 + b * 0.012); set(T, 'neck', -0.03); set(T, 'shL', 0.02, 0, 0.1 + b * 0.01); set(T, 'shR', 0.02, 0, -0.1 - b * 0.01);
    set(T, 'elL', -0.18); set(T, 'elR', -0.18); set(T, 'thL', 0, 0, 0.05); set(T, 'thR', 0, 0, -0.05); set(T, 'knL', 0.04); set(T, 'knR', 0.04);
  },
  // walking to sprinting, by speed in m/s; ph is the stride phase (radians), carried by the caller
  run(T, ph, sp) {
    const r = clamp(sp / 7, 0, 1.2), A = 0.22 + r * 0.6, s = Math.sin(ph), c = Math.cos(ph), K = 0.35 + r * 1.25;
    set(T, 'hips', 0, -0.1 * s * r); set(T, 'spine', 0.05 + r * 0.16, 0.16 * s * r); set(T, 'neck', -0.05 - r * 0.12);
    set(T, 'thL', -A * s, 0, 0.03); set(T, 'thR', A * s, 0, -0.03);
    set(T, 'knL', 0.12 + K * Math.max(0, c) * 0.75 + r * 0.15 * Math.max(0, s)); set(T, 'knR', 0.12 + K * Math.max(0, -c) * 0.75 + r * 0.15 * Math.max(0, -s));
    const arm = 0.25 + r * 0.7; set(T, 'shL', arm * s, 0, 0.1); set(T, 'shR', -arm * s, 0, -0.1);
    set(T, 'elL', -0.35 - r * 1.05 - 0.2 * Math.max(0, -s)); set(T, 'elR', -0.35 - r * 1.05 - 0.2 * Math.max(0, s));
    T.lift = r * 0.04 * Math.abs(c);
  },
  // a fielder set as the ball is bowled: knees bent, weight forward, hands low and ready
  ready(T, t = 0) {
    set(T, 'hips', 0.08); set(T, 'spine', 0.4 + Math.sin(t * 2) * 0.01); set(T, 'neck', -0.4);
    set(T, 'thL', -0.45, 0, 0.16); set(T, 'thR', -0.45, 0, -0.16); set(T, 'knL', 0.8); set(T, 'knR', 0.8);
    set(T, 'shL', -0.75, 0, 0.12); set(T, 'shR', -0.75, 0, -0.12); set(T, 'elL', -0.45); set(T, 'elR', -0.45);
  },
  // watching the ball go, upright, a little turned toward it
  watch(T, t = 0) { pose.idle(T, t); set(T, 'spine', 0.08); set(T, 'shL', -0.15, 0, 0.14); set(T, 'shR', -0.15, 0, -0.14); set(T, 'elL', -0.7); set(T, 'elR', -0.7); },
  // the wicketkeeper squatting behind the stumps (rise 0..1 brings him up into a half crouch)
  keeper(T, rise = 0) {
    set(T, 'hips', 0.15 - rise * 0.05); set(T, 'spine', 0.5 - rise * 0.1); set(T, 'neck', -0.55 + rise * 0.1);
    set(T, 'thL', -1.45 + rise * 0.9, 0, 0.34 - rise * 0.15); set(T, 'thR', -1.45 + rise * 0.9, 0, -0.34 + rise * 0.15);
    set(T, 'knL', 2.1 - rise * 1.2); set(T, 'knR', 2.1 - rise * 1.2);
    set(T, 'shL', -1.05 - rise * 0.2, 0, -0.18); set(T, 'shR', -1.05 - rise * 0.2, 0, 0.18); set(T, 'elL', -0.25); set(T, 'elR', -0.25);
  },
  // the batter's legs and body (the arms are sent to the bat by reach): twist turns the chest, stride the front foot
  bat(T, twist = 0, stride = 0, t = 0) {
    const b = Math.sin(t * 1.5) * 0.01;
    set(T, 'hips', 0.08, twist * 0.35); set(T, 'spine', 0.3 + b + stride * 0.08, twist * 0.65); set(T, 'neck', -0.2 - stride * 0.05, 1.3 - twist);
    set(T, 'thL', -0.18 - stride * 0.25, 0.2, 0.17 + stride * 0.2); set(T, 'thR', -0.2 + stride * 0.15, -0.2, -0.13);
    set(T, 'knL', 0.36 + stride * 0.1); set(T, 'knR', 0.38 - stride * 0.08);
  },
  // the bowler's action: u runs 0..1 from the leap (gather) through the delivery stride to the follow-through;
  // release is at u = REL. The arms go by reach so the bowling arm turns over in the line of the run.
  REL: 0.58,
  bowl(T, u) {
    keyed(T, u, [
      [0, (T) => { set(T, 'spine', 0.08, -0.5); set(T, 'hips', 0, -0.3); set(T, 'thL', -0.7); set(T, 'knL', 1.1); set(T, 'thR', 0.25); set(T, 'knR', 0.9); T.ground = false; T.lift = 0.05; }],
      [0.25, (T) => { set(T, 'spine', -0.05, -1.05); set(T, 'hips', 0, -0.7); set(T, 'neck', 0, 0.9); set(T, 'thL', -0.75, 0, 0.05); set(T, 'knL', 0.9); set(T, 'thR', 0.05); set(T, 'knR', 0.35); T.ground = false; T.lift = 0.28; }],
      [0.42, (T) => { set(T, 'spine', 0.02, -0.95); set(T, 'hips', 0, -0.6); set(T, 'neck', 0, 0.85); set(T, 'thL', -0.55, 0, 0.04); set(T, 'knL', 0.2); set(T, 'thR', 0.35); set(T, 'knR', 0.45); }],
      [0.58, (T) => { set(T, 'spine', 0.3, -0.1); set(T, 'hips', 0, -0.2); set(T, 'neck', -0.15, 0.1); set(T, 'thL', -0.6, 0, 0.04); set(T, 'knL', 0.12); set(T, 'thR', 0.5); set(T, 'knR', 0.3); }],
      [0.8, (T) => { set(T, 'spine', 0.75, 0.35); set(T, 'hips', 0.1, 0.2); set(T, 'neck', -0.5, -0.2); set(T, 'thL', -0.5, 0, 0.04); set(T, 'knL', 0.45); set(T, 'thR', 0.05); set(T, 'knR', 0.9); }],
      [1, (T) => { set(T, 'spine', 0.55, 0.3); set(T, 'hips', 0.05, 0.1); set(T, 'neck', -0.4); set(T, 'thL', 0.2); set(T, 'knL', 0.3); set(T, 'thR', -0.55); set(T, 'knR', 0.6); }],
    ]);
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
  // a fielder gets down to the ball, comes up, and throws (u 0..1; the ball leaves the hand at u = 0.74)
  THROW: 0.74,
  throw(T, u) {
    keyed(T, u, [
      [0, (T) => pose.ready(T)],
      [0.3, (T) => { set(T, 'hips', 0.25); set(T, 'spine', 0.85); set(T, 'neck', -0.6); set(T, 'thL', -0.95, 0, 0.18); set(T, 'thR', -0.5, 0, -0.18); set(T, 'knL', 1.25); set(T, 'knR', 1.2);
        set(T, 'shR', -0.55, 0, -0.05); set(T, 'elR', -0.15); set(T, 'shL', -0.35, 0, 0.2); set(T, 'elL', -0.3); }],
      [0.55, (T) => { set(T, 'spine', 0.15, -0.85); set(T, 'hips', 0, -0.4); set(T, 'neck', -0.1, 0.9); set(T, 'thL', -0.35, 0, 0.1); set(T, 'knL', 0.3); set(T, 'thR', 0.3); set(T, 'knR', 0.35);
        set(T, 'shR', 2.3, 0, -0.35); set(T, 'elR', -1.4); set(T, 'shL', -1.5, 0, 0.15); set(T, 'elL', -0.2); }],
      [0.74, (T) => { set(T, 'spine', 0.35, 0.2); set(T, 'hips', 0, 0.1); set(T, 'neck', -0.2, 0.1); set(T, 'thL', -0.45, 0, 0.08); set(T, 'knL', 0.3); set(T, 'thR', 0.35); set(T, 'knR', 0.4);
        set(T, 'shR', -2.2, 0, -0.1); set(T, 'elR', -0.5); set(T, 'shL', 0.3, 0, 0.25); set(T, 'elL', -0.6); }],
      [1, (T) => { set(T, 'spine', 0.5, 0.35); set(T, 'hips', 0, 0.15); set(T, 'neck', -0.35); set(T, 'thL', -0.3); set(T, 'knL', 0.4); set(T, 'thR', 0.1); set(T, 'knR', 0.7);
        set(T, 'shR', -0.9, 0, 0.15); set(T, 'elR', -0.3); set(T, 'shL', 0.35, 0, 0.2); set(T, 'elL', -0.5); }],
    ]);
  },
  // hands together in front of the face, taking a catch (u 0..1 brings them in to the chest)
  catch(T, u = 0) {
    set(T, 'spine', 0.12 + u * 0.15); set(T, 'neck', -0.1); set(T, 'thL', -0.2, 0, 0.1); set(T, 'thR', 0.05, 0, -0.1); set(T, 'knL', 0.35); set(T, 'knR', 0.3);
    set(T, 'shL', -1.75 + u * 0.6, 0, -0.32); set(T, 'shR', -1.75 + u * 0.6, 0, 0.32); set(T, 'elL', -0.45 - u * 0.9); set(T, 'elR', -0.45 - u * 0.9);
  },
  // a right-footed kick (u 0..1): the last stride, the plant and backswing, contact at u = KICK, the follow-through
  // with the kicking leg high, then landing on it; the left arm goes out wide for balance
  KICK: 0.4,
  kick(T, u) {
    keyed(T, u, [
      [0, (T) => { set(T, 'spine', 0.08); set(T, 'thL', -0.45); set(T, 'knL', 0.25); set(T, 'thR', 0.55); set(T, 'knR', 1.2); set(T, 'shL', -0.4, 0, 0.6); set(T, 'shR', 0.45, 0, -0.25); set(T, 'elL', -0.5); set(T, 'elR', -0.6); }],
      [0.22, (T) => { set(T, 'spine', -0.06, -0.25); set(T, 'hips', 0, -0.2); set(T, 'neck', 0.12, 0.2); set(T, 'thL', -0.22, 0, 0.04); set(T, 'knL', 0.38); set(T, 'thR', 0.8); set(T, 'knR', 1.9);
        set(T, 'shL', -0.25, 0, 1.15); set(T, 'shR', 0.55, 0, -0.45); set(T, 'elL', -0.35); set(T, 'elR', -0.5); }],
      [0.4, (T) => { set(T, 'spine', 0.12, 0.1); set(T, 'hips', 0, 0.05); set(T, 'neck', -0.05); set(T, 'thL', -0.12, 0, 0.04); set(T, 'knL', 0.32); set(T, 'thR', -0.5); set(T, 'knR', 0.35);
        set(T, 'shL', 0.05, 0, 1.0); set(T, 'shR', -0.3, 0, -0.5); set(T, 'elL', -0.3); set(T, 'elR', -0.5); }],
      [0.65, (T) => { set(T, 'spine', 0.18, 0.3); set(T, 'hips', 0, 0.2); set(T, 'neck', -0.1); set(T, 'thL', -0.02, 0, 0.04); set(T, 'knL', 0.28); set(T, 'thR', -1.3); set(T, 'knR', 0.25);
        set(T, 'shL', 0.35, 0, 0.8); set(T, 'shR', -0.55, 0, -0.4); set(T, 'elL', -0.4); set(T, 'elR', -0.6); T.lift = 0.04; }],
      [1, (T) => { set(T, 'spine', 0.1, 0.1); set(T, 'thL', 0.3); set(T, 'knL', 0.35); set(T, 'thR', -0.35); set(T, 'knR', 0.3); set(T, 'shL', 0.1, 0, 0.3); set(T, 'shR', -0.2, 0, -0.25); set(T, 'elL', -0.4); set(T, 'elR', -0.4); }],
    ]);
  },
  // a scorer's celebration: both arms up, chest out, looking up
  cheer(T, t = 0) {
    pose.idle(T, t); const b = Math.sin(t * 9) * 0.08;
    set(T, 'spine', -0.14); set(T, 'neck', 0.2); set(T, 'shL', -2.85 + b, 0, 0.38); set(T, 'shR', -2.85 - b, 0, -0.38); set(T, 'elL', -0.2); set(T, 'elR', -0.2);
  },
  // a goalkeeper set for a penalty: knees bent, weight on the toes, arms out low with the palms to the kicker
  gkSet(T, t = 0, crouch = 0) {
    const b = Math.abs(Math.sin(t * 5)) * (1 - crouch);
    set(T, 'hips', 0.06 + crouch * 0.06); set(T, 'spine', 0.2 + crouch * 0.12); set(T, 'neck', -0.22 - crouch * 0.1);
    set(T, 'thL', -0.32 - crouch * 0.2, 0, 0.15); set(T, 'thR', -0.32 - crouch * 0.2, 0, -0.15); set(T, 'knL', 0.55 + crouch * 0.4 - b * 0.15); set(T, 'knR', 0.55 + crouch * 0.4 - b * 0.15);
    set(T, 'shL', -0.35, 0, 0.6); set(T, 'shR', -0.35, 0, -0.6); set(T, 'elL', -0.6); set(T, 'elR', -0.6);
  },
  // the dive's limbs (the body's roll and flight are the caller's): both arms stretched past the head along the
  // body's line toward the ball, the push-off leg straight, the other tucked. side +1 is the keeper's left (+x).
  gkDive(T, side = 1) {
    const L = side > 0 ? 'L' : 'R', Rt = side > 0 ? 'R' : 'L', z = side;
    set(T, 'spine', -0.12, 0, 0.08 * z); set(T, 'neck', 0.1, 0, 0.15 * z);
    set(T, 'sh' + L, -2.95, 0, 0.22 * z); set(T, 'el' + L, -0.08); set(T, 'sh' + Rt, -2.75, 0, 0.42 * z); set(T, 'el' + Rt, -0.2);
    set(T, 'th' + Rt, 0.08, 0, 0.05 * z); set(T, 'kn' + Rt, 0.15); set(T, 'th' + L, -0.55, 0, 0.1 * z); set(T, 'kn' + L, 1.0);
    T.ground = false; T.flat = false; set(T, 'ftL', 0.5); set(T, 'ftR', 0.5);
  },
};
