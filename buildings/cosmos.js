// The buildings of Cosmos: the Observatory (enterable), the Array of radio dishes and the Great Telescope.
// An icy, airless, ringed world: insulated white and aluminium structures, stark lights, red light indoors at night.
import * as THREE from 'three';
import { subscribe, wrap, lead } from '../content.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OBS, SCOPE, K_SY } from '../fields.js';
import { label, MAT, TEX } from '../parts.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const D2R = Math.PI / 180;
const M4 = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s));

// ---------- a frame: parts placed through a matrix (for tilted and rotated assemblies) ----------
function frame(B, m = new THREE.Matrix4()) {
  const F = {
    m,
    sub(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { return frame(B, m.clone().multiply(M4(x, y, z, ry, rx, rz))); },
    geo(g, mat, l) { B.addM(g, mat, l ? m.clone().multiply(l) : m.clone()); return F; },
    // a box centred on x, y, z
    box(w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0) { return F.geo(new THREE.BoxGeometry(w, h, d), mat, M4(x, y, z, ry, rx, rz)); },
    // a cylinder centred on x, y, z (axis y, turned by rx, rz, ry)
    cyl(rt, rb, h, mat, x, y, z, seg = 16, open = false, rx = 0, rz = 0, ry = 0) { return F.geo(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat, M4(x, y, z, ry, rx, rz)); },
    // a round bar from a to b
    tube(a, b, r, mat, seg = 6, open = true) {
      const d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return F;
      const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
      return F.geo(new THREE.CylinderGeometry(r, r, L, seg, 1, open), mat, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, 1, 1)));
    },
    // a square bar from a to b, kept upright (w across, h up): rails, struts, decks
    bar(a, b, w, mat, h = w) {
      const d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return F;
      const up = Math.abs(d.y / L) > 0.98 ? V(1, 0, 0) : UP;
      const r = new THREE.Matrix4().lookAt(b, a, up), c = a.clone().add(b).multiplyScalar(0.5);
      r.setPosition(c);
      return F.geo(new THREE.BoxGeometry(w, h, L), mat, r);
    },
    // a hanging cable from a to b, sagging by 'sag' at the middle
    cable(a, b, sag, r, mat, n = 14, seg = 5) {
      let p0 = a.clone();
      for (let i = 1; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); F.tube(p0, p, r, mat, seg); p0 = p; }
      return F;
    },
    lathe(prof, mat, x, y, z, seg = 32) {
      return F.geo(new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(Math.max(r, 1e-4), yy)), seg), mat, M4(x, y, z));
    },
  };
  return F;
}

// ---------- geometry ----------
// a patch of a sphere of radius r, parametrised by x (across, from x0 to x1) and theta (0 at the +z horizon, over the
// zenith to pi at -z): the right shape for a dome with a straight-sided shutter slit along x = 0
function spherePatch(r, x0, x1, t0, t1, nx, nt, inward = false) {
  const p0 = Math.asin(THREE.MathUtils.clamp(x0 / r, -1, 1)), p1 = Math.asin(THREE.MathUtils.clamp(x1 / r, -1, 1));
  const pos = [], nor = [], idx = [];
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= nx; i++) {
    const x = r * Math.sin(p0 + (p1 - p0) * i / nx), rho = Math.sqrt(Math.max(0, r * r - x * x)), t = t0 + (t1 - t0) * j / nt;
    const v = V(x, rho * Math.sin(t), rho * Math.cos(t)); pos.push(v.x, v.y, v.z); v.normalize(); if (inward) v.negate(); nor.push(v.x, v.y, v.z);
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    if (inward) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
// a paraboloid reflector of radius R and focal length f (axis +y), with panel UVs: u around, v along the radius
function dishGeo(R, f, rings, seg, r0 = 0, uRep = 1, vRep = 1) {
  const prof = []; for (let k = 0; k <= rings; k++) { const r = r0 + (R - r0) * k / rings; prof.push(new THREE.Vector2(Math.max(r, 1e-4), r * r / (4 * f))); }
  const g = new THREE.LatheGeometry(prof, seg); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
  return g;
}

// ---------- textures and materials of this world ----------
function canvas(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const rnd = (() => { let s = 777; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
let MATS = null;
function materials() {
  if (MATS) return MATS;
  const S = (o, worldUV, glow) => { const m = new THREE.MeshStandardMaterial(o); if (worldUV) m.userData.worldUV = worldUV; if (glow) m.userData.glow = glow; return m; };
  // reflector panels: light aluminium plates with seams and rows of perforations
  const panelTex = canvas(128, 128, (x, w, h) => {
    x.fillStyle = '#d4d8dd'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,0.07)'; for (let j = 6; j < h; j += 6) for (let i = 6; i < w; i += 6) x.fillRect(i, j, 1.5, 1.5);
    x.strokeStyle = '#7d838a'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, w - 3, h - 3);
  });
  const bigTex = canvas(256, 256, (x, w, h) => { // four panels per tile, each a slightly different tone
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = 190 + Math.floor(rnd() * 30); x.fillStyle = `rgb(${k},${k + 4},${k + 9})`; x.fillRect(i * w / 2, j * h / 2, w / 2, h / 2);
      x.fillStyle = 'rgba(0,0,0,0.08)'; for (let yy = 4; yy < h / 2; yy += 5) for (let xx = 4; xx < w / 2; xx += 5) x.fillRect(i * w / 2 + xx, j * h / 2 + yy, 1.4, 1.4); }
    x.strokeStyle = '#646b73'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4); x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.lineWidth = 2; x.stroke();
  });
  const screenTex = canvas(512, 320, (x, w, h) => {
    x.fillStyle = '#06070a'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,120,60,0.16)'; x.lineWidth = 1; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let j = 0; j < h; j += 32) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
    x.strokeStyle = 'rgba(255,140,70,0.7)'; x.lineWidth = 3; x.strokeRect(10, 10, w - 20, h - 20);
  });
  // the screen in the control room: the latest spaceflight news, read live (content.js) and turned every forty seconds
  { const x = screenTex.image.getContext('2d'), w = 512, h = 320, keep = x.getImageData(0, 0, w, h);
    subscribe('news', (f) => {
      x.putImageData(keep, 0, 0); const it = f.items.length ? f.items[f.i % f.items.length] : null;
      x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.fillStyle = '#ff9a50'; x.font = '600 14px "JetBrains Mono", monospace'; x.fillText('SPACEFLIGHT · WIRE', 26, 40);
      x.textAlign = 'right'; x.fillText(it && it.date ? new Date(it.date).toISOString().slice(0, 10) : 'STANDBY', w - 26, 40);
      x.textAlign = 'left'; x.fillStyle = '#ffd2a8'; x.font = '600 22px "JetBrains Mono", monospace';
      const n = wrap(x, it ? it.title : 'Waiting for the wire', 26, 78, w - 52, 27, 3);
      x.fillStyle = '#e8a878'; x.font = '15px "JetBrains Mono", monospace';
      wrap(x, it ? lead(it.text, 260) : '', 26, 88 + n * 27, w - 52, 20, 8 - n);
      x.fillStyle = 'rgba(255,154,80,0.7)'; x.font = '12px "JetBrains Mono", monospace';
      x.fillText(`${it ? it.src : ''}  ·  K.L. OBSERVATORY CONSOLE`, 26, h - 24);
      screenTex.needsUpdate = true;
    }); }
  const ledTex = canvas(128, 256, (x, w, h) => { // a rack front: dark panels with a few status lights
    x.fillStyle = '#16181b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2c3036'; x.lineWidth = 2; for (let j = 0; j < h; j += 32) x.strokeRect(4, j + 2, w - 8, 28);
    for (let j = 0; j < h; j += 32) for (let i = 0; i < 5; i++) if (rnd() < 0.6) { x.fillStyle = rnd() < 0.75 ? '#ff3a22' : '#ffae3a'; x.fillRect(12 + i * 9, j + 12, 4, 4); }
  });
  const M = {
    clad: S({ map: TEX.hull, bumpMap: TEX.hullBump, bumpScale: 1.0, roughness: 0.55, metalness: 0.03 }, 4), // insulated white panels
    dome: S({ color: 0xeef0f2, roughness: 0.32, metalness: 0.35 }),
    lining: S({ color: 0x6b7077, roughness: 0.85, metalness: 0.1 }), // the matt grey inside of the telescope room
    domeIn: S({ color: 0x72777d, roughness: 0.8, metalness: 0.25 }),
    soffit: S({ color: 0x8c9198, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide }), // matt panels under the balcony and the gallery
    floor: S({ color: 0x3b3f44, roughness: 0.75, metalness: 0.2 }),
    grate: S({ color: 0x3d4147, roughness: 0.5, metalness: 0.8 }),
    pier: S({ color: 0x8c8f93, roughness: 0.85 }),
    scopeW: S({ color: 0xe9ebee, roughness: 0.4, metalness: 0.2 }), // painted steel
    scopeB: S({ color: 0x1b1d21, roughness: 0.55, metalness: 0.6 }), // blackened truss and baffles
    mirror: S({ color: 0xcfd6e0, roughness: 0.05, metalness: 1 }),
    panel: S({ map: panelTex, roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide }),
    bigDish: S({ map: bigTex, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }),
    glassT: new THREE.MeshStandardMaterial({ color: 0x0a1620, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.32, depthWrite: false }),
    rack: S({ map: ledTex, emissive: 0xffffff, emissiveMap: ledTex, roughness: 0.6 }, null, [0.7, 1.3]),
    screen: S({ color: 0x050608, map: screenTex, emissive: 0xffffff, emissiveMap: screenTex, roughness: 0.25 }, null, [0.8, 1.2]),
    red: S({ color: 0x200404, emissive: 0xff2a14, emissiveIntensity: 1, roughness: 0.5 }, null, [0.6, 2.2]), // red work lights
    cool: S({ color: 0x202428, emissive: 0xeef3ff, emissiveIntensity: 1, roughness: 0.5 }, null, [2.4, 0.5]), // white work lights (dimmed at night)
    amber: S({ color: 0x24160a, emissive: 0xffa040, emissiveIntensity: 1, roughness: 0.5 }, null, [0.4, 2.0]),
    flood: S({ color: 0x202020, emissive: 0xfff4e6, emissiveIntensity: 1, roughness: 0.3 }, null, [0.6, 5]),
    paint: S({ color: 0xd8a52a, roughness: 0.5, metalness: 0.2 }),
    rubber: S({ color: 0x18191b, roughness: 0.9 }),
    cable: S({ color: 0x2a2c30, roughness: 0.6, metalness: 0.4 }),
    steelCable: S({ color: 0x9ca3aa, roughness: 0.35, metalness: 0.9 }),
    padPaint: S({ color: 0xe0e0dc, roughness: 0.7 }),
    screenMesh: new THREE.MeshStandardMaterial({ color: 0x8d949b, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false }),
  };
  return (MATS = M);
}

// tick: lets the page draw a frame between the big pieces, so building the world never freezes the view for long
export default async function build(ctx, kit, tick = async () => {}) {
  const K = kit.M, M = materials();
  observatory(ctx, kit, K, M);
  await tick();
  array(ctx, kit, K, M);
  await tick();
  greatTelescope(ctx, kit, K, M);
  await tick();
  sundial(ctx, kit, K, M);
  const [ox, oz] = OBS, [sx, sz] = SCOPE;
  return [{ name: 'The Observatory', x: ox, z: oz, r: 35, text: 'Astronomy: celestial objects, catalogues and images.' },
    { name: 'The Array', x: 124, z: -178, r: 60, text: 'Space missions and live feeds arrive here.' },
    { name: 'The Great Telescope', x: sx, z: sz, r: 320, text: 'Deep-sky observing: the objects you follow and the images you make.' },
    { name: 'The Sundial', x: DIAL[0], z: DIAL[1] - 14, r: 34, text: 'A stone sundial big enough to climb: the stair is its gnomon, set for latitude 38° north, and its shadow crosses the hour marks on the two great arcs.' }];
}

