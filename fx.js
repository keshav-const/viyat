// Moving fire and light, drawn with shaders instead of flat cones or tiny squares:
// - flames(): torches, braziers, fire pits and candles. Each is a camera-facing card (turning about its own up axis)
//   whose fire is made in the fragment shader from rising noise: a teardrop body that licks and splits at the top,
//   a white-yellow heart going orange and red at the edges. One instanced mesh draws every flame of a building.
// - plume(): rocket and thruster exhaust. A soft cone with a brighter core inside it, shaded by how squarely you look
//   through it (thin and glassy at the rim, dense in the middle), flickering, with shock diamonds on big engines.
// - motes(): drifting pollen, dust and seeds as soft round discs that never shrink below a pixel: one that would be
//   smaller fades out instead, so far-off motes do not break into crawling square dots.
// All read fxTime, which main.js advances every frame.
import * as THREE from 'three';

export const fxTime = { value: 0 };

const NOISE = /* glsl */ `
float fxH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fxN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxH(i), fxH(i + vec3(1, 0, 0)), f.x), mix(fxH(i + vec3(0, 1, 0)), fxH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fxH(i + vec3(0, 0, 1)), fxH(i + vec3(1, 0, 1)), f.x), mix(fxH(i + vec3(0, 1, 1)), fxH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fxF(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * fxN(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
// black body-ish ramp: deep red, orange, yellow, a white heart
vec3 fxFire(float h) { h = clamp(h, 0.0, 1.0);
  vec3 c = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.32, 0.04), smoothstep(0.0, 0.35, h));
  c = mix(c, vec3(1.0, 0.72, 0.22), smoothstep(0.3, 0.65, h)); return mix(c, vec3(1.0, 0.96, 0.82), smoothstep(0.65, 1.0, h)); }
`;

