// A kit for the buildings on the planet surfaces. Throwaway sketch code.
//
// Each building is a group placed on the ground (kit.building). Its parts are added in the building's own frame
// (metres; y up from its base; x right, z toward its front) and merged per material when it is finished, so a
// whole building is a handful of draw calls.
//
// Besides looks, a building registers how it is used:
// - solid(): wall boxes the astronaut cannot walk through (vehicles use the coarse circle from vehicleCircle())
// - floor(): raised floors, steps and plinths you can stand on (the ground under you is the highest one there)
// - zone(): indoor rooms: there the camera stays inside, under the ceiling, and the outdoor light dims
// - light(): lamps, brighter at night; glow(): windows and lanterns that light up at night
//
// Textures are drawn once on canvases and mapped by world position (box projection), so stone courses and
// planks keep their real size on every wall, whatever its shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flames } from '../fx.js';
import { MAT, makeMaterials } from '../parts.js';
import { staircase, deck, levelRail } from './stairs.js';

const R = (() => { let s = 424242; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// ---------- textures ----------
function canvasTex(draw, { size = 512, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const rgb = (c, k = 1) => `rgb(${Math.round(Math.min(255, c[0] * k))},${Math.round(Math.min(255, c[1] * k))},${Math.round(Math.min(255, c[2] * k))})`;
function grain(x, S, n, a, dark = true) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${dark ? '0,0,0' : '255,255,255'},${R() * a})`; const r = 1 + R() * 2.5; x.fillRect(R() * S, R() * S, r, r); } }
function stains(x, S, n, col, a) { for (let i = 0; i < n; i++) { const g = x.createRadialGradient(R() * S, R() * S, 0, R() * S, R() * S, 30 + R() * 120); g.addColorStop(0, `rgba(${col},${a * R()})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, S, S); } }
// ashlar: courses of dressed blocks with mortar joints
function ashlar(base, mortar, rows = 8, cols = 4, vary = 0.18) {
  return (x, S) => {
    x.fillStyle = rgb(mortar); x.fillRect(0, 0, S, S);
    const h = S / rows;
    for (let j = 0; j < rows; j++) {
      let px = j % 2 ? -S / cols / 2 : 0;
      while (px < S) { const w = (S / cols) * (0.7 + R() * 0.6); const k = 1 - vary / 2 + R() * vary;
        const g = x.createLinearGradient(0, j * h, 0, (j + 1) * h); g.addColorStop(0, rgb(base, k * 1.06)); g.addColorStop(1, rgb(base, k * 0.9));
        x.fillStyle = g; x.fillRect(px + 2, j * h + 2, w - 4, h - 4); px += w; }
    }
    grain(x, S, 6000, 0.12); grain(x, S, 2000, 0.08, false); stains(x, S, 10, '60,40,20', 0.12);
  };
}
const TX = {};
function textures() {
  if (TX.sand) return TX;
  TX.sand = canvasTex(ashlar([214, 164, 104], [170, 128, 86], 8, 4)); // golden sandstone (Jaisalmer)
  TX.red = canvasTex(ashlar([168, 82, 58], [120, 64, 48], 8, 4)); // red sandstone
  TX.plaster = canvasTex((x, S) => { x.fillStyle = '#ece5d6'; x.fillRect(0, 0, S, S); stains(x, S, 30, '150,130,100', 0.12); grain(x, S, 9000, 0.05); grain(x, S, 3000, 0.06, false); });
  TX.marble = canvasTex((x, S) => { // white marble flags with a dark inlay border
    x.fillStyle = '#d9d4ca'; x.fillRect(0, 0, S, S);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { x.fillStyle = (i + j) % 2 ? '#efebe3' : '#e6e0d4'; x.fillRect(i * S / 2 + 3, j * S / 2 + 3, S / 2 - 6, S / 2 - 6); }
    x.strokeStyle = 'rgba(120,110,100,0.25)'; x.lineWidth = 1.5; for (let i = 0; i < 40; i++) { x.beginPath(); let px = R() * S, py = R() * S; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (R() - 0.5) * 60; py += (R() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); }
    x.strokeStyle = '#5a3a2a'; x.lineWidth = 6; x.strokeRect(3, 3, S - 6, S - 6); grain(x, S, 2000, 0.04);
  });
  TX.wood = canvasTex((x, S) => { // planks
    const n = 6; for (let i = 0; i < n; i++) { const k = 0.8 + R() * 0.35; x.fillStyle = rgb([120, 78, 46], k); x.fillRect(0, i * S / n, S, S / n);
      for (let l = 0; l < 30; l++) { x.strokeStyle = `rgba(40,20,10,${R() * 0.25})`; x.lineWidth = 1; x.beginPath(); const y = i * S / n + R() * S / n; x.moveTo(0, y); x.bezierCurveTo(S / 3, y + (R() - 0.5) * 8, S * 2 / 3, y + (R() - 0.5) * 8, S, y); x.stroke(); }
      x.fillStyle = 'rgba(20,10,5,0.6)'; x.fillRect(0, i * S / n, S, 2); x.fillRect(R() * S, i * S / n, 2, S / n); }
  });
  TX.tile = canvasTex((x, S) => { // terracotta roof tiles, overlapping rows
    x.fillStyle = '#6e2e1c'; x.fillRect(0, 0, S, S); const rows = 8, cols = 8;
    for (let j = 0; j < rows; j++) for (let i = 0; i <= cols; i++) { const k = 0.82 + R() * 0.3, px = i * S / cols - (j % 2) * S / cols / 2, py = j * S / rows;
      const g = x.createLinearGradient(0, py, 0, py + S / rows); g.addColorStop(0, rgb([176, 82, 52], k * 0.8)); g.addColorStop(0.7, rgb([196, 98, 62], k)); g.addColorStop(1, rgb([120, 50, 30], k));
      x.fillStyle = g; x.beginPath(); x.roundRect(px + 2, py, S / cols - 4, S / rows + 6, 10); x.fill(); }
    grain(x, S, 3000, 0.1);
  });
  TX.clad = canvasTex((x, S) => { // ribbed metal cladding
    x.fillStyle = '#c9ccce'; x.fillRect(0, 0, S, S); for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(i * S / 16, 0, (i + 1) * S / 16, 0); g.addColorStop(0, '#9ea2a6'); g.addColorStop(0.3, '#e4e6e8'); g.addColorStop(0.6, '#c3c6c9'); g.addColorStop(1, '#8e9296'); x.fillStyle = g; x.fillRect(i * S / 16, 0, S / 16, S); }
    x.fillStyle = 'rgba(60,60,60,0.5)'; x.fillRect(0, S - 3, S, 3); stains(x, S, 8, '90,80,70', 0.15);
  });
  TX.concrete = canvasTex((x, S) => { x.fillStyle = '#a7a39c'; x.fillRect(0, 0, S, S); stains(x, S, 25, '70,70,70', 0.12); grain(x, S, 12000, 0.08); grain(x, S, 4000, 0.06, false);
    x.strokeStyle = 'rgba(50,50,50,0.35)'; x.lineWidth = 2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(0, i * S / 2); x.lineTo(S, i * S / 2); x.stroke(); x.beginPath(); x.moveTo(i * S / 2, 0); x.lineTo(i * S / 2, S); x.stroke(); }
    x.fillStyle = 'rgba(40,40,40,0.4)'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (const [a, b] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) { x.beginPath(); x.arc((i + a) * S / 2, (j + b) * S / 2, 4, 0, 7); x.fill(); } });
  TX.deck = canvasTex((x, S) => { // a hangar floor: sealed concrete with painted bay lines
    x.fillStyle = '#5d6063'; x.fillRect(0, 0, S, S); stains(x, S, 20, '30,30,30', 0.15); grain(x, S, 8000, 0.07);
    x.fillStyle = '#d8b13a'; x.fillRect(0, 0, S, 10); x.fillRect(0, 0, 10, S);
    x.strokeStyle = 'rgba(20,20,20,0.5)'; x.lineWidth = 2; x.strokeRect(S / 2, S / 2, S / 2, S / 2);
  });
  TX.jali = canvasTex((x, S) => { // a pierced stone screen: alpha holes in a star lattice
    x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'destination-out'; const n = 8, c = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { x.beginPath(); const cx = (i + 0.5) * c, cy = (j + 0.5) * c; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, r = k % 2 ? c * 0.2 : c * 0.42; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); }
    x.globalCompositeOperation = 'source-over';
  }, { srgb: false });
  return TX;
}

