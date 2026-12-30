// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Jetpack rings: ten rings hung in the air over a place on each world (weaving along the rim of Technova's canyon,
// up and over the Fort's wall between its towers on Ekatva, round the Ground's bowl on The Arena, spiralling up
// round the Observatory on Cosmos). Stand on the course's pad and press R; after a 3-2-1 fly through the rings in
// order (jump, then press Space again in the air and hold it). Each ring refills the jetpack, so a ring is always in
// reach of the last one. You fly with the normal controls and camera; this adds the rings, the clock and the HUD.
import * as THREE from 'three';
import { records } from './records.js';
import { courseHud, makeBeam, plate, beep, fmt, fmtD, LAMP } from './rally.js';
import { FORT } from '../fields.js';

// the Fort's own frame (its gate, local +z, looks toward the landing site): local x, z to world
const FRY = Math.atan2(-FORT[0], -FORT[1]), fc = Math.cos(FRY), fs = Math.sin(FRY);
const fort = ([x, z, y]) => [FORT[0] + x * fc + z * fs, FORT[1] - x * fs + z * fc, y];
// the Observatory's spiral: ten rings 27 m out from the dome, 12 m apart, climbing as they go round
const OBS = [-120, -185], spiral = Array.from({ length: 10 }, (_, k) => [OBS[0] + 27 * Math.sin(k * 0.444), OBS[1] + 27 * Math.cos(k * 0.444), 17 + k * 1.2]);

// each world's course: the pad you start from [x, z] and the rings in order [x, z, height of the ring's centre]
const COURSES = {
  technova: { name: 'Canyon rim', pad: [168, -162], rings: [[173, -151, 18], [179, -140.5, 21], [173, -130, 19], [179, -119.5, 23], [173, -109, 20], [179, -98.5, 22], [173, -88, 18], [179, -77.5, 20], [173, -67, 17], [178, -56, 16]] },
  ekatva: { name: 'The Fort', pad: fort([0, 72]), rings: [[-5, 62, 35], [-13, 54, 42], [-21, 46, 50], [-26, 37, 56], [-18, 27, 50], [-6, 20, 46], [6, 20, 46], [17, 27, 50], [26, 37, 56], [20, 47, 43]].map(fort) },
  arena: { name: 'The Ground', pad: [-16, -100], rings: [[-16, -111.9, 18], [-23.4, -120.8, 16.6], [-31.5, -129.5, 15.1], [-36.2, -140.4, 15], [-39.2, -151.3, 15.2], [-32.6, -161.2, 16.9], [-24.4, -168.4, 18.2], [-12.5, -169.5, 18.8], [-3.4, -164.3, 18.2], [4, -155, 17]] },
  cosmos: { name: 'The Observatory', pad: [-120, -146], rings: spiral },
};
const NAMES = { technova: 'Technova', ekatva: 'Ekatva', arena: 'The Arena', cosmos: 'Cosmos' };
const RR = 2.6; // the ring's inner radius

