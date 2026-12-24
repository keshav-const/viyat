// Staircases for the buildings, designed rather than stacked: every flight has the same comfortable going and
// rise (about 0.29 m by 0.18 m), stringers or solid masonry under it, nosings, a balustrade with newels or
// pedestals at its ends and a handrail at a steady height above the line of the treads. Landings are slabs with
// their own railings. Four plans: straight, dog-leg (two flights and a half landing), imperial (one central flight
// that parts into two returning flights, arriving at a gallery) and spiral (round a newel post, in a cage).
// Four styles: 'masonry' (solid stone, parapet walls), 'grand' (stone with turned balusters and pedestals),
// 'timber' (open stringers, treads and risers, turned balusters, newel posts) and 'steel' (grating treads,
// channel stringers, tube rails).
//
// You walk on a staircase as on a slope (a ramp floor under the treads), not by hopping each tread, so climbing
// is smooth; balustrades and the stair's sides are collision walls that follow the slope, so you can still walk
// under an open stair where there is headroom. Throwaway sketch code.
import * as THREE from 'three';

const RISE = 0.18, GOING = 0.29;
// frames: a position and rotation inside the building (three's rotation.y convention, as kit's toWorld)
const frame = (x = 0, z = 0, r = 0) => ({ x, z, r });
const sub = (F, cx, cz, cr = 0) => { const c = Math.cos(F.r), s = Math.sin(F.r); return { x: F.x + cx * c + cz * s, z: F.z - cx * s + cz * c, r: F.r + cr }; };
const at = (F, cx, cz) => { const c = Math.cos(F.r), s = Math.sin(F.r); return [F.x + cx * c + cz * s, F.z - cx * s + cz * c]; };

// a straight bar in a frame from (x0, y0, z0) to (x1, y1, z1), its cross-section w (across) by h (up)
function bar(B, F, mat, x0, y0, z0, x1, y1, z1, w, h, round = false) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, horiz = Math.hypot(dx, dz), len = Math.hypot(horiz, dy);
  const [px, pz] = at(F, (x0 + x1) / 2, (z0 + z1) / 2), yaw = F.r + Math.atan2(dx, dz);
  if (round) B.add(new THREE.CylinderGeometry(w / 2, w / 2, len, 10), mat, px, (y0 + y1) / 2, pz, yaw, Math.atan2(horiz, dy));
  else B.add(new THREE.BoxGeometry(w, h, len), mat, px, (y0 + y1) / 2, pz, yaw, -Math.atan2(dy, horiz));
}
const post = (B, F, mat, x, z, y0, h, r, round = false) => { const [px, pz] = at(F, x, z); if (round) B.cyl(r, r, h, mat, px, y0, pz, 10); else B.box(r * 2, h, r * 2, mat, px, y0, pz, F.r); };
const baluster = (B, mat, px, y0, pz, h, r = 0.035) => B.lathe([[r * 1.5, 0], [r * 1.5, 0.06], [r * 0.8, 0.12], [r * 1.7, h * 0.35], [r * 0.75, h * 0.72], [r * 1.2, h * 0.86], [r * 1.5, h * 0.94], [r * 1.5, h]], mat, px, y0, pz, 8);
function newel(B, F, o, x, z, y0, h) { // the post at a flight's end
  const [px, pz] = at(F, x, z);
  if (o.style === 'timber') { B.box(0.13, h + 0.1, 0.13, o.rail, px, y0, pz, F.r); B.box(0.17, 0.05, 0.17, o.rail, px, y0 + h + 0.1, pz, F.r); B.add(new THREE.SphereGeometry(0.07, 10, 6), o.rail, px, y0 + h + 0.2, pz); }
  else if (o.style === 'grand') { B.box(0.5, h, 0.5, o.trim, px, y0, pz, F.r); B.box(0.6, 0.08, 0.6, o.trim, px, y0 + h, pz, F.r); B.add(new THREE.SphereGeometry(0.16, 14, 10), o.trim, px, y0 + h + 0.24, pz); }
  else if (o.style === 'masonry') { B.box(0.5, h + 0.05, 0.5, o.mat, px, y0, pz, F.r); B.box(0.58, 0.1, 0.58, o.trim, px, y0 + h + 0.05, pz, F.r); }
  else post(B, F, o.rail, x, z, y0, h, 0.03, true);
}

