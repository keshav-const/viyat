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
    // the upload state goes through three's own state tracker, never gl.pixelStorei directly: three caches these
    // values and skips calls it thinks redundant, so a raw call left flip-Y off behind its back and every later canvas
    // texture (signs, scoreboards, screens) was uploaded upside down
    const st = renderer.state; st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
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
  // true when no cell of the rectangle (and one cell round it) has any cover on channel ch (1 grass, 2 flowers), as
  // far as the map knows: a cell not loaded yet counts as covered
  function bare(x0, z0, x1, z1, ch) {
    const g0 = Math.floor(x0 / CELL) - 1, g1 = Math.floor(x1 / CELL) + 1, h0 = Math.floor(z0 / CELL) - 1, h1 = Math.floor(z1 / CELL) + 1;
    for (let gz = h0; gz <= h1; gz++) for (let gx = g0; gx <= g1; gx++) { if (!loaded(gx, gz) || hm[(md(gz, NT) * NT + md(gx, NT)) * 4 + ch] > 0) return false; }
    return true;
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
    update, heightAt, normalAt, bare, hmTex, time, NT, ready,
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
  // the grid of tufts round the camera is drawn in T x T tiles, so the tiles behind you, in the corners outside
  // the circle and inside a ring's hole are skipped (each tile is culled against the view like any mesh)
  const G = Math.ceil((o.radius * 2) / o.spacing), T = 8, TS = Math.ceil(G / T);
  const geo = tuftGeometry(o.tuft);
  const U = {
    uHM: { value: terrain.hmTex }, uOrigin: { value: new THREE.Vector2() }, uSp: { value: o.spacing }, uCam: { value: new THREE.Vector3() }, uRad: { value: o.radius }, uR0: { value: o.inner || 0 }, uSize: { value: o.size || 1 },
    uTime: terrain.time, uWind: { value: new THREE.Vector2(o.wind[0], o.wind[1]) }, uWindK: { value: o.windK },
    uWater: { value: o.water ?? -1e9 }, uBase: { value: new THREE.Color(...o.base) }, uTip: { value: new THREE.Color(...o.tip) }, uAlt: { value: new THREE.Color(...(o.alt || o.tip)) }, uPal: { value: (o.pal || [[1, 1, 1]]).concat([[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]]).slice(0, 4).map((c) => new THREE.Color(...c)) },
  };
  const compile = (tileU) => (sh) => {
    Object.assign(sh.uniforms, U, { uTile: tileU });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uHM; uniform vec2 uOrigin; uniform ivec2 uTile; uniform float uSp; uniform vec3 uCam; uniform float uRad; uniform float uR0; uniform float uSize; uniform float uTime; uniform vec2 uWind; uniform float uWindK;
uniform float uWater; uniform vec3 uBase; uniform vec3 uTip; uniform vec3 uAlt; uniform vec3 uPal[4];
attribute float aT; attribute float aH; attribute float aS; attribute float aR; varying vec3 vGCol; varying float vGT;
float gh(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673U, 3812015801U); uint n = (q.x ^ q.y) * 1597334673U; return float(n) * 2.3283064e-10; }
vec4 hmAt(vec2 xz){ vec2 g = xz / ${CELL.toFixed(3)}; vec2 i = floor(g), f = g - i;
  ivec2 a = ivec2(mod(i, ${terrain.NT}.0)), b = ivec2(mod(i + 1.0, ${terrain.NT}.0));
  vec4 h00 = texelFetch(uHM, ivec2(a.x, a.y), 0), h10 = texelFetch(uHM, ivec2(b.x, a.y), 0), h01 = texelFetch(uHM, ivec2(a.x, b.y), 0), h11 = texelFetch(uHM, ivec2(b.x, b.y), 0);
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y); }`)
      .replace('#include <beginnormal_vertex>', `
int gi = gl_InstanceID % ${TS} + uTile.x, gj = gl_InstanceID / ${TS} + uTile.y;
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
keep *= step(uWater + 0.1, hm.x); // nothing grows under standing water (the density map is coarser than the shore)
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
// a camera down in the grass parts it: blades within a metre or two of the lens bow away and lie low, so no single
// blade fills the screen (only when the camera is low enough to be among them)
{ vec2 cdv = wp - cameraPosition.xz; float cdl = length(cdv);
  float pk = (1.0 - smoothstep(0.7, 2.2, cdl)) * (1.0 - smoothstep(0.5, 1.8, cameraPosition.y - hm.x));
  lp.y *= 1.0 - 0.85 * pk; lp.xz += (cdv / max(cdl, 1e-3)) * aT * 0.45 * pk; }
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
  const group = new THREE.Group(); group.name = 'cover'; scene.add(group);
  const tiles = [], mats = [];
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
    const tileU = { value: new THREE.Vector2(ti * TS, tj * TS) };
    const mat = o.cheap ? new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide }); // cheap: no specular sheen, for far rings on lower levels
    // one program for every tile: the same source, told apart only by the tile's uniform
    mat.onBeforeCompile = compile(tileU); mat.customProgramCacheKey = () => 'cover5-' + o.channel + G + '-' + TS + (o.cheap ? 'L' : '');
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.instanceCount = TS * TS; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), TS * o.spacing * 0.75 + 4);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    tiles.push({ m, ti, tj }); mats.push(mat);
  }
  const half = TS * o.spacing * 0.5, rIn = (o.inner || 0) * 0.62, ch = o.channel === 'z' ? 2 : o.channel === 'w' ? 3 : 1;
  let lastX = NaN, lastZ = NaN;
  return {
    mesh: group,
    update(cam) {
      U.uCam.value.copy(cam);
      const ox = Math.floor(cam.x / o.spacing) - G / 2, oz = Math.floor(cam.z / o.spacing) - G / 2;
      U.uOrigin.value.set(ox, oz);
      if (ox === lastX && oz === lastZ) return; lastX = ox; lastZ = oz;
      for (const t of tiles) { // where each tile lies now, and whether any of it is inside the ring
        const cx = (ox + t.ti * TS) * o.spacing + half, cz = (oz + t.tj * TS) * o.spacing + half;
        const d = Math.hypot(cx - cam.x, cz - cam.z), r = half * 1.415;
        // (and not where nothing grows: under a stadium or a paved square every blade would be shrunk to nothing in the
        // vertex shader, a million triangles a frame drawn for no pixels)
        t.m.visible = d - r < o.radius && d + r > rIn && !terrain.bare(cx - half, cz - half, cx + half, cz + half, ch);
        if (t.m.visible) t.m.geometry.boundingSphere.center.set(cx, terrain.heightAt(cx, cz), cz);
      }
    },
    dispose() { geo.dispose(); for (const t of tiles) t.m.geometry.dispose(); mats.forEach((m) => m.dispose()); },
  };
}

