// The buildings of Ekatva: a golden-sandstone Rajput hill fort (with a pillared audience hall you can walk into)
// and an open-air stone amphitheatre. Built with the kit (buildings/kit.js). Throwaway sketch code.
import * as THREE from 'three';
import { FORT, AMPHI, RIVER, FORDS, E_AY } from '../fields.js';
import { archPoints } from './kit.js';

const PI = Math.PI;
const C = '[CONTENT — you supply]';

// ---------- geometry helpers ----------
// a triangle soup with explicit normals; quads are wound to face their normal
function soup() {
  const pos = [], nor = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const S = {
    // a quad a b c d (in order round its edge) with corner normals (one normal for a flat face)
    quad(a, b, c, d, na, nb = na, nc = na, nd = na) {
      const n = [na[0] + nb[0] + nc[0] + nd[0], na[1] + nb[1] + nc[1] + nd[1], na[2] + nb[2] + nc[2] + nd[2]];
      const cr = cross(sub(b, a), sub(c, a));
      if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) { [b, d] = [d, b]; [nb, nd] = [nd, nb]; }
      pos.push(...a, ...b, ...c, ...a, ...c, ...d); nor.push(...na, ...nb, ...nc, ...na, ...nc, ...nd); return S;
    },
    // a flat quad, its normal worked out and pointed along 'hint'
    face(a, b, c, d, hint) { let n = cross(sub(b, a), sub(d, a)); const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) n = n.map((v) => -v); return S.quad(a, b, c, d, n); },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; },
  };
  return S;
}

// a profile of [r, y] points swept round the y axis from angle p0 to p1 (x = r sin p, z = r cos p); a riser
// going up faces the centre, a tread faces up
function sweep(prof, p0, p1, seg) {
  const S = soup(), P = (r, y, p) => [r * Math.sin(p), y, r * Math.cos(p)];
  for (let k = 0; k + 1 < prof.length; k++) {
    const [ra, ya] = prof[k], [rb, yb] = prof[k + 1]; let nr = -(yb - ya), ny = rb - ra; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
    const N = (p) => [nr * Math.sin(p), ny, nr * Math.cos(p)];
    for (let j = 0; j < seg; j++) { const a = p0 + (p1 - p0) * j / seg, b = p0 + (p1 - p0) * (j + 1) / seg;
      S.quad(P(ra, ya, a), P(ra, ya, b), P(rb, yb, b), P(rb, yb, a), N(a), N(b), N(b), N(a)); }
  }
  return S.geo();
}

// a curved Bengal roof (bangaldar): w along x, d along z, rising h; the eaves droop toward the corners
function banglaGeo(w, d, h, t = 0.16, nu = 14, nv = 10) {
  const Y = (u, v) => h * (1 - v * v) * (1 - 0.28 * u * u) - 0.22 * h * u * u * (0.4 + 0.6 * v * v);
  const pos = [], idx = []; const grid = (off, flip) => { const b = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = -1 + 2 * i / nu, v = -1 + 2 * j / nv; pos.push(u * w / 2, Y(u, v) + off, v * d / 2); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; if (flip) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1); } };
  grid(0, false); grid(-t, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// one Rajput merlon (kangura), the same shape as the kit's parapet
function merlonGeo(every = 1.6, h = 1.4, thick = 0.7) {
  const s = new THREE.Shape(), w = every * 0.36; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h * 0.55); s.quadraticCurveTo(w, h, 0, h * 1.05); s.quadraticCurveTo(-w, h, -w, h * 0.55); s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -thick / 2); return g;
}

// a placeholder board
function board(text, w, h) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const x = c.getContext('2d');
  x.fillStyle = '#2a1c12'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#c9a050'; x.lineWidth = 14; x.strokeRect(20, 20, c.width - 40, c.height - 40);
  x.fillStyle = '#f0dcb0'; x.font = '600 64px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
}