// ---------- materials ----------
// worldUV: metres per texture repeat (box-projected in build()). Materials marked glow change with the night.
export function materials() {
  makeMaterials(); const T = textures();
  if (materials.M) return materials.M;
  const S = (o, worldUV) => { const m = new THREE.MeshStandardMaterial(o); m.userData.worldUV = worldUV; return m; };
  const M = {
    sand: S({ map: T.sand, bumpMap: T.sand, bumpScale: 2.5, roughness: 0.88 }, 3.2),
    sandFine: S({ color: 0xe3b98a, map: T.plaster, bumpMap: T.plaster, bumpScale: 0.6, roughness: 0.8 }, 2.5), // carved, dressed sandstone trim
    red: S({ map: T.red, bumpMap: T.red, bumpScale: 2.5, roughness: 0.85 }, 3.2),
    plaster: S({ map: T.plaster, bumpMap: T.plaster, bumpScale: 0.5, roughness: 0.92 }, 4),
    marble: S({ map: T.marble, roughness: 0.25, metalness: 0.0 }, 2.4),
    marbleWhite: S({ color: 0xf1ede4, map: T.plaster, roughness: 0.3 }, 3),
    wood: S({ map: T.wood, bumpMap: T.wood, bumpScale: 0.8, roughness: 0.7 }, 2.4),
    darkWood: S({ color: 0x6a4a36, map: T.wood, bumpMap: T.wood, bumpScale: 0.8, roughness: 0.6 }, 2.4),
    tile: S({ map: T.tile, bumpMap: T.tile, bumpScale: 2, roughness: 0.8 }, 2),
    clad: S({ map: T.clad, bumpMap: T.clad, bumpScale: 1.5, roughness: 0.42, metalness: 0.6 }, 3),
    concrete: S({ map: T.concrete, bumpMap: T.concrete, bumpScale: 0.8, roughness: 0.9 }, 4),
    deck: S({ map: T.deck, roughness: 0.55 }, 6),
    steel: S({ color: 0x6d7276, roughness: 0.4, metalness: 0.85 }),
    paint: S({ color: 0xd8b13a, roughness: 0.5, metalness: 0.2 }), // safety yellow
    red2: S({ color: 0xa8321e, roughness: 0.6 }),
    fabric: S({ color: 0xa8321e, roughness: 0.9, side: THREE.DoubleSide }),
    brass: S({ color: 0xc9a050, roughness: 0.3, metalness: 1 }),
    dark: S({ color: 0x15120f, roughness: 0.9 }), // recesses, doorways in shadow
    glass: S({ color: 0x0c1014, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.5 }),
    jali: S({ map: T.sand, alphaMap: T.jali, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }, 3.2),
    // glows: brighter at night (see surface.js applySun)
    warm: S({ color: 0x2a1a0e, emissive: 0xffb45e, emissiveIntensity: 0.4, roughness: 0.5 }),
    cool: S({ color: 0x101418, emissive: 0xcfe4ff, emissiveIntensity: 0.6, roughness: 0.3 }),
    screen: S({ color: 0x05070a, emissive: 0x9fd0ff, emissiveIntensity: 0.9, roughness: 0.2 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.6, 3) }),
    hull: MAT.hull, white: MAT.white, alu: MAT.alu, darkAlu: MAT.darkAlu, gold: MAT.gold, solar: MAT.solar,
  };
  M.warm.userData.glow = [0.35, 2.6]; M.cool.userData.glow = [0.5, 2.2]; M.screen.userData.glow = [0.9, 1.4];
  return (materials.M = M);
}

