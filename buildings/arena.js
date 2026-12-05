// The buildings of The Arena: the Ground (a cricket ground with its floodlights, scoreboards and benches), the
// Pavilion (red brick and white stone, with a walk-in Long Room) and the Grand Arena (a modern stadium bowl).
// Everything is procedural: textures are drawn on canvases here, geometry is merged per material by the kit.
import * as THREE from 'three';
import { GROUND, GRAND, A_GY, A_BY } from '../fields.js';
import { MAT } from '../parts.js';
import { archPoints } from './kit.js';

const PI = Math.PI;
let seed = 7771; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rgb = (c, k = 1) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;

// ---------- textures ----------
function tex(w, h, draw, { srgb = true, wrap = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function speckle(x, w, h, n, a, light = false) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${rnd() * a})`; const s = 1 + rnd() * 2; x.fillRect(rnd() * w, rnd() * h, s, s); } }
function blotch(x, w, h, n, col, a, r0 = 20, r1 = 90, X = 0, Y = 0) { for (let i = 0; i < n; i++) { const cx = X + rnd() * w, cy = Y + rnd() * h, r = r0 + rnd() * (r1 - r0); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${col},${a * rnd()})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } }

// running-bond brick (and a matching bump map: mortar low)
function brickTextures() {
  const S = 512, rows = 14, cols = 4, h = S / rows, w = S / cols, cells = [];
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) cells.push([i * w + (j % 2) * w / 2, j * h, 0.84 + rnd() * 0.28, rnd() < 0.13]);
  const map = tex(S, S, (x) => {
    x.fillStyle = rgb([198, 188, 170]); x.fillRect(0, 0, S, S); blotch(x, S, S, 20, '120,110,95', 0.25);
    for (const [px, py, k, burnt] of cells) { const base = burnt ? [118, 52, 38] : [170, 78, 54];
      const g = x.createLinearGradient(0, py, 0, py + h); g.addColorStop(0, rgb(base, k * 1.07)); g.addColorStop(1, rgb(base, k * 0.88));
      x.fillStyle = g; x.fillRect(px + 2.5, py + 2.5, w - 5, h - 5); }
    speckle(x, S, S, 9000, 0.16); speckle(x, S, S, 3000, 0.07, true); blotch(x, S, S, 8, '40,20,10', 0.12, 40, 160);
  });
  const bump = tex(S, S, (x) => { x.fillStyle = '#222'; x.fillRect(0, 0, S, S); x.fillStyle = '#ddd'; for (const [px, py] of cells) x.fillRect(px + 3, py + 3, w - 6, h - 6); speckle(x, S, S, 5000, 0.3); }, { srgb: false });
  return { map, bump };
}
// dressed Portland-like stone in large courses
function stoneTextures(rows = 3, cols = 2) {
  const S = 512, h = S / rows, cells = [];
  for (let j = 0; j < rows; j++) { let px = j % 2 ? -S / cols / 2 : 0; while (px < S) { const w = S / cols; cells.push([px, j * h, w, 0.94 + rnd() * 0.08]); px += w; } }
  const map = tex(S, S, (x) => {
    x.fillStyle = '#b8b2a4'; x.fillRect(0, 0, S, S);
    for (const [px, py, w, k] of cells) { x.fillStyle = rgb([232, 226, 210], k); x.fillRect(px + 1.5, py + 1.5, w - 3, h - 3); }
    blotch(x, S, S, 26, '150,140,120', 0.18); speckle(x, S, S, 8000, 0.06); speckle(x, S, S, 3000, 0.08, true);
  });
  const bump = tex(S, S, (x) => { x.fillStyle = '#111'; x.fillRect(0, 0, S, S); x.fillStyle = '#ccc'; for (const [px, py, w] of cells) x.fillRect(px + 3, py + 3, w - 6, h - 6); speckle(x, S, S, 6000, 0.25); }, { srgb: false });
  return { map, bump };
}
// polished oak floor boards
function parquetTex() {
  return tex(512, 512, (x, S) => {
    const n = 16, bw = S / n;
    for (let i = 0; i < n; i++) { let y = -rnd() * S; while (y < S) { const L = S * (0.35 + rnd() * 0.5), k = 0.8 + rnd() * 0.3;
      const g = x.createLinearGradient(i * bw, 0, (i + 1) * bw, 0); g.addColorStop(0, rgb([150, 96, 54], k)); g.addColorStop(0.5, rgb([170, 112, 64], k)); g.addColorStop(1, rgb([140, 88, 50], k));
      x.fillStyle = g; x.fillRect(i * bw, y, bw, L); x.fillStyle = 'rgba(40,20,8,0.7)'; x.fillRect(i * bw, y, bw, 1.5);
      for (let l = 0; l < 6; l++) { x.strokeStyle = `rgba(70,40,18,${0.1 + rnd() * 0.2})`; x.beginPath(); const gx = i * bw + rnd() * bw; x.moveTo(gx, y); x.bezierCurveTo(gx + (rnd() - 0.5) * 6, y + L / 3, gx + (rnd() - 0.5) * 6, y + L * 2 / 3, gx, y + L); x.stroke(); }
      y += L; } x.fillStyle = 'rgba(30,15,5,0.6)'; x.fillRect(i * bw, 0, 1.2, S); }
  });
}
// the pitch: a worn straw strip with its white creases, transparent round it (4 x 24 m)
function pitchTex() {
  const W = 256, H = 1536, k = 64; // px per metre
  return tex(W, H, (x) => {
    x.clearRect(0, 0, W, H); const cx = W / 2, cy = H / 2, pw = 3.05 * k;
    const g = x.createLinearGradient(cx - pw / 2, 0, cx + pw / 2, 0); g.addColorStop(0, '#b3a56a'); g.addColorStop(0.5, '#cdbd8a'); g.addColorStop(1, '#b1a368');
    x.fillStyle = g; x.fillRect(cx - pw / 2, cy - 11 * k, pw, 22 * k);
    x.save(); x.beginPath(); x.rect(cx - pw / 2, cy - 11 * k, pw, 22 * k); x.clip();
    blotch(x, W, H, 50, '110,125,55', 0.35, 10, 50); blotch(x, W, H, 30, '235,220,170', 0.3, 10, 40);
    for (const s of [-1, 1]) blotch(x, pw * 0.6, 2 * k, 8, '120,95,60', 0.6, 20, 50, cx - pw * 0.3, cy + s * 9.4 * k - k);
    speckle(x, W, H, 16000, 0.18); speckle(x, W, H, 6000, 0.12, true); x.restore();
    x.fillStyle = 'rgba(250,250,246,0.95)'; const lw = 0.05 * k;
    for (const s of [-1, 1]) {
      const yb = cy + s * 10.06 * k, yp = cy + s * 8.84 * k;
      x.fillRect(cx - 1.32 * k, yb - lw / 2, 2.64 * k, lw); // bowling crease
      x.fillRect(0, yp - lw / 2, W, lw); // popping crease
      for (const t of [-1, 1]) { const y0 = Math.min(yp, yp + s * 2.44 * k), y1 = Math.max(yp, yp + s * 2.44 * k); x.fillRect(cx + t * 1.32 * k - lw / 2, y0, lw, y1 - y0); } // return creases
    }
  }, { wrap: false });
}
// white pickets with two rails, 4 pickets per 0.6 m, 1 m tall (alpha cut-out)
function picketTex() {
  return tex(256, 256, (x, S) => {
    x.clearRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) { const px = i * 64 + 14, w = 36; x.fillStyle = '#f4f2ea'; x.beginPath(); x.moveTo(px, S); x.lineTo(px, 26); x.lineTo(px + w / 2, 4); x.lineTo(px + w, 26); x.lineTo(px + w, S); x.fill();
      x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(px + w - 6, 26, 6, S - 26); }
    x.fillStyle = '#eceae2'; x.fillRect(0, 70, S, 16); x.fillRect(0, 196, S, 16); x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(0, 84, S, 2); x.fillRect(0, 210, S, 2);
  });
}
// stadium seats: 8 colour bands (rows of the texture), 16 seats across; each cell a seat back and pan seen from the front
const SEAT_BANDS = 8;
function seatTex() {
  const W = 1024, H = 512, bh = H / SEAT_BANDS, sw = W / 16;
  const pal = [[200, 30, 40], [30, 76, 160], [242, 190, 40], [240, 240, 236], [20, 120, 70], [230, 110, 30], [40, 150, 200]];
  return tex(W, H, (x) => {
    x.clearRect(0, 0, W, H);
    for (let b = 0; b < SEAT_BANDS; b++) for (let i = 0; i < 16; i++) {
      let c = pal[Math.min(b, pal.length - 1)]; if (b === 7) c = pal[[0, 5, 2, 0, 5, 0, 2, 5][Math.floor(rnd() * 8)]]; // confetti
      const px = i * sw, py = b * bh, k = 0.92 + rnd() * 0.12;
      x.fillStyle = rgb(c, k * 0.72); x.beginPath(); x.roundRect(px + 5, py + bh * 0.62, sw - 10, bh * 0.34, 6); x.fill(); // pan
      const g = x.createLinearGradient(0, py, 0, py + bh * 0.66); g.addColorStop(0, rgb(c, k * 1.08)); g.addColorStop(1, rgb(c, k * 0.86));
      x.fillStyle = g; x.beginPath(); x.roundRect(px + 7, py + 3, sw - 14, bh * 0.62, 10); x.fill(); // back
    }
  });
}
function stripesTex(a, b, n) { return tex(512, 512, (x, S) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * S / n, 0, S / n, S); } speckle(x, S, S, 20000, 0.06); speckle(x, S, S, 8000, 0.05, true); }); }

// ---------- the sign atlas: honours boards, paintings, clock, scoreboards, signs (one texture, one material) ----------
const AT = 2048;
const REG = {
  hon: [0, 0, 512, 704], pic1: [512, 0, 512, 384], pic2: [512, 384, 320, 384], clock: [1024, 0, 512, 512], flag: [1536, 0, 512, 320],
  signP: [1024, 512, 1024, 128], signG: [1024, 640, 1024, 128], carpet: [1024, 768, 1024, 256], score: [0, 768, 1024, 512],
  ebrd: [0, 1280, 1024, 384], escr: [1024, 1024, 1024, 576],
};
const SERIF = 'Georgia, "Times New Roman", serif';
function atlasTex() {
  return tex(AT, AT, (x) => {
    x.fillStyle = '#222'; x.fillRect(0, 0, AT, AT); x.textAlign = 'center'; x.textBaseline = 'middle';
    // honours board: varnished mahogany, gilt border and lettering
    { const [X, Y, W, H] = REG.hon; const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, '#55291a'); g.addColorStop(1, '#2e160c'); x.fillStyle = g; x.fillRect(X, Y, W, H);
      for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(20,8,2,${rnd() * 0.25})`; x.beginPath(); const yy = Y + rnd() * H; x.moveTo(X, yy); x.bezierCurveTo(X + W / 3, yy + (rnd() - 0.5) * 10, X + W * 2 / 3, yy + (rnd() - 0.5) * 10, X + W, yy); x.stroke(); }
      x.strokeStyle = '#c9a24e'; x.lineWidth = 9; x.strokeRect(X + 16, Y + 16, W - 32, H - 32); x.lineWidth = 2.5; x.strokeRect(X + 34, Y + 34, W - 68, H - 68);
      x.fillStyle = '#e2c066'; x.font = `bold 58px ${SERIF}`; x.fillText('HONOURS', X + W / 2, Y + 104);
      x.fillRect(X + 120, Y + 148, W - 240, 3); x.font = `italic 26px ${SERIF}`;
      for (let k = 0; k < 9; k++) x.fillText('[CONTENT — you supply]', X + W / 2, Y + 200 + k * 52); }
    // paintings: dark varnished canvases with the placeholder
    for (const key of ['pic1', 'pic2']) { const [X, Y, W, H] = REG[key];
      const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, '#77735a'); g.addColorStop(0.55, '#4f5838'); g.addColorStop(1, '#2d2a1c'); x.fillStyle = g; x.fillRect(X, Y, W, H);
      x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
      for (let i = 0; i < 26; i++) { const cx = X + rnd() * W, cy = Y + rnd() * H, r = 20 + rnd() * 90; const gg = x.createRadialGradient(cx, cy, 0, cx, cy, r); gg.addColorStop(0, `rgba(${rnd() < 0.5 ? '190,170,120' : '40,50,30'},${0.35 * rnd()})`); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
      const v = x.createRadialGradient(X + W / 2, Y + H / 2, W * 0.2, X + W / 2, Y + H / 2, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = v; x.fillRect(X, Y, W, H); x.restore();
      x.fillStyle = 'rgba(240,228,200,0.85)'; x.font = `italic ${key === 'pic1' ? 30 : 24}px ${SERIF}`; x.fillText('[CONTENT — you supply]', X + W / 2, Y + H / 2); }
    // clock face: white enamel, Roman numerals
    { const [X, Y, W] = REG.clock, cx = X + W / 2, cy = Y + W / 2, R = W / 2;
      x.fillStyle = '#20201e'; x.fillRect(X, Y, W, W); x.fillStyle = '#f3efe4'; x.beginPath(); x.arc(cx, cy, R - 6, 0, 7); x.fill();
      x.strokeStyle = '#1a1a1a'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, R - 30, 0, 7); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, R - 52, 0, 7); x.stroke();
      for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2; x.lineWidth = i % 5 ? 2 : 5; x.beginPath(); x.moveTo(cx + Math.sin(a) * (R - 32), cy - Math.cos(a) * (R - 32)); x.lineTo(cx + Math.sin(a) * (R - 50), cy - Math.cos(a) * (R - 50)); x.stroke(); }
      const num = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']; x.fillStyle = '#151515'; x.font = `44px ${SERIF}`;
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; x.save(); x.translate(cx + Math.sin(a) * (R - 96), cy - Math.cos(a) * (R - 96)); x.rotate(a); x.fillText(num[i], 0, 0); x.restore(); } }
    // flag: dark green with a cream band
    { const [X, Y, W, H] = REG.flag; x.fillStyle = '#1f5a36'; x.fillRect(X, Y, W, H); x.fillStyle = '#efe6cc'; x.fillRect(X, Y + H * 0.4, W, H * 0.2); x.fillStyle = '#b0302a'; x.fillRect(X, Y + H * 0.46, W, H * 0.08); }
    // signs
    { const [X, Y, W, H] = REG.signP; x.fillStyle = '#ece4cf'; x.fillRect(X, Y, W, H); x.fillStyle = '#1d3a28'; x.font = `bold 76px ${SERIF}`; x.fillText('T H E   P A V I L I O N', X + W / 2, Y + H / 2 + 4); }
    { const [X, Y, W, H] = REG.signG; x.fillStyle = '#16181b'; x.fillRect(X, Y, W, H); x.fillStyle = '#f4efe6'; x.font = 'bold 84px "Helvetica Neue", Arial, sans-serif'; x.fillText('THE GRAND ARENA', X + W / 2, Y + H / 2 + 4); }
    // carpet runner: crimson with a gold and navy border
    { const [X, Y, W, H] = REG.carpet; x.fillStyle = '#7a1a1c'; x.fillRect(X, Y, W, H); x.fillStyle = '#1d2440'; x.fillRect(X, Y, W, 30); x.fillRect(X, Y + H - 30, W, 30); x.fillRect(X, Y, 30, H); x.fillRect(X + W - 30, Y, 30, H);
      x.fillStyle = '#c9a24e'; for (let i = 0; i < W; i += 24) { x.fillRect(X + i, Y + 12, 12, 6); x.fillRect(X + i, Y + H - 18, 12, 6); } x.strokeStyle = '#c9a24e'; x.lineWidth = 3; x.strokeRect(X + 40, Y + 40, W - 80, H - 80);
      for (let i = 0; i < 12; i++) { const cx = X + 90 + i * (W - 180) / 11; x.beginPath(); x.moveTo(cx, Y + H / 2 - 30); x.lineTo(cx + 22, Y + H / 2); x.lineTo(cx, Y + H / 2 + 30); x.lineTo(cx - 22, Y + H / 2); x.closePath(); x.stroke(); } }
    // the old scoreboard: black boards, white painted names and number plates showing a dash
    { const [X, Y, W, H] = REG.score; x.fillStyle = '#141615'; x.fillRect(X, Y, W, H); x.strokeStyle = '#e9e6dc'; x.lineWidth = 4; x.strokeRect(X + 10, Y + 10, W - 20, H - 20);
      const plate = (px, py, w, h) => { x.fillStyle = '#26292a'; x.fillRect(X + px, Y + py, w, h); x.strokeStyle = '#8d8d86'; x.lineWidth = 2; x.strokeRect(X + px, Y + py, w, h); x.fillStyle = '#f1eee4'; x.font = `bold ${h * 0.7 | 0}px ${SERIF}`; x.fillText('—', X + px + w / 2, Y + py + h / 2 + 2); };
      const lab = (t, px, py) => { x.fillStyle = '#e9e6dc'; x.font = `bold 30px ${SERIF}`; x.fillText(t, X + px, Y + py); };
      lab('TOTAL', 190, 50); plate(60, 72, 260, 120); lab('WICKETS', 512, 50); plate(430, 72, 164, 120); lab('OVERS', 834, 50); plate(704, 72, 260, 120);
      lab('BATTER', 160, 240); plate(60, 264, 200, 90); lab('BATTER', 864, 240); plate(764, 264, 200, 90); lab('LAST WKT', 512, 240); plate(420, 264, 184, 90);
      lab('BOWLER', 512, 390); plate(340, 414, 150, 70); plate(534, 414, 150, 70); lab('EXTRAS', 160, 390); plate(80, 414, 160, 70); lab('TARGET', 864, 390); plate(784, 414, 160, 70); }
    // electronic boards: amber and white LED text on black, then a dot mask
    const led = (key, lines) => { const [X, Y, W, H] = REG[key]; x.fillStyle = '#050607'; x.fillRect(X, Y, W, H);
      for (const [t, px, py, sz, col] of lines) { x.fillStyle = col; x.font = `bold ${sz}px "Courier New", monospace`; x.fillText(t, X + px * W, Y + py * H); }
      x.fillStyle = 'rgba(0,0,0,0.55)'; for (let i = 0; i < W; i += 6) x.fillRect(X + i, Y, 2, H); for (let j = 0; j < H; j += 6) x.fillRect(X, Y + j, W, 2); };
    led('ebrd', [['THE GROUND', 0.5, 0.14, 46, '#ffffff'], ['— / —', 0.5, 0.45, 120, '#ffb43a'], ['OVERS  —', 0.27, 0.8, 46, '#ffffff'], ['RUN RATE  —', 0.72, 0.8, 46, '#ffffff']]);
    led('escr', [['THE GRAND ARENA', 0.5, 0.2, 80, '#ffffff'], ['—   :   —', 0.5, 0.55, 150, '#ffcf4a'], ['[LIVE DATA]', 0.5, 0.86, 48, '#7fd0ff']]);
  }, { wrap: false });
}
// remap a geometry's 0..1 uvs into an atlas region
function region(g, key) { const [X, Y, W, H] = REG[key], uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (X + uv.getX(i) * W) / AT, 1 - (Y + (1 - uv.getY(i)) * H) / AT); return g; }

