// Planet surfaces: the lander comes down, flies and hops across the land, and you step out and walk.
// Each world has its own gravity, air, wind and day length; the sun's place in the sky comes from where you
// landed and how far the planet has turned. Units are metres.
import * as THREE from 'three';
import { MAT, makeMaterials, label } from './parts.js';
import { NOISE } from './shaders.js';
import { fbm, ss, createPool, createTerrain, createCover, createScatter, treeModels, leafMaterial, rockModels, shardModels, windify, bark } from './terrain.js';
import { FIELDS, FORDS, clearOf as clearOfF, HANGAR, MAST, FOUNDRY, FORT, AMPHI, RIVER, GROUND, GRAND, SALT, OBS, CRATER, SCOPE, T_FY, E_AY, A_GY, A_BY, A_0, K_0, K_SY } from './fields.js';

const BOUND = 6000;
import { buildLander, createLanderSim, poseLander, FEET } from './lander.js';
import { buildAstronaut, poseAstronaut, seatAstronaut } from './astronaut.js';
import { buildRover, createRoverSim, poseRover, SEAT } from './rover.js';
import { buildCrawler, poseCrawler, CSEATS, CEYE, CRAWLER_HW, CRAWLER_HL } from './crawler.js';
import { createWater } from './water.js';
import { ATMO, installAtmosphere } from './atmosphere.js';
import { motes as fxMotes, flames, plume, lightLevel } from './fx.js';
import { livePlace } from './content.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { ach } from './achievements.js';
// fast raycasts against the buildings' real geometry (the third-person camera stops in front of walls)
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
let skyList = null; const skyDiscs = [], _kd = new THREE.Vector3(), _kl = new THREE.Vector3(), _km = new THREE.Matrix4();
// a ring round the world you stand on (Cosmos), seen from the ground: the view ray from the site (one radius up the y
// axis from the planet's centre) meets the equator's plane (normal uRingN, the spin axis in the site's frame) at some
// distance; the ring is there if that point lies between its inner and outer radius (uRingR, in planet radii).
// Returns x: how much of what is behind it the ring hides (thin rings hide more seen edge-on), y: how far along the
// ray it is crossed (planet radii, 1e9 if not), z: the radius where it is crossed. The sky dome draws the ring with
// it, and the moons and worlds on the sky use it to be hidden behind the ring (a moon nearer than the crossing is not)
const RING_GLSL = `uniform vec3 uRingN; uniform vec2 uRingR;
vec3 ringHit(vec3 d){
  float dn = dot(d, uRingN); if (abs(dn) < 1e-4) return vec3(0.0, 1e9, 0.0);
  float t = -uRingN.y / dn; if (t <= 0.0) return vec3(0.0, 1e9, 0.0);
  float r = length(vec3(0.0, 1.0, 0.0) + t*d);
  if (r < uRingR.x || r > uRingR.y) return vec3(0.0, 1e9, r);
  float u = (r - uRingR.x) / (uRingR.y - uRingR.x);
  float dens = (0.6 + 0.25*sin(u*71.0)*sin(u*23.0) + 0.15*sin(u*157.0)) * mix(0.55, 1.0, smoothstep(0.1, 0.45, u)); // ringlets; the inner ring is thinner
  dens *= smoothstep(0.0, 0.03, u) * smoothstep(1.0, 0.95, u) * (1.0 - 0.9*smoothstep(0.03, 0.0, abs(u - 0.62))); // soft edges and one clear gap (where the ring seen from space has it)
  return vec3(1.0 - exp(-0.55*dens / max(abs(dn), 0.03)), t, r);
}`;
// a world in the sky: a camera-facing quad drawn as a lit sphere (and a ring round it for Cosmos), at the far plane
function skyDisc() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uL: { value: new THREE.Vector3(0, 0, 1) }, uA: { value: 1 }, uRing: { value: 0 }, uRingIn: { value: 0 }, uRingOut: { value: 0 }, uMoon: { value: 0 }, uSeed: { value: 0 }, uLump: { value: 0 }, uMaria: { value: 0 }, uIce: { value: 0 },
      uRingOn: { value: 0 }, uRingN: { value: new THREE.Vector3(0, 1, 0) }, uRingR: { value: new THREE.Vector2(1, 1) }, uDist: { value: 1e9 } },
    vertexShader: `varying vec2 vP; varying vec3 vD; void main(){ vP = position.xy; vD = (modelMatrix*vec4(position,1.0)).xyz - cameraPosition; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uCol, uL; uniform float uA, uRing, uRingIn, uRingOut, uMoon, uSeed, uLump, uMaria, uIce, uRingOn, uDist; varying vec2 vP; varying vec3 vD;
      ${RING_GLSL}
      // behind the home world's ring: seen through it, dimmed as much as the ring hides (a moon nearer than the ring is not)
      float behindRing(){ if (uRingOn < 0.5) return 1.0; vec3 rh = ringHit(normalize(vD)); return rh.y < uDist ? 1.0 - rh.x : 1.0; }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        if (uMoon > 0.5) { // a moon: grey regolith, craters and maria, a lumpy outline for the small ones, lit to its phase
          vec2 p = vP * (1.0 + 0.45*uLump); float an = atan(p.y, p.x); vec2 ca = vec2(cos(an), sin(an));
          float edge = 1.0 + uLump*((n2(ca*1.3 + uSeed) - 0.5)*1.5 + (n2(ca*3.1 + uSeed*1.7) - 0.5)*0.5);
          vec2 q = p / edge; float r2 = dot(q,q); if (r2 > 1.0) discard;
          vec3 n = vec3(q, sqrt(1.0-r2)); vec3 L = normalize(uL); float mu0 = max(dot(n,L), 0.0);
          float lit = mix(mu0, 2.0*mu0/(mu0+n.z+0.08), 0.55);
          vec2 u = q*1.0 + uSeed;
          float alb = 0.8 + 0.3*n2(u*3.0) + 0.12*n2(u*9.0);
          alb *= 1.0 - 0.75*uMaria*smoothstep(0.5, 0.6, n2(u*1.8 + 7.0)*0.7 + n2(u*4.0)*0.3); // dark plains
          float cr = n2(u*7.0 + 3.0); alb *= 1.0 - 0.18*smoothstep(0.7, 0.85, cr) + 0.12*smoothstep(0.62, 0.7, cr)*(1.0 - smoothstep(0.7, 0.78, cr)); // craters: dark floors, bright rims
          alb *= 1.0 - 0.4*uIce*(1.0 - smoothstep(0.0, 0.03, abs(n2(u*5.0) - 0.5)));
          vec3 col = uCol * alb * lit * 0.95 + uCol * 0.006;
          gl_FragColor = vec4(col, smoothstep(1.0, 0.94, r2) * uA * behindRing());
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float sc = uRing > 0.5 ? 2.9 : 1.0; vec2 p = vP * sc; float r2 = dot(p,p);
        vec4 c = vec4(0.0);
        if (r2 < 1.0) {
          vec3 n = vec3(p, sqrt(1.0-r2)); vec3 L = normalize(uL);
          float lit = smoothstep(-0.08, 0.25, dot(n, L));
          float band = 0.85 + 0.15*n2(vec2(p.x*3.0, p.y*9.0)) + 0.1*n2(p*7.0);
          vec3 base = uCol * uCol * 1.6; // deeper colour than the air tint alone
          vec3 col = base * band * (0.015 + 0.42*lit) + uCol * pow(1.0-n.z, 3.0) * 0.22 * lit; // the bright limb of its air
          c = vec4(col, smoothstep(1.0, 0.97, r2));
        }
        if (uRing > 0.5) { // the ring, seen tilted: an ellipse round the disc, hidden behind it on the far side
          vec2 q = vec2(vP.x*2.9, vP.y*2.9/0.32); float rr = length(q);
          float band = smoothstep(uRingIn*2.9, uRingIn*2.9+0.05, rr) * smoothstep(uRingOut*2.9, uRingOut*2.9-0.05, rr);
          float front = step(0.0, -vP.y) + step(1.0, r2);
          float a = band * (0.55 + 0.35*sin(rr*40.0)) * min(front, 1.0);
          vec3 rc = vec3(0.86,0.84,0.8) * 0.4 * (0.25 + 0.75*clamp(uL.z*0.5+0.6, 0.0, 1.0));
          c.rgb = mix(c.rgb, rc, a * (1.0 - c.a*step(0.0, vP.y))); c.a = max(c.a, a);
        }
        gl_FragColor = vec4(c.rgb, c.a * uA * behindRing());
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false }));
  m.renderOrder = -1; m.frustumCulled = false; return m;
}
const _dbs = new THREE.Vector2(), _sl = new THREE.Vector3(), _sf = new THREE.Vector3(), _sc = new THREE.Vector3(), _su = new THREE.Vector3(), _sv = new THREE.Vector3();
import { createWeather, createRain, canRain, createStars, GALAXY_N, GALAXY_CORE } from './weather.js';
import { createMeteors } from './sky.js';
import { createKit } from './buildings/kit.js';
import { BUILD } from './buildings/index.js';
installAtmosphere();
export { buildLander };


export const WORLDS = {
  technova: { ...FIELDS.technova,
    name: 'Technova', g: 0.62, wind: 0.12, windDir: [0.8, -0.6], drag: 0.03, dust: 0.7, dustCol: [0.34, 0.32, 0.31], stormCol: [0.46, 0.36, 0.27],
    sky: { dayZen: 0x090d16, dayHor: 0x60636a, setHor: 0x8c5c3e, nightZen: 0x010103, nightHor: 0x0a0b10, sunCol: [1.0, 0.96, 0.9], sunI: 3.0, haze: 0.35, stars: 0.55, clouds: 0, ring: 0, aurora: 0, sun: [-0.45, 0.42, -0.78] },
    fog: 0.00016, hemi: [0x6a7080, 0x2a2622, 0.55], expo: 1.0,
    glsl: /* glsl */`
float relief(vec2 p, vec3 m){ return fb2(p*0.7, 3)*0.35 + vn2(p*3.1)*0.06; }
vec3 albedo(vec3 p, vec3 n, vec3 m, float dist, inout float rough){
  float slope = 1.0 - n.y, hf = 1.0 - smoothstep(60.0, 300.0, dist);
  float macro = fb2(p.xz*0.0025, 4), meso = fb2(p.xz*0.03, 4), micro = mix(0.5, fb2(p.xz*0.6, 3), hf);
  vec3 c = mix(vec3(0.045,0.044,0.047), vec3(0.13,0.125,0.13), smoothstep(0.3,0.75,meso));
  c = mix(c, vec3(0.26,0.12,0.06), smoothstep(0.52,0.7,macro)*0.85*(1.0-smoothstep(0.2,0.4,slope)));
  float strata = 0.5+0.5*sin(p.y*1.1 + meso*5.0);
  c = mix(c, mix(vec3(0.045,0.045,0.05), vec3(0.24,0.22,0.2), strata*strata), smoothstep(0.22,0.45,slope));
  float vein = 1.0 - smoothstep(0.0, 0.012, abs(fb2(p.xz*0.01+3.0,4)-0.5));
  c = mix(c, vec3(0.6,0.44,0.22), vein*0.75);
  c = mix(c, vec3(0.22,0.21,0.2), smoothstep(0.9,0.99,n.y)*smoothstep(0.55,0.75,fb2(p.xz*0.015+7.0,3))*0.35);
  c = mix(c, vec3(0.15,0.15,0.155)*(0.9+0.2*vn2(p.xz*0.5)), m.x);
  c *= 0.78 + 0.44*micro;
  rough = mix(0.93, 0.55, vein) * (1.0 - m.x*0.15);
  return c;
}`,
  },
  ekatva: { ...FIELDS.ekatva,
    name: 'Ekatva', g: 1.08, wind: 0.55, windDir: [0.9, 0.44], drag: 0.2, dust: 0.25, dustCol: [0.6, 0.45, 0.25],
    sky: { dayZen: 0x56637a, dayHor: 0xe2ad78, setHor: 0xe8683a, nightZen: 0x04060c, nightHor: 0x17141c, sunCol: [1.0, 0.82, 0.58], sunI: 2.8, stars: 0, clouds: 0.6, ring: 0, aurora: 0, sun: [-0.55, 0.28, -0.79] },
    fog: 0.00034, hemi: [0xd8b088, 0x3a2016, 0.75], expo: 1.0, water: -12,
    // the river flows south along its bed; the silt seas are still
    waterSpec: { level: -12, shallow: [0.30, 0.29, 0.17], deep: [0.02, 0.055, 0.05],
      current(x, z, out) { const rx = RIVER(z), d = Math.abs(x - rx), near = 1 - Math.min(1, Math.max(0, (d - 20) / 35)); const dx = (70 / 260) * Math.cos(z / 260) + (380 / 1500) * Math.cos(z / 1500 + 1); const l = Math.hypot(dx, 1); return out.set((dx / l) * 1.3 * near, 0, (1 / l) * 1.3 * near); },
      flow: `vec2 flowAt(vec2 p){ float z = p.y; float rx = 175.0 + 70.0*sin(z/260.0) + 380.0*(sin(z/1500.0+1.0) - sin(1.0));
        float dx = 70.0/260.0*cos(z/260.0) + 380.0/1500.0*cos(z/1500.0+1.0);
        return normalize(vec2(dx, 1.0)) * 1.3 * (1.0 - smoothstep(20.0, 55.0, abs(p.x - rx))); }` },
    glsl: /* glsl */`
float relief(vec2 p, vec3 m){ return fb2(p*0.45, 3)*0.25*(1.0-m.y*0.6) + vn2(p*2.5)*0.05; }
vec3 albedo(vec3 p, vec3 n, vec3 m, float dist, inout float rough){
  float slope = 1.0 - n.y, hf = 1.0 - smoothstep(60.0, 300.0, dist);
  float macro = fb2(p.xz*0.0025, 4), meso = fb2(p.xz*0.03, 4), micro = mix(0.5, fb2(p.xz*0.6, 3), hf);
  vec3 grass = mix(vec3(0.42,0.27,0.07), vec3(0.6,0.42,0.14), smoothstep(0.3,0.75,meso));
  grass = mix(grass, vec3(0.36,0.25,0.08), smoothstep(0.5,0.8,macro)*0.5);
  // the field is not one colour: rusty patches, olive hollows, clumps that show from a distance
  float fpatch = fb2(p.xz*0.007 + 11.0, 3);
  grass = mix(grass, vec3(0.5,0.21,0.07), smoothstep(0.56,0.74,fpatch)*0.55);
  grass = mix(grass, vec3(0.34,0.29,0.11), smoothstep(0.42,0.26,fpatch)*0.5);
  float clump = fb2(p.xz*0.33, 2), mid = smoothstep(25.0, 60.0, dist) * (1.0 - smoothstep(400.0, 1400.0, dist));
  grass *= mix(1.0, 0.7 + 0.55*clump, mid);
  // under the near grass: soil in the blades' shade
  grass *= 1.0 - 0.5*(1.0 - smoothstep(GRASS_R * 0.75, GRASS_R * 1.1, dist)); // the soil in the shade of the blades: gaps read as depth, not bare floor
  // fine texture near you: short grass and stems between the tufts, so the ground never reads as flat paint
  float near = 1.0 - smoothstep(15.0, 70.0, dist);
  grass *= mix(1.0, 0.72 + 0.56*vn2(p.xz*vec2(7.0, 2.3))*vn2(p.xz*vec2(2.1, 6.3) + 4.0) + 0.12*vn2(p.xz*18.0), near);
  // under the trees: fallen leaves, rust and gold, speckled
  float lv = vn2(p.xz*3.2) * 0.6 + vn2(p.xz*11.0) * 0.4;
  vec3 litter = mix(vec3(0.3,0.1,0.035), vec3(0.62,0.3,0.08), lv) * (0.75 + 0.35*meso);
  litter = mix(litter, vec3(0.7,0.5,0.14), smoothstep(0.7, 0.9, vn2(p.xz*6.0 + 9.0))*0.6*near);
  vec3 c = mix(grass, litter, m.x*0.9);
  c = mix(c, vec3(0.64,0.46,0.31)*(0.9+0.2*micro), m.y);
  float strata = 0.5+0.5*sin(p.y*0.8+meso*4.0);
  c = mix(c, mix(vec3(0.44,0.31,0.22), vec3(0.66,0.5,0.36), strata), smoothstep(0.3,0.55,slope));
  c = mix(c, vec3(0.27,0.24,0.16), m.z);
  float snow = smoothstep(190.0,250.0,p.y+meso*50.0)*smoothstep(0.65,0.35,slope);
  c = mix(c, vec3(0.92,0.92,0.9), snow);
  c *= 0.82 + 0.36*micro;
  rough = mix(0.9, 0.45, m.z) * mix(1.0, 0.7, snow);
  return c;
}`,
  },
  arena: { ...FIELDS.arena,
    name: 'The Arena', g: 0.94, wind: 0.75, windDir: [-0.7, 0.7], drag: 0.17, dust: 0.12, dustCol: [0.5, 0.45, 0.3],
    sky: { dayZen: 0x2c6cc8, dayHor: 0xd6e4e2, setHor: 0xff7a3a, nightZen: 0x060a1c, nightHor: 0x1e1426, sunCol: [1.0, 0.86, 0.66], sunI: 2.6, stars: 0.1, clouds: 0.5, ring: 0, aurora: 0.6, sun: [0.75, 0.08, -0.65] },
    fog: 0.00022, hemi: [0x8aa8e0, 0x2a3a12, 0.85], expo: 1.0,
    glsl: /* glsl */`
float relief(vec2 p, vec3 m){ return (fb2(p*0.5,3)*0.18 + vn2(p*2.8)*0.04)*(1.0-m.y); }
vec3 albedo(vec3 p, vec3 n, vec3 m, float dist, inout float rough){
  float slope = 1.0 - n.y, hf = 1.0 - smoothstep(60.0, 300.0, dist);
  float macro = fb2(p.xz*0.0025, 4), meso = fb2(p.xz*0.03, 4), micro = mix(0.5, fb2(p.xz*0.6, 3), hf);
  vec3 c = mix(vec3(0.10,0.34,0.06), vec3(0.30,0.5,0.08), smoothstep(0.3,0.75,meso));
  c = mix(c, vec3(0.5,0.55,0.1), smoothstep(0.6,0.8,macro)*0.5);
  float fpatch = fb2(p.xz*0.007 + 11.0, 3);
  c = mix(c, vec3(0.06,0.24,0.05), smoothstep(0.42,0.26,fpatch)*0.5);
  float clump = fb2(p.xz*0.33, 2), mid = smoothstep(25.0, 60.0, dist) * (1.0 - smoothstep(400.0, 1400.0, dist));
  c *= mix(1.0, 0.72 + 0.5*clump, mid);
  c *= 1.0 - 0.5*(1.0 - smoothstep(GRASS_R * 0.75, GRASS_R * 1.1, dist))*(1.0 - m.y)*(1.0 - m.z);
  float hue = fb2(p.xz*0.0022+40.0,3);
  vec3 fl = mix(vec3(0.95,0.40,0.04), vec3(0.86,0.07,0.2), smoothstep(0.42,0.56,hue));
  fl = mix(fl, vec3(0.98,0.76,0.08), smoothstep(0.62,0.7,hue));
  fl = mix(fl, vec3(0.62,0.1,0.5), smoothstep(0.34,0.26,hue));
  float speck = mix(0.7, smoothstep(0.35,0.65,fb2(p.xz*0.9,2)), hf);
  // flower meadows: vivid close by, softening with distance (from the air they would read as paint blotches)
  c = mix(c, fl, m.x*(0.45+0.5*speck)*(1.0 - 0.6*smoothstep(150.0, 1200.0, dist)));
  float stripe = step(0.5, fract(p.x/7.0));
  c = mix(c, mix(vec3(0.13,0.42,0.08), vec3(0.18,0.5,0.1), stripe), m.y);
  c = mix(c, vec3(0.9,0.88,0.83)*(0.92+0.08*meso), m.z);
  c = mix(c, mix(vec3(0.45,0.26,0.17), vec3(0.62,0.42,0.3), 0.5+0.5*sin(p.y*0.9)), smoothstep(0.3,0.55,slope));
  c = mix(c, vec3(0.94,0.94,0.96), smoothstep(270.0,330.0,p.y+meso*40.0)*smoothstep(0.65,0.35,slope));
  c *= 0.82 + 0.36*micro;
  rough = mix(0.88, 0.6, m.z);
  return c;
}`,
  },
  cosmos: { ...FIELDS.cosmos,
    name: 'Cosmos', g: 0.24, wind: 0.0, windDir: [1, 0], drag: 0.0, dust: 0.0, dustCol: [0.8, 0.85, 0.9],
    sky: { dayZen: 0x010204, dayHor: 0x101a2c, setHor: 0x1a2438, nightZen: 0x000001, nightHor: 0x05080e, sunCol: [0.9, 0.95, 1.0], sunI: 2.6, haze: 0.0, stars: 1.0, clouds: 0, ring: 1, aurora: 0, sun: [-0.7, 0.16, -0.7] },
    fog: 0.00008, hemi: [0x5a7aa8, 0x1a2030, 0.5], expo: 1.0,
    glsl: /* glsl */`