// =====================================================================================================
// The Sundial: a masonry equatorial dial in the manner of the great Indian observatory instruments. A triangular
// gnomon wall whose sloping top is a stair rising toward the pole; two quadrant arcs in the equatorial plane, one each
// side, their marble faces graduated in hours, quarters and five-minute marks, catch the shadow of the gnomon's edge.
// Beside it on the plinth: a hemispherical bowl with cross-wires, and a ring of pillars round a central pole.
// The gnomon is set for latitude DIAL_LAT north: at a site there the shadow's edge reads local solar time on the arcs
// (west arc VI to XII in the morning, east arc XII to VI after noon); the arcs are centred on the parapet's top edge,
// which is what casts the shadow. Detail: veined marble with carved numerals, nosed treads, iron handrails, blind
// niches and a bracketed cornice, a chhatri with a brass finial, bronze plaques on lecterns, lanterns, a paved way.
// =====================================================================================================
const DIAL = [-170, -40];
const DIAL_LAT = 38; // the gnomon's angle: it points at the pole for a site 38 degrees north
// the sundial's own materials, drawn once: veined marble, the two graduated hour faces (one canvas, a row each),
// the bowl's sky grid, bronze plaques, and wrought iron
let DMATS = null;
function veins(x, w, h, n, a) { // soft grey veins wandering across the stone
  for (let i = 0; i < n; i++) { x.strokeStyle = `rgba(105,96,90,${a * (0.4 + rnd() * 0.6)})`; x.lineWidth = 0.6 + rnd() * 2.2; x.beginPath();
    let px = rnd() * w, py = rnd() * h; x.moveTo(px, py); const ang = rnd() * Math.PI;
    for (let k = 0; k < 9; k++) { const q = ang + (rnd() - 0.5) * 1.4, L = (0.05 + rnd() * 0.1) * w; const cx = px + Math.cos(q) * L * 0.5 + (rnd() - 0.5) * L * 0.4, cy = py + Math.sin(q) * L * 0.5 + (rnd() - 0.5) * L * 0.4;
      px += Math.cos(q) * L; py += Math.sin(q) * L; x.quadraticCurveTo(cx, cy, px, py); }
    x.stroke(); }
}
function clouding(x, w, h, n) { for (let i = 0; i < n; i++) { const r = 20 + rnd() * 90, gx = rnd() * w, gy = rnd() * h, g = x.createRadialGradient(gx, gy, 0, gx, gy, r);
  const warm = rnd() < 0.5; g.addColorStop(0, warm ? 'rgba(190,170,140,0.10)' : 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(gx - r, gy - r, r * 2, r * 2); } }
const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
function dialMats() {
  if (DMATS) return DMATS;
  const S = (o, worldUV) => { const m = new THREE.MeshStandardMaterial(o); if (worldUV) m.userData.worldUV = worldUV; return m; };
  const veined = canvas(512, 512, (x, w, h) => { x.fillStyle = '#ece7dd'; x.fillRect(0, 0, w, h); clouding(x, w, h, 50); veins(x, w, h, 16, 0.32);
    x.strokeStyle = 'rgba(120,108,96,0.35)'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2); }); // a slab joint at the tile's edge
  // the hour faces: u along the arc (outer end to the foot of the gnomon), v across it; the west face (morning,
  // VI to XII) is the top half of the canvas, the east face (afternoon, XII to VI) the bottom half
  const W = 4096, H = 512, face = canvas(W, H, (x) => {
    x.fillStyle = '#efeae0'; x.fillRect(0, 0, W, H); clouding(x, W, H, 260); veins(x, W, H, 70, 0.28);
    for (let row = 0; row < 2; row++) {
      const y0 = row * H / 2, hh = H / 2, west = row === 0;
      x.strokeStyle = 'rgba(118,106,94,0.35)'; x.lineWidth = 2; // slab joints: one every half hour, and down the middle
      for (let m = 0; m <= 72; m += 6) { const u = m / 72 * W; x.beginPath(); x.moveTo(u, y0); x.lineTo(u, y0 + hh); x.stroke(); }
      x.beginPath(); x.moveTo(0, y0 + hh / 2); x.lineTo(W, y0 + hh / 2); x.stroke();
      x.fillStyle = '#1f1a16';
      for (let m = 0; m <= 72; m++) { // hours across the whole face, quarters and five-minute ticks in from each rim
        const u = m / 72 * W, hour = m % 12 === 0, qtr = m % 3 === 0;
        if (hour) { x.fillRect(u - 4, y0 + 6, 8, hh * 0.30); x.fillRect(u - 4, y0 + hh * 0.70, 8, hh * 0.30 - 6); }
        else { const L = (qtr ? 0.30 : 0.15) * hh, wd = qtr ? 4 : 2.5; x.fillRect(u - wd / 2, y0 + 6, wd, L); x.fillRect(u - wd / 2, y0 + hh - 6 - L, wd, L); }
      }
      // the numerals, carved into the middle band (a pale highlight under the dark cut reads as depth)
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(hh * 0.26)}px Georgia, "Times New Roman", serif`;
      for (let k = 0; k <= 6; k++) { const u = k / 6 * W, hr = west ? 6 + k : 18 - k, t = ROMAN[hr % 12];
        const ux = Math.min(W - 70, Math.max(70, u));
        x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillText(t, ux + 2, y0 + hh / 2 + 2); x.fillStyle = '#2a211b'; x.fillText(t, ux, y0 + hh / 2); }
      // the rims: a dark inlaid fillet each side
      x.fillStyle = '#5a4636'; x.fillRect(0, y0 + 1, W, 4); x.fillRect(0, y0 + hh - 5, W, 4);
    }
  });
  face.wrapS = face.wrapT = THREE.ClampToEdgeWrapping; face.anisotropy = 16;
  // the bowl: azimuth lines every 15 degrees (heavier at the cardinal points) and altitude rings every 10, rim to middle
  const bowl = canvas(1024, 512, (x, w, h) => { x.fillStyle = '#ede8de'; x.fillRect(0, 0, w, h); clouding(x, w, h, 60); veins(x, w, h, 18, 0.25);
    x.fillStyle = '#2a221c'; for (let k = 0; k < 24; k++) { const u = k / 24 * w, big = k % 6 === 0; x.fillRect(u - (big ? 3 : 1.5), 0, big ? 6 : 3, h * (big ? 1 : 0.88)); }
    for (let k = 1; k < 9; k++) { const v = k / 9 * h; x.fillRect(0, v - 1.2, w, 2.4); }
    x.fillStyle = '#5a4636'; x.fillRect(0, 0, w, 10); // the rim's fillet
    x.font = '600 26px Georgia, serif'; x.textAlign = 'center'; x.fillStyle = '#2a221c'; for (let k = 0; k < 12; k++) x.fillText(String(k * 30), (k / 12 + 1 / 48) * w, 40); });
  const plaque = (title, l1, l2) => canvas(512, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#7a5428'); g.addColorStop(1, '#4e3418'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#c9a463'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20); x.lineWidth = 1.5; x.strokeRect(20, 20, w - 40, h - 40);
    x.textAlign = 'center'; x.fillStyle = '#f0d9a2'; x.font = '600 40px Georgia, serif'; x.fillText(title, w / 2, 82);
    x.font = 'italic 22px Georgia, serif'; x.fillText(l1, w / 2, 134); x.font = '20px Georgia, serif'; x.fillText(l2, w / 2, 178);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(30,18,6,${rnd() * 0.18})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); } });
  // paving: big square sandstone flags, each a slightly different tone, with worn joints (two flags a tile)
  const paving = canvas(512, 512, (x, w, h) => { x.fillStyle = '#7d6446'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = 0.88 + rnd() * 0.2, g = x.createLinearGradient(0, j * h / 2, w / 2, (j + 1) * h / 2);
      g.addColorStop(0, `rgb(${Math.round(206 * k)},${Math.round(168 * k)},${Math.round(118 * k)})`); g.addColorStop(1, `rgb(${Math.round(192 * k)},${Math.round(154 * k)},${Math.round(106 * k)})`);
      x.fillStyle = g; x.fillRect(i * w / 2 + 3, j * h / 2 + 3, w / 2 - 6, h / 2 - 6); }
    clouding(x, w, h, 40); for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.09})`; x.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
    x.strokeStyle = 'rgba(70,50,30,0.35)'; x.lineWidth = 1; for (let i = 0; i < 10; i++) { x.beginPath(); let px = rnd() * w, py = rnd() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (rnd() - 0.5) * 50; py += (rnd() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); } }); // hairline cracks
  const bronze = (t) => S({ map: t, roughness: 0.45, metalness: 0.75 });
  return (DMATS = {
    veined: S({ map: veined, roughness: 0.32 }, 4),
    face: S({ map: face, roughness: 0.36 }),
    bowl: S({ map: bowl, roughness: 0.36 }),
    iron: S({ color: 0x2a2826, roughness: 0.55, metalness: 0.7 }),
    paving: S({ map: paving, bumpMap: paving, bumpScale: 0.4, roughness: 0.82 }, 2.4),
    plaques: [
      bronze(plaque('SAMRAT YANTRA', 'The supreme instrument: an equatorial sundial', `Its gnomon is set for latitude ${DIAL_LAT}° N; read the hour on the arcs`)),
      bronze(plaque('KAPALA YANTRA', 'A bowl: the sky drawn inside out', 'The shadow of the crossed wires marks the sun')),
      bronze(plaque('RAMA YANTRA', 'Twelve pillars round a pole', "The pole's shadow gives the sun's height and bearing")),
    ],
  });
}
function sundial(ctx, kit, K, M) {
  const [cx, cz] = DIAL, RY = Math.PI; // local +z points world -z (north): the stair climbs north
  const cs = Math.cos(RY), sn = Math.sin(RY), toW = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
  let lo = 1e9; for (let i = -4; i <= 4; i++) for (let j = -2; j <= 8; j++) lo = Math.min(lo, ctx.at(...toW(i * 9, j * 5)));
  const B = kit.building(cx, cz, RY, lo - 0.25), F = frame(B);
  const D = dialMats(), stone = K.red, face = D.veined, trim = K.sandFine, ink = K.dark;
  const PH = 1.15; // plinth top
  // ---- the plinth: three broad steps all round ----
  const PX0 = -24, PX1 = 24, PZ0 = -6, PZ1 = 34;
  for (let k = 0; k < 3; k++) { const o = (2 - k) * 0.7, t = PH - (2 - k) * 0.38, w = PX1 - PX0 + o * 2, d = PZ1 - PZ0 + o * 2, mx = (PX0 + PX1) / 2, mz = (PZ0 + PZ1) / 2;
    F.box(w, t + 1.5, d, k === 2 ? D.paving : stone, mx, t - (t + 1.5) / 2, mz); B.floor(mx, mz, w, d, 0, t); }

  // ---- the gnomon: a right-angled wall, its hypotenuse a stair toward the pole at PHI ----
  const PHI = DIAL_LAT * D2R, H = 17.5, L = H / Math.tan(PHI), TOP = 3.2, W = 3.4, z0 = 0; // rises from z0 to z0 + L
  const tri = new THREE.Shape([new THREE.Vector2(z0, 0), new THREE.Vector2(z0 + L, H), new THREE.Vector2(z0 + L + TOP, H), new THREE.Vector2(z0 + L + TOP, 0)]);
  const tg = new THREE.ExtrudeGeometry(tri, { depth: W, bevelEnabled: false }); // shape in (z, y), extruded along x
  F.geo(tg, stone, new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(W / 2, PH, 0));
  // the treads: chunky marble-edged steps on the slope, low parapets each side
  const n = Math.round(H / 0.19), rise = H / n, go = L / n;
  for (let i = 0; i < n; i++) { F.box(W - 0.5, rise, go + 0.02, stone, 0, PH + rise * (i + 0.5), z0 + go * (i + 0.5));
    F.box(W - 0.46, 0.05, 0.14, face, 0, PH + rise * (i + 1) - 0.02, z0 + go * i + 0.06); } // the nosing: a marble edge to every tread
  for (const sx of [-1, 1]) {
    F.bar(V(sx * (W / 2 - 0.12), PH + 0.45, z0), V(sx * (W / 2 - 0.12), PH + H + 0.45, z0 + L), 0.24, trim, 0.9);
    F.bar(V(sx * (W / 2 - 0.12), PH + H + 0.45, z0 + L), V(sx * (W / 2 - 0.12), PH + H + 0.45, z0 + L + TOP), 0.24, trim, 0.9);
    // the gnomon's edges, where the shadow is read: a fine marble arris down each side
    F.bar(V(sx * (W / 2 + 0.02), PH - 0.02, z0 - 0.02), V(sx * (W / 2 + 0.02), PH + H - 0.02, z0 + L - 0.02), 0.06, face, 0.12);
  }
  F.box(TOP, 0.9, 0.24, trim, 0, PH + H + 0.45, z0 + L + TOP - 0.12);
  B.ramp(0, z0 + L / 2, W - 0.5, L, 0, PH, PH + H, 1e4, { y0: PH, y1: PH + H, n, u0: 0, go });
  B.floor(0, z0 + L + TOP / 2, W, TOP, 0, PH + H);
  for (const sx of [-1, 1]) { B.ramp(sx * (W / 2 - 0.12), z0 + L / 2, 0.3, L, 0, PH + 1.0, PH + H + 1.0); B.solid(sx * (W / 2 - 0.12), z0 + L + TOP / 2, 0.3, TOP, 0, PH + H + 1); }
  B.solid(0, z0 + L + TOP - 0.12, TOP, 0.3, 0, PH + H + 1);
  // a small pavilion on the top, as the great dials have
  { const px = 0, pz = z0 + L + TOP / 2, y0 = PH + H, r = 1.35, h = 2.2;
    F.box(2.9, 0.22, 2.9, trim, px, y0 + 0.11, pz).box(2.6, 0.08, 2.6, face, px, y0 + 0.26, pz); // a stepped base
    B.chhatri(r, h, trim, px, y0 + 0.3, pz, { cols: 8, domeMat: face });
    const top = y0 + 0.3 + h + r * 0.16 + r * 0.85 * 1.05;
    F.lathe([[0.001, 0], [0.24, 0.02], [0.26, 0.1], [0.14, 0.2], [0.2, 0.34], [0.22, 0.46], [0.1, 0.6], [0.06, 0.72], [0.035, 1.05], [0.07, 1.12], [0.001, 1.25]], K.brass, px, top - 0.05, pz, 16); // the finial: a brass kalash
    for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2 + Math.PI / 8; F.box(0.22, 0.12, 0.22, trim, px + Math.cos(ang) * r * 0.8, y0 + 0.3 + h - 0.12, pz + Math.sin(ang) * r * 0.8, -ang); } // column capitals
  }

  // ---- the quadrants: arcs of radius R in the equatorial plane, centred on a point C of the gnomon's edge ----
  const e = V(0, Math.sin(PHI), Math.cos(PHI)), u = V(0, Math.cos(PHI), -Math.sin(PHI)); // along the edge; up-and-south in the equatorial plane
  // centred on the line the shadow is cast from: the top outer edge of the stair's parapet, 0.9 m above the slope
  const R = 13.5, BW = 3.0, yc = R * Math.cos(PHI) + 0.6, C = V(0, PH + yc + 0.9, z0 + yc / Math.tan(PHI));
  const NA = 36;
  const faceG = [], faceU = [], wallG = [];
  const quad = (arr, a, b, c, d) => arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
  for (const sx of [-1, 1]) {
    // the arc starts at the gnomon's side wall (th = pi/2, below C) and sweeps out to level with C (th = 0)
    const P = (th, k) => { const p = C.clone().addScaledVector(u, -R * Math.sin(th)).addScaledVector(e, k); p.x = sx * (W / 2 + R * Math.cos(th)); return p; };
    for (let i = 0; i < NA; i++) {
      const t0 = Math.PI / 2 * i / NA, t1 = Math.PI / 2 * (i + 1) / NA;
      const a = P(t0, -BW / 2), b = P(t1, -BW / 2), c = P(t1, BW / 2), d = P(t0, BW / 2);
      const g = (p) => V(p.x, PH, p.z);
      // the graduated face (concave, toward C), then the masonry under it down to the plinth
      if (sx > 0) quad(faceG, a, b, c, d); else quad(faceG, a, d, c, b);
      { const uA = i / NA, uB = (i + 1) / NA, uv = (u, k) => [u, (sx > 0 ? 1 : 0.5) - (k + 0.5) * 0.5]; // u along the arc; the west face is the canvas's top half (v from 1 down to 0.5)
        const A2 = uv(uA, -0.5), B2 = uv(uB, -0.5), C2 = uv(uB, 0.5), D2 = uv(uA, 0.5);
        for (const q of sx > 0 ? [A2, B2, C2, A2, C2, D2] : [A2, D2, C2, A2, C2, B2]) faceU.push(q[0], q[1]); }
      const A = g(a), Bq = g(b), Cq = g(c), D = g(d);
      if (sx > 0) { quad(wallG, A, Bq, b, a); quad(wallG, D, d, c, Cq); } else { quad(wallG, A, a, b, Bq); quad(wallG, D, Cq, c, d); }
      if (i === 0) { if (sx > 0) quad(wallG, A, a, d, D); else quad(wallG, A, D, d, a); }
      // collision: the wall's footprint, as high as its face
      const mx = (a.x + b.x + c.x + d.x) / 4, mz = (a.z + b.z + c.z + d.z) / 4, tx = b.x - a.x, tz = b.z - a.z;
      B.floor(mx, mz, Math.hypot(tx, tz) + 0.15, BW * Math.cos(PHI) + 0.2, Math.atan2(-tz, tx), Math.max(a.y, b.y, c.y, d.y));
    }
    // the outer end, level with C: a plain upright face
    { const a = P(0, -BW / 2), d = P(0, BW / 2); const A = V(a.x, PH, a.z), D = V(d.x, PH, d.z); if (sx > 0) quad(wallG, A, a, d, D); else quad(wallG, A, D, d, a); }
    // a marble coping along both rims of the face
    for (let i = 0; i < NA; i++) { const t0 = Math.PI / 2 * i / NA, t1 = Math.PI / 2 * (i + 1) / NA;
      for (const k of [-1, 1]) F.bar(P(t0, k * (BW / 2 + 0.1)).add(V(0, 0.05, 0)), P(t1, k * (BW / 2 + 0.1)).add(V(0, 0.05, 0)), 0.2, trim, 0.3); }
  }
  const mk = (arr, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
  F.geo(mk(faceG, faceU), D.face).geo(mk(wallG), stone);

  // ---- a hemispherical bowl on a drum, with two cross-wires and a ring where they meet (east side) ----
  { const bx = -19, bz = 4, Rb = 3.6, rim = 1.4;
    F.cyl(Rb + 0.5, Rb + 0.6, rim, stone, bx, PH + rim / 2, bz, 32, true); // the drum, open at the top
    F.lathe([[Rb + 0.6, rim], [Rb + 0.6, rim + 0.14], [Rb - 0.05, rim + 0.14], [Rb - 0.05, rim + 0.02]], trim, bx, PH, bz, 40); // its coping
    const prof = []; for (let k = 12; k >= 0; k--) { const a = k / 12 * Math.PI / 2; prof.push([Math.sin(a) * Rb, -Math.cos(a) * Rb * 0.32]); } // rim to middle: faces up, into the bowl
    F.geo(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), 48), D.bowl, M4(bx, PH + rim + 0.02, bz)); // a shallow dish, read from above, graduated in azimuth and altitude
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; F.box(0.22, 1.4, 0.22, trim, bx + Math.cos(a) * (Rb + 0.35), PH + rim + 0.7, bz + Math.sin(a) * (Rb + 0.35)); }
    const wy = PH + rim + 1.3;
    F.tube(V(bx - Rb - 0.35, wy, bz), V(bx + Rb + 0.35, wy, bz), 0.012, K.steel, 4).tube(V(bx, wy, bz - Rb - 0.35), V(bx, wy, bz + Rb + 0.35), 0.012, K.steel, 4);
    F.geo(new THREE.TorusGeometry(0.12, 0.015, 6, 16), K.brass, M4(bx, wy, bz, 0, Math.PI / 2));
    B.solid(bx, bz, (Rb + 0.6) * 2, (Rb + 0.6) * 2, 0, PH + rim + 0.2).solid(bx, bz, (Rb + 0.6) * 1.4, (Rb + 0.6) * 1.4, Math.PI / 4, PH + rim + 0.2); }
  // ---- a ring of pillars round a central pole, its floor marked in degrees (west side) ----
  { const rx = 19, rz = 4, Rr = 4.4, hp = 3.0;
    F.cyl(Rr + 0.4, Rr + 0.4, 0.3, trim, rx, PH + 0.15, rz, 36); B.floor(rx, rz, (Rr + 0.4) * 2, (Rr + 0.4) * 2, 0, PH + 0.3).floor(rx, rz, (Rr + 0.4) * 2, (Rr + 0.4) * 2, Math.PI / 4, PH + 0.3);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, px = rx + Math.cos(a) * Rr, pz = rz + Math.sin(a) * Rr;
      F.box(0.8, hp, 0.8, stone, px, PH + 0.3 + hp / 2, pz, -a).box(0.95, 0.18, 0.95, trim, px, PH + 0.3 + hp + 0.09, pz, -a);
      B.solid(rx + Math.cos(a) * Rr, rz + Math.sin(a) * Rr, 0.8, 0.8, -a, PH + 0.3 + hp);
      F.box(0.05, 0.01, Rr - 1.4, ink, rx + Math.cos(a) * (Rr / 2 + 0.3), PH + 0.31, rz + Math.sin(a) * (Rr / 2 + 0.3), -a + Math.PI / 2); }
    F.cyl(0.14, 0.18, hp + 0.6, K.steel, rx, PH + 0.3 + (hp + 0.6) / 2, rz, 10).cyl(0.4, 0.45, 0.25, trim, rx, PH + 0.42, rz, 16);
    B.solid(rx, rz, 0.5, 0.5, 0, PH + hp + 1); }
  // ---- low lamps at the plinth's corners, for night ----
  // low lamps at the plinth's corners: a carved post with a lantern on it, lit at night
  const lantern = (lx, ly, lz, s = 1) => { F.cyl(0.2 * s, 0.26 * s, 0.14 * s, trim, lx, ly + 0.07 * s, lz, 8).cyl(0.11 * s, 0.14 * s, 0.7 * s, trim, lx, ly + 0.49 * s, lz, 8).cyl(0.2 * s, 0.16 * s, 0.08 * s, trim, lx, ly + 0.88 * s, lz, 8);
    F.box(0.22 * s, 0.3 * s, 0.22 * s, M.amber, lx, ly + 1.07 * s, lz); for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) F.box(0.03 * s, 0.34 * s, 0.03 * s, D.iron, lx + ox * 0.12 * s, ly + 1.07 * s, lz + oz * 0.12 * s);
    F.cyl(0.02, 0.2 * s, 0.14 * s, D.iron, lx, ly + 1.29 * s, lz, 4, false, 0, 0, Math.PI / 4); };
  for (const [lx, lz] of [[PX0 + 1, PZ0 + 1], [PX1 - 1, PZ0 + 1], [PX0 + 1, PZ1 - 1], [PX1 - 1, PZ1 - 1]]) { lantern(lx, PH, lz); B.light(lx, PH + 1.1, lz, 0xffc890, 30, 0, 26, 0); B.solid(lx, lz, 0.5, 0.5, 0, PH + 1.4); }

  // ---- carving and trim ----
  // blind arched niches down both sides of the gnomon, framed in dressed stone, as on the great dials
  const arch = (w, h, r) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h - r); sh.absarc(0, h - r, w / 2, 0, Math.PI, false); sh.lineTo(-w / 2, 0); return sh; };
  for (const sx of [-1, 1]) for (const zc of [5.2, 9.2, 13.2, 17.2, 21.2]) {
    const hMax = (zc - 1.1 - z0) * Math.tan(PHI) - 1.4; if (hMax < 1.6) continue;
    const h = Math.min(hMax, 7.5), w = 2.0, y0 = PH + 0.7;
    const outer = arch(w + 0.5, h + 0.25, (w + 0.5) / 2); outer.holes.push(arch(w, h, w / 2));
    const fr = new THREE.ExtrudeGeometry(outer, { depth: 0.1, bevelEnabled: false, curveSegments: 8 }), ni = new THREE.ShapeGeometry(arch(w, h, w / 2), 8);
    const m = new THREE.Matrix4().makeBasis(V(0, 0, sx), V(0, 1, 0), V(sx, 0, 0)).setPosition(sx * (W / 2), y0, zc);
    F.geo(fr, trim, m).geo(ni, ink, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.012)));
    F.box(0.14, 0.12, w + 0.7, trim, sx * (W / 2 + 0.07), y0 - 0.06, zc); // its sill
  }
  // a moulded base round the gnomon, and a roll moulding round the plinth's top edge
  for (const sx of [-1, 1]) F.box(0.18, 0.34, L + TOP + 0.2, trim, sx * (W / 2 + 0.09), PH + 0.17, z0 + (L + TOP) / 2 - 0.1).box(0.08, 0.08, L + TOP + 0.2, face, sx * (W / 2 + 0.2), PH + 0.36, z0 + (L + TOP) / 2 - 0.1);
  F.box(W + 0.36, 0.34, 0.18, trim, 0, PH + 0.17, z0 + L + TOP + 0.09);
  for (const [ax, az, bx2, bz2] of [[PX0, PZ0, PX1, PZ0], [PX0, PZ1, PX1, PZ1], [PX0, PZ0, PX0, PZ1], [PX1, PZ0, PX1, PZ1]]) F.bar(V(ax, PH - 0.05, az), V(bx2, PH - 0.05, bz2), 0.24, trim, 0.14);
  // a projecting cornice (chhajja) on carved brackets round the top platform
  for (const sx of [-1, 1]) { F.box(0.55, 0.16, TOP + 0.55, trim, sx * (W / 2 + 0.24), PH + H - 0.08, z0 + L + TOP / 2 + 0.1);
    for (let k = 0; k < 4; k++) { const bz3 = z0 + L + 0.35 + k * (TOP - 0.5) / 3; F.box(0.36, 0.14, 0.16, trim, sx * (W / 2 + 0.18), PH + H - 0.23, bz3).box(0.2, 0.2, 0.14, trim, sx * (W / 2 + 0.1), PH + H - 0.4, bz3); } }
  F.box(W + 1.0, 0.16, 0.55, trim, 0, PH + H - 0.08, z0 + L + TOP + 0.24);
  // iron handrails on brackets inside both parapets, all the way up and round the top
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.42), yr = 0.95;
    F.tube(V(x, PH + yr, z0 - 0.3), V(x, PH + H + yr, z0 + L), 0.035, D.iron, 8).tube(V(x, PH + H + yr, z0 + L), V(x, PH + H + yr, z0 + L + TOP - 0.45), 0.035, D.iron, 8);
    for (let k = 0; k <= 8; k++) { const t = k / 8, zz = z0 + L * t, yy = PH + H * t + yr; F.tube(V(x, yy, zz), V(sx * (W / 2 - 0.24), yy - 0.08, zz), 0.02, D.iron, 5); }
    // a newel at the foot: a short pillar with a ball
    F.box(0.34, 1.1, 0.34, trim, sx * (W / 2 - 0.12), PH + 0.55, z0 - 0.35).geo(new THREE.SphereGeometry(0.16, 12, 8), face, M4(sx * (W / 2 - 0.12), PH + 1.26, z0 - 0.35));
    B.solid(sx * (W / 2 - 0.12), z0 - 0.35, 0.34, 0.34, 0, PH + 1.3);
  }

  // ---- bronze plaques on stone lecterns, at the foot of each instrument ----
  const lectern = (lx, lz, ry, mat) => { const G = F.sub(lx, PH, lz, ry);
    G.box(0.55, 0.85, 0.4, trim, 0, 0.425, 0).box(0.72, 0.1, 0.56, trim, 0, 0.05, 0);
    G.box(0.86, 0.1, 0.6, trim, 0, 0.92, 0.02, 0, -0.5);
    G.geo(new THREE.PlaneGeometry(0.76, 0.38), mat, M4(0, 0.972, -0.008, 0, -0.5 - Math.PI / 2, Math.PI)); // on the slab's top, reading from the south
    B.solid(lx, lz, 0.6, 0.5, ry, PH + 1); };
  lectern(2.6, -3.4, 0, D.plaques[0]);
  lectern(-19, -1.2, 0, D.plaques[1]);
  lectern(19, -1.6, 0, D.plaques[2]);

  // ---- a paved way from the landing ground to the plinth's front steps, with lanterns along it ----
  { const toL = (wx, wz) => [cx - wx, cz - wz]; // world to this building's frame (it is turned half round)
    const way = [toW(0, PZ0 - 2.2), toW(0, PZ0 - 9)]; const goal = [0, 0];
    { const [sx0, sz0] = way[1], dx = goal[0] - sx0, dz = goal[1] - sz0, dl = Math.hypot(dx, dz); for (let k = 1; k <= 6; k++) way.push([sx0 + dx / dl * k * 11, sz0 + dz / dl * k * 11]); }
    let side = 1, run = 0;
    { const [kx, kz] = toL(...way[1]), gy = ctx.at(...way[1]) - B.y; F.box(2.6, 0.6, 2.6, D.paving, kx, gy - 0.28, kz); } // the corner where the way turns
    for (let i = 0; i < way.length - 1; i++) {
      const [ax, az] = toL(...way[i]), [bx2, bz2] = toL(...way[i + 1]), dl = Math.hypot(bx2 - ax, bz2 - az), ang = Math.atan2(bx2 - ax, bz2 - az), nseg = Math.ceil(dl / 1.2);
      for (let k = 0; k < nseg; k++) { const t = (k + 0.5) / nseg, lx = ax + (bx2 - ax) * t, lz = az + (bz2 - az) * t, gy = ctx.at(...toW(lx, lz)) - B.y;
        F.box(2.2, 0.6, dl / nseg + 0.02, D.paving, lx, gy - 0.28, lz, ang); // flags, their tops just proud of the ice
        for (const s2 of [-1, 1]) F.box(0.2, 0.6, dl / nseg, stone, lx + Math.cos(ang) * s2 * 1.2, gy - 0.26, lz - Math.sin(ang) * s2 * 1.2, ang);
        run += dl / nseg; if (run > 10 && i > 0) { run = 0; side = -side; const qx = lx + Math.cos(ang) * side * 1.8, qz = lz - Math.sin(ang) * side * 1.8; lantern(qx, ctx.at(...toW(qx, qz)) - B.y - 0.05, qz, 0.85); B.solid(qx, qz, 0.4, 0.4, 0, ctx.at(...toW(qx, qz)) - B.y + 1.2); } }
    }
  }
  for (const [lx, lz, r] of [[0, 4, 16], [0, 24, 16], [-19, 4, 5], [19, 4, 5]]) { const [wx, wz] = toW(lx, lz); ctx.colliders.push({ x: wx, z: wz, r, top: B.y + PH + 3, wall: false, walk: false }); }
  B.done();
}