// ---------- materials ----------
let MM = null;
function materials(K) {
  if (MM) return MM;
  const S = (o, worldUV) => { const m = new THREE.MeshStandardMaterial(o); if (worldUV) m.userData.worldUV = worldUV; return m; };
  const brick = brickTextures(), stone = stoneTextures(), rust = stoneTextures(4, 2), atlas = atlasTex();
  const glowAtlas = S({ color: 0x111111, map: atlas, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 1, roughness: 0.4 }); glowAtlas.userData.glow = [0.85, 1.4];
  const ribbon = S({ color: 0x06121a, emissive: 0x2aa8ff, emissiveIntensity: 1.2, roughness: 0.3, side: THREE.DoubleSide }); ribbon.userData.glow = [1.0, 2.0];
  const glaze = S({ color: 0x232a30, emissive: 0xffb45e, emissiveIntensity: 0.15, roughness: 0.12, metalness: 0.6, envMapIntensity: 1.6, side: THREE.DoubleSide }); glaze.userData.glow = [0.12, 2.6];
  MM = {
    brick: S({ map: brick.map, bumpMap: brick.bump, bumpScale: 1.6, roughness: 0.86 }, 1.04),
    stone: S({ map: stone.map, bumpMap: stone.bump, bumpScale: 0.8, roughness: 0.75 }, 1.8),
    rustic: S({ color: 0xe6e0d0, map: rust.map, bumpMap: rust.bump, bumpScale: 3.5, roughness: 0.85 }, 2.0),
    parquet: S({ map: parquetTex(), roughness: 0.22, metalness: 0.0, envMapIntensity: 1.4 }, 2.0),
    panel: S({ color: 0x8a4b2c, map: K.wood.map, bumpMap: K.wood.map, bumpScale: 0.5, roughness: 0.38 }, 1.6),
    plasterIn: S({ color: 0xf0e2c2, map: K.plaster.map, roughness: 0.9 }, 4),
    ceiling: S({ color: 0xf6f0e2, map: K.plaster.map, roughness: 0.95 }, 4),
    copper: S({ color: 0x6aa892, map: K.plaster.map, bumpMap: K.plaster.map, bumpScale: 1, roughness: 0.5, metalness: 0.35 }, 3),
    paint: S({ color: 0xf2efe6, roughness: 0.5, metalness: 0.05 }),
    green: S({ color: 0x1f4d34, roughness: 0.5, metalness: 0.1 }),
    iron: S({ color: 0x23282a, roughness: 0.45, metalness: 0.6 }),
    brass: S({ color: 0xc9a050, roughness: 0.3, metalness: 1 }),
    leather: S({ color: 0x5a2416, roughness: 0.45 }),
    baize: S({ color: 0x1d4a2c, roughness: 0.95 }),
    pot: S({ color: 0xa4543a, roughness: 0.8 }),
    atlas: S({ map: atlas, roughness: 0.55, side: THREE.DoubleSide }),
    glowAtlas, ribbon, glaze,
    pitch: S({ map: pitchTex(), alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }),
    picket: S({ map: picketTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }),
    seat: S({ map: seatTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 }),
    turf: S({ map: stripesTex('#2f7a1c', '#3b8d24', 26), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 }),
    standC: (() => { const m = K.concrete.clone(); m.side = THREE.DoubleSide; m.color.set(0xb4b0a8); return m; })(),
    clad: (() => { const m = K.clad.clone(); m.side = THREE.DoubleSide; m.color.set(0xdfe3e6); return m; })(),
    skin: S({ color: 0x1c2630, roughness: 0.18, metalness: 0.7, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
    membrane: S({ color: 0xf1f1ee, roughness: 0.45, side: THREE.DoubleSide }),
    darkDS: S({ color: 0x0c0c0d, roughness: 0.95, side: THREE.DoubleSide }),
    flood: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.6, 7.6) }),
    floodDS: new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.8, 6.2), side: THREE.DoubleSide }),
    candle: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 2.0) }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.4) }),
    beacon: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.3) }),
    bulbs: [[3, 0.35, 0.05], [3, 1.6, 0.1], [0.3, 2.4, 0.9], [2.6, 0.3, 1.4], [3, 2.6, 1.6]].map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })),
  };
  return MM;
}

// ---------- helpers ----------
// a box rotated about all axes, centred at (px, py, pz)
const boxR = (B, w, h, d, mat, px, py, pz, ry = 0, rx = 0, rz = 0) => B.add(new THREE.BoxGeometry(w, h, d), mat, px, py, pz, ry, rx, rz);
// rotate a local offset by ry (three's rotation.y convention)
const rot = (ox, oz, ry) => [ox * Math.cos(ry) + oz * Math.sin(ry), -ox * Math.sin(ry) + oz * Math.cos(ry)];
// a flat picture from the atlas, facing +z of ry, centred at (px, py, pz)
const pic = (B, M, key, w, h, px, py, pz, ry = 0, mat = M.atlas) => B.add(region(new THREE.PlaneGeometry(w, h), key), mat, px, py, pz, ry);
// an arched pane (window glass) in the x-y plane, bottom centre at (px, y0, pz)
const archPane = (B, mat, w, h, px, y0, pz, ry = 0) => B.add(new THREE.ShapeGeometry(new THREE.Shape(archPoints(w, h, 'round', 16))), mat, px, y0, pz, ry);
// a straight railing between two points: top rail, bottom rail, balusters and posts
function railing(B, mat, x0, z0, x1, z1, y, h = 1.05, sp = 0.13) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0);
  B.box(len + 0.08, 0.07, 0.13, mat, (x0 + x1) / 2, y + h - 0.07, (z0 + z1) / 2, ang); B.box(len, 0.05, 0.07, mat, (x0 + x1) / 2, y + 0.1, (z0 + z1) / 2, ang);
  const n = Math.max(1, Math.round(len / sp));
  for (let i = 0; i <= n; i++) { const t = i / n, bx = x0 + (x1 - x0) * t, bz = z0 + (z1 - z0) * t, post = i % 16 === 0 || i === n;
    if (post) B.box(0.1, h, 0.1, mat, bx, y, bz, ang); else B.box(0.028, h - 0.2, 0.028, mat, bx, y + 0.13, bz, ang); }
}
// a park bench facing +z of ry: slatted seat and back, cast-iron ends
function bench(B, M, px, py, pz, ry, len = 2.0) {
  const P = (ox, oz) => { const [a, b] = rot(ox, oz, ry); return [px + a, pz + b]; };
  for (const oz of [-0.13, 0, 0.13]) { const [x, z] = P(0, oz); B.box(len, 0.035, 0.1, M.green, x, py + 0.42, z, ry); }
  for (const oy of [0.6, 0.74, 0.88]) { const [x, z] = P(0, -0.24 - (oy - 0.6) * 0.15); B.box(len, 0.09, 0.03, M.green, x, py + oy, z, ry); }
  for (const ox of [-len / 2 + 0.12, len / 2 - 0.12]) { let [x, z] = P(ox, 0); B.box(0.05, 0.42, 0.46, M.iron, x, py, z, ry); [x, z] = P(ox, -0.26); B.box(0.05, 0.98, 0.05, M.iron, x, py, z, ry); [x, z] = P(ox, 0); B.box(0.05, 0.05, 0.5, M.iron, x, py + 0.62, z, ry); }
  if (B.seatRow) { const [x0, z0] = P(-len / 2 + 0.25, 0.02), [x1, z1] = P(len / 2 - 0.25, 0.02); B.seatRow(x0, z0, x1, z1, py + 0.455, ry, 0.55, 'bench'); } // places to sit
}
// a long row of pavilion seating along x (facing +z): slats on iron frames every 1.8 m
function seatRow(B, M, x0, x1, y, z) {
  const len = x1 - x0, cx = (x0 + x1) / 2;
  for (const oz of [-0.12, 0, 0.12]) B.box(len, 0.035, 0.1, M.green, cx, y + 0.42, z + oz);
  for (const oy of [0.62, 0.78]) B.box(len, 0.09, 0.03, M.green, cx, y + oy, z - 0.25 - (oy - 0.6) * 0.15);
  const n = Math.max(1, Math.round(len / 1.8)); for (let i = 0; i <= n; i++) { const x = x0 + 0.1 + (len - 0.2) * i / n; B.box(0.05, 0.42, 0.44, M.iron, x, y, z); B.box(0.05, 0.92, 0.05, M.iron, x, y, z - 0.26); }
  if (B.seatRow) B.seatRow(x0 + 0.3, z + 0.02, x1 - 0.3, z + 0.02, y + 0.455, 0, 0.9, 'bench'); // places to sit, facing +z
}
// quads gathered per material into one geometry (for big procedural surfaces)
function quads() {
  const acc = new Map();
  return {
    quad(mat, A, Bq, C, D, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { let a = acc.get(mat); if (!a) acc.set(mat, (a = { p: [], uv: [] }));
      a.p.push(...A, ...Bq, ...C, ...A, ...C, ...D); a.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); },
    flush(B) { for (const [mat, a] of acc) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.computeVertexNormals(); B.addM(g, mat, new THREE.Matrix4()); } acc.clear(); },
  };
}
// a Dutch (shaped) gable outline, half width a, height H, base at y = 0
function dutchShape(a, H, grow = 0) {
  const s = new THREE.Shape(), A = a + grow, t = H + grow, r = a * 0.32 + grow, m = a * 0.58 + grow;
  s.moveTo(-A, -0.01); s.lineTo(A, -0.01); s.lineTo(A, 0.55);
  s.bezierCurveTo(A, 1.7, m, 1.3, m, 2.5); s.lineTo(m, t * 0.62);
  s.bezierCurveTo(m, t * 0.74, r, t * 0.7, r, t * 0.8); s.lineTo(r, t - r);
  s.absarc(0, t - r, r, 0, PI, false);
  s.lineTo(-r, t * 0.8); s.bezierCurveTo(-r, t * 0.7, -m, t * 0.74, -m, t * 0.62); s.lineTo(-m, 2.5);
  s.bezierCurveTo(-m, 1.3, -A, 1.7, -A, 0.55); s.lineTo(-A, -0.01);
  return s;
}
const extrude = (shape, depth) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return g; };
// turn off shadows for cut-out and glowing materials after a building is done
function noShadow(group, mats) { group.traverse((o) => { if (o.isMesh && mats.includes(o.material)) o.castShadow = false; }); }

