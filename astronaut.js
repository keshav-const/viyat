// The astronaut: a modern EVA suit (hard upper torso, life-support pack, bearings and bellows, gloves with fingers,
// a helmet with a gold reflective visor and lamps) and a procedural gait: two-bone IK legs whose feet are planted
// on the ground (the stride is tied to the speed, so the feet do not slide), heel-to-toe roll, hip sway, torso
// counter-rotation, arm swing, a low-gravity lope, jump and landing poses, idle breathing and sitting.
//
// API (used by surface.js):
//   buildAstronaut() -> a { root, pelvis, torso, head, legL, legR, armL, armR, lamps, lampM, spot, accent, visor, visorC, gait }
//   poseAstronaut(a, { speed, onGround, vy, g, dt, t, sit })   speed: real horizontal m/s; g: gravity in g;
//                                                               sit: 0..1 blend into the seated pose (root at the seat top)
//   seatAstronaut(a, steer, dt)                                 in the rover's driving seat
//   a.gait.phase: the stride phase in cycles (two steps per cycle); a.gait.bob: the pelvis bob in metres
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { label } from './parts.js';
import { puffs, blast, lightLevel } from './fx.js';
import { roundCone, ellipsoid, loft, mesh as meshField, weighWith } from './games/body.js';

function fabricTex() { // a woven outer layer (used as a bump map)
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 256; j += 4) for (let i = 0; i < 256; i += 4) { const v = 118 + ((i + j) % 8 ? 14 : -10) + Math.random() * 16; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 4, 4); }
  for (let i = 0; i < 900; i++) { const v = 100 + Math.random() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 5, 1); }
  for (let j = 0; j < 256; j += 64) { x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, j, 256, 2); } // seams
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t;
}
const std = (o) => new THREE.MeshStandardMaterial(o);