// ---------- trees, rocks and the like: placed in tiles by the worker, drawn in three levels of detail ----------
// Three bands, measured from the eye (so a forest seen from the air is graded by real distance): full models that
// cast shadows (inside q.lod[0]), light models (to q.lod[1]) and baked billboards or simplified models (to
// q.drawFar). Neighbouring bands cross-fade with a screen dither over the last part of each band, and the far band
// dithers out at its end, so nothing pops.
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
// The cross-fade: every scattered mesh carries a per-instance 'aFade'. v <= 1: drawn where the screen dither is
// below v (fading in; 1 is solid). v > 1: drawn where the dither is at or above v - 1 (fading out). An item in a
// seam is drawn by both bands with complementary values, so together they cover it exactly once.
function fadeable(m) {
  if (m.userData.fadeable) return m;
  m.userData.fadeable = true;
  const prev = m.onBeforeCompile, base = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('void main() {', 'void main() {\n vFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('void main() {', `void main() {
      { float dz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (vFade > 1.0 ? dz < vFade - 1.0 : dz >= vFade) discard; }`);
  };
  m.customProgramCacheKey = () => base + '|fade';
  return m;
}
// defs[di] = { variants: [{ lods: [[{geo, mat, tint}], [...], [...]] }], cap, shadow }; q = { tiles, lod: [near, mid], drawFar, shadows }
export function createScatter(scene, defs, pool, q) {
  const tiles = new Map(), pending = new Set(); let centre = null, queue = [], dirty = false, disposed = false;
  const lastEye = new THREE.Vector3(1e9, 0, 0), eye = new THREE.Vector3(); let seen = false;
  // where the eye is: picked up as the meshes are drawn (the camera can be far from the focus, high above it)
  const look = (r, s, cam) => { if (cam.isPerspectiveCamera) { eye.setFromMatrixPosition(cam.matrixWorld); seen = true; } };
  const mk = (p, cap, shadow) => {
    // a geometry of its own (sharing the model's buffers) so each mesh can carry its fade values
    const g = new THREE.BufferGeometry(); for (const k in p.geo.attributes) g.setAttribute(k, p.geo.attributes[k]); g.setIndex(p.geo.index);
    const fa = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1); fa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aFade', fa);
    const m = new THREE.InstancedMesh(g, fadeable(p.mat), cap); m.count = 0; m.castShadow = shadow && q.shadows; m.userData.shadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.userData.tint = p.tint !== false; m.userData.fade = fa;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onBeforeRender = look; scene.add(m); return m;
  };
  const bands = [0, 1, 2].map((b) => defs.map((d) => d.variants.map((v) => v.lods[Math.min(b, v.lods.length - 1)].map((p) => mk(p, d.cap, b === 0 && !!d.shadow)))));
  for (const set of bands) for (const vs of set) for (const parts of vs) for (const im of parts) { im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  const near = bands[0];
  const tk = (i, j) => (i + 2048) * 4096 + (j + 2048);

  function rebuild(f) {
    const cnts = bands.map((set) => set.map((vs) => vs.map(() => 0)));
    const N = q.lod[0], M = q.lod[1], F = q.drawFar, N0 = N * 0.84, M0 = M * 0.84, F0 = F * 0.82, F2 = F * F;
    const put = (b, t, o, di, v, fv) => {
      const cnt = cnts[b], k = cnt[di][v]; if (k >= defs[di].cap) return;
      for (const im of bands[b][di][v]) {
        im.instanceMatrix.array.set(t.subarray(o + 2, o + 18), k * 16); im.userData.fade.array[k] = fv;
        const c = im.instanceColor.array; if (im.userData.tint) { c[k * 3] = t[o + 18]; c[k * 3 + 1] = t[o + 19]; c[k * 3 + 2] = t[o + 20]; } else { c[k * 3] = c[k * 3 + 1] = c[k * 3 + 2] = 1; }
      }
      cnt[di][v] = k + 1;
    };
    const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    for (const t of tiles.values()) for (let o = 0; o < t.length; o += ITEM) {
      const dx = t[o + 21] - f.x, dz = t[o + 22] - f.z, dy = t[o + 15] - f.y, d2 = dx * dx + dz * dz + dy * dy; if (d2 > F2) continue;
      const d = Math.sqrt(d2), di = t[o], v = t[o + 1];
      if (d < N0) put(0, t, o, di, v, 1);
      else if (d < N) { const s = sm(N0, N, d); put(0, t, o, di, v, 1 + s); put(1, t, o, di, v, s); }
      else if (d < M0) put(1, t, o, di, v, 1);
      else if (d < M) { const s = sm(M0, M, d); put(1, t, o, di, v, 1 + s); put(2, t, o, di, v, s); }
      else put(2, t, o, di, v, d < F0 ? 1 : 1 - sm(F0, F, d));
    }
    const flush = (set, cnt) => set.forEach((vs, di) => vs.forEach((parts, v) => parts.forEach((im) => {
      im.count = cnt[di][v]; const n = Math.max(1, im.count), fa = im.userData.fade;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, n * 3); im.instanceColor.needsUpdate = true;
      fa.clearUpdateRanges(); fa.addUpdateRange(0, n); fa.needsUpdate = true;
    })));
    bands.forEach((set, b) => flush(set, cnts[b])); lastEye.copy(f);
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
      pool.run({ type: 'tile', ti: i, tj: j, size: TILE }).then((r) => { pending.delete(k); if (disposed) return; if (Math.abs(i - centre.fi) <= TR + 1 && Math.abs(j - centre.fj) <= TR + 1) { tiles.set(k, keep(r.items)); dirty = true; } });
    }
    // re-sort into the bands as the eye moves (cheap: a pass over typed arrays); small steps keep the fades smooth
    const at = seen ? eye : focus;
    if (dirty || at.distanceToSquared(lastEye) > 6 * 6) { rebuild(at); dirty = false; }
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
  // keep-out areas (a rally course's racing line): items there are dropped as tiles arrive, from the drawing and the
  // collisions alike, so the rest of the land keeps its rocks and trees
  let keepOut = null;
  function keep(t) { if (!keepOut) return t; const out = new Float32Array(t.length); let n = 0;
    for (let o = 0; o < t.length; o += ITEM) if (!keepOut(t[o + 21], t[o + 22])) { out.set(t.subarray(o, o + ITEM), n); n += ITEM; }
    return n === t.length ? t : out.subarray(0, n); }
  function setKeepOut(fn) { keepOut = fn; for (const [k, t] of tiles) tiles.set(k, keep(t)); dirty = true; }
  return { update, collide, query, setQuality, setKeepOut, get busy() { return queue.length + pending.size; }, dispose() { disposed = true; bands.flat(3).forEach((m) => { scene.remove(m); m.dispose(); }); } };
}

// ---------- models for the scatter ----------
const rng = (seed) => { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
// The umbrella thorn's leaf card: feathery twigs of tiny paired leaflets radiating from the middle. Grey, so each
// tree's colour comes from its instance tint.
function thornTexture(fine = true) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const R = rng(fine ? 23 : 7);
  // a few slender twigs from the middle, each carrying its leaves in pairs along it, and a fringe of loose leaves,
  // so the card reads as a real spray with gaps between leaves rather than a disc of paper
  const twigs = [], leaves = [];
  const nT = fine ? 13 : 9;
  for (let k = 0; k < nT; k++) {
    const a = k / nT * Math.PI * 2 + (R() - 0.5) * 0.5, L = (fine ? 300 : 260) + R() * 110, bend = (R() - 0.5) * 0.6;
    const P = (t) => { const aa = a + bend * t; return [S / 2 + Math.cos(aa) * L * t, S / 2 + Math.sin(aa) * L * t, aa]; };
    twigs.push({ P, w: fine ? 3 + R() * 1.5 : 5 + R() * 2 });
    for (let t = fine ? 0.12 : 0.18; t < 1.0; t += fine ? 0.045 + R() * 0.015 : 0.085 + R() * 0.03) for (const side of [-1, 1]) {
      const [px, py, aa] = P(t); const size = 1 - t * 0.35;
      if (fine) leaves.push({ px, py, rot: aa + side * (1.2 + R() * 0.3), L: (30 + R() * 10) * size, W: (8 + R() * 3) * size, v: 130 + R() * 120, g: 0.8 + R() * 0.2, b: 0.6 + R() * 0.3, z: R() });
      else leaves.push({ px, py, rot: aa + side * (0.7 + R() * 0.4), L: (64 + R() * 30) * size, W: (20 + R() * 9) * size, v: 120 + R() * 135, g: 0.78 + R() * 0.24, b: 0.6 + R() * 0.35, z: R() });
    }
    const [tx, ty, ta] = P(1); leaves.push({ px: tx, py: ty, rot: ta, L: fine ? 34 : 70, W: fine ? 9 : 22, v: 200, g: 0.9, b: 0.8, z: 1 });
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
    if (!fine) {
      x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(3, 0); x.lineTo(l.L * 0.92, 0); x.stroke();
      x.strokeStyle = 'rgba(30,25,20,0.22)'; x.lineWidth = 1; for (let i = 1; i < 5; i++) { const u = i / 5 * l.L * 0.85; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + l.L * 0.12, -l.W * 0.55); x.moveTo(u, 0); x.lineTo(u + l.L * 0.12, l.W * 0.55); x.stroke(); }
    }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Broadleaf cards: a 2 x 2 atlas, one species to a quarter (maple, oak, beech, birch), so each tree variant has its
// own leaf on the one texture and material. Each quarter is a twig cluster: a few uneven twigs from the middle
// with leaves set alternately along them on short stalks and a bunch at each tip, thinning to an irregular edge.
// Every leaf has its own outline, size, hue and value (a crown is never one flat colour), a brighter rim where
// light comes through its edge, a midrib and veins, and a soft shadow cast on the leaves under it. Grey-ish
// overall, so the tree's colour still comes from its tint.
const LEAF_Q = { maple: 0, oak: 1, beech: 2, birch: 3 };
function leafAtlas() {
  const S = 2048, Q = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.clearRect(0, 0, S, S); x.lineCap = 'round'; x.lineJoin = 'round';
  // outlines, along +x from the stalk at the origin, length L, half-width W
  const outline = {
    maple: (L, W, R) => { // palmate: five pointed lobes, a notch at the stalk, fine teeth
      const pts = [], cx = L * 0.5, rb = L * 0.5, lobes = [[0, 1], [0.8, 0.92], [-0.8, 0.92], [1.65, 0.62], [-1.65, 0.62]].map(([a, k]) => [a + (R() - 0.5) * 0.15, k * (0.9 + R() * 0.2)]);
      for (let i = 0; i <= 90; i++) {
        const t = i / 90 * Math.PI * 2 - Math.PI; let lob = 0;
        for (const [a, k] of lobes) lob = Math.max(lob, k * Math.exp(-(((t - a) / 0.4) ** 2)));
        const r = rb * (0.36 + 0.64 * lob) * (1 + 0.05 * Math.sin(t * 31)) * (Math.abs(t) > 2.6 ? 0.7 : 1);
        pts.push([cx + Math.cos(t) * r, Math.sin(t) * r * (W / (L * 0.5))]);
      }
      return { pts, veins: lobes.map(([a, k]) => [cx + Math.cos(a) * rb * k * 0.9, Math.sin(a) * rb * k * 0.9 * (W / (L * 0.5))]), base: [cx - rb * 0.3, 0] };
    },
    oak: (L, W, R) => { // oblong, deep rounded lobes down each side
      const top = [], bot = [], nl = 4 + Math.floor(R() * 2), ph = R() * 0.5;
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, env = Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.75 * (0.55 + 0.45 * t), lob = 0.45 + 0.55 * Math.abs(Math.sin((t * nl + ph) * Math.PI));
        top.push([t * L, -W * env * lob]); bot.push([t * L, W * env * (0.45 + 0.55 * Math.abs(Math.sin((t * nl + ph + 0.5) * Math.PI)))]);
      }
      return { pts: top.concat(bot.reverse()), pinnate: nl + 1 };
    },
    beech: (L, W, R) => { // ovate, pointed, a wavy toothed margin
      const top = [], bot = [];
      for (let i = 0; i <= 50; i++) { const t = i / 50, env = Math.sin(Math.PI * t ** 0.85) ** 0.9, th = 1 + 0.06 * Math.sin(t * 60); top.push([t * L, -W * env * th]); bot.push([t * L, W * env * th]); }
      return { pts: top.concat(bot.reverse()), pinnate: 7 };
    },
    birch: (L, W, R) => { // a small triangular leaf, broad near the stalk, double-toothed
      const top = [], bot = [];
      for (let i = 0; i <= 50; i++) { const t = i / 50, env = Math.min(1, t * 4) ** 0.6 * (1 - t) ** 0.8 * 1.25, th = 1 + 0.08 * Math.abs(Math.sin(t * 45)); top.push([t * L, -W * env * th]); bot.push([t * L, W * env * th]); }
      return { pts: top.concat(bot.reverse()), pinnate: 5 };
    },
  };
  const sizes = { maple: [138, 0.95, 50], oak: [158, 0.42, 44], beech: [134, 0.38, 40], birch: [100, 0.5, 34] }; // length px, width ratio, spacing along a twig
  // per-leaf hue factors around neutral: redder, yellower, a green that has not turned, browned, and plain
  const hues = [[1.07, 0.85, 0.8], [1.04, 1.03, 0.8], [0.9, 1.04, 0.82], [0.88, 0.8, 0.72], [1, 1, 1], [1, 0.96, 0.9], [1, 0.98, 0.95]];
  for (const [sp, qi] of Object.entries(LEAF_Q)) {
    const R = rng(101 + qi * 37), ox = (qi % 2) * Q, oy = Math.floor(qi / 2) * Q, C = Q / 2, [L0, WR, step] = sizes[sp];
    const twigs = [], leaves = [];
    const nT = 5 + Math.floor(R() * 3), a0 = R() * 6.28;
    const addTwig = (sx, sy, a, len, w, depth) => {
      const bend = (R() - 0.5) * 0.9;
      const pts = []; let px = sx, py = sy;
      for (let i = 0; i <= 10; i++) { const t = i / 10, aa = a + bend * t; if (i) { px += Math.cos(aa) * len / 10; py += Math.sin(aa) * len / 10; } pts.push([px, py, aa]); }
      twigs.push({ pts, w });
      const at = (t) => { const f = t * 10, i = Math.min(9, Math.floor(f)), u = f - i, p = pts[i], q = pts[i + 1]; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2]]; };
      let side = R() < 0.5 ? -1 : 1;
      for (let d = step * (0.6 + R() * 0.6); d < len; d += step * (0.8 + R() * 0.45)) {
        const t = d / len, [px2, py2, aa] = at(t); side = -side;
        if (depth === 0 && R() < 0.3 && t > 0.2 && t < 0.8) addTwig(px2, py2, aa + side * (0.6 + R() * 0.5), len * (0.3 + R() * 0.25), w * 0.6, 1);
        else leaves.push({ px: px2, py: py2, rot: aa + side * (0.55 + R() * 0.6), stalk: 10 + R() * 16, k: (1 - t * 0.25) * (0.78 + R() * 0.4) });
      }
      const [tx, ty, ta] = at(1); // a bunch at the tip
      for (let j = 0; j < 2 + Math.floor(R() * 2); j++) leaves.push({ px: tx, py: ty, rot: ta + (j - 1) * 0.6 + (R() - 0.5) * 0.4, stalk: 8 + R() * 12, k: 0.75 + R() * 0.3 });
    };
    for (let k = 0; k < nT; k++) addTwig(C + (R() - 0.5) * 30, C + (R() - 0.5) * 30, a0 + (k / nT) * 6.28 + (R() - 0.5) * 0.8, 170 + R() * 120, 4.5 + R() * 2, 0);
    for (const l of leaves) { l.z = R(); l.h = hues[Math.floor(R() * hues.length)]; l.v = 150 + R() * 80; }
    leaves.sort((p, q) => p.z - q.z);
    x.save(); x.beginPath(); x.rect(ox + 4, oy + 4, Q - 8, Q - 8); x.clip(); x.translate(ox, oy);
    for (const t of twigs) { x.strokeStyle = 'rgb(92,74,58)'; x.lineWidth = t.w * 0.7; x.beginPath(); t.pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke(); }
    for (const l of leaves) {
      const fit = Math.min(1, (C - 12 - Math.hypot(l.px - C, l.py - C) - l.stalk) / (L0 * l.k)); if (fit < 0.45) continue;
      const L = L0 * l.k * fit, W = L * WR, sh = outline[sp](L, W, R), path = () => { x.beginPath(); sh.pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); };
      // keep the whole leaf inside its quarter
      x.save(); x.translate(l.px, l.py); x.rotate(l.rot);
      x.strokeStyle = 'rgb(84,66,48)'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(l.stalk + 2, 0); x.stroke();
      x.translate(l.stalk, 0);
      // its shadow on the leaves under it (only where there is leaf already)
      x.save(); x.globalCompositeOperation = 'source-atop'; x.translate(7, 9); x.fillStyle = 'rgba(0,0,0,0.22)'; path(); x.fill(); x.restore();
      const v = l.v, col = (k, a = 1) => `rgba(${Math.min(255, v * k * l.h[0]) | 0},${Math.min(255, v * k * l.h[1]) | 0},${Math.min(255, v * k * l.h[2]) | 0},${a})`;
      const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, col(0.62)); g.addColorStop(0.45, col(0.95)); g.addColorStop(1, col(1.05));
      x.fillStyle = g; path(); x.fill();
      x.save(); path(); x.clip();
      x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(0, 0, L * 1.2, W * 1.3); // one half turned from the light
      x.strokeStyle = col(1.18, 0.32); x.lineWidth = 5; path(); x.stroke(); // the thin margin lets light through
      x.strokeStyle = 'rgba(40,28,18,0.25)'; x.lineWidth = 1.3; x.beginPath();
      if (sh.veins) for (const [vx, vy] of sh.veins) { x.moveTo(sh.base[0], sh.base[1]); x.lineTo(vx, vy); }
      else for (let i = 1; i < sh.pinnate; i++) { const u = i / sh.pinnate * L * 0.9; x.moveTo(u, 0); x.lineTo(u + L * 0.1, -W * 0.7); x.moveTo(u, 0); x.lineTo(u + L * 0.1, W * 0.7); }
      x.stroke();
      x.strokeStyle = 'rgba(255,240,210,0.2)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(sh.veins ? sh.veins[0][0] : L * 0.92, 0); x.stroke();
      x.restore(); x.restore();
    }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const _leaves = {};
const leaf = (kind) => { const f = kind === 'parasol'; return _leaves[f] || (_leaves[f] = f ? thornTexture() : leafAtlas()); };
// bark: a net of fissures, long wandering vertical cracks joined by slanting ones, leaving raised plates whose
// edges catch the light; fine grain over it all, paler weathered patches and a little lichen. Tiles both ways (no
// seam round the trunk or up it): every crack wanders on a curve that comes back to where it started, and every
// mark is drawn again one tile to either side.
function barkTexture() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const R = rng(13);
  x.fillStyle = '#9a8670'; x.fillRect(0, 0, W, H);
  const wrap = (f) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) f(ox, oy); };
  // weathered patches first, under the cracks
  for (let i = 0; i < 30; i++) { const cx = R() * W, cy = R() * H, rx = 10 + R() * 30, ry = 20 + R() * 60, k = R() < 0.5, col = k ? `rgba(165,150,130,${0.1 + R() * 0.15})` : `rgba(70,55,42,${0.1 + R() * 0.15})`;
    wrap((ox, oy) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, 7); x.fill(); }); }
  // furrows: broken, tapering cracks down wandering tracks, each with a shadow on one side and the lit lip of the
  // ridge on the other; the plates between them are the bark's surface
  const nF = 14, F = [];
  for (let i = 0; i < nF; i++) { const x0 = (i + R() * 0.7) / nF * W, a1 = 3 + R() * 7, a2 = 1.5 + R() * 3, p1 = R() * 6.28, p2 = R() * 6.28, k1 = 1 + Math.floor(R() * 2), k2 = 3 + Math.floor(R() * 3);
    F.push((y) => x0 + a1 * Math.sin(y / H * 6.283 * k1 + p1) + a2 * Math.sin(y / H * 6.283 * k2 + p2)); }
  const furrow = (f, y0, len, wm, a, dx = 0) => { // a tapered crack from y0 down len px along track f (dx: a sideways drift)
    const N = Math.max(4, Math.round(len / 6)), L = [], Rr = [];
    for (let k = 0; k <= N; k++) { const t = k / N, y = y0 + t * len, w = wm * Math.pow(Math.sin(Math.PI * t), 0.6) + 0.3, cx = f(y) + dx * t; L.push([cx - w, y]); Rr.push([cx + w, y]); }
    const poly = L.concat(Rr.reverse());
    wrap((ox, oy) => {
      x.fillStyle = `rgba(0,0,0,${a * 0.22})`; x.beginPath(); poly.forEach(([px, py], k) => (k ? x.lineTo(px + ox - wm * 1.2, py + oy) : x.moveTo(px + ox - wm * 1.2, py + oy))); x.fill();
      x.fillStyle = `rgba(214,198,174,${a * 0.3})`; x.beginPath(); poly.forEach(([px, py], k) => (k ? x.lineTo(px + ox + wm * 1.1, py + oy) : x.moveTo(px + ox + wm * 1.1, py + oy))); x.fill();
      x.fillStyle = `rgba(30,21,14,${a})`; x.beginPath(); poly.forEach(([px, py], k) => (k ? x.lineTo(px + ox, py + oy) : x.moveTo(px + ox, py + oy))); x.fill();
    });
  };
  for (const f of F) for (let y = R() * 40; y < H; ) { const len = 50 + R() * 150; furrow(f, y, len, 1.5 + R() * 3, 0.7 + R() * 0.3); y += len + 8 + R() * 36; }
  // short slanting cracks from one furrow toward the next, breaking the ridges into plates
  for (let i = 0; i < nF; i++) { const f = F[i], g = F[(i + 1) % nF], wrapX = i === nF - 1 ? W : 0;
    for (let n = 0; n < 4; n++) { const y = R() * H, dy = 14 + R() * 26; furrow(f, y, dy, 1.2 + R() * 1.6, 0.55 + R() * 0.3, (g(y + dy) + wrapX - f(y)) * (0.4 + R() * 0.5)); } }
  // short cross checks on the plates
  for (let i = 0; i < 60; i++) { const cx = R() * W, cy = R() * H, l = 4 + R() * 9, a = 0.25 + R() * 0.3; wrap((ox, oy) => { x.strokeStyle = `rgba(30,22,15,${a})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(cx + ox, cy + oy); x.lineTo(cx + ox + l, cy + oy + (R() - 0.5) * 3); x.stroke(); }); }
  // lichen
  for (let i = 0; i < 14; i++) { const cx = R() * W, cy = R() * H, r = 4 + R() * 12, col = `rgba(${150 + R() * 30},${158 + R() * 30},${112 + R() * 20},${0.18 + R() * 0.2})`;
    wrap((ox, oy) => { x.fillStyle = col; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(cx + ox + (R() - 0.5) * r * 1.6, cy + oy + (R() - 0.5) * r * 1.6, r * (0.3 + R() * 0.4), 0, 7); x.fill(); } }); }
  // grain (per pixel, so it tiles by itself)
  const im = x.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 26; d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.9)); }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let _bark = null;
