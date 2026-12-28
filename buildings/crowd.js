// Spectators in the stands: one flat card per occupied seat, drawn from an atlas of seated figures (8 x 4 cells:
// the top two rows sitting, the bottom two the same people on their feet with their arms up). Two triangles a person,
// so a full bowl of tens of thousands costs about as much as one building. A game calls cheer() (or dispatches the
// 'viyat-cheer' event) and the crowd near enough to care jumps up, each at its own moment, and settles again.
import * as THREE from 'three';

const AW = 8, AH = 4, CW = 64, CH = 128;
const SKIN = ['#8d5a3b', '#c58c64', '#6b4128', '#e0ad86', '#a66c45', '#4f2f1d', '#d9a27a', '#7a4a2e'];
const HAIR = ['#1d1610', '#2a1c12', '#120d09', '#3b2616', '#6b5a48', '#151515'];

let atlas = null;
function crowdAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas'); cv.width = AW * CW; cv.height = AH * CH; const x = cv.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const shirts = ['#c8102e', '#c8102e', '#ecebe6', '#c8102e', '#1f3a7a', '#ecebe6', '#f2b51c', '#2b2b2b', '#c8102e', '#3f7a3a', '#ecebe6', '#7a1a1c', '#e8711a', '#c8102e', '#5a6b8a', '#d8d2c0'];
  for (let i = 0; i < AW * 2; i++) {
    const shirt = shirts[i % shirts.length], skin = SKIN[Math.floor(rnd() * SKIN.length)], hair = HAIR[Math.floor(rnd() * HAIR.length)];
    const pants = ['#2a3040', '#3a3a3a', '#5b5040', '#1d2433'][Math.floor(rnd() * 4)], hat = rnd() < 0.22 ? (rnd() < 0.6 ? '#c8102e' : '#ecebe6') : null;
    const wide = 0.9 + rnd() * 0.22, hx = (rnd() - 0.5) * 4;
    for (const up of [0, 1]) {
      const cx = (i % AW) * CW + CW / 2, cy = (Math.floor(i / AW) + up * 2) * CH;
      x.save(); x.translate(cx, cy);
      const sh = (c, k) => { const m = c.match(/\w\w/g).map((h) => parseInt(h, 16) * k); return `rgb(${m.map((v) => Math.min(255, v | 0)).join(',')})`; };
      // seated: thighs coming towards you at the bottom; standing: the body taller, the legs below the row in front
      const top = up ? 14 : 30;
      if (!up) { x.fillStyle = pants; x.beginPath(); x.roundRect(-17 * wide, 104, 15 * wide, 24, 5); x.roundRect(2 * wide, 104, 15 * wide, 24, 5); x.fill(); }
      // the torso: shoulders to waist, a little darker down the sides
      const g = x.createLinearGradient(-20 * wide, 0, 20 * wide, 0); g.addColorStop(0, sh(shirt, 0.72)); g.addColorStop(0.5, shirt); g.addColorStop(1, sh(shirt, 0.66));
      x.fillStyle = g; x.beginPath(); x.moveTo(-19 * wide, top + 30); x.quadraticCurveTo(-21 * wide, top + 22, -10, top + 20); x.lineTo(10, top + 20); x.quadraticCurveTo(21 * wide, top + 22, 19 * wide, top + 30);
      x.lineTo(16 * wide, up ? 128 : 110); x.lineTo(-16 * wide, up ? 128 : 110); x.closePath(); x.fill();
      // arms: down, hands in the lap; or up over the head
      x.strokeStyle = sh(shirt, 0.8); x.lineCap = 'round'; x.lineWidth = 9;
      if (!up) { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 18 * wide, top + 28); x.quadraticCurveTo(s * 22 * wide, top + 56, s * 9, 100); x.stroke(); x.fillStyle = skin; x.beginPath(); x.arc(s * 8, 100, 4.5, 0, 7); x.fill(); } }
      else { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 17 * wide, top + 28); x.lineTo(s * 25, top + 6); x.strokeStyle = skin; x.lineWidth = 7; x.lineTo(s * 24, top - 10); x.stroke(); x.strokeStyle = sh(shirt, 0.8); x.lineWidth = 9;
        x.beginPath(); x.moveTo(s * 17 * wide, top + 28); x.lineTo(s * 23, top + 10); x.stroke(); x.fillStyle = skin; x.beginPath(); x.arc(s * 24, top - 12, 5, 0, 7); x.fill(); } }
      // neck and head, hair or a cap
      x.fillStyle = sh(skin, 0.85); x.fillRect(-4, top + 12, 8, 10);
      x.fillStyle = skin; x.beginPath(); x.ellipse(hx, top + 4, 10, 12, 0, 0, 7); x.fill();
      x.fillStyle = hat || hair; x.beginPath(); x.ellipse(hx, top - 2, 10.5, hat ? 8 : 7.5, 0, Math.PI, 0); x.fill();
      if (hat) { x.fillRect(hx - 11, top - 3, 22, 3); }
      x.restore();
    }
  }
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  return atlas;
}