// list: [x, y, z, height] in the parent's frame; the base of each flame sits at y
export function flames(list, { gain = 1, far = 500 } = {}) {
  const n = list.length;
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const P = new Float32Array(n * 4); list.forEach((f, i) => P.set([f[0], f[1], f[2], f[3]], i * 4));
  const S = new Float32Array(n); for (let i = 0; i < n; i++) S[i] = Math.random() * 100;
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 1)); g.instanceCount = n;
  const U = { uTime: fxTime, uGain: { value: gain }, uFar: { value: far } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 iP; attribute float iS; uniform float uTime; varying vec2 vUv; varying float vSeed; varying float vFade;
      void main() {
        vec3 base = (modelMatrix * vec4(iP.xyz, 1.0)).xyz; float h = iP.w;
        vec3 up = normalize((modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 toCam = cameraPosition - base; vec3 side = normalize(cross(up, toCam));
        // the card sways a little with the flame; a flame seen from far off keeps at least a few pixels of height
        float sway = sin(uTime * 2.7 + iS) * 0.06 * position.y;
        vec3 wp = base + side * (position.x * h * 0.62 + sway * h) + up * position.y * h * (0.92 + 0.12 * sin(uTime * 7.3 + iS * 3.1));
        vUv = vec2(position.x, position.y); vSeed = iS;
        float d = length(toCam); vFade = 1.0 - smoothstep(${(far * 0.6).toFixed(1)}, ${far.toFixed(1)}, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uTime; uniform float uGain; varying vec2 vUv; varying float vSeed; varying float vFade;
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        float y = vUv.y, t = uTime;
        // rising, licking noise, faster near the top
        float n1 = fxF(vec3(vUv.x * 3.2, y * 2.6 - t * 2.4, vSeed + t * 0.35));
        float n2 = fxN(vec3(vUv.x * 7.0, y * 5.0 - t * 4.2, vSeed * 1.7));
        float x = vUv.x + (n1 - 0.5) * 0.34 * y + sin(t * 3.1 + vSeed + y * 4.0) * 0.04 * y;
        // a teardrop: wide and round at the base, drawn to tongues at the top that break away
        float w = mix(0.36, 0.05, pow(y, 0.8)) * (0.85 + 0.3 * n2);
        float body = 1.0 - smoothstep(w * 0.35, w, abs(x));
        body *= smoothstep(0.0, 0.1, y);
        float top = 0.5 + 0.45 * n1;
        body *= 1.0 - smoothstep(top - 0.25, top + 0.05, y);
        float heat = body * (0.55 + 0.75 * n1) * (1.0 - 0.55 * y);
        heat += (1.0 - smoothstep(0.0, 0.16, abs(x))) * (1.0 - smoothstep(0.08, 0.45, y)) * smoothstep(0.0, 0.06, y) * 0.5; // the hot root
        vec3 c = fxFire(heat * 1.05);
        float a = smoothstep(0.02, 0.35, heat);
        gl_FragColor = vec4(c * a * uGain * 0.9 * vFade, 1.0);
      }`,
  });
  // the day/night lamp driver sets emissiveIntensity on glowing materials: here it is the flames' strength
  Object.defineProperty(mat, 'emissiveIntensity', { get: () => U.uGain.value, set: (v) => { U.uGain.value = v; } });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; m.name = 'flames';
  return m;
}

// a thruster plume along +Y from the origin: radius at the nozzle, length. Set material.opacity (0..1) for its
// strength and scale it as before; the core and the flicker follow.
export function plume(radius, length, color, { diamonds = 0, core = true } = {}) {
  const U = { uTime: fxTime, uOp: { value: 0 }, uCol: { value: color.clone() }, uLen: { value: length }, uDia: { value: diamonds }, uSeed: { value: Math.random() * 50 }, uCore: { value: 0 } };
  const mk = (r, L, isCore) => {
    const g = new THREE.CylinderGeometry(r * 0.28, r, L, 24, 12, true); g.translate(0, L / 2, 0);
    const u = { ...U, uCore: { value: isCore ? 1 : 0 }, uLen: { value: L } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uLen; varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vL;
        void main() { vT = position.y / uLen; vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uOp; uniform vec3 uCol; uniform float uDia; uniform float uSeed; uniform float uCore; uniform float uLen;
        varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vL;
        #include <logdepthbuf_pars_fragment>
        ${NOISE}
        void main() {
          #include <logdepthbuf_fragment>
          if (uOp < 0.003) discard;
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float rim = pow(facing, uCore > 0.5 ? 3.5 : 2.4); // thin at the edges, dense through the middle
          float t = vT;
          float n = fxF(vec3(vL.x * 6.0 / max(uLen, 0.1), t * 6.0 - uTime * 9.0, vL.z * 6.0 / max(uLen, 0.1) + uSeed));
          float along = (1.0 - smoothstep(0.0, 1.0, t)) * smoothstep(0.0, 0.03, t);
          along *= mix(0.55, 1.3, n);
          // streaks running down the plume, turning slowly about its axis
          float ang = atan(vL.z, vL.x);
          along *= 0.55 + 0.9 * fxN(vec3(ang * 2.5 + uTime * 0.7, t * 5.0 - uTime * 11.0, uSeed));
          float dia = uDia > 0.0 ? 0.75 + 2.6 * pow(0.5 + 0.5 * cos(t * uDia * 6.2831 - 0.6), 8.0) * (1.0 - t) : 1.0;
          float k = rim * along * dia * uOp * (0.9 + 0.1 * sin(uTime * 61.0 + uSeed));
          // hotter (whiter) near the nozzle and in the core, the given colour further out
          float lum = max(max(uCol.r, uCol.g), uCol.b);
          // white-hot at the nozzle, the engine's colour, then deeper orange and red as it cools toward the tip
          vec3 hot = mix(vec3(lum) * vec3(1.0, 0.96, 0.9), uCol, smoothstep(0.0, uCore > 0.5 ? 0.6 : 0.25, t));
          hot = mix(hot, uCol * vec3(1.0, 0.62, 0.38), smoothstep(0.35, 0.95, t) * (1.0 - uCore));
          gl_FragColor = vec4(hot * k * (uCore > 0.5 ? 0.55 : 0.2), 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  };
  const outer = mk(radius, length, false);
  if (core) { const c = mk(radius * 0.45, length * 0.55, true); outer.add(c); outer.userData.core = c; }
  // callers fade the plume with material.opacity: hand it to both shells before each draw
  outer.material.opacity = 0;
  outer.onBeforeRender = () => { const o = outer.material.opacity; outer.material.uniforms.uOp.value = o; if (outer.userData.core) outer.userData.core.material.uniforms.uOp.value = o; };
  return outer;
}

// n motes spread over a box of half-size (hx, hy, hz); size in metres; colour; returns { points, update(focus, wind, dt) }
export function motes(n, { hx = 60, hy = 12, hz = 60, size = 0.05, color = 0xf0d8a8, opacity = 0.6, minPx = 1.6 } = {}) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(Math.random() * 2 - 1) * hx, Math.random() * hy * 2, (Math.random() * 2 - 1) * hz], i * 3); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(seed, 1));
  const U = { uTime: fxTime, uSize: { value: size }, uCol: { value: new THREE.Color(color) }, uOp: { value: opacity }, uPx: { value: 1 }, uMin: { value: minPx },
    uOrigin: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(hx, hy, hz) }, uDrift: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aS; uniform float uTime; uniform float uSize; uniform float uPx; uniform float uMin; uniform vec3 uOrigin; uniform vec3 uBox; uniform vec3 uDrift;
      varying float vA; varying float vS; varying vec3 vDir;
      void main() {
        // each mote is carried by the wind, bobs and circles on its own; the box wraps round the camera
        vec3 p = position + uDrift * (0.7 + 0.6 * aS);
        p += vec3(sin(uTime * (0.5 + aS) + aS * 40.0), sin(uTime * (0.7 + aS * 0.5) + aS * 17.0) * 0.6, cos(uTime * (0.4 + aS * 0.8) + aS * 23.0)) * 0.6;
        vec3 rel = p - uOrigin; rel.xz = mod(rel.xz + uBox.xz, 2.0 * uBox.xz) - uBox.xz; rel.y = mod(rel.y, 2.0 * uBox.y);
        vec3 wp = vec3(uOrigin.x, uOrigin.y - uBox.y * 0.35, uOrigin.z) + rel;
        vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv;
        float px = uSize * (0.6 + 0.8 * aS) * projectionMatrix[1][1] * uPx / -mv.z;
        // never below uMin pixels: a mote that would be smaller keeps that size and fades by its true area
        gl_PointSize = clamp(px, uMin, 24.0);
        vA = clamp(px * px / (uMin * uMin), 0.0, 1.0);
        // and fade at the edges of the box and right in front of the camera
        vec2 e = abs(rel.xz) / uBox.xz; vA *= (1.0 - smoothstep(0.7, 1.0, max(e.x, e.y))) * smoothstep(0.6, 2.0, -mv.z) * (1.0 - smoothstep(0.75, 1.0, rel.y / (2.0 * uBox.y)));
        vS = aS; vDir = normalize(wp - cameraPosition);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uOp; uniform vec3 uSun; uniform float uLight; uniform float uTime; varying float vA; varying float vS; varying vec3 vDir;
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0; float r2 = dot(d, d); if (r2 > 1.0) discard;
        float disc = exp(-r2 * 3.2) * (1.0 - r2); // soft, round, no hard rim
        // motes light up looking toward the sun (forward scattering) and glint now and then
        float fwd = pow(max(dot(vDir, uSun), 0.0), 6.0);
        float glint = 1.0 + 0.5 * pow(max(sin(uTime * (1.5 + vS * 3.0) + vS * 60.0), 0.0), 12.0);
        vec3 c = uCol * uLight * (0.55 + 1.8 * fwd) * glint;
        gl_FragColor = vec4(c, disc * vA * uOp);
      }`,
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.name = 'motes';
  const drift = U.uDrift.value;
  return {
    points, uniforms: U,
    update(focus, wind, dt, pixelScale = 400) { // wind: [x, z] in m/s
      U.uOrigin.value.copy(focus); drift.x = (drift.x + wind[0] * dt) % (2 * hx); drift.z = (drift.z + wind[1] * dt) % (2 * hz); drift.y = Math.sin(fxTime.value * 0.3) * 0.4;
      U.uPx.value = pixelScale; // half the drawing buffer's height in pixels
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