// a railing from (x0, z0) to (x1, z1) on a floor at y: posts, two rails, and a solid that starts just under the floor
// (so you can still walk underneath an upper floor's railing)
const railer = (B, F, M) => (x0, z0, x1, z1, y, posts = true) => {
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return;
  if (posts) F.box(0.06, 1.1, 0.06, M.paint, x0, y + 0.55, z0).box(0.06, 1.1, 0.06, M.paint, x1, y + 0.55, z1);
  F.bar(V(x0, y + 1.08, z0), V(x1, y + 1.08, z1), 0.06, M.paint).bar(V(x0, y + 0.55, z0), V(x1, y + 0.55, z1), 0.04, M.paint);
  B.solid((x0 + x1) / 2, (z0 + z1) / 2, L + 0.1, 0.25, Math.atan2(-(z1 - z0), x1 - x0), y + 1.1, y - 0.25);
};

// the patch of sky everything points at (world azimuth: the direction (sin az, cos az); and elevation)
const SKY_AZ = 0.4, SKY_EL = 52 * D2R;

// =====================================================================================================
// The Observatory: a drum with a rotating dome, a control and lab wing, an airlock, radiators and a rover pad
// =====================================================================================================
function observatory(ctx, kit, K, M) {
  const [ox, oz] = OBS, RY = 0.576; // the front (+z) faces the landing site
  const toW = (lx, lz) => [ox + lx * Math.cos(RY) + lz * Math.sin(RY), oz - lx * Math.sin(RY) + lz * Math.cos(RY)];
  // stand the building just above the highest ground under it
  let hi = -1e9; for (const [lx, lz] of [[0, 0], [10, 10], [-10, 10], [10, -10], [-10, -10], [12, 0], [-12, 0], [0, 12], [0, -12], [18, 6], [26, 6], [26, -6], [18, -6], [22, 10]]) hi = Math.max(hi, ctx.at(...toW(lx, lz)));
  const BY = hi - 0.3;
  const B = kit.building(ox, oz, RY, BY);
  const F = frame(B);
  const gl = (lx, lz) => ctx.at(...toW(lx, lz)) - BY; // ground height in the building's frame
  const FL = 0.6; // floor level inside
  const R = 10.9, N = 28, WALLH = 9, TOP = FL + WALLH; // the drum
  const vcircle = (lx, lz, r, top) => { const [x, z] = toW(lx, lz); ctx.colliders.push({ x, z, r, top: BY + top, walk: false }); };
  const P = (r, a) => [r * Math.cos(a), r * Math.sin(a)];

  // ---- foundations and floors ----
  B.cyl(12.6, 12.9, 3.1, K.concrete, 0, FL - 3.15, 0, 56);
  B.box(18.8, 3.1, 13.4, K.concrete, 17.8, FL - 3.15, 0);
  B.box(3.6, 3.1, 4.6, K.concrete, 22, FL - 3.15, 7.6);
  B.cyl(R, R, 0.06, M.floor, 0, FL - 0.05, 0, 56);
  B.box(17.6, 0.06, 11.8, M.floor, 17.8, FL - 0.05, 0).box(2.9, 0.06, 3.9, M.floor, 22, FL - 0.05, 7.75);
  for (const a of [0, 45, 90, 135]) B.floor(0, 0, 25, 9.6, a * D2R, FL); // the apron and drum floor (a disc of four strips)
  B.floor(18, 0, 18.2, 13.2, 0, FL); B.floor(22, 7.8, 3.4, 4.2, 0, FL);

  // ---- the drum: insulated outer wall, dark inner lining, one doorway to the wing (at +x) ----
  const ang = (k) => (k - 0.5) * 2 * Math.PI / N;
  for (let k = 0; k < N; k++) {
    const [x0, z0] = P(R, ang(k)), [x1, z1] = P(R, ang(k + 1)), [i0, j0] = P(R - 0.3, ang(k)), [i1, j1] = P(R - 0.3, ang(k + 1));
    B.wall(x0, z0, x1, z1, WALLH, 0.3, M.clad, FL, k === 0 ? [{ u: Math.hypot(x1 - x0, z1 - z0) / 2, w: 1.5, h: 2.5, type: 'flat' }] : []);
    B.wall(i0, j0, i1, j1, WALLH, 0.1, M.lining, FL, k === 0 ? [{ u: Math.hypot(i1 - i0, j1 - j0) / 2, w: 1.5, h: 2.5, type: 'flat' }] : [], { solid: false });
    const [rx, rz] = P(R + 0.17, ang(k)); B.box(0.22, WALLH + 0.2, 0.32, K.alu, rx, FL - 0.1, rz, -ang(k)); // standing seams
  }
  F.box(0.5, 2.7, 0.2, K.darkAlu, R + 0.1, FL + 1.35, 0.85).box(0.5, 2.7, 0.2, K.darkAlu, R + 0.1, FL + 1.35, -0.85).box(0.5, 0.2, 1.9, K.darkAlu, R + 0.1, FL + 2.6, 0);
  B.cyl(R + 0.32, R + 0.32, 0.5, K.alu, 0, TOP - 0.25, 0, N, true);
  B.cyl(R + 0.05, R + 0.05, 0.25, K.darkAlu, 0, TOP + 0.25, 0, 64); // the dome's track
  // inside: the ring girder with its bogies and a red strip under it
  B.lathe([[R - 0.3, 0], [R - 0.9, 0], [R - 0.9, 0.5], [R - 0.3, 0.5]], K.darkAlu, 0, TOP - 0.6, 0, 56);
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, [x, z] = P(R - 0.6, a); F.box(0.5, 0.35, 0.8, K.steel, x, TOP - 0.05, z, -a); }
  for (let k = 0; k < 24; k++) { const a = (k + 0.5) / 24 * Math.PI * 2, [x, z] = P(R - 0.85, a); F.box(0.06, 0.06, 1.4, M.red, x, TOP - 0.65, z, -a); }

  // outside: a walkway round the dome's base, on brackets, with a railing, and a ladder up to it
  B.lathe([[R + 0.05, 0], [R + 1.35, 0], [R + 1.35, 0.12], [R + 0.05, 0.12]], M.grate, 0, TOP - 0.42, 0, 64);
  for (let k = 0; k < 32; k++) { const a = (k + 0.5) / 32 * Math.PI * 2, [x0, z0] = P(R + 0.15, a), [x1, z1] = P(R + 1.3, a);
    F.bar(V(x0, TOP - 1.6, z0), V(x1, TOP - 0.42, z1), 0.08, K.alu).box(0.06, 1.1, 0.06, M.paint, x1, TOP + 0.25, z1); }
  for (const y of [TOP + 0.25, TOP + 0.75]) B.cyl(R + 1.3, R + 1.3, 0.06, M.paint, 0, y, 0, 32, true);
  { const a = -100 * D2R, [x, z] = P(R + 0.3, a), [tx, tz] = [-Math.sin(a), Math.cos(a)];
    for (const s of [-0.3, 0.3]) F.box(0.06, TOP + 0.6, 0.06, K.alu, x + tx * s, (TOP + 0.6) / 2, z + tz * s);
    for (let k = 1; k < 30; k++) F.bar(V(x - tx * 0.3, k * 0.32, z - tz * 0.3), V(x + tx * 0.3, k * 0.32, z + tz * 0.3), 0.04, K.alu); }
  // ---- the rotating dome, its shutter slit open toward the telescope's target ----
  const DR = 11.15, DY = TOP + 0.55, SW = 3.4, TS = 108 * D2R; // radius, sphere centre, slit width, slit end
  const domeA = SKY_AZ - RY; // the dome's azimuth in the building frame
  const D = F.sub(0, DY, 0, domeA);
  D.cyl(DR, DR, 0.55, M.dome, 0, -0.275, 0, 64, true);
  D.cyl(DR - 0.2, DR - 0.2, 0.55, M.domeIn, 0, -0.275, 0, 64, true);
  for (const [a, b, c, n] of [[SW / 2, DR, 0, 22], [-DR, -SW / 2, 0, 22], [-SW / 2, SW / 2, TS, 4]]) {
    D.geo(spherePatch(DR, a, b, c, Math.PI, n, 44), M.dome);
    D.geo(spherePatch(DR - 0.2, a, b, c, Math.PI, n, 44, true), M.domeIn);
  }
  // the slit's side walls, the shutter rails, and the up-and-over shutter rolled back over the top
  const arcPt = (x, r, t) => V(x, r * Math.sin(t), r * Math.cos(t)), rr = Math.sqrt(DR * DR - SW * SW / 4);
  for (const s of [-1, 1]) for (let j = 0; j < 32; j++) {
    const t0 = j / 32 * Math.PI, t1 = (j + 1) / 32 * Math.PI;
    if (t0 < TS) D.bar(arcPt(s * (SW / 2 + 0.03), rr - 0.1, t0), arcPt(s * (SW / 2 + 0.03), rr - 0.1, Math.min(t1, TS)), 0.06, M.scopeB, 0.26);
    D.bar(arcPt(s * (SW / 2 + 0.25), rr + 0.1, t0), arcPt(s * (SW / 2 + 0.25), rr + 0.1, t1), 0.3, K.alu, 0.3);
  }
  D.geo(spherePatch(DR + 0.42, -SW / 2 - 0.5, SW / 2 + 0.5, 96 * D2R, 176 * D2R, 6, 18), M.dome);
  D.geo(spherePatch(DR + 0.4, -SW / 2 - 0.5, SW / 2 + 0.5, 96 * D2R, 176 * D2R, 6, 18, true), M.dome);
  for (let j = 0; j < 7; j++) { const t = (100 + j * 12) * D2R; D.bar(arcPt(-SW / 2 - 0.5, DR + 0.47, t), arcPt(SW / 2 + 0.5, DR + 0.47, t), 0.12, K.alu, 0.08); }
  D.bar(arcPt(-SW / 2, rr - 0.1, TS), arcPt(SW / 2, rr - 0.1, TS), 0.3, M.scopeB, 0.3);

  // ---- the telescope: concrete pier, alt-az fork mount and an open Serrurier truss (a 4 m reflector) ----
  const EL = SKY_EL, PIV = FL + 7.8;
  F.cyl(1.75, 1.95, 3.0, M.pier, 0, FL + 1.5, 0, 12);
  F.cyl(2.15, 2.15, 0.3, K.darkAlu, 0, FL + 3.15, 0, 32);
  for (let k = 0; k < 9; k++) F.box(0.6, 0.04, 0.04, K.steel, 0, FL + 0.3 + k * 0.33, 2.02); // a ladder up the pier
  const T = F.sub(0, 0, 0, domeA); // turns in azimuth with the dome
  T.cyl(2.5, 2.5, 0.55, M.scopeW, 0, FL + 3.58, 0, 40);
  T.cyl(2.6, 2.6, 0.12, M.scopeB, 0, FL + 3.32, 0, 40);
  T.box(5.8, 0.9, 2.4, M.scopeW, 0, FL + 4.3, 0);
  const armH = PIV + 0.7 - (FL + 4.75);
  for (const s of [-1, 1]) {
    T.box(0.7, armH, 2.0, M.scopeW, s * 2.55, FL + 4.75 + armH / 2, 0);
    T.cyl(0.9, 0.9, 0.5, K.darkAlu, s * 3.05, PIV, 0, 24, false, 0, Math.PI / 2); // the altitude bearings
    T.cyl(0.35, 0.35, 0.3, K.steel, s * 3.35, PIV, 0, 16, false, 0, Math.PI / 2);
    T.box(0.2, 0.7, 1.2, M.scopeB, s * 2.95, FL + 5.4, 0.3); // drives
  }
  // the tube, tilted to the target: +y of this frame is the optical axis
  const tube = T.sub(0, PIV, 0, 0, Math.PI / 2 - EL);
  tube.cyl(2.0, 2.0, 1.1, M.scopeW, 0, 0, 0, 32); // centre section
  tube.cyl(1.95, 1.95, 1.0, M.scopeB, 0, -1.7, 0, 32); // the mirror cell
  tube.cyl(2.05, 2.05, 0.2, K.darkAlu, 0, -1.15, 0, 32);
  tube.cyl(1.7, 1.7, 0.12, M.mirror, 0, -1.1, 0, 40); // the primary mirror
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; tube.box(0.2, 1.1, 0.2, M.scopeB, Math.cos(a) * 1.4, -2.5, Math.sin(a) * 1.4); }
  const top = 6.2;
  for (let k = 0; k < 8; k++) { // pairs of struts crossing from the centre ring to the top ring
    const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2;
    tube.tube(V(Math.cos(a0) * 1.85, 0.55, Math.sin(a0) * 1.85), V(Math.cos(a1) * 1.7, top, Math.sin(a1) * 1.7), 0.07, M.scopeB, 6);
    tube.tube(V(Math.cos(a1) * 1.85, 0.55, Math.sin(a1) * 1.85), V(Math.cos(a0) * 1.7, top, Math.sin(a0) * 1.7), 0.07, M.scopeB, 6);
  }
  tube.lathe([[1.6, 0], [1.9, 0], [1.9, 0.6], [1.6, 0.6], [1.6, 0]], M.scopeW, 0, top - 0.1, 0, 32); // the top ring
  tube.lathe([[1.62, 0], [1.75, 0], [1.75, 2.0], [1.62, 2.0], [1.62, 0]], M.scopeB, 0, top + 0.5, 0, 32); // light baffle
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; tube.box(1.4, 0.25, 0.03, M.scopeB, Math.cos(a) * 0.95, top + 0.25, Math.sin(a) * 0.95, -a); } // spider vanes
  tube.cyl(0.55, 0.55, 0.8, M.scopeW, 0, top + 0.1, 0, 20); // the secondary mirror housing
  tube.cyl(0.4, 0.4, 1.6, M.scopeB, 0, 0.5, 0, 16); // the central baffle
  tube.box(0.9, 0.9, 0.7, K.gold, 0, -2.6, 0); // an instrument under the cell, in its foil
  tube.box(0.3, 0.2, 0.3, M.red, 0, -1.9, 1.95); // a status light
  B.solid(0, 0, 4.4, 4.4, 0, FL + 5);

  // ---- circulation: a symmetric plan on the entrance axis (+x, the door from the wing) ----
  // Two straight steel flights, mirrored about the axis, rise along the side walls from the front of the room toward
  // the back and land on the two ends of the ring balcony, which wraps round the back of the drum. On the axis at the
  // back, opposite the door, a steel spiral stands on a round landing off the balcony and climbs to the observing
  // gallery, a full ring at the foot of the dome. Under the balcony: the equipment racks; under the spiral's landing,
  // facing the telescope on the axis, the night assistant's console.
  const CY = FL + 4.2, UY = CY + 4.2; // the balcony and the gallery
  const BR0 = 8.6, BR1 = 10.55, GR0 = 7.9, GR1 = 10.0; // their inner and outer radii
  const XT = -4.0, FZ = 9.2, FLW = 1.1; // the balcony's straight ends (x = XT), where the flights arrive; flight line and width
  const SC = [-7.3, 0], SR = 1.25, PR = 1.6, WR = 1.35; // the spiral's centre and radius, its landing and its well
  const STEEL = { style: 'steel', mat: M.grate, tread: M.grate, rail: M.paint, trim: K.darkAlu };
  const arcPts = (r, a0, a1, cx = 0, cz = 0, step = 0.45) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / step)); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; }); };
  // where a circle round the origin (radius r) meets the circle (c, rho): the angle off the -x axis
  const meet = (r, rho) => Math.acos((r * r + SC[0] * SC[0] - rho * rho) / (2 * r * -SC[0]));
  // a level slab from an outline and an optional hole, polygons of [x, z] in the building's frame
  const slab = (outline, hole, t, mat, yTop) => {
    const sh = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    if (hole) sh.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
    B.add(new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 1 }), mat, 0, yTop - t, 0, 0, -Math.PI / 2);
  };
  // a steel balustrade along a polyline at floor y: posts about every 1.2 m, a top tube, a knee rail and a toe plate,
  // with its collision (from just under the floor, so you can walk under it from below), unless collide is false
  const railRun = (pts, y, { collide = true, fascia = true } = {}) => {
    let acc = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-3) continue;
      if (acc > 1.1) { F.cyl(0.025, 0.025, 1.05, M.paint, x0, y + 0.525, z0, 6); acc = 0; } acc += L;
      F.bar(V(x0, y + 1.05, z0), V(x1, y + 1.05, z1), 0.05, M.paint).bar(V(x0, y + 0.55, z0), V(x1, y + 0.55, z1), 0.03, M.paint).bar(V(x0, y + 0.07, z0), V(x1, y + 0.07, z1), 0.012, K.darkAlu, 0.12);
      if (fascia) F.bar(V(x0, y - 0.2, z0), V(x1, y - 0.2, z1), 0.1, K.darkAlu, 0.3); // the edge beam
      if (collide) B.solid((x0 + x1) / 2, (z0 + z1) / 2, L + 0.06, 0.25, Math.atan2(-(z1 - z0), x1 - x0), y + 1.1, y - 0.25);
    }
    const [xe, ze] = pts[pts.length - 1]; F.cyl(0.025, 0.025, 1.05, M.paint, xe, y + 0.525, ze, 6);
  };

  // -- the ring balcony: a C round the back of the drum, cut square at x = XT, with the spiral's round landing --
  const ti = Math.acos(XT / BR0), to = Math.acos(XT / BR1), zi = BR0 * Math.sin(ti), zo = BR1 * Math.sin(to);
  const pj = meet(BR0, PR), bj = Math.atan2(BR0 * Math.sin(pj), -BR0 * Math.cos(pj) - SC[0]); // the landing meets the balcony's edge
  const innerB = [...arcPts(BR0, 2 * Math.PI - ti, Math.PI + pj), ...arcPts(PR, -bj, bj, SC[0], SC[1], 0.3).slice(1, -1), ...arcPts(BR0, Math.PI - pj, ti)];
  slab([[XT, zi], [XT, zo], ...arcPts(BR1, to, 2 * Math.PI - to), [XT, -zo], [XT, -zi], ...innerB.slice(1, -1)], null, 0.14, M.grate, CY);
  { const NB = 22, d = (2 * Math.PI - 2 * ti) / NB; // the walkable floor, in radial strips, and the square ends
    for (let k = 0; k < NB; k++) { const a = ti + d * (k + 0.5), rm = (BR0 + BR1) / 2, [x, z] = P(rm, a); B.floor(x, z, BR1 - BR0 + 0.1, 2 * BR1 * Math.sin(d / 2) + 0.04, -a, CY, 0.3); }
    const xe = BR1 * Math.cos(ti); for (const s of [-1, 1]) B.floor((XT + xe) / 2 - 0.02, s * (zi + zo) / 2, XT - xe + 0.06, zo - zi + 0.05, 0, CY, 0.3);
    B.floor(SC[0], SC[1], 2.6, 2.9, 0, CY, 0.3); // the landing (only reached through the spiral's cage)
  }
  railRun(innerB, CY);
  B.add(new THREE.RingGeometry(BR0 + 0.05, BR1, 64, 1, ti, 2 * Math.PI - 2 * ti), M.soffit, 0, CY - 0.15, 0, 0, Math.PI / 2); // its soffit
  for (const s of [-1, 1]) railRun([[XT, s * zi], [XT, s * (FZ - FLW / 2 - 0.04)]], CY); // beside the head of each flight
  // the steel columns that carry the landing, and its soffit lights
  for (const s of [-1, 1]) { const a = s * 0.75, x = SC[0] + (PR - 0.2) * Math.cos(a), z = SC[1] + (PR - 0.2) * Math.sin(a); F.cyl(0.09, 0.09, CY - 0.14 - FL, K.steel, x, (CY - 0.14 + FL) / 2, z, 10).box(0.3, 0.05, 0.3, K.darkAlu, x, FL + 0.025, z); B.solid(x, z, 0.2, 0.2, 0, CY - 0.3); }
  // under the balcony: a lining wall with the racks, and its square ends
  { const NB = 12, d = (2 * Math.PI - 2 * ti) / NB;
    for (let k = 0; k < NB; k++) {
      const a = ti + d * (k + 0.5), [q0x, q0z] = P(BR0, ti + d * k), [q1x, q1z] = P(BR0, ti + d * (k + 1)), tw = 2 * BR0 * Math.sin(d / 2);
      B.wall(q0x, q0z, q1x, q1z, CY - FL - 0.14, 0.2, M.lining, FL, [], { solid: false });
      B.solid((q0x + q1x) / 2, (q0z + q1z) / 2, Math.hypot(q1x - q0x, q1z - q0z) + 0.1, 0.4, Math.atan2(-(q1z - q0z), q1x - q0x), CY - 0.3);
      const [cx, cz] = P(BR0 - 0.11, a); F.box(0.03, 2.2, tw * 0.8, M.rack, cx, FL + 1.3, cz, -a);
      if (k % 2 === 0) { const [lx, lz] = P(BR0 + 0.15, a); F.box(0.05, 0.05, 0.6, M.red, lx, CY - 0.18, lz, -a); }
      else { const [lx, lz] = P((BR0 + BR1) / 2, a); F.box(0.3, 0.04, 1.1, M.cool, lx, CY - 0.17, lz, -a); } // a white soffit light over the racks
    }
    for (const s of [-1, 1]) { const ze = Math.sqrt((R - 0.3) ** 2 - XT * XT); B.wall(XT - 0.1, s * zi, XT - 0.1, s * ze, CY - FL - 0.14, 0.2, M.lining, FL, [], { solid: false }); B.solid(XT - 0.1, s * (zi + ze) / 2, 0.3, ze - zi + 0.1, 0, CY - 0.35); }
  }
  // -- the two flights, mirrored about the axis, each from the front of the room up to an end of the balcony --
  for (const s of [-1, 1]) {
    const L = Math.round((CY - FL) / 0.18) * 0.29;
    B.staircase({ ...STEEL, plan: 'straight', x: XT + L, z: s * FZ, ry: -Math.PI / 2, y0: FL, y1: CY, w: FLW, sides: ['rail', 'rail'] });
  }

  // -- the observing gallery: a full ring at the foot of the dome, at the height of the telescope's axes, with the
  // spiral's well cut out of it at the back --
  const wj = meet(GR0, WR), wb = Math.atan2(GR0 * Math.sin(wj), -GR0 * Math.cos(wj) - SC[0]);
  const wellArc = arcPts(WR, wb, -wb + 2 * Math.PI, SC[0], SC[1], 0.25); // the far side of the well, round from +z to -z
  const innerG = [...arcPts(GR0, Math.PI + wj - 2 * Math.PI, Math.PI - wj), ...wellArc.slice(1)]; // closed loop, starting at -z of the well
  slab(arcPts(GR1, 0, 2 * Math.PI).slice(0, -1), innerG.slice(0, -1), 0.14, M.grate, UY);
  { const NG = 72, d = 2 * Math.PI / NG, c = -SC[0];
    const rIn = (a) => { const t = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)), q = c * Math.sin(t); return Math.abs(q) < WR ? Math.max(GR0, c * Math.cos(t) + Math.sqrt(WR * WR - q * q)) : GR0; };
    for (let k = 0; k < NG; k++) {
      const a = d * (k + 0.5), tw = 2 * GR1 * Math.sin(d / 2) + 0.04;
      let r0 = GR0; for (let j = -4; j <= 4; j++) r0 = Math.max(r0, rIn(a + j * d / 4)); // strips by the well start outside it
      if (r0 > GR0) r0 += 0.03;
      const [x, z] = P((r0 + GR1) / 2, a); B.floor(x, z, GR1 - r0 + 0.1, tw, -a, UY, 0.3);
      // the outer side: the girder, then the dome; a tall solid keeps a low-gravity jump inside
      const [o0x, o0z] = P(GR1 + 0.2, d * k), [o1x, o1z] = P(GR1 + 0.2, d * (k + 1));
      B.solid((o0x + o1x) / 2, (o0z + o1z) / 2, Math.hypot(o1x - o0x, o1z - o0z) + 0.1, 0.3, Math.atan2(-(o1z - o0z), o1x - o0x), TOP + 4, UY - 0.25);
    }
    for (let k = 0; k < 24; k++) { // brackets off the drum, on a regular grid, clear of the spiral; red lights under the edge
      const a = (k + 0.5) / 24 * Math.PI * 2; if (Math.abs(a - Math.PI) < 0.3) continue;
      const [wx, wz] = P(R - 0.32, a), [ix, iz] = P(GR0 + 0.2, a); F.bar(V(wx, UY - 1.5, wz), V(ix, UY - 0.25, iz), 0.08, K.alu);
      if (k % 2 === 1) { const [lx, lz] = P(GR0 + 0.15, a + Math.PI / 24); F.box(0.05, 0.05, 0.6, M.red, lx, UY - 0.18, lz, -a - Math.PI / 24); }
      else { const [lx, lz] = P((GR0 + GR1) / 2, a); F.box(0.3, 0.04, 1.0, M.cool, lx, UY - 0.17, lz, -a); } // white soffit lights under the gallery
    }
  }
  B.add(new THREE.RingGeometry(GR0 + 0.05, GR1, 96, 1, -Math.PI + 0.6, 2 * Math.PI - 1.2), M.soffit, 0, UY - 0.15, 0, 0, Math.PI / 2); // the gallery's soffit, clear of the spiral's well
  // the gallery's inner balustrade, round the well too except where the spiral comes out (the spiral's cage is the
  // collision round the well)
  { const ring = innerG.slice(0, innerG.length - wellArc.length + 1), gap = 0.5;
    railRun(ring, UY);
    const wa = wellArc.filter(([x, z]) => Math.abs(Math.atan2(z - SC[1], -(x - SC[0]))) > gap);
    const i = wa.findIndex(([x, z], j) => j > 0 && Math.sign(z - SC[1]) !== Math.sign(wa[j - 1][1] - SC[1]));
    railRun(wa.slice(0, i), UY, { collide: false }); railRun(wa.slice(i), UY, { collide: false });
  }
  // -- the spiral, balcony to gallery: in and out on its outer side (toward the back wall), a turn and a bit --
  B.staircase({ ...STEEL, plan: 'spiral', x: SC[0], z: SC[1], y0: CY, y1: UY, r: SR, a0: Math.PI - 0.3, dir: 1, stepAngle: (2 * Math.PI + 0.6) / Math.round((UY - CY) / 0.18) });
  { // a landing plate at its head, level with the gallery, so you step off the last tread onto the floor
    const am = Math.PI + 0.12, cx = SC[0] + 0.95 * Math.cos(am), cz = SC[1] + 0.95 * Math.sin(am);
    F.box(1.0, 0.05, 0.5, M.grate, cx, UY - 0.025, cz, -am); B.floor(cx, cz, 1.0, 0.5, -am, UY, 0.1);
  }

  for (const a of [Math.PI, Math.PI / 3, -Math.PI / 3]) { const [x, z] = P(9.9, a); B.light(x, UY + 3.4, z, 0xff3a22, 28, 7, 14, 0.08); } // red lamps over the gallery
  // red floor lights round the pier, and the night assistant's console on the axis, under the landing, facing the telescope
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, [x, z] = P(3.3, a); F.box(0.3, 0.04, 0.12, M.red, x, FL + 0.02, z, -a); }
  { const c = F.sub(-4.7, FL, 0, -Math.PI / 2); c.box(1.6, 0.9, 0.7, K.darkAlu, 0, 0.45, 0).box(1.5, 0.05, 0.45, K.darkAlu, 0, 0.95, 0.4, 0, 0.3).geo(new THREE.PlaneGeometry(1.2, 0.5), M.screen, M4(0, 1.35, -0.25, 0, -0.25)).box(1.3, 0.6, 0.06, M.rubber, 0, 1.35, -0.29, 0, -0.25); }
  B.solid(-4.7, 0, 1.7, 0.9, -Math.PI / 2, FL + 1);
  B.light(-4.0, FL + 6.6, 0, 0xff2a14, 110, 10, 18, 0); // red: the astronomers' night light, on the axis, lighting the spiral
  // white work lights (bright by day, dimmed at night when the red takes over): four under the dome, symmetric about
  // the axis, with their fittings on the girder; one over each side flight; and a ring of floor lights round the pier
  for (const a of [Math.PI / 4, -Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4]) {
    const [x, z] = P(9.3, a); B.light(x, TOP - 1.3, z, 0xeef2ff, 30, 150, 26, 0);
    if (Math.cos(a) > 0) { const [lx, lz] = P(8.4, a); B.light(lx, UY - 1.3, lz, 0xeef2ff, 10, 45, 14, 0); } // and under the gallery over the entrance
    F.box(0.5, 0.12, 0.9, K.darkAlu, x, TOP - 1.12, z, -a).box(0.42, 0.03, 0.8, M.cool, x, TOP - 1.2, z, -a);
  }
  { const L = Math.round((CY - FL) / 0.18) * 0.29;
    for (const s of [-1, 1]) { const x = XT + L / 2, z = s * (Math.sqrt((R - 0.3) ** 2 - x * x) - 0.25);
      B.light(x, CY + 1.4, z - s * 0.4, 0xfff0dc, 14, 40, 12, 0); F.box(1.4, 0.08, 0.16, M.cool, x, CY + 1.4, z, Math.PI / 2 - Math.atan2(z, x)); } }
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2, [x, z] = P(3.0, a); F.box(0.34, 0.1, 0.22, K.darkAlu, x, FL + 0.05, z, -a).box(0.26, 0.02, 0.15, M.cool, x, FL + 0.11, z, -a); }
  vcircle(0, 0, 13.2, TOP + 12);

  // ---- the control and lab wing ----
  const WX0 = 9.0, WX1 = 26.35, WZ = 5.85, WH = 3.7, RT = FL + WH;
  const FW = [[11.75, 1.7], [14.15, 1.7], [16.55, 1.7], [25.0, 1.3]], BW = [[11.55, 1.7], [13.95, 1.7], [19.6, 1.3], [21.95, 1.3], [24.25, 1.3]];
  const win = (u, w) => ({ u, w, h: 1.1, y0: 1.05, type: 'flat' }), DOOR = { u: 22 - WX0, w: 1.5, h: 2.3, type: 'flat' };
  B.wall(WX0, WZ, WX1, WZ, WH, 0.3, M.clad, FL, [...FW.map(([x, w]) => win(x - WX0, w)), DOOR]);
  B.wall(WX1, -WZ, WX0, -WZ, WH, 0.3, M.clad, FL, BW.map(([x, w]) => win(WX1 - x, w)));
  B.wall(WX1, WZ + 0.15, WX1, -WZ - 0.15, WH, 0.3, M.clad, FL, [win(WZ + 0.15, 2.4)]);
  // inner linings (light panels) and the glazing
  const LI = 0.19;
  B.wall(WX0, WZ - LI, WX1 - LI, WZ - LI, WH - 0.35, 0.08, K.white, FL, [...FW.map(([x, w]) => win(x - WX0, w)), DOOR], { solid: false });
  B.wall(WX1 - LI, -WZ + LI, WX0, -WZ + LI, WH - 0.35, 0.08, K.white, FL, BW.map(([x, w]) => win(WX1 - LI - x, w)), { solid: false });
  B.wall(WX1 - LI, WZ - LI, WX1 - LI, -WZ + LI, WH - 0.35, 0.08, K.white, FL, [win(WZ - LI, 2.4)], { solid: false });
  for (const [x, w] of FW) F.box(w, 1.1, 0.04, M.glassT, x, FL + 1.6, WZ).box(w + 0.3, 0.12, 0.25, K.darkAlu, x, FL + 1.0, WZ + 0.12).box(w + 0.3, 0.12, 0.25, K.darkAlu, x, FL + 2.21, WZ + 0.12);
  for (const [x, w] of BW) F.box(w, 1.1, 0.04, M.glassT, x, FL + 1.6, -WZ).box(w + 0.3, 0.12, 0.25, K.darkAlu, x, FL + 1.0, -WZ - 0.12).box(w + 0.3, 0.12, 0.25, K.darkAlu, x, FL + 2.21, -WZ - 0.12);
  F.box(0.04, 1.1, 2.4, M.glassT, WX1, FL + 1.6, 0);
  // partition between the control room and the lab, with a doorway
  B.wall(18.2, -WZ, 18.2, WZ, WH - 0.35, 0.16, K.white, FL, [{ u: 1.7, w: 1.3, h: 2.3, type: 'flat' }]);
  // roof: slab, parapet, plant, ceiling
  B.box(17.9, 0.45, 12.6, M.clad, 17.7, RT - 0.05, 0);
  B.box(17.2, 0.08, 11.4, K.white, 17.7, RT - 0.42, 0);
  for (const z of [-WZ - 0.1, WZ + 0.1]) B.box(17.8, 0.5, 0.25, K.alu, 17.75, RT + 0.35, z);
  B.box(0.25, 0.5, 12.0, K.alu, WX1 + 0.1, RT + 0.35, 0);
  B.box(3.2, 1.3, 2.2, K.white, 21.5, RT + 0.4, -2.5).box(3.0, 0.1, 2.0, K.darkAlu, 21.5, RT + 1.7, -2.5);
  for (let i = 0; i < 3; i++) B.cyl(0.4, 0.4, 0.3, K.darkAlu, 20.6 + i * 0.9, RT + 1.8, -2.5, 16);
  B.box(2.0, 0.9, 1.4, K.gold, 14.2, RT + 0.4, -3.5);
  // a communications mast with a small dish, aimed at the same sky
  F.cyl(0.12, 0.16, 6, K.alu, 24.6, RT + 3.4, 3.6, 8).cyl(0.35, 0.35, 0.4, K.darkAlu, 24.6, RT + 6.4, 3.6, 12);
  { const md = F.sub(24.6, RT + 6.6, 3.6, SKY_AZ - RY, Math.PI / 2 - SKY_EL); md.geo(dishGeo(1.1, 0.5, 6, 24, 0, 6, 2), M.panel, M4(0, 0.25, 0)); md.tube(V(0, 0.25, 0), V(0, 0.95, 0), 0.03, K.alu); md.box(0.12, 0.12, 0.12, K.darkAlu, 0, 0.98, 0); }
  // control room: two rows of desks facing a wall of screens
  for (const dx of [12.3, 15.0]) {
    B.box(0.85, 0.06, 5.0, K.white, dx, FL + 0.72, 1.4).box(0.75, 0.7, 0.06, K.darkAlu, dx, FL + 0.02, -1.05).box(0.75, 0.7, 0.06, K.darkAlu, dx, FL + 0.02, 3.85);
    B.box(0.05, 0.4, 4.9, K.darkAlu, dx - 0.35, FL + 0.3, 1.4);
    for (let i = 0; i < 4; i++) {
      const z = -0.28 + i * 1.12;
      F.box(0.05, 0.42, 0.68, M.rubber, dx + 0.3, FL + 1.06, z).geo(new THREE.PlaneGeometry(0.62, 0.38), M.screen, M4(dx + 0.27, FL + 1.06, z, -Math.PI / 2));
      F.box(0.08, 0.3, 0.08, M.rubber, dx + 0.33, FL + 0.84, z).box(0.14, 0.02, 0.4, M.rubber, dx - 0.15, FL + 0.76, z);
      if (i % 2 === 0) F.cyl(0.25, 0.25, 0.08, M.rubber, dx - 0.75, FL + 0.48, z + 0.56, 10).box(0.06, 0.5, 0.45, M.rubber, dx - 1.0, FL + 0.8, z + 0.56).cyl(0.04, 0.04, 0.42, K.steel, dx - 0.75, FL + 0.23, z + 0.56, 6);
    }
    F.box(0.04, 0.03, 4.8, M.amber, dx - 0.42, FL + 0.69, 1.4);
    B.solid(dx, 1.4, 0.9, 5.0, 0, FL + 0.8);
  }
  for (const z of [-1.7, 0.7, 3.1]) F.box(0.08, 1.3, 2.2, M.rubber, 18.06, FL + 2.15, z).geo(new THREE.PlaneGeometry(2.05, 1.18), M.screen, M4(18.0, FL + 2.15, z, -Math.PI / 2));
  // ceiling light strips: amber in the control room, red in the lab
  for (const x of [11.0, 13.7, 16.4]) F.box(0.18, 0.04, 9.6, M.amber, x, RT - 0.47, 0);
  for (const x of [20.4, 24.0]) F.box(0.18, 0.04, 9.6, M.red, x, RT - 0.47, 0);
  // the lab: a bench with a camera and a spare mirror, racks, suits by the airlock
  B.box(6.0, 0.06, 1.0, K.white, 22.4, FL + 0.88, -5.1).box(6.0, 0.85, 0.06, K.darkAlu, 22.4, FL, -4.62);
  F.cyl(0.35, 0.35, 0.8, K.darkAlu, 20.6, FL + 1.3, -5.1, 20, false, Math.PI / 2).cyl(0.36, 0.36, 0.1, K.gold, 20.6, FL + 1.3, -4.65, 20, false, Math.PI / 2);
  F.cyl(0.75, 0.75, 0.16, M.mirror, 23.4, FL + 1.02, -5.1, 32).box(1.0, 0.3, 0.6, K.steel, 25.0, FL + 1.06, -5.2);
  for (const z of [-3.6, -2.3, 2.4, 3.7]) F.box(0.7, 2.4, 1.3, M.rubber, 25.85, FL + 1.2, z).geo(new THREE.PlaneGeometry(1.2, 2.2), M.rack, M4(25.49, FL + 1.2, z, -Math.PI / 2));
  B.solid(22.4, -5.1, 6, 1.1, 0, FL + 1).solid(25.85, -2.95, 0.8, 2.8, 0, FL + 2.5).solid(25.85, 3.05, 0.8, 2.8, 0, FL + 2.5);
  for (const x of [19.3, 20.3]) {
    F.cyl(0.25, 0.25, 1.0, K.white, x, FL + 1.6, 5.2, 12).geo(new THREE.SphereGeometry(0.22, 14, 10), K.white, M4(x, FL + 2.3, 5.2)).geo(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI), K.gold, M4(x, FL + 2.3, 5.12, Math.PI));
    for (const s of [-1, 1]) F.cyl(0.09, 0.11, 0.8, K.white, x + s * 0.33, FL + 1.55, 5.2, 8).cyl(0.11, 0.12, 1.0, K.white, x + s * 0.12, FL + 0.6, 5.2, 8);
    F.box(0.5, 0.6, 0.25, K.white, x, FL + 1.75, 5.5).cyl(0.06, 0.06, 2.2, K.darkAlu, x, FL + 1.1, 5.62, 6);
  }
  B.solid(19.8, 5.25, 2.2, 0.8, 0, FL + 2.5);
  B.zone((WX0 + WX1) / 2 + 0.2, 0, WX1 - WX0 - 0.6, WZ * 2 - 0.3, RT - 0.45, 0, 'Control room');
  B.light(14.0, RT - 0.9, 1.0, 0xff9a48, 9, 3, 10, 0); // amber, the control room
  B.light(22.5, RT - 0.9, 1.5, 0xff3a22, 5, 1.5, 8, 0); // dim red, the lab and the airlock
  vcircle(14.5, 0, 7.2, RT + 2); vcircle(22, 0, 7.2, RT + 2);

  // ---- the airlock: a foil-wrapped vestibule with an outer hatch, open ----
  const AX0 = 20.55, AX1 = 23.45, AZ1 = 9.7, AH = 3.0;
  B.wall(AX0, WZ, AX0, AZ1, AH, 0.3, MAT.silver, FL);
  B.wall(AX1, AZ1, AX1, WZ, AH, 0.3, MAT.silver, FL);
  B.wall(AX0 - 0.15, AZ1, AX1 + 0.15, AZ1, AH, 0.3, MAT.silver, FL, [{ u: 1.6, w: 1.4, h: 2.25, type: 'flat' }]);
  B.box(3.5, 0.4, 4.3, M.clad, 22, FL + AH, 7.8).box(2.8, 0.05, 3.6, K.white, 22, FL + AH - 0.05, 7.8);
  F.box(0.05, 0.05, 3.2, M.red, 22, FL + AH - 0.08, 7.8);
  for (const z of [AZ1 + 0.17, WZ + 0.17]) F.box(0.22, 2.55, 0.12, K.darkAlu, 21.2, FL + 1.27, z).box(0.22, 2.55, 0.12, K.darkAlu, 22.8, FL + 1.27, z).box(1.82, 0.22, 0.12, K.darkAlu, 22, FL + 2.45, z);
  { const px = 22.75, pz = AZ1 + 0.3, dx = -0.17, dz = 0.985, ry = Math.atan2(-dz, dx); // the outer hatch, swung open
    F.box(1.38, 2.2, 0.12, K.alu, px + dx * 0.7, FL + 1.12, pz + dz * 0.7, ry);
    F.sub(px + dx * 0.7, FL + 1.65, pz + dz * 0.7, ry).cyl(0.18, 0.18, 0.15, K.glass, 0, 0, 0, 16, false, Math.PI / 2).cyl(0.06, 0.06, 0.3, K.darkAlu, 0.45, -0.5, 0.1, 8, false, 0, Math.PI / 2); }
  F.box(0.4, 0.25, 0.1, M.amber, 22, FL + 2.85, AZ1 + 0.2);
  B.zone(22, 7.75, AX1 - AX0 - 0.3, AZ1 - WZ - 0.1, FL + AH - 0.1, 0, 'Airlock');
  // the drum's zones come after the wing's, so the wing wins where they overlap by the doorway
  for (const a of [0, 45, 90, 135]) { B.zone(0, 0, 20.4, 8.0, TOP + 9.5, a * D2R, 'Telescope room'); ctx.zones[ctx.zones.length - 1].cam = 6; }
  // steps down to the ground: a concrete threshold outside the hatch, then a straight steel flight on the door's axis
  { const z0 = AZ1 + 0.5, g = Math.min(...[0, 0.6, 1.2, 1.8, 2.4].map((d) => gl(22, z0 + d))), n = Math.max(2, Math.round((FL - g) / 0.18)), L = n * 0.29;
    B.box(2.4, FL - g + 0.2, 0.5, K.concrete, 22, g - 0.2, AZ1 + 0.25); B.floor(22, AZ1 + 0.25, 2.4, 0.5, 0, FL);
    B.staircase({ plan: 'straight', style: 'steel', mat: M.grate, tread: M.grate, rail: M.paint, trim: K.darkAlu, x: 22, z: z0 + L, ry: Math.PI, y0: g, y1: FL, w: 1.6, sides: ['rail', 'rail'] });
  }
  { const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.65), label('THE OBSERVATORY', { w: 1024, h: 128, size: 82, color: '#1c1f24' })); sign.position.set(14.6, FL + 3.05, WZ + 0.17); B.plain(sign); }

  // ---- radiators behind the wing: vertical panels edge-on to the sun, coolant lines to the wing ----
  for (const x of [13.4, 18.0, 22.6]) {
    const g = gl(x, -12.5);
    F.geo(new THREE.PlaneGeometry(4.0, 2.4), MAT.rad, M4(x, g + 2.3, -12.5)).box(4.15, 0.12, 0.12, K.alu, x, g + 1.08, -12.5).box(4.15, 0.12, 0.12, K.alu, x, g + 3.52, -12.5);
    for (const s of [-1, 1]) F.box(0.14, 3.6, 0.14, K.alu, x + s * 2.05, g + 1.8, -12.5).box(0.12, 0.12, 1.6, K.alu, x + s * 2.05, g + 0.06, -12.5);
    for (const [s, m] of [[-1, K.darkAlu], [1, K.gold]]) F.tube(V(x + s * 1.9, g + 1.1, -12.4), V(x + s * 1.9, g + 0.45, -12.4), 0.06, m).tube(V(x + s * 1.9, g + 0.45, -12.4), V(x + s * 1.9, gl(x + s * 1.9, -7) + 0.45, -6.0), 0.06, m);
    B.solid(x, -12.5, 4.4, 0.4, 0, g + 4);
  }
  // ---- cable runs: a tray on posts from the wing toward the Array, and one from the drum to the power unit ----
  const tray = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, g = gl(x, z); F.box(0.1, 1.2 - g, 0.1, K.darkAlu, x, (g + 0.4) / 2, z); }
    F.bar(V(x0, 0.8, z0), V(x1, 0.8, z1), 0.5, K.alu, 0.08).bar(V(x0, 0.89, z0), V(x1, 0.89, z1), 0.36, M.cable, 0.1); };
  tray(WX1 + 0.2, -3.5, 46, -3.5);
  tray(-6.0, -9.2, -15.5, -15.0);
  { const g = gl(46.9, -3.5); F.box(1.4, 2.2 - g, 0.9, K.white, 46.9, (1.8 + g - 0.4) / 2, -3.5).box(1.5, 0.08, 1.0, K.darkAlu, 46.9, 1.84, -3.5).box(0.3, 0.12, 0.05, M.amber, 46.9, 1.45, -3.03); B.solid(46.9, -3.5, 1.4, 0.9, 0, 2); }
  { const g = gl(-17.5, -16.5), pu = F.sub(-17.5, 0, -16.5, 0.55);
    pu.box(4.0, 2.9 - g, 3.0, MAT.gold, 0, (2.4 + g - 0.5) / 2, 0).box(4.2, 0.12, 3.2, K.darkAlu, 0, 2.46, 0);
    for (let i = 0; i < 5; i++) pu.geo(new THREE.PlaneGeometry(2.6, 1.4), MAT.rad, M4((i - 2) * 0.7, 3.3, 0, Math.PI / 2));
    B.solid(-17.5, -16.5, 4.2, 3.2, 0.55, 3.5); vcircle(-17.5, -16.5, 3.0, 4); }

  // ---- the rover pad: a levelled slab with painted marks, edge lights and a floodlight mast ----
  { const PX = 6, PZ = 22, PW = 12;
    let hiP = -1e9, loP = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = gl(PX + i * PW / 2, PZ + j * PW / 2); hiP = Math.max(hiP, g); loP = Math.min(loP, g); }
    const top = hiP + 0.15;
    B.box(PW, top - loP + 0.5, PW, K.concrete, PX, loP - 0.5, PZ); B.floor(PX, PZ, PW, PW, 0, top);
    for (const s of [-1, 1]) F.box(PW - 1, 0.02, 0.18, M.padPaint, PX, top + 0.01, PZ + s * (PW / 2 - 0.6)).box(0.18, 0.02, PW - 1, M.padPaint, PX + s * (PW / 2 - 0.6), top + 0.01, PZ);
    F.box(4.5, 0.02, 0.25, M.paint, PX, top + 0.01, PZ).box(0.25, 0.02, 4.5, M.paint, PX, top + 0.01, PZ);
    for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) F.box(0.2, 0.15, 0.2, M.amber, PX + i * (PW / 2 - 0.15), top + 0.07, PZ + j * (PW / 2 - 0.15));
    // a charging post with its cable reel
    F.box(0.6, 1.4, 0.4, K.white, PX - PW / 2 + 0.6, top + 0.7, PZ - 3).box(0.3, 0.12, 0.05, M.amber, PX - PW / 2 + 0.6, top + 1.2, PZ - 2.78).cyl(0.3, 0.3, 0.2, M.rubber, PX - PW / 2 + 0.6, top + 0.9, PZ - 2.68, 16, false, Math.PI / 2);
    B.solid(PX - PW / 2 + 0.6, PZ - 3, 0.6, 0.4, 0, top + 1.5);
    // the floodlight mast: the one outdoor lamp, hard and white, with no air to soften it
    const mx = PX + PW / 2 + 1.2, mz = PZ - PW / 2 - 1.0, mg = gl(mx, mz);
    F.cyl(0.12, 0.18, 8.5, K.alu, mx, mg + 4.25, mz, 10).box(1.4, 0.35, 0.5, K.darkAlu, mx - 0.3, mg + 8.4, mz + 0.2, 0.7).box(1.2, 0.05, 0.4, M.flood, mx - 0.3, mg + 8.21, mz + 0.2, 0.7);
    F.box(0.5, 0.6, 0.3, K.white, mx, mg + 1.3, mz + 0.16);
    B.solid(mx, mz, 0.5, 0.5, 0, mg + 9);
    { const sp = new THREE.SpotLight(0xfff1e0, 0, 42, 0.62, 0.35, 2); sp.position.set(mx - 0.5, mg + 8.1, mz + 0.4); sp.target.position.set(PX + 1, top, PZ + 1); B.group.add(sp, sp.target); ctx.lamps.push({ light: sp, night: 900, day: 0 }); }
  }
  F.box(0.3, 0.2, 0.15, M.amber, WX1 - 0.5, FL + 3.0, WZ + 0.2);
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2, [x, z] = P(R + 0.4, a); F.box(0.18, 0.18, 0.18, M.red, x, TOP + 0.1, z); } // markers round the dome
  B.done();
}