// a level railing along a line in a frame, standing on y (and its collision: you can walk under it from below)
export function levelRail(B, F, o, x0, z0, x1, z1, y, { ends = true } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.05) return;
  const ux = (x1 - x0) / len, uz = (z1 - z0) / len, T = y + 0.95;
  if (o.style === 'masonry') { bar(B, F, o.mat, x0, y + 0.5, z0, x1, y + 0.5, z1, 0.28, 1.0); bar(B, F, o.trim, x0, T + 0.04, z0, x1, T + 0.04, z1, 0.36, 0.08); }
  else if (o.style === 'grand') {
    bar(B, F, o.trim, x0, y + 0.11, z0, x1, y + 0.11, z1, 0.26, 0.22); bar(B, F, o.trim, x0, T - 0.03, z0, x1, T - 0.03, z1, 0.3, 0.12);
    const n = Math.max(1, Math.floor(len / 0.28)); for (let i = 0; i < n; i++) { const d = (i + 0.5) * len / n, [px, pz] = at(F, x0 + ux * d, z0 + uz * d); baluster(B, o.trim, px, y + 0.22, pz, 0.64, 0.045); }
  } else if (o.style === 'timber') {
    bar(B, F, o.rail, x0, T - 0.03, z0, x1, T - 0.03, z1, 0.08, 0.07); bar(B, F, o.rail, x0, y + 0.05, z0, x1, y + 0.05, z1, 0.06, 0.05);
    const n = Math.max(1, Math.floor(len / 0.13)); for (let i = 0; i < n; i++) { const d = (i + 0.5) * len / n, [px, pz] = at(F, x0 + ux * d, z0 + uz * d); B.cyl(0.017, 0.017, 0.84, o.rail, px, y + 0.08, pz, 6); }
    if (ends) { newel(B, F, o, x0, z0, y, 1.0); newel(B, F, o, x1, z1, y, 1.0); }
  } else { // steel: posts, a tube handrail, a knee rail and a kick plate
    const n = Math.max(1, Math.ceil(len / 1.2)); for (let i = 0; i <= n; i++) { const d = i * len / n; post(B, F, o.rail, x0 + ux * d, z0 + uz * d, y, 1.0, 0.025, true); }
    bar(B, F, o.rail, x0, T + 0.05, z0, x1, T + 0.05, z1, 0.05, 0.05, true); bar(B, F, o.rail, x0, y + 0.5, z0, x1, y + 0.5, z1, 0.03, 0.03, true);
    bar(B, F, o.trim, x0, y + 0.06, z0, x1, y + 0.06, z1, 0.01, 0.12);
  }
  const [mx, mz] = at(F, (x0 + x1) / 2, (z0 + z1) / 2);
  B.solid(mx, mz, len + 0.1, 0.2, F.r + Math.atan2(-(z1 - z0), x1 - x0), y + 1.05, y - 0.25);
}

