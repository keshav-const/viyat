// Streamed terrain for the planet surfaces: detailed chunks around you, a coarse skirt out to the horizon,
// GPU grass and flowers, and scattered trees and rocks. Heights and placement are computed in a worker
// (terrain-worker.js), so streaming never stalls a frame. Throwaway sketch code.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vnoise } from './noise.js';
export { hash, vnoise, fbm, ss, lerp, ridge, craters } from './noise.js';

// ---------- GLSL noise (2D, integer hash: stable far from the origin) ----------
export const GLNOISE2 = /* glsl */`
float h2(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673U, 3812015801U); uint n = (q.x ^ q.y) * 1597334673U; return float(n) * 2.3283064e-10; }
float vn2(vec2 p){ vec2 i = floor(p), f = p - i; vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1.0,0.0)), u.x), mix(h2(i+vec2(0.0,1.0)), h2(i+vec2(1.0,1.0)), u.x), u.y); }
float fb2(vec2 p, int o){ float a=0.5, s=0.0, n=0.0; for(int k=0;k<7;k++){ if(k>=o) break; s+=a*vn2(p); n+=a; p = mat2(1.6,1.2,-1.2,1.6)*p + 17.3; a*=0.5; } return s/n; }
`;

export const CHUNK = 160, CSEG = 64, CELL = CHUNK / CSEG;
const FAR_HALF = 12000;
const ITEM = 25; // floats per scattered item (see terrain-worker.js)
const ck = (i, j) => (i + 2048) * 4096 + (j + 2048);
const md = (a, n) => ((a % n) + n) % n;

// ---------- a small pool of workers that build chunks and tiles ----------
export function createPool(key, n = 2) {
  const workers = [], waiting = new Map(); let next = 0, id = 0;
  for (let k = 0; k < n; k++) {
    const w = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { const r = waiting.get(data.id); if (r) { waiting.delete(data.id); r(data); } };
    w.onerror = (e) => { console.error('terrain worker', e.message || e); setTimeout(() => { throw new Error('terrain worker: ' + (e.message || 'failed to load')); }); };
    w.postMessage({ type: 'init', key, cell: CELL }); workers.push(w);
  }
  return {
    run(msg) { return new Promise((res) => { msg.id = ++id; waiting.set(msg.id, res); workers[next++ % workers.length].postMessage(msg); }); },
    dispose() { workers.forEach((w) => w.terminate()); waiting.clear(); },
  };
}