// =====================================================================================================
// The Array: six steerable radio dishes on a Y (three arms of two), round a correlator and control building.
// Walkways, cable trenches and bollard lights run out along the arms; every dish points at the same patch of sky.
// =====================================================================================================
const ARRAY_C = [124, -178], ARRAY_ARMS = [298, 58, 178].map((d) => d * D2R), ARRAY_R = [32, 60], ARRAY_RY = -10 * D2R;
function array(ctx, kit, K, M) {
  const [cx, cz] = ARRAY_C, dishes = [];
  ARRAY_ARMS.forEach((a, k) => ARRAY_R.forEach((r, j) => dishes.push({ x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, a, r, n: k * 2 + j + 1 })));
  for (const d of dishes) arrayDish(ctx, kit, K, M, d);
  arrayHouse(ctx, kit, K, M);
  arraySite(ctx, kit, K, M);
}

// a steel railing in a sub-frame Fr (posts, a top tube, a knee rail and a toe plate); its collision goes to the
// building frame through toB (a point in Fr's plane -> [x, z] in the building), from just under the floor y
function arrayRail(B, Fr, M, K, toB, x0, z0, x1, z1, y) {
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return;
  const n = Math.max(1, Math.ceil(L / 1.2));
  for (let i = 0; i <= n; i++) { const t = i / n; Fr.cyl(0.028, 0.028, 1.08, M.paint, x0 + (x1 - x0) * t, y + 0.54, z0 + (z1 - z0) * t, 6); }
  Fr.tube(V(x0, y + 1.08, z0), V(x1, y + 1.08, z1), 0.028, M.paint, 6, false).tube(V(x0, y + 0.55, z0), V(x1, y + 0.55, z1), 0.018, M.paint, 5);
  Fr.bar(V(x0, y + 0.07, z0), V(x1, y + 0.07, z1), 0.012, K.darkAlu, 0.12);
  const [a0, b0] = toB(x0, z0), [a1, b1] = toB(x1, z1);
  B.solid((a0 + a1) / 2, (b0 + b1) / 2, L + 0.08, 0.25, Math.atan2(-(b1 - b0), a1 - a0), y + 1.1, y - 0.25);
}

