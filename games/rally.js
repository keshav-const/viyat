// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Rover rally: a loop of gates laid out on open, drivable ground round each world's landing pad. Press R while
// driving and the rover is put on the start grid behind the start/finish arch; after a 3-2-1 the clock runs and the
// gates must be driven through in order (miss one and you go back for it) and back under the arch to finish. Split
// times are kept against your best, and a ghost of your best run (sampled ten times a second, eased between) races
// you. The rover is still driven with the normal controls and the camera is the normal one: this adds the course,
// the clock and a small HUD on top. Esc quits, R starts again.
import * as THREE from 'three';
import { records } from './records.js';
import { tutorial } from './kit.js';
import { buildRover } from '../rover.js';

// each world's course: the gates in order, [x, z]; the first is the start and finish arch. Laid over open ground
// clear of buildings, water and steep slopes (each was driven through by a test script)
const COURSES = {
  technova: [[10, -30], [-5, -68], [-40, -45], [-85, -50], [-95, -5], [-80, 40], [-45, 65], [5, 92], [45, 90], [15, 48], [38, 10], [45, -15]],
  ekatva: [[10, -30], [25, -85], [45, -135], [40, -190], [5, -235], [-35, -225], [-40, -180], [-25, -140], [-25, -100], [-20, -60]],
  arena: [[25, -15], [60, -45], [105, -30], [130, 20], [120, 80], [80, 120], [20, 130], [-40, 110], [-80, 60], [-85, 5], [-45, 35], [0, 40]],
  cosmos: [[10, -30], [40, -75], [100, -80], [150, -40], [160, 30], [120, 90], [50, 120], [-20, 110], [-80, 70], [-110, 10], [-90, -50], [-40, -60]],
};
const NAMES = { technova: 'Technova', ekatva: 'Ekatva', arena: 'The Arena', cosmos: 'Cosmos' };
const HW0 = 7.5, POST_H = 4.6, GRID_BACK = 18; // half the gate's width (wider in Cosmos's low gravity, where the rover floats), its height, how far behind the arch the grid is
const HWS = { cosmos: 10 };

