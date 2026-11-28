// Aerial perspective for the surfaces: the air between you and anything far away. It replaces three.js's fog
// in every material (the fog shader chunks are swapped once, at load), so terrain, trees, buildings, grass and
// water all fade the same way:
// - the haze is thick near the ground and thins with height (an exponential atmosphere, integrated along the
//   view ray), so valleys fill with air while peaks stand out against the sky;
// - looking toward the sun the haze glows with the sun's colour (forward scattering), away from it the haze
//   takes the sky's horizon colour;
// - distant colours lose contrast and shift toward the air's colour (extinction), as in real air.
// Only scenes with a fog are affected (space has none). Throwaway sketch code.
import * as THREE from 'three';

// Plain {x,y,z} objects, not Vector3: three copies Vector3 uniforms per material, but shares plain objects, so
// one write here reaches every material at once.
export const ATMO = {
  sun: { x: 0, y: 1, z: 0 }, // direction toward the sun
  sunCol: { x: 1, y: 0.9, z: 0.8 }, // colour of the haze looking toward the sun
  // x: height falloff (1/m), y: height of the densest air (m), z: how tight the sun's glow is in the haze
  p: { x: 1 / 450, y: 0, z: 8 },
};

let installed = false;
export function installAtmosphere() {
  if (installed) return; installed = true;
  const extra = { uAtmoSun: { value: ATMO.sun }, uAtmoSunCol: { value: ATMO.sunCol }, uAtmoP: { value: ATMO.p } };
  Object.assign(THREE.UniformsLib.fog, extra);
  for (const k of Object.keys(THREE.ShaderLib)) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, extra); }
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
  // the world position, recovered from the view-space one (works for instanced and skinned meshes alike)
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = (mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix);
#endif`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform float fogNear;
  uniform float fogFar;
  uniform vec3 uAtmoSun;
  uniform vec3 uAtmoSunCol;
  uniform vec3 uAtmoP;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  // how much air lies along the ray from the eye to a point, with density falling off with height
  float atmoOptical(vec3 ro, vec3 rd, float d){
    float b = uAtmoP.x, h0 = ro.y - uAtmoP.y;
    float k = rd.y * b * d;
    float along = abs(k) < 1e-3 ? d * (1.0 - 0.5 * k) : (1.0 - exp(-k)) / (rd.y * b);
    return fogDensity * exp(-b * max(h0, -200.0)) * along;
  }
#endif`;
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  {
    vec3 fRd = vFogWorld - cameraPosition; float fD = length(fRd); fRd /= max(fD, 1e-4);
    float od = atmoOptical(cameraPosition, fRd, fD);
    float sunAmt = pow(max(dot(fRd, uAtmoSun), 0.0), uAtmoP.z);
    vec3 air = fogColor + uAtmoSunCol * sunAmt;
    // extinction: red light survives a little better than blue, so far things warm slightly before they vanish
    vec3 ext = exp(-od * vec3(0.85, 1.0, 1.2));
    gl_FragColor.rgb = gl_FragColor.rgb * ext + air * (1.0 - ext);
  }
#endif`;
}