// one shared material: the card picks its cell (aCell) and, cheering, stands and bobs (aCheer: how keen, aPhase)
const U = { uTime: { value: 0 }, uCheer: { value: 0 } };
let mat = null;
function crowdMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ map: crowdAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell; attribute float aCheer; attribute float aPhase; uniform float uTime; uniform float uCheer;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
float up = step(0.5, uCheer * aCheer * (0.75 + 0.25 * sin(uTime * 2.1 + aPhase * 9.0)));
float row = floor(aCell / ${AW}.0) + 2.0 * up; // rows counted from the atlas' top
vMapUv = vec2((uv.x + mod(aCell, ${AW}.0)) / ${AW}.0, (uv.y + ${AH - 1}.0 - row) / ${AH}.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.y += up * (0.18 + 0.12 * abs(sin(uTime * 7.0 + aPhase * 6.2832)));`);
  };
  mat.customProgramCacheKey = () => 'viyat-crowd';
  return mat;
}

// raise the crowd: k 0..1, it fades over a few seconds
let cheerT = 0, cheerK = 0;
export function cheer(k = 1) { if (!(k > 0)) return; cheerK = Math.max(cheerK * Math.max(0, 1 - (performance.now() - cheerT) / 4000), k); cheerT = performance.now(); }
if (typeof window !== 'undefined') window.addEventListener('viyat-cheer', (e) => cheer((e.detail && e.detail.k) || 1));
function tick() { const t = performance.now(); U.uTime.value = t / 1000; U.uCheer.value = cheerK * Math.max(0, 1 - (t - cheerT) / 4500); }

// seats: [[x, y, z, ry], ...] in the frame the mesh will sit in (y the tread under the seat, facing +z rotated by ry);
// fill: the share of seats taken; seed: so the same seats are taken each visit
export function crowd(seats, { fill = 0.6, seed = 1, depth = -0.06, base = 0.3, w = 0.56, h = 1.06 } = {}) {
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };
  const taken = seats.filter(([x, , z]) => hash(x, z) < fill);
  const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, base + h / 2, depth);
  const n = taken.length, cell = new Float32Array(n), keen = new Float32Array(n), ph = new Float32Array(n);
  const m = new THREE.InstancedMesh(geo, crowdMaterial(), n), o = new THREE.Object3D();
  taken.forEach(([x, y, z, ry], i) => {
    const r = hash(z, x); o.position.set(x, y, z); o.rotation.set(0, ry + (r - 0.5) * 0.3, 0); o.scale.setScalar(0.92 + r * 0.16); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    cell[i] = Math.floor(hash(x + 3.1, z) * AW * 2); keen[i] = 0.35 + 0.65 * hash(x, z + 5.3); ph[i] = hash(x - 1.7, z + 2.9);
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1)); geo.setAttribute('aCheer', new THREE.InstancedBufferAttribute(keen, 1)); geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
  m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = true; m.name = 'crowd';
  m.onBeforeRender = tick;
  return m;
}
