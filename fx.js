// Moving fire and light, drawn with shaders instead of flat cones or tiny squares:
// - flames(): torches, braziers, fire pits and candles. Each is a camera-facing card (turning about its own up axis)
//   whose fire is made in the fragment shader from rising noise: a teardrop body that licks and splits at the top,
//   a white-yellow heart going orange and red at the edges. One instanced mesh draws every flame of a building.
// - plume(): rocket and thruster exhaust. A soft cone with a brighter core inside it, shaded by how squarely you look
//   through it (thin and glassy at the rim, dense in the middle), flickering, with shock diamonds on big engines.
// - puffs(): a few soft particles (exhaust puffs, kicked-up dust); blast(): the light and dust ring under an engine.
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
// strength and scale it as before; everything else follows on its own. Layers, all additive and one draw each:
// - the shell: a soft cone, white-hot (or blue-white) at the nozzle, the engine's colour, then cooling to orange
//   and red at the tip, with streaks and bright flecks running down it and shock diamonds on big engines
// - the throat: a short, dense, near-white cone right at the nozzle (the brightest part of a real exhaust)
// - an optional longer inner core (big engines)
// - a camera-facing glow round the nozzle, so even a small jet reads from a distance and in daylight
// The length flickers a little every frame and the tail wavers.
const _pv = new THREE.Vector2();
export function plume(radius, length, color, { diamonds = 0, core = true, hot = null, tail = null, glow = 1 } = {}) {
  const lum = Math.max(color.r, color.g, color.b);
  const hotC = hot ? hot.clone() : new THREE.Color(0.55, 0.74, 1.0).multiplyScalar(lum * 0.85);
  const tailC = tail ? tail.clone() : new THREE.Color(1.0, 0.45, 0.12).multiplyScalar(lum * 0.95);
  const U = { uTime: fxTime, uOp: { value: 0 }, uCol: { value: color.clone() }, uHot: { value: hotC }, uTail: { value: tailC }, uDia: { value: diamonds },
    uSeed: { value: Math.random() * 50 }, uLenK: { value: 1 }, uR: { value: radius } };
  const mk = (r, L, kind, segs = 24) => { // kind: 0 shell, 1 inner core, 2 throat
    // the shell swells a little past the nozzle and closes to a rounded tip; the cores taper straight
    const g = kind === 0 ? new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector2(r * ((1 + 0.7 * t) * Math.pow(1 - t, 0.55) + 0.1 * t), t * L); }), segs)
      : new THREE.CylinderGeometry(r * (kind === 2 ? 0.18 : 0.28), r, L, segs, kind === 2 ? 4 : 12, true).translate(0, L / 2, 0);
    const u = { ...U, uCore: { value: kind }, uLen: { value: L } };
    const mat = new THREE.ShaderMaterial({
      // premultiplied: mostly light added, but it also covers a little of what is behind, so it keeps its colour against a bright sky
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uLen; uniform float uLenK; uniform float uTime; uniform float uSeed; uniform float uR; uniform float uCore;
        varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vL;
        void main() { vT = position.y / uLen; vL = position; vec3 p = position;
          // the length breathes; the outer part of the shell wavers sideways
          p.y *= uCore > 1.5 ? mix(1.0, uLenK, 0.5) : uLenK;
          float w = vT * vT * uR * 0.35 * (1.0 - step(0.5, uCore));
          p.x += sin(uTime * 23.0 + uSeed + vT * 5.0) * w; p.z += cos(uTime * 19.0 + uSeed * 1.3 + vT * 4.0) * w;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uOp; uniform vec3 uCol; uniform vec3 uHot; uniform vec3 uTail; uniform float uDia; uniform float uSeed; uniform float uCore; uniform float uLen;
        varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vL;
        #include <logdepthbuf_pars_fragment>
        ${NOISE}
        void main() {
          #include <logdepthbuf_fragment>
          if (uOp < 0.003) discard;
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float t = clamp(vT, 0.0, 1.0);
          if (uCore > 1.5) { // the throat: dense and white, gone within its short length
            float k = pow(facing, 1.4) * pow(1.0 - t, 1.6) * smoothstep(0.0, 0.05, t) * uOp * (0.92 + 0.08 * sin(uTime * 71.0 + uSeed));
            gl_FragColor = vec4(uHot * k * 0.6, clamp(k * 0.4, 0.0, 0.6)); return;
          }
          float rim = pow(facing, uCore > 0.5 ? 3.5 : 2.2); // thin at the edges, dense through the middle
          float sc = 6.0 / max(uLen, 0.1);
          float n = fxF(vec3(vL.x * sc, t * 6.0 - uTime * 9.0, vL.z * sc + uSeed));
          float along = (1.0 - smoothstep(0.0, 1.0, t)) * smoothstep(0.0, 0.03, t);
          along *= mix(0.5, 1.35, n);
          // streaks running down the plume, turning slowly about its axis, and bright flecks carried along them
          float ang = atan(vL.z, vL.x);
          along *= 0.55 + 0.9 * fxN(vec3(ang * 2.5 + uTime * 0.7, t * 5.0 - uTime * 11.0, uSeed));
          float fleck = pow(fxN(vec3(ang * 5.0 + uSeed, t * 22.0 - uTime * 34.0, uTime * 2.0)), 10.0) * 6.0 * (1.0 - t) * smoothstep(0.05, 0.2, t);
          float dia = uDia > 0.0 ? 0.75 + 2.6 * pow(0.5 + 0.5 * cos(t * uDia * 6.2831 - 0.6), 8.0) * (1.0 - t) : 1.0;
          float k = rim * (along * dia + fleck * (1.0 - uCore)) * uOp;
          // white-hot at the nozzle, the engine's colour through the middle, cooling to orange and red at the tip
          vec3 c = mix(uHot, uCol, smoothstep(0.0, uCore > 0.5 ? 0.6 : 0.22, t));
          c = mix(c, uTail, smoothstep(0.1, 0.6, t) * (1.0 - uCore));
          gl_FragColor = vec4(c * k * (uCore > 0.5 ? 0.5 : 0.24), clamp(k * (uCore > 0.5 ? 0.25 : 0.32), 0.0, 0.6));
        }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  };
  const outer = mk(radius, length, 0);
  const throat = mk(radius * 0.6, Math.min(length * 0.28, radius * 3.5), 2, 16); outer.add(throat);
  if (core) { const c = mk(radius * 0.45, length * 0.55, 1); outer.add(c); outer.userData.core = c; }
  if (glow > 0) { // the nozzle glow: a soft round card, always facing the camera, a little below the nozzle
    const gm = new THREE.ShaderMaterial({
      uniforms: { ...U, uSize: { value: radius * 7 * glow } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uSize; uniform float uR; varying vec2 vQ;
        void main() { vQ = position.xy * 2.0;
          vec4 c = modelViewMatrix * vec4(0.0, uR * 0.9, 0.0, 1.0); float s = length(modelMatrix[0].xyz);
          c.xy += position.xy * uSize * s; c.z += uR * s * 1.5; // pulled toward the camera so the bell does not cut it in half
          gl_Position = projectionMatrix * c;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOp; uniform vec3 uHot; uniform vec3 uCol; uniform float uTime; uniform float uSeed; varying vec2 vQ;
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float r2 = dot(vQ, vQ); if (r2 > 1.0 || uOp < 0.003) discard;
          float k = (exp(-r2 * 9.0) * 0.9 + exp(-r2 * 2.6) * 0.22) * (1.0 - r2);
          k *= 0.9 + 0.1 * sin(uTime * 43.0 + uSeed);
          gl_FragColor = vec4(mix(uCol, uHot, exp(-r2 * 6.0)) * k * uOp * 0.32, 1.0);
        }`,
    });
    const gc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm); gc.frustumCulled = false; gc.renderOrder = 3; outer.add(gc); outer.userData.glow = gc;
  }
  outer.userData.isPlume = true; outer.userData.radius = radius; outer.userData.length = length;
  // callers fade the plume with material.opacity: hand it on (the uniform is shared by every layer) and flicker the length
  outer.material.opacity = 0;
  const sd = U.uSeed.value;
  outer.onBeforeRender = () => { U.uOp.value = outer.material.opacity; const t = fxTime.value;
    U.uLenK.value = 0.9 + 0.05 * Math.sin(t * 31 + sd) + 0.04 * Math.sin(t * 53.7 + sd * 2.1) + 0.03 * Math.sin(t * 13.3 + sd * 0.7); };
  return outer;
}

// roughly how lit the open ground is (0.05..1.2), from the scene's sun and sky lights, for things drawn unlit (dust)
const _ld = new THREE.Vector3();
export function lightLevel(scene) {
  let c = scene.userData.fxLights;
  if (!c) { c = scene.userData.fxLights = { sun: null, hemi: null }; for (const o of scene.children) { if (o.isDirectionalLight && !c.sun) c.sun = o; if (o.isHemisphereLight && !c.hemi) c.hemi = o; } }
  let k = 0;
  if (c.sun) { _ld.subVectors(c.sun.position, c.sun.target.position).normalize(); k += c.sun.intensity * Math.max(0, _ld.y) * 0.3; }
  if (c.hemi) k += c.hemi.intensity * 0.45;
  return THREE.MathUtils.clamp(c.sun || c.hemi ? k : 1, 0.05, 1.2);
}

// soft round particles in world space: exhaust puffs, dust kicked up, an ignition burst. emit(...) then update(dt) each
// frame. A few dozen at most; drawn as one Points mesh. Normal blending for dust, additive for hot gas.
export function puffs(n = 48, { additive = false, color = 0xffffff, color2 = null, opacity = 0.6, grow = 3, drag = 1.5, gravity = 0, light = 1 } = {}) {
  const pos = new Float32Array(n * 3).fill(-1e5), dat = new Float32Array(n * 2), vel = new Float32Array(n * 3), life = new Float32Array(n), age = new Float32Array(n).fill(1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(dat, 2));
  const c1 = new THREE.Color(color), U = { uC1: { value: c1 }, uC2: { value: color2 != null ? new THREE.Color(color2) : c1.clone() }, uOp: { value: opacity }, uPx: { value: 400 }, uGrow: { value: grow }, uLight: { value: light } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aD; uniform float uPx; uniform float uGrow; varying float vA;
      void main() { vA = aD.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aD.y * (1.0 + uGrow * aD.x) * projectionMatrix[1][1] * uPx / max(-mv.z, 0.05), 0.0, 160.0);
        if (aD.x >= 1.0) gl_PointSize = 0.0;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uC1; uniform vec3 uC2; uniform float uOp; uniform float uLight; varying float vA;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 d = gl_PointCoord * 2.0 - 1.0; float r2 = dot(d, d); if (r2 > 1.0) discard;
        float a = exp(-r2 * 3.0) * (1.0 - r2) * pow(1.0 - vA, 1.6) * smoothstep(0.0, 0.08, vA) * uOp;
        vec3 c = mix(uC1, uC2, vA) * uLight;
        gl_FragColor = ${additive ? 'vec4(c * a, 1.0)' : 'vec4(c, a)'};
      }`,
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.renderOrder = 2;
  let next = 0, live = 0;
  points.onBeforeRender = (r) => { r.getDrawingBufferSize(_pv); U.uPx.value = _pv.y * 0.5; };
  return {
    points, uniforms: U,
    emit(x, y, z, vx, vy, vz, lifeS = 0.8, size = 0.2) { const i = next; next = (next + 1) % n; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = lifeS; age[i] = 0; dat[i * 2] = 0; dat[i * 2 + 1] = size; live = 1.5; },
    update(dt, floor = null) { // floor(x, z): the ground height, so dust slides along it instead of falling through
      if (live <= 0) return; live -= dt; let any = false; const k = Math.exp(-dt * drag);
      for (let i = 0; i < n; i++) { if (age[i] >= 1) continue; any = true; age[i] = Math.min(1, age[i] + dt / life[i]); dat[i * 2] = age[i];
        const j = i * 3; vel[j + 1] -= gravity * dt; for (let a = 0; a < 3; a++) { vel[j + a] *= k; pos[j + a] += vel[j + a] * dt; }
        if (floor) { const f = floor(pos[j], pos[j + 2]) + 0.05; if (pos[j + 1] < f) { pos[j + 1] = f; if (vel[j + 1] < 0) vel[j + 1] = 0; } } }
      if (any) live = 1.5; g.attributes.position.needsUpdate = true; g.attributes.aD.needsUpdate = true;
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

// what an engine does to the ground under it: a warm pool of light where the exhaust hits, and a ring of dust
// streaming outward. A flat disc of the given radius (lay it on the ground yourself); set(glow, dust) each frame.
export function blast(radius = 4, { color = new THREE.Color(1.0, 0.55, 0.22), dust = new THREE.Color(0.55, 0.48, 0.4) } = {}) {
  const U = { uTime: fxTime, uGlow: { value: 0 }, uDust: { value: 0 }, uCol: { value: color.clone() }, uDustC: { value: dust.clone() }, uLight: { value: 1 }, uSeed: { value: Math.random() * 40 } };
  const vs = /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec2 vQ; void main() { vQ = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
    }`;
  const fs = (body) => /* glsl */ `
    uniform float uTime; uniform float uGlow; uniform float uDust; uniform vec3 uCol; uniform vec3 uDustC; uniform float uLight; uniform float uSeed; varying vec2 vQ;
    #include <logdepthbuf_pars_fragment>
    ${NOISE}
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vQ); if (r > 1.0) discard;
      ${body}
    }`;
  const mk = (body, additive) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: vs, fragmentShader: fs(body) }));
    m.rotation.x = -Math.PI / 2; m.frustumCulled = false; return m; };
  const grp = new THREE.Group(); grp.scale.setScalar(radius * 2); grp.name = 'blast';
  // dust: streaks running outward, thickest in a ring a little way out from the centre (the jet scours the middle)
  const dm = mk(`if (uDust < 0.003) discard;
      vec2 dr = vQ / max(r, 1e-3); // direction (not the angle: no seam where it wraps)
      float s = fxN(vec3(dr * 2.2 + uSeed, r * 4.0 - uTime * 5.0)) * 0.8 + fxF(vec3(dr * 5.0 + vQ * 3.0, r * 7.0 - uTime * 7.0 + uSeed)) * 0.6;
      float ring = smoothstep(0.08, 0.45, r) * (1.0 - smoothstep(0.55, 1.0, r));
      gl_FragColor = vec4(uDustC * uLight, clamp(ring * s * uDust * 0.85, 0.0, 0.9));`, false);
  // the light: a hot centre and a wider soft pool, flickering with the flame
  const gm = mk(`if (uGlow < 0.003) discard;
      float k = (exp(-r * r * 22.0) * 0.55 + exp(-r * r * 5.0) * 0.4) * (1.0 - r) * (0.9 + 0.1 * sin(uTime * 47.0 + uSeed));
      gl_FragColor = vec4(uCol * k * uGlow, 1.0);`, true);
  dm.renderOrder = 1; gm.renderOrder = 2; grp.add(dm, gm);
  grp.visible = false;
  return { group: grp, uniforms: U, set(glow, dustK) { U.uGlow.value = glow; U.uDust.value = dustK; grp.visible = glow > 0.003 || dustK > 0.003; } };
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