// one flight, rising along the frame's +z from z = 0, its width centred on x = 0. sides: [-x side, +x side], each
// 'rail' (a balustrade), 'wall' (against a wall: only collision) or 'open' (nothing: the caller encloses it)
function flight(B, F, o, n, y0, sides) {
  const r = o.rise, g = o.going, L = n * g, H = n * r, w = o.w, base = o.base ?? y0;
  const solidUnder = o.style === 'masonry' || o.style === 'grand';
  for (let i = 0; i < n; i++) {
    const zc = (i + 0.5) * g, top = y0 + (i + 1) * r;
    if (solidUnder) { const [px, pz] = at(F, 0, zc); B.box(w, top - base, g, o.mat, px, base, pz, F.r); const [nx, nz] = at(F, 0, i * g + 0.03); B.box(w, 0.05, 0.07, o.trim, nx, top - 0.05, nz, F.r); }
    else {
      const [px, pz] = at(F, 0, zc - 0.015); B.box(w, o.style === 'steel' ? 0.04 : 0.05, g + 0.03, o.style === 'steel' ? o.tread || o.mat : o.mat, px, top - (o.style === 'steel' ? 0.04 : 0.05), pz, F.r);
      if (o.style === 'timber') { const [rx, rz] = at(F, 0, i * g + 0.012); B.box(w - 0.02, r - 0.05, 0.025, o.riser || o.mat, rx, top - r, rz, F.r); }
    }
  }
  if (!solidUnder) { // stringers along both sides, a little below the line of the treads, and a plastered soffit if asked
    const sd = o.style === 'steel' ? 0.26 : 0.3, sw = o.style === 'steel' ? 0.03 : 0.07;
    for (const s of [-1, 1]) bar(B, F, o.style === 'steel' ? o.rail : o.mat, s * (w / 2 + sw / 2), y0 + r - 0.12, 0, s * (w / 2 + sw / 2), y0 + H - 0.12 + r * 0.3, L, sw, sd);
    if (o.soffit) bar(B, F, o.soffit, 0, y0 + r - 0.3, 0.1, 0, y0 + H - 0.3, L, w, 0.04);
  }
  // the walking surface: a slope through the treads, from the first nosing to the top
  const [cx, cz] = at(F, 0, L / 2); B.ramp(cx, cz, w + 0.04, L, F.r, y0 + r * 0.5, y0 + H, solidUnder ? (o.depth ?? 1e4) : 0.5, { y0, y1: y0 + H, n, u0: 0, go: g }); // depth: how far a masonry flight is solid below its treads (stacked stair cores: about 0.6)
  sides.forEach((kind, k) => {
    const s = k ? 1 : -1, x = s * (w / 2 + (solidUnder ? 0.14 : 0.04)), xs = s * (w / 2 + 0.1); // the collision's inner face at the stair's edge, not inside it
    if (kind === 'open') return;
    if (kind === 'rail') { // the balustrade follows the line of the nosings, 0.95 m above it
      const T = (z) => y0 + r + z * r / g + 0.95;
      if (o.style === 'masonry') { // a solid parapet wall with a coping
        const th = Math.atan2(H, L), hv = 1.3; bar(B, F, o.mat, x, T(0) - hv / 2, 0, x, T(L) - hv / 2, L, 0.28, hv * Math.cos(th)); bar(B, F, o.trim, x, T(0) + 0.04, 0, x, T(L) + 0.04, L, 0.36, 0.08);
      } else if (o.style === 'grand') {
        bar(B, F, o.trim, x, y0 + r + 0.11, 0, x, y0 + r + L * r / g + 0.11, L, 0.26, 0.2); bar(B, F, o.trim, x, T(0) - 0.03, 0, x, T(L) - 0.03, L, 0.3, 0.11);
        const nb = Math.max(1, Math.floor(L / 0.28)); for (let i = 0; i < nb; i++) { const z = (i + 0.5) * L / nb, [px, pz] = at(F, x, z); baluster(B, o.trim, px, y0 + r + z * r / g + 0.2, pz, 0.67, 0.045); }
      } else if (o.style === 'timber') {
        bar(B, F, o.rail, x, T(0) - 0.03, 0, x, T(L) - 0.03, L, 0.08, 0.07);
        for (let i = 0; i < n; i++) for (const f of [0.25, 0.75]) { const z = (i + f) * g, top = y0 + (i + 1) * r, [px, pz] = at(F, x, z); B.cyl(0.017, 0.017, T(z) - top - 0.06, o.rail, px, top, pz, 6); }
      } else {
        const np = Math.max(1, Math.ceil(L / 1.2)); for (let i = 0; i <= np; i++) { const z = Math.min(L - 0.05, i * L / np + 0.05), top = y0 + Math.min(n, Math.floor(z / g) + 1) * r; post(B, F, o.rail, x, z, top, T(z) - top + 0.05, 0.025, true); }
        bar(B, F, o.rail, x, T(0) + 0.05, 0, x, T(L) + 0.05, L, 0.05, 0.05, true); bar(B, F, o.rail, x, T(0) - 0.45, 0, x, T(L) - 0.45, L, 0.03, 0.03, true);
      }
      newel(B, F, o, x, 0.02, y0, 1.0 + r); newel(B, F, o, x, L - 0.02, y0 + H, 1.0);
    }
    // collision along the side, in pieces that follow the slope (so there is headroom under an open stair)
    const m = Math.max(1, Math.ceil(L / 1.0));
    for (let k2 = 0; k2 < m; k2++) { const za = k2 * L / m, zb = (k2 + 1) * L / m, [px, pz] = at(F, xs, (za + zb) / 2);
      B.solid(px, pz, 0.2, zb - za, F.r, y0 + zb * H / L + 1.05, solidUnder ? base - 0.3 : y0 + za * H / L - 0.3); }
  });
  return { L, H };
}