export function buildAstronaut() {
  const bump = fabricTex();
  const fabric = std({ color: 0xf1eee7, roughness: 0.88, bumpMap: bump, bumpScale: 0.7 }); // soft outer layer
  const fabric2 = std({ color: 0xd9d4c9, roughness: 0.92, bumpMap: bump, bumpScale: 0.9 }); // bellows, cuffs
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf6f5f1, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }); // hard shell
  const metal = std({ color: 0xb4b9be, metalness: 0.95, roughness: 0.25 });
  const dmetal = std({ color: 0x5c6066, metalness: 0.85, roughness: 0.35 });
  const dark = std({ color: 0x2a2b2e, roughness: 0.7 });
  const rubber = std({ color: 0x3b3d41, roughness: 0.8, bumpMap: bump, bumpScale: 0.4 });
  const accent = std({ color: 0xc8372a, roughness: 0.6 });
  const amber = std({ color: 0xe0a030, roughness: 0.5 });
  const screen = std({ color: 0x0c0f10, roughness: 0.15, metalness: 0.3, emissive: 0x1f5f4a, emissiveIntensity: 0.6 });
  // the gold visor mirrors what is really round you: surface.js renders a small cube map from the helmet into its envMap
  const visor = new THREE.MeshPhysicalMaterial({ color: 0xd8a443, metalness: 1, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  const bubble = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false });
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.3, 0.3) });
  const root = new THREE.Group();
  const mesh = (g, m, parent, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.castShadow = true; k.receiveShadow = true; parent.add(k); return k; };
  const lathe = (pts, segs = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const ring = (r, tube, m, parent, x, y, z, axis = 'y', seg = 20) => { const k = mesh(new THREE.TorusGeometry(r, tube, 6, seg), m, parent, x, y, z); if (axis === 'y') k.rotation.x = Math.PI / 2; else if (axis === 'x') k.rotation.y = Math.PI / 2; return k; };
  const tube = (pts, r, m, parent, seg = 16) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 6), m, parent);

  // ---- pelvis: brief, hip bearings, waist bearing ----
  const pelvis = new THREE.Group(); pelvis.position.y = 0.96; root.add(pelvis);
  // (the brief, the legs and the arms are one continuous suit: see suitGeometry below)
  ring(0.192, 0.02, metal, pelvis, 0, 0.12, 0).scale.y = 0.8;
  ring(0.196, 0.012, dmetal, pelvis, 0, 0.09, 0).scale.y = 0.8;
  for (const s of [-1, 1]) { const b = ring(0.07, 0.014, metal, pelvis, s * 0.13, -0.06, 0, 'x', 16); b.rotation.z = s * 0.5; }

  // ---- torso: fabric lower torso, hard upper-torso shell, chest display and controls, life-support pack ----
  const torso = new THREE.Group(); torso.position.y = 0.12; pelvis.add(torso);
  for (let i = 0; i < 2; i++) ring(0.205 + i * 0.012, 0.012, fabric2, torso, 0, 0.05 + i * 0.06, 0).scale.y = 0.76;
  const hut = mesh(lathe([[0.0, 0.14], [0.215, 0.14], [0.238, 0.2], [0.255, 0.32], [0.262, 0.43], [0.25, 0.52], [0.22, 0.58], [0.16, 0.625], [0.0, 0.63]], 28), shell, torso); hut.scale.z = 0.74;
  ring(0.218, 0.014, dmetal, torso, 0, 0.145, 0).scale.y = 0.74; // shell lower edge
  // display and control module on the chest, with a small screen, knobs and a purge valve
  const dcm = new THREE.Group(); dcm.position.set(0, 0.36, -0.2); dcm.rotation.x = -0.15; torso.add(dcm);
  mesh(new RoundedBoxGeometry(0.26, 0.15, 0.08, 2, 0.02), fabric2, dcm);
  mesh(new THREE.PlaneGeometry(0.09, 0.05), screen, dcm, -0.05, 0.02, -0.041).rotation.y = Math.PI;
  for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), i === 0 ? accent : dmetal, dcm, 0.03 + i * 0.035, 0.02, -0.045).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.06, 0.02, 0.012), amber, dcm, 0.06, -0.04, -0.042);
  mesh(new THREE.BoxGeometry(0.2, 0.012, 0.01), dark, dcm, 0, -0.06, -0.041);
  // umbilical hoses from the pack round the sides to the chest module
  for (const s of [-1, 1]) tube([[s * 0.11, 0.31, -0.22], [s * 0.22, 0.24, -0.17], [s * 0.27, 0.15, -0.03], [s * 0.24, 0.18, 0.13], [s * 0.18, 0.24, 0.17]], 0.017, s < 0 ? dark : rubber, torso);
  // patches: a name tag and a round mission patch (the commander's stripes are on the left arm and thigh)
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.04), label('K.№', { w: 256, h: 96, size: 64, color: '#1b1a18' })); patch.position.set(0.13, 0.5, -0.19); patch.rotation.set(-0.25, Math.PI + 0.35, 0); torso.add(patch);
  const mp = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.006, 20), accent, torso, -0.14, 0.5, -0.185); mp.rotation.order = 'YXZ'; mp.rotation.set(Math.PI / 2 - 0.25, -0.35, 0);
  mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.007, 16), amber, mp, 0, 0.001, 0);
  // life-support pack (PLSS) on the back
  const pack = new THREE.Group(); pack.position.set(0, 0.34, 0.27); torso.add(pack);
  mesh(new RoundedBoxGeometry(0.48, 0.64, 0.25, 3, 0.05), shell, pack);
  mesh(new RoundedBoxGeometry(0.42, 0.12, 0.2, 2, 0.035), fabric2, pack, 0, 0.36, -0.01);
  for (const s of [-1, 1]) for (const z of [-0.1, 0.1]) mesh(new RoundedBoxGeometry(0.03, 0.6, 0.04, 2, 0.01), dmetal, pack, s * 0.24, 0, z); // side rails
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.01, 0.2, 0.1), dark, pack, s * 0.243, -0.1, 0); // side access panels
  for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(0.3, 0.012, 0.012), dark, pack, 0, -0.18 + i * 0.07, 0.127); // vent louvres
  mesh(new RoundedBoxGeometry(0.16, 0.1, 0.03, 2, 0.01), fabric2, pack, 0.1, 0.2, 0.13);
  mesh(new THREE.BoxGeometry(0.08, 0.02, 0.01), accent, pack, -0.12, 0.22, 0.128);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10), metal, pack, -0.16, -0.32, 0.06);
  mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.3, 6), dmetal, pack, 0.18, 0.55, 0.05); // antenna
  mesh(new THREE.SphereGeometry(0.012, 8, 6), accent, pack, 0.18, 0.7, 0.05);

  // ---- helmet: neck ring, hard shell over the bubble, gold visor in its frame, lamps and a camera ----
  const head = new THREE.Group(); head.position.y = 0.63; torso.add(head);
  ring(0.155, 0.03, metal, head, 0, 0.0, 0, 'y', 28);
  ring(0.162, 0.012, accent, head, 0, 0.025, 0, 'y', 28);
  const C = new THREE.Vector3(0, 0.18, -0.01), R = 0.205;
  mesh(new THREE.SphereGeometry(R + 0.005, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.8), bubble, head, C.x, C.y, C.z).castShadow = false;
  // the shell: everything but the front window. Sphere direction (phi, theta) = (-cos phi sin th, cos th, sin phi sin th): the front (-z) is phi 1.5 pi
  const vW = Math.PI * 0.9, vT0 = Math.PI * 0.2, vT1 = Math.PI * 0.64;
  mesh(new THREE.SphereGeometry(R + 0.012, 32, 18, 1.5 * Math.PI + vW / 2, 2 * Math.PI - vW, 0, Math.PI * 0.72), shell, head, C.x, C.y, C.z);
  mesh(new THREE.SphereGeometry(R + 0.012, 24, 4, 1.5 * Math.PI - vW / 2, vW, 0, vT0), shell, head, C.x, C.y, C.z); // brow
  mesh(new THREE.SphereGeometry(R + 0.004, 32, 4, 1.5 * Math.PI - vW / 2, vW, vT1, Math.PI * 0.72 - vT1), fabric2, head, C.x, C.y, C.z); // chin
  mesh(new THREE.SphereGeometry(R + 0.008, 32, 16, 1.5 * Math.PI - vW / 2, vW, vT0, vT1 - vT0), visor, head, C.x, C.y, C.z).castShadow = false;
  { // the visor frame: a tube round the window's edge
    const P = (ph, th, r = R + 0.016) => new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * r + C.x, Math.cos(th) * r + C.y, Math.sin(ph) * Math.sin(th) * r + C.z);
    const pts = [], n = 14, p0 = 1.5 * Math.PI - vW / 2, p1 = 1.5 * Math.PI + vW / 2;
    for (let i = 0; i <= n; i++) pts.push(P(p0 + (p1 - p0) * i / n, vT0));
    for (let i = 1; i < 6; i++) pts.push(P(p1, vT0 + (vT1 - vT0) * i / 6));
    for (let i = 0; i <= n; i++) pts.push(P(p1 - (p1 - p0) * i / n, vT1));
    for (let i = 1; i < 6; i++) pts.push(P(p0, vT1 - (vT1 - vT0) * i / 6));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.011, 6, true), dmetal, head);
  }
  const lamps = [];
  for (const s of [-1, 1]) { // a lamp pod each side; the right one carries a camera
    const pod = new THREE.Group(); pod.position.set(s * 0.205, 0.27, -0.04); pod.rotation.z = s * -0.35; head.add(pod);
    mesh(new RoundedBoxGeometry(0.05, 0.05, 0.12, 2, 0.015), shell, pod);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 12), dmetal, pod, 0, 0, -0.062).rotation.x = Math.PI / 2;
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.016, 12), lampM); l.position.set(0, 0, -0.068); l.rotation.y = Math.PI; pod.add(l); lamps.push(l);
    if (s > 0) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), dark, pod, 0, 0.035, -0.04).rotation.x = Math.PI / 2;
  }

  // ---- limbs: bearing at the root, fabric segments, bellows at the elbow and knee, a joint group at each end ----
  const limb = (parent, x, y, r1, l1, r2, l2, stripe) => {
    // (the fabric itself is the continuous suit; here only what is rigid: the bearing and the stripe)
    const top = new THREE.Group(); top.position.set(x, y, 0); parent.add(top);
    ring(r1 * 1.04, 0.009, dmetal, top, 0, -l1 * 0.3, 0); // rotating bearing
    if (stripe) mesh(new THREE.CylinderGeometry(r1 * 1.05, r1 * 1.05 * 0.985, 0.045, 18, 1, true), accent, top, 0, -l1 * 0.55, 0);
    const mid = new THREE.Group(); mid.position.y = -l1; top.add(mid);
    const half = new THREE.Group(); half.position.y = -l1; top.add(half); // turns half as far as the elbow or knee (the bellows share the bend)
    const end = new THREE.Group(); end.position.y = -l2; mid.add(end);
    return { top, mid, half, end, l1, l2 };
  };
  const boot = (L, s) => {
    const g = L.end;
    ring(0.074, 0.015, metal, g, 0, 0.015, 0, 'y', 18);
    mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.07, 14), fabric2, g, 0, -0.02, 0);
    mesh(new RoundedBoxGeometry(0.15, 0.1, 0.22, 3, 0.04), fabric, g, 0, -0.045, -0.015);
    mesh(new RoundedBoxGeometry(0.155, 0.035, 0.2, 2, 0.012), rubber, g, 0, -0.0825, -0.01); // heel and arch sole
    mesh(new THREE.BoxGeometry(0.158, 0.01, 0.19), dmetal, g, 0, -0.064, -0.01); // midsole stripe
    mesh(new THREE.BoxGeometry(0.06, 0.012, 0.004), accent, g, s * 0.076, -0.03, 0.04).rotation.y = Math.PI / 2;
    const toe = new THREE.Group(); toe.position.set(0, -0.1, -0.1); g.add(toe); L.toe = toe; // pivots at the ball of the foot
    mesh(new RoundedBoxGeometry(0.15, 0.075, 0.1, 3, 0.03), fabric, toe, 0, 0.05, -0.03);
    mesh(new RoundedBoxGeometry(0.157, 0.035, 0.11, 2, 0.012), rubber, toe, 0, 0.0175, -0.032);
    for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.15, 0.006, 0.01), dark, toe, 0, 0.002, -i * 0.03); // tread
  };
  const glove = (L, s, wristM) => { // s: -1 left, +1 right; the palm faces the body (-s x), the thumb to the front (-z)
    const g = L.end;
    ring(0.058, 0.013, metal, g, 0, 0.012, 0, 'y', 16);
    ring(0.06, 0.007, wristM, g, 0, 0.0, 0, 'y', 16);
    mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.06, 12), fabric2, g, 0, -0.03, 0);
    const hand = new THREE.Group(); hand.position.y = -0.055; hand.scale.setScalar(1.18); g.add(hand); L.hand = hand;
    mesh(new RoundedBoxGeometry(0.045, 0.085, 0.085, 2, 0.018), rubber, hand, 0, -0.045, 0);
    L.fingers = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.028 + i * 0.019, len = [0.034, 0.038, 0.036, 0.03][i];
      const f1 = new THREE.Group(); f1.position.set(0, -0.085, z); hand.add(f1);
      mesh(new THREE.CapsuleGeometry(0.0105, len - 0.014, 3, 8), rubber, f1, 0, -len / 2, 0);
      const f2 = new THREE.Group(); f2.position.y = -len; f1.add(f2);
      mesh(new THREE.CapsuleGeometry(0.0095, len * 0.8 - 0.012, 3, 8), rubber, f2, 0, -len * 0.4, 0);
      L.fingers.push([f1, f2]);
    }
    const th = new THREE.Group(); th.position.set(-s * 0.012, -0.03, -0.04); th.rotation.set(-0.7, 0, s * 0.35); hand.add(th);
    mesh(new THREE.CapsuleGeometry(0.012, 0.024, 3, 8), rubber, th, 0, -0.022, 0);
    const th2 = new THREE.Group(); th2.position.y = -0.042; th.add(th2);
    mesh(new THREE.CapsuleGeometry(0.011, 0.018, 3, 8), rubber, th2, 0, -0.016, 0);
    L.thumb = [th, th2]; L.side = s;
  };
  const legL = limb(pelvis, -0.1, -0.06, 0.088, 0.42, 0.076, 0.4, true), legR = limb(pelvis, 0.1, -0.06, 0.088, 0.42, 0.076, 0.4, false);
  boot(legL, -1); boot(legR, 1);
  const armL = limb(torso, -0.285, 0.47, 0.07, 0.29, 0.062, 0.26, true), armR = limb(torso, 0.285, 0.47, 0.07, 0.29, 0.062, 0.26, false);
  for (const A of [armL, armR]) { ring(0.079, 0.019, shell, A.top, 0, -0.035, 0, 'y', 24); ring(0.081, 0.011, metal, A.top, 0, -0.058, 0, 'y', 24); } // shoulder bearings round the top of each sleeve
  glove(armL, -1, accent); glove(armR, 1, amber);
  // lights for the dark: helmet lamps
  const spot = new THREE.SpotLight(0xfff2e0, 0, 40, 0.5, 0.5, 1.5); spot.position.set(0, 0.27, -0.12); spot.target.position.set(0, -0.6, -4); head.add(spot, spot.target);
  mergeStatic(root, new Set(lamps));
  // the soft suit: brief, legs and arms in one piece, skinned to the joints in an arms-out pose
  const bones = [pelvis, torso], BI = { pelvis: 0, torso: 1 };
  for (const [n, L] of [['AL', armL], ['AR', armR], ['LL', legL], ['LR', legR]]) for (const k of ['top', 'half', 'mid', 'end']) { BI[n + k] = bones.length; bones.push(L[k]); }
  for (const [L, s, q] of [[armL, -1, SUIT_ARM], [armR, 1, SUIT_ARM], [legL, -1, SUIT_LEG], [legR, 1, SUIT_LEG]]) L.top.rotation.z = s * q;
  root.updateMatrixWorld(true); const inv = bones.map((b) => b.matrixWorld.clone().invert());
  const J = { BI, arm: { L: armL.top.getWorldPosition(new THREE.Vector3()).toArray(), R: armR.top.getWorldPosition(new THREE.Vector3()).toArray() }, leg: { L: legL.top.getWorldPosition(new THREE.Vector3()).toArray(), R: legR.top.getWorldPosition(new THREE.Vector3()).toArray() } };
  for (const L of [armL, armR, legL, legR]) L.top.rotation.z = 0;
  const suit = new THREE.SkinnedMesh(suitGeometry(J), suitMaterial(fabric)); suit.castShadow = suit.receiveShadow = true; suit.frustumCulled = false; root.add(suit);
  suit.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  const a = { root, suit, pelvis, torso, head, legL, legR, armL, armR, lamps, lampM, spot, accent, visor, visorC: C.clone(), t: 0 };
  a.gait = { phase: 0, airT: 0, airK: 0, landT: 0, lead: 1, yawPrev: null, roll: 0, speed: 0, bound: 0, vy0: 1, lastVy: 0, bob: 0, init: false };
  a.P = { cur: {}, g: {}, air: {}, sit: {} };
  return a;
}

