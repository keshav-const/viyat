// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The other players, drawn: on your world, their astronaut in their suit colour, walking, running, sitting, waving
// and flying the jetpack with the same gait as yours; at the wheel of their rover (sitting in it, wheels turning,
// lamps lit at night) or in their lander (engines firing); in space, their own ship. A name plate over each (name
// and distance when near, only their number when far), with a speech bubble for a phrase; their beacons where they
// planted them, lit in their colour; and at night a soft beam from their helmet lamp and their rover's headlamps.
// Movement is smooth: each player sends where they are about twelve times a second, and they are drawn a little
// in the past (120 ms), between the two reports either side of that moment, so a late or lost report does not jolt.
// No real lights are added for friends (each new light would make every material rebuild): beams are drawn glows.
import * as THREE from 'three';
import { buildAstronaut, poseAstronaut, seatAstronaut } from '../astronaut.js';
import { buildRover, poseRover, SEAT } from '../rover.js';
import { buildLander, poseLander } from '../lander.js';
import { DESIGNS, animateVessel } from '../vessels.js';
import { buildCrawler, poseCrawler, CSEATS, CRAWLER_HW } from '../crawler.js';
const RSEATS = [SEAT, new THREE.Vector3(-SEAT.x, SEAT.y, SEAT.z)];

const DELAY = 120, NEAR = 150; // ms drawn behind; metres within which a plate shows name and distance
const lerp = THREE.MathUtils.lerp, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _seat = new THREE.Vector3();
const noLights = (g) => { const l = []; g.traverse((o) => { if (o.isLight) l.push(o); }); for (const o of l) { o.parent.remove(o); if (o.target && o.target.parent) o.target.parent.remove(o.target); } return g; };

// a soft beam: an open cone, brightest at its apex, drawn additively (a lamp's light in the air, not on the ground)
let beamGeo = null;
function beam(len, r, col) {
  if (!beamGeo) beamGeo = new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(col) }, uK: { value: 0 } },
    vertexShader: 'varying float vZ; varying vec3 vN, vV; void main(){ vZ = -position.z; vec4 w = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'uniform vec3 uC; uniform float uK; varying float vZ; varying vec3 vN, vV; void main(){ float f = pow(abs(dot(vN, vV)), 1.5); float z = clamp(vZ, 0.0, 1.0); gl_FragColor = vec4(uC * uK * (1.0 - z) * (1.0 - z) * f * 0.09, 1.0); }' });
  const b = new THREE.Mesh(beamGeo, m); b.scale.set(r, r, len); b.frustumCulled = false; b.renderOrder = 5; return b;
}

// the driving state a friend's vehicle is posed from (filled from what they send)
const fakeState = () => ({ pos: new THREE.Vector3(), bump: 0, float: false, pitch: 0, yaw: 0, roll: 0, air: false, spin: 0, steer: 0, speed: 0, thr: 0, brk: 0, odo: 0, clamp: 0 });