// ============================================================================================================
// tick: lets the page draw a frame between the big pieces, so building the world never freezes the view for long
export default async function build(ctx, kit, tick = async () => {}) {
  const K = kit.M, M = materials(K);
  const groups = []; const count = (g) => { groups.push(g); return g; };
  ground(ctx, kit, M, K, count);
  await tick();
  pavilion(ctx, kit, M, K, count);
  await tick();
  festoons(ctx, kit, M, count);
  await tick();
  grand(ctx, kit, M, K, count);
  let n = 0, calls = 0; for (const g of groups) g.traverse((o) => { if (o.isMesh) { calls++; const gg = o.geometry; n += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
  console.log('[arena] triangles added', Math.round(n), 'meshes', calls);
  const [gx, gz] = GROUND, [bx, bz] = GRAND;
  return [{ name: 'The Ground', x: gx, z: gz, r: 90, text: 'Cricket: matches, teams and players, under lights that never go off. [LIVE DATA — needs a cricket data API, to be confirmed]' },
    { name: 'The Pavilion', x: gx, z: gz - 104, r: 25, text: 'The records room: scores, tournaments and statistics. [CONTENT — you supply]' },
    { name: 'The Grand Arena', x: bx, z: bz, r: 320, text: 'The big occasions: tournaments and the sport you follow beyond cricket. [CONTENT — you supply]' }];
}

// ---------- The Ground ----------
function ground(ctx, kit, M, K, count) {
  const [gx, gz] = GROUND;
  const B = kit.building(gx, gz, 0, A_GY);
  const hy = (x, z) => ctx.at(gx + x, gz + z) - A_GY;
  const ell = (d, t) => [Math.cos(t) * d * 1.12, Math.sin(t) * d];
  // the pitch, stumps and bails
  B.add(new THREE.PlaneGeometry(4, 24), M.pitch, 0, 0.09, 0, 0, -PI / 2);
  for (const z of [-10.06, 10.06]) { for (const x of [-0.114, 0, 0.114]) B.cyl(0.018, 0.018, 0.71, MAT.white, x, 0.05, z, 8); for (const x of [-0.057, 0.057]) B.box(0.11, 0.02, 0.022, MAT.white, x, 0.76, z); }
  // the boundary rope, following the ground
  { const pts = []; for (let i = 0; i < 320; i++) { const [x, z] = ell(76, i / 320 * PI * 2); pts.push(new THREE.Vector3(x, hy(x, z) + 0.06, z)); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 640, 0.05, 5, true), MAT.white); }
  // a low white picket fence round the boundary, with a gate below the Pavilion
  { const Q = quads(); const n = 440; let u = 0; let prev = null;
    for (let i = 0; i <= n; i++) { const t = i / n * PI * 2, [x, z] = ell(78.6, t), y = hy(x, z), p = [x, y, z];
      if (prev) { const L = Math.hypot(x - prev[0], z - prev[2]); const gap = (Math.abs((x + prev[0]) / 2) < 2.2 && z < 0);
        if (!gap) Q.quad(M.picket, [prev[0], prev[1] - 0.05, prev[2]], [x, y - 0.05, z], [x, y + 0.95, z], [prev[0], prev[1] + 0.95, prev[2]], u / 0.6, (u + L) / 0.6, 0, 1);
        u += L; }
      if (i % 6 === 0 && i < n && !(Math.abs(x) < 2.6 && z < 0)) B.box(0.1, 1.08, 0.1, M.paint, x, y - 0.05, z, -t);
      prev = p; }
    Q.flush(B);
    for (const s of [-1, 1]) { const z = -78.6, y = hy(s * 2.25, z); B.box(0.18, 1.3, 0.18, M.paint, s * 2.25, y, z); B.lathe([[0.06, 0], [0.12, 0.08], [0.0001, 0.24]], M.paint, s * 2.25, y + 1.3, z, 10); } }
  // sightscreens: slatted white screens on wheeled frames, behind each end
  for (const s of [-1, 1]) {
    const z = s * 81.5, y = hy(0, z), W = 14;
    const nS = s < 0 ? 8 : 13; // the screen below the Pavilion is lower, so the Long Room is seen from the middle
    for (let k = 0; k < nS; k++) B.box(W, 0.33, 0.06, M.paint, 0, y + 1.0 + k * 0.33 + 0.02, z);
    for (const x of [-W / 2, -W / 4, 0, W / 4, W / 2]) { B.box(0.14, nS * 0.33 + 0.6, 0.14, MAT.darkAlu, x, y + 0.5, z + s * 0.12); boxR(B, 0.1, nS * 0.33, 0.1, MAT.darkAlu, x, y + 0.6 + nS * 0.16, z + s * 1.0, 0, -s * 0.42, 0); }
    B.box(W + 0.4, 0.25, 0.3, MAT.darkAlu, 0, y + 0.55, z + s * 0.1); B.box(W + 0.4, 0.2, 2.2, MAT.darkAlu, 0, y + 0.35, z + s * 0.9);
    for (const x of [-6.5, -3.2, 0, 3.2, 6.5]) for (const dz of [0, s * 1.8]) B.add(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 14), K.dark, x, y + 0.28, z + dz, 0, 0, PI / 2);
    B.solid(0, z + s * 0.8, W + 0.6, 2.4, 0, 6);
  }
  // floodlight towers: tapered masts with a tilted head of lamps; the SpotLights are the old ones
  const o = new THREE.Object3D();
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + k * PI / 2, tx = Math.cos(a) * 120, tz = Math.sin(a) * 105, ty = hy(tx, tz), H = 44;
    B.box(3.2, 1.2, 3.2, K.concrete, tx, ty - 0.4, tz); B.cyl(1.05, 0.55, H, MAT.alu, tx, ty + 0.8, tz, 12);
    for (let i = 1; i < 5; i++) B.cyl(1.12 - i * 0.11, 1.12 - i * 0.11, 0.3, MAT.darkAlu, tx, ty + i * 9, tz, 12);
    o.position.set(tx, ty + H + 1, tz); o.lookAt(0, 0, 0); o.updateMatrix();
    const put = (g, mat, x, y, z) => { g.translate(x, y, z); B.addM(g, mat, o.matrix); };
    put(new THREE.BoxGeometry(11, 0.3, 0.3), MAT.darkAlu, 0, -3.6, 0); put(new THREE.BoxGeometry(11, 0.3, 0.3), MAT.darkAlu, 0, 3.6, 0);
    for (const x of [-5.4, 5.4]) put(new THREE.BoxGeometry(0.3, 7.5, 0.3), MAT.darkAlu, x, 0, 0);
    put(new THREE.BoxGeometry(11, 0.12, 1.8), K.steel, 0, -4.4, -0.6);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = -4.2 + i * 2.1, y = -2.3 + j * 2.3; put(new THREE.BoxGeometry(1.8, 1.6, 0.9), MAT.darkAlu, x, y, -0.2); put(new THREE.CircleGeometry(0.66, 18), M.flood, x, y, 0.27); }
    B.cyl(1.3, 1.3, 0.2, MAT.darkAlu, tx, ty + H + 0.4, tz, 12);
    const sp = new THREE.SpotLight(0xfff2dc, 9000, 260, 0.55, 0.6, 2); sp.position.set(tx, ty + H + 1, tz); sp.target.position.set(0, 0, 0); B.group.add(sp, sp.target); ctx.lamps.push({ light: sp, day: 2500, night: 9000 });
    ctx.colliders.push({ x: gx + tx, z: gz + tz, r: 1.8, top: A_GY + ty + H + 4 }); B.solid(tx, tz, 3.2, 3.2, 0, ty + H);
  }
  // benches round the boundary, facing the middle
  for (let i = 0; i < 48; i++) {
    const t = i / 48 * PI * 2 + 0.03, deg = ((t * 180 / PI) % 360 + 360) % 360;
    const skip = [[270, 28], [90, 9], [45, 8], [135, 8], [225, 6], [315, 6], [0, 13], [180, 13], [360, 13]].some(([c, w]) => Math.abs(((deg - c + 540) % 360) - 180) < w);
    if (skip) continue;
    const [x, z] = ell(82.5, t); bench(B, M, x, hy(x, z), z, Math.atan2(-x, -z), 2.2);
  }
  const g = B.done(); noShadow(g, [M.picket, M.pitch, M.flood]); count(g);
  // the scoreboard (an old timber board on a brick base) and an electronic board, on the bank opposite the Pavilion
  for (const sx of [-1, 1]) sideStand(ctx, kit, M, K, count, gx + sx * 97, gz - 8);
  scoreboard(ctx, kit, M, K, count, gx - 72, gz + 60);
  eboard(ctx, kit, M, K, count, gx + 72, gz + 60);
}

// an open stand on the bank: stepped rows of seats under a cantilevered canopy, brick ends and back
function sideStand(ctx, kit, M, K, count, x, z) {
  const ry = Math.atan2(GROUND[0] - x, GROUND[1] - z);
  const B = kit.building(x, z, ry, ctx.at(x, z) - 0.2);
  const W = 30, rows = 8, run = 0.9, rise = 0.42, z0 = 3.6; // front row at z0, rows climb towards -z
  for (let i = 0; i < rows; i++) { const top = 0.5 + rise * i, zc = z0 - i * run; B.slab(W, run, top + 0.3, K.concrete, 0, top, zc); seatRow(B, M, -W / 2 + 0.4, W / 2 - 0.4, top, zc + 0.05); }
  const back = z0 - rows * run + run / 2, hT = 0.5 + rise * rows;
  B.box(W + 0.8, hT + 3.4, 0.5, M.brick, 0, 0, back - 0.25); B.box(W + 1.0, 0.3, 0.7, M.stone, 0, hT + 3.4, back - 0.25);
  for (const s of [-1, 1]) { B.box(0.5, hT + 1.0, rows * run + 0.9, M.brick, s * (W / 2 + 0.15), 0, (z0 + back) / 2 + 0.2); B.box(0.7, 0.25, rows * run + 1.1, M.stone, s * (W / 2 + 0.15), hT + 1.0, (z0 + back) / 2 + 0.2); }
  B.box(W, 0.6, 0.3, M.paint, 0, 0, z0 + 0.6);
  for (const s of [-1, 0, 1]) { const cx = s * (W / 2 - 1.5); B.box(0.35, hT + 4.6, 0.35, MAT.darkAlu, cx, 0, back - 0.7); boxR(B, 0.3, 0.45, 9.6, MAT.darkAlu, cx, hT + 4.5, back + 3.9, 0, -0.12); }
  boxR(B, W + 1.4, 0.2, 10.0, M.membrane, 0, hT + 4.9, back + 4.0, 0, -0.12); B.box(W + 1.4, 0.5, 0.12, M.paint, 0, hT + 5.25, back + 9.05);
  B.solid(0, back - 0.25, W + 0.8, 0.6, 0, hT + 3.4); for (const s of [-1, 1]) B.solid(s * (W / 2 + 0.15), (z0 + back) / 2 + 0.2, 0.5, rows * run + 0.9, 0, hT + 1);
  B.vehicleCircle(16, hT + 6);
  count(B.done());
}

function scoreboard(ctx, kit, M, K, count, x, z) {
  const ry = Math.atan2(GROUND[0] - x, GROUND[1] - z);
  const B = kit.building(x, z, ry, ctx.at(x, z) - 0.3);
  B.box(11, 3.0, 4.2, M.brick, 0, 0, 0); B.box(11.3, 0.25, 4.5, M.stone, 0, 3.0, 0);
  B.box(1.2, 2.2, 0.06, M.green, -3.5, 0.3, 2.11); B.box(1.5, 0.2, 0.1, M.stone, -3.5, 2.5, 2.12);
  for (const xx of [0.5, 3.6]) { B.box(1.3, 1.1, 0.05, K.warm, xx, 1.2, 2.11); B.box(1.5, 0.12, 0.2, M.stone, xx, 1.1, 2.15); }
  B.box(10.8, 5.6, 3.6, M.green, 0, 3.25, -0.2);
  B.box(11.2, 0.3, 0.3, M.paint, 0, 3.25, 1.75); B.box(11.2, 0.3, 0.3, M.paint, 0, 8.6, 1.75); for (const xx of [-5.45, 5.45]) B.box(0.3, 5.6, 0.3, M.paint, xx, 3.25, 1.75);
  pic(B, M, 'score', 10.4, 5.2, 0, 6.08, 1.68);
  B.gable(11, 4.0, 1.8, K.tile, 0, 8.85, -0.2, 0, 0.5);
  // a louvred turret with a copper cap and a weather vane
  B.box(1.8, 1.5, 1.8, M.paint, 0, 10.1, -0.2); for (let k = 0; k < 4; k++) B.box(1.9, 0.08, 1.9, M.green, 0, 10.35 + k * 0.3, -0.2);
  B.add(new THREE.LatheGeometry([[1.45, 0], [1.2, 0.3], [0.5, 1.3], [0.0001, 1.6]].map(([r, y]) => new THREE.Vector2(r, y)), 4), M.copper, 0, 11.6, -0.2, PI / 4);
  B.cyl(0.03, 0.03, 1.6, M.iron, 0, 13.1, -0.2, 6); B.box(1.2, 0.05, 0.03, M.iron, 0, 14.0, -0.2); B.box(0.5, 0.25, 0.02, M.iron, 0.55, 13.9, -0.2);
  B.solid(0, 0, 11.4, 4.6, 0, 12); B.vehicleCircle(7, 12);
  count(B.done());
}

function eboard(ctx, kit, M, K, count, x, z) {
  const ry = Math.atan2(GROUND[0] - x, GROUND[1] - z);
  const B = kit.building(x, z, ry, ctx.at(x, z) - 0.3);
  for (const xx of [-4.5, 4.5]) { B.box(1.2, 1.0, 1.2, K.concrete, xx, 0, 0); B.box(0.6, 6.5, 0.6, K.steel, xx, 1.0, 0); }
  B.box(15, 7.4, 1.4, MAT.darkAlu, 0, 6.5, 0); B.box(15.4, 0.4, 1.8, K.steel, 0, 13.9, 0);
  pic(B, M, 'ebrd', 14.2, 6.6, 0, 10.2, 0.72, 0, M.glowAtlas);
  for (let k = 0; k < 9; k++) B.box(0.5, 0.05, 0.08, K.steel, 6.0, 1.2 + k * 0.6, -0.9); for (const xx of [5.75, 6.25]) B.box(0.06, 5.4, 0.06, K.steel, xx, 1.0, -0.9);
  B.box(14.6, 0.12, 1.2, K.steel, 0, 6.3, -1.3); railing(B, K.steel, -7.2, -1.85, 7.2, -1.85, 6.42, 1.0, 0.5);
  B.solid(0, 0, 15.4, 2.2, 0, 14); B.vehicleCircle(8, 14);
  count(B.done());
}