// ---------- the soft suit ----------
// One continuous surface (made as the players' bodies are, games/body.js): the brief round the hips rising into the
// hard upper torso, the legs out of it to the boots and the arms from the shoulder bearings to the gloves, the
// fabric a little fuller at the seat, with ribbed bellows at the elbows and knees that open and close as they bend
// (they are part of the surface, so they bend with it instead of standing as separate rings). Built once.
const SUIT_ARM = 0.5, SUIT_LEG = 0.07; // the bind pose: arms out and legs apart (radians)
let suitGeo = null;
function suitGeometry(J) {
  if (suitGeo) return suitGeo;
  const prims = [], sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const P = (f, k, box, wf) => prims.push({ f, k, box, wf }), bx = (c, r) => [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r];
  // ribs round a cone, n of them of the given pitch centred t0 along it
  // the bellows: the fabric a little fuller over a joint (the ribs themselves are shaded, see suitMaterial: ribs this
  // fine cut into the mesh would follow its grid and look ragged)
  const ribbed = (f, a, A, t0, n, pitch, amp) => (p) => { const d = f(p), t = dot([p[0] - a[0], p[1] - a[1], p[2] - a[2]], A) - t0, w = n * pitch / 2;
    if (Math.abs(t) > w + pitch) return d; return d - amp * (1 - sst(w - pitch * 0.4, w + pitch * 0.6, Math.abs(t))); };
  const ribs = [];
  const { BI } = J;
  // the brief and the waist, up inside the hard shell
  const trunkW = (p, o) => { const e = sst(1.06, 1.16, p[1]); o.push([BI.pelvis, 1 - e], [BI.torso, e]); };
  P(loft([[0.8, 0.07, 0.07, 0.07, 0], [0.84, 0.13, 0.11, 0.11, 0], [0.9, 0.178, 0.143, 0.143, 0], [0.96, 0.195, 0.155, 0.155, 0], [1.02, 0.197, 0.156, 0.156, 0],
    [1.08, 0.184, 0.147, 0.147, 0], [1.14, 0.194, 0.151, 0.151, 0], [1.2, 0.206, 0.154, 0.154, 0], [1.27, 0.208, 0.154, 0.154, 0]]), 0, [-0.25, 0.75, -0.2, 0.25, 1.3, 0.2], trunkW);
  P(ellipsoid([0, 0.865, 0.01], [0, 1, 0], [1, 0, 0], [0, 0, 1], 0.06, 0.075, 0.1), 0.04, bx([0, 0.865, 0], 0.13), trunkW); // the seat
  // a limb: two cones through a ribbed joint; weights fade through the joint's half-angle bone, and at the root
  // (legs only) share with the pelvis
  const limb = (n, s, root, ang, l1, l2, r0, r1, r2, r3, nr, pitch, amp, k, hip) => {
    const A = [s * Math.sin(ang), -Math.cos(ang), 0], j = add(root, A, l1), e = add(j, A, l2 - 0.012);
    ribs.push({ root, A, l1, l2, w: nr * pitch / 2, pitch });
    const wf = (p, o) => { const t = dot([p[0] - root[0], p[1] - root[1], p[2] - root[2]], A), e1 = sst(l1 - 0.08, l1 - 0.004, t), e2 = sst(l1 + 0.004, l1 + 0.08, t), e3 = sst(l1 + l2 - 0.05, l1 + l2 - 0.01, t);
      const hp = hip ? 0.45 * (1 - sst(-0.05, 0.12, t)) : 0, r = 1 - hp;
      o.push([BI.pelvis, hp], [BI[n + 'top'], (1 - e1) * r], [BI[n + 'half'], (e1 - e2) * r], [BI[n + 'mid'], e2 * (1 - e3) * r], [BI[n + 'end'], e2 * e3 * r]); };
    P(ribbed(roundCone(root, j, r0, r1), root, A, l1, nr, pitch, amp), k, [Math.min(root[0], j[0]) - 0.14, j[1] - 0.14, -0.14, Math.max(root[0], j[0]) + 0.14, root[1] + 0.14, 0.14], wf);
    P(ribbed(roundCone(j, e, r2, r3), root, A, l1, nr, pitch, amp), 0.03, [Math.min(j[0], e[0]) - 0.12, e[1] - 0.12, -0.12, Math.max(j[0], e[0]) + 0.12, j[1] + 0.12, 0.12], wf);
  };
  for (const S of ['L', 'R']) {
    const s = S === 'L' ? -1 : 1;
    limb('A' + S, s, J.arm[S], SUIT_ARM, 0.29, 0.26, 0.074, 0.067, 0.066, 0.05, 3, 0.03, 0.005, 0.03, false);
    limb('L' + S, s, J.leg[S], SUIT_LEG, 0.42, 0.4, 0.095, 0.083, 0.082, 0.07, 4, 0.032, 0.006, 0.05, true);
  }
  const { V, I, N } = meshField(prims, 0.014, [-0.66, 0.0, -0.21, 0.66, 1.66, 0.21]), { si, sw } = weighWith(prims, V, 0.012);
  // per vertex: where it is along the nearest limb's joint (in pitches) and how much rib it carries
  const rib = new Float32Array(V.length / 3 * 2);
  for (let v = 0; v < V.length / 3; v++) { const p = [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]]; let best = null, bd = 1e9;
    for (const R of ribs) { const d = [p[0] - R.root[0], p[1] - R.root[1], p[2] - R.root[2]], t = dot(d, R.A); if (t < -0.06 || t > R.l1 + R.l2) continue;
      const rr = Math.hypot(d[0] - R.A[0] * t, d[1] - R.A[1] * t, d[2] - R.A[2] * t); if (rr < bd) { bd = rr; best = [R, t]; } }
    if (best && bd < 0.13) { const [R, t] = best, u = t - R.l1; rib[v * 2] = u / R.pitch; rib[v * 2 + 1] = 1 - sst(R.w - R.pitch * 0.3, R.w + R.pitch * 0.3, Math.abs(u)); } }
  const uv = new Float32Array(V.length / 3 * 2);
  for (let v = 0; v < V.length / 3; v++) { uv[v * 2] = (V[v * 3] + V[v * 3 + 2]) * 1.6; uv[v * 2 + 1] = V[v * 3 + 1] * 1.6; } // (for the weave's bump)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aRib', new THREE.BufferAttribute(rib, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(I); g.computeBoundingSphere();
  return (suitGeo = g);
}

