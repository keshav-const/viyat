// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The moons of the four worlds. Each is made once from its seed (no image files): a sphere pushed in and out by noise
// and by impact craters, then stretched (big moons only a little, small captured rocks into lumpy potatoes), with the
// colour painted per vertex. They circle their planet in its equator on the real clock (Date.now(), or ?date=), so
// every visitor sees a moon at the same place in its orbit and so with the same phase; the star lights them, so the
// phases are simply what the light does. The orbit is measured from the line to the star, so the period is the
// synodic month: phase = time.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyNow } from './sky.js';

// r: radius (world units); d: orbit radius in planet radii (Rmax); P: synodic period (s); inc: orbit tilt to the equator;
// ax: stretch along x, y, z (z points at the planet: locked moons keep their long axis on it); lump: how far from round;
// craters: how many; alb: brightness; tint; maria: dark lava plains; ice: an icy body with cracks; ph: start of the orbit
export const MOONS = {
  technova: [
    { name: 'Rivet', note: 'a captured rock, faster than the day: it rises in the west', r: 38, d: 4.4, P: 460, inc: 0.05, ax: [0.82, 0.74, 1.3], lump: 0.32, craters: 46, alb: 0.13, tint: [0.92, 0.86, 0.8], seed: 3.1, ph: 0.3, big: [0.55, 0.2] },
    { name: 'Spindle', note: 'a small dark rock, far out', r: 22, d: 7.2, P: 4800, inc: 0.09, ax: [0.75, 0.68, 1.4], lump: 0.36, craters: 30, alb: 0.1, tint: [0.82, 0.8, 0.78], seed: 9.4, ph: 2.1 },
  ],
  ekatva: [
    { name: 'Chandrika', note: 'a large pale moon with dark lava plains', r: 210, d: 8.0, P: 7200, inc: 0.09, ax: [1.0, 0.985, 1.012], lump: 0.025, craters: 110, alb: 0.26, tint: [1.0, 0.97, 0.92], maria: 0.6, seed: 5.7, ph: 1.0 },
  ],
  arena: [
    { name: 'Laurel', note: 'a grey cratered moon, nearly round', r: 120, d: 6.5, P: 6000, inc: 0.07, ax: [1.0, 0.97, 1.03], lump: 0.05, craters: 90, alb: 0.21, tint: [0.98, 0.94, 0.88], maria: 0.35, seed: 8.2, ph: 4.0 },
    { name: 'Puck', note: 'small and quick: round the world in fifteen minutes', r: 26, d: 4.3, P: 900, inc: 0.12, ax: [0.84, 0.72, 1.25], lump: 0.3, craters: 34, alb: 0.14, tint: [0.9, 0.82, 0.74], seed: 12.6, ph: 5.2, big: [0.5, -0.4] },
  ],
  cosmos: [
    { name: 'Parallax', note: 'grey and battered, just beyond the ring', r: 45, d: 4.6, P: 2400, inc: 0.06, ax: [0.95, 0.88, 1.12], lump: 0.12, craters: 70, alb: 0.18, tint: [0.92, 0.92, 0.94], seed: 15.3, ph: 0.8 },
    { name: 'Rime', note: 'a tiny ball of ice, bright and cracked', r: 18, d: 6.2, P: 3900, inc: 0.15, ax: [1.0, 0.94, 1.06], lump: 0.06, craters: 12, alb: 0.55, tint: [0.88, 0.95, 1.0], ice: 1, seed: 18.8, ph: 3.3 },
    { name: 'Umbra', note: 'a large dark moon, slow and far', r: 95, d: 9.0, P: 9000, inc: 0.04, ax: [1.0, 0.975, 1.02], lump: 0.04, craters: 95, alb: 0.09, tint: [0.95, 0.88, 0.8], maria: 0.2, seed: 21.4, ph: 5.9 },
  ],
};