export const bark = () => _bark || (_bark = barkTexture());
// a tapered tube along a path (parallel-transport frames, so it never twists), for trunks, roots and limbs. The
// bark keeps its proportions: it repeats round the limb in whole tiles about 0.9 m wide, and up it at twice that.
// 'lobe' gives the bottom of a trunk its buttresses.
function limbGeo(pts, radii, radial, lobe = 0, seed = 0) {
  const n = pts.length, pos = [], nrm = [], uv = [], idx = [];
  let T = pts[1].clone().sub(pts[0]).normalize();
  const N = Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const B = new THREE.Vector3().crossVectors(T, N).normalize(); N.crossVectors(B, T).normalize();
  const ax = new THREE.Vector3(), dir = new THREE.Vector3(); let along = 0;
  const rm = radii.reduce((a, r) => a + r, 0) / n, around = Math.max(1, Math.round(2 * Math.PI * rm / 0.9)), vk = 1 / (2 * (2 * Math.PI * rm / around));
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const T2 = (i < n - 1 ? pts[i + 1].clone().sub(pts[i - 1]) : pts[i].clone().sub(pts[i - 1])).normalize();
      ax.crossVectors(T, T2); const s = ax.length();
      if (s > 1e-6) { ax.divideScalar(s); const an = Math.asin(Math.min(1, s)); N.applyAxisAngle(ax, an); B.applyAxisAngle(ax, an); }
      T = T2;
    }
    if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
    const lb = lobe * Math.max(0, 1 - (pts[i].y + 0.3) / 1.6);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2; dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      const r = radii[i] * (1 + lb * (0.55 * Math.max(0, Math.cos(5 * a + seed)) ** 2 + 0.25 * Math.cos(3 * a + seed * 2.3)) + 0.05 * Math.sin(a * 3 + i * 1.7 + seed));
      pos.push(pts[i].x + dir.x * r, pts[i].y + dir.y * r, pts[i].z + dir.z * r); nrm.push(dir.x, dir.y, dir.z); uv.push((k / radial) * around, along * vk);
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
// Trees are grown, not assembled. 'broad' is an oak- or maple-like autumn tree: a buttressed trunk on surface
// roots that forks into a few big gnarled limbs, each reaching for a point on a domed crown and branching twice
// more, with twigs carrying the leaves out at the crown's edge. 'parasol' is an umbrella thorn: a short leaning
// trunk forking low into rising stems that each hold up a flat pad of foliage, the pads overlapping into one
// layered, flat-topped canopy.
// Every limb starts inside its parent with a swollen collar, tapers along its length, and wanders as it grows
// (a random bend that carries over from step to step, so the curves are gnarls rather than jitter).
function growTree(kind, R) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rand = (a, b) => a + (b - a) * R();
  const parasol = kind === 'parasol';
  const H = parasol ? 7 + R() * 2.5 : 7.5 + R() * 3;
  const limbs = [], clusters = []; // clusters: { p, owner } (owner: the main limb or pad the leaves belong to)
  const grow = (p0, d0, len, r0, r1, steps, { rise = 0, target = null, pull = 0, gnarl = 0.16, collar = 0, level = 1 } = {}) => {
    const pts = [p0.clone()], rad = [r0]; const p = p0.clone(), dir = d0.clone().normalize(), wob = V(0, 0, 0);
    if (collar) { p.addScaledVector(dir, collar); pts.push(p.clone()); rad[0] = r0 * 1.02; rad.push(r0 * 1.14); }
    for (let i = 1; i <= steps; i++) {
      wob.multiplyScalar(0.6).add(V(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).multiplyScalar(gnarl));
      dir.add(wob); dir.y += rise;
      if (target) dir.lerp(target.clone().sub(p).normalize(), pull);
      dir.normalize();
      p.addScaledVector(dir, len / steps); pts.push(p.clone());
      rad.push(r0 + (r1 - r0) * Math.pow(i / steps, 0.75));
    }
    const L = { pts, rad, level }; limbs.push(L); return L;
  };
  const at = (L, t) => { const f = t * (L.pts.length - 1), i = Math.min(Math.floor(f), L.pts.length - 2), u = f - i; return { p: L.pts[i].clone().lerp(L.pts[i + 1], u), r: L.rad[i] + (L.rad[i + 1] - L.rad[i]) * u, d: L.pts[i + 1].clone().sub(L.pts[i]).normalize() }; };
  const sideways = (d, az, pitch) => { // a direction 'pitch' radians off d, turned by 'az' around it
    const a = Math.abs(d.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0); const u = new THREE.Vector3().crossVectors(d, a).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    return d.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(u.multiplyScalar(Math.cos(az)).addScaledVector(w, Math.sin(az)), Math.sin(pitch)).normalize();
  };
  const r0 = H * (parasol ? 0.04 : 0.038);
  const lean = V((R() - 0.5) * (parasol ? 0.5 : 0.22), 1, (R() - 0.5) * (parasol ? 0.5 : 0.22));
  // surface roots, running out from the foot of the trunk and down into the soil
  const nR = parasol ? 4 : 5 + Math.floor(R() * 2);
  for (let k = 0; k < nR; k++) {
    const a = (k / nR) * Math.PI * 2 + R() * 0.6;
    const L = grow(V(0, 0.6, 0), V(Math.cos(a), -0.48, Math.sin(a)), rand(0.75, 1.25) * H / 9, r0 * 0.78, r0 * 0.12, 6, { rise: -0.1, gnarl: 0.1, level: 0 }); L.root = true;
    L.rad = L.rad.map((r, i) => r * (1 - 0.25 * Math.sin(i / 6 * Math.PI))); // a root flattens as it leaves the trunk, then dives
  }
  let trunk, crownC, crownR, crownV;
  if (!parasol) {
    crownC = V(lean.x * H * 0.4, H * rand(0.57, 0.62), lean.z * H * 0.4); crownR = H * rand(0.48, 0.56); crownV = H * rand(0.37, 0.42);
    trunk = grow(V(0, -0.4, 0), lean, H * 0.74, r0, r0 * 0.22, 11, { gnarl: 0.09, level: 0 });
    trunk.rad = trunk.rad.map((r, i) => r * (1 + 0.75 * Math.exp(-i * 1.15)));
    trunk.lobe = 0.6;
    const nP = 4 + Math.floor(R() * 3), prim = [];
    for (let k = 0; k < nP; k++) {
      const t = 0.32 + (k / nP) * 0.52 + R() * 0.05, s = at(trunk, Math.min(t, 0.96)), az = k * 2.4 + R() * 0.7;
      const el = rand(0.05, 0.75) + t * 0.35; // where on the crown this limb is heading
      const tgt = crownC.clone().add(V(Math.cos(el) * Math.cos(az) * crownR * 0.82, Math.sin(el) * crownV * 0.85, Math.cos(el) * Math.sin(az) * crownR * 0.82));
      const len = s.p.distanceTo(tgt) * rand(0.95, 1.08);
      const L = grow(s.p, sideways(V(0, 1, 0), az, rand(0.65, 1.05) - t * 0.25), len, s.r * 0.7, Math.max(0.03, s.r * 0.16), 8, { target: tgt, pull: 0.2, gnarl: 0.24, collar: s.r * 0.9, level: 1 });
      L.owner = k; prim.push(L);
      // secondary branches, reaching outward and up; twigs off those carry the leaves
      const nS = 4 + Math.floor(R() * 3);
      for (let j = 0; j < nS; j++) {
        const u = 0.3 + (j / nS) * 0.62 + R() * 0.05, b = at(L, Math.min(u, 0.97));
        const out = V(b.p.x - crownC.x, 0, b.p.z - crownC.z).normalize();
        const d = sideways(b.d, R() * 6.28, rand(0.6, 1.0)).addScaledVector(out, 0.5).add(V(0, 0.25, 0)).normalize();
        const S2 = grow(b.p, d, H * 0.21 * (1.15 - u * 0.45) * rand(0.8, 1.2), b.r * 0.66, 0.022, 4, { rise: 0.04, gnarl: 0.3, collar: b.r * 0.8, level: 2 });
        for (const v of [0.45, 0.8]) clusters.push({ p: at(S2, v).p, owner: k });
        const nT = 3 + Math.floor(R() * 2);
        for (let m = 0; m < nT; m++) {
          const w = 0.45 + (m / nT) * 0.5 + R() * 0.05, c = at(S2, Math.min(w, 0.98));
          const T3 = grow(c.p, sideways(c.d, R() * 6.28, rand(0.5, 0.95)).add(V(0, 0.15, 0)), rand(0.5, 1.0), Math.max(0.012, c.r * 0.7), 0.008, 2, { gnarl: 0.35, level: 3 });
          clusters.push({ p: T3.pts[T3.pts.length - 1].clone(), owner: k });
        }
      }
      clusters.push({ p: L.pts[L.pts.length - 1].clone(), owner: k }, { p: at(L, 0.7).p, owner: k }, { p: at(L, 0.5).p, owner: k });
    }
    clusters.push({ p: trunk.pts[trunk.pts.length - 1].clone().add(V(0, 0.5, 0)), owner: 0 });
    // keep the crown's outline: leaves far outside the dome come in, a few lost deep inside are dropped
    const cs = Math.floor(R() * 1000), lim = (e) => { const n = e.clone().normalize(); return 0.9 + 0.42 * (jsn3(n.x * 1.7, n.y * 1.7, n.z * 1.7, cs) - 0.5) * 2 * 0.5 + 0.12 * (jsn3(n.x * 4, n.y * 4, n.z * 4, cs + 5) - 0.5); };
    for (const c of clusters) { const e = V((c.p.x - crownC.x) / crownR, (c.p.y - crownC.y) / crownV, (c.p.z - crownC.z) / crownR), r = e.length(), l = r > 1e-6 ? lim(e) : 1; if (r > l) c.p.sub(crownC).multiplyScalar(l / r).add(crownC); }
    for (let i = clusters.length - 1; i >= 0; i--) { const c = clusters[i].p, r = Math.hypot((c.x - crownC.x) / crownR, (c.y - crownC.y) / crownV, (c.z - crownC.z) / crownR); if (r < 0.4 && R() < 0.6) clusters.splice(i, 1); }
  } else {
    // pads first, then stems grown up to hold them
    const top = H, Rc = H * rand(0.62, 0.78);
    trunk = grow(V(0, -0.35, 0), lean, H * rand(0.26, 0.36), r0, r0 * 0.8, 5, { gnarl: 0.14, level: 0 });
    trunk.rad = trunk.rad.map((r, i) => r * (1 + 0.45 * Math.exp(-i * 1.5)));
    trunk.lobe = 0.35;
    const base = trunk.pts[trunk.pts.length - 1], tb = at(trunk, 1);
    const offs = V(base.x * 0.6, 0, base.z * 0.6);
    const pads = [{ c: V(offs.x + rand(-0.5, 0.5), top + rand(-0.15, 0.15), offs.z + rand(-0.5, 0.5)), r: Rc * rand(0.4, 0.5) }];
    const nPad = 5 + Math.floor(R() * 3), a0 = R() * 6.28;
    for (let k = 0; k < nPad; k++) {
      const a = a0 + (k / nPad) * Math.PI * 2 + (R() - 0.5) * 0.5, d = Rc * rand(0.48, 0.72);
      pads.push({ c: V(offs.x + Math.cos(a) * d, top - d * 0.1 + rand(-0.45, 0.25), offs.z + Math.sin(a) * d), r: Rc * rand(0.3, 0.42) });
    }
    crownC = pads.reduce((s, p) => s.add(p.c), V(0, 0, 0)).divideScalar(pads.length); crownR = Rc + 0.6; crownV = 1.4;
    // two or three stems fork from the trunk, each splitting again toward its pads
    const nF = 2 + Math.floor(R() * 2), forks = [];
    for (let f = 0; f < nF; f++) forks.push([]);
    pads.forEach((p, i) => { const a = Math.atan2(p.c.z - base.z, p.c.x - base.x); forks[i === 0 ? 0 : Math.floor(((a - a0 + 12.566) % 6.283) / 6.283 * nF) % nF].push(i); });
    forks.forEach((list, f) => {
      if (!list.length) return;
      const m = list.reduce((s, i) => s.add(pads[i].c), V(0, 0, 0)).divideScalar(list.length);
      const mid = base.clone().lerp(m, rand(0.45, 0.6)); mid.y = base.y + (top - base.y) * rand(0.45, 0.6);
      const S = grow(base, mid.clone().sub(base).normalize(), base.distanceTo(mid), tb.r * 0.82, tb.r * 0.55, 5, { target: mid, pull: 0.25, gnarl: 0.2, collar: tb.r * 0.5, level: 1 });
      const e = S.pts[S.pts.length - 1], er = S.rad[S.rad.length - 1];
      for (const i of list) {
        const P = pads[i], tgt = P.c.clone().add(V(0, -0.55, 0));
        const L = grow(e, tgt.clone().sub(e).normalize().add(V(0, 0.5, 0)).normalize(), e.distanceTo(tgt) * 1.05, er * 0.75, 0.07, 6, { target: tgt, pull: 0.28, gnarl: 0.22, collar: er * 0.5, level: 1 });
        L.owner = i;
        // fine branches fanning out flat under the pad
        const nB = 6 + Math.floor(R() * 3);
        for (let b = 0; b < nB; b++) {
          const a = (b / nB) * Math.PI * 2 + R() * 0.5, c = at(L, rand(0.8, 1));
          const B2 = grow(c.p, V(Math.cos(a), 0.12, Math.sin(a)), P.r * rand(0.7, 1.0), 0.05, 0.012, 3, { rise: 0.02, gnarl: 0.25, level: 2 });
          grow(at(B2, 0.6).p, V(Math.cos(a + 0.8), 0.25, Math.sin(a + 0.8)), P.r * 0.4, 0.02, 0.008, 2, { gnarl: 0.3, level: 3 });
        }
        // the pad: a flat, slightly domed disc of leaf clusters (sunflower spacing), and a sparser layer under it
        const nC = Math.round(9 + P.r * P.r * 4.5);
        for (let c = 0; c < nC; c++) {
          const rr = P.r * Math.sqrt((c + 0.5) / nC), a = c * 2.39996 + i;
          clusters.push({ p: P.c.clone().add(V(Math.cos(a) * rr, 0.22 * (1 - (rr / P.r) ** 2) + rand(-0.12, 0.12), Math.sin(a) * rr)), owner: i });
          if (c % 3 === 0) clusters.push({ p: P.c.clone().add(V(Math.cos(a + 1) * rr * 0.8, -0.4 + rand(-0.1, 0.1), Math.sin(a + 1) * rr * 0.8)), owner: i });
        }
      }
    });
    trunk.pads = pads;
  }
  // the crown's centre and size, for shading
  const centre = clusters.reduce((a, c) => a.add(c.p), V(0, 0, 0)).divideScalar(clusters.length);
  let spread = 0; for (const c of clusters) spread = Math.max(spread, Math.hypot(c.p.x - centre.x, c.p.z - centre.z));
  return { H, limbs, clusters, centre, spread, parasol, trunk, crownC, crownR, crownV };
}
// ---- impostors: each tree variant photographed from 8 sides at 4 heights into an atlas, at startup ----
// Colour (with the leaves' shading baked in) and the crown's normals, so the billboards are lit like the trees.
const IMP = { NA: 8, NE: 4, T: 128, EL: [0.06, 0.46, 0.9, 1.38] };
let _baker = null;
function bakeImpostor(parts) {
  const { NA, NE, T, EL } = IMP, W = NA * T, H = NE * T;
  // bounds of the whole tree
  const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(), v = new THREE.Vector3();
  for (const p of parts) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); lo.min(v); hi.max(v); } }
  const centre = lo.clone().add(hi).multiplyScalar(0.5); let radius = 0;
  for (const p of parts) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i++) radius = Math.max(radius, v.fromBufferAttribute(a, i).distanceTo(centre)); }
  radius *= 1.01;
  try {
    if (!_baker) { _baker = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' }); _baker.setPixelRatio(1); _baker.setSize(4, 4, false); }
    const r = _baker, scene = new THREE.Scene();
    const mats = parts.map((p) => new THREE.ShaderMaterial({
      uniforms: { map: { value: p.map || null }, useMap: { value: p.map ? 1 : 0 }, cut: { value: p.kind === 'leaf' ? 1 : 0 }, tint: { value: new THREE.Color(p.color ?? 0xffffff).multiplyScalar(p.kind === 'wood' ? 1 : 1.55) }, mode: { value: 0 }, flag: { value: p.kind === 'wood' ? 0 : 1 } },
      vertexColors: true, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vC; void main(){ vUv = uv; vN = normal; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float useMap, cut, mode, flag; uniform vec3 tint; varying vec2 vUv; varying vec3 vN; varying vec3 vC;
        void main(){ vec4 t = useMap > 0.5 ? texture2D(map, vUv) : vec4(1.0); if (cut > 0.5 && t.a < 0.5) discard;
          if (mode < 0.5) gl_FragColor = vec4(pow(clamp(t.rgb * tint * vC, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
          else gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, flag); }`,
    }));
    parts.forEach((p, i) => scene.add(new THREE.Mesh(p.geo, mats[i])));
    const cam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0.01, radius * 4);
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
    const out = [];
    for (const mode of [0, 1]) {
      mats.forEach((m) => { m.uniforms.mode.value = mode; });
      r.setClearColor(mode ? new THREE.Color(0.5, 1, 0.5) : new THREE.Color(0.45, 0.36, 0.26), mode ? 1 : 0); // the normals' alpha is the leaf mask: leafy unless wood
      for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) {
        const az = (i / NA) * Math.PI * 2, el = EL[j];
        cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(radius * 2).add(centre);
        cam.up.set(0, 1, 0); cam.lookAt(centre); cam.updateMatrixWorld();
        rt.viewport.set(i * T, j * T, T, T); rt.scissor.set(i * T, j * T, T, T); rt.scissorTest = true;
        r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
      }
      const buf = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      const tex = new THREE.DataTexture(buf, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; if (!mode) tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      out.push(tex);
    }
    r.setRenderTarget(null); rt.dispose(); mats.forEach((m) => m.dispose());
    return { albedo: out[0], normal: out[1], centre, radius };
  } catch (e) { console.warn('impostor bake failed', e); return null; }
}
function dropBaker() { if (_baker) { _baker.dispose(); _baker.forceContextLoss(); _baker = null; } }
let _quad = null;
const impostorQuad = () => _quad || (_quad = (() => { const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); return g; })());
// The billboard: a quad through the crown's centre turned to face the eye, showing the two nearest of the baked
// views (dithered between them by angle), lit with the baked normals, the leaves tinted per tree.
export function impostorMaterial(imp) {
  const m = new THREE.MeshStandardMaterial({ map: imp.albedo, alphaTest: 0.5, vertexColors: true, roughness: 0.85 });
  const { NA, NE, EL } = IMP, e1 = ((EL[0] + EL[1]) / 2).toFixed(3), e2 = ((EL[1] + EL[2]) / 2).toFixed(3), e3 = ((EL[2] + EL[3]) / 2).toFixed(3);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uImpN = { value: imp.normal }; sh.uniforms.uImpC = { value: imp.centre }; sh.uniforms.uImpR = { value: imp.radius };
    sh.vertexShader = 'uniform vec3 uImpC; uniform float uImpR; varying vec2 vUvA; varying vec2 vUvB; varying float vImpW; varying vec3 vB0; varying vec3 vB1; varying vec3 vB2;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      mat3 iM3 = mat3(instanceMatrix);
      vec3 wc = (modelMatrix * instanceMatrix * vec4(uImpC, 1.0)).xyz;
      vec3 iV = normalize(transpose(iM3) * (cameraPosition - wc));
      float iAz = atan(iV.x, iV.z), iEl = asin(clamp(iV.y, -1.0, 1.0));
      vec3 iX = vec3(cos(iAz), 0.0, -sin(iAz)), iY = cross(iV, iX);
      vec3 transformed = uImpC + (iX * position.x + iY * position.y) * 2.0 * uImpR;
      float fa = iAz / 6.2831853 * ${NA}.0; fa = fa < 0.0 ? fa + ${NA}.0 : fa;
      float a0 = floor(fa); vImpW = fa - a0; float a1 = mod(a0 + 1.0, ${NA}.0); a0 = mod(a0, ${NA}.0);
      float er = iEl < ${e1} ? 0.0 : iEl < ${e2} ? 1.0 : iEl < ${e3} ? 2.0 : 3.0;
      vUvA = (vec2(a0, er) + uv) / vec2(${NA}.0, ${NE}.0); vUvB = (vec2(a1, er) + uv) / vec2(${NA}.0, ${NE}.0);
      mat3 vm = mat3(modelViewMatrix) * iM3; vB0 = normalize(vm[0]); vB1 = normalize(vm[1]); vB2 = normalize(vm[2]);`);
    sh.fragmentShader = 'uniform sampler2D uImpN; varying vec2 vUvA; varying vec2 vUvB; varying float vImpW; varying vec3 vB0; varying vec3 vB1; varying vec3 vB2;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        float idz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.00583715, 0.06711056)) + 0.31));
        vec2 iuv = idz < vImpW ? vUvB : vUvA; vec2 gx = dFdx(vUvA), gy = dFdy(vUvA);
        vec4 sampledDiffuseColor = textureGrad(map, iuv, gx, gy);
        { vec2 tx = vUvA * vec2(${NA * IMP.T}.0, ${NE * IMP.T}.0); vec2 dx = dFdx(tx), dy = dFdy(tx);
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); sampledDiffuseColor.a *= 1.0 + lod * 0.5; }
        diffuseColor *= sampledDiffuseColor;
        vec4 impN = textureGrad(uImpN, iuv, gx, gy);`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, impN.a);')
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 ion = impN.xyz * 2.0 - 1.0; vec3 normal = normalize(vB0 * ion.x + vB1 * ion.y + vB2 * ion.z); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * back * 0.6 * impN.a; }
      #endif`);
  };
  m.customProgramCacheKey = () => 'impostor';
  return m;
}
export function treeModels(kind, nVar = 3) {
  const out = [];
  for (let v = 0; v < nVar; v++) {
    const R = rng(31 + v * 977 + (kind === 'parasol' ? 5000 : 0));
    const T = growTree(kind, R), { parasol, crownC, crownR, crownV } = T;
    const LS = parasol ? 1.75 : 1.85; // the size of a leaf card
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // wood: bark darker toward the ground and on thin twigs, in the vertex colour
    const thin = (a, k) => a.filter((_, i) => i % k === 0 || i === a.length - 1); // fewer rings along a limb, for distance
    const woodOf = (maxLevel, radial, k = 1) => finish(T.limbs.filter((L) => L.level <= maxLevel && (!L.root || maxLevel >= 2)).map((L, li) => {
      const rad = L.level === 0 ? (L.root ? Math.max(4, radial - 4) : radial) : L.level === 1 ? Math.max(4, radial - 3) : L.level === 2 ? Math.max(3, Math.round(radial * 0.4)) : 3;
      const g = limbGeo(thin(L.pts, L.level >= 3 ? 1 : k), thin(L.rad, L.level >= 3 ? 1 : k), rad, L.lobe || 0, li * 1.3 + v); const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), kk = 0.64 + 0.36 * Math.min(1, Math.max(0, y + 0.3) / (T.H * 0.45)), moss = Math.max(0, 1 - Math.max(0, y) / 0.9) * 0.6; const tw = L.level >= 2 ? 1.1 : 1; col.set([kk * tw * (1 - moss * 0.18), kk * 0.97 * tw * (1 - moss * 0.04), kk * 0.93 * tw * (1 - moss * 0.22)], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }));
    const ell = (p) => V((p.x - crownC.x) / crownR, (p.y - crownC.y) / crownV, (p.z - crownC.z) / crownR);
    const pads = T.trunk.pads;
    // leaf cards. Broadleaf: most face out of the crown, some at any angle, some flat to the sky; smaller at the
    // edge, bigger inside. Umbrella thorn: nearly flat, layered. Normals come from the crown's shape (so it shades
    // as one soft mass) and the colour carries the shade inside the crown and a spread of autumn hues.
    const cardsOf = (per, sizeK) => {
      const geos = [], tmp = new THREE.Vector3();
      for (const c of T.clusters) {
        const e0 = ell(c.p), edge = Math.min(1, e0.length()), outward = e0.lengthSq() > 1e-6 ? e0.clone().normalize() : V(0, 1, 0);
        const P = parasol ? pads[c.owner] : null, radial = P ? V(c.p.x - P.c.x, 0, c.p.z - P.c.z) : null;
        const n = typeof per === 'function' ? per(edge) : per;
        for (let k = 0; k < n; k++) {
          let facing; const m = R();
          if (parasol) facing = V((R() - 0.5) * 0.9, 1, (R() - 0.5) * 0.9).addScaledVector(radial.clone().normalize(), 0.25).normalize();
          else if (m < 0.55) facing = outward.clone().add(V(R() - 0.5, R() - 0.25, R() - 0.5)).normalize();
          else if (m < 0.85) facing = V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();
          else facing = V((R() - 0.5) * 0.6, 1, (R() - 0.5) * 0.6).normalize();
          if (!parasol && facing.dot(outward) < -0.2) facing.negate();
          const s = LS * sizeK * (parasol ? 1 : 1.12 - 0.3 * edge) * (0.8 + R() * 0.4);
          const g = new THREE.PlaneGeometry(s, s); g.rotateZ(R() * Math.PI * 2); g.lookAt(facing);
          if (!parasol) { // this variant's quarter of the leaf atlas
            const qi = v === 0 ? LEAF_Q.maple : v === 1 ? LEAF_Q.oak : R() < 0.5 ? LEAF_Q.beech : LEAF_Q.birch, uv = g.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + (qi % 2) * 0.5, uv.getY(i) * 0.5 + (1 - Math.floor(qi / 2)) * 0.5);
          }
          g.translate(c.p.x + (R() - 0.5) * s * 0.45, c.p.y + (R() - 0.5) * s * (parasol ? 0.12 : 0.35), c.p.z + (R() - 0.5) * s * 0.45);
          const p = g.attributes.position, nr = g.attributes.normal, col = new Float32Array(p.count * 3);
          const h = R(), hue = parasol ? [1, 0.95 + R() * 0.12, 0.9 + R() * 0.15] : h < 0.18 ? [0.92, 1.12, 0.78] : h < 0.36 ? [1.06, 0.8, 0.82] : h < 0.5 ? [1.1, 1.06, 0.95] : [1, 1, 1];
          const sh = 0.86 + R() * 0.26;
          for (let i = 0; i < p.count; i++) {
            tmp.fromBufferAttribute(p, i); const e = ell(tmp), r = e.length(); let kk, sn;
            if (parasol) {
              const dy = tmp.y - P.c.y, rr = Math.hypot(tmp.x - P.c.x, tmp.z - P.c.z) / P.r;
              kk = THREE.MathUtils.clamp(0.66 + 0.75 * dy, 0.3, 1.05) * (0.85 + 0.2 * Math.min(1, rr));
              sn = V(0, 1, 0).multiplyScalar(0.75).addScaledVector(radial.lengthSq() > 1e-6 ? radial.clone().normalize() : V(0, 1, 0), 0.35 * Math.min(1, rr)).addScaledVector(facing, 0.15).normalize();
            } else {
              kk = THREE.MathUtils.clamp(0.3 + 0.62 * r + 0.25 * e.y, 0.25, 1.05); // darker inside and underneath
              sn = e.clone().normalize().multiplyScalar(0.72).addScaledVector(facing, 0.28).normalize();
            }
            nr.setXYZ(i, sn.x, sn.y, sn.z);
            const low = parasol ? 0 : THREE.MathUtils.clamp(-e.y - 0.1, 0, 1) * 0.5; // the shaded underside stays a little greener
            const k2 = kk * sh; col.set([k2 * hue[0] * (1 - low * 0.12), k2 * hue[1] * (1 + low * 0.1), k2 * hue[2] * (1 - low * 0.05)], i * 3);
          }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g);
        }
      }
      return finish(geos);
    };
    // a dark core inside each main limb's foliage (each pad's, for the umbrella thorn), so you never see sky
    // through the middle of a crown
    const owners = [...new Set(T.clusters.map((c) => c.owner))];
    const coreOf = (detail, scale, shadeK, pad = 0) => finish(owners.map((o, i) => {
      const cl = T.clusters.filter((c) => c.owner === o).map((c) => c.p);
      const m = cl.reduce((a, c) => a.add(c), new THREE.Vector3()).divideScalar(cl.length);
      let r = 0; for (const c of cl) r = Math.max(r, Math.hypot(c.x - m.x, c.z - m.z));
      const g = blob(Math.max(0.6, r * scale + pad), detail, 40 + i * 7 + v, 0.5); g.scale(1, parasol ? 0.3 : 0.85, 1); g.translate(m.x, m.y - (parasol ? 0.1 : 0), m.z);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), tmp = new THREE.Vector3();
      for (let j = 0; j < p.count; j++) { tmp.fromBufferAttribute(p, j); const e = ell(tmp); const k = THREE.MathUtils.clamp(shadeK * (0.45 + 0.5 * e.length() + 0.3 * e.y), 0.2, 1); col.set([k, k, k], j * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }));
    const wood = woodOf(3, 10), crown = parasol ? coreOf(1, 0.6, 0.3) : null, cards = cardsOf(parasol ? 3 : (e) => (e > 0.7 ? 4 : 3), 1);
    const imp = bakeImpostor([{ geo: wood, kind: 'wood', map: bark(), color: 0xb8a898 }, { geo: crown, kind: 'crown' }, { geo: cards, kind: 'leaf', map: leaf(kind) }].filter((p) => p.geo));
    out.push({
      H: T.H,
      // near: every twig (the broadleaf with no core: its leaves are dense enough, and a core shows through); mid: limbs and branches, one larger card per cluster (the crown's outline the same);
      // far: the baked billboard (or, if baking failed, the mid model's core and limbs)
      wood, crown, cards,
      farWood: woodOf(2, 6, 2), farCrown: coreOf(1, parasol ? 0.7 : 0.4, parasol ? 0.4 : 0.58), farCards: cardsOf(parasol ? 1 : (e) => (e > 0.6 ? 2 : 1), 1.3),
      imp, impGeo: impostorQuad(), impMat: imp ? impostorMaterial(imp) : null,
    });
  }
  dropBaker();
  return out;
}
// Leaves: alpha-tested cards whose edges stay sharp and whose coverage holds up in the distance (alpha is
// boosted as the texture shrinks, else far crowns thin out to nothing), lit through from behind (sunlight seen
// through a leaf glows), and fluttering on top of the branch sway.
export function leafMaterial(wind, k, kind = 'broad') {
  const m = new THREE.MeshStandardMaterial({ map: leaf(kind), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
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
        vec2 tx = vMapUv * ${kind === 'parasol' ? '512.0' : '1024.0'}; vec2 dx = dFdx(tx), dy = dFdy(tx);
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a *= 1.0 + lod * 0.3;
        diffuseColor.rgb *= 1.0 + min(lod, 4.0) * 0.1; // the lit leaves, not the twigs and gaps, are what reads from afar
      }
      #include <alphatest_fragment>`)
      // the crown-shaped normals, not flipped on the back of a card (a card seen from behind is still the outside of the crown)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { // light through the leaves when the sun is behind them
        // a leaf held to the light glows a deeper, more saturated colour than it shows lit from the front
        float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * (0.5 + 1.3 * diffuseColor.rgb) * back * vColor.r;
      }
      #endif`);
  };
  m.customProgramCacheKey = () => 'leaf' + k;
  return m;
}
// ---- rocks: fractured boulders ----
// Each is a rough ellipsoid cut by a dozen fracture planes (flat facets with real edges), often split in two along
// a crack or with a broken-off piece lying against it, its foot below the ground. The same planes cut a coarser
// base for the distant levels, so the outline holds as you come closer.
function polyClip(faces, n, d) { // keep the part of a closed polyhedron where p·n <= d, capping the cut
  const out = [], cut = [];
  for (const f of faces) {
    const res = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], da = a.dot(n) - d, db = b.dot(n) - d;
      if (da <= 0) res.push(a);
      if ((da <= 0) !== (db <= 0)) { const p = a.clone().lerp(b, da / (da - db)); res.push(p); cut.push(p); }
    }
    if (res.length >= 3) out.push(res);
  }
  const pts = []; for (const p of cut) if (!pts.some((q) => q.distanceToSquared(p) < 1e-10)) pts.push(p);
  if (pts.length >= 3) {
    const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
    const u = pts[0].clone().sub(c).normalize(), w = new THREE.Vector3().crossVectors(n, u);
    pts.sort((p, q) => Math.atan2(p.clone().sub(c).dot(w), p.clone().sub(c).dot(u)) - Math.atan2(q.clone().sub(c).dot(w), q.clone().sub(c).dot(u)));
    out.push(pts);
  }
  return out;
}
function rockPlan(R, flatten) {
  const rand = (a, b) => a + (b - a) * R();
  const body = () => {
    const s = [rand(0.8, 1.05), flatten * rand(1.05, 1.6), rand(0.6, 0.92)], cuts = [];
    const sup = (n) => Math.hypot(s[0] * n.x, s[1] * n.y, s[2] * n.z);
    const nc = 8 + Math.floor(R() * 6);
    for (let k = 0; k < nc; k++) { const a = R() * Math.PI * 2, n = new THREE.Vector3(Math.cos(a), rand(-0.25, 1.0), Math.sin(a)).normalize(); cuts.push([n, sup(n) * rand(0.66, 0.9)]); }
    const nt = new THREE.Vector3(rand(-0.45, 0.45), 1, rand(-0.45, 0.45)).normalize(); cuts.push([nt, sup(nt) * rand(0.72, 0.92)]);
    cuts.push([new THREE.Vector3(0, -1, 0), s[1] * 0.22]);
    return { s, cuts, seed: Math.floor(R() * 1000) };
  };
  const mode = R(), main = body(), plan = { main, mode: mode < 0.4 ? 'one' : mode < 0.72 ? 'split' : 'pair' };
  if (plan.mode === 'split') { const a = R() * Math.PI * 2; plan.split = [new THREE.Vector3(Math.cos(a), rand(-0.2, 0.3), Math.sin(a)).normalize(), rand(-0.2, 0.2), rand(0.04, 0.1)]; }
  if (plan.mode === 'pair' && !simple) { const a = R() * Math.PI * 2; plan.pair = { b: body(), k: rand(0.38, 0.6), off: [Math.cos(a) * rand(0.75, 1.0), -0.08, Math.sin(a) * rand(0.6, 0.85)], ry: R() * 6.28, tilt: rand(-0.35, 0.35) }; }
  return plan;
}
function rockGeo(plan, detail, simple = false) { // simple: one piece and fewer cuts, for the far band
  const ico = new THREE.IcosahedronGeometry(1, detail).attributes.position;
  const shape = (B) => {
    let F = [];
    for (let i = 0; i < ico.count; i += 3) {
      const f = [];
      for (let j = 0; j < 3; j++) {
        const x = ico.getX(i + j), y = ico.getY(i + j), z = ico.getZ(i + j), k = 1 + (jsn3(x * 1.8, y * 1.8, z * 1.8, B.seed) - 0.5) * 0.3;
        f.push(new THREE.Vector3(x * B.s[0] * k, y * B.s[1] * k, z * B.s[2] * k));
      }
      F.push(f);
    }
    for (const [n, d] of simple ? [...B.cuts.slice(0, 4), ...B.cuts.slice(-2)] : B.cuts) F = polyClip(F, n, d);
    return F;
  };
  const pieces = [], main = shape(plan.main);
  if (plan.mode === 'split' && !simple) {
    const [n, d, gap] = plan.split;
    pieces.push(polyClip(main, n, d));
    const b = polyClip(main, n.clone().negate(), -d); for (const p of new Set(b.flat())) p.addScaledVector(n, gap).y -= gap * 0.6; // the cracked-off half has slumped away a little
    pieces.push(b);
  } else pieces.push(main);
  if (plan.mode === 'pair' && !simple) {
    const P = plan.pair, b = shape(P.b), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(P.tilt, P.ry, 0));
    for (const p of new Set(b.flat())) p.multiplyScalar(P.k).applyQuaternion(q).add(new THREE.Vector3(...P.off));
    pieces.push(b);
  }
  const pos = [], nrm = [], col = [];
  const R = rng(plan.main.seed + 7);
  for (const F of pieces) {
    const c = new THREE.Vector3(); let nv = 0; for (const f of F) for (const p of f) { c.add(p); nv++; } c.divideScalar(Math.max(1, nv));
    for (const f0 of F) {
      const nn = new THREE.Vector3(), fc = new THREE.Vector3();
      for (let i = 0; i < f0.length; i++) { const a = f0[i], b = f0[(i + 1) % f0.length]; nn.x += (a.y - b.y) * (a.z + b.z); nn.y += (a.z - b.z) * (a.x + b.x); nn.z += (a.x - b.x) * (a.y + b.y); fc.add(a); }
      if (nn.lengthSq() < 1e-12) continue;
      fc.divideScalar(f0.length); nn.normalize();
      const f = nn.dot(fc.clone().sub(c)) < 0 ? (nn.negate(), [...f0].reverse()) : f0;
      const shade = 0.88 + R() * 0.18;
      for (let i = 1; i < f.length - 1; i++) for (const p of [f[0], f[i], f[i + 1]]) {
        pos.push(p.x, p.y, p.z); nrm.push(nn.x, nn.y, nn.z);
        const k = shade * (0.62 + 0.38 * THREE.MathUtils.smoothstep(p.y, -0.25, 0.35)); col.push(k, k, k);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// rockModels(n, opts) -> [[near, mid, far]] geometries for n variants; with opts.look, out.material is the rock
// material for that look (see rockMaterial)
export function rockModels(n, { flatten = 0.6, seed = 1, look = null } = {}) {
  const out = [];
  for (let v = 0; v < n; v++) { const plan = rockPlan(rng(seed * 7919 + v * 131 + 17), flatten); out.push([rockGeo(plan, 2), rockGeo(plan, 1), rockGeo(plan, 0, true)]); }
  if (look) out.material = rockMaterial(look);
  return out;
}
// Rock surfaces, by world: grain and speckle mapped from three sides in the rock's own space (so they never
// stretch), bedding strata, and a cover of moss, dust or frost on whatever faces the sky; stained dark at the foot.
export function rockMaterial({ color, roughness = 0.9, metalness = 0, grain = 0.35, strata = 0, strataCol = [0.75, 0.66, 0.6], strataF = 2.4, cover = 0, coverCol = 0x6f6a32, coverLo = 0.55, coverHi = 0.85, speck = 0, speckCol = 0x222222, bump = 0.025 }) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true });
  m.shadowSide = THREE.BackSide; // closed solids: casting from the back faces keeps the flat facets free of shadow acne
  const U = { uGrain: { value: grain }, uStrata: { value: strata }, uStrataCol: { value: new THREE.Vector3(...strataCol) }, uStrataF: { value: strataF }, uCover: { value: cover }, uCoverCol: { value: new THREE.Color(coverCol) }, uCoverLo: { value: coverLo }, uCoverHi: { value: coverHi }, uSpeck: { value: speck }, uSpeckCol: { value: new THREE.Color(speckCol) }, uBump: { value: bump } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vRP; varying vec3 vRN; varying vec3 vRW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRP = position; vRN = normal;
      #ifdef USE_INSTANCING
      vRW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      #else
      vRW = normalize(mat3(modelMatrix) * normal);
      #endif`);
    sh.fragmentShader = `uniform float uGrain, uStrata, uStrataF, uCover, uCoverLo, uCoverHi, uSpeck, uBump; uniform vec3 uStrataCol, uCoverCol, uSpeckCol;
      varying vec3 vRP; varying vec3 vRN; varying vec3 vRW;\n${GLNOISE2}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rbw = abs(normalize(vRN)); rbw = rbw * rbw * rbw; rbw /= rbw.x + rbw.y + rbw.z;
        vec3 rp = vRP;
        float rfw = clamp(1.6 - length(fwidth(rp)) * 25.0, 0.0, 1.0); // fine detail fades out with distance (no shimmer)
        float rg = fb2(rp.yz * 2.5, 3) * rbw.x + fb2(rp.xz * 2.5 + 7.1, 3) * rbw.y + fb2(rp.xy * 2.5 + 3.7, 3) * rbw.z;
        float rf = vn2(rp.yz * 11.0) * rbw.x + vn2(rp.xz * 11.0 + 5.3) * rbw.y + vn2(rp.xy * 11.0 + 9.1) * rbw.z;
        rf = mix(0.5, rf, rfw);
        diffuseColor.rgb *= 1.0 + (rg - 0.5) * uGrain * 1.2 + (rf - 0.5) * uGrain * 0.8;
        float rs = rp.y * uStrataF + (rg - 0.5) * 0.9 + 0.25 * sin(rp.x * 1.3 + rp.z * 0.9);
        diffuseColor.rgb *= mix(vec3(1.0), uStrataCol, uStrata * smoothstep(0.35, 0.85, 0.5 + 0.5 * sin(rs * 6.2832)));
        diffuseColor.rgb *= 1.0 - uStrata * 0.5 * smoothstep(0.9, 0.98, fract(rs * 0.5 + 0.13)) * rfw;
        diffuseColor.rgb = mix(diffuseColor.rgb, uSpeckCol, smoothstep(1.0 - uSpeck, 1.0 - uSpeck * 0.5, rf) * 0.85);
        float rcn = fb2(rp.xz * 1.3 + 2.7, 2);
        float rc = smoothstep(uCoverLo, uCoverHi, normalize(vRW).y + (rcn - 0.5) * 0.35 + (rf - 0.5) * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, uCoverCol * (0.85 + 0.3 * rf), rc * uCover);
        diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(-0.2, 0.25, rp.y);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // a rough, grainy surface: the normal jittered by noise (isotropic, so no tangent frame is needed)
          vec3 q1 = rp * 7.0, q2 = rp * 19.0;
          vec3 jit = vec3(vn2(q1.yz) - 0.5, vn2(q1.xz + 3.1) - 0.5, vn2(q1.xy + 7.7) - 0.5) + 0.6 * vec3(vn2(q2.yz + 1.3) - 0.5, vn2(q2.xz + 4.2) - 0.5, vn2(q2.xy + 2.9) - 0.5);
          normal = normalize(normal + jit * uBump * 20.0 * rfw); }`);
  };
  m.customProgramCacheKey = () => 'rock';
  return m;
}
export function shardModels(n) { // clusters of ice crystals (faceted: kept unindexed so the faces stay sharp)
  const out = [];
  for (let v = 0; v < n; v++) {
    const R = rng(77 + v * 31);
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
