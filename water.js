// Water for the surfaces: one plane, shaded per pixel. Ripples flow with the river, colour deepens with depth
// (read from the terrain's height map), the sky, the banks (marched through the height map) and the sun reflect at grazing angles, ripple octaves too small for a pixel turn into roughness, shallows lap with foam, and
// the rover leaves a wake. Cheap: a single draw with a handful of noise lookups. Throwaway sketch code.
import * as THREE from 'three';
import { CELL } from './terrain.js';

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
varying vec3 vW;
void main(){
  vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz;
  vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const FRAG = (flow) => /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uLevel, uSunI, uDay, uWin;
uniform vec3 uSun, uSunCol, uSkyZ, uSkyH, uShallow, uDeep, uBank;
uniform vec4 uWake;
uniform vec3 uSpP[3], uSpD[3]; uniform vec4 uSpC[3]; uniform vec2 uSpR[3];
uniform sampler2D uHM; uniform float uNT;
varying vec3 vW;
float h2(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673U, 3812015801U); uint n = (q.x ^ q.y) * 1597334673U; return float(n) * 2.3283064e-10; }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1.0,0.0)), u.x), mix(h2(i+vec2(0.0,1.0)), h2(i+vec2(1.0,1.0)), u.x), u.y); }
${flow}
float ground(vec2 xz){ // terrain height from the streamed map (bilinear); unknown outside the loaded window
  vec2 g = xz / ${CELL.toFixed(3)}; vec2 i = floor(g), f = g - i;
  ivec2 a = ivec2(mod(i, uNT)), b = ivec2(mod(i + 1.0, uNT));
  float h00 = texelFetch(uHM, a, 0).x, h10 = texelFetch(uHM, ivec2(b.x, a.y), 0).x, h01 = texelFetch(uHM, ivec2(a.x, b.y), 0).x, h11 = texelFetch(uHM, b, 0).x;
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}
// value noise with its derivatives (value, d/dx, d/dy): one call gives a ripple layer and its slope
vec3 vnd(vec2 p){ vec2 i = floor(p), f = p - i; vec2 u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a = h2(i), b = h2(i+vec2(1.0,0.0)), c = h2(i+vec2(0.0,1.0)), d = h2(i+vec2(1.0,1.0)), k = a - b - c + d;
  return vec3(a + (b-a)*u.x + (c-a)*u.y + k*u.x*u.y, du*(vec2(b-a, c-a) + k*u.yx)); }
