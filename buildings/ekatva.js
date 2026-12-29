// The buildings of Ekatva: a golden-sandstone Rajput hill fort (with a pillared audience hall you can walk into)
// and an open-air stone amphitheatre. Built with the kit (buildings/kit.js).
import * as THREE from 'three';
import { FORT, AMPHI, RIVER, FORDS, E_AY, STEPWELL, SW_Y } from '../fields.js';
import { archPoints } from './kit.js';
import { subscribe, picture, cover, wrap, lead } from '../content.js';

const PI = Math.PI;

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

// the board in the side chamber: forts and palaces, read live (content.js), turning every forty seconds; its
// footer carries the maker's mark
function liveBoard(key, w, h) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const W = c.width, H = c.height;
  const paint = (it, im) => {
    x.fillStyle = '#2a1c12'; x.fillRect(0, 0, W, H); x.strokeStyle = '#c9a050'; x.lineWidth = 14; x.strokeRect(20, 20, W - 40, H - 40);
    x.lineWidth = 3; x.strokeRect(38, 38, W - 76, H - 76);
    let tx = 70; const tw0 = W - 140;
    if (im) { cover(x, im, 64, 64, 360, H - 150); x.strokeStyle = '#c9a050'; x.lineWidth = 4; x.strokeRect(64, 64, 360, H - 150); tx = 456; }
    const tw = tw0 - (tx - 70);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#f0dcb0'; x.font = '600 50px Georgia, serif';
    wrap(x, it ? it.title : 'The archive', tx, 120, tw, 56, 2);
    x.fillStyle = '#e6d2a8'; x.font = '27px Georgia, serif';
    wrap(x, it ? lead(it.text, 420) : '', tx, 200, tw, 36, 8);
    x.fillStyle = '#b8955a'; x.font = '600 19px "JetBrains Mono", monospace'; x.textAlign = 'center';
    x.fillText(`${it && it.src !== 'offline' ? 'FROM WIKIPEDIA' : 'THE ARCHIVE'}  ·  RAISED ON EKATVA BY KESHAV LADDHA`, W / 2, H - 52);
    t.needsUpdate = true;
  };
  subscribe(key, (f) => { const it = f.items[f.i % f.items.length]; paint(it, null); if (it && it.img) picture(it.img, (im) => { if (f.items[f.i % f.items.length] === it) paint(it, im); }); });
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
  // niches with brass panels, a marble bench, the archive board
  for (const z of [-15.5, -20.5, -25.5, -29.5]) { B.arch(1.6, 2.6, 0.25, 0.1, M.sandFine, EX1 - 0.55, YP + 0.9, z, PI / 2); B.box(0.06, 2.0, 1.4, M.brass, EX1 - 0.52, YP + 1.0, z); }
  for (let i = 0; i < 3; i++) B.arch(2.0, 3.0, 0.25, 0.1, M.sandFine, EX0 + 2.2 + i * 4, YP + 0.6, EZ1 + 0.55);
  B.box(1.0, 0.5, 7, M.marbleWhite, EX1 - 1.4, YP, -22.5); B.solid(EX1 - 1.4, -22.5, 1.0, 7, 0, YP + 0.5);
  { const b = liveBoard('fort', 3.2, 1.8); b.position.set(ECX, YP + 2.6, EZ1 + 0.58); B.plain(b); }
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
// lamplight on floors and walls: warm soft discs, added on top of what is there, that only show at night
let POOL = null;
function poolMat() {
  if (POOL) return POOL;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgb(255,255,255)'); g.addColorStop(0.3, 'rgb(150,150,150)'); g.addColorStop(0.65, 'rgb(40,40,40)'); g.addColorStop(1, 'rgb(0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  POOL = new THREE.MeshLambertMaterial({ color: 0x000000, emissive: 0xff9a4a, emissiveMap: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  POOL.userData.glow = [0, 0.85]; return POOL;
}
// a sweep seen from both sides (thin eaves and bands)
function sweep2(prof, p0, p1, seg) { const g = sweep(prof, p0, p1, seg), h = sweep([...prof].reverse(), p0, p1, seg); return mergeTwo(g, h); }
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry(), cat = (k) => { const x = a.attributes[k].array, y = b.attributes[k].array, o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return new THREE.BufferAttribute(o, 3); };
  g.setAttribute('position', cat('position')); g.setAttribute('normal', cat('normal')); return g;
}

// A grand open-air theatre in the fort's sandstone and marble. Its frame: the orchestra's centre at the origin, the
// seats round +z, the stage toward -z.
//  - the cavea: a stepped bowl a little more than a half circle. The lower tiers (ima cavea) rise from the orchestra to
//    a walkway (the praecinctio); a low wall (balteus) and the upper tiers (summa cavea) rise from it to a covered
//    colonnade round the top. Radial stairs (two half-steps to a tier) climb between the wedges of seats; four
//    vomitoria, stepped tunnels vaulted under the upper tiers, come in from arched doors in the outer wall and open
//    onto the praecinctio; at the two ends of the bowl open passages (parodoi) lead in past gateways at orchestra level.
//  - the stage: raised, with steps up at its front and ends; behind it the scaenae frons, three storeys of columns,
//    cusped arches, a balcony and jharokhas, crowned with chhatris between two tall towers; behind that the backstage
//    hall with its mirrored stairs up to the balcony.
//  - the structure shows: coursed stone, the outer wall's two storeys of arches and pilasters, the cavea's ends opened
//    by the arches of the vaults under the tiers, the vomitoria's stepped vaults.
//  - at night: torches round the praecinctio, lanterns in the colonnade and the tunnels, lamp pillars (deepstambha)
//    by the stage and the gateways, glowing niches, warm pools of light, one lamp over the stage.
function buildAmphi(kit, lightsLeft) {
  const ST = stoneMats(kit.M), PM = poolMat();
  if (!ST.redWall) { ST.redWall = ST.wall.clone(); ST.redWall.color.set(0xdc8a6c); } // red sandstone in the same big blocks
  const M = { ...kit.M, sand: ST.wall, red: ST.redWall };
  const [ax, az] = AMPHI; const B = kit.building(ax, az, 2.4, E_AY);
  const F = frame(B, 0, 0, 0, 0), sn = Math.sin, cs = Math.cos;
  const P = (r, a) => [r * sn(a), r * cs(a)];
  // the bowl: tier rise and depth; lower tiers from R0 to RL, the praecinctio to RP, upper tiers to RU, the colonnade to RA, the outer wall to RW
  const PH = 95 / 180 * PI, H = 0.42, T = 0.9, R0 = 15, N1 = 12, N2 = 10;
  const RL = R0 + N1 * T, Y1 = (N1 + 0.5) * H, RP = RL + 2.8, RU = RP + N2 * T, YT = Y1 + 11.5 * H, RA = RU + 4.4, RW = RA + 1.0, YR = YT + 3.6;
  const rowL = (i) => (i + 1) * H, rowU = (j) => Y1 + (j + 2) * H; // tier tops (the upper tiers start two tiers above the walkway: the balteus)
  const W7 = 2 * PH / 7, NB = 35, BAY = 2 * PH / NB; // seven wedges below; 35 bays of the colonnade and the outer wall
  const hgL = 0.8 / 20, hgU = 0.8 / 33, hgV = 1.5 / 33; // half-angles of the lower stairs, the upper stairs and the vomitoria
  const lowStairs = [1, 2, 3, 4, 5, 6].map((k) => -PH + k * W7);
  const upStairs = [...lowStairs, -PH + 1.5 * W7, 0, -PH + 5.5 * W7];
  const voms = [0, 2, 4, 6].map((k) => -PH + (k + 0.5) * W7);
  const VR = RP + 3 * T; // the vomitoria are open to the sky over the first three upper tiers, vaulted beyond
  const vomY = (r) => Y1 * Math.max(0, Math.min(1, (RW + 0.6 - r) / (RW + 0.6 - RP))); // the tunnel floor
  const pool = (x, y, z, r) => B.add(new THREE.PlaneGeometry(2 * r, 2 * r), PM, x, y + 0.03, z, 0, -PI / 2);
  const wallPool = (x, y, z, r, ry) => B.add(new THREE.PlaneGeometry(2 * r, 2 * r), PM, x, y, z, ry);
  const faceOut = (a, s) => [s * cs(a), 0, -s * sn(a)]; // the normal of a radial face at angle a, toward increasing (s=1) or decreasing angle
  const radialFace = (a, s, r0, r1, y0, y1, mat) => { const S = soup(), Q = (r, y) => [r * sn(a), y, r * cs(a)]; S.face(Q(r0, y0), Q(r1, y0), Q(r1, y1), Q(r0, y1), faceOut(a, s)); B.add(S.geo(), mat); };

  // ---- the orchestra: polished marble with an inlaid rosette and a red stone drain ring
  B.cyl(R0, R0, 0.06, M.marble, 0, -0.02, 0, 72); B.cyl(R0 + 0.05, R0 + 0.05, 0.05, ST.redPolish, 0, -0.03, 0, 72);
  for (const [r, m] of [[5.2, ST.redPolish], [4.9, M.marbleWhite], [3.2, ST.redPolish], [2.9, M.marble], [1.0, ST.redPolish]]) B.cyl(r, r, 0.07 + (5.2 - r) * 0.002, m, 0, -0.02, 0, 48);
  for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI; B.box(0.22, 0.09, 2.0, k % 2 ? M.marbleWhite : ST.redPolish, sn(a) * 4.0, -0.02, cs(a) * 4.0, a); }

  // ---- the tiers
  const sector = (a0, a1, max = 0.11) => { const n = Math.max(1, Math.ceil((a1 - a0) / max)), out = []; for (let k = 0; k < n; k++) out.push([a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n]); return out; };
  // a walkable ring piece between radii r0 and r1, angles a0..a1, its top y (boxes inscribed, as in the kit)
  const ringFloor = (r0, r1, a0, a1, y, t = 1e4, max = 0.11) => { for (const [b0, b1] of sector(a0, a1, max)) { const h = (b1 - b0) / 2, a = (b0 + b1) / 2, rc = (r0 + r1) / 2;
    const [x, z] = P(rc * cs(h), a); B.floor(x, z, 2 * r1 * sn(h) + 0.1, r1 - r0 + 0.04, a, y, t); } };
  const lipRow = (r, y, a0, a1, seg) => B.add(sweep([[r - 0.05, y - 0.1], [r - 0.05, y + 0.03], [r + 0.32, y + 0.03]], a0, a1, seg), M.sandFine); // the dressed nosing of a seat
  // the lower wedges, between the lower stairs
  const lowEdges = [-PH, ...lowStairs, PH];
  for (let k = 0; k + 1 < lowEdges.length; k++) {
    const a0 = lowEdges[k] + (k ? hgL : 0), a1 = lowEdges[k + 1] - (k + 2 < lowEdges.length ? hgL : 0), seg = Math.ceil((a1 - a0) / 0.04);
    const prof = [[R0, 0]]; for (let i = 0; i < N1; i++) prof.push([R0 + i * T, rowL(i)], [R0 + (i + 1) * T, rowL(i)]);
    B.add(sweep(prof, a0, a1, seg), ST.pave);
    for (let i = 0; i < N1; i++) { lipRow(R0 + i * T, rowL(i), a0, a1, seg); ringFloor(R0 + i * T, R0 + (i + 1) * T, a0, a1, rowL(i)); }
    for (const [a, s] of [[a0, -1], [a1, 1]]) if (Math.abs(Math.abs(a) - PH) > 0.01) for (let i = 0; i < N1; i++) radialFace(a, s, R0 + i * T, R0 + (i + 1) * T, 0, rowL(i), ST.pave);
  }
  // the praecinctio: a paved walkway right round, its front edge dressed
  B.add(sweep([[RL, rowL(N1 - 1)], [RL, Y1], [RP, Y1]], -PH, PH, 120), ST.pave); lipRow(RL, Y1, -PH, PH, 120);
  ringFloor(RL, RP, -PH, PH, Y1, 1e4, 0.1);
  // the upper wedges, between the upper stairs and the vomitoria
  const gaps = [...upStairs.map((a) => [a, hgU]), ...voms.map((a) => [a, hgV])].sort((p, q) => p[0] - q[0]);
  const upEdges = [[-PH, 0], ...gaps, [PH, 0]];
  const upProf = (j0) => { const p = j0 ? [] : [[RP, Y1]]; for (let j = j0; j < N2; j++) p.push([RP + j * T, rowU(j)], [RP + (j + 1) * T, rowU(j)]); return p; };
  for (let k = 0; k + 1 < upEdges.length; k++) {
    const a0 = upEdges[k][0] + upEdges[k][1], a1 = upEdges[k + 1][0] - upEdges[k + 1][1], seg = Math.ceil((a1 - a0) / 0.035);
    B.add(sweep(upProf(0), a0, a1, seg), ST.pave);
    B.add(sweep([[RP - 0.02, Y1 + 0.3], [RP - 0.08, Y1 + 0.42], [RP - 0.02, Y1 + 0.54]], a0, a1, seg), M.sandFine); // a moulding along the balteus
    for (let j = 0; j < N2; j++) { lipRow(RP + j * T, rowU(j), a0, a1, seg); ringFloor(RP + j * T, RP + (j + 1) * T, a0, a1, rowU(j)); }
    for (const [a, s] of [[a0, -1], [a1, 1]]) if (Math.abs(Math.abs(a) - PH) > 0.01) for (let j = 0; j < N2; j++) radialFace(a, s, RP + j * T, RP + (j + 1) * T, 0, rowU(j), ST.pave);
  }
  // the cavea's two ends: closed by walls opened with the arches of the vaults inside; parapets along the tiers' ends
  for (const s of [-1, 1]) {
    const a = s * PH, n = faceOut(a, s), ry = Math.atan2(n[0], n[2]);
    for (let i = 0; i < N1; i++) radialFace(a, s, R0 + i * T, R0 + (i + 1) * T, 0, rowL(i), M.sand);
    radialFace(a, s, RL, RP, 0, Y1, M.sand);
    for (let j = 0; j < N2; j++) radialFace(a, s, RP + j * T, RP + (j + 1) * T, 0, rowU(j), M.sand);
    radialFace(a, s, RU, RW, 0, YR + 0.9, M.sand); radialFace(a, -s, RU, RA, YT, YR - 0.2, M.sand); // (and its inner face, seen from the colonnade)
    const at = (r, o = 0) => [r * sn(a) + n[0] * o, r * cs(a) + n[2] * o];
    // parapets: from the fourth lower tier up, along the praecinctio's end and the upper tiers
    const par = (r0, r1, y) => { const [x, z] = at((r0 + r1) / 2, -0.18); B.box(0.36, 0.95, r1 - r0, M.sandFine, x, y, z, a); B.box(0.46, 0.08, r1 - r0, M.sandFine, x, y + 0.95, z, a); B.solid(x, z, 0.4, r1 - r0, a, y + 1.05); };
    for (let i = 3; i < N1; i++) par(R0 + i * T, R0 + (i + 1) * T, rowL(i));
    par(RL, RP, Y1); for (let j = 0; j < N2; j++) par(RP + j * T, RP + (j + 1) * T, rowU(j));
    // the arches of the substructure: tall vaults under the upper tiers, smaller ones under the lower
    for (const [r, w, h] of [[20.5, 1.8, 1.9], [24.2, 2.0, 3.0], [31.0, 2.6, 4.4], [35.0, 2.8, 5.6], [39.8, 3.0, 6.4]]) {
      const [x, z] = at(r, 0.25); B.arch(w, h, 0.45, 0.5, M.sandFine, x, 0, z, ry, r > 30 ? 'pointed' : 'round');
      const [dx, dz] = at(r, 0.02); B.box(w + 0.1, h, 0.04, M.dark, dx, 0, dz, ry);
    }
    // the colonnade's end: a wall
    { const [x, z] = at((RU + RW) / 2, -0.25); B.solid(x, z, 0.5, RW - RU, a, YR + 0.5); }
  }

  // ---- radial stairs: two half-steps to a tier, on ramps
  for (const a of lowStairs) {
    for (let k = 1; k <= 2 * N1; k++) { const r = R0 + (k - 0.5) * 0.45, w = 2 * r * sn(hgL) + 0.06, [x, z] = P(r, a); B.box(w, k * H / 2, 0.45, ST.pave, x, 0, z, a); const [nx, nz] = P(r - 0.2, a); B.box(w, 0.035, 0.08, M.sandFine, nx, k * H / 2, nz, a); }
    const r0 = R0 - 0.45, [x, z] = P((r0 + RL) / 2, a); B.ramp(x, z, 2 * R0 * sn(hgL), RL - r0, a, 0, Y1);
  }
  for (const a of upStairs) {
    const step = (r0, d, top) => { const r = r0 + d / 2, w = 2 * r * sn(hgU) + 0.06, [x, z] = P(r, a); B.box(w, top, d, ST.pave, x, 0, z, a); };
    for (let k = 1; k <= 4; k++) step(RP + (k - 1) * 0.225, 0.225, Y1 + k * H / 2);
    for (let k = 5; k <= 22; k++) step(RP + T + (k - 5) * 0.45, 0.45, Y1 + k * H / 2);
    { const r0 = RP - 0.225, [x, z] = P((r0 + RP + T) / 2, a); B.ramp(x, z, 2 * RP * sn(hgU), RP + T - r0, a, Y1, Y1 + 2.5 * H); }
    { const [x, z] = P((RP + T + RU) / 2, a); B.ramp(x, z, 2 * (RP + T) * sn(hgU), RU - RP - T, a, Y1 + 2.5 * H, YT); }
  }

  // ---- the vomitoria: from an arched door in the outer wall up a stepped tunnel, vaulted under the upper tiers, out onto the praecinctio
  for (const a of voms) {
    const gw = (r) => 2 * r * sn(hgV), n = Math.round(Y1 / 0.2), go = (RW + 0.6 - RP) / n;
    for (let k = 1; k <= n; k++) { const r = RW + 0.6 - (k - 0.5) * go, [x, z] = P(r, a); B.box(gw(r) + 0.1, k * Y1 / n, go, ST.pave, x, 0, z, a); }
    { const [x, z] = P((RP + RW + 0.6) / 2, a); B.ramp(x, z, gw(RP) - 0.1, RW + 0.6 - RP, a + PI, 0, Y1); }
    // its sides: parapets over the open mouth, then walls up to the tiers bridging over it, and under the colonnade
    for (const s of [-1, 1]) { const e = a + s * hgV, n2 = faceOut(e, s), at = (r, o) => [r * sn(e) + n2[0] * o, r * cs(e) + n2[2] * o];
      for (let j = 0; j < N2; j++) { const r0 = RP + j * T, [x, z] = at(r0 + T / 2, 0.15), top = j < 3 ? rowU(j) + 1.0 : rowU(j);
        if (j < 3) { const [px, pz] = at(r0 + T / 2, -0.15); B.box(0.34, 0.95, T + 0.02, M.sandFine, px, rowU(j), pz, e); B.box(0.44, 0.08, T + 0.02, M.sandFine, px, rowU(j) + 0.95, pz, e); }
        B.solid(x, z, 0.3, T, e, top); }
      const [x, z] = at((RU + RA) / 2, 0.15); B.solid(x, z, 0.3, RA - RU, e, YT); }
    // the tiers carried over it on stepped vaults: each tier's piece of vault an arch of its own depth
    for (let j = 3; j < N2; j++) { const r0 = RP + j * T, rc = r0 + T / 2, y0 = vomY(r0), top = rowU(j), [x, z] = P(rc, a);
      B.arch(gw(rc), top - 0.35 - y0, 0.35, T + 0.02, M.sandFine, x, y0, z, a, 'round');
      ringFloor(r0, r0 + T, a - hgV - 0.01, a + hgV + 0.01, rowU(j), 0.45, 0.2); }
    { const p = upProf(3); B.add(sweep(p, a - hgV, a + hgV, 4), ST.pave); for (let j = 3; j < N2; j++) lipRow(RP + j * T, rowU(j), a - hgV, a + hgV, 4); }
    // under the colonnade: a tall vaulted passage to the door, a header wall over its inner end
    { const rc = (RU + RA) / 2, [x, z] = P(rc, a); B.arch(gw(RU), 4.8, 0.6, RA - RU, M.sand, x, 0, z, a, 'pointed');
      const [hx, hz] = P(RU + 0.2, a); B.box(gw(RU) + 1.2, YT - 5.4, 0.4, M.sand, hx, 5.4, hz, a); }
    // a lantern in the passage
    { const [x, z] = P(RU + 2.2, a); lantern(F, M, x, 4.5, z, 0.5); pool(x, vomY(RU + 2.2), z, 2.2); }
    // camera rooms: the passage and the stepped vault
    { const [x, z] = P((RU + RW + 0.6) / 2, a); B.zone(x, z, gw(RU) - 0.2, RW + 0.6 - RU, 4.9, a, 'Vomitorium', 2.6); }
    { const [x, z] = P((VR + RU) / 2, a); B.zone(x, z, gw(VR) - 0.2, RU - VR, rowU(3) - 0.5, a, 'Vomitorium', 2.6); }
  }

  // ---- the colonnade crowning the cavea: a walk under a flat roof on columns and cusped arches, the outer wall behind
  const vomBay = (j) => voms.some((a) => Math.abs(-PH + (j + 0.5) * BAY - a) < BAY / 2);
  for (let j = 0; j < NB; j++) { const b0 = -PH + j * BAY, b1 = b0 + BAY; ringFloor(RU, RA + 0.3, b0, b1, YT, vomBay(j) ? 0.6 : 1e4, 0.1); }
  B.add(sweep([[RU, rowU(N2 - 1)], [RU, YT], [RA, YT]], -PH, PH, 140), ST.pave); lipRow(RU, YT, -PH, PH, 140);
  const RC = RU + 0.4;
  const stairHead = (j) => lowStairs.some((a) => Math.abs(-PH + j * BAY - a) < 0.01); // no column where a stair comes up: a wide arch spans two bays there
  for (let j = 0; j <= NB; j++) { const a = -PH + j * BAY, [x, z] = P(RC, a); if (stairHead(j)) continue; B.column(0.26, 3.2, ST.redPolish, x, YT, z, { seg: 8 }); B.box(0.62, 0.3, 0.62, M.sandFine, x, YT, z, a); B.solid(x, z, 0.5, 0.5, a, YT + 3.6, YT - 0.3); }
  for (let j = 0; j < NB; j++) { if (stairHead(j)) continue; const two = stairHead(j + 1), a = -PH + (j + (two ? 1 : 0.5)) * BAY, w = 2 * RC * sn(two ? BAY : BAY / 2) - 0.5, [x, z] = P(RC, a); spandrel(B, w, 3.3, 0.18, 0.36, M.sandFine, x, YT, z, a); }
  B.add(sweep([[RC - 0.3, YR - 0.2], [RC - 0.3, YR + 0.9]], -PH, PH, 140), M.sandFine); // the beam over the arches
  B.add(sweep([[RA, YR - 0.2], [RC - 0.3, YR - 0.2]], -PH, PH, 140), M.sandFine); // the ceiling
  B.add(sweep([[RC - 0.3, YR + 0.9], [RW + 0.3, YR + 0.9]], -PH, PH, 140), M.sandFine); // the roof
  B.add(sweep2([[RC - 0.3, YR + 0.25], [RC - 1.5, YR - 0.25]], -PH, PH, 140), M.sandFine); // the chhajja (sloping eave)
  B.add(sweep([[RC - 0.3, YR + 0.95], [RC - 0.3, YR + 1.35], [RC - 0.1, YR + 1.35]], -PH, PH, 140), M.sandFine);
  for (let j = 0; j < NB; j++) { const a = -PH + (j + 0.5) * BAY, [x, z] = P(RC - 0.1, a); B.add(MERLON_S, M.sandFine, x, YR + 1.35, z, a); } // little kanguras along the eave
  // camera rooms under the roof, a bay each
  for (let j = 0; j < NB; j++) { const a = -PH + (j + 0.5) * BAY, rc = (RU + RA) / 2, [x, z] = P(rc * cs(BAY / 2), a); B.zone(x, z, 2 * RA * sn(BAY / 2), RA - RU, YR - 0.3, a, 'Colonnade', 3.2, YT - 0.2); }
  // lanterns hanging in alternate bays, with pools of light
  for (let j = 0; j < NB; j += 2) { const a = -PH + (j + 0.5) * BAY, [x, z] = P(RU + 2.2, a); lantern(F, M, x, YR - 0.2, z, 0.6); pool(x, YT, z, 2.4); }

  // ---- the outer wall: chords, a bay each; blind arches below, windows into the colonnade above, doors at the vomitoria
  const RO = RA + 0.5;
  for (let j = 0; j < NB; j++) {
    const b0 = -PH + j * BAY, b1 = b0 + BAY, am = (b0 + b1) / 2, [x0, z0] = P(RO, b0), [x1, z1] = P(RO, b1), L = Math.hypot(x1 - x0, z1 - z0), vb = vomBay(j);
    const open = [{ u: L / 2, w: 1.5, h: 2.5, y0: YT + 0.75, type: 'cusped' }]; if (vb) open.push({ u: L / 2, w: 3.0, h: 4.6, type: 'cusped' });
    B.wall(x0, z0, x1, z1, YR + 0.9, 1.0, M.sand, 0, open);
    const fx = (r) => P(r, am); const ry = am;
    { const [x, z] = fx(RW + 0.17); B.arch(1.5, 2.5, 0.22, 0.4, M.sandFine, x, YT + 0.75, z, ry); B.box(1.9, 0.18, 0.7, M.sandFine, x, YT + 0.6, z, ry); }
    if (vb) { const [x, z] = fx(RW + 0.3); B.arch(3.0, 4.6, 0.5, 0.6, M.sandFine, x, 0, z, ry); B.add(new THREE.BoxGeometry(5.2, 0.14, 1.3), M.sandFine, x, 5.75, z, ry, 0.25); B.arch(4.6, 6.0, 0.25, 0.3, ST.redPolish, ...fx(RW + 0.18).flatMap((v, i) => (i ? [0, v] : [v])), ry);
      for (const e of [-1, 1]) { const [cx, cz] = fx(RW + 0.5), tx = cs(am) * e * 3.0, tz = -sn(am) * e * 3.0, x = cx + tx, z = cz + tz; // torches on brackets either side of the door
        B.box(0.12, 0.12, 0.7, M.dark, x, 3.0, z, ry); B.lathe([[0.05, 0], [0.26, 0.12], [0.28, 0.22], [0.001, 0.22]], M.brass, x, 3.1, z, 8); B.lathe([[0.17, 0], [0.12, 0.05], [0.001, 0.07]], M.warm, x, 3.3, z, 8); B.flame(x, 3.33, z, 0.85);
        wallPool(x - sn(am) * 0.4, 3.4, z - cs(am) * 0.4, 2.4, ry); pool(x + sn(am) * 1.6, 0.05, z + cs(am) * 1.6, 2.6); } }
    else { const [x, z] = fx(RW + 0.2); B.arch(2.2, 5.0, 0.35, 0.5, M.sandFine, x, 1.0, z, ry); const [dx, dz] = fx(RW + 0.02); B.box(2.2, 5.0, 0.04, M.dark, dx, 1.0, dz, ry); const [jx, jz] = fx(RW + 0.1); B.box(2.2, 5.0, 0.06, M.jali, jx, 1.0, jz, ry); // a jali screen in each arch
      if (j % 5 === 0) jharokha(frame(B, ...fx(RW + 0.05).flatMap((v, i) => (i ? [0, v] : [v])), am), M, 0, 7.3, 1.6, 0.8, { roof: 'dome' }); }
  }
  for (let j = 0; j <= NB; j++) { const a = -PH + j * BAY, [x, z] = P(RW + 0.25, a); B.box(0.9, YR + 0.9, 0.5, M.sand, x, 0, z, a); B.box(1.1, 0.5, 0.7, M.sandFine, x, 0, z, a); }
  B.add(sweep([[RW + 0.25, 1.0], [RW + 0.55, 1.0], [RW + 0.55, 0]], -PH, PH, 140), M.sandFine); // plinth
  for (const [y, h, o] of [[6.6, 0.35, 0.45], [YT + 0.45, 0.3, 0.45], [YR + 0.6, 0.5, 0.6]]) B.add(sweep([[RW + 0.25, y + h], [RW + o, y + h], [RW + o, y], [RW + 0.25, y]], -PH, PH, 140), M.sandFine); // string courses, cornice
  for (let j = 0; j < 2 * NB; j++) { const a = -PH + (j + 0.5) * BAY / 2, [x, z] = P(RW - 0.1, a); B.add(MERLON, M.sand, x, YR + 0.9, z, a); }
  // chhatris on the roof: at the ends, over the vomitoria and on the axis
  for (const a of [-PH + 0.03, ...voms, 0, PH - 0.03]) { const big = a === 0 ? 1.35 : 1, [x, z] = P((RC + RW) / 2, a); B.box(3.6 * big, 0.5, 3.6 * big, M.sandFine, x, YR + 0.9, z, a); B.chhatri(1.6 * big, 2.4 * big, M.sandFine, x, YR + 1.4, z, { cols: 8, domeMat: M.marbleWhite }); }

  // ---- torches round the praecinctio (one to a wedge, against the balteus) and round the orchestra
  for (let k = 0; k + 1 < upEdges.length; k++) { const a = (upEdges[k][0] + upEdges[k + 1][0]) / 2, [x, z] = P(RP - 0.35, a);
    B.cyl(0.07, 0.1, 1.9, M.dark, x, Y1, z, 6); B.lathe([[0.05, 0], [0.3, 0.14], [0.32, 0.26], [0.001, 0.26]], M.brass, x, Y1 + 1.9, z, 10); B.lathe([[0.21, 0], [0.15, 0.05], [0.001, 0.08]], M.warm, x, Y1 + 2.12, z, 8); B.flame(x, Y1 + 2.15, z, 1.05);
    B.solid(x, z, 0.3, 0.3, a, Y1 + 2.4); pool(x, Y1, z, 2.6);
    // and its glow spilling over the tiers below and above (a plane along the line of the seats' edges)
    const th = Math.atan2(H, T); for (const [r, y] of [[RL - 2.6, rowL(0) + (RL - 2.6 - R0) * H / T], [RP + 2.2, rowU(0) + 2.2 * H / T]]) { const [px, pz] = P(r, a); B.add(new THREE.PlaneGeometry(6, 5.6), PM, px, y + 0.05, pz, a, -(PI / 2 + th)); } }
  for (let k = 0; k < 10; k++) { const a = -PH + (k + 0.5) * 2 * PH / 10, [x, z] = P(R0 - 0.5, a);
    B.cyl(0.18, 0.22, 0.9, M.sandFine, x, 0, z, 8); B.lathe([[0.1, 0], [0.34, 0.1], [0.36, 0.2], [0.001, 0.2]], M.brass, x, 0.9, z, 10); B.lathe([[0.19, 0], [0.13, 0.05], [0.001, 0.07]], M.warm, x, 1.08, z, 8); B.flame(x, 1.11, z, 0.9);
    B.solid(x, z, 0.4, 0.4, a, 1.2); pool(x, 0, z, 2.6); }
  // deepstambha: a lamp pillar ringed with little flames
  const deep = (x, z) => { B.box(1.3, 0.6, 1.3, M.sandFine, x, 0, z); B.cyl(0.42, 0.3, 5.2, M.sand, x, 0.6, z, 8);
    for (let k = 0; k < 5; k++) { const y = 1.6 + k * 0.9, r = 0.62 - k * 0.05; B.cyl(r, r - 0.04, 0.1, M.sandFine, x, y, z, 16); for (let q = 0; q < 8; q++) { const p = q / 8 * 2 * PI + k * 0.4; B.flame(x + sn(p) * (r - 0.08), y + 0.1, z + cs(p) * (r - 0.08), 0.26); } }
    B.lathe([[0.34, 0], [0.4, 0.2], [0.18, 0.5], [0.001, 0.9]], M.brass, x, 5.8, z, 12); B.solid(x, z, 1.3, 1.3, 0, 6.5); pool(x, 0, z, 4.2); };

  // ---- the stage (toward -z): raised on an arcaded front, steps up at its front and both ends
  const SZ0 = -10, SZ1 = -18, SW = 22, YS = 1.4;
  B.slab(2 * SW, SZ0 - SZ1, YS + 0.2, M.sandFine, 0, YS, (SZ0 + SZ1) / 2);
  B.box(2 * SW - 0.4, 0.04, SZ0 - SZ1 - 0.4, M.wood, 0, YS, (SZ0 + SZ1) / 2);
  B.box(2 * SW + 0.3, 0.14, 0.35, M.sandFine, 0, YS - 0.14, SZ0 + 0.05); // the stage's lip
  for (let i = 0; i < 10; i++) { const x = -19.8 + i * 4.4; if (Math.abs(x) < 3.2) continue; B.arch(1.5, 0.95, 0.3, 0.12, ST.redPolish, x, 0.05, SZ0 + 0.05); B.box(1.5, 0.95, 0.04, M.dark, x, 0.05, SZ0 + 0.02); }
  for (const s of [-1, 1]) B.staircase({ plan: 'straight', style: 'masonry', mat: M.sand, trim: M.sandFine, x: s * (SW + Math.round(YS / 0.18) * 0.29), z: (SZ0 + SZ1) / 2, ry: -s * PI / 2, y0: 0, y1: YS, w: 3, sides: ['rail', 'rail'], base: 0 }); // up onto the stage at its ends
  B.staircase({ plan: 'straight', style: 'grand', x: 0, z: SZ0 + Math.round(YS / 0.18) * 0.29, ry: PI, y0: 0, y1: YS, w: 5, sides: ['rail', 'rail'], base: 0 }); // and at its front, from the orchestra
  const BZ = SZ1 - 0.75, BH = 18.5, niches = [-16, -9, 9, 16], GY = YS + 6.9; // GY: the balcony and the backstage upper floor
  // the scaenae frons: three doors at stage level into the backstage hall, two doors above onto the balcony
  B.wall(-SW - 1, BZ, SW + 1, BZ, BH, 1.5, M.red, YS, [{ u: SW + 1, w: 4.2, h: 6.4, type: 'cusped' }, { u: SW + 1 - 9, w: 2.8, h: 4.8, type: 'cusped' }, { u: SW + 1 + 9, w: 2.8, h: 4.8, type: 'cusped' },
    { u: SW + 1 - 4, w: 1.8, h: 2.9, y0: GY - YS, type: 'cusped', door: true }, { u: SW + 1 + 4, w: 1.8, h: 2.9, y0: GY - YS, type: 'cusped', door: true },
    ...niches.map((x) => ({ u: SW + 1 + x, w: 1.8, h: 3.2, y0: 7.4, type: 'cusped', solid: true }))]);
  B.floor(0, BZ, 2 * SW + 2, 1.6, 0, YS, 0.4); B.floor(0, BZ, 2 * SW + 2, 1.6, 0, GY, 0.4); // through the doorways
  for (const x of niches) B.box(1.8, 3.2, 0.05, M.warm, x, YS + 7.4, BZ - 0.6);
  // frames round the doors: marble-white cusped arches with a chhajja over each
  for (const [x, w, h] of [[0, 4.2, 6.4], [-9, 2.8, 4.8], [9, 2.8, 4.8]]) { F.arch(w, h, 0.35, 0.2, M.marbleWhite, x, YS, BZ + 0.8); if (x) F.add(new THREE.BoxGeometry(w + 1.6, 0.12, 0.9), M.sandFine, x, YS + h + 0.55, BZ + 1.1, 0, 0.25); }
  // the lower colonnade on pedestals, cusped arches between its columns, and the balcony it carries
  const LC = [-19.5, -15, -11, -6.5, -3.0, 3.0, 6.5, 11, 15, 19.5];
  for (const x of LC) { B.box(1.1, 0.7, 1.1, M.sandFine, x, YS, BZ + 1.2); B.column(0.38, 5.5, M.sandFine, x, YS + 0.7, BZ + 1.2, { seg: 14, fluted: true }); B.solid(x, BZ + 1.2, 1.1, 1.1, 0, GY - 0.6, YS - 0.2); }
  for (let i = 0; i + 1 < LC.length; i++) { const w = LC[i + 1] - LC[i] - 1.0; spandrel(B, w, 6.0 - 0.18, 0.18, 0.3, M.sandFine, (LC[i] + LC[i + 1]) / 2, YS, BZ + 1.2); }
  const GD = 2.6, GZ = BZ + 0.75 + GD / 2; // balcony depth and centre
  B.slab(2 * SW + 2, GD, 0.7, M.sandFine, 0, GY, GZ);
  B.add(new THREE.BoxGeometry(2 * SW + 3, 0.12, 1.2), M.sandFine, 0, GY - 0.8, BZ + 0.75 + GD + 0.45, 0, 0.25); // the eave under it
  for (let i = 0; i <= 22; i++) { const x = -SW - 0.6 + i * (2 * SW + 1.2) / 22; B.lathe([[0.09, 0], [0.13, 0.15], [0.07, 0.45], [0.12, 0.7], [0.08, 0.95], [0.001, 0.95]], M.sandFine, x, GY, BZ + 0.75 + GD - 0.15, 8); }
  B.box(2 * SW + 2, 0.14, 0.3, M.sandFine, 0, GY + 0.95, BZ + 0.75 + GD - 0.15); // balustrade rail
  B.solid(0, BZ + 0.75 + GD - 0.1, 2 * SW + 2, 0.3, 0, GY + 1.1, GY - 0.2); for (const s of [-1, 1]) B.solid(s * (SW + 0.9), GZ, 0.3, GD, 0, GY + 1.1, GY - 0.2);
  // the upper storey: slender columns and arches along the balcony, a deep chhajja over them
  const UC = [-19.5, -15.5, -11.5, -6.2, -1.8, 1.8, 6.2, 11.5, 15.5, 19.5];
  for (const x of UC) { B.column(0.22, 4.2, M.sandFine, x, GY, BZ + 1.0, { seg: 10 }); B.solid(x, BZ + 1.0, 0.5, 0.5, 0, GY + 4.2, GY - 0.2); }
  for (let i = 0; i + 1 < UC.length; i++) { const w = UC[i + 1] - UC[i] - 0.6; spandrel(B, w, 4.2 - 0.15, 0.15, 0.24, M.sandFine, (UC[i] + UC[i + 1]) / 2, GY, BZ + 1.0); }
  B.box(2 * SW + 2, 0.4, 0.6, M.sandFine, 0, GY + 4.2, BZ + 1.0);
  B.add(new THREE.BoxGeometry(2 * SW + 3, 0.14, 1.9), M.sandFine, 0, GY + 4.55, BZ + 1.5, 0, 0.28); // chhajja
  for (const x of [-18, 0, 18]) B.lathe([[0.05, 0], [0.3, 0.14], [0.32, 0.26], [0.001, 0.26]], M.brass, x, GY + 3.7, BZ + 0.95, 10), B.lathe([[0.2, 0], [0.14, 0.28], [0.001, 0.6]], M.warm, x, GY + 3.2, BZ + 0.95, 8); // lanterns on the balcony
  for (const x of [-18, 0, 18]) wallPool(x, GY + 3.4, BZ + 0.77, 3.2, 0);
  // the attic: jharokhas with bangla roofs between string courses
  for (const y of [GY + 4.9]) B.box(2 * SW + 2.2, 0.3, 1.75, M.sandFine, 0, y, BZ);
  const FZ = frame(B, 0, 0, BZ + 0.75, 0);
  for (const x of [-SW - 0.3, -19, -11.25, -3.75, 3.75, 11.25, 19, SW + 0.3]) { B.box(0.9, YS + BH - 0.6 - (GY + 5.2), 0.3, M.sandFine, x, GY + 5.2, BZ + 0.85); B.box(1.1, 0.3, 0.45, M.sandFine, x, GY + 5.2, BZ + 0.9); } // pilasters in the attic
  for (const x of [-SW - 0.3, SW + 0.3]) B.box(0.9, GY - YS - 0.7, 0.3, M.sandFine, x, YS, BZ + 0.85);
  for (const [x, w] of [[-15, 2.4], [-7.5, 2.4], [0, 3.6], [7.5, 2.4], [15, 2.4]]) jharokha(FZ, M, x, GY + 6.3, w, 1.2, { roof: 'bangla' });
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
  // the flanking towers: tall drums of red stone in stages, a balcony gallery, jharokhas toward the stage, a chhatri on top
  for (const s of [-1, 1]) { const x = s * (SW + 5), z = BZ - 1.2, r = 3.4, top = 24;
    B.cyl(r + 0.4, r, top, M.red, x, 0, z, 28); B.cyl(r + 0.7, r + 0.7, 1.0, M.sandFine, x, 0, z, 28);
    for (const y of [7.2, 15.2]) B.cyl(r + 0.12, r + 0.12, 0.4, M.sandFine, x, y, z, 28);
    B.cyl(r, r + 0.8, 0.9, M.sandFine, x, top - 2.4, z, 28); B.cyl(r + 0.8, r + 0.8, 0.3, M.sandFine, x, top - 1.5, z, 28);
    B.cyl(r + 0.1, r + 0.1, 0.9, M.sandFine, x, top - 0.9, z, 28);
    ringMerlons(B, x, top, z, r + 0.1, 1.0, MERLON_S, M.sandFine); B.chhatri(2.1, 2.8, M.sandFine, x, top, z, { cols: 8, domeMat: M.marbleWhite });
    const toward = Math.atan2(-x, 6 - z); // jharokhas facing the cavea
    for (const y of [10.4, 17.6]) jharokha(frame(B, x + sn(toward) * (r + 0.05), 0, z + cs(toward) * (r + 0.05), toward), M, 0, y, 1.8, 1.0, { roof: 'bangla' });
    B.solid(x, z, 2 * r + 0.6, 2 * r + 0.6, 0, top + 3); B.solid(x, z, 2 * r + 0.6, 2 * r + 0.6, PI / 4, top + 3); }
  // the parodoi: open passages at the bowl's ends, each with a gateway: a cusped arch on piers, merlons and two chhatris
  for (const s of [-1, 1]) { const gx = s * 35.5, gz = -8.2, w = 6.2, h = 6.6;
    B.arch(w, h, 1.0, 1.8, M.sandFine, gx, 0, gz, PI / 2, 'cusped'); B.box(1.8, 0.5, w + 2.6, M.sandFine, gx, h + 1.0, gz);
    for (let k = 0; k < 5; k++) B.add(MERLON_S, M.sandFine, gx, h + 1.5, gz - 2.8 + k * 1.4, PI / 2);
    for (const e of [-1, 1]) { B.solid(gx, gz + e * (w / 2 + 0.5), 1.8, 1.0, 0, h + 1.5); B.chhatri(0.9, 1.4, M.sandFine, gx, h + 1.5, gz + e * (w / 2 + 0.5), { cols: 4, domeMat: M.marbleWhite }); }
    deep(s * 38.5, -14.5); deep(s * 18.8, -7.4); }
  // stage torches, and the one lamp that lights the stage
  for (const x of [-20, -10, 10, 20]) { B.cyl(0.12, 0.16, 2.2, M.dark, x, YS, SZ0 - 0.6, 6); B.lathe([[0.06, 0], [0.4, 0.18], [0.42, 0.3], [0.001, 0.3]], M.brass, x, YS + 2.2, SZ0 - 0.6, 10); B.lathe([[0.29, 0], [0.21, 0.05], [0.001, 0.08]], M.warm, x, YS + 2.42, SZ0 - 0.6, 8); B.flame(x, YS + 2.45, SZ0 - 0.6, 1.25); B.solid(x, SZ0 - 0.6, 0.35, 0.35, 0, YS + 2.8, YS - 0.2); pool(x, YS, SZ0 - 0.9, 2.8); }
  if (lightsLeft.n-- > 0) B.light(0, 10, -7, 0xffb070, 160, 0, 75, 0);

  // ---- seats: on every tier, either side of each radial stair, facing the stage
  const seatsBy = (a, hg, r, y) => { for (const s of [-1, 1]) { const [x0, z0] = P(r, a + s * (hg + 0.3 / r)), [x1, z1] = P(r, a + s * (hg + 1.0 / r)); B.seatRow(x0, z0, x1, z1, y, Math.atan2(-(x0 + x1) / 2, -14 - (z0 + z1) / 2), 0.6, 'bench'); } };
  for (const a of lowStairs) for (let i = 0; i < N1; i++) seatsBy(a, hgL, R0 + i * T + 0.3, rowL(i));
  for (const a of upStairs) for (let j = 0; j < N2; j++) seatsBy(a, hgU, RP + j * T + 0.3, rowU(j));

  B.vehicleCircle(RW + 3, YR + 3, true);
  B.done();
  return { x: ax, z: az };
}

// ---------- the stepwell ----------
// the water's mark on the stone: below a level high-water line, 2.3 m above the water, the stone is darker, greener
// and glossier (a crisp, straight line: a cut-out edge broke into a jagged silhouette at a distance)
const SWM = {};
function wellMats(ST, top) {
  if (SWM.wet) return SWM;
  SWM.wet = new THREE.MeshStandardMaterial({ map: ST.wall.map, bumpMap: ST.wall.map, bumpScale: 0.3, color: 0x938665, roughness: 0.5 }); SWM.wet.userData.worldUV = 5.2;
  SWM.moss = new THREE.MeshStandardMaterial({ color: 0x6f7a36, roughness: 0.95 });
  SWM.shade = ST.wall.clone(); SWM.shade.color.set(0x8a6c4c); // the dim back of a niche
  return SWM;
}
// a stain over a w x h face: centre (x, z), bottom y, turned ry (the face looks along +z turned by ry)
function stainOn(B, mat, w, h, x, y, z, ry) { B.add(new THREE.PlaneGeometry(w, h), mat, x, y + h / 2, z, ry); }
// a pot: brass or clay, a lathe
const POT = [[0.001, 0], [0.12, 0.02], [0.2, 0.12], [0.22, 0.22], [0.16, 0.34], [0.08, 0.4], [0.1, 0.46], [0.001, 0.46]];
// A deep stone well (a baori) dug down to the water: on three sides terraces go down in seven drops, and against
// each drop pairs of flights meet at the top in a Λ, the pairs of one terrace set between those of the next, so the
// walls read as a criss-cross of stairs. The fourth side is a pavilion wall: three storeys of arcaded galleries
// opening onto the pit, each at the level of a terrace (you can walk in from the treads), a plaza round the rim
// with a low parapet (gaps where the top flights start), and chhatris on the pavilion's roof. The water is the
// world's own (the pit is dug below its level in fields.js).
function buildStepwell(kit) {
  const ST = stoneMats(kit.M), M = { ...kit.M, sand: ST.wall }, WM = wellMats(ST, -12 - SW_Y + 2.3); // the high-water line, 2.3 m over the water
  const [sx, sz] = STEPWELL; const B = kit.building(sx, sz, -PI / 2, SW_Y); // local -z (the stepped south side) faces the landing site
  const F = frame(B, 0, 0, 0, 0);
  const AX = 20, ZS = -20, ZN = 10, N = 7, WT = 1.9, RING = 4, BACK = 8, TOP = 0.15;
  const YW = -12 - SW_Y, H = -(YW + 0.5) / N, BOT = YW - 4.6; // the water's level, the drop of a terrace, the masonry's foot
  const yk = (k) => (k ? -k * H : TOP), xi = (k) => AX - k * WT, zi = (k) => ZS + k * WT; // level k: its tread top, and the pit inside it (|x| < xi, z > zi)
  const mass = (x0, x1, z0, z1, y, mat = ST.pave) => { const w = x1 - x0, d = z1 - z0; B.box(w, y - BOT, d, mat, (x0 + x1) / 2, BOT, (z0 + z1) / 2); B.floor((x0 + x1) / 2, (z0 + z1) / 2, w, d, 0, y); };
  const edge = (x0, z0, x1, z1, y) => { const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0); B.box(0.16, 0.14, len + 0.16, M.sandFine, (x0 + x1) / 2, y - 0.1, (z0 + z1) / 2, a); };

  // ---- the rim: a paved plaza right round (the pavilion's roof makes its north side)
  for (const s of [-1, 1]) mass(s < 0 ? -AX - RING : AX, s < 0 ? -AX : AX + RING, ZS - RING, ZN, TOP);
  mass(-AX, AX, ZS - RING, ZS, TOP);
  // ---- the terraces: three-sided bands, each a drop lower and a tread further in
  for (let k = 1; k <= N; k++) {
    const y = yk(k), x0 = xi(k - 1), x1 = xi(k), z0 = zi(k - 1), z1 = zi(k);
    mass(-x0, -x1, z0, ZN, y); mass(x1, x0, z0, ZN, y); mass(-x1, x1, z0, z1, y);
  }
  for (let k = 0; k <= N; k++) { const y = yk(k), x = xi(k), z = zi(k); edge(-x, z, -x, ZN, y); edge(x, z, x, ZN, y); edge(-x, z, x, z, y); } // dressed nosings
  // ---- the flights: Λ pairs against each drop, lying on the tread below it
  const FW = 0.95, NS = 10, GO = 0.3, LAND = 1.0, SPAN = LAND + 2 * NS * GO, PERIOD = SPAN + 1.2;
  // one riser: from p along unit u (its face looking along n, into the pit), usable from u0 to u1; top y1, foot y0
  const niches = []; // [x, z, ry, y]: the gaps between flights, where a niche is cut into the riser
  const riser = (px, pz, ux, uz, nx, nz, u0, u1, y1, y0, odd) => {
    let m = Math.max(1, Math.floor((u1 - u0 + 1.2) / PERIOD)); if (odd && m % 2 === 0) m--; if (!odd && m % 2 && m > 1) m--;
    const r = (y1 - y0) / NS, ang = Math.atan2(ux, uz), at = (u, w) => [px + ux * u + nx * w, pz + uz * u + nz * w];
    for (let j = 0; j <= m; j++) { const ug = (u0 + u1) / 2 + (j - m / 2) * PERIOD; if (ug > u0 - 0.6 && ug < u1 + 0.6) { const [x, z] = at(ug, 0.04); niches.push([x, z, Math.atan2(nx, nz), y0]); } }
    for (let j = 0; j < m; j++) {
      const uc = (u0 + u1) / 2 + (j - (m - 1) / 2) * PERIOD;
      { const [x, z] = at(uc, FW / 2); B.box(FW, y1 - y0, LAND, ST.pave, x, y0, z, ang); B.floor(x, z, FW, LAND + 0.1, ang, y1); }
      for (const s of [-1, 1]) {
        for (let i = 1; i < NS; i++) { const [x, z] = at(uc + s * (LAND / 2 + (i - 0.5) * GO), FW / 2); B.box(FW, r * (NS - i), GO, ST.pave, x, y0, z, ang); }
        const [x, z] = at(uc + s * (LAND / 2 + NS * GO / 2), FW / 2); // the flight's slope, rising toward the landing
        B.ramp(x, z, FW, NS * GO, ang + (s > 0 ? PI : 0), y0, y1);
      }
    }
  };
  for (let k = 1; k <= N; k++) {
    const x = xi(k - 1), z = zi(k - 1), y1 = yk(k - 1), y0 = yk(k), odd = k % 2 === 1;
    riser(-x, 0, 0, 1, 1, 0, z + 1.3, ZN - 1.3, y1, y0, odd); // west
    riser(x, 0, 0, 1, -1, 0, z + 1.3, ZN - 1.3, y1, y0, odd); // east
    riser(0, z, 1, 0, 0, 1, -x + 1.3, x - 1.3, y1, y0, odd); // south
  }
  // ---- the parapet round the rim, open where the top flights start (the middle of each stepped side)
  const midW = (zi(0) + ZN) / 2;
  for (const s of [-1, 1]) { rail(B, M.sandFine, s * AX + s * 0.15, ZS, s * AX + s * 0.15, midW - 2.4, TOP); rail(B, M.sandFine, s * AX + s * 0.15, midW + 2.4, s * AX + s * 0.15, ZN, TOP); }
  rail(B, M.sandFine, -AX, ZS - 0.15, -2.4, ZS - 0.15, TOP); rail(B, M.sandFine, 2.4, ZS - 0.15, AX, ZS - 0.15, TOP);
  rail(B, M.sandFine, -AX, ZN + 0.15, AX, ZN + 0.15, TOP);
  for (const [x, z] of [[-AX, ZN], [AX, ZN]]) { B.box(0.7, 1.2, 0.7, M.sandFine, x, TOP, z); B.box(0.85, 0.12, 0.85, M.sandFine, x, TOP + 1.2, z); B.dome(0.3, M.sandFine, x, TOP + 1.32, z, { seg: 12 }); B.solid(x, z, 0.7, 0.7, 0, TOP + 1.4); }
  for (const s of [-1, 1]) { const x = s * (AX + 0.55), z = ZS - 0.55; // the rim's front corners: a little pavilion on a moulded plinth
    B.box(1.6, 0.25, 1.6, M.sandFine, x, TOP, z); B.box(1.35, 0.85, 1.35, M.sand, x, TOP + 0.25, z); B.box(1.55, 0.14, 1.55, M.sandFine, x, TOP + 1.1, z);
    B.chhatri(0.6, 0.95, M.sandFine, x, TOP + 1.24, z, { cols: 4 }); B.solid(x, z, 1.6, 1.6, 0, TOP + 3); }

  // ---- the pavilion wall: three storeys of galleries, at the levels of terraces 6, 4 and 2
  const GD = 3.5, AH = 3.6, PIER = 0.25;
  mass(-AX - RING, AX + RING, ZN, ZN + BACK, yk(6)); // under the lowest gallery: a plain wall down into the water
  { const half = xi(6), n = Math.round(2 * half / 2.7), bay = 2 * half / n, y6 = yk(6); // ...with blind arches above the water and a string course under the gallery
    for (let i = 0; i < n; i++) { const x = -half + (i + 0.5) * bay; B.arch(1.5, 1.9, 0.2, 0.14, M.sandFine, x, YW + 0.35, ZN - 0.07, 0, 'cusped'); B.box(1.52, 1.9, 0.02, WM.shade, x, YW + 0.35, ZN - 0.012); }
    B.box(2 * half, 0.16, 0.14, M.sandFine, 0, y6 - 0.36, ZN - 0.07); B.box(2 * half, 0.1, 0.1, M.sandFine, 0, y6 - 0.12, ZN - 0.05); }
  for (const k of [6, 4, 2]) {
    const y = yk(k), yt = yk(k - 2), half = xi(k - 1), slabT = 0.45;
    B.box(2 * (AX + RING), yt - y, BACK - GD, M.sand, 0, y, ZN + GD + (BACK - GD) / 2); B.solid(0, ZN + GD + (BACK - GD) / 2, 2 * (AX + RING), BACK - GD, 0, yt); // the back wall
    if (k === 2) B.floor(0, ZN + GD + (BACK - GD) / 2, 2 * (AX + RING), BACK - GD, 0, yt);
    for (const s of [-1, 1]) { const w = AX + RING - half; B.box(w, yt - y, GD, M.sand, s * (half + w / 2), y, ZN + GD / 2); B.floor(s * (half + w / 2), ZN + GD / 2, w, GD, 0, yt); } // its ends
    const wSlab = k === 2 ? 2 * (AX + RING) : 2 * half; // the gallery's ceiling (the floor of the one above, or the plaza)
    B.box(wSlab, slabT, GD, ST.pave, 0, yt - slabT, ZN + GD / 2); B.floor(0, ZN + GD / 2, wSlab, GD, 0, yt, slabT);
    // the arcade: cusped arches on columns
    const n = Math.max(2, Math.round(2 * half / 2.7)), bay = 2 * half / n, aw = bay - 2 * PIER, sp = AH - aw / 2 * 1.25;
    for (let i = 0; i < n; i++) spandrel(B, aw, AH, PIER, 0.5, M.sandFine, -half + (i + 0.5) * bay, y, ZN + 0.25);
    B.box(2 * half, yt - slabT - (y + AH + PIER), 0.5, M.sandFine, 0, y + AH + PIER, ZN + 0.25);
    for (let i = 0; i <= n; i++) { const x = -half + i * bay; B.box(0.46, 0.32, 0.46, M.sandFine, x, y, ZN + 0.25); B.box(0.38, 0.08, 0.38, M.sandFine, x, y + 0.32, ZN + 0.25); // a moulded plinth
      B.column(0.17, sp - 0.7, M.sandFine, x, y + 0.4, ZN + 0.25, { seg: 12 }); B.solid(x, ZN + 0.25, 0.46, 0.46, 0, y + AH);
      // a stepped corbel carrying the chhajja, with a lotus pendant
      for (let c = 0; c < 3; c++) { const d = 0.3 + c * 0.24; B.box(0.24 - c * 0.03, 0.17, d, M.sandFine, x, yt - slabT - 0.22 - (2 - c) * 0.17, ZN - d / 2 + 0.02); }
      B.lathe([[0.001, 0], [0.07, 0.08], [0.1, 0.2], [0.06, 0.26]], M.sandFine, x, yt - slabT - 0.22 - 2 * 0.17 - 0.26, ZN - 0.12, 8); }
    { const yb = y + AH + PIER; B.box(2 * half, 0.1, 0.16, M.sandFine, 0, yb - 0.02, ZN - 0.02); B.box(2 * half, 0.07, 0.12, M.sandFine, 0, yt - slabT - 0.2, ZN - 0.0); // mouldings round the frieze
      for (let i = 0; i < n; i++) { const x = -half + (i + 0.5) * bay; B.add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12), M.sandFine, x, yb + 0.26, ZN - 0.02, 0, PI / 2); B.add(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 8), M.sandFine, x, yb + 0.26, ZN - 0.07, 0, PI / 2); } } // rosettes
    B.add(new THREE.BoxGeometry(2 * half + 0.6, 0.14, 1.0), M.sandFine, 0, yt - slabT - 0.05, ZN - 0.3, 0, 0.16); // a chhajja over it
    for (let i = 0; i < n; i++) lantern(F, M, -half + (i + 0.5) * bay, yt - slabT, ZN + GD / 2, 0.6);
    for (let i = 0; i < n; i++) { const x = -half + (i + 0.5) * bay; // niches in the back wall: a dim recess, a ledge, a lamp and a pot on alternate ones
      B.arch(1.3, 2.4, 0.18, 0.12, M.sandFine, x, y + 0.3, ZN + GD - 0.06, 0, 'cusped'); B.box(1.32, 2.4, 0.02, WM.shade, x, y + 0.3, ZN + GD - 0.012);
      B.box(1.66, 0.3, 0.3, M.sandFine, x, y, ZN + GD - 0.15); B.box(1.5, 0.08, 0.36, M.sandFine, x, y + 0.3, ZN + GD - 0.18);
      if (i % 2) { B.lathe(POT, M.brass, x, y + 0.38, ZN + GD - 0.2, 10); } else { B.lathe([[0.001, 0], [0.09, 0.01], [0.11, 0.05], [0.001, 0.05]], M.brass, x, y + 0.38, ZN + GD - 0.2, 8); B.cyl(0.03, 0.025, 0.06, M.warm, x, y + 0.43, ZN + GD - 0.2, 6); } }
  }
  // ---- on the pavilion's roof: a central chhatri and two smaller ones at the corners
  for (const [x, r] of [[0, 3.1], [-AX + 2, 1.7], [AX - 2, 1.7]]) {
    const z = ZN + BACK / 2, pr = r * 1.3, big = x === 0;
    B.box(pr * 2 + 1.0, 0.3, pr * 2 + 1.0, M.sandFine, x, TOP, z); B.floor(x, z, pr * 2 + 1.0, pr * 2 + 1.0, 0, TOP + 0.3, 1); // two steps up
    B.box(pr * 2, 0.45, pr * 2, M.sand, x, TOP + 0.3, z); B.box(pr * 2 + 0.16, 0.1, pr * 2 + 0.16, M.sandFine, x, TOP + 0.75, z); B.floor(x, z, pr * 2, pr * 2, 0, TOP + 0.85, 1);
    for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.lathe([[0.16, 0], [0.16, 0.3], [0.1, 0.36], [0.13, 0.5], [0.05, 0.62], [0.08, 0.7], [0.001, 0.9]], M.sandFine, x + ex * (pr - 0.2), TOP + 0.85, z + ez * (pr - 0.2), 8); // corner finials
    B.chhatri(r, r * 1.4, M.sandFine, x, TOP + 0.85, z, { cols: big ? 12 : 8, domeMat: big ? M.marbleWhite : M.sandFine });
    if (big) for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * 2 * PI; lantern(F, M, x + Math.sin(a) * r * 0.78, TOP + 0.85 + r * 1.4 - 0.25, z + Math.cos(a) * r * 0.78, 0.4); }
  }
  // ---- the risers: a string course under each tread's edge and a base moulding, and a niche in every gap between
  // flights (a dim recess, a lamp lit at dusk; a pot in some)
  for (let k = 1; k <= N; k++) { const x = xi(k - 1), z = zi(k - 1), y1 = yk(k - 1), y0 = yk(k), L = ZN - z;
    for (const s of [-1, 1]) { B.box(0.1, 0.12, L, M.sandFine, s * (x - 0.05), y1 - 0.42, z + L / 2); B.box(0.08, 0.18, L, M.sandFine, s * (x - 0.04), y0, z + L / 2); }
    B.box(2 * x, 0.12, 0.1, M.sandFine, 0, y1 - 0.42, z + 0.05); B.box(2 * x, 0.18, 0.08, M.sandFine, 0, y0, z + 0.04); }
  let ni = 0;
  for (const [x, z, ry, y0] of niches) { ni++;
    const c = Math.cos(ry), s = Math.sin(ry), at = (d) => [x + s * d, z + c * d];
    B.arch(0.62, 1.15, 0.1, 0.1, M.sandFine, x, y0 + 0.35, z, ry, 'cusped'); { const [px, pz] = at(-0.028); B.box(0.64, 1.15, 0.02, WM.shade, px, y0 + 0.35, pz, ry); }
    { const [px, pz] = at(0.08); B.box(0.86, 0.06, 0.2, M.sandFine, px, y0 + 0.32, pz, ry); }
    const [lx, lz] = at(0.06);
    if (ni % 3 === 0) B.lathe(POT, ni % 2 ? M.brass : M.red, lx, y0 + 0.36, lz, 10);
    else { B.lathe([[0.001, 0], [0.07, 0.01], [0.09, 0.045], [0.001, 0.045]], M.red, lx, y0 + 0.36, lz, 8); B.cyl(0.025, 0.02, 0.05, M.warm, lx, y0 + 0.4, lz, 6); } }
  // ---- the water's mark: stains up the lowest riser and the pit's edge, and on the wall under the galleries
  { const y0 = YW - 0.3, h7 = Math.min(yk(6) - y0 - 0.05, 2.6), h8 = Math.min(yk(7) - y0 - 0.03, 2.6), x6 = xi(6), z6 = zi(6), x7 = xi(7), z7 = zi(7);
    for (const s of [-1, 1]) { stainOn(B, WM.wet, ZN - z6, h7, s * (x6 - 0.03), y0, (z6 + ZN) / 2, -s * PI / 2); stainOn(B, WM.wet, ZN - z7, h8, s * (x7 - 0.03), y0, (z7 + ZN) / 2, -s * PI / 2); }
    stainOn(B, WM.wet, 2 * x6, h7, 0, y0, z6 + 0.03, 0); stainOn(B, WM.wet, 2 * x7, h8, 0, y0, z7 + 0.03, 0);
    stainOn(B, WM.wet, 2 * x6, h7, 0, y0, ZN - 0.03, PI); }
  // ---- moss on the wet bottom tread and where the lowest treads meet their risers
  { let sd = 77; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); const pad = new THREE.SphereGeometry(0.16, 7, 3, 0, 2 * PI, 0, PI / 2); pad.scale(1, 0.45, 1);
    const put = (x, y, z) => { const n = 1 + Math.floor(R() * 3); for (let i = 0; i < n; i++) B.add(pad, WM.moss, x + (R() - 0.5) * 0.3, y - 0.01, z + (R() - 0.5) * 0.3, R() * 3, 0, 0, 0.5 + R() * 0.8); };
    for (let k = 5; k <= N; k++) { const y = yk(k), xa = k === N ? xi(k) + 0.25 : xi(k - 1) - 0.2, za = k === N ? zi(k) + 0.25 : zi(k - 1) + 0.2, n = (k - 3) * 14;
      for (let i = 0; i < n; i++) { const t = R(), side = R(); if (side < 0.35) put(-xa, y, za + t * (ZN - za)); else if (side < 0.7) put(xa, y, za + t * (ZN - za)); else put(-xa + t * 2 * xa, y, za); } } }
  // ---- pots by the water on the bottom tread
  for (const [x, z, br] of [[-xi(7) - 0.45, 2, 1], [-xi(7) - 0.4, 2.6, 0], [xi(7) + 0.45, -3, 1], [xi(7) + 0.42, 5.5, 0], [-6, zi(7) - 0.4, 0], [5, zi(7) - 0.45, 1], [5.6, zi(7) - 0.4, 0]])
    B.lathe(POT, br ? M.brass : M.red, x, yk(7), z, 10);
  // ---- gateways where the top flights start: a cusped arch on piers, a cornice and merlons, chhatris on the piers,
  // and a torch either side
  for (const [gx, gz, ry] of [[0, ZS - 0.15, 0], [-AX - 0.15, midW, PI / 2], [AX + 0.15, midW, PI / 2]]) {
    const G = frame(B, gx, TOP, gz, ry), w = 3.6, pier = 0.6, h = 3.1;
    G.arch(w, h, pier, 0.55, M.sandFine, 0, 0, 0, 0, 'cusped'); G.box(w + 2 * pier + 0.3, 0.22, 0.75, M.sandFine, 0, h + pier, 0); G.box(w + 2 * pier + 0.1, 0.4, 0.55, M.sand, 0, h + pier + 0.22, 0);
    for (let k = 0; k < 5; k++) G.add(MERLON_S, M.sandFine, -1.2 + k * 0.6, h + pier + 0.62, 0);
    for (const e of [-1, 1]) { const px = e * (w / 2 + pier / 2); G.chhatri(0.42, 0.75, M.sandFine, px, h + pier + 0.62, 0, { cols: 4 });
      const [sxx, szz] = G.P(px, 0); B.solid(sxx, szz, ry ? 0.75 : pier, ry ? pier : 0.75, 0, TOP + h + pier + 2);
      const [tx, tz] = G.P(e * (w / 2 + pier + 0.7), ry ? (gx < 0 ? -0.9 : 0.9) : -0.9); // a torch outside the gate
      B.cyl(0.07, 0.1, 1.9, M.dark, tx, TOP, tz, 6); B.lathe([[0.05, 0], [0.26, 0.14], [0.28, 0.24], [0.001, 0.24]], M.brass, tx, TOP + 1.9, tz, 10); B.flame(tx, TOP + 2.12, tz, 0.9); B.solid(tx, tz, 0.3, 0.3, 0, TOP + 2.4); } }
  // ---- a well wheel at the rim over the pit: two posts, arms reaching out, the wheel, a rope down to a bucket at the water
  for (const wx of [-7.5, 7.5]) { const zp = ZN + 0.7, zw = ZN - 1.35, yw = TOP + 2.35;
    for (const e of [-1, 1]) { B.box(0.3, 2.6, 0.3, M.sand, wx + e * 0.75, TOP, zp); B.solid(wx + e * 0.75, zp, 0.34, 0.34, 0, TOP + 2.7);
      const len = Math.hypot(zp - zw, 0.25), a = Math.atan2(-(zp - zw), 0); B.add(new THREE.BoxGeometry(0.14, 0.14, len), M.darkWood, wx + e * 0.75, yw + 0.12, (zp + zw) / 2, 0, -0.12); }
    B.box(1.8, 0.16, 0.2, M.darkWood, wx, TOP + 2.6, zp);
    B.add(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), M.dark, wx, yw, zw, 0, 0, PI / 2); // the axle
    B.add(new THREE.TorusGeometry(0.45, 0.05, 6, 20), M.darkWood, wx, yw, zw, PI / 2);
    for (let k = 0; k < 4; k++) B.add(new THREE.BoxGeometry(0.05, 0.88, 0.05), M.darkWood, wx, yw, zw, 0, k * PI / 4);
    const yb = YW + 0.9, ropeL = yw - 0.45 - yb; B.cyl(0.018, 0.018, ropeL, M.fabric || M.darkWood, wx, yb + 0.3, zw - 0.45, 4);
    B.lathe([[0.001, 0], [0.16, 0.02], [0.2, 0.2], [0.17, 0.3], [0.001, 0.3]], M.brass, wx, yb, zw - 0.45, 10); }
  B.vehicleCircle(36, 3, true); // the rover keeps out
  B.done();
  return { x: sx + 4, z: sz };
}