// ---------- noise (3-D value noise, seeded) ----------
function h3(i, j, k, s) { let h = (i * 374761393 + j * 668265263 + k * 1440670441 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 0xffffff) / 0xffffff; }
function vn3(x, y, z, s) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let fx = x - i, fy = y - j, fz = z - k;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(i, j, k, s), h3(i + 1, j, k, s), fx), l(h3(i, j + 1, k, s), h3(i + 1, j + 1, k, s), fx), fy),
    l(l(h3(i, j, k + 1, s), h3(i + 1, j, k + 1, s), fx), l(h3(i, j + 1, k + 1, s), h3(i + 1, j + 1, k + 1, s), fx), fy), fz);
}
function fbm3(x, y, z, o, s) { let a = 0.5, t = 0, n = 0, f = 1; for (let q = 0; q < o; q++) { t += a * vn3(x * f, y * f, z * f, s + q * 17); n += a; a *= 0.5; f *= 2.07; } return t / n; }
const rng = (seed) => { let s = Math.floor(seed * 9973) % 2147483646 + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

// ---------- the shape and the paint ----------
export function moonGeometry(m) {
  const big = m.r >= 90, S = Math.round(m.seed * 1000), R = rng(m.seed);
  let g = new THREE.IcosahedronGeometry(1, big ? 42 : 26); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  // craters: centres on the sphere, sizes by a power law (many small, few large), some fresh with bright ejecta
  const cr = [];
  for (let i = 0; i < m.craters; i++) { const c = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize(); const r = 0.035 + 0.3 * R() ** 3.2; cr.push({ c, r, cos: Math.cos(Math.min(Math.PI, r * 2.6)), fresh: R() < 0.12 }); }
  if (m.big) { const [lo, la] = m.big; cr.push({ c: new THREE.Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)), r: 0.55, cos: Math.cos(0.55 * 2.6), fresh: false }); } // one huge old impact
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const x = v.x, y = v.y, z = v.z;
    // the body: broad lumps (strong on small moons), a little relief, and basins where the maria pooled
    let h = m.lump * (fbm3(x * 1.1 + 3, y * 1.1, z * 1.1, 4, S) - 0.5) * 1.6 + 0.025 * (fbm3(x * 5, y * 5, z * 5, 4, S + 7) - 0.5);
    const mar = m.maria ? THREE.MathUtils.smoothstep(fbm3(x * 1.4, y * 1.4, z * 1.4, 4, S + 50), 0.56 - m.maria * 0.12, 0.62 - m.maria * 0.12) : 0;
    h -= mar * 0.008;
    let ej = 0, floor = 0;
    for (const c of cr) {
      const dt = x * c.c.x + y * c.c.y + z * c.c.z; if (dt < c.cos) continue; // far from this crater: skip the acos
      const dd = Math.acos(Math.min(1, dt)) / c.r;
      const dep = c.r * (c.r > 0.25 ? 0.12 : 0.2) * (big ? 0.55 : 1) * (1 - mar * 0.5); // big basins are shallow for their size
      h += dd < 1 ? (dd * dd - 1) * dep + dep * 0.25 : dep * 0.25 * Math.exp(-((dd - 1) ** 2) * 7);
      if (dd < 0.8) floor = Math.max(floor, 1 - dd / 0.8);
      if (c.fresh && dd < 2.6) ej = Math.max(ej, (1 - dd / 2.6) * (0.5 + 0.5 * vn3(x * 40, y * 40, z * 40, S + 3)));
    }
    v.multiplyScalar(1 + h);
    p.setXYZ(i, v.x * m.ax[0], v.y * m.ax[1], v.z * m.ax[2]);
    // the paint: grey regolith with blotches, darker maria, a slightly darker floor in craters, bright young rays
    let a = m.alb * (0.8 + 0.3 * fbm3(x * 3, y * 3, z * 3, 4, S + 21) + 0.14 * vn3(x * 22, y * 22, z * 22, S + 33)) * (1 - 0.55 * mar) * (1 - 0.08 * floor) * (1 + 0.9 * ej);
    let t = m.tint;
    if (m.ice) { // ice: cracks of darker blue, a frost that is brighter where flat
      const crack = 1 - THREE.MathUtils.smoothstep(Math.abs(fbm3(x * 4, y * 4, z * 4, 4, S + 90) - 0.5), 0, 0.025);
      a *= 1 - 0.45 * crack; t = [t[0] - 0.25 * crack, t[1] - 0.12 * crack, t[2]];
    }
    col[i * 3] = a * t[0]; col[i * 3 + 1] = a * t[1]; col[i * 3 + 2] = a * t[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// the light on regolith: between Lambert and Lommel-Seeliger (dust scatters back, so a full moon is evenly bright to the edge)
const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vC; varying vec3 vN; varying vec3 vW;
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vC = color;
  gl_Position = projectionMatrix*viewMatrix*w;
  #include <logdepthbuf_vertex>
}`;
const FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; uniform float uShade; varying vec3 vC; varying vec3 vN; varying vec3 vW;
void main(){
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW);
  float mu0 = max(dot(N,L),0.0), mu = max(dot(N,V),0.0);
  float lit = mix(mu0, 2.0*mu0/(mu0+mu+0.08), 0.55);
  vec3 col = vC*lit*1.1*uShade + vC*0.004;
  gl_FragColor = vec4(col,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// every moon of every world, as meshes in the space scene; update() moves them on the real clock
export function createMoons(scene, bodies, sun, spinAxis, sync = false) {
  const list = [];
  for (const b of bodies) for (const spec of MOONS[b.key] || []) {
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, uniforms: { uSun: { value: sun }, uShade: { value: 1 } } });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.scale.setScalar(spec.r); mesh.visible = false; scene.add(mesh);
    list.push({ ...spec, body: b, mesh, pos: mesh.position, dist: spec.d * b.Rmax, key: `${b.key}-${spec.name.toLowerCase()}` });
  }
  // the shapes take a moment each: made one per task while the worlds are prepared, so the page keeps drawing
  const queue = list.slice(), build = () => { const m = queue.shift(); if (!m) return; m.mesh.geometry = moonGeometry(m); m.mesh.visible = true; if (queue.length) setTimeout(build, 0); };
  if (sync) while (queue.length) build(); else setTimeout(build, 0);
  const _ax = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Vector3();
  function update(now = skyNow()) {
    const t = now / 1000;
    for (const m of list) {
      const b = m.body; spinAxis(b, b.pos, _ax);
      _u.copy(sun).sub(b.pos).addScaledVector(_ax, -_ax.dot(_s.copy(sun).sub(b.pos))).normalize(); // toward the star, in the equator
      _v.crossVectors(_ax, _u);
      const th = m.ph + 2 * Math.PI * ((t / m.P) % 1); m.phase = ((th / (2 * Math.PI)) % 1 + 1) % 1; // 0 new, 0.5 full (seen from the planet)
      _r.copy(_u).multiplyScalar(Math.cos(th)).addScaledVector(_v, Math.sin(th));
      _w.copy(_u).multiplyScalar(Math.cos(m.seed)).addScaledVector(_v, Math.sin(m.seed)); _r.applyAxisAngle(_w, m.inc); // the orbit's small tilt, about a line of nodes
      m.pos.copy(b.pos).addScaledVector(_r, m.dist);
      m.mesh.lookAt(b.pos); // locked: one face (and the long axis) to the planet
      // in the planet's shadow (an eclipse of the moon): the shadow as a cylinder behind the planet, with a soft edge
      _s.copy(b.pos).sub(sun).normalize(); const along = _r.dot(_s) * m.dist, perp = Math.sqrt(Math.max(0, m.dist * m.dist - along * along));
      m.mesh.material.uniforms.uShade.value = along > 0 ? THREE.MathUtils.smoothstep(perp, b.R * 0.85, b.R * 1.08) : 1;
    }
  }
  update();
  return { list, update, of: (key) => list.filter((m) => m.body.key === key) };
}