// slope of the surface: long streaks carried and stretched by the flow, plus a wind chop of four octaves turning
// against each other. Octaves smaller than a pixel fade out and their slope goes into roughness instead, so the far
// water turns to a soft sheen rather than sparkling. Returns (dh/dx, dh/dz, lost slope variance).
vec3 slope(vec2 p, vec2 fl, float pix){
  float t = uTime, sp = length(fl), kf = smoothstep(0.1, 0.8, sp);
  vec2 d = sp > 0.01 ? fl / sp : vec2(0.0, 1.0), e = vec2(-d.y, d.x); vec2 q = vec2(dot(p, d), dot(p, e));
  vec2 g = vec2(0.0); float lost = 0.0;
  // the river: streaks along the current
  vec3 r1 = vnd(vec2(q.x*0.35, q.y*1.6) - vec2(t*sp*0.7, 0.0)), r2 = vnd(vec2(q.x*0.9, q.y*2.6) - vec2(t*sp*1.3, 0.0));
  vec2 gq = r1.yz*vec2(0.35, 1.6)*0.5 + r2.yz*vec2(0.9, 2.6)*0.3*(1.0 - smoothstep(0.15, 0.4, pix*2.6));
  g += (gq.x*d + gq.y*e) * kf;
  // the chop: rotated octaves drifting with the wind
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8); vec2 pp = p; float f = 0.75, a = 0.42 * mix(1.0, 0.45, kf);
  for (int i = 0; i < 4; i++) {
    float vis = 1.0 - smoothstep(0.12, 0.45, pix*f);
    vec3 n = vnd(pp*f + vec2(t*0.32, -t*0.25)*(1.0 + float(i)*0.6));
    vec2 gi = n.yz*f*a; g += gi*vis; lost += dot(gi, gi)*(1.0 - vis)*0.5;
    pp = m*pp; f *= 2.13; a *= 0.5;
  }
  return vec3(g, lost);
}
// is the reflected ray blocked by the banks? Marches the height map outward along the ray. 0 open sky, 1 bank
float bankHit(vec2 xz, vec3 R){
  float hl = length(R.xz); if (hl < 1e-3) return 0.0; vec2 dir = R.xz / hl; float rise = R.y / hl, hit = 0.0, t = 1.5;
  for (int i = 0; i < 9; i++) {
    float gh = ground(xz + dir*t) - (uLevel + rise*t);
    hit = max(hit, smoothstep(-0.6, 0.8, gh)); t *= 1.62;
  }
  return hit;
}
// the lamps that light the water at night (rover headlamps, the helmet lamp): their light on the body of the
// water and on the foam, and their highlight glittering on the ripples, so the surface reads in the dark
void lamps(vec3 N, vec3 V, out vec3 dif, out vec3 spc){
  dif = vec3(0.0); spc = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    if (uSpC[i].w <= 0.0) continue;
    vec3 l = uSpP[i] - vW; float d = length(l); l /= d;
    float cone = smoothstep(uSpC[i].w, mix(uSpC[i].w, 1.0, 0.5), dot(-l, uSpD[i]));
    float r4 = pow(d / uSpR[i].x, 4.0);
    float fall = cone * pow(clamp(1.0 - r4, 0.0, 1.0), 2.0) / pow(max(d, 0.5), uSpR[i].y); // as three.js lights fall off
    vec3 c = uSpC[i].rgb * fall;
    dif += c * (0.3 + 0.7*max(dot(N, l), 0.0)) * 0.3183;
    vec3 h = normalize(l + V); spc += c * (pow(max(dot(N, h), 0.0), 220.0)*0.25 + pow(max(dot(N, h), 0.0), 24.0)*0.015);
  }
}
void main(){
  vec2 xz = vW.xz; float dist = length(cameraPosition - vW);
  vec2 fl = flowAt(xz);
  // depth: inside the loaded window from the map, beyond it assumed deep
  vec2 dc = abs(xz - cameraPosition.xz); bool inWin = max(dc.x, dc.y) < uWin;
  float depth = inWin ? uLevel - ground(xz) : 6.0;
  if (depth < -0.05) discard;
  vec3 V = normalize(cameraPosition - vW), L = normalize(uSun);
  // pixel footprint on the water, stretched at grazing angles
  float pix = dist * 0.0016 / max(V.y, 0.08);
  // the wake: rings and a trailing ruffle behind the rover or a wader
  vec2 wr = xz - uWake.xy; float wd = length(wr);
  float wake = uWake.w * exp(-wd*0.35) * mix(0.4, 1.0, smoothstep(0.0, 1.5, uWake.z)); // a ring of ripples round anything afloat, stronger when moving
  vec3 sl = slope(xz, fl, pix);
  vec2 gw = sl.xy * 0.2;
  gw += normalize(wr + 1e-4) * sin(wd*2.4 - uTime*7.0) * wake * 0.35;
  // shore: the water calms where it is very shallow
  gw *= 0.35 + 0.65*smoothstep(0.0, 0.8, depth);
  vec3 N = normalize(vec3(-gw.x, 1.0, -gw.y));
  float rough = clamp(0.035 + sqrt(sl.z)*0.25 + smoothstep(150.0, 1200.0, dist)*0.08, 0.03, 0.35);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  // reflection: the sky graded from horizon to zenith, the banks where the ray meets them, and the sun
  float fres = 0.02 + 0.98*pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 sky = mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.5));
  float sh = max(dot(R, L), 0.0); sky += uSunCol * uSunI * 0.25 * pow(sh, 6.0) * smoothstep(-0.05, 0.1, L.y); // glow round the sun
  float lit = (max(L.y, 0.0)*0.8 + 0.25)*uDay + 0.03;
  vec3 bankCol = uBank * (uSkyH*0.8 + uSunCol*uSunI*0.9*max(L.y, 0.0) + 0.04) * (0.75 + 0.5*vn(xz*vec2(0.08, 0.5) + R.xz*6.0));
  float bank = (inWin && fres > 0.04) ? bankHit(xz, R) * (1.0 - smoothstep(0.08, 0.3, rough)) : 0.0;
  vec3 refl = mix(sky, bankCol, bank);
  vec3 Hh = normalize(L + V); float nh = max(dot(N, Hh), 0.0), pw = 2.0/(rough*rough) - 2.0;
  vec3 spec = uSunCol * uSunI * pow(nh, pw) * (pw + 8.0)/25.0 * fres * 4.0 * smoothstep(-0.02, 0.06, L.y) * (1.0 - bank);
  // the body: silt-coloured in the shallows, dark in the deep; light passing through the wave crests toward the sun
  float k1 = 1.0 - exp(-max(depth, 0.0)*0.55);
  vec3 body = mix(uShallow, uDeep, k1) * (uSkyH*0.6 + uSunCol*lit*0.8);
  float sss = pow(max(dot(-V, vec3(L.x, 0.0, L.z) * 0.9 + vec3(0.0, -0.3, 0.0)), 0.0), 3.0) * clamp(dot(gw, normalize(L.xz + 1e-4))*2.5 + 0.3, 0.0, 1.0);
  body += uShallow * uSunCol * uSunI * sss * 0.35 * smoothstep(0.0, 0.2, L.y) * k1;
  vec3 ldif, lspc; lamps(N, V, ldif, lspc);
  body += mix(uShallow, uDeep, k1*0.5) * ldif;
  spec += lspc * (0.3 + fres*2.0);
  float ab = 1.0 - exp(-max(depth, 0.0)*1.6);           // how much the bed is hidden
  float A = fres + (1.0 - fres)*ab;
  vec3 col = (body*ab*(1.0 - fres) + refl*fres) / max(A, 1e-3) + spec / max(A, 0.2);
  // foam: lapping lines along the shore and churn in the wake
  float fn = vn(xz*1.6 + fl*uTime*1.2) * vn(xz*0.6 - uTime*0.1);
  float lap = smoothstep(0.55, 1.0, sin(depth*9.0 - uTime*1.6 + fn*3.0)) * (1.0 - smoothstep(0.05, 0.45, depth));
  float foam = (1.0 - smoothstep(0.02, 0.18, depth)) * smoothstep(0.2, 0.5, fn) + lap*0.7*smoothstep(0.15, 0.45, fn)
             + wake * smoothstep(0.35, 0.6, fn) * smoothstep(1.2*uWake.z + 3.0, 1.0, wd);
  foam = clamp(foam, 0.0, 0.85) * (1.0 - smoothstep(60.0, 220.0, dist));
  col = mix(col, vec3(0.92, 0.9, 0.84)*(0.06 + 0.9*lit) + ldif*0.8, foam); A = max(A, foam);
  gl_FragColor = vec4(col, A * smoothstep(-0.05, 0.08, depth));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// spec: { level, shallow: [r,g,b], deep: [r,g,b], flow: glsl defining vec2 flowAt(vec2 xz) (m/s), current(x, z, out) }