// a landing: a slab (solid down to the base for masonry) with a floor on top, w across x and d along z, centred
function landing(B, F, o, cx, cz, w, d, y) {
  const [px, pz] = at(F, cx, cz), solidUnder = o.style === 'masonry' || o.style === 'grand', base = o.base ?? 0;
  if (solidUnder) B.box(w, y - base, d, o.mat, px, base, pz, F.r);
  else { B.box(w, 0.2, d, o.style === 'steel' ? o.tread || o.mat : o.mat, px, y - 0.2, pz, F.r); if (o.soffit) B.box(w, 0.03, d, o.soffit, px, y - 0.3, pz, F.r); }
  B.floor(px, pz, w, d, F.r, y, solidUnder ? 1e4 : 0.35);
}

// the options every plan shares: rise and going worked out from the height, the materials by style
function prep(B, o) {
  const H = o.y1 - o.y0, n = Math.max(2, Math.round(H / (o.riseT || RISE)));
  const M = B.M, d = { masonry: [M.sand, M.sandFine, M.sandFine], grand: [M.marble, M.marbleWhite, M.marbleWhite], timber: [M.darkWood, M.darkWood, M.wood], steel: [M.steel, M.steel, M.paint] }[o.style || 'timber'];
  return { style: 'timber', mat: d[0], rail: d[1], trim: d[2], going: o.going || GOING, ...o, n, rise: H / n };
}