// box projection: u, v from the two axes the face does not point along, in metres / scale
// mask: vertices whose uv is already in metres (the reveals of wall openings), only scaled
function worldUV(g, scale, mask) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), own = mask && g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (own && mask[i]) { uv[i * 2] = own.getX(i) / scale; uv[i * 2 + 1] = own.getY(i) / scale; continue; }
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------- shapes ----------
// an opening outline (w wide, h to the top of the arch), as points on the x-y plane, bottom centre at (0,0)
export function archPoints(w, h, type = 'round', n = 16) {
  const r = w / 2, pts = [new THREE.Vector2(r, 0)];
  let sp; // where the arch springs from its sides
  if (type === 'flat') { sp = h; }
  else if (type === 'round') { sp = Math.max(0, h - r); pts.push(new THREE.Vector2(r, sp)); for (let i = 1; i < n; i++) { const a = i / n * Math.PI; pts.push(new THREE.Vector2(Math.cos(a) * r, sp + Math.sin(a) * r)); } }
  else if (type === 'pointed') { // two arcs meeting at a point
    sp = Math.max(0, h - r * 1.25); pts.push(new THREE.Vector2(r, sp)); const m = Math.max(2, n / 2);
    for (let i = 1; i <= m; i++) { const t = i / m; pts.push(new THREE.Vector2(r * (1 - t), sp + (h - sp) * Math.sin(t * Math.PI / 2))); }
    for (let i = 1; i < m; i++) { const t = i / m; pts.push(new THREE.Vector2(-r * t, sp + (h - sp) * Math.cos(t * Math.PI / 2))); }
  } else { // 'cusped': a multifoil Rajput arch, lobes along a pointed curve
    sp = Math.max(0, h - r * 1.25); pts.push(new THREE.Vector2(r, sp)); const lobes = 7, m = n * 2;
    for (let i = 1; i < m; i++) { const t = i / m, a = t * Math.PI;
      const bx = Math.cos(a) * r, by = (h - sp) * (Math.sin(a) ** 0.8);
      const k = 1 - 0.1 * Math.abs(Math.sin(t * Math.PI * lobes));
      pts.push(new THREE.Vector2(bx * k, sp + by * k)); }
  }
  if (type === 'flat') pts.push(new THREE.Vector2(r, h), new THREE.Vector2(-r, h));
  else pts.push(new THREE.Vector2(-r, sp));
  pts.push(new THREE.Vector2(-r, 0));
  return pts;
}