const _t = new THREE.Vector3();
export function createWater(scene, terrain, spec) {
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uLevel: { value: spec.level }, uSunI: { value: 1 }, uDay: { value: 1 }, uWin: { value: (terrain.NT / 2 - 64) * CELL },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyZ: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color(...spec.shallow) }, uDeep: { value: new THREE.Color(...spec.deep) }, uBank: { value: new THREE.Color(...(spec.bank || [0.34, 0.27, 0.15])) }, uWake: { value: new THREE.Vector4() },
    uHM: { value: null }, uNT: { value: terrain.NT },
    uSpP: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uSpD: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uSpC: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uSpR: { value: [0, 1, 2].map(() => new THREE.Vector2(1, 2)) },
  }]);
  U.uHM.value = terrain.hmTex;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG(spec.flow), uniforms: U, transparent: true, fog: true, depthWrite: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = spec.level; mesh.renderOrder = 1; mesh.receiveShadow = false; scene.add(mesh);
  return {
    mesh, level: spec.level, current: spec.current,
    // spots: up to three THREE.SpotLights that should light the water (switched-off ones are skipped)
    update(t, sun, sunCol, sunI, day, skyZ, skyH, wake, spots) {
      let n = 0;
      for (const sp of spots || []) {
        if (n > 2 || !sp || sp.intensity <= 0 || !sp.visible) continue;
        sp.getWorldPosition(U.uSpP.value[n]); sp.target.getWorldPosition(_t);
        U.uSpD.value[n].copy(_t).sub(U.uSpP.value[n]).normalize();
        U.uSpC.value[n].set(sp.color.r * sp.intensity, sp.color.g * sp.intensity, sp.color.b * sp.intensity, Math.cos(sp.angle));
        U.uSpR.value[n].set(sp.distance || 100, sp.decay); n++;
      }
      for (; n < 3; n++) U.uSpC.value[n].w = 0;
      U.uTime.value = t; U.uSun.value.copy(sun); U.uSunCol.value.copy(sunCol); U.uSunI.value = sunI; U.uDay.value = day;
      U.uSkyZ.value.copy(skyZ); U.uSkyH.value.copy(skyH);
      if (wake) U.uWake.value.set(wake.x, wake.z, wake.speed, wake.on ? 1 : 0); else U.uWake.value.w = 0;
    },
    dispose() { scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); },
  };
}