// the suit's fabric: the woven bump, and over each elbow and knee the bellows' ribs, shaded from where each pixel is
// along the joint (aRib: position in pitches, and how much rib), so they stay crisp at any distance
function suitMaterial(fabric) {
  const m = fabric.clone();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRib; varying vec2 vRib;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRib = aRib;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRib;')
      .replace('normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );', `
float rp = vRib.x * 6.2832, dH = -sin(rp) * 6.2832 * vRib.y * 0.22; // the ribs' slope
vec2 dRib = vec2(dFdx(vRib.x), dFdy(vRib.x)) * dH;
normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd() + dRib, faceDirection );`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.2 * vRib.y * smoothstep(0.55, 1.0, cos(vRib.x * 6.2832 + 3.1416));'); // the folds a little darker
  };
  m.customProgramCacheKey = () => 'viyat-suit';
  return m;
}

// The suit is built from many small pieces; drawn one by one (and again for the shadow) they cost a draw call
// each. Every joint group's own pieces never move relative to it, so they are merged per material into one mesh
// per joint: the same look and animation for a fraction of the draw calls.
function mergeStatic(root, keep) {
  const groups = []; root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const by = new Map();
    for (const c of g.children) {
      if (!c.isMesh || c.children.length || keep.has(c)) continue;
      const k = c.material.uuid + (c.castShadow ? 's' : 'n');
      if (!by.has(k)) by.set(k, []); by.get(k).push(c);
    }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix(); let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        if (!geo.attributes.normal) geo.computeVertexNormals();
        return geo.applyMatrix4(m.matrix);
      });
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      const m = new THREE.Mesh(merged, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
      for (const c of list) { g.remove(c); c.geometry.dispose(); }
      for (const geo of geos) geo.dispose();
      g.add(m);
    }
  }
  // small pieces (finger segments, rings, lamp pods) cast no shadow you could see: leave them out of the shadow pass
  root.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 0.06) o.castShadow = false; } });
}

// ---------- the pose channels ----------
const K = ['px', 'py', 'prx', 'pry', 'prz', 'trx', 'try', 'trz', 'hrx', 'hry'];
for (const l of ['L', 'R']) K.push(l + 'tx', l + 'tz', l + 'mx', l + 'ex', l + 'to');
for (const l of ['AL', 'AR']) K.push(l + 'tx', l + 'tz', l + 'ty', l + 'mx', l + 'ex', l + 'ey', l + 'ez', l + 'cu');
function apply(a, P) {
  a.pelvis.position.x = P.px; a.pelvis.position.y = P.py; a.pelvis.rotation.set(P.prx, P.pry, P.prz);
  a.torso.rotation.set(P.trx, P.try, P.trz); a.head.rotation.set(P.hrx, P.hry, 0);
  for (const [l, L] of [['L', a.legL], ['R', a.legR]]) { L.top.rotation.set(P[l + 'tx'], 0, P[l + 'tz']); L.mid.rotation.x = P[l + 'mx']; L.half.rotation.x = P[l + 'mx'] / 2; L.end.rotation.x = P[l + 'ex']; L.toe.rotation.x = P[l + 'to']; }
  for (const [l, A] of [['AL', a.armL], ['AR', a.armR]]) {
    A.top.rotation.set(P[l + 'tx'], P[l + 'ty'], P[l + 'tz']); A.mid.rotation.x = P[l + 'mx']; A.half.rotation.x = P[l + 'mx'] / 2; A.end.rotation.set(P[l + 'ex'], P[l + 'ey'], P[l + 'ez']);
    const c = P[l + 'cu'], s = A.side; // fingers curl towards the palm (-s x), the thumb closes over them
    for (let i = 0; i < 4; i++) { const k = c * (1 + i * 0.08); A.fingers[i][0].rotation.z = -s * k; A.fingers[i][1].rotation.z = -s * k * 1.25; }
    A.thumb[0].rotation.y = -s * c * 0.4; A.thumb[1].rotation.z = -s * c * 0.6;
  }
}
const lerpP = (out, A, B, k) => { for (const n of K) out[n] = A[n] + (B[n] - A[n]) * k; return out; };
const ss = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;