export function createAvatars() {
  const layer = document.createElement('div'); layer.id = 'tg-plates'; document.body.append(layer);
  const P = new Map(); // pid → { m, buf, astro, rover, lander, ship, beacons, scene, plate, bubble }
  let shown = [];

  function plateFor(r) {
    if (r.plate) return r.plate;
    const el = document.createElement('div'); el.className = 'tg-plate'; el.innerHTML = '<q></q><i></i><b></b><span></span>'; layer.append(el);
    return (r.plate = el);
  }
  function entry(pid) { let r = P.get(pid); if (!r) { r = { buf: [], beaconList: [], beacons: [] }; P.set(pid, r); } return r; }

  function push(pid, s) { const r = entry(pid); r.buf.push({ at: performance.now(), s }); if (r.buf.length > 30) r.buf.shift(); }
  function members(list, me) {
    const keep = new Set();
    for (const m of list) { if (m.pid === me) continue; keep.add(m.pid); const r = entry(m.pid); r.m = m; if (r.astro) r.astro.accent.color.set(m.color); for (const b of r.beacons) b.lamp.material.color.set(m.color); }
    for (const pid of [...P.keys()]) if (!keep.has(pid)) drop(pid);
  }
  function unscene(r) {
    for (const k of ['astro', 'rover', 'crawler', 'lander']) { const o = r[k]; if (o && r.scene) r.scene.remove(o.root || o); r[k] = null; }
    for (const b of r.beacons) if (r.scene) r.scene.remove(b.g); r.beacons = []; r.beaconKey = '';
    r.scene = null;
  }
  function drop(pid) { const r = P.get(pid); if (!r) return; unscene(r); if (r.ship && r.space) r.space.remove(r.ship); if (r.plate) r.plate.remove(); P.delete(pid); }
  function clear() { for (const pid of [...P.keys()]) drop(pid); }

  // a phrase: a bubble over their plate for a few seconds
  function bubble(pid, text) { const r = P.get(pid); if (!r) return; const el = plateFor(r); el.querySelector('q').textContent = text; el.classList.add('says'); clearTimeout(r.bt); r.bt = setTimeout(() => el.classList.remove('says'), 4200); }
  // their beacons: [[n, x, y, z], …] on world w
  function beacons(pid, w, list) { const r = entry(pid); r.beaconW = w; r.beaconList = list || []; }

  function sample(r, now) {
    const b = r.buf; if (!b.length) return null;
    const t = now - DELAY; let i = b.length - 1; while (i > 0 && b[i - 1].at > t) i--;
    const B = b[i], A = b[i - 1];
    if (!A || B.at <= t) { const s = B.s, k = Math.min(0.25, (t - B.at) / 1000); return { s, p: s.p && [s.p[0] + (s.v ? s.v[0] * k : 0), s.p[1], s.p[2] + (s.v ? s.v[2] * k : 0)], yaw: s.yaw, a: null, k: 1 }; }
    const k = Math.max(0, Math.min(1, (t - A.at) / Math.max(1, B.at - A.at)));
    const a = A.s, s = B.s; if (!a.p || !s.p || a.w !== s.w) return { s, p: s.p, yaw: s.yaw, a: null, k: 1 };
    return { s, a, k, p: [lerp(a.p[0], s.p[0], k), lerp(a.p[1], s.p[1], k), lerp(a.p[2], s.p[2], k)], yaw: a.yaw + wrap(s.yaw - a.yaw) * k };
  }
  const slerpQ = (q, a, b, k) => { _q.fromArray(b); if (a) { _q2.fromArray(a); _q2.slerp(_q, k); return q.copy(_q2); } return q.copy(_q); };

  // every frame. view: { where, surface, space (the space scene), camera, me }
  function frame(dt, t, view) {
    const now = performance.now(), W = innerWidth, H = innerHeight, out = [], S = view.surface, night = S ? S.night : 0, riders = [];
    for (const [pid, r] of P) {
      if (!r.m) continue;
      const q = sample(r, now); const st = q && q.s;
      const here = st && st.w === view.where && q.p;
      // on the ground: their astronaut, rover, lander and beacons live in this surface's scene
      if (S && r.scene !== S.scene) { unscene(r); r.scene = S.scene; }
      if (!S && r.scene) unscene(r);
      if (S) {
        const walk = here && st.ph === 'walk', drive = here && st.ph === 'drive', ride = here && st.ph === 'ride', fly = here && (st.ph === 'pilot' || st.ph === 'descent');
        const vk = drive && st.rv && st.rv.vk === 'crawler' ? 'crawler' : 'rover';
        if ((walk || drive || ride) && !r.astro) { r.astro = buildAstronaut(); r.astro.accent.color.set(r.m.color); noLights(r.astro.root); r.astro.beam = beam(9, 2.2, 0xfff4e0); r.astro.head.add(r.astro.beam); r.astro.beam.position.set(0, 0.12, -0.18); r.scene.add(r.astro.root); }
        if (drive && vk === 'crawler' && !r.crawler) { r.crawler = noLights(buildCrawler()); r.crawler.userData.beams = [-0.75, 0.75].map((x) => { const b = beam(26, 5, 0xfff3e0); b.position.set(x, 1.1, -3.4); r.crawler.add(b); return b; }); r.crawler.userData.fake = fakeState(); r.scene.add(r.crawler); }
        if (drive && vk === 'rover' && !r.rover) { r.rover = noLights(buildRover()); r.rover.userData.fake = fakeState();
          r.rover.userData.beams = [-0.6, 0.6].map((x) => { const b = beam(26, 5, 0xfff3e0); b.position.set(x, 1.0, -2.45); r.rover.add(b); return b; }); r.scene.add(r.rover); }
        if (fly && !r.lander) { r.lander = noLights(buildLander()); r.lander.userData.fake = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), thrust: 0, hover: [0, 0, 0, 0], yawRate: 0, side: new THREE.Vector2(), yaw: 0, landed: false, vel: new THREE.Vector3(), agl: 10 }; r.scene.add(r.lander); }
        if (r.astro) r.astro.root.visible = !!(walk || drive || ride);
        if (r.rover) r.rover.visible = !!drive && vk === 'rover';
        if (r.crawler) r.crawler.visible = !!drive && vk === 'crawler';
        r.vk = vk; if (ride) riders.push([r, q, st]);
        if (r.lander) r.lander.visible = !!fly;
        if (walk) {
          const a = r.astro; a.root.position.set(q.p[0], q.p[1], q.p[2]); a.root.quaternion.identity(); a.root.rotation.set(0, q.yaw, 0);
          const ry = q.p[1];
          poseAstronaut(a, { speed: st.hs || 0, onGround: st.g !== 0, vy: st.vy || 0, g: S.gravity, dt, t, sit: st.sit || 0, act: st.act || null, actK: st.ak || 0, jet: st.j || 0,
            ground: (dx, dz) => S.groundAt(q.p[0] + dx, q.p[2] + dz, ry + 0.45) - ry, dustK: 0 });
          a.beam.material.uniforms.uK.value = st.lamp ? 1 : 0; a.beam.visible = !!st.lamp;
        }
        if (drive && st.rv) {
          const g = vk === 'crawler' ? r.crawler : r.rover, f = g.userData.fake, a0 = q.a && q.a.rv, k = q.k;
          f.pos.set(q.p[0], q.p[1], q.p[2]); f.yaw = a0 ? a0.y + wrap(st.rv.y - a0.y) * k : st.rv.y; f.pitch = st.rv.pi || 0; f.roll = st.rv.ro || 0; f.speed = st.rv.sp || 0; f.steer = st.rv.st || 0;
          f.thr = st.rv.th || 0; f.brk = st.rv.br || 0; f.float = !!st.rv.fl; f.air = !!st.rv.air; f.spin += f.speed * dt / 0.5;
          try { (vk === 'crawler' ? poseCrawler : poseRover)(g, f, (x, z) => S.groundAt(x, z), night, t, dt); } catch { g.position.copy(f.pos); g.quaternion.setFromEuler(_e.set(f.pitch, f.yaw, f.roll, 'YXZ')); }
          for (const b of g.userData.beams) { b.material.uniforms.uK.value = night; b.visible = night > 0.2; }
          const a = r.astro; _seat.copy(vk === 'crawler' ? CSEATS[0] : SEAT).applyQuaternion(g.quaternion).add(g.position); a.root.position.copy(_seat); a.root.quaternion.copy(g.quaternion);
          try { seatAstronaut(a, f.steer, dt, g.userData.cockpit.grip); } catch {}
          a.beam.visible = false;
        }
        if (fly && st.ld) {
          const g = r.lander, f = g.userData.fake; f.pos.set(q.p[0], q.p[1], q.p[2]); slerpQ(f.quat, q.a && q.a.ld && q.a.ld.q, st.ld.q, q.k);
          f.thrust = st.ld.th || 0; f.hover = st.ld.hv || [0, 0, 0, 0]; f.landed = !!st.ld.ln; f.yaw = _e.setFromQuaternion(f.quat, 'YXZ').y;
          try { poseLander(g, f, t); } catch { g.position.copy(f.pos); g.quaternion.copy(f.quat); }
        }
        // beacons, on this world
        const bl = r.beaconW === view.where ? r.beaconList : [], key = JSON.stringify(bl);
        if (key !== r.beaconKey) {
          r.beaconKey = key; for (const b of r.beacons) r.scene.remove(b.g); r.beacons = [];
          for (const [n, x, y, z] of bl) { const g = new THREE.Group();
            g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.2, 8).translate(0, 1.1, 0), new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 0.6, roughness: 0.4 })));
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: r.m.color })); lamp.position.y = 2.25; g.add(lamp);
            g.position.set(x, y, z); r.scene.add(g); r.beacons.push({ n, g, lamp, ph: Math.random() }); }
        }
        for (const b of r.beacons) b.lamp.visible = ((t + b.ph) % 1.6) < 0.5;
      }
      // in space: their ship
      if (view.space && here && st.w === 'space' && st.sh) {
        if (!r.ship || r.shipD !== st.sh.d) { if (r.ship && r.space) r.space.remove(r.ship); r.ship = noLights(DESIGNS[st.sh.d % DESIGNS.length].build()); r.shipD = st.sh.d; r.space = view.space; r.space.add(r.ship); }
        r.ship.visible = true; r.ship.position.set(q.p[0], q.p[1], q.p[2]); slerpQ(r.ship.quaternion, q.a && q.a.sh && q.a.sh.q, st.sh.q, q.k);
        try { animateVessel(r.ship, st.sh.th || 0, _v.set(0, 0, 0), _v, t, 0); } catch {}
      } else if (r.ship) r.ship.visible = false;
      // the plate
      const el = plateFor(r);
      if (!here || !view.camera) { el.hidden = true; continue; }
      const lift = st.ph === 'walk' ? 2.25 : st.ph === 'drive' || st.ph === 'ride' ? 3.4 : st.ph === 'space' ? 3 : 8;
      _v.set(q.p[0], q.p[1] + lift, q.p[2]); const d = view.me ? _v.distanceTo(view.me) : 0;
      _v.project(view.camera);
      if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { el.hidden = true; continue; }
      el.hidden = false; const near = d < NEAR && view.where !== 'space';
      el.style.transform = `translate(${((_v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - _v.y) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
      el.style.setProperty('--c', r.m.color); el.classList.toggle('far', !near);
      const key = `${r.m.num}|${r.m.name}|${near ? Math.round(d) : ''}|${st.ph}|${view.where === 'space' ? Math.round(d / 1000) : ''}`;
      if (el.dataset.k !== key) {
        el.dataset.k = key;
        el.querySelector('i').textContent = r.m.num;
        el.querySelector('b').textContent = near || view.where === 'space' ? r.m.name : '';
        el.querySelector('span').textContent = view.where === 'space' ? fmt(d) : near ? `${Math.round(d)} m${st.ph === 'drive' ? ' · driving' : st.ph === 'ride' ? ' · riding' : st.ph === 'pilot' || st.ph === 'descent' ? ' · in the lander' : ''}` : fmt(d);
      }
      out.push({ pid, q, d });
    }
    // passengers, once every vehicle has moved this frame: in their seat (a friend's vehicle, or mine)
    for (const [r, q, st] of riders) {
      const a = r.astro, T = st.rd && view.seatOf && view.seatOf(st.rd[0], st.rd[1]);
      if (T) { a.root.position.copy(T.pos); a.root.quaternion.copy(T.quat); } else { a.root.position.set(q.p[0], q.p[1], q.p[2]); }
      try { seatAstronaut(a, 0, dt, 'lap'); } catch {} a.beam.visible = false;
    }
    shown = out; return out;
  }
  const fmt = (d) => (d < 1000 ? `${Math.round(d)} m` : d < 1e6 ? `${(d / 1000).toFixed(d < 1e4 ? 1 : 0)} km` : `${Math.round(d / 1000).toLocaleString()} km`);

  function latest(pid) { const r = P.get(pid); return r && r.buf.length ? r.buf[r.buf.length - 1].s : null; }
  function now(pid) { const r = P.get(pid); return r ? sample(r, performance.now()) : null; }
  function surfaceGone() { for (const r of P.values()) unscene(r); }

  // seat n of a friend's vehicle as drawn on my screen: { pos, quat, side (a spot to step down to) }
  function seatWorld(pid, n) {
    const r = P.get(pid); if (!r) return null; const g = r.vk === 'crawler' ? r.crawler : r.rover; if (!g || !g.visible) return null;
    const list = r.vk === 'crawler' ? CSEATS : RSEATS, v = list[n]; if (!v) return null;
    const hw = r.vk === 'crawler' ? CRAWLER_HW : 1.5;
    return { pos: v.clone().applyQuaternion(g.quaternion).add(g.position), quat: g.quaternion.clone(), side: new THREE.Vector3(Math.sign(v.x || -1) * (hw + 0.9), 0, v.z).applyQuaternion(g.quaternion).add(g.position) };
  }
  return { push, members, drop, clear, frame, latest, now, surfaceGone, fmt, bubble, beacons, seatWorld, get shown() { return shown; }, hide(v) { layer.hidden = v; } };
}
