// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Friends you can hear: their footsteps, the hiss of a jetpack, a rover's motor whining with its speed and a lander's
// engine rumbling with its thrust, each placed where they are (panned and fading with distance, gone past 160 m).
// The air matters: on a world with almost none (Cosmos) only the faintest of it carries. Off is off.
import * as THREE from 'three';

export function createFriendSound() {
  let ctx = null, out = null, noise = null;
  const V = new Map(); // pid → voice
  function setup(c, master) {
    if (ctx === c) return; ctx = c; out = ctx.createGain(); out.gain.value = 0.9; out.connect(master || ctx.destination);
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
  }
  function voice(pid) {
    let v = V.get(pid); if (v) return v;
    const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 4; pan.maxDistance = 140; pan.rolloffFactor = 1.3; pan.connect(out);
    const src = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(pan); s.start(); return { g, fl }; };
    const jet = src('bandpass', 2400, 0.6), eng = src('lowpass', 160, 0.7);
    const mo = ctx.createOscillator(); mo.type = 'sawtooth'; mo.frequency.value = 60; const mf = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 500; const mg = ctx.createGain(); mg.gain.value = 0; mo.connect(mf).connect(mg).connect(pan); mo.start();
    v = { pan, jet, eng, mo, mg, lastStep: 0, phase: 0 }; V.set(pid, v); return v;
  }
  function step(v, k) { // one footfall: a short thump of filtered noise
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * k, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); s.connect(f).connect(g).connect(v.pan); s.start(t, Math.random()); s.stop(t + 0.12);
  }
  function drop(pid) { const v = V.get(pid); if (!v) return; try { v.mo.stop(); v.pan.disconnect(); } catch {} V.delete(pid); }
  // every frame: listener at the camera; each friend's state { p, ph, hs, j, rover speed, thrust }; air 0..1
  function frame(dt, cam, list, air) {
    if (!ctx) return;
    const L = ctx.listener, p = cam.position, f = cam.getWorldDirection(_f), t = ctx.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.05); L.positionY.setTargetAtTime(p.y, t, 0.05); L.positionZ.setTargetAtTime(p.z, t, 0.05); L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    const quiet = document.body.dataset.sound === 'Off', k = quiet ? 0 : 0.15 + 0.85 * air, seen = new Set();
    for (const { pid, q } of list) {
      const s = q.s; if (Math.hypot(q.p[0] - p.x, q.p[2] - p.z) > 160) continue; seen.add(pid);
      const v = voice(pid); const P = v.pan;
      if (P.positionX) { P.positionX.setTargetAtTime(q.p[0], t, 0.05); P.positionY.setTargetAtTime(q.p[1] + 1, t, 0.05); P.positionZ.setTargetAtTime(q.p[2], t, 0.05); } else P.setPosition(q.p[0], q.p[1] + 1, q.p[2]);
      const walk = s.ph === 'walk', drive = s.ph === 'drive', fly = s.ph === 'pilot' || s.ph === 'descent';
      v.jet.g.gain.setTargetAtTime(walk ? (s.j || 0) * 0.5 * k : 0, t, 0.08);
      const sp = Math.abs((s.rv && s.rv.sp) || 0); v.mg.gain.setTargetAtTime(drive ? (0.04 + Math.min(1, sp / 20) * 0.12) * k : 0, t, 0.1); v.mo.frequency.setTargetAtTime(55 + sp * 9, t, 0.1);
      v.eng.g.gain.setTargetAtTime(fly ? ((s.ld && s.ld.th) || 0) * 0.9 * k : 0, t, 0.1);
      // footsteps: about one per 0.7 m walked (faster at a run)
      if (walk && s.g && (s.hs || 0) > 0.4 && k > 0) { v.phase += dt * s.hs / 0.7; if (v.phase >= 1) { v.phase -= 1; step(v, k * Math.min(1, s.hs / 3)); } }
    }
    for (const pid of [...V.keys()]) if (!seen.has(pid)) { const v = V.get(pid); for (const g of [v.jet.g, v.eng.g, v.mg]) g.gain.setTargetAtTime(0, t, 0.1); }
  }
  const _f = new THREE.Vector3();
  return { setup, frame, drop, clear() { for (const pid of [...V.keys()]) drop(pid); } };
}