// two-bone IK for a leg: the ankle target in the root frame -> the thigh, knee and foot angles; footPitch is the sole's pitch (toes up +)
const _o = new THREE.Object3D(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const TH = 0.42, SH = 0.4;
function legIK(P, l, side, tx, ty, tz, footPitch, toe) {
  _v.set(tx, ty, tz).applyMatrix4(_m); // into the pelvis frame
  const dx = _v.x - side * 0.1, dy = _v.y + 0.06, dz = _v.z;
  const D = clamp(Math.hypot(dx, dy, dz), 0.3, TH + SH - 0.002);
  const gam = Math.asin(clamp(dx / D, -0.6, 0.6));
  const knee = Math.acos(clamp((TH * TH + SH * SH - D * D) / (2 * TH * SH), -1, 1));
  const beta = Math.acos(clamp((TH * TH + D * D - SH * SH) / (2 * TH * D), -1, 1));
  const phi = Math.atan2(-dz, -dy);
  P[l + 'tx'] = phi + beta; P[l + 'tz'] = gam; P[l + 'mx'] = -(Math.PI - knee);
  P[l + 'ex'] = footPitch - (P[l + 'tx'] + P[l + 'mx']) - P.prx; P[l + 'to'] = toe;
}
// where the ankle is for a foot whose flat-foot ankle point is (zf, lift) and whose sole is pitched by al: it rolls on the heel or the ball
const HEEL = 0.09, BALL = 0.11, ANK = 0.1;
function ankleAt(zf, lift, al, out) { // zf: forward distance (+ forward)
  if (al >= 0) { out[0] = zf - HEEL + HEEL * Math.cos(al) - ANK * Math.sin(al); out[1] = lift + HEEL * Math.sin(al) + ANK * Math.cos(al); }
  else { out[0] = zf + BALL - BALL * Math.cos(al) - ANK * Math.sin(al); out[1] = lift - BALL * Math.sin(al) + ANK * Math.cos(al); }
  return out;
}
const _ank = [0, 0], _ft = [0, 0, 0, 0];

// one leg's foot over the stride: p in 0..1 (0 = heel strike), d the stance share, S the stance length, h the lift
function foot(p, d, S, h, roll, run, out) {
  let z, y = 0, al, toe;
  if (p < d) { // stance: the foot is planted, the hip passes over it
    const u = p / d; z = S / 2 - S * u;
    al = roll * (0.28 * (1 - ss(u, 0, 0.22)) * (1 - run) - 0.55 * ss(u, 0.62, 1.0) * (1 - 0.4 * run)); // heel strike, flat, heel off
    toe = Math.max(0, -al);
  } else { // swing: up, forward, reach
    const u = (p - d) / (1 - d), e = u * u * (3 - 2 * u);
    z = -S / 2 + S * e; y = h * Math.sin(Math.PI * Math.pow(u, 0.75));
    al = roll * (-0.55 * (1 - ss(u, 0, 0.35)) * (1 - 0.4 * run) + (0.28 * (1 - run) + 0.08) * ss(u, 0.55, 1.0) - 0.3 * run * Math.sin(Math.PI * u));
    toe = Math.max(0, -al) * (1 - ss(u, 0, 0.4));
  }
  out[0] = z; out[1] = y; out[2] = al; out[3] = toe; return out;
}

// ---------- the gait (ground and air) ----------
export function poseAstronaut(a, o) {
  const G = a.gait, P = a.P, dt = Math.min(0.05, o.dt || 0.016), t = o.t || 0, g = o.g ?? 1;
  const v = Math.max(0, o.speed || 0), lowK = clamp((0.55 - g) / 0.35, 0, 1);
  G.speed += (v - G.speed) * (1 - Math.exp(-dt * 10)); const sp = G.speed;
  const run = ss(sp, 2.5, 4.6), mov = ss(sp, 0.05, 0.7), idle = 1 - mov;
  // the turn: lean into it (as much as the grip allows)
  const yaw = a.root.rotation.y; const dyaw = G.yawPrev === null ? 0 : Math.atan2(Math.sin(yaw - G.yawPrev), Math.cos(yaw - G.yawPrev)); G.yawPrev = yaw;
  // a gentle lean into a turn, only when really running: the body turns to follow the camera, so a quick drag of
  // the view must not throw it sideways (the turn rate is capped and the lean slow to build)
  const wr = clamp(dyaw / dt, -2.5, 2.5), runK = ss(sp, 2.6, 5.0);
  const rollT = o.onGround ? clamp(Math.atan(sp * wr / (9.81 * Math.max(g, 0.35))) * 0.35 * runK, -0.1, 0.1) : G.roll * 0.98;
  G.roll += (rollT - G.roll) * (1 - Math.exp(-dt * 2.5));
  // air time and landing
  if (!o.onGround) { if (G.airT === 0) { G.lead = -G.lead; G.vy0 = Math.max(0.5, o.vy || 0); G.bound = lowK > 0.4 && sp > 1.5 ? 1 : 0; } G.airT += dt; }
  else { if (G.airT > 0.22) G.landT = Math.min(1, G.landT + (G.bound ? 0.55 : 0.4) + Math.max(0, -G.lastVy) * 0.08); G.airT = 0; }
  G.lastVy = o.vy || 0; G.landT = Math.max(0, G.landT - dt * (G.bound ? 3 : 3.5));
  const airTarget = G.airT > 0.12 ? 1 : 0; G.airK += (airTarget - G.airK) * (1 - Math.exp(-dt * (airTarget ? 9 : 16)));

  // stride: the cycle length grows with speed and in low gravity; the phase runs at speed / length, so the feet stay put
  const L = (1.0 + 0.42 * Math.min(sp, 6)) * (1 + 0.75 * lowK), d = 0.62 - 0.27 * run - 0.08 * lowK;
  if (o.onGround) G.phase += dt * sp / L;
  const p = G.phase % 1, S = d * L * mov, h = (0.07 + 0.11 * run) * (1 + 0.8 * lowK) * mov, w2 = Math.PI * 2;
  const Pg = P.g;
  // pelvis: bob (two per cycle), sway towards the stance foot, yaw with the stride, a drop on the swing side
  const bobW = -Math.cos(w2 * 2 * p), bobR = Math.cos(w2 * 2 * (p - d / 2));
  const breathe = Math.sin(t * 1.55), shift = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
  Pg.py = 0.955 - 0.012 * mov - 0.05 * run + mov * (0.018 * bobW * (1 - run) + 0.035 * bobR * run) * (1 + 0.8 * lowK) - 0.16 * G.landT + idle * breathe * 0.003;
  Pg.px = -mov * 0.028 * (1 - run) * Math.sin(w2 * (p - d / 4)) + idle * shift * 0.03;
  Pg.pry = -mov * (0.1 + 0.06 * run) * Math.sin(w2 * (p + 0.25));
  Pg.prz = mov * 0.05 * (1 - 0.5 * run) * Math.sin(w2 * (p - d / 4)) - idle * shift * 0.05;
  Pg.prx = -0.04 * run;
  // torso: counter-rotation, forward lean with speed, breathing; the head keeps the gaze level
  Pg.trx = -(0.04 * mov + 0.16 * run + 0.06 * lowK * mov) - 0.22 * G.landT + idle * breathe * 0.012;
  Pg.try = -Pg.pry * (1.9 + 0.5 * run); Pg.trz = -Pg.prz * 0.8;
  Pg.hrx = -(Pg.trx + Pg.prx) * 0.75; Pg.hry = -(Pg.try + Pg.pry) * 0.8 + idle * 0.22 * Math.sin(t * 0.21) * Math.sin(t * 0.13 + 2);
  // legs: planted feet by IK. On uneven ground (a slope, a kerb, a stair) each foot finds the ground under it: the
  // pelvis sinks to let the lower foot reach, and the soles tilt with the slope along the way you face
  const F = G.feet || (G.feet = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]);
  const gk = o.ground && o.onGround && !(o.sit > 0) ? 1 - G.airK : 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const gAt = (lx, lz) => { const v = o.ground(lx * cy + lz * sy, -lx * sy + lz * cy); return Number.isFinite(v) ? clamp(v, -0.4, 0.4) : 0; };
  let pitchT = 0;
  if (gk > 0) pitchT = clamp(Math.atan2(gAt(0, -0.3) - gAt(0, 0.3), 0.6), -0.45, 0.45);
  G.pitch = (G.pitch || 0) + (pitchT * gk - (G.pitch || 0)) * (1 - Math.exp(-dt * 10));
  // on a stair (o.feet: the height of the tread under a point) each foot stands flat on its own tread: the sole
  // is not pitched to the slope, and a swinging foot clears the nosing ahead before it gets there
  const fAt = o.feet && gk > 0 ? (lx, lz) => { const v = o.feet(lx * cy + lz * sy, -lx * sy + lz * cy); return Number.isFinite(v) ? clamp(v, -0.4, 0.4) : 0; } : gAt;
  G.stair = (G.stair || 0) + ((o.feet && gk > 0 ? 1 : 0) - (G.stair || 0)) * (1 - Math.exp(-dt * 8));
  let low = 0;
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, f = F[i];
    const [z, y, al, toe] = foot((p + i * 0.5) % 1, d, S, h, mov, run, _ft);
    const zi = side < 0 ? -0.025 : 0.035, xi = side * (0.115 + 0.02 * Math.max(0, side * -shift)); // idle stance: one foot a little forward
    f[0] = z * mov + zi * idle + 0.03 * run; f[1] = side * (0.11 - 0.035 * run) * mov + xi * idle; f[2] = y; f[3] = al; f[4] = toe;
    // (on a stair the foot stands on the higher of the treads under its heel and its ball, so the toes never sink
    // into a riser; in the swing it also looks a little ahead, to lift over the nosing in front)
    const gT = gk > 0 ? (o.feet ? Math.max(fAt(f[1], 0.07 - f[0]), fAt(f[1], -0.13 - f[0]), y > 0.02 ? fAt(f[1], -0.3 - f[0]) : -1) : gAt(f[1], -f[0])) * gk : 0;
    f[5] += (gT - f[5]) * (1 - Math.exp(-dt * (y > 0.02 ? 12 : 22)));
    low = Math.min(low, f[5]);
  }
  Pg.py += low * 0.9 - 0.02 * Math.abs(G.pitch); // a little extra crouch on a steep slope
  Pg.trx -= G.pitch * 0.25; // lean into an uphill, back on a downhill
  _o.position.set(Pg.px, Pg.py, 0); _o.rotation.set(Pg.prx, Pg.pry, Pg.prz); _o.updateMatrix(); _m.copy(_o.matrix).invert();
  for (let i = 0; i < 2; i++) {
    const l = i ? 'R' : 'L', side = i ? 1 : -1, f = F[i];
    const stance = 1 - ss(f[2], 0.01, 0.06), al = f[3] + G.pitch * stance * (1 - G.stair);
    ankleAt(f[0], f[2], al, _ank);
    legIK(Pg, l, side, f[1], _ank[1] + f[5], -_ank[0], al, f[4]);
  }
  // arms: swing against the legs, the elbows bend more as you run, the wrists trail the swing, the fingers curl loosely
  for (let i = 0; i < 2; i++) {
    const l = i ? 'AR' : 'AL', side = i ? 1 : -1, off = i ? 0 : 0.5;
    const ph = w2 * ((p + off) % 1 - 0.06), sw = Math.cos(ph), swv = -Math.sin(ph);
    const A = mov * (0.32 + 0.45 * run) * (1 - 0.3 * lowK);
    Pg[l + 'tx'] = A * sw + 0.06 * run - 0.04 * idle * shift * side + 0.2 * G.landT;
    Pg[l + 'tz'] = side * (0.16 + 0.05 * run + 0.02 * idle * breathe + 0.15 * lowK * mov);
    Pg[l + 'ty'] = side * -0.1 * run;
    Pg[l + 'mx'] = 0.22 + 0.05 * idle + run * (1.25 + 0.25 * sw) + (1 - run) * mov * (0.18 + 0.18 * sw);
    Pg[l + 'ex'] = -0.12 * swv * mov + 0.1 * run; Pg[l + 'ey'] = side * (0.15 + 0.25 * run) + side * 0.1 * sw * mov; Pg[l + 'ez'] = side * -0.05;
    Pg[l + 'cu'] = 0.32 + 0.38 * run + 0.06 * Math.sin(t * 0.7 + side);
  }

  // the air: a jump (tuck going up, reach for the ground coming down) or a low-gravity bound (one leg leads)
  const Pa = P.air; Object.assign(Pa, Pg);
  if (G.airK > 0.001) {
    const k = clamp(1 - (o.vy || 0) / G.vy0, 0, 2) / 2; // 0 at take-off, 0.5 at the top, 1 at landing height
    if (G.bound) {
      const lead = G.lead > 0 ? 'L' : 'R', trail = G.lead > 0 ? 'R' : 'L', reach = ss(k, 0.55, 1);
      Pa.py = 0.93; Pa.prx = -0.05; Pa.pry = 0.12 * G.lead; Pa.trx = -0.16 + 0.06 * reach; Pa.try = -0.15 * G.lead; Pa.trz = 0; Pa.prz = 0;
      Pa[lead + 'tx'] = 0.55 + 0.15 * reach; Pa[lead + 'mx'] = -0.75 + 0.45 * reach; Pa[lead + 'ex'] = 0.1;
      Pa[trail + 'tx'] = -0.3 + 0.35 * reach; Pa[trail + 'mx'] = -1.0 + 0.4 * reach; Pa[trail + 'ex'] = 0.35;
      Pa.Ltz = -0.05; Pa.Rtz = 0.05; Pa.Lto = Pa.Rto = 0;
      const aL = G.lead > 0 ? -1 : 1;
      Pa.ALtx = 0.35 * aL + 0.15; Pa.ARtx = -0.35 * aL + 0.15; Pa.ALtz = -0.45; Pa.ARtz = 0.45; Pa.ALmx = Pa.ARmx = 0.7;
      Pa.ALcu = Pa.ARcu = 0.35;
    } else {
      const up = 1 - ss(k, 0.35, 0.9);
      Pa.py = 0.96 + 0.03 * up; Pa.prx = 0; Pa.prz = 0; Pa.pry *= 0.3; Pa.trx = -0.12 * up + 0.05 * (1 - up); Pa.try *= 0.3;
      Pa.Ltx = 0.15 + 0.55 * up; Pa.Rtx = 0.05 + 0.35 * up; Pa.Lmx = -0.25 - 0.9 * up; Pa.Rmx = -0.2 - 0.7 * up; Pa.Ltz = -0.06; Pa.Rtz = 0.06;
      Pa.Lex = 0.1 - 0.25 * up; Pa.Rex = 0.05 - 0.2 * up; Pa.Lto = Pa.Rto = 0;
      Pa.ALtx = 0.55 * up + 0.15; Pa.ARtx = 0.45 * up + 0.1; Pa.ALtz = -0.25 - 0.45 * (1 - up); Pa.ARtz = 0.25 + 0.45 * (1 - up);
      Pa.ALmx = Pa.ARmx = 0.45 + 0.3 * up; Pa.ALcu = Pa.ARcu = 0.5 * up + 0.2;
    }
    Pa.hrx = -(Pa.trx + Pa.prx) * 0.7; Pa.hry = 0;
  }
  const out = lerpP(P.cur, Pg, Pa, G.airK);
  if (o.sit > 0) { sitPose(P.sit, t); lerpP(out, out, P.sit, ss(o.sit, 0, 1)); }
  // gestures over whatever the body is doing: a wave, the arm held out with the scanner, arms out under the jetpack
  if (o.act && o.actK > 0.001) { P.act = P.act || {}; Object.assign(P.act, out); actPose(P.act, o.act, t, o.jet || 0); lerpP(out, out, P.act, ss(o.actK, 0, 1)); }
  apply(a, out); G.init = true;
  a.root.rotation.z = G.roll * (1 - (o.sit || 0)); // the turning lean, round the feet
  G.bob = Pg.py - 0.955;
  jetFx(a, o, dt);
}

