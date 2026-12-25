// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The rover-parts bench in Technova's Workshop: three scale models to put together against the clock, each harder
// than the last: an antenna mast (outlines show where everything goes), a lander leg (an outline only for the part in
// your hand), then the rover itself (only the sockets). Drag a part from the tray onto its socket: it snaps in when it
// is close and turned the right way (R or the wheel turns the part you hold). A part that sits on another waits for it.
// The total time is kept; the best is the lowest.
//
// Each part is drawn where it sits in the finished model; its socket is the middle of its foot there, and in the tray
// it stands on that foot, turned a random number of quarter turns. A part with symmetry fits more than one way.
import * as THREE from 'three';
import { HANGAR } from '../fields.js';
import { records } from './records.js';
import { makeSound, tutorial } from './kit.js';

const HRY = Math.atan2(-HANGAR[0], -HANGAR[1]), FL = 0.15; // the Workshop's turn and its floor (as buildings/technova.js)
const BENCH = [4, 3], TOP = 0.95, ASM = [-0.42, -0.06], SNAP = 46; // the bench in the hall's frame; its top; where models go; snap distance (px)
const PICK = new THREE.MeshBasicMaterial({ visible: false });

// ---------- paints and shapes (the rover's own palette: white composite, dark aluminium, gold foil, red) ----------
let PM = null;
const paints = () => PM || (PM = {
  white: new THREE.MeshStandardMaterial({ color: 0xe9e8e3, roughness: 0.5 }), dark: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.45, metalness: 0.6 }),
  alu: new THREE.MeshStandardMaterial({ color: 0xa9aeb3, roughness: 0.35, metalness: 0.85 }), gold: new THREE.MeshStandardMaterial({ color: 0xd2a540, roughness: 0.3, metalness: 0.9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd93a2b, roughness: 0.5 }), rubber: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.92 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x1b2232, roughness: 0.25, metalness: 0.5 }), glass: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.1, metalness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 0.75 }), mat: new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.9 }),
});
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function box(g, w, h, d, m, x, y, z, ry = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; g.add(o); return o; }
function cyl(g, r0, r1, h, m, x, y, z, rx = 0, rz = 0, seg = 18) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; }
function tube(g, a, b, r, m) { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o; }
function wheel(g, x, y, z) { // a metal wheel with grousers, its axle along x
  const P = paints(); cyl(g, 0.075, 0.075, 0.05, P.alu, x, y, z, 0, Math.PI / 2, 24); cyl(g, 0.03, 0.03, 0.056, P.dark, x, y, z, 0, Math.PI / 2, 12);
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, o = box(g, 0.052, 0.008, 0.012, P.rubber, x, y + Math.sin(a) * 0.076, z + Math.cos(a) * 0.076); o.rotation.x = -a; }
}

