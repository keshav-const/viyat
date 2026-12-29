// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The players' bodies as one continuous surface. Instead of tubes pushed into a torso (which leave a crease at every
// shoulder, hip, elbow and knee), the body is a field: a torso lofted from measured sections, a neck, and on each
// side a deltoid, an upper arm with biceps and triceps, a forearm that tapers to the wrist, a glute, a thigh with
// quadriceps, hamstrings and adductors, a kneecap and a calf with its two heads. The shapes are merged with a
// smooth minimum, so armpits, the crotch, the shoulder line and the backs of the knees flow into each other like
// flesh, and the surface is meshed once (a surface net on a 1.9 cm grid, 3.2 cm for figures far from the camera, every vertex projected back onto the
// field). It is made with the arms out and the legs a little apart (so nothing is glued together) and bound to the
// skeleton in that pose.
//
// Every vertex gets its bone weights from the shapes nearest it, blended softly (so there is no line where one bone
// stops and the next starts), and along each limb from how far down it is: the elbow and knee fade over 14 cm
// through their half-angle bones, the shoulder and hip share with the chest and pelvis, the wrist and ankle hand
// over to the hand and foot. The kit is not cut into the mesh: each vertex records where it is on the arm, on the
// leg and on the trunk, and the paint (skin, shirt, shorts or trousers, socks) is chosen per pixel from those, so
// hems and cuffs are clean lines; the cloth is pushed out a few millimetres over the skin.
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const APOSE = { arm: 0.66, leg: 0.1 }; // the bind pose: shoulders out (about z) and hips apart, in radians