// ---- one dish: a concrete pedestal with a service platform and its stair; an azimuth bearing and a turning yoke
// with a deck reached by a ship's ladder; a 13 m paraboloid on a radial backing truss; a prime-focus feed on a
// quadrupod. Its local +z faces the middle of the array (where its stair comes down to the walkway) ----
function arrayDish(ctx, kit, K, M, d) {
  const RY = d.a + Math.PI, cs = Math.cos(RY), sn = Math.sin(RY);
  const toW = (lx, lz) => [d.x + lx * cs + lz * sn, d.z - lx * sn + lz * cs];
  let lo = 1e9; for (let k = 0; k < 8; k++) lo = Math.min(lo, ctx.at(...toW(Math.cos(k * Math.PI / 4) * 4.4, Math.sin(k * Math.PI / 4) * 4.4)));
  const by = lo, B = kit.building(d.x, d.z, RY, by), F = frame(B);
  const gl = (lx, lz) => ctx.at(...toW(lx, lz)) - by;
  const DR = 6.6, FO = 5.0, H = 11.8, v0 = 1.7, zf = (r) => v0 + r * r / (4 * FO); // dish radius, focal length, elevation axis, vertex ahead of the axis
  const PAD = 0.25, PED = 7.2, TT = 7.8, DECK = 8.3, PH = 4.8, PR0 = 2.0, PR1 = 4.3; // pad top, pedestal top, turntable top, yoke deck, platform

  // ---- foundation, pedestal, door ----
  F.cyl(4.4, 4.55, 1.2, K.concrete, 0, PAD - 0.6, 0, 8);
  for (let k = 0; k < 4; k++) B.floor(0, 0, 8.1, 3.36, Math.PI / 8 + k * Math.PI / 4, PAD); // the octagonal pad, as four strips
  F.cyl(2.35, 2.45, 0.35, K.concrete, 0, PAD + 0.175, 0, 24);
  F.cyl(1.72, 2.02, PED - PAD - 0.35, K.concrete, 0, (PED + PAD + 0.35) / 2, 0, 28);
  F.cyl(1.93, 1.93, 0.14, K.darkAlu, 0, PH - 1.25, 0, 28); // a band where the platform brackets bolt on
  { const rD = 1.99; // the door on the -x side, its frame and lamp
    F.box(0.12, 2.15, 1.05, K.darkAlu, -rD, PAD + 0.35 + 1.07, 0).box(0.16, 0.12, 1.25, K.alu, -rD - 0.02, PAD + 2.57, 0).box(0.1, 0.12, 0.3, M.amber, -rD - 0.05, PAD + 2.75, 0);
    F.cyl(0.035, 0.035, 0.22, K.alu, -rD - 0.09, PAD + 1.45, 0.35, 6); }
  { const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), label('A' + d.n, { w: 256, h: 128, size: 104, color: '#23262b' })); lab.position.set(0.25, PH + 0.9, 1.8); lab.rotation.x = -0.05; B.plain(lab); }
  // cable entry: a junction box at the pedestal's foot, toward the trench
  F.box(0.9, 0.9, 0.5, K.white, 1.6, PAD + 0.45 + 0.35, 2.3, -0.6).box(0.25, 0.1, 0.05, M.amber, 1.74, PAD + 1.1, 2.52, -0.6);
  B.solid(1.6, 2.3, 0.9, 0.5, -0.6, PAD + 1.25);
  // azimuth bearing housing on the pedestal top
  F.cyl(2.1, 2.1, TT - PED, M.scopeW, 0, (PED + TT) / 2, 0, 36).cyl(2.16, 2.16, 0.1, K.darkAlu, 0, TT - 0.05, 0, 36);
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; F.box(0.5, 0.7, 0.5, K.darkAlu, Math.cos(a) * 1.95, PED - 0.3, Math.sin(a) * 1.95, -a); } // azimuth drive motors

  // ---- the service platform round the pedestal, and its steel stair (rising toward -z, from the walkway) ----
  const NS = 16, da = Math.PI * 2 / NS;
  for (let k = 0; k < NS; k++) {
    const a = k * da, c = Math.cos(a), s = Math.sin(a), rm = (PR0 + PR1) / 2, tw = 2 * PR1 * Math.sin(da / 2) + 0.04;
    F.box(PR1 - PR0, 0.1, tw, M.grate, c * rm, PH - 0.05, s * rm, -a); B.floor(c * rm, s * rm, PR1 - PR0 + 0.1, tw, -a, PH, 0.3);
    const r1 = PR1 - 0.05, x0 = Math.cos(a - da / 2) * r1, z0 = Math.sin(a - da / 2) * r1, x1 = Math.cos(a + da / 2) * r1, z1 = Math.sin(a + da / 2) * r1;
    F.bar(V(x0, PH - 0.22, z0), V(x1, PH - 0.22, z1), 0.1, K.darkAlu, 0.3);
    if (k !== 4) arrayRail(B, F, M, K, (x, z) => [x, z], x0, z0, x1, z1, PH);
    if (k % 2 === 0) F.bar(V(c * 1.9, PH - 1.25, s * 1.9), V(c * (PR1 - 0.15), PH - 0.3, s * (PR1 - 0.15)), 0.1, K.alu); // brackets
    if (k % 4 === 2) F.box(0.12, 0.06, 0.12, M.amber, c * (PR1 - 0.2), PH + 0.03, s * (PR1 - 0.2));
  }
  const nS = Math.round((PH - gl(0, PR1 + 7.8)) / 0.18), zFoot = PR1 - 0.02 + nS * 0.29;
  B.staircase({ plan: 'straight', style: 'steel', mat: M.grate, tread: M.grate, rail: M.paint, trim: K.darkAlu, x: 0, z: zFoot, ry: Math.PI, y0: gl(0, zFoot), y1: PH, w: 1.1, sides: ['rail', 'rail'] });
  // the pedestal: an octagon (four strips), so the platform and the ladder round it stay walkable
  for (let k = 0; k < 4; k++) B.solid(0, 0, 3.9, 3.9 * Math.tan(Math.PI / 8), k * Math.PI / 4, PH - 0.2).solid(0, 0, 3.6, 3.6 * Math.tan(Math.PI / 8), k * Math.PI / 4, TT, PH - 0.4);
  B.vehicleCircle(4.6, 14);

  // ---- the yoke: a traverse on the turntable, two tapered arms, the elevation bearings and drives ----
  const th = SKY_AZ - RY, ct = Math.cos(th), st = Math.sin(th);
  const azB = (x, z) => [x * ct + z * st, -x * st + z * ct]; // the yoke's frame -> the building's
  const Az = F.sub(0, 0, 0, th);
  Az.box(6.7, DECK - 0.04 - TT, 2.9, M.scopeW, 0, (TT + DECK - 0.04) / 2, 0).box(5.1, 0.04, 2.8, M.grate, 0, DECK - 0.02, 0);
  Az.box(6.8, 0.12, 3.0, K.darkAlu, 0, TT + 0.06, 0);
  const AW = 3.05, hA = H - DECK;
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape([new THREE.Vector2(-1.35, 0), new THREE.Vector2(1.35, 0), new THREE.Vector2(0.8, hA), new THREE.Vector2(-0.8, hA)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: false }); g.translate(0, 0, -0.4); g.rotateY(Math.PI / 2);
    Az.geo(g, M.scopeW, M4(s * AW, DECK - 0.04, 0));
    Az.cyl(0.8, 0.8, 0.9, K.darkAlu, s * (AW + 0.05), H, 0, 24, false, 0, Math.PI / 2).cyl(0.4, 0.4, 0.2, K.steel, s * (AW + 0.55), H, 0, 16, false, 0, Math.PI / 2);
    Az.box(0.5, 0.6, 0.9, K.darkAlu, s * (AW + 0.6), H - 1.2, 0.4); // the encoder box
    Az.box(0.06, hA - 0.4, 0.06, M.paint, s * (AW - 0.43), DECK + hA / 2 - 0.1, 1.15); // a grab rail up each arm
    const [px, pz] = azB(s * AW, 0); B.solid(px, pz, 0.85, 2.75, th, H + 0.8, DECK - 0.3);
    // the elevation drive: a gearbox on the deck under each sector gear
    Az.box(0.6, 0.8, 1.1, K.darkAlu, s * 2.0, DECK + 0.4, 0).cyl(0.22, 0.22, 0.75, K.steel, s * 2.0, DECK + 1.0, 0, 12, false, 0, Math.PI / 2);
    const [gx, gz] = azB(s * 2.0, 0); B.solid(gx, gz, 0.65, 1.15, th, DECK + 1.2, DECK - 0.3);
    // its sector gear, centred on the elevation axis, carried by the dish (spokes to the axle)
    const RS = H - DECK - 1.1, arc = (p) => V(s * 2.0, H - Math.cos(p) * RS, Math.sin(p) * RS);
    for (let j = 0; j < 10; j++) { const p0 = -0.75 + 1.5 * j / 10, p1 = -0.75 + 1.5 * (j + 1) / 10; Az.bar(arc(p0), arc(p1), 0.22, K.darkAlu, 0.3); }
    for (const p of [-0.75, 0, 0.75]) Az.bar(V(s * 2.0, H, 0), arc(p), 0.16, M.scopeW, 0.16);
  }
  // the ship's ladder from the platform to the deck, on the side clear of the stair head and the door
  { let best = null;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [bx, bz] = azB(sx * 1.3, sz * 2.4), a = Math.atan2(bz, bx);
      const clear = Math.min(Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))), Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))));
      if (!best || clear > best.clear) best = { sx, sz, clear }; }
    const { sx, sz } = best, LX = sx * 1.3, zB = sz * 3.2, zT = sz * 1.4, W = 0.9, n = Math.round((DECK - PH) / 0.25);
    for (const o of [-W / 2, W / 2]) {
      Az.bar(V(LX + o, PH, zB), V(LX + o, DECK, zT), 0.06, K.darkAlu, 0.18); // stringers
      Az.tube(V(LX + o, PH + 1.0, zB), V(LX + o, DECK + 1.0, zT), 0.025, M.paint, 6, false); // handrails
      Az.cyl(0.025, 0.025, 1.0, M.paint, LX + o, DECK + 0.5, zT, 6).cyl(0.025, 0.025, 1.0, M.paint, LX + o, PH + 0.5, zB, 6);
    }
    for (let i = 1; i <= n; i++) { const t = i / (n + 1); Az.box(W - 0.06, 0.04, 0.16, M.grate, LX, PH + (DECK - PH) * t, zB + (zT - zB) * t); }
    const [rx, rz] = azB(LX, (zB + zT) / 2); B.ramp(rx, rz, W + 0.7, Math.abs(zT - zB), th + (sz > 0 ? Math.PI : 0), PH, DECK + 0.2, 0.5); // the walking slope is wider than the ladder, so stepping on a little off line (or turning onto it in low gravity) still catches it // a touch above the deck at its head, so the last step is always within reach
    // the deck: its floor, and railings along both long edges (a gap at the ladder's head)
    B.floor(0, 0, 5.1, 2.8, th, DECK, 0.5);
    for (const e of [-1, 1]) { const z = e * 1.38;
      if (e === sz) { arrayRail(B, Az, M, K, azB, -2.6, z, LX - W / 2 - 0.05, z, DECK); arrayRail(B, Az, M, K, azB, LX + W / 2 + 0.05, z, 2.6, z, DECK); }
      else arrayRail(B, Az, M, K, azB, -2.6, z, 2.6, z, DECK); }
  }

  // ---- the reflector, tilted to the target: +y of El is the boresight ----
  const El = Az.sub(0, H, 0, 0, Math.PI / 2 - SKY_EL);
  El.geo(dishGeo(DR, FO, 12, 72, 0.75, 36, 6), M.panel, M4(0, v0, 0));
  El.lathe([[DR - 0.05, 0], [DR + 0.1, 0], [DR + 0.1, 0.18], [DR - 0.05, 0.18]], K.alu, 0, zf(DR) - 0.12, 0, 72); // the rim
  El.lathe([[0.72, 0], [0.72, 0.15], [1.0, 0.15], [1.0, 0]], K.darkAlu, 0, v0 - 0.02, 0, 24);
  El.cyl(1.15, 1.3, 1.9, M.scopeW, 0, v0 - 0.85, 0, 20); // the hub: the vertex room
  El.cyl(0.35, 0.35, 2 * AW - 0.2, K.steel, 0, 0, 0, 16, false, 0, Math.PI / 2); // the elevation axle
  El.box(4.4, 0.9, 1.3, M.scopeW, 0, 0, 0); // its torque tube
  // backing truss: sixteen radial trusses (a top chord under the panels, a straight bottom chord, posts and diagonals)
  // tied by hoops; on the hub, a cone of struts
  const RR = [1.25, 2.6, 3.9, 5.2, DR - 0.1], top = (r) => zf(r) - 0.14, bot = (r) => (v0 - 1.4) + (r - 1.25) / (DR - 1.35) * (zf(DR - 0.1) - 0.45 - (v0 - 1.4));
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), P = (r, y) => V(c * r, y, s * r);
    for (let i = 0; i < RR.length - 1; i++) {
      El.bar(P(RR[i], top(RR[i])), P(RR[i + 1], top(RR[i + 1])), 0.1, M.scopeW, 0.22);
      El.tube(P(RR[i], bot(RR[i])), P(RR[i + 1], top(RR[i + 1]) - 0.08), 0.035, K.alu, 5);
    }
    El.bar(P(RR[0], bot(RR[0])), P(RR[4], bot(RR[4])), 0.12, M.scopeW, 0.12);
    for (const r of RR.slice(0, 4)) El.tube(P(r, bot(r)), P(r, top(r) - 0.1), 0.04, K.alu, 5);
    El.tube(P(1.0, v0 - 1.7), P(RR[0], bot(RR[0])), 0.06, M.scopeW, 6);
  }
  for (const r of RR.slice(1)) El.lathe([[r - 0.06, 0], [r + 0.06, 0], [r + 0.06, 0.12], [r - 0.06, 0.12], [r - 0.06, 0]], M.scopeW, 0, top(r) - 0.2, 0, 48);
  El.lathe([[3.85, 0], [3.97, 0], [3.97, 0.1], [3.85, 0.1], [3.85, 0]], K.alu, 0, bot(3.9) - 0.05, 0, 40);
  // the feed: a corrugated horn at the focus, looking down into the dish, in a receiver box on a quadrupod
  const fy = v0 + FO;
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4, r = DR - 0.45;
    El.tube(V(Math.cos(a) * r, zf(r) - 0.05, Math.sin(a) * r), V(Math.cos(a) * 0.48, fy + 0.25, Math.sin(a) * 0.48), 0.085, M.scopeW, 8);
    El.tube(V(Math.cos(a) * 2.6, zf(2.6) + (fy + 0.25 - zf(2.6)) * 0.36, Math.sin(a) * 2.6), V(Math.cos(a + Math.PI / 2) * 2.6, zf(2.6) + (fy + 0.25 - zf(2.6)) * 0.36, Math.sin(a + Math.PI / 2) * 2.6), 0.03, K.alu, 5); }
  El.tube(V(Math.cos(Math.PI / 4) * (DR - 0.6), zf(DR - 0.6) + 0.12, Math.sin(Math.PI / 4) * (DR - 0.6)), V(Math.cos(Math.PI / 4) * 0.5, fy + 0.4, Math.sin(Math.PI / 4) * 0.5), 0.04, M.cable, 5); // the cable along one leg
  El.box(1.0, 0.9, 1.0, M.scopeW, 0, fy + 0.7, 0).box(1.06, 0.08, 1.06, K.darkAlu, 0, fy + 0.25, 0);
  El.lathe([[0.48, 0], [0.42, 0.05], [0.4, 0.12], [0.34, 0.17], [0.32, 0.24], [0.26, 0.29], [0.24, 0.36], [0.18, 0.41], [0.16, 0.5]], K.alu, 0, fy - 0.3, 0, 20);
  El.box(0.16, 0.16, 0.16, M.red, 0, fy + 1.24, 0);
  B.done();
}