// the jetpack's exhaust beyond the flames themselves (those are fx plumes under the pack, faded by surface.js):
// hot puffs trailing from the nozzles, a burst on ignition, and near the ground a pool of light and dust blown outward.
// Made on first use and added beside the suit (to its parent), so the particles stay where they were blown.
const _jw = new THREE.Vector3(), _jd = new THREE.Vector3(), JET_NOZ = [new THREE.Vector3(-0.11, 1.0, 0.2), new THREE.Vector3(0.11, 1.0, 0.2)];
function jetFx(a, o, dt) {
  const jet = o.jet || 0, par = a.root.parent; let J = a.jetFx;
  if (!par || (!J && jet < 0.01)) return;
  if (!J) J = a.jetFx = {
    gas: puffs(48, { additive: true, color: 0xa8c4ff, color2: 0xff6a20, opacity: 0.32, grow: 3, drag: 3.5 }),
    dust: puffs(64, { color: 0xa89a86, opacity: 0.6, grow: 4.5, drag: 1.8, gravity: 0.4 }),
    bl: blast(1.4, { color: new THREE.Color(1.0, 0.72, 0.48), dust: new THREE.Color(0.55, 0.5, 0.43) }), was: 0, acc: 0, dacc: 0, gy: 0,
  };
  if (J.gas.points.parent !== par) par.add(J.gas.points, J.dust.points, J.bl.group);
  const R = a.root; R.updateMatrix();
  // how far down is the ground (the walker passes a ground probe relative to the root), and how lit is the scene (from its lights, every 30 frames)
  const g0 = o.ground ? o.ground(0, 0) : NaN, agl = Number.isFinite(g0) ? Math.max(0, -g0) : 99;
  if (Number.isFinite(g0)) J.gy = R.position.y + g0;
  const light = (J.lt = (J.lt ?? 0) > 0 && (J.ltN = ((J.ltN || 0) + 1) % 30) ? J.lt : lightLevel(par));
  J.dust.uniforms.uLight.value = light; J.bl.uniforms.uLight.value = light;
  if (o.dustCol && !J.dc) { J.dc = 1; J.dust.uniforms.uC1.value.copy(o.dustCol); J.dust.uniforms.uC2.value.copy(o.dustCol).multiplyScalar(0.8); J.bl.uniforms.uDustC.value.copy(o.dustCol); } // the world's ground colour
  const dk = o.dustK ?? 1;
  const noz = (R.userData.jetNoz ||= R.children.filter((c) => c.userData.isPlume).map((c) => c.position).slice(0, 2));
  const nz = noz.length ? noz : JET_NOZ;
  const ignite = jet > 0.08 && J.was <= 0.08; J.was = jet;
  // hot gas: a steady stream while firing, a puff on ignition
  J.acc += dt * 40 * jet; let nGas = Math.floor(J.acc); J.acc -= nGas; if (ignite) nGas += 14;
  for (let i = 0; i < nGas; i++) {
    _jw.copy(nz[i % nz.length]).applyMatrix4(R.matrix); const burst = ignite && i >= nGas - 14, sp = burst ? 1.2 + Math.random() * 2 : 3 + Math.random() * 2.5;
    _jd.set((Math.random() - 0.5) * (burst ? 2.2 : 0.5), -1, (Math.random() - 0.5) * (burst ? 2.2 : 0.5)).normalize().multiplyScalar(sp);
    J.gas.emit(_jw.x, _jw.y - 0.12, _jw.z, _jd.x, _jd.y, _jd.z, burst ? 0.4 : 0.2 + Math.random() * 0.18, burst ? 0.1 : 0.04 + Math.random() * 0.03);
  }
  // near the ground: dust thrown outward from under you, and the flame's light on the ground
  const near = clamp(1 - agl / 2.6, 0, 1);
  J.dacc += dt * 55 * jet * near * dk; let nD = Math.floor(J.dacc); J.dacc -= nD; if (ignite && near > 0) nD += 10;
  for (let i = 0; i < nD; i++) { const an = Math.random() * 6.283, r0 = 0.15 + Math.random() * 0.3, sp = 1.6 + Math.random() * 2.4;
    J.dust.emit(R.position.x + Math.cos(an) * r0, J.gy + 0.06, R.position.z + Math.sin(an) * r0, Math.cos(an) * sp, 0.2 + Math.random() * 0.7, Math.sin(an) * sp, 0.9 + Math.random() * 0.6, 0.16 + Math.random() * 0.14); }
  J.bl.group.position.set(R.position.x, J.gy + 0.1, R.position.z); // a little up, so short grass does not hide it
  J.bl.set(jet * near * near * 0.7, jet * near * 0.6 * dk);
  J.gas.update(dt); J.dust.update(dt, () => J.gy);
}