export const fmt = (t) => { if (t == null) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
export const fmtD = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;

// a short tone (countdown beeps, gate chimes) on a small audio context of our own
let ac = null;
export function beep(f, dur = 0.12, gain = 0.18, f2 = 0) {
  try {
    ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}

// the HUD's look, shared with the ring course (games/rings.js)
const CSS = `
.coursehud { pointer-events: none; cursor: default; }
.coursehud .tut, .coursehud .tut-q, .coursehud .ck-end, .coursehud button { pointer-events: auto; }
.coursehud .tut-q { left: auto; right: 280px; top: 84px; }
.coursehud .cs-panel { position: absolute; top: 84px; right: 32px; width: 236px; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); border-left: 2px solid var(--amber, #FFB200); padding: 10px 14px 11px; color: var(--ink, #E8E6E1); }
.coursehud .cs-k { color: var(--dim, #B8B6B0); letter-spacing: 0.08em; text-transform: uppercase; font-size: 10.5px; }
.coursehud .cs-t { display: block; font-size: 30px; color: #fff; letter-spacing: 0.03em; margin: 2px 0 4px; font-variant-numeric: tabular-nums; }
.coursehud .cs-row { display: flex; justify-content: space-between; font-size: 11px; color: var(--dim, #B8B6B0); margin-top: 2px; font-variant-numeric: tabular-nums; }
.coursehud .cs-row b { color: var(--ink, #E8E6E1); font-weight: 400; }
.coursehud .cs-split { height: 16px; margin-top: 5px; font-size: 12px; font-variant-numeric: tabular-nums; }
.coursehud .cs-split.ahead { color: #8fd18a; } .coursehud .cs-split.behind { color: #ff8f7a; }
.coursehud .cs-dots { display: flex; gap: 3px; margin-top: 7px; } .coursehud .cs-dots i { flex: 1; height: 3px; background: rgba(232, 230, 225, 0.18); }
.coursehud .cs-dots i.on { background: var(--amber, #FFB200); } .coursehud .cs-dots i.nx { background: rgba(255, 178, 0, 0.45); }
.coursehud .cs-hint { margin-top: 8px; color: var(--dim, #B8B6B0); font-size: 10.5px; line-height: 1.5; white-space: nowrap; }
.coursehud .cs-mark { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px; color: var(--amber, #FFB200); font-size: 11px; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8); white-space: nowrap; }
.coursehud .cs-mark i { width: 12px; height: 12px; border: 2px solid var(--amber, #FFB200); transform: rotate(45deg); }
.coursehud .cs-mark.off i { width: 0; height: 0; border: 0; border-left: 9px solid transparent; border-right: 9px solid transparent; border-bottom: 16px solid var(--amber, #FFB200); transform: rotate(var(--a, 0deg)); }
.coursehud .cs-mark[hidden], .coursehud .cs-panel[hidden] { display: none; }
.coursehud .ck-end { top: 56%; }
.coursehud .cs-splits { display: grid; grid-template-columns: auto 1fr auto; gap: 2px 12px; margin: 10px 0 2px; font-size: 11px; color: var(--dim, #B8B6B0); font-variant-numeric: tabular-nums; max-height: 236px; overflow: auto; }
.coursehud .cs-splits b { font-weight: 400; color: var(--ink, #E8E6E1); text-align: right; } .coursehud .cs-splits .ahead { color: #8fd18a; } .coursehud .cs-splits .behind { color: #ff8f7a; }
@media (max-width: 1100px) { .coursehud .cs-panel { top: 76px; right: 12px; width: 200px; } .coursehud .tut-q { right: 222px; top: 76px; } }
`;
export function courseCss() { if (document.getElementById('course-css')) return; const st = document.createElement('style'); st.id = 'course-css'; st.textContent = CSS; document.head.append(st); }

// a HUD for a timed course: the panel, the marker for the next target, the countdown flash and the finish card
export function courseHud(id, { title, flag, steps, again, leave }) {
  courseCss();
  const hud = document.createElement('div'); hud.id = id; hud.className = 'gamehud coursehud'; hud.hidden = true;
  hud.innerHTML = `<div class="cs-panel mono"><span class="cs-k"></span><b class="cs-t">0:00.00</b>
      <div class="cs-row"><span class="cs-n"></span><span>Best <b class="cs-best">–</b></span></div><div class="cs-split"></div><div class="cs-dots"></div>
      <div class="cs-hint">R again · Esc quit · ? help</div></div>
    <div class="cs-mark mono"><i></i><span></span></div><div class="ck-flash serif"></div>
    <div class="ck-end" hidden><span class="mono dim small cs-end-k"></span><h2 class="serif cs-end-t"></h2><p class="mono small cs-end-s"></p><div class="cs-splits mono"></div>
      <div class="ck-end-b"><button type="button" class="cs-again">Again · R</button><button type="button" class="cs-leave">Close · Esc</button></div></div>`;
  document.body.append(hud);
  const $ = (c) => hud.querySelector(c);
  $('.cs-again').addEventListener('click', (e) => { e.currentTarget.blur(); again(); });
  $('.cs-leave').addEventListener('click', (e) => { e.currentTarget.blur(); leave(); });
  const tut = tutorial(hud, { flag, title, steps });
  const flashEl = $('.ck-flash'), mark = $('.cs-mark'), _v = new THREE.Vector3();
  return {
    el: hud, $, tut,
    flash(text, cls = '') { flashEl.className = 'ck-flash serif ' + cls; flashEl.textContent = text; void flashEl.offsetWidth; flashEl.classList.add('go'); },
    // the marker over the next target, or at the edge of the screen pointing to it when it is out of view
    mark(cam, p, label) {
      if (!p) { mark.hidden = true; return; } mark.hidden = false;
      _v.copy(p).project(cam); let x = _v.x, y = _v.y; const behind = _v.z > 1; if (behind) { x = -x; y = -y; if (Math.abs(y) < 0.2) y = -0.6; }
      const off = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.82;
      if (off) { const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.82, 1e-3); x *= k; y *= k; mark.style.setProperty('--a', `${Math.atan2(x, y)}rad`); }
      mark.classList.toggle('off', off);
      mark.style.left = `${(x * 0.5 + 0.5) * innerWidth}px`; mark.style.top = `${(0.5 - y * 0.5) * innerHeight}px`; mark.lastChild.textContent = label;
    },
    dots(n, done) { const d = $('.cs-dots'); if (d.childElementCount !== n) d.innerHTML = '<i></i>'.repeat(n); [...d.children].forEach((e, i) => { e.className = i < done ? 'on' : i === done ? 'nx' : ''; }); },
    split(d) { const s = $('.cs-split'); if (d == null) { s.textContent = ''; s.className = 'cs-split'; return; } s.textContent = `${fmtD(d)} on your best`; s.className = 'cs-split ' + (d < 0 ? 'ahead' : 'behind'); },
    end(kicker, head, sub, rows) {
      $('.cs-end-k').textContent = kicker; $('.cs-end-t').textContent = head; $('.cs-end-s').textContent = sub;
      $('.cs-splits').innerHTML = rows.map(([a, b, c, cl]) => `<span>${a}</span><b>${b}</b><span class="${cl || ''}">${c}</span>`).join(''); $('.ck-end').hidden = false;
    },
    get ended() { return !$('.ck-end').hidden; },
    hideEnd() { $('.ck-end').hidden = true; },
  };
}

// a soft vertical gradient (bright at the foot, gone at the top): the beam over the next target
let _beamTex = null;
export function beamTex() {
  if (_beamTex) return _beamTex; const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0.9)'); x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  return (_beamTex = new THREE.CanvasTexture(c));
}
export function makeBeam(r = 1.1, h = 70) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa52e), alphaMap: beamTex(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  m.geometry.translate(0, h / 2, 0); m.renderOrder = 2; m.frustumCulled = false; return m;
}
// a plate with a few words or a number on it, readable from both sides
export function plate(text, w, h, { bg = '#15171a', fg = '#ffb200', chequer = false, font = 'JetBrains Mono, monospace' } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  if (chequer) { const s = c.height / 4; for (let j = 0; j < 4; j++) for (let i = 0; i * s < c.width; i++) if ((i + j) % 2 === 0) { x.fillStyle = '#e8e6e1'; x.fillRect(i * s, j * s, s, s); } x.fillStyle = 'rgba(17,18,20,0.82)'; x.fillRect(c.width * 0.18, 0, c.width * 0.64, c.height); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(c.height * 0.5)}px ${font}`; x.fillText(text, c.width / 2, c.height * 0.54, c.width * 0.6);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, toneMapped: false }));
}
// lamp colours: the next target, the ones after it, and the ones already passed
export const LAMP = { next: new THREE.Color(0xffa31a), soon: new THREE.Color(0xf2ece2), later: new THREE.Color(0x9a958c), done: new THREE.Color(0x3c3b39), idle: new THREE.Color(0xffb22e) };

export function createRally({ toast, onTask = () => {}, blocked = () => false }) {
  let S = null, C = null; // the surface, and its course (built for its scene)
  let st = null; // a run: { phase: 'count'|'run'|'done', t, cd, next, splits, frames, rec }
  let ghost = null, ghostG = null;
  const hud = courseHud('rally', {
    title: 'Rover rally', flag: 'viyat-tut-rally', again: () => S && start(S), leave: () => stop(),
    steps: [
      { h: 'Rover rally', p: '<p>A loop of gates round the landing pad. Drive through every gate <b>in order</b> and back under the arch to finish; the clock starts on GO.</p><p>Press <kbd>R</kbd> while driving within 160 m of the start arch to be put on the start grid.</p>' },
      { h: 'The gates', p: '<p>The next gate glows amber and has a beam of light over it; the marker on screen points to it when it is out of view.</p><p>Miss a gate and you have to turn back and go through it: the gates count only in order.</p>' },
      { h: 'Your ghost', p: '<p>Your best time on each world is kept, with split times at every gate. Next time a pale ghost of that run drives the course beside you: beat it.</p><p><kbd>Shift</kbd> boosts. <kbd>R</kbd> starts again, <kbd>Esc</kbd> quits, the <kbd>?</kbd> button shows this again.</p>' },
    ] });

  // ---------- the course ----------
  const postGeo = new THREE.CylinderGeometry(0.16, 0.22, 1, 10).translate(0, 0.5, 0), stripGeo = new THREE.BoxGeometry(0.07, 1, 0.07).translate(0, 0.5, 0), footGeo = new THREE.CylinderGeometry(0.5, 0.6, 0.3, 12);
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d30, metalness: 0.55, roughness: 0.45 });
  function build(s) {
    if (C) { C.root.removeFromParent(); }
    const pts = COURSES[s.key]; if (!pts) { C = null; return; }
    const root = new THREE.Group(); root.name = 'rally'; s.scene.add(root);
    const n = pts.length, gates = [], HW = HWS[s.key] || HW0;
    // the racing line is cleared of rocks and trees (a closed loop through every gate, a little wider than the gates);
    // the rest of the land keeps them
    if (s.keepOut) { const R2 = (HW + 2.5) ** 2;
      s.keepOut((x, z) => { for (let i = 0; i < n; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], dx = bx - ax, dz = bz - az;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), ex = ax + dx * u - x, ez = az + dz * u - z; if (ex * ex + ez * ez < R2) return true; }
        return false; }); }
    for (let i = 0; i < n; i++) {
      const [x, z] = pts[i], [px, pz] = pts[(i + n - 1) % n], [nx, nz] = pts[(i + 1) % n];
      const f = new THREE.Vector3(nx - px, 0, nz - pz).normalize(), r = new THREE.Vector3(-f.z, 0, f.x), c = new THREE.Vector3(x, s.groundAt(x, z), z);
      const g = new THREE.Group(), lamp = new THREE.MeshBasicMaterial({ color: LAMP.later.clone(), toneMapped: false });
      const tops = [];
      for (const k of [-1, 1]) {
        const p = c.clone().addScaledVector(r, k * HW); p.y = s.groundAt(p.x, p.z) - 0.25;
        const post = new THREE.Mesh(postGeo, metal); post.position.copy(p); post.scale.y = POST_H + 0.25; post.castShadow = true; g.add(post);
        const foot = new THREE.Mesh(footGeo, metal); foot.position.copy(p).add(new THREE.Vector3(0, 0.3, 0)); g.add(foot);
        const strip = new THREE.Mesh(stripGeo, lamp); strip.position.copy(p).addScaledVector(r, -k * 0.2); strip.position.y += 0.7; strip.scale.y = POST_H - 0.9; g.add(strip);
        tops.push(p.clone().add(new THREE.Vector3(0, POST_H + 0.25, 0)));
      }
      // the crossbar, and the lamp strip under it
      const mid = tops[0].clone().add(tops[1]).multiplyScalar(0.5), len = tops[0].distanceTo(tops[1]);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, len), metal); bar.position.copy(mid); bar.lookAt(tops[1]); g.add(bar);
      const under = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, len - 0.8), lamp); under.position.copy(mid); under.lookAt(tops[1]); under.position.y -= 0.22; g.add(under);
      // the number (or, on the arch, its name) on a plate under the bar, facing along the course
      const pl = i === 0 ? plate('ROVER RALLY', 7, 1.1, { chequer: true }) : plate(String(i), 1.4, 1.0);
      pl.position.copy(mid); pl.position.y -= 0.95; pl.lookAt(pl.position.clone().sub(f)); g.add(pl);
      root.add(g);
      gates.push({ c, f, r, g, lamp, i, mid });
    }
    const beam = makeBeam(); beam.visible = false; root.add(beam);
    const g0 = gates[0], grid = g0.c.clone().addScaledVector(g0.f, -GRID_BACK); grid.y = s.groundAt(grid.x, grid.z);
    C = { key: s.key, scene: s.scene, root, gates, beam, grid, HW, yaw: Math.atan2(-g0.f.x, -g0.f.z) };
    paint();
  }
  // the lamps: the next gate amber with the beam over it, the one after brighter than the rest
  function paint() {
    if (!C) return; const n = C.gates.length;
    for (const g of C.gates) {
      let col = LAMP.later, show = true;
      if (!st) { col = g.i === 0 ? LAMP.idle : LAMP.later; show = g.i === 0; }
      else { const k = st.next; const want = k % n; if (g.i === want) col = LAMP.next; else if (g.i === (k + 1) % n && k + 1 <= n) col = LAMP.soon; else if (g.i !== 0 && g.i < k) col = LAMP.done; }
      g.lamp.color.copy(col); g.g.visible = show;
    }
    const nx = st && st.phase !== 'done' ? C.gates[st.next % n] : null;
    C.beam.visible = !!nx; if (nx) C.beam.position.copy(nx.c);
  }

  // ---------- the ghost ----------
  function ghostMesh() {
    if (ghostG) return ghostG;
    const g = buildRover(), mat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, emissive: 0x3a4a5a, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.6 });
    const lights = []; g.traverse((o) => { if (o.isLight) lights.push(o); else if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; } });
    for (const l of lights) l.removeFromParent();
    g.visible = false; return (ghostG = g);
  }
  const _e = new THREE.Euler(), lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  function poseGhost(t) {
    if (!ghost || !ghostG) return; const F = ghost.frames, N = F.length / 7; if (N < 2) return;
    const u = t * 10, i = Math.min(N - 2, Math.floor(u)), k = Math.min(1, u - i), a = i * 7, b = a + 7;
    ghostG.position.set(F[a + 1] + (F[b + 1] - F[a + 1]) * k, F[a + 2] + (F[b + 2] - F[a + 2]) * k, F[a + 3] + (F[b + 3] - F[a + 3]) * k);
    ghostG.quaternion.setFromEuler(_e.set(lerpA(F[a + 5], F[b + 5], k), lerpA(F[a + 4], F[b + 4], k), lerpA(F[a + 6], F[b + 6], k), 'YXZ'));
    ghostG.visible = true;
  }

  // ---------- a run ----------
  const id = () => 'rally:' + S.key;
  function hold() { // the rover sits on the grid, facing the arch
    const r = S.rover; r.pos.set(C.grid.x, S.groundAt(C.grid.x, C.grid.z), C.grid.z); r.yaw = C.yaw; r.vel.set(0, 0, 0); r.speed = 0; r.vy = 0; r.air = false; r.steer = 0;
  }
  function start(s) {
    S = s; if (!C || C.scene !== s.scene) build(s); if (!C) return;
    if (s.st.phase !== 'drive') { toast('Get in the rover (E), then press R for the rally', { ms: 2600 }); return; }
    const best = records.gameBest(id());
    ghost = records.ghost ? records.ghost(id()) : null; if (ghost && (!ghost.frames || ghost.frames.length < 14)) ghost = null;
    if (ghost) { const g = ghostMesh(); if (g.parent !== s.scene) s.scene.add(g); g.visible = false; poseGhost(0); }
    else if (ghostG) ghostG.visible = false;
    st = { phase: 'count', t: 0, cd: 3, next: 1, splits: [], frames: [], rec: 0, best: best ? best.v : null, prev: new THREE.Vector3(), warned: -1 };
    hold(); st.prev.copy(s.rover.pos);
    hud.el.hidden = false; hud.hideEnd(); hud.split(null); hud.$('.cs-k').textContent = `Rover rally · ${NAMES[s.key] || s.key}`;
    hud.$('.cs-best').textContent = fmt(st.best); hud.$('.cs-t').textContent = fmt(0); paint(); draw();
    hud.tut.maybe(); if (!hud.tut.isOpen) { hud.flash('3'); beep(520); }
    if (window.__dbg) window.__dbg.rally = { get st() { return st; }, get C() { return C; }, get ghost() { return ghost; }, COURSES, start: () => start(S), stop, fmt }; // tests only
  }
  function stop() {
    st = null; hud.el.hidden = true; hud.hideEnd(); hud.mark(null); if (ghostG) ghostG.visible = false; paint();
  }
  function draw() {
    const n = C.gates.length;
    hud.$('.cs-n').innerHTML = st.phase === 'done' ? 'Finished' : st.next >= n ? 'To the <b>finish</b>' : `Gate <b>${st.next}</b> / ${n - 1}`;
    hud.dots(n, st.next - 1);
  }
  function pass(i) {
    const n = C.gates.length, t = st.t; st.splits.push(+t.toFixed(2));
    const g = ghost && ghost.splits ? ghost.splits[st.splits.length - 1] : null;
    hud.split(g != null ? t - g : null);
    if (st.next >= n) { finish(); return; }
    st.next++; beep(880, 0.14, 0.16, 1180); paint(); draw();
  }
  function finish() {
    const t = +st.t.toFixed(2), key = S.key, prevBest = st.best, hadGhost = !!ghost, ghostT = ghost ? ghost.t : null;
    st.phase = 'done'; st.frames.push(...frame(t));
    dispatchEvent(new CustomEvent('viyat-game-end', { detail: { game: 'rally', v: t, low: true, text: fmt(t) } })); // for a head-to-head (Together)
    const better = records.setGameBest(id(), t, true);
    if (better && records.setGhost) records.setGhost(id(), { t, splits: st.splits, frames: st.frames });
    beep(660, 0.18, 0.2); setTimeout(() => beep(990, 0.35, 0.2), 160);
    onTask('rally1'); if (hadGhost && t < ghostT) onTask('ghost');
    if (Object.keys(COURSES).every((k) => records.gameBest('rally:' + k))) onTask('rally4');
    const rows = st.splits.map((v, i) => { const g = hadGhost && ghost.splits ? ghost.splits[i] : null; return [i + 1 === st.splits.length ? 'Finish' : `Gate ${i + 1}`, fmt(v), g != null ? fmtD(v - g) : '', g != null ? (v - g < 0 ? 'ahead' : 'behind') : '']; });
    hud.end(`Rover rally · ${NAMES[key] || key}`, fmt(t), better ? (prevBest != null ? `A new best, ${fmtD(t - prevBest)} on ${fmt(prevBest)}. Your ghost drives this run next time.` : 'Your first time on this course: next time its ghost races you.') : `Best ${fmt(prevBest)} · ${fmtD(t - prevBest)}`, rows);
    hud.flash(better ? 'New best' : 'Finish', 'big'); paint(); draw(); hud.mark(null); if (better) hud.$('.cs-best').textContent = fmt(t);
  }
  const frame = (t) => { const r = S.rover; return [+t.toFixed(2), +r.pos.x.toFixed(2), +r.pos.y.toFixed(2), +r.pos.z.toFixed(2), +r.yaw.toFixed(3), +(r.pitch || 0).toFixed(3), +(r.roll || 0).toFixed(3)]; };

  const _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function update(dt, s) {
    if (!st) return;
    if (s.st.phase !== 'drive') { if (st.phase !== 'done') toast('Rally abandoned · you left the rover', { ms: 2400 }); stop(); return; }
    const r = s.rover, n = C.gates.length;
    if (st.phase === 'count') {
      hold(); st.prev.copy(r.pos); if (hud.tut.isOpen) return;
      const before = Math.ceil(st.cd); st.cd -= dt; const now = Math.ceil(st.cd);
      if (now !== before && now > 0) { hud.flash(String(now)); beep(520); }
      if (st.cd <= 0) { st.phase = 'run'; st.t = 0; st.rec = 0; st.frames.push(...frame(0)); hud.flash('Go', 'big'); beep(1040, 0.3, 0.22); }
      poseGhost(0);
    } else if (st.phase === 'run') {
      st.t += dt;
      while (st.rec + 0.1 <= st.t + 1e-6) { st.rec = +(st.rec + 0.1).toFixed(1); st.frames.push(...frame(st.rec)); }
      // crossing the next gate's line between its posts, going the course's way
      const g = C.gates[st.next % n];
      _p.copy(st.prev).sub(g.c); _q.copy(r.pos).sub(g.c);
      const d0 = _p.dot(g.f), d1 = _q.dot(g.f);
      if (d0 < 0 && d1 >= 0) {
        const k = d0 / (d0 - d1), lat = (_p.dot(g.r)) + (_q.dot(g.r) - _p.dot(g.r)) * k;
        if (Math.abs(lat) < C.HW + 0.6) pass(g.i); else if (Math.abs(lat) < 25) { hud.flash(`Missed gate ${st.next >= n ? '(finish)' : st.next}`, 'out'); beep(200, 0.3, 0.2); }
      } else {
        // through a later gate first: say which one is wanted
        for (const o of C.gates) { if (o === g || (o.i !== 0 && o.i < st.next)) continue;
          _p.copy(st.prev).sub(o.c); _q.copy(r.pos).sub(o.c); const e0 = _p.dot(o.f), e1 = _q.dot(o.f);
          if (e0 < 0 && e1 >= 0 && Math.abs(_q.dot(o.r)) < C.HW && st.warned !== o.i) { st.warned = o.i; hud.flash(`Gate ${st.next >= n ? 'finish' : st.next} first`, 'out'); beep(200, 0.3, 0.2); } }
      }
      hud.$('.cs-t').textContent = fmt(st.t); poseGhost(st.t);
    } else { st.after = (st.after || 0) + dt; poseGhost(st.t + st.after); } // the ghost drives on to its own finish
    st.prev.copy(r.pos);
    if (st.phase !== 'done') { const g = C.gates[st.next % n]; hud.mark(s.camera, g.mid, `${st.next >= n ? 'Finish' : 'Gate ' + st.next} · ${Math.round(Math.hypot(g.c.x - r.pos.x, g.c.z - r.pos.z))} m`); }
  }

  // ---------- keys ----------
  addEventListener('keydown', (e) => {
    if (!S || blocked()) return;
    if (st && hud.tut.isOpen && hud.tut.key(e)) { e.stopImmediatePropagation(); e.preventDefault(); if (!hud.tut.isOpen && st.phase === 'count') { hud.flash('3'); beep(520); } return; }
    if (e.code === 'KeyR' && !e.repeat && S.st.phase === 'drive') { e.stopImmediatePropagation(); start(S); return; }
    if (!st && !hud.ended) return;
    if (e.code === 'Escape') { e.stopImmediatePropagation(); stop(); }
  }, true);

  return {
    get active() { return !!st && st.phase !== 'done'; },
    // what R does here: in the rover anywhere on a world with a course; on foot by the arch, a hint
    here(s) {
      if (!s || !COURSES[s.key] || (st && st.phase !== 'done')) return null;
      const [x, z] = COURSES[s.key][0], d = Math.hypot(s.st.pos.x - x, s.st.pos.z - z);
      if (s.st.phase === 'drive') return d < 160 ? ['rally', 'Rover rally · R'] : null;
      if (s.st.phase === 'walk' && d < 14) return ['rally-walk', 'Rover rally: get in the rover, then R'];
      return null;
    },
    start, stop,
    frame(dt, s) { S = s; if (!C || C.scene !== s.scene) build(s); update(dt, s); },
    leave() { stop(); if (C) { C.root.removeFromParent(); C = null; } if (ghostG) ghostG.removeFromParent(); S = null; },
  };
}