// tick: lets the page draw a frame between the big pieces, so building the world never freezes the view for long
export default async function build(ctx, kit, tick = async () => {}) {
  const lightsLeft = { n: 4 }; // the whole world's point lights
  const f = buildFort(kit, lightsLeft);
  await tick();
  const a = buildAmphi(kit, lightsLeft);
  await tick();
  const sw = buildStepwell(kit);
  return [{ name: 'The Fort', x: f.x, z: f.z, r: 75, text: 'History, heritage, and the forts and architecture of Rajasthan.' },
    { name: 'The river', x: RIVER(-60), z: -60, r: 40, text: 'Books, read and reading, along the slow water.' },
    ...[['The ford', FORDS[0]], ['The upper ford', FORDS[1]], ['The lower ford', FORDS[2]]].map(([name, z]) => ({ name, x: RIVER(z), z, r: 35, text: 'A shallow crossing: the rover can drive through here. Elsewhere the river is deep enough to float in, the current carries you downstream, and the banks are too steep to climb out.' })),
    { name: 'Russet forest', x: 60, z: 140, r: 60, text: 'Mythology and philosophy.' },
    { name: 'The Amphitheatre', x: a.x, z: a.z, r: 110, text: 'Cinema and music.' },
    { name: 'The Stepwell', x: sw.x, z: sw.z, r: 34, text: 'A deep stone well: flights of steps go down in terraces to cool, still water, with arcaded galleries on the far side.' }];
}
