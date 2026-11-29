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
  p -= vel * 0.07 * aEnd; // the streak trails up behind the drop
  float d = length(p - uCam);
  vA = (aSeed.w < uAmt ? 1.0 : 0.0) * (1.0 - smoothstep(14.0, 27.0, d)) * smoothstep(0.6, 2.0, d) * mix(0.6, 0.1, aEnd);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */`uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.004) discard; gl_FragColor = vec4(uCol, vA); }`,
  });
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, u, dispose() { g.dispose(); m.dispose(); } };
}