// ---------- The Pavilion ----------
function pavilion(ctx, kit, M, K, count) {
  const PY = A_GY + 1;
  const B = kit.building(GROUND[0], GROUND[1] - 104, 0, PY);
  const L0 = 2.4, CE = 8.4, F1 = 8.7, EA = 13.0, WH = EA - L0; // floor, ceiling, first floor, eaves
  const bays = [-12, -8, -4, 0, 4, 8, 12];

  // ---- the plinth (rusticated stone), the verandah and the wing terraces ----
  B.box(50.6, L0, 14.8, M.rustic, 0, 0, 1.6); B.floor(0, 1.6, 50.6, 14.8, 0, L0);
  B.box(29.4, 0.03, 4.0, K.marble, 0, L0 - 0.01, 7.0);
  for (const s of [-1, 1]) B.box(10.4, 0.03, 2.6, K.marble, s * 19.6, L0 - 0.01, 7.7);
  B.box(51.0, 0.22, 0.5, M.stone, 0, L0 - 0.22, 9.0);
  // the plinth is climbed only by the steps
  B.solid(0, -5.6, 50.6, 0.4, 0, L0); for (const s of [-1, 1]) B.solid(s * 25.3, 1.6, 0.4, 14.8, 0, L0);

  // ---- the Long Room: brick walls with plaster linings; tall arched windows to the pitch ----
  const frontOpen = [], liningOpen = [];
  for (const x of bays) {
    if (x === 0) { frontOpen.push({ u: x + 14.5, w: 2.4, h: 4.2, y0: 0, type: 'round' }); liningOpen.push({ u: x + 14, w: 2.4, h: 4.2, y0: 0, type: 'round' }); }
    else { frontOpen.push({ u: x + 14.5, w: 1.9, h: 4.5, y0: 0.7, type: 'round' }); liningOpen.push({ u: x + 14, w: 1.9, h: 4.5, y0: 0.7, type: 'round' }); }
    frontOpen.push({ u: x + 14.5, w: 1.5, h: 3.0, y0: F1 - L0, type: 'round', door: true }); // first floor: French doors to the balcony
  }
  B.wall(-14.5, 5.11, 14.5, 5.11, WH, 0.22, M.brick, L0, frontOpen);
  B.wall(-14.0, 4.86, 14.0, 4.86, CE - L0, 0.29, M.plasterIn, L0, liningOpen, { solid: false }); // deep plaster reveals inside
  const backOpen = bays.filter((x) => x !== 0).map((x) => ({ u: x + 14.5, w: 1.3, h: 2.4, y0: F1 - L0 + 0.5, type: 'round' }));
  B.wall(-14.5, -5.0, 14.5, -5.0, WH, 0.42, M.brick, L0, backOpen);
  B.wall(-14.0, -4.75, 14.0, -4.75, CE - L0, 0.08, M.plasterIn, L0, [], { solid: false });
  // each end wall has a door on the axis at each level, into the stair hall in that wing (the two wings mirror each other)
  for (const s of [-1, 1]) {
    B.wall(s * 14.25, -5.2, s * 14.25, 5.2, WH, 0.42, M.brick, L0, [{ u: 5.2, w: 1.6, h: 2.9, y0: 0, type: 'flat' }, { u: 5.2, w: 1.4, h: 2.6, y0: F1 - L0, type: 'flat', door: true }]);
    B.wall(s * 13.98, -4.75, s * 13.98, 4.75, CE - L0, 0.08, M.plasterIn, L0, [{ u: 4.75, w: 1.6, h: 2.9, y0: 0, type: 'flat' }], { solid: false }); }
  // floor, ceiling with beams and a cornice, ceiling roses
  B.box(28, 0.03, 9.5, M.parquet, 0, L0, 0);
  B.box(28.8, 0.3, 10.4, M.ceiling, 0, CE, 0);
  for (const x of [-10, -6, -2, 2, 6, 10]) B.box(0.34, 0.36, 9.5, M.ceiling, x, CE - 0.36, 0);
  for (const z of [-2.4, 2.4]) B.box(28, 0.3, 0.3, M.ceiling, 0, CE - 0.3, z);
  for (const z of [-4.62, 4.62]) { B.box(28, 0.22, 0.2, M.ceiling, 0, CE - 0.22, z); B.box(28, 0.1, 0.3, M.ceiling, 0, CE - 0.34, z); }
  for (const s of [-1, 1]) { B.box(0.2, 0.22, 9.5, M.ceiling, s * 13.86, CE - 0.22, 0); B.box(0.3, 0.1, 9.5, M.ceiling, s * 13.84, CE - 0.34, 0); }
  // panelling: dado with raised panels, a dado rail and a skirting
  const dado = (x0, x1, z, dir, h = 2.4) => { const len = x1 - x0, cx = (x0 + x1) / 2;
    B.box(len, h, 0.05, M.panel, cx, L0, z); B.box(len, 0.09, 0.1, M.panel, cx, L0 + h - 0.04, z + dir * 0.04); B.box(len, 0.22, 0.08, M.panel, cx, L0, z + dir * 0.03);
    const n = Math.max(1, Math.floor(len / 1.25)); for (let i = 0; i < n; i++) { const px = x0 + (i + 0.5) * len / n; B.box(len / n - 0.3, h - 0.75, 0.03, M.panel, px, L0 + 0.4, z + dir * 0.035); } };
  dado(-14, -1.8, -4.68, 1); dado(1.8, 14, -4.68, 1);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[-4.7, -1.1], [1.1, 4.7]]) { const len = b - a, cz = (a + b) / 2, x = s * 13.91;
      B.box(0.05, 2.4, len, M.panel, x, L0, cz); B.box(0.1, 0.09, len, M.panel, x - s * 0.04, L0 + 2.36, cz); B.box(0.08, 0.22, len, M.panel, x - s * 0.03, L0, cz);
      const n = Math.max(1, Math.floor(len / 1.25)); for (let i = 0; i < n; i++) B.box(0.03, 1.65, len / n - 0.3, M.panel, x - s * 0.035, L0 + 0.4, a + (i + 0.5) * len / n); }
    // a panelled door in each end wall, with an architrave and a painting above
    const x = s * 13.9;
    // the door stands open (to the stair hall): its leaf swung back against the panelling
    B.box(0.9, 2.9, 0.06, M.panel, x - s * 0.47, L0, -0.86); for (const [y, h] of [[0.25, 1.2], [1.65, 1.0]]) B.box(0.66, h, 0.03, M.panel, x - s * 0.47, L0 + y, -0.82);
    B.box(0.12, 0.25, 2.3, M.paint, x - s * 0.02, L0 + 3.0, 0); for (const dz of [-1.05, 1.05]) B.box(0.12, 3.0, 0.22, M.paint, x - s * 0.02, L0, dz);
    B.cyl(0.04, 0.04, 0.06, M.brass, x - s * 0.1, L0 + 1.5, s * 0.6, 8);
    B.box(0.06, 1.9, 3.2, M.brass, x - s * 0.02, L0 + 3.6, 0); pic(B, M, 'pic1', 2.9, 1.65, x - s * 0.06, L0 + 4.55, 0, -s * PI / 2);
  }
  // front wall: panels below the sills and on the piers between the windows
  for (const [px, w] of [[-13.47, 1.05], [-10, 2.1], [-6, 2.1], [-2.125, 1.85], [2.125, 1.85], [6, 2.1], [10, 2.1], [13.47, 1.05]]) {
    B.box(w, 2.4, 0.05, M.panel, px, L0, 4.68); B.box(w, 0.09, 0.1, M.panel, px, L0 + 2.36, 4.65); B.box(w - 0.3, 1.65, 0.03, M.panel, px, L0 + 0.4, 4.64); }
  for (const x of bays) if (x !== 0) { B.box(2.0, 0.7, 0.05, M.panel, x, L0, 4.68); B.box(2.2, 0.06, 0.34, M.panel, x, L0 + 0.68, 4.6); }
  // windows: white glazing bars; outside, stone surrounds with keystones and sills
  for (const x of bays) {
    if (x === 0) continue;
    B.box(0.06, 4.5, 0.06, M.paint, x, L0 + 0.7, 5.08);
    for (const y of [1.5, 2.6, 3.7]) B.box(1.9, 0.05, 0.06, M.paint, x, L0 + y, 5.08);
    B.arch(1.9, 4.5, 0.24, 0.12, M.stone, x, L0 + 0.7, 5.27, 0, 'round');
    B.box(0.42, 0.62, 0.2, M.stone, x, L0 + 5.0, 5.3); B.box(2.5, 0.14, 0.36, M.stone, x, L0 + 0.56, 5.3);
  }
  // the door: a stone doorcase with a pediment, open panelled leaves and a fanlight
  B.arch(2.4, 4.2, 0.36, 0.18, M.stone, 0, L0, 5.3, 0, 'round');
  for (const s of [-1, 1]) { B.box(0.5, 4.6, 0.3, M.stone, s * 1.85, L0, 5.36); B.box(0.62, 0.3, 0.4, M.stone, s * 1.85, L0, 5.38); }
  B.box(4.4, 0.4, 0.5, M.stone, 0, L0 + 4.6, 5.38);
  { const tri = new THREE.Shape([new THREE.Vector2(-2.4, 0), new THREE.Vector2(2.4, 0), new THREE.Vector2(0, 1.0)]); B.add(extrude(tri, 0.5), M.stone, 0, L0 + 5.0, 5.38); }
  for (const s of [-1, 1]) { B.box(0.08, 3.0, 1.2, M.panel, s * 1.2, L0, 4.15); B.box(0.04, 1.2, 0.8, M.panel, s * 1.15, L0 + 0.3, 4.15); B.box(0.04, 1.1, 0.8, M.panel, s * 1.15, L0 + 1.7, 4.15); }
  B.box(2.4, 0.08, 0.1, M.paint, 0, L0 + 3.0, 5.0); for (let k = 1; k < 6; k++) { const a = k / 6 * PI; boxR(B, 0.04, 1.2, 0.05, M.paint, Math.cos(a) * 0.6, L0 + 3.0 + Math.sin(a) * 0.6, 5.0, 0, 0, a - PI / 2); }
  // fireplace: a chimney breast, a marble surround, a glowing fire and an overmantel painting
  B.box(3.6, CE - L0, 0.5, M.plasterIn, 0, L0, -4.45); B.solid(0, -4.45, 3.6, 0.5, 0, CE);
  for (const s of [-1, 1]) B.box(0.38, 1.35, 0.22, K.marbleWhite, s * 1.02, L0, -4.1);
  B.box(2.5, 0.32, 0.24, K.marbleWhite, 0, L0 + 1.35, -4.1); B.box(2.9, 0.08, 0.42, K.marbleWhite, 0, L0 + 1.67, -4.05);
  B.box(1.66, 1.35, 0.06, K.dark, 0, L0, -4.18); B.box(2.9, 0.05, 0.8, K.marbleWhite, 0, L0, -3.85);
  for (const dx of [-1, 1]) boxR(B, 0.7, 0.14, 0.14, M.fire, dx * 0.1, L0 + 0.2, -3.95, 0.3 * dx);
  for (const [fx, fh] of [[-0.25, 0.45], [0, 0.65], [0.22, 0.5], [0.1, 0.35], [-0.12, 0.4]]) B.add(new THREE.ConeGeometry(0.09, fh, 6), M.fire, fx, L0 + 0.27 + fh / 2, -3.95); B.box(0.9, 0.08, 0.3, M.iron, 0, L0 + 0.06, -4.0);
  B.box(1.7, 2.2, 0.06, M.brass, 0, L0 + 2.3, -4.18); pic(B, M, 'pic2', 1.5, 2.0, 0, L0 + 3.4, -4.14);
  B.light(0, L0 + 0.6, -3.5, 0xff8a3c, 5, 1.5, 7, 0);
  // honours boards and paintings on the back wall, small portraits on the piers
  for (const s of [-1, 1]) {
    for (const x of [3.4, 6.6]) { B.box(2.5, 3.4, 0.06, M.panel, s * x, L0 + 2.6, -4.68); pic(B, M, 'hon', 2.3, 3.16, s * x, L0 + 4.3, -4.64); }
    B.box(2.4, 1.85, 0.06, M.brass, s * 9.9, L0 + 3.1, -4.68); pic(B, M, 'pic1', 2.2, 1.65, s * 9.9, L0 + 4.02, -4.64);
    B.box(1.4, 1.85, 0.06, M.brass, s * 12.6, L0 + 3.1, -4.68); pic(B, M, 'pic2', 1.22, 1.65, s * 12.6, L0 + 4.02, -4.64);
    for (const x of [6, 10]) { B.box(0.95, 1.2, 0.05, M.brass, s * x, L0 + 3.2, 4.68); pic(B, M, 'pic2', 0.82, 1.08, s * x, L0 + 3.8, 4.645, PI); }
  }
  // chandeliers (two of the room's three lights)
  for (const s of [-1, 1]) {
    const x = s * 7, y = L0 + 4.3;
    B.cyl(0.55, 0.55, 0.06, M.ceiling, x, CE - 0.42, 0, 24); B.cyl(0.025, 0.025, CE - 0.42 - y - 0.45, M.brass, x, y + 0.45, 0, 6);
    B.lathe([[0.04, 0], [0.16, 0.08], [0.1, 0.3], [0.2, 0.42], [0.06, 0.62], [0.0001, 0.68]], M.brass, x, y - 0.2, 0, 16);
    for (const [r, yy, n] of [[0.85, 0.05, 10], [0.5, 0.45, 6]]) { B.add(new THREE.TorusGeometry(r, 0.025, 6, 32), M.brass, x, y + yy, 0, 0, PI / 2);
      for (let i = 0; i < n; i++) { const a = i / n * PI * 2, cx = x + Math.cos(a) * r, cz = Math.sin(a) * r; B.cyl(0.04, 0.05, 0.06, M.brass, cx, y + yy, cz, 8); B.cyl(0.022, 0.022, 0.16, MAT.white, cx, y + yy + 0.06, cz, 6); B.add(new THREE.SphereGeometry(0.035, 6, 4), M.candle, cx, y + yy + 0.24, cz); } }
    B.light(x, y + 0.2, 0, 0xffd6a0, 45, 16, 20, 0);
  }
  // high chairs by the windows, a long table on a carpet runner
  const carpet = region(new THREE.PlaneGeometry(1, 1), 'carpet'); carpet.scale(20, 3.6, 1); B.add(carpet, M.atlas, 0, L0 + 0.036, -1.2, 0, -PI / 2);
  for (const x of [-10, -6, -2.7, 2.7, 6, 10]) {
    for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) B.box(0.05, 0.85, 0.05, M.panel, x + dx, L0, 3.3 + dz);
    B.box(0.6, 0.1, 0.6, M.leather, x, L0 + 0.85, 3.3); B.box(0.6, 0.85, 0.08, M.leather, x, L0 + 0.95, 3.0); for (const dx of [-0.3, 0.3]) B.box(0.06, 0.06, 0.6, M.panel, x + dx, L0 + 1.2, 3.3);
    B.box(0.55, 0.05, 0.05, M.panel, x, L0 + 0.3, 3.55);
  }
  B.box(9.4, 0.07, 1.4, M.panel, 0, L0 + 0.75, -1.4); B.box(9.0, 0.02, 1.1, M.baize, 0, L0 + 0.82, -1.4); B.box(9.0, 0.1, 1.2, M.panel, 0, L0 + 0.65, -1.4);
  for (const x of [-4.4, 4.4]) for (const z of [-2.0, -0.8]) B.lathe([[0.07, 0], [0.05, 0.1], [0.08, 0.35], [0.05, 0.6], [0.06, 0.65]], M.panel, x, L0, z, 8);
  B.solid(0, -1.4, 9.4, 1.4, 0, L0 + 0.85);
  B.zone(0, 0, 27.8, 9.3, CE - 0.1, 0, 'The Long Room');

  // ---- the upper room over the Long Room: boarded floor, plaster linings, a coved ceiling under the roof ----
  const UC = EA - 0.4; // its ceiling
  B.floor(0, 0.1, 28.2, 9.9, 0, F1, 0.3); // the Long Room's ceiling slab is its floor
  B.box(28, 0.03, 9.6, M.parquet, 0, F1, 0.05);
  B.wall(-14.0, 4.86, 14.0, 4.86, UC - F1, 0.29, M.plasterIn, F1, bays.map((x) => ({ u: x + 14, w: 1.5, h: 3.0, type: 'round' })), { solid: false });
  B.wall(-14.0, -4.75, 14.0, -4.75, UC - F1, 0.08, M.plasterIn, F1, bays.filter((x) => x !== 0).map((x) => ({ u: x + 14, w: 1.3, h: 2.4, y0: 0.5, type: 'round' })), { solid: false });
  for (const s of [-1, 1]) { // the end walls: a door on the axis into each wing's upper stair hall, with an architrave
    B.wall(s * 13.98, -4.75, s * 13.98, 4.75, UC - F1, 0.08, M.plasterIn, F1, [{ u: 4.75, w: 1.4, h: 2.6, type: 'flat' }], { solid: false });
    B.box(0.1, 0.2, 2.0, M.paint, s * 13.92, F1 + 2.6, 0); for (const dz of [-0.8, 0.8]) B.box(0.1, 2.6, 0.2, M.paint, s * 13.92, F1, dz); }
  B.box(28.4, 0.25, 10.0, M.ceiling, 0, UC, 0); for (const z of [-4.62, 4.62]) B.box(28, 0.2, 0.25, M.ceiling, 0, UC - 0.2, z);
  for (const x of [-10, -6, -2, 2, 6, 10]) B.box(0.3, 0.28, 9.5, M.ceiling, x, UC - 0.28, 0);
  // skirting and a picture rail; the chimney breast carries on up
  for (const z of [-4.68, 4.68]) { B.box(28, 0.2, 0.06, M.panel, 0, F1, z); B.box(28, 0.06, 0.08, M.panel, 0, F1 + 2.9, z); }
  B.box(3.6, UC - F1, 0.5, M.plasterIn, 0, F1, -4.45); B.solid(0, -4.45, 3.6, 0.5, 0, UC, F1 - 0.2);
  for (const s of [-1, 1]) { B.box(2.6, 1.7, 0.06, M.panel, s * 3.4, F1 + 1.3, -4.68); pic(B, M, 'hon', 2.4, 1.5, s * 3.4, F1 + 2.15, -4.64); }
  // a long table and chairs down the middle, high chairs at the open doors
  B.box(12.0, 0.07, 1.2, M.panel, 0, F1 + 0.74, -1.2); B.box(11.6, 0.1, 1.0, M.panel, 0, F1 + 0.64, -1.2);
  for (const x of [-5.7, 5.7]) for (const z of [-1.7, -0.7]) B.box(0.08, 0.64, 0.08, M.panel, x, F1, z);
  B.solid(0, -1.2, 12.0, 1.2, 0, F1 + 0.81, F1 - 0.2);
  for (let i = 0; i < 8; i++) for (const d of [-1, 1]) { const x = -5.25 + i * 1.5, z = -1.2 + d * 0.95;
    B.box(0.46, 0.06, 0.46, M.leather, x, F1 + 0.45, z); for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) B.box(0.04, 0.45, 0.04, M.panel, x + dx, F1, z + dz); B.box(0.46, 0.55, 0.05, M.panel, x, F1 + 0.5, z + d * 0.22); }
  for (const s of [-1, 1]) { B.light(s * 7, UC - 0.45, 0, 0xffd6a0, 22, 5, 14, 0.12); B.cyl(0.3, 0.12, 0.25, M.brass, s * 7, UC - 0.3, 0, 12); }
  B.zone(0, 0, 27.8, 9.3, UC - 0.1, 0, 'The Upper Room', undefined, F1);

  // ---- outside: string courses, the balcony on cast-iron columns, the canopy, the cornice ----
  B.box(29.6, 0.35, 0.2, M.stone, 0, CE - 0.05, 5.28); B.box(29.4, 0.3, 0.2, M.stone, 0, CE - 0.05, -5.28);
  B.box(30.0, 0.45, 0.7, M.stone, 0, EA - 0.45, 5.05); B.box(30.0, 0.45, 0.7, M.stone, 0, EA - 0.45, -5.05);
  for (let i = 0; i < 60; i++) B.box(0.16, 0.18, 0.16, M.stone, -14.75 + i * 0.5, EA - 0.63, 5.4);
  B.box(29.6, 0.32, 4.4, M.stone, 0, CE, 7.15); // the balcony slab (also the verandah ceiling)
  for (const x of [-14, -10, -6, -2, 2, 6, 10, 14]) {
    B.column(0.13, CE - L0 - 0.05, M.paint, x, L0, 8.75, { seg: 12 });
    for (const s of [-1, 1]) if (Math.abs(x + s * 0.9) < 14.6) boxR(B, 0.07, 1.4, 0.07, M.paint, x + s * 0.45, CE - 0.55, 8.75, 0, 0, s * 0.75);
    B.solid(x, 8.75, 0.35, 0.35, 0, CE);
    B.column(0.09, EA - F1 - 0.75, M.paint, x, F1, 9.0, { seg: 10 });
  }
  B.box(29.4, 0.3, 0.25, M.paint, 0, CE - 0.3, 8.75);
  railing(B, M.paint, -14.6, 9.18, 14.6, 9.18, F1);
  for (const s of [-1, 1]) railing(B, M.paint, s * 14.6, 9.18, s * 14.6, 5.3, F1);
  // the French doors stand open: a glazed fanlight over each, the two glazed leaves folded back into the reveals
  for (const x of bays) {
    B.add(new THREE.CircleGeometry(0.75, 16, 0, PI), M.glaze, x, F1 + 2.25, 5.0); B.box(1.5, 0.06, 0.08, M.paint, x, F1 + 2.22, 5.0);
    for (const d of [-1, 1]) { B.box(0.05, 2.22, 0.72, M.paint, x + d * 0.72, F1, 4.62); B.box(0.02, 1.9, 0.56, M.glaze, x + d * 0.7, F1 + 0.18, 4.62); }
  }
  for (const x of bays) B.arch(1.5, 3.0, 0.2, 0.1, M.stone, x, F1, 5.26, 0, 'round');
  B.floor(0, 7.15, 29.6, 4.4, 0, CE + 0.32, 0.32); // the balcony: walk out from the upper room
  B.solid(0, 9.18, 29.2, 0.15, 0, F1 + 1.05, F1 - 0.2); for (const s of [-1, 1]) B.solid(s * 14.6, 7.24, 0.15, 3.9, 0, F1 + 1.05, F1 - 0.2);
  for (const x of [-14, -10, -6, -2, 2, 6, 10, 14]) B.solid(x, 9.0, 0.22, 0.22, 0, EA, F1 - 0.2);
  for (let i = 0; i < 6; i++) bench(B, M, -10 + i * 4, CE + 0.32, 7.4, 0, 2.3); // the members' benches along the balcony, facing the ground
  for (const x of bays) if (x !== 0) archPane(B, M.glaze, 1.3, 2.4, x, F1 + 0.5, -4.95, PI);
  // the canopy over the balcony: tiles on top, boarded below, a white fascia
  { const rx = Math.atan2(0.95, 4.5), cz = 7.3, cy = 12.25; boxR(B, 30.0, 0.16, 4.7, K.tile, 0, cy, cz, 0, rx); boxR(B, 29.8, 0.05, 4.6, M.paint, 0, cy - 0.12, cz - 0.02, 0, rx);
    B.box(30.0, 0.4, 0.07, M.paint, 0, 11.45, 9.62); for (let i = 0; i < 100; i++) B.box(0.12, 0.16, 0.05, M.paint, -14.85 + i * 0.3, 11.3, 9.63); }
  // the main roof, its brick gable ends and chimneys
  B.gable(29.0, 10.4, 5.4, K.tile, 0, EA, 0, 0, 0.7);
  B.box(29.6, 0.3, 0.3, K.tile, 0, EA + 5.3, 0);
  for (const s of [-1, 1]) {
    B.add(extrude(new THREE.Shape([new THREE.Vector2(-5.25, 0), new THREE.Vector2(5.25, 0), new THREE.Vector2(0, 5.45)]), 0.45), M.brick, s * 14.55, EA, 0, PI / 2);
    B.box(1.5, 4.6, 1.0, M.brick, s * 14.5, EA + 3.4, 0); B.box(1.75, 0.22, 1.25, M.stone, s * 14.5, EA + 8.0, 0); B.box(1.6, 0.3, 1.1, M.brick, s * 14.5, EA + 8.2, 0);
    for (const dx of [-0.42, 0, 0.42]) B.lathe([[0.15, 0], [0.13, 0.4], [0.17, 0.55], [0.12, 0.6]], M.pot, s * 14.5 + dx, EA + 8.5, 0, 10);
  }
  // ---- the clock tower ----
  { const zc = 2.3, T0 = EA - 0.4, T1 = 22.0;
    B.box(6.0, T1 - T0, 6.2, M.brick, 0, T0, zc); B.box(6.4, 0.6, 6.6, M.stone, 0, T0, zc); B.box(6.6, 0.5, 6.8, M.stone, 0, T1 - 0.5, zc); B.box(6.4, 0.3, 6.6, M.stone, 0, 16.6, zc);
    for (let k = 0; k < 14; k++) { const y = T0 + 0.6 + k * 0.6, l = k % 2 ? 0.55 : 1.0; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.box(l, 0.56, 0.14, M.stone, sx * (3.0 - l / 2 + 0.02), y, zc + sz * 3.12); B.box(0.14, 0.56, l, M.stone, sx * 3.02, y, zc + sz * (3.1 - l / 2)); } }
    pic(B, M, 'signP', 5.2, 0.65, 0, T0 + 1.15, zc + 3.13);
    archPane(B, M.glaze, 1.2, 2.0, 0, T0 + 1.75, zc + 3.11); B.arch(1.2, 2.0, 0.2, 0.1, M.stone, 0, T0 + 1.75, zc + 3.15, 0, 'round');
    for (const [fx, fz, ry] of [[0, 3.12, 0], [0, -3.12, PI], [3.02, 0, PI / 2], [-3.02, 0, -PI / 2]]) {
      const P = (lx, ly, lz) => { const [a, b] = rot(lx, lz, ry); return [fx + a, 18.95 + ly, zc + fz + b]; };
      B.add(new THREE.CylinderGeometry(1.85, 1.85, 0.12, 40), M.stone, ...P(0, 0, 0.02), ry, PI / 2);
      B.add(region(new THREE.CircleGeometry(1.6, 48), 'clock'), M.glowAtlas, ...P(0, 0, 0.09), ry);
      const hand = (len, w, rz) => { const [x, y, z] = P(-Math.sin(rz) * len * 0.4, Math.cos(rz) * len * 0.4, 0.12); boxR(B, w, len, 0.03, K.dark, x, y, z, ry, 0, rz); };
      hand(1.0, 0.1, 0.9); hand(1.4, 0.07, -0.35);
    }
    // the open belfry with a bell, a cornice with urns, the copper cupola and the flag
    for (const [fx, fz, ry] of [[0, 2.75, 0], [0, -2.75, 0], [2.75, 0, PI / 2], [-2.75, 0, PI / 2]]) B.arch(3.4, 2.6, 1.3, 0.5, M.stone, fx, T1, zc + fz, ry, 'round');
    B.box(5.6, 0.2, 5.6, M.stone, 0, T1, zc); B.lathe([[0.05, 0], [0.75, 0.15], [0.62, 0.6], [0.4, 1.2], [0.0001, 1.35]], M.brass, 0, T1 + 1.3, zc, 16);
    B.box(6.8, 0.45, 6.8, M.stone, 0, T1 + 3.9, zc); B.box(6.3, 0.5, 6.3, M.stone, 0, T1 + 4.35, zc);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.lathe([[0.3, 0], [0.32, 0.15], [0.16, 0.3], [0.32, 0.6], [0.3, 0.85], [0.12, 1.0], [0.0001, 1.3]], M.stone, sx * 2.95, T1 + 4.85, zc + sz * 2.95, 12);
    B.add(new THREE.LatheGeometry([[4.2, 0], [4.2, 0.35], [3.9, 0.55], [3.5, 1.3], [2.7, 2.6], [1.5, 3.6], [0.7, 4.3], [0.45, 4.9], [0.6, 5.1], [0.25, 5.4], [0.0001, 5.5]].map(([r, y]) => new THREE.Vector2(r, y)), 4), M.copper, 0, T1 + 4.85, zc, PI / 4);
    const top = T1 + 4.85 + 5.4; B.cyl(0.09, 0.06, 8, M.paint, 0, top, zc, 8); B.add(new THREE.SphereGeometry(0.16, 12, 8), M.brass, 0, top + 8.1, zc);
    const fg = region(new THREE.PlaneGeometry(3.4, 2.1, 12, 1), 'flag'); const p = fg.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 1.7) / 3.4; p.setZ(i, Math.sin(u * 5.5) * 0.25 * u); p.setY(i, p.getY(i) - u * 0.25); } fg.computeVertexNormals();
    B.add(fg, M.atlas, 1.75, top + 6.85, zc, 0.35);
  }
  // ---- each wing is a stair hall, the two mirrored about the Long Room's axis: a timber dog-leg stair against the back
  // wall (first flight along it, a half landing lit by a tall stair window in the end wall, the second flight returning
  // to the upper hall), under a double-height well; a door on the axis at each level into the Long Room and the Upper
  // Room, and a garden door from the wing terrace ----
  const XI = 14.46, XO = 23.7, ZB = -4.8, ZF = 6.2; // the hall's inner faces (|x| from the Long Room's end wall to the end wall)
  const SW = 1.5, SG = 0.25, ZA = -4.0, ZR = ZA + SW + SG, XL = 22.1; // flight width, the gap between flights, the back and room lanes, the half landing's edge
  const YM = L0 + 18 * 0.18, XT = XL - 17 * 0.29; // the half landing; where the second flight arrives
  const WELL = { x0: XT, z0: ZB, z1: ZR + SW / 2 + 0.1 }; // the stairwell in the upper floor
  function stairHall(s) {
    const X = (v) => s * v, cx = X(19.3), fz = 6.6, timber = { style: 'timber', riser: M.paint, soffit: M.ceiling };
    // the shell: the front wall (two tall windows and a garden door between them), the end wall (a window at each level and
    // the stair window over the half landing), the back wall
    B.wall(X(14.5), fz - 0.2, X(24.1), fz - 0.2, WH, 0.4, M.brick, L0, [2.6, 7.0].flatMap((u) => [{ u, w: 1.7, h: 4.2, y0: 0.8, type: 'round' }, { u, w: 1.3, h: 2.5, y0: F1 + 0.6 - L0, type: 'round' }]).concat([{ u: 4.8, w: 1.5, h: 3.0, y0: 0, type: 'round' }]));
    B.wall(X(23.9), -5.2, X(23.9), fz, WH, 0.4, M.brick, L0, [{ u: 7.6, w: 1.4, h: 3.6, y0: 1.0, type: 'round' }, { u: 7.6, w: 1.3, h: 2.6, y0: F1 + 0.5 - L0, type: 'round' }, { u: (ZB + ZR + SW / 2) / 2 + 5.2, w: 1.5, h: 3.8, y0: YM + 0.9 - L0, type: 'round' }]);
    B.wall(X(14.5), -5.0, X(24.1), -5.0, WH, 0.4, M.brick, L0);
    B.box(XO - XI, 0.03, ZF - ZB, K.marble, X((XI + XO) / 2), L0, (ZB + ZF) / 2);
    B.box(9.6, 0.25, 11.8, M.ceiling, cx, EA - 0.3, 0.7);
    // the stair: the first flight up the back wall, the half landing in the corner, the second flight back over the hall
    B.staircase({ ...timber, plan: 'straight', x: X(XL - 18 * 0.29), z: ZA, ry: s * PI / 2, y0: L0, y1: YM, w: SW, sides: s > 0 ? ['rail', 'wall'] : ['wall', 'rail'] });
    { const zc = (ZB + ZR + SW / 2) / 2, d = ZR + SW / 2 - ZB; // the half landing: boarded, on a newel post carried down to the floor
      B.box(XO - XL, 0.22, d, K.darkWood, X((XL + XO) / 2), YM - 0.22, zc); B.box(XO - XL, 0.03, d, M.ceiling, X((XL + XO) / 2), YM - 0.3, zc);
      B.floor(X((XL + XO) / 2), zc, XO - XL, d, 0, YM, 0.35);
      B.rail(timber, X(XL), ZR + SW / 2 + 0.04, X(XO), ZR + SW / 2 + 0.04, YM);
      B.box(0.16, YM - L0 - 0.2, 0.16, K.darkWood, X(XL + 0.08), L0, ZR + SW / 2 - 0.04); B.solid(X(XL + 0.08), ZR + SW / 2 - 0.04, 0.2, 0.2, 0, YM); }
    B.staircase({ ...timber, plan: 'straight', x: X(XL), z: ZR, ry: -s * PI / 2, y0: YM, y1: F1, w: SW, sides: ['rail', 'rail'] });
    // the upper hall's floor, with the stairwell, boarded on top, a balustrade round the well
    { const w = XO + 0.05 - 14.05, d = ZF + 0.05 - (ZB - 0.05), px = X(14.05 + w / 2), pz = (ZF + ZB) / 2;
      const hole = { cx: s * ((WELL.x0 + XO - 0.02) / 2 - (14.05 + w / 2)), cz: (WELL.z0 + 0.02 + WELL.z1) / 2 - pz, w: XO - 0.02 - WELL.x0, d: WELL.z1 - WELL.z0 - 0.02 };
      B.deck(w, d, 0.3, M.ceiling, px, F1, pz, 0, [hole]);
      B.box(XO - 14.3, 0.03, ZF - WELL.z1, M.parquet, X((XO + 14.3) / 2), F1, (ZF + WELL.z1) / 2); B.box(WELL.x0 - 14.3, 0.03, WELL.z1 - ZB, M.parquet, X((WELL.x0 + 14.3) / 2), F1, (WELL.z1 + ZB) / 2);
      B.rail(timber, X(WELL.x0 - 0.04), ZB, X(WELL.x0 - 0.04), ZR - SW / 2 - 0.02, F1); // over the first flight, beside the arrival
      B.rail(timber, X(WELL.x0 - 0.04), WELL.z1 + 0.04, X(XO), WELL.z1 + 0.04, F1); } // along the well's side
    // linings: skirtings (broken at the doors), a cornice under each ceiling (none round the well below the upper floor)
    const skirt = (alongX, f, a, b, y) => alongX ? B.box(b - a, 0.2, 0.05, M.panel, X((a + b) / 2), y, f) : B.box(0.05, 0.2, b - a, M.panel, X(f), y, (a + b) / 2);
    const cornice = (alongX, f, a, b, top) => alongX ? B.box(b - a, 0.18, 0.16, M.ceiling, X((a + b) / 2), top - 0.18, f) : B.box(0.16, 0.18, b - a, M.ceiling, X(f), top - 0.18, (a + b) / 2);
    const fI = XI + 0.03, fO = XO - 0.03, fF = ZF - 0.03, fB = ZB + 0.03, top0 = F1 - 0.3, top1 = EA - 0.3;
    for (const [a, b] of [[XI, 18.45], [20.15, XO]]) skirt(true, fF, a, b, L0);
    for (const [a, b] of [[ZB, -0.9], [0.9, ZF]]) { skirt(false, fI, a, b, L0); skirt(false, fI, a, b, F1); }
    skirt(false, fO, ZB, ZF, L0); skirt(true, fF, XI, XO, F1); skirt(true, fB, XI, WELL.x0, F1); skirt(false, fO, WELL.z1, ZF, F1);
    cornice(true, fF, XI, XO, top0); cornice(true, fB, XI, WELL.x0, top0); cornice(false, fI, ZB, ZF, top0); cornice(false, fO, WELL.z1, ZF, top0);
    cornice(true, fF, XI, XO, top1); cornice(true, fB, XI, XO, top1); cornice(false, fI, ZB, ZF, top1); cornice(false, fO, ZB, ZF, top1);
    // the spandrel under the first flight: panelled, closing the low space under it
    { const L = 18 * 0.29, H = YM - L0 - 0.32, sh = new THREE.Shape([new THREE.Vector2(0.3, 0), new THREE.Vector2(L, 0), new THREE.Vector2(L, H), new THREE.Vector2(0.3, 0.12)]);
      B.add(extrude(sh, 0.05), M.panel, X(XL - L), L0, ZA + SW / 2 + 0.03, s > 0 ? 0 : PI);
      for (let k = 1; k < 5; k++) { const u = k / 5 * L; B.box(0.06, 0.12 + (H - 0.12) * u / L - 0.05, 0.03, M.panel, X(XL - L + u), L0, ZA + SW / 2 + 0.07); }
      for (let k = 0; k < 5; k++) { const za = k / 5 * L, zb = (k + 1) / 5 * L; B.solid(X(XL - L + (za + zb) / 2), ZA + SW / 2 + 0.03, zb - za, 0.12, 0, L0 + 0.12 + (H - 0.12) * zb / L); } }
    for (const [y, h, w] of [[L0, 2.9, 1.6], [F1, 2.6, 1.4]]) { B.box(0.1, 0.22, w + 0.4, M.paint, X(XI + 0.03), y + h, 0); for (const dz of [-1, 1]) B.box(0.1, h, 0.2, M.paint, X(XI + 0.03), y, dz * (w / 2 + 0.1)); }
    // the garden door from the terrace: a stone doorcase, the panelled leaves standing open
    B.arch(1.5, 3.0, 0.24, 0.14, M.stone, X(19.3), L0, fz + 0.06, 0, 'round'); B.box(2.3, 0.4, 0.5, M.stone, X(19.3), L0 + 3.35, fz + 0.1);
    for (const d of [-1, 1]) { B.box(0.06, 2.9, 0.72, M.panel, X(19.3) + d * 0.72, L0, fz - 0.62); B.box(0.6, 0.06, 0.4, M.stone, X(19.3) + d * 1.0, L0 + 3.0, fz + 0.1); }
    // a lantern hung in the well lights the stair and both halls; a chandelier over the lower hall
    { const lx = X((WELL.x0 + XO) / 2), lz = (WELL.z0 + WELL.z1) / 2, ly = F1 + 0.6;
      B.cyl(0.02, 0.02, EA - 0.3 - ly - 0.6, M.brass, lx, ly + 0.6, lz, 6); B.lathe([[0.12, 0], [0.28, 0.1], [0.3, 0.45], [0.2, 0.6], [0.05, 0.75]], M.brass, lx, ly - 0.2, lz, 8);
      B.light(lx, ly + 0.1, lz, 0xffd6a0, 26, 6, 18, 0.16);
      const hx = X(19.0), hz = 2.6, hy = F1 - 1.6; B.cyl(0.4, 0.4, 0.05, M.ceiling, hx, F1 - 0.35, hz, 20); B.cyl(0.02, 0.02, 1.2, M.brass, hx, hy + 0.2, hz, 6);
      B.add(new THREE.TorusGeometry(0.55, 0.02, 6, 24), M.brass, hx, hy, hz, 0, PI / 2);
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; B.add(new THREE.SphereGeometry(0.035, 6, 4), M.candle, hx + Math.cos(a) * 0.55, hy + 0.12, hz + Math.sin(a) * 0.55); } }
    B.zone(X((XI + XO) / 2), (ZB + ZF) / 2, XO - XI, ZF - ZB, EA - 0.4, 0, s > 0 ? 'The East Stair Hall' : 'The West Stair Hall');
  }
  // ---- the wings: forward bays with Dutch gables; octagonal turrets with copper spires at the corners ----
  for (const s of [-1, 1]) {
    const cx = s * 19.3, fz = 6.6;
    stairHall(s);
    B.box(9.9, 0.32, 0.2, M.stone, cx, CE - 0.05, fz + 0.08); B.box(10.2, 0.45, 0.55, M.stone, cx, EA - 0.45, fz + 0.1);
    B.box(0.2, 0.32, 11.8, M.stone, s * 24.15, CE - 0.05, 0.7);
    for (const x of [cx - 2.2, cx + 2.2]) {
      archPane(B, M.glaze, 1.7, 4.2, x, L0 + 0.8, fz + 0.01); B.arch(1.7, 4.2, 0.24, 0.12, M.stone, x, L0 + 0.8, fz + 0.06, 0, 'round');
      B.box(0.42, 0.6, 0.2, M.stone, x, L0 + 4.75, fz + 0.1); B.box(2.3, 0.14, 0.34, M.stone, x, L0 + 0.66, fz + 0.1);
      B.box(0.05, 4.2, 0.05, M.paint, x, L0 + 0.8, fz + 0.03); for (const y of [1.6, 2.7, 3.7]) B.box(1.7, 0.05, 0.05, M.paint, x, L0 + y, fz + 0.03);
      archPane(B, M.glaze, 1.3, 2.5, x, F1 + 0.6, fz + 0.01); B.arch(1.3, 2.5, 0.2, 0.1, M.stone, x, F1 + 0.6, fz + 0.06, 0, 'round'); B.box(1.8, 0.12, 0.3, M.stone, x, F1 + 0.48, fz + 0.1);
      B.box(0.05, 2.5, 0.05, M.paint, x, F1 + 0.6, fz + 0.03);
    }
    archPane(B, M.glaze, 1.3, 2.6, s * 24.11, F1 + 0.5, 2.4, s * PI / 2); archPane(B, M.glaze, 1.4, 3.6, s * 24.11, L0 + 1.0, 2.4, s * PI / 2);
    { const z = (ZB + ZR + SW / 2) / 2; archPane(B, M.glaze, 1.5, 3.8, s * 24.11, YM + 0.9, z, s * PI / 2); B.arch(1.5, 3.8, 0.2, 0.12, M.stone, s * 24.12, YM + 0.9, z, PI / 2, 'round'); B.box(0.36, 0.14, 2.0, M.stone, s * 24.15, YM + 0.76, z); } // the stair window
    B.gable(11.8, 9.6, 4.2, K.tile, cx, EA, 0.7, PI / 2, 0.45);
    // the Dutch gable: brick with a stone coping, an oculus and finials
    const gs = dutchShape(4.85, 6.6); const hole = new THREE.Path(); hole.absarc(0, 3.0, 0.72, 0, PI * 2, true); gs.holes.push(hole);
    B.add(extrude(gs, 0.45), M.brick, cx, EA, fz - 0.15); B.add(extrude(dutchShape(4.85, 6.6, 0.2), 0.3), M.stone, cx, EA, fz - 0.42);
    B.add(new THREE.CircleGeometry(0.75, 24), M.glaze, cx, EA + 3.0, fz - 0.3); B.add(new THREE.TorusGeometry(0.82, 0.12, 8, 28), M.stone, cx, EA + 3.0, fz + 0.08);
    B.lathe([[0.25, 0], [0.3, 0.2], [0.12, 0.35], [0.3, 0.65], [0.0001, 1.0]], M.stone, cx, EA + 6.75, fz - 0.15, 12);
    for (const d of [-1, 1]) B.lathe([[0.2, 0], [0.24, 0.15], [0.1, 0.3], [0.22, 0.5], [0.0001, 0.75]], M.stone, cx + d * 4.85 * 0.58, EA + 6.6 * 0.62 + 0.15, fz - 0.15, 10);
    B.box(10.2, 0.35, 0.6, M.stone, cx, EA - 0.1, fz - 0.05);
    // the turret
    const tx = s * 24.35, tz = 6.35, TH = 15.6;
    B.add(new THREE.CylinderGeometry(1.75, 1.75, TH, 8), M.brick, tx, TH / 2, tz, PI / 8);
    for (const y of [L0 - 0.3, CE - 0.05, EA - 0.45]) B.add(new THREE.CylinderGeometry(1.9, 1.9, 0.4, 8), M.stone, tx, y + 0.2, tz, PI / 8);
    B.add(new THREE.CylinderGeometry(2.05, 1.9, 0.5, 8), M.stone, tx, TH + 0.25, tz, PI / 8);
    for (const a of [0, s * PI / 4, s * PI / 2]) { const r = 1.75 * Math.cos(PI / 8) + 0.02, wx = tx + Math.sin(a) * r, wz = tz + Math.cos(a) * r;
      archPane(B, M.glaze, 0.55, 1.7, wx, L0 + 1.4, wz, a); archPane(B, M.glaze, 0.55, 1.6, wx, F1 + 1.0, wz, a); archPane(B, M.glaze, 0.5, 1.1, wx, EA + 0.6, wz, a); }
    B.add(new THREE.LatheGeometry([[2.0, 0], [1.75, 0.6], [1.1, 2.8], [0.5, 5.0], [0.18, 6.3], [0.0001, 6.5]].map(([r, y]) => new THREE.Vector2(r, y)), 8), M.copper, tx, TH + 0.5, tz, PI / 8);
    B.lathe([[0.1, 0], [0.18, 0.15], [0.05, 0.4], [0.12, 0.6], [0.0001, 1.2]], M.brass, tx, TH + 6.9, tz, 10);
    B.solid(tx, tz, 3.5, 3.5, 0, TH);
  }

  // ---- the members' seating: stepped tiers falling to the lawn, parted by three stone flights: the grand flight on the
  // axis up to the Long Room's door, and a flight up to each wing's terrace and garden door ----
  const rows = 4, rise = 0.48, run = 1.0, segs = [[-24.6, -20.4], [-18.0, -2.0], [2.0, 18.0], [20.4, 24.6]];
  for (let i = 0; i < rows; i++) {
    const top = L0 - rise * (i + 1), z = 9.0 + i * run + run / 2;
    for (const [a, b] of segs) { B.slab(b - a, run, top, M.stone, (a + b) / 2, top, z); seatRow(B, M, a + 0.15, b - 0.15, top, z + 0.05); }
  }
  for (const [a, b] of [[-24.9, -20.4], [-18.0, -2.0], [2.0, 18.0], [20.4, 24.9]]) { B.box(b - a, 0.55, 0.3, M.stone, (a + b) / 2, 0, 13.15); B.solid((a + b) / 2, 13.15, b - a, 0.3, 0, 0.55); }
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) { const top = L0 - rise * (i + 1); B.box(0.4, top + 0.9, run, M.stone, s * 24.9, 0, 9.5 + i * run); B.solid(s * 24.9, 9.5 + i * run, 0.4, run, 0, top + 0.9); }
  { const stone = { style: 'grand', mat: M.stone, trim: M.stone, rail: M.stone, y0: 0, y1: L0, ry: PI, sides: ['rail', 'rail'] }, zf = 9.0 + 13 * 0.29;
    B.staircase({ ...stone, x: 0, z: zf, w: 3.0 });
    for (const s of [-1, 1]) B.staircase({ ...stone, x: s * 19.2, z: zf, w: 1.6 });
    // cast-iron lamp standards on the pedestals at the foot of the grand flight
    for (const s of [-1, 1]) { const x = s * 1.64, z = zf - 0.02, y = 1.0 + L0 / 13 + 0.4;
      B.lathe([[0.1, 0], [0.1, 0.1], [0.05, 0.2], [0.04, 1.3], [0.07, 1.4]], M.iron, x, y, z, 10); B.add(new THREE.SphereGeometry(0.16, 12, 8), M.candle, x, y + 1.56, z);
      B.lathe([[0.06, 0], [0.2, 0.06], [0.06, 0.16], [0.0001, 0.3]], M.iron, x, y + 1.7, z, 8); } }

  B.vehicleCircle(29, 32);
  const g = B.done(); noShadow(g, [M.candle, M.fire, M.glaze]); count(g);
}

