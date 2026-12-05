// Weather: every world with air drifts from one kind of weather to the next over the minutes: clear skies,
// scattered cloud, a grey overcast, rain moving in, mist lying in the valleys at dawn, dust storms on the plain.
// Each kind is a handful of numbers (how much of the sky is cloud, how grey it is, how thick the air, ...);
// moving from one kind to the next blends them slowly, so a change of weather comes over you as it would
// outside. surface.js reads the blended numbers every frame. Throwaway sketch code.
import * as THREE from 'three';

// cover: share of the sky under cloud · overcast: how grey and dim (the sun hidden) · fog: thickness of the air
// (× the world's own) · low: height of the air (× the world's; small = mist lying on the ground) · rain, dust: 0..1
// · wind: × the world's wind · mist: how pale the air turns
export const KINDS = {
  clear: { name: 'Clear', cover: 0.12, overcast: 0, fog: 0.85, low: 1, rain: 0, dust: 0, wind: 0.8, mist: 0 },
  fair: { name: 'Fair, scattered cloud', cover: 0.45, overcast: 0, fog: 1, low: 1, rain: 0, dust: 0, wind: 1, mist: 0 },
  cloudy: { name: 'Cloudy', cover: 0.78, overcast: 0.3, fog: 1.3, low: 1, rain: 0, dust: 0, wind: 1.2, mist: 0.1 },
  overcast: { name: 'Overcast', cover: 1, overcast: 0.7, fog: 1.8, low: 1, rain: 0, dust: 0, wind: 1.1, mist: 0.25 },
  rain: { name: 'Rain', cover: 1, overcast: 0.88, fog: 4.5, low: 1, rain: 1, dust: 0, wind: 1.6, mist: 0.35 },
  mist: { name: 'Misty', cover: 0.5, overcast: 0.35, fog: 30, low: 0.09, rain: 0, dust: 0, wind: 0.25, mist: 1 },
  hazy: { name: 'Hazy', cover: 0, overcast: 0.12, fog: 2.6, low: 0.6, rain: 0, dust: 0.35, wind: 1.2, mist: 0 },
  dust: { name: 'Dust storm', cover: 0, overcast: 0.5, fog: 24, low: 0.35, rain: 0, dust: 1, wind: 2.8, mist: 0 },
};
const FIELDS = Object.keys(KINDS.clear).filter((k) => k !== 'name');

// how likely each kind is on each world, and what each can turn into (rain comes out of cloud, not a clear sky)
const PLAN = {
  ekatva: { w: { clear: 2, fair: 3, cloudy: 2, overcast: 1, mist: 1.2, rain: 1.5 },
    next: { clear: ['fair', 'mist'], fair: ['clear', 'cloudy', 'mist'], cloudy: ['fair', 'overcast', 'rain'], overcast: ['cloudy', 'rain', 'mist'], rain: ['overcast', 'cloudy'], mist: ['clear', 'fair'] } },
  arena: { w: { clear: 3, fair: 3, cloudy: 2, overcast: 1, rain: 1 },
    next: { clear: ['fair'], fair: ['clear', 'cloudy'], cloudy: ['fair', 'overcast', 'rain'], overcast: ['cloudy', 'rain'], rain: ['overcast', 'cloudy'] } },
  technova: { w: { clear: 4, hazy: 2, dust: 1.5 },
    next: { clear: ['hazy'], hazy: ['clear', 'dust'], dust: ['hazy'] } },
};
export const hasWeather = (key) => !!PLAN[key];
export const canRain = (key) => !!(PLAN[key] && PLAN[key].w.rain);

const pickW = (w) => { const ks = Object.keys(w); let r = Math.random() * ks.reduce((a, k) => a + w[k], 0); for (const k of ks) { r -= w[k]; if (r <= 0) return k; } return ks[0]; };