// ---------- the building ----------
// ctx (from surface.js): { root, at(x,z), colliders, boxes, floors, zones, lamps }
export function createKit(ctx) {
  const M = materials();
  function building(x, z, ry = 0, y = ctx.at(x, z)) {
    const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = ry; group.userData.building = true; ctx.root.add(group);
    const cs = Math.cos(ry), sn = Math.sin(ry), ry0 = ry;
    const toWorld = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; // three's rotation.y convention
    const parts = new Map(), plain = [], fires = [];
    const put = (g, mat, m) => { let gg = g.index ? g.toNonIndexed() : g; if (gg === g) gg = g.clone(); for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k); if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2)); if (m) gg.applyMatrix4(m); gg.userData.uvMask = g.userData.uvMask; if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(gg); };
    const mtx = (px, py, pz, ry2 = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry2, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    const B = {
      group, M, toWorld, y,
      // any geometry, placed in the building's frame
      add(g, mat, px = 0, py = 0, pz = 0, ry2 = 0, rx = 0, rz = 0, s = 1) { put(g, mat, mtx(px, py, pz, ry2, rx, rz, s, s, s)); return B; },
      addM(g, mat, m) { put(g, mat, m); return B; },
      // a box standing on y0 (its base), centred on x, z
      box(w, h, d, mat, px, y0, pz, ry2 = 0) { put(new THREE.BoxGeometry(w, h, d), mat, mtx(px, y0 + h / 2, pz, ry2)); return B; },
      cyl(r0, r1, h, mat, px, y0, pz, seg = 24, open = false) { put(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), mat, mtx(px, y0 + h / 2, pz)); return B; },
      // a lathe from [r, y] pairs (bottom to top), e.g. domes, finials, column shafts
      lathe(prof, mat, px, y0, pz, seg = 32) { put(new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(Math.max(r, 0.0001), yy)), seg), mat, mtx(px, y0, pz)); return B; },
      // an onion or round dome of radius r, with a finial
      dome(r, mat, px, y0, pz, { onion = false, finial = M.brass, seg = 32, squash = 1 } = {}) {
        const prof = [];
        if (onion) { const H = r * 1.6 * squash; for (let i = 0; i <= 20; i++) { const t = i / 20; const rr = t < 0.6 ? r * (1 + 0.22 * Math.sin(t / 0.6 * Math.PI)) : r * (1 - (t - 0.6) / 0.4) ** 1.6; prof.push([rr, t * H]); } }
        else for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI / 2; prof.push([Math.cos(a) * r, Math.sin(a) * r * squash]); }
        B.lathe(prof, mat, px, y0, pz, seg); const top = y0 + prof[prof.length - 1][1];
        if (finial) B.lathe([[r * 0.08, 0], [r * 0.12, r * 0.08], [r * 0.05, r * 0.16], [r * 0.09, r * 0.24], [r * 0.03, r * 0.34], [0.0001, r * 0.42]], finial, px, top - 0.02, pz, 12);
        return B;
      },
      // a wall from (x0, z0) to (x1, z1), standing on y0, with openings: [{ u (distance along the wall to the
      // opening's centre), w, h, y0 (sill, 0 = a door), type: round|pointed|cusped|flat }]. Doors stay walkable.
      wall(x0, z0, x1, z1, h, thick, mat, y0 = 0, openings = [], { solid = true, top = h } = {}) {
        const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0);
        const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(len, h), new THREE.Vector2(0, h)]);
        for (const o of openings) { const pts = archPoints(o.w, o.h, o.type || 'round').map((p) => new THREE.Vector2(o.u + p.x, (o.y0 || 0) + p.y)); if ((o.y0 || 0) < 0.01) { pts[0].y = 0.02; pts[pts.length - 1].y = 0.02; } shape.holes.push(new THREE.Path(pts.reverse())); }
        // the reveals (the faces inside each opening) are mapped along the opening's outline, depth across: one
        // continuous course round an arch, not the box projection, which tears where the curve turns past 45°
        const arc = new Map(), kf = (x, y) => `${x.toFixed(3)},${y.toFixed(3)}`;
        for (const h of shape.holes) { const pts = h.getPoints(); let L = 0; for (let i = 0; i < pts.length; i++) { if (i) L += pts[i].distanceTo(pts[i - 1]); arc.set(kf(pts[i].x, pts[i].y), L + (pts[0].y || 0)); } }
        const side = [];
        const UVG = { generateTopUV: (geo, v, a, b, c) => [a, b, c].map((i) => new THREE.Vector2(v[i * 3], v[i * 3 + 1])),
          generateSideWallUV: (geo, v, a, b, c, d) => {
            const A = arc.get(kf(v[a * 3], v[a * 3 + 1])), Bv = arc.get(kf(v[b * 3], v[b * 3 + 1]));
            const ok = A !== undefined && Bv !== undefined && Math.abs(A - Bv) < 2; side.push(ok);
            if (ok) return [a, b, c, d].map((i) => new THREE.Vector2(v[i * 3 + 2], arc.get(kf(v[i * 3], v[i * 3 + 1]))));
            const P = (i, j) => v[i * 3 + j], V = (i, x, y) => new THREE.Vector2(P(i, x), 1 - P(i, y)); // three's own side mapping
            return Math.abs(P(a, 1) - P(b, 1)) < Math.abs(P(a, 0) - P(b, 0)) ? [V(a, 0, 2), V(b, 0, 2), V(c, 0, 2), V(d, 0, 2)] : [V(a, 1, 2), V(b, 1, 2), V(c, 1, 2), V(d, 1, 2)];
          } };
        const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 8, UVGenerator: UVG }); g.translate(0, 0, -thick / 2);
        if (side.some(Boolean)) { const n = g.attributes.position.count, mask = new Uint8Array(n), s0 = n - side.length * 6; side.forEach((ok, j) => { if (ok) mask.fill(1, s0 + j * 6, s0 + j * 6 + 6); }); g.userData.uvMask = mask; }
        put(g, mat, mtx(x0, y0, z0, ang));
        if (solid) { // collision: the wall minus its doorways (at floor level, and raised doors marked door: true)
          const isDoor = (o) => (o.y0 || 0) < 0.5 || o.door;
          const doors = openings.filter(isDoor).map((o) => [o.u - o.w / 2, o.u + o.w / 2, o.y0 || 0]).sort((a, b) => a[0] - b[0]);
          let s0 = 0; const segs = []; for (const [a, b] of doors) { if (a > s0) segs.push([s0, a]); s0 = Math.max(s0, b); } if (s0 < len) segs.push([s0, len]);
          const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
          for (const [a, b] of segs) { const m = (a + b) / 2; B.solid(x0 + ux * m, z0 + uz * m, b - a, thick, ang, y0 + top); }
          // under a raised door the wall is still there: it stops you below the sill, lets you through from the floor at the sill
          // (where a doorway at floor level stands below it, as a balcony door over a front door, the wall starts above that doorway)
          for (const [a, b, sill] of doors) if (sill >= 0.5) {
            const m = (a + b) / 2, below = openings.find((o) => (o.y0 || 0) < 0.5 && o.u - o.w / 2 < b && o.u + o.w / 2 > a);
            B.solid(x0 + ux * m, z0 + uz * m, b - a, thick, ang, y0 + sill - 0.3, below ? y0 + below.h : -1e4);
          }
        }
        return B;
      },
      // a freestanding arch frame (gateways, arcades): two piers and an arched lintel of thickness d
      arch(w, h, pier, d, mat, px, y0, pz, ry2 = 0, type = 'cusped') {
        const W = w + pier * 2, H = h + pier;
        const shape = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(W / 2, H), new THREE.Vector2(-W / 2, H)]);
        const pts = archPoints(w, h, type); pts[0].y = 0.02; pts[pts.length - 1].y = 0.02; shape.holes.push(new THREE.Path(pts.reverse()));
        const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d / 2);
        put(g, mat, mtx(px, y0, pz, ry2)); return B;
      },
      // a flight of steps rising along +z (local to ry2) from y0: each step is also a floor you stand on
      stairs(w, run, rise, n, mat, px, y0, pz, ry2 = 0) {
        const c = Math.cos(ry2), s = Math.sin(ry2);
        for (let i = 0; i < n; i++) { const lz = (i + 0.5) * run, hx = px + lz * s, hz = pz + lz * c, hh = (i + 1) * rise;
          B.box(w, hh, run, mat, hx, y0, hz, ry2); B.floor(hx, hz, w, run, ry2, y0 + hh); }
        return B;
      },
      // a slab you can walk on, top at yTop
      slab(w, d, t, mat, px, yTop, pz, ry2 = 0) { B.box(w, t, d, mat, px, yTop - t, pz, ry2); B.floor(px, pz, w, d, ry2, yTop, t); return B; },
      column(r, h, mat, px, y0, pz, { base = true, capital = true, seg = 16, fluted = false } = {}) {
        if (base) B.lathe([[r * 1.45, 0], [r * 1.45, r * 0.35], [r * 1.2, r * 0.5], [r * 1.12, r * 0.75], [r, r * 0.8]], mat, px, y0, pz, seg);
        const sh = new THREE.CylinderGeometry(r * 0.9, r, h, fluted ? 24 : seg, 1, true);
        if (fluted) { const p = sh.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 - 0.05 * Math.abs(Math.sin(a * 6)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } sh.computeVertexNormals(); }
        put(sh, mat, mtx(px, y0 + h / 2, pz));
        if (capital) B.lathe([[r * 0.9, 0], [r * 1.25, r * 0.4], [r * 1.5, r * 0.6], [r * 1.5, r * 0.85], [0.0001, r * 0.85]], mat, px, y0 + h - r * 0.4, pz, seg);
        return B;
      },
      // a gabled roof over w x d (ridge along x), eaves at y0, ridge height h, overhang o
      gable(w, d, h, mat, px, y0, pz, ry2 = 0, o = 0.6) {
        const W = w / 2 + o, D = d / 2 + o, t = 0.18;
        const g = new THREE.BufferGeometry(); const v = [];
        const quad = (a, b, c, e) => v.push(...a, ...b, ...c, ...a, ...c, ...e);
        quad([-W, 0, D], [W, 0, D], [W, h, 0], [-W, h, 0]); quad([W, 0, -D], [-W, 0, -D], [-W, h, 0], [W, h, 0]);
        quad([-W, -t, D], [-W, h - t, 0], [W, h - t, 0], [W, -t, D]); quad([W, -t, -D], [W, h - t, 0], [-W, h - t, 0], [-W, -t, -D]);
        v.push(-w / 2, 0, d / 2, -w / 2, h * (d / 2) / D, 0, -w / 2, 0, -d / 2); v.push(w / 2, 0, -d / 2, w / 2, h * (d / 2) / D, 0, w / 2, 0, d / 2);
        g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
        put(g, mat, mtx(px, y0, pz, ry2)); return B;
      },
      // a crenellated parapet along a wall top: Rajput rounded merlons ('kangura') or square ones
      parapet(x0, z0, x1, z1, y0, thick, mat, { h = 1.4, every = 1.6, round = true } = {}) {
        const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0), n = Math.floor(len / every);
        for (let i = 0; i < n; i++) { const u = (i + 0.5) * len / n, px = x0 + (x1 - x0) * u / len, pz = z0 + (z1 - z0) * u / len;
          if (round) { const s = new THREE.Shape(); const w = every * 0.36; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h * 0.55); s.quadraticCurveTo(w, h, 0, h * 1.05); s.quadraticCurveTo(-w, h, -w, h * 0.55); s.lineTo(-w, 0);
            const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -thick / 2); put(g, mat, mtx(px, y0, pz, ang)); }
          else B.box(every * 0.55, h, thick, mat, px, y0, pz, ang); }
        return B;
      },
      // a small domed pavilion on columns: the 'chhatri' of Rajasthan
      chhatri(r, h, mat, px, y0, pz, { cols = 6, domeMat = mat, slab = true } = {}) {
        for (let i = 0; i < cols; i++) { const a = i / cols * Math.PI * 2 + Math.PI / cols; B.column(r * 0.09, h, mat, px + Math.cos(a) * r * 0.8, y0, pz + Math.sin(a) * r * 0.8, { seg: 8 }); }
        if (slab) B.cyl(r * 1.15, r * 1.05, r * 0.16, mat, px, y0 + h, pz, cols * 4); // the overhanging eave (chhajja)
        B.dome(r * 0.85, domeMat, px, y0 + h + r * 0.16, pz, { onion: false, squash: 1.05 }); return B;
      },
      // ---- use ----
      // bottom: where the box starts (a railing up on a balcony does not stop you walking underneath)
      solid(lx, lz, w, d, ang = 0, top = 1e4, bottom = -1e4) { const [wx, wz] = toWorld(lx, lz); ctx.boxes.push({ x: wx, z: wz, hw: w / 2, hd: d / 2, a: ang + ry, top: y + top, bottom: y + bottom }); return B; },
      // t: how deep the floor is solid below its top (default: down to the ground, like a plinth or a step; a balcony
      // slab passes its own thickness, so you can walk under it). A floor too high to step onto works as a wall.
      floor(lx, lz, w, d, ang, yTop, t = 1e4) { const [wx, wz] = toWorld(lx, lz); ctx.floors.push({ x: wx, z: wz, hw: w / 2, hd: d / 2, a: ang + ry, y: y + yTop, t }); return B; },
      // an indoor room: inside it the camera stays under 'ceil' (metres above the base) and within the walls
      // cam: how far the third-person camera may stand back in this room (default 3.6 m)
      // base: the room's floor (metres above the building's base), for rooms on upper storeys: you are in the room
      // only between its floor and its ceiling, so the hall below and the room above are told apart
      zone(lx, lz, w, d, ceil, ang = 0, name = '', cam, base = 0) { const [wx, wz] = toWorld(lx, lz); ctx.zones.push({ x: wx, z: wz, hw: w / 2, hd: d / 2, a: ang + ry, y0: y + base, ceil: y + ceil, name, cam }); return B; },
      // a lamp: a point light (night, day intensities) and its glowing bulb
      light(lx, ly, lz, color = 0xffc080, night = 40, day = 4, dist = 30, bulb = 0.2) {
        const l = new THREE.PointLight(color, day, dist, 2); l.position.set(lx, ly, lz); group.add(l); ctx.lamps.push({ light: l, night, day });
        if (bulb) { const m = new THREE.Mesh(new THREE.SphereGeometry(bulb, 10, 8), M.lamp); m.position.set(lx, ly, lz); group.add(m); }
        return B;
      },
      // a place to sit (the astronaut can sit down when one is near): (lx, lz) the seat's centre, ly the height of
      // the seat's top above the building's base, ry the way a sitter faces (local +z turned by ry, like a stair)
      seat(lx, lz, ly, ry = 0, kind = 'chair') { const [wx, wz] = toWorld(lx, lz); (ctx.seats || (ctx.seats = [])).push({ x: wx, z: wz, y: y + ly, ry: ry + ry0, kind }); return B; },
      // a row of seats from (x0, z0) to (x1, z1), one every 'gap' metres (benches, stadium rows, theatre tiers)
      seatRow(x0, z0, x1, z1, ly, ry = 0, gap = 0.6, kind = 'bench') { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(L / gap)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; B.seat(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, ly, ry, kind); } return B; },
      // a coarse circle for the rover and the lander (the astronaut uses the boxes)
      vehicleCircle(r, top, wall = false) { ctx.colliders.push({ x, z, r, top: y + top, wall, walk: false }); return B; },
      // a sloping floor (a flight of stairs, a ramp): w across, d along its local +z, rising from yA to yB along it
      ramp(lx, lz, w, d, ang, yA, yB, t = 1e4) { const [wx, wz] = toWorld(lx, lz); ctx.floors.push({ ramp: true, x: wx, z: wz, hw: w / 2, hd: d / 2, a: ang + ry, y0: y + yA, y1: y + yB, y: y + Math.max(yA, yB), t }); return B; },
      // a helical floor (a spiral stair) round (lx, lz) between radii r0 and r1: from angle a0 (atan2(z, x) in the
      // building's frame), turning dir (+1 / -1) through S radians while rising from yA to yB
      helix(lx, lz, r0, r1, a0, dir, S, yA, yB, t = 0.4) { const [wx, wz] = toWorld(lx, lz); ctx.floors.push({ helix: true, x: wx, z: wz, r0, r1, a0: a0 - ry, dir, S, y0: y + yA, y1: y + yB, y: y + yB, t, hw: r1, hd: r1, a: 0 }); return B; },
      // designed staircases, slabs with stairwells and railings (stairs.js)
      staircase(o) { return staircase(B, o); },
      deck(w, d, t, mat, px, yTop, pz, ang = 0, holes = []) { deck(B, w, d, t, mat, px, yTop, pz, ang, holes); return B; },
      rail(o, x0, z0, x1, z1, yy) { levelRail(B, { x: 0, z: 0, r: 0 }, { style: 'timber', mat: M.darkWood, rail: M.darkWood, trim: M.wood, ...o }, x0, z0, x1, z1, yy); return B; },
      plain(mesh) { group.add(mesh); plain.push(mesh); return mesh; },
      // a live flame (fx.js) standing on x, y, z, h metres tall: torches, braziers, lamps; all of a building's
      // flames are one instanced mesh, brighter at night
      flame(px, py, pz, h = 0.8) { fires.push([px, py, pz, h]); return B; },
      done() {
        for (const [mat, geos] of parts) {
          if (mat.userData && mat.userData.worldUV) for (const gg of geos) worldUV(gg, mat.userData.worldUV, gg.userData.uvMask);
          const g = mergeGeometries(geos, false); if (!g) continue;
          const m = new THREE.Mesh(g, mat); m.castShadow = !mat.isMeshBasicMaterial && !(mat.userData && mat.userData.glow); m.receiveShadow = !mat.isMeshBasicMaterial; group.add(m);
          if (mat.userData && mat.userData.glow && !ctx.lamps.some((l) => l.mat === mat)) ctx.lamps.push({ mat, day: mat.userData.glow[0], night: mat.userData.glow[1] });
        }
        if (fires.length) { const f = flames(fires); group.add(f); ctx.lamps.push({ mat: f.material, day: 0.55, night: 1.5 }); }
        group.updateMatrixWorld(true); return group;
      },
    };
    return B;
  }
  return { building, M };
}