// golden Jaisalmer stone in large dressed blocks with fine joints (the kit's sandstone reads as small orange
// bricks at fort scale); box-projected like the kit's materials, worldUV metres per repeat
const STONE = {};
function stoneMats(M) {
  if (STONE.wall) return STONE;
  let seed = 9173; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = 'rgb(200,160,110)'; x.fillRect(0, 0, S, S);
  const rows = 6, h = S / rows;
  for (let j = 0; j < rows; j++) {
    let px = R() * S * 0.3;
    const start = px;
    while (px < start + S) {
      const w = S / 2.6 * (0.6 + R() * 0.8), k = 0.93 + R() * 0.09, warm = R() * 8;
      for (const ox of [0, -S]) {
        const g = x.createLinearGradient(0, j * h, 0, (j + 1) * h);
        g.addColorStop(0, `rgb(${236 * k + warm},${204 * k},${156 * k - warm})`); g.addColorStop(1, `rgb(${224 * k + warm},${188 * k},${138 * k - warm})`);
        x.fillStyle = g; x.fillRect(px + ox + 1.5, j * h + 1.5, w - 3, h - 3);
      }
      px += w;
    }
  }
  for (let i = 0; i < 16000; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '60,40,20' : '255,240,210'},${R() * 0.08})`; const r = 1 + R() * 2; x.fillRect(R() * S, R() * S, r, r); }
  for (let i = 0; i < 40; i++) { const sx = R() * S, sw = 4 + R() * 18, g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(90,60,30,0)'); g.addColorStop(R(), `rgba(90,60,30,${R() * 0.035})`); g.addColorStop(1, 'rgba(90,60,30,0)'); x.fillStyle = g; x.fillRect(sx, 0, sw, S); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const mk = (o, uv) => { const m = new THREE.MeshStandardMaterial(o); m.userData.worldUV = uv; return m; };
  STONE.wall = mk({ map: t, bumpMap: t, bumpScale: 0.5, roughness: 0.9, color: 0xfff6e8 }, 5.2);
  STONE.redPolish = M.sandFine.clone(); STONE.redPolish.color.set(0xa64e34); STONE.redPolish.roughness = 0.5;
  STONE.pave = mk({ map: t, bumpMap: t, bumpScale: 0.4, roughness: 0.85, color: 0xf4ead8 }, 3.4);
  return STONE;
}

// a sub-frame of a building: local x, z turned by ry about (ox, oz), lifted by oy
function frame(B, ox, oy, oz, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (x, z) => [ox + x * c + z * s, oz - x * s + z * c];
  const F = {
    P,
    box(w, h, d, mat, x, y, z, r = 0) { const [X, Z] = P(x, z); B.box(w, h, d, mat, X, oy + y, Z, ry + r); return F; },
    add(g, mat, x, y, z, r = 0, rx = 0, rz = 0, sc = 1) { const [X, Z] = P(x, z); B.add(g, mat, X, oy + y, Z, ry + r, rx, rz, sc); return F; },
    cyl(r0, r1, h, mat, x, y, z, seg = 16) { const [X, Z] = P(x, z); B.cyl(r0, r1, h, mat, X, oy + y, Z, seg); return F; },
    lathe(prof, mat, x, y, z, seg = 16) { const [X, Z] = P(x, z); B.lathe(prof, mat, X, oy + y, Z, seg); return F; },
    dome(r, mat, x, y, z, o) { const [X, Z] = P(x, z); B.dome(r, mat, X, oy + y, Z, o); return F; },
    column(r, h, mat, x, y, z, o) { const [X, Z] = P(x, z); B.column(r, h, mat, X, oy + y, Z, o); return F; },
    chhatri(r, h, mat, x, y, z, o) { const [X, Z] = P(x, z); B.chhatri(r, h, mat, X, oy + y, Z, o); return F; },
    arch(w, h, pier, d, mat, x, y, z, r = 0, type = 'cusped') { const [X, Z] = P(x, z); B.arch(w, h, pier, d, mat, X, oy + y, Z, ry + r, type); return F; },
    parapet(x0, z0, x1, z1, y0, t, mat, o) { const [a, b] = P(x0, z0), [e, f] = P(x1, z1); B.parapet(a, b, e, f, oy + y0, t, mat, o); return F; },
  };
  return F;
}

// ---------- Rajput parts ----------
// the arched spandrel of an arcade between two columns: like the kit's arch, but its piers stop at the springing,
// so the columns carry it
function spandrel(B, w, h, pier, d, mat, px, y0, pz, ry = 0, type = 'cusped') {
  const W = w + pier * 2, H = h + pier, a = archPoints(w, h, type).slice(1, -1), sp = a[0].y;
  const pts = [new THREE.Vector2(-W / 2, sp - 0.3), new THREE.Vector2(-w / 2, sp - 0.3), ...a.reverse(), new THREE.Vector2(w / 2, sp - 0.3), new THREE.Vector2(W / 2, sp - 0.3), new THREE.Vector2(W / 2, H), new THREE.Vector2(-W / 2, H)];
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d / 2);
  B.add(g, mat, px, y0, pz, ry);
}

const MERLON = merlonGeo(1.6, 1.4, 0.7), MERLON_S = merlonGeo(1.0, 0.8, 0.4);

// a ring of merlons round (x, z) at radius r; skip(x, z) leaves a gap (where a wall walk runs in). Returns the
// merlons placed ([x, z, angle]) and their spacing
function ringMerlons(B, x, y0, z, r, every, geo, mat, skip) {
  const n = Math.max(6, Math.round(2 * PI * r / every)), kept = [];
  for (let k = 0; k < n; k++) { const p = k / n * 2 * PI, px = x + r * Math.sin(p), pz = z + r * Math.cos(p);
    if (skip && skip(px, pz)) continue; B.add(geo, mat, px, y0, pz, p); kept.push([px, pz, p]); }
  return { kept, w: 2 * PI * r / n };
}

// [0, len] less the holes [a, b], as a list of spans
function cutSpans(len, holes) {
  const hs = holes.map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const out = []; let s0 = 0; for (const [a, b] of hs) { if (a > s0 + 0.05) out.push([s0, a]); s0 = Math.max(s0, b); } if (len > s0 + 0.05) out.push([s0, len]); return out;
}
// the stretch [t0, t1] of the line p + u t that lies within R of c (or null)
function within(p, u, c, R) { const rx = c[0] - p[0], rz = c[1] - p[1], tc = rx * u[0] + rz * u[1], d2 = rx * rx + rz * rz - tc * tc; if (d2 >= R * R) return null; const s = Math.sqrt(R * R - d2); return [tc - s, tc + s]; }
// a disc you can stand on, as overlapping rectangles inscribed in it (top yTop, solid t below)
function discFloor(B, x, z, R, yTop, t = 1e4) { for (let k = 1; k < 8; k++) { const a = k / 16 * PI; B.floor(x, z, 2 * R * Math.cos(a), 2 * R * Math.sin(a), 0, yTop, t); } }
// a slab with rectangular openings (stairwells), its top at yTop, centred on (px, pz): holes [{ cx, cz, w, d }] relative
// to its centre. floorT > 0 also makes it walkable (round the holes), solid floorT below its top
function holeSlab(B, mat, w, d, t, px, yTop, pz, holes, floorT = 0) {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)]);
  for (const h of holes) shape.holes.push(new THREE.Path([new THREE.Vector2(h.cx - h.w / 2, -(h.cz - h.d / 2)), new THREE.Vector2(h.cx - h.w / 2, -(h.cz + h.d / 2)), new THREE.Vector2(h.cx + h.w / 2, -(h.cz + h.d / 2)), new THREE.Vector2(h.cx + h.w / 2, -(h.cz - h.d / 2))]));
  B.add(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), mat, px, yTop - t, pz, 0, -PI / 2);
  if (!floorT) return;
  // walkable: the slab cut into strips round the holes
  const xs = [...new Set([-w / 2, w / 2, ...holes.flatMap((h) => [h.cx - h.w / 2, h.cx + h.w / 2])])].sort((a, b) => a - b);
  const zs = [...new Set([-d / 2, d / 2, ...holes.flatMap((h) => [h.cz - h.d / 2, h.cz + h.d / 2])])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) { let j0 = null;
    for (let j = 0; j < zs.length; j++) {
      const mx = (xs[i] + xs[i + 1]) / 2, mz = j + 1 < zs.length ? (zs[j] + zs[j + 1]) / 2 : 0;
      const ok = j + 1 < zs.length && !holes.some((h) => Math.abs(mx - h.cx) < h.w / 2 && Math.abs(mz - h.cz) < h.d / 2);
      if (ok && j0 === null) j0 = j;
      if (!ok && j0 !== null) { B.floor(px + mx, pz + (zs[j0] + zs[j]) / 2, xs[i + 1] - xs[i], zs[j] - zs[j0], 0, yTop, floorT); j0 = null; } } }
}
// a low wall (0.9 m) from (x0, z0) to (x1, z1) on a floor at y, that stops you falling (people below walk on)
function rail(B, mat, x0, z0, x1, z1, y, t = 0.3) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  B.box(len, 0.9, t, mat, mx, y, mz, ang); B.box(len + 0.1, 0.1, t + 0.1, mat, mx, y + 0.9, mz, ang); B.solid(mx, mz, len, t + 0.05, ang, y + 1.05, y - 0.2);
}

// a round bastion (burj): a battered drum from yb to yt, moulded bands, a corbelled gallery, merlons; a chhatri on top.
// Its top is a floor you can walk on (from the wall walks: onWalk(x, z) leaves gaps in the merlon ring where they run in)
function burj(B, M, x, z, r, yt, { yb = -10, chhatri = 0, onWalk } = {}) {
  B.cyl(r * 1.15, r, yt - yb, M.sand, x, yb, z, 36);
  B.cyl(r + 0.08, r + 0.08, 0.5, M.sandFine, x, yt - 4.2, z, 36);
  B.cyl(r, r + 0.55, 0.9, M.sandFine, x, yt - 1.2, z, 36); // corbelled ring under the gallery
  B.cyl(r + 0.55, r + 0.55, 0.35, M.sandFine, x, yt - 0.3, z, 36);
  const ring = ringMerlons(B, x, yt, z, r + 0.25, 1.6, MERLON, M.sand, onWalk);
  for (const [px, pz, p] of ring.kept) B.solid(px, pz, ring.w + 0.05, 0.75, p, yt + 1.5, yt - 0.2);
  discFloor(B, x, z, r + 0.3, yt); // the top, and the drum below it
  if (chhatri) { const pr = chhatri * 1.25; B.cyl(pr, pr, 0.45, M.sandFine, x, yt, z, 16); discFloor(B, x, z, pr, yt + 0.45, 1); // a plinth you step up onto
    B.chhatri(chhatri, chhatri * 1.35, M.sandFine, x, yt + 0.45, z, { cols: 8 }); }
}

// a battered curtain wall along the inner-face line p0 -> p1, its outer face sloping out toward the foot. Its top is a
// wall walk between the merlons (outside) and a low parapet (on the courtyard side); where it runs into a bastion
// (burjs: [x, z, r, top]) steps climb to the bastion's top. gaps: [x, z, half-length] openings in the inner parapet
// (where stairs come up from the courtyard, or a roof joins)
function curtain(B, M, p0, p1, { yb = -10, yt = 14, tTop = 3, tBot = 6, windows = 0, burjs = [], gaps = [] } = {}) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  let nx = uz, nz = -ux; const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; } // outward
  const at = (p, off, y) => [p[0] + nx * off, y, p[1] + nz * off];
  const S = soup();
  const I0b = at(p0, 0, yb), I1b = at(p1, 0, yb), I0t = at(p0, 0, yt), I1t = at(p1, 0, yt);
  const O0b = at(p0, tBot, yb), O1b = at(p1, tBot, yb), O0t = at(p0, tTop, yt), O1t = at(p1, tTop, yt);
  S.face(I0b, I1b, I1t, I0t, [-nx, 0, -nz]); S.face(O0b, O1b, O1t, O0t, [nx, 0.2, nz]); S.face(I0t, I1t, O1t, O0t, [0, 1, 0]);
  S.face(I0b, O0b, O0t, I0t, [-ux, 0, -uz]); S.face(I1b, O1b, O1t, I1t, [ux, 0, uz]);
  B.add(S.geo(), M.sand);
  const ang = Math.atan2(-dz, dx), off = (y) => tTop + (tBot - tTop) * (yt - y) / (yt - yb);
  for (const [y, h] of [[yt - 3.2, 0.4], [yt - 0.6, 0.6]]) { const o = off(y) + 0.12; B.box(len, h, 0.4, M.sandFine, mx + nx * o, y, mz + nz * o, ang); } // string course, coping
  // a point at distance t along the wall, o out from its inner face
  const P = (t, o) => [p0[0] + ux * t + nx * o, p0[1] + uz * t + nz * o];
  const L = (o) => P(0, o), u = [ux, uz];
  const holes = (o, grow) => burjs.map(([bx, bz, r]) => within(L(o), u, [bx, bz], r + grow)).filter(Boolean);
  const gapT = gaps.map(([gx, gz, h]) => { const rx = gx - p0[0], rz = gz - p0[1], t = rx * ux + rz * uz, o = rx * nx + rz * nz; return o > -4 && o < 5 ? [t - h, t + h] : null; }).filter(Boolean);
  // the merlons outside, and the low parapet inside: not across the bastions' tops
  for (const [a, b] of cutSpans(len, holes(tTop - 0.4, 0.4))) { const [x0, z0] = P(a, tTop - 0.4), [x1, z1] = P(b, tTop - 0.4), [cx, cz] = P((a + b) / 2, 2.72);
    B.parapet(x0, z0, x1, z1, yt, 0.7, M.sand, { h: 1.4, every: 1.6 }); B.solid(cx, cz, b - a, 0.95, ang, yt + 1.6, yt - 0.2); }
  for (const [a, b] of cutSpans(len, [...holes(0.2, 0.3), ...gapT])) { const [cx, cz] = P((a + b) / 2, 0.2);
    B.box(b - a, 0.9, 0.4, M.sand, cx, yt, cz, ang); B.solid(cx, cz, b - a, 0.5, ang, yt + 1.0, yt - 0.2); }
  // the wall itself, its top the walk
  const d = off(0) + 0.3, [fx, fz] = P(len / 2, d / 2); B.floor(fx, fz, len, d, ang, yt);
  // a straight masonry flight up onto each bastion's top where the walk runs into it, on the walk's centre line,
  // parapets both sides, arriving at a landing just inside the bastion's rim
  const WC = 1.33, WW = 1.85;
  for (const [bx, bz, r, byt] of burjs) {
    const H = byt - yt, iv = within(L(WC), u, [bx, bz], r + 0.35); if (!iv || H < 0.05) continue;
    const Ls = Math.max(2, Math.round(H / 0.18)) * 0.29;
    for (const [t0, dir] of [[iv[0], -1], [iv[1], 1]]) { const tf = t0 + dir * Ls; if (t0 < 0 || t0 > len || tf < -0.3 || tf > len + 0.3) continue; // (not where the walk runs straight into the gatehouse)
      const [lx, lz] = P(t0 - dir * 0.6, WC); B.box(1.2, H, WW, M.sand, lx, yt, lz, ang); B.floor(lx, lz, 1.2, WW, ang, byt);
      const [fx, fz] = P(tf, WC);
      B.staircase({ plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, x: fx, z: fz, ry: Math.atan2(-dir * ux, -dir * uz), y0: yt, y1: byt, w: 1.6, sides: ['rail', 'rail'], base: yt });
    }
  }
  for (let i = 0; i < windows; i++) { const u = (i + 1) / (windows + 1), o = off(9.5);
    jharokha(frame(B, p0[0] + dx * u + nx * o, 0, p0[1] + dz * u + nz * o, Math.atan2(nx, nz)), M, 0, 8.6, 2.0, 1.0, { roof: 'dome' }); }
}

// a projecting balcony (jharokha) on a wall face: F is a frame whose +z points out of the wall, its origin on the face
// open: you step out into it from a room behind (no lit backdrop across its opening)
function jharokha(F, M, x, y, w, d = 1.3, { roof = 'bangla', mat = M.sandFine, open = false } = {}) {
  for (let k = 0; k < 4; k++) F.box(w * (0.45 + 0.15 * k), 0.3, d * (0.35 + 0.2 * k), mat, x, y - 1.2 + k * 0.3, d * (0.35 + 0.2 * k) / 2); // corbelled base
  F.lathe([[0.001, 0], [0.12, 0.15], [0.2, 0.5], [0.25, 0.6]], mat, x, y - 1.8, d * 0.25, 8); // pendant
  F.box(w + 0.2, 0.22, d + 0.1, mat, x, y, (d + 0.1) / 2);
  F.box(w - 0.1, 0.85, 0.08, M.jali, x, y + 0.22, d - 0.08); for (const s of [-1, 1]) F.box(0.08, 0.85, d - 0.1, M.jali, x + s * (w / 2 - 0.08), y + 0.22, d / 2);
  F.box(w + 0.05, 0.1, 0.14, mat, x, y + 1.07, d - 0.08);
  const n = w > 3 ? 3 : 2, bay = (w - 0.2) / n, ch = 2.1;
  for (let i = 0; i <= n; i++) F.column(0.075, ch, mat, x - (w - 0.2) / 2 + i * bay, y + 0.22, d - 0.1, { seg: 8 });
  for (let i = 0; i < n; i++) F.arch(bay - 0.16, ch - 0.1, 0.08, 0.1, mat, x - (w - 0.2) / 2 + (i + 0.5) * bay, y + 0.22, d - 0.1);
  for (const s of [-1, 1]) F.arch(d - 0.3, ch - 0.1, 0.08, 0.1, mat, x + s * (w / 2 - 0.1), y + 0.22, d / 2, PI / 2);
  if (!open) F.box(w - 0.4, ch, 0.06, M.warm, x, y + 0.22, 0.04); // a lit room behind
  const top = y + 0.22 + ch + 0.08;
  F.add(new THREE.BoxGeometry(w + 0.9, 0.1, d + 0.7), mat, x, top + 0.12, (d + 0.7) / 2 - 0.15, 0, 0.22); // chhajja
  if (roof === 'bangla') { F.add(banglaGeo(w + 0.5, d + 0.4, 0.9), mat, x, top + 0.2, d / 2); F.lathe([[0.1, 0], [0.16, 0.12], [0.06, 0.26], [0.1, 0.36], [0.001, 0.55]], M.brass, x, top + 1.05, d / 2, 8); }
  else F.dome(Math.min(w, d) * 0.45, mat, x, top + 0.2, d / 2, { squash: 1.1 });
}

// a hanging lantern below (x, yTop, z): chain, brass cap and base, a glowing body
function lantern(F, M, x, yTop, z, chain = 1.5) {
  const y = yTop - chain;
  F.cyl(0.02, 0.02, chain, M.dark, x, y, z, 4);
  F.lathe([[0.001, 0], [0.16, 0.08], [0.24, 0.2]], M.brass, x, y - 1.1, z, 8);
  F.cyl(0.2, 0.17, 0.55, M.warm, x, y - 0.9, z, 8);
  F.lathe([[0.27, 0], [0.22, 0.18], [0.09, 0.32], [0.04, 0.4], [0.001, 0.42]], M.brass, x, y - 0.38, z, 8);
}

// ---------- the fort ----------
function buildFort(kit, lightsLeft) {
  const ST = stoneMats(kit.M), M = { ...kit.M, sand: ST.wall };
  const [fx, fz] = FORT; const ry = Math.atan2(-fx, -fz); // its gate (+z) looks toward the landing site
  const B = kit.building(fx, fz, ry, 34);
  const F = frame(B, 0, 0, 0, 0);
  const water = new THREE.MeshStandardMaterial({ color: 0x20494f, roughness: 0.05, metalness: 0.4 });
  const YC = 1.5; // courtyard paving
  const WT = 14; // wall top

  // ----- curtain walls and bastions -----
  // the inner faces: front (gate) at z = 36, sides at x = +-38, chamfered to the back at z = -38
  const outline = [[34, 36], [38, 32], [38, -20], [22, -38], [-22, -38], [-38, -20], [-38, 32], [-34, 36]];
  const BURJ = []; // [x, z, r, top, chhatri]
  for (const s of [-1, 1]) BURJ.push([s * 38.6, 36.6, 8, WT + 2, 2.4], [s * 41, 6, 6, WT + 1, 0], [s * 41.2, -21.6, 7, WT + 1.5, 2], [s * 23.4, -41.2, 7, WT + 1.5, 0], [s * 13.8, 41.5, 5.8, WT + 3, 2.0]); // front corners, mid sides, rear corners, rear, the gate's
  BURJ.push([0, -41.5, 5.5, WT + 1, 0]);
  // the wall walks: up from the courtyard by a stair on each side arcade's roof, against the curtain wall (arriving at
  // z ~ 23.2), and joined to the palace wings' roofs where the rear chamfers pass behind them
  const gaps = []; for (const s of [-1, 1]) gaps.push([s * 38, 23.24, 0.85], [s * 29.86, -29.16, 3.5]);
  const walls = [[[-34, 36], [-9, 36], 1], [[9, 36], [34, 36], 1]]; for (let i = 0; i + 1 < outline.length; i++) walls.push([outline[i], outline[i + 1], [0, 2, 1, 0, 1, 2, 0][i]]);
  for (const [p0, p1, windows] of walls) curtain(B, M, p0, p1, { windows, burjs: BURJ, gaps });
  const onWalk = (x, z) => walls.some(([p0, p1]) => { const dx = p1[0] - p0[0], dz = p1[1] - p0[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (nx * (p0[0] + p1[0]) + nz * (p0[1] + p1[1]) < 0) { nx = -nx; nz = -nz; }
    const t = (x - p0[0]) * ux + (z - p0[1]) * uz, o = (x - p0[0]) * nx + (z - p0[1]) * nz; return t > 0 && t < len && o > -0.3 && o < 3.3; });
  for (const [x, z, r, yt, chhatri] of BURJ) burj(B, M, x, z, r, yt, { chhatri, onWalk });

  // ----- the gate (pol) -----
  const GZ0 = 34.5, GZ1 = 46, GW = 9, GH = 23, GM = (GZ0 + GZ1) / 2, PW = 3.25, AH = 11.5; // PW: half the passage's width
  B.box(GW * 2, YC + 10, GZ1 - GZ0, M.sand, 0, -10, GM); // footing
  for (const s of [-1, 1]) { B.box(GW - PW, GH - YC, GZ1 - GZ0 - 1, M.sand, s * (PW + (GW - PW) / 2), YC, GM); B.solid(s * (PW + (GW - PW) / 2), GM, GW - PW, GZ1 - GZ0, 0, GH); }
  const gateOp = [{ u: GW, w: 2 * PW, h: AH, type: 'cusped' }];
  B.wall(-GW, GZ1 - 0.5, GW, GZ1 - 0.5, GH - YC, 1, M.sand, YC, gateOp); B.wall(-GW, GZ0 + 0.5, GW, GZ0 + 0.5, GH - YC, 1, M.sand, YC, gateOp);
  B.box(2 * PW + 0.1, GH - YC - AH, GZ1 - GZ0 - 1, M.sand, 0, YC + AH, GM); // over the passage
  B.slab(2 * PW, GZ1 - GZ0, 0.3, M.sandFine, 0, YC, GM);
  // pilasters at the gatehouse corners, a moulded arch frame and a rectangular surround (alfiz), brass rosettes
  for (const s of [-1, 1]) { B.box(1.0, GH - YC, 0.5, M.sandFine, s * (GW - 0.5), YC, GZ1 + 0.2); B.cyl(0.25, 0.25, GH - YC - 1, M.sandFine, s * (GW - 0.5), YC, GZ1 + 0.5, 12); }
  B.box(2 * GW + 0.4, 0.6, 0.7, M.sandFine, 0, -0.5, GZ1); // plinth band
  B.arch(2 * PW + 0.5, AH + 0.4, 0.5, 0.4, M.sandFine, 0, YC, GZ1 + 0.15); B.arch(2 * PW + 0.5, AH + 0.4, 0.5, 0.4, M.sandFine, 0, YC, GZ0 - 0.15);
  for (const s of [-1, 1]) { B.box(0.55, AH + 1.8, 0.4, M.sandFine, s * (PW + 1.35), YC, GZ1 + 0.15); B.cyl(0.45, 0.45, 0.16, M.brass, s * (PW - 0.1), YC + AH + 0.6, GZ1 + 0.38, 14); }
  B.box(2 * PW + 3.25, 0.55, 0.4, M.sandFine, 0, YC + AH + 1.8, GZ1 + 0.15);
  for (const y of [YC + AH + 2.9]) B.box(2 * GW, 0.35, 0.5, M.sandFine, 0, y, GZ1 + 0.1); // string courses
  // the doors, swung open against the passage walls, studded with brass
  for (const s of [-1, 1]) { B.box(0.25, AH - 1.6, 3.2, M.darkWood, s * (PW - 0.15), YC, GZ1 - 2.9); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) B.cyl(0.08, 0.03, 0.14, M.brass, s * (PW - 0.3), YC + 1.4 + i * 1.9, GZ1 - 4.0 + j * 1.0, 6); }
  // a grand jharokha over the arch, small ones beside it, the chhajja, merlons and two chhatris along the top
  const GF = frame(B, 0, 0, GZ1, 0); jharokha(GF, M, 0, YC + AH + 4.4, 6.2, 1.9);
  for (const s of [-1, 1]) jharokha(GF, M, s * 6.2, YC + AH + 4.8, 1.7, 1.0, { roof: 'dome' });
  B.add(new THREE.BoxGeometry(2 * GW + 1.2, 0.14, 1.5), M.sandFine, 0, GH - 0.45, GZ1 + 0.6, 0, 0.2);
  for (let i = 0; i < 10; i++) B.box(0.18, 0.5, 1.0, M.sandFine, -GW + 0.9 + i * (2 * GW - 1.8) / 9, GH - 0.95, GZ1 + 0.5);
  B.parapet(-GW, GZ1 - 0.3, GW, GZ1 - 0.3, GH, 0.6, M.sand, { h: 1.3, every: 1.4 }); B.parapet(-GW, GZ0 + 0.3, GW, GZ0 + 0.3, GH, 0.6, M.sand, { h: 1.3, every: 1.4 });
  for (const s of [-1, 1]) { B.box(3.2, 0.5, 3.2, M.sandFine, s * (GW - 1.8), GH, GZ1 - 1.8); B.chhatri(1.4, 2.2, M.sandFine, s * (GW - 1.8), GH + 0.5, GZ1 - 1.8, { cols: 6 }); }
  for (const s of [-1, 1]) { lantern(F, M, s * (PW + 1.0), YC + AH - 1.2, GZ1 + 0.95, 0.4); B.box(0.12, 0.12, 1.0, M.dark, s * (PW + 1.0), YC + AH - 1.2, GZ1 + 0.5); }
  // the approach: broad steps up to the gate, between low walls
  B.staircase({ plan: 'straight', style: 'masonry', mat: M.sandFine, trim: M.sandFine, x: 0, z: GZ1 + 6, ry: PI, y0: 0, y1: YC, w: 11, riseT: 0.25, going: 1.0, sides: ['open', 'open'], base: -1.5 });
  for (const s of [-1, 1]) { B.box(0.8, 1.6, 6.2, M.sand, s * 5.9, 0, GZ1 + 3); B.solid(s * 5.9, GZ1 + 3, 0.8, 6.2, 0, 2.2); B.cyl(0.35, 0.35, 0.6, M.sandFine, s * 5.9, 1.6, GZ1 + 5.8, 12); }

  // ----- the courtyard -----
  {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: 2, bevelEnabled: false });
    g.rotateX(-PI / 2); g.translate(0, YC - 2, 0); B.add(g, ST.pave);
    B.floor(0, 8, 76, 56, 0, YC); B.floor(0, -22, 44, 32, 0, YC);
  }
  const PZ = 10; // the pool's centre
  B.box(3.4, 0.05, 18, M.marble, 0, YC, 25); B.box(3.4, 0.05, 15, M.marble, 0, YC, -2.5); B.box(17, 0.05, 17, M.marble, 0, YC, PZ);
  for (const s of [-1, 1]) B.box(24.5, 0.05, 3.4, M.marble, s * 20.75, YC, PZ);
  // four parterres edged in red sandstone, each with a small fountain basin
  for (const sx of [-1, 1]) for (const [cz, hd] of [[22, 7], [-1, 7]]) { const cx = sx * 20;
    B.box(22, 0.08, 0.5, M.red, cx, YC, cz + hd); B.box(22, 0.08, 0.5, M.red, cx, YC, cz - hd); B.box(0.5, 0.08, 2 * hd, M.red, cx + 11, YC, cz); B.box(0.5, 0.08, 2 * hd, M.red, cx - 11, YC, cz);
    B.box(15, 0.06, 0.4, M.red, cx, YC, cz, PI / 4); B.box(15, 0.06, 0.4, M.red, cx, YC, cz, -PI / 4);
    B.cyl(1.4, 1.6, 0.5, M.sandFine, cx, YC, cz, 16); B.cyl(1.1, 1.1, 0.05, water, cx, YC + 0.44, cz, 16); }
  // the pool: marble rim, water, a lotus fountain
  for (const [w, d, x, z] of [[12.6, 0.7, 0, PZ + 6], [12.6, 0.7, 0, PZ - 6], [0.7, 12.6, 6, PZ], [0.7, 12.6, -6, PZ]]) { B.box(w, 0.5, d, M.marbleWhite, x, YC, z); B.solid(x, z, w, d, 0, YC + 0.5); }
  B.box(11.4, 0.2, 11.4, water, 0, YC + 0.05, PZ);
  B.lathe([[1.9, 0], [1.9, 0.25], [1.2, 0.4], [0.45, 0.5], [0.35, 1.4], [0.9, 1.6], [1.1, 1.75], [0.6, 1.85], [0.15, 1.9], [0.12, 2.5], [0.25, 2.6], [0.001, 2.8]], M.marbleWhite, 0, YC + 0.05, PZ, 20);
  // lantern posts along the paths (they glow at night)
  for (const [x, z] of [[-2.6, 31], [2.6, 31], [-2.6, 22], [2.6, 22], [-2.6, -1], [2.6, -1], [-14, PZ - 2.6], [-14, PZ + 2.6], [14, PZ - 2.6], [14, PZ + 2.6]]) {
    B.box(0.5, 1.6, 0.5, M.sandFine, x, YC, z); B.box(0.36, 0.5, 0.36, M.warm, x, YC + 1.6, z); B.box(0.6, 0.12, 0.6, M.sandFine, x, YC + 2.1, z); B.dome(0.28, M.sandFine, x, YC + 2.22, z, { finial: M.brass, seg: 8 });
  }
  // side arcades (dalans) along the walls: seven bays, the middle one on the courtyard's cross axis (z = PZ) closed by a
  // wall, against which a broad masonry stair climbs from the cross path to the dalan's roof terrace; on the terrace a
  // second flight rises against the curtain wall to the wall walk. Mirrored on the two sides
  for (const s of [-1, 1]) {
    const X = s * 33, Z0 = PZ - 21, Z1 = PZ + 21, n = 7, bay = (Z1 - Z0) / n, mid = 3;
    for (let i = 0; i < n; i++) if (i !== mid) B.arch(bay - 1.0, 4.6, 0.5, 0.8, M.sandFine, X, YC, Z0 + (i + 0.5) * bay, PI / 2);
    B.box(0.8, 5.1, bay, M.sand, X, YC, PZ); B.solid(X, PZ, 0.8, bay, 0, YC + 5.1); // the middle bay, walled
    for (let i = 0; i <= n; i++) { B.solid(X, Z0 + i * bay, 0.8, 1.0, 0, YC + 5.1); B.box(1.3, 0.5, 1.3, M.sandFine, X, YC, Z0 + i * bay); }
    B.box(0.8, 0.5, Z1 - Z0 + 1, M.sandFine, X, YC + 5.1, (Z0 + Z1) / 2); B.box(5.6, 0.35, Z1 - Z0 + 1, M.sand, X + s * 2.7, YC + 5.6, (Z0 + Z1) / 2);
    const SW1 = 3.0, sa = PZ - SW1 / 2 - 0.4, sb = PZ + SW1 / 2 + 0.4; // the stair's width, and the stretch of the front it covers
    for (const [a, b] of [[Z0 - 0.7, sa], [sb, Z1 + 0.7]]) B.add(new THREE.BoxGeometry(1.3, 0.1, b - a), M.sandFine, X - s * 0.6, YC + 5.45, (a + b) / 2, 0, 0, s * 0.25); // the eave
    const YR = YC + 5.95; // the roof terrace (it runs from the arcade's front to the wall at 38)
    B.floor(X + s * 2.3, (Z0 + Z1) / 2, 5.4, Z1 - Z0 + 1, 0, YR, 0.85);
    for (const [a, b] of [[Z0 - 0.5, sa], [sb, Z1 + 0.5]]) { B.parapet(X - s * 0.2, a, X - s * 0.2, b, YR, 0.3, M.sandFine, { h: 0.7, every: 0.9 }); B.solid(X - s * 0.2, (a + b) / 2, 0.4, b - a, 0, YR + 1.0, YR - 0.2); }
    for (const z of [Z0 - 0.35, Z1 + 0.35]) rail(B, M.sandFine, X - s * 0.4, z, s * 38, z, YR);
    // up from the courtyard: on the cross axis, rising toward the wall, arriving at the roof's front edge
    const n1 = Math.round((YR - YC) / 0.18), L1 = n1 * 0.29, xf = X - s * 0.4; // xf: the arcade's front face
    B.staircase({ plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, x: xf - s * L1, z: PZ, ry: s * PI / 2, y0: YC, y1: YR, w: SW1, sides: ['rail', 'rail'], base: YC });
    // on the roof: against the curtain wall, rising toward the front, to a landing beside the wall walk
    const ZS = PZ + 2.0, WS = 1.6, XS = s * (38 - 0.05 - WS / 2);
    const st = B.staircase({ plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, x: XS, z: ZS, ry: 0, y0: YR, y1: WT, w: WS, sides: s > 0 ? ['rail', 'wall'] : ['wall', 'rail'], base: YR, topLanding: 1.6 });
    const ze = ZS + st.L + 1.6 + 0.14; B.rail({ style: 'masonry', mat: M.sand, trim: M.sandFine }, XS - s * (WS / 2 + 0.28), ze, s * 38, ze, WT); // across the landing's end
    B.box(0.2, 4, Z1 - Z0, M.dark, s * 37.8, YC, (Z0 + Z1) / 2); // shade on the back wall
    for (let i = 0; i < n; i++) if (i !== mid) B.box(0.3, 2.4, 1.4, M.warm, s * 37.75, YC + 1.2, Z0 + (i + 0.5) * bay); // doorways lit within
  }

  // ----- the palace (mahal) -----
  const YP = 2.4, YH = 11.4, Y2 = YH + 6.1; // plinth top, hall ceiling, second-storey roof
  const AW = 5.1, AH2 = 7.6, AT = AH2 + 0.45, SP = AH2 - AW / 2 * 1.25; // the hall's arches: width, height, top, springing
  const HZ0 = -14, HZ1 = -36, HX = 18; // the hall: front arcade at z = -14, back wall at -36, sides at +-18
  B.slab(64, 26.1, YP + 1, M.sand, 0, YP, -24.95);
  B.staircase({ plan: 'straight', style: 'masonry', mat: M.sandFine, trim: M.sandFine, x: 0, z: -10.1, ry: PI, y0: YC, y1: YP, w: 36, going: 0.36, sides: ['open', 'open'], base: YC });
  for (const s of [-1, 1]) { B.box(0.8, 1.1, 0.8, M.sandFine, s * 18.4, YC, -10.5); B.box(0.95, 0.12, 0.95, M.sandFine, s * 18.4, YC + 1.1, -10.5); B.dome(0.3, M.sandFine, s * 18.4, YC + 1.22, -10.5, { seg: 10 }); B.solid(s * 18.4, -10.5, 0.8, 0.8, 0, YC + 1.5); } // pedestals
  // hall walls
  B.wall(-HX - 0.6, HZ1 - 0.6, HX + 0.6, HZ1 - 0.6, YH - YP, 1.2, M.plaster, YP);
  B.wall(-HX - 0.6, HZ0, -HX - 0.6, HZ1 - 1.2, YH - YP, 1.2, M.plaster, YP);
  B.wall(HX + 0.6, HZ0, HX + 0.6, HZ1 - 1.2, YH - YP, 1.2, M.plaster, YP, [{ u: 9, w: 2.4, h: 4.4, type: 'cusped' }]); // a door into the east chamber
  for (const s of [-1, 1]) B.arch(2.4, 4.4, 0.35, 0.15, M.sandFine, HX + 0.6 + s * 0.65, YP, HZ0 - 9, PI / 2);
  // front arcade: seven piers with paired colonnettes, six cusped arches
  for (let i = 0; i < 6; i++) B.arch(AW, AH2, 0.45, 1.0, M.sandFine, -15 + i * 6, YP, HZ0);
  for (let i = 0; i <= 6; i++) { const x = -18 + i * 6; B.solid(x, HZ0, 1.0, 1.0, 0, YH); for (const dz of [0.55, -0.55]) B.column(0.26, SP - 0.1, M.sandFine, x, YP, HZ0 + dz, { seg: 12, fluted: true }); }
  B.box(37.2, YH - YP - AT, 1.0, M.sandFine, 0, YP + AT, HZ0);
  B.add(new THREE.BoxGeometry(50, 0.16, 1.8), M.sandFine, 0, YH + 0.05, HZ0 + 0.8, 0, 0.18); // chhajja over the arcade
  for (let i = 0; i < 25; i++) B.box(0.18, 0.55, 1.2, M.sandFine, -24 + i * 2, YH - 0.55, HZ0 + 0.6); // its brackets
  // inside: columns joined by cusped arches both ways
  const rows = [-20, -26];
  for (const z of rows) { for (let i = 0; i < 6; i++) spandrel(B, AW, AH2, 0.45, 0.6, M.marbleWhite, -15 + i * 6, YP, z); B.box(36, YH - YP - AT, 0.6, M.marbleWhite, 0, YP + AT, z); }
  for (let i = 1; i <= 5; i++) { const x = -18 + i * 6;
    for (const [z0, z1] of [[HZ0, -20], [-20, -26]]) { spandrel(B, AW, AH2, 0.45, 0.6, M.marbleWhite, x, YP, (z0 + z1) / 2, PI / 2); B.box(0.6, YH - YP - AT, 6, M.marbleWhite, x, YP + AT, (z0 + z1) / 2); }
    for (const z of rows) { B.box(1.3, 0.35, 1.3, M.marbleWhite, x, YP, z); B.column(0.4, SP - 0.35 - 0.18, ST.redPolish, x, YP + 0.35, z, { seg: 16, fluted: true }); B.box(1.0, 0.25, 1.0, M.marbleWhite, x, YP + SP - 0.05, z); B.solid(x, z, 1.1, 1.1, 0, YH); }
  }
  for (const s of [-1, 1]) for (const z of rows) B.box(0.5, YH - YP, 1.0, M.plaster, s * (HX - 0.2), YP, z); // pilasters where the arches meet the walls
  // marble floor, coffered wooden ceiling
  B.box(36, 0.04, 22, M.marble, 0, YP, (HZ0 + HZ1) / 2);
  // the palace stair: a mirrored pair of marble dog-leg stairs in the hall's two back corners (the end bays behind the
  // second row of arches), from the hall up to the upper gallery. The first flight rises along the bay toward the back
  // wall, a half landing turns it, the second climbs back against the side wall between it and a spine wall and comes
  // up through a stairwell in the gallery's floor. UY: the gallery's floor (above the hall's ceiling)
  const UY = YH + 0.7, PSW = 1.6, PSG = 0.4, PSZ = -36 + PSW; // flight width, spine, the half landing's front
  const psN = Math.round((UY - YP) / 0.18), psN1 = Math.ceil(psN / 2), psRise = (UY - YP) / psN, psM = YP + psN1 * psRise, psL = psN1 * 0.29, PSF = PSZ + psL; // PSF: the foot line
  const PSH = { z0: -32.4, z1: PSF + 0.05, x0: HX - PSW - PSG, x1: HX + 0.15 }; // the stairwell, over the upper flight (x for the east side)
  const psHoles = (cx0, cz0) => [-1, 1].map((s) => ({ cx: s * (PSH.x0 + PSH.x1) / 2 - cx0, cz: (PSH.z0 + PSH.z1) / 2 - cz0, w: PSH.x1 - PSH.x0, d: PSH.z1 - PSH.z0 }));
  for (const s of [-1, 1]) {
    const x1 = s * (HX - PSW - PSG - PSW / 2), x2 = s * (HX - PSW / 2), xs = s * (HX - PSW - PSG / 2), G = { style: 'grand', mat: M.marble, trim: M.marbleWhite };
    B.staircase({ plan: 'straight', ...G, x: x1, z: PSF, ry: PI, y0: YP, y1: psM, w: PSW, sides: s > 0 ? ['wall', 'rail'] : ['rail', 'wall'], base: YP });
    B.box(2 * PSW + PSG, psM - YP, PSW, M.marble, s * (HX - PSW - PSG / 2), YP, PSZ - PSW / 2); B.floor(s * (HX - PSW - PSG / 2), PSZ - PSW / 2, 2 * PSW + PSG, PSW, 0, psM); // the half landing
    B.box(2 * PSW + PSG + 0.1, 0.08, PSW + 0.05, M.marbleWhite, s * (HX - PSW - PSG / 2), psM - 0.08, PSZ - PSW / 2);
    B.rail(G, s * (HX - 2 * PSW - PSG - 0.14), PSZ, s * (HX - 2 * PSW - PSG - 0.14), -36, psM);
    B.staircase({ plan: 'straight', ...G, x: x2, z: PSZ, ry: 0, y0: psM, y1: UY, w: PSW, sides: ['wall', 'wall'], base: YP });
    // the spine wall between the flights: up to a parapet beside the stairwell, behind it only to the hall's ceiling
    B.box(PSG, UY + 1.0 - YP, PSF - PSH.z0, M.marbleWhite, xs, YP, (PSF + PSH.z0) / 2); B.box(PSG, YH - YP, PSH.z0 - PSZ, M.marbleWhite, xs, YP, (PSH.z0 + PSZ) / 2);
    B.box(PSG + 0.16, 0.1, PSF - PSH.z0, M.marbleWhite, xs, UY + 1.0, (PSF + PSH.z0) / 2); B.solid(xs, (PSF + PSH.z0) / 2, PSG, PSF - PSH.z0, 0, UY + 1.1); B.solid(xs, (PSH.z0 + PSZ) / 2, PSG, PSH.z0 - PSZ, 0, YH);
    B.rail(G, xs + s * PSG / 2, PSH.z0 - 0.14, s * (HX + 0.2), PSH.z0 - 0.14, UY); // across the stairwell's back
  }
  holeSlab(B, M.darkWood, 37.2, 23.2, 0.14, 0, YH, (HZ0 + HZ1) / 2 - 0.6, psHoles(0, (HZ0 + HZ1) / 2 - 0.6));
  for (let i = 0; i <= 12; i++) { const x = -18 + i * 3;
    for (const [a, b] of Math.abs(x) > PSH.x0 ? [[HZ0, PSH.z1], [PSH.z0, HZ1]] : [[HZ0, HZ1]]) B.box(0.22, 0.3, a - b, M.wood, x, YH - 0.44, (a + b) / 2); }
  for (let j = 0; j <= 7; j++) { const z = HZ0 - j * 3.14, cut = z > PSH.z0 - 0.15 && z < PSH.z1 + 0.15;
    B.box(cut ? 2 * PSH.x0 : 36, 0.3, 0.22, M.wood, 0, YH - 0.44, z); }
  // blind cusped arches round the inner walls
  for (let i = 0; i < 6; i++) if (i === 1 || i === 4) B.arch(4.0, 5.4, 0.3, 0.12, M.marbleWhite, -15 + i * 6, YP, HZ1 + 0.06);
  for (const s of [-1, 1]) for (const z of [-17]) B.arch(3.6, 5.0, 0.3, 0.12, M.marbleWhite, s * (HX - 0.06), YP, z, PI / 2);
  // the dais at the back, with a marble baldachin under a gilded bangla roof
  B.staircase({ plan: 'straight', style: 'grand', mat: M.marble, trim: M.marbleWhite, x: 0, z: -29.9, ry: PI, y0: YP, y1: YP + 1.2, w: 9, going: 0.23, sides: ['open', 'open'], base: YP });
  B.slab(12, 4.5, 1.25, M.marble, 0, YP + 1.2, -33.75); B.solid(0, -33.75, 12, 4.4, 0, YP + 1.2);
  for (const s of [-1, 1]) B.box(1.5, 1.2, 4.5, M.marbleWhite, s * 6.75, YP, -33.75);
  { const yd = YP + 1.2; for (const [x, z] of [[-2.2, -32], [2.2, -32], [-2.2, -35.2], [2.2, -35.2]]) B.column(0.14, 3.0, M.marbleWhite, x, yd, z, { seg: 10 });
    for (const [x, z, r] of [[0, -32, 0], [0, -35.2, 0], [-2.2, -33.6, PI / 2], [2.2, -33.6, PI / 2]]) B.arch(r ? 2.9 : 4.0, 2.6, 0.12, 0.18, M.marbleWhite, x, yd, z, r);
    B.box(4.9, 0.25, 3.7, M.marbleWhite, 0, yd + 3.0, -33.6); B.add(banglaGeo(5.4, 4.2, 1.1), M.brass, 0, yd + 3.25, -33.6);
    B.box(2.6, 0.35, 1.6, M.fabric, 0, yd, -34.2); B.box(2.6, 1.0, 0.25, M.fabric, 0, yd + 0.35, -34.9); }
  // hanging lanterns; two real lights among them
  for (const x of [-15, -9, -3, 3, 9, 15]) for (const z of [-17, -23, -30]) if (!(Math.abs(x) < 4 && z === -30)) lantern(F, M, x, YH - 0.44, z, 2.2);
  for (const s of [-1, 1]) if (lightsLeft.n-- > 0) B.light(s * 9, YH - 3.3, -23, 0xffb36a, 70, 28, 34, 0);
  B.zone(0, (HZ0 + HZ1) / 2 - 0.3, HX * 2, Math.abs(HZ1 - HZ0) + 0.6, YH - 0.5, 0, 'The audience hall');

  // ----- the east chamber, off the hall -----
  const EX0 = HX + 1.2, EX1 = 32, EZ0 = -12, EZ1 = -32, YE = 9, ECX = (EX0 + EX1) / 2;
  B.wall(EX0 - 0.6, EZ0, EX1 + 0.5, EZ0, YE - YP, 1.0, M.plaster, YP, [{ u: 4.3, w: 1.6, h: 2.6, y0: 1.2, type: 'cusped' }, { u: 9.3, w: 1.6, h: 2.6, y0: 1.2, type: 'cusped' }]);
  B.wall(EX1, EZ0, EX1, EZ1, YE - YP, 1.0, M.plaster, YP); B.wall(EX0 - 0.6, EZ1, EX1 + 0.5, EZ1, YE - YP, 1.0, M.plaster, YP);
  for (const x of [EX0 + 3.7, EX0 + 8.7]) { B.box(1.6, 2.6, 0.06, M.jali, x, YP + 1.2, EZ0); B.box(2.4, 0.15, 0.7, M.sandFine, x, YP + 1.05, EZ0 + 0.35); B.arch(1.6, 2.6, 0.22, 0.2, M.sandFine, x, YP + 1.2, EZ0 + 0.55); }
  B.box(EX1 - EX0 + 1.4, 0.04, EZ0 - EZ1, M.marble, ECX, YP, (EZ0 + EZ1) / 2);
  B.box(EX1 - EX0 + 1.4, 0.2, EZ0 - EZ1 + 1, M.darkWood, ECX, YE - 0.2, (EZ0 + EZ1) / 2);
  for (let j = 1; j < 6; j++) B.box(EX1 - EX0, 0.25, 0.2, M.wood, ECX, YE - 0.45, EZ0 - j * 3.33);
  // niches with brass panels, a marble bench, a placeholder board
  for (const z of [-15.5, -20.5, -25.5, -29.5]) { B.arch(1.6, 2.6, 0.25, 0.1, M.sandFine, EX1 - 0.55, YP + 0.9, z, PI / 2); B.box(0.06, 2.0, 1.4, M.brass, EX1 - 0.52, YP + 1.0, z); }
  for (let i = 0; i < 3; i++) B.arch(2.0, 3.0, 0.25, 0.1, M.sandFine, EX0 + 2.2 + i * 4, YP + 0.6, EZ1 + 0.55);
  B.box(1.0, 0.5, 7, M.marbleWhite, EX1 - 1.4, YP, -22.5); B.solid(EX1 - 1.4, -22.5, 1.0, 7, 0, YP + 0.5);
  { const b = board(C, 3.2, 1.8); b.position.set(ECX, YP + 2.6, EZ1 + 0.58); B.plain(b); }
  lantern(F, M, ECX, YE - 0.45, -18, 1.2); lantern(F, M, ECX, YE - 0.45, -26, 1.2);
  if (lightsLeft.n-- > 0) B.light(ECX, YE - 2.4, -22, 0xffb878, 30, 12, 18, 0);
  B.zone(ECX, (EZ0 + EZ1) / 2, EX1 - EX0 - 0.5, EZ0 - EZ1 - 0.9, YE - 0.4, 0, 'The east chamber');
  // the west wing: the same front, closed behind
  B.box(EX1 - EX0 + 1, YE - YP, EZ0 - EZ1, M.plaster, -ECX, YP, (EZ0 + EZ1) / 2); 
  for (const x of [-2.5, 2.5]) { B.box(1.5, 2.5, 0.02, M.warm, -ECX + x, YP + 1.2, EZ0 + 0.03); B.box(1.6, 2.6, 0.04, M.jali, -ECX + x, YP + 1.2, EZ0 + 0.08); B.arch(1.6, 2.6, 0.22, 0.2, M.sandFine, -ECX + x, YP + 1.2, EZ0 + 0.1); B.box(2.4, 0.15, 0.7, M.sandFine, -ECX + x, YP + 1.05, EZ0 + 0.35); }
  // the wings' upper storey: a jharokha each, flat roofs with a parapet and a chhatri
  for (const s of [-1, 1]) {
    const cx = s * ECX, w = EX1 - EX0 + 1, d = EZ0 - EZ1, zc = (EZ0 + EZ1) / 2;
    B.box(w + 0.4, 0.5, d + 0.4, M.sandFine, cx, YE, zc);
    // the upper storey: solid, but under the palace's side block (x < XB) only up to the hall's ceiling, where the side
    // block's stair hall begins. The roof likewise stops at the side block, but for a strip in front of it
    const XB = 24, xi = s * EX0 - s * 0.5, xo = s * EX1 + s * 0.5, SZF = HZ0 - 0.4;
    B.box(Math.abs(xo - s * XB), 4.6, d, M.sand, (xo + s * XB) / 2, YE + 0.5, zc);
    B.box(XB - Math.abs(xi), 4.6, EZ0 - SZF, M.sand, (xi + s * XB) / 2, YE + 0.5, (EZ0 + SZF) / 2);
    B.box(XB - Math.abs(xi), YH - YE - 0.5, SZF - EZ1, M.sand, (xi + s * XB) / 2, YE + 0.5, (SZF + EZ1) / 2);
    const WF = frame(B, cx, 0, EZ0 + 0.2, 0); jharokha(WF, M, 0, YE + 1.4, 3.0, 1.2);
    for (const x of [-4, 4]) { WF.box(1.1, 2.1, 0.05, M.warm, x, YE + 1.4, -0.17); WF.arch(1.2, 2.2, 0.2, 0.2, M.sandFine, x, YE + 1.4, -0.1); }
    const yp = YE + 5.45, x0 = cx - w / 2, x1 = cx + w / 2, ro = xo + s * 0.3, ri = xi - s * 0.3, rz0 = EZ0 + 0.3, rz1 = EZ1 - 0.3;
    const roofs = [[(ro + s * XB) / 2, zc, Math.abs(ro - s * XB), rz0 - rz1], [(ri + s * XB) / 2, (rz0 + SZF) / 2, XB - Math.abs(ri), rz0 - SZF]];
    for (const [rx, rz, rw, rd] of roofs) B.box(rw, 0.35, rd, M.sandFine, rx, YE + 5.1, rz);
    B.parapet(x0, EZ0 + 0.1, x1, EZ0 + 0.1, yp, 0.35, M.sandFine, { h: 0.8, every: 1.0 }); B.parapet(cx + s * w / 2, EZ0, cx + s * w / 2, -25, yp, 0.35, M.sandFine, { h: 0.8, every: 1.0 });
    B.chhatri(2.0, 2.6, M.sandFine, cx + s * 2.5, yp, -24, { cols: 6 });
    // the roof is walkable: it meets the wall walk where the rear chamfer passes behind it (no parapet there), and
    // leads to the palace's upper gallery and terrace. Under it: the east chamber (the west wing is closed)
    for (const [rx, rz, rw, rd] of roofs) B.floor(rx, rz, rw, rd, 0, yp, s > 0 ? yp - YE : 1e4);
    B.solid((x0 + x1) / 2, EZ0 + 0.1, w + 0.6, 0.45, 0, yp + 1.2, yp - 0.2); B.solid(cx + s * w / 2, (EZ0 - 25) / 2, 0.45, EZ0 + 25 + 0.3, 0, yp + 1.2, yp - 0.2);
    rail(B, M.sandFine, s * 18.5, EZ0 + 0.3, s * 18.5, HZ0 + 0.4, yp, 0.25); // over the hall's arcade
    rail(B, M.sandFine, s * 24, EZ1 - 0.15, s * 27.6, EZ1 - 0.15, yp, 0.3); // over the palace's back court
  }

  // ----- the palace's upper storeys -----
  // the second storey: a long gallery over the audience hall (x +-18.2, z -14.4 .. -37.2), its floor UY, reached by the
  // palace stair from the hall (its stairwells in the back corners). Its three jharokhas on the front open from it over
  // the courtyard. Each side block (x 18.2 .. 24) holds a stair hall: from a doorway off the gallery a masonry stair
  // climbs against the outer wall to a landing at the wing's roof (YW: a door out onto it, and so to the wall walks)
  // and on up through the roof to the terrace (YT2)
  const YW = YE + 5.45, GZC = -25.8, YT2 = Y2 + 0.35;
  holeSlab(B, M.sand, 36.4, 22.8, UY - YH - 0.04, 0, UY - 0.04, GZC, psHoles(0, GZC));
  holeSlab(B, M.marble, 36.4, 22.8, 0.04, 0, UY, GZC, psHoles(0, GZC), UY - YH + 0.2);
  B.floor(0, HZ0 - 0.2, 36.4, 0.8, 0, UY, UY - YH + 0.2); // out to the jharokhas' doorways
  B.box(36.4, Y2 - YH, 0.8, M.sand, 0, YH, -37.6); B.solid(0, -37.6, 36.4, 0.8, 0, Y2); // back wall
  const SH = []; // the stair halls' terrace openings
  for (const s of [-1, 1]) {
    const XI = s * 18.4, XO = s * 23.8, xc = s * 21.1, SZF = HZ0 - 0.4, SZB = -31.0, szc = (SZF + SZB) / 2, SWd = 1.5, sx = s * (23.6 - SWd / 2);
    const sides = s > 0 ? ['wall', 'rail'] : ['rail', 'wall'], MS = { plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, ry: PI, w: SWd, sides, base: UY };
    const zA = -19.0, nA = Math.round((YW - UY) / 0.18), zL = zA - nA * 0.29, zB = zL - 2.0; // the first flight's foot, its top, the landing's end
    B.wall(XI, SZF, XI, -37.2, Y2 - YH, 0.4, M.sand, YH, [{ u: SZF + 17.5, w: 1.8, h: 3.0, y0: UY - YH, type: 'cusped', door: true }]);
    B.wall(XO, SZF, XO, -37.2, Y2 - YH, 0.4, M.sand, YH, [{ u: SZF - (zL + zB) / 2, w: 1.5, h: 2.6, y0: YW - YH, type: 'cusped', door: true }]);
    B.box(5.8, Y2 - YH, SZB + 37.2, M.sand, xc, YH, (SZB - 37.2) / 2); B.solid(xc, (SZB - 37.2) / 2, 5.8, SZB + 37.2, 0, Y2); // solid behind
    B.box(5.0, UY - YH, SZF - SZB, ST.pave, xc, YH, szc); B.floor(xc, szc, 5.0, SZF - SZB, 0, UY);
    for (const x of [XI + s * 0.21, XO - s * 0.21]) B.box(0.04, 0.12, SZF - SZB, M.sandFine, x, UY, szc); // skirtings
    B.box(0.3, 0.3, SZF - SZB, M.sandFine, XI + s * 0.35, Y2 - 0.3, szc); B.box(0.3, 0.3, SZF - zB + 1.2, M.sandFine, XO - s * 0.35, Y2 - 0.3, (SZF + zB - 1.2) / 2); // cornices (not over the stairwell)
    B.floor(XI, -17.5, 0.6, 1.8, 0, UY); B.floor(XO, (zL + zB) / 2, 0.6, 1.5, 0, YW); // thresholds
    B.staircase({ ...MS, x: sx, z: zA, y0: UY, y1: YW, topLanding: zL - zB });
    const stB = B.staircase({ ...MS, x: sx, z: zB, y0: YW, y1: YT2 });
    B.arch(1.8, 3.0, 0.2, 0.08, M.sandFine, s * 18.64, UY, -17.5, PI / 2); // door frames
    for (const x of [s * 23.56, s * 24.04]) B.arch(1.5, 2.6, 0.2, 0.08, M.sandFine, x, YW, (zL + zB) / 2, PI / 2);
    B.arch(1.8, 3.0, 0.25, 0.12, M.marbleWhite, s * 18.14, UY, -17.5, PI / 2); // the doorway's frame on the gallery's side
    lantern(F, M, s * 20.0, Y2 - 0.3, -17.0, 0.9); lantern(F, M, s * 20.0, Y2 - 0.3, -25.5, 0.9);
    B.zone(xc, szc, 5.0, SZF - SZB, Y2 - 0.1, 0, 'The palace stair', 2.5, UY - 0.3);
    SH.push({ s, x0: s * (sx - s * (SWd / 2 + 0.28)) , x1: 23.65, z0: zB - 1.3, z1: zB - stB.L - 0.03 }); // x0, x1 unsigned
  }
  B.box(49.6, 0.5, 1.6, M.sandFine, 0, YH, HZ0 - 0.2); // floor band
  const upOps = [], upWin = [-15.5, -6, 6, 15.5];
  for (const x of upWin) upOps.push({ u: 24 + x, w: 1.7, h: 2.9, y0: 1.1, type: 'cusped' });
  for (const x of [-12, 0, 12]) upOps.push({ u: 24 + x, w: x ? 2.6 : 3.6, h: 3.0, y0: 0.7, type: 'cusped', door: true });
  B.wall(-24, HZ0, 24, HZ0, Y2 - YH, 0.8, M.sand, YH, upOps, { solid: false });
  for (const [a, b] of cutSpans(48, [[22.7, 25.3], [10.7, 13.3], [34.7, 37.3]])) B.solid(-24 + (a + b) / 2, HZ0, b - a, 0.8, 0, Y2, YH); // the front wall, its jharokha doorways open (from the gallery's floor up)
  { const UF = frame(B, 0, 0, HZ0 + 0.4, 0);
    for (const x of upWin) { UF.box(1.7, 2.9, 0.05, M.jali, x, YH + 1.1, -0.4); UF.arch(1.7, 2.9, 0.22, 0.2, M.sandFine, x, YH + 1.1, 0.0); UF.box(2.5, 0.16, 0.6, M.sandFine, x, YH + 0.95, 0.2); }
    for (const [x, w, d] of [[0, 4.4, 1.6], [-12, 3.0, 1.3], [12, 3.0, 1.3]]) { jharokha(UF, M, x, YH + 0.85, w, d, { open: true });
      const zf = HZ0 + 0.4, yj = YH + 1.07; B.floor(x, zf + d / 2, w + 0.2, d + 0.1, 0, yj, 1.5); // step out into it: a jali screen round it
      B.solid(x, zf + d - 0.08, w, 0.25, 0, yj + 1.1, yj - 0.2); for (const s of [-1, 1]) B.solid(x + s * (w / 2 - 0.08), zf + d / 2, 0.25, d, 0, yj + 1.1, yj - 0.2); }
  }
  // inside the gallery: a wooden ceiling on beams, blind arches round the walls, lanterns, a long carpet
  B.box(36.4, 0.15, 22.8, M.darkWood, 0, Y2 - 0.15, GZC); for (let i = 0; i <= 12; i++) B.box(0.22, 0.28, 22.8, M.wood, -18 + i * 3, Y2 - 0.43, GZC);
  for (let i = 0; i < 6; i++) B.arch(3.6, 3.8, 0.3, 0.12, M.marbleWhite, -15 + i * 6, UY, -37.14);
  for (const s of [-1, 1]) for (const z of [-34.3]) B.arch(3.2, 3.6, 0.3, 0.12, M.marbleWhite, s * 18.14, UY, z, PI / 2);
  B.box(4, 0.03, 18, M.fabric, 0, UY, -24.5);
  for (const x of [-12, 0, 12]) for (const z of [-19, -31]) lantern(F, M, x, Y2 - 0.43, z, 1.2);
  B.zone(0, GZC, 36.2, 22.6, Y2 - 0.3, 0, 'The upper gallery', 4, UY - 0.3);
  B.add(new THREE.BoxGeometry(50, 0.16, 1.8), M.sandFine, 0, Y2 - 0.05, HZ0 + 0.7, 0, 0.18);
  for (let i = 0; i < 25; i++) B.box(0.18, 0.5, 1.1, M.sandFine, -24 + i * 2, Y2 - 0.55, HZ0 + 0.55);
  // the terrace on the gallery's roof: in front of and beside the third storey, up the stair halls in the side blocks
  holeSlab(B, M.sandFine, 48.6, 23.6, 0.35, 0, YT2, -26.3, SH.map((h) => ({ cx: h.s * (h.x0 + h.x1) / 2, cz: (h.z0 + h.z1) / 2 + 26.3, w: h.x1 - h.x0, d: h.z0 - h.z1 })), 0.45);
  B.floor(0, HZ0 - 0.05, 48.6, 0.9, 0, YT2, 0.45);
  for (const h of SH) { const R = { style: 'masonry', mat: M.sand, trim: M.sandFine }; // a parapet round each stairwell
    B.rail(R, h.s * (h.x0 - 0.14), h.z0 + 0.28, h.s * (h.x0 - 0.14), h.z1, YT2); B.rail(R, h.s * (h.x0 - 0.28), h.z0 + 0.14, h.s * 23.9, h.z0 + 0.14, YT2); }
  B.parapet(-24, HZ0 + 0.1, 24, HZ0 + 0.1, YT2, 0.4, M.sandFine, { h: 0.9, every: 1.1 }); B.solid(0, HZ0 + 0.1, 48.4, 0.5, 0, YT2 + 1.2, YT2 - 0.2);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[HZ0, -38]]) { B.parapet(s * 24.1, a, s * 24.1, b, YT2, 0.4, M.sandFine, { h: 0.9, every: 1.1 }); B.solid(s * 24.1, (a + b) / 2, 0.5, a - b, 0, YT2 + 1.2, YT2 - 0.2); }
    B.parapet(s * 19.5, -37.95, s * 24.1, -37.95, YT2, 0.3, M.sandFine, { h: 0.9, every: 1.1 }); B.solid(s * 21.8, -37.95, 4.8, 0.5, 0, YT2 + 1.2, YT2 - 0.2);
  }
  // the back of the palace, over the rear wall: lit windows and jharokhas looking out over the land
  { const BF = frame(B, 0, 0, -41.55, PI); // +z: out of the rear wall
    for (const x of [-15, -9, 9, 15]) { BF.box(1.2, 2.2, 0.1, M.warm, x, WT - 2.8, 0.05); BF.arch(1.3, 2.3, 0.2, 0.2, M.sandFine, x, WT - 2.8, 0.15); }
    jharokha(BF, M, -4.2, WT - 3.4, 2.6, 1.2); jharokha(BF, M, 4.2, WT - 3.4, 2.6, 1.2);
    for (const x of [-18, -12, -6, 0, 6, 12, 18]) { BF.box(1.1, 1.4, 0.05, M.warm, x, WT + 0.6, -3.5); BF.arch(1.2, 1.5, 0.15, 0.2, M.sandFine, x, WT + 0.6, -3.45); }
  }
  // corner chhatris on the terrace
  for (const s of [-1, 1]) { B.box(3.8, 0.5, 3.8, M.sandFine, s * 22, Y2 + 0.35, -16.2); B.floor(s * 22, -16.2, 3.8, 3.8, 0, Y2 + 0.85, 0.7); B.chhatri(1.7, 2.6, M.sandFine, s * 22, Y2 + 0.85, -16.2, { cols: 6 }); }
  // third storey, set back behind the terrace: a row of lit windows and three jharokhas
  const T0 = -17.5, TX = 19.5, Y3 = Y2 + 0.35, Y3T = Y3 + 5.6;
  B.box(2 * TX, Y3T - Y3, 37.6 + T0, M.sand, 0, Y3, (T0 - 37.6) / 2 - 0.4); B.solid(0, -27.6, 2 * TX, 20.9, 0, Y3T + 1, Y3 - 0.15);
  B.solid(0, T0 + 1.05, 4.0, 1.4, 0, Y3 + 4, Y3 - 0.15); for (const s of [-1, 1]) B.solid(s * 18.2, T0 + 0.85, 2.0, 1.0, 0, Y3 + 4, Y3 - 0.15); // its jharokhas' corbels
  { const ops = []; for (const x of [-15, -10, -4.5, 4.5, 10, 15]) ops.push({ u: TX + x, w: 1.5, h: 2.6, y0: 1.0, type: 'cusped' });
    B.wall(-TX, T0, TX, T0, Y3T - Y3, 0.7, M.sand, Y3, ops, { solid: false });
    B.box(2 * TX - 1, 3.2, 0.06, M.warm, 0, Y3 + 0.8, T0 - 0.5);
    const TF = frame(B, 0, 0, T0 + 0.35, 0);
    for (const x of [-15, -10, -4.5, 4.5, 10, 15]) { TF.box(1.5, 2.6, 0.05, M.jali, x, Y3 + 1.0, -0.35); TF.arch(1.5, 2.6, 0.2, 0.2, M.sandFine, x, Y3 + 1.0, 0); }
    jharokha(TF, M, 0, Y3 + 1.2, 3.8, 1.4); for (const s of [-1, 1]) jharokha(TF, M, s * 18.2, Y3 + 1.4, 1.8, 1.0, { roof: 'dome' });
    B.add(new THREE.BoxGeometry(2 * TX + 1.6, 0.14, 1.5), M.sandFine, 0, Y3T - 0.05, T0 + 0.55, 0, 0.2);
    B.box(2 * TX + 0.6, 0.35, 38 + T0 + 0.6, M.sandFine, 0, Y3T, (T0 - 37.6) / 2 - 0.4);
    for (const [x0, z0, x1, z1] of [[-TX, T0, TX, T0], [-TX, T0, -TX, -37.8], [TX, T0, TX, -37.8], [-TX, -37.8, TX, -37.8]]) B.parapet(x0, z0, x1, z1, Y3T + 0.35, 0.4, M.sandFine, { h: 0.9, every: 1.1 });
    for (const [x, z] of [[-TX + 1.6, T0 - 1.6], [TX - 1.6, T0 - 1.6], [-TX + 1.6, -36.2], [TX - 1.6, -36.2]]) { B.box(3.0, 0.4, 3.0, M.sandFine, x, Y3T + 0.35, z); B.chhatri(1.35, 2.2, M.sandFine, x, Y3T + 0.75, z, { cols: 6, domeMat: M.marbleWhite }); }
  }
  // the top: an open pavilion (baradari) carrying the principal dome
  { const PX = 9.5, PZ0 = -21.5, PZ1 = -35.5, Y4 = Y3T + 0.35, H4 = 5.2, cz = (PZ0 + PZ1) / 2;
    const ops = (n, len) => Array.from({ length: n }, (_, i) => ({ u: (i + 0.5) * len / n, w: len / n - 1.0, h: 3.8, type: 'cusped' }));
    B.wall(-PX, PZ0, PX, PZ0, H4, 0.8, M.sandFine, Y4, ops(5, 2 * PX), { solid: false }); B.wall(-PX, PZ1, PX, PZ1, H4, 0.8, M.sandFine, Y4, ops(5, 2 * PX), { solid: false });
    for (const s of [-1, 1]) B.wall(s * PX, PZ0 - 0.4, s * PX, PZ1 + 0.4, H4, 0.8, M.sandFine, Y4, ops(3, PZ0 - PZ1 - 0.8), { solid: false });
    B.box(2 * PX - 1, 0.1, PZ0 - PZ1 - 1, M.marble, 0, Y4, cz);
    B.box(2 * PX - 1, 0.06, PZ0 - PZ1 - 1, M.warm, 0, Y4 + H4 - 0.1, cz);
    B.add(new THREE.BoxGeometry(2 * PX + 2.4, 0.16, PZ0 - PZ1 + 2.4), M.sandFine, 0, Y4 + H4, cz);
    B.box(2 * PX + 0.6, 0.6, PZ0 - PZ1 + 0.6, M.sandFine, 0, Y4 + H4 + 0.1, cz);
    const yr = Y4 + H4 + 0.7;
    for (const [x0, z0, x1, z1] of [[-PX, PZ0, PX, PZ0], [-PX, PZ1, PX, PZ1], [-PX, PZ0, -PX, PZ1], [PX, PZ0, PX, PZ1]]) B.parapet(x0, z0, x1, z1, yr, 0.35, M.sandFine, { h: 0.8, every: 1.0 });
    B.cyl(5.6, 5.6, 0.6, M.sandFine, 0, yr, cz, 40); B.cyl(5.0, 5.0, 2.4, M.sand, 0, yr + 0.6, cz, 40);
    for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI; B.arch(1.0, 1.5, 0.12, 0.2, M.sandFine, Math.sin(a) * 5.0, yr + 0.9, cz + Math.cos(a) * 5.0, a); }
    B.cyl(5.0, 5.4, 0.4, M.sandFine, 0, yr + 3.0, cz, 40);
    B.dome(4.6, M.marbleWhite, 0, yr + 3.4, cz, { onion: true, squash: 0.95, seg: 40 });
    for (const [x, z] of [[-PX + 0.5, PZ0 + 0.5], [PX - 0.5, PZ0 + 0.5], [-PX + 0.5, PZ1 - 0.5], [PX - 0.5, PZ1 - 0.5]]) B.chhatri(1.4, 2.0, M.sandFine, x, yr, z, { cols: 6, domeMat: M.marbleWhite });
  }

  B.vehicleCircle(52, 26, true); // the rover and lander keep out; the astronaut uses the wall boxes
  B.done();
  return { x: fx, z: fz };
}

// ---------- the amphitheatre ----------
function buildAmphi(kit, lightsLeft) {
  const ST = stoneMats(kit.M), M = { ...kit.M, sand: ST.wall };
  const [ax, az] = AMPHI; const B = kit.building(ax, az, 2.4, E_AY);
  const R0 = 18, ROWS = 14, TREAD = 2.0, RISE = 0.5, RT = R0 + ROWS * TREAD, YT = ROWS * RISE + 0.5, RW = RT + 5, PH = 100 / 180 * PI; // the seats span -PH..PH round +z
  const WEDGES = 8, GAP = 0.05, wedge = (2 * PH) / WEDGES;
  // the orchestra
  B.cyl(R0 - 0.4, R0 - 0.4, 0.15, M.marble, 0, 0, 0, 64); B.cyl(R0, R0, 0.12, M.red, 0, 0, 0, 64);
  B.cyl(3, 3.2, 0.4, M.marbleWhite, 0, 0.1, 0, 32);
  // tiers in wedges, aisle stairs between them
  const prof = [[R0, 0]]; for (let i = 0; i < ROWS; i++) prof.push([R0 + i * TREAD, (i + 1) * RISE], [R0 + (i + 1) * TREAD, (i + 1) * RISE]);
  for (let k = 0; k < WEDGES; k++) {
    const a0 = -PH + k * wedge + (k ? GAP / 2 : 0), a1 = -PH + (k + 1) * wedge - (k < WEDGES - 1 ? GAP / 2 : 0);
    B.add(sweep(prof, a0, a1, 10), M.sand);
    for (const a of [a0, a1]) { const S = soup(), P = (r, y) => [r * Math.sin(a), y, r * Math.cos(a)], n = a === a0 ? [-Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), 0, -Math.sin(a)];
      for (let i = 0; i < ROWS; i++) S.face(P(R0 + i * TREAD, 0), P(R0 + (i + 1) * TREAD, 0), P(R0 + (i + 1) * TREAD, (i + 1) * RISE), P(R0 + i * TREAD, (i + 1) * RISE), n);
      B.add(S.geo(), M.sand); }
    for (let i = 0; i < ROWS; i++) { const r = R0 + i * TREAD, y = (i + 1) * RISE; B.add(sweep([[r - 0.06, y - 0.12], [r - 0.06, y + 0.04], [r + 0.45, y + 0.04]], a0, a1, 8), M.sandFine); } // dressed seat lips
  }
  for (let k = 1; k < WEDGES; k++) { const a = -PH + k * wedge;
    for (let i = 0; i < ROWS; i++) for (let s = 0; s < 2; s++) { const r = R0 + i * TREAD + (s + 0.5) * TREAD / 2, w = GAP * r + 0.1;
      B.box(w, i * RISE + (s + 1) * RISE / 2, TREAD / 2, M.sandFine, Math.sin(a) * r, 0, Math.cos(a) * r, a); } }
  // walkable: a box per row per half-wedge
  { const n = WEDGES * 2, h = PH / n;
    for (let i = 0; i < ROWS; i++) { const r = R0 + (i + 0.5) * TREAD;
      for (let j = 0; j < n; j++) { const a = -PH + (j + 0.5) * 2 * h, ch = 2 * (R0 + (i + 1) * TREAD) * Math.sin(h) + 0.3;
        B.floor(Math.sin(a) * r * Math.cos(h), Math.cos(a) * r * Math.cos(h), ch, TREAD + 0.05, a, (i + 1) * RISE); } } }
  // the rim: a walk, the outer wall, a crowning arcade
  B.add(sweep([[RT, ROWS * RISE], [RT, YT], [RW, YT], [RW, 0]], -PH, PH, 72), M.sand);
  B.add(sweep([[RW, 0.9], [RW + 0.25, 0.9], [RW + 0.25, 0]], -PH, PH, 72), M.sandFine); // plinth
  B.add(sweep([[RW, YT - 0.2], [RW + 0.3, YT - 0.2], [RW + 0.3, YT - 0.7], [RW, YT - 0.7]], -PH, PH, 72), M.sandFine); // cornice
  { const n = 16, h = PH / n; for (let j = 0; j < n; j++) { const a = -PH + (j + 0.5) * 2 * h, r = (RT + RW) / 2, ch = 2 * RW * Math.sin(h) + 0.3;
    B.floor(Math.sin(a) * r * Math.cos(h), Math.cos(a) * r * Math.cos(h), ch, RW - RT, a, YT);
    B.solid(Math.sin(a) * (RW + 0.2), Math.cos(a) * (RW + 0.2), ch, 1.2, a, YT + 5); } }
  for (const s of [-1, 1]) { const a = s * PH, rm = (R0 + 3 * TREAD + RW) / 2; B.solid(Math.sin(a) * rm, Math.cos(a) * rm, 0.8, RW - R0 - 3 * TREAD, a, YT + 5);
    const S = soup(), P = (r, y) => [r * Math.sin(a), y, r * Math.cos(a)];
    S.face(P(RT, 0), P(RW, 0), P(RW, YT), P(RT, YT), [s * Math.cos(a), 0, -s * Math.sin(a)]); B.add(S.geo(), M.sand); }
  const NA = 30, step = 2 * PH / NA, rA = RW - 0.35, archW = 2 * rA * Math.sin(step / 2);
  for (let j = 0; j < NA; j++) { const a = -PH + (j + 0.5) * step;
    B.arch(archW - 1.4, 5.2, 0.7, 0.3, M.sandFine, Math.sin(a) * (RW + 0.15), 0.9, Math.cos(a) * (RW + 0.15), a); // blind arcade outside
    B.arch(archW - 0.9, 3.9, 0.45, 0.6, ST.redPolish, Math.sin(a) * rA, YT, Math.cos(a) * rA, a); } // the crowning arcade
  for (let j = 0; j <= NA; j++) { const a = -PH + j * step; B.column(0.3, 3.2, ST.redPolish, Math.sin(a) * (rA - 0.55), YT, Math.cos(a) * (rA - 0.55), { seg: 10 }); }
  B.add(sweep([[rA - 0.6, YT + 4.35], [rA - 0.6, YT + 5.0], [rA + 0.55, YT + 5.0], [rA + 0.55, YT + 4.35], [rA - 0.6, YT + 4.35]], -PH, PH, 72), M.sandFine);
  for (let j = 0; j < NA * 2; j++) { const a = -PH + (j + 0.5) * step / 2; B.add(MERLON_S, M.sandFine, Math.sin(a) * (rA + 0.2), YT + 5.0, Math.cos(a) * (rA + 0.2), a); }
  for (const a of [-PH + 0.04, 0, PH - 0.04]) { const big = 1, x = Math.sin(a) * rA, z = Math.cos(a) * rA;
    B.box(3.4 * big, 0.5, 3.4 * big, M.sandFine, x, YT + 5.0, z, a); B.chhatri(1.6 * big, 2.4 * big, M.sandFine, x, YT + 5.5, z, { cols: 8, domeMat: M.marbleWhite }); }
  // torches along the rim (they glow at night)
  for (let j = 0; j <= NA; j += 3) { const a = -PH + j * step, r = RT + 0.8, x = Math.sin(a) * r, z = Math.cos(a) * r;
    B.cyl(0.08, 0.1, 2.0, M.dark, x, YT, z, 6); B.lathe([[0.05, 0], [0.32, 0.15], [0.34, 0.28], [0.001, 0.28]], M.brass, x, YT + 2.0, z, 10); B.lathe([[0.22, 0], [0.16, 0.3], [0.001, 0.75]], M.warm, x, YT + 2.2, z, 8); }
  // the stage (toward -z) and its two-storey arcaded backdrop
  const SZ0 = -R0 + 1, SZ1 = -27, SW = 22, YS = 1.4;
  B.slab(2 * SW, SZ0 - SZ1, YS + 0.2, M.sandFine, 0, YS, (SZ0 + SZ1) / 2);
  B.box(2 * SW - 0.4, 0.04, SZ0 - SZ1 - 0.4, M.darkWood, 0, YS, (SZ0 + SZ1) / 2);
  for (let i = 0; i < 9; i++) B.arch(1.5, 1.0, 0.3, 0.12, M.red, -18 + i * 4.5, 0.1, SZ0 + 0.05);
  for (const s of [-1, 1]) B.staircase({ plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, x: s * (SW + Math.round(YS / 0.18) * 0.29), z: (SZ0 + SZ1) / 2, ry: -s * PI / 2, y0: 0, y1: YS, w: 3, sides: ['rail', 'rail'], base: 0 }); // up onto the stage at its ends
  B.solid(0, SZ0 - 0.1, 2 * SW, 0.3, 0, YS - 0.05); // the stage front: climb by the side steps
  const BZ = SZ1 - 0.75, BH = 13, niches = [-16, -9, 9, 16], GY = YS + 6.9; // GY: the balcony and the backstage upper floor
  // the backdrop wall: three doors at stage level into the backstage hall, two doors above onto the balcony
  B.wall(-SW - 1, BZ, SW + 1, BZ, BH, 1.5, M.red, YS, [{ u: SW + 1, w: 4.2, h: 6.4, type: 'cusped' }, { u: SW + 1 - 9, w: 2.8, h: 4.8, type: 'cusped' }, { u: SW + 1 + 9, w: 2.8, h: 4.8, type: 'cusped' },
    { u: SW + 1 - 4, w: 1.8, h: 2.9, y0: GY - YS, type: 'cusped', door: true }, { u: SW + 1 + 4, w: 1.8, h: 2.9, y0: GY - YS, type: 'cusped', door: true },
    ...niches.map((x) => ({ u: SW + 1 + x, w: 1.8, h: 3.2, y0: 7.4, type: 'cusped', solid: true }))]);
  B.floor(0, BZ, 2 * SW + 2, 1.6, 0, YS, 0.4); B.floor(0, BZ, 2 * SW + 2, 1.6, 0, GY, 0.4); // through the doorways
  for (const x of niches) B.box(1.8, 3.2, 0.05, M.warm, x, YS + 7.4, BZ - 0.6);
  // the lower colonnade, and the balcony it carries: a gallery the length of the backdrop, with a balustrade
  for (const x of [-19.5, -15, -11, -6.5, -3.0, 3.0, 6.5, 11, 15, 19.5]) B.column(0.38, 6.2, M.sandFine, x, YS, BZ + 1.2, { seg: 14, fluted: true });
  const GD = 2.6, GZ = BZ + 0.75 + GD / 2; // balcony depth and centre
  B.slab(2 * SW + 2, GD, 0.7, M.sandFine, 0, GY, GZ);
  B.add(new THREE.BoxGeometry(2 * SW + 3, 0.12, 1.2), M.sandFine, 0, GY - 0.8, BZ + 0.75 + GD + 0.45, 0, 0.25); // the eave under it
  for (let i = 0; i <= 22; i++) { const x = -SW - 0.6 + i * (2 * SW + 1.2) / 22; B.lathe([[0.09, 0], [0.13, 0.15], [0.07, 0.45], [0.12, 0.7], [0.08, 0.95], [0.001, 0.95]], M.sandFine, x, GY, BZ + 0.75 + GD - 0.15, 8); }
  B.box(2 * SW + 2, 0.14, 0.3, M.sandFine, 0, GY + 0.95, BZ + 0.75 + GD - 0.15); // balustrade rail
  B.solid(0, BZ + 0.75 + GD - 0.1, 2 * SW + 2, 0.3, 0, GY + 1.1, GY - 0.2); for (const s of [-1, 1]) B.solid(s * (SW + 0.9), GZ, 0.3, GD, 0, GY + 1.1, GY - 0.2);
  for (const x of [-19.5, -12.5, -6.5, 6.5, 12.5, 19.5]) B.column(0.24, 4.4, M.sandFine, x, GY, BZ + 1.0, { seg: 10 });
  for (const x of [-18, 0, 18]) B.lathe([[0.05, 0], [0.3, 0.14], [0.32, 0.26], [0.001, 0.26]], M.brass, x, GY + 3.7, BZ + 0.95, 10), B.lathe([[0.2, 0], [0.14, 0.28], [0.001, 0.6]], M.warm, x, GY + 3.2, BZ + 0.95, 8); // lanterns on the balcony
  B.box(2 * SW + 2, 0.6, 1.8, M.sandFine, 0, YS + BH - 0.6, BZ + 0.4); B.parapet(-SW - 1, BZ + 0.5, SW + 1, BZ + 0.5, YS + BH, 0.6, M.sandFine, { h: 1.2, every: 1.4 });
  for (const x of [-12, 0, 12]) { const big = x === 0 ? 1.3 : 1; B.box(4.6 * big, 0.5, 4.6 * big, M.sandFine, x, YS + BH, BZ); B.chhatri(2.0 * big, 2.8 * big, M.sandFine, x, YS + BH + 0.5, BZ, { cols: 8, domeMat: M.marbleWhite }); }
  // the backstage hall: a long room behind the backdrop, lit by lanterns and a slot of sky in its roof, with stairs
  // up to an upper floor whose two doors open onto the balcony
  { const X = SW + 1, Z0 = BZ - 0.75, Z1 = BZ - 7.8, ZM = (Z0 + Z1) / 2, H = BH - 1;
    B.wall(-X, Z1, X, Z1, H, 0.5, M.sand, 0); B.wall(-X, Z0, -X, Z1, H, 0.5, M.sand, 0); B.wall(X, Z1, X, Z0, H, 0.5, M.sand, 0);
    B.slab(2 * X - 0.5, Z0 - Z1 - 0.25, YS, M.sandFine, 0, YS, ZM); B.box(2 * X - 0.6, 0.03, Z0 - Z1 - 0.4, M.darkWood, 0, YS, ZM);
    B.box(2 * X + 0.5, 0.5, 2.6, M.sand, 0, H, Z0 - 1.3); B.box(2 * X + 0.5, 0.5, 3.6, M.sand, 0, H, Z1 + 1.8); // roof, leaving a slot of sky
    // the stair: two masonry flights against the back wall, mirrored, rising from the hall's ends toward its middle to a
    // landing on the axis; from it a bridge crosses the hall to the upper floor, a timber gallery along the backdrop on
    // posts, whose two doors open onto the balcony
    const UD = 2.6, ZU = Z0 - UD, SWb = 1.5, zs = Z1 + 0.25 + SWb / 2, XL = 1.6; // upper floor depth and edge; flight width, its line; landing half-width
    const nB = Math.round((GY - YS) / 0.18), LB = nB * 0.29, R = { style: 'masonry', mat: M.sand, trim: M.sandFine }, T = { style: 'timber', mat: M.darkWood, rail: M.darkWood, trim: M.wood };
    for (const s of [-1, 1]) B.staircase({ plan: 'straight', ...R, x: s * (XL + LB), z: zs, ry: -s * PI / 2, y0: YS, y1: GY, w: SWb, sides: s > 0 ? ['wall', 'rail'] : ['rail', 'wall'], base: YS });
    B.box(2 * XL, GY - YS, SWb, M.sand, 0, YS, zs); B.floor(0, zs, 2 * XL, SWb, 0, GY); B.box(2 * XL + 0.1, 0.08, SWb + 0.05, M.sandFine, 0, GY - 0.08, zs); // the landing
    const zb0 = zs + SWb / 2, zbc = (zb0 + ZU) / 2; B.slab(2 * XL, ZU - zb0, 0.3, M.darkWood, 0, GY, zbc); // the bridge
    for (const s of [-1, 1]) { B.box(0.3, 0.45, ZU - zb0 + 0.2, M.darkWood, s * (XL - 0.15), GY - 0.75, zbc); B.rail(T, s * XL, zb0, s * XL, ZU, GY); }
    B.slab(2 * X - 0.5, UD, 0.3, M.darkWood, 0, GY, Z0 - UD / 2); // the upper floor, on beams and posts
    B.box(2 * X - 0.5, 0.35, 0.3, M.darkWood, 0, GY - 0.65, ZU + 0.15);
    for (const x of [-19, -11.5, -4, 4, 11.5, 19]) { B.box(0.35, GY - YS - 0.65, 0.35, M.darkWood, x, YS, ZU + 0.2); B.solid(x, ZU + 0.2, 0.35, 0.35, 0, GY - 0.3); }
    for (const s of [-1, 1]) B.rail(T, s * XL, ZU, s * (X - 0.25), ZU, GY);
    // lanterns on the walls, symmetric, lighting the flights; a long table of props and costume chests at the ends
    for (const s of [-1, 1]) { for (const [x, z] of [[s * 17, Z1 + 0.45], [s * 5.2, Z0 - 0.45]]) { B.box(0.08, 0.08, 0.5, M.dark, x, YS + 4.5, z + (z > ZM ? 0.2 : -0.2)); B.lathe([[0.05, 0], [0.3, 0.14], [0.32, 0.26], [0.001, 0.26]], M.brass, x, YS + 4.2, z, 10); B.lathe([[0.2, 0], [0.14, 0.28], [0.001, 0.6]], M.warm, x, YS + 3.7, z, 8); } }
    B.box(6, 0.9, 1.2, M.darkWood, -18.5, YS, Z1 + 1.2); B.solid(-18.5, Z1 + 1.2, 6, 1.2, 0, YS + 0.9);
    for (const x of [17.5, 20.5]) { B.box(1.4, 1.9, 0.6, M.fabric, x, YS, Z1 + 0.65); B.solid(x, Z1 + 0.65, 1.4, 0.6, 0, YS + 1.9); } // costume chests and hangings
    B.zone(0, ZM, 2 * X - 0.5, Z0 - Z1 - 0.3, H - 0.1, 0, 'Backstage', 5);
  }
  for (const s of [-1, 1]) { const x = s * (SW + 3.5), z = BZ - 1;
    B.cyl(3.6, 3.0, 17, M.red, x, 0, z, 28); B.cyl(3.2, 3.5, 0.6, M.sandFine, x, 9, z, 28); B.cyl(3.0, 3.6, 0.8, M.sandFine, x, 16.2, z, 28);
    ringMerlons(B, x, 17, z, 3.3, 1.0, MERLON_S, M.sandFine); B.chhatri(2.0, 2.6, M.sandFine, x, 17, z, { cols: 6, domeMat: M.marbleWhite });
    B.solid(x, z, 6.6, 6.6, 0, 18); B.solid(x, z, 6.6, 6.6, PI / 4, 18); }
  // stage torches, and the one lamp that lights the stage
  for (const x of [-20, -10, 10, 20]) { B.cyl(0.12, 0.16, 2.2, M.dark, x, YS, SZ0 - 0.6, 6); B.lathe([[0.06, 0], [0.4, 0.18], [0.42, 0.3], [0.001, 0.3]], M.brass, x, YS + 2.2, SZ0 - 0.6, 10); B.lathe([[0.28, 0], [0.2, 0.35], [0.001, 0.9]], M.warm, x, YS + 2.42, SZ0 - 0.6, 8); }
  if (lightsLeft.n-- > 0) B.light(0, 9, -12, 0xffb070, 140, 0, 70, 0);
  B.vehicleCircle(RW + 3, YT + 6, true);
  B.done();
  return { x: ax, z: az };
}

// tick: lets the page draw a frame between the big pieces, so building the world never freezes the view for long
export default async function build(ctx, kit, tick = async () => {}) {
  const lightsLeft = { n: 4 }; // the whole world's point lights
  const f = buildFort(kit, lightsLeft);
  await tick();
  const a = buildAmphi(kit, lightsLeft);
  return [{ name: 'The Fort', x: f.x, z: f.z, r: 75, text: 'History, heritage, and the forts and architecture of Rajasthan. [CONTENT — you supply]' },
    { name: 'The river', x: RIVER(-60), z: -60, r: 40, text: 'Books, read and reading, along the slow water. [CONTENT — you supply]' },
    ...[['The ford', FORDS[0]], ['The upper ford', FORDS[1]], ['The lower ford', FORDS[2]]].map(([name, z]) => ({ name, x: RIVER(z), z, r: 35, text: 'A shallow crossing: the rover can drive through here. Elsewhere the river is deep enough to float in, the current carries you downstream, and the banks are too steep to climb out.' })),
    { name: 'Russet forest', x: 60, z: 140, r: 60, text: 'Mythology and philosophy. [CONTENT — you supply]' },
    { name: 'The Amphitheatre', x: a.x, z: a.z, r: 110, text: 'Cinema and music. [CONTENT — you supply]' }];
}