// ---- the correlator and control building: a low insulated block on a plinth. Through the airlock (a foil-lined
// vestibule) into a lobby with the suits and a bench; on the left the control room, glazed on three sides toward the
// dishes, with two rows of consoles; on the right the correlator hall, rows of racks on a raised floor; behind the
// lobby, the power room ----
function arrayHouse(ctx, kit, K, M) {
  const [cx, cz] = ARRAY_C, RY = ARRAY_RY, cs = Math.cos(RY), sn = Math.sin(RY);
  const toW = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
  let hi = -1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) hi = Math.max(hi, ctx.at(...toW(i * 9.6, j * 7.1)));
  for (const [x, z] of [[-0.6, 10.2], [2.6, 10.2]]) hi = Math.max(hi, ctx.at(...toW(x, z)));
  const BY = hi, B = kit.building(cx, cz, RY, BY), F = frame(B);
  const gl = (lx, lz) => ctx.at(...toW(lx, lz)) - BY;
  const FL = 0.6, WH = 4.0, CL = FL + 3.6, X0 = -9, X1 = 9, Z0 = -6.5, Z1 = 6.5, T = 0.3, LI = 0.19;
  const PX = -0.5, HX = 2.5, LZ = 1.0, DZ = 4.0; // partitions: control | lobby & power room | hall; the lobby's back; the side doors
  // ---- plinth and floors ----
  B.box(18.7, FL + 1.2, 13.7, K.concrete, 0, -1.2, 0); B.floor(0, 0, 18.7, 13.7, 0, FL);
  B.box(3.5, FL + 1.2, 3.8, K.concrete, 1, -1.2, 8.3); B.floor(1, 8.3, 3.5, 3.8, 0, FL);
  B.box(X1 - X0 - 0.4, 0.03, Z1 - Z0 - 0.4, M.floor, 0, FL - 0.02, 0);
  B.box(HX - PX - 0.2, 0.03, 3.3, M.floor, 1, FL - 0.02, 8.25);
  // the hall's raised floor: perforated tiles (a grid of dark seams)
  B.box(X1 - HX - 0.5, 0.05, Z1 - Z0 - 0.5, M.grate, (X1 + HX) / 2, FL, 0);
  for (let x = HX + 0.85; x < X1 - 0.3; x += 0.6) F.box(0.02, 0.012, Z1 - Z0 - 0.5, K.darkAlu, x, FL + 0.056, 0);
  for (let z = Z0 + 0.55; z < Z1 - 0.3; z += 0.6) F.box(X1 - HX - 0.5, 0.012, 0.02, K.darkAlu, (X1 + HX) / 2, FL + 0.056, z);

  // ---- outer walls with their windows; linings inside; glazing ----
  const win = (u, w) => ({ u, w, h: 1.35, y0: 0.95, type: 'flat' });
  const WF = [-7.0, -3.6], WW = [-3.8, 0, 3.8]; // control-room windows: front and back (x), west (z)
  const IN = { u: 1 - X0, w: 1.3, h: 2.3, type: 'flat' };
  B.wall(X0 - 0.15, Z1, X1 + 0.15, Z1, WH, T, M.clad, FL, [...WF.map((x) => win(x - X0 + 0.15, 2.0)), { ...IN, u: IN.u + 0.15 }]);
  B.wall(X1 + 0.15, Z0, X0 - 0.15, Z0, WH, T, M.clad, FL, WF.map((x) => win(X1 + 0.15 - x, 2.0)));
  B.wall(X0, Z0, X0, Z1, WH, T, M.clad, FL, WW.map((z) => win(z - Z0, 2.6)));
  B.wall(X1, Z1, X1, Z0, WH, T, M.clad, FL);
  B.wall(X0 + LI, Z1 - LI, X1 - LI, Z1 - LI, CL - FL, 0.08, K.white, FL, [...WF.map((x) => win(x - X0 - LI, 2.0)), { ...IN, u: 1 - X0 - LI }], { solid: false });
  B.wall(X1 - LI, Z0 + LI, X0 + LI, Z0 + LI, CL - FL, 0.08, K.white, FL, WF.map((x) => win(X1 - LI - x, 2.0)), { solid: false });
  B.wall(X0 + LI, Z0 + LI, X0 + LI, Z1 - LI, CL - FL, 0.08, K.white, FL, WW.map((z) => win(z - Z0 - LI, 2.6)), { solid: false });
  B.wall(X1 - LI, Z1 - LI, X1 - LI, Z0 + LI, CL - FL, 0.08, K.white, FL, [], { solid: false });
  const glaze = (x, z, w, alongX) => { const gy = FL + 0.95 + 1.35 / 2;
    if (alongX) F.box(w, 1.35, 0.04, M.glassT, x, gy, z).box(w + 0.3, 0.12, 0.42, K.darkAlu, x, FL + 0.89, z).box(w + 0.3, 0.12, 0.42, K.darkAlu, x, FL + 2.36, z).box(0.08, 1.35, 0.1, K.darkAlu, x, gy, z);
    else F.box(0.04, 1.35, w, M.glassT, x, gy, z).box(0.42, 0.12, w + 0.3, K.darkAlu, x, FL + 0.89, z).box(0.42, 0.12, w + 0.3, K.darkAlu, x, FL + 2.36, z).box(0.1, 1.35, 0.08, K.darkAlu, x, gy, z); };
  for (const x of WF) { glaze(x, Z1, 2.0, true); glaze(x, Z0, 2.0, true); }
  for (const z of WW) glaze(X0, z, 2.6, false);
  // standing seams, a dark plinth band, a foil band under the roof edge
  for (let x = X0 + 1.2; x < X1 - 0.5; x += 1.5) for (const z of [Z1 + 0.17, Z0 - 0.17]) if (!WF.some((w) => Math.abs(x - w) < 1.15) && Math.abs(x - 1) > 1.9) F.box(0.12, WH - 0.1, 0.06, K.alu, x, FL + WH / 2 - 0.05, z);
  for (let z = Z0 + 1.2; z < Z1 - 0.5; z += 1.5) { F.box(0.06, WH - 0.1, 0.12, K.alu, X1 + 0.17, FL + WH / 2 - 0.05, z); if (!WW.some((w) => Math.abs(z - w) < 1.45)) F.box(0.06, WH - 0.1, 0.12, K.alu, X0 - 0.17, FL + WH / 2 - 0.05, z); }
  B.box(X1 - X0 + 0.45, 0.25, Z1 - Z0 + 0.45, K.darkAlu, 0, FL - 0.05, 0);
  // ---- partitions ----
  const door = (u, w = 1.2) => ({ u, w, h: 2.3, type: 'flat' });
  B.wall(PX, Z0 + T / 2, PX, Z1 - T / 2, CL - FL, 0.16, K.white, FL, [door(DZ - Z0 - T / 2)]);
  B.wall(HX, Z0 + T / 2, HX, Z1 - T / 2, CL - FL, 0.16, K.white, FL, [door(DZ - Z0 - T / 2)]);
  B.wall(PX + 0.08, LZ, HX - 0.08, LZ, CL - FL, 0.16, K.white, FL, [door(1 - PX - 0.08, 1.0)]);
  for (const [x, z, ry] of [[PX, DZ, 0], [HX, DZ, 0], [1, LZ, Math.PI / 2]]) { const f = F.sub(x, FL, z, ry); f.box(0.22, 2.42, 0.1, K.darkAlu, 0, 1.21, 0.66).box(0.22, 2.42, 0.1, K.darkAlu, 0, 1.21, -0.66).box(0.22, 0.12, 1.42, K.darkAlu, 0, 2.36, 0); }
  // ---- roof: slab, parapet, ceiling, plant ----
  const RT = FL + WH;
  B.box(X1 - X0 + 0.5, 0.45, Z1 - Z0 + 0.5, M.clad, 0, RT - 0.05, 0);
  B.box(X1 - X0 - 0.4, 0.06, Z1 - Z0 - 0.4, K.white, 0, CL, 0);
  for (const z of [Z0 - 0.12, Z1 + 0.12]) B.box(X1 - X0 + 0.5, 0.55, 0.25, K.alu, 0, RT + 0.4, z);
  for (const x of [X0 - 0.12, X1 + 0.12]) B.box(0.25, 0.55, Z1 - Z0 + 0.5, K.alu, x, RT + 0.4, 0);
  B.box(4.2, 1.5, 2.6, K.white, 5.6, RT + 0.4, -2.0).box(4.0, 0.1, 2.4, K.darkAlu, 5.6, RT + 1.9, -2.0); // the hall's chillers
  for (let i = 0; i < 3; i++) B.cyl(0.55, 0.55, 0.3, K.darkAlu, 4.3 + i * 1.3, RT + 2.0, -2.0, 18);
  for (let i = 0; i < 4; i++) F.geo(new THREE.PlaneGeometry(2.4, 1.3), MAT.rad, M4(3.6 + i * 1.3, RT + 1.3, 3.6, Math.PI / 2)); // radiators
  F.box(5.6, 0.1, 0.1, K.alu, 5.55, RT + 0.62, 3.6).box(5.6, 0.1, 0.1, K.alu, 5.55, RT + 1.98, 3.6);
  B.box(2.0, 0.9, 1.4, K.gold, -5.5, RT + 0.4, -3.2);
  // a mast with the link dish and a red obstruction light
  F.cyl(0.12, 0.16, 7, K.alu, -7.6, RT + 3.9, 4.8, 8).box(0.2, 0.2, 0.2, M.red, -7.6, RT + 7.5, 4.8);
  { const md = F.sub(-7.6, RT + 5.6, 4.8, SKY_AZ - RY, Math.PI / 2 - SKY_EL); md.geo(dishGeo(1.0, 0.45, 6, 24, 0, 6, 2), M.panel, M4(0, 0.2, 0)); md.tube(V(0, 0.2, 0), V(0, 0.85, 0), 0.03, K.alu); md.box(0.12, 0.12, 0.12, K.darkAlu, 0, 0.9, 0); }
  { const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.7), label('THE ARRAY', { w: 640, h: 128, size: 88, color: '#1c1f24' })); sign.position.set(-4.6, FL + 3.25, Z1 + 0.18); B.plain(sign); }

  // ---- the control room: two rows of consoles facing the west windows ----
  const chair = (x, z, ry) => { const c = F.sub(x, FL, z, ry);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; c.box(0.05, 0.04, 0.3, M.rubber, Math.sin(a) * 0.15, 0.06, Math.cos(a) * 0.15, a); }
    c.cyl(0.035, 0.035, 0.36, K.steel, 0, 0.26, 0, 8).box(0.5, 0.08, 0.48, M.rubber, 0, 0.47, 0).box(0.46, 0.55, 0.07, M.rubber, 0, 0.85, -0.25, 0, -0.08)
      .box(0.05, 0.05, 0.3, K.darkAlu, -0.25, 0.68, -0.02).box(0.05, 0.05, 0.3, K.darkAlu, 0.25, 0.68, -0.02);
    B.seat(x, z, FL + 0.51, ry, 'chair'); };
  const consoleRow = (dx, z0, z1, chairs) => { const L = z1 - z0, zm = (z0 + z1) / 2;
    B.box(0.95, 0.05, L, K.white, dx, FL + 0.72, zm).box(0.85, 0.7, 0.06, K.darkAlu, dx, FL + 0.02, z0 + 0.05).box(0.85, 0.7, 0.06, K.darkAlu, dx, FL + 0.02, z1 - 0.05);
    B.box(0.06, 0.66, L - 0.1, K.darkAlu, dx - 0.4, FL + 0.04, zm);
    const n = Math.floor(L / 0.75);
    for (let i = 0; i < n; i++) { const z = z0 + (i + 0.5) * L / n;
      F.box(0.05, 0.44, 0.66, M.rubber, dx - 0.3, FL + 1.08, z, 0, 0, 0).geo(new THREE.PlaneGeometry(0.6, 0.38), M.screen, M4(dx - 0.27, FL + 1.08, z, Math.PI / 2));
      F.box(0.08, 0.28, 0.08, M.rubber, dx - 0.33, FL + 0.76, z).box(0.16, 0.02, 0.42, M.rubber, dx + 0.18, FL + 0.76, z); }
    F.box(0.04, 0.03, L - 0.1, M.amber, dx + 0.47, FL + 0.69, zm);
    B.solid(dx, zm, 0.95, L, 0, FL + 0.8);
    for (const z of chairs) chair(dx + 0.95, z, -Math.PI / 2); };
  consoleRow(-7.3, -3.6, 3.6, [-2.4, 0, 2.4]);
  consoleRow(-4.2, -2.4, 2.4, [-1.2, 1.2]);
  // status screens on the partition behind the operators, and a big one on the back wall between the windows
  for (const z of [-3.2, 0.2]) F.box(0.08, 1.2, 2.3, M.rubber, PX - 0.12, FL + 2.0, z).geo(new THREE.PlaneGeometry(2.15, 1.08), M.screen, M4(PX - 0.17, FL + 2.0, z, -Math.PI / 2));
  F.box(1.3, 1.6, 0.08, M.rubber, -5.3, FL + 1.9, Z0 + LI + 0.06).geo(new THREE.PlaneGeometry(1.2, 1.5), M.screen, M4(-5.3, FL + 1.9, Z0 + LI + 0.11));
  for (const x of [-7.6, -5.2, -2.6]) F.box(0.2, 0.04, 9.8, M.amber, x, CL - 0.03, 0);
  // ---- the correlator hall: two rows of racks either side of a cold aisle, trays over them, chillers at the front ----
  const RK = 12, RZ0 = -5.75;
  for (const [x, face] of [[4.05, 1], [7.45, -1]]) {
    B.box(1.0, 2.2, RK * 0.62, K.darkAlu, x, FL + 0.05, RZ0 + RK * 0.31);
    for (let i = 0; i < RK; i++) F.geo(new THREE.PlaneGeometry(0.56, 2.05), M.rack, M4(x + face * 0.505, FL + 1.15, RZ0 + 0.31 + i * 0.62, face * Math.PI / 2));
    for (let i = 0; i <= RK; i++) F.box(1.02, 2.2, 0.03, K.steel, x, FL + 0.05, RZ0 + i * 0.62);
    F.box(0.5, 0.08, RK * 0.62 + 1.0, K.alu, x, FL + 2.85, RZ0 + RK * 0.31 + 0.5).box(0.46, 0.08, RK * 0.62 + 1.0, M.cable, x, FL + 2.93, RZ0 + RK * 0.31 + 0.5);
    for (const z of [RZ0 + 0.5, RZ0 + RK * 0.62 - 0.5]) F.box(0.04, CL - FL - 2.9, 0.04, K.alu, x, (CL + FL + 2.85) / 2, z);
    B.solid(x, RZ0 + RK * 0.31, 1.05, RK * 0.62 + 0.05, 0, FL + 2.3);
  }
  for (const z of [2.6, 4.4]) { F.box(1.4, 2.1, 0.9, K.white, 8.05, FL + 1.1, z).box(1.0, 0.6, 0.04, K.darkAlu, 8.05, FL + 1.6, z - 0.47).box(0.2, 0.1, 0.04, M.amber, 7.7, FL + 1.95, z - 0.47); B.solid(8.05, z, 1.4, 0.9, 0, FL + 2.2); }
  { const s2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.36), label('CORRELATOR', { w: 512, h: 72, size: 52, color: '#e8e8e4' })); s2.position.set(5.85, FL + 3.15, -6.16); B.plain(s2); F.box(2.9, 0.5, 0.05, K.darkAlu, 5.75, FL + 2.9, -6.2); }
  for (const x of [4.05, 5.75, 7.45]) F.box(0.18, 0.04, 9.6, M.cool, x, CL - 0.03, -0.6);
  // ---- the lobby: suits on their stands, a bench; and the power room behind it ----
  for (const z of [2.0, 2.9]) {
    const x = PX + 0.45; F.cyl(0.24, 0.24, 1.0, K.white, x, FL + 1.6, z, 12).geo(new THREE.SphereGeometry(0.21, 14, 10), K.white, M4(x, FL + 2.3, z)).geo(new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI), K.gold, M4(x + 0.08, FL + 2.3, z, Math.PI / 2));
    for (const s of [-1, 1]) F.cyl(0.09, 0.11, 0.8, K.white, x, FL + 1.55, z + s * 0.32, 8).cyl(0.11, 0.12, 1.0, K.white, x, FL + 0.6, z + s * 0.12, 8);
    F.box(0.25, 0.6, 0.5, K.white, x - 0.28, FL + 1.75, z).cyl(0.05, 0.05, 2.2, K.darkAlu, x - 0.45, FL + 1.1, z, 6);
  }
  B.solid(PX + 0.4, 2.45, 0.8, 1.7, 0, FL + 2.4);
  B.box(0.45, 0.06, 1.8, K.wood, HX - 0.35, FL + 0.44, 2.3).box(0.06, 0.42, 1.7, K.darkAlu, HX - 0.35, FL + 0.02, 2.3); B.solid(HX - 0.35, 2.3, 0.5, 1.8, 0, FL + 0.48);
  B.seatRow(HX - 0.4, 1.5, HX - 0.4, 3.1, FL + 0.47, -Math.PI / 2, 0.6, 'bench');
  F.box(1.2, 0.03, 0.15, M.red, 1, CL - 0.03, 3.8).box(0.8, 0.5, 0.05, K.darkAlu, 1.85, FL + 1.75, LZ + 0.1).geo(new THREE.PlaneGeometry(0.7, 0.4), M.screen, M4(1.85, FL + 1.75, LZ + 0.13));
  for (const x of [PX + 0.45, HX - 0.45]) for (let i = 0; i < 4; i++) { F.box(0.75, 1.9, 1.3, K.white, x, FL + 0.95, -5.5 + i * 1.5).box(0.04, 0.12, 0.3, M.amber, x + (x < 1 ? 0.38 : -0.38), FL + 1.6, -5.5 + i * 1.5); }
  B.solid(PX + 0.45, -3.25, 0.8, 6.0, 0, FL + 2).solid(HX - 0.45, -3.25, 0.8, 6.0, 0, FL + 2);
  F.box(0.18, 0.04, 6.0, M.cool, 1, CL - 0.03, -2.8);
  // ---- the airlock: a foil-lined vestibule on the front, its outer hatch swung open ----
  const AX0 = -0.45, AX1 = 2.45, AZ1 = 10.0, AH = 3.0;
  B.wall(AX0, Z1, AX0, AZ1, AH, 0.3, MAT.silver, FL); B.wall(AX1, AZ1, AX1, Z1, AH, 0.3, MAT.silver, FL);
  B.wall(AX0 - 0.15, AZ1, AX1 + 0.15, AZ1, AH, 0.3, MAT.silver, FL, [{ u: 1.6, w: 1.4, h: 2.25, type: 'flat' }]);
  B.box(3.5, 0.4, 3.9, M.clad, 1, FL + AH, 8.25).box(2.7, 0.05, 3.3, K.white, 1, FL + AH - 0.05, 8.25);
  F.box(0.05, 0.05, 3.0, M.red, 1, FL + AH - 0.08, 8.25);
  for (const z of [AZ1 + 0.17]) F.box(0.22, 2.55, 0.12, K.darkAlu, 0.2, FL + 1.27, z).box(0.22, 2.55, 0.12, K.darkAlu, 1.8, FL + 1.27, z).box(1.82, 0.22, 0.12, K.darkAlu, 1, FL + 2.45, z);
  { const px = 1.75, pz = AZ1 + 0.3, dx = -0.17, dz = 0.985, ry = Math.atan2(-dz, dx);
    F.box(1.38, 2.2, 0.12, K.alu, px + dx * 0.7, FL + 1.12, pz + dz * 0.7, ry);
    F.sub(px + dx * 0.7, FL + 1.65, pz + dz * 0.7, ry).cyl(0.18, 0.18, 0.15, K.glass, 0, 0, 0, 16, false, Math.PI / 2); }
  F.box(0.4, 0.25, 0.1, M.amber, 1, FL + 2.85, AZ1 + 0.2).box(0.6, 0.3, 0.12, M.flood, -2.6, FL + 3.0, Z1 + 0.22);
  // steps down: a threshold, then a straight steel flight on the door's axis, onto the apron
  { const z0 = AZ1 + 0.5, g = Math.min(...[0, 0.6, 1.2].map((dd) => gl(1, z0 + dd))), n = Math.max(2, Math.round((FL - g) / 0.18)), L = n * 0.29;
    B.box(2.4, FL - g + 0.2, 0.5, K.concrete, 1, g - 0.2, AZ1 + 0.25); B.floor(1, AZ1 + 0.25, 2.4, 0.5, 0, FL);
    B.staircase({ plan: 'straight', style: 'steel', mat: M.grate, tread: M.grate, rail: M.paint, trim: K.darkAlu, x: 1, z: z0 + L, ry: Math.PI, y0: g, y1: FL, w: 1.6, sides: ['rail', 'rail'] }); }

  // ---- rooms (the camera stays inside) and lights ----
  B.zone(1, 8.25, AX1 - AX0 - 0.3, AZ1 - Z1 - 0.1, FL + AH - 0.1, 0, 'Airlock');
  B.zone(1, (LZ + Z1) / 2, HX - PX - 0.16, Z1 - LZ - 0.3, CL, 0, 'Lobby');
  B.zone(1, (Z0 + LZ) / 2, HX - PX - 0.16, LZ - Z0 - 0.3, CL, 0, 'Power room');
  B.zone((X0 + PX) / 2, 0, PX - X0 - 0.4, Z1 - Z0 - 0.4, CL, 0, 'Control room');
  B.zone((HX + X1) / 2, 0, X1 - HX - 0.4, Z1 - Z0 - 0.4, CL, 0, 'Correlator hall');
  B.light(-4.8, CL - 0.5, 0, 0xffa860, 10, 5, 12, 0);
  B.light(5.75, CL - 0.5, -1.0, 0xdde6ff, 9, 4, 12, 0);
  // outside: a floodlight mast over the apron (the one hard light here), lamps over the doors
  { const mx = -5.2, mz = 12.4, mg = gl(mx, mz);
    F.cyl(0.12, 0.18, 8.5, K.alu, mx, mg + 4.25, mz, 10).box(1.4, 0.35, 0.5, K.darkAlu, mx + 0.3, mg + 8.4, mz - 0.2, -0.6).box(1.2, 0.05, 0.4, M.flood, mx + 0.3, mg + 8.21, mz - 0.2, -0.6);
    F.box(0.5, 0.6, 0.3, K.white, mx, mg + 1.3, mz + 0.16); B.solid(mx, mz, 0.5, 0.5, 0, mg + 9);
    const sp = new THREE.SpotLight(0xfff1e0, 0, 46, 0.7, 0.4, 2); sp.position.set(mx + 0.4, mg + 8.1, mz - 0.4); sp.target.position.set(1, FL, 9); B.group.add(sp, sp.target); ctx.lamps.push({ light: sp, night: 900, day: 0 }); }
  // ---- outside: a concrete apron in front of the steps, a path round the building ----
  const pave = (x, z, w, d) => { const g = Math.max(gl(x, z), gl(x - w / 2, z - d / 2), gl(x + w / 2, z + d / 2), gl(x - w / 2, z + d / 2), gl(x + w / 2, z - d / 2)); B.box(w, 0.5, d, K.concrete, x, g - 0.38, z); B.floor(x, z, w, d, 0, g + 0.12); };
  const zA = AZ1 + 0.5 + Math.max(2, Math.round((FL - Math.min(...[0, 0.6, 1.2].map((dd) => gl(1, AZ1 + 0.5 + dd)))) / 0.18)) * 0.29; // the foot of the steps
  pave(1, zA + 2.55, 9, 5.0);
  const PW = 1.6, OX = X1 + 1.6, OZ = Z1 + 1.6;
  for (const [x0, x1] of [[-OX - PW / 2, -0.9], [2.9, OX + PW / 2]]) for (let x = x0; x < x1 - 0.1; x += 3.05) pave(x + Math.min(3, x1 - x) / 2, OZ, Math.min(3, x1 - x), PW);
  for (let x = -OX - PW / 2; x < OX + PW / 2 - 0.1; x += 3.05) pave(x + Math.min(3, OX + PW / 2 - x) / 2, -OZ, Math.min(3, OX + PW / 2 - x), PW);
  for (const sx of [-1, 1]) for (let z = -OZ + PW / 2; z < OZ - PW / 2 - 0.1; z += 3.05) pave(sx * OX, z + Math.min(3, OZ - PW / 2 - z) / 2, PW, Math.min(3, OZ - PW / 2 - z));
  for (const x of [-3.0, 5.0]) pave(x, (OZ + PW / 2 + zA + 0.05) / 2, PW, zA + 0.05 - OZ - PW / 2); // the apron to the path
  B.vehicleCircle(12.5, RT + 2);
  B.done();
}