// ---------- festoon lights along the path from the landing site ----------
function festoons(ctx, kit, M, count) {
  const B = kit.building(0, 0, 0, 0);
  const pole = [];
  for (let i = 0; i < 9; i++) { const z = -22 - i * 13; for (const s of [-1, 1]) { const x = s * 6, y = ctx.at(x, z); pole.push([x, y, z]);
    B.cyl(0.08, 0.06, 5.1, M.green, x, y, z, 8); B.cyl(0.14, 0.14, 0.25, M.green, x, y, z, 8); B.lathe([[0.08, 0], [0.11, 0.08], [0.0001, 0.2]], M.brass, x, y + 5.1, z, 8);
    B.solid(x, z, 0.25, 0.25, 0, y + 5.2); } }
  const wire = (A, Bp, n, sag, k0) => {
    const pts = []; for (let j = 0; j <= 16; j++) { const t = j / 16; pts.push(new THREE.Vector3(A[0] + (Bp[0] - A[0]) * t, A[1] + (Bp[1] - A[1]) * t - Math.sin(t * PI) * sag, A[2] + (Bp[2] - A[2]) * t)); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 3), M.iron);
    for (let j = 1; j < n; j++) { const t = j / n; const x = A[0] + (Bp[0] - A[0]) * t, y = A[1] + (Bp[1] - A[1]) * t - Math.sin(t * PI) * sag, z = A[2] + (Bp[2] - A[2]) * t;
      B.cyl(0.03, 0.03, 0.08, M.iron, x, y - 0.1, z, 6); B.add(new THREE.IcosahedronGeometry(0.11, 1), M.bulbs[(j + k0) % M.bulbs.length], x, y - 0.18, z); }
  };
  for (let i = 0; i < 9; i++) { const L = pole[i * 2], R = pole[i * 2 + 1]; wire([L[0], L[1] + 4.95, L[2]], [R[0], R[1] + 4.95, R[2]], 10, 0.9, i); }
  for (let i = 0; i < 8; i++) for (const s of [0, 1]) { const A = pole[i * 2 + s], C = pole[i * 2 + 2 + s]; wire([A[0], A[1] + 4.9, A[2]], [C[0], C[1] + 4.9, C[2]], 9, 0.7, i + s); }
  const g = B.done(); noShadow(g, M.bulbs); count(g);
}

