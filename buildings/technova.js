// The buildings of technova, the engineering world: a landing pad with its service tower and blast deflector,
// the Workshop (an engineering hangar you can walk into: project bays, a gantry crane, a mezzanine and catwalks),
// the habitat, tank farm, solar field and antenna mast round the pad, the Launch Tower 325 m west (a rocket on its
// table over a flame trench, a climbable deck, a lattice service tower), and the Foundry, a launch complex 2.9 km out.
import * as THREE from 'three';
import { subscribe, picture, cover, wrap, lead } from '../content.js';
import { HANGAR, MAST, FOUNDRY, T_FY, LAUNCH, T_LY } from '../fields.js';
import { MAT } from '../parts.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const rnd = (() => { let s = 777; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// ---------- materials of this world (made once) ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// a sign: centred text, optionally on a plate; the letters glow a little at night
function textMat(text, { w = 1024, h = 128, size = 80, color = '#efe9dc', bg = null, spacing = 6, glow = null, rule = null } = {}) {
  const t = canvasTex(w, h, (x) => {
    x.clearRect(0, 0, w, h); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    if (rule) { x.fillStyle = rule; x.fillRect(0, 6, w, 5); x.fillRect(0, h - 11, w, 5); }
    x.fillStyle = color; x.font = `600 ${size}px "JetBrains Mono", monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
    try { x.letterSpacing = `${spacing}px`; } catch (e) { /* older canvas */ }
    x.fillText(text, w / 2, h / 2 + 2);
  });
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.55, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: !!bg });
  if (glow) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = t; m.userData.glow = glow; }
  return m;
}
// the bay displays: one atlas, a 512 x 288 cell per bay. Each bay reads a piece of engineering live (content.js):
// a picture, its name and a few lines, turning every forty seconds; bays show different items of the same feed
const CW = 512, CH = 288;
function screenAtlas(n) {
  const cell = (x, i, it, im) => {
    const ox = (i % 2) * CW, oy = Math.floor(i / 2) * CH;
    const g = x.createLinearGradient(0, oy, 0, oy + CH); g.addColorStop(0, '#0d2134'); g.addColorStop(1, '#06111c'); x.fillStyle = g; x.fillRect(ox, oy, CW, CH);
    x.fillStyle = '#173d60'; x.fillRect(ox, oy, CW, 36); x.fillStyle = '#d0874a'; x.fillRect(ox, oy + 36, CW, 3);
    x.textBaseline = 'middle'; x.font = '600 20px "JetBrains Mono", monospace'; x.fillStyle = '#d8ecff'; x.textAlign = 'left';
    x.fillText(`BAY ${String(i + 1).padStart(2, '0')}`, ox + 16, oy + 18);
    x.textAlign = 'right'; x.fillStyle = '#86aed0'; x.fillText('K. LADDHA WORKS', ox + CW - 16, oy + 18);
    if (im) { cover(x, im, ox + 16, oy + 54, 200, 176); x.strokeStyle = 'rgba(140,190,240,0.5)'; x.lineWidth = 2; x.strokeRect(ox + 16, oy + 54, 200, 176); }
    else { x.strokeStyle = 'rgba(140,190,240,0.4)'; x.setLineDash([7, 5]); x.lineWidth = 2; x.strokeRect(ox + 16, oy + 54, 200, 176); x.setLineDash([]); }
    x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#ffd7a6'; x.font = '600 21px "JetBrains Mono", monospace';
    const lines = wrap(x, it ? it.title.toUpperCase() : 'STANDING BY', ox + 232, oy + 76, 262, 25, 2);
    x.fillStyle = '#bcd6ee'; x.font = '15px "JetBrains Mono", monospace';
    wrap(x, it ? lead(it.text, 300) : '', ox + 232, oy + 82 + lines * 25, 262, 19, 7 - lines);
    x.fillStyle = '#86aed0'; x.font = '13px "JetBrains Mono", monospace';
    x.fillText(it && it.src !== 'offline' ? 'SOURCE · WIKIPEDIA' : 'OFFLINE · NAME ONLY', ox + 16, oy + 262);
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; for (let k = 0; k < CH; k += 3) { x.beginPath(); x.moveTo(ox, oy + k); x.lineTo(ox + CW, oy + k); x.stroke(); }
  };
  const t = canvasTex(1024, 1024, (x) => { for (let i = 0; i < n; i++) cell(x, i, null, null); });
  const x = t.image.getContext('2d');
  subscribe('eng', (f) => {
    for (let i = 0; i < n; i++) {
      const it = f.items.length ? f.items[(f.i + i) % f.items.length] : null; cell(x, i, it, null);
      if (it && it.img) picture(it.img, (im) => { if (f.items[(f.i + i) % f.items.length] === it) { cell(x, i, it, im); t.needsUpdate = true; } });
    }
    t.needsUpdate = true;
  });
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1, roughness: 0.3 });
  m.userData.glow = [0.95, 1.25]; return m;
}
function screenGeo(w, h, i) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, col = i % 2, row = Math.floor(i / 2);
  for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, (col + u) * 0.5, 1 - (row * CH + (1 - v) * CH) / 1024); }
  return g;
}

let XM = null;
function mats(M) {
  if (XM) return XM;
  const S = (o, worldUV, glow) => { const m = new THREE.MeshStandardMaterial(o); if (worldUV) m.userData.worldUV = worldUV; if (glow) m.userData.glow = glow; return m; };
  const rot = (t) => { const c = t.clone(); c.center.set(0.5, 0.5); c.rotation = Math.PI / 2; c.needsUpdate = true; return c; };
  const roofT = rot(M.clad.map);
  const hazard = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#d8b13a'; x.fillRect(0, 0, w, h); x.fillStyle = '#1c1c1c';
    for (let i = -3; i < 3; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + 32, 0); x.lineTo(i * 64 + 32 + 128, h); x.lineTo(i * 64 + 128, h); x.fill(); }
  });
  const peg = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#c7c2b4'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a3a36'; for (let j = 8; j < h; j += 16) for (let i = 8; i < w; i += 16) { x.beginPath(); x.arc(i, j, 2.6, 0, 7); x.fill(); } });
  const grate = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#2a2d30'; x.fillRect(0, 0, w, h); x.fillStyle = '#b4b8bc'; for (let i = 0; i < w; i += 8) x.fillRect(i, 0, 3, h); for (let j = 0; j < h; j += 32) x.fillRect(0, j, w, 3); });
  const mark = (c) => S({ color: c, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  XM = {
    wall: S({ color: 0x59616a, map: M.clad.map, bumpMap: M.clad.map, bumpScale: 1.5, roughness: 0.45, metalness: 0.55 }, 3), // charcoal ribbed cladding
    roof: S({ color: 0xa7aeb4, map: roofT, bumpMap: roofT, bumpScale: 1.5, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }, 3),
    copper: S({ color: 0xb8703f, roughness: 0.36, metalness: 1 }),
    orange: S({ color: 0xc2521c, roughness: 0.55, metalness: 0.3 }), // launch-tower red-orange
    hazard: S({ map: hazard, roughness: 0.6 }, 1.2),
    peg: S({ map: peg, roughness: 0.8 }, 1.2),
    grate: S({ color: 0x8a9096, map: grate, bumpMap: grate, bumpScale: 2, roughness: 0.5, metalness: 0.7 }, 1.0), // bar grating
    concrete2: (() => { const m = M.concrete.clone(); m.side = THREE.DoubleSide; return m; })(),
    lining: (() => { const m = M.white.clone(); m.side = THREE.DoubleSide; return m; })(), // inside the habitat
    glazing: S({ color: 0x8fa6b4, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), // windows you can see out of
    markW: mark(0xe6e3da), markY: mark(0xd8b13a),
    edge: S({ color: 0x2a1c0a, emissive: 0xffb347, emissiveIntensity: 1, roughness: 0.4 }, 0, [1.2, 6]),
    blue: S({ color: 0x0a1424, emissive: 0x58b0ff, emissiveIntensity: 1, roughness: 0.4 }, 0, [1.0, 5]),
    sky: S({ color: 0xbcc8d2, emissive: 0xe2ecff, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide }, 0, [0.55, 1.9]),
    strip: S({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1, roughness: 0.3 }, 0, [1.6, 2.6]), // LED light strips
    flood: S({ color: 0x222222, emissive: 0xfff3dc, emissiveIntensity: 1, roughness: 0.3 }, 0, [0.6, 7]),
    dish: S({ color: 0xebe9e3, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide }),
    rubber: MAT.black,
    screens: screenAtlas(6),
    workSign: textMat('THE WORKSHOP', { w: 1024, h: 128, size: 78, bg: '#22272c', color: '#f1ebdf', spacing: 10, rule: '#b8703f', glow: [0.25, 1.4] }),
    foundrySign: textMat('THE FOUNDRY', { w: 1024, h: 128, size: 82, bg: '#22272c', color: '#f1ebdf', spacing: 12, rule: '#b8703f', glow: [0.3, 1.6] }),
    padText: textMat('TECHNOVA  ·  PAD 1', { w: 1024, h: 128, size: 72, color: '#ece9e0', spacing: 6 }),
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.4), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
  return XM;
}

// ---------- helpers on a kit building B (local frame) ----------
// a square-section member between two points
function beam(B, mat, a, b, w, d = w) {
  const dir = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  B.addM(new THREE.BoxGeometry(w, len, d), mat, new THREE.Matrix4().compose(V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, V3(1, 1, 1)));
}
// a round member (pipes, rods, cables)
function rod(B, mat, a, b, r, seg = 8) {
  const dir = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  B.addM(new THREE.CylinderGeometry(r, r, len, seg, 1, true), mat, new THREE.Matrix4().compose(V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, V3(1, 1, 1)));
}
// a pipe run through points, with an elbow ball at each bend
function pipe(B, mat, pts, r, seg = 10) {
  for (let i = 0; i < pts.length - 1; i++) rod(B, mat, pts[i], pts[i + 1], r, seg);
  for (let i = 1; i < pts.length - 1; i++) B.add(new THREE.SphereGeometry(r * 1.08, seg, 6), mat, ...pts[i]);
}
// a square lattice tower, w0 wide at the base tapering to w1, X-braced on every face
function lattice(B, mat, cx, cz, y0, h, w0, w1, step, leg, brace) {
  const n = Math.max(1, Math.round(h / step));
  const C = (y) => { const w = (w0 + (w1 - w0) * (y - y0) / h) / 2; return [[-w, -w], [w, -w], [w, w], [-w, w]].map(([x, z]) => [cx + x, y, cz + z]); };
  const bot = C(y0), top = C(y0 + h);
  for (let k = 0; k < 4; k++) beam(B, mat, bot[k], top[k], leg);
  for (let i = 0; i <= n; i++) {
    const c = C(y0 + h * i / n); for (let k = 0; k < 4; k++) beam(B, mat, c[k], c[(k + 1) % 4], brace);
    if (i < n) { const c2 = C(y0 + h * (i + 1) / n); for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; beam(B, mat, c[k], c2[k2], brace * 0.7); beam(B, mat, c[k2], c2[k], brace * 0.7); } }
  }
}
// the stairs of this world are steel (kit staircases): grating treads, channel stringers, painted tube rails
const steel = (M, X, o = {}) => ({ style: 'steel', mat: M.steel, tread: X.grate, rail: M.paint, trim: M.steel, ...o });
// a steel guard rail along a polyline [[x, z], ...] at floor height y (the kit's balustrade, with its collision)
function rails(B, S, pts, y) { for (let i = 0; i < pts.length - 1; i++) B.rail(S, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], y); }
// a long straight rise as two equal flights in line with a half landing between them
const inLineLen = (y0, y1, land = 1.3) => { const n = Math.max(2, Math.round((y1 - y0) / 0.18)); return n * 0.29 + land; };
// (x, z): where it arrives (the top nosing, in the building's frame); ry: the direction it climbs. Returns the foot.
function inLine(B, S, { x, z, ry = 0, y0, y1, w, land = 1.3, sides = ['rail', 'rail'] }) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.18)), n1 = Math.ceil(n / 2), r = (y1 - y0) / n, ym = y0 + n1 * r;
  const total = inLineLen(y0, y1, land), dx = Math.sin(ry), dz = Math.cos(ry), fx = x - dx * total, fz = z - dz * total;
  const a = B.staircase({ ...S, plan: 'straight', x: fx, z: fz, ry, y0, y1: ym, w, riseT: r, sides, topLanding: land });
  B.staircase({ ...S, plan: 'straight', x: fx + dx * (a.L + land), z: fz + dz * (a.L + land), ry, y0: ym, y1, w, riseT: r, sides });
  return [fx, fz];
}
// an I-section column (depth along x)
function ibeam(B, mat, x, z, y0, h, D = 0.7, F = 0.45) {
  B.box(D, h, 0.05, mat, x, y0, z);
  for (const sx of [-1, 1]) B.box(0.06, h, F, mat, x + sx * (D / 2 - 0.03), y0, z);
}
// a blinking beacon (left as its own mesh so it can blink)
function beacon(ctx, B, x, y, z, phase, r = 0.3) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), MAT.beacon); m.position.set(x, y, z); B.plain(m); ctx.lamps.push({ m, kind: 'beacon', phase });
}
// a coarse circle for the rover and the lander, anywhere in the building's frame
function circle(ctx, B, lx, lz, r, top, walk = false) { const [x, z] = B.toWorld(lx, lz); ctx.colliders.push({ x, z, r, top: B.y + top, walk }); }
// a matrix: placed at (x, y, z), turned ry about y then rx about x
const xf = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(1, 1, 1));
const at = (m, x, y, z, ry = 0, rx = 0, rz = 0) => m.clone().multiply(xf(x, y, z, ry, rx, rz));

// =====================================================================================================
// THE LANDING PAD (at the origin) and its service tower, blast deflector, paths and cable trays
// =====================================================================================================
function landingPad(ctx, kit, X) {
  const { M } = kit; const B = kit.building(0, 0, 0, 0);
  const TOP = 0.3, R = 19;
  // an octagon of concrete plates on a chamfered skirt
  B.add(new THREE.CylinderGeometry(R, R, 0.4, 8), M.concrete, 0, TOP - 0.2, 0, Math.PI / 8);
  B.add(new THREE.LatheGeometry([new THREE.Vector2(R + 1.6, -0.05), new THREE.Vector2(R, TOP - 0.02), new THREE.Vector2(R - 0.01, TOP - 0.02)], 8), M.concrete, 0, 0, 0, Math.PI / 8);
  const s = 2 * R * Math.cos(Math.PI / 8); B.floor(0, 0, s, s, 0, TOP); B.floor(0, 0, s, s, Math.PI / 4, TOP);
  // the touchdown zone: a steel blast plate, a painted ring and cross-hairs, blue inset lights
  B.cyl(7.6, 7.6, 0.03, M.darkAlu, 0, TOP, 0, 48);
  const ring = (r0, r1, mat, y = TOP + 0.035) => B.add(new THREE.RingGeometry(r0, r1, 72), mat, 0, y, 0, 0, -Math.PI / 2);
  ring(10.2, 10.9, X.markY); ring(7.6, 7.9, X.markW, TOP + 0.04); ring(17.6, 17.85, X.markW);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B.box(0.35, 0.01, 4.2, X.markW, Math.sin(a) * 13.2, TOP + 0.03, Math.cos(a) * 13.2, a); }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.box(0.3, 0.01, 2.4, X.markY, Math.sin(a) * 4.2, TOP + 0.04, Math.cos(a) * 4.2, a); }
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; B.cyl(0.16, 0.16, 0.05, X.blue, Math.sin(a) * 10.55, TOP + 0.02, Math.cos(a) * 10.55, 8); }
  { const m = B.plain(new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.2), X.padText)); m.position.set(0, TOP + 0.05, 14.6); m.rotation.x = -Math.PI / 2; }
  // edge lights on the rim, amber, glowing at night
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2, rel = ((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8, r = (R - 0.45) * Math.cos(Math.PI / 8) / Math.cos(rel);
    B.cyl(0.2, 0.16, 0.18, M.darkAlu, Math.sin(a) * r, TOP, Math.cos(a) * r, 8); B.cyl(0.15, 0.12, 0.12, X.edge, Math.sin(a) * r, TOP + 0.18, Math.cos(a) * r, 8);
  }
  // a curved concrete blast deflector to the west, concave toward the pad (two-sided: the lathe loop faces both ways)
  const prof = [[24.4, -0.2], [25.6, 0.9], [26.6, 2.2], [27.3, 3.6], [27.7, 5.0], [27.8, 6.3], [28.5, 6.3], [28.9, 4.2], [29.6, -0.2], [24.4, -0.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const p0 = -Math.PI * 2 / 3, pl = Math.PI / 3;
  B.add(new THREE.LatheGeometry(prof, 28, p0, pl), X.concrete2);
  const cap = new THREE.ExtrudeGeometry(new THREE.Shape(prof.slice(0, -1)), { depth: 0.05, bevelEnabled: false });
  for (const ph of [p0, p0 + pl]) B.add(cap, X.concrete2, 0, 0, 0, ph - Math.PI / 2);
  for (let k = 0; k <= 6; k++) { const ph = p0 + pl * k / 6; B.box(0.5, 6.0, 1.2, M.steel, Math.sin(ph) * 29.0, 0, Math.cos(ph) * 29.0, ph); } // buttresses
  for (let k = 0; k < 12; k++) { const ph = p0 + pl * (k + 0.5) / 12, x = Math.sin(ph), z = Math.cos(ph); B.solid(x * 27.2, z * 27.2, 2.6, 4.2, ph + Math.PI / 2, 6.3); }
  for (const ph of [p0 + 0.2, p0 + pl / 2, p0 + pl - 0.2]) circle(ctx, B, Math.sin(ph) * 27, Math.cos(ph) * 27, 3, 6.3);

  // the service tower east of the pad: a lattice with a swing arm over the pad and floodlights
  const ta = Math.PI * 0.42, tx = Math.sin(ta) * 26, tz = Math.cos(ta) * 26, rot = ta + Math.PI; // the arm points at the pad
  B.box(5.2, 0.8, 5.2, M.concrete, tx, -0.3, tz);
  lattice(B, M.steel, tx, tz, 0.5, 22, 3.6, 3.0, 2.75, 0.24, 0.1);
  for (const y of [8, 15]) B.slab(4.4, 4.4, 0.15, X.grate, tx, y, tz); // platforms
  B.slab(4.4, 4.4, 0.15, M.darkAlu, tx, 22.5, tz);
  B.box(2.0, 3.0, 2.0, M.white, tx, 22.5, tz); B.box(2.4, 0.2, 2.4, X.copper, tx, 25.5, tz);
  rod(B, M.alu, [tx, 25.7, tz], [tx, 30, tz], 0.06); beacon(ctx, B, tx, 30.2, tz, 0.4);
  { // the swing arm: a box truss from the tower toward the pad centre at 12 m
    const ux = -Math.sin(ta), uz = -Math.cos(ta), L0 = 1.8, L1 = 11;
    for (const [dy, dz] of [[0, -0.5], [0, 0.5], [1.4, -0.5], [1.4, 0.5]]) { const ox = -uz * dz, oz = ux * dz; beam(B, X.copper, [tx + ux * L0 + ox, 12 + dy, tz + uz * L0 + oz], [tx + ux * L1 + ox, 12 + dy, tz + uz * L1 + oz], 0.14); }
    for (let k = 0; k <= 9; k++) { const t = L0 + (L1 - L0) * k / 9; for (const dz of [-0.5, 0.5]) { const ox = -uz * dz, oz = ux * dz; beam(B, X.copper, [tx + ux * t + ox, 12, tz + uz * t + oz], [tx + ux * t + ox, 13.4, tz + uz * t + oz], 0.08); } }
    pipe(B, M.alu, [[tx + ux * L0, 12.7, tz + uz * L0], [tx + ux * L1, 12.7, tz + uz * L1], [tx + ux * L1, 9, tz + uz * L1]], 0.12);
    // floodlight heads on the top platform, facing the pad
    for (const d of [-1, 1]) { const ox = -uz * d * 1.2, oz = ux * d * 1.2; B.add(new THREE.BoxGeometry(1.1, 0.7, 0.25), M.darkAlu, tx + ux * 1.9 + ox, 24.2, tz + uz * 1.9 + oz, rot, 0.5); B.add(new THREE.PlaneGeometry(0.95, 0.55), X.flood, tx + ux * 2.04 + ox, 24.13, tz + uz * 2.04 + oz, rot, 0.5); }
  }
  B.solid(tx, tz, 4.2, 4.2, 0); circle(ctx, B, tx, tz, 3.2, 31);
  // an umbilical trench from the tower to the pad edge
  { const ux = -Math.sin(ta), uz = -Math.cos(ta), a = Math.atan2(-uz, ux), mx = tx + ux * 4.4, mz = tz + uz * 4.4; B.box(5.0, 0.12, 1.2, X.hazard, mx, 0, mz, a); B.box(5.2, 0.14, 0.15, M.steel, mx - uz * 0.6, 0, mz + ux * 0.6, a); B.box(5.2, 0.14, 0.15, M.steel, mx + uz * 0.6, 0, mz - ux * 0.6, a); }

  // paths: concrete strips to the Workshop apron and to the habitat, with amber marker posts
  const path = (x0, z0, x1, z1, w = 5) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    B.box(len, 0.12, w, M.concrete, (x0 + x1) / 2, -0.06, (z0 + z1) / 2, a);
    for (let d = 4; d < len - 2; d += 9) for (const sd of [-1, 1]) { const px = x0 + ux * d - uz * sd * (w / 2 + 0.4), pz = z0 + uz * d + ux * sd * (w / 2 + 0.4); B.cyl(0.08, 0.08, 0.7, M.darkAlu, px, 0, pz, 6); B.cyl(0.09, 0.09, 0.12, X.edge, px, 0.7, pz, 6); }
  };
  const ax = HANGAR[0] + (HD + 9) * Math.sin(HRY), az = HANGAR[1] + (HD + 9) * Math.cos(HRY), d0 = Math.hypot(ax, az);
  path(ax / d0 * 19.5, az / d0 * 19.5, ax, az, 6);
  const hb = [-56, -71], dh = Math.hypot(...hb); path(hb[0] / dh * 19.5, hb[1] / dh * 19.5, hb[0] * 0.9, hb[1] * 0.9, 4);
  // cable trays: from the solar field and along the path to the Workshop, on short posts
  const tray = (pts, y = 0.7) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      B.box(len, 0.06, 0.6, M.darkAlu, (x0 + x1) / 2, y, (z0 + z1) / 2, a);
      for (const sd of [-0.28, 0.28]) B.box(len, 0.14, 0.04, M.darkAlu, (x0 + x1) / 2 - uz * sd, y, (z0 + z1) / 2 + ux * sd, a);
      for (const sd of [-0.12, 0, 0.12]) rod(B, sd ? MAT.black : X.copper, [x0 - uz * sd, y + 0.1, z0 + ux * sd], [x1 - uz * sd, y + 0.1, z1 + ux * sd], 0.045, 5);
      for (let d = 0; d < len; d += 3) { const px = x0 + ux * d, pz = z0 + uz * d; B.box(0.08, y, 0.08, M.steel, px, 0, pz); B.box(0.8, 0.06, 0.08, M.steel, px, y - 0.06, pz, a + Math.PI / 2); }
    }
  };
  tray([[tx + 2.6, tz + 1.5], [33, 22], [33, 39]]);
  { const ux = ax / d0, uz = az / d0, ox = -uz * 4.4, oz = ux * 4.4; tray([[ux * 20 + ox, uz * 20 + oz], [ax - ux * 12 + ox, az - uz * 12 + oz]]); }
  tray([[hb[0] / dh * 20 - 3, hb[1] / dh * 20 + 2.2], [hb[0] * 0.72 - 3, hb[1] * 0.72 + 2.2]]);
  B.done();
}

// =====================================================================================================
// THE WORKSHOP: an engineering hangar, doors toward the pad. Local frame: doors at +z, 56 x 48 m, vault to 22 m
// =====================================================================================================
const HRY = Math.atan2(-HANGAR[0], -HANGAR[1]); // its front (+z) faces the pad
const HW = 28, HD = 24, EAVE = 14, CROWN = 22, RR = (HW * HW + (CROWN - EAVE) ** 2) / (2 * (CROWN - EAVE)), YC = CROWN - RR, A0 = Math.asin(HW / RR);
const FL = 0.15, MZ = FL + 5; // the hangar floor and the mezzanine

function workshop(ctx, kit, X) {
  const { M } = kit; const B = kit.building(HANGAR[0], HANGAR[1], HRY, 0);
  const T = 0.3;
  // ---- floor, apron and plinth ----
  B.slab(2 * HW - 0.2, 2 * HD - 0.2, 0.4, M.deck, 0, FL, 0);
  B.slab(66, 20, 0.4, M.concrete, 0, 0.1, HD + 10.1);
  for (const x of [-18, 18]) B.box(0.18, 0.012, 20, X.markY, x, 0.1, HD + 10.1);
  B.box(36, 0.02, 0.6, X.hazard, 0, FL, HD - 0.1);
  for (const sx of [-1, 1]) B.box(0.5, 1.2, 2 * HD + 0.5, M.concrete, sx * (HW + 0.05), 0, 0);
  B.box(2 * HW + 0.6, 1.2, 0.5, M.concrete, 0, 0, -HD - 0.05);
  for (const sx of [-1, 1]) B.box(10.4, 1.2, 0.5, M.concrete, sx * 23.1, 0, HD + 0.05);

  // ---- walls: ribbed charcoal cladding, clerestory windows between the frames ----
  const wins = [4, 12, 20, 28, 36, 44].map((u) => ({ u, w: 5.6, h: 2.4, y0: 10.4, type: 'flat' }));
  for (const sx of [-1, 1]) {
    B.wall(sx * HW, -HD, sx * HW, HD, EAVE, T, X.wall, 0, wins);
    for (const o of wins) { B.box(0.05, 2.4, 5.6, M.cool, sx * (HW - 0.05), 10.4, -HD + o.u); B.box(0.12, 2.4, 0.12, M.darkAlu, sx * (HW - 0.02), 10.4, -HD + o.u); B.box(0.12, 0.12, 5.6, M.darkAlu, sx * (HW - 0.02), 11.55, -HD + o.u); }
    B.box(0.06, 10.2, 2 * HD - 1, M.clad, sx * (HW - 0.2), FL, 0); // interior lining up to the windows
    B.box(0.5, 0.35, 2 * HD + 1.4, X.copper, sx * (HW + 0.25), EAVE - 0.1, 0); // gutter
    for (const z of [-16, -8, 0, 8, 16]) B.box(0.45, EAVE - 1.2, 0.7, M.white, sx * (HW + 0.3), 1.2, z); // pilasters at the frames
  }
  // the gable ends: an arch-topped wall, the front with the great door, both with a glazed band
  const roofY = (x) => YC + Math.sqrt(RR * RR - x * x);
  const gable = (z, door) => {
    const s = new THREE.Shape(); s.moveTo(-HW, 0); s.lineTo(HW, 0); s.lineTo(HW, EAVE);
    for (let i = 1; i <= 32; i++) { const a = A0 - 2 * A0 * i / 32; s.lineTo(RR * Math.sin(a), YC + RR * Math.cos(a)); }
    s.lineTo(-HW, 0);
    const rect = (x0, y0, x1, y1) => new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x0, y1), new THREE.Vector2(x1, y1), new THREE.Vector2(x1, y0)]);
    if (door) s.holes.push(rect(-18, 0.02, 18, 12.6));
    s.holes.push(rect(-15, 15.8, 15, 19.2));
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -T / 2);
    B.add(g, X.wall, 0, 0, z);
    const zi = z - Math.sign(z) * 0.08;
    B.box(30, 3.4, 0.04, M.cool, 0, 15.8, zi);
    for (let k = 0; k <= 12; k++) B.box(0.14, 3.4, 0.18, M.darkAlu, -15 + k * 2.5, 15.8, z);
    B.box(30, 0.14, 0.18, M.darkAlu, 0, 17.5, z);
    // copper trim along the arch
    for (let i = 0; i < 32; i++) { const a0 = A0 - 2 * A0 * i / 32, a1 = A0 - 2 * A0 * (i + 1) / 32, r = RR + 0.2;
      beam(B, X.copper, [r * Math.sin(a0), YC + r * Math.cos(a0), z + Math.sign(z) * 0.12], [r * Math.sin(a1), YC + r * Math.cos(a1), z + Math.sign(z) * 0.12], 0.4, 0.3); }
  };
  gable(HD, true); gable(-HD, false);
  B.solid(-23, HD, 10, T, 0, EAVE); B.solid(23, HD, 10, T, 0, EAVE); B.solid(0, -HD, 2 * HW, T, 0, EAVE);
  for (const sx of [-1, 1]) B.box(10, 12.4, 0.06, M.clad, sx * 23, FL, HD - 0.2); // lining beside the door
  B.box(1.2, 2.4, 0.08, M.darkAlu, 9, FL, -HD - 0.18); B.box(1.6, 0.12, 0.6, M.darkAlu, 9, 2.6, -HD - 0.4); // a personnel door at the back

  // ---- the roof: a segmental vault with two roof-light strips and a ridge vent ----
  const SKY = 0.3, SW = 0.035;
  const patch = (t0, t1, r, mat, seg) => { const g = new THREE.CylinderGeometry(r, r, 2 * HD + 1.4, seg, 1, true, t0, t1 - t0); g.rotateX(-Math.PI / 2); B.add(g, mat, 0, YC, 0); };
  patch(-A0 - 0.006, -SKY - SW, RR, X.roof, 10); patch(-SKY + SW, SKY - SW, RR, X.roof, 22); patch(SKY + SW, A0 + 0.006, RR, X.roof, 10);
  patch(-SKY - SW, -SKY + SW, RR - 0.05, X.sky, 3); patch(SKY - SW, SKY + SW, RR - 0.05, X.sky, 3);
  for (const t of [-SKY - SW, -SKY + SW, SKY - SW, SKY + SW]) B.box(0.25, 0.25, 2 * HD + 1.4, M.darkAlu, RR * Math.sin(t), YC + RR * Math.cos(t) - 0.05, 0, 0); // glazing bars
  B.box(1.6, 0.5, 2 * HD - 4, M.darkAlu, 0, CROWN - 0.05, 0); B.box(2.0, 0.08, 2 * HD - 4, M.darkAlu, 0, CROWN + 0.45, 0);
  for (const z of [-18, -6, 6, 18]) { B.cyl(0.65, 0.65, 1.1, M.alu, 9.5, roofY(9.5) - 0.1, z, 14); B.dome(0.68, M.alu, 9.5, roofY(9.5) + 1.0, z, { finial: null, seg: 14, squash: 0.6 }); }
  // exhaust flues up the left wall
  for (const z of [-10, 4]) { pipe(B, M.alu, [[-HW - 0.9, 2, z], [-HW - 0.9, EAVE + 6.5, z]], 0.45, 12); B.cyl(0.8, 0.8, 0.15, M.darkAlu, -HW - 0.9, EAVE + 6.6, z, 12); for (const y of [4, 9, 13.5]) B.box(1.0, 0.15, 0.2, M.steel, -HW - 0.45, y, z); }
  for (let k = 0; k < 5; k++) B.box(0.25, 2.2, 3.2, M.darkAlu, -HW - 0.15, 2.0, -20 + k * 8.0 + 4); // louvres

  // ---- the steel frame inside: I-section columns, arched rafters, purlins ----
  const frames = [-HD + 0.4, -16, -8, 0, 8, 16, HD - 0.4];
  for (const z of frames) {
    for (const sx of [-1, 1]) { ibeam(B, M.steel, sx * (HW - 0.65), z, FL, EAVE - FL, 0.7, 0.45); beam(B, M.steel, [sx * (HW - 0.65), EAVE - 2.4, z], [sx * (HW - 4.5), roofY(HW - 4.5) - 0.6, z], 0.22, 0.3); }
    const n = 16, r = RR - 0.5; for (let i = 0; i < n; i++) { const a0 = -A0 + 2 * A0 * i / n, a1 = -A0 + 2 * A0 * (i + 1) / n;
      beam(B, M.steel, [r * Math.sin(a0), YC + r * Math.cos(a0), z], [r * Math.sin(a1), YC + r * Math.cos(a1), z], 0.7, 0.32); }
  }
  for (let k = 1; k < 12; k++) { const a = -A0 + 2 * A0 * k / 12; if (Math.abs(Math.abs(a) - SKY) < 0.06) continue; const r = RR - 0.95; B.box(0.18, 0.28, 2 * HD - 0.8, M.steel, r * Math.sin(a), YC + r * Math.cos(a) - 0.14, 0); }
  // LED strips hung from the purlins, three rows along the hall
  for (const x of [-13, 0, 13]) for (let k = 0; k < 6; k++) { const z = -20 + k * 8, y = 13.2; B.box(0.28, 0.12, 6.2, X.strip, x, y, z); B.box(0.36, 0.1, 6.3, M.darkAlu, x, y + 0.12, z); for (const dz of [-2.5, 2.5]) rod(B, M.steel, [x, y + 0.2, z + dz], [x, roofY(x) - 1.0, z + dz], 0.015, 4); }
  // three lamps for the hall (the only point lights of the world)
  for (const [lx, lz] of [[-12, -6], [12, -6], [0, 12]]) B.light(lx, 12.4, lz, 0xfff0dc, 650, 700, 55, 0);

  // ---- the great door: four sliding leaves parked beside the opening, on a track ----
  B.box(2 * HW + 2, 0.6, 0.5, M.steel, 0, 12.75, HD + 0.7);
  for (const sx of [-1, 1]) for (const [k, dz] of [[0, 0.32], [1, 0.82]]) {
    const cx = sx * (23.1 - k * 0.3), cz = HD + dz;
    B.box(9.6, 12.5, 0.22, M.clad, cx, FL + 0.05, cz);
    B.box(9.6, 0.7, 0.26, X.hazard, cx, FL + 0.05, cz);
    for (const ex of [-4.75, 4.75]) B.box(0.14, 12.5, 0.3, M.darkAlu, cx + ex, FL + 0.05, cz);
    B.box(9.6, 0.16, 0.3, M.darkAlu, cx, 6.4, cz);
    for (let w = 0; w < 4; w++) B.box(1.6, 0.8, 0.27, M.cool, cx - 3.3 + w * 2.2, 8.6, cz);
    if (k === 1) B.box(1.1, 2.3, 0.28, M.darkAlu, cx - sx * 2.5, FL + 0.7, cz);
  }
  // the portals: steel arch frames standing proud of both gables, and the sign
  for (const zz of [HD + 1.4, -HD - 0.7]) {
    const Rf = Math.hypot(HW + 1.1, EAVE - YC), Af = Math.asin((HW + 1.1) / Rf);
    for (const sx of [-1, 1]) B.box(1.1, EAVE, 1.0, M.white, sx * (HW + 1.1), 0, zz);
    for (let i = 0; i < 24; i++) { const a0 = -Af + 2 * Af * i / 24, a1 = -Af + 2 * Af * (i + 1) / 24; beam(B, M.white, [Rf * Math.sin(a0), YC + Rf * Math.cos(a0), zz], [Rf * Math.sin(a1), YC + Rf * Math.cos(a1), zz], 1.1, 1.0); }
    for (let i = 1; i < 24; i += 2) { const a = -Af + 2 * Af * i / 24; beam(B, M.steel, [(Rf - 0.4) * Math.sin(a), YC + (Rf - 0.4) * Math.cos(a), zz], [RR * Math.sin(a), YC + RR * Math.cos(a), zz - Math.sign(zz) * 1.1], 0.2); }
  }
  B.box(17.4, 2.1, 0.16, M.darkAlu, 0, 13.35, HD + 0.2);
  { const m = B.plain(new THREE.Mesh(new THREE.PlaneGeometry(16.8, 1.9), X.workSign)); m.position.set(0, 14.4, HD + 0.3); }
  for (const sx of [-1, 1]) { B.box(0.4, 0.3, 0.7, M.darkAlu, sx * 9.5, 15.35, HD + 0.5); B.box(0.5, 0.25, 0.12, X.flood, sx * 9.5, 15.1, HD + 0.86); } // sign lights

  // ---- inside: the mezzanine over a row of offices along the back, catwalks over racks on both sides ----
  const ZF = -15.4, ZB = -HD + 0.2; // mezzanine front edge, back wall inside
  const offD = -16 - ZB;
  B.box(2 * HW - 0.4, MZ - 0.3 - FL, offD, M.white, 0, FL, ZB + offD / 2);
  B.slab(2 * HW - 0.4, ZF - ZB, 0.3, X.grate, 0, MZ, (ZF + ZB) / 2);
  B.box(2 * HW - 0.4, 0.32, 0.06, X.copper, 0, MZ - 0.32, ZF - 0.02);
  B.solid(0, (ZF + ZB) / 2, 2 * HW - 0.4, ZF - ZB, 0, MZ - 0.45);
  // the mezzanine's columns on the 7 m grid of the office fronts, a beam along its edge
  for (let x = -21; x <= 21; x += 7) ibeam(B, M.steel, x, ZF - 0.3, FL, MZ - 0.6 - FL, 0.3, 0.3);
  B.box(2 * HW - 0.4, 0.3, 0.3, M.steel, 0, MZ - 0.6, ZF - 0.3);
  // office fronts: eight offices on the grid, mirrored about the axis, each door on the side toward the middle
  for (let k = 0; k < 8; k++) {
    const x0 = -HW + k * 7, cx = x0 + 3.5, sg = Math.sign(cx);
    B.box(4.2, 2.3, 0.06, M.cool, cx - sg * 0.9, FL + 1.0, -15.98);
    for (let m = 0; m <= 3; m++) B.box(0.08, 2.3, 0.1, M.darkAlu, cx - sg * (-1.2 + m * 1.4), FL + 1.0, -15.97);
    B.box(1.0, 2.2, 0.08, M.darkAlu, cx + sg * 2.3, FL, -15.97); B.box(0.6, 0.18, 0.04, X.strip, cx + sg * 2.3, FL + 2.35, -15.95);
    if (k) B.box(0.1, MZ - 0.3 - FL, 0.12, M.darkAlu, x0, FL, -15.96);
  }
  const RK = HW - 2.4, SXM = RK - 0.75, S = steel(M, X); // rack / catwalk inner edge, the mezzanine stairs' axis
  for (const sx of [-1, 1]) {
    const wk = HW - 0.15 - RK, cxk = sx * (RK + wk / 2), z0 = ZF, z1 = 14;
    B.slab(wk, z1 - z0, 0.25, X.grate, cxk, MZ, (z0 + z1) / 2);
    B.solid(cxk, (z0 + z1) / 2, wk, z1 - z0, 0, MZ - 0.45);
    // pallet racks under the catwalk
    for (let z = z0 + 0.2; z <= z1; z += 2.7) for (const x of [RK + 0.12, HW - 0.3]) B.box(0.1, MZ - 0.25 - FL, 0.1, M.darkAlu, sx * x, FL, z);
    for (const y of [1.5, 3.1, MZ - 0.45]) for (const x of [RK + 0.12, HW - 0.3]) B.box(0.08, 0.14, z1 - z0, M.paint, sx * x, y, (z0 + z1) / 2);
    for (let z = z0 + 1.5; z < z1 - 1; z += 2.7) for (const y of [FL, 1.64, 3.24]) {
      const r = rnd(); if (r < 0.15) continue;
      if (r < 0.55) B.box(wk - 0.6, 0.9 + rnd() * 0.4, 2.0, r < 0.35 ? M.wood : M.white, sx * (RK + wk / 2), y, z);
      else for (const dz of [-0.6, 0.6]) B.cyl(0.38, 0.38, 1.1, r < 0.8 ? M.red2 : M.steel, sx * (RK + wk / 2), y, z + dz, 12);
    }
    rails(B, S, [[sx * RK, ZF], [sx * RK, z1], [sx * (HW - 0.15), z1]], MZ);
    // a mirrored pair of steel stairs up to the mezzanine, one each side, against the racks: two flights in line with
    // a half landing, arriving at the mezzanine's front edge beside the catwalk
    inLine(B, S, { x: sx * SXM, z: ZF, ry: Math.PI, y0: FL, y1: MZ, w: 1.3 });
    B.box(0.12, 0.08, 9.4, X.strip, sx * (RK + 0.25), MZ - 0.33, ZF + 4.7); // a light strip under the catwalk's edge, over the stair
  }
  rails(B, S, [[-(SXM - 0.7), ZF - 0.05], [SXM - 0.7, ZF - 0.05]], MZ);
  // ---- the overhead gantry crane on runway beams along both walls ----
  const CY = 10.8, CZ = 2.5;
  for (const sx of [-1, 1]) {
    B.box(0.5, 0.9, 2 * HD - 1.2, M.steel, sx * (HW - 1.45), CY - 0.9, 0); B.box(0.12, 0.15, 2 * HD - 1.2, M.darkAlu, sx * (HW - 1.45), CY, 0);
    for (const z of frames) B.box(1.0, 0.5, 0.5, M.steel, sx * (HW - 1.25), CY - 1.4, z);
    B.box(1.0, 0.9, 3.8, M.darkAlu, sx * (HW - 1.45), CY + 0.15, CZ); // end trucks
  }
  for (const dz of [-0.75, 0.75]) { B.box(2 * HW - 3.2, 1.3, 0.6, M.paint, 0, CY + 0.25, CZ + dz); B.box(2 * HW - 3.6, 0.5, 0.62, X.hazard, 0, CY + 0.25, CZ + dz); }
  const TX = -5; B.box(2.4, 1.0, 2.4, M.darkAlu, TX, CY + 1.55, CZ); B.add(new THREE.CylinderGeometry(0.45, 0.45, 2.0, 16), M.steel, TX, CY + 2.05, CZ, 0, 0, Math.PI / 2);
  for (const dx of [-0.25, 0.25]) rod(B, M.steel, [TX + dx, CY + 1.5, CZ], [TX + dx, 6.3, CZ], 0.02, 4);
  B.box(0.7, 0.9, 0.45, M.paint, TX, 5.4, CZ); B.add(new THREE.TorusGeometry(0.28, 0.07, 6, 14, Math.PI * 1.4), M.steel, TX, 5.0, CZ, 0, 0, Math.PI * 0.8);
  // ---- the project bays ----
  const bays = [[-16.5, -10.5, 0], [-5.5, -10.5, 0], [5.5, -10.5, 0], [16.5, -10.5, 0], [-18.6, 6.5, Math.PI / 2], [18.6, 6.5, -Math.PI / 2]];
  bays.forEach(([bx, bz, br], i) => bay(B, M, X, bx, bz, br, i));
  // the rooms: the mezzanine and the two catwalks (upper storey, from MZ), then the hall below them. The hall's room
  // stops at the mezzanine's edge and the catwalks' rails, so the camera in the hall never goes in under the decks
  { const wk = HW - 0.15 - RK;
    B.zone(0, (ZF + ZB) / 2, 2 * HW - 0.6, ZF - ZB, EAVE - 0.8, 0, 'The Workshop · mezzanine', 4, MZ);
    for (const sx of [-1, 1]) B.zone(sx * (RK + wk / 2 - 1.5), (ZF + 14) / 2, wk + 3, 14 - ZF, EAVE - 0.8, 0, 'The Workshop · catwalk', 3.5, MZ);
    B.zone(0, (ZF + HD) / 2, 2 * RK, HD - ZF - 0.3, EAVE - 0.8, 0, 'The Workshop', 7);
    B.zone(0, (14 + HD) / 2, 2 * HW - 0.6, HD - 14 - 0.3, EAVE - 0.8, 0, 'The Workshop', 7); }
  // the mezzanine: drawing tables along the back wall and a bench at the rail, to stop and look over the hall
  for (let k = 0; k < 6; k++) { const x = -20 + k * 8;
    B.box(2.4, 0.06, 1.1, M.darkWood, x, MZ + 0.9, ZB + 1.2); for (const dx of [-1.1, 1.1]) B.box(0.06, 0.9, 1.0, M.steel, x + dx, MZ, ZB + 1.2);
    B.box(0.5, 0.45, 0.5, M.darkAlu, x, MZ, ZB + 2.3); B.solid(x, ZB + 1.2, 2.4, 1.1, 0, MZ + 1.0, MZ - 0.2); }
  for (const x of [-12, 12]) { B.box(3.0, 0.08, 0.5, M.wood, x, MZ + 0.42, ZF - 1.2); for (const dx of [-1.3, 1.3]) B.box(0.08, 0.42, 0.45, M.steel, x + dx, MZ, ZF - 1.2); }

  // ---- outside: a control tower on the right front corner, an external stair to it, pipes, plant ----
  const TWX = HW + 5.6, TWZ = 13;
  // a concrete stair core: the door from the external stair's landing at 5 m opens on a lobby along the south wall;
  // a steel dog-leg stair fills the east half of the shaft, four storeys of two flights, with a cable riser (a
  // concrete shaft with an access door on every landing) beside it in the west half, up to the glazed cab at 18.5 m
  const TF = 5.0, CAB = 18.5, TWS = 2.7; // the door level, the cab floor, the inner half-width of the shaft
  B.wall(TWX - 3, TWZ - 2.85, TWX + 3, TWZ - 2.85, 18, 0.3, M.concrete); B.wall(TWX - 3, TWZ + 2.85, TWX + 3, TWZ + 2.85, 18, 0.3, M.concrete);
  B.wall(TWX + 2.85, TWZ - TWS, TWX + 2.85, TWZ + TWS, 18, 0.3, M.concrete);
  B.wall(TWX - 2.85, TWZ - TWS, TWX - 2.85, TWZ + TWS, 18, 0.3, M.concrete, 0, [{ u: 10.9 - (TWZ - TWS), w: 1.1, h: 2.3, y0: TF, type: 'flat', door: true }]);
  B.solid(TWX - 2.85, 10.9, 0.3, 1.1, 0, 18, TF + 2.3); // the wall over the door
  for (const dz of [-0.6, 0.6]) B.box(0.4, 2.4, 0.1, M.darkAlu, TWX - 2.95, TF, 10.9 + dz); B.box(0.4, 0.12, 1.3, M.darkAlu, TWX - 2.95, TF + 2.3, 10.9);
  B.box(0.06, 2.3, 0.5, M.darkAlu, TWX - 3.2, TF, 10.35 - 0.3); // the door leaf, standing open against the wall
  B.floor(TWX - 2.85, 10.9, 0.7, 1.1, 0, TF, 0.3); // the threshold
  B.box(2 * TWS, 0.2, 2 * TWS, M.concrete, TWX, TF - 0.2, TWZ); B.floor(TWX, TWZ, 2 * TWS, 2 * TWS, 0, TF);
  const NS = 4, SH = (CAB - TF) / NS, FW = 1.2, FG = 0.3, FWW = 2 * FW + FG; // storeys, storey height, flight width, well gap
  const VL = TWS - (9 * 0.29 + FW), LZ0 = -TWS; // where each dog-leg starts (v); the landing strip from the south wall
  const SC = steel(M, X, { outer: 'wall', well: 'rail', topRail: false, gap: FG });
  let well = null;
  for (let k = 0; k < NS; k++) {
    const y = TF + k * SH;
    const d = B.staircase({ ...SC, plan: 'dogleg', x: TWX + TWS - FWW / 2, z: TWZ + VL, ry: 0, y0: y, y1: y + SH, w: FW, riseT: SH / 18 });
    if (k === NS - 1) well = d.well;
    if (k > 0) { B.slab(2 * TWS, VL - LZ0, 0.2, M.concrete, TWX, y, TWZ + (VL + LZ0) / 2); B.box(2 * TWS, 0.06, 0.02, X.markY, TWX, y, TWZ + VL - 0.02); }
    B.box(1.6, 0.06, 0.3, X.strip, TWX, (k === NS - 1 ? CAB - 0.5 : y + SH - 0.2) - 0.07, TWZ + (VL + LZ0) / 2); // a light under the landing above
    B.box(0.3, 0.06, 1.0, X.strip, TWX + TWS - FWW / 2, y + SH / 2 + 2.4, TWZ + TWS - 0.25); // and over the half landing
    B.box(0.9, 2.1, 0.06, M.darkAlu, TWX - TWS / 2, y, TWZ + VL - 0.03); B.box(0.5, 0.15, 0.03, X.markY, TWX - TWS / 2, y + 2.2, TWZ + VL - 0.04); // the riser door
    B.box(0.1, 1.6, 1.6, M.cool, TWX + TWS + 0.32, y + SH / 2 + 0.6, TWZ + VL + 1.4); // a window over the first flight
  }
  // the cable riser: a concrete shaft beside the stair, from the lobby to the cab floor
  B.box(TWS - 0.15, CAB - 0.5 - TF, TWS - VL, M.concrete, TWX - (TWS + 0.15) / 2, TF, TWZ + (VL + TWS) / 2);
  B.solid(TWX - (TWS + 0.15) / 2, TWZ + (VL + TWS) / 2, TWS - 0.15, TWS - VL, 0, CAB - 0.5);
  // the cab: a floor with the stairwell cut in it, a rail round the well, glass all round you can see out of
  B.deck(8.4, 8.4, 0.5, M.darkAlu, TWX, CAB, TWZ, 0, [{ cx: well.cx - TWX, cz: well.cz - TWZ, w: well.w, d: well.d }]);
  { const x0 = well.cx - well.w / 2 - 0.05, x1 = well.cx + well.w / 2 + 0.05, z0 = well.cz - well.d / 2 - 0.05, z1 = well.cz + well.d / 2 + 0.05;
    rails(B, SC, [[x1 - FW - 0.05, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], CAB); }
  for (const sx of [-1, 1]) { B.box(7.8, 3.4, 0.04, X.glazing, TWX, CAB, TWZ + sx * 3.9); B.box(0.04, 3.4, 7.8, X.glazing, TWX + sx * 3.9, CAB, TWZ);
    B.solid(TWX, TWZ + sx * 3.85, 8, 0.2, 0, 21.9, CAB - 0.2); B.solid(TWX + sx * 3.85, TWZ, 0.2, 8, 0, 21.9, CAB - 0.2); }
  for (const sx of [-1, 1]) B.box(7.8, 0.9, 0.06, M.darkAlu, TWX, CAB, TWZ + sx * 3.86); for (const sx of [-1, 1]) B.box(0.06, 0.9, 7.8, M.darkAlu, TWX + sx * 3.86, CAB, TWZ); // sills
  B.box(0.8, 0.9, 3.6, M.darkAlu, TWX - 3.3, CAB, TWZ); B.box(0.3, 0.05, 3.4, M.screen, TWX - 3.2, CAB + 0.92, TWZ); B.solid(TWX - 3.3, TWZ, 0.8, 3.6, 0, CAB + 1.0, CAB - 0.2); // consoles at the west and south windows
  B.box(3.6, 0.9, 0.8, M.darkAlu, TWX - 0.6, CAB, TWZ - 3.3); B.box(3.4, 0.05, 0.3, M.screen, TWX - 0.6, CAB + 0.92, TWZ - 3.2); B.solid(TWX - 0.6, TWZ - 3.3, 3.6, 0.8, 0, CAB + 1.0, CAB - 0.2);
  for (const [dx, dz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) B.box(0.6, 0.08, 0.6, X.strip, TWX + dx, 21.82, TWZ + dz);
  B.zone(TWX, TWZ, 7.7, 7.7, 21.85, 0, 'Control tower', 3, CAB);
  B.zone(TWX, TWZ, 2 * TWS, 2 * TWS, CAB - 0.1, 0, 'Control tower', 2.2, TF);
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) B.box(0.18, 3.4, 0.18, M.darkAlu, TWX + dx * 3.92, 18.5, TWZ + dz * 3.92);
  B.box(9.2, 0.6, 9.2, M.darkAlu, TWX, 21.9, TWZ); B.box(9.3, 0.3, 9.3, X.copper, TWX, 22.2, TWZ);
  rod(B, M.alu, [TWX + 2, 22.5, TWZ + 2], [TWX + 2, 30, TWZ + 2], 0.06); beacon(ctx, B, TWX + 2, 30.2, TWZ + 2, 0.9);
  B.cyl(0.6, 0.6, 0.5, M.white, TWX - 2, 22.5, TWZ - 2, 12); B.dome(0.6, M.white, TWX - 2, 23.0, TWZ - 2, { finial: null, seg: 12 });
  circle(ctx, B, TWX, TWZ, 4.5, 23);
  // the external stair along the hangar's right wall: two flights in line with a half landing, up to a landing at
  // the tower door
  const LX0 = HW + 0.6, LX1 = TWX - 3, LZA = 9.4, LZB = 12.0; // the landing
  inLine(B, S, { x: HW + 1.25, z: LZA, ry: 0, y0: 0, y1: TF, w: 1.2 });
  B.slab(LX1 - LX0, LZB - LZA, 0.2, X.grate, (LX0 + LX1) / 2, TF, (LZA + LZB) / 2);
  for (const [px, pz] of [[LX0 + 0.1, LZA + 0.1], [LX0 + 0.1, LZB - 0.1], [LX1 - 0.15, LZA + 0.1]]) { B.box(0.16, TF - 0.2, 0.16, M.steel, px, 0, pz); B.solid(px, pz, 0.2, 0.2, 0, TF - 0.2); }
  rails(B, S, [[HW + 1.9, LZA], [LX1, LZA]], TF); rails(B, S, [[LX0, LZA], [LX0, LZB], [LX1, LZB]], TF);
  // pipes along the right wall to the plant yard behind
  for (const [k, y] of [[0, 2.4], [1, 3.0], [2, 3.6]]) pipe(B, k === 1 ? X.copper : M.alu, [[HW + 0.7 + k * 0.05, y, -0.5], [HW + 0.7 + k * 0.05, y, -HD - 2 - k * 0.6], [HW - 6 - k * 4, y, -HD - 2 - k * 0.6], [HW - 6 - k * 4, 0.8, -HD - 2 - k * 0.6]], 0.16 + k * 0.03);
  for (let z = -HD; z < 0; z += 4) B.box(0.8, 0.12, 0.2, M.steel, HW + 0.45, 2.0, z);
  for (const x of [10, 18]) { // chillers behind the hall
    B.box(6, 2.4, 3.2, M.white, x, 0, -HD - 5.6); B.box(6.2, 0.2, 3.4, M.darkAlu, x, 2.4, -HD - 5.6);
    for (const dx of [-1.5, 1.5]) { B.cyl(1.2, 1.2, 0.3, M.darkAlu, x + dx, 2.5, -HD - 5.6, 16); B.cyl(0.25, 0.25, 0.35, M.steel, x + dx, 2.5, -HD - 5.6, 8); }
    B.solid(x, -HD - 5.6, 6, 3.2, 0, 2.6);
  }
  B.vehicleCircle(HD + 13, CROWN + 1);
  B.done();
}

// a project bay: a display, a workbench, a tool board and a tool chest, a test stand. Facing +z (turned by br).
function bay(B, M, X, bx, bz, br, i) {
  const c = Math.cos(br), s = Math.sin(br), P = (lx, lz) => [bx + lx * c + lz * s, bz - lx * s + lz * c];
  const box = (w, h, d, mat, lx, y0, lz) => { const [x, z] = P(lx, lz); B.box(w, h, d, mat, x, y0, z, br); };
  // painted bay outline
  for (const [w, d, lx, lz] of [[9.4, 0.14, 0, -4.6], [9.4, 0.14, 0, 4.6], [0.14, 9.2, -4.7, 0], [0.14, 9.2, 4.7, 0]]) box(w, 0.012, d, X.markY, lx, FL, lz);
  // the display on its stand
  box(0.14, 4.2, 0.14, M.darkAlu, -1.75, FL, -3.97); box(0.14, 4.2, 0.14, M.darkAlu, 1.75, FL, -3.97); box(4.0, 0.12, 0.8, M.darkAlu, 0, FL, -3.97);
  box(3.96, 2.3, 0.14, X.rubber, 0, 1.9, -3.9); box(3.4, 0.1, 0.4, M.screen, 0, 1.75, -3.7);
  { const [x, z] = P(0, -3.83); B.add(screenGeo(3.76, 2.1, i), X.screens, x, 3.05, z, br); }
  // workbench along the left side
  box(0.95, 0.06, 3.0, M.darkWood, -3.3, 0.92, -0.4);
  for (const [dx, dz] of [[-0.4, -1.4], [0.4, -1.4], [-0.4, 1.4], [0.4, 1.4]]) box(0.06, 0.77, 0.06, M.steel, -3.3 + dx, FL, -0.4 + dz);
  box(0.9, 0.04, 2.9, M.steel, -3.3, 0.4, -0.4);
  box(0.85, 0.7, 0.9, M.red2, -3.3, 0.2, 0.7);
  box(0.3, 0.2, 0.25, M.darkAlu, -3.0, 0.98, -1.6); box(0.08, 0.08, 0.35, M.steel, -3.0, 1.06, -1.6); // vice
  box(0.35, 0.25, 0.5, MAT.black, -3.5, 0.98, 0.3); box(0.04, 0.24, 0.42, M.screen, -3.31, 1.0, 0.3); // a small monitor
  box(0.2, 0.1, 0.3, M.paint, -3.2, 0.98, -0.6);
  { const [x, z] = P(-3.3, -0.4); B.solid(x, z, 1.0, 3.1, br, 1.0); }
  // the tool board on the right, with tools hung on it
  box(0.05, 1.8, 3.0, X.peg, 3.95, 0.9, -0.9);
  box(0.1, 2.75, 0.1, M.darkAlu, 4.0, FL, -2.4); box(0.1, 2.75, 0.1, M.darkAlu, 4.0, FL, 0.6);
  for (let k = 0; k < 9; k++) { const lz = -2.1 + k * 0.32, h = 0.25 + (k % 3) * 0.1; box(0.03, h, 0.05, k % 4 === 3 ? M.red2 : M.steel, 3.9, 1.95 - h, lz); }
  for (let k = 0; k < 4; k++) { box(0.04, 0.32, 0.04, M.darkWood, 3.9, 1.05, -1.9 + k * 0.6); box(0.06, 0.06, 0.18, M.steel, 3.9, 1.37, -1.9 + k * 0.6); }
  { const [x, z] = P(3.88, -0.3); B.add(new THREE.TorusGeometry(0.18, 0.035, 6, 14), MAT.black, x, 2.3, z, br + Math.PI / 2); }
  // the rolling tool chest
  box(0.7, 1.0, 1.1, M.red2, 3.4, FL + 0.1, 2.3);
  for (let k = 0; k < 5; k++) box(0.72, 0.02, 1.0, M.darkAlu, 3.4, FL + 0.3 + k * 0.17, 2.3);
  box(0.72, 0.45, 1.12, M.red2, 3.4, FL + 1.1, 2.3);
  { const [x, z] = P(3.4, 2.3); B.solid(x, z, 0.8, 1.2, br, 1.6); }
  { const [x, z] = P(3.95, -0.9); B.solid(x, z, 0.3, 3.2, br, 2.9); }
  // a test stand in the middle: a yellow frame over a crate on a pallet
  const SX = 0.9, SZ = 2.2; // off-centre, so the display stays in view
  box(2.0, 0.15, 2.0, M.wood, SX, FL, SZ); box(1.5, 0.9, 1.2, M.white, SX, FL + 0.15, SZ); box(1.54, 0.08, 1.24, M.darkAlu, SX, FL + 1.05, SZ);
  for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) box(0.1, 1.9, 0.1, M.paint, SX + dx, FL, SZ + dz);
  box(2.3, 0.1, 0.1, M.paint, SX, FL + 1.9, SZ - 1.1); box(2.3, 0.1, 0.1, M.paint, SX, FL + 1.9, SZ + 1.1); box(0.1, 0.1, 2.3, M.paint, SX - 1.1, FL + 1.9, SZ); box(0.1, 0.1, 2.3, M.paint, SX + 1.1, FL + 1.9, SZ);
  { const [x, z] = P(SX, SZ); B.solid(x, z, 2.4, 2.4, br, 2.1); }
}

// =====================================================================================================
// SURROUNDINGS: the habitat, the tank farm, the solar field, the antenna mast
// =====================================================================================================
function habitat(ctx, kit, X) {
  const { M } = kit; const C = [-63.5, -82.5], B = kit.building(C[0], C[1], 2.167);
  const gy = (lx, lz) => ctx.at(...B.toWorld(lx, lz)) - B.y;
  const ax = 4.6;
  // the two modules and the node all stand on one level, so you can walk through them: up the stair to the airlock,
  // into the first module, along the tunnel through the node to the second
  const G0 = Math.max(gy(0, 0), ...[-15, 15].flatMap((mx) => [gy(mx, -7), gy(mx, 7), gy(mx, 0)]));
  const cy = G0 + ax, HF = cy - 0.85, RL = 3.1; // the axis, the floor inside, the inner lining's radius
  const dome = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return new THREE.Vector2(Math.max(0.001, Math.cos(a) * 3.2), Math.sin(a) * 1.5); }), 36);
  // a bulkhead: a disc of lining across a module's end, with a door in it if asked
  const bulkhead = (mx, z, door) => {
    const sh = new THREE.Shape(); sh.absarc(0, 0, RL, 0, Math.PI * 2, false);
    if (door) sh.holes.push(new THREE.Path([new THREE.Vector2(-0.6, HF - cy), new THREE.Vector2(0.6, HF - cy), new THREE.Vector2(0.6, HF - cy + 2.1), new THREE.Vector2(-0.6, HF - cy + 2.1)]));
    B.add(new THREE.ShapeGeometry(sh, 24), X.lining, mx, cy, z);
  };
  for (const mx of [-15, 15]) {
    const g0 = G0, far = Math.sign(mx); // far: the side away from the node
    const cylz = new THREE.CylinderGeometry(3.2, 3.2, 14, 36, 1, true); cylz.rotateX(Math.PI / 2); B.add(cylz, MAT.hull, mx, cy, 0);
    B.add(dome, MAT.hull, mx, cy, 7, 0, Math.PI / 2); B.add(dome, MAT.hull, mx, cy, -7, 0, -Math.PI / 2);
    for (let k = -2; k <= 2; k++) B.add(new THREE.TorusGeometry(3.24, 0.07, 6, 36), M.darkAlu, mx, cy, k * 3.4);
    for (let k = -1.5; k <= 1.5; k += 1) for (const sd of [-1, 1]) { B.add(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14), M.darkAlu, mx + sd * 3.15, cy + 0.5, k * 3.4, 0, 0, Math.PI / 2); B.add(new THREE.CylinderGeometry(0.26, 0.26, 0.32, 14), M.cool, mx + sd * 3.17, cy + 0.5, k * 3.4, 0, 0, Math.PI / 2);
      B.add(new THREE.CircleGeometry(0.3, 14), X.sky, mx + sd * (RL - 0.14), cy + 0.5, k * 3.4, -sd * Math.PI / 2); } // and the same portholes, lit, seen from inside
    // skid, saddles, footings
    for (const sx of [-1.8, 1.8]) B.box(0.3, 0.45, 15, M.steel, mx + sx, g0 + 0.35, 0);
    for (const z of [-5, 0, 5]) { B.box(5.0, 1.3, 0.5, M.steel, mx, g0 + 0.8, z); B.box(4.6, 0.6 + g0 - gy(mx, z), 1.0, M.concrete, mx, gy(mx, z) - 0.2, z); }
    // radiators on top, on short posts
    B.add(new THREE.BoxGeometry(2.4, 0.05, 9), MAT.rad, mx + 1.2, cy + 4.1, 0, 0, 0, 0.35); B.add(new THREE.BoxGeometry(2.4, 0.05, 9), MAT.rad, mx - 1.2, cy + 4.1, 0, 0, 0, -0.35);
    for (const z of [-4, 0, 4]) rod(B, M.steel, [mx, cy + 3.1, z], [mx, cy + 4.0, z], 0.07, 6);
    circle(ctx, B, mx, -3.5, 4.5, cy + 4); circle(ctx, B, mx, 3.5, 4.5, cy + 4);
    // ---- inside: a lined cylinder, open toward the tunnel, a deck, lights along the crown, equipment racks ----
    const tc = mx > 0 ? Math.PI * 1.5 : Math.PI / 2, lin = (z0, z1, t0 = 0, tl = Math.PI * 2) => { const g = new THREE.CylinderGeometry(RL, RL, z1 - z0, 36, 1, true, t0, tl); g.rotateX(Math.PI / 2); B.add(g, X.lining, mx, cy, (z0 + z1) / 2); };
    lin(-7, -1.3); lin(1.3, 7); lin(-1.3, 1.3, tc + 0.42, Math.PI * 2 - 0.84);
    bulkhead(mx, -7, false); bulkhead(mx, 7, mx > 0);
    B.box(6.0, 0.1, 14, M.deck, mx, HF - 0.1, 0); B.box(1.2, 0.012, 13.6, X.grate, mx, HF, 0);
    B.box(0.3, 0.05, 12.5, X.strip, mx, cy + 2.92, 0); for (const sd of [-1, 1]) B.box(0.12, 0.04, 12.5, X.strip, mx + sd * 2.2, cy + 2.12, 0, 0);
    for (const z of [-3.4, 0, 3.4]) { const xr = mx + far * 2.55;
      B.box(0.6, 1.9, 1.4, M.white, xr, HF, z); B.box(0.04, 0.7, 1.1, M.screen, xr - far * 0.31, HF + 0.9, z); B.box(0.04, 0.3, 1.1, M.darkAlu, xr - far * 0.31, HF + 0.3, z);
      B.solid(xr, z, 0.6, 1.4, 0, HF + 1.9, HF - 0.3); }
    for (const z of [-4.6, 4.6]) { const xt = mx - far * 2.3; B.box(0.9, 0.05, 2.0, M.darkAlu, xt, HF + 0.85, z); B.box(0.8, 0.85, 0.08, M.steel, xt, HF, z); B.solid(xt, z, 0.9, 2.0, 0, HF + 0.9, HF - 0.3); }
    // its walls: the hull's sides (open toward the tunnel), its ends (a door in the airlock end), and below the deck
    B.solid(mx + far * 3.0, 0, 0.2, 14.6, 0, cy + 3.4); for (const z of [-4.05, 4.05]) B.solid(mx - far * 3.0, z, 0.2, 6.5, 0, cy + 3.4);
    B.solid(mx, -7.1, 6.2, 0.2, 0, cy + 3.4);
    if (mx > 0) for (const [x0, x1] of [[mx - 3.1, mx - 0.6], [mx + 0.6, mx + 3.1]]) B.solid((x0 + x1) / 2, 7.1, x1 - x0, 0.2, 0, cy + 3.4); else B.solid(mx, 7.1, 6.2, 0.2, 0, cy + 3.4);
    B.floor(mx, 0, 6.0, 14.4, 0, HF); B.solid(mx, 0, 7, 16.4, 0, HF - 0.6);
    B.zone(mx, 0, 5.8, 14.2, cy + 2.7, 0, 'Habitat', 2.8, HF);
  }
  // the connecting tunnel and a node in the middle
  const tun = new THREE.CylinderGeometry(1.15, 1.15, 23.6, 20, 1, true); tun.rotateZ(Math.PI / 2); B.add(tun, M.white, 0, cy, 0);
  for (let k = -5; k <= 5; k++) B.add(new THREE.TorusGeometry(1.2, 0.06, 6, 20), M.darkAlu, k * 2.2, cy, 0, Math.PI / 2);
  B.add(new THREE.SphereGeometry(2.4, 24, 16), MAT.hull, 0, cy, 0);
  for (const sx of [-7, 7]) for (const sz of [-1, 1]) beam(B, M.steel, [sx, gy(sx, 0) - 0.2, sz * 1.2], [sx, cy - 1.1, sz * 0.4], 0.16);
  rod(B, M.alu, [0, cy + 2.3, 0], [0, cy + 7.5, 0], 0.05, 6); B.cyl(0.25, 0.05, 0.6, M.alu, 0, cy + 7.5, 0, 8);
  B.box(4.6, 1.2, 4.6, M.concrete, 0, gy(0, 0) - 0.6, 0); for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) beam(B, M.steel, [dx, gy(0, 0) + 0.6, dz], [dx * 0.4, cy - 2, dz * 0.4], 0.2);
  B.solid(0, 0, 4.6, 4.6, 0, HF - 0.6);
  // inside the tunnel and the node: lining, a grated walkway, a light strip; walls to keep you on the walkway
  for (const sx of [-1, 1]) {
    const g = new THREE.CylinderGeometry(1.08, 1.08, 9.8, 16, 1, true); g.rotateZ(Math.PI / 2); B.add(g, X.lining, sx * 7, cy, 0);
    B.box(9.8, 0.06, 1.4, X.grate, sx * 7, HF - 0.06, 0); B.box(9.4, 0.04, 0.14, X.strip, sx * 7, cy + 0.98, 0);
    B.floor(sx * 7, 0, 9.8, 1.5, 0, HF, 0.5);
    for (const sz of [-1, 1]) B.solid(sx * 7, sz * 0.85, 9.6, 0.1, 0, cy + 1.2, HF - 0.3);
    B.zone(sx * 7, 0, 10.2, 1.5, cy + 1.0, 0, 'Habitat', 1.6, HF);
  }
  { const g = new THREE.SphereGeometry(2.3, 24, 16, 0, Math.PI * 2, 0.52, Math.PI - 1.04); g.rotateZ(Math.PI / 2); B.add(g, X.lining, 0, cy, 0); }
  B.cyl(2.24, 2.24, 0.06, X.grate, 0, HF - 0.06, 0, 24); B.cyl(0.5, 0.5, 0.04, X.strip, 0, cy + 2.2, 0, 16);
  B.floor(0, 0, 4.4, 4.4, 0, HF);
  for (let k = 0; k < 8; k++) { if (k % 4 === 0) continue; const f = k * Math.PI / 4; B.solid(2.05 * Math.cos(f), 2.05 * Math.sin(f), 1.75, 0.15, -f - Math.PI / 2, cy + 2.4, HF - 0.3); }
  B.zone(0, 0, 4.4, 4.4, cy + 1.9, 0, 'Habitat', 2, HF);
  // the airlock on the outer end of one module, a stair up to its door, a short passage into the module
  const eg = gy(15, 9.6), AZ = 9.6, A0 = HF - 0.4, AT = HF + 2.8, gap = Math.asin(0.6 / 1.5);
  { const c = (y0, y1, t0, tl, r = 1.5, mat = M.white) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 20, 1, true, t0, tl); B.add(g, mat, 15, (y0 + y1) / 2, AZ); };
    c(A0, AT, gap, Math.PI * 2 - 2 * gap); c(A0, HF, -gap, 2 * gap); c(HF + 2.1, AT, -gap, 2 * gap); // the shell, with the door toward +z
    const gi = Math.asin(0.6 / 1.45); // the lining, open to the door and to the passage
    c(HF, AT, gi, Math.PI - 2 * gi, 1.45, X.lining); c(HF, AT, Math.PI + gi, Math.PI - 2 * gi, 1.45, X.lining);
    c(HF + 2.1, AT, -gi, 2 * gi, 1.45, X.lining); c(HF + 2.1, AT, Math.PI - gi, 2 * gi, 1.45, X.lining);
    B.add(new THREE.CircleGeometry(1.45, 20), X.lining, 15, AT - 0.02, AZ, 0, Math.PI / 2); }
  B.dome(1.5, M.white, 15, AT, AZ, { finial: null, seg: 20, squash: 0.5 });
  B.cyl(1.5, 1.5, 0.2, M.steel, 15, A0 - 0.2, AZ, 20); for (const dx of [-1, 1]) for (const dz of [-1, 1]) B.box(0.14, A0 - 0.2 - eg + 0.2, 0.14, M.steel, 15 + dx, eg - 0.2, AZ + dz);
  B.cyl(1.45, 1.45, 0.06, X.grate, 15, HF - 0.06, AZ, 20); B.box(0.5, 0.04, 0.5, X.strip, 15, AT - 0.08, AZ);
  for (const dx of [-0.66, 0.66]) B.box(0.12, 2.2, 0.16, M.darkAlu, 15 + dx, HF, AZ + 1.47); B.box(1.44, 0.14, 0.16, M.darkAlu, 15, HF + 2.1, AZ + 1.47);
  B.box(1.1, 2.0, 0.06, M.darkAlu, 16.3, HF, AZ + 1.62); // the outer hatch, swung open against the shell
  // the passage from the airlock into the module, through its end dome
  B.box(1.3, 0.08, 1.9, M.darkAlu, 15, HF - 0.08, 7.75); B.box(1.3, 0.06, 1.9, X.lining, 15, HF + 2.2, 7.75);
  for (const dx of [-0.66, 0.66]) B.box(0.05, 2.25, 1.9, X.lining, 15 + dx, HF, 7.75);
  B.floor(15, 7.7, 1.2, 1.9, 0, HF); B.floor(15, AZ, 2.8, 2.8, 0, HF); B.floor(15, AZ + 1.6, 1.2, 0.6, 0, HF);
  for (const dx of [-0.7, 0.7]) B.solid(15 + dx, 7.7, 0.12, 1.9, 0, HF + 2.4, HF - 0.3);
  for (const dx of [-1.45, 1.45]) B.solid(15 + dx, AZ, 0.15, 2.9, 0, AT, HF - 0.3);
  for (const zz of [AZ - 1.45, AZ + 1.45]) for (const [x0, x1] of [[13.5, 14.4], [15.6, 16.5]]) B.solid((x0 + x1) / 2, zz, x1 - x0, 0.15, 0, AT, HF - 0.3);
  B.solid(15, AZ, 3.2, 3.2, 0, HF - 0.6);
  B.zone(15, 8.9, 2.8, 4.4, AT - 0.1, 0, 'Habitat', 1.6, HF);
  { // a steel stair straight out from the airlock door (two flights in line, a half landing between), its foot on a
    // small concrete pad on the lowest ground under it
    const ZT = AZ + 1.9; let y0 = eg, fz = ZT;
    for (let k = 0; k < 3; k++) { fz = ZT + inLineLen(y0, HF, 1.2); y0 = Math.min(eg, gy(15, fz + 0.6), gy(15, fz - 1.5)); }
    fz = ZT + inLineLen(y0, HF, 1.2);
    inLine(B, steel(M, X), { x: 15, z: ZT, ry: Math.PI, y0, y1: HF, w: 1.2, land: 1.2 });
    B.box(1.9, 0.5, 1.6, M.concrete, 15, y0 - 0.5, fz + 0.75); B.floor(15, fz + 0.75, 1.9, 1.6, 0, y0); }
  B.done();
}

function tankFarm(ctx, kit, X) {
  const { M } = kit; const B = kit.building(-28, -104, 0.15);
  const gy = (lx, lz) => ctx.at(...B.toWorld(lx, lz)) - B.y;
  const tanks = [[-7.5, 4.5], [7.5, 4.5], [0, -8]], R = 4.2;
  tanks.forEach(([cx, cz], ti) => {
    const g0 = gy(cx, cz), cy = Math.max(g0, gy(cx + 4, cz), gy(cx - 4, cz), gy(cx, cz + 4), gy(cx, cz - 4)) + 5.8;
    B.add(new THREE.SphereGeometry(R, 36, 22), M.white, cx, cy, cz);
    B.add(new THREE.TorusGeometry(R + 0.05, 0.12, 6, 40), X.copper, cx, cy, cz, 0, Math.PI / 2);
    const legs = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; legs.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); }
    legs.forEach(([lx, lz], k) => {
      const lg = gy(lx, lz); B.cyl(0.26, 0.24, cy - lg + 0.2, M.steel, lx, lg - 0.2, lz, 10); B.cyl(0.55, 0.55, 0.5, M.concrete, lx, lg - 0.3, lz, 10);
      const [nx, nz] = legs[(k + 1) % 8]; const ng = gy(nx, nz);
      rod(B, M.steel, [lx, lg + 0.5, lz], [nx, cy - 1.0, nz], 0.05, 5); rod(B, M.steel, [nx, ng + 0.5, nz], [lx, cy - 1.0, lz], 0.05, 5);
    });
    // a ladder up one leg
    const [lx, lz] = legs[1]; const lg = gy(lx, lz), ox = Math.cos(Math.PI * 3 / 8) * 0.5, oz = Math.sin(Math.PI * 3 / 8) * 0.5;
    for (let y = lg + 0.4; y < cy + R * 0.7; y += 0.35) B.box(0.5, 0.04, 0.04, M.steel, lx + ox, y, lz + oz, -Math.PI * 3 / 8 + Math.PI / 2);
    for (const d of [-0.25, 0.25]) beam(B, M.steel, [lx + ox - oz * d * 2, lg, lz + oz + ox * d * 2], [lx + ox - oz * d * 2, cy + R * 0.7, lz + oz + ox * d * 2], 0.05);
    pipe(B, M.alu, [[cx, cy - R + 0.1, cz], [cx, g0 + 0.8, cz], [cx, g0 + 0.8, 12], [0, gy(0, 12) + 0.8, 12], [0, gy(0, 13.5) + 0.8, 13.5]], 0.18);
    for (let k = 0; k < 4; k++) B.solid(cx, cz, 8.9, 3.69, k * Math.PI / 4, cy + R); circle(ctx, B, cx, cz, R + 0.6, cy + R); // an octagon round the sphere
    if (ti === 2) tankStair(B, M, X, gy, cx, cz, cy, R);
  });
  // a pump skid at the gap in the bund wall
  const pg = gy(0, 14.2); B.box(4, 0.3, 2.2, M.steel, 0, pg, 14.2); B.add(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 14), M.darkAlu, -0.6, pg + 0.8, 14.2, 0, 0, Math.PI / 2); B.box(0.8, 0.9, 0.9, M.paint, 1.0, pg + 0.3, 14.2);
  // the bund: a low concrete containment wall round the farm, with a gap for the path
  const bw = [[-15, -16, 15, -16], [15, -16, 15, 16], [15, 16, 3, 16], [-3, 16, -15, 16], [-15, 16, -15, -16]];
  for (const [x0, z0, x1, z1] of bw) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6);
    for (let k = 0; k < n; k++) { const ax = x0 + (x1 - x0) * k / n, az = z0 + (z1 - z0) * k / n, bx = x0 + (x1 - x0) * (k + 1) / n, bz = z0 + (z1 - z0) * (k + 1) / n;
      const g = Math.min(gy(ax, az), gy(bx, bz)); B.wall(ax, az, bx, bz, 1.0 + Math.max(gy(ax, az), gy(bx, bz)) - g + 0.3, 0.35, M.concrete, g - 0.3); }
  }
  B.done();
}

// a stair winding round a spherical tank up to a platform on its crown: a steel helix (grating treads with yellow
// nosings on two channel stringers, a tube rail both sides) on brackets off the shell and posts near the ground. It
// ends on a level landing, from which a bridge leads in over the shell to the platform. (The kit's spiral stair turns
// round a newel; this one turns round the tank, so it is made here, the same way: a helix floor under the treads.)
function tankStair(B, M, X, gy, cx, cz, cy, R) {
  const S = steel(M, X), rs = 5.4, w = 1.1, ri = rs - w / 2, ro = rs + w / 2, g = 0.29, th0 = 0.5, HT = cy + R + 0.15;
  const P = (r, th) => [cx + r * Math.sin(th), cz + r * Math.cos(th)];
  const y0 = gy(...P(rs, th0)), n = Math.max(2, Math.round((HT - y0) / 0.18)), rise = (HT - y0) / n, dt = g / rs, thE = th0 + n * dt;
  const LA = 1.4, thX = thE + LA / rs, thL = thE + LA / 2 / rs; // the landing: its far end, its middle (where the bridge leaves)
  const nos = (th) => Math.min(HT, y0 + rise + (th - th0) / dt * rise); // the line of the nosings (level on the landing)
  // a tube following the stair at radius r, dy above the nosings, from th a to th b
  const tube = (r, dy, a, b, rad, mat, seg = 6) => { const m = Math.max(4, Math.ceil((b - a) * r / 0.4)), pts = [];
    for (let k = 0; k <= m; k++) { const th = a + (b - a) * k / m, [x, z] = P(r, th); pts.push(V3(x, nos(th) + dy, z)); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), m * 2, rad, seg), mat); };
  // the treads, the landing
  for (let i = 0; i < n; i++) {
    const th = th0 + (i + 0.5) * dt, top = y0 + (i + 1) * rise, [px, pz] = P(rs, th), [nx, nz] = P(rs, th0 + i * dt + 0.03 / rs);
    B.box(w, 0.04, g * ro / rs + 0.02, X.grate, px, top - 0.04, pz, th - Math.PI / 2); B.box(w, 0.012, 0.05, X.markY, nx, top, nz, th - Math.PI / 2);
  }
  for (let k = 0; k < 4; k++) { const th = thE + (k + 0.5) * (thX - thE) / 4, [px, pz] = P(rs, th), L = (thX - thE) / 4 * ro + 0.02;
    B.box(w, 0.08, L, X.grate, px, HT - 0.08, pz, th - Math.PI / 2); B.floor(px, pz, w, L, th - Math.PI / 2, HT, 0.3); }
  B.helix(cx, cz, ri, ro, Math.PI / 2 - th0, -1, n * dt, y0 + rise * 0.5, HT, 0.4); // the walking surface
  // stringers, handrails and knee rails (the inner ones open where the bridge leaves), posts
  for (const r of [ri - 0.04, ro + 0.04]) tube(r, -0.2, th0, thX, 0.08, M.steel, 4);
  const runs = [[ro + 0.04, th0, thX], [ri - 0.04, th0, thL - 0.55 / ri], [ri - 0.04, thL + 0.55 / ri, thX]];
  for (const [r, a, b] of runs) {
    tube(r, 1.0, a, b, 0.028, M.paint); tube(r, 0.5, a, b, 0.018, M.paint, 5);
    const np = Math.max(1, Math.ceil((b - a) * r / 1.2)); for (let k = 0; k <= np; k++) { const th = a + (b - a) * k / np, [qx, qz] = P(r, th), yb = Math.min(HT, y0 + (Math.min(n - 1, Math.floor((th - th0) / dt)) + 1) * rise); B.cyl(0.025, 0.025, nos(th) + 1.0 - yb, M.paint, qx, yb, qz, 8); }
    // collision along the side, in pieces that follow the slope (so you can walk under the high end)
    const m = Math.max(1, Math.ceil((b - a) * r / 0.9));
    for (let k = 0; k < m; k++) { const ta = a + (b - a) * k / m, tb = a + (b - a) * (k + 1) / m, [qx, qz] = P(r, (ta + tb) / 2);
      B.solid(qx, qz, 0.14, (tb - ta) * r + 0.05, (ta + tb) / 2 - Math.PI / 2, nos(tb) + 1.05, nos(ta) - 0.5); }
  }
  B.rail(S, ...P(ri - 0.04, thX), ...P(ro + 0.04, thX), HT); // the end of the landing
  // brackets: off the shell where it is there, posts to the ground below it
  for (let i = 3; i < n + 4; i += 6) {
    const th = Math.min(thX - 0.05, th0 + i * dt), h = nos(th) - 0.3, dh = h - cy, rsh = Math.abs(dh) < R - 0.6 ? Math.sqrt(R * R - dh * dh) : 0;
    const [ax, az] = P(ri - 0.04, th), [bx, bz] = P(ro + 0.04, th);
    if (rsh > 0) { const d2 = h - 1.3 - cy, r2 = Math.sqrt(Math.max(0, R * R - d2 * d2)), [sx2, sz2] = P(rsh - 0.05, th), [dx2, dz2] = P(r2 - 0.05, th);
      beam(B, M.steel, [sx2, h, sz2], [bx, h, bz], 0.12, 0.16); if (r2 > 1) beam(B, M.steel, [dx2, h - 1.3, dz2], [ax, h, az], 0.08); }
    else for (const [x, z] of [[ax, az], [bx, bz]]) { const gg = gy(x, z); if (h - gg > 0.3) { B.box(0.12, h - gg + 0.1, 0.12, M.steel, x, gg - 0.1, z); B.solid(x, z, 0.2, 0.2, 0, h - 0.2); } }
  }
  { const [px, pz] = P(rs, th0 - 0.1); B.box(1.4, 0.4, 1.0, M.concrete, px, y0 - 0.4, pz, th0 - Math.PI / 2); } // a pad at the foot
  // the bridge in over the shell from the landing, and the platform on the crown (a frame turned toward the bridge)
  const ang = thL - Math.PI / 2, ux = Math.sin(thL), uz = Math.cos(thL), tx = Math.cos(thL), tz = -Math.sin(thL);
  const Q = (a, b) => [cx + a * ux + b * tx, cz + a * uz + b * tz];
  { const a0 = 1.4, a1 = ri + 0.02, [bx, bz] = Q((a0 + a1) / 2, 0); B.box(a1 - a0, 0.08, 1.0, X.grate, bx, HT - 0.08, bz, ang); B.floor(bx, bz, a1 - a0, 1.0, ang, HT, 0.3);
    B.box(a1 - a0, 0.22, 0.12, M.steel, bx, HT - 0.3, bz, ang);
    rails(B, S, [Q(1.4, 0.5), Q(ri - 0.04, 0.5)], HT); rails(B, S, [Q(1.4, -0.5), Q(ri - 0.04, -0.5)], HT); }
  B.box(2.8, 0.1, 2.8, X.grate, cx, HT - 0.1, cz, ang); B.box(2.6, 0.3, 2.6, M.steel, cx, HT - 0.4, cz, ang); B.floor(cx, cz, 2.8, 2.8, ang, HT, 0.3);
  B.cyl(0.35, 0.35, 0.4, M.darkAlu, cx, HT, cz, 12); B.solid(cx, cz, 0.7, 0.7, 0, HT + 0.4, HT - 0.3); // a vent on the crown
  rails(B, S, [Q(1.4, 0.5), Q(1.4, 1.4), Q(-1.4, 1.4), Q(-1.4, -1.4), Q(1.4, -1.4), Q(1.4, -0.5)], HT);
}

function solarField(ctx, kit, X) {
  const { M } = kit; const B = kit.building(58, 50, 0, 0);
  for (const rz of [-10, 0, 10]) {
    const m = xf(0, 2.3, rz, 0, -0.5);
    for (let i = 0; i < 23; i++) for (let j = 0; j < 4; j++) B.addM(new THREE.BoxGeometry(2.0, 0.05, 0.98), MAT.solar, at(m, -22.55 + i * 2.05, 0.08, -1.53 + j * 1.02));
    B.addM(new THREE.BoxGeometry(47.5, 0.1, 0.1), M.darkAlu, at(m, 0, 0, -0.6)); B.addM(new THREE.BoxGeometry(47.5, 0.1, 0.1), M.darkAlu, at(m, 0, 0, 0.6));
    rod(B, M.steel, [-24, 2.3, rz], [24, 2.3, rz], 0.12, 10);
    for (let x = -22; x <= 22; x += 4) { B.box(0.16, 2.3, 0.16, M.steel, x, 0, rz); B.box(0.5, 0.5, 0.5, M.concrete, x, -0.3, rz); B.addM(new THREE.BoxGeometry(0.1, 0.1, 4.1), M.steel, at(m, x, -0.05, 0)); }
    B.solid(0, rz, 48, 3.2, 0, 3.5);
    for (let x = -21; x <= 21; x += 6) circle(ctx, B, x, rz, 3, 3.5);
  }
  // combiner and inverter cabinets at the west end, where the tray to the pad starts
  B.box(1.6, 2.0, 0.8, M.white, -26, 0, -12); B.box(1.6, 2.0, 0.8, M.white, -26, 0, -10.6); B.box(3.8, 0.12, 2.6, M.darkAlu, -26, 2.0, -11.3);
  B.box(0.06, 0.9, 0.5, X.markY, -25.17, 0.9, -12); B.solid(-26, -11.3, 1.8, 2.4, 0, 2.2);
  B.done();
}

function antennaMast(ctx, kit, X) {
  const { M } = kit; const [mx, mz] = MAST; const B = kit.building(mx, mz, 0.4);
  const gy = (lx, lz) => ctx.at(...B.toWorld(lx, lz)) - B.y;
  const W0 = 6.5, H = 44, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const base = Math.max(...legs.map(([a, b]) => gy(a * W0 / 2, b * W0 / 2))) + 0.6;
  for (const [a, b] of legs) { const lx = a * W0 / 2, lz = b * W0 / 2, g = gy(lx, lz); B.box(1.6, base - g + 0.6, 1.6, M.concrete, lx, g - 0.6, lz); }
  lattice(B, M.steel, 0, 0, base, H, W0, 1.6, 3.6, 0.28, 0.1);
  // red bands near the top, an obstruction-light platform, the beacons
  for (const y of [base + H - 8, base + H - 4]) B.box(2.4, 2, 2.4, M.red2, 0, y, 0);
  B.slab(3.4, 3.4, 0.12, M.darkAlu, 0, base + H, 0); rod(B, M.alu, [0, base + H, 0], [0, base + H + 6, 0], 0.06);
  beacon(ctx, B, 0, base + H + 6.3, 0, 0, 0.4); for (const [a, b] of legs) beacon(ctx, B, a * 1.5, base + H + 0.3, b * 1.5, 0.5, 0.22); beacon(ctx, B, 2.6, base + 22, 0, 0.8, 0.22);
  for (const y of [base + 14, base + 30]) { const w = W0 * (1 - (y - base) / H * 0.75) + 1.2; B.slab(w, w, 0.1, M.darkAlu, 0, y, 0); }
  // panel antennas and a microwave drum near the top
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B.box(0.5, 2.4, 0.18, M.white, Math.sin(a) * 1.3, base + H - 3, Math.cos(a) * 1.3, a); }
  B.add(new THREE.CylinderGeometry(0.9, 0.9, 0.6, 20), M.white, 1.9, base + 36, 0, 0, 0, Math.PI / 2);
  // the dish: a 9 m paraboloid on an elevation yoke, a feed on four struts, a ribbed back structure
  const D = 4.5, f = 3.4, dm = xf(0, base + 24, 6.2, 0, 0.95);
  const prof = []; for (let i = 0; i <= 14; i++) { const r = D * i / 14; prof.push(new THREE.Vector2(Math.max(r, 0.01), r * r / (4 * f))); }
  B.addM(new THREE.LatheGeometry(prof, 48), X.dish, dm);
  B.addM(new THREE.TorusGeometry(D, 0.07, 6, 48), M.alu, at(dm, 0, D * D / (4 * f), 0, 0, Math.PI / 2));
  B.addM(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 16), M.darkAlu, at(dm, 0, -0.5, 0));
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, e = V3(Math.cos(a) * D, D * D / (4 * f) - 0.05, Math.sin(a) * D).applyMatrix4(dm), h = V3(Math.cos(a) * 0.8, -0.6, Math.sin(a) * 0.8).applyMatrix4(dm); beam(B, M.steel, h.toArray(), e.toArray(), 0.12); }
  const F = V3(0, f, 0).applyMatrix4(dm);
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4, e = V3(Math.cos(a) * D * 0.98, D * D / (4 * f), Math.sin(a) * D * 0.98).applyMatrix4(dm); rod(B, M.alu, e.toArray(), F.toArray(), 0.05, 6); }
  B.addM(new THREE.CylinderGeometry(0.3, 0.18, 0.9, 14), M.white, at(dm, 0, f - 0.1, 0)); B.addM(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 18), M.alu, at(dm, 0, f + 0.35, 0));
  const yoke = V3(0, -1.2, 0).applyMatrix4(dm); beam(B, M.darkAlu, [0, base + 24, 2.0], yoke.toArray(), 0.7); B.box(1.2, 1.2, 1.2, M.darkAlu, 0, base + 23.4, 2.4);
  // a cable run down the tower, an equipment shelter on its own plinth, a fence round the compound
  rod(B, MAT.black, [0.3, base + 24, 1.2], [0.3, base + 0.5, 1.9], 0.07, 6);
  const sl = Math.min(gy(10.2, -6), gy(3.4, -9), gy(10.2, -9), gy(3.4, -6)), sg = Math.max(gy(10.2, -6), gy(3.4, -9), gy(10.2, -9), gy(3.4, -6)) + 0.3;
  B.box(7.4, sg - sl + 0.5, 3.6, M.concrete, 6.8, sl - 0.5, -7.5);
  B.box(6.8, 2.8, 3.0, M.white, 6.8, sg, -7.5); B.box(7.0, 0.15, 3.2, M.darkAlu, 6.8, sg + 2.8, -7.5); B.box(1.0, 2.1, 0.06, M.darkAlu, 5, sg, -5.98);
  B.box(1.2, 0.8, 0.6, M.white, 9.2, sg + 1.5, -5.7); B.solid(6.8, -7.5, 7, 3.4, 0, sg + 3.0);
  const fence = [[-10, -11], [11, -11], [11, 10], [-10, 10], [-10, -11]];
  for (let i = 0; i < fence.length - 1; i++) {
    const [x0, z0] = fence[i], [x1, z1] = fence[i + 1], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3);
    for (let k = 0; k < n; k++) { const ax = x0 + (x1 - x0) * k / n, az = z0 + (z1 - z0) * k / n, bx = x0 + (x1 - x0) * (k + 1) / n, bz = z0 + (z1 - z0) * (k + 1) / n;
      if (i === 2 && (k === 3 || k === 4)) continue; // the gate
      const ga = gy(ax, az), gb = gy(bx, bz); B.box(0.07, 2.2, 0.07, M.steel, ax, ga - 0.2, az); rod(B, M.steel, [ax, ga + 2.0, az], [bx, gb + 2.0, bz], 0.03, 4); rod(B, M.steel, [ax, ga + 1.0, az], [bx, gb + 1.0, bz], 0.02, 4); rod(B, M.alu, [ax, ga + 0.1, az], [bx, gb + 0.1, bz], 0.015, 3); }
  }
  B.solid(0, 0, W0 + 1.2, W0 + 1.2, 0, base + 13.6); circle(ctx, B, 0, 0, 4.5, base + H + 6);
  // a stair tower beside the mast's west face: a steel frame on a concrete podium (the ground falls away steeply to
  // the north), with four stacked dog-leg stairs (two flights a storey, a half landing at the north end, a landing at
  // the south end of every storey, where you come in from the hillside above), and from the top landing a short
  // bridge east onto the mast's first platform
  { const PY = base + 14, pw = W0 * (1 - 14 / H * 0.75) + 1.2, e = pw / 2 - 0.05, SW = 1.1, SG = 0.2, W = 2 * SW + SG;
    const XE = -4.1, XO = XE - W, XC = (XO + XE) / 2, NS = 4, L1 = 10 * 0.29, VL = -1.4, ZS = VL - 1.2, ZN = VL + L1 + SW; // x from XO to XE; z: landings ZS..VL, the stair VL..ZN
    const cg = [[XO, ZS], [XE, ZS], [XO, ZN], [XE, ZN]].map(([x, z]) => gy(x, z)), y0 = Math.max(gy(XO, ZS), gy(XE, ZS)) + 0.15, gl = Math.min(...cg), SH = (PY - y0) / NS;
    const SC = steel(M, X, { outer: 'rail', well: 'rail', topRail: false, gap: SG });
    B.box(W + 0.8, y0 - gl + 0.6, ZN - ZS + 0.8, M.concrete, XC, gl - 0.6, (ZS + ZN) / 2); B.floor(XC, (ZS + ZN) / 2, W + 0.8, ZN - ZS + 0.8, 0, y0); // its podium
    for (let k = 0; k < NS; k++) {
      const y = y0 + k * SH;
      B.staircase({ ...SC, plan: 'dogleg', x: XC, z: VL, ry: 0, y0: y, y1: y + SH, w: SW, riseT: SH / 20 });
      const ly = y + SH; // the landing at the south end of the storey above (at the top, the bridge leaves it eastward)
      B.slab(W, VL - ZS, 0.2, X.grate, XC, ly, (ZS + VL) / 2);
      rails(B, SC, k < NS - 1 ? [[XE, VL], [XE, ZS], [XO, ZS], [XO, VL]] : [[XE, ZS], [XO, ZS], [XO, VL]], ly);
    }
    // the frame: corner posts, a ring beam at each landing, X-bracing on the north and south faces
    const top = PY + 1.1;
    for (const [x, z] of [[XO, ZS], [XO, ZN], [XE, ZS], [XE, ZN]]) { B.box(0.16, top + 1.4 - y0, 0.16, M.steel, x, y0, z); B.solid(x, z, 0.2, 0.2, 0, top + 1.4); }
    for (let k = 1; k <= NS; k++) { const y = y0 + k * SH - 0.2; for (const z of [ZS, ZN]) beam(B, M.steel, [XO, y, z], [XE, y, z], 0.12); for (const x of [XO, XE]) beam(B, M.steel, [x, y, ZS], [x, y, ZN], 0.12); }
    for (let k = 0; k < NS; k++) { const ya = y0 + k * SH + 0.2, yb = y0 + (k + 1) * SH - 0.3; beam(B, M.steel, [XO, ya, ZN], [XE, yb, ZN], 0.07); beam(B, M.steel, [XE, ya, ZN], [XO, yb, ZN], 0.07); }
    B.box(W + 0.4, 0.12, ZN - ZS + 0.4, M.darkAlu, XC, top + 1.4, (ZS + ZN) / 2); // a canopy over the top landing
    // the bridge: from the top landing east onto the platform, its rails
    const BZ0 = ZS + 0.05, BZ1 = VL - 0.05;
    B.slab(-e - XE + 0.3, BZ1 - BZ0, 0.15, X.grate, (XE - e + 0.3) / 2, PY, (BZ0 + BZ1) / 2);
    rails(B, SC, [[XE, BZ0], [-e, BZ0]], PY); rails(B, SC, [[XE, BZ1], [-e, BZ1]], PY);
    // the platform: a rail round it, open where the bridge comes in; the mast's legs stand through it
    rails(B, SC, [[-e, BZ1], [-e, e], [e, e], [e, -e], [-e, -e], [-e, BZ0]], PY);
    const lw = (W0 + (1.6 - W0) * 14 / H) / 2; for (const [a, b] of legs) B.solid(a * lw, b * lw, 0.4, 0.4, 0, PY + 2, PY - 0.3);
  }
  B.done();
}

// =====================================================================================================
// THE FOUNDRY'S MAIN HALL: a steel mill in the foundry's frame. A portal-frame melt shop (48 x 96 m, eaves at 20 m,
// a glazed roof monitor along the ridge) with the process along its axis from the back: an arc furnace and a ladle
// furnace, a caster under the ladle crane, a roller table through two rolling stands to a coiler, coils by the door.
// Along the west wall a mezzanine (offices, a control room over the line, a break room) on steel stairs, and a
// crane walkway at rail level above it. On the east side a lower fabrication annex under a sawtooth roof, with a
// raised loading dock along its front. Outside: silos and a conveyor gallery, a baghouse and two stacks, the docks.
// =====================================================================================================
const FD = { X0: -94, X1: -46, Z0: -63, Z1: 33, CX: -70, CZ: -15, EV: 20, RG: 24, MW: 5, MT: 26.2, MR: 27.2, FL: 0.4,
  AX1: -22, AZ1: 9, AEV: 10, ATH: 3.5, MZ: 4.9, CY: 15 };
FD.roofY = (x) => FD.EV + ((FD.X1 - FD.X0) / 2 - Math.abs(x - FD.CX)) * (FD.RG - FD.EV) / ((FD.X1 - FD.X0) / 2);
let FM = null;
function fmats(M, X) {
  if (FM) return FM;
  const tint = (m, hex, o = {}) => { const n = m.clone(); n.color.set(hex); Object.assign(n, o); return n; };
  const glow = (col, em, g) => { const m = new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 1, roughness: 0.5 }); m.userData.glow = g; return m; };
  FM = {
    oxide: tint(X.wall, 0x8e4f36, { metalness: 0.35, roughness: 0.55 }), // oxide-red ribbed cladding, the melt shop
    sand: tint(X.wall, 0xc9b593, { metalness: 0.3, roughness: 0.5 }), // sand ribbed cladding, the annex and the plant
    molten: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.15, 0.25) }), // liquid steel: always bright
    hot: glow(0x2a0c03, 0xff4808, [0.9, 1.5]), // a hot slab and strip, glowing orange
    bay: glow(0x222222, 0xfff1d6, [0.7, 3.2]), // high-bay lamp lenses
    blueP: new THREE.MeshStandardMaterial({ color: 0x3d5a73, roughness: 0.5, metalness: 0.4 }), // machine paint
  };
  return FM;
}
const V2 = (x, y) => new THREE.Vector2(x, y);
// a profile in (u, y), u along the building's +z, extruded t thick across x and placed at x (for side walls and wedges)
function sideShape(B, mat, pts, x, t) {
  const s = new THREE.Shape(pts.map(([u, y]) => V2(u, y))), g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.translate(0, 0, -t / 2); B.add(g, mat, x, 0, 0, -Math.PI / 2);
}
// a simple chair facing ry (local +z turned by ry), and its seat
function chair(B, M, mat, x, y, z, ry) {
  const s = Math.sin(ry), c = Math.cos(ry);
  B.box(0.5, 0.08, 0.5, mat, x, y + 0.42, z, ry); B.box(0.5, 0.55, 0.06, mat, x - s * 0.24, y + 0.5, z - c * 0.24, ry);
  B.cyl(0.03, 0.03, 0.42, M.steel, x, y, z, 6); B.box(0.5, 0.04, 0.06, M.steel, x, y + 0.02, z, ry); B.box(0.06, 0.04, 0.5, M.steel, x, y + 0.02, z, ry);
  B.seat(x, z, y + 0.46, ry, 'chair');
}

function foundryHall(ctx, kit, B, X, G) {
  const { M } = kit, F = fmats(M, X), S = steel(M, X), TY = FD.FL + 0.8, CR = 7.6 - 0.4 - (TY + 0.15);
  const { X0, X1, Z0, Z1, CX, CZ, EV, MW, MT, MR, FL, AX1, AZ1, AEV, ATH, MZ, CY, roofY } = FD;
  const AX0 = X1, T = 0.3, LEN = Z1 - Z0, HW = (X1 - X0) / 2, frames = []; for (let z = Z0; z <= Z1 + 0.01; z += 8) frames.push(z);
  // ---- floors: the hall and the annex on a slab a step up from the apron ----
  B.slab(X1 - X0 - 0.1, LEN - 0.1, 0.3, M.deck, CX, FL, CZ);
  B.slab(AX1 - AX0 + 0.05, AZ1 - Z0 - 0.1, 0.3, M.deck, (AX0 + AX1) / 2 - 0.05, FL, (Z0 + AZ1) / 2);
  for (const x of [-73, -59.5]) B.box(0.14, 0.012, LEN - 2, X.markY, x, FL, CZ); // walkway lines either side of the line
  B.box(16, 0.02, 0.8, X.hazard, CX, FL, Z1 - 0.6);
  // a precast plinth round the outside, 2.4 m
  B.box(0.3, 2.4, LEN + 0.6, M.concrete, X0 - 0.3, 0, CZ); B.box(0.3, 2.4, Z1 - AZ1, M.concrete, X1 + 0.3, 0, (Z1 + AZ1) / 2);
  B.box(0.3, 2.4, AZ1 - Z0, M.concrete, AX1 + 0.3, 0, (Z0 + AZ1) / 2); B.box(AX1 - X0 + 0.6, 2.4, 0.3, M.concrete, (X0 + AX1) / 2, 0, Z0 - 0.3);
  for (const [a, b] of [[X0 - 0.45, -78], [-62, X1 + 0.45]]) B.box(b - a, 2.4, 0.3, M.concrete, (a + b) / 2, 0, Z1 + 0.3);

  // ---- the melt shop's walls: oxide cladding, a ribbon of windows high up between the frames ----
  const ribbon = (n, z0) => Array.from({ length: n }, (_, k) => ({ u: 4 + k * 8, w: 5.6, h: 2.2, y0: 15.8, type: 'flat', z: z0 + 4 + k * 8 }));
  const wW = ribbon(12, Z0);
  B.wall(X0, Z0, X0, Z1, EV, T, F.oxide, 0, wW);
  const wE = ribbon(3, AZ1);
  B.wall(X1, AZ1, X1, Z1, EV, T, F.oxide, 0, [...wE, { u: 11, w: 1.4, h: 2.5, type: 'flat' }]); // a door to the dock yard
  const wU = ribbon(9, Z0).map((o) => ({ ...o, y0: o.y0 - 9.8 }));
  B.wall(X1, Z0, X1, AZ1, EV - 9.8, T, F.oxide, 9.8, wU, { solid: false }); // over the annex roof
  for (const [x, list] of [[X0, wW], [X1, [...wE, ...ribbon(9, Z0)]]]) for (const o of list) {
    B.box(0.06, 2.2, 5.6, M.cool, x, 15.8, o.z); B.box(0.5, 0.12, 6, M.darkAlu, x + Math.sign(x - CX) * 0.2, 15.65, o.z);
    for (const dz of [-1.4, 0, 1.4]) B.box(0.1, 2.2, 0.1, M.darkAlu, x + Math.sign(x - CX) * 0.16, 15.8, o.z + dz);
  }
  B.box(0.1, 2.5, 1.5, M.darkAlu, X1 + 0.18, 0, AZ1 + 11 + 1.55); B.box(1.0, 0.15, 2.0, M.darkAlu, X1 + 0.6, 2.75, AZ1 + 11); // the door leaf open, a canopy
  // the gables: an outline over the monitor, the front with the great door, both with a glazed band
  const gable = (z, door) => {
    const P = [[X0, 0], [X1, 0], [X1, EV], [CX + MW, roofY(CX + MW)], [CX + MW, MT], [CX, MR], [CX - MW, MT], [CX - MW, roofY(CX - MW)], [X0, EV]];
    const s = new THREE.Shape(P.map(([x, y]) => V2(x - CX, y)));
    const rect = (a, b, c, d) => new THREE.Path([V2(a - CX, b), V2(a - CX, d), V2(c - CX, d), V2(c - CX, b)]);
    if (door) s.holes.push(rect(-78, 0.02, -62, 14)); else s.holes.push(rect(-60.7, 0.02, -59.3, 2.5));
    s.holes.push(rect(CX - 4, MT - 2.6, CX + 4, MT - 0.6));
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }); g.translate(0, 0, -T / 2); B.add(g, F.oxide, CX, 0, z);
    B.box(8, 2.0, 0.06, M.cool, CX, MT - 2.6, z - Math.sign(z - CZ) * 0.1);
    for (let k = 0; k <= 4; k++) B.box(0.12, 2.0, 0.2, M.darkAlu, CX - 4 + k * 2, MT - 2.6, z);
  };
  gable(Z1, true); gable(Z0, false);
  B.solid((X0 - 78) / 2, Z1, 16, T, 0, EV); B.solid((X1 - 62) / 2, Z1, 16, T, 0, EV); B.solid(CX, Z1, 16, T, 0, EV + 8, 14);
  B.solid((X0 - 60.7) / 2, Z0, -60.7 - X0, T, 0, EV); B.solid((X1 - 59.3) / 2, Z0, X1 + 59.3, T, 0, EV); B.solid(-60, Z0, 1.4, T, 0, EV, 2.5);
  B.box(1.4, 2.5, 0.08, M.darkAlu, -60, 0, Z0 - 0.4); // a personnel door at the back, shut
  B.solid(-60, Z0 - 0.2, 1.4, 0.3, 0, 2.6);
  // the great door: two leaves parked beside the opening on a track, a frame round it, the sign over it
  B.box(36, 0.5, 0.45, M.steel, CX, 14.4, Z1 + 0.75);
  for (const sx of [-1, 1]) {
    const cx = CX + sx * 12.2;
    B.box(8.4, 14.2, 0.25, M.clad, cx, 0.1, Z1 + 0.5); B.box(8.4, 0.9, 0.3, X.hazard, cx, 0.1, Z1 + 0.5);
    for (let k = 1; k < 5; k++) B.box(8.4, 0.18, 0.32, M.darkAlu, cx, k * 2.85, Z1 + 0.5);
    for (const ex of [-4.15, 4.15]) B.box(0.16, 14.2, 0.34, M.darkAlu, cx + ex, 0.1, Z1 + 0.5);
    B.box(1.0, 14.3, 0.9, M.white, CX + sx * 8.5, 0, Z1 + 0.25); // the jambs
    B.box(0.4, 1.4, 0.5, X.hazard, CX + sx * 8.5, 0, Z1 + 0.85); B.solid(CX + sx * 8.5, Z1 + 0.4, 1.0, 1.0, 0, 14.3);
    B.add(new THREE.BoxGeometry(1.2, 0.6, 0.8), M.darkAlu, CX + sx * 14, 12.6, Z1 + 0.6, 0, 0.5); B.add(new THREE.PlaneGeometry(1.0, 0.4), X.flood, CX + sx * 14, 12.4, Z1 + 1.0, 0, 0.5); // wall packs
    B.solid(cx, Z1 + 0.5, 8.4, 0.4, 0, 14.4);
  }
  B.box(18, 1.0, 1.0, M.white, CX, 14, Z1 + 0.25);
  B.box(26, 3.6, 0.3, M.darkAlu, CX, 15.4, Z1 + 0.3);
  { const m = B.plain(new THREE.Mesh(new THREE.PlaneGeometry(25, 3.1), X.foundrySign)); m.position.set(CX, 17.2, Z1 + 0.47); }

  // ---- the roof: two pitches with a glazed monitor along the ridge ----
  for (const s of [-1, 1]) {
    const xa = CX + s * (HW + 0.5), xb = CX + s * MW, ya = EV - 0.5 * (FD.RG - EV) / HW, yb = roofY(xb), L = Math.hypot(xa - xb, yb - ya), a = Math.atan2(yb - ya, Math.abs(xa - xb));
    B.add(new THREE.BoxGeometry(L, 0.22, LEN + 1.0), X.roof, (xa + xb) / 2, (ya + yb) / 2 + 0.12, CZ, 0, 0, -s * a);
    B.box(0.6, 0.4, LEN + 1.2, X.copper, xa + s * 0.1, EV - 0.25, CZ); // the gutter
    // the monitor's sides: glazed louvres
    B.box(0.08, MT - yb, LEN - 0.4, X.sky, xb, yb, CZ);
    for (let z = Z0 + 2; z < Z1 - 1; z += 2) B.box(0.14, MT - yb, 0.12, M.darkAlu, xb + s * 0.05, yb, z);
    for (const y of [yb + 0.9, yb + 1.9]) B.box(0.16, 0.08, LEN - 0.4, M.darkAlu, xb + s * 0.05, y, CZ);
    const mL = Math.hypot(MW + 0.6, MR - MT), ma = Math.atan2(MR - MT, MW + 0.6);
    B.add(new THREE.BoxGeometry(mL, 0.2, LEN + 1.0), X.roof, CX + s * (MW + 0.6) / 2, (MT + MR) / 2 + 0.05, CZ, 0, 0, -s * ma);
    // purlins under the pitch and the monitor roof
    for (let k = 1; k < 7; k++) { const x = CX + s * (MW + (HW - MW) * k / 7); B.box(0.18, 0.3, LEN, M.steel, x, roofY(x) - 0.42, CZ); }
    for (let k = 1; k < 3; k++) { const x = CX + s * MW * k / 3; B.box(0.16, 0.25, LEN, M.steel, x, MT + (MR - MT) * (1 - k / 3) - 0.35, CZ); }
  }
  B.box(0.5, 0.2, LEN + 1.0, M.darkAlu, CX, MR + 0.05, CZ);
  for (let k = 0; k < 6; k++) { const z = Z0 + 8 + k * 16; B.cyl(0.9, 0.9, 1.4, M.alu, CX - 14, roofY(CX - 14) - 0.2, z, 14); B.cyl(1.2, 1.2, 0.2, M.darkAlu, CX - 14, roofY(CX - 14) + 1.4, z, 14); } // roof fans

  // ---- the steel frame inside: I-section columns, rafters with haunches, the monitor posts, wall girts ----
  const CW = X0 + 0.7, CE = X1 - 0.7; // column lines
  for (const z of frames) {
    for (const [s, x] of [[-1, CW], [1, CE]]) {
      ibeam(B, M.steel, x, z, FL, EV - FL - 0.5, 0.8, 0.5); B.solid(x, z, 0.8, 0.5, 0, EV);
      const xm = CX + s * MW;
      beam(B, M.steel, [x, EV - 0.6, z], [xm, roofY(xm) - 0.6, z], 0.9, 0.35);
      beam(B, M.steel, [x, EV - 3.2, z], [x - s * 3.5, roofY(x - s * 3.5) - 0.9, z], 0.35, 0.3); // haunch
      beam(B, M.steel, [xm, roofY(xm) - 0.6, z], [xm, MT, z], 0.4, 0.3);
      beam(B, M.steel, [xm, MT, z], [CX, MR - 0.35, z], 0.5, 0.3);
    }
    beam(B, M.steel, [CX - MW, MT - 0.2, z], [CX + MW, MT - 0.2, z], 0.3, 0.25); // the monitor's tie
  }
  for (const y of [6, 11]) for (const x of [X0 + 0.25, X1 - 0.25]) B.box(0.15, 0.25, LEN - 0.6, M.steel, x, y, CZ);
  // ---- the crane runways on brackets off the columns, and two overhead cranes ----
  const RW = X0 + 2.9, RE = X1 - 2.9; // runway girder lines
  for (const [x, cx] of [[RW, CW], [RE, CE]]) {
    B.box(0.6, 1.3, LEN - 0.6, M.steel, x, CY - 1.42, CZ); B.box(0.16, 0.12, LEN - 0.6, M.darkAlu, x, CY - 0.12, CZ);
    for (const z of frames) { B.box(Math.abs(x - cx) + 0.4, 0.6, 0.45, M.steel, (x + cx) / 2, CY - 2.1, z); beam(B, M.steel, [cx, CY - 5, z], [x, CY - 2.1, z], 0.3, 0.3); }
  }
  const crane = (z, hx, hookY, cab) => {
    for (const x of [RW, RE]) { B.box(0.6, 1.0, 6.4, M.darkAlu, x, CY, z); for (const dz of [-2.5, 2.5]) B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 12), M.steel, x, CY + 0.3, z + dz, 0, 0, Math.PI / 2); }
    for (const dz of [-1.3, 1.3]) { B.box(RE - RW + 0.6, 1.9, 0.75, M.paint, CX, CY + 0.6, z + dz); B.box(RE - RW + 0.4, 0.5, 0.77, X.hazard, CX, CY + 0.6, z + dz); }
    B.box(4.2, 1.5, 3.8, F.blueP, hx, CY + 2.5, z); B.add(new THREE.CylinderGeometry(0.6, 0.6, 3.0, 16), M.steel, hx, CY + 2.4, z, 0, 0, Math.PI / 2);
    for (const dx of [-0.35, 0.35]) for (const dz of [-0.25, 0.25]) rod(B, M.steel, [hx + dx, CY + 2.2, z + dz], [hx + dx, hookY + 0.9, z + dz], 0.025, 4);
    B.box(1.0, 1.1, 0.8, M.paint, hx, hookY, z); B.add(new THREE.TorusGeometry(0.32, 0.09, 6, 14, Math.PI * 1.4), M.steel, hx, hookY - 0.3, z, 0, 0, Math.PI * 0.8);
    if (cab) { B.box(2.2, 2.4, 2.2, M.darkAlu, RE - 2.0, CY - 1.8, z + 2.6); B.box(2.24, 1.2, 2.24, X.glazing, RE - 2.0, CY - 1.3, z + 2.6); B.box(0.6, 0.6, 0.6, M.darkAlu, RE - 2.0, CY - 0.6, z + 1.7); }
  };
  crane(-30, -66, 14.6, true); crane(14, -60, 7, false);
  // the ladle on the hook of the casting crane, pouring into the tundish
  { const lx = -66, lz = -30, ly = 9.7;
    B.lathe([[0.01, 0], [1.9, 0], [2.0, 0.15], [2.35, 3.2], [2.55, 3.4], [2.55, 3.6], [2.25, 3.6], [2.25, 3.3]], M.darkAlu, lx, ly, lz, 28);
    B.cyl(2.27, 2.27, 0.05, F.molten, lx, ly + 3.25, lz, 24);
    for (const sx of [-1, 1]) { B.box(0.3, 0.9, 0.9, M.steel, lx + sx * 2.5, ly + 2.2, lz); beam(B, M.steel, [lx + sx * 2.55, ly + 2.6, lz], [lx + sx * 0.4, 14.3, lz], 0.25, 0.6); }
    B.cyl(0.18, 0.18, 0.7, F.molten, lx, 9.0, lz, 8); }

  // ---- the melt shop: an electric arc furnace with its tapping ladle, and a ladle furnace ----
  { const ex = -66, ez = -52, top = FL + 2.8;
    B.box(11, 2.8, 10, M.concrete, ex, FL, ez); B.box(11.2, 0.15, 10.2, X.hazard, ex, top - 0.12, ez); B.solid(ex, ez, 11, 10, 0, top);
    B.cyl(3.8, 3.9, 3.0, M.darkAlu, ex, top, ez, 28);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; B.box(0.3, 2.6, 0.9, M.steel, ex + Math.cos(a) * 3.95, top + 0.2, ez + Math.sin(a) * 3.95, -a); } // cooling panels
    B.cyl(3.84, 3.84, 0.16, F.molten, ex, top + 3.0, ez, 28); // the glowing seam under the roof
    B.lathe([[3.95, 0], [3.95, 0.3], [3.3, 1.0], [1.6, 1.7], [1.4, 1.9], [0.01, 1.9]], M.steel, ex, top + 3.16, ez, 28);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.5, px = ex + Math.cos(a) * 0.95, pz = ez + Math.sin(a) * 0.95;
      B.cyl(0.28, 0.28, 7.2, MAT.black, px, top + 4.3, pz, 10); B.cyl(0.33, 0.33, 0.5, X.copper, px, top + 10.4, pz, 10);
      B.box(Math.abs(ex + 6.5 - px), 0.5, 0.6, X.copper, (px + ex + 6.5) / 2, top + 10.0 + k * 0.9, pz); }
    B.box(1.4, 13, 3.4, F.blueP, ex + 6.8, top, ez); B.solid(ex + 6.8, ez, 1.4, 3.4, 0, top + 13);
    pipe(B, M.alu, [[ex - 1.0, top + 5, ez - 1.2], [ex - 1.0, 17.5, ez - 4], [ex - 1.0, 17.5, Z0 - 0.4]], 1.0, 14); // the fume duct, out through the back wall
    // the tapping spout and the ladle on its transfer car, on rails toward the casting bay
    B.add(new THREE.BoxGeometry(0.9, 0.45, 2.4), M.darkAlu, ex + 2.5, top + 1.5, ez + 4.4, 0, 0.25);
    const lx = ex + 2.5, lz = ez + 7.4;
    for (const dx of [-1, 1]) B.box(0.14, 0.14, 12, M.steel, lx + dx, FL, ez + 11);
    B.box(3.2, 0.8, 4.0, F.blueP, lx, FL + 0.1, lz); B.solid(lx, lz, 3.4, 4.0, 0, FL + 3.4);
    B.lathe([[0.01, 0], [1.6, 0], [1.9, 2.2], [2.05, 2.4], [1.8, 2.4], [1.8, 2.15]], M.darkAlu, lx, FL + 0.9, lz, 24);
    B.cyl(1.81, 1.81, 0.05, F.molten, lx, FL + 3.0, lz, 20);
    { const m = B.plain(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 1.0, 8), F.molten)); m.position.set(lx, FL + 3.5, ez + 5.7); ctx.lamps.push({ m, flicker: true }); }
    B.box(3.2, 0.04, 4.2, F.hot, ex - 7.6, FL + 0.01, ez); // a slag patch, still hot
  }
  { const fx = -79, fz = -46; // the ladle furnace
    B.box(6.4, 1.2, 6.4, M.concrete, fx, FL, fz); B.solid(fx, fz, 6.4, 6.4, 0, 9);
    B.lathe([[0.01, 0], [2.0, 0], [2.4, 3.4], [2.5, 3.6]], M.darkAlu, fx, FL + 1.2, fz, 24);
    B.cyl(2.7, 2.7, 1.0, M.steel, fx, FL + 4.9, fz, 24); B.cyl(2.72, 2.72, 0.12, F.molten, fx, FL + 4.78, fz, 24);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, px = fx + Math.cos(a) * 0.7, pz = fz + Math.sin(a) * 0.7; B.cyl(0.2, 0.2, 4.6, MAT.black, px, FL + 5.9, pz, 8); B.box(Math.abs(fx - 4 - px), 0.4, 0.45, X.copper, (px + fx - 4) / 2, FL + 9.6 + k * 0.6, pz); }
    B.box(1.0, 11, 1.0, F.blueP, fx - 4, FL, fz); B.solid(fx - 4, fz, 1, 1, 0, 11);
  }
  // ---- the caster: a tower under the ladle, the tundish, a curved strand down to the roller table ----
  { const cx = -66, cz = -30, PY = 7.6;
    for (const [dx, dz] of [[-3.5, -3], [3.5, -3], [-3.5, 3], [3.5, 3]]) { B.box(0.5, PY, 0.5, F.blueP, cx + dx, FL, cz + dz); B.solid(cx + dx, cz + dz, 0.5, 0.5, 0, PY); }
    B.box(8, 0.35, 7, M.darkAlu, cx, PY - 0.35, cz); B.box(8.1, 0.12, 0.12, M.paint, cx, PY + 1.0, cz - 3.5); B.box(8.1, 0.12, 0.12, M.paint, cx, PY + 1.0, cz + 3.5);
    for (const dx of [-4, 4]) B.box(0.12, 0.12, 7, M.paint, cx + dx, PY + 1.0, cz);
    B.box(5, 1.2, 1.7, M.red2, cx, PY, cz); B.box(4.4, 0.05, 1.2, F.molten, cx, PY + 1.15, cz);
    const R = CR, pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI / 2; pts.push([cz + R - R * Math.cos(t), PY - 0.4 - R * Math.sin(t)]); }
    for (let i = 0; i < 10; i++) { const [za, ya] = pts[i], [zb, yb] = pts[i + 1];
      beam(B, F.hot, [cx, ya, za], [cx, yb, zb], 1.3, 0.25);
      for (const sx of [-1, 1]) beam(B, M.steel, [cx + sx * 0.95, ya, za], [cx + sx * 0.95, yb, zb], 0.25, 0.9); }
    B.solid(cx, cz + 2, 8, 9, 0, PY + 1.5);
  }
  // ---- the rolling line: a roller table, two rolling stands with their drives, a coiler ----
  { const lx = -66, z0 = -30 + CR, z1 = 25, ty = TY;
    for (const sx of [-1, 1]) B.box(0.3, 0.8, z1 - z0, M.steel, lx + sx * 1.3, FL, (z0 + z1) / 2);
    for (let z = z0 + 0.4; z < z1; z += 0.75) B.add(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 10), M.steel, lx, ty, z, 0, 0, Math.PI / 2);
    for (let z = z0 + 1; z < z1; z += 3) if (Math.abs(z + 5) > 2 && Math.abs(z - 3) > 2) B.box(1.2, 0.4, 0.3, M.darkAlu, lx + 1.9, FL, z); // drive motors along the table
    B.solid(lx, (z0 + z1) / 2, 3.0, z1 - z0, 0, ty + 0.3);
    B.box(1.7, 0.24, 9, F.hot, lx, ty + 0.16, -16); B.box(1.9, 0.07, 14, F.hot, lx, ty + 0.16, 13);
    for (const sz of [-5, 3]) {
      for (const sx of [-1, 1]) { B.box(1.3, 7.2, 2.6, F.blueP, lx + sx * 2.3, FL, sz); B.box(1.0, 0.5, 2.0, M.steel, lx + sx * 2.3, FL + 7.2, sz); }
      B.box(5.9, 1.3, 2.6, F.blueP, lx, FL + 7.2, sz);
      for (const [y, r] of [[ty - 0.26, 0.42], [ty + 0.68, 0.42], [ty + 1.95, 0.85]]) B.add(new THREE.CylinderGeometry(r, r, 3.4, 18), M.steel, lx, y, sz, 0, 0, Math.PI / 2);
      for (const y of [ty - 0.26, ty + 0.68]) rod(B, M.steel, [lx + 2.9, y, sz], [lx + 7.5, y, sz], 0.18, 10);
      B.box(3.0, 3.2, 3.0, M.white, lx + 8.8, FL, sz); B.box(3.1, 0.3, 3.1, X.copper, lx + 8.8, FL + 3.2, sz);
      B.add(new THREE.CylinderGeometry(1.3, 1.3, 3.2, 20), F.blueP, lx + 11.9, FL + 1.5, sz, 0, 0, Math.PI / 2);
      B.solid(lx, sz, 6, 2.6, 0, FL + 8.6); B.solid(lx + 9.6, sz, 6.4, 3.2, 0, FL + 3.5);
    }
    // the coiler at the end of the line, a hot coil on its mandrel
    B.box(4.4, 3.4, 4.4, F.blueP, lx, FL, z1 + 1.6); B.add(new THREE.CylinderGeometry(1.15, 1.15, 1.9, 24), F.hot, lx + 3.2, FL + 1.7, z1 + 1.6, 0, 0, Math.PI / 2);
    B.add(new THREE.CylinderGeometry(0.4, 0.4, 2.0, 12), MAT.black, lx + 3.25, FL + 1.7, z1 + 1.6, 0, 0, Math.PI / 2);
    B.solid(lx + 1.0, z1 + 1.6, 6.6, 4.4, 0, FL + 3.4);
  }
  // coils and plate stacks by the door, a pulpit post by the line
  for (const [x0, z0, n] of [[-53.5, 11.5, 4], [-53.5, 22, 5]]) for (let i = 0; i < n; i++) for (const dx of [0, 2.4]) {
    const x = x0 + dx, z = z0 + i * 1.75; B.box(1.8, 0.35, 1.4, M.darkAlu, x, FL, z); B.add(new THREE.CylinderGeometry(0.85, 0.85, 1.3, 22), M.steel, x, FL + 1.1, z, 0, Math.PI / 2);
    B.add(new THREE.CylinderGeometry(0.3, 0.3, 1.32, 10), MAT.black, x, FL + 1.1, z, 0, Math.PI / 2);
  }
  B.solid(-52.3, 14.1, 4.4, 7.2, 0, FL + 2); B.solid(-52.3, 25.5, 4.4, 9, 0, FL + 2);
  for (const [x, z] of [[-80, 27], [-80, 21]]) { for (let k = 0; k < 7; k++) B.box(3.2 - (k % 2) * 0.1, 0.12, 4.5, k % 3 ? M.steel : M.darkAlu, x, FL + 0.2 + k * 0.13, z); for (const dz of [-1.6, 1.6]) B.box(3.4, 0.2, 0.25, M.wood, x, FL, z + dz); B.solid(x, z, 3.4, 4.5, 0, FL + 1.2); }

  // ---- high-bay lamps under the rafters, and two lamps (the hall's light and the furnace's glow) ----
  for (const x of [-82, -58]) for (let k = 0; k < 12; k++) { const z = Z0 + 4 + k * 8, y = 18.2;
    B.cyl(0.55, 0.28, 0.6, M.darkAlu, x, y, z, 12); B.cyl(0.5, 0.5, 0.04, F.bay, x, y - 0.04, z, 12); rod(B, M.steel, [x, y + 0.6, z], [x, roofY(x) - 0.6, z], 0.02, 4); }
  for (let k = 0; k < 6; k++) { const z = Z0 + 8 + k * 16; B.cyl(0.6, 0.3, 0.6, M.darkAlu, CX, 22.6, z, 12); B.cyl(0.55, 0.55, 0.04, F.bay, CX, 22.56, z, 12); }
  B.light(CX, 17.5, -8, 0xfff0dc, 1100, 450, 85, 0);
  B.light(-60, 7, -48, 0xff7a2a, 420, 160, 30, 0);

  // ---- the mezzanine along the west wall: offices under it, a control room and a break room on it ----
  const MX0 = X0 + 0.15, MX1 = -84, MZ0 = -31, MZ1 = 17, OX = -86.5; // the deck, the office fronts
  B.box(OX - MX0, MZ - 0.3 - FL, MZ1 - MZ0, M.white, (MX0 + OX) / 2, FL, (MZ0 + MZ1) / 2); B.solid((MX0 + OX) / 2, (MZ0 + MZ1) / 2, OX - MX0, MZ1 - MZ0, 0, MZ - 0.45);
  for (let z = MZ0 + 3; z < MZ1; z += 6) { // office fronts: a window and a door each
    B.box(0.06, 1.4, 3.2, M.cool, OX + 0.02, FL + 1.0, z - 0.6); B.box(0.1, 0.1, 3.3, M.darkAlu, OX + 0.04, FL + 2.4, z - 0.6);
    B.box(0.08, 2.2, 1.0, M.darkAlu, OX + 0.03, FL, z + 1.9); B.box(0.04, 0.15, 0.6, X.strip, OX + 0.05, FL + 2.35, z + 1.9);
  }
  B.slab(MX1 - MX0, MZ1 - MZ0, 0.3, M.concrete, (MX0 + MX1) / 2, MZ, (MZ0 + MZ1) / 2);
  B.box(0.3, 0.5, MZ1 - MZ0, M.steel, MX1 - 0.15, MZ - 0.8, (MZ0 + MZ1) / 2); B.box(0.06, 0.3, MZ1 - MZ0, X.copper, MX1 + 0.01, MZ - 0.3, (MZ0 + MZ1) / 2);
  for (const z of [MZ0 + 0.3, -22.7, -14.7, -6.7, 1.3, 9.3, MZ1 - 0.3]) { ibeam(B, M.steel, MX1 - 0.3, z, FL, MZ - 0.8 - FL, 0.3, 0.3); B.solid(MX1 - 0.3, z, 0.35, 0.35, 0, MZ - 0.5); }
  for (let z = MZ0 + 4; z < MZ1; z += 8) B.box(0.12, 0.06, 6, X.strip, MX1 - 1, MZ - 0.33, z); // lights under the deck's edge
  inLine(B, S, { x: -90, z: MZ1, ry: Math.PI, y0: FL, y1: MZ, w: 1.4 });
  inLine(B, S, { x: -90, z: MZ0, ry: 0, y0: FL, y1: MZ, w: 1.4 });
  rails(B, S, [[MX0, MZ1], [-90.75, MZ1]], MZ); rails(B, S, [[-89.25, MZ1], [MX1, MZ1], [MX1, MZ0], [-89.25, MZ0]], MZ); rails(B, S, [[-90.75, MZ0], [MX0, MZ0]], MZ);
  // the control room over the line: glass toward the hall, doors at both ends
  const RZ0 = -7, RZ1 = 9, RH = 3.4;
  for (const z of [RZ0, RZ1]) B.wall(MX0, z, OX, z, RH, 0.15, F.sand, MZ, [{ u: 5.4, w: 1.1, h: 2.2, type: 'flat' }]);
  B.box(0.15, 1.0, RZ1 - RZ0, F.sand, OX, MZ, (RZ0 + RZ1) / 2); B.box(0.04, RH - 1.0, RZ1 - RZ0, X.glazing, OX, MZ + 1.0, (RZ0 + RZ1) / 2);
  for (let z = RZ0; z <= RZ1; z += 2) B.box(0.1, RH - 1.0, 0.1, M.darkAlu, OX, MZ + 1.0, z);
  B.solid(OX, (RZ0 + RZ1) / 2, 0.2, RZ1 - RZ0, 0, MZ + RH, MZ - 0.2);
  B.box(OX - MX0 + 0.3, 0.3, RZ1 - RZ0 + 0.3, M.darkAlu, (MX0 + OX) / 2, MZ + RH, (RZ0 + RZ1) / 2);
  for (const z of [-3, 5]) B.box(1.6, 0.05, 0.4, X.strip, -90.2, MZ + RH - 0.06, z);
  for (const z of [-4, 1, 6]) { // consoles at the glass, a chair at each, screens on the back wall
    B.box(0.9, 0.8, 3.2, M.darkAlu, OX - 0.6, MZ, z); B.add(new THREE.BoxGeometry(0.05, 0.5, 2.8), M.screen, OX - 0.75, MZ + 1.05, z, 0, 0, 0.35);
    B.solid(OX - 0.6, z, 0.9, 3.2, 0, MZ + 0.9, MZ - 0.2);
    for (const dz of [-0.8, 0.8]) chair(B, M, M.darkAlu, OX - 1.75, MZ, z + dz, Math.PI / 2);
  }
  B.box(0.05, 1.6, 9, M.screen, MX0 + 0.05, MZ + 1.2, 1); B.box(0.08, 1.8, 9.2, M.darkAlu, MX0 + 0.02, MZ + 1.1, 1);
  B.box(1.6, 0.75, 2.4, M.white, -91, MZ, 1); B.box(1.7, 0.05, 2.5, M.darkWood, -91, MZ + 0.75, 1); B.solid(-91, 1, 1.6, 2.4, 0, MZ + 0.8, MZ - 0.2); // the shift desk
  chair(B, M, M.darkAlu, -92.3, MZ, 1, Math.PI / 2);
  // the break room at the north end: two tables with benches, a counter, vending machines
  for (const tz of [11.4, 14.6]) {
    B.box(2.6, 0.05, 0.9, M.darkWood, -88.6, MZ + 0.74, tz); B.box(0.1, 0.72, 0.6, M.steel, -88.6, MZ, tz); B.solid(-88.6, tz, 2.6, 0.9, 0, MZ + 0.8, MZ - 0.2);
    for (const [dz, ry] of [[-0.75, 0], [0.75, Math.PI]]) { B.box(2.4, 0.06, 0.36, M.wood, -88.6, MZ + 0.42, tz + dz); for (const dx of [-1, 1]) B.box(0.06, 0.42, 0.3, M.steel, -88.6 + dx, MZ, tz + dz); B.seatRow(-89.8, tz + dz, -87.4, tz + dz, MZ + 0.48, ry, 0.6); }
  }
  for (const [z, mat] of [[10.6, M.red2], [12.0, F.blueP]]) { B.box(0.9, 1.9, 1.0, mat, MX0 + 0.5, MZ, z); B.box(0.04, 1.0, 0.6, M.screen, MX0 + 0.97, MZ + 0.7, z); B.solid(MX0 + 0.5, z, 0.9, 1.0, 0, MZ + 1.9, MZ - 0.2); }
  B.box(0.7, 0.9, 3.2, M.white, MX0 + 0.4, MZ, 14.6); B.box(0.75, 0.05, 3.3, M.darkWood, MX0 + 0.4, MZ + 0.9, 14.6); B.solid(MX0 + 0.4, 14.6, 0.7, 3.2, 0, MZ + 1, MZ - 0.2);
  for (const z of [11.5, 14.5]) B.box(1.2, 0.05, 0.3, X.strip, -89, 13.4, z);
  // the offices at the south end: desks with chairs, a bench at the rail to look over the hall
  for (const z of [-27, -22.5, -18, -13.5]) { B.box(1.6, 0.05, 0.8, M.white, -88.6, MZ + 0.74, z); for (const dx of [-0.7, 0.7]) B.box(0.05, 0.72, 0.7, M.steel, -88.6 + dx, MZ, z); B.box(0.05, 0.4, 0.6, M.screen, -88.95, MZ + 0.8, z);
    B.solid(-88.6, z, 1.6, 0.8, 0, MZ + 0.8, MZ - 0.2); chair(B, M, M.darkAlu, -87.6, MZ, z, -Math.PI / 2); }
  B.box(0.4, 0.06, 3.0, M.wood, MX1 - 0.9, MZ + 0.42, -20); for (const dz of [-1.3, 1.3]) B.box(0.36, 0.42, 0.06, M.steel, MX1 - 0.9, MZ, -20 + dz);
  B.seatRow(MX1 - 0.9, -21.5, MX1 - 0.9, -18.5, MZ + 0.48, Math.PI / 2, 0.6);
  // ---- the crane walkway at rail level along the west wall, and the stair up to it from the mezzanine ----
  const WX0 = MX0, WX1 = RW - 0.35, WZ0 = -11.5, WZ1 = 31, SX = WX1 - 0.65;
  inLine(B, S, { x: SX, z: WZ0, ry: 0, y0: MZ, y1: CY, w: 1.2 });
  B.slab(WX1 - WX0, WZ1 - WZ0, 0.2, X.grate, (WX0 + WX1) / 2, CY, (WZ0 + WZ1) / 2);
  rails(B, S, [[WX1, WZ0], [WX1, WZ1], [WX0, WZ1]], CY); rails(B, S, [[WX0, WZ0], [SX - 0.65, WZ0]], CY);
  for (let k = 0; k < 6; k++) B.box(0.1, 0.06, 4, X.strip, WX1 - 0.2, CY + 2.8, WZ0 + 4 + k * 7);

  // ---- the fabrication annex: sawtooth roof, columns, bays with a cutting table, a press, welding booths ----
  B.wall(AX0, Z0, AX1, Z0, AEV, T, F.sand); B.wall(AX0, AZ1, AX1, AZ1, AEV, T, F.sand, 0, [-40, -34, -28].map((x) => ({ u: x - AX0, w: 3.6, h: 4.4, y0: FL + 1.2, type: 'flat', door: true })));
  const prof = [[Z0, 0], [AZ1, 0], [AZ1, AEV + ATH]]; for (let z = AZ1 - 8; z >= Z0; z -= 8) prof.push([z, AEV], [z, AEV + ATH]); prof.pop();
  sideShape(B, F.sand, prof, AX1, T); B.solid(AX1, (Z0 + AZ1) / 2, T, AZ1 - Z0, 0, AEV);
  for (let za = Z0; za < AZ1 - 0.1; za += 8) {
    const zb = za + 8, L = Math.hypot(8, ATH), a = Math.atan2(ATH, 8), cx = (AX0 + AX1) / 2, w = AX1 - AX0;
    B.add(new THREE.BoxGeometry(w + 0.6, 0.2, L + 0.2), X.roof, cx, AEV + ATH / 2 + 0.1, (za + zb) / 2, 0, -a);
    B.box(w, ATH, 0.06, X.sky, cx, AEV, zb - 0.1);
    for (let x = AX0 + 2; x < AX1; x += 2) B.box(0.1, ATH, 0.14, M.darkAlu, x, AEV, zb - 0.08);
    B.box(w + 0.6, 0.35, 0.5, M.darkAlu, cx, AEV - 0.1, za + 0.1); // the valley gutter, the truss's bottom chord
    B.box(w, 0.25, 0.25, M.steel, cx, AEV - 0.5, zb - 0.2); B.box(w, 0.25, 0.25, M.steel, cx, AEV + ATH - 0.2, zb - 0.2);
    for (let x = AX0 + 1; x < AX1 - 1; x += 3) beam(B, M.steel, [x, AEV - 0.3, zb - 0.2], [x + 1.5, AEV + ATH - 0.1, zb - 0.2], 0.15);
    for (let x = AX0 + 4; x < AX1 - 2; x += 6) { B.box(0.25, 0.06, 4.5, X.strip, x, AEV - 1.0, za + 4); rod(B, M.steel, [x, AEV - 0.95, za + 4], [x, AEV + ATH * 0.5, za + 4], 0.015, 4); }
    ibeam(B, M.steel, AX1 - 0.6, zb, FL, AEV - FL, 0.6, 0.4); B.solid(AX1 - 0.6, zb, 0.6, 0.4, 0, AEV);
  }
  // the dock strip inside the front wall at truck-bed height, a ramp down to the floor
  const DY = FL + 1.2, RX = -26, RWd = 3.6;
  B.slab(AX1 - AX0 - 0.6, 6, 1.2, M.concrete, (AX0 + AX1) / 2, DY, AZ1 - 3.15);
  B.box(AX1 - AX0 - 0.6, 0.02, 0.3, X.hazard, (AX0 + AX1) / 2, DY, AZ1 - 6.0);
  sideShape(B, M.concrete, [[AZ1 - 6.15 - 8, FL], [AZ1 - 6.15, FL], [AZ1 - 6.15, DY]], RX, RWd); // the ramp
  B.ramp(RX, AZ1 - 6.15 - 4, RWd, 8, 0, FL, DY);
  for (const sx of [-1, 1]) { const xr = RX + sx * (RWd / 2 + 0.05), za = AZ1 - 6.15 - 8, zb = AZ1 - 6.15; rod(B, M.paint, [xr, FL + 1.0, za], [xr, DY + 1.0, zb], 0.03, 6); for (let t = 0; t <= 1.001; t += 0.25) B.cyl(0.025, 0.025, 1.0, M.paint, xr, FL + (DY - FL) * t, za + 8 * t, 6); B.solid(RX + sx * (RWd / 2 + 0.05), AZ1 - 6.15 - 3, 0.1, 6, 0, FL + 1.6, FL + 0.2); }
  rails(B, S, [[AX0 + 0.3, AZ1 - 6.2], [RX - RWd / 2, AZ1 - 6.2]], DY); rails(B, S, [[RX + RWd / 2, AZ1 - 6.2], [AX1 - 0.3, AZ1 - 6.2]], DY);
  for (const x of [-37, -31]) { B.box(1.6, 1.2, 1.2, M.wood, x, DY, AZ1 - 3); B.box(1.2, 1.0, 1.0, M.white, x, DY + 1.2, AZ1 - 3); B.solid(x, AZ1 - 3, 1.6, 1.2, 0, DY + 2.2); } // pallets waiting
  // bay 1: a plasma cutting table under a gantry
  { const x = -34, z = -51; B.box(4.5, 0.8, 9, M.darkAlu, x, FL, z); B.box(4.3, 0.06, 8.8, X.grate, x, FL + 0.8, z); B.box(3.8, 0.04, 6, M.steel, x, FL + 0.86, z - 1);
    for (const sx of [-1, 1]) B.box(0.3, 2.2, 0.4, M.paint, x + sx * 2.5, FL + 0.8, z + 1.5); B.box(5.4, 0.4, 0.5, M.paint, x, FL + 3.0, z + 1.5); B.box(0.5, 0.9, 0.6, M.darkAlu, x - 0.5, FL + 2.2, z + 1.5);
    B.solid(x, z, 5.4, 9, 0, FL + 3.4); }
  // bay 2: a press brake and steel stock on racks
  { const x = -30, z = -34; B.box(6, 1.0, 1.6, F.blueP, x, FL, z); for (const sx of [-1, 1]) B.box(0.8, 3.6, 1.8, F.blueP, x + sx * 2.8, FL, z); B.box(6.4, 1.2, 1.4, F.blueP, x, FL + 2.6, z); B.box(5.6, 0.3, 0.3, M.steel, x, FL + 1.3, z);
    B.solid(x, z, 6.4, 1.8, 0, FL + 3.8);
    for (let k = 0; k < 4; k++) { B.box(7, 0.35, 0.3, M.steel, -40, FL + 0.6 + k * 0.4, -38 + (k % 2) * 0.4); } for (const dx of [-3, 0, 3]) B.box(0.2, 2.0, 1.6, M.paint, -40 + dx, FL, -37.8); B.solid(-40, -37.8, 7, 1.6, 0, FL + 2); }
  // bay 3: welding booths with curtains along the east wall, a bench in each
  for (const z of [-24, -17, -10]) {
    for (const dz of [-2.8, 2.8]) B.box(4, 2.2, 0.05, M.paint, AX1 - 2.6, FL + 0.2, z + dz);
    B.box(2.2, 0.9, 1.0, M.darkAlu, AX1 - 1.6, FL, z); B.box(0.6, 0.9, 0.6, M.red2, AX1 - 3.4, FL, z + 1.6); B.solid(AX1 - 1.6, z, 2.2, 1.0, 0, FL + 1);
    for (const dz of [-2.8, 2.8]) B.solid(AX1 - 2.6, z + dz, 4, 0.2, 0, FL + 2.4);
    B.box(0.1, 0.1, 5.6, M.steel, AX1 - 4.6, FL + 2.4, z);
  }
  // fabricated sections waiting to go out
  for (let k = 0; k < 3; k++) { B.box(1.2, 0.9, 10, M.white, -38 + k * 2, FL + 0.3, -18); B.box(1.0, 0.3, 0.6, M.wood, -38 + k * 2, FL, -22); B.box(1.0, 0.3, 0.6, M.wood, -38 + k * 2, FL, -14); }
  B.solid(-36, -18, 6.2, 10, 0, FL + 1.3);

  // ---- the rooms: upper storeys first, then the hall (not under the mezzanine) and the annex ----
  B.zone((WX0 - 80) / 2, (WZ0 - 4.5 + WZ1) / 2, -80 - WX0, WZ1 - WZ0 + 4.5, EV - 0.7, 0, 'The Foundry · crane walkway', 3.2, CY);
  B.zone((MX0 + OX) / 2, (RZ0 + RZ1) / 2, OX - MX0 - 0.2, RZ1 - RZ0 - 0.2, MZ + RH - 0.15, 0, 'The Foundry · control room', 2.4, MZ);
  B.zone((MX0 + MX1) / 2, (MZ0 + MZ1) / 2, MX1 - MX0, MZ1 - MZ0, CY - 0.8, 0, 'The Foundry · mezzanine', 3.5, MZ);
  B.zone((MX1 + X1 - 0.15) / 2, CZ, X1 - 0.15 - MX1, LEN - 0.3, EV - 0.8, 0, 'The Foundry', 8);
  for (const [z0, z1] of [[MZ1, Z1 - 0.15], [Z0 + 0.15, MZ0]]) B.zone((MX0 + MX1) / 2, (z0 + z1) / 2, MX1 - MX0, z1 - z0, EV - 0.8, 0, 'The Foundry', 6);
  B.zone((AX0 + AX1 - 0.3) / 2, (Z0 + AZ1) / 2, AX1 - AX0, AZ1 - Z0 - 0.3, AEV - 0.4, 0, 'The Foundry · fabrication', 5);
  // the rover's coarse circles
  for (const z of [-40, -15, 10]) circle(ctx, B, CX, z, 26, EV + 7);
  for (const z of [-48, -27, -6]) circle(ctx, B, -34, z, 14, AEV + ATH);
}

// ---------- the yard round the hall: the loading dock, silos and their conveyors, a baghouse and two stacks ----------
function foundryYard(ctx, kit, B, X, G) {
  const { M } = kit, F = fmats(M, X), S = steel(M, X);
  const { X0, X1, Z0, FL, AX1, AZ1, AEV } = FD, AX0 = X1, DY = FL + 1.2;
  // ---- the loading dock along the annex front: platform, seals, bumpers, a canopy, trailers backed up to it ----
  const PZ1 = AZ1 + 4.2;
  B.slab(AX1 - AX0 - 0.6, PZ1 - AZ1 - 0.15, DY - G + 0.1, M.concrete, (AX0 + AX1) / 2, DY, (AZ1 + 0.15 + PZ1) / 2);
  B.box(AX1 - AX0 - 0.6, 0.02, 0.3, X.hazard, (AX0 + AX1) / 2, DY, PZ1 - 0.2);
  B.box(AX1 - AX0 + 1, 0.35, 5.6, M.darkAlu, (AX0 + AX1) / 2, 7.2, AZ1 + 2.8); B.box(AX1 - AX0 + 1, 0.2, 0.25, X.copper, (AX0 + AX1) / 2, 7.2, AZ1 + 5.6);
  for (let x = AX0 + 1; x <= AX1 - 1 + 0.01; x += (AX1 - AX0 - 2) / 3) rod(B, M.steel, [x, 9.4, AZ1 + 0.2], [x, 7.5, AZ1 + 5.0], 0.05, 6);
  for (const x of [-40, -34, -28]) {
    for (const sx of [-1, 1]) B.box(0.5, 4.8, 0.6, MAT.black, x + sx * 2.05, DY, AZ1 + 0.4); B.box(4.6, 0.6, 0.6, MAT.black, x, DY + 4.4, AZ1 + 0.4);
    for (const sx of [-1, 1]) { B.box(0.3, 0.5, 0.3, MAT.black, x + sx * 1.2, DY - 0.6, PZ1 + 0.1); B.solid(x + sx * 1.2, PZ1 + 0.1, 0.3, 0.3, 0, DY); }
    B.box(2.2, 0.03, 2.4, X.grate, x, DY, PZ1 - 1.3); // the leveller
    B.add(new THREE.BoxGeometry(0.8, 0.3, 0.4), M.darkAlu, x + 2.6, 6.6, AZ1 + 0.4, 0, 0.6); B.add(new THREE.PlaneGeometry(0.7, 0.26), X.flood, x + 2.6, 6.45, AZ1 + 0.62, 0, 0.6);
  }
  B.box(3.6, 4.4, 0.12, M.clad, -34, DY, AZ1 - 0.05); for (let k = 1; k < 9; k++) B.box(3.6, 0.05, 0.16, M.darkAlu, -34, DY + k * 0.5, AZ1 - 0.05); // the middle door shut
  B.solid(-34, AZ1, 3.6, 0.3, 0, DY + 4.4);
  { const n = Math.max(2, Math.round((DY - G) / 0.18)), L = n * 0.29; B.staircase({ ...S, plan: 'straight', x: AX1 - 0.5 + L, z: AZ1 + 2.2, ry: -Math.PI / 2, y0: G, y1: DY, w: 1.3 }); }
  rails(B, S, [[AX0 + 0.3, AZ1 + 0.4], [AX0 + 0.3, PZ1 - 0.1]], DY);
  for (const x of [-40, -28]) { // a semi-trailer and its tractor
    const z0 = PZ1 + 0.3, z1 = z0 + 12.5;
    B.box(2.5, 2.9, 12.5, M.white, x, 1.35, (z0 + z1) / 2); B.box(2.52, 0.3, 12.5, X.copper, x, 1.35, (z0 + z1) / 2); B.box(2.0, 0.4, 12, M.darkAlu, x, 0.95, (z0 + z1) / 2);
    for (const dz of [1.2, 2.5]) for (const sx of [-1, 1]) B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 14), MAT.black, x + sx * 1.0, G + 0.5, z0 + dz, 0, 0, Math.PI / 2);
    B.box(2.5, 1.0, 5.2, M.darkAlu, x, G + 0.4, z1 + 2.2); B.box(2.5, 2.8, 2.2, M.red2, x, G + 1.0, z1 + 3.6); B.box(2.4, 0.9, 0.06, M.glass, x, G + 2.6, z1 + 4.72);
    for (const dz of [0.5, 3.8]) for (const sx of [-1, 1]) B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 14), MAT.black, x + sx * 1.05, G + 0.5, z1 + dz, 0, 0, Math.PI / 2);
    B.solid(x, (z0 + z1 + 4.7) / 2, 2.6, z1 + 4.7 - z0, 0, G + 4.3); circle(ctx, B, x, (z0 + z1 + 4.7) / 2, 8, G + 4.3);
  }
  // a bench by the door into the hall, out of the way of the trucks
  B.box(0.45, 0.06, 2.2, M.wood, X1 + 0.9, G + 0.44, AZ1 + 17); for (const dz of [-0.9, 0.9]) B.box(0.4, 0.44, 0.08, M.steel, X1 + 0.9, G, AZ1 + 17 + dz);
  B.seatRow(X1 + 0.9, AZ1 + 16, X1 + 0.9, AZ1 + 18, G + 0.48, Math.PI / 2, 0.6, 'bench'); B.solid(X1 + 0.9, AZ1 + 17, 0.5, 2.2, 0, G + 0.5);

  // ---- the silos west of the hall, a bucket elevator, a gallery over their tops and one down into the hall ----
  const SXc = -110, SR = 4.6, SH = 24, SB = 3;
  const sil = [-52, -40, -28, -16];
  for (const z of sil) {
    B.cyl(SR + 0.3, SR + 0.3, SB, M.concrete, SXc, G, z, 28); B.cyl(SR, SR, SH, F.sand, SXc, G + SB, z, 32);
    for (const y of [8, 15, 22]) B.cyl(SR + 0.06, SR + 0.06, 0.25, M.darkAlu, SXc, G + SB + y, z, 32);
    B.lathe([[SR + 0.2, 0], [SR * 0.25, 2.6], [0.6, 2.8], [0.01, 2.8]], M.alu, SXc, G + SB + SH, z, 32);
    for (let y = G + 2; y < G + SB + SH; y += 0.5) B.box(0.04, 0.04, 0.5, M.steel, SXc + SR + 0.3, y, z); // the ladder
    B.solid(SXc, z, 2 * SR + 0.6, 2 * SR + 0.6, 0); circle(ctx, B, SXc, z, SR + 0.4, G + SB + SH + 3);
  }
  const GY = G + SB + SH + 3.4, EZ = -64; // the gallery's floor, the elevator
  beam(B, F.sand, [SXc, GY, EZ], [SXc, GY, sil[3] - 2], 2.4, 2.6); B.box(2.5, 0.2, sil[3] - 2 - EZ, M.darkAlu, SXc, GY + 1.3, (EZ + sil[3] - 2) / 2);
  for (let i = 0; i < 3; i++) { const z = (sil[i] + sil[i + 1]) / 2; for (const sx of [-1, 1]) beam(B, M.steel, [SXc + sx * 1.1, GY - 1.2, z], [SXc + sx * 2.8, G + SB + SH, z + 0.01], 0.2); }
  B.box(3.4, GY + 3 - G, 3.4, X.orange, SXc, G, EZ); B.box(4.6, 3.4, 4.6, F.sand, SXc, GY, EZ); B.box(4.8, 0.3, 4.8, M.darkAlu, SXc, GY + 3.4, EZ);
  for (let y = G + 2; y < GY; y += 6) B.box(3.6, 0.15, 3.6, M.darkAlu, SXc, y, EZ);
  B.solid(SXc, EZ, 3.6, 3.6, 0); circle(ctx, B, SXc, EZ, 3, GY + 4);
  B.box(5, 2.2, 4, M.darkAlu, SXc, G, EZ - 4.5); B.lathe([[2.2, 0], [0.5, -1.6]].reverse().map(([r, y]) => [r, y + 1.6]), M.steel, SXc, G + 2.2, EZ - 4.5, 4); B.solid(SXc, EZ - 4.5, 5, 4, 0, G + 3.8); // the truck hopper
  // the charging gallery: from the elevator head down to the melt shop's west wall
  { const a = [SXc + 1.5, GY + 1.2, EZ + 1], b = [X0 - 0.4, 17.0, -55];
    beam(B, F.sand, a, b, 2.2, 2.2);
    for (let t = 0.25; t < 0.95; t += 0.25) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 1.2, z = a[2] + (b[2] - a[2]) * t;
      for (const sx of [-1, 1]) beam(B, M.steel, [x, G, z + sx * 1.6], [x, y, z + sx * 0.9], 0.3); beam(B, M.steel, [x, y, z - 0.9], [x, y, z + 0.9], 0.25);
      B.solid(x, z, 0.5, 3.4, 0); }
  }
  // ---- the baghouse behind the melt shop, its fan, and two stacks ----
  const BX = -68, BZ = -84;
  for (const dx of [-8, -2.7, 2.7, 8]) for (const dz of [-4, 4]) { B.box(0.5, 7, 0.5, M.steel, BX + dx, G, BZ + dz); B.solid(BX + dx, BZ + dz, 0.5, 0.5, 0, G + 7); }
  for (const dx of [-5.4, 0, 5.4]) B.add(new THREE.ConeGeometry(3.6, 3.2, 4, 1), M.steel, BX + dx, G + 5.4, BZ, Math.PI / 4, Math.PI);
  B.box(17, 9, 9, F.sand, BX, G + 7, BZ); B.box(17.4, 0.4, 9.4, M.darkAlu, BX, G + 16, BZ);
  for (let k = 0; k < 6; k++) B.box(0.5, 0.6, 9.2, M.alu, BX - 7 + k * 2.8, G + 16.4, BZ);
  pipe(B, M.alu, [[-67, 17.5, Z0 - 0.4], [-67, 17.5, BZ + 5], [-67, G + 16.4, BZ + 5]].map(([x, y, z]) => [x, y, z]), 1.0, 14);
  B.box(5, 4, 4, F.blueP, BX - 13, G, BZ); B.add(new THREE.CylinderGeometry(1.8, 1.8, 2.2, 20), M.steel, BX - 13, G + 4.6, BZ, 0, 0, Math.PI / 2);
  pipe(B, M.alu, [[BX - 8.5, G + 10, BZ], [BX - 13, G + 10, BZ], [BX - 13, G + 6, BZ]], 0.9, 12);
  pipe(B, M.alu, [[BX - 15.5, G + 3, BZ], [BX - 19, G + 3, BZ]], 0.9, 12);
  B.solid(BX - 13, BZ, 5, 4, 0, G + 6); B.solid(BX, BZ, 17, 9, 0, G + 17, G + 6.5);
  const stack = (x, z, h, r0, r1) => {
    B.box(r0 * 2 + 2, 1.2, r0 * 2 + 2, M.concrete, x, G - 0.2, z); B.cyl(r0, r1, h, M.steel, x, G + 1, z, 24);
    for (let k = 0; k < 4; k++) { const y = h - 9 + k * 2.2, r = r0 + (r1 - r0) * (y / h); B.cyl(r + 0.03, r + 0.03 - 0.02, 2.2, k % 2 ? M.white : X.orange, x, G + 1 + y, z, 24); }
    const yr = h * 0.82, rr = r0 + (r1 - r0) * 0.82; B.cyl(rr + 1.2, rr + 1.2, 0.25, X.grate, x, G + 1 + yr, z, 24);
    B.cyl(r1 + 0.1, r1 + 0.1, 0.6, MAT.black, x, G + 1 + h, z, 24);
    for (let y = G + 2; y < G + 1 + yr; y += 0.5) B.box(0.04, 0.04, 0.5, M.steel, x + r0 + 0.25 - (r0 - r1) * (y / h), y, z);
    beacon(ctx, B, x + r1 + 0.2, G + 1 + h + 0.4, z, x * 0.01, 0.45);
    B.solid(x, z, r0 * 2 + 2, r0 * 2 + 2, 0, G + 1); B.solid(x, z, r0 * 2, r0 * 2, 0); circle(ctx, B, x, z, r0 + 1, G + h + 2);
  };
  stack(BX - 21, BZ, 62, 2.5, 1.8); stack(-50, -80, 44, 1.7, 1.3);
  pipe(B, M.alu, [[-58, 6, Z0 - 0.4], [-58, 6, -80], [-51.6, 6, -80]], 0.6, 10); // a second flue from the melt shop
  // ---- floodlights on the hall's corners, aimed down its walls ----
  for (const [x, z, ry] of [[X0 - 0.4, Z0 + 2, -Math.PI / 2], [X0 - 0.4, 30, -Math.PI / 2], [AX1 + 0.4, Z0 + 2, Math.PI / 2], [AX1 + 0.4, -30, Math.PI / 2]]) {
    B.add(new THREE.BoxGeometry(1.4, 0.8, 0.4), M.darkAlu, x, AEV - 1.2, z, ry, 0.5); B.add(new THREE.PlaneGeometry(1.2, 0.6), X.flood, x + Math.sin(ry) * 0.22, AEV - 1.3, z + Math.cos(ry) * 0.22, ry, 0.5);
  }
}

// =====================================================================================================
// THE FOUNDRY: a launch complex on its apron, 2.9 km out. Local +z faces the landing pad.
// =====================================================================================================
function foundry(ctx, kit, X) {
  const { M } = kit; const [fx, fz] = FOUNDRY, ry = Math.atan2(-fx, -fz); const B = kit.building(fx, fz, ry, T_FY);
  // the apron: an octagon of concrete, flat, with painted roads
  const AR = 150, G = 0.25; B.add(new THREE.CylinderGeometry(AR, AR, 0.5, 8), M.concrete, 0, 0.0, 0, Math.PI / 8);
  const as = 2 * AR * Math.cos(Math.PI / 8); B.floor(0, 0, as, as, 0, G); B.floor(0, 0, as, as, Math.PI / 4, G);
  for (const x of [-4, 4]) B.box(0.3, 0.012, 260, X.markY, x + 2, G, 0);
  B.box(240, 0.012, 0.3, X.markY, 0, G, 30);
  // ---- the launch mount: two concrete piers over a flame trench, a steel table, the vehicle on it ----
  const LX = 18, LZ = -12;
  for (const sx of [-1, 1]) B.box(9, 10, 26, M.concrete, LX + sx * 8.5, G, LZ);
  B.box(26, 1.6, 26, M.darkAlu, LX, G + 10, LZ); B.box(26.4, 0.4, 26.4, X.hazard, LX, G + 10.2, LZ);
  B.box(8, 0.3, 50, M.dark, LX, G - 0.29, LZ - 25); // the trench
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; B.box(0.8, 2.2, 0.8, M.steel, LX + Math.cos(a) * 5.4, G + 11.6, LZ + Math.sin(a) * 5.4); }
  // the vehicle: a two-stage rocket, white with a copper interstage and black bands
  const RY0 = G + 11.6;
  B.lathe([[0.01, 0], [4.4, 0], [4.4, 2.5], [4.2, 3.2], [4.2, 46]], M.white, LX, RY0, LZ, 40);
  B.cyl(4.25, 4.25, 4.5, X.copper, LX, RY0 + 46, LZ, 40);
  const nose = []; for (let i = 1; i <= 14; i++) { const t = i / 14; nose.push([Math.max(0.01, 4.2 * Math.pow(1 - t * t, 0.55)), 15 + t * 17]); }
  B.lathe([[4.2, 0], [4.2, 15], ...nose], M.white, LX, RY0 + 50.5, LZ, 40);
  B.cyl(4.22, 4.22, 0.9, MAT.black, LX, RY0 + 30, LZ, 40); B.cyl(4.22, 4.22, 0.6, MAT.black, LX, RY0 + 62, LZ, 40);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.box(0.25, 5, 2.6, MAT.black, LX + Math.cos(a) * 4.6, RY0 + 0.4, LZ + Math.sin(a) * 4.6, -a); }
  // ---- the service gantry: a 110 m lattice tower with platforms, swing arms, a lightning mast ----
  const GX = LX + 17, GZ = LZ, GH = 110;
  B.box(14, 1.2, 14, M.concrete, GX, G - 0.6, GZ);
  lattice(B, X.orange, GX, GZ, G + 0.6, GH, 11, 9, 5.5, 0.6, 0.25);
  B.box(4, GH, 4, M.darkAlu, GX, G + 0.6, GZ); // the lift shaft
  // the platforms, every 10 m, and a steel stair up the inside of the tower on the side away from the vehicle, beside
  // the lift shaft: two stacked dog-legs a storey (a half landing at the north end; at the south end a landing at
  // mid-storey, bracketed off the lift shaft, and the platform itself at each storey), to the top platform at 100 m
  const LV = [0.6]; for (let y = 10; y < GH; y += 10) LV.push(y);
  const GW = 1.0, GG = 0.25, GWW = 2 * GW + GG, GXC = 2.125 + GWW / 2, VL = -2.4, ZS = VL - 1.2; // flight width, gap; the stair's axis; where each dog-leg starts; the landing strip
  const SC = steel(M, X, { outer: 'rail', well: 'rail', topRail: false, gap: GG });
  const XA = GX + GXC - GWW / 2, XB = GX + GXC + GWW / 2; // the stair's west and east sides
  B.floor(GX, GZ, 14, 14, 0, G + 0.6); B.box(15.6, 0.3, 15.6, M.concrete, GX, G, GZ); B.floor(GX, GZ, 15.6, 15.6, 0, G + 0.3); // the plinth, a step round it
  for (let i = 0; i < LV.length - 1; i++) {
    const a = G + LV[i], b = G + LV[i + 1], m = (a + b) / 2;
    let well = null;
    for (const [y0, y1] of [[a, m], [m, b]]) well = B.staircase({ ...SC, plan: 'dogleg', x: GX + GXC, z: GZ + VL, ry: 0, y0, y1, w: GW, riseT: (y1 - y0) / 28 }).well;
    // the landing at mid-storey, on brackets off the lift shaft
    B.slab(GWW, VL - ZS, 0.2, X.grate, GX + GXC, m, GZ + (ZS + VL) / 2); B.box(GWW + 0.1, 0.25, 0.15, M.steel, GX + GXC, m - 0.45, GZ + ZS + 0.1);
    beam(B, M.steel, [XA - 0.12, m - 1.4, GZ + ZS + 0.1], [XB, m - 0.3, GZ + ZS + 0.1], 0.1);
    rails(B, SC, [[XA, GZ + ZS], [XB, GZ + ZS], [XB, GZ + VL]], m);
    // the platform above, with the stairwell cut in it and a rail round the well (open where the stairs come and go)
    const Y = b, top = i === LV.length - 2, wx0 = well.cx - well.w / 2, wx1 = well.cx + well.w / 2, wz0 = well.cz - well.d / 2, wz1 = well.cz + well.d / 2;
    B.deck(12, 12, 0.3, M.darkAlu, GX, Y, GZ, 0, [{ cx: well.cx - GX, cz: well.cz - GZ, w: well.w, d: well.d }]);
    rails(B, SC, top ? [[wx1 - GW, wz0 - 0.05], [wx1 + 0.05, wz0 - 0.05], [wx1 + 0.05, wz1 + 0.05], [wx0 - 0.05, wz1 + 0.05]] : [[wx1 + 0.05, wz0 + 1.0], [wx1 + 0.05, wz1 + 0.05], [wx0 - 0.05, wz1 + 0.05]], Y);
    for (const sx of [-1, 1]) { B.box(0.2, 0.2, 11, X.strip, GX + sx * 6.05, Y - 0.5, GZ); B.box(11, 0.2, 0.2, X.strip, GX, Y - 0.5, GZ + sx * 6.05); }
    rails(B, SC, [[GX - 5.95, GZ - 5.95], [GX + 5.95, GZ - 5.95], [GX + 5.95, GZ + 5.95], [GX - 5.95, GZ + 5.95], [GX - 5.95, GZ - 5.95]], Y);
    B.zone(GX, GZ, 12, 12, b - 0.35, 0, 'The Foundry · gantry', 3.5, a);
  }
  // the one lamp out here: it lights the vehicle and the tower at night (the world's fourth point light)
  B.light(LX + 2, G + 45, LZ + 26, 0xfff0d8, 6000, 0, 170, 0);
  for (const y of [42, 58, 64.5, 78]) {
    const len = 8.6;
    for (const [dy, dz] of [[0, -1], [0, 1], [2, -1], [2, 1]]) beam(B, X.orange, [GX - 4.8, G + y + dy, GZ + dz], [GX - 4.8 - len, G + y + dy, GZ + dz], 0.3);
    for (let k = 0; k <= 5; k++) { const x = GX - 4.8 - len * k / 5; beam(B, X.orange, [x, G + y, GZ - 1], [x, G + y + 2, GZ + 1], 0.15); }
    B.box(len, 2.0, 1.8, M.darkAlu, GX - 4.8 - len / 2, G + y, GZ);
  }
  rod(B, M.alu, [GX, G + GH, GZ], [GX, G + GH + 24, GZ], 0.35, 8);
  for (let k = 0; k < 6; k++) beacon(ctx, B, GX + 5.2, G + 12 + k * 18, GZ + 5.2, k * 0.13, 0.6);
  beacon(ctx, B, GX, G + GH + 24.5, GZ, 0.2, 0.7);
  for (const sx of [-1, 1]) { B.add(new THREE.BoxGeometry(3, 2, 0.5), M.darkAlu, GX + sx * 3.5, G + GH + 1.5, GZ + 5.8, 0, -0.5); B.add(new THREE.PlaneGeometry(2.6, 1.6), X.flood, GX + sx * 3.5, G + GH + 1.4, GZ + 6.08, 0, -0.5); }
  B.solid(GX, GZ, 4, 4, 0, G + GH); circle(ctx, B, GX, GZ, 8.5, G + GH + 24); // the lift shaft circle(ctx, B, LX, LZ, 14, G + 80);
  B.solid(LX, LZ, 26, 26, 0, G + 11.8); for (let k = 0; k < 4; k++) B.solid(LX, LZ, 9.2, 3.8, k * Math.PI / 4); // the mount, the vehicle on it (the gantry platforms reach out over the mount)
  // ---- the main hall (a steel mill: melt shop, caster, rolling line), its fabrication annex and its yard ----
  foundryHall(ctx, kit, B, X, G);
  foundryYard(ctx, kit, B, X, G);
  // ---- the tank farm: two spheres and four tall tanks ----
  for (const [tx, tz] of [[72, 40], [100, 40]]) {
    const R = 11, cy = G + 15; B.add(new THREE.SphereGeometry(R, 40, 24), M.white, tx, cy, tz);
    B.add(new THREE.TorusGeometry(R + 0.1, 0.3, 6, 48), X.copper, tx, cy, tz, 0, Math.PI / 2);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, a2 = (k + 1) / 10 * Math.PI * 2; B.cyl(0.6, 0.6, cy - G, M.steel, tx + Math.cos(a) * R, G, tz + Math.sin(a) * R, 10);
      rod(B, M.steel, [tx + Math.cos(a) * R, G + 1, tz + Math.sin(a) * R], [tx + Math.cos(a2) * R, cy - 2, tz + Math.sin(a2) * R], 0.12, 5); }
    B.solid(tx, tz, 2 * R + 1, 2 * R + 1, 0); circle(ctx, B, tx, tz, R + 1, cy + R);
  }
  for (let k = 0; k < 4; k++) {
    const tx = 64 + k * 12, tz = 8, h = 30; B.cyl(4.4, 4.4, h, M.white, tx, G, tz, 32); B.dome(4.4, M.white, tx, G + h, tz, { finial: null, seg: 32, squash: 0.35 }); B.cyl(4.5, 4.5, 0.8, X.copper, tx, G + h - 4, tz, 32);
    for (let y = G + 1; y < G + h + 1; y += 0.5) B.box(0.5, 0.04, 0.04, M.steel, tx - 4.6, y, tz);
    B.solid(tx, tz, 9.2, 9.2, 0); circle(ctx, B, tx, tz, 5, G + h + 2);
  }
  // ---- pipe racks from the tanks to the launch mount, and from the hall ----
  const rack = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, n = Math.round(len / 8);
    for (let k = 0; k <= n; k++) { const x = x0 + ux * len * k / n, z = z0 + uz * len * k / n; for (const sd of [-2.5, 2.5]) B.box(0.4, 8, 0.4, M.steel, x - uz * sd, G, z + ux * sd); for (const y of [5.5, 7.6]) beam(B, M.steel, [x + uz * 2.7, G + y, z - ux * 2.7], [x - uz * 2.7, G + y, z + ux * 2.7], 0.35); }
    [[-1.6, 5.9, 0.45, M.alu], [-0.5, 5.9, 0.6, M.white], [0.7, 5.9, 0.45, X.copper], [1.7, 5.9, 0.3, M.alu], [-1, 8.0, 0.35, M.steel], [1, 8.0, 0.35, M.alu]].forEach(([sd, y, r, mat]) => rod(B, mat, [x0 - uz * sd, G + y + r, z0 + ux * sd], [x1 - uz * sd, G + y + r, z1 + ux * sd], r, 10));
  };
  rack(60, 24, LX + 13, 24); rack(LX + 13, 24, LX + 13, LZ + 13);
  rack(-43, 38, LX - 13, 38);
  // ---- the flare stack, its flame flickering, and the cooling tower behind ----
  const FX = 112, FZ = -62, FH = 72;
  B.box(6, 1.5, 6, M.concrete, FX, G - 0.5, FZ); B.cyl(1.8, 1.1, FH, M.steel, FX, G, FZ, 16); B.cyl(1.3, 1.3, 3, MAT.black, FX, G + FH, FZ, 16);
  for (let y = 12; y < FH; y += 12) B.cyl(1.9 - y / FH * 0.7, 1.9 - y / FH * 0.7, 0.4, X.orange, FX, G + y, FZ, 16);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.4, ex = FX + Math.cos(a) * 40, ez = FZ + Math.sin(a) * 40; rod(B, M.steel, [FX, G + FH * 0.8, FZ], [ex, G, ez], 0.06, 4); B.box(1.4, 0.8, 1.4, M.concrete, ex, G - 0.3, ez); }
  B.flame(FX, G + FH + 0.4, FZ, 12); // the flare: burns day and night
  beacon(ctx, B, FX + 1.4, G + FH + 1, FZ, 0.7, 0.45);
  B.solid(FX, FZ, 4, 4, 0); circle(ctx, B, FX, FZ, 3, G + FH + 3);
  const CTX = -10, CTZ = -105, prof = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, y = 8 + t * 72, r = 18 + 14 * Math.pow(Math.abs(t - 0.72) / 0.72, 1.7) * (t < 0.72 ? 1 : 0.35); prof.push([r, y]); }
  B.lathe(prof, M.concrete, CTX, G, CTZ, 56); B.lathe(prof.slice().reverse().map(([r, y]) => [r - 0.6, y]), M.concrete, CTX, G, CTZ, 56);
  for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, b = a + Math.PI / 28;
    beam(B, M.concrete, [CTX + Math.cos(a) * 31.5, G, CTZ + Math.sin(a) * 31.5], [CTX + Math.cos(b) * prof[0][0], G + 8.2, CTZ + Math.sin(b) * prof[0][0]], 0.8);
    beam(B, M.concrete, [CTX + Math.cos(a + Math.PI / 14) * 31.5, G, CTZ + Math.sin(a + Math.PI / 14) * 31.5], [CTX + Math.cos(b) * prof[0][0], G + 8.2, CTZ + Math.sin(b) * prof[0][0]], 0.8); }
  B.solid(CTX, CTZ, 60, 60, 0, G + 80); circle(ctx, B, CTX, CTZ, 33, G + 80);
  // ---- floodlight masts round the apron, aimed at the gantry ----
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2 + 0.3, mx = Math.cos(a) * 128, mz = Math.sin(a) * 128, face = Math.atan2(LX - mx, LZ - mz);
    B.cyl(0.6, 1.0, 34, M.steel, mx, G, mz, 10); B.add(new THREE.BoxGeometry(5, 3, 0.6), M.darkAlu, mx, G + 35, mz, face, 0.25);
    B.add(new THREE.PlaneGeometry(4.4, 2.5), X.flood, mx + Math.sin(face) * 0.33, G + 35 - 0.08, mz + Math.cos(face) * 0.33, face, 0.25);
    circle(ctx, B, mx, mz, 1.5, G + 37);
  }
  // a low control building near the approach
  B.box(30, 6, 12, M.white, 30, G, 70); B.box(30.4, 0.5, 12.4, X.copper, 30, G + 6, 70); B.box(26, 2, 0.1, M.cool, 30, G + 2.5, 76.02); B.solid(30, 70, 30, 12, 0, G + 6.5); circle(ctx, B, 30, 70, 14, G + 7);
  B.done();
}

// =====================================================================================================
// THE LAUNCH TOWER: a rocket standing on its launch table over a flame trench, a lattice service tower beside it
// with swing arms reaching across, a stair up to the table deck. Local frame: +z faces the landing pad
// =====================================================================================================
function launchTower(ctx, kit, X) {
  const { M } = kit; const [lx, lz] = LAUNCH, B = kit.building(lx, lz, Math.atan2(-lx, -lz), T_LY);
  const G = 0.25, AR = 32, RZ = -4, TX = 10, TZ = RZ, TS = 6; // apron top; the rocket at (0, RZ); the tower at (TX, TZ)
  const TY = G + 7.2, R = 1.9, RY0 = TY; // the deck (table) level; the rocket's radius and base
  // the apron: an octagon of concrete with a painted ring and a lead-in line toward the pad
  B.add(new THREE.CylinderGeometry(AR, AR, 0.5, 8), M.concrete, 0, 0, 0, Math.PI / 8);
  B.add(new THREE.LatheGeometry([new THREE.Vector2(AR + 1.4, -0.3), new THREE.Vector2(AR, G - 0.02), new THREE.Vector2(AR - 0.01, G - 0.02)], 8), M.concrete, 0, 0, 0, Math.PI / 8);
  { const as = 2 * AR * Math.cos(Math.PI / 8); B.floor(0, 0, as, as, 0, G); B.floor(0, 0, as, as, Math.PI / 4, G); }
  B.add(new THREE.RingGeometry(26.5, 27.2, 64), X.markY, 0, G + 0.02, 0, 0, -Math.PI / 2);
  B.box(0.4, 0.012, 14, X.markW, 0, G, 23);
  // ---- the launch mount: two concrete piers, the flame trench between them, a steel table on top ----
  for (const sx of [-1, 1]) { B.box(4, TY - 1.2 - G, 12, M.concrete, sx * 4.5, G, RZ); B.solid(sx * 4.5, RZ, 4, 12, 0, TY - 1.2); }
  B.box(5, 0.05, 12, MAT.black, 0, G, RZ); // the trench floor, scorched
  B.add(new THREE.BoxGeometry(5, 0.6, 6.5), M.steel, 0, G + 2.0, RZ + 0.6, 0, -0.62); // the deflector: a steel wedge that turns the flame away from the pad
  B.solid(0, RZ + 0.6, 5, 5.5, 0, G + 3.6);
  { // the trench runs out under the -z side: a dark channel between low walls
    const z0 = RZ - 6, z1 = RZ - 30; B.box(5, 0.03, z0 - z1, MAT.black, 0, G, (z0 + z1) / 2);
    for (const sx of [-1, 1]) { B.box(0.5, 1.1, z0 - z1, X.concrete2, sx * 2.75, G, (z0 + z1) / 2); B.solid(sx * 2.75, (z0 + z1) / 2, 0.5, z0 - z1, 0, G + 1.1); } }
  // the table and the deck: steel plate round the rocket (a hole for the engine bell), grating out to the tower
  const H = 2.2; // half the hole
  const plate = (w, d, x, z, mat) => { B.slab(w, d, 1.2, mat, x, TY, z); B.box(w, 0.04, d, X.hazard, x, TY - 0.03, z); };
  plate(6 - H, 12, -(H + 6) / 2, RZ, M.darkAlu); plate(6 - H, 12, (H + 6) / 2, RZ, M.darkAlu);
  plate(2 * H, 6 - H, 0, RZ - (H + 6) / 2, M.darkAlu); plate(2 * H, 6 - H, 0, RZ + (H + 6) / 2, M.darkAlu);
  B.slab(TX - TS / 2 - 6, 12, 0.2, X.grate, (6 + TX - TS / 2) / 2, TY, RZ); // the bridge to the tower
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.box(0.6, 1.0, 0.6, M.steel, Math.cos(a) * 2.6, TY, RZ + Math.sin(a) * 2.6); B.box(0.7, 0.25, 0.7, X.orange, Math.cos(a) * 2.6, TY + 1.0, RZ + Math.sin(a) * 2.6); } // hold-down clamps
  // rails round the deck, open where the stair arrives (+z side, x 3.6 to 5.4)
  const S = steel(M, X), DX1 = TX - TS / 2;
  rails(B, S, [[3.6, RZ + 6], [-6, RZ + 6], [-6, RZ - 6], [DX1, RZ - 6], [DX1, RZ + 6], [5.4, RZ + 6]], TY);
  inLine(B, S, { x: 4.5, z: RZ + 6, ry: Math.PI, y0: G, y1: TY, w: 1.4 });
  // ---- the rocket: a slim two-stage vehicle, white with black bands, finned, a wide payload fairing ----
  B.lathe([[0.5, -2.6], [1.45, -2.4], [1.0, -0.6], [0.7, 0]], M.darkAlu, 0, RY0, RZ, 24); // the engine bell, down in the hole
  B.lathe([[0.01, 0], [R, 0], [R, 0.02]], M.white, 0, RY0, RZ, 32); // the base; the stage's skin is panelled (launchDetail)
  for (const y of [9, 23]) B.cyl(R + 0.02, R + 0.02, 0.6, MAT.black, 0, RY0 + y, RZ, 32);
  B.cyl(R, R, 2.5, M.darkAlu, 0, RY0 + 24, RZ, 32); // the interstage
  B.lathe([[R, 0], [R, 10.5], [2.3, 11.8], [2.3, 18.5], ...Array.from({ length: 10 }, (_, i) => { const t = (i + 1) / 10; return [Math.max(0.02, 2.3 * Math.pow(1 - t * t, 0.6)), 18.5 + t * 6.5]; })], M.white, 0, RY0 + 26.5, RZ, 32);
  B.cyl(2.32, 2.32, 0.5, X.orange, 0, RY0 + 38.6, RZ, 32);
  { const sh = new THREE.Shape([[R - 0.05, 0.3], [3.7, 0.3], [3.7, 1.6], [R - 0.05, 6.0]].map(([a, b]) => new THREE.Vector2(a, b)));
    const fin = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }); fin.translate(0, 0, -0.09);
    for (let k = 0; k < 4; k++) B.add(fin, MAT.black, 0, RY0, RZ, k * Math.PI / 2 + Math.PI / 4); }
  B.solid(0, RZ, 2 * R + 0.2, 2 * R + 0.2, 0, RY0 + 52);
  // ---- the service tower: a lattice beside the rocket, swing arms across, a lightning mast and lights ----
  const TH = 57.6; B.box(TS + 1, 0.6, TS + 1, M.concrete, TX, G - 0.3, TZ);
  lattice(B, M.steel, TX, TZ, G, TH, TS, TS - 1, 7.2, 0.4, 0.16);
  for (let y = TY + 14.4; y < TH; y += 14.4) B.box(TS + 0.6, 0.2, TS + 0.6, X.grate, TX, y, TZ); // platforms
  B.box(TS - 0.6, 0.3, TS - 0.6, M.darkAlu, TX, G + TH, TZ); B.box(2.6, 3, 2.6, M.white, TX, G + TH + 0.3, TZ); B.box(3, 0.25, 3, X.copper, TX, G + TH + 3.3, TZ);
  rod(B, M.alu, [TX, G + TH + 3.5, TZ], [TX, G + TH + 12, TZ], 0.08); beacon(ctx, B, TX, G + TH + 12.2, TZ, 0.1, 0.35);
  for (const [k, y] of [[0, TY + 14.4], [1, TY + 28.8], [2, TY + 43.2]]) for (const sz of [-1, 1]) beacon(ctx, B, TX + TS / 2 + 0.2, y + 0.4, TZ + sz * (TS / 2 + 0.2), 0.3 + k * 0.25 + (sz > 0 ? 0.5 : 0), 0.22);
  const arm = (y, x1, h = 1.6, wd = 0.7, crew = false) => { // a box truss from the tower's face toward the rocket
    const x0 = TX - TS / 2;
    for (const [dy, dz] of [[0, -wd], [0, wd], [h, -wd], [h, wd]]) beam(B, X.copper, [x0, y + dy, TZ + dz], [x1, y + dy, TZ + dz], 0.14);
    const n = Math.max(2, Math.round((x0 - x1) / 0.9));
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; for (const dz of [-wd, wd]) { beam(B, X.copper, [x, y, TZ + dz], [x, y + h, TZ + dz], 0.08); if (i < n) beam(B, X.copper, [x, y, TZ + dz], [x0 + (x1 - x0) * (i + 1) / n, y + h, TZ + dz], 0.06); } }
    pipe(B, M.alu, [[x0, y + 0.4, TZ], [x1 + 0.3, y + 0.4, TZ]], 0.12);
    if (crew) { B.box(2.4, 2.6, 2.4, M.white, x1 + 1.2, y - 0.3, TZ); B.box(2.5, 0.2, 2.5, X.orange, x1 + 1.2, y + 2.3, TZ); }
  };
  arm(TY + 14.4, R + 0.3); arm(TY + 28.8, R + 0.1, 2.2, 1.0, true); arm(TY + 36.6, 2.3 + 0.3, 1.2, 0.5);
  pipe(B, M.alu, [[TX - TS / 2 + 0.4, G + 0.6, TZ + 2.4], [TX - TS / 2 + 0.4, TY + 14.4, TZ + 2.4]], 0.18); // the propellant line up the tower
  B.solid(TX, TZ, TS, TS, 0); circle(ctx, B, TX, TZ, TS * 0.6, G + TH + 12); circle(ctx, B, 0, RZ, 6.5, RY0 + 51);
  // a sign at the tower's foot, facing the pad
  { const m = B.plain(new THREE.Mesh(new THREE.PlaneGeometry(6, 0.75), textMat('LAUNCH TOWER', { bg: '#1c1f24', rule: '#d0874a', glow: [0.2, 0.9] }))); m.position.set(TX, G + 2.2, TZ + TS / 2 + 0.36); B.box(6.3, 1.0, 0.2, M.darkAlu, TX, G + 1.7, TZ + TS / 2 + 0.2); }
  launchDetail(ctx, kit, B, X, { G, AR, RZ, TX, TZ, TS, TY, R, RY0, TH });
  B.done();
}

// the Launch Tower's own materials: the rocket's panelled skin, frost, the roll pattern, its lettering, soot and scorch
let LTM = null;
function ltMats(M, X) {
  if (LTM) return LTM;
  const rep = (t, x = 1, y = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); t.anisotropy = 4; return t; };
  // painted aluminium panels, 2 m square: seams, rivet lines along them, a little grime streaking down from each seam
  const panel = rep(canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#ebe8e1'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,86,80'},${Math.random() * 0.05})`; x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3); }
    for (let i = 0; i < 40; i++) { const sx = Math.random() * w, g = x.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, 'rgba(70,64,58,0.10)'); g.addColorStop(1, 'rgba(70,64,58,0)'); x.fillStyle = g; x.save(); x.translate(sx, (Math.random() < 0.5 ? 0 : 256) + 3); x.fillRect(0, 0, 3 + Math.random() * 5, 90); x.restore(); }
    x.fillStyle = '#a8a49b'; for (const y of [0, 256]) x.fillRect(0, y, w, 3); for (const [x0, y0] of [[0, 0], [256, 0], [128, 256], [384, 256]]) x.fillRect(x0, y0, 3, 256);
    x.fillStyle = '#c4c0b7'; for (let i = 6; i < w; i += 10) for (const y of [8, 248, 264, 504]) { x.beginPath(); x.arc(i, y, 1.6, 0, 7); x.fill(); }
  }), 1, 1);
  const frost = rep(canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#eef3f6'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 200 + Math.random() * 55; x.fillStyle = `rgba(${v},${v + 4},${Math.min(255, v + 12)},0.5)`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(160,176,190,0.18)'; x.fillRect(Math.random() * w, 0, 1 + Math.random() * 2, h); } // meltwater runs
  }), 3, 2);
  const roll = rep(canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#141414' : '#ece9e2'; x.fillRect(i * 64, 0, 64, h); } }), 2, 1); // the roll pattern, black and white quarters
  const letters = canvasTex(128, 1024, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#16181b'; x.font = '700 104px "JetBrains Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = 'TECHNOVA'; for (let i = 0; i < t.length; i++) x.fillText(t[i], w / 2, 64 + i * 126);
  });
  const soot = canvasTex(16, 256, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(18,14,12,0.92)'); g.addColorStop(0.45, 'rgba(30,24,20,0.45)'); g.addColorStop(1, 'rgba(40,34,30,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const scorch = canvasTex(256, 256, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(14,12,10,0.85)'); g.addColorStop(0.5, 'rgba(26,22,18,0.5)'); g.addColorStop(1, 'rgba(30,26,22,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const a = Math.random() * 7, r0 = 30 + Math.random() * 40, r1 = r0 + 30 + Math.random() * 60; x.strokeStyle = 'rgba(10,8,6,0.25)'; x.lineWidth = 2 + Math.random() * 5; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); x.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); x.stroke(); } // blast streaks
  });
  const deco = (map, o = {}) => new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });
  LTM = {
    panel: new THREE.MeshStandardMaterial({ map: panel, bumpMap: panel, bumpScale: 0.6, roughness: 0.42, metalness: 0.12 }),
    frost: new THREE.MeshStandardMaterial({ map: frost, bumpMap: frost, bumpScale: 1.2, roughness: 0.85, metalness: 0 }),
    roll: new THREE.MeshStandardMaterial({ map: roll, roughness: 0.45, metalness: 0.1 }),
    letters: deco(letters, { roughness: 0.5, side: THREE.FrontSide }),
    soot: deco(soot, { side: THREE.DoubleSide }),
    scorch: deco(scorch),
    joint: new THREE.MeshStandardMaterial({ color: 0x3b3a37, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    hose: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7, metalness: 0.1 }),
    danger: textMat('DANGER  ·  LAUNCH AREA', { w: 1024, h: 160, size: 70, bg: '#d8b13a', color: '#16181b', spacing: 4 }),
    control: textMat('PAD 2  ·  CONTROL', { w: 1024, h: 128, size: 72, bg: '#22272c', color: '#f1ebdf', spacing: 8, rule: '#b8703f', glow: [0.2, 1.2] }),
  };
  return LTM;
}
// the detail that brings the Launch Tower up to the Workshop's and the Foundry's finish: the rocket's skin and
// markings, umbilicals, the tower's joints, cable tray, lift shaft, platform edges and lamps, the apron's joints and
// scorch, bollards, a deluge water tower, propellant tanks with their lines, and a blockhouse
function launchDetail(ctx, kit, B, X, P) {
  const { M } = kit, L = ltMats(M, X), { G, AR, RZ, TX, TZ, TS, TY, R, RY0, TH } = P;
  // a cylinder whose uv repeats every 2 m round and up (so one panel texture serves every stage)
  const pcyl = (r, h, y, mat = L.panel, open = false, t0 = 0, tl = Math.PI * 2, seg = 40) => {
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1, open, t0, tl); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * Math.PI * r * tl / (Math.PI * 2)) / 2, uv.getY(i) * h / 2);
    B.add(g, mat, 0, y + h / 2, RZ);
  };
  // ---- the rocket ----
  pcyl(R, 24, RY0); // the first stage
  pcyl(R + 0.01, 10.5, RY0 + 26.5); // the second stage (inside the fairing's lathe below its flare)
  B.cyl(R + 0.09, R + 0.09, 1.3, M.darkAlu, 0, RY0 - 0.05, RZ, 40); // the aft skirt
  B.cyl(R + 0.1, R + 0.1, 0.12, M.steel, 0, RY0 + 1.25, RZ, 40);
  { const g = new THREE.CylinderGeometry(R + 0.014, R + 0.014, 3.2, 40, 1, true); B.add(g, L.soot, 0, RY0 + 1.6, RZ); } // soot up from the engine
  { const g = new THREE.CylinderGeometry(R + 0.015, R + 0.015, 7, 40, 1, true); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 3.5); B.add(g, L.frost, 0, RY0 + 13.5, RZ); } // frost on the oxidiser tank, loaded
  for (const y of [10, 17]) B.cyl(R + 0.03, R + 0.03, 0.08, M.steel, 0, RY0 + y, RZ, 40); // the tank's weld lands
  { const g = new THREE.CylinderGeometry(R + 0.016, R + 0.016, 1.6, 40, 1, true); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i)); B.add(g, L.roll, 0, RY0 + 21.4, RZ); } // the roll pattern under the interstage
  for (const t0 of [-0.28, -Math.PI / 2 - 0.28]) { const g = new THREE.CylinderGeometry(R + 0.02, R + 0.02, 9.6, 8, 1, true, t0, 0.56); B.add(g, L.letters, 0, RY0 + 0.5 + 4.8 + 1.4, RZ); } // TECHNOVA, stacked, toward the pad and along the side
  B.box(0.32, 33.5, 0.16, M.alu, 0, RY0 + 1.3, RZ - R - 0.07); // the cable raceway up the back
  for (let y = RY0 + 2; y < RY0 + 34; y += 2.4) B.box(0.42, 0.1, 0.22, M.steel, 0, y, RZ - R - 0.08);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.add(new THREE.BoxGeometry(0.5, 2.4, 0.5), M.darkAlu, Math.sin(a) * (R + 0.18), RY0 + 1.5, RZ + Math.cos(a) * (R + 0.18), a); } // fin root fairings
  B.cyl(2.33, 2.33, 0.06, MAT.black, 0, RY0 + 26.5 + 12.6, RZ, 40); // the fairing's separation joint
  for (const sx of [-1, 1]) B.box(0.05, 12.5, 0.05, MAT.black, sx * 2.305, RY0 + 26.5 + 11.8, RZ);
  // ---- umbilicals: hoses sagging from each swing arm onto the rocket, and two tail-service masts on the deck ----
  const sag = (a, b, drop, r = 0.09, mat = L.hose) => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); } for (let i = 0; i < 8; i++) rod(B, mat, pts[i], pts[i + 1], r, 8); };
  for (const [y, x1] of [[TY + 14.4, R + 0.3], [TY + 28.8, R + 0.1]]) for (const dz of [-0.35, 0.35]) {
    sag([x1 + 0.6, y + 0.1, TZ + dz], [R + 0.05, y - 1.1, TZ + dz * 1.4], 0.5, 0.08);
    B.box(0.14, 0.9, 0.7, M.darkAlu, R + 0.02, y - 1.6, TZ + dz * 1.4); // the umbilical plate on the skin
  }
  for (const [mx, mz, ex, ez] of [[0, RZ - 4.6, 0, RZ - R - 0.05], [-4.6, RZ, -R - 0.05, RZ]]) {
    B.box(0.9, 4.2, 0.9, X.orange, mx, TY, mz); B.box(1.1, 0.25, 1.1, M.darkAlu, mx, TY + 4.2, mz); B.solid(mx, mz, 0.9, 0.9, 0, TY + 4.5);
    for (const o of [-0.25, 0.25]) { const ox = mz === RZ ? 0 : o, oz = mz === RZ ? o : 0; sag([mx + ox, TY + 3.9, mz + oz], [ex + ox, TY + 2.6, ez + oz], 0.35, 0.07); }
    B.add(new THREE.PlaneGeometry(0.7, 0.5), X.hazard, mx + (mz === RZ ? 0.46 : 0), TY + 1.4, mz + (mz === RZ ? 0 : -0.46), mz === RZ ? -Math.PI / 2 : Math.PI);
  }
  // ---- the tower: joint plates at every level, a lift shaft, a cable tray, hazard-edged platforms with lamps ----
  const n = Math.max(1, Math.round(TH / 7.2));
  for (let i = 0; i <= n; i++) { const y = G + TH * i / n, w = (TS + (TS - 1 - TS) * i / n) / 2;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(0.62, 0.7, 0.62, M.steel, TX + sx * w, y - 0.35, TZ + sz * w); }
  B.box(1.9, TH - 0.3, 1.9, M.darkAlu, TX + 0.6, G, TZ + 0.6); // the lift shaft
  for (let y = G + 3; y < G + TH; y += 3.6) B.box(1.96, 0.08, 1.96, M.steel, TX + 0.6, y, TZ + 0.6);
  B.box(0.6, TH, 0.1, X.grate, TX + TS / 2 - 0.9, G + 0.5, TZ + TS / 2 + 0.05); // the cable tray up the pad face
  for (const o of [-0.16, 0, 0.16]) rod(B, L.hose, [TX + TS / 2 - 0.9 + o, G + 0.5, TZ + TS / 2 + 0.14], [TX + TS / 2 - 0.9 + o, G + TH, TZ + TS / 2 + 0.14], 0.04, 5);
  for (let y = TY + 14.4; y < G + TH; y += 14.4) {
    for (const sz of [-1, 1]) { B.box(TS + 0.6, 0.08, 0.1, X.hazard, TX, y + 0.2, TZ + sz * (TS / 2 + 0.3)); B.box(TS * 0.9, 0.1, 0.12, X.strip, TX, y - 0.15, TZ + sz * (TS / 2 + 0.2)); }
    B.box(0.1, 0.08, TS + 0.6, X.hazard, TX - TS / 2 - 0.3, y + 0.2, TZ);
    // floodlights on the rocket face, aimed down at the vehicle
    for (const sz of [-1.8, 1.8]) { B.add(new THREE.BoxGeometry(0.4, 0.9, 1.4), M.darkAlu, TX - TS / 2 - 0.5, y + 1.0, TZ + sz, 0, 0, -0.5); B.add(new THREE.PlaneGeometry(1.2, 0.72), X.flood, TX - TS / 2 - 0.72, y + 0.9, TZ + sz, -Math.PI / 2, -0.5); }
  }
  B.light(TX - TS / 2 - 3, TY + 24, TZ + 3, 0xfff0d8, 2400, 0, 80, 0); // the rocket lit at night
  // ---- the deck: lamp strips along its edge; a danger sign at the stair's foot ----
  for (const sz of [-1, 1]) B.box(11.6, 0.08, 0.08, X.strip, (-6 + TX - TS / 2) / 2, TY - 0.25, RZ + sz * 6.05);
  B.box(0.08, 0.08, 11.6, X.strip, -6.05, TY - 0.25, RZ);
  { const sx = 7.4, sz = RZ + 6 + 2 * inLineLen(G, TY) / 2 + 1.5; B.box(0.1, 1.6, 0.1, M.steel, sx, G, sz); B.add(new THREE.PlaneGeometry(2.2, 0.34), L.danger, sx, G + 1.75, sz + 0.06); B.box(2.3, 0.44, 0.04, M.darkAlu, sx, G + 1.53, sz); }
  // ---- the apron: expansion joints every 8 m, scorch round the mount and where the trench runs out ----
  const ri = AR * Math.cos(Math.PI / 8) - 0.6;
  for (let c = -24; c <= 24; c += 8) { const half = Math.sqrt(Math.max(0, ri * ri - c * c)) * 0.97;
    B.box(0.07, 0.012, 2 * half, L.joint, c, G, 0); B.box(2 * half, 0.012, 0.07, L.joint, 0, G, c); }
  B.add(new THREE.PlaneGeometry(26, 26), L.scorch, 0, G + 0.03, RZ - 2, 0, -Math.PI / 2);
  B.add(new THREE.PlaneGeometry(18, 22), L.scorch, 0, G + 0.035, RZ - 26, 0, -Math.PI / 2);
  for (const sx of [-1, 1]) B.add(new THREE.PlaneGeometry(22, 1.1), L.soot, sx * 2.49, G + 0.55, RZ - 18, sx * Math.PI / 2); // soot on the trench walls
  // ---- bollards round the apron's edge (open toward the pad and where the trench leaves) ----
  for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, x = Math.sin(a) * (ri - 0.6), z = Math.cos(a) * (ri - 0.6);
    if (Math.abs(x) < 5 || (x > 11 && z > 8 && z < 24) || Math.hypot(x + 21, z + 16) < 7) continue; // (the openings, the tanks, the water tower)
    B.cyl(0.13, 0.13, 0.85, M.steel, x, G, z, 10); B.cyl(0.135, 0.135, 0.18, X.hazard, x, G + 0.62, z, 10); }
  // ---- the deluge water tower: a tank on braced legs, its main down to the mount ----
  { const wx = -21, wz = -16, h = 17, r = 3.3, lg = 2.6;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { rod(B, M.steel, [wx + sx * lg * 1.3, G, wz + sz * lg * 1.3], [wx + sx * lg, G + h, wz + sz * lg], 0.22, 8); B.box(0.9, 0.5, 0.9, M.concrete, wx + sx * lg * 1.3, G - 0.2, wz + sz * lg * 1.3); B.solid(wx + sx * lg * 1.3, wz + sz * lg * 1.3, 0.6, 0.6, 0, G + h); }
    for (const y of [5.5, 11]) { const k = 1.3 - 0.3 * y / h; for (let j = 0; j < 4; j++) { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = p[j], b = p[(j + 1) % 4]; rod(B, M.steel, [wx + a[0] * lg * k, G + y, wz + a[1] * lg * k], [wx + b[0] * lg * k, G + y, wz + b[1] * lg * k], 0.08, 5); } }
    B.cyl(r, r, 6, M.white, wx, G + h, wz, 32); B.cyl(r + 0.05, r + 0.05, 0.4, X.copper, wx, G + h + 1.0, wz, 32); B.cyl(r + 0.05, r + 0.05, 0.4, X.copper, wx, G + h + 4.6, wz, 32);
    B.lathe([[r + 0.15, 0], [r * 0.25, 1.6], [0.35, 1.9], [0.0001, 1.95]], M.darkAlu, wx, G + h + 6, wz, 32);
    B.add(new THREE.TorusGeometry(r + 0.6, 0.05, 4, 32), M.paint, wx, G + h + 0.9, wz, 0, Math.PI / 2); B.cyl(r + 0.6, r + 0.6, 0.12, X.grate, wx, G + h - 0.05, wz, 32); // the balcony
    for (let y = G + 0.6; y < G + h; y += 0.45) B.box(0.5, 0.04, 0.04, M.steel, wx + lg * 1.05, y, wz); // its ladder
    pipe(B, M.paint, [[wx, G + h, wz], [wx, G + 0.6, wz], [-6.8, G + 0.6, wz], [-6.8, G + 0.6, RZ], [-6.8, TY - 2, RZ]], 0.35, 12);
    circle(ctx, B, wx, wz, 4.5, G + h + 8);
  }
  // ---- propellant: two horizontal tanks on saddles (oxidiser white and frosted, fuel grey), lines to the tower ----
  for (const [tz, mat, cold] of [[13, M.white, true], [19.5, M.darkAlu, false]]) { const tx = 19, len = 11, r = 1.7;
    const g = new THREE.CylinderGeometry(r, r, len, 32); g.rotateZ(Math.PI / 2); B.add(g, mat, tx, G + 2.6, tz);
    for (const sx of [-1, 1]) { const d = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1, 0.4, 1); d.rotateZ(-sx * Math.PI / 2); B.add(d, mat, tx + sx * len / 2, G + 2.6, tz);
      B.box(1.2, 1.4, 3.0, M.concrete, tx + sx * (len / 2 - 1.6), G, tz); }
    for (const sx of [-0.25, 0.25]) B.add(new THREE.TorusGeometry(r + 0.04, 0.07, 6, 32), X.copper, tx + sx * len, G + 2.6, tz, Math.PI / 2);
    if (cold) { const f = new THREE.CylinderGeometry(r + 0.012, r + 0.012, 3.6, 32, 1, true); f.rotateZ(Math.PI / 2); B.add(f, L.frost, tx - 3.4, G + 2.6, tz); }
    pipe(B, cold ? M.alu : M.steel, [[tx - len / 2 - 0.6, G + 2.6, tz], [tx - len / 2 - 1.6, G + 2.6, tz], [tx - len / 2 - 1.6, G + 0.5, tz], [TX + TS / 2 + 1.0, G + 0.5, tz], [TX + TS / 2 + 1.0, G + 0.5, TZ + TS / 2 - (cold ? 0.8 : 1.6)], [TX + TS / 2 - 0.2, G + 0.5, TZ + TS / 2 - (cold ? 0.8 : 1.6)]], cold ? 0.2 : 0.16, 10);
    B.solid(tx, tz, len + 1.6, 2 * r + 0.2, 0, G + 2.6 + r); circle(ctx, B, tx, tz, len / 2 + 1, G + 5);
  }
  for (let z = 11; z <= 22; z += 2.75) B.box(0.3, 0.3, 0.3, M.concrete, TX + TS / 2 + 1.0, G, z - 6); // pipe sleepers
  // ---- the blockhouse: a low concrete bunker with a thick sloped roof, slit windows, a steel door, antennas ----
  { const bx = -19, bz = 14, w = 9, d = 6, h = 3.4, face = Math.atan2(-bx, RZ - bz);
    B.box(w, h, d, M.concrete, bx, G, bz, face); B.add(new THREE.BoxGeometry(w + 1.2, 0.9, d + 1.2), X.concrete2, bx, G + h + 0.3, bz, face, 0.06);
    const fx = Math.sin(face), fz = Math.cos(face), px = Math.cos(face), pz = -Math.sin(face); // facing (toward the mount) and across
    for (const o of [-2.6, -0.9, 0.8]) B.add(new THREE.PlaneGeometry(1.2, 0.22), X.edge, bx + fx * (d / 2 + 0.01) + px * o, G + 2.4, bz + fz * (d / 2 + 0.01) + pz * o, face);
    B.add(new THREE.PlaneGeometry(1.1, 2.1), M.darkAlu, bx + fx * (d / 2 + 0.01) + px * 3, G + 1.05, bz + fz * (d / 2 + 0.01) + pz * 3, face);
    B.add(new THREE.PlaneGeometry(4.6, 0.55), L.control, bx - fx * (d / 2 + 0.02) , G + 2.6, bz - fz * (d / 2 + 0.02), face + Math.PI);
    B.box(1.6, 1.0, 1.2, M.alu, bx + px * 2.5, G + h + 0.75, bz + pz * 2.5, face); // the plant on the roof
    rod(B, M.alu, [bx - px * 3, G + h + 0.7, bz - pz * 3], [bx - px * 3, G + h + 6, bz - pz * 3], 0.05, 6); beacon(ctx, B, bx - px * 3, G + h + 6.1, bz - pz * 3, 0.45, 0.14);
    B.solid(bx, bz, w, d, face, G + h + 0.8); circle(ctx, B, bx, bz, 5.5, G + h + 1);
  }
}