// ---------- distance shapes ----------
const v3 = (x, y, z) => [x, y, z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], len = (a) => Math.sqrt(dot(a, a));
// a cone with round ends (radius ra at a, rb at b)
export function roundCone(a, b, ra, rb) {
  const ba = sub(b, a), l2 = dot(ba, ba), rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (p) => {
    const pa = sub(p, a), y = dot(pa, ba), z = y - l2, xv = add(pa, ba, -y / l2), x2 = dot(xv, xv) * l2 * l2, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - ra;
  };
}
// an ellipsoid at c with axes (unit vectors) A, U, F and radii ra, ru, rf
export function ellipsoid(c, A, U, F, ra, ru, rf) {
  return (p) => {
    const d = sub(p, c), x = dot(d, A) / ra, y = dot(d, U) / ru, z = dot(d, F) / rf;
    const k0 = Math.sqrt(x * x + y * y + z * z), k1 = Math.sqrt(x * x / (ra * ra) + y * y / (ru * ru) + z * z / (rf * rf));
    return k1 < 1e-9 ? -Math.min(ra, ru, rf) : k0 * (k0 - 1) / k1;
  };
}
// a loft up y through sections [y, half-width, front, back, z of the centre], smoothly interpolated
export function loft(S) {
  const n = S.length, y0 = S[0][0], y1 = S[n - 1][0];
  const at = (y) => { // Catmull-Rom through the sections
    let i = 0; while (i < n - 2 && S[i + 1][0] < y) i++;
    const t = clamp((y - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1), P0 = S[Math.max(0, i - 1)], P1 = S[i], P2 = S[i + 1], P3 = S[Math.min(n - 1, i + 2)], o = [];
    for (let k = 1; k < 5; k++) o.push(0.5 * (2 * P1[k] + (-P0[k] + P2[k]) * t + (2 * P0[k] - 5 * P1[k] + 4 * P2[k] - P3[k]) * t * t + (-P0[k] + 3 * P1[k] - 3 * P2[k] + P3[k]) * t * t * t));
    return o;
  };
  return (p) => {
    const yc = clamp(p[1], y0, y1), [rx, rf, rb, zc] = at(yc), z = p[2] - zc, rz = z > 0 ? rf : rb;
    const X = p[0] / rx, Z = z / rz, k0 = Math.sqrt(X * X + Z * Z), k1 = Math.sqrt(X * X / (rx * rx) + Z * Z / (rz * rz)), d2 = k1 < 1e-9 ? -Math.min(rx, rz) : k0 * (k0 - 1) / k1;
    const dy = Math.max(y0 - p[1], p[1] - y1);
    return dy > 0 ? (d2 > 0 ? Math.sqrt(d2 * d2 + dy * dy) : dy) : d2;
  };
}
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// ---------- the body ----------
// joints in the bind pose (they must match people.js's skeleton): ys is the layout's world table
function build(W) {
  const prims = [], P = (f, k, box, part, extra = {}) => prims.push({ f, k, box, part, ...extra });
  const bx = (c, r) => [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r];
  const bseg = (a, b, r) => [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r];
  // the trunk: pelvis, waist, ribs, chest, the trapezius rising to the neck
  const T = [[0.815, 0.085, 0.06, 0.07, -0.004], [0.85, 0.128, 0.08, 0.095, -0.006], [0.9, 0.14, 0.088, 0.102, -0.006], [0.95, 0.139, 0.088, 0.098, -0.005],
    [1.0, 0.134, 0.089, 0.092, -0.004], [1.05, 0.13, 0.09, 0.088, -0.003], [1.11, 0.134, 0.094, 0.088, -0.002], [1.18, 0.142, 0.101, 0.092, 0], [1.25, 0.155, 0.111, 0.097, 0.003],
    [1.31, 0.162, 0.115, 0.1, 0.004], [1.365, 0.164, 0.106, 0.1, 0.001], [1.41, 0.158, 0.09, 0.093, -0.004], [1.45, 0.14, 0.076, 0.084, -0.009], [1.48, 0.106, 0.064, 0.071, -0.012], [1.505, 0.075, 0.057, 0.063, -0.013], [1.525, 0.056, 0.046, 0.052, -0.014]];
  P(loft(T), 0, [-0.2, 0.78, -0.16, 0.2, 1.55, 0.15], 'trunk');
  // the crotch, filled so the inner thighs don't pinch into a crease
  P(ellipsoid(v3(0, 0.83, -0.016), [0, 1, 0], [1, 0, 0], [0, 0, 1], 0.052, 0.064, 0.066), 0.035, bx(v3(0, 0.83, -0.016), 0.12), 'trunk'); // front to back: the trousers' seam bridges the legs
  // the neck, from the trapezius into the skull
  const n0 = v3(0, 1.465, -0.016), n1 = v3(0, 1.648, 0.006);
  P(roundCone(n0, n1, 0.059, 0.047), 0.03, bseg(n0, n1, 0.08), 'neck');
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    // the arm, out from the shoulder at the bind angle
    const sh = W['sh' + S], A = [s * Math.sin(APOSE.arm), -Math.cos(APOSE.arm), 0], U = [s * Math.cos(APOSE.arm), Math.sin(APOSE.arm), 0], F = [0, 0, 1], B = [0, 0, -1];
    const at = (t, u = 0, f = 0) => add(add(add(sh, A, t), U, u), F, f), arm = { side: S, sh, A };
    P(ellipsoid(at(0.045, 0, 0), A, U, F, 0.072, 0.041, 0.05), 0.03, bx(at(0.045), 0.11), 'arm', arm); // the deltoid
    P(roundCone(at(0.04), at(0.29), 0.043, 0.034), 0.02, bseg(at(0.04), at(0.29), 0.07), 'arm', arm);
    P(ellipsoid(at(0.155, 0, 0.013), A, U, F, 0.085, 0.035, 0.036), 0.02, bx(at(0.155), 0.11), 'arm', arm); // biceps
    P(ellipsoid(at(0.13, 0.003, -0.012), A, U, F, 0.1, 0.037, 0.036), 0.02, bx(at(0.13), 0.12), 'arm', arm); // triceps
    P(ellipsoid(at(0.29, 0, -0.02), A, U, F, 0.022, 0.018, 0.016), 0.015, bx(at(0.29), 0.05), 'arm', arm); // the point of the elbow
    P(roundCone(at(0.29), at(0.53), 0.034, 0.019), 0.02, bseg(at(0.29), at(0.53), 0.06), 'arm', arm); // forearm
    P(ellipsoid(at(0.365, 0, 0.006), A, U, F, 0.09, 0.035, 0.039), 0.02, bx(at(0.365), 0.11), 'arm', arm); // its muscles near the elbow
    P(ellipsoid(at(0.538), A, U, F, 0.024, 0.0165, 0.021), 0.012, bx(at(0.538), 0.04), 'arm', arm); // the wrist
    // the leg
    const th = W['th' + S], L = [s * Math.sin(APOSE.leg), -Math.cos(APOSE.leg), 0], LU = [s * Math.cos(APOSE.leg), Math.sin(APOSE.leg), 0];
    const lt = (t, u = 0, f = 0) => add(add(add(th, L, t), LU, u), F, f), leg = { side: S, th, A: L };
    P(ellipsoid(add(th, [s * -0.022, -0.02, -0.062]), [0, 1, 0], [1, 0, 0], F, 0.07, 0.062, 0.042), 0.045, bx(th, 0.18), 'glute', leg);
    // under the seat: the trousers bridge the fold where the glute meets the back of the thigh, so no dark crease
    P(ellipsoid(add(th, [s * -0.018, -0.078, -0.04]), [0, 1, 0], [1, 0, 0], F, 0.058, 0.04, 0.038), 0.04, bx(add(th, [0, -0.07, -0.04]), 0.12), 'glute', leg);
    P(roundCone(lt(0), lt(0.44), 0.074, 0.043), 0.035, bseg(lt(0), lt(0.44), 0.1), 'leg', leg);
    P(ellipsoid(lt(0.215, 0.006, 0.02), L, LU, F, 0.215, 0.055, 0.052), 0.045, bx(lt(0.2), 0.22), 'leg', leg); // quadriceps
    P(ellipsoid(lt(0.21, 0, -0.019), L, LU, F, 0.21, 0.054, 0.05), 0.035, bx(lt(0.21), 0.22), 'leg', leg); // hamstrings
    P(ellipsoid(lt(0.1, -0.028, 0), L, LU, F, 0.12, 0.05, 0.055), 0.025, bx(lt(0.1), 0.15), 'leg', leg); // adductors
    P(ellipsoid(lt(0.448, 0, 0.016), L, LU, F, 0.03, 0.026, 0.02), 0.03, bx(lt(0.448), 0.06), 'leg', leg); // kneecap
    P(roundCone(lt(0.44), lt(0.855), 0.042, 0.025), 0.025, bseg(lt(0.44), lt(0.855), 0.07), 'leg', leg);
    P(ellipsoid(lt(0.585, 0.004, -0.019), L, LU, F, 0.13, 0.038, 0.033), 0.032, bx(lt(0.57), 0.13), 'leg', leg); // calf, the outer head
    P(ellipsoid(lt(0.61, -0.01, -0.016), L, LU, F, 0.12, 0.036, 0.031), 0.032, bx(lt(0.6), 0.12), 'leg', leg); // and the inner, lower
    P(ellipsoid(lt(0.835), L, LU, F, 0.035, 0.03, 0.028), 0.015, bx(lt(0.835), 0.05), 'leg', leg); // the ankle
  }
  return prims;
}
// the field at p: the smooth union, and optionally every shape's own distance
export function field(prims, p, ds) {
  let d = 1e9;
  for (let i = 0; i < prims.length; i++) {
    const q = prims[i], b = q.box;
    if (!ds && (p[0] < b[0] || p[1] < b[1] || p[2] < b[2] || p[0] > b[3] || p[1] > b[4] || p[2] > b[5])) continue;
    const di = q.f(p); if (ds) ds[i] = di; d = q.k ? smin(d, di, q.k) : Math.min(d, di);
  }
  return Math.min(d, 0.5);
}