// The plans. Every plan takes { x, z (the foot of the stair, centre of its first step, in the building's frame),
// ry (the direction it rises toward: the frame's +z), y0, y1, w (flight width), style, materials ... } and
// returns where it arrives and the opening it needs in the floor above (a rectangle in the building's frame:
// cx, cz, w, d, ry), so the caller can cut the stairwell and place doors.
export function staircase(B, opts) {
  const o = prep(B, opts), F0 = frame(o.x, o.z, o.ry || 0), plan = o.plan || 'straight';
  const box = (cx, cz, w, d) => { const [px, pz] = at(F0, cx, cz); return { cx: px, cz: pz, w, d, ry: F0.r }; };
  if (plan === 'straight') {
    const { L } = flight(B, F0, o, o.n, o.y0, o.sides || ['rail', 'rail']);
    if (o.topLanding) { landing(B, F0, o, 0, L + o.topLanding / 2, o.w, o.topLanding, o.y1); for (const [i, s] of [[0, -1], [1, 1]]) if ((o.sides || ['rail', 'rail'])[i] === 'rail') levelRail(B, F0, o, s * (o.w / 2 + 0.04), L, s * (o.w / 2 + 0.04), L + o.topLanding, o.y1, { ends: false }); }
    return { L, top: at(F0, 0, L + (o.topLanding || 0)), well: box(0, L / 2, o.w + 0.3, L + 0.1), n: o.n, rise: o.rise };
  }
  if (plan === 'dogleg') {
    const gap = o.gap ?? 0.2, w = o.w, n1 = Math.ceil(o.n / 2), n2 = o.n - n1, L1 = n1 * o.going, L2 = n2 * o.going, ym = o.y0 + n1 * o.rise, W = 2 * w + gap;
    const outer = o.outer || 'wall', well = o.well || 'rail';
    flight(B, sub(F0, (w + gap) / 2, 0), o, n1, o.y0, [well, outer]);
    landing(B, F0, o, 0, L1 + w / 2, W, w, ym);
    if (outer === 'rail') { levelRail(B, F0, o, -W / 2, L1 + w, W / 2, L1 + w, ym, { ends: false }); for (const s of [-1, 1]) levelRail(B, F0, o, s * W / 2, L1, s * W / 2, L1 + w, ym, { ends: false }); }
    else { const [px, pz] = at(F0, 0, L1 + w + 0.1); B.solid(px, pz, W, 0.2, F0.r, ym + 1.1, ym - 0.3); }
    flight(B, sub(F0, -(w + gap) / 2, L1, Math.PI), o, n2, ym, [well, outer]);
    if (gap > 0.25 && (o.style === 'masonry' || o.style === 'grand')) { const [px, pz] = at(F0, 0, L1 / 2); B.box(gap, o.y1 + 1.0 - (o.base ?? 0), L1, o.mat, px, o.base ?? 0, pz, F0.r); B.solid(px, pz, gap, L1, F0.r, o.y1 + 1.0); } // a spine wall between the flights
    // on the upper floor, a rail along the stairwell's edge over the first flight
    if (o.topRail !== false) levelRail(B, F0, o, gap / 2, L1 - L2, W / 2, L1 - L2, o.y1, { ends: true });
    return { top: at(F0, -(w + gap) / 2, L1 - L2), arriveDir: F0.r + Math.PI, well: box(0, (L1 - L2 + L1 + w) / 2, W, L2 + w + 0.05), footprint: box(0, (L1 + w) / 2, W, L1 + w), n: o.n, rise: o.rise };
  }
  if (plan === 'imperial') {
    const wc = o.w, ws = o.ws || Math.max(1.1, wc * 0.6), gap = o.gap ?? 0.25, n1 = Math.ceil(o.n / 2), n2 = o.n - n1, L1 = n1 * o.going, L2 = n2 * o.going, ym = o.y0 + n1 * o.rise;
    const W = wc + 2 * (gap + ws), ld = o.halfLanding || Math.max(ws, 1.8), gd = o.gallery ?? 2.2, outer = o.outer || 'wall';
    flight(B, F0, { ...o, w: wc }, n1, o.y0, ['rail', 'rail']);
    landing(B, F0, o, 0, L1 + ld / 2, W, ld, ym);
    if (o.back === 'rail') levelRail(B, F0, o, -W / 2, L1 + ld, W / 2, L1 + ld, ym, { ends: false }); else { const [px, pz] = at(F0, 0, L1 + ld + 0.1); B.solid(px, pz, W, 0.2, F0.r, ym + 1.1, ym - 0.3); }
    for (const s of [-1, 1]) {
      const xs = s * (wc / 2 + gap + ws / 2);
      flight(B, sub(F0, xs, L1, Math.PI), { ...o, w: ws }, n2, ym, s > 0 ? [outer, 'rail'] : ['rail', outer]);
      if (outer === 'rail') levelRail(B, F0, o, s * W / 2, L1, s * W / 2, L1 + ld, ym, { ends: false });
    }
    // the gallery the two flights arrive at, across the front, over the way in to the central flight
    const zg = L1 - L2 - gd / 2, solidG = { ...o, style: o.style === 'masonry' || o.style === 'grand' ? 'timber' : o.style, mat: o.galleryMat || o.mat, soffit: o.soffit };
    landing(B, F0, solidG, 0, zg, W, gd, o.y1); levelRail(B, F0, o, -(wc / 2 + gap), L1 - L2, wc / 2 + gap, L1 - L2, o.y1, { ends: true });
    return { top: at(F0, 0, zg), gallery: box(0, zg, W, gd), well: box(0, (L1 - L2 + L1 + ld) / 2, W, L2 + ld + 0.05), footprint: box(0, (L1 - L2 - gd + L1 + ld) / 2, W, L2 + gd + ld), n: o.n, rise: o.rise };
  }
  // spiral: round a newel post at (x, z); a0: the angle (in the building's frame, atan2(z, x)) of the first tread;
  // dir +1 or -1 (which way round it climbs). It stands in a cage with a way in at the bottom and out at the top.
  const R = o.r || 1.2, stepA = o.stepAngle || Math.PI / 9, dir = o.dir || 1, a0 = o.a0 || 0, S = o.n * stepA, H = o.y1 - o.y0, r = o.rise;
  B.cyl(0.11, 0.11, H + 1.1, o.style === 'steel' ? o.rail : o.trim, o.x, o.y0, o.z, 12);
  for (let i = 0; i < o.n; i++) {
    const a1 = a0 + dir * i * stepA, a2 = a1 + dir * stepA * 1.06, lo = Math.min(a1, a2), hi = Math.max(a1, a2), top = o.y0 + (i + 1) * r;
    const g = new THREE.CylinderGeometry(R, R, 0.06, 6, 1, false, Math.PI / 2 - hi, hi - lo); B.add(g, o.style === 'steel' ? o.tread || o.mat : o.mat, o.x, top - 0.03, o.z);
    const am = (a1 + a2) / 2, bx = o.x + Math.cos(am) * (R - 0.06), bz = o.z + Math.sin(am) * (R - 0.06);
    if (o.outer !== 'wall') B.cyl(0.016, 0.016, 0.92, o.rail, bx, top, bz, 6);
  }
  if (o.outer !== 'wall') { // the handrail: a helix
    const pts = []; for (let k = 0; k <= o.n * 4; k++) { const t = k / (o.n * 4), a = a0 + dir * t * S; pts.push(new THREE.Vector3(o.x + Math.cos(a) * (R - 0.06), o.y0 + r + t * (H - r) + 0.95, o.z + Math.sin(a) * (R - 0.06))); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), o.n * 4, 0.028, 6), o.rail);
  }
  B.helix(o.x, o.z, 0.15, R, a0, dir, S, o.y0 + r * 0.5, o.y1, 0.4);
  // the cage: you go in at the bottom (at a0) and out at the top (at a0 + S); a radial wall at the start stops you
  // walking round the wrong way under the last turn
  const segs = 18, inA = a0, outA = a0 + dir * S, near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < Math.max(Math.PI / segs * 1.6, 0.85 / R); // a way in and out about 1.7 m wide
  for (let k = 0; k < segs; k++) {
    const a = k / segs * Math.PI * 2 + Math.PI / segs, cx = o.x + Math.cos(a) * (R + 0.12), cz = o.z + Math.sin(a) * (R + 0.12), wl = 2 * Math.PI * (R + 0.12) / segs + 0.05, ang = -a + Math.PI / 2;
    const isIn = near(a, inA + dir * 0.3), isOut = near(a, outA - dir * 0.3);
    if (isIn && isOut) B.solid(cx, cz, wl, 0.2, ang, o.y1 - 0.1, o.y0 + 2.2);
    else if (isIn) B.solid(cx, cz, wl, 0.2, ang, o.y1 + 1.2, o.y0 + 2.2);
    else if (isOut) B.solid(cx, cz, wl, 0.2, ang, o.y1 - 0.1, o.y0 - 0.3);
    else B.solid(cx, cz, wl, 0.2, ang, o.y1 + 1.2, o.y0 - 0.3);
  }
  { const am = a0 - dir * 0.35, cx = o.x + Math.cos(am) * R / 2, cz = o.z + Math.sin(am) * R / 2; B.solid(cx, cz, R, 0.12, -am, o.y0 + Math.max(0.3, Math.min(2.0, (2 * Math.PI - 1.0) / S * H - 0.1)), o.y0 - 0.3); } // low enough to pass over on the next turn
  B.solid(o.x, o.z, 0.3, 0.3, 0, o.y1 + 1.2);
  return { top: [o.x + Math.cos(outA) * R * 0.6, o.z + Math.sin(outA) * R * 0.6], well: { cx: o.x, cz: o.z, w: 2 * R + 0.3, d: 2 * R + 0.3, ry: 0 }, n: o.n, rise: o.rise };
}