// ---------- the three builds ----------
// base(g): the fixed piece; parts: [kind, name, sym (how many quarter turns repeat its shape: 1, 2 or 4), needs, draw(g)]
const BUILDS = [
  { name: 'Antenna mast', ghosts: 'all', base(g) { const P = paints(); cyl(g, 0.13, 0.13, 0.03, P.dark, 0, 0.015, 0, 0, 0, 28); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; box(g, 0.05, 0.012, 0.16, P.alu, Math.sin(a) * 0.14, 0.006, Math.cos(a) * 0.14, a); } cyl(g, 0.03, 0.03, 0.02, P.alu, 0, 0.04, 0); },
    parts: [
      ['mast', 'Mast', 4, [], (g) => { const P = paints(); cyl(g, 0.018, 0.018, 0.4, P.white, 0, 0.25, 0); cyl(g, 0.026, 0.026, 0.03, P.dark, 0, 0.065, 0); cyl(g, 0.024, 0.024, 0.02, P.red, 0, 0.44, 0); }],
      ['head', 'Pointing head', 1, ['mast'], (g) => { const P = paints(); box(g, 0.09, 0.05, 0.06, P.dark, 0, 0.475, 0); cyl(g, 0.02, 0.02, 0.05, P.alu, 0.06, 0.475, 0, 0, Math.PI / 2); box(g, 0.02, 0.015, 0.01, P.red, 0, 0.48, 0.034); }],
      ['dish', 'Dish', 1, ['head'], (g) => { const P = paints(); const prof = []; for (let k = 0; k <= 10; k++) { const r = 0.13 * k / 10; prof.push(new THREE.Vector2(r, r * r / 0.18)); }
        const d = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), new THREE.MeshStandardMaterial({ color: 0xe9e8e3, roughness: 0.45, side: THREE.DoubleSide })); d.position.set(0, 0.6, 0.03); d.rotation.x = Math.PI / 2 - 0.5; d.castShadow = true; g.add(d);
        cyl(g, 0.012, 0.012, 0.1, P.alu, 0, 0.53, 0.0); tube(g, V(0, 0.6, 0.03), V(0, 0.69, 0.18), 0.004, P.alu); cyl(g, 0.012, 0.016, 0.03, P.gold, 0, 0.695, 0.19, Math.PI / 2 - 0.5); }],
    ] },
  { name: 'Lander leg', ghosts: 'held', base(g) { const P = paints(); box(g, 0.05, 0.3, 0.05, P.dark, -0.08, 0.15, 0); box(g, 0.24, 0.012, 0.2, P.alu, -0.08, 0.006, 0); box(g, 0.3, 0.2, 0.3, P.gold, 0, 0.42, 0); box(g, 0.31, 0.02, 0.31, P.white, 0, 0.53, 0); box(g, 0.31, 0.02, 0.31, P.white, 0, 0.31, 0); cyl(g, 0.05, 0.09, 0.06, P.dark, 0, 0.29, 0); }, // a corner of the lander on a stand
    parts: [
      ['strut', 'Main strut', 1, [], (g) => { const P = paints(); tube(g, V(0.15, 0.36, 0), V(0.42, 0.07, 0), 0.014, P.alu); tube(g, V(0.15, 0.36, 0), V(0.24, 0.26, 0), 0.022, P.white); cyl(g, 0.025, 0.025, 0.04, P.dark, 0.15, 0.36, 0, Math.PI / 2); }],
      ['brace', 'Side braces', 1, ['strut'], (g) => { const P = paints(); for (const s of [-1, 1]) tube(g, V(0.15, 0.32, s * 0.13), V(0.33, 0.17, 0), 0.008, P.alu); cyl(g, 0.016, 0.016, 0.03, P.dark, 0.33, 0.17, 0, Math.PI / 2); box(g, 0.02, 0.03, 0.03, P.red, 0.15, 0.32, 0.13); }],
      ['act', 'Deploy actuator', 1, ['strut'], (g) => { const P = paints(); tube(g, V(0.15, 0.48, 0), V(0.26, 0.23, 0), 0.01, P.dark); tube(g, V(0.15, 0.48, 0), V(0.2, 0.37, 0), 0.016, P.red); }],
      ['pad', 'Footpad', 4, ['strut'], (g) => { const P = paints(); cyl(g, 0.065, 0.075, 0.02, P.alu, 0.43, 0.01, 0, 0, 0, 28); cyl(g, 0.02, 0.02, 0.05, P.dark, 0.43, 0.045, 0); }],
    ] },
  { name: 'Rover', ghosts: 'none', base(g) { const P = paints(); box(g, 0.08, 0.075, 0.2, P.dark, 0, 0.0375, 0); box(g, 0.3, 0.035, 0.62, P.white, 0, 0.12, 0); box(g, 0.28, 0.012, 0.58, P.dark, 0, 0.096, 0);
      for (const sx of [-1, 1]) { tube(g, V(sx * 0.15, 0.11, -0.12), V(sx * 0.17, 0.075, -0.2), 0.008, P.alu); tube(g, V(sx * 0.15, 0.11, 0.12), V(sx * 0.17, 0.075, 0.2), 0.008, P.alu); } box(g, 0.29, 0.06, 0.08, P.white, 0, 0.165, -0.27); box(g, 0.24, 0.01, 0.06, P.red, 0, 0.2, -0.27); },
    parts: [
      ['wheel', 'Wheel', 2, [], (g) => wheel(g, -0.2, 0.075, -0.2)], ['wheel', 'Wheel', 2, [], (g) => wheel(g, 0.2, 0.075, -0.2)],
      ['wheel', 'Wheel', 2, [], (g) => wheel(g, -0.2, 0.075, 0.2)], ['wheel', 'Wheel', 2, [], (g) => wheel(g, 0.2, 0.075, 0.2)],
      ['box', 'Battery', 2, [], (g) => { const P = paints(); box(g, 0.22, 0.07, 0.13, P.gold, 0, 0.172, 0.16); box(g, 0.23, 0.012, 0.14, P.dark, 0, 0.212, 0.16); }],
      ['solar', 'Solar deck', 2, ['box'], (g) => { const P = paints(); box(g, 0.3, 0.012, 0.22, P.alu, 0, 0.26, 0.16); box(g, 0.28, 0.006, 0.2, P.solar, 0, 0.268, 0.16); for (const s of [-1, 1]) box(g, 0.02, 0.05, 0.02, P.dark, s * 0.08, 0.23, 0.16); }],
      ['camera', 'Camera mast', 1, [], (g) => { const P = paints(); cyl(g, 0.012, 0.012, 0.22, P.white, 0.09, 0.25, -0.2); box(g, 0.1, 0.045, 0.045, P.white, 0.09, 0.375, -0.2); for (const s of [-1, 1]) cyl(g, 0.012, 0.012, 0.02, P.glass, 0.09 + s * 0.03, 0.375, -0.228, Math.PI / 2); box(g, 0.03, 0.012, 0.012, P.red, 0.09, 0.4, -0.2); cyl(g, 0.02, 0.02, 0.012, P.dark, 0.09, 0.145, -0.2); }],
    ] },
];