// ---- the site: along each arm a paved walkway (beside the dishes, with a spur to each stair), a covered cable
// trench from the building to the dishes, and bollard lights ----
function arraySite(ctx, kit, K, M) {
  const [cx, cz] = ARRAY_C, by = ctx.at(cx, cz), B = kit.building(cx, cz, 0, by), F = frame(B);
  const gl = (x, z) => ctx.at(cx + x, cz + z) - by;
  const cs = Math.cos(ARRAY_RY), sn = Math.sin(ARRAY_RY);
  const inHouse = (x, z, m) => { const lx = x * cs - z * sn, lz = x * sn + z * cs; return Math.abs(lx) < 11.4 + m && Math.abs(lz) < 8.9 + m; };
  const nS = Math.round(4.8 / 0.18), foot = (r) => r - (4.28 + nS * 0.29); // where each dish's stair comes down
  for (const a of ARRAY_ARMS) {
    const ux = Math.sin(a), uz = Math.cos(a), nx = Math.cos(a), nz = -Math.sin(a);
    const P = (t, n) => [ux * t + nx * n, uz * t + nz * n];
    // a straight run of paving slabs from (t0, n0) to (t1, n1) in the arm's frame, each slab level with the ground under it
    const walk = (t0, n0, t1, n1, w = 1.6) => { const L = Math.hypot(t1 - t0, n1 - n0), k = Math.max(1, Math.round(L / 3)), ang = a + Math.atan2(n1 - n0, t1 - t0);
      for (let i = 0; i < k; i++) { const tm = t0 + (t1 - t0) * (i + 0.5) / k, nm = n0 + (n1 - n0) * (i + 0.5) / k, [x, z] = P(tm, nm), sl = L / k;
        const g = Math.max(gl(x, z), gl(x + ux * sl / 2, z + uz * sl / 2), gl(x - ux * sl / 2, z - uz * sl / 2));
        B.box(w, 0.5, sl - 0.05, K.concrete, x, g - 0.38, z, ang); B.floor(x, z, w, sl, ang, g + 0.12); } };
    const N = 6.0; let t0 = 6; while (inHouse(...P(t0, N), 0)) t0 += 0.2;
    const tEnd = foot(ARRAY_R[1]) + 0.8;
    walk(t0, N, tEnd, N);
    for (const r of ARRAY_R) walk(foot(r) - 0.8, N - 0.8, foot(r) - 0.8, -0.8, 1.6);
    // bollards: on the outer side of the walkway, amber heads
    for (let t = t0 + 2; t < tEnd; t += 7) { const [x, z] = P(t, N + 1.15), g = gl(x, z); F.cyl(0.08, 0.1, 0.85, K.darkAlu, x, g + 0.42, z, 8).cyl(0.11, 0.11, 0.12, M.amber, x, g + 0.9, z, 10).cyl(0.13, 0.13, 0.04, K.darkAlu, x, g + 0.98, z, 10); B.solid(x, z, 0.2, 0.2, 0, g + 1); }
    // the cable trench: a concrete channel, its lids a little above the ground, from the building past each pad
    const trench = (t0, t1, n) => { const k = Math.ceil((t1 - t0) / 2.4), sl = (t1 - t0) / k;
      for (let i = 0; i < k; i++) { const [x, z] = P(t0 + (i + 0.5) * sl, n), g = gl(x, z); B.box(1.1, 0.6, sl - 0.04, K.concrete, x, g - 0.45, z, a).box(0.88, 0.05, sl - 0.16, K.darkAlu, x, g + 0.15, z, a); } };
    let s0 = 6; while (inHouse(...P(s0, -1.6), 0.2)) s0 += 0.2;
    trench(s0 + 0.7, ARRAY_R[0] - 2.9, -1.6); trench(ARRAY_R[0] + 4.5, ARRAY_R[1] - 2.9, -1.6);
    { const [x, z] = P(s0, -1.6), g = gl(x, z); F.box(1.6, 0.6, 1.4, K.concrete, x, g - 0.2, z, a).box(1.3, 0.04, 1.1, K.darkAlu, x, g + 0.4, z, a); B.floor(x, z, 1.6, 1.4, a, g + 0.42); } // a cable pit by the building
  }
  B.done();
}