// ---------- meshing: a surface net ----------
// (the field is sampled first on a grid four times coarser; only near the surface is it worked out finely)
export function mesh(prims, h, bounds = [-0.62, 0.03, -0.19, 0.62, 1.67, 0.19]) {
  const [X0, Y0, Z0, X1, Y1, Z1] = bounds;
  const nx = Math.ceil((X1 - X0) / h) + 1, ny = Math.ceil((Y1 - Y0) / h) + 1, nz = Math.ceil((Z1 - Z0) / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i, p = [0, 0, 0];
  const S = 4, cx = Math.ceil((nx - 1) / S) + 1, cy = Math.ceil((ny - 1) / S) + 1, cz = Math.ceil((nz - 1) / S) + 1, C = new Float32Array(cx * cy * cz), band = h * S * 1.8, cds = new Float32Array(prims.length); // (coarse: every shape, no box skipping)
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) { p[0] = X0 + i * S * h; p[1] = Y0 + j * S * h; p[2] = Z0 + k * S * h; C[(k * cy + j) * cx + i] = field(prims, p, cds); }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = C[(Math.round(k / S) * cy + Math.round(j / S)) * cx + Math.round(i / S)];
    if (Math.abs(c) > band) { F[id(i, j, k)] = c; continue; }
    p[0] = X0 + i * h; p[1] = Y0 + j * h; p[2] = Z0 + k * h; F[id(i, j, k)] = field(prims, p);
  }
  const V = [], cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = F[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t); sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += (a >> 2) + (((b >> 2) - (a >> 2)) * t); n++; }
    cell[cid(i, j, k)] = V.length / 3; V.push(X0 + (i + sx / n) * h, Y0 + (j + sy / n) * h, Z0 + (k + sz / n) * h);
  }
  const I = [];
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) I.push(a, d, c2, a, c2, b); else I.push(a, b, c2, a, c2, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[id(i, j, k)] < 0;
    if (i < nx - 1 && s0 !== (F[id(i + 1, j, k)] < 0)) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], !s0);
    if (j < ny - 1 && s0 !== (F[id(i, j + 1, k)] < 0)) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], !s0);
    if (k < nz - 1 && s0 !== (F[id(i, j, k + 1)] < 0)) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], !s0);
  }
  // project every vertex onto the surface (two Newton steps along the field's gradient)
  const e = 0.0015, q = [0, 0, 0], N = new Float32Array(V.length);
  for (let v = 0; v < V.length; v += 3) for (let it = 0; it < 2; it++) {
    p[0] = V[v]; p[1] = V[v + 1]; p[2] = V[v + 2]; const f = field(prims, p);
    const g = [0, 0, 0]; for (let a = 0; a < 3; a++) { q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[a] += e; const f1 = field(prims, q); q[a] -= 2 * e; g[a] = (f1 - field(prims, q)) / (2 * e); }
    const gl = dot(g, g); if (gl < 1e-8) break; let s = f / gl; const step = Math.abs(f) / Math.sqrt(gl); if (step > h * 0.45) s *= h * 0.45 / step; // (never far off its cell)
    V[v] -= g[0] * s; V[v + 1] -= g[1] * s; V[v + 2] -= g[2] * s;
    if (it === 1) { const l = Math.sqrt(gl); N[v] = g[0] / l; N[v + 1] = g[1] / l; N[v + 2] = g[2] / l; }
  }
  return { V, I, N };
}