// force: start in this kind (a test, or a choice); dawn: the sun is low and rising (mist is likelier)
export function createWeather(key, { force, dawn = false } = {}) {
  const plan = PLAN[key];
  const v = { ...KINDS.clear }; // the blended state, read by the surface
  if (!plan) return { v, name: 'No weather: almost no air', kind: 'clear', update() {}, next() {}, set() {} };
  const w0 = { ...plan.w }; if (dawn && w0.mist) w0.mist *= 3;
  let kind = force && plan.w[force] !== undefined ? force : pickW(w0);
  let from = { ...KINDS[kind] }, to = KINDS[kind], k = 1, span = 1, hold = THREE.MathUtils.randFloat(150, 330);
  Object.assign(v, to);
  function go(next, secs) { from = { ...v }; to = KINDS[next]; kind = next; k = 0; span = secs; hold = THREE.MathUtils.randFloat(150, 330); }
  return {
    v,
    get kind() { return kind; },
    // while it changes, say where it is heading
    get name() { return k < 1 ? `${to.name} coming in` : to.name; },
    update(dt) {
      if (k < 1) {
        k = Math.min(1, k + dt / span); const e = k * k * (3 - 2 * k);
        for (const f of FIELDS) v[f] = from[f] + (to[f] - from[f]) * e;
      } else if ((hold -= dt) <= 0) go(plan.next[kind][Math.floor(Math.random() * plan.next[kind].length)], THREE.MathUtils.randFloat(40, 70));
    },
    // straight on to the next kind (a key press), over a few seconds
    next() { const ks = Object.keys(plan.w); go(ks[(ks.indexOf(kind) + 1) % ks.length], 6); return to.name; },
    set(name, secs = 6) { if (plan.w[name] !== undefined) go(name, secs); },
  };
}

// rain: streaks falling round the eye, slanted by the wind; drawn in a box that follows you, so it seems endless
export function createRain(n) {
  const seed = new Float32Array(n * 2 * 4), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random(), Math.random()]; seed.set(s, i * 8); seed.set(s, i * 8 + 4); end[i * 2] = 0; end[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const u = { uTime: { value: 0 }, uAmt: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color(0.7, 0.72, 0.75) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
uniform float uTime, uAmt; uniform vec3 uCam; uniform vec2 uWind;
attribute vec4 aSeed; attribute float aEnd; varying float vA;
const float B = 56.0, H = 34.0;
float wrap(float s, float c, float span){ float lo = c - span*0.5; return lo + mod(s - lo, span); }
void main(){
  float fall = 8.5 + fract(aSeed.w*7.13)*3.0;
  vec3 vel = vec3(uWind.x*0.7, -fall, uWind.y*0.7);
  vec3 p = vec3(wrap(aSeed.x*B + vel.x*uTime, uCam.x, B), wrap(aSeed.y*H + vel.y*uTime, uCam.y, H), wrap(aSeed.z*B + vel.z*uTime, uCam.z, B));
  float d0 = length(p - uCam);
  p -= vel * mix(0.05, 0.1, smoothstep(2.0, 12.0, d0)) * aEnd; // the streak trails up behind the drop (longer far off, where it is thinner)
  float d = length(p - uCam);
  // near drops are bold, far ones faint, so the rain has depth; a few drops catch more light than the rest
  vA = (aSeed.w < uAmt ? 1.0 : 0.0) * (1.0 - smoothstep(10.0, 26.0, d)) * smoothstep(0.8, 2.5, d) * mix(0.55, 0.0, aEnd) * (0.55 + 0.45*fract(aSeed.x*91.7));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */`uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.004) discard; gl_FragColor = vec4(uCol * vec3(0.92, 0.96, 1.0), vA); }`,
  });
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, u, dispose() { g.dispose(); m.dispose(); } };
}