export function createRings({ toast, onTask = () => {}, blocked = () => false }) {
  let S = null, C = null, st = null;
  const hud = courseHud('rings', {
    title: 'Jetpack rings', flag: 'viyat-tut-rings', again: () => S && start(S), leave: () => stop(),
    steps: [
      { h: 'Jetpack rings', p: '<p>Ten rings hung in the air. Fly through them <b>in order</b>; the clock starts on GO and stops at the last ring. Your best time on each world is kept.</p>' },
      { h: 'Flying', p: '<p><kbd>Space</kbd> to jump, then press <kbd>Space</kbd> again in the air and hold it to fire the jetpack. Steer with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>; hold <kbd>Shift</kbd> to fly faster.</p>' },
      { h: 'Fuel', p: '<p>Every ring fills the jetpack again, so the next one is always in reach: fly through, keep holding <kbd>Space</kbd>, head for the amber one.</p><p>Fall short and you can land, let the pack refill and hop back up. <kbd>R</kbd> starts again, <kbd>Esc</kbd> quits.</p>' },
    ] });

  // ---------- the course ----------
  // a ring: a dark metal hoop, its lamp a thin strip round the inside edge, four marker lugs at the quarters
  const frameGeo = new THREE.TorusGeometry(RR + 0.2, 0.15, 12, 64), ringGeo = new THREE.TorusGeometry(RR + 0.035, 0.05, 8, 64), discGeo = new THREE.CircleGeometry(RR, 40);
  const lugGeo = new THREE.BoxGeometry(0.22, 0.34, 0.42);
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d30, metalness: 0.55, roughness: 0.45 });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.7, roughness: 0.35 });
  function build(s) {
    if (C) C.root.removeFromParent();
    const D = COURSES[s.key]; if (!D) { C = null; return; }
    const root = new THREE.Group(); root.name = 'rings'; s.scene.add(root);
    const [px, pz] = D.pad, padP = new THREE.Vector3(px, s.groundAt(px, pz), pz);
    const pts = [padP, ...D.rings.map(([x, z, y]) => new THREE.Vector3(x, y, z))];
    const rings = D.rings.map((_, i) => {
      const c = pts[i + 1], a = pts[i], b = pts[Math.min(pts.length - 1, i + 2)], n = b.clone().sub(a); if (i === D.rings.length - 1) n.copy(c).sub(a); n.normalize();
      const g = new THREE.Group(); g.position.copy(c); g.lookAt(c.clone().add(n)); // the torus lies across its z axis: lookAt points z along the way
      const lamp = new THREE.MeshBasicMaterial({ color: LAMP.later.clone(), toneMapped: false }), ring = new THREE.Mesh(ringGeo, lamp); g.add(ring);
      g.add(new THREE.Mesh(frameGeo, frameM));
      for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4, lug = new THREE.Mesh(lugGeo, frameM); lug.position.set(Math.cos(a) * (RR + 0.36), Math.sin(a) * (RR + 0.36), 0); lug.rotation.z = a; g.add(lug); }
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa52e), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); g.add(disc);
      root.add(g); return { c, n, g, lamp, disc, i };
    });
    // the pad: a lit ring on the ground and a post with the course's name
    const pad = new THREE.Group(); pad.position.copy(padP);
    const padLamp = new THREE.MeshBasicMaterial({ color: LAMP.idle.clone(), toneMapped: false, side: THREE.DoubleSide });
    const disk = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.15, 48), padLamp); disk.rotation.x = -Math.PI / 2; disk.position.y = 0.06; pad.add(disk);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.15, 0.1, 48), metal); base.position.y = 0.02; pad.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), metal); post.position.set(2.6, 1.6, 0); pad.add(post);
    const sign = plate('JETPACK RINGS · R', 3.2, 0.55, { chequer: false }); sign.position.set(2.6, 3.0, 0); sign.rotation.y = Math.atan2(-padP.x, -padP.z); pad.add(sign); // facing the landing site
    root.add(pad);
    const beam = makeBeam(0.5, 60); beam.visible = false; root.add(beam);
    C = { scene: s.scene, root, rings, pad: padP, padLamp, beam, name: D.name };
    paint();
  }
  function paint() {
    if (!C) return; const k = st ? st.next : -1;
    for (const r of C.rings) {
      const col = !st ? LAMP.later : r.i === k ? LAMP.next : r.i === k + 1 ? LAMP.soon : r.i < k ? LAMP.done : LAMP.later;
      r.lamp.color.copy(col); r.disc.material.opacity = st && r.i === k && st.phase !== 'done' ? 0.1 : 0;
    }
    const nx = st && st.phase !== 'done' ? C.rings[k] : null; C.beam.visible = !!nx;
    if (nx) C.beam.position.set(nx.c.x, nx.c.y + RR + 0.3, nx.c.z);
  }

  // ---------- a run ----------
  const id = () => 'rings:' + S.key;
  const body = (out) => out.copy(S.st.pos).setY(S.st.pos.y + 1.0); // the middle of the astronaut
  function hold() { const p = S.st; p.pos.set(C.pad.x, S.groundAt(C.pad.x, C.pad.z), C.pad.z); p.vel.set(0, 0, 0); p.fuel = 1; }
  function start(s) {
    S = s; if (!C || C.scene !== s.scene) build(s); if (!C) return;
    if (s.st.phase !== 'walk') return;
    const best = records.gameBest(id());
    st = { phase: 'count', t: 0, cd: 3, next: 0, splits: [], best: best ? best.v : null, prev: new THREE.Vector3() };
    hold(); body(st.prev);
    hud.el.hidden = false; hud.hideEnd(); hud.split(null); hud.$('.cs-k').textContent = `Jetpack rings · ${C.name}`;
    hud.$('.cs-best').textContent = fmt(st.best); hud.$('.cs-t').textContent = fmt(0); paint(); draw();
    hud.tut.maybe(); if (!hud.tut.isOpen) { hud.flash('3'); beep(520); }
    if (window.__dbg) window.__dbg.rings = { get st() { return st; }, get C() { return C; }, COURSES, start: () => start(S), stop }; // tests only
  }
  function stop() { st = null; hud.el.hidden = true; hud.hideEnd(); hud.mark(null); paint(); }
  function draw() { const n = C.rings.length; hud.$('.cs-n').innerHTML = st.phase === 'done' ? 'Finished' : `Ring <b>${st.next + 1}</b> / ${n}`; hud.dots(n, st.next); }
  function pass() {
    const n = C.rings.length; st.splits.push(+st.t.toFixed(2)); S.st.fuel = 1; // each ring fills the pack
    st.next++; if (st.next >= n) { finish(); return; }
    beep(880, 0.14, 0.16, 1180); paint(); draw();
  }
  function finish() {
    const t = +st.t.toFixed(2), prev = st.best; st.phase = 'done';
    dispatchEvent(new CustomEvent('viyat-game-end', { detail: { game: 'rings', v: t, low: true, text: fmt(t) } })); // for a head-to-head (Together)
    const better = records.setGameBest(id(), t, true);
    beep(660, 0.18, 0.2); setTimeout(() => beep(990, 0.35, 0.2), 160);
    onTask('rings1'); if (Object.keys(COURSES).every((k) => records.gameBest('rings:' + k))) onTask('rings4');
    const rows = st.splits.map((v, i) => [`Ring ${i + 1}`, fmt(v), i ? `+${(v - st.splits[i - 1]).toFixed(2)}` : '', '']);
    hud.end(`Jetpack rings · ${NAMES[S.key]}`, fmt(t), better ? (prev != null ? `A new best, ${fmtD(t - prev)} on ${fmt(prev)}.` : 'Your first time round: now beat it.') : `Best ${fmt(prev)} · ${fmtD(t - prev)}`, rows);
    hud.flash(better ? 'New best' : 'Finish', 'big'); paint(); draw(); hud.mark(null); if (better) hud.$('.cs-best').textContent = fmt(t);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();
  function update(dt, s) {
    if (!st) return;
    if (s.st.phase !== 'walk') { if (st.phase !== 'done') toast('Ring course abandoned', { ms: 2200 }); stop(); return; }
    if (st.phase === 'count') {
      hold(); body(st.prev); if (hud.tut.isOpen) return;
      const before = Math.ceil(st.cd); st.cd -= dt; const now = Math.ceil(st.cd);
      if (now !== before && now > 0) { hud.flash(String(now)); beep(520); }
      if (st.cd <= 0) { st.phase = 'run'; st.t = 0; hud.flash('Go', 'big'); beep(1040, 0.3, 0.22); }
    } else if (st.phase === 'run') {
      st.t += dt; body(_p);
      // through the next ring's disc: the body's path crosses its plane inside the ring
      const r = C.rings[st.next]; _a.copy(st.prev).sub(r.c); _b.copy(_p).sub(r.c);
      const d0 = _a.dot(r.n), d1 = _b.dot(r.n);
      if ((d0 < 0 && d1 >= 0) || (d0 > 0 && d1 <= 0)) { const k = d0 / (d0 - d1); _a.lerp(_b, k); if (_a.length() < RR + 0.45) pass(); }
      else if (_b.length() < 1.2) pass(); // right in the middle of it
      // back through a ring already flown fills the pack again (a way back up after a miss)
      for (let i = 0; i < st.next; i++) { const q = C.rings[i]; _a.copy(st.prev).sub(q.c); _b.copy(_p).sub(q.c); const e0 = _a.dot(q.n), e1 = _b.dot(q.n);
        if (e0 * e1 <= 0 && e0 !== e1 && _a.lerp(_b, e0 / (e0 - e1)).length() < RR + 0.45) { S.st.fuel = 1; beep(700, 0.1, 0.1); } }
      // on the ground under a ring out of a jump's and a tankful's reach: say how to get back up
      const nx = C.rings[st.next]; if (st.next < C.rings.length && S.st.onGround && nx.c.y - S.st.pos.y > 11 && !st.toldHigh) { st.toldHigh = true; hud.flash('Too high from here', 'out'); toast('Fly back through a ring you have passed to fill the pack, or R to start again', { ms: 3600 }); }
      if (S.st.onGround && st.next < C.rings.length && nx.c.y - S.st.pos.y < 8) st.toldHigh = false;
      hud.$('.cs-t').textContent = fmt(st.t); st.prev.copy(_p);
    }
    if (st && st.phase !== 'done') { const r = C.rings[st.next]; hud.mark(s.camera, r.c, `Ring ${st.next + 1} · ${Math.round(r.c.distanceTo(s.st.pos))} m`); }
  }

  addEventListener('keydown', (e) => {
    if (!S || blocked()) return;
    if (st && hud.tut.isOpen && hud.tut.key(e)) { e.stopImmediatePropagation(); e.preventDefault(); if (!hud.tut.isOpen && st.phase === 'count') { hud.flash('3'); beep(520); } return; }
    if (!st && !hud.ended) return;
    if (e.code === 'KeyR' && !e.repeat) { e.stopImmediatePropagation(); if (S.st.phase === 'walk' && (st || nearPad(S))) start(S); else { stop(); } }
    else if (e.code === 'Escape') { e.stopImmediatePropagation(); stop(); }
  }, true);
  const nearPad = (s) => C && Math.hypot(s.st.pos.x - C.pad.x, s.st.pos.z - C.pad.z) < 5;

  return {
    get active() { return !!st && st.phase !== 'done'; },
    here(s) { if (!s || s.st.phase !== 'walk' || !COURSES[s.key] || (st && st.phase !== 'done')) return null; const [x, z] = COURSES[s.key].pad; return Math.hypot(s.st.pos.x - x, s.st.pos.z - z) < 5 ? ['rings', 'Jetpack rings · R'] : null; },
    start, stop, pad: (k) => COURSES[k] && COURSES[k].pad, // [x, z] of a world's pad (missions point at it)
    frame(dt, s) { S = s; if (!C || C.scene !== s.scene) build(s); update(dt, s); },
    leave() { stop(); if (C) { C.root.removeFromParent(); C = null; } S = null; },
  };
}