// ---------- weights and regions ----------
function weigh(prims, V, BI, W) {
  const n = V.length / 3, ds = new Float32Array(prims.length), wts = [], reg = new Float32Array(n * 4), p = [0, 0, 0];
  const UARM = 0.29, FARM = 0.26, THIGH = 0.44, SHIN = 0.42;
  const trunkW = (p, o) => { // up the trunk: pelvis, lower back, chest, and the top of the shoulders shrugging with the arms
    const y = p[1], a = sst(0.97, 1.12, y), b = sst(1.15, 1.31, y), c = sst(1.47, 1.56, y) * sst(0.08, 0.0, Math.abs(p[0]));
    const sh = 0.4 * sst(0.1, 0.19, Math.abs(p[0])) * sst(1.32, 1.45, y), r = 1 - sh;
    o.push([BI.hips, (1 - a) * r], [BI.spine, (a - b) * r], [BI.chest, (b - c) * r], [BI.neck, c * r], [BI[p[0] > 0 ? 'shL' : 'shR'], sh]);
  };
  const neckW = (p, o) => { const y = p[1], a = sst(1.47, 1.56, y), b = sst(1.585, 1.645, y); o.push([BI.chest, 1 - a], [BI.neck, a - b], [BI.head, b]); };
  const armW = (q, p, o) => { // down the arm: shoulder (shared with the chest), elbow (through its half-angle bone), wrist
    const S = q.side, s = dot(sub(p, q.sh), q.A), j = UARM, e1 = sst(j - 0.075, j - 0.004, s), e2 = sst(j + 0.004, j + 0.075, s), e3 = sst(j + FARM - 0.05, j + FARM - 0.004, s);
    const ch = 0.32 * (1 - sst(-0.05, 0.06, s)), r = 1 - ch;
    o.push([BI.chest, ch], [BI['sh' + S], (1 - e1) * r], [BI['eh' + S], (e1 - e2) * r], [BI['el' + S], e2 * (1 - e3) * r], [BI['ha' + S], e2 * e3 * r]);
    return s;
  };
  const legW = (q, p, o, glute) => { // down the leg: hip (shared with the pelvis), knee (half-angle bone), ankle
    const S = q.side, s = dot(sub(p, q.th), q.A), j = THIGH, e1 = sst(j - 0.075, j - 0.004, s), e2 = sst(j + 0.004, j + 0.075, s), e3 = sst(j + SHIN - 0.055, j + SHIN - 0.005, s);
    const hp = glute ? 0.55 : 0.5 * (1 - sst(-0.04, 0.13, s)), r = 1 - hp;
    o.push([BI.hips, hp], [BI['th' + S], (1 - e1) * r], [BI['kh' + S], (e1 - e2) * r], [BI['kn' + S], e2 * (1 - e3) * r], [BI['ft' + S], e2 * e3 * r]);
    return s;
  };
  for (let v = 0; v < n; v++) {
    p[0] = V[v * 3]; p[1] = V[v * 3 + 1]; p[2] = V[v * 3 + 2]; field(prims, p, ds);
    let dm = 1e9; for (let i = 0; i < prims.length; i++) dm = Math.min(dm, ds[i]);
    const acc = new Map(); let tot = 0, armness = 0, legness = 0, armS = 0, legS = 0, aw = 0, lw = 0;
    for (let i = 0; i < prims.length; i++) {
      const s = Math.exp(-(ds[i] - dm) / 0.014); if (s < 0.01) continue;
      const q = prims[i], o = [];
      if (q.part === 'trunk') trunkW(p, o); else if (q.part === 'neck') neckW(p, o);
      else if (q.part === 'arm') { const t = armW(q, p, o); armness += s; armS += t * s; aw += s; }
      else { const t = legW(q, p, o, q.part === 'glute'); if (q.part === 'leg') { legness += s; legS += t * s; lw += s; } }
      for (const [b, w] of o) if (w > 1e-4) acc.set(b, (acc.get(b) || 0) + w * s);
      tot += s;
    }
    wts.push([...acc.entries()].map(([b, w]) => [b, w / tot]));
    reg[v * 4] = aw ? armS / aw : 0; reg[v * 4 + 1] = armness / tot; reg[v * 4 + 2] = lw ? legS / lw : 0; reg[v * 4 + 3] = legness / tot;
  }
  return { wts, reg };
}