function actPose(S, kind, t, jet) {
  if (kind === 'wave') { // the right hand up and waving from the elbow, the head turned a little toward it
    S.ARtx = 2.55; S.ARtz = 0.5; S.ARty = -0.2; S.ARmx = 0.55 + 0.4 * Math.sin(t * 8.5); S.ARex = 0; S.ARey = 0.3; S.ARcu = 0.1; S.hry = (S.hry || 0) + 0.15;
  } else if (kind === 'cheer') { // both arms up over the head, fists pumping
    const pump = Math.sin(t * 9);
    S.ARtx = S.ALtx = 2.75; S.ARtz = 0.32; S.ALtz = -0.32; S.ARty = S.ALty = 0; S.ARmx = S.ALmx = 0.3 + 0.25 * pump; S.ARcu = S.ALcu = 0.95; S.hrx = (S.hrx || 0) - 0.12;
  } else if (kind === 'point') { // the right arm straight out ahead, a little up, the head following it
    S.ARtx = 1.65; S.ARtz = 0.06; S.ARty = 0; S.ARmx = 0.06; S.ARex = 0; S.ARey = 0; S.ARcu = 0.7; S.hrx = (S.hrx || 0) - 0.06;
  } else if (kind === 'thumbs') { // a thumbs up: the forearm raised in front, the fist closed
    S.ARtx = 0.75; S.ARtz = 0.3; S.ARty = -0.25; S.ARmx = 1.65; S.ARex = 0; S.ARey = 0; S.ARcu = 1; S.hry = (S.hry || 0) + 0.1;
  } else if (kind === 'bow') { // a bow from the waist, arms at the sides
    const k = Math.min(1, Math.sin(Math.min(Math.PI, t % 2.4 / 2.4 * Math.PI)) * 1.6);
    S.trx = (S.trx || 0) + 0.55 * k; S.hrx = (S.hrx || 0) + 0.25 * k; S.ARtx = S.ALtx = -0.05; S.ARtz = 0.08; S.ALtz = -0.08; S.ARmx = S.ALmx = 0.15;
  } else if (kind === 'scan') { // the scanner held out in front at eye height
    S.ARtx = 1.45; S.ARtz = 0.12; S.ARty = 0; S.ARmx = 0.2; S.ARex = 0; S.ARey = 0; S.ARcu = 0.85; S.hrx = (S.hrx || 0) + 0.05;
  } else if (kind === 'jet') { // arms a little out and back for balance, legs together and slightly bent
    S.ALtx = -0.15; S.ARtx = -0.15; S.ALtz = -0.5 - 0.05 * Math.sin(t * 3); S.ARtz = 0.5 + 0.05 * Math.sin(t * 3); S.ALmx = S.ARmx = 0.35; S.ALcu = S.ARcu = 0.4;
    S.Ltx = S.Rtx = 0.12 + 0.1 * jet; S.Lmx = S.Rmx = -0.3; S.Ltz = -0.03; S.Rtz = 0.03;
  }
}