// ---------- terrain material: colour and fine relief are computed per pixel from world position ----------
function terrainMaterial(W, far, hole, time, q) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHole = hole; sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aMask; varying vec3 vMask; varying vec3 vWPos; varying vec3 vWNrm; uniform vec3 uHole;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vMask = aMask; vWNrm = normal;
${far ? 'transformed.y -= 1.5; vec2 dd = abs(position.xz - uHole.xy); if (max(dd.x, dd.y) < uHole.z) transformed.y -= 60.0;' : ''}
vWPos = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMask; varying vec3 vWPos; varying vec3 vWNrm; uniform float uTime;
${GLNOISE2}
const float GRASS_R = ${((q.grass && (q.grass.far || q.grass.r)) || 46).toFixed(1)};
${W.glsl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float tDist = length(vWPos - cameraPosition);
float tRough = 0.9;
vec3 tN = normalize(vWNrm);
diffuseColor.rgb *= albedo(vWPos, tN, vMask, tDist, tRough);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
${q.relief > 0 && !far ? `{ // fine relief that the mesh is too coarse to carry, faded out with distance
  float k = 1.0 - smoothstep(${(q.relief * 0.2).toFixed(1)}, ${q.relief.toFixed(1)}, tDist);
  if (k > 0.001) {
    vec2 p = vWPos.xz; float e = 0.12;
    float h0 = relief(p, vMask), hx = relief(p + vec2(e, 0.0), vMask), hz = relief(p + vec2(0.0, e), vMask);
    vec3 g = vec3((hx - h0) / e, 0.0, (hz - h0) / e) * k;
    vec3 wn = normalize(tN - g);
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }
}` : ''}`);
  };
  m.customProgramCacheKey = () => 'terrain-' + W.name + (far ? '-far' : '') + q.relief;
  return m;
}

// ---------- the terrain ----------
// q: { crad (chunks each side), farSeg, relief (metres; 0 = off), inflight }
export function createTerrain(scene, W, renderer, pool, q) {
  const CRAD = q.crad, NT = CSEG * (2 * CRAD + 1);
  const hole = { value: new THREE.Vector3(0, 0, -1) }, time = { value: 0 };
  const matNear = terrainMaterial(W, false, hole, time, q), matFar = terrainMaterial(W, true, hole, time, q);
  // the height-and-cover map around you (toroidal), read by the grass and flowers on the GPU and by heightAt
  const hm = new Float32Array(NT * NT * 4);
  const hmTex = new THREE.DataTexture(hm, NT, NT, THREE.RGBAFormat, THREE.FloatType);
  hmTex.minFilter = hmTex.magFilter = THREE.NearestFilter; hmTex.needsUpdate = true;
  renderer.initTexture(hmTex);
  const gl = renderer.getContext();
  function upload(ci, cj, patch) {
    const tx0 = md(ci * CSEG, NT), tz0 = md(cj * CSEG, NT);
    for (let r = 0; r < CSEG; r++) hm.set(patch.subarray(r * CSEG * 4, (r + 1) * CSEG * 4), ((tz0 + r) * NT + tx0) * 4);
    const t = renderer.properties.get(hmTex).__webglTexture;
    if (!t) { hmTex.needsUpdate = true; return; }
    renderer.state.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, tx0, tz0, CSEG, CSEG, gl.RGBA, gl.FLOAT, patch);
  }
  function geometry(r, n) {
    const idx = new Uint32Array((n - 1) * (n - 1) * 6); let k = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = (j + 1) * n + i, c = (j + 1) * n + i + 1, d = j * n + i + 1;
      idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = a; idx[k++] = c; idx[k++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(r.msk, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    return g;
  }

  let far = null;
  const farReady = pool.run({ type: 'grid', x0: -FAR_HALF, z0: -FAR_HALF, cell: FAR_HALF * 2 / q.farSeg, seg: q.farSeg, near: false }).then((r) => {
    far = new THREE.Mesh(geometry(r, q.farSeg + 1), matFar); far.receiveShadow = true; scene.add(far);
  });

  const chunks = new Map(), slots = new Map(), pending = new Set(); let region = null, target = null, queue = [], disposed = false;
  function place(i, j, r) {
    pending.delete(ck(i, j));
    if (disposed || !target || Math.abs(i - target.fi) > CRAD || Math.abs(j - target.fj) > CRAD || chunks.has(ck(i, j))) return;
    const s = md(i, 2 * CRAD + 1) * 64 + md(j, 2 * CRAD + 1), old = slots.get(s);
    if (old !== undefined && chunks.has(old)) { const m = chunks.get(old); scene.remove(m); m.geometry.dispose(); chunks.delete(old); }
    const m = new THREE.Mesh(geometry(r, CSEG + 1), matNear); m.receiveShadow = true; scene.add(m);
    chunks.set(ck(i, j), m); slots.set(s, ck(i, j)); m.userData.ij = [i, j];
    upload(i, j, r.hm);
  }
  function update(focus) {
    const fi = Math.floor(focus.x / CHUNK), fj = Math.floor(focus.z / CHUNK);
    if (!target || target.fi !== fi || target.fj !== fj) {
      target = { fi, fj }; queue = [];
      for (let i = fi - CRAD; i <= fi + CRAD; i++) for (let j = fj - CRAD; j <= fj + CRAD; j++) if (!chunks.has(ck(i, j))) queue.push([i, j, Math.hypot(i - fi, j - fj)]);
      queue.sort((a, b) => a[2] - b[2]);
    }
    while (queue.length && pending.size < q.inflight) {
      const [i, j] = queue.shift(); const k = ck(i, j); if (chunks.has(k) || pending.has(k)) continue;
      pending.add(k); pool.run({ type: 'grid', x0: i * CHUNK, z0: j * CHUNK, cell: CELL, seg: CSEG, near: true }).then((r) => place(i, j, r));
    }
    if (!queue.length && !pending.size && (!region || region.fi !== target.fi || region.fj !== target.fj)) {
      region = target;
      for (const [k, m] of chunks) { const [i, j] = m.userData.ij; if (Math.abs(i - fi) > CRAD || Math.abs(j - fj) > CRAD) { scene.remove(m); m.geometry.dispose(); chunks.delete(k); } }
      hole.value.set((fi + 0.5) * CHUNK, (fj + 0.5) * CHUNK, (CRAD + 0.5) * CHUNK - 70);
    }
  }
  // height exactly as the mesh draws it (two triangles per 2.5 m cell); read from the map when the chunk is in
  const loaded = (gx, gz) => chunks.has(ck(Math.floor(gx / CSEG), Math.floor(gz / CSEG)));
  const hAt = (gx, gz) => (loaded(gx, gz) ? hm[(md(gz, NT) * NT + md(gx, NT)) * 4] : W.h(gx * CELL, gz * CELL));
  function heightAt(x, z) {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), fx = x / CELL - gx, fz = z / CELL - gz;
    const h00 = hAt(gx, gz), h11 = hAt(gx + 1, gz + 1);
    if (fz >= fx) { const h01 = hAt(gx, gz + 1); return h00 + fx * (h11 - h01) + fz * (h01 - h00); }
    const h10 = hAt(gx + 1, gz); return h00 + fx * (h10 - h00) + fz * (h11 - h10);
  }
  function normalAt(x, z, e = 1.2) {
    const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return new THREE.Vector3(-dx, 1, -dz).normalize();
  }
  // resolves once the horizon and the ground round the focus are in
  async function ready(focus, ring = 1) {
    update(focus); await farReady;
    const fi = Math.floor(focus.x / CHUNK), fj = Math.floor(focus.z / CHUNK);
    for (let n = 0; n < 400; n++) {
      update(focus); let ok = true;
      for (let i = fi - ring; i <= fi + ring && ok; i++) for (let j = fj - ring; j <= fj + ring; j++) if (!chunks.has(ck(i, j))) { ok = false; break; }
      if (ok) return; await new Promise((r) => setTimeout(r, 25));
    }
  }
  return {
    update, heightAt, normalAt, hmTex, time, NT, ready,
    get busy() { return queue.length + pending.size; },
    dispose() { disposed = true; for (const m of chunks.values()) m.geometry.dispose(); if (far) far.geometry.dispose(); hmTex.dispose(); matNear.dispose(); matFar.dispose(); },
  };
}

// ---------- grass and flowers: instanced on a grid that follows the camera, heights read from the map ----------
function tuftGeometry({ blades = 3, segs = 3, height = 0.6, width = 0.06, lean = 0.18, spread = 0.22, head = 0, fold = false }) {
  // aT: height along the blade (0 root, 1 tip); aH: 1 on flower heads; aS: which edge (-1, 1) for a rounded
  // normal; aR: a random number per blade (colour and stiffness)
  const pos = [], aT = [], aH = [], aS = [], aR = [], nrm = [], idx = []; let v = 0;
  const R = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let b = 0; b < blades; b++) {
    const a = R() * Math.PI * 2, ox = (R() - 0.5) * spread, oz = (R() - 0.5) * spread, hh = height * (0.45 + R() * 0.85), ca = Math.cos(a), sa = Math.sin(a);
    const lk = lean * (0.4 + R() * 1.2), lx = Math.cos(a + 1.57) * lk, lz = Math.sin(a + 1.57) * lk, rb = R();
    const wb = width * (0.7 + R() * 0.6);
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, w = wb * (1 - t ** 2.4) * (0.9 + 0.1 * t) * 0.5 + 0.0015; // a blade: nearly even width, drawn to a point near the tip
      const cx = ox + lx * t * t, cz = oz + lz * t * t, y = t * hh * (1 - 0.15 * lk * t);
      if (fold) { // a folded blade: two halves meeting at a raised midrib, which catches the light along its length
        const f = w * 0.45;
        pos.push(cx - ca * w, y, cz - sa * w, cx - sa * f, y, cz + ca * f, cx + ca * w, y, cz + sa * w); aT.push(t, t, t); aH.push(0, 0, 0); aS.push(-1, 0, 1); aR.push(rb, rb, rb);
        nrm.push(-sa, 0, ca, -sa, 0, ca, -sa, 0, ca);
        if (s < segs) idx.push(v, v + 1, v + 4, v, v + 4, v + 3, v + 1, v + 2, v + 5, v + 1, v + 5, v + 4);
        v += 3;
      } else {
        pos.push(cx - ca * w, y, cz - sa * w, cx + ca * w, y, cz + sa * w); aT.push(t, t); aH.push(0, 0); aS.push(-1, 1); aR.push(rb, rb);
        // the blade's face normal (across its width), to be bent toward each edge in the shader
        nrm.push(-sa, 0, ca, -sa, 0, ca);
        if (s < segs) idx.push(v, v + 1, v + 3, v, v + 3, v + 2);
        v += 2;
      }
    }
    if (head) { // a flower: five rounded petals in a shallow cup round a darker centre, tilted a little to one side
      const tx = ox + lx, tz = oz + lz, y = hh, r = head * 1.7, NP = 5, a0 = R() * 6.28, tilt = 0.35 + R() * 0.3, ta = R() * 6.28;
      const P = (rad, ang, up) => { let px = Math.cos(ang) * rad, pz = Math.sin(ang) * rad, py = up; // tilt the head about a horizontal axis
        const c = Math.cos(ta), s2 = Math.sin(ta), u = px * c + pz * s2; py += u * Math.sin(tilt); return [tx + px, y + py, tz + pz]; };
      pos.push(...P(0, 0, head * 0.15)); aT.push(1); aH.push(2); aS.push(0); aR.push(rb); nrm.push(0, 1, 0);
      const c0 = v; v++;
      const ring = NP * 4;
      for (let i = 0; i < ring; i++) { // round each petal: tips at full radius, notches between petals pulled in
        const ang = a0 + (i / ring) * Math.PI * 2, ph = (i % 4) / 4, rad = r * (0.35 + 0.65 * Math.sin(ph * Math.PI) ** 0.6);
        pos.push(...P(rad, ang, rad * 0.32)); aT.push(1); aH.push(1); aS.push(0); aR.push(rb); nrm.push(0, 1, 0);
      }
      for (let i = 0; i < ring; i++) idx.push(c0, c0 + 1 + i, c0 + 1 + ((i + 1) % ring));
      v += ring;
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute('aH', new THREE.Float32BufferAttribute(aH, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 1));
  g.setIndex(idx); return g;
}
export function createCover(scene, terrain, o) {
  const G = Math.ceil((o.radius * 2) / o.spacing);
  const geo = tuftGeometry(o.tuft); geo.instanceCount = G * G;
  const U = {
    uHM: { value: terrain.hmTex }, uOrigin: { value: new THREE.Vector2() }, uSp: { value: o.spacing }, uCam: { value: new THREE.Vector3() }, uRad: { value: o.radius }, uR0: { value: o.inner || 0 }, uSize: { value: o.size || 1 },
    uTime: terrain.time, uWind: { value: new THREE.Vector2(o.wind[0], o.wind[1]) }, uWindK: { value: o.windK },
    uBase: { value: new THREE.Color(...o.base) }, uTip: { value: new THREE.Color(...o.tip) }, uAlt: { value: new THREE.Color(...(o.alt || o.tip)) }, uPal: { value: (o.pal || [[1, 1, 1]]).concat([[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]]).slice(0, 4).map((c) => new THREE.Color(...c)) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uHM; uniform vec2 uOrigin; uniform float uSp; uniform vec3 uCam; uniform float uRad; uniform float uR0; uniform float uSize; uniform float uTime; uniform vec2 uWind; uniform float uWindK;
uniform vec3 uBase; uniform vec3 uTip; uniform vec3 uAlt; uniform vec3 uPal[4];
attribute float aT; attribute float aH; attribute float aS; attribute float aR; varying vec3 vGCol; varying float vGT;
float gh(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673U, 3812015801U); uint n = (q.x ^ q.y) * 1597334673U; return float(n) * 2.3283064e-10; }
vec4 hmAt(vec2 xz){ vec2 g = xz / ${CELL.toFixed(3)}; vec2 i = floor(g), f = g - i;
  ivec2 a = ivec2(mod(i, ${terrain.NT}.0)), b = ivec2(mod(i + 1.0, ${terrain.NT}.0));
  vec4 h00 = texelFetch(uHM, ivec2(a.x, a.y), 0), h10 = texelFetch(uHM, ivec2(b.x, a.y), 0), h01 = texelFetch(uHM, ivec2(a.x, b.y), 0), h11 = texelFetch(uHM, ivec2(b.x, b.y), 0);
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y); }`)
      .replace('#include <beginnormal_vertex>', `
int gi = gl_InstanceID % ${G}, gj = gl_InstanceID / ${G};
vec2 cell = uOrigin + vec2(float(gi), float(gj));
float r1 = gh(cell + 0.5), r2 = gh(cell + 71.3), r3 = gh(cell + 13.7), r4 = gh(cell + 29.1), r5 = gh(cell + 53.9), r6 = gh(cell + 91.7);
vec2 wp = (cell + vec2(r1, r2)) * uSp;
vec4 hm = hmAt(wp);
float dens = hm.${o.channel};
float dcam = length(wp - uCam.xz);
// rings: tufts thin out (one by one, not shrinking) toward the outer edge, and a coarser ring thins in where the
// finer one thins out, so the field never ends in a hard line or grows as you walk
float fade = (1.0 - smoothstep(uRad * 0.62, uRad, dcam)) * (uR0 > 0.0 ? smoothstep(uR0 * 0.62, uR0, dcam) : 1.0);
float keep = step(r3, dens) * step(r6, fade);
// clumps: the field is taller in some patches than others
float patchH = 0.7 + 0.6 * hm.w;
float sc = keep * (0.6 + 0.8 * r4) * (0.75 + 0.25 * dens) * patchH * uSize;
float an = r5 * 6.2831; float ca = cos(an), sa = sin(an);
vec3 lp = position * sc; lp.xz = mat2(ca, -sa, sa, ca) * lp.xz;
// a rounded blade: the normal leans toward each edge and toward the sky, more so with distance (no sparkle far off)
vec3 bn = normal; bn.xz = mat2(ca, -sa, sa, ca) * bn.xz;
vec3 edge = vec3(-bn.z, 0.0, bn.x) * aS;
vec3 objectNormal = aH > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(mix(bn * 0.35 + edge * 0.6, vec3(0.0, 1.0, 0.0), 0.35 + 0.5 * smoothstep(8.0, 30.0, dcam)));`);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
float gust = 0.55 + 0.45 * sin(uTime * 0.42 + wp.x * 0.021 + wp.y * 0.013);
float wv = (0.55 + 0.45 * sin(uTime * 2.3 + wp.x * 0.37 + wp.y * 0.23 + r4 * 3.0)) * gust * uWindK;
lp.xz += uWind * wv * aT * aT * sc;
lp.y *= 1.0 - 0.25 * wv * aT;
// far off a blade would be thinner than a pixel and flicker: widen it with distance so it never goes much below one
lp += vec3(-bn.z, 0.0, bn.x) * aS * min(0.06, dcam * 0.0011) * (1.0 - aT * 0.7) * step(0.5, keep) * (aH > 0.5 ? 0.0 : 1.0);
vec3 transformed = vec3(wp.x, hm.x - 0.04, wp.y) + lp;
// colour: patches across the field (hm.w), each blade a little different, dark at the root where little light gets in
vec3 tint = mix(vec3(0.78), vec3(1.18), hm.w) * (0.82 + 0.36 * fract(aR * 7.31 + r1));
float ao = mix(0.3, 1.0, smoothstep(0.0, 0.65, aT));
// two tones across the field: whole tufts lean one way or the other, in drifts that follow the patches
vec3 tipC = mix(uTip, uAlt, smoothstep(0.25, 0.85, fract(r4 * 3.7 + hm.w * 1.3)) * 0.85);
// a few dead blades in every tuft: duller and browner
tipC = mix(tipC, uBase * 1.6 + vec3(0.12, 0.08, 0.03), step(0.88, fract(aR * 13.7)) * 0.75);
vGT = aT;
vGCol = aH > 1.5 ? vec3(0.55, 0.38, 0.08) : aH > 0.5 ? uPal[int(r2 * 3.999)] * (0.8 + 0.4 * r4) : mix(uBase, tipC, pow(aT, 0.8)) * tint * ao;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGCol; varying float vGT;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGCol;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { // sunlight through the blades when you look toward the sun, strongest at the thin tips
        float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 2.5);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * back * (0.25 + 0.75 * vGT) * 0.8;
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => 'cover4-' + o.channel + G;
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return {
    mesh,
    update(cam) { U.uCam.value.copy(cam); U.uOrigin.value.set(Math.floor(cam.x / o.spacing) - G / 2, Math.floor(cam.z / o.spacing) - G / 2); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// ---------- trees, rocks and the like: placed in tiles by the worker, drawn in two levels of detail ----------
// Three bands: full models that cast shadows (inside q.lod[0]), light models (to q.lod[1]), very light ones
// (to q.drawFar). Beyond that, nothing.
const TILE = 256;
export function windify(m, k, wind) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.time; sh.uniforms.uWind = wind.amount;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      float gust = 0.6 + 0.4*sin(uTime*0.35 + ip.x*0.01);
      float w = (sin(uTime*1.7 + ip.x*0.17 + ip.y*0.13) + 0.45*sin(uTime*3.1 + ip.x*0.5)) * gust;
      float hh = max(position.y, 0.0);
      transformed.x += w * uWind * hh * hh * ${k.toFixed(4)}; transformed.z += w * uWind * hh * hh * ${(k * 0.6).toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'wind' + k;
  return m;
}
// defs[di] = { variants: [{ lods: [[{geo, mat, tint}], [...], [...]] }], cap, shadow }; q = { tiles, lod: [near, mid], drawFar, shadows }
export function createScatter(scene, defs, pool, q) {
  const tiles = new Map(), pending = new Set(); let centre = null, queue = [], dirty = false, disposed = false;
  const lastFocus = new THREE.Vector3(1e9, 0, 0);
  const mk = (p, cap, shadow) => { const m = new THREE.InstancedMesh(p.geo, p.mat, cap); m.count = 0; m.castShadow = shadow && q.shadows; m.userData.shadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.userData.tint = p.tint !== false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const bands = [0, 1, 2].map((b) => defs.map((d) => d.variants.map((v) => v.lods[Math.min(b, v.lods.length - 1)].map((p) => mk(p, d.cap, b === 0 && !!d.shadow)))));
  for (const set of bands) for (const vs of set) for (const parts of vs) for (const im of parts) { im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  const near = bands[0];
  const tk = (i, j) => (i + 2048) * 4096 + (j + 2048);

  function rebuild(f) {
    const cnts = bands.map((set) => set.map((vs) => vs.map(() => 0)));
    const n2 = q.lod[0] * q.lod[0], m2 = q.lod[1] * q.lod[1], f2 = q.drawFar * q.drawFar;
    for (const t of tiles.values()) for (let o = 0; o < t.length; o += ITEM) {
      const dx = t[o + 21] - f.x, dz = t[o + 22] - f.z, d2 = dx * dx + dz * dz; if (d2 > f2) continue;
      const di = t[o], v = t[o + 1], b = d2 < n2 ? 0 : d2 < m2 ? 1 : 2, set = bands[b], cnt = cnts[b];
      const k = cnt[di][v]; if (k >= defs[di].cap) continue;
      for (const im of set[di][v]) {
        im.instanceMatrix.array.set(t.subarray(o + 2, o + 18), k * 16);
        const c = im.instanceColor.array; if (im.userData.tint) { c[k * 3] = t[o + 18]; c[k * 3 + 1] = t[o + 19]; c[k * 3 + 2] = t[o + 20]; } else { c[k * 3] = c[k * 3 + 1] = c[k * 3 + 2] = 1; }
      }
      cnt[di][v] = k + 1;
    }
    const flush = (set, cnt) => set.forEach((vs, di) => vs.forEach((parts, v) => parts.forEach((im) => {
      im.count = cnt[di][v];
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, Math.max(1, im.count) * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, Math.max(1, im.count) * 3); im.instanceColor.needsUpdate = true;
    })));
    bands.forEach((set, b) => flush(set, cnts[b])); lastFocus.copy(f);
  }
  function update(focus) {
    const fi = Math.floor(focus.x / TILE), fj = Math.floor(focus.z / TILE), TR = q.tiles;
    if (!centre || centre.fi !== fi || centre.fj !== fj) {
      centre = { fi, fj }; queue = [];
      for (const k of [...tiles.keys()]) { const i = Math.floor(k / 4096) - 2048, j = (k % 4096) - 2048; if (Math.abs(i - fi) > TR + 1 || Math.abs(j - fj) > TR + 1) { tiles.delete(k); dirty = true; } }
      for (let i = fi - TR; i <= fi + TR; i++) for (let j = fj - TR; j <= fj + TR; j++) if (!tiles.has(tk(i, j))) queue.push([i, j, Math.hypot(i - fi, j - fj)]);
      queue.sort((a, b) => a[2] - b[2]);
    }
    while (queue.length && pending.size < 3) {
      const [i, j] = queue.shift(); const k = tk(i, j); if (tiles.has(k) || pending.has(k)) continue;
      pending.add(k);
      pool.run({ type: 'tile', ti: i, tj: j, size: TILE }).then((r) => { pending.delete(k); if (disposed) return; if (Math.abs(i - centre.fi) <= TR + 1 && Math.abs(j - centre.fj) <= TR + 1) { tiles.set(k, r.items); dirty = true; } });
    }
    // re-sort into near and far as you move (cheap: a pass over typed arrays)
    const moved = (focus.x - lastFocus.x) ** 2 + (focus.z - lastFocus.z) ** 2 > 18 * 18;
    if (dirty || moved) { rebuild(focus); dirty = false; }
  }
  // push a body out of anything solid nearby (trunks, boulders)
  function collide(p, rad, y) {
    const fi = Math.floor(p.x / TILE), fj = Math.floor(p.z / TILE);
    for (let i = fi - 1; i <= fi + 1; i++) for (let j = fj - 1; j <= fj + 1; j++) {
      const t = tiles.get(tk(i, j)); if (!t) continue;
      for (let o = 0; o < t.length; o += ITEM) {
        const r = t[o + 23]; if (!r || (y !== undefined && y > t[o + 24])) continue;
        const dx = p.x - t[o + 21], dz = p.z - t[o + 22], m = r + rad; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz); if (d < m) { const s = m / Math.max(d, 1e-3); p.x = t[o + 21] + dx * s; p.z = t[o + 22] + dz * s; }
      }
    }
  }
  // what stands near a point: [{ x, z, r, top }] (r: solid radius, top: highest point), for vehicles to drive over or hit
  function query(p, rad, out = []) {
    out.length = 0;
    const fi = Math.floor(p.x / TILE), fj = Math.floor(p.z / TILE), r2 = rad * rad;
    for (let i = fi - 1; i <= fi + 1; i++) for (let j = fj - 1; j <= fj + 1; j++) {
      const t = tiles.get(tk(i, j)); if (!t) continue;
      for (let o = 0; o < t.length; o += ITEM) {
        const r = t[o + 23]; if (!r) continue;
        const dx = t[o + 21] - p.x, dz = t[o + 22] - p.z; if (dx * dx + dz * dz > r2) continue;
        out.push({ x: t[o + 21], z: t[o + 22], r, top: t[o + 24], tall: t[o] === 0 && defs[0].tall });
      }
    }
    return out;
  }
  function setQuality(nq) { q = nq; for (const vs of near) for (const parts of vs) for (const im of parts) im.castShadow = !!im.userData.shadow && q.shadows; dirty = true; }
  return { update, collide, query, setQuality, get busy() { return queue.length + pending.size; }, dispose() { disposed = true; bands.flat(3).forEach((m) => { scene.remove(m); m.dispose(); }); } };
}

// ---------- models for the scatter ----------
// A spray of leaves on one card: each leaf a pointed oval with a midrib, darker at its base, radiating from the
// twig in the middle. Grey, so each tree's colour comes from its instance tint.
function leafTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const R = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  // a few slender twigs from the middle, each carrying its leaves in pairs along it, and a fringe of loose leaves,
  // so the card reads as a real spray with gaps between leaves rather than a disc of paper
  const twigs = [], leaves = [];
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2 + (R() - 0.5) * 0.5, L = 260 + R() * 110, bend = (R() - 0.5) * 0.6;
    const P = (t) => { const aa = a + bend * t; return [S / 2 + Math.cos(aa) * L * t, S / 2 + Math.sin(aa) * L * t, aa]; };
    twigs.push({ P, w: 5 + R() * 2 });
    for (let t = 0.18; t < 1.0; t += 0.085 + R() * 0.03) for (const side of [-1, 1]) {
      const [px, py, aa] = P(t); const size = 1 - t * 0.35;
      leaves.push({ px, py, rot: aa + side * (0.7 + R() * 0.4), L: (64 + R() * 30) * size, W: (20 + R() * 9) * size, v: 120 + R() * 135, g: 0.78 + R() * 0.24, b: 0.6 + R() * 0.35, z: R() });
    }
    const [tx, ty, ta] = P(1); leaves.push({ px: tx, py: ty, rot: ta, L: 70, W: 22, v: 200, g: 0.9, b: 0.8, z: 1 });
  }
  leaves.sort((p, q) => p.z - q.z);
  x.lineCap = 'round';
  for (const t of twigs) { x.strokeStyle = 'rgb(74,60,48)'; x.lineWidth = t.w; x.beginPath(); for (let i = 0; i <= 12; i++) { const [px, py] = t.P(i / 12); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  for (const l of leaves) {
    x.save(); x.translate(l.px, l.py); x.rotate(l.rot);
    const v = l.v, c = (k) => `rgb(${Math.min(255, v * k) | 0},${Math.min(255, v * k * l.g) | 0},${Math.min(255, v * k * l.b) | 0})`;
    const shape = () => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l.L * 0.22, -l.W, l.L * 0.72, -l.W * 0.78, l.L, 0); x.bezierCurveTo(l.L * 0.72, l.W * 0.78, l.L * 0.22, l.W, 0, 0); };
    // two halves either side of the midrib, one catching more light than the other, darker toward the stalk
    const g = x.createLinearGradient(0, 0, l.L, 0); g.addColorStop(0, c(0.55)); g.addColorStop(0.5, c(0.95)); g.addColorStop(1, c(1.08));
    x.fillStyle = g; shape(); x.fill();
    x.save(); shape(); x.clip(); x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, 0, l.L, l.W * 1.2); x.restore();
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(3, 0); x.lineTo(l.L * 0.92, 0); x.stroke();
    x.strokeStyle = 'rgba(30,25,20,0.22)'; x.lineWidth = 1; for (let i = 1; i < 5; i++) { const u = i / 5 * l.L * 0.85; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + l.L * 0.12, -l.W * 0.55); x.moveTo(u, 0); x.lineTo(u + l.L * 0.12, l.W * 0.55); x.stroke(); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let _leaf = null;
const leaf = () => _leaf || (_leaf = leafTexture());
// bark: vertical fissures and ridges, lighter lichen patches
function barkTexture() {
  // tiles both ways (no seam round the trunk or up it): every ridge wanders on a curve that comes back to where it
  // started, and is drawn again one tile to either side
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const R = (() => { let s = 13; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  x.fillStyle = '#62503f'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x0 = R() * W, dark = R() < 0.55, w = dark ? 2 + R() * 4 : 4 + R() * 9, a1 = 4 + R() * 8, a2 = 2 + R() * 4, p1 = R() * 6.28, p2 = R() * 6.28, k1 = 1 + Math.floor(R() * 2), k2 = 3 + Math.floor(R() * 3);
    x.strokeStyle = dark ? `rgba(26,18,12,${0.5 + R() * 0.4})` : `rgba(${150 + R() * 40},${125 + R() * 30},${100 + R() * 25},${0.3 + R() * 0.3})`; x.lineWidth = w;
    for (const off of [-W, 0, W]) { x.beginPath(); for (let y = 0; y <= H; y += 8) { const px = x0 + off + a1 * Math.sin(y / H * 6.283 * k1 + p1) + a2 * Math.sin(y / H * 6.283 * k2 + p2); y ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke(); }
  }
  for (let i = 0; i < 40; i++) { // cross cracks between the ridges, and lichen
    const cx = R() * W, cy = R() * H; x.strokeStyle = `rgba(24,16,10,${0.3 + R() * 0.3})`; x.lineWidth = 1.5;
    for (const [ox, oy] of [[0, 0], [-W, 0], [W, 0], [0, -H], [0, H]]) { x.beginPath(); x.moveTo(cx + ox, cy + oy); x.lineTo(cx + ox + 6 + R() * 10, cy + oy + (R() - 0.5) * 4); x.stroke(); }
  }
  for (let i = 0; i < 25; i++) { const cx = R() * W, cy = R() * H, rx = 6 + R() * 20, ry = 10 + R() * 40, col = `rgba(${150 + R() * 50},${150 + R() * 40},${110 + R() * 30},${R() * 0.16})`;
    for (const [ox, oy] of [[0, 0], [-W, 0], [W, 0], [0, -H], [0, H]]) { x.fillStyle = col; x.beginPath(); x.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, 7); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let _bark = null;
export const bark = () => _bark || (_bark = barkTexture());
// a tapered tube along a path (parallel-transport frames, so it never twists), for trunks and limbs
function limbGeo(pts, radii, radial) {
  const n = pts.length, pos = [], nrm = [], uv = [], idx = [];
  let T = pts[1].clone().sub(pts[0]).normalize();
  const N = Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const B = new THREE.Vector3().crossVectors(T, N).normalize(); N.crossVectors(B, T).normalize();
  const ax = new THREE.Vector3(), dir = new THREE.Vector3(); let along = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const T2 = (i < n - 1 ? pts[i + 1].clone().sub(pts[i - 1]) : pts[i].clone().sub(pts[i - 1])).normalize();
      ax.crossVectors(T, T2); const s = ax.length();
      if (s > 1e-6) { ax.divideScalar(s); const an = Math.asin(Math.min(1, s)); N.applyAxisAngle(ax, an); B.applyAxisAngle(ax, an); }
      T = T2;
    }
    if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
    const around = Math.max(1, Math.round(radii[0] * 6)); // texture repeats round thick trunks, once round twigs
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2; dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(pts[i].x + dir.x * radii[i], pts[i].y + dir.y * radii[i], pts[i].z + dir.z * radii[i]); nrm.push(dir.x, dir.y, dir.z); uv.push((k / radial) * around, along / 1.6);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) { const a = i * (radial + 1) + k, b = a + radial + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function jsn3(x, y, z, s) { return (vnoise(x + z * 0.71, y + 3.1, s) + vnoise(z - y * 0.53, x + 1.7, s + 9)) * 0.5; }
function blob(r, detail, seed, rough = 0.35) {
  const g = new THREE.IcosahedronGeometry(r, detail); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i); const n = v.clone().normalize();
    const k = 1 + (jsn3(n.x * 2.2, n.y * 2.2, n.z * 2.2, seed) - 0.5) * rough * 2 + (jsn3(n.x * 6, n.y * 6, n.z * 6, seed + 3) - 0.5) * rough * 0.6;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const m = mergeVertices(g); m.computeVertexNormals(); return m;
}
// merge parts into one indexed geometry (indexed keeps the vertex count down: each vertex is shaded once)
function finish(geos) {
  const parts = geos.map((g0) => {
    const g = g0.index ? g0 : (() => { const n = g0.attributes.position.count; g0.setIndex(Array.from({ length: n }, (_, i) => i)); return g0; })();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  return mergeGeometries(parts, false);
}
// Trees are grown, not assembled: a trunk with a root flare, main limbs curving up toward the light, smaller
// branches off those, and clusters of leaves at the branch ends. 'broad' is a rounded broadleaf; 'parasol' an
// umbrella tree whose limbs fork low and spread into one flat canopy.
// Levels of detail: near (every branch, three leaf cards per cluster, a dark core so the crown is not see-through),
// mid (main limbs, one bigger card per cluster) and far (a few lumps in the crown's real shape).
function growTree(kind, R) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const parasol = kind === 'parasol';
  const H = parasol ? 8 + R() * 2.5 : 7 + R() * 3;
  const limbs = [], clusters = [];
  // walk a limb from p0 along d, bending toward 'up' by 'rise' per step (and a little at random)
  const walk = (p0, d, len, r0, r1, steps, rise, wob) => {
    const pts = [p0.clone()], rad = [r0]; const p = p0.clone(), dir = d.clone().normalize();
    for (let i = 1; i <= steps; i++) {
      dir.y += rise; dir.x += (R() - 0.5) * wob; dir.z += (R() - 0.5) * wob; dir.normalize();
      p.addScaledVector(dir, len / steps); pts.push(p.clone()); rad.push(r0 + (r1 - r0) * (i / steps) ** 0.8);
    }
    return { pts, rad };
  };
  const at = (L, t) => { const f = t * (L.pts.length - 1), i = Math.min(Math.floor(f), L.pts.length - 2), u = f - i; return { p: L.pts[i].clone().lerp(L.pts[i + 1], u), r: L.rad[i] + (L.rad[i + 1] - L.rad[i]) * u, d: L.pts[i + 1].clone().sub(L.pts[i]).normalize() }; };
  const sideways = (d, az, pitch) => { // a direction 'pitch' radians off d, turned by 'az' around it
    const a = Math.abs(d.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0); const u = new THREE.Vector3().crossVectors(d, a).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    return d.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(u.multiplyScalar(Math.cos(az)).addScaledVector(w, Math.sin(az)), Math.sin(pitch)).normalize();
  };
  const r0 = H * 0.034;
  // trunk, with a flare at the root
  const lean = V((R() - 0.5) * 0.25, 1, (R() - 0.5) * 0.25);
  const trunk = walk(V(0, -0.3, 0), lean, H * (parasol ? 0.5 : 0.82), r0, r0 * (parasol ? 0.7 : 0.22), 9, 0.02, 0.12);
  trunk.rad = trunk.rad.map((r, i) => r * (1 + 0.7 * Math.exp(-i * 1.6)));
  trunk.level = 0; limbs.push(trunk);
  const top = trunk.pts[trunk.pts.length - 1];
  // main limbs
  const nP = parasol ? 4 + Math.floor(R() * 2) : 5 + Math.floor(R() * 3);
  const prim = [];
  for (let k = 0; k < nP; k++) {
    const t = parasol ? 0.9 + R() * 0.1 : 0.38 + (k / nP) * 0.5 + R() * 0.06;
    const s = at(trunk, Math.min(t, 0.98)), az = k * 2.4 + R() * 0.6;
    const pitch = parasol ? 0.55 + R() * 0.3 : 0.75 + R() * 0.35 - t * 0.35;
    const len = parasol ? H * (0.42 + R() * 0.12) : H * (0.5 - t * 0.28) * (0.85 + R() * 0.3);
    const L = walk(s.p, sideways(V(0, 1, 0), az, pitch), len, s.r * 0.72, s.r * 0.18, 6, parasol ? -0.02 : 0.07, 0.16); L.level = 1; limbs.push(L); prim.push(L);
  }
  // branches off the limbs, and leaf clusters on them
  const canopy = H * 0.95;
  for (const P of prim) {
    const nS = parasol ? 5 : 4 + Math.floor(R() * 2);
    for (let j = 0; j < nS; j++) {
      const t = 0.35 + (j / nS) * 0.6 + R() * 0.05, s = at(P, Math.min(t, 0.97));
      const d = parasol ? sideways(V(0, 1, 0), R() * 6.28, 1.25 + R() * 0.25) : sideways(s.d, R() * 6.28, 0.6 + R() * 0.3);
      const len = (parasol ? 1.6 + R() * 1.4 : H * 0.18 * (1.1 - t * 0.4)) * (0.8 + R() * 0.4);
      const L = walk(s.p, d, len, s.r * 0.6, 0.02, 3, parasol ? 0.0 : 0.05, 0.25); L.level = 2; limbs.push(L);
      for (const u of [0.3, 0.55, 0.8, 1.0]) { const c = at(L, u).p; if (parasol) c.y += (canopy - c.y) * 0.65; clusters.push(c); }
    }
    const tip = P.pts[P.pts.length - 1].clone(); if (parasol) tip.y += (canopy - tip.y) * 0.65; clusters.push(tip);
    if (!parasol) for (const u of [0.6, 0.8]) clusters.push(at(P, u).p); // leaves along the limb too, filling the crown
  }
  if (!parasol) clusters.push(top.clone().add(V(0, 0.4, 0)));
  // the crown's centre and size, for shading
  const centre = clusters.reduce((a, c) => a.add(c), V(0, 0, 0)).divideScalar(clusters.length);
  let spread = 0; for (const c of clusters) spread = Math.max(spread, Math.hypot(c.x - centre.x, c.z - centre.z));
  return { H, limbs, clusters, centre, spread, prim, parasol };
}
export function treeModels(kind, nVar = 3) {
  const out = [];
  for (let v = 0; v < nVar; v++) {
    const R = (() => { let s = 31 + v * 977 + (kind === 'parasol' ? 5000 : 0); return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const T = growTree(kind, R), { centre, spread, parasol } = T;
    const flat = parasol ? 0.35 : 0.8, CR = spread + 1, LS = parasol ? 2.0 : 1.9; // LS: the size of a leaf card
    // wood: bark darker toward the ground and on thin twigs, in the vertex colour
    const thin = (a, k) => a.filter((_, i) => i % k === 0 || i === a.length - 1); // fewer rings along a limb, for distance
    const woodOf = (maxLevel, radial, k = 1) => finish(T.limbs.filter((L) => L.level <= maxLevel).map((L) => {
      const g = limbGeo(thin(L.pts, k), thin(L.rad, k), L.level === 0 ? radial : Math.max(3, radial - 2 - L.level)); const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = 0.55 + 0.45 * Math.min(1, Math.max(0, p.getY(i)) / (T.H * 0.5)); col.set([k, k * 0.97, k * 0.94], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }));
    // leaf cards: oriented out from the crown, with normals bent outward so the crown shades as one soft mass
    const ell = (p) => new THREE.Vector3((p.x - centre.x) / CR, (p.y - centre.y) / (CR * flat), (p.z - centre.z) / CR);
    const cardsOf = (perCluster, size) => {
      const geos = [];
      for (const c of T.clusters) for (let k = 0; k < perCluster; k++) {
        const outward = ell(c).normalize();
        const facing = outward.clone().add(new THREE.Vector3(R() - 0.5, (R() - 0.5) + (parasol ? 0.9 : 0.2), R() - 0.5).multiplyScalar(1.1)).normalize();
        const s = size * (0.8 + R() * 0.4);
        const g = new THREE.PlaneGeometry(s, s); g.rotateZ(R() * Math.PI * 2); g.lookAt(facing);
        g.translate(c.x + (R() - 0.5) * size * 0.5, c.y + (R() - 0.5) * size * 0.4, c.z + (R() - 0.5) * size * 0.5);
        const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), tmp = new THREE.Vector3();
        const cv = 0.82 + R() * 0.3, cg = 0.85 + R() * 0.3, cb = 0.85 + R() * 0.25; // this card's shade
        for (let i = 0; i < p.count; i++) {
          tmp.fromBufferAttribute(p, i); const e = ell(tmp), r = e.length();
          const sn = e.clone().normalize().multiplyScalar(0.75).addScaledVector(facing, 0.25).normalize(); n.setXYZ(i, sn.x, sn.y, sn.z);
          // darker inside the crown and underneath: light does not get in there
          const k = THREE.MathUtils.clamp(0.3 + 0.6 * r + 0.25 * e.y, 0.28, 1.05) * cv; col.set([k, k * cg, k * cb], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g);
      }
      return finish(geos);
    };
    // a dark core inside each main limb's foliage, so you never see sky through the middle of a crown
    const coreOf = (detail, scale, shadeK, every = 1, pad = 0) => finish(T.prim.filter((_, i) => i % every === 0).map((P, i) => {
      const cl = T.clusters.filter((c) => c.distanceTo(P.pts[P.pts.length - 1]) < CR * 0.9); if (!cl.length) cl.push(P.pts[P.pts.length - 1]);
      const m = cl.reduce((a, c) => a.add(c), new THREE.Vector3()).divideScalar(cl.length);
      let r = 0; for (const c of cl) r = Math.max(r, c.distanceTo(m));
      const g = blob(Math.max(0.6, r * scale + pad), detail, 40 + i * 7 + v, 0.55); g.scale(1, parasol ? 0.5 : 0.85, 1); g.translate(m.x, m.y, m.z);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), tmp = new THREE.Vector3();
      for (let j = 0; j < p.count; j++) { tmp.fromBufferAttribute(p, j); const e = ell(tmp); const k = THREE.MathUtils.clamp(shadeK * (0.45 + 0.5 * e.length() + 0.3 * e.y), 0.2, 1); col.set([k, k, k], j * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }));
    out.push({
      H: T.H,
      // the same crown at every distance: near and mid use the same card size (so the crown's outline does not
      // shrink or swell as you come closer), the mid level fewer of them; the far level is lumps that reach as
      // far as the leaves do
      wood: woodOf(2, 10), crown: coreOf(1, 0.42, 0.45), cards: cardsOf(5, LS),
      farWood: woodOf(1, 6, 2), farCrown: coreOf(1, 0.55, 0.5), farCards: cardsOf(2, LS * 1.1),
      farthestWood: woodOf(0, 4, 4), farthestCrown: coreOf(1, 0.9, 0.85, 1, LS * 0.35),
    });
  }
  return out;
}
// Leaves: alpha-tested cards whose edges stay sharp and whose coverage holds up in the distance (alpha is
// boosted as the texture shrinks, else far crowns thin out to nothing), lit through from behind (sunlight seen
// through a leaf glows), and fluttering on top of the branch sway.
export function leafMaterial(wind, k) {
  const m = new THREE.MeshStandardMaterial({ map: leaf(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.time; sh.uniforms.uWind = wind.amount;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      float gust = 0.6 + 0.4*sin(uTime*0.35 + ip.x*0.01);
      float w = (sin(uTime*1.7 + ip.x*0.17 + ip.y*0.13) + 0.45*sin(uTime*3.1 + ip.x*0.5)) * gust;
      float hh = max(position.y, 0.0);
      transformed.x += w * uWind * hh * hh * ${k.toFixed(4)}; transformed.z += w * uWind * hh * hh * ${(k * 0.6).toFixed(4)};
      float fl = sin(uTime*7.0 + position.x*2.3 + position.z*1.7 + ip.x) * (0.25 + uWind) * 0.035;
      transformed += vec3(fl, fl*0.6, -fl*0.8);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphatest_fragment>', `{
        vec2 tx = vMapUv * 512.0; vec2 dx = dFdx(tx), dy = dFdy(tx);
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a *= 1.0 + lod * 0.3;
      }
      #include <alphatest_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { // light through the leaves when the sun is behind them
        float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * back * 0.9 * vColor.r;
      }
      #endif`);
  };
  m.customProgramCacheKey = () => 'leaf' + k;
  return m;
}
export function rockModels(n, { detail = 3, rough = 0.5, flatten = 0.6, seed = 1 } = {}) {
  const out = [];
  for (let v = 0; v < n; v++) {
    const g = blob(1, detail, seed + v * 13, rough); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let y = p.getY(i); if (y < 0) y *= 0.3; p.setY(i, y * flatten); }
    g.computeVertexNormals();
    const col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = 0.65 + 0.35 * THREE.MathUtils.clamp(p.getY(i) / flatten + 0.3, 0, 1) * (0.8 + 0.4 * jsn3(p.getX(i) * 3, p.getY(i) * 3, p.getZ(i) * 3, 5)); col.set([k, k, k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.push(g);
  }
  return out;
}
export function shardModels(n) { // clusters of ice crystals (faceted: kept unindexed so the faces stay sharp)
  const out = [];
  for (let v = 0; v < n; v++) {
    const R = (() => { let s = 77 + v * 31; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const geos = [];
    for (let k = 0; k < 5 + v; k++) {
      const h = 1 + R() * 2.5, r = 0.18 + R() * 0.25; const g = new THREE.ConeGeometry(r, h, 5, 1); g.translate(0, h / 2, 0);
      g.rotateZ((R() - 0.5) * 0.9); g.rotateX((R() - 0.5) * 0.9); g.translate((R() - 0.5) * 1.2, 0, (R() - 0.5) * 1.2);
      const ng = g.toNonIndexed(); ng.deleteAttribute('uv'); ng.deleteAttribute('normal'); geos.push(ng);
    }
    const f = mergeGeometries(geos, false); f.computeVertexNormals();
    f.setAttribute('color', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 3).fill(1), 3));
    out.push(f);
  }
  return out;
}