// weights for any set of shapes that each carry their own weight function wf(p, out) (pushing [bone, weight]s):
// blended softly by how near each shape is, as for the players. Returns per-vertex [skinIndex, skinWeight] arrays.
export function weighWith(prims, V, sigma = 0.014) {
  const n = V.length / 3, ds = new Float32Array(prims.length), p = [0, 0, 0], si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    p[0] = V[v * 3]; p[1] = V[v * 3 + 1]; p[2] = V[v * 3 + 2]; field(prims, p, ds);
    let dm = 1e9; for (let i = 0; i < prims.length; i++) dm = Math.min(dm, ds[i]);
    const acc = new Map(); let tot = 0;
    for (let i = 0; i < prims.length; i++) {
      const s = Math.exp(-(ds[i] - dm) / sigma); if (s < 0.01) continue;
      const o = []; prims[i].wf(p, o); for (const [b, w] of o) if (w > 1e-4) acc.set(b, (acc.get(b) || 0) + w * s); tot += s;
    }
    const w = [...acc.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4), t = w.reduce((a, e) => a + e[1], 0) || 1;
    w.forEach(([b, x], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = x / t; });
  }
  return { si, sw };
}

// ---------- the kit over the body ----------
// what is worn where, for a vertex (or, in the shader, a pixel): the same rules in both places
// the neckline: lower in front than behind; a collar (or a crew neck's band) just under it
export const HEM = 0.905, BAND = 0.017;
const neckline = (z) => 1.506 + 0.028 * sst(0.035, -0.06, z);
function cloth(kit, y, z, r) {
  // (every change of thickness is ramped over a few centimetres, so the surface stays smooth and only the paint
  // marks the edge: a stepped edge would follow the mesh's grid and zig-zag)
  const sleeve = kit.sleeves === 'long' ? 0.5 : 0.135, shorts = !!kit.shorts, cy = neckline(z), R = 0.014;
  const arm = 0.005 * sst(sleeve + R, sleeve - R, r[0]);
  let trunk = lerp(shorts ? 0.008 : 0.006, y < HEM + 0.03 ? 0.0078 : 0.0065, sst(HEM - R, HEM + R, y)) * sst(cy + R, cy - R, y);
  let leg = trunk;
  if (y < HEM + R) { const s = r[2];
    const below = shorts ? 0.009 * sst(0.235 + R, 0.235 - R, s) + 0.0045 * sst(0.505 - R, 0.505 + R, s) + 0.003 * sst(0.5, 0.53, s) * sst(0.8, 0.76, s)
      : 0.009 + 0.007 * sst(0.3, 0.62, s) + 0.007 * sst(0.74, 0.86, s); // trousers: looser below the knee, a fall over the shoe
    leg = lerp(below, trunk, sst(HEM - R, HEM + R, y)); }
  const a = sst(0.3, 0.7, r[1]), l = sst(0.3, 0.7, r[3]) * (1 - a);
  return arm * a + leg * l + trunk * (1 - a - l);
}
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- the geometry, built once per kit shape ----------
// two levels of detail: a 1.9 cm grid near the camera (about 10k triangles), 3.2 cm far off (about 3.5k)
const bases = {}, cache = new Map();
export const GRIDS = [0.019, 0.032];
export function bodyGeometry(kit, W, BI, lod = 0) {
  const key = (kit.sleeves || '') + '|' + !!kit.shorts + '|' + lod;
  if (cache.has(key)) return cache.get(key);
  if (!bases[lod]) {
    const prims = build(W), { V, I, N } = mesh(prims, GRIDS[lod]), { wts, reg } = weigh(prims, V, BI, W);
    bases[lod] = { V, I, wts, reg, N };
  }
  const { V, I, wts, reg, N } = bases[lod], n = V.length / 3, P = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), r = [0, 0, 0, 0];
  for (let v = 0; v < n; v++) {
    for (let a = 0; a < 4; a++) r[a] = reg[v * 4 + a];
    const d = cloth(kit, V[v * 3 + 1], V[v * 3 + 2], r);
    for (let a = 0; a < 3; a++) P[v * 3 + a] = V[v * 3 + a] + N[v * 3 + a] * d;
    const w = wts[v].slice().sort((x, y) => y[1] - x[1]).slice(0, 4), s = w.reduce((t, e) => t + e[1], 0) || 1;
    w.forEach(([b, x], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = x / s; });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aReg', new THREE.BufferAttribute(reg, 4));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); // (the field's own normals: the cloth is an offset of the skin)
  g.setIndex(I); g.computeBoundingSphere();
  cache.set(key, g); return g;
}