// sitting on a bench or a chair (the root at the seat's top, facing the way the seat faces): thighs level, knees bent, hands on the knees
function sitPose(S, t) {
  const b = Math.sin(t * 1.4);
  S.px = 0; S.py = 0.11; S.prx = 0; S.pry = 0; S.prz = 0;
  S.trx = -0.07 + b * 0.012; S.try = 0; S.trz = 0; S.hrx = 0.0 + 0.03 * Math.sin(t * 0.17); S.hry = 0.3 * Math.sin(t * 0.11) * Math.sin(t * 0.07 + 1);
  S.Ltx = S.Rtx = 1.52; S.Ltz = -0.1; S.Rtz = 0.1; S.Lmx = S.Rmx = -1.5; S.Lex = S.Rex = -0.02; S.Lto = S.Rto = 0;
  S.ALtx = S.ARtx = 0.62 + b * 0.01; S.ALtz = 0.16; S.ARtz = -0.16; S.ALty = S.ARty = 0; S.ALmx = S.ARmx = 0.42;
  S.ALex = S.ARex = -0.45; S.ALey = -0.5; S.ARey = 0.5; S.ALez = S.ARez = 0; S.ALcu = S.ARcu = 0.55;
}

// seated in the rover: a reclined driving position, feet in the footwell, both hands on the steering wheel.
// grips: [left, right] the wheel's grip points in the root frame (the rover's seat frame); the arms reach them by IK,
// so the hands stay on the rim as it turns. Without grips the hands rest forward as before.
const _ik = { m: new THREE.Matrix4(), o: new THREE.Object3D(), d: new THREE.Vector3(), e: new THREE.Vector3(), el: new THREE.Vector3(), pole: new THREE.Vector3(),
  q1: new THREE.Quaternion(), q2: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), t: new THREE.Vector3(), eu: new THREE.Euler() };
const ARM1 = 0.29, ARM2 = 0.36; // shoulder to elbow; elbow to the middle of the palm
function armIK(P, l, side, T) { // T: the grip point in the torso frame
  const I = _ik; I.d.set(T.x - side * 0.285, T.y - 0.47, T.z);
  const D = clamp(I.d.length(), 0.2, ARM1 + ARM2 - 0.004); I.d.normalize();
  const mx = Math.PI - Math.acos(clamp((ARM1 * ARM1 + ARM2 * ARM2 - D * D) / (2 * ARM1 * ARM2), -1, 1));
  I.e.set(0, -ARM1 - ARM2 * Math.cos(mx), -ARM2 * Math.sin(mx)).normalize();
  I.q1.setFromUnitVectors(I.e, I.d);
  // twist about the reach so the elbow hangs outward and down
  I.el.set(0, -1, 0).applyQuaternion(I.q1); I.pole.set(side * 0.75, -1, 0.25);
  I.a.copy(I.el).addScaledVector(I.d, -I.el.dot(I.d)); I.b.copy(I.pole).addScaledVector(I.d, -I.pole.dot(I.d));
  const ang = Math.atan2(I.d.dot(I.c.crossVectors(I.a, I.b)), I.a.dot(I.b));
  I.q2.setFromAxisAngle(I.d, ang).multiply(I.q1);
  I.eu.setFromQuaternion(I.q2, 'XYZ');
  P[l + 'tx'] = I.eu.x; P[l + 'ty'] = I.eu.y; P[l + 'tz'] = I.eu.z; P[l + 'mx'] = mx;
}
export function seatAstronaut(a, steer, dt, grips) {
  const P = a.P, S = P.sit; sitPose(S, 0);
  S.py = 0.12; S.trx = 0.06; S.hrx = -0.02; S.hry = -steer * 0.5;
  // legs: thighs a little up from level, shins reaching forward-down to the pedals, soles flat
  S.Ltx = S.Rtx = 1.35; S.Lmx = S.Rmx = -0.3; S.Lex = S.Rex = -1.05 + 0.15; S.Ltz = -0.05; S.Rtz = 0.05; S.Lto = S.Rto = 0;
  S.ALtx = S.ARtx = 0.85; S.ALtz = -0.12 + steer * 0.4; S.ARtz = 0.12 + steer * 0.4; S.ALmx = S.ARmx = 0.7;
  S.ALex = S.ARex = -0.1; S.ALey = -0.3; S.ARey = 0.3; S.ALez = S.ARez = 0; S.ALcu = S.ARcu = 0.85;
  if (grips === 'lap') { S.ALtx = S.ARtx = 0.32; S.ALtz = -0.2; S.ARtz = 0.2; S.ALmx = S.ARmx = 1.2; S.ALcu = S.ARcu = 0.45; } // a passenger: hands resting on the thighs
  const k = a.gait.init ? 1 - Math.exp(-dt * 8) : 1;
  lerpP(P.cur, a.gait.init ? P.cur : S, S, k); a.gait.init = true;
  if (grips && grips !== 'lap') { // the hands on the rim: solved every frame from the current torso, so they never lag the wheel
    const I = _ik, C = P.cur; I.o.position.set(C.px, C.py + 0.12, 0); I.o.rotation.set(C.trx, C.try, C.trz); I.o.updateMatrix(); I.m.copy(I.o.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const l = i ? 'AR' : 'AL', side = i ? 1 : -1;
      armIK(C, l, side, I.t.copy(grips[i]).applyMatrix4(I.m));
      C[l + 'ex'] = 0.25; C[l + 'ey'] = side * 0.9; C[l + 'ez'] = side * 0.25; C[l + 'cu'] = 1.05; // the wrist turned so the palm wraps the rim
    }
  }
  // (the root's orientation is the rover's, set by the caller: zeroing its z here flipped the driver when the heading passed 90°)
  apply(a, P.cur); a.gait.airK = 0; a.gait.yawPrev = null;
}