// A floor slab with openings (stairwells): drawn as one slab with holes, walkable everywhere but the holes.
// holes: [{ cx, cz, w, d }] in the slab's own frame (relative to its centre, unrotated).
export function deck(B, w, d, t, mat, px, yTop, pz, ry = 0, holes = []) {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)]);
  for (const h of holes) shape.holes.push(new THREE.Path([new THREE.Vector2(h.cx - h.w / 2, -(h.cz - h.d / 2)), new THREE.Vector2(h.cx - h.w / 2, -(h.cz + h.d / 2)), new THREE.Vector2(h.cx + h.w / 2, -(h.cz + h.d / 2)), new THREE.Vector2(h.cx + h.w / 2, -(h.cz - h.d / 2))]));
  B.add(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), mat, px, yTop - t, pz, ry, -Math.PI / 2);
  // the walkable part: the slab cut into rectangles round the holes
  const xs = [...new Set([-w / 2, w / 2, ...holes.flatMap((h) => [h.cx - h.w / 2, h.cx + h.w / 2])])].sort((a, b) => a - b);
  const zs = [...new Set([-d / 2, d / 2, ...holes.flatMap((h) => [h.cz - h.d / 2, h.cz + h.d / 2])])].sort((a, b) => a - b);
  const F = frame(px, pz, ry);
  for (let i = 0; i < xs.length - 1; i++) {
    let start = null;
    for (let j = 0; j <= zs.length - 1; j++) {
      const ok = j < zs.length - 1 && (() => { const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; return mx > -w / 2 && mx < w / 2 && mz > -d / 2 && mz < d / 2 && !holes.some((h) => Math.abs(mx - h.cx) < h.w / 2 && Math.abs(mz - h.cz) < h.d / 2); })();
      if (ok && start === null) start = j;
      if (!ok && start !== null) { const [fx, fz] = at(F, (xs[i] + xs[i + 1]) / 2, (zs[start] + zs[j]) / 2); B.floor(fx, fz, xs[i + 1] - xs[i], zs[j] - zs[start], ry, yTop, t); start = null; }
    }
  }
}