// ---------- the paint: skin and kit chosen per pixel ----------
const mats = new Map();
export function bodyMaterial(kit) {
  const key = [kit.skin, kit.shirt, kit.pants, kit.socks ?? kit.pants, kit.trim, kit.collar, kit.sleeves, !!kit.shorts].join('|');
  if (mats.has(key)) return mats.get(key);
  const m = makeMat(kit); mats.set(key, m); return m;
}
function makeMat(kit) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const U = { uSkin: { value: new THREE.Color(kit.skin) }, uShirt: { value: new THREE.Color(kit.shirt) }, uPants: { value: new THREE.Color(kit.pants) },
    uSocks: { value: new THREE.Color(kit.socks ?? kit.pants) }, uTrim: { value: new THREE.Color(kit.collar ? new THREE.Color(kit.shirt).multiplyScalar(0.9) : kit.trim) },
    uKit: { value: new THREE.Vector4(kit.sleeves === 'long' ? 0.5 : 0.135, kit.shorts ? 1 : 0, HEM, BAND) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aReg; varying vec4 vReg; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvReg = aReg; vRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uSkin, uShirt, uPants, uSocks, uTrim; uniform vec4 uKit; varying vec4 vReg; varying vec3 vRest;
float hemLine(float d) { return 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.006, abs(d))); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
vec3 kc = uShirt; float cloth = 1.0, edge = 1.0;
float y = vRest.y, collar = 1.506 + 0.028 * smoothstep(0.035, -0.06, vRest.z);
if (vReg.y >= 0.5) { if (vReg.x >= uKit.x) { kc = uSkin; cloth = 0.0; } edge = hemLine(vReg.x - uKit.x); }
else if (y > collar) { kc = uSkin; cloth = 0.0; }
else if (y > collar - uKit.w) { kc = uTrim; edge = hemLine(y - collar + uKit.w) * hemLine(y - collar); }
else if (y > uKit.z) { edge = hemLine(y - uKit.z); }
else { kc = uPants; edge = hemLine(y - uKit.z);
  if (uKit.y > 0.5 && vReg.w >= 0.5) {
    if (vReg.z > 0.505) { kc = uSocks; edge *= hemLine(vReg.z - 0.505); } else if (vReg.z > 0.235) { kc = uSkin; cloth = 0.0; }
    edge *= hemLine(vReg.z - 0.235); } }
vec4 diffuseColor = vec4( kc * edge, opacity );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.6, 0.86, cloth);');
  };
  m.customProgramCacheKey = () => 'viyat-body';
  m.clone = () => makeMat(kit); // (a copy keeps the shader: the penalty taker fades in his own)
  return m;
}