// ---------- the night sky: a few thousand stars at random places, not on a grid ----------
// Seeded, so the sky is the same every visit. Brightness follows a power law (a great many faint stars, a few
// bright ones), colours spread from blue-white to orange, a share of them crowd along a tilted Milky Way, and a
// handful of invented constellations stand out among them. Drawn as points behind the sky dome, which lets them
// through where it is clear (its alpha says how much of the sky is cloud or ground there).
export const GALAXY_N = [0.38, 0.46, 0.80]; // the Milky Way's pole: the band is the great circle round it
export const GALAXY_CORE = [-0.62, 0.71, -0.11]; // where the band is brightest (lies in the band, above the horizon)
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// invented constellations: [azimuth°, altitude°, turn°, [[east°, up°, magnitude], ...]], deliberately lopsided
const CONSTELLATIONS = [
  [24, 38, 12, [[0, 0, 0.9], [2.5, 3, 2.4], [4.2, 7, 2.8], [3.1, 10.2, 2.2], [5.8, 11.6, 3.0], [-3, -1, 2.0], [-7.4, -0.4, 2.6], [-1.2, -5, 3.1], [0.6, -9.2, 3.3]]], // the Heron
  [92, 55, -20, [[0, 0, 1.1], [3, 1.6, 2.3], [5.1, 4.6, 2.6], [5.3, 8.1, 2.9], [3.6, 10.6, 3.2], [-2.1, -3, 2.7], [-5.2, -5.4, 3.0]]], // the Sickle
  [158, 31, 8, [[0, 0, 1.6], [4.4, 0.7, 2.5], [3.7, 5.3, 2.1], [-0.9, 4.4, 2.9], [1.9, 7.8, 3.1], [1.1, 10.1, 2.0]]], // the Lantern
  [214, 47, 30, [[0, 0, 2.1], [3.1, 2.3, 1.7], [6.7, 0.7, 2.9], [9.2, 3.6, 2.4], [12.8, 2.8, 3.2], [14.1, 6.2, 2.7]]], // the Broken Bow
  [276, 36, -10, [[0, 0, 0.4], [-2.4, 1.8, 2.9], [-4.6, 0.3, 3.1], [2.8, -2.1, 2.6], [5.6, -1.1, 2.8], [6.9, -4.4, 3.3], [1.2, 3.7, 3.0]]], // the Jackal
  [331, 62, 45, [[0, 0, 1.4], [1.6, 0.9, 1.9], [-3.2, -4.1, 3.0], [-5.1, -7.7, 2.6], [3.3, -5.2, 3.2], [-1.0, -10.5, 2.4]]], // the Pair and the Road
  [128, 72, 0, [[0, 0, 2.9], [0.5, 0.35, 3.3], [-0.4, 0.6, 3.6], [0.9, -0.3, 3.9], [-0.7, -0.2, 4.1], [0.2, 0.9, 4.3], [1.1, 0.5, 4.4], [-0.2, -0.65, 4.0]]], // a tight little cluster
];
export function createStars({ n = 9000, seed = 7, px = 1 } = {}) {
  const R = rng(seed), V = THREE.Vector3;
  const gn = new V(...GALAXY_N).normalize(), ga = new V().crossVectors(gn, new V(0, 1, 0)).normalize(), gb = new V().crossVectors(gn, ga);
  const core = new V(...GALAXY_CORE).normalize();
  const pos = [], mag = [], col = [], ph = [];
  const tint = (t) => t < 0.12 ? [0.72, 0.82, 1.0] : t < 0.38 ? [0.88, 0.93, 1.0] : t < 0.72 ? [1.0, 0.98, 0.94] : t < 0.9 ? [1.0, 0.88, 0.7] : [1.0, 0.72, 0.5];
  const add = (d, m) => { pos.push(d.x, d.y, d.z); mag.push(m); const c = tint(R()); col.push(...c); ph.push(R()); };
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
  for (let i = 0; i < n; i++) {
    let d;
    if (R() < 0.42) { // along the band, thicker toward the core
      const lon = R() * 6.2832, nearCore = Math.max(0, Math.cos(lon - Math.atan2(core.dot(gb), core.dot(ga))));
      const lat = gauss() * (0.07 + 0.09 * nearCore * nearCore);
      d = ga.clone().multiplyScalar(Math.cos(lon) * Math.cos(lat)).addScaledVector(gb, Math.sin(lon) * Math.cos(lat)).addScaledVector(gn, Math.sin(lat));
    } else { const z = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - z * z); d = new V(r * Math.cos(a), z, r * Math.sin(a)); }
    // N(brighter than m) grows as 10^(0.46 m): mostly faint, a rare bright one
    add(d.normalize(), Math.max(-0.6, 6.9 + Math.log10(R() + 1e-6) / 0.46));
  }
  for (const [az, alt, turn, stars] of CONSTELLATIONS) {
    const A = az * Math.PI / 180, E = alt * Math.PI / 180, T = turn * Math.PI / 180;
    const c = new V(Math.sin(A) * Math.cos(E), Math.sin(E), -Math.cos(A) * Math.cos(E));
    const east = new V(Math.cos(A), 0, Math.sin(A)), up = new V().crossVectors(east, c).normalize().negate();
    if (up.y < 0) up.negate();
    for (const [x, y, m] of stars) { const k = Math.PI / 180 * 1.6, xx = x * Math.cos(T) - y * Math.sin(T), yy = x * Math.sin(T) + y * Math.cos(T); add(c.clone().addScaledVector(east, xx * k).addScaledVector(up, yy * k).normalize(), m); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  // uSt: how much of the starlight gets through (day, cloud, dust) · uLim: the faintest magnitude that shows on
  // a dark night (airless worlds see deeper) · uTw: how much air there is to make stars twinkle and dim low down
  const u = { uSt: { value: 0 }, uLim: { value: 6.3 }, uTw: { value: 1 }, uTime: { value: 0 }, uPx: { value: px } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, transparent: false,
    vertexShader: /* glsl */`
uniform float uSt, uLim, uTw, uTime, uPx; attribute float aMag, aPh; attribute vec3 aCol; varying vec3 vC; varying float vS;
void main(){
  vec3 d = normalize(position); float alt = d.y;
  float am = min(1.0 / max(alt + 0.04, 0.04), 25.0); // air mass: stars low down shine through more air
  float lim = mix(1.5, uLim, sqrt(clamp(uSt, 0.0, 1.0))); // in twilight only the bright ones are out
  float m = aMag + uTw * 0.22 * (am - 1.0);
  float tw = 1.0 + uTw * (1.0 - smoothstep(0.04, 0.55, alt)) * 0.55 * sin(uTime * (6.0 + aPh * 9.0) + aPh * 40.0) * sin(uTime * (2.3 + aPh * 4.0) + aPh * 17.0);
  float f = pow(10.0, -0.4 * (m - lim)); // 1 at the limit
  float show = smoothstep(0.0, 1.0, f) * smoothstep(-0.01, 0.04, alt) * min(uSt * 2.5, 1.0);
  vS = clamp(1.5 + 1.35 * (4.2 - m), 1.5, 9.0) * uPx;
  vC = aCol * show * tw * min(0.1 * pow(f, 0.58), 2.4);
  gl_PointSize = vS;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(d, 1.0); gl_Position.z = gl_Position.w;
}`,
    fragmentShader: /* glsl */`
varying vec3 vC; varying float vS;
void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0 || dot(vC, vC) < 1e-7) discard;
  float e = 1.0 - r2, a = e * e * mix(0.55 + 0.45 * e * e, e * e * e, smoothstep(3.0, 7.0, vS)); gl_FragColor = vec4(vC * a, 1.0); }`,
  });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = -2; points.scale.setScalar(1000);
  return { points, u, dispose() { g.dispose(); m.dispose(); } };
}