// =====================================================================================================
// The Great Telescope: a dish filling the crater bowl, three towers, a receiver platform hung on cables
// =====================================================================================================
function greatTelescope(ctx, kit, K, M) {
  const [sx, sz] = SCOPE, by = K_SY - 60;
  const B = kit.building(sx, sz, 0, by), F = frame(B);
  const gl = (x, z) => ctx.at(sx + x, sz + z) - by;
  const surf = (r) => gl(r, 0) + 0.9; // the bowl is round: the panels ride just above it
  const RIM = 268;
  // the reflector: perforated aluminium panels, in three bands so the panels keep a similar size
  for (const [r0, r1, seg, rings] of [[0, 70, 48, 14], [70, 170, 120, 20], [170, RIM, 220, 22]]) {
    const prof = []; for (let k = 0; k <= rings; k++) { const r = r0 + (r1 - r0) * k / rings; prof.push(new THREE.Vector2(Math.max(r, 1e-3), surf(r))); }
    const g = new THREE.LatheGeometry(prof, seg), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * seg / 2, uv.getY(i) * rings / 2);
    B.add(g, M.bigDish);
  }
  // the rim: a service road ring and a ground screen of posts and mesh
  F.lathe([[RIM - 0.5, surf(RIM - 0.5) - 0.6], [RIM, surf(RIM) + 0.15], [RIM + 5, surf(RIM + 5) + 0.15], [RIM + 5.2, surf(RIM + 5.2) - 1.5]], K.concrete, 0, 0, 0, 220);
  const SR = RIM + 7;
  for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2; F.box(0.3, 5.0, 0.3, K.darkAlu, Math.cos(a) * SR, surf(SR) + 1.6, Math.sin(a) * SR); }
  F.geo(new THREE.CylinderGeometry(SR, SR, 3.4, 220, 1, true), M.screenMesh, M4(0, surf(SR) + 2.2, 0));

  // ---- three towers ----
  const TA = [90, 210, 330].map((d) => d * D2R), TR = 318, TTOP = 250, PY = 196, PC = 74; // tower angles, radius, top; platform height, corner radius
  const beacons = [];
  TA.forEach((a) => {
    const tx = Math.cos(a) * TR, tz = Math.sin(a) * TR, g = gl(tx, tz) - 2, y0 = TTOP - 28, h = y0 - g;
    const T = F.sub(tx, 0, tz, -a); // +x points outward, away from the dish
    T.geo(new THREE.CylinderGeometry(5.6, 10.0, h, 4, 1), K.concrete, M4(0, g + h / 2, 0, Math.PI / 4)); // a tapered concrete shaft
    for (let j = 1; j < 6; j++) { const w = (10.0 - 4.4 * j / 6) * Math.SQRT2 + 0.8; T.box(w, 1.2, w, K.concrete, 0, g + h * j / 6, 0); }
    T.box(17, 3, 17, K.concrete, 0, g + 1.5, 0).box(8.6, 0.6, 8.6, K.darkAlu, 0, y0 + 0.3, 0);
    // a steel lattice top with the cable saddles
    const w = 7.2;
    for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) T.tube(V(px * w / 2, y0, pz * w / 2), V(px * w / 2.6, TTOP, pz * w / 2.6), 0.4, K.alu, 6);
    for (let j = 0; j < 4; j++) { const ya = y0 + j * 7, yb = ya + 7, wa = w - (w - w / 1.3) * j / 4, wb = w - (w - w / 1.3) * (j + 1) / 4;
      for (const [p0, p1] of [[[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]], [[-1, 1], [1, 1]]]) {
        T.tube(V(p0[0] * wa / 2, ya, p0[1] * wa / 2), V(p1[0] * wb / 2, yb, p1[1] * wb / 2), 0.18, K.alu, 5);
        T.tube(V(p1[0] * wa / 2, ya, p1[1] * wa / 2), V(p0[0] * wb / 2, yb, p0[1] * wb / 2), 0.18, K.alu, 5);
        T.tube(V(p0[0] * wb / 2, yb, p0[1] * wb / 2), V(p1[0] * wb / 2, yb, p1[1] * wb / 2), 0.2, K.alu, 5);
      } }
    T.box(9, 0.8, 9, K.darkAlu, 0, TTOP + 0.4, 0).box(3.5, 2.0, 6, K.white, 2.0, TTOP + 1.8, 0); // the saddle house
    // main cables to the nearest platform corner (four), backstays to anchors behind the tower (three)
    const cx = Math.cos(a) * PC, cz = Math.sin(a) * PC;
    for (let c = 0; c < 4; c++) { const o = (c - 1.5) * 0.7, ox = -Math.sin(a) * o, oz = Math.cos(a) * o;
      F.cable(V(tx + ox, TTOP + 1.2, tz + oz), V(cx + ox * 0.6, PY + 8, cz + oz * 0.6), 9, 0.45, M.steelCable, 16, 6); }
    for (const d of [-0.11, 0, 0.11]) { const ax = Math.cos(a + d) * 392, az = Math.sin(a + d) * 392, ag = gl(ax, az);
      F.cable(V(tx, TTOP + 1.2, tz), V(ax, ag + 2, az), 5, 0.4, M.steelCable, 10, 6);
      F.box(6, 4, 6, K.concrete, ax, ag + 0.5, az, -(a + d));
      ctx.colliders.push({ x: sx + ax, z: sz + az, r: 4, top: by + ag + 3 }); }
    beacons.push(V(tx, TTOP + 3.2, tz), V(tx + Math.cos(a) * 6.6, g + h * 0.55, tz + Math.sin(a) * 6.6));
    ctx.colliders.push({ x: sx + tx, z: sz + tz, r: 11, top: by + TTOP + 4 });
  });
  // a catwalk hung from the first tower to the platform
  { const a = TA[0], tx = Math.cos(a) * TR, tz = Math.sin(a) * TR, cx = Math.cos(a) * PC, cz = Math.sin(a) * PC, n = 26;
    const at = (t) => V(tx + (cx - tx) * t, TTOP - 2 + (PY + 4 - TTOP) * t - 7 * 4 * t * (1 - t), tz + (cz - tz) * t), ox = -Math.sin(a) * 0.9, oz = Math.cos(a) * 0.9;
    for (let j = 0; j < n; j++) { const p0 = at(j / n), p1 = at((j + 1) / n);
      F.bar(p0, p1, 1.6, K.darkAlu, 0.12);
      for (const s of [-1, 1]) F.bar(p0.clone().add(V(ox * s, 1.1, oz * s)), p1.clone().add(V(ox * s, 1.1, oz * s)), 0.06, K.alu); } }

  // ---- a viewing gallery at the foot of the first tower: a steel deck run out from the crater wall over the dish,
  // on two pairs of legs. The crater wall behind it bulges steeper than any stair, so it is reached from the rim by
  // a pair of mirrored steel stairs, one off each side of its back: two flights with a landing between them rise
  // sideways along the wall to a walkway on legs that runs back, level, to the crest beside the tower ----
  { const GW = 10, Z0 = 293.5, Z1 = 304.5, FY = gl(0, Z1) + 0.25, rail = railer(B, F, M), zc = (Z0 + Z1) / 2;
    F.box(GW, 0.35, Z1 - Z0, K.darkAlu, 0, FY - 0.25, zc).box(GW - 0.1, 0.1, Z1 - Z0 - 0.05, M.grate, 0, FY - 0.05, zc);
    B.floor(0, zc, GW, Z1 - Z0, 0, FY, 0.45);
    for (let j = 0; j <= 4; j++) F.box(GW, 0.3, 0.2, K.darkAlu, 0, FY - 0.55, Z0 + 0.1 + j * (Z1 - Z0 - 0.2) / 4); // joists
    for (const x of [-GW / 2 + 0.1, GW / 2 - 0.1]) F.box(0.2, 0.5, Z1 - Z0, K.darkAlu, x, FY - 0.5, zc); // edge beams
    for (const [x, z] of [[-4.2, 295.0], [4.2, 295.0], [-4.2, 299.5], [4.2, 299.5]]) { const g = gl(x, z) - 0.5, h = FY - 0.4 - g;
      F.box(0.45, h, 0.45, K.alu, x, g + h / 2, z).box(1.4, 0.6, 1.4, K.concrete, x, g + 0.3, z); B.solid(x, z, 0.5, 0.5, 0, FY - 0.45); }
    for (const x of [-4.2, 4.2]) F.tube(V(x, gl(x, 295.0) + 0.5, 295.0), V(x, FY - 0.6, 299.5), 0.1, K.alu).tube(V(x, gl(x, 299.5) + 0.3, 299.5), V(x, FY - 0.6, 303.5), 0.1, K.alu);
    F.tube(V(-4.2, gl(-4.2, 295) + 1.0, 295), V(4.2, FY - 0.7, 295), 0.08, K.alu).tube(V(4.2, gl(4.2, 295) + 1.0, 295), V(-4.2, FY - 0.7, 295), 0.08, K.alu);
    // railings on three sides, a pair of viewing binoculars and edge lights
    const X = GW / 2 - 0.15, ZF = Z0 + 0.15;
    const SW = 1.5, ZC = Z1 - 0.15 - SW / 2 - 0.05; // the stairs' width and line (across the back of the deck)
    for (const s of [-1, 1]) rail(s * X, ZF, s * X, ZC - SW / 2 - 0.05, FY), rail(s * X, ZC + SW / 2 + 0.05, s * X, Z1 - 0.15, FY);
    rail(-X, ZF, X, ZF, FY); rail(-X, Z1 - 0.15, X, Z1 - 0.15, FY);
    for (let i = 1; i < 5; i++) F.box(0.06, 1.1, 0.06, M.paint, -X + i * 2 * X / 5, FY + 0.55, Z1 - 0.15);
    { // the twin stairs and their walkways
      const STEEL = { style: 'steel', mat: M.grate, tread: M.grate, rail: M.paint, trim: K.darkAlu };
      const LD = 1.6, WW = 1.9, ZE = 318.5; // the landing between the flights, the walkway's width, where it meets the crest
      const n1 = Math.round(6.5 / 2 / 0.18), L1 = n1 * 0.29, xe = GW / 2 + 2 * L1 + LD, xb = xe + WW / 2; // the flights' run, the stair head
      let TY = -1e9; for (let z = ZC - 1; z <= ZE; z += 0.5) for (const xx of [xe, xb, xe + WW]) TY = Math.max(TY, gl(xx, z) + 0.3); // the walkway clears the ground
      const YM = (FY + TY) / 2;
      const col = (x, z, top) => { const g = Math.min(gl(x, z), gl(x + 0.4, z), gl(x - 0.4, z)) - 0.3; if (top - g < 0.3) return;
        F.box(0.26, top - g, 0.26, K.alu, x, g + (top - g) / 2, z).box(0.8, 0.4, 0.8, K.concrete, x, g + 0.2, z); B.solid(x, z, 0.3, 0.3, 0, top, g); };
      const brace = (x0, z0, x1, z1, top) => { const g = Math.max(gl(x0, z0), gl(x1, z1)); if (top - g < 2.2) return;
        F.tube(V(x0, g + 0.4, z0), V(x1, top - 0.3, z1), 0.07, K.alu).tube(V(x1, g + 0.4, z1), V(x0, top - 0.3, z0), 0.07, K.alu); };
      for (const s of [-1, 1]) {
        const ry = s * Math.PI / 2;
        B.staircase({ ...STEEL, plan: 'straight', x: s * GW / 2, z: ZC, ry, y0: FY, y1: YM, w: SW, sides: ['rail', 'rail'], topLanding: LD });
        B.staircase({ ...STEEL, plan: 'straight', x: s * (GW / 2 + L1 + LD), z: ZC, ry, y0: YM, y1: TY, w: SW, sides: ['rail', 'rail'] });
        // legs: under the landing, braced across
        for (const x of [GW / 2 + L1 + 0.1, GW / 2 + L1 + LD - 0.1]) { for (const dz of [-0.9, 0.9]) col(s * x, ZC + dz, YM - 0.2); brace(s * x, ZC - 0.9, s * x, ZC + 0.9, YM - 0.2); }
        // the walkway: the stair head and a level deck back to the crest, its steel frame and grating
        const x0 = s * xe, x1 = s * (xe + WW), xm = s * xb, za = ZC - SW / 2 - 0.25, zm = (za + ZE) / 2, len = ZE - za;
        F.box(WW, 0.3, len, K.darkAlu, xm, TY - 0.3, zm).box(WW - 0.08, 0.06, len - 0.04, M.grate, xm, TY - 0.03, zm);
        for (const x of [x0, x1]) F.box(0.18, 0.45, len, K.darkAlu, x, TY - 0.42, zm);
        B.floor(xm, zm, WW, len, 0, TY, 0.4);
        for (let z = za + 0.15; z < ZE - 1.5; z += 3.6) { col(x0, z, TY - 0.3); col(x1, z, TY - 0.3); brace(x0, z, x1, z, TY - 0.3); }
        // railings: across its end, along the outer side, and the inner side past the stair head; amber edge lights
        rail(x0, za + 0.1, x1, za + 0.1, TY); rail(x1, za + 0.1, x1, ZE, TY); rail(x0, ZC + SW / 2 + 0.12, x0, ZE, TY);
        for (let z = za + 1.2; z < ZE; z += 2.4) for (const x of [x0 + s * 0.12, x1 - s * 0.12]) F.box(0.12, 0.08, 0.12, M.amber, x, TY + 0.04, z);
        for (const x of [GW / 2 + L1 + 0.12, GW / 2 + L1 + LD - 0.12]) for (const dz of [-0.6, 0.6]) F.box(0.12, 0.08, 0.12, M.amber, s * x, YM + 0.04, ZC + dz);
      }
    }
    for (let i = 1; i < 5; i++) F.box(0.06, 1.1, 0.06, M.paint, -X + i * 2 * X / 5, FY + 0.55, ZF);
    for (const x of [-2.2, 2.2]) { F.cyl(0.08, 0.1, 1.1, K.alu, x, FY + 0.55, ZF + 0.7, 8).box(0.5, 0.22, 0.4, K.white, x, FY + 1.2, ZF + 0.68, 0, -0.25).cyl(0.07, 0.07, 0.2, K.darkAlu, x - 0.12, FY + 1.22, ZF + 0.45, 8, false, Math.PI / 2).cyl(0.07, 0.07, 0.2, K.darkAlu, x + 0.12, FY + 1.22, ZF + 0.45, 8, false, Math.PI / 2);
      B.solid(x, ZF + 0.7, 0.4, 0.4, 0, FY + 1.3, FY - 0.2); }
    for (const x of [-X, X]) for (let j = 0; j < 4; j++) F.box(0.12, 0.08, 0.12, M.amber, x, FY + 0.04, ZF + 1 + j * 3);
  }

  // ---- the platform: a triangular truss, an azimuth ring, a bow-shaped feed arm and the receiver dome ----
  const corner = TA.map((a) => [Math.cos(a) * PC, Math.sin(a) * PC]), DEPTH = 12;
  for (let k = 0; k < 3; k++) {
    const [x0, z0] = corner[k], [x1, z1] = corner[(k + 1) % 3], n = 10;
    for (const y of [PY, PY + DEPTH]) F.tube(V(x0, y, z0), V(x1, y, z1), 0.9, K.alu, 8);
    for (let j = 0; j <= n; j++) { const t = j / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; F.tube(V(x, PY, z), V(x, PY + DEPTH, z), 0.35, K.alu, 6);
      if (j < n) { const t2 = (j + 1) / n; F.tube(V(x, PY, z), V(x0 + (x1 - x0) * t2, PY + DEPTH, z0 + (z1 - z0) * t2), 0.3, K.alu, 6); } }
    F.tube(V(x0, PY + DEPTH, z0), V(0, PY + DEPTH, 0), 0.45, K.alu, 6).tube(V(x0, PY, z0), V(0, PY, 0), 0.45, K.alu, 6);
    F.box(6, DEPTH + 3, 6, M.scopeW, x0, PY + DEPTH / 2, z0, -TA[k]); // corner blocks where the cables land
    // tie-downs: from the corners straight down to anchors in the dish
    for (const s of [-1, 1]) { const ex = -Math.sin(TA[k]) * 2.5 * s, ez = Math.cos(TA[k]) * 2.5 * s; F.tube(V(x0 + ex, PY - 1.5, z0 + ez), V(x0 * 1.05 + ex, surf(PC * 1.05), z0 * 1.05 + ez), 0.12, M.steelCable, 5); }
    F.box(4, 3, 4, K.concrete, x0 * 1.05, surf(PC * 1.05) - 1.0, z0 * 1.05);
    beacons.push(V(x0, PY + DEPTH + 2.2, z0));
  }
  F.cyl(5, 5, 4, M.scopeW, 0, PY + DEPTH + 1, 0, 24); // the azimuth bearing house
  const RG = 44, RYG = PY - 9;
  F.geo(new THREE.TorusGeometry(RG, 1.3, 8, 96), K.darkAlu, M4(0, RYG, 0, 0, Math.PI / 2)); // the azimuth ring
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3; F.tube(V(Math.cos(a) * RG, RYG, Math.sin(a) * RG), V(Math.cos(a) * RG * 0.8, PY, Math.sin(a) * RG * 0.8), 0.35, K.alu, 6); }
  // the feed arm: a curved truss under the ring, turned toward the target azimuth
  const Arm = F.sub(0, 0, 0, SKY_AZ);
  const ARC_R = 150, ARC_C = RYG + 140, arcP = (psi, dy = 0) => V(0, ARC_C - Math.cos(psi) * (ARC_R + dy), Math.sin(psi) * (ARC_R + dy));
  const NA = 18, P0 = -0.29, P1 = 0.29, CH = [[-3.5, 0], [3.5, 0], [0, 6]];
  for (let j = 0; j < NA; j++) { const a0 = P0 + (P1 - P0) * j / NA, a1 = P0 + (P1 - P0) * (j + 1) / NA;
    for (const [ox, oy] of CH) Arm.tube(arcP(a0, oy).setX(ox), arcP(a1, oy).setX(ox), 0.45, K.alu, 6);
    for (let c = 0; c < 3; c++) { const [ax, ay] = CH[c], [bx, byy] = CH[(c + 1) % 3]; Arm.tube(arcP(a0, ay).setX(ax), arcP(a1, byy).setX(bx), 0.2, K.alu, 5); Arm.tube(arcP(a0, ay).setX(ax), arcP(a0, byy).setX(bx), 0.2, K.alu, 5); } }
  for (const s of [P0, P1]) { const p = arcP(s); Arm.tube(V(-3.5, p.y, p.z), V(-3.5, RYG, p.z * 0.98), 0.4, K.alu, 6).tube(V(3.5, p.y, p.z), V(3.5, RYG, p.z * 0.98), 0.4, K.alu, 6); }
  { const p = arcP(0.15, 6); // the receiver dome on its carriage, and the carriage house opposite
    Arm.box(12, 5, 11, M.scopeW, 0, p.y - 2.5, p.z).geo(new THREE.SphereGeometry(13, 32, 20), M.scopeW, M4(0, p.y - 17, p.z)).cyl(3.5, 5, 4, K.darkAlu, 0, p.y - 30.5, p.z, 16);
    const q = arcP(-0.17, 6); Arm.box(8, 6, 8, M.scopeW, 0, q.y - 3, q.z).box(8.2, 0.4, 8.2, K.darkAlu, 0, q.y - 6.2, q.z); }
  for (const [x, z] of corner) F.box(2.0, 0.6, 2.0, M.flood, x * 0.9, PY - 1.0, z * 0.9); // floodlights under the corners
  // beacons blink together: one mesh for the towers and the corners
  { const m = new THREE.Mesh(mergeGeometries(beacons.map((p) => new THREE.SphereGeometry(1.1, 10, 8).translate(p.x, p.y, p.z))), MAT.beacon); B.plain(m); ctx.lamps.push({ m, kind: 'beacon', phase: 0 }); }
  B.done();
}