export function createParts({ toast, onTask = () => {} }) {
  let S = null, root = null, bench = null, asm = null, cam = null;
  const sound = makeSound();
  const hud = document.createElement('div'); hud.id = 'parts'; hud.className = 'gamehud'; hud.hidden = true;
  hud.innerHTML = `<div class="ck-top mono"><b class="rp-time">0.0 s</b><span class="rp-of"></span><span class="rp-best"></span></div>
    <div class="ck-balls mono rp-dots"></div><div class="ck-flash serif"></div>
    <div class="rp-list mono small"></div>
    <div class="ck-hint mono small">Drag a part onto its socket &nbsp; R or wheel · turn the part you hold &nbsp; H · how to play &nbsp; Esc · leave</div>
    <div class="ck-end" hidden><span class="mono dim small">All three built</span><h2 class="serif rp-end-t"></h2><p class="mono small rp-end-s"></p>
      <div class="ck-end-b"><button type="button" class="rp-again">Again · R</button><button type="button" class="rp-leave">Leave · Esc</button></div></div>`;
  document.body.append(hud);
  if (!document.getElementById('parts-css')) { const c = document.createElement('style'); c.id = 'parts-css'; c.textContent = `
#parts { cursor: default; } #parts.over { cursor: grab; } #parts.hold { cursor: grabbing; }
#parts .rp-list { position: absolute; top: 18px; right: 22px; display: grid; gap: 4px; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); padding: 10px 14px; min-width: 170px; }
#parts .ck-end { left: auto; right: 22px; transform: translateY(-50%); } /* (beside the finished model, not over it) */
#parts .rp-list b { color: #fff; font-weight: 400; margin-bottom: 4px; } #parts .rp-list i { font-style: normal; color: var(--dim, #B8B6B0); } #parts .rp-list i.on { color: var(--amber, #FFB200); }`; document.head.append(c); }
  const $ = (c) => hud.querySelector(c);
  const tut = tutorial(hud, { flag: 'viyat-tut-parts', title: 'Rover parts', steps: [
    { h: 'The parts bench', p: '<p>Three scale models to put together, each harder than the last: an antenna mast, a lander leg, then a rover. The clock runs through all three; your best total time is kept.</p>' },
    { h: 'Fitting a part', p: '<p>Drag a part from the tray to its socket on the model. When it is close and turned the right way it snaps in.</p><p><kbd>R</kbd> or the mouse wheel turns the part you are holding a quarter turn. The socket glows amber when it fits, red when the part is turned wrong.</p>' },
    { h: 'In order', p: '<p>Some parts sit on others: the dish needs the head, the head needs the mast. A socket only shows once what it sits on is in place.</p><p>The first model shows outlines of every part, the second only of the part you hold, the rover none. <kbd>H</kbd> shows this again, <kbd>Esc</kbd> leaves.</p>' },
  ] });

  // ---------- the bench ----------
  function build() {
    root = new THREE.Group(); root.name = 'parts'; root.position.set(HANGAR[0], 0, HANGAR[1]); root.rotation.y = HRY; S.scene.add(root);
    bench = new THREE.Group(); bench.position.set(BENCH[0], FL, BENCH[1]); root.add(bench);
    const P = paints();
    box(bench, 2.6, 0.06, 1.3, P.wood, 0, TOP - 0.03 - FL, 0).receiveShadow = true;
    for (const [x, z] of [[-1.22, -0.58], [1.22, -0.58], [-1.22, 0.58], [1.22, 0.58]]) box(bench, 0.06, TOP - 0.06 - FL, 0.06, P.dark, x, (TOP - 0.06 - FL) / 2, z);
    box(bench, 2.5, 0.03, 1.2, P.dark, 0, 0.25, 0);
    // a cutting mat with a grid under the model, and the tray's outline on the right
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#26282b'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(255,178,0,0.25)'; x.lineWidth = 1;
    for (let i = 0; i <= 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 })); mat.rotation.x = -Math.PI / 2; mat.position.set(ASM[0], TOP - FL + 0.002, ASM[1]); mat.receiveShadow = true; bench.add(mat);
    const tray = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.95 })); tray.rotation.x = -Math.PI / 2; tray.position.set(0.66, TOP - FL + 0.002, 0); tray.receiveShadow = true; bench.add(tray);
    for (const [w, d, px, pz] of [[1.1, 0.012, 0.66, -0.55], [1.1, 0.012, 0.66, 0.55], [0.012, 1.1, 0.11, 0], [0.012, 1.1, 1.21, 0]]) box(bench, w, 0.012, d, P.alu, px, TOP - FL + 0.006, pz);
    // a work light over the bench (so the model reads at any hour)
    const lamp = new THREE.PointLight(0xfff1dc, 3.2, 4, 1.6); lamp.position.set(0.1, TOP - FL + 1.3, 0.35); bench.add(lamp);
    asm = new THREE.Group(); asm.position.set(ASM[0], TOP - FL, ASM[1]); bench.add(asm);
    cam = S.camera;
  }

  // ---------- a build ----------
  let st = null, B = null; // B: the build on the bench { base, parts: [{ g, kind, sym, needs, foot, rot, yaw, placed, home }], sockets: [...] }
  const fresh = () => ({ n: 0, t: 0, times: [], over: false, pause: 0 });
  function setBuild(n) {
    if (B) { asm.clear(); for (const p of B.parts) p.g.removeFromParent(); }
    const def = BUILDS[n], P = paints(), base = new THREE.Group(); def.base(base); asm.add(base);
    const ghostM = new THREE.MeshBasicMaterial({ color: 0xffb200, transparent: true, opacity: 0.22, depthWrite: false });
    const parts = [], sockets = [];
    // tray slots: three columns by three rows on the right of the bench, shuffled
    const slots = []; for (const sx of [0.32, 0.66, 1.0]) for (const sz of [-0.34, 0, 0.34]) slots.push([sx, sz]); slots.sort(() => Math.random() - 0.5);
    def.parts.forEach(([kind, name, sym, needs, draw], i) => {
      const inner = new THREE.Group(); draw(inner);
      const bb = new THREE.Box3().setFromObject(inner), foot = V((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2);
      inner.position.sub(foot); // the part's own frame: its foot at the origin
      const g = new THREE.Group(); g.add(inner); bench.add(g);
      // an unseen box round it, so thin parts are as easy to pick up as solid ones
      const sz = bb.getSize(V(0, 0, 0)), proxy = new THREE.Mesh(new THREE.BoxGeometry(sz.x + 0.04, sz.y + 0.03, sz.z + 0.04), PICK); proxy.position.set(0, sz.y / 2, 0); g.add(proxy);
      const ghost = inner.clone(); ghost.traverse((o) => { if (o.isMesh) { o.material = ghostM; o.castShadow = false; } }); ghost.position.add(foot); ghost.visible = def.ghosts === 'all'; asm.add(ghost);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.042, 32), new THREE.MeshBasicMaterial({ color: 0xffb200, transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.copy(foot).y += 0.004; ring.renderOrder = 5; asm.add(ring);
      sockets.push({ kind, foot, needs, ghost, ring, filled: null });
      const [hx, hz] = slots[i], rot = sym === 4 ? Math.floor(Math.random() * 4) : (1 + Math.floor(Math.random() * 3)) % 4; // (a part that can be wrong usually starts wrong)
      const p = { g, kind, name, sym, needs, rot, yaw: rot * Math.PI / 2, placed: false, home: V(hx, TOP - FL, hz), lift: 0, at: null };
      g.position.copy(p.home); g.rotation.y = p.yaw; parts.push(p);
    });
    B = { def, base, parts, sockets, ghostM }; held = null; hover = null;
    $('.rp-of').textContent = `${def.name} · build ${n + 1} of 3`; list();
  }
  // which sockets are open now: empty, and whatever they sit on is in
  const ready = (sk) => !sk.filled && sk.needs.every((k) => B.sockets.some((o) => o.kind === k && o.filled));
  const fits = (p) => p.sym === 4 || ((p.rot % (4 / p.sym)) + 4) % (4 / p.sym) === 0;
  function list() {
    const l = $('.rp-list'); l.textContent = ''; const h = document.createElement('b'); h.textContent = B.def.name; l.append(h);
    const seen = new Map(); for (const p of B.parts) { const k = p.name; const v = seen.get(k) || [0, 0]; v[0]++; if (p.placed) v[1]++; seen.set(k, v); }
    for (const [k, [n, d]] of seen) { const i = document.createElement('i'); i.className = d === n ? 'on' : ''; i.textContent = `${d === n ? '✓' : '·'} ${k}${n > 1 ? ` ${d}/${n}` : ''}`; l.append(i); }
    const best = records.gameBest('parts'); $('.rp-best').textContent = best ? `best ${best.v.toFixed(1)} s` : '';
    const d = $('.rp-dots'); d.textContent = ''; st.times.forEach((t) => { const i = document.createElement('i'); i.className = 'b'; i.textContent = `${t.toFixed(0)}s`; d.append(i); });
  }

  // ---------- the pointer: pick, drag, turn, drop ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _p = new THREE.Vector3(), _w = new THREE.Vector3();
  let held = null, hover = null, grab = V(0, 0, 0), ptr = null;
  function aimRay(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); }
  function pickPart() { const list = B.parts.filter((p) => !p.placed).map((p) => p.g); const hit = ray.intersectObjects(list, true)[0]; if (!hit) return null; return B.parts.find((p) => { let o = hit.object; while (o) { if (o === p.g) return true; o = o.parent; } return false; }); }
  // where the pointer meets the bench (raised to h above its top), in the bench's frame
  function onBench(h) { bench.updateMatrixWorld(); plane.set(V(0, 1, 0), 0); const y = bench.localToWorld(_w.set(0, TOP - FL + h, 0)).y; plane.constant = -y; if (!ray.ray.intersectPlane(plane, _p)) return null; return bench.worldToLocal(_p.clone()); }
  // the open socket of this part's kind nearest the pointer on screen (px), if close enough
  function nearSocket(p, e) {
    let best = null, bd = SNAP; const r = hud.getBoundingClientRect();
    for (const sk of B.sockets) { if (sk.kind !== p.kind || !ready(sk)) continue; asm.localToWorld(_w.copy(sk.foot)).project(cam); const sx = (_w.x + 1) / 2 * r.width, sy = (1 - _w.y) / 2 * r.height, d = Math.hypot(sx - e.clientX, sy - e.clientY); if (d < bd) { bd = d; best = sk; } }
    return best;
  }
  function down(e) {
    if (!st || st.over || tut.isOpen || st.pause || e.target.closest('button, .tut, .ck-end')) return;
    aimRay(e); const p = pickPart(); if (!p) return;
    held = p; const q = onBench(0.08); grab = q ? q.sub(p.g.position).setY(0) : V(0, 0, 0); hud.classList.add('hold'); try { hud.setPointerCapture(e.pointerId); } catch {} sound('bowl'); move(e);
  }
  function move(e) {
    ptr = e; if (!st) return; aimRay(e);
    if (!held) { const p = !tut.isOpen && pickPart(); hover = p || null; hud.classList.toggle('over', !!p); return; }
    const sk = nearSocket(held, e); held.at = sk;
    if (sk && fits(held)) { held.target = V().copy(sk.foot).add(asm.position).setY(asm.position.y + sk.foot.y + 0.03); } // previews on the socket
    else { const q = onBench(0.08); if (q) { q.sub(grab); q.x = THREE.MathUtils.clamp(q.x, -1.2, 1.2); q.z = THREE.MathUtils.clamp(q.z, -0.6, 0.6); held.target = q.setY(TOP - FL + 0.08); } }
  }
  function up() {
    if (!held) return; const p = held; held = null; hud.classList.remove('hold');
    if (p.at && fits(p)) { // in it goes
      const sk = p.at; sk.filled = p; p.placed = true; p.target = V().copy(sk.foot).add(asm.position); sk.ring.visible = false; sk.ghost.visible = false; sound('hit'); list();
      if (B.sockets.every((o) => o.filled)) done();
    } else { if (p.at) flash('Turn it to fit · R', 'out'); p.target = V(p.target ? p.target.x : p.home.x, TOP - FL, p.target ? p.target.z : p.home.z); }
    p.at = null;
  }
  function turn(dir = 1) { const p = held || hover; if (!p || p.placed) return; p.rot = (p.rot + dir + 4) % 4; if (ptr && held) move(ptr); }
  function done() {
    const t = st.t - st.times.reduce((a, b) => a + b, 0); st.times.push(t); onTask('parts1'); sound('cheer'); flash(`${B.def.name} built · ${t.toFixed(1)} s`, 'big'); list();
    st.pause = 2.4; st.n++;
  }
  function finish() {
    st.over = true; const better = records.setGameBest('parts', +st.t.toFixed(1), true); onTask('parts3');
    $('.ck-end').hidden = false; $('.rp-end-t').textContent = `${st.t.toFixed(1)} s`;
    $('.rp-end-s').textContent = `${BUILDS.map((b, i) => `${b.name.toLowerCase()} ${st.times[i].toFixed(1)}`).join(' · ')}${better ? ' · your best' : ` · best ${records.gameBest('parts').v.toFixed(1)} s`}`;
  }

  // ---------- each frame ----------
  const _l = new THREE.Vector3();
  function frame(dt, s) {
    if (!st) return; S = s; dt = Math.min(dt, 0.05); const live = !tut.isOpen && !st.over;
    if (live && !st.pause) st.t += dt;
    if (st.pause) { st.pause = Math.max(0, st.pause - dt); if (!st.pause) { if (st.n >= BUILDS.length) finish(); else setBuild(st.n); } }
    $('.rp-time').textContent = `${st.t.toFixed(1)} s`;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
    for (const sk of B.sockets) {
      const open = ready(sk), mine = held && held.kind === sk.kind && open; sk.ring.visible = open;
      sk.ring.material.color.set(held && held.at === sk ? (fits(held) ? 0xffd27a : 0xff5a3a) : 0xffb200); sk.ring.material.opacity = mine ? 0.95 : 0.35 + 0.35 * pulse;
      sk.ring.scale.setScalar(held && held.at === sk ? 1.5 : 1);
      if (B.def.ghosts === 'held') sk.ghost.visible = !!(mine && !sk.filled);
    }
    B.ghostM.opacity = 0.16 + 0.1 * pulse;
    for (const p of B.parts) { // ease each part to where it is going, and to its turn
      if (p.target) p.g.position.lerp(p.target, Math.min(1, dt * (p === held ? 18 : 12)));
      const want = p.rot * Math.PI / 2; p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 14); p.g.rotation.y = p.yaw;
    }
    // the camera: standing at the bench, looking down at it
    bench.updateMatrixWorld();
    cam.position.copy(bench.localToWorld(_l.set(0.1, TOP - FL + 1.05, 1.15))); cam.up.set(0, 1, 0); cam.lookAt(bench.localToWorld(_w.set(0.12, TOP - FL, -0.08)));
    if (s.astro) s.astro.visible = false;
  }
  function flash(text, cls = '') { const f = $('.ck-flash'); f.textContent = text; f.className = 'ck-flash serif ' + cls; if (text) { void f.offsetWidth; f.classList.add('go'); } }
  $('.rp-again').addEventListener('click', (e) => { e.currentTarget.blur(); start(S); });
  $('.rp-leave').addEventListener('click', () => stop());

  // ---------- input ----------
  const PASS = new Set(['Slash', 'F1', 'KeyN', 'KeyL', 'KeyP']);
  addEventListener('keydown', (e) => {
    if (!st || PASS.has(e.code)) return; e.stopImmediatePropagation(); e.preventDefault();
    if (tut.key(e)) return;
    if (e.code === 'Escape') stop(); else if (e.code === 'KeyH' && !e.repeat) tut.show(0);
    else if (e.code === 'KeyR' && !e.repeat) { if (st.over) start(S); else turn(e.shiftKey ? -1 : 1); }
  }, true);
  hud.addEventListener('pointerdown', down); hud.addEventListener('pointermove', move);
  hud.addEventListener('pointerup', up); hud.addEventListener('pointercancel', up);
  hud.addEventListener('wheel', (e) => { if (!st) return; e.preventDefault(); turn(e.deltaY > 0 ? 1 : -1); }, { passive: false });

  // ---------- start and stop ----------
  let saved = null;
  function start(s) {
    S = s; if (!root || root.parent !== s.scene) { if (root) root.removeFromParent(); build(); }
    root.visible = true; if (!saved) saved = s.st.pos.clone();
    st = fresh(); B = null; setBuild(0);
    hud.hidden = false; $('.ck-end').hidden = true; document.body.classList.add('playing');
    if (window.__dbg) window.__dbg.parts = { get B() { return B; }, get st() { return st; }, tut, // tests only: place a part (or all), or move one to its socket's screen spot
      place(i) { const p = B.parts[i]; const sk = B.sockets.find((o) => o.kind === p.kind && ready(o)); if (!sk) return false; p.rot = 0; held = p; p.at = sk; up(); return true; },
      screenOf(i) { const sk = B.sockets[i]; asm.localToWorld(_w.copy(sk.foot)).project(cam); return [(_w.x + 1) / 2 * innerWidth, (1 - _w.y) / 2 * innerHeight]; },
      partScreen(i) { B.parts[i].g.getWorldPosition(_w).project(cam); return [(_w.x + 1) / 2 * innerWidth, (1 - _w.y) / 2 * innerHeight]; } };
    tut.maybe(); toast('The parts bench · three models against the clock', { ms: 2600 });
  }
  function stop() {
    if (!st) return; st = null; held = null; hud.hidden = true; hud.classList.remove('hold', 'over'); document.body.classList.remove('playing'); if (root) root.visible = false;
    if (tut.isOpen) tut.close();
    if (S && saved) { S.st.pos.copy(saved); S.st.vel.set(0, 0, 0); } saved = null; if (S && S.astro) S.astro.visible = true;
  }
  return { start, stop, frame, get active() { return !!st; } };
}