// tick: lets the page draw a frame between the big pieces, so building the world never freezes the view for long
export default async function build(ctx, kit, tick = async () => {}) {
  const X = mats(kit.M);
  landingPad(ctx, kit, X);
  await tick();
  workshop(ctx, kit, X);
  await tick();
  habitat(ctx, kit, X);
  await tick();
  tankFarm(ctx, kit, X);
  await tick();
  solarField(ctx, kit, X);
  await tick();
  antennaMast(ctx, kit, X);
  await tick();
  foundry(ctx, kit, X);
  await tick();
  launchTower(ctx, kit, X);
  const [hx, hz] = HANGAR, [mx, mz] = MAST, [fx, fz] = FOUNDRY;
  return [{ name: 'The Workshop', x: hx, z: hz, r: 40, text: 'Engineering and software: a great piece of engineering in each bay of this hangar.' },
    { name: 'Antenna mast', x: mx, z: mz, r: 20, text: 'Live activity from GitHub is received here.' },
    { name: 'The Foundry', x: fx, z: fz, r: 140, text: 'Larger work: systems, infrastructure and what is being shipped to orbit.' },
    { name: 'The Launch Tower', x: LAUNCH[0], z: LAUNCH[1], r: 34, text: 'A rocket on its launch table over the flame trench, the service tower beside it. A stair climbs to the deck at the rocket\'s foot.' }];
}