// ---------- The Grand Arena ----------
function grand(ctx, kit, M, K, count) {
  const [bx, bz] = GRAND, KX = 1.25, N = 200;
  const B = kit.building(bx, bz, 0, A_BY);
  const Q = quads();
  const E = (th, r, y) => [KX * r * Math.cos(th), y, r * Math.sin(th)];
  const TH = (k) => k / N * PI * 2;
  const arc = (k, r) => Math.hypot(KX * r * (Math.cos(TH(k + 1)) - Math.cos(TH(k))), r * (Math.sin(TH(k + 1)) - Math.sin(TH(k))));
  // a vertical wall or a sloped band between two profile points, all round (or over a range of segments)
  const band = (mat, r0, y0, r1, y1, k0 = 0, k1 = N) => { for (let k = k0; k < k1; k++) Q.quad(mat, E(TH(k), r0, y0), E(TH(k + 1), r0, y0), E(TH(k + 1), r1, y1), E(TH(k), r1, y1)); };

  // the turf, the pitch wall with its LED ribbon
  { const g = new THREE.CircleGeometry(1, 128); g.applyMatrix4(new THREE.Matrix4().makeRotationX(-PI / 2)); g.applyMatrix4(new THREE.Matrix4().makeScale(KX * 156, 1, 156)); B.add(g, M.turf, 0, 0.12, 0); }
  band(M.standC, 156, 0, 156, 1.48); band(M.ribbon, 155.9, 0.35, 155.9, 1.25); band(M.standC, 156, 1.48, 157, 1.48);

  // stands: three tiers of rows (riser, tread and a strip of seats); vomitories through the lower and upper tiers
  const tiers = [];
  { const lower = []; for (let j = 0; j < 26; j++) lower.push({ r0: 157 + j * 1.1, r1: 157 + (j + 1) * 1.1, yb: 1.48 + j * 0.52, y: 1.48 + (j + 1) * 0.52 }); tiers.push({ rows: lower, band: () => 0, vom: [5, 13], vk: (k) => k % 10 === 0 });
    const mid = []; for (let j = 0; j < 16; j++) mid.push({ r0: 187.6 + j * 1.1, r1: 187.6 + (j + 1) * 1.1, yb: 22.0 + j * 0.62, y: 22.0 + (j + 1) * 0.62 }); tiers.push({ rows: mid, band: () => 2, vom: null });
    const up = []; for (let j = 0; j < 24; j++) up.push({ r0: 206.8 + j * 1.15, r1: 206.8 + (j + 1) * 1.15, yb: 36.4 + j * 1.0, y: 36.4 + (j + 1) * 1.0 }); tiers.push({ rows: up, band: (j) => (j > 17 ? 7 : 1), vom: [3, 9], vk: (k) => k % 10 === 5 }); }
  const SW = 0.55 * 16; // metres of seats per texture repeat
  // the walkable part of the bowl: a sector of the lower and upper tiers facing the entrance. A stair from the ground under
  // the stand climbs into a lower vomitory (VL); a stair core behind the upper tier bridges into an upper vomitory (VU), with
  // stepped aisles either side of it up the upper tier
  const K0 = 62, K1 = 78, VL = 70, VU = 65;
  const gth = (th) => Math.hypot(KX * Math.sin(th), Math.cos(th));
  const LU = (th) => { const ux = KX * Math.cos(th), uz = Math.sin(th), l = Math.hypot(ux, uz); return [ux / l, uz / l, l]; }; // the line of constant θ
  const dA = 1.5 / (206.8 * gth(TH(VU))); // aisle width in θ (1.5 m at the front of the upper tier)
  const AISLES = [[TH(VU) - dA, TH(VU)], [TH(VU + 1), TH(VU + 1) + dA]];
  const pieces = (ti, k) => (ti !== 2 ? [[TH(k), TH(k + 1), false]] : k === VU - 1 ? [[TH(k), AISLES[0][0], false], [AISLES[0][0], TH(k + 1), true]]
    : k === VU + 1 ? [[TH(k), AISLES[1][1], true], [AISLES[1][1], TH(k + 1), false]] : [[TH(k), TH(k + 1), false]]);
  for (const [ti, T] of tiers.entries()) {
    T.rows.forEach((R, j) => { let u = 0; const b = T.band(j), v1 = 1 - b / SEAT_BANDS, v0 = 1 - (b + 1) / SEAT_BANDS, rs = R.r0 + (R.r1 - R.r0) * 0.8, ra = R.r0 + (R.r1 - R.r0) * 0.15;
      for (let k = 0; k < N; k++) { const L = arc(k, rs) / SW;
        const inVom = T.vom && T.vk(k) && j >= T.vom[0] && j <= T.vom[1];
        if (!inVom) for (const [a, c, aisle] of pieces(ti, k)) {
          if (aisle && j > 0) { // a stepped aisle: each row in two half steps, no seats
            const rm = (R.r0 + R.r1) / 2, ym = (R.yb + R.y) / 2;
            Q.quad(M.standC, E(a, R.r0, R.yb), E(c, R.r0, R.yb), E(c, R.r0, ym), E(a, R.r0, ym)); Q.quad(M.standC, E(a, R.r0, ym), E(c, R.r0, ym), E(c, rm, ym), E(a, rm, ym));
            Q.quad(M.standC, E(a, rm, ym), E(c, rm, ym), E(c, rm, R.y), E(a, rm, R.y)); Q.quad(M.standC, E(a, rm, R.y), E(c, rm, R.y), E(c, R.r1, R.y), E(a, R.r1, R.y));
            for (const t of [a, c]) Q.quad(M.standC, E(t, R.r0, ym), E(t, rm, ym), E(t, rm, R.y), E(t, R.r0, R.y));
            continue; }
          const f0 = (a - TH(k)) / (TH(k + 1) - TH(k)), f1 = (c - TH(k)) / (TH(k + 1) - TH(k));
          Q.quad(M.standC, E(a, R.r0, R.yb), E(c, R.r0, R.yb), E(c, R.r0, R.y), E(a, R.r0, R.y));
          Q.quad(M.standC, E(a, R.r0, R.y), E(c, R.r0, R.y), E(c, R.r1, R.y), E(a, R.r1, R.y));
          if (!aisle) Q.quad(M.seat, E(a, ra, R.y + 0.05), E(c, ra, R.y + 0.05), E(c, rs, R.y + 0.85), E(a, rs, R.y + 0.85), u + L * f0, u + L * f1, v0, v1); }
        u += L; } });
    if (!T.vom) continue;
    const [j0, j1] = T.vom, rows = T.rows, yF = rows[j0 - 1].y;
    for (let k = 0; k < N; k++) { if (!T.vk(k)) continue;
      Q.quad(M.standC, E(TH(k), rows[j0].r0, yF), E(TH(k + 1), rows[j0].r0, yF), E(TH(k + 1), rows[j1].r1, yF), E(TH(k), rows[j1].r1, yF));
      for (const kk of [k, k + 1]) for (let j = j0; j <= j1; j++) Q.quad(M.standC, E(TH(kk), rows[j].r0, yF), E(TH(kk), rows[j].r1, yF), E(TH(kk), rows[j].r1, rows[j].y + 0.9), E(TH(kk), rows[j].r0, rows[j].y + 0.9));
      if ((ti === 0 && k === VL) || (ti === 2 && k === VU)) { // these two open at the back, onto the stair and the bridge: a lintel over the opening
        Q.quad(M.standC, E(TH(k), rows[j1].r1, yF + 3.2), E(TH(k + 1), rows[j1].r1, yF + 3.2), E(TH(k + 1), rows[j1].r1, rows[j1].y), E(TH(k), rows[j1].r1, rows[j1].y));
        Q.quad(M.flood, E(TH(k), rows[j1].r1 - 0.05, yF + 3.2), E(TH(k + 1), rows[j1].r1 - 0.05, yF + 3.2), E(TH(k + 1), rows[j1].r1 - 0.05, yF + 3.3), E(TH(k), rows[j1].r1 - 0.05, yF + 3.3));
        continue; }
      Q.quad(M.darkDS, E(TH(k), rows[j1].r1, yF), E(TH(k + 1), rows[j1].r1, yF), E(TH(k + 1), rows[j1].r1, rows[j1].y), E(TH(k), rows[j1].r1, rows[j1].y)); }
  }
  // ---- how the sector is walked: floors for the rows (half steps in the aisles), the vomitories, the club walkway; rails ----
  { // a box over θ a..c, r ra..rb: squared to the rows (its depth along the ellipse normal), or, with line, along the line of
    // constant θ (the vomitories, whose sides are such lines). The two differ by up to ~12° on the long sides of the bowl.
    const cell = (a, c, ra, rb, line = false) => { const tm = (a + c) / 2, rm = (ra + rb) / 2, m = E(tm, rm, 0), pa = E(a, rm, 0), pb = E(c, rm, 0), qa = E(tm, ra, 0), qb = E(tm, rb, 0);
      let nx, nz; if (line) [nx, nz] = LU(tm); else { nx = Math.cos(tm) / KX; nz = Math.sin(tm); const l = Math.hypot(nx, nz); nx /= l; nz /= l; }
      return [m[0], m[2], Math.abs((pb[0] - pa[0]) * nz - (pb[2] - pa[2]) * nx), Math.abs((qb[0] - qa[0]) * nx + (qb[2] - qa[2]) * nz), Math.atan2(nx, nz)]; };
    const floorC = (a, c, ra, rb, y, t, line) => { const [x, z, w, d, ang] = cell(a, c, ra, rb, line); B.floor(x, z, w, d, ang, y, t); };
    const solidC = (a, c, ra, rb, top, bot, line) => { const [x, z, w, d, ang] = cell(a, c, ra, rb, line); B.solid(x, z, w, d, ang, top, bot); };
    const lineWall = (th, ra, rb, top, bot, vis) => { const [ux, uz, l] = LU(th), m = E(th, (ra + rb) / 2, 0), ang = Math.atan2(ux, uz);
      B.solid(m[0], m[2], 0.3, (rb - ra) * l, ang, top, bot); if (vis !== undefined) B.box(0.3, top - vis, (rb - ra) * l, M.standC, m[0], vis, m[2], ang); };
    const S0 = TH(K0), S1 = TH(K1), step = PI * 4 / N; // floors at most two segments long (the rows curve)
    const chunks = (a, c) => { const n = Math.max(1, Math.ceil((c - a) / step - 1e-6)), out = []; for (let i = 0; i < n; i++) out.push([a + (c - a) * i / n, a + (c - a) * (i + 1) / n]); return out; };
    const minus = (cuts) => { let out = [[S0, S1]]; for (const [c0, c1] of cuts) out = out.flatMap(([a, c]) => (c1 <= a || c0 >= c) ? [[a, c]] : [...(c0 > a ? [[a, c0]] : []), ...(c1 < c ? [[c1, c]] : [])]); return out.flatMap(([a, c]) => chunks(a, c)); };
    for (const ti of [0, 2]) {
      const T = tiers[ti], rows = T.rows, [j0, j1] = T.vom, yF = rows[j0 - 1].y, voms = []; for (let k = K0; k < K1; k++) if (T.vk(k)) voms.push(k);
      rows.forEach((R, j) => {
        const cuts = (j >= j0 && j <= j1 ? voms.map((k) => [TH(k), TH(k + 1)]) : []).concat(ti === 2 ? AISLES : []);
        for (const [a, c] of minus(cuts)) floorC(a, c, R.r0, R.r1, R.y, R.y - R.yb + 0.4);
        if (ti === 2) for (const [a, c] of AISLES) { const rm = (R.r0 + R.r1) / 2;
          if (j === 0) floorC(a, c, R.r0, R.r1, R.y, 1.4); else { floorC(a, c, R.r0, rm, (R.yb + R.y) / 2, 0.9); floorC(a, c, rm, R.r1, R.y, 0.9); } }
        // the ends of the sector: a low dividing wall down each side
        for (const th of [S0, S1]) lineWall(th, R.r0, R.r1, R.y + 1.1, R.y - 0.4, R.yb);
      });
      for (const k of voms) { const open = (ti === 0 && k === VL) || (ti === 2 && k === VU);
        // (it runs on over the row in front, which is at the same height, and over the stair's top step / onto the bridge)
        floorC(TH(k), TH(k + 1), rows[j0].r0 - 0.9, rows[j1].r1 + (open ? (ti === 0 ? 0.2 : 0.7) : 0), yF, 0.6, true);
        for (let j = j0; j <= j1; j++) for (const th of [TH(k), TH(k + 1)]) lineWall(th, rows[j].r0, rows[j].r1, rows[j].y + 0.9, yF - 0.3);
        if (!open) solidC(TH(k), TH(k + 1), rows[j1].r1 - 0.1, rows[j1].r1 + 0.2, yF + 3, yF - 0.3, true); }
    }
    const L0r = tiers[0].rows, U = tiers[2].rows, yW = L0r[L0r.length - 1].y; // the club walkway runs on from the top of the lower tier
    for (const th of [S0, S1]) lineWall(th, 185.6, 187.6, yW + 1.1, yW - 0.4, yW - 0.4);
    for (const [a, c] of minus([])) {
      floorC(a, c, 185.5, 187.6, yW, 0.5); solidC(a, c, 187.6, 187.95, 22.0, yW - 0.4); // the walkway, and the glass of the boxes behind it
      solidC(a, c, 156.5, 156.95, L0r[0].y + 1.1, L0r[0].yb - 0.5); // a rail along the front of each tier
      solidC(a, c, U[0].r0 - 0.1, U[0].r0 + 0.25, U[0].y + 1.1, U[0].yb - 0.3);
      solidC(a, c, 234.4, 234.8, 64.5, U[U.length - 1].y - 0.5); // the back wall at the top of the upper tier
    }
    // the rails you see: steel posts and a top rail along the front of both tiers in the sector
    for (const [r, y] of [[156.75, L0r[0].y], [U[0].r0 + 0.1, U[0].y]]) for (let k = K0; k < K1; k++) {
      const p0 = E(TH(k), r, 0), p1 = E(TH(k + 1), r, 0), len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), ang = Math.atan2(-(p1[2] - p0[2]), p1[0] - p0[0]);
      B.box(len + 0.05, 0.06, 0.08, K.steel, (p0[0] + p1[0]) / 2, y + 1.02, (p0[2] + p1[2]) / 2, ang); B.box(len, 0.04, 0.04, K.steel, (p0[0] + p1[0]) / 2, y + 0.5, (p0[2] + p1[2]) / 2, ang);
      for (let i = 0; i < 3; i++) { const t = i / 3; B.box(0.06, 1.05, 0.06, K.steel, p0[0] + (p1[0] - p0[0]) * t, y, p0[2] + (p1[2] - p0[2]) * t, ang); } }
    // handrails up the middle of each upper aisle
    for (const [a, c] of AISLES) { const th = (a + c) / 2;
      for (let j = 1; j < U.length; j++) { const R = U[j], p0 = E(th, R.r0, R.yb + 1.0), p1 = E(th, R.r1, R.y + 1.0), [ux, uz] = LU(th), len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
        boxR(B, 0.06, 0.06, len, K.steel, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, Math.atan2(ux, uz), -Math.atan2(p1[1] - p0[1], Math.hypot(p1[0] - p0[0], p1[2] - p0[2])));
        if (j % 2) B.box(0.06, 1.0, 0.06, K.steel, p0[0], R.yb + (R.y - R.yb) / 2, p0[2]); } }
  }
  // the club level: a walkway, a glazed band of boxes and an LED ribbon; the upper fascia
  band(M.standC, 185.6, 15.0, 187.6, 15.0); band(M.standC, 187.6, 15.0, 187.6, 15.4); band(M.glaze, 187.6, 15.4, 187.6, 20.2); band(M.membrane, 187.6, 20.2, 187.6, 20.6); band(M.ribbon, 187.6, 20.6, 187.6, 21.7); band(M.membrane, 187.6, 21.7, 187.6, 22.0);
  for (let k = 0; k < N; k += 2) { const [x, , z] = E(TH(k), 187.45, 0); B.box(0.12, 4.8, 0.12, MAT.darkAlu, x, 15.4, z); }
  band(M.standC, 205.2, 31.92, 206.8, 31.92); band(M.membrane, 206.8, 31.92, 206.8, 33.4); band(M.ribbon, 206.8, 33.4, 206.8, 35.2); band(M.membrane, 206.8, 35.2, 206.8, 36.4);
  // the back of the bowl, the outer skin of glass behind white fins, the podium
  const RO = 238.5;
  band(M.standC, 234.4, 60.4, 234.4, 64.5); band(M.standC, 234.4, 64.5, RO, 64.5);
  // the entrance faces the Ground (θ0); its middle gate is open, a doorway through the base of the outer wall
  const th0 = Math.atan2(GROUND[1] - bz, (GROUND[0] - bx) / KX), dG = 3.25 / (RO * gth(th0)), gA = th0 - dG, gB = th0 + dG;
  const bandTh = (mat, r0, y0, r1, y1, a, c) => { const n = Math.max(1, Math.ceil((c - a) / (PI * 2 / N))); for (let i = 0; i < n; i++) { const t0 = a + (c - a) * i / n, t1 = a + (c - a) * (i + 1) / n; Q.quad(mat, E(t0, r0, y0), E(t1, r0, y0), E(t1, r1, y1), E(t0, r1, y1)); } };
  bandTh(M.standC, RO, 0, RO, 9, gB, gA + PI * 2); bandTh(M.standC, RO, 6.4, RO, 9, gA, gB);
  band(M.skin, RO, 9, RO, 12); band(M.glaze, RO, 12, RO, 20.5); band(M.skin, RO, 20.5, RO, 22); band(M.clad, RO, 22, RO, 64.5); band(M.membrane, RO, 64.5, RO, 67.2);
  for (let k = 0; k < N; k += 2) { const th = TH(k), [x, , z] = E(th, RO + 1.4, 0), tx = -KX * Math.sin(th), tz = Math.cos(th), a = Math.atan2(-tz, tx);
    B.box(0.9, 57.5, 2.6, M.membrane, x, 8.5, z, a); }
  // the roof: a cantilevered ring canopy, white above and below, lit along its inner edge, with ribs on top
  const RI = 194;
  band(M.membrane, RO, 66.8, RI, 72.4); band(M.membrane, RO + 1.2, 68.6, RI, 73.6); band(M.membrane, RI, 72.4, RI, 73.6); band(M.membrane, RO + 1.2, 66.8, RO + 1.2, 68.6);
  band(M.floodDS, RI + 2.4, 72.0, RI + 1.2, 72.15);
  for (let k = 0; k < N; k += 2) { const th = TH(k), rm = (RO + RI) / 2, [x, , z] = E(th, rm, 0), dx = KX * Math.cos(th), dz = Math.sin(th), a = Math.atan2(-dz, dx), L = (RO - RI) * Math.hypot(KX * Math.cos(th), Math.sin(th));
    boxR(B, L + 2, 1.6, 0.7, MAT.alu, x, 72.0, z, a, 0, -Math.atan2(5.6, L)); }
  { const ring = (r, y, rad, mat) => { const pts = []; for (let k = 0; k < N; k++) pts.push(new THREE.Vector3(...E(TH(k), r, y))); B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, rad, 8, true), mat); };
    ring(RI, 73.9, 0.8, MAT.alu); ring(RO + 1.2, 69.0, 1.1, MAT.alu); }
  // two big screens hung from the roof at the ends
  for (const th of [0, PI]) { const [x, , z] = E(th, 199, 0), ry = Math.atan2(-x, -z);
    B.box(38, 15, 2.2, MAT.darkAlu, x, 50, z, ry); const [ox, oz] = rot(0, 1.12, ry); pic(B, M, 'escr', 36, 13.5, x + ox, 57.5, z + oz, ry, M.glowAtlas);
    for (const d of [-15, 15]) { const [px, pz] = rot(d, 0, ry); B.box(0.3, 7.5, 0.3, K.steel, x + px, 65, z + pz); } }

  // floodlight masts round the bowl, heads tilted to the middle, red beacons on top
  const o = new THREE.Object3D();
  for (let k = 0; k < 6; k++) {
    const th = k / 6 * PI * 2 + 0.3, [x, , z] = E(th, 262, 0), H = 124;
    B.box(6, 2, 6, K.concrete, x, -0.5, z); B.cyl(2.4, 1.2, H, MAT.alu, x, 1.5, z, 12);
    for (let i = 1; i < 6; i++) B.cyl(2.5 - i * 0.22, 2.5 - i * 0.22, 0.6, MAT.darkAlu, x, i * 20, z, 12);
    o.position.set(x, H + 6, z); o.lookAt(0, 0, 0); o.updateMatrix();
    const put = (g, mat, gx, gy, gz) => { g.translate(gx, gy, gz); B.addM(g, mat, o.matrix); };
    put(new THREE.BoxGeometry(22, 13, 1.0), MAT.darkAlu, 0, 0, -0.6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const lx = -8.75 + i * 3.5, ly = -4.5 + j * 3; put(new THREE.BoxGeometry(3.1, 2.6, 1.2), K.steel, lx, ly, 0.3); put(new THREE.CircleGeometry(1.15, 16), M.flood, lx, ly, 0.92); }
    put(new THREE.BoxGeometry(22, 0.3, 2.6), K.steel, 0, -7.0, -0.6);
    B.add(new THREE.SphereGeometry(0.9, 10, 8), M.beacon, x, H + 14, z); B.cyl(0.25, 0.25, 7, MAT.alu, x, H + 6.5, z, 8);
    ctx.colliders.push({ x: bx + x, z: bz + z, r: 3.2, top: A_BY + H + 14 }); B.solid(x, z, 6, 6, 0, H);
  }

  // the entrance concourse on the side facing the Ground: a plaza, a run of gates under canopies, the name above
  const kc = Math.round(th0 / (PI * 2) * N), span = 16;
  for (let k = kc - span; k < kc + span; k++) { const kk = ((k % N) + N) % N; band(K.concrete, RO, 0.18, RO + 46, 0.18, kk, kk + 1); band(M.standC, RO + 46, 0, RO + 46, 0.18, kk, kk + 1); }
  const nrm = (th) => { const nx = Math.cos(th) / KX, nz = Math.sin(th), l = Math.hypot(nx, nz); return [nx / l, nz / l]; };
  for (let i = -5; i <= 5; i++) {
    const th = th0 + i * 0.05, [x, , z] = E(th, RO, 0), [nx, nz] = nrm(th), ry = Math.atan2(nx, nz);
    const P = (ox, oz) => { const [a, b] = rot(ox, oz, ry); return [x + a, z + b]; };
    let px, pz;
    if (i === 0) { // the open gate: a dark frame round the doorway, a lit soffit, turnstiles only at the sides
      for (const d of [-1, 1]) { [px, pz] = P(d * 3.75, 0.25); B.box(1.0, 6.8, 0.6, K.dark, px, 0.18, pz, ry); [px, pz] = P(d * 3.35, -0.6); B.box(0.25, 6.2, 2.0, K.dark, px, 0, pz, ry); }
      [px, pz] = P(0, 0.25); B.box(8.5, 0.6, 0.6, K.dark, px, 6.38, pz, ry); [px, pz] = P(0, -0.6); B.box(6.5, 0.2, 2.0, K.dark, px, 6.2, pz, ry); B.box(5.5, 0.05, 0.3, M.flood, px, 6.16, pz, ry);
      for (const t of [-3, 3]) { [px, pz] = P(t, 2.4); B.box(0.35, 1.05, 0.9, K.steel, px, 0.18, pz, ry); }
    } else {
      [px, pz] = P(0, 0.25); B.box(8.5, 6.8, 0.6, K.dark, px, 0.18, pz, ry);
      [px, pz] = P(0, 0.6); B.box(8.0, 6.0, 0.08, M.skin, px, 0.18, pz, ry);
      for (let t = -3; t <= 3; t += 1.5) { [px, pz] = P(t, 2.4); B.box(0.35, 1.05, 0.9, K.steel, px, 0.18, pz, ry); }
    }
    [px, pz] = P(0, 4.0); B.box(11.5, 0.5, 7.6, M.membrane, px, 7.2, pz, ry); [px, pz] = P(0, 7.6); B.box(10.5, 0.06, 0.4, M.flood, px, 7.17, pz, ry);
    if (Math.abs(i) % 2 === 1) { [px, pz] = P(0, 22); B.cyl(0.12, 0.09, 16, MAT.alu, px, 0.18, pz, 8); const fg = region(new THREE.PlaneGeometry(3.6, 2.2, 8, 1), 'flag'); const pp = fg.attributes.position; for (let q = 0; q < pp.count; q++) { const u = (pp.getX(q) + 1.8) / 3.6; pp.setZ(q, Math.sin(u * 5) * 0.25 * u); } fg.computeVertexNormals(); const [fx, fz] = rot(1.85, 0, ry); B.add(fg, M.atlas, px + fx, 14.8, pz + fz, ry); }
    if (i % 2 === 0) { [px, pz] = P(0, 32); B.cyl(0.12, 0.1, 9, K.steel, px, 0.18, pz, 8); B.box(1.6, 0.25, 0.6, K.steel, px, 9.1, pz, ry); B.box(1.4, 0.06, 0.4, M.flood, px, 9.05, pz, ry); }
  }
  { const [x, , z] = E(th0, RO + 2.6, 0), [nx, nz] = nrm(th0), ry = Math.atan2(nx, nz); B.box(104, 14, 2.4, MAT.darkAlu, x, 42, z, ry); const [ox, oz] = rot(0, 1.25, ry); pic(B, M, 'signG', 100, 12.5, x + ox, 49, z + oz, ry, M.glowAtlas); }
  // a second name board on the far side, where the old sign was
  { const [x, , z] = E(-PI / 2, RO + 2.6, 0), ry = PI; B.box(96, 12, 2.4, MAT.darkAlu, x, 46, z, ry); const [ox, oz] = rot(0, 1.25, ry); pic(B, M, 'signG', 92, 11.5, x + ox, 52, z + oz, ry, M.glowAtlas); }

  Q.flush(B);
  // walls for the astronaut all round the outer skin; circles for the rover and the lander
  // (all but the open gate)
  for (let k = 0; k < 64; k++) { const a = E(gB + (gA + PI * 2 - gB) * k / 64, RO + 1, 0), b = E(gB + (gA + PI * 2 - gB) * (k + 1) / 64, RO + 1, 0), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    B.solid(mx, mz, L + 0.5, 3.0, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), 70); }
  // a concrete masonry flight whose walking surface may be walked under (stacked flights in a core): the kit makes a masonry
  // stair's floors solid all the way down, so here they are given a finite depth once made
  const conc = { style: 'masonry', mat: M.standC, trim: K.concrete, rail: K.steel };
  const stackable = (b, o, t = 0.6) => { const n0 = ctx.floors.length, r = b.staircase({ ...conc, ...o }); for (let i = n0; i < ctx.floors.length; i++) ctx.floors[i].t = Math.min(ctx.floors[i].t, t); return r; };
  // a steel handrail on a wall, following a flight (in a building's frame: from (x0, z0) at y0 to (x1, z1) at y1, 0.9 m up)
  const wallRail = (b, x0, z0, y0, x1, z1, y1) => { const len = Math.hypot(x1 - x0, z1 - z0, y1 - y0), h = Math.hypot(x1 - x0, z1 - z0);
    b.add(new THREE.CylinderGeometry(0.025, 0.025, len, 8), K.steel, (x0 + x1) / 2, (y0 + y1) / 2 + 0.9, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), Math.atan2(h, y1 - y0));
    for (const t of [0.08, 0.5, 0.92]) b.box(0.02, 0.1, 0.02, K.steel, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 0.8, z0 + (z1 - z0) * t); };
  // the vomitory stair: from the concourse under the lower tier, a straight concrete flight in a walled passage with a soffit
  // following the stair, up into the lower vomitory VL. Local +z points to the field; the flight ends where the vomitory begins.
  { const th = (TH(VL) + TH(VL + 1)) / 2, [ux, uz] = LU(th), rows = tiers[0].rows, top = rows[4].y, b0 = E(th, rows[13].r1, 0);
    const S = kit.building(bx + b0[0] + ux * 5, bz + b0[2] + uz * 5, Math.atan2(-ux, -uz), A_BY);
    const w = 4.0, n = Math.round(top / 0.18), L = n * 0.29, z0 = 5 - L, zp = z0 - 1.2, hd = 3.0; // zp: the portal, a level apron before the first step
    S.staircase({ ...conc, plan: 'straight', x: 0, z: z0, ry: 0, y0: 0, y1: top, w, sides: ['wall', 'wall'] });
    S.box(w, 0.03, z0 - zp, K.concrete, 0, 0, (zp + z0) / 2);
    const yT = top + hd + 0.4; // the passage walls, up to the stand
    for (const s of [-1, 1]) { S.box(0.3, yT, 5 - zp, M.standC, s * (w / 2 + 0.15), 0, (zp + 5) / 2); S.solid(s * (w / 2 + 0.15), (zp + 5) / 2, 0.3, 5 - zp, 0, yT);
      wallRail(S, s * (w / 2 - 0.03), z0, 0.18, s * (w / 2 - 0.03), 5, top); }
    // the soffit: level over the apron, then sloping with the stair, 3 m clear above the nosings; the portal's head wall
    S.box(w, 0.3, z0 - zp + 0.2, M.standC, 0, hd, (zp + z0) / 2);
    { const a = Math.atan2(top, L), len = Math.hypot(top, L); boxR(S, w, 0.3, len, M.standC, 0, hd + 0.15 + top / 2, z0 + L / 2, 0, -a);
      boxR(S, 0.4, 0.05, len - 0.4, M.flood, 0, hd - 0.03 + top / 2, z0 + L / 2, 0, -a); } // a light strip down the middle
    S.box(w + 0.6, yT - hd - 0.3, 0.4, M.standC, 0, hd + 0.3, zp + 0.2); S.box(w + 0.6, 0.35, 0.5, K.dark, 0, hd - 0.05, zp + 0.05);
    S.box(w - 0.4, 0.05, 0.12, M.flood, 0, hd - 0.08, zp + 0.35);
    count(S.done()); }
  // the stair core behind the upper tier: a concrete dog-leg stair round a spine wall, seven storeys of two flights (16 risers
  // each) with a half landing at the far end and a floor landing at the near end of each storey, lit by a window at each
  // landing; at the top a door on the field side onto a bridge into the upper vomitory VU. Local +z points to the field;
  // the core reaches along the ring away from the entrance (its door at the near end, facing the entrance).
  { const U = tiers[2].rows, th = (TH(VU) + TH(VU + 1)) / 2, [ux, uz] = LU(th), back = E(th, U[9].r1, 0), ry = Math.atan2(-ux, -uz);
    const C = kit.building(bx + back[0] + ux * 8, bz + back[2] + uz * 8, ry, A_BY);
    const xs = (Math.cos(ry) * -KX * Math.sin(th) - Math.sin(ry) * Math.cos(th)) > 0 ? -1 : 1, X = (x) => xs * x;
    const yTop = U[2].y, NS = 7, h = yTop / NS, NR = Math.round(h / 0.18 / 2) * 2, w = 1.6, sp = 0.3, g = 0.29, L = NR / 2 * g;
    const zA = -(sp / 2 + w / 2), zB = sp / 2 + w / 2, lw = 1.8, x1 = lw / 2, x2 = x1 + L, x3 = x2 + lw, zi = sp / 2 + w, H = yTop + 3.6, ZW = zi + 0.15;
    for (let i = 0; i < NS; i++) {
      const Y = i * h, Ym = Y + h / 2;
      // flight 1 on the far lane, out along the ring; the half landing; flight 2 back on the field-side lane
      // (the ground storey's flights stand solid on the ground; the ones above on their slabs, with headroom under them)
      stackable(C, { plan: 'straight', x: X(x1), z: zA, ry: xs * PI / 2, y0: Y, y1: Ym, w, sides: ['wall', 'wall'], base: i ? Y - 0.25 : 0 }, i ? 0.6 : 1e4);
      C.box(lw, 0.3, 2 * zi, M.standC, X((x2 + x3) / 2), Ym - 0.3, 0); C.floor(X((x2 + x3) / 2), 0, lw, 2 * zi, 0, Ym, 0.3);
      stackable(C, { plan: 'straight', x: X(x2), z: zB, ry: -xs * PI / 2, y0: Ym, y1: Y + h, w, sides: ['wall', 'wall'], base: i ? Ym - 0.25 : 0 }, i ? 0.6 : 1e4);
      wallRail(C, X(x1), -zi + 0.04, Y + 0.18, X(x2), -zi + 0.04, Ym); wallRail(C, X(x2), zi - 0.04, Ym + 0.18, X(x1), zi - 0.04, Y + h);
      for (const zz of [-sp / 2 - 0.04, sp / 2 + 0.04]) wallRail(C, X(x1), zz, zz < 0 ? Y + 0.18 : Y + h, X(x2), zz, zz < 0 ? Ym : Ym + 0.18);
      // a bulkhead light on the wall at each landing: over the window at the floor landing, facing the window at the half landing
      C.box(0.9, 0.1, 0.08, M.flood, X(0), Y + h + 2.75, -zi + 0.04); C.box(0.08, 0.1, 0.9, M.flood, X(x2 + 0.6), Ym + 2.4, zi - 0.04);
    }
    // the floor landings at each storey (the ground one is the floor), the top one deeper: the bridge leaves from it
    C.box(x3 + lw / 2 + 0.3, 0.03, 2 * zi, K.concrete, X((x3 - lw / 2 - 0.3) / 2 + 0.0), 0, 0);
    for (let i = 1; i <= NS; i++) { C.box(lw, 0.3, 2 * zi, M.standC, X(0), i * h - 0.3, 0); C.floor(X(0), 0, lw, 2 * zi, 0, i * h, 0.3); }
    // the spine wall between the flights, full height
    C.box(L, H, sp, M.standC, X((x1 + x2) / 2), 0, 0); C.solid(X((x1 + x2) / 2), 0, L, sp, 0, H);
    // the walls: on the field side the top door onto the bridge; on the far side a window at each floor landing; the near
    // end has the way in from the concourse; the far end a window at each half landing
    const win = (u, y) => ({ u, w: 1.0, h: 1.5, y0: y + 1.0, type: 'flat' }), xa = -lw / 2 - 0.3, xb = x3 + 0.3, u0 = (x) => x - xa;
    C.wall(X(xa), ZW, X(xb), ZW, H, 0.3, M.standC, 0, [{ u: u0(0), w: 1.6, h: 2.5, y0: yTop, type: 'flat', door: true }]);
    C.wall(X(xa), -ZW, X(xb), -ZW, H, 0.3, M.standC, 0, Array.from({ length: NS }, (_, i) => win(u0(0), (i + 1) * h)));
    C.wall(X(xa + 0.15), -ZW, X(xa + 0.15), ZW, H, 0.3, M.standC, 0, [{ u: ZW, w: 2.0, h: 2.7, y0: 0, type: 'flat' }]);
    C.wall(X(xb - 0.15), -ZW, X(xb - 0.15), ZW, H, 0.3, M.standC, 0, Array.from({ length: NS }, (_, i) => win(ZW, i * h + h / 2)));
    C.box(xb - xa + 0.3, 0.3, 2 * ZW + 0.3, M.standC, X((xa + xb) / 2), H, 0);
    C.box(0.9, 0.3, 2.8, K.dark, X(xa - 0.4), 2.75, 0); C.box(0.12, 0.05, 2.2, M.flood, X(xa - 0.5), 2.72, 0); C.box(0.08, 0.1, 0.9, M.flood, X(-0.86), 2.75, 0); // the way in: a canopy, its light, a light inside
    C.rail({ style: 'steel', rail: K.steel, trim: K.steel }, X(x1 + 0.04), -zi, X(x1 + 0.04), -sp / 2, yTop); // the top landing: a balustrade across the head of the last first flight
    for (const y of [h * 1.5, h * 4.5]) C.light(X(x3 - 0.6), y, 0, 0xfff0dc, 18, 3, 26, 0);
    C.zone(X((xa + xb) / 2), 0, xb - xa - 0.3, 2 * zi, H - 0.2, 0, 'The Stair Core');
    // the bridge under the upper tier, from the top landing into the vomitory, with concrete upstands and a steel handrail
    { const z0 = ZW + 0.15, z1 = 8.7, bw = 2.4; C.slab(bw, z1 - z0, 0.4, M.standC, 0, yTop, (z0 + z1) / 2);
      for (const s of [-1, 1]) { C.rail({ style: 'masonry', mat: M.standC, trim: K.concrete }, s * (bw / 2 + 0.14), z0, s * (bw / 2 + 0.14), z1 - 0.3, yTop);
        C.add(new THREE.CylinderGeometry(0.025, 0.025, z1 - z0 - 0.3, 8), K.steel, s * (bw / 2 - 0.02), yTop + 0.9, (z0 + z1 - 0.3) / 2, 0, PI / 2); }
      C.box(bw, 0.05, 0.3, M.flood, 0, yTop - 0.42, (z0 + z1) / 2); }
    count(C.done()); }
  for (const cx of [-60, 0, 60]) ctx.colliders.push({ x: bx + cx, z: bz, r: 238, top: A_BY + 74, walk: false });
  const sp2 = new THREE.SpotLight(0xfff0dc, 40000, 600, 0.9, 0.7, 2); sp2.position.set(0, 200, 0); sp2.target.position.set(0, 0, 0); B.group.add(sp2, sp2.target); ctx.lamps.push({ light: sp2, day: 10000, night: 40000 });
  const g = B.done(); noShadow(g, [M.seat, M.flood, M.floodDS, M.beacon, M.glaze]); count(g);
}