float relief(vec2 p, vec3 m){ return fb2(p*0.35,3)*0.2 + vn2(p*2.2)*0.04 + m.x*fb2(p*1.2,3)*0.2; }
vec3 albedo(vec3 p, vec3 n, vec3 m, float dist, inout float rough){
  float slope = 1.0 - n.y, hf = 1.0 - smoothstep(60.0, 300.0, dist);
  float meso = fb2(p.xz*0.03, 4), micro = mix(0.5, fb2(p.xz*0.6, 3), hf);
  vec3 c = mix(vec3(0.56,0.63,0.72), vec3(0.8,0.83,0.87), smoothstep(0.3,0.75,meso));
  float k = abs(fb2(p.xz*0.008,4)-0.5); c = mix(c, vec3(0.2,0.36,0.56), (1.0 - smoothstep(0.002, 0.01, k))*0.85);
  float k2 = abs(fb2(p.xz*0.03+5.0,3)-0.5); c = mix(c, vec3(0.42,0.55,0.7), (1.0-smoothstep(0.003,0.012,k2))*0.5*hf);
  float rock = max(m.x, smoothstep(0.3,0.55,slope));
  c = mix(c, vec3(0.16,0.15,0.145)*(0.8+0.4*meso), rock*0.9);
  c = mix(c, vec3(0.52,0.62,0.74), m.y*0.45);
  c *= 0.86 + 0.28*micro;
  rough = mix(0.32, 0.92, rock);
  return c;
}`,
  },
};
const clearOf = (W, x, z) => clearOfF(W, x, z);

// ---------- sky, with day, sunset and night ----------
const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`;
const SKY_FRAG = `
uniform vec3 uDZ, uDH, uSH, uNZ, uNH, uSun, uSunCol, uDustCol; uniform float uStars, uClouds, uRing, uAurora, uTime, uHaze, uCover, uOvercast, uDust, uFlash, uMist, uRain; uniform vec2 uWind; uniform vec3 uFog;
varying vec3 vDir;
${RING_GLSL}
${NOISE}
// Henyey-Greenstein: how much light the air scatters toward you at an angle from the sun
float hg(float c, float g){ float g2 = g*g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0*g*c, 1.5)); }
// the Milky Way: a faint band round a tilted great circle, clumpy, brightest toward its core, split by a dusty rift
vec3 milkyWay(vec3 d){
  vec3 gn = normalize(vec3(${GALAXY_N.join(',')})), core = normalize(vec3(${GALAXY_CORE.join(',')}));
  vec3 ga = normalize(cross(gn, vec3(0.0,1.0,0.0))), gb = cross(gn, ga);
  float lat = dot(d, gn), lon = atan(dot(d, gb), dot(d, ga));
  float k = max(dot(d, core), 0.0), kc = k*k*k;
  float w = 0.085 + 0.045*snoise(vec3(lon*1.7, 0.5, 3.0)) + 0.1*kc;
  float off = 0.03*snoise(vec3(lon*1.1, 7.0, 1.0)); // the band wanders a little off its circle
  float band = exp(-pow((lat - off)/w, 2.0));
  if (band < 0.01) return vec3(0.0);
  float cl = f01(d*6.0 + 11.0, 4), fine = f01(d*22.0, 2);
  float mw = band * (0.25 + 1.1*cl*cl) * (0.75 + 0.5*fine);
  // the dark rift: a lane of dust down one side of the band, broken and uneven
  float rc = off + 0.018 + 0.02*snoise(vec3(lon*2.3, 2.0, 5.0));
  float rift = exp(-pow((lat - rc)/(0.014 + 0.02*f01(d*5.0 + 3.0, 2)), 2.0)) * smoothstep(-0.5, 0.4, sin(lon*0.9 + 1.2));
  mw *= 1.0 - 0.8*rift*smoothstep(0.25, 0.6, f01(d*14.0 + 5.0, 2));
  mw *= 1.0 + 2.2*kc; // the bright bulge round the core
  return mix(vec3(0.7, 0.76, 0.92), vec3(0.98, 0.88, 0.74), clamp(kc*1.3, 0.0, 1.0)) * mw;
}
// aurora curtains: two sheets hanging toward the pole, folding and drifting; green below, a faint red-violet top
vec3 aurora(vec3 d, float t){
  float lon = atan(d.x, -d.z), y = d.y; vec3 acc = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float fi = float(i), x = lon*(2.0 + fi*0.8) + fi*2.3;
    // where along the sheet this is: the sheet snakes back and forth, and where it turns we see it edge-on, bright
    float fx = x + 1.25*snoise(vec3(x*0.6, fi*5.0, t*0.022)) + 0.3*snoise(vec3(x*1.8, fi*3.0 + 2.0, t*0.05));
    float x2 = x + 0.02, fx2 = x2 + 1.25*snoise(vec3(x2*0.6, fi*5.0, t*0.022)) + 0.3*snoise(vec3(x2*1.8, fi*3.0 + 2.0, t*0.05));
    float fold = clamp(0.5/(abs(fx2 - fx)/0.02 + 0.2), 0.3, 2.2);
    float base = 0.04 + 0.11*f01(vec3(fx*0.5, fi*7.0 + 1.0, t*0.018), 2) + fi*0.03;
    float top = base + 0.08 + 0.34*f01(vec3(fx*0.4, fi*9.0 + 4.0, t*0.013), 2);
    float h = (y - base)/(top - base);
    if (h < -0.2 || h > 1.5) continue;
    float prof = smoothstep(-0.06, 0.03, h) * (0.25 + 0.75*exp(-max(h, 0.0)*2.6)) * (1.0 - smoothstep(0.75, 1.45, h));
    float rays = 0.35 + 1.0*pow(f01(vec3(fx*15.0, fi*11.0, t*0.18), 2), 1.8); // fine vertical rays
    float lit = smoothstep(0.28, 0.66, f01(vec3(fx*0.7, fi*13.0, t*0.035), 2)); // some lengths glow, others fade out
    vec3 col = mix(vec3(0.1, 1.0, 0.42), vec3(0.55, 0.22, 0.65), smoothstep(0.5, 1.2, h));
    col = mix(col, vec3(0.9, 0.25, 0.32), smoothstep(0.95, 1.4, h)*0.5);
    acc += col * prof * rays * lit * fold * (1.0 - fi*0.4);
  }
  return acc * smoothstep(0.45, -0.35, d.z) * (0.55 + 0.45*f01(vec3(lon*1.2, 4.0, t*0.01), 2));
}
void main(){
  vec3 d = normalize(vDir); float y = d.y, yy = clamp(y, 0.0, 1.0); vec3 s = normalize(uSun);
  float day = smoothstep(-0.08, 0.3, s.y), set = smoothstep(-0.2, 0.0, s.y)*(1.0 - smoothstep(0.06, 0.42, s.y));
  vec3 zen = mix(uNZ, uDZ, day), hor = mix(uNH, uDH, day);
  float cosT = dot(d, s);
  float toward = pow(max(dot(normalize(d.xz + 1e-4), normalize(s.xz + 1e-4)), 0.0), 2.0);
  hor = mix(hor, uSH, set*(0.3 + 0.7*toward));
  // more air toward the horizon: the sky pales and brightens there
  vec3 c = mix(hor, zen, pow(yy, 0.45));
  c += hor * 0.22 * exp(-yy * 12.0) * (0.3 + 0.7*day);
  // the glow round the sun (forward scattering), wider low in the sky where the air is thick
  float vis = smoothstep(-0.14, 0.03, s.y);
  c += uSunCol * (hg(cosT, 0.8) * 0.5 + hg(cosT, 0.35) * 0.35) * uHaze * vis * (0.25 + 0.75*day + set) * (0.6 + 0.4*exp(-yy*3.0));
  // at sunset the low sky on the sun's side burns orange
  c = mix(c, uSH * 1.15, set * toward * exp(-yy * 3.5) * 0.65);
  // the starlight between the stars: the Milky Way (the stars themselves are points behind this dome)
  float st = clamp((uStars + (1.0 - day)*0.9) * (1.0 - (1.0 - uStars)*smoothstep(-0.12, 0.02, s.y)) * (1.0 - uOvercast) * (1.0 - uDust) * (1.0 - 0.6*uMist), 0.0, 1.0);
  if (st > 0.02 && y > -0.02) c += milkyWay(d) * 0.022 * st * st * smoothstep(-0.02, 0.2, y) * (1.0 - 0.5*smoothstep(0.0, 0.6, uHaze)*exp(-yy*5.0));
  // the ring round this world (Cosmos), where the view ray crosses it
  vec3 rh = uRing > 0.0 && y > -0.03 ? ringHit(d) : vec3(0.0, 1e9, 0.0);
  // the disc (behind the ring, it shines through it)
  c += uSunCol * smoothstep(0.99955, 0.9997, cosT) * 30.0 * smoothstep(-0.03, 0.01, y) * (1.0 - rh.x);
  float alpha = 1.0 - smoothstep(-0.03, 0.01, y); // how much of the stars behind is hidden: the ground, and cloud
  c = mix(c, hor*0.5, smoothstep(0.0, -0.25, y));
  // the weather: a grey overcast flattens the sky and hides the sun; blown dust turns it brown; mist pales the low sky
  vec3 grey = mix(hor, vec3(dot(hor, vec3(0.3, 0.55, 0.15))), 0.85) * (0.5 + 0.3*day) * (0.88 + 0.12*yy) * (1.0 - 0.3*uOvercast*uOvercast) * (1.0 - 0.3*uRain);
  c = mix(c, grey, uOvercast*0.92);
  if (uDust > 0.01) { // a storm: brown, thick at the horizon, swirling
    vec3 q = vec3(d.x*2.2 + uWind.x*12.0, y*5.0 - uTime*0.01, d.z*2.2 + uWind.y*12.0);
    vec3 wq3 = vec3(snoise(q*0.5 + 3.0), snoise(q*0.5 + 8.0 + uTime*0.03), snoise(q*0.5 + 13.0));
    float sw = f01(q*vec3(1.0, 1.8, 1.0) + 0.45*wq3, 4); // billows of dust rolling on the wind
    vec3 dc = uDustCol * (0.06 + 0.94*day) * (1.2 - 0.5*yy) * (0.62 + 0.7*sw) * mix(vec3(1.0), vec3(1.05, 0.95, 0.82), sw);
    c = mix(c, dc, uDust * (0.75 + 0.25*exp(-yy*4.0)));
  }
  c = mix(c, vec3(0.74, 0.74, 0.72)*(0.1 + 0.9*day)*(0.85 + 0.15*day), uMist*exp(-yy*7.0)*0.75);
  if (uClouds > 0.0 && y > 0.0) {
    float sl = 0.035 + 0.965*smoothstep(-0.12, 0.12, s.y);
    vec2 pl = d.xz/(y + 0.12);
    vec3 litC = mix(vec3(1.0, 0.97, 0.93), uSunCol, 0.35) * (0.95 + 0.25*day) * (1.0 - 0.5*uOvercast);
    // high, thin streaks of ice cloud, combed out by the wind (only when the sky is not closed over)
    vec2 hv = pl*0.45 + uWind*0.6; hv = vec2(hv.x*0.8 + hv.y*0.6, -hv.x*0.6 + hv.y*0.8) * vec2(0.35, 2.4);
    float ci = CQ < 1 ? 0.0 : smoothstep(0.58, 0.9, f01(vec3(hv, 9.0 + uTime*0.002), CQ < 2 ? 3 : 4)) * (1.0 - uOvercast) * (0.25 + 0.5*(1.0 - uCover)) * smoothstep(0.02, 0.2, y);
    c = mix(c, litC * (0.75 + 0.35*pow(max(cosT, 0.0), 6.0)) * sl + uSH*set*0.6, ci * uClouds * 0.55);
    // the main deck: heaped, lopsided shapes (the noise is pushed about by itself), drifting with the wind
    vec2 uv = pl*0.62 + uWind + vec2(uTime*0.0012, uTime*0.0005);
    vec2 wq = CQ < 1 ? vec2(0.0) : vec2(snoise(vec3(uv*0.4, 1.0)), snoise(vec3(uv*0.4 + 5.2, 2.0)));
    vec2 uw = uv + wq*0.22;
    float n = f01(vec3(uw, 3.0 + uTime*0.003), CQ < 1 ? 3 : 4);
    float bil = f01(vec3(uw*3.4 + 7.0, 5.0 + uTime*0.008), CQ < 2 ? 2 : 3); // smaller billows heaped on the big shapes
    float field = n*0.84 + bil*0.24 + (CQ < 2 ? 0.0 : 0.05*snoise(vec3(uw*10.0, 2.0)));
    float lo = mix(0.72, 0.4, pow(uCover, 1.4)), dens = smoothstep(lo, lo + mix(0.07, 0.24, uCover), field);
    float thick = clamp((field - lo)/0.19, 0.0, 1.0); // how deep the cloud is: deep cloud shows a dark base from below
    vec2 toS = normalize(s.xz + 1e-4) * 0.07;
    float nl = f01(vec3(uw + toS, 3.0 + uTime*0.003), CQ < 1 ? 2 : (CQ < 2 ? 3 : 4))*0.84 + bil*0.24;
    float lit = clamp(0.5 + (field - nl)*5.0, 0.0, 1.0); // the sunward side of each heap is lit
    vec3 baseC = mix(hor, zen, 0.3) * mix(vec3(0.55, 0.57, 0.63), vec3(0.36, 0.38, 0.43), uRain) * (1.0 - 0.3*uOvercast);
    vec3 cc = mix(litC, baseC, pow(thick, 0.7) * (0.6 + 0.4*(1.0 - lit)));
    cc = mix(cc, litC * 1.12, lit * (1.0 - thick) * 0.6 * day);
    float rim = dens * (1.0 - thick)*(1.0 - thick); // thin edges glow, most of all toward the sun
    cc += uSunCol * rim * (0.3 + 2.4*pow(max(cosT, 0.0), 8.0)) * vis * (1.0 - uOvercast);
    cc = mix(cc, uSH*1.4, set * (0.35 + 0.65*toward) * (1.0 - 0.7*thick) * 0.85);
    cc = mix(cc, grey * (0.8 + 0.35*n - 0.22*thick), uOvercast*0.85); // under a closed deck the clouds run together, soft and grey
    cc += vec3(0.75, 0.8, 1.0) * uFlash * (0.4 + 0.6*dens); // lightning inside the cloud
    cc *= sl;
    cc = mix(cc, mix(hor, grey, uOvercast), (1.0 - smoothstep(0.0, 0.25, y)) * 0.6);
    // at night a cloud is a dark shape against the starlit sky (a little darker than the sky's own glow behind it,
    // faintly paler at its thin edges), not a faint grey sheet
    float nk = (1.0 - smoothstep(-0.16, 0.02, s.y)) * (1.0 - uFlash);
    cc = mix(cc, c * (0.45 + 0.35*(1.0 - thick)) + zen*0.04*rim, nk);
    float k = dens * uClouds * smoothstep(0.0, 0.1, y);
    c = mix(c, cc, k);
    alpha = max(alpha, max(k, ci*uClouds*0.5));
    // rain: grey shafts hang under the cloud toward the horizon
    if (uRain > 0.01) c = mix(c, grey*0.8, uRain * exp(-yy*5.0) * (0.35 + 0.35*snoise(vec3(d.x*5.0 + uWind.x*20.0, d.z*5.0 + uWind.y*20.0, uTime*0.02))));
  }
  // in thick weather the low sky melts into the air over the land (the fog's colour), so the hills do not stand out pale against it
  c = mix(c, uFog, clamp(uOvercast + uMist + uDust, 0.0, 1.0) * exp(-yy*5.0));
  if (rh.x > 0.0) { // the ring: lit by the sun day and night, except where the planet's shadow falls across it; its
    // ice is brighter on the face the sun is on (from the other face only light scattered through it reaches you)
    vec3 hp = vec3(0.0, 1.0, 0.0) + rh.y*d; float hs = dot(hp, s);
    float shade = hs < 0.0 ? smoothstep(0.96, 1.04, length(hp - hs*s)) : 1.0;
    float face = sign(dot(s, uRingN)) == sign(uRingN.y) ? 1.0 : 0.4;
    vec3 rc = vec3(0.86, 0.85, 0.82) * (0.03 + 0.5*shade*face) * (0.9 + 0.1*sin(rh.z*90.0));
    float k = rh.x * smoothstep(-0.03, 0.02, y) * (1.0 - uOvercast);
    c = mix(c, rc, k); alpha = max(alpha, k);
  }
  // only once the sun is well down, never in a low evening sun
  float aur = uAurora * (1.0 - smoothstep(-0.2, -0.06, s.y)) * (1.0 - uOvercast) * (1.0 - alpha);
  if (aur > 0.0 && y > 0.0) c += aurora(d, uTime) * aur * 0.6;
  c += vec3(0.55, 0.6, 0.75) * uFlash * 0.35;
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- props ----------
function stripeTex(a, b, n, w = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = w; const x = c.getContext('2d');
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * w / n, 0, w / n, w); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sandstoneTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#b98462'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const k = 0.85 + Math.random() * 0.25; x.fillStyle = `rgb(${196 * k},${144 * k},${106 * k})`; x.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const std = (o) => new THREE.MeshStandardMaterial(o);
let _dot = null;
function softDot() { if (_dot) return _dot; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (_dot = new THREE.CanvasTexture(c)); }
const box = (g, w, h, d, m, x, y, z, ry = 0) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; g.add(k); return k; };
const cyl = (g, r0, r1, h, m, x, y, z, seg = 24) => { const k = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
const dome = (g, r, m, x, y, z) => { const k = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
const glowM = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
// a lattice tower made of boxes
function lattice(g, x, y, z, w, h, m, step = 8) {
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(g, 0.6, h, 0.6, m, x + sx * w / 2, y + h / 2, z + sz * w / 2);
  for (let k = 0; k < h / step; k++) { const yy = y + k * step + step / 2; for (const r of [0, Math.PI / 2]) { const b = box(g, w * 1.4, 0.3, 0.3, m, x, yy, z, r); b.rotation.z = Math.atan2(step, w) * (k % 2 ? 1 : -1); } }
}

// ---------- features per world. Returns places you can visit; what they say is read live (content.js) ----------
function features(key, W, root, colliders, lamps, at, use, tick) {
  makeMaterials();
  if (BUILD[key]) { const ctx = { root, at, colliders, lamps, ...use }; const kit = createKit(ctx);
    if (key === 'technova' && location.search.includes('stairtest')) import('./buildings/stairtest.js').then((m) => m.default(ctx, kit)); // a test yard of staircases
    return tick().then(() => BUILD[key](ctx, kit, tick)); }
  if (key === 'technova') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(16, 16.5, 0.4, 64), std({ color: 0x2b2c2e, roughness: 0.8 })); pad.position.y = 0.05; pad.receiveShadow = true; root.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(14, 0.25, 6, 64), std({ color: 0xd8d4c8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.27; root.add(ring);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glowM(5, 4, 2.6)); l.position.set(Math.cos(a) * 16.2, 0.35, Math.sin(a) * 16.2); root.add(l); }
    const [hx, hz] = HANGAR, hy = at(hx, hz);
    const hang = new THREE.Group(); hang.position.set(hx, hy, hz); hang.rotation.y = 0.5; root.add(hang);
    box(hang, 40, 16, 30, MAT.hull, 0, 8, 0); box(hang, 26, 12, 0.5, glowM(1.4, 1.2, 0.95), 0, 6, -15.1);
    for (let i = -2; i <= 2; i++) box(hang, 0.6, 16.5, 31, MAT.darkAlu, i * 9, 8.2, 0);
    box(hang, 42, 1.2, 32, MAT.gold, 0, 16.6, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.8), label('THE WORKSHOP', { w: 1024, h: 128, size: 80, color: '#16161a' })); sign.position.set(0, 13.5, -15.3); sign.rotation.y = Math.PI; hang.add(sign);
    colliders.push({ x: hx, z: hz, r: 24, top: hy + 18 });
    for (const [mx, mz, ry] of [[-55, -70, 0.3], [-72, -95, 1.1]]) {
      const g = new THREE.Group(); g.position.set(mx, at(mx, mz), mz); g.rotation.y = ry; root.add(g);
      const m = cyl(g, 3.2, 3.2, 14, MAT.windows, 0, 4.6, 0, 32); m.rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) for (const t of [-1, 1]) cyl(g, 0.25, 0.25, 4, MAT.alu, s * 5, 1.5, t * 2.2, 8);
      colliders.push({ x: mx, z: mz, r: 8, top: at(mx, mz) + 9 });
    }
    for (const [tx, tz] of [[-30, -120], [-22, -128], [-38, -128]]) { const k = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), MAT.white); k.position.set(tx, at(tx, tz) + 4.5, tz); k.castShadow = true; root.add(k); colliders.push({ x: tx, z: tz, r: 4.5, top: at(tx, tz) + 9 }); }
    const [mx, mz] = MAST, my = at(mx, mz);
    for (let i = 0; i < 4; i++) cyl(root, 0.5 - i * 0.08, 0.6 - i * 0.08, 10, MAT.alu, mx, my + 5 + i * 10, mz, 8);
    const db = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 12, 0, Math.PI * 2, 0, 1.0), std({ color: 0xe6e4df, side: THREE.DoubleSide })); db.position.set(mx, my + 42, mz); db.rotation.x = -2.2; root.add(db);
    const bc = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), glowM(8, 0.8, 0.5)); bc.position.set(mx, my + 46, mz); root.add(bc); lamps.push({ m: bc, kind: 'beacon', phase: 0 });
    colliders.push({ x: mx, z: mz, r: 1.2, top: my + 46 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const sx = 40 + i * 12, sz = 40 + j * 10; const p = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 6), MAT.solar); p.position.set(sx, at(sx, sz) + 2.2, sz); p.rotation.x = -0.5; p.castShadow = true; root.add(p); cyl(root, 0.12, 0.12, 2.2, MAT.alu, sx, at(sx, sz) + 1.1, sz, 8); }
    // The Foundry: a tall gantry, a dome hall and a ring of lights, far out on the plain
    const [fx, fz] = FOUNDRY; const F = new THREE.Group(); F.position.set(fx, T_FY, fz); root.add(F);
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(130, 132, 0.6, 96), std({ color: 0x29292b, roughness: 0.85 })); apron.position.y = 0.1; apron.receiveShadow = true; F.add(apron);
    lattice(F, 0, 0, 0, 10, 96, MAT.alu); box(F, 14, 2, 14, MAT.darkAlu, 0, 97, 0);
    cyl(F, 5.5, 5.5, 70, MAT.white, 18, 35, 0, 40); dome(F, 5.5, MAT.white, 18, 70, 0); cyl(F, 5.6, 5.6, 1.2, std({ color: 0xd93a2b, roughness: 0.6 }), 18, 52, 0, 40);
    for (let k = 0; k < 3; k++) box(F, 10, 1.2, 2, MAT.darkAlu, 9, 30 + k * 18, 0);
    const hall = new THREE.Mesh(new THREE.SphereGeometry(42, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), MAT.hull); hall.scale.y = 0.55; hall.position.set(-70, 0, 40); hall.castShadow = hall.receiveShadow = true; F.add(hall);
    box(F, 22, 14, 2, glowM(1.4, 1.2, 0.95), -70, 7, -1.5);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; cyl(F, 0.5, 0.8, 30, MAT.alu, Math.cos(a) * 120, 15, Math.sin(a) * 120, 8); const l = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.5), glowM(8, 7.5, 6.5)); l.position.set(Math.cos(a) * 120, 31, Math.sin(a) * 120); l.lookAt(F.position.clone().setY(T_FY + 31)); F.add(l); }
    for (let k = 0; k < 6; k++) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), glowM(9, 0.8, 0.5)); r.position.set(5, 10 + k * 16, 5); F.add(r); lamps.push({ m: r, kind: 'beacon', phase: k * 0.13 }); }
    colliders.push({ x: fx, z: fz, r: 10, top: T_FY + 100 }, { x: fx + 18, z: fz, r: 6, top: T_FY + 76 }, { x: fx - 70, z: fz + 40, r: 42, top: T_FY + 24 });
    return [{ name: 'The Workshop', x: hx, z: hz, r: 40, text: 'Engineering and software: a great piece of engineering in each bay of this hangar.' },
      { name: 'Antenna mast', x: mx, z: mz, r: 20, text: 'Live activity from GitHub is received here.' },
      { name: 'The Foundry', x: fx, z: fz, r: 140, text: 'Larger work: systems, infrastructure and what is being shipped to orbit.' }];
  }
  if (key === 'ekatva') {
    const stone = std({ map: sandstoneTex(), roughness: 0.85 });
    const [fx, fz] = FORT; const fy = 34;
    const fort = new THREE.Group(); fort.position.set(fx, fy, fz); root.add(fort);
    const Wd = 70, Dd = 52, H = 11;
    for (const [w, d, x, z] of [[Wd, 3, 0, -Dd / 2], [Wd, 3, 0, Dd / 2], [3, Dd, -Wd / 2, 0], [3, Dd, Wd / 2, 0]]) {
      const wall = box(fort, w, H, d, stone, x, H / 2 - 2, z); wall.material = stone.clone(); wall.material.map = stone.map.clone(); wall.material.map.repeat.set(Math.max(w, d) / 8, 1.4); wall.material.map.needsUpdate = true;
      const n = Math.floor(Math.max(w, d) / 3);
      for (let i = 0; i < n; i++) box(fort, w > d ? 1.4 : 3.2, 1.6, w > d ? 3.2 : 1.4, stone, x + (w > d ? -w / 2 + i * 3 + 1.5 : 0), H - 1.2, z + (w > d ? 0 : -d / 2 + i * 3 + 1.5));
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { cyl(fort, 6, 7, H + 4, stone, sx * Wd / 2, (H + 4) / 2 - 2, sz * Dd / 2, 20); dome(fort, 3, stone, sx * Wd / 2, H + 2.6, sz * Dd / 2); }
    box(fort, 7, 8, 1, std({ color: 0x1b1410 }), 0, 2, Dd / 2 + 1.6);
    box(fort, 26, 14, 18, stone, 0, 5, -4);
    for (const [cx, cz] of [[-9, -10], [9, -10], [-9, 2], [9, 2]]) { for (const [px, pz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) cyl(fort, 0.25, 0.25, 3, stone, cx + px, 13.5, cz + pz, 8); dome(fort, 2.2, stone, cx, 15, cz); }
    dome(fort, 6, stone, 0, 12, -4);
    for (let i = -2; i <= 2; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), glowM(2.2, 1.3, 0.6)); w.position.set(i * 4.5, 6, 5.05); fort.add(w); }
    const lamp = new THREE.PointLight(0xffb070, 0, 70, 2); lamp.position.set(0, 10, 14); fort.add(lamp); lamps.push({ light: lamp, night: 60 });
    colliders.push({ x: fx, z: fz, r: 44, wall: true, top: fy + 16 });
    // The Amphitheatre: stone tiers round a stage
    const [ax, az] = AMPHI; const A = new THREE.Group(); A.position.set(ax, E_AY, az); A.rotation.y = 2.4; root.add(A);
    for (let k = 0; k < 14; k++) { const r0 = 28 + k * 3.2; const t = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 3.2, r0 + 3.2, 1.1 + k * 1.1, 64, 1, false, -Math.PI * 0.6, Math.PI * 1.2), stone); t.position.y = (1.1 + k * 1.1) / 2; t.castShadow = t.receiveShadow = true; A.add(t); }
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 1.4, 48, 1, false, Math.PI * 0.4, Math.PI * 1.2), stone); stage.position.y = 0.7; A.add(stage);
    for (let i = -3; i <= 3; i++) { const a = Math.PI + i * 0.22; const px = Math.sin(a) * 20, pz = Math.cos(a) * 20; cyl(A, 0.8, 0.9, 9, stone, px, 5.9, pz, 12); }
    box(A, 30, 2, 2.4, stone, 0, 11, -20);
    for (let i = 0; i < 8; i++) { const a = -Math.PI * 0.6 + i / 7 * Math.PI * 1.2; const t = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), glowM(5, 2.4, 0.8)); t.position.set(Math.sin(a) * 74, 17, Math.cos(a) * 74); A.add(t); lamps.push({ m: t, flicker: true }); }
    colliders.push({ x: ax, z: az, r: 75, wall: true, top: E_AY + 17 });
    return [{ name: 'The Fort', x: fx, z: fz, r: 75, text: 'History, heritage, and the forts and architecture of Rajasthan.' },
      { name: 'The river', x: RIVER(-60), z: -60, r: 40, text: 'Books, read and reading, along the slow water.' },
      ...[['The ford', FORDS[0]], ['The upper ford', FORDS[1]], ['The lower ford', FORDS[2]]].map(([name, z]) => ({ name, x: RIVER(z), z, r: 35, text: 'A shallow crossing: the rover can drive through here. Elsewhere the river is deep enough to float in, the current carries you downstream, and the banks are too steep to climb out.' })),
      { name: 'Russet forest', x: 60, z: 140, r: 60, text: 'Mythology and philosophy.' },
      { name: 'The Amphitheatre', x: ax, z: az, r: 110, text: 'Cinema and music.' }];
  }
  if (key === 'arena') {
    const [gx, gz] = GROUND; const gy = A_GY + 0.05;
    const g = new THREE.Group(); g.position.set(gx, gy, gz); root.add(g);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 22), std({ color: 0xc9b27a, roughness: 0.95 })); pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.06; pitch.receiveShadow = true; g.add(pitch);
    for (const z of [-10, 10]) for (const x of [-0.12, 0, 0.12]) cyl(g, 0.02, 0.02, 0.72, std({ color: 0xf0ead8 }), x, 0.36, z, 6);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 4, 128), std({ color: 0xffffff })); rope.scale.set(76 * 1.12, 76, 1); rope.rotation.x = Math.PI / 2; rope.position.y = 0.15; g.add(rope);
    for (const z of [-80, 80]) box(g, 16, 6, 0.4, std({ color: 0xf2efe6 }), 0, 3, z);
    const pv = new THREE.Group(); pv.position.set(0, at(gx, gz - 104) - gy, -104); g.add(pv);
    box(pv, 30, 10, 12, std({ color: 0xf1ece0, roughness: 0.7 }), 0, 5, 0); box(pv, 34, 1, 16, std({ color: 0x8a2c1a }), 0, 10.6, 1);
    for (let i = -3; i <= 3; i++) box(pv, 2.6, 3, 0.2, glowM(1.6, 1.3, 0.9), i * 4, 5, 6.1);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.6), label('THE PAVILION', { w: 1024, h: 128, size: 80, color: '#1a1712' })); sign.position.set(0, 8.4, 6.12); pv.add(sign);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2, tx = Math.cos(a) * 120, tz = Math.sin(a) * 105;
      const ty = at(gx + tx, gz + tz) - gy;
      cyl(g, 0.6, 1.1, 42, MAT.alu, tx, ty + 21, tz, 8);
      const head = new THREE.Group(); head.position.set(tx, ty + 43, tz); g.add(head); head.lookAt(g.position.clone());
      box(head, 9, 6, 0.6, MAT.darkAlu, 0, 0, 0).castShadow = false;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), glowM(9, 8.6, 7.6)); l.position.set(-3.3 + i * 2.2, -2 + j * 2, 0.35); head.add(l); }
      const sp = new THREE.SpotLight(0xfff2dc, 9000, 260, 0.55, 0.6, 2); sp.position.set(tx, ty + 43, tz); sp.target.position.set(0, 0, 0); g.add(sp, sp.target); lamps.push({ light: sp, day: 2500, night: 9000 });
      colliders.push({ x: gx + tx, z: gz + tz, r: 1.5, top: gy + ty + 46 });
    }
    const cols = [[3, 0.35, 0.05], [3, 1.6, 0.1], [0.3, 2.4, 0.9], [2.6, 0.3, 1.4]];
    for (let i = 0; i < 9; i++) {
      const z = -22 - i * 13, y = at(0, z);
      for (const s of [-1, 1]) cyl(root, 0.1, 0.12, 5, MAT.darkAlu, s * 6, y + 2.5, z, 6);
      for (let k = 0; k < 9; k++) { const t = k / 8; const sag = Math.sin(t * Math.PI) * 0.9; const l = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), glowM(...cols[(i + k) % 4])); l.position.set(-6 + t * 12, y + 4.9 - sag, z); root.add(l); }
    }
    colliders.push({ x: gx, z: gz - 104, r: 17, top: gy + 16 });
    // The Grand Arena: a stadium bowl with tall light masts, visible from far away (and from orbit)
    const [bx, bz] = GRAND; const S = new THREE.Group(); S.position.set(bx, A_BY, bz); root.add(S);
    const turf = new THREE.Mesh(new THREE.CircleGeometry(1, 96), std({ map: stripeTex('#2f7a1c', '#3a8c22', 30), roughness: 0.9 })); turf.scale.set(150 * 1.25, 150, 1); turf.rotation.x = -Math.PI / 2; turf.position.y = 0.08; turf.receiveShadow = true; S.add(turf);
    const seat = std({ color: 0xe9e3d6, roughness: 0.7 }), seatCol = [0xd93a2b, 0xf2a33a, 0x2f6fb5, 0xf2efe6];
    for (let k = 0; k < 4; k++) {
      const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(158 + t * 60, (k * 0.25 + t * 0.25) * 70)); }
      const tier = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(156 + k * 15, k * 17), new THREE.Vector2(171 + k * 15, k * 17 + 17), new THREE.Vector2(172 + k * 15, k * 17 + 17), new THREE.Vector2(172 + k * 15, k * 17)], 120), std({ color: seatCol[k], roughness: 0.75, side: THREE.DoubleSide }));
      tier.scale.x = 1.25; tier.castShadow = tier.receiveShadow = true; S.add(tier); void prof; void seat;
    }
    const roof = new THREE.Mesh(new THREE.TorusGeometry(232, 3, 8, 160), MAT.alu); roof.scale.set(1.25, 1, 1); roof.rotation.x = Math.PI / 2; roof.position.y = 74; S.add(roof);
    const roofLit = new THREE.Mesh(new THREE.TorusGeometry(228, 0.8, 6, 160), glowM(8, 7.6, 6.8)); roofLit.scale.set(1.25, 1, 1); roofLit.rotation.x = Math.PI / 2; roofLit.position.y = 72; S.add(roofLit);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + 0.3, mx2 = Math.cos(a) * 262 * 1.25, mz2 = Math.sin(a) * 262;
      cyl(S, 1.2, 2.2, 120, MAT.alu, mx2, 60, mz2, 10);
      const hd = new THREE.Group(); hd.position.set(mx2, 122, mz2); S.add(hd); hd.lookAt(S.position.clone());
      box(hd, 16, 10, 1, MAT.darkAlu, 0, 0, 0).castShadow = false;
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), glowM(10, 9.4, 8.4)); lp.position.z = 0.6; hd.add(lp);
      colliders.push({ x: bx + mx2, z: bz + mz2, r: 3, top: A_BY + 128 });
    }
    const sp2 = new THREE.SpotLight(0xfff0dc, 40000, 600, 0.9, 0.7, 2); sp2.position.set(0, 200, 0); sp2.target.position.set(0, 0, 0); S.add(sp2, sp2.target); lamps.push({ light: sp2, day: 10000, night: 40000 });
    const bsign = new THREE.Mesh(new THREE.PlaneGeometry(90, 9), label('THE GRAND ARENA', { w: 1024, h: 102, size: 74, color: '#f4efe6' })); bsign.position.set(0, 80, -236); S.add(bsign);
    colliders.push({ x: bx, z: bz, r: 290, wall: true, top: A_BY + 76 });
    return [{ name: 'The Ground', x: gx, z: gz, r: 90, text: 'Cricket: matches, teams and players, under lights that never go off. The great grounds of the game:' },
      { name: 'The Pavilion', x: gx, z: gz - 104, r: 25, text: 'The records room: scores, tournaments and statistics.' },
      { name: 'The Grand Arena', x: bx, z: bz, r: 320, text: 'The big occasions: tournaments and the sport you follow beyond cricket.' }];
  }
  // cosmos
  const [ox, oz] = OBS; const oy = 13;
  const domeM = std({ color: 0xdfe3e8, roughness: 0.35, metalness: 0.3 });
  const obs = new THREE.Group(); obs.position.set(ox, oy, oz); root.add(obs);
  cyl(obs, 9, 9, 7, MAT.hull, 0, 3.5, 0, 48); dome(obs, 9.2, domeM, 0, 7, 0);
  box(obs, 2.6, 9.4, 18.6, std({ color: 0x0b0c10 }), 0, 11.4, 0);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 19), glowM(0.5, 0.55, 0.7)); slit.position.set(0, 16.3, 0); obs.add(slit);
  cyl(obs, 5, 5, 4, MAT.hull, 18, 2, 6, 32); dome(obs, 5.2, domeM, 18, 4, 6);
  box(obs, 16, 4, 6, MAT.windows, -14, 2, 8);
  colliders.push({ x: ox, z: oz, r: 11, top: oy + 17 }, { x: ox + 18, z: oz + 6, r: 6, top: oy + 10 });
  for (let i = 0; i < 5; i++) {
    const dx = 60 + i * 32, dz = -110 - i * 34, dy = at(dx, dz);
    const d = new THREE.Group(); d.position.set(dx, dy, dz); root.add(d);
    cyl(d, 0.8, 1.2, 9, MAT.alu, 0, 4.5, 0, 10);
    const prof = []; for (let k = 0; k <= 14; k++) { const t = k / 14; prof.push(new THREE.Vector2(9 * t, 9 * 0.3 * t * t)); }
    const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), std({ color: 0xe8e6e0, side: THREE.DoubleSide, roughness: 0.5 })); dish.position.y = 10; dish.rotation.x = -0.8; dish.rotation.z = 0.4; dish.castShadow = true; d.add(dish);
    colliders.push({ x: dx, z: dz, r: 2.5, top: dy + 16 });
  }
  // The Great Telescope: a dish set into a crater, a receiver hung from three towers
  const [sx, sz] = SCOPE; const T = new THREE.Group(); T.position.set(sx, K_SY - 60, sz); root.add(T);
  const panelTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#c9ced4'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#8a9097'; x.lineWidth = 2; for (let i = 0; i <= 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 6); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const prof = []; for (let k = 0; k <= 24; k++) { const t = k / 24; prof.push(new THREE.Vector2(280 * t, 60 * t * t + 0.6)); }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), std({ map: panelTex, metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide })); bowl.receiveShadow = true; T.add(bowl);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; const tx = Math.cos(a) * 300, tz = Math.sin(a) * 300; lattice(T, tx, 60, tz, 8, 110, MAT.alu, 10); colliders.push({ x: sx + tx, z: sz + tz, r: 7, top: K_SY + 115 }); }
  const plat = new THREE.Group(); plat.position.y = 150; T.add(plat);
  box(plat, 40, 6, 40, MAT.darkAlu, 0, 0, 0); cyl(plat, 10, 6, 16, MAT.white, 0, -10, 0, 32);
  const cable = new THREE.LineBasicMaterial({ color: 0x9aa0a6 });
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; const g2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.cos(a) * 300, 170, Math.sin(a) * 300), new THREE.Vector3(Math.cos(a) * 18, 150, Math.sin(a) * 18)]); T.add(new THREE.Line(g2, cable)); }
  for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), glowM(9, 0.8, 0.5)); const a = k / 3 * Math.PI * 2; r.position.set(Math.cos(a) * 300, 172, Math.sin(a) * 300); T.add(r); lamps.push({ m: r, kind: 'beacon', phase: k * 0.3 }); }
  return [{ name: 'The Observatory', x: ox, z: oz, r: 35, text: 'Astronomy: celestial objects, catalogues and images.' },
    { name: 'The Array', x: 124, z: -178, r: 60, text: 'Space missions and live feeds arrive here.' },
    { name: 'The Great Telescope', x: sx, z: sz, r: 320, text: 'Deep-sky observing: the objects you follow and the images you make.' }];
}

// ---------- vegetation and rocks per world ----------
function scatterDefs(key, W, wind) {
  // models only: where each one grows is decided in fields.js (run in the worker), in the same order
  const tree = (kind, k) => treeModels(kind, 3).map((t) => {
    const wood = windify(std({ color: 0xb8a898, map: bark(), bumpMap: bark(), bumpScale: 3, roughness: 0.95, vertexColors: true }), k * 0.3, wind), crown = windify(std({ color: 0xffffff, roughness: 0.85, vertexColors: true }), k, wind);
    const leaves = leafMaterial(wind, k, kind);
    // far: a billboard baked from the near model (or the mid model's limbs and core, if baking was not possible)
    const far = t.impMat ? [{ geo: t.impGeo, mat: t.impMat }] : [{ geo: t.farWood, mat: wood, tint: false }, { geo: t.farCrown, mat: crown }];
    return { lods: [[{ geo: t.wood, mat: wood, tint: false }, { geo: t.crown, mat: crown }, { geo: t.cards, mat: leaves }].filter((p) => p.geo),
      [{ geo: t.farWood, mat: wood, tint: false }, { geo: t.farCrown, mat: crown }, { geo: t.farCards, mat: leaves }], far] };
  });
  // fractured boulders, the same shape at every distance; the look is each world's stone (see rockMaterial in terrain.js)
  const rocks = (n, o, look) => { const m = rockModels(n, { ...o, look }); return m.map((l) => ({ lods: l.map((geo) => [{ geo, mat: m.material }]) })); };
  if (key === 'ekatva') return [{ variants: tree('broad', 0.004), cap: 7000, shadow: true, tall: true }, // red sandstone: bedding strata, moss on top, pale lichen
    { variants: rocks(3, { seed: 5, flatten: 0.55 }, { color: 0xae7a58, strata: 0.45, strataCol: [0.74, 0.6, 0.54], cover: 0.55, coverCol: 0x66632f, speck: 0.07, speckCol: 0xc9c79a }), cap: 3000, shadow: true }];
  if (key === 'arena') return [{ variants: tree('parasol', 0.003), cap: 2500, shadow: true, tall: true }, // pinkish granite: dark crystals, grey-green lichen
    { variants: rocks(3, { seed: 9, flatten: 0.6 }, { color: 0xa08e84, grain: 0.22, speck: 0.24, speckCol: 0x2a2624, cover: 0.4, coverCol: 0x8b8c5a, coverLo: 0.6 }), cap: 2000, shadow: true }];
  if (key === 'technova') return [{ variants: rocks(4, { seed: 2, flatten: 0.7 }, { color: 0x323030, grain: 0.3, strata: 0.2, strataCol: [1.35, 1.25, 1.15], strataF: 3.2, speck: 0.12, speckCol: 0x0c0b0b, cover: 0.5, coverCol: 0x6a5240, coverLo: 0.3, coverHi: 0.98 }), cap: 9000, shadow: true }]; // basalt under desert dust
  const ice = std({ color: 0xd8e8f8, roughness: 0.15, metalness: 0.05, vertexColors: true });
  return [{ variants: rocks(3, { seed: 4, flatten: 0.6 }, { color: 0x3a3836, grain: 0.35, speck: 0.06, speckCol: 0xc8d2dc, cover: 0.8, coverCol: 0xdfe8f2, coverLo: 0.5, coverHi: 0.85, roughness: 0.8 }), cap: 6000, shadow: true }, // dark rock, frost on top
    { variants: shardModels(3).map((geo) => ({ lods: [[{ geo, mat: ice }]] })), cap: 2000, shadow: true }];
}

// ---------- the surface scene ----------
// helmet lamp levels: intensity, reach (m), cone half-angle, bulb glow
const LAMP = { auto: { i: 60, d: 40, a: 0.5, g: 5 }, low: { i: 22, d: 24, a: 0.62, g: 2.5 }, mid: { i: 60, d: 40, a: 0.5, g: 5 }, high: { i: 150, d: 75, a: 0.36, g: 8 }, off: { i: 0, d: 40, a: 0.5, g: 0 } };
const LAMP_ORDER = ['auto', 'low', 'mid', 'high', 'off'], LAMP_NAME = { auto: 'Lamp: auto (on in the dark)', low: 'Lamp: low', mid: 'Lamp: medium', high: 'Lamp: high', off: 'Lamp: off' };
export function createSurface(renderer, key, opts = {}) {
  const W = WORLDS[key];
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 30000);
  const S = W.sky;
  scene.fog = new THREE.FogExp2(0x000000, W.fog);
  const sunDir = new THREE.Vector3(...(opts.sun ? opts.sun.toArray() : S.sun)).normalize();
  const col = (h) => new THREE.Color(h);
  const skyU = { uDZ: { value: col(S.dayZen) }, uDH: { value: col(S.dayHor) }, uSH: { value: col(S.setHor) }, uNZ: { value: col(S.nightZen) }, uNH: { value: col(S.nightHor) }, uSun: { value: sunDir }, uSunCol: { value: new THREE.Color(...S.sunCol) }, uStars: { value: S.stars }, uClouds: { value: S.clouds }, uRing: { value: S.ring }, uRingN: { value: new THREE.Vector3(0.3, 0.6, 0.74).normalize() }, uRingR: { value: new THREE.Vector2(1.55, 2.7) }, uAurora: { value: S.aurora }, uTime: { value: 0 }, uHaze: { value: S.haze ?? 1 }, uCover: { value: 0.45 }, uOvercast: { value: 0 }, uDust: { value: 0 }, uFlash: { value: 0 }, uDustCol: { value: new THREE.Color(...(W.stormCol || W.dustCol)) }, uWind: { value: new THREE.Vector2() }, uMist: { value: 0 }, uRain: { value: 0 }, uFog: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false }));
  // drawn after everything solid (the depth test then skips every pixel the land and buildings cover; it sits at
  // the far plane), with the stars just before it so it can veil them
  sky.frustumCulled = false; sky.renderOrder = 1e6; scene.add(sky);
  // the stars: points behind the sky dome, which lets them through where the sky is clear; they follow the eye
  sky.material.blending = THREE.CustomBlending; sky.material.blendSrc = THREE.OneFactor; sky.material.blendDst = THREE.OneMinusSrcAlphaFactor;
  const meteors = createMeteors({ dist: 2600 }), meteorSky = { rate: 0, shower: null }; scene.add(meteors.obj); // shooting stars in front of the sky dome
  const stars = createStars({ seed: 11, px: renderer.getPixelRatio() }); stars.u.uLim.value = 6.6 + 0.7 * S.stars; stars.u.uTw.value = (S.haze ?? 1) > 0 ? 1 : 0; stars.points.renderOrder = 1e6 - 1; scene.add(stars.points);
  const skyWind = new THREE.Vector2(); // where the clouds have drifted to, carried by the wind
  const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene(); envScene.add(sky.clone()); let envDir = null, envTex = null;

  let q = opts.q || { shadows: true, shadowMap: 2048, grass: { r: 46, sp: 0.42, far: 190, fsp: 1.45, blades: 8, fold: true }, flowers: true, crad: 3, farSeg: 400, relief: 260, tiles: 4, lod: [140, 450], drawFar: 1150, motes: 1500, inflight: 4, workers: 2 };
  sky.material.defines = { CQ: q.grass && q.grass.r >= 46 ? 2 : q.grass && q.grass.r >= 36 ? 1 : 0 }; // cloud detail by quality level
  const sun = new THREE.DirectionalLight(new THREE.Color(...S.sunCol), S.sunI);
  sun.castShadow = q.shadows; sun.shadow.mapSize.set(q.shadowMap, q.shadowMap); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -80; sc.right = sc.top = 80; sc.near = 1; sc.far = 900;
  scene.add(sun, sun.target);
  // the house lights: inside a building after dark the halls are lit (their fittings are too many to light one by one),
  // so a soft warm light hangs above you while you are indoors at night
  const hallLight = new THREE.PointLight(0xffe0b8, 0, 34, 1); hallLight.castShadow = false; scene.add(hallLight);
  const hemi = new THREE.HemisphereLight(W.hemi[0], W.hemi[1], W.hemi[2]); scene.add(hemi);

  const pool = createPool(key, q.workers);
  const terrain = createTerrain(scene, W, renderer, pool, q);
  // the terrain streams its height map with raw GL calls (UNPACK_FLIP_Y off) behind three's back; three caches that
  // state, so it then uploaded every canvas texture after it (signs, scoreboards, screens) upside down. Before each
  // frame the cache is told what GL really holds, and three sets flipY afresh for each texture it uploads.
  // (each value is set twice so the second call always reaches GL, whatever the cache held)
  const glSync = () => { const gl = renderer.getContext(), s = renderer.state;
    for (const [k, v, o] of [[gl.UNPACK_FLIP_Y_WEBGL, false, true], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false, true], [gl.UNPACK_ALIGNMENT, 4, 1]]) { s.pixelStorei(k, o); s.pixelStorei(k, v); } };
  scene.onBeforeRender = glSync;
  const at = (x, z) => terrain.heightAt(x, z);
  const water = W.waterSpec ? createWater(scene, terrain, W.waterSpec) : null;
  const waterAt = water ? water.level : -Infinity;

  const colliders = [], lamps = [];
  // walls (oriented boxes), floors you can stand on, and indoor rooms, registered by the buildings
  const boxes = [], floors = [], zones = [], seats = []; // seats: { x, z, y, ry, kind } where the astronaut can sit
  // the buildings are put up a piece at a time, between frames, while the lander is still on its way down
  const pois = [], vehicleSolids = [];
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const built = (async () => {
    await tick();
    pois.push(...(await features(key, W, scene, colliders, lamps, at, { boxes, floors, zones, seats }, tick)).map(livePlace)); // places read their theme live (content.js)
    vehicleSolids.push(...colliders.filter((c) => c.top !== undefined));
    // what the camera cannot pass through: the buildings' opaque meshes, each given a bounds tree a few at a time
    const solids = []; scene.traverse((o) => { if (!o.userData.building) return; o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.geometry.index !== null || (m.isMesh && !m.isInstancedMesh && m.geometry.attributes.position)) { const mt = m.material; if (!mt || mt.transparent || mt.isShaderMaterial || mt.isMeshBasicMaterial) return; if (m.geometry.attributes.position.count < 3) return; solids.push(m); } }); });
    for (const m of solids) { if (gone) return; m.geometry.computeBoundsTree(); camSolids.push(m); await tick(); }
  })().catch((e) => console.error('build failed', e && e.stack));
  const camSolids = [], camRay = new THREE.Raycaster(); camRay.firstHitOnly = true; let camD = null, camF = null, gone = false, night0 = 0;
  // what lies under the middle of the view, up to 400 m: a building (and which place it belongs to), a tree, a rock,
  // water or bare ground, with its distance and height
  const _sd = new THREE.Vector3(), _sp = new THREE.Vector3(), _sq = [];
  // what the boots are on: a building's floor (metal, stone or boards by world), water, or the world's own ground
  function underfoot() {
    if (st.phase !== 'walk') return 'ground';
    const g = groundAt(st.pos.x, st.pos.z, st.pos.y + 0.3), land = at(st.pos.x, st.pos.z);
    if (g - land > 0.03) return key === 'technova' || key === 'cosmos' ? 'metal' : key === 'arena' ? 'wood' : 'stone';
    return key === 'ekatva' || key === 'arena' ? 'grass' : 'grit';
  }
  function scanTarget() {
    camera.getWorldDirection(_sd); const o = camera.position; let hit = null;
    if (camSolids.length) { camRay.set(o, _sd); camRay.far = 400; const h = camRay.intersectObjects(camSolids, false)[0]; if (h) hit = { d: h.distance, p: h.point.clone(), kind: 'Structure' }; }
    const lim = hit ? hit.d : 400;
    for (let d = 0.5; d < lim; d += d < 30 ? 0.25 : 1.5) { _sp.copy(o).addScaledVector(_sd, d); if (_sp.y <= groundAt(_sp.x, _sp.z, _sp.y + 0.5)) { hit = { d, p: _sp.clone(), kind: 'Ground' }; break; } if (water && _sp.y <= waterAt && waterAt - groundAt(_sp.x, _sp.z) > 0.05) { hit = { d, p: _sp.clone(), kind: 'Water' }; break; } }
    if (!hit) return { kind: 'Sky', name: W.name + ' sky', d: Infinity };
    if (hit.kind === 'Ground') { const it = scatter.query(hit.p, 4, _sq).sort((a, b) => Math.hypot(a.x - hit.p.x, a.z - hit.p.z) - Math.hypot(b.x - hit.p.x, b.z - hit.p.z))[0]; if (it && Math.hypot(it.x - hit.p.x, it.z - hit.p.z) < it.r + 1.2) { hit.kind = it.tall ? 'Tree' : 'Rock'; hit.size = it.tall ? it.top - groundAt(it.x, it.z) : it.r * 2; } }
    let place = null, pd = Infinity; for (const q of pois) { const d = Math.hypot(q.x - hit.p.x, q.z - hit.p.z); if (d < q.r * 1.4 && d < pd) { pd = d; place = q; } }
    const slope = hit.kind === 'Ground' ? Math.atan(Math.hypot(...['x', 'z'].map((k) => (groundAt(hit.p.x + (k === 'x' ? 0.5 : 0), hit.p.z + (k === 'z' ? 0.5 : 0)) - groundAt(hit.p.x - (k === 'x' ? 0.5 : 0), hit.p.z - (k === 'z' ? 0.5 : 0))) / 1))) * 180 / Math.PI : null;
    return { kind: hit.kind, d: hit.d, elev: hit.p.y, size: hit.size, slope, place: place && { name: place.name, text: place.text } };
  }
  const windDir = new THREE.Vector2(...W.windDir).normalize();
  const wind = { time: terrain.time, amount: { value: W.wind } };
  const scatter = createScatter(scene, scatterDefs(key, W, wind), pool, q);
  // grass and flowers; at lower levels fewer, slightly bigger tufts over a shorter distance
  let covers = [];
  function makeCovers() {
    covers.forEach((c) => { scene.remove(c.mesh); c.dispose(); }); covers = [];
    const g = q.grass, k = g.sp / 0.42, wv = (s) => [windDir.x * W.wind * s, windDir.y * W.wind * s];
    // the grass in two rings: dense, finely shaped tufts round you, and beyond them coarser, broader tufts out to
    // a long way off, so a field reads as grass to the horizon of the grass, not as a painted floor
    const grassRings = ({ height, lean, base, tip, alt, wind }) => {
      covers.push(createCover(scene, terrain, { water: W.waterSpec ? W.waterSpec.level : undefined, channel: 'y', radius: g.r, spacing: g.sp, tuft: { blades: g.blades || 7, segs: 3, fold: !!g.fold, height, width: 0.066 * k, spread: 0.34 * k, lean }, base, tip, alt, wind, windK: 1 }));
      if (g.far) covers.push(createCover(scene, terrain, { water: W.waterSpec ? W.waterSpec.level : undefined, channel: 'y', radius: g.far, inner: g.r, spacing: g.fsp, tuft: { blades: 6, segs: 1, height: height * 0.95, width: 0.28, spread: g.fsp * 0.85, lean: lean * 0.6 }, cheap: !g.fold, base, tip, alt, wind, windK: 0.7 }));
    };
    if (key === 'ekatva') {
      grassRings({ height: 0.8, lean: 0.3, base: [0.2, 0.11, 0.035], tip: [0.92, 0.68, 0.32], alt: [0.78, 0.4, 0.14], wind: wv(0.6) });
      if (q.flowers) covers.push(createCover(scene, terrain, { water: W.waterSpec ? W.waterSpec.level : undefined, channel: 'z', radius: g.r * 0.82, spacing: 1.0, tuft: { blades: 2, segs: 2, height: 0.6, width: 0.03, head: 0.05 }, base: [0.25, 0.17, 0.05], tip: [0.42, 0.3, 0.1], pal: [[0.98, 0.78, 0.22], [0.82, 0.25, 0.1], [0.95, 0.92, 0.82], [0.9, 0.55, 0.12]], wind: wv(0.6), windK: 1 }));
    } else if (key === 'arena') {
      grassRings({ height: 0.62, lean: 0.28, base: [0.02, 0.1, 0.018], tip: [0.3, 0.62, 0.12], alt: [0.62, 0.74, 0.2], wind: wv(0.55) });
      covers.push(createCover(scene, terrain, { water: W.waterSpec ? W.waterSpec.level : undefined, channel: 'z', radius: g.r * 0.87, spacing: q.flowers ? 0.55 : 0.8, tuft: { blades: 3, segs: 2, height: 0.5, width: 0.03, head: q.flowers ? 0.065 : 0.09 }, base: [0.05, 0.2, 0.03], tip: [0.25, 0.45, 0.08], pal: [[1.0, 0.45, 0.05], [0.95, 0.1, 0.25], [1.0, 0.82, 0.1], [0.75, 0.15, 0.6]], wind: wv(0.55), windK: 1 }));
    }
  }
  makeCovers();

  // drifting dust or pollen in the wind
  let motes = null; // soft round motes from fx.js, carried by the wind in a box round the camera
  if (W.wind > 0.05) { motes = fxMotes(q.motes, { hx: 60, hy: 12, hz: 60, size: 0.05, color: key === 'technova' ? 0x9a9690 : 0xf0d8a8, opacity: 0.55 }); scene.add(motes.points); }
  // engine dust: thrown out by the exhaust, falling under the world's gravity
  const dustN = 900, dustPos = new Float32Array(dustN * 3).fill(-1e5), dustVel = new Float32Array(dustN * 3);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.7, map: softDot(), color: new THREE.Color(...W.dustCol), transparent: true, opacity: 0, depthWrite: false })); dust.frustumCulled = false; scene.add(dust);
  // the world's ground dust colour (unlit): the engine fx (lander.js, the jetpack in astronaut.js) take it from here;
  // the points themselves are drawn unlit, so they are shaded by the scene's light (else at night they glow like snow)
  const dustBase = new THREE.Color(...W.dustCol), dustK = W.dust > 0 ? 1 : 0.25; // a world with no loose dust throws only a little
  dust.userData.engineDust = { col: dustBase, k: dustK };
  let dustI = 0, dustLt = 1, dustLtN = 0;

  // the lander and its flight model
  const lander = buildLander(); scene.add(lander);
  const lights = []; let landK = 2600;
  for (const s of [-1, 1]) { const sp = new THREE.SpotLight(0xfff3e0, 0, 140, 0.45, 0.5, 1.6); sp.position.set(s * 0.85, 2.98, -1.3); sp.target.position.set(s * 2, -6, -30); lander.add(sp, sp.target); lights.push(sp); }
  const g = W.g * 9.81;
  // inside an oriented box (cx, cz, half sizes hw, hd, angle a), with a margin m
  const inBox = (b, x, z, m = 0) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.a), s = Math.sin(b.a); const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < b.hw + m && Math.abs(lz) < b.hd + m; };
  // floors count only up to a step above your feet (y), so you can walk under a balcony without being lifted onto it
  const STEP = 0.55;
  // the height of a floor at x, z (-Infinity if not over it): flat, a slope (stairs) or a helix (a spiral stair,
  // where of the turns above one another the highest within a step of your feet y is the one under you)
  const floorAt = (f, x, z, y = Infinity) => {
    if (f.helix) {
      const dx = x - f.x, dz = z - f.z, r = Math.hypot(dx, dz); if (r < f.r0 || r > f.r1) return -Infinity;
      let d = f.dir * (Math.atan2(dz, dx) - f.a0); d -= Math.floor(d / (2 * Math.PI)) * 2 * Math.PI;
      let best = -Infinity; for (let th = d; th <= f.S + 0.05; th += 2 * Math.PI) { const h = f.y0 + Math.min(1, th / f.S) * (f.y1 - f.y0); if (h <= y + STEP && h > best) best = h; }
      return best;
    }
    const dx = x - f.x, dz = z - f.z, c = Math.cos(f.a), s = Math.sin(f.a), lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) >= f.hw || Math.abs(lz) >= f.hd) return -Infinity;
    return f.ramp ? f.y0 + (lz + f.hd) / (2 * f.hd) * (f.y1 - f.y0) : f.y;
  };
  // where a foot stands: as groundAt, but on a stair whose treads are known (stairs.js registers them with its
  // slope) the height of the tread under that point, not the slope through them. Only the feet use it (the body
  // still rides the smooth slope, so climbing stays smooth). Also says whether the point is on such a stair.
  const treadAt = (f, x, z) => { const S = f.steps, dx = x - f.x, dz = z - f.z, u = dx * Math.sin(f.a) + dz * Math.cos(f.a) + f.hd;
    const k = Math.min(S.n, Math.max(0, Math.floor((u - S.u0) / S.go) + 1)); return S.y0 + (S.y1 - S.y0) * k / S.n; };
  let footOnStair = false;
  const footAt = (x, z, y = Infinity) => { let h = at(x, z) + (key === 'technova' && Math.hypot(x, z) < 16 && !BUILD[key] ? 0.25 : 0), on = false;
    for (const f of floors) { if (f.y <= h) continue; let fy = floorAt(f, x, z, y); if (fy === -Infinity) continue; const st0 = !!f.steps; if (st0) fy = treadAt(f, x, z); if (fy > h && fy <= y + STEP) { h = fy; on = st0; } }
    footOnStair = on; return h; };
  const groundAt = (x, z, y = Infinity) => { let h = at(x, z) + (key === 'technova' && Math.hypot(x, z) < 16 && !BUILD[key] ? 0.25 : 0); for (const f of floors) { if (f.y <= h) continue; const fy = floorAt(f, x, z, y); if (fy > h && fy <= y + STEP) h = fy; } return h; };
  // push a body of radius rad out of the walls below its feet height y
  function pushOutOfBoxes(p, rad, y) {
    for (const b of boxes) {
      if (y >= b.top - 0.05 || y + 1.7 < b.bottom) continue;
      const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx) > b.hw + b.hd + rad + 1 && Math.abs(dz) > b.hw + b.hd + rad + 1) continue;
      const c = Math.cos(b.a), s = Math.sin(b.a); let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ox = b.hw + rad - Math.abs(lx), oz = b.hd + rad - Math.abs(lz); if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) lx = Math.sign(lx || 1) * (b.hw + rad); else lz = Math.sign(lz || 1) * (b.hd + rad);
      p.x = b.x + lx * c + lz * s; p.z = b.z - lx * s + lz * c;
    }
    // a floor higher than a step, whose solid part overlaps your body, stops you like a wall (stages, plinths, tiers)
    for (const f of floors) {
      if (f.helix || f.y <= y + STEP || Math.min(f.y, f.y0 ?? f.y) - (f.t ?? 1e4) > y + 1.7) continue; // a spiral stair has its own cage
      const dx = p.x - f.x, dz = p.z - f.z; if (Math.abs(dx) > f.hw + f.hd + rad + 1 && Math.abs(dz) > f.hw + f.hd + rad + 1) continue;
      const c = Math.cos(f.a), s = Math.sin(f.a); let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ox = f.hw + rad - Math.abs(lx), oz = f.hd + rad - Math.abs(lz); if (ox <= 0 || oz <= 0) continue;
      if (f.ramp) { // a stair stops you only where its slope, beside you, is out of a step's reach and not over your head
        const hy = f.y0 + (Math.max(-f.hd, Math.min(f.hd, lz)) + f.hd) / (2 * f.hd) * (f.y1 - f.y0);
        if (hy <= y + STEP || hy - f.t > y + 1.7) continue;
      }
      if (ox < oz) lx = Math.sign(lx || 1) * (f.hw + rad); else lz = Math.sign(lz || 1) * (f.hd + rad);
      p.x = f.x + lx * c + lz * s; p.z = f.z - lx * s + lz * c;
    }
  }
  // where a vehicle could stand: outside every building (its circle), clear of walls and rooms
  const insideBuilding = (x, z, m = 0) => colliders.find((c) => c.walk === false && Math.hypot(x - c.x, z - c.z) < c.r + m) || null;
  const nearWalls = (x, z, m) => boxes.some((b) => inBox(b, x, z, m)) || zones.some((q) => inBox(q, x, z, m)) || floors.some((f) => f.y - at(f.x, f.z) > 0.3 && inBox(f, x, z, m));
  const zoneAt = (x, z, y) => zones.find((q) => inBox(q, x, z) && y < q.ceil && y > q.y0 - 2) || null;
  const windNow = new THREE.Vector3();
  const sim = createLanderSim({
    g: W.g, drag: W.drag, height: (x, z) => Math.max(groundAt(x, z), waterAt), pad: new THREE.Vector3(0, 0, 0), solids: vehicleSolids,
    wind: () => windNow,
  });
  sim.place(-90, at(-90, 140) + 600, 140, 0.3); sim.s.vel.set(10, -40, -14); sim.s.auto = 'descent'; sim.s.wasContact = false;
  const astro = buildAstronaut(); astro.root.visible = false; scene.add(astro.root);
  // the jetpack: two small nozzles under the backpack (the suit faces -z, so the back is +z)
  const jets = [-0.11, 0.11].map((x) => { const f = plume(0.05, 0.75, new THREE.Color(2.4, 2.6, 3.2), { core: false }); f.rotation.x = Math.PI; f.position.set(x, 1.0, 0.2); astro.root.add(f); return f; });
  // the scanner's pulse: a ring running out over the ground from your feet
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.95, 0.35), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pulse.rotation.x = -Math.PI / 2; pulse.visible = false; pulse.renderOrder = 3; scene.add(pulse);
  // beacons you plant: a post with a blinking lamp, labelled; up to five, pick one up by standing at it
  const beacons = [], beaconGeo = new THREE.CylinderGeometry(0.035, 0.05, 2.2, 8).translate(0, 1.1, 0), beaconLamp = new THREE.SphereGeometry(0.09, 12, 8);
  const beaconPost = new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.6, roughness: 0.4 });
  // lamps out of reach are left out of the shading. Every lit pixel pays for every spot and point light in the scene,
  // lit or dark, near or 2 km off (the Ground's floodlights and the Pavilion's lamps were shaded on every seat of the
  // Grand Arena): a light is shaded only while it is on and its reach comes within the draw distance of the eye. It is
  // switched by its layer (whatever shows or hides lights keeps its own .visible), and a set of lights not seen before
  // has its shaders compiled in the background first (unless the eye jumped there; each material keeps the shaders of every set it has drawn with,
  // so switching back costs nothing)
  const LIT = 1, UNLIT = 1 << 30, litSeen = new Set();
  let litList = null, litN = 0, litBusy = false; const _lp = new THREE.Vector3(), _lc = new THREE.Vector3(1e9, 0, 0);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const litKey = () => { let s = 0, p = 0; for (const l of litList) if (l.layers.mask === LIT && shown(l)) l.isSpotLight ? s++ : p++; return s + ',' + p; };
  function cullLights(force = false) {
    if (!litList || ++litN % 120 === 0) { litList = []; scene.traverse((o) => { if (o.isSpotLight || o.isPointLight) litList.push(o); }); }
    if (litBusy) return;
    if (_lc.distanceToSquared(camera.position) > 150 * 150) force = true; // a jump (a teleport, a new landing): no time to compile in the background
    _lc.copy(camera.position);
    const reach = q.drawFar || 800, want = [];
    for (const l of litList) {
      _lp.setFromMatrixPosition(l.matrixWorld); const d = _lp.distanceTo(camera.position), r = (l.distance > 0 ? l.distance : 1e9) + reach + (l.layers.mask === LIT ? 60 : 0);
      want.push(l.intensity > 0 && d < r ? LIT : UNLIT);
    }
    if (litList.every((l, i) => l.layers.mask === want[i])) return;
    const was = litList.map((l) => l.layers.mask), apply = (m) => litList.forEach((l, i) => { l.layers.mask = m[i]; });
    apply(want); const key = litKey();
    if (force || litSeen.has(key) || !renderer.compileAsync) { litSeen.add(key); return; }
    litBusy = true; const p = renderer.compileAsync(scene, camera); apply(was); // compiled with the new set, drawn with the old until ready
    p.catch(() => {}).then(() => { litSeen.add(key); litBusy = false; });
  }
  // the visor's reflection: a small cube map rendered from the helmet, one face at a time (every frame on High, every
  // second or third lower down), so the gold glass shows the real room, sky or field round you. Grass, rain, motes
  // and the astronaut are left out of it (too fine to see at this size, or in the way).
  const visorRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: false });
  const visorCam = new THREE.CubeCamera(0.12, 600, visorRT); visorCam.coordinateSystem = renderer.coordinateSystem; visorCam.updateCoordinateSystem();
  astro.visor.envMap = visorRT.texture;
  let visorFace = 0, visorTick = 0;
  const visorRate = (qq) => (qq.grass && qq.grass.r >= 46 ? 1 : qq.grass && qq.grass.r >= 36 ? 2 : 3); let visorEvery = visorRate(q);
  const _vp = new THREE.Vector3();
  function updateVisor(fpp) {
    if (fpp || !astro.root.visible) return;
    astro.head.localToWorld(_vp.copy(astro.visorC));
    if (camera.position.distanceTo(_vp) > 35) return; // too small on screen to matter
    if (++visorTick % visorEvery) return;
    visorCam.position.copy(_vp); visorCam.updateMatrixWorld(true);
    const hide = [astro.root, ...covers.map((c) => c.mesh).filter(Boolean), rain && rain.mesh, motes && motes.points, dust].filter(Boolean), was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const rt = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled; renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
    renderer.setRenderTarget(visorRT, visorFace); renderer.render(scene, visorCam.children[visorFace]);
    renderer.setRenderTarget(rt); renderer.shadowMap.autoUpdate = au; renderer.xr.enabled = xr;
    hide.forEach((o, i) => { o.visible = was[i]; });
    visorFace = (visorFace + 1) % 6; if (visorFace === 0) { visorRT.texture.needsPMREMUpdate = true; }
  }
  // the rover rides down with the lander and is set on the ground when you first step out
  const rover = buildRover(); rover.visible = false; scene.add(rover);
  // or the Crew Crawler (six seats, for a room of friends): the same driving model under a longer body, built when first asked for
  let crawler = null, veh = rover, vkind = 'rover';
  const vSeat = () => (vkind === 'crawler' ? CSEATS[0] : SEAT);
  const rv = createRoverSim({ g: W.g, drag: W.drag, heightAt: (x, z) => groundAt(x, z), solids: colliders, query: (p, r, out) => scatter.query(p, r, out), bound: BOUND,
    water: water ? water.level : null, current: (x, z, out) => (water ? water.current(x, z, out) : out.set(0, 0, 0)), wind: () => windNow });
  // splashes: thrown up by the wheels and the paddling, falling back into the water
  const spN = 400, spPos = new Float32Array(spN * 3).fill(-1e5), spVel = new Float32Array(spN * 3); let spI = 0;
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const splash = new THREE.Points(spGeo, new THREE.PointsMaterial({ size: 0.35, map: softDot(), color: 0xe8e4d8, transparent: true, opacity: 0.7, depthWrite: false })); splash.frustumCulled = false; scene.add(splash);
  function spawnSplash(n, x, z, yaw, sp) {
    for (let k = 0; k < n; k++) { const i = spI++ % spN, side = Math.random() < 0.5 ? -1 : 1, a = yaw + side * (1.2 + Math.random() * 0.6);
      spPos.set([x + Math.sin(yaw) * (Math.random() * 3 - 1.5) + side * Math.cos(yaw) * 1.3, waterAt + 0.1, z + Math.cos(yaw) * (Math.random() * 3 - 1.5) - side * Math.sin(yaw) * 1.3], i * 3);
      spVel.set([-Math.sin(a) * sp * (0.3 + Math.random() * 0.4), 1.5 + Math.random() * 2.5 * Math.min(1, sp / 4), -Math.cos(a) * sp * (0.3 + Math.random() * 0.4)], i * 3); }
  }
  const wake = { x: 0, z: 0, speed: 0, on: false };
  let roverOut = false;
  // the lander as solids for the rover and the astronaut: the cabin, and each footpad at the end of its leg
  const landerSolids = [{ x: 0, z: 0, r: 2.2, cab: true }, ...FEET.map(() => ({ x: 0, z: 0, r: 0.75 }))];
  const _up = new THREE.Vector3(0, 1, 0), _f = new THREE.Vector3();
  function placeLanderSolids() {
    const P = sim.s.pos; landerSolids[0].x = P.x; landerSolids[0].z = P.z;
    FEET.forEach((f, i) => { _f.copy(f).applyAxisAngle(_up, sim.s.yaw); landerSolids[i + 1].x = P.x + _f.x; landerSolids[i + 1].z = P.z + _f.z; });
    for (const c of landerSolids) { c.top = P.y + (c.cab ? 6 : 2.6); }
  }
  // the rover's footprint, a box in its own frame (wheels and body): half width, half length
  let RV_HW = 1.5, RV_HL = 2.65;
  // a spot where the parked rover touches nothing: tried in order, the first clear one wins
  const _near = [];
  function clearSpot(cands) {
    placeLanderSolids();
    for (const [x, z] of cands) {
      if (Math.abs(x) > BOUND - 10 || Math.abs(z) > BOUND - 10) continue;
      if (waterAt - groundAt(x, z) > 0.4) continue;
      if (insideBuilding(x, z, 3) || nearWalls(x, z, 3.5)) continue;
      let ok = true;
      for (const c of [...colliders, ...landerSolids]) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r + 3.2 && !(c.wall && c.walk !== false && d < c.r - 8)) { ok = false; break; } }
      if (ok) { scatter.query(new THREE.Vector3(x, 0, z), 4, _near); for (const r of _near) if (Math.hypot(x - r.x, z - r.z) < r.r + 2.9) { ok = false; break; } }
      if (ok) return [x, z];
    }
    return cands[0];
  }
  // a ring of candidate spots round a point, nearest first, starting from a preferred direction
  function ringAround(px, pz, yaw, r0) {
    const out = [];
    for (let r = r0; r < r0 + 30; r += 3) for (let k = 0; k < 12; k++) { const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6); out.push([px + Math.cos(a) * r, pz - Math.sin(a) * r]); }
    return out;
  }
  // push the astronaut out of the rover's box (it is not a circle: the nose and tail are long)
  function pushOutOfRover(p) {
    const c = Math.cos(rv.s.yaw), sn = Math.sin(rv.s.yaw), dx = p.x - rv.s.pos.x, dz = p.z - rv.s.pos.z;
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c; // into the rover's frame (x across, z along)
    const hw = RV_HW + 0.35, hl = RV_HL + 0.35;
    if (Math.abs(lx) >= hw || Math.abs(lz) >= hl || p.y > rv.s.pos.y + 2.2) return;
    let nx = lx, nz = lz;
    if (hw - Math.abs(lx) < hl - Math.abs(lz)) nx = Math.sign(lx || 1) * hw; else nz = Math.sign(lz || 1) * hl;
    p.x = rv.s.pos.x + nx * c + nz * sn; p.z = rv.s.pos.z - nx * sn + nz * c;
  }
  const seatW = new THREE.Vector3(), PAS_SEAT = new THREE.Vector3(-SEAT.x, SEAT.y, SEAT.z), _rideE = new THREE.Euler();

  const st = {
    phase: 'descent', t: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, camYaw: 0.6, camPitch: 0.22, camDist: 22, camOff: 0, walk: 0, onGround: true, view: 'third', lamp: 'auto', beam: 'dipped', fuel: 1, jet: 0, jetArm: false, act: null, actK: 0, actT: 0, scan: null, pingT: 0,
    poi: null, msg: '', done: false, lander: sim.s,
    sit: null, nearSeat: null, // sit: { s: seat, k: 0..1 how far down, base: the standing spot, out: getting up }
  };
  // sitting: the seats come from the buildings (B.seat / B.seatRow) as world { x, z, y, ry, kind }
  const SIT_DROP = 0.55; // while seated st.pos sits this far below the seat's top (the camera's focus and eye follow it)
  let seatTick = 0;
  function nearestSeat(p, r) {
    let best = null, bd = r * r;
    for (const s of seats) { const dx = s.x - p.x, dz = s.z - p.z, d = dx * dx + dz * dz; if (d < bd && Math.abs(s.y - p.y - 0.45) < 0.9) { bd = d; best = s; } }
    return best;
  }
  // away from a seat, X unfolds the camp stool from the suit's kit: three legs and a round top, where you stand
  const stool = new THREE.Group(); stool.visible = false; scene.add(stool);
  { const m = new THREE.MeshStandardMaterial({ color: 0x3a3d40, metalness: 0.7, roughness: 0.4 }), cloth = new THREE.MeshStandardMaterial({ color: 0xc8372a, roughness: 0.85 });
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), m);
      leg.position.set(Math.sin(a) * 0.1, 0.22, Math.cos(a) * 0.1); leg.rotation.set(Math.cos(a) * -0.35, 0, Math.sin(a) * 0.35); leg.castShadow = true; stool.add(leg); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.03, 18), cloth); top.position.y = 0.45; top.castShadow = top.receiveShadow = true; stool.add(top); }
  function groundSeat() { // a stool where you stand, facing the way you face: on open, dry, fairly level ground
    const p = st.pos, gy = groundAt(p.x, p.z, p.y + 0.5);
    if (!st.onGround || st.jet > 0.1 || waterAt - gy > 0.15 || Math.abs(groundAt(p.x + 0.4, p.z, p.y + 0.5) - groundAt(p.x - 0.4, p.z, p.y + 0.5)) > 0.25 || Math.abs(groundAt(p.x, p.z + 0.4, p.y + 0.5) - groundAt(p.x, p.z - 0.4, p.y + 0.5)) > 0.25) return null;
    return { x: p.x, z: p.z, y: gy + 0.47, ry: st.yaw - Math.PI, kind: 'stool', gy };
  }
  function sitDown(s) { // the body sits a little forward of the seat's centre: the life-support pack clears a backrest
    st.sit = { s, k: 0, base: st.pos.clone(), out: false, tx: s.x + Math.sin(s.ry) * 0.12, tz: s.z + Math.cos(s.ry) * 0.12 }; st.vel.set(0, 0, 0); st.nearSeat = null; }
  function standUp() { // up and a step forward, onto whatever floor is in front of the seat
    const sd = st.sit; if (!sd || sd.out) return;
    const x = sd.s.x + Math.sin(sd.s.ry) * 0.6, z = sd.s.z + Math.cos(sd.s.ry) * 0.6;
    sd.base = new THREE.Vector3(x, groundAt(x, z, sd.s.y + 0.1), z); sd.out = true;
  }

  // ---------- weather ----------
  const weather = createWeather(key, { force: opts.weather, dawn: sunDir.y > -0.1 && sunDir.y < 0.2 });
  const wx = weather.v;
  const rain = canRain(key) ? createRain(Math.round(q.motes * 4)) : null; if (rain) scene.add(rain.mesh);
  let flash = 0, flashNext = 12, thunder = 0, envW = -1;
  const dustCol = new THREE.Color(...(W.stormCol || W.dustCol));

  // ---------- day and night ----------
  let day = 1, night = 0, indoor = 0; // indoor: 0 outside, 1 inside a room (eased)
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(); const tmpV2 = new THREE.Vector2();
  function applySun() {
    const e = sunDir.y;
    day = ss(-0.08, 0.3, e); night = 1 - ss(-0.2, 0.04, e);
    const setK = ss(-0.2, 0.0, e) * (1 - ss(0.06, 0.42, e));
    skyU.uSun.value.copy(sunDir);
    sun.intensity = S.sunI * ss(-0.03, 0.12, e) * (1 - 0.82 * wx.overcast) * (1 - 0.6 * wx.dust); // cloud and dust take the sun away
    sun.color.setRGB(...S.sunCol).lerp(tmpC.setRGB(1.0, 0.55, 0.28), 1 - ss(0.0, 0.3, e));
    hemi.intensity = W.hemi[2] * (0.4 + 0.6 * day);
    hemi.color.set(W.hemi[0]).lerp(tmpC.setRGB(0.16, 0.19, 0.27), 1 - day).lerp(tmpC.setRGB(0.56, 0.6, 0.66), wx.overcast * 0.85 * day);
    hemi.intensity *= (1 - 0.3 * wx.overcast) * (1 - 0.2 * wx.rain); hemi.intensity += flash * 3;
    // fog takes the colour of the horizon
    scene.fog.color.set(S.nightHor).lerp(tmpC.set(S.dayHor), day).lerp(tmpC.set(S.setHor), setK * 0.45 * (1 - wx.overcast));
    { const f = scene.fog.color, l = f.r * 0.3 + f.g * 0.55 + f.b * 0.15; // grey under cloud, pale in mist, brown in dust
      f.lerp(tmpC.setScalar(l * 0.85), wx.overcast * 0.65).lerp(tmpC.setRGB(0.74, 0.74, 0.72).multiplyScalar(0.12 + 0.88 * day), wx.mist * 0.55).lerp(tmpC.copy(dustCol).multiplyScalar(0.08 + 0.92 * day), wx.dust * 0.85); }
    scene.fog.density = W.fog * wx.fog;
    // the air: sun glow in the haze, and how fast it thins with height
    ATMO.sun.x = sunDir.x; ATMO.sun.y = sunDir.y; ATMO.sun.z = sunDir.z;
    const glow = (S.haze ?? 1) * ss(-0.1, 0.05, e) * (0.35 + 0.65 * day + setK) * (1 - 0.85 * wx.overcast);
    ATMO.sunCol.x = sun.color.r * glow * 0.55; ATMO.sunCol.y = sun.color.g * glow * 0.55; ATMO.sunCol.z = sun.color.b * glow * 0.55;
    ATMO.p.x = 1 / ((W.airH || 450) * wx.low); ATMO.p.y = W.airY ?? 0; ATMO.p.z = 6;
    scene.environmentIntensity = (0.12 + 0.55 * day) * (1 - 0.7 * indoor) * (1 - 0.45 * wx.overcast) * (1 - 0.25 * wx.rain);
    hemi.intensity *= 1 - 0.6 * indoor;
    renderer.toneMappingExposure = W.expo * (1 + 0.55 * night) * (1 - 0.3 * wx.overcast) * (1 - 0.18 * wx.rain); // a grey day is a dim one, a wet one dimmer
    night0 = night;
    for (const l of lamps) { if (l.light) l.light.intensity = l.night !== undefined ? (l.day ?? 0) + ((l.night) - (l.day ?? 0)) * night : l.light.intensity; else if (l.mat) l.mat.emissiveIntensity = l.day + (l.night - l.day) * night; }
    { // the lander's landing lights: full only while it flies; parked they fall to a low glow (at full power they
      // floodlit the field and bleached anything in front of the lander, the rover's cab included, from 30 m off)
      const crewed = st.phase === 'descent' || st.phase === 'pilot' || st.phase === 'ascent';
      const want = crewed ? (sim.s.landed ? 700 : 2600) : 160; landK += (want - landK) * 0.08;
      for (const sp of lights) sp.intensity = night * landK; }
    { // the helmet lamp: auto comes on with the dark; low, medium and high are set by hand (H), each reaching further
      const L = LAMP[st.lamp], k = st.lamp === 'auto' ? night : st.lamp === 'off' ? 0 : 1;
      astro.spot.intensity = L.i * k; astro.spot.distance = L.d; astro.spot.angle = L.a; astro.lampM.color.setScalar(0.3 + k * L.g); }
    for (const lm of lander.userData.lamps) lm.material.color.setScalar(0.3 + night * 6);
    skyU.uCover.value = wx.cover; skyU.uOvercast.value = wx.overcast; skyU.uDust.value = wx.dust; skyU.uFlash.value = flash;
    skyU.uClouds.value = S.clouds > 0 ? S.clouds + (1 - S.clouds) * wx.overcast : 0;
    skyU.uMist.value = wx.mist; skyU.uRain.value = wx.rain; skyU.uFog.value.copy(scene.fog.color);
    stars.u.uSt.value = Math.min(1, (S.stars + (1 - day) * 0.9) * (1 - (1 - S.stars) * ss(-0.12, 0.02, e)) * (1 - wx.overcast) * (1 - wx.dust) * (1 - 0.6 * wx.mist)); // the same as the sky shader's st
    // the light reflected in things follows the sky: redrawn as the sun moves or the weather changes
    if (!envDir || envDir.angleTo(sunDir) > 0.06 || Math.abs(wx.overcast + wx.dust - envW) > 0.08) {
      envDir = sunDir.clone(); envW = wx.overcast + wx.dust; const fl = skyU.uFlash.value; skyU.uFlash.value = 0; const old = envTex; envTex = pm.fromScene(envScene, 0.04).texture; scene.environment = envTex; if (old) old.dispose(); skyU.uFlash.value = fl;
    }
  }
  applySun();

  function spawnDust(n, L, spMin, spMax, lift) {
    if (W.dust <= 0) return;
    const gy = groundAt(L.x, L.z);
    for (let k = 0; k < n; k++) { const i = dustI++ % dustN; const an = Math.random() * 6.28, sp = spMin + Math.random() * (spMax - spMin); dustPos.set([L.x + Math.cos(an) * 1.5, gy + 0.3, L.z + Math.sin(an) * 1.5], i * 3); dustVel.set([Math.cos(an) * sp, lift * Math.random(), Math.sin(an) * sp], i * 3); }
  }
  const focus = new THREE.Vector3();
  // the ground round the landing point, the plants on it and the shaders are all ready before you see anything
  let isReady = false;
  const ready = (async () => {
    const f = new THREE.Vector3(sim.s.pos.x, 0, sim.s.pos.z), t0 = performance.now();
    const tr = terrain.ready(f, 1);
    while (performance.now() - t0 < 6000) { terrain.update(f); scatter.update(f); if (!terrain.busy && !scatter.busy) break; await new Promise((r) => setTimeout(r, 30)); }
    await tr; await built;
    camera.position.set(f.x, at(f.x, f.z) + 40, f.z + 30); camera.lookAt(f.x, at(f.x, f.z), f.z);
    cullLights(true);
    try { await renderer.compileAsync(scene, camera); } catch (e) { /* older browsers compile on first draw */ }
    isReady = true;
  })();
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let camYawS = null;
  // first person: the astronaut's body is hidden (its helmet lamps stay lit), the eye sits in the helmet,
  // in the rover's driving seat, or at the lander's front window (the lander itself is hidden then)
  let bodyShown = true;
  function showBody(v) { if (v === bodyShown) return; bodyShown = v; astro.root.traverse((o) => { if (o.isMesh) o.visible = v; }); }
  let forearms = false;
  function showForearms(v) { if (v === forearms) return; forearms = v; for (const A of [astro.armL, astro.armR]) A.mid.traverse((o) => { if (o.isMesh) o.visible = v || bodyShown; }); astro.suit.visible = v || bodyShown; }
  // the driver's eye: in the helmet of the seated astronaut (over the steering wheel, under the roll cage)
  const EYE_WALK = 1.62, EYE_SEAT = new THREE.Vector3(-0.42, 2.25, -0.06), EYE_LANDER = new THREE.Vector3(0, 3.3, -2.0);
  const _eye = new THREE.Vector3(), _look = new THREE.Vector3(), _q = new THREE.Quaternion();

  return {
    keepOut: (fn) => scatter.setKeepOut(fn), // a game can clear scattered rocks and trees off an area (the rally's racing line)
    scene, camera, key, W, pois, st, astro, groundAt, // groundAt: for the games (games/), which play on this ground
    get wind() { return W.wind; },
    get gravity() { return W.g; },
    get sunElev() { return Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)); },
    get night() { return night; },
    // the weather now, and a nudge on to the next kind
    get weather() { return weather.name; }, get weatherKind() { return weather.kind; },
    nextWeather() { return weather.next(); },
    setWeather(k, secs) { weather.set(k, secs); },
    landerPos: () => sim.s.pos,
    thrust: () => sim.s.thrust,
    setSun(v) { sunDir.copy(v).normalize(); },
    setSky(list) { skyList = list; }, get sky() { return skyList; },
    setMeteors(rate, shower) { meteorSky.rate = rate; meteorSky.shower = shower; }, // meteors a second (sky.js), and the shower's radiant
    skipToLanded(x = 0, z = 0, yaw = 0.3) { sim.place(x, groundAt(x, z) + 0.05, z, yaw); sim.s.auto = null; sim.s.aglHold = 0; sim.s.wasContact = true; sim.s.contact = true; sim.s.landed = true; sim.s.thrust = 0; st.phase = 'pilot'; },
    stepOut() {
      if (st.phase !== 'pilot' || !sim.s.landed) return false;
      st.phase = 'walk'; astro.root.visible = true;
      if (!roverOut) { // unload the rover beside the lander, facing the same way
        const [rx, rz] = clearSpot(ringAround(sim.s.pos.x, sim.s.pos.z, sim.s.yaw, 7));
        rv.place(rx, rz, sim.s.yaw); veh.visible = true; roverOut = true;
      }
      const off = new THREE.Vector3(-1.6, 0, -4.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), sim.s.yaw);
      st.pos.copy(sim.s.pos).add(off); st.pos.y = groundAt(st.pos.x, st.pos.z); st.vel.set(0, 0, 0); st.yaw = sim.s.yaw; st.camDist = 7;
      st.camYaw = Math.atan2(off.x, off.z) + 0.55; camD = null; // the camera out on the open side, the lander standing behind you in the shot
      return true;
    },
    ready,
    get loading() { return !isReady ? 1 : terrain.busy + scatter.busy; },
    // back to the lander from wherever you have walked (the way off the planet is from its cabin)
    get roverOut() { return roverOut; },
    // first or third person
    setView(v) { st.view = v === undefined ? (st.view === 'first' ? 'third' : 'first') : v; if (st.view === 'first') { st.camPitch = 0.22; st.camOff = 0; } else if (st.camDist < 4) st.camDist = st.phase === 'walk' ? 7 : st.phase === 'drive' ? 12 : 22; return st.view; },
    // what the ears need, for the planet's soundscape: where you are, the light, the wind, the water, the rover
    listen() {
      const p = st.phase === 'walk' || st.phase === 'ride' ? st.pos : st.phase === 'drive' ? rv.s.pos : sim.s.pos;
      const near = {}; for (const o of pois) near[o.name] = Math.max(0, Math.hypot(p.x - o.x, p.z - o.z) - o.r);
      return { key, phase: st.phase, day, night, wind: windNow.length(), near, rain: wx.rain, dust: wx.dust, thunder, indoor,
        river: key === 'ekatva' ? Math.abs(p.x - RIVER(p.z)) : Infinity, riverX: key === 'ekatva' ? RIVER(p.z) : 0, windK: W.wind * wx.wind, wet: Math.max(0, waterAt - groundAt(p.x, p.z)),
        speed: st.phase === 'drive' ? Math.abs(rv.s.speed) : 0, splash: st.phase === 'drive' ? rv.s.splash : 0, float: st.phase === 'drive' && rv.s.float, thr: st.phase === 'drive' ? rv.s.thr || 0 : 0,
        walking: st.phase === 'walk' && Math.hypot(st.vel.x, st.vel.z) > 0.5, camYaw: st.camYaw, x: p.x, z: p.z, pois,
        // the suit: the stride's phase and speed, what is underfoot, the jetpack, and counters for one-off sounds
        gait: astro.gait.phase % 1, stepV: st.hs || 0, onGround: st.onGround, sit: !!st.sit, under: underfoot(), jet: st.jet,
        landN: st.landN || 0, scanN: st.scanN || 0, scanDone: !!(st.scan && st.scan.result), beaconN: beacons.length, lampN: st.lampN || 0 };
    },
    rover: rv.s,
    // which body the rover's driving model wears: 'rover' (two seats) or 'crawler' (six); swapped on foot, in place
    get vehicle() { return vkind; },
    get seatCount() { return vkind === 'crawler' ? CSEATS.length : 2; },
    setVehicle(kind) {
      if (kind === vkind || st.phase === 'drive' || (kind !== 'rover' && kind !== 'crawler')) return false;
      if (kind === 'crawler' && !crawler) { crawler = buildCrawler(); crawler.visible = false; scene.add(crawler); }
      const was = veh; veh = kind === 'crawler' ? crawler : rover; vkind = kind; veh.userData.beam = st.beam;
      [RV_HW, RV_HL] = kind === 'crawler' ? [CRAWLER_HW, CRAWLER_HL] : [1.5, 2.65];
      was.visible = false; veh.visible = roverOut;
      if (roverOut) { const [rx, rz] = clearSpot([[rv.s.pos.x, rv.s.pos.z], ...ringAround(rv.s.pos.x, rv.s.pos.z, rv.s.yaw, 3)]); rv.place(rx, rz, rv.s.yaw); }
      return true;
    },
    // seat i of the vehicle (0 is the driver's), in the world: its cushion top, and the vehicle's turn
    seatAt(i, out) { const list = vkind === 'crawler' ? CSEATS : [SEAT, PAS_SEAT]; const v = list[i]; if (!v || !roverOut) return null; return out.copy(v).applyQuaternion(veh.quaternion).add(veh.position); },
    get vehicleQuat() { return veh.quaternion; },
    // riding as a friend's passenger: Together moves you with their vehicle each frame
    ride(yaw) { if (st.phase !== 'walk') return false; if (st.sit) standUp(); st.phase = 'ride'; st.rideYaw = yaw || 0; st.camDist = Math.max(st.camDist, 9); camYawS = null; st.camOff = 0; return true; },
    rideFrame(pos, quat, dt) {
      if (st.phase !== 'ride') return; astro.root.position.copy(pos); astro.root.quaternion.copy(quat); seatAstronaut(astro, 0, dt, 'lap');
      st.pos.copy(pos); st.vel.set(0, 0, 0); st.rideYaw = _rideE.setFromQuaternion(quat, 'YXZ').y;
    },
    unride(side) { // out of a friend's vehicle: stepped down beside it (side: a world point to step to)
      if (st.phase !== 'ride') return false; st.phase = 'walk'; if (side) st.pos.set(side.x, 0, side.z);
      st.pos.y = groundAt(st.pos.x, st.pos.z); st.vel.set(0, 0, 0); st.yaw = st.rideYaw; astro.root.quaternion.identity(); astro.root.rotation.set(0, st.yaw, 0); st.camDist = 7; return true;
    },
    // into the rover (when next to it) or out of it
    drive() {
      if (st.phase === 'walk' && roverOut && st.pos.distanceTo(rv.s.pos) < Math.max(4.5, RV_HL + 1.6)) { st.phase = 'drive'; st.camDist = 12; camYawS = null; st.camOff = 0; return true; }
      if (st.phase === 'drive') {
        if (Math.abs(rv.s.speed) > 2) return false;
        const o = new THREE.Vector3(-(RV_HW + 0.8), 0, vkind === 'crawler' ? -CRAWLER_HL * 0.45 : 0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), rv.s.yaw);
        st.phase = 'walk'; st.pos.copy(rv.s.pos).add(o); st.pos.y = groundAt(st.pos.x, st.pos.z); st.vel.set(0, 0, 0); st.yaw = rv.s.yaw; st.camYaw = rv.s.yaw + 0.4; st.camDist = 7;
        astro.root.rotation.set(0, rv.s.yaw, 0); return true;
      }
      return false;
    },
    // the rover drives itself to you (shown with a fade by the caller)
    summon() {
      if (st.phase !== 'walk') return false;
      const home = insideBuilding(st.pos.x, st.pos.z);
      let cands = ringAround(st.pos.x, st.pos.z, st.yaw, 5);
      if (home) { // you are in a building: the rover comes to the nearest clear spot just outside it
        const a0 = Math.atan2(st.pos.z - home.z, st.pos.x - home.x); cands = [];
        for (let r = home.r + 6; r < home.r + 40; r += 4) for (let k = 0; k < 24; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12); cands.push([home.x + Math.cos(a) * r, home.z + Math.sin(a) * r]); }
      }
      const [rx, rz] = clearSpot(cands);
      rv.place(rx, rz, st.yaw); veh.visible = true; roverOut = true; return true;
    },
    recall() { if (st.phase === 'drive') { st.phase = 'walk'; astro.root.rotation.set(0, 0, 0); } if (st.phase !== 'walk') return false; st.phase = 'pilot'; astro.root.visible = false; st.camDist = 22; st.camYaw = sim.s.yaw + 0.5; camYawS = null; return true; },
    setQuality(nq) {
      const mapChanged = nq.shadowMap !== q.shadowMap; q = nq;
      sun.castShadow = q.shadows; if (mapChanged) { sun.shadow.mapSize.set(q.shadowMap, q.shadowMap); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      scatter.setQuality(q); makeCovers(); visorEvery = visorRate(q);
      const cq = q.grass && q.grass.r >= 46 ? 2 : q.grass && q.grass.r >= 36 ? 1 : 0; if (sky.material.defines.CQ !== cq) { sky.material.defines.CQ = cq; sky.material.needsUpdate = true; }
    },
    // sit on the nearest seat in reach (st.nearSeat), or get up again (st.sit is set while seated)
    // Q: scan what is in the middle of the view, and ping the places round you (their labels show for a while)
    scan() { if (st.phase !== 'walk' && st.phase !== 'drive') return false; const p = st.phase === 'drive' ? rv.s.pos : st.pos;
      st.scanN = (st.scanN || 0) + 1; st.scan = { t: 0, x: p.x, y: groundAt(p.x, p.z, p.y + 0.5), z: p.z, result: null }; st.pingT = 9; if (st.phase === 'walk' && !st.sit) { st.act = 'scan'; st.actT = 1.4; } return true; },
    // Z: wave
    wave() { if (st.phase !== 'walk' || st.sit) return false; st.act = 'wave'; st.actT = 2.4; return true; },
    // a gesture (for the emote wheel): cheer, point, thumbs, bow, wave
    gesture(kind, secs = 2.4) { if (st.phase !== 'walk' || st.sit) return false; st.act = kind; st.actT = secs; return true; },
    // G: plant a beacon where you stand, or pick up the one you are standing at
    beacon() {
      if (st.phase !== 'walk') return false;
      const near = beacons.findIndex((b) => Math.hypot(b.x - st.pos.x, b.z - st.pos.z) < 2.5);
      if (near >= 0) { const [b] = beacons.splice(near, 1); scene.remove(b.g); st.lander.msg = b.name + ' picked up'; st.lander.msgT = 1.6; return true; }
      if (beacons.length >= 5) { st.lander.msg = 'Five beacons out: pick one up first (G beside it)'; st.lander.msgT = 2.2; return true; }
      const n = [1, 2, 3, 4, 5].find((k) => !beacons.some((b) => b.n === k)), g = new THREE.Group();
      const x = st.pos.x - Math.sin(st.yaw) * 0.9, z = st.pos.z - Math.cos(st.yaw) * 0.9, y = groundAt(x, z, st.pos.y + 0.5);
      g.add(new THREE.Mesh(beaconGeo, beaconPost)); const lamp = new THREE.Mesh(beaconLamp, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.6, 0.6) })); lamp.position.y = 2.25; g.add(lamp);
      lamp.material.color.set(n === 1 ? 0xff5a3c : n === 2 ? 0x5ad1ff : n === 3 ? 0x8cff6a : n === 4 ? 0xffd23c : 0xd27bff); const tint = lamp.material.color.clone(); lamp.material.color = new THREE.Color(); lamp.userData.tint = tint;
      const light = new THREE.PointLight(tint, 0, 14, 2); light.position.y = 2.25; g.add(light);
      g.position.set(x, y, z); scene.add(g);
      const b = { n, name: 'Beacon ' + n, x, y, z, g, lamp, light, ph: Math.random() }; beacons.push(b);
      st.lander.msg = b.name + ' planted'; st.lander.msgT = 1.6; return true;
    },
    get beacons() { return beacons; },
    // H: in the rover, dipped or high beam; on foot, the helmet lamp's level
    lights() {
      if (st.phase === 'drive') { st.beam = st.beam === 'high' ? 'dipped' : 'high'; veh.userData.beam = st.beam; rv.s.msg = st.beam === 'high' ? 'Headlamps: high beam' : 'Headlamps: dipped'; rv.s.msgT = 1.6; return true; }
      if (st.phase !== 'walk') return false;
      st.lampN = (st.lampN || 0) + 1; st.lamp = LAMP_ORDER[(LAMP_ORDER.indexOf(st.lamp) + 1) % LAMP_ORDER.length]; st.lander.msg = LAMP_NAME[st.lamp]; st.lander.msgT = 1.6; return true;
    },
    sit() { if (st.phase !== 'walk') return false; if (st.sit) { standUp(); return true; } const s = st.nearSeat || groundSeat(); if (!s) return false; sitDown(s); return true; },
    // settled in a seat (not on the way down or up): the time to rest
    get seated() { return !!(st.sit && !st.sit.out && st.sit.k > 0.85); },
    board() { if (st.phase !== 'walk') return false; if (st.pos.distanceTo(sim.s.pos) > 7) return false; st.phase = 'pilot'; astro.root.visible = false; st.camDist = 22; return true; },
    takeOff() { if (st.phase !== 'pilot') return; st.phase = 'ascent'; st.t = 0; sim.s.auto = 'ascent'; },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    labels() {
      const out = pois.map((p) => ({ name: p.name, pos: new THREE.Vector3(p.x, at(p.x, p.z) + 12, p.z) }));
      if (st.phase === 'walk' || st.phase === 'drive') out.push({ name: 'Lander', pos: sim.s.pos.clone().add(new THREE.Vector3(0, 6.5, 0)), lander: true });
      if (st.phase === 'walk' && roverOut) out.push({ name: 'Rover', pos: rv.s.pos.clone().add(new THREE.Vector3(0, 3.2, 0)), lander: true });
      for (const b of beacons) out.push({ name: b.name, pos: new THREE.Vector3(b.x, b.y + 3, b.z), beacon: true });
      return out;
    },
    get here() { return st.phase === 'walk' || st.phase === 'ride' ? st.pos : st.phase === 'drive' ? rv.s.pos : sim.s.pos; },
    get room() { return st.phase === 'walk' ? zoneAt(st.pos.x, st.pos.z, st.pos.y) : null; },
    get layout() { return { boxes, floors, zones, colliders, seats }; },
    ground: (x, z) => groundAt(x, z), get astro() { return astro; },
    update(dt, input) {
      if (!isReady) return;
      terrain.time.value += dt; skyU.uTime.value = terrain.time.value;
      const t = terrain.time.value;
      weather.update(dt);
      // lightning in heavy rain: a flash (sometimes a double one) every half minute or so, thunder after it
      if (wx.rain > 0.7) { flashNext -= dt; if (flashNext <= 0) { flash = 1; thunder++; flashNext = Math.random() < 0.3 ? 0.25 : 15 + Math.random() * 35; } }
      flash = Math.max(0, flash - dt * 7);
      applySun();
      const gust = 0.6 + 0.4 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
      windNow.set(windDir.x, 0, windDir.y).multiplyScalar(W.wind * wx.wind * 14 * gust * (1 + 0.3 * wx.dust * Math.sin(t * 1.3)));
      wind.amount.value = W.wind * (0.6 + 0.4 * wx.wind);
      // ---- the lander ----
      const L = sim.s;
      if (st.phase === 'descent') {
        const any = input.fwd || input.turn || input.strafe || input.up;
        if (any && L.agl < 400) { L.auto = null; L.aglHold = Math.min(L.agl, 60); st.phase = 'pilot'; sim.say('Manual control'); }
      }
      const pilotIn = st.phase === 'pilot' ? { fwd: input.fwd, strafe: input.strafe, turn: input.turn, up: input.up, down: input.down, boost: input.boost } : { fwd: 0, strafe: 0, turn: 0, up: false, down: false };
      sim.update(dt, pilotIn);
      if (st.phase === 'descent' && L.landed) { L.auto = null; L.aglHold = 0; st.phase = 'pilot'; }
      if (st.phase === 'ascent') { st.t += dt; if (st.t > 7.5 || L.agl > 450) st.done = true; }
      if (st.phase === 'pilot' || st.phase === 'descent') scatter.collide(L.pos, 2.6, L.pos.y);
      L.pos.x = THREE.MathUtils.clamp(L.pos.x, -BOUND, BOUND); L.pos.z = THREE.MathUtils.clamp(L.pos.z, -BOUND, BOUND);
      poseLander(lander, L, t);
      if (L.agl < 18 && L.thrust > 0.15) spawnDust(Math.round(26 * L.thrust * (1 - L.agl / 18)), L.pos, 8, 20, 3);
      for (const l of lamps) { if (l.kind === 'beacon' && l.m) l.m.visible = ((t + l.phase) % 1.6) < 0.14; if (l.flicker) l.m.scale.setScalar(0.85 + 0.15 * Math.sin(t * 13 + l.m.position.x)); }
      for (const l of lander.userData.lights || []) { if (l.kind === 'beacon') l.m.visible = ((t + l.phase) % 1.6) < 0.14; else if (l.kind === 'strobe') l.m.visible = ((t + l.phase) % 1.1) < 0.06; }
      for (let i = 0; i < dustN; i++) { const k = i * 3; if (dustPos[k + 1] < -1e4) continue; dustVel[k + 1] -= g * 0.15 * dt; for (let a = 0; a < 3; a++) { dustVel[k + a] *= 1 - dt * (0.4 + W.dust); dustPos[k + a] += dustVel[k + a] * dt; } if (dustPos[k + 1] < groundAt(dustPos[k], dustPos[k + 2])) { dustVel[k] = dustVel[k + 1] = dustVel[k + 2] = 0; } }
      dustGeo.attributes.position.needsUpdate = true; dust.material.opacity = W.dust > 0 ? 0.35 : 0;
      if ((dustLtN = (dustLtN + 1) % 30) === 1) { dustLt = lightLevel(scene); dust.material.color.copy(dustBase).multiplyScalar(Math.min(1, dustLt * 0.85)); }
      if (water) {
        for (let i = 0; i < spN; i++) { const k = i * 3; if (spPos[k + 1] < -1e4) continue; spVel[k + 1] -= g * dt; spPos[k] += spVel[k] * dt; spPos[k + 1] += spVel[k + 1] * dt; spPos[k + 2] += spVel[k + 2] * dt; if (spPos[k + 1] < waterAt - 0.1) spPos[k + 1] = -1e5; }
        spGeo.attributes.position.needsUpdate = true;
        // the wake follows whoever is moving through the water
        const inWater = (roverOut && (rv.s.float || rv.s.depth > 0.3)) ? rv.s : null;
        if (inWater) { wake.x = rv.s.pos.x; wake.z = rv.s.pos.z; wake.speed = Math.abs(rv.s.speed); wake.on = true; }
        else if (st.phase === 'walk' && waterAt - groundAt(st.pos.x, st.pos.z) > 0.3) { wake.x = st.pos.x; wake.z = st.pos.z; wake.speed = Math.hypot(st.vel.x, st.vel.z) * 0.5; wake.on = true; }
        else wake.on = false;
        const dz = tmpC.set(S.nightZen).lerp(tmpC2.set(S.dayZen), day);
        water.update(t, sunDir, sun.color, Math.max(0.15, S.sunI * ss(-0.03, 0.12, sunDir.y) / 2.5), day, dz, scene.fog.color, wake, [...(roverOut ? veh.userData.lamps || [] : []), astro.spot]);
      }

      // ---- the rover ----
      if (roverOut) {
        const driving = st.phase === 'drive';
        placeLanderSolids(); if (!colliders.includes(landerSolids[0])) colliders.push(...landerSolids);
        rv.update(dt, driving ? { fwd: input.fwd, turn: THREE.MathUtils.clamp(input.turn + input.strafe, -1, 1), brake: input.jump, boost: input.run } : { fwd: 0, turn: 0, brake: true, boost: false });
        { const ox = rv.s.pos.x, oz = rv.s.pos.z; pushOutOfBoxes(rv.s.pos, 2.0, rv.s.pos.y + 0.3);
          if (Math.hypot(rv.s.pos.x - ox, rv.s.pos.z - oz) > 0.02) { rv.s.speed *= 0.4; if (rv.s.vel) rv.s.vel.multiplyScalar(0.4); } } // hit a wall: most of the speed is lost
        (vkind === 'crawler' ? poseCrawler : poseRover)(veh, rv.s, rv.groundAt, night, t, dt);
        if (rv.s.splash > 0.3 && Math.random() < Math.min(1, rv.s.splash * 0.5)) spawnSplash(Math.ceil(rv.s.splash), rv.s.pos.x, rv.s.pos.z, rv.s.yaw, Math.abs(rv.s.speed) + 1);
        for (const l of veh.userData.lights || []) if (l.kind === 'beacon') l.m.visible = ((t + l.phase) % 1.6) < 0.14;
        if (driving) { // the astronaut sits in the driver's seat
          seatW.copy(vSeat()).applyQuaternion(veh.quaternion).add(veh.position);
          astro.root.position.copy(seatW); astro.root.quaternion.copy(veh.quaternion);
          seatAstronaut(astro, rv.s.steer, dt, veh.userData.cockpit.grip);
          astro.spot.intensity = night * 3; // the helmet lamp dimmed at the wheel: at arm's length it glares off the dash (the headlamps light the way)
          st.pos.copy(rv.s.pos);
          if (Math.abs(rv.s.speed) > 3 && W.dust > 0 && Math.random() < 0.6) spawnDust(2, new THREE.Vector3(rv.s.pos.x - Math.sin(rv.s.yaw) * -2.2, 0, rv.s.pos.z - Math.cos(rv.s.yaw) * -2.2), 0.5, 2, 1.5);
        }
      }
      // ---- on foot ----
      if (st.phase !== 'walk') { st.sit = null; st.nearSeat = null; stool.visible = false; }
      if (st.phase === 'walk') {
        if (st.sit && !st.sit.out && (input.fwd || input.side || input.jump)) standUp(); // moving gets you up
        const px0 = st.pos.x, pz0 = st.pos.z;
        let sitE = 0;
        if (!st.sit) {
        const fwd = new THREE.Vector3(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw)), right = new THREE.Vector3(Math.cos(st.camYaw), 0, -Math.sin(st.camYaw));
        const mv = new THREE.Vector3().addScaledVector(fwd, input.fwd).addScaledVector(right, input.side);
        const moving = mv.lengthSq() > 0; if (moving) mv.normalize();
        // uphill is slower, downhill a little faster
        let grade = 0; if (moving) grade = (groundAt(st.pos.x + mv.x * 0.6, st.pos.z + mv.z * 0.6, st.pos.y) - groundAt(st.pos.x, st.pos.z, st.pos.y)) / 0.6;
        const wdepth = waterAt - groundAt(st.pos.x, st.pos.z), swim = wdepth > 1.35;
        // stairs and slopes: slower up, not faster down a stair (a stair's slope is about 0.6)
        const top = (input.run ? 5.4 : 2.1) * THREE.MathUtils.clamp(1 - grade * (grade > 0.4 ? 0.8 : 1.1), 0.45, grade < -0.35 ? 0.95 : 1.25) * (swim ? 0.45 : wdepth > 0.2 ? 1 - Math.min(0.6, wdepth * 0.45) : 1);
        if (moving) st.yaw = Math.atan2(-mv.x, -mv.z);
        // grip depends on gravity: low gravity means less traction, so you slide and drift
        const grip = st.onGround ? THREE.MathUtils.clamp(W.g * 9, 1.6, 10) : 0.4;
        st.vel.x = THREE.MathUtils.lerp(st.vel.x, mv.x * top, 1 - Math.exp(-dt * grip)); st.vel.z = THREE.MathUtils.lerp(st.vel.z, mv.z * top, 1 - Math.exp(-dt * grip));
        const lowG = W.g < 0.4;
        // forgiving jumps: a press counts for a moment before you land (buffer), and you can still jump just after
        // walking off an edge (coyote time); holding Space does not bounce you along
        st.jPress = !!input.jump && !st.jHeld; if (st.jPress) st.jBuf = 0.15; st.jHeld = !!input.jump; st.jBuf = Math.max(0, (st.jBuf || 0) - dt);
        st.coyote = st.onGround ? 0.12 : Math.max(0, (st.coyote || 0) - dt);
        if (st.jBuf > 0 && st.coyote > 0 && st.vel.y <= 0.5) { st.vel.y = 3.3; st.onGround = false; st.jBuf = 0; st.coyote = 0; st.jPress = false; }
        else if (st.onGround && lowG && moving && input.run) { st.vel.y = 1.3; st.onGround = false; } // the lope
        // the jetpack: press Space again in the air and hold it; it lifts a little more than your weight and lets you
        // steer, for about three and a half seconds of fuel, which refills on the ground
        if (st.onGround) { st.jetArm = false; st.fuel = Math.min(1, st.fuel + dt * 0.3); }
        else if (st.jPress && !st.jetArm) st.jetArm = true; // a second press, in the air
        const jetOn = !st.onGround && st.jetArm && input.jump && st.fuel > 0 && !swim;
        st.jet += ((jetOn ? 1 : 0) - st.jet) * (1 - Math.exp(-dt * (jetOn ? 10 : 6)));
        if (jetOn) { if (st.fuel > 0 && st.fuel - dt * 0.28 <= 0) ach('fumes'); st.fuel = Math.max(0, st.fuel - dt * 0.28); st.vel.y = Math.min(4.2, st.vel.y + g * 1.3 * dt); st.vel.x = THREE.MathUtils.lerp(st.vel.x, mv.x * top * 0.9, 1 - Math.exp(-dt * 2.2)); st.vel.z = THREE.MathUtils.lerp(st.vel.z, mv.z * top * 0.9, 1 - Math.exp(-dt * 2.2)); }
        st.vel.y -= g * dt;
        st.vel.x += windNow.x * W.drag * 0.05 * dt; st.vel.z += windNow.z * W.drag * 0.05 * dt;
        const yBefore = st.pos.y; // floors are judged from here: a fast fall must not pass through a floor in one frame
        st.pos.addScaledVector(st.vel, dt); const mx = st.pos.x, mz = st.pos.z;
        placeLanderSolids();
        for (const c of colliders.includes(landerSolids[0]) ? colliders : [...colliders, ...landerSolids]) { if (c.walk === false || (c.top !== undefined && st.pos.y > c.top)) continue; const dx = st.pos.x - c.x, dz = st.pos.z - c.z, d = Math.hypot(dx, dz); if (d < c.r + 0.35 && !(c.wall && d < c.r - 4)) { const s = (c.r + 0.35) / Math.max(d, 1e-3); st.pos.x = c.x + dx * s; st.pos.z = c.z + dz * s; } }
        if (roverOut) pushOutOfRover(st.pos);
        pushOutOfBoxes(st.pos, 0.35, st.pos.y);
        scatter.collide(st.pos, 0.35, st.pos.y);
        st.pos.x = THREE.MathUtils.clamp(st.pos.x, -BOUND, BOUND); st.pos.z = THREE.MathUtils.clamp(st.pos.z, -BOUND, BOUND);
        // pushed back by a wall: keep only the part of the velocity along it, so you slide on instead of pressing in
        { const px = st.pos.x - mx, pz = st.pos.z - mz, pl = Math.hypot(px, pz); if (pl > 1e-5) { const nx = px / pl, nz = pz / pl, vn = st.vel.x * nx + st.vel.z * nz; if (vn < 0) { st.vel.x -= vn * nx; st.vel.z -= vn * nz; } } }
        if (swim) { // afloat: head above the water, carried a little by the current
          const c = water.current(st.pos.x, st.pos.z, new THREE.Vector3()); st.pos.x += c.x * dt * 0.8; st.pos.z += c.z * dt * 0.8;
          st.pos.y = waterAt - 1.25 + Math.sin(t * 2) * 0.04; st.vel.y = 0; st.onGround = true;
        }
        if (wdepth > 0.2 && (st.vel.x * st.vel.x + st.vel.z * st.vel.z) > 1 && Math.random() < 0.3) spawnSplash(1, st.pos.x, st.pos.z, st.yaw, 1.2);
        const gy = swim ? st.pos.y : groundAt(st.pos.x, st.pos.z, Math.max(st.pos.y, yBefore));
        if (st.pos.y <= gy) { if (!st.onGround && st.vel.y < -4) st.land = 0.25; if (!st.onGround && st.vel.y < -2.2) st.landN = (st.landN || 0) + 1; st.pos.y = gy; st.vel.y = 0; st.onGround = true; }
        else if (st.onGround && st.vel.y <= 0 && st.pos.y - gy < 0.45) { st.pos.y = gy; st.vel.y = 0; } // walking down a stair or off a step: keep your feet on it
        else if (st.pos.y > gy + 0.06) st.onGround = false;
        } else { // seated, or sitting down or getting up: the body eases between the standing spot and the seat
          const sd = st.sit; sd.k = sd.out ? Math.max(0, sd.k - dt * 2.6) : Math.min(1, sd.k + dt * 2.2);
          sitE = sd.k * sd.k * (3 - 2 * sd.k);
          st.pos.set(sd.base.x + (sd.tx - sd.base.x) * sitE, sd.base.y + (sd.s.y - SIT_DROP - sd.base.y) * sitE, sd.base.z + (sd.tz - sd.base.z) * sitE);
          st.vel.set(0, 0, 0); st.onGround = true;
          if (!sd.out) st.yaw = sd.s.ry + Math.PI; // the model faces -z; the seat faces (sin ry, cos ry)
          if (sd.out && sd.k <= 0) st.sit = null;
        }
        { const sd = st.sit, on = !!(sd && sd.s.kind === 'stool'); stool.visible = on; // the stool opens as you sit and folds as you stand
          if (on) { const k = Math.min(1, sd.k * 1.6); stool.position.set(sd.s.x, sd.s.gy, sd.s.z); stool.rotation.y = sd.s.ry; stool.scale.set(0.4 + 0.6 * k, k, 0.4 + 0.6 * k); } }
        // what you see eases over a step up or down (the body stays exact): no jolt at each tread or kerb
        st.visY = st.visY === undefined || Math.abs(st.pos.y - st.visY) > 0.8 ? st.pos.y : st.visY + (st.pos.y - st.visY) * (1 - Math.exp(-dt * 14));
        astro.root.position.copy(st.pos); astro.root.position.y = st.visY + SIT_DROP * sitE; astro.root.rotation.x = astro.root.rotation.z = 0;
        astro.root.rotation.y += wrapAngle(st.yaw - astro.root.rotation.y) * (1 - Math.exp(-dt * 10));
        // the gait runs on the distance really covered (not the wanted speed), so the feet do not slide against a wall
        const hs = st.hs = st.sit ? 0 : Math.min(Math.hypot(st.pos.x - px0, st.pos.z - pz0) / Math.max(dt, 1e-4), Math.hypot(st.vel.x, st.vel.z) + 0.3);
        // gestures: the jetpack's balance pose while it fires, otherwise a wave or the scanner held out, for as long as they last
        const actKind = st.jet > 0.15 ? 'jet' : st.act; if (actKind) st.actKind = actKind;
        st.actT = Math.max(0, st.actT - dt); if (st.actT <= 0 && st.act) st.act = null;
        st.actK += ((actKind ? 1 : 0) - st.actK) * (1 - Math.exp(-dt * 7));
        const ry0 = astro.root.position.y, footGround = (dx, dz) => groundAt(st.pos.x + dx, st.pos.z + dz, st.pos.y + 0.45) - ry0;
        // each foot on the tread under it (on a stair with known treads); the smooth ground still sets the body's pitch
        const onStair = (footAt(st.pos.x, st.pos.z, st.pos.y + 0.45), footOnStair), feetGround = onStair ? (dx, dz) => footAt(st.pos.x + dx, st.pos.z + dz, st.pos.y + 0.45) - ry0 : null;
        poseAstronaut(astro, { speed: hs, onGround: st.onGround, vy: st.vel.y, g: W.g, dt, t, sit: sitE, act: st.actKind, actK: st.sit ? 0 : st.actK, jet: st.jet, ground: footGround, feet: feetGround, dustCol: dustBase, dustK });
        st.sitE = sitE; // (for others in a room: how far into the seat)
        for (const j of jets) { j.material.opacity = st.jet * (0.85 + 0.15 * Math.sin(t * 47)); j.scale.set(1, 0.4 + 0.8 * st.jet, 1); }
        st.walk = astro.gait.phase * Math.PI * 2;
        // a seat within reach (benches, chairs, stadium rows registered by the buildings)
        if (!st.sit && st.onGround) { if ((seatTick = (seatTick + 1) % 4) === 0) st.nearSeat = nearestSeat(st.pos, 1.5); } else if (!st.sit) st.nearSeat = null;
      }
      // ---- camera ----
      focus.copy(st.phase === 'walk' ? _eye.set(st.pos.x, st.visY ?? st.pos.y, st.pos.z) : st.phase === 'drive' ? rv.s.pos : st.phase === 'ride' ? st.pos : L.pos).add(new THREE.Vector3(0, st.phase === 'walk' ? 1.5 : st.phase === 'drive' ? 1.8 : 3, 0));
      let yaw, dist;
      if (st.phase === 'walk') { yaw = st.camYaw; dist = st.camDist; }
      else if (st.phase === 'ride') { // a friend's passenger: the camera rides behind their vehicle (drag to look round)
        if (!input.dragging) st.camOff *= Math.exp(-dt * 0.8);
        const want = st.rideYaw + st.camOff; camYawS = camYawS === null ? want : camYawS + wrapAngle(want - camYawS) * (1 - Math.exp(-dt * 3));
        yaw = camYawS; dist = st.camDist; st.camYaw = yaw;
      }
      else if (st.phase === 'drive') { // a chase camera that swings round behind the rover as it turns
        if (!input.dragging) st.camOff *= Math.exp(-dt * (Math.abs(rv.s.speed) > 2 ? 1.2 : 0.05));
        const want = rv.s.yaw + st.camOff; camYawS = camYawS === null ? want : camYawS + wrapAngle(want - camYawS) * (1 - Math.exp(-dt * 3.5));
        yaw = camYawS; dist = st.camDist * (1 + Math.min(0.4, Math.abs(rv.s.speed) / 50)); st.camYaw = yaw;
      }
      else if (st.phase === 'pilot') {
        if (!input.dragging) st.camOff *= Math.exp(-dt * (Math.hypot(L.vel.x, L.vel.z) > 3 ? 0.8 : 0.05));
        const want = L.yaw + st.camOff; camYawS = camYawS === null ? want : camYawS + wrapAngle(want - camYawS) * (1 - Math.exp(-dt * 3));
        yaw = camYawS; dist = st.camDist * (1 + Math.min(0.5, Math.hypot(L.vel.x, L.vel.z) / 60)); st.camYaw = yaw;
      } else { if (!input.dragging) st.camYaw += dt * 0.12; yaw = st.camYaw; dist = st.phase === 'descent' ? 30 : 26; camYawS = null; }
      const fpp = st.view === 'first' && (st.phase === 'walk' || st.phase === 'drive' || st.phase === 'pilot');
      showBody(!fpp); lander.visible = !(fpp && st.phase === 'pilot');
      showForearms(fpp && st.phase === 'drive'); // driving in first person you see your gloves on the wheel
      if (fpp) {
        const lp = THREE.MathUtils.clamp(st.camPitch - 0.22, -1.5, 1.4); // level when the pitch is at its default; up to nearly straight up
        if (st.phase === 'walk') { // in the helmet, with a little bob as you walk
          const bob = st.onGround ? Math.sin(st.walk * 2) * Math.min(0.035, Math.hypot(st.vel.x, st.vel.z) * 0.008) : 0;
          camera.position.set(st.pos.x, (st.visY ?? st.pos.y) + EYE_WALK + bob, st.pos.z);
          if (waterAt - groundAt(st.pos.x, st.pos.z) > 1.35) camera.position.y = Math.max(camera.position.y, waterAt + 0.25);
          _look.set(-Math.sin(st.camYaw) * Math.cos(lp), -Math.sin(lp), -Math.cos(st.camYaw) * Math.cos(lp)).add(camera.position);
          camera.up.set(0, 1, 0); camera.lookAt(_look);
        } else { // fixed to the vehicle: it tilts and bumps with it; drag to look round
          const obj = st.phase === 'drive' ? veh : lander;
          if (!input.dragging) st.camOff *= Math.exp(-dt * 0.6);
          obj.updateMatrixWorld(); obj.getWorldQuaternion(_q);
          camera.position.copy(st.phase === 'drive' ? (vkind === 'crawler' ? CEYE : EYE_SEAT) : EYE_LANDER).applyQuaternion(_q).add(obj.getWorldPosition(_eye));
          const ly = st.camOff, lpp = st.phase === 'pilot' ? lp + 0.25 : lp + 0.24; // look a little down: the ground from the lander, the wheel and the dash from the rover
          _look.set(-Math.sin(ly) * Math.cos(lpp), -Math.sin(lpp), -Math.cos(ly) * Math.cos(lpp)).applyQuaternion(_q).add(camera.position);
          camera.up.set(0, 1, 0).applyQuaternion(_q); camera.lookAt(_look);
        }
        const minY = groundAt(camera.position.x, camera.position.z, focus.y - 1) + 0.3; if (camera.position.y < minY) camera.position.y = minY; // the floor you are on, not one above you
      } else {
        const room = st.phase === 'walk' ? zoneAt(st.pos.x, st.pos.z, st.pos.y) : null;
        if (room) dist = Math.min(dist, room.cam || 3.6); // indoors the camera comes in close
        // looking up (a negative pitch): the camera stops a little below the head and comes in closer, and the view
        // tilts up past the astronaut on its own, up to nearly overhead, rather than the camera sinking into the ground
        const pc = Math.max(st.camPitch, -0.12), upK = THREE.MathUtils.smoothstep(-st.camPitch, 0.05, 0.35);
        if (st.camPitch < -0.12) dist *= 1 - 0.55 * THREE.MathUtils.smoothstep(-st.camPitch, 0.12, 1.1);
        const off = new THREE.Vector3(Math.sin(yaw) * Math.cos(pc), Math.sin(pc), Math.cos(yaw) * Math.cos(pc));
        // a wall, pillar or roof between you and the camera brings it in front of it: quickly in, gently back out
        let want = dist;
        if (!room && camSolids.length) { camRay.set(focus, off); camRay.far = dist + 0.4; const hit = camRay.intersectObjects(camSolids, false)[0]; if (hit) want = Math.max(0.3, hit.distance - 0.25); }
        // the parked lander and the rover are solid to the camera too (upright cylinders round each, up to its height)
        if (!room) for (const [o2, r2, h2, on] of [[sim.s.pos, 4.6, 6.5, st.phase !== 'pilot'], [rv.s.pos, RV_HW + 1.1, 2.6, st.phase === 'walk']]) {
          if (!on) continue; const fx = focus.x - o2.x, fz = focus.z - o2.z, a = off.x * off.x + off.z * off.z, b = 2 * (fx * off.x + fz * off.z), c = fx * fx + fz * fz - r2 * r2;
          if (c < 0 || a < 1e-6) continue; const disc = b * b - 4 * a * c; if (disc < 0) continue; const t = (-b - Math.sqrt(disc)) / (2 * a);
          if (t > 0 && t < want && focus.y + off.y * t < o2.y + h2) want = Math.max(0.6, t - 0.3); }
        camD = camD === null || Math.abs(camD - dist) > 40 ? want : camD + (want - camD) * (1 - Math.exp(-dt * (want < camD ? 28 : 3.5)));
        if (room) camD = dist;
        // the camera follows a softly sprung point (not the body itself), so steps, stairs and landings glide
        if (!camF || camF.distanceToSquared(focus) > 100 || st.phase !== 'walk') camF = (camF || new THREE.Vector3()).copy(focus);
        else { const kf = 1 - Math.exp(-dt * 12); camF.x += (focus.x - camF.x) * kf; camF.z += (focus.z - camF.z) * kf; camF.y += (focus.y - camF.y) * (1 - Math.exp(-dt * 7)); }
        camera.position.copy(camF).addScaledVector(off, camD);
        if (st.phase === 'walk' && camD < 0.85) showBody(false); // backed against a wall: the camera is at your shoulder, so the suit is hidden
        if (room) { // and stays inside the room: within its walls and under its ceiling
          const c = Math.cos(room.a), s = Math.sin(room.a), dx = camera.position.x - room.x, dz = camera.position.z - room.z;
          const lx = THREE.MathUtils.clamp(dx * c - dz * s, -room.hw + 0.4, room.hw - 0.4), lz = THREE.MathUtils.clamp(dx * s + dz * c, -room.hd + 0.4, room.hd - 0.4);
          camera.position.x = room.x + lx * c + lz * s; camera.position.z = room.z - lx * s + lz * c;
          camera.position.y = Math.min(camera.position.y, room.ceil - 0.35);
        }
        const minY = groundAt(camera.position.x, camera.position.z, focus.y - 1) + 0.8; if (camera.position.y < minY) camera.position.y = minY;
        camera.up.set(0, 1, 0);
        if (upK > 0) { // blend from looking at the astronaut to looking along the pitch itself
          _look.copy(camF || focus).sub(camera.position).normalize();
          _eye.set(-Math.sin(yaw) * Math.cos(st.camPitch), -Math.sin(st.camPitch), -Math.cos(yaw) * Math.cos(st.camPitch));
          camera.lookAt(_look.lerp(_eye, upK).add(camera.position));
        } else camera.lookAt(camF || focus);
      }
      { const inside = st.phase === 'walk' && zoneAt(st.pos.x, st.pos.z, st.pos.y) ? 1 : 0; indoor += (inside - indoor) * (1 - Math.exp(-dt * 2.5));
        hallLight.intensity = night * indoor * 38; if (hallLight.intensity > 0.01) { const rm = inside ? zoneAt(st.pos.x, st.pos.z, st.pos.y) : null; hallLight.position.set(st.pos.x, rm ? Math.min(rm.ceil - 0.6, st.pos.y + 8) : st.pos.y + 4, st.pos.z); } }
      // the scanner: the pulse runs out over the ground; halfway through, what is under the middle of the view is read
      if (st.scan) { const sc = st.scan; sc.t += dt; const k = sc.t / 1.3;
        pulse.visible = k < 1; pulse.position.set(sc.x, sc.y + 0.15, sc.z); pulse.scale.setScalar(0.5 + 85 * (1 - (1 - Math.min(k, 1)) ** 2.2)); pulse.material.opacity = Math.max(0, 1 - k) * 0.85;
        if (!sc.result && sc.t > 0.45) sc.result = scanTarget();
        if (sc.t > 9) st.scan = null; }
      st.pingT = Math.max(0, st.pingT - dt);
      for (const b of beacons) { const on = ((t + b.ph) % 1.4) < 0.18; b.lamp.material.color.copy(b.lamp.userData.tint).multiplyScalar(on ? 6 : 0.35); b.light.intensity = on ? 3 + 10 * night0 : 0; }
      sky.position.copy(camera.position);
      stars.points.position.copy(camera.position); stars.u.uTime.value = t;
      if (skyList) { // the other worlds: discs on the sky, lit from the sun, fainter by day and in thick air
        const vis = (1 - 0.8 * day) * (1 - 0.9 * wx.overcast) * (1 - 0.6 * wx.mist) * (1 - indoor * 0.5);
        const ringOn = S.ring > 0 && skyList.axis ? 1 : 0; if (ringOn) { skyU.uRingN.value.set(...skyList.axis); if (skyList.ring) skyU.uRingR.value.set(...skyList.ring); }
        skyList.forEach((b, i) => { let m = skyDiscs[i]; if (!m) m = skyDiscs[i] = skyDisc(); if (m.parent !== scene) scene.add(m); // (the discs are shared: a new landing takes them into its own scene)
          const D = 4200, r = Math.tan(b.ang) * D * 1.4; // a little larger than true, as the eye sees a low moon
          const mo = b.moon; // a moon is drawn at its true size, brighter by day than a planet (it is close and bright)
          // a far moon smaller than a pixel or two is drawn as a point that size, as faint as its light spread over it
          let sz = mo ? Math.tan(b.ang) * D * 1.5 * (1 + 0.45 * mo.lump) : r * (b.ring ? 2.9 : 1), dim = 1; const minS = D * (camera.fov * Math.PI / 180 / innerHeight) * 1.3;
          if (mo && sz < minS) { dim = (sz / minS) ** 2 * 2.5; sz = minS; }
          _kd.set(...b.dir); m.position.copy(camera.position).addScaledVector(_kd, D); m.scale.setScalar(sz); m.lookAt(camera.position);
          const u = m.material.uniforms; u.uCol.value.setRGB(...b.col); u.uRing.value = b.ring ? 1 : 0; u.uRingIn.value = b.ring ? b.ring[0] / 2.9 : 0; u.uRingOut.value = b.ring ? b.ring[1] / 2.9 : 0;
          u.uRingOn.value = ringOn; if (ringOn) { u.uRingN.value.copy(skyU.uRingN.value); u.uRingR.value.copy(skyU.uRingR.value); } u.uDist.value = mo && mo.rd ? mo.rd : 1e9;
          u.uMoon.value = mo ? 1 : 0; if (mo) { u.uSeed.value = mo.seed; u.uLump.value = mo.lump; u.uMaria.value = mo.maria; u.uIce.value = mo.ice; u.uCol.value.multiplyScalar(0.25 + 0.75 * mo.shade); }
          _kl.set(...b.sun); m.updateMatrixWorld(); _km.extractRotation(m.matrixWorld).invert(); _kl.applyMatrix4(_km); u.uL.value.copy(_kl);
          u.uA.value = Math.min(1, dim) * (mo && !b.other ? (1 - 0.55 * day) * (1 - 0.9 * wx.overcast) * (1 - 0.6 * wx.mist) * (1 - indoor * 0.5) : vis) * THREE.MathUtils.smoothstep(b.dir[1], -0.02, 0.08); m.visible = u.uA.value > 0.005; });
        for (let i = skyList.length; i < skyDiscs.length; i++) skyDiscs[i].visible = false;
      }
      if (meteorSky.rate > 0 || meteors.streaking) { // a meteor shower tonight (sky.js): streaks where the stars show
        meteors.update(dt, camera.position, meteorSky.rate, stars.u.uSt.value * (1 - indoor), meteorSky.shower);
      }
      skyWind.addScaledVector(tmpV2.set(windNow.x, windNow.z), dt * 0.00035); skyU.uWind.value.copy(skyWind);
      { // the shadow box sits ahead of you, where you are looking (not centred on your feet, half of it behind you), is
        // larger on High, and moves in whole shadow texels across the light so the edges do not crawl as you walk
        const R = q.shadowMap >= 2048 ? 125 : 85, sc = sun.shadow.camera;
        if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.updateProjectionMatrix(); }
        const L = sunDir.y > 0 ? _sl.copy(sunDir) : _sl.set(sunDir.x, 0.05, sunDir.z).normalize();
        camera.getWorldDirection(_sf); _sf.y = 0; if (_sf.lengthSq() > 1e-6) _sf.normalize();
        _sc.copy(focus).addScaledVector(_sf, R * 0.45);
        _su.set(0, 1, 0).cross(L); if (_su.lengthSq() < 1e-6) _su.set(1, 0, 0); _su.normalize(); _sv.crossVectors(L, _su);
        const tx = (2 * R) / q.shadowMap, a = Math.round(_sc.dot(_su) / tx) * tx - _sc.dot(_su), b = Math.round(_sc.dot(_sv) / tx) * tx - _sc.dot(_sv);
        _sc.addScaledVector(_su, a).addScaledVector(_sv, b);
        sun.position.copy(_sc).addScaledVector(L, 400); sun.target.position.copy(_sc);
      }
      // stream the land, the plants and the rocks around you
      terrain.update(focus); scatter.update(focus); for (const c of covers) c.update(camera.position);
      if (rain) { // the rain falls round the eye, and not indoors
        rain.u.uTime.value = t; rain.u.uCam.value.copy(camera.position); rain.u.uWind.value.set(windNow.x, windNow.z);
        rain.u.uAmt.value = wx.rain * (1 - indoor); rain.u.uCol.value.setScalar(0.18 + 0.6 * day + flash);
      }
      if (motes) { const u = motes.uniforms; u.uOp.value = (0.55 + 0.4 * wx.dust) * (1 - wx.rain); u.uSize.value = 0.05 + 0.18 * wx.dust; u.uSun.value.copy(sunDir); u.uLight.value = 0.12 + 0.88 * THREE.MathUtils.smoothstep(sunDir.y, -0.08, 0.2);
        motes.update(focus, [windNow.x * 0.4, windNow.z * 0.4], dt, renderer.getDrawingBufferSize(_dbs).y / 2); }
      cullLights(); updateVisor(fpp);
      const here = st.phase === 'walk' || st.phase === 'ride' ? st.pos : st.phase === 'drive' ? rv.s.pos : L.pos;
      st.poi = pois.find((q) => Math.hypot(here.x - q.x, here.z - q.z) < q.r) || null;
      st.nearLander = st.phase === 'walk' && st.pos.distanceTo(L.pos) < 7;
      st.nearRover = st.phase === 'walk' && roverOut && st.pos.distanceTo(rv.s.pos) < 4.5;
      st.roverFar = st.phase === 'walk' && (!roverOut || st.pos.distanceTo(rv.s.pos) > 30);
    },
    dispose() {
      gone = true; for (const m of camSolids) m.geometry.disposeBoundsTree(); terrain.dispose(); scatter.dispose(); if (rain) rain.dispose(); stars.dispose(); covers.forEach((c) => c.dispose()); pool.dispose(); if (water) water.dispose();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      if (envTex) envTex.dispose(); pm.dispose(); renderer.toneMappingExposure = 1.0;
    },
  };
}
