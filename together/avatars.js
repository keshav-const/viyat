// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The other players, drawn: on your world, their astronaut in their suit colour, walking, running, sitting, waving
// and flying the jetpack with the same gait as yours; anywhere, a name plate over them (name and distance when near,
// only their number when far) and, in space, a plate where their ship is.
// Movement is smooth: each player sends where they are about twelve times a second, and they are drawn a little
// in the past (120 ms), between the two reports either side of that moment, so a late or lost report does not jolt.
import * as THREE from 'three';
import { buildAstronaut, poseAstronaut } from '../astronaut.js';

const DELAY = 120, NEAR = 150; // ms drawn behind; metres within which a plate shows name and distance
const lerp = THREE.MathUtils.lerp, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3();

export function createAvatars() {
  const layer = document.createElement('div'); layer.id = 'tg-plates'; document.body.append(layer);
  const P = new Map(); // pid → { m (member), buf: [{at, s}], astro, scene, plate }

  function plateFor(pid) {
    const r = P.get(pid); if (r.plate) return r.plate;
    const el = document.createElement('div'); el.className = 'tg-plate'; el.innerHTML = '<i></i><b></b><span></span>'; layer.append(el);
    return (r.plate = el);
  }
  function entry(pid) { let r = P.get(pid); if (!r) { r = { buf: [], astro: null, scene: null, plate: null }; P.set(pid, r); } return r; }

  // a report from a player
  function push(pid, s) { const r = entry(pid); r.buf.push({ at: performance.now(), s }); if (r.buf.length > 30) r.buf.shift(); }
  // the room changed: names, numbers, colours
  function members(list, me) {
    const keep = new Set();
    for (const m of list) { if (m.pid === me) continue; keep.add(m.pid); const r = entry(m.pid); r.m = m; if (r.astro) r.astro.accent.color.set(m.color); }
    for (const pid of [...P.keys()]) if (!keep.has(pid)) drop(pid);
  }
  function drop(pid) { const r = P.get(pid); if (!r) return; if (r.astro && r.scene) r.scene.remove(r.astro.root); if (r.plate) r.plate.remove(); P.delete(pid); }
  function clear() { for (const pid of [...P.keys()]) drop(pid); }

  // where a player is now (drawn DELAY ms behind): position, yaw and the latest pose
  function sample(r, now) {
    const b = r.buf; if (!b.length) return null;
    const t = now - DELAY; let i = b.length - 1; while (i > 0 && b[i - 1].at > t) i--;
    const B = b[i], A = b[i - 1];
    if (!A || B.at <= t) { // past the newest: hold it (a short glide along its motion)
      const s = B.s, k = Math.min(0.25, (t - B.at) / 1000);
      return { s, p: s.p && [s.p[0] + (s.v ? s.v[0] * k : 0), s.p[1], s.p[2] + (s.v ? s.v[2] * k : 0)], yaw: s.yaw };
    }
    const k = Math.max(0, Math.min(1, (t - A.at) / Math.max(1, B.at - A.at)));
    const a = A.s, s = B.s; if (!a.p || !s.p || a.w !== s.w) return { s, p: s.p, yaw: s.yaw };
    return { s, p: [lerp(a.p[0], s.p[0], k), lerp(a.p[1], s.p[1], k), lerp(a.p[2], s.p[2], k)], yaw: a.yaw + wrap(s.yaw - a.yaw) * k };
  }

  // every frame. view: { where: world key | 'space' | 'station', surface, camera, me: Vector3 }
  function frame(dt, t, view) {
    const now = performance.now(), W = innerWidth, H = innerHeight, out = [];
    for (const [pid, r] of P) {
      if (!r.m) continue;
      const q = sample(r, now); const st = q && q.s;
      const here = st && st.w === view.where && q.p;
      // the astronaut, on the same world and on foot
      const walk = here && view.surface && st.ph === 'walk';
      if (walk) {
        if (!r.astro || r.scene !== view.surface.scene) {
          if (r.astro && r.scene) r.scene.remove(r.astro.root);
          r.astro = buildAstronaut(); r.astro.accent.color.set(r.m.color);
          if (r.astro.spot && r.astro.spot.parent) r.astro.spot.parent.remove(r.astro.spot); // no extra light: adding one would recompile every material
          r.scene = view.surface.scene; r.scene.add(r.astro.root);
        }
        const a = r.astro; a.root.visible = true;
        a.root.position.set(q.p[0], q.p[1], q.p[2]); a.root.rotation.set(0, q.yaw, 0);
        const S = view.surface, ry = q.p[1];
        poseAstronaut(a, { speed: st.hs || 0, onGround: st.g !== 0, vy: st.vy || 0, g: S.gravity, dt, t, sit: st.sit || 0, act: st.act || null, actK: st.ak || 0, jet: st.j || 0,
          ground: (dx, dz) => S.groundAt(q.p[0] + dx, q.p[2] + dz, ry + 0.45) - ry, dustK: 0 });
      } else if (r.astro) r.astro.root.visible = false;
      // the plate: over the astronaut (or the vehicle they are in), or over their ship in space
      const el = plateFor(pid);
      if (!here || !view.camera) { el.hidden = true; continue; }
      const lift = st.ph === 'walk' ? 2.25 : st.ph === 'drive' ? 3.4 : st.ph === 'space' ? 0 : 6;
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
        el.querySelector('span').textContent = view.where === 'space' ? fmt(d) : near ? `${Math.round(d)} m${st.ph === 'drive' ? ' · driving' : st.ph === 'pilot' ? ' · in the lander' : ''}` : fmt(d);
      }
      out.push(pid);
    }
    return out;
  }
  const fmt = (d) => (d < 1000 ? `${Math.round(d)} m` : d < 1e6 ? `${(d / 1000).toFixed(d < 1e4 ? 1 : 0)} km` : `${Math.round(d / 1000).toLocaleString()} km`);

  // the latest known state of each player (for the radar, the list and the card)
  function latest(pid) { const r = P.get(pid); return r && r.buf.length ? r.buf[r.buf.length - 1].s : null; }
  function now(pid) { const r = P.get(pid); return r ? sample(r, performance.now()) : null; }
  function surfaceGone() { for (const r of P.values()) { if (r.astro && r.scene) r.scene.remove(r.astro.root); r.astro = null; r.scene = null; } }

  return { push, members, drop, clear, frame, latest, now, surfaceGone, fmt, hide(v) { layer.hidden = v; } };
}
