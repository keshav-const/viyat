// The buildings of The Arena: the Ground (a cricket ground with its floodlights, scoreboards and benches), the
// Pavilion (red brick and white stone, with a walk-in Long Room) and the Grand Arena (a modern stadium bowl).
// Everything is procedural: textures are drawn on canvases here, geometry is merged per material by the kit.
import { crowd } from './crowd.js';
import * as THREE from 'three';
import { subscribe, picture, cover } from '../content.js';
import { records } from '../games/records.js';
import { GROUND, GRAND, COURTS, A_GY, A_BY, A_CY } from '../fields.js';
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
  signC: [0, 1664, 1024, 128], tad: [0, 1792, 1024, 128], ts1: [1024, 1600, 340, 220], ts2: [1364, 1600, 340, 220], ts3: [1704, 1600, 340, 220],
};
const SERIF = 'Georgia, "Times New Roman", serif';
function atlasTex() {
  const t = tex(AT, AT, (x) => {
    x.fillStyle = '#222'; x.fillRect(0, 0, AT, AT); x.textAlign = 'center'; x.textBaseline = 'middle';
    // honours board: varnished mahogany, gilt border and lettering
    { const [X, Y, W, H] = REG.hon; const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, '#55291a'); g.addColorStop(1, '#2e160c'); x.fillStyle = g; x.fillRect(X, Y, W, H);
      for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(20,8,2,${rnd() * 0.25})`; x.beginPath(); const yy = Y + rnd() * H; x.moveTo(X, yy); x.bezierCurveTo(X + W / 3, yy + (rnd() - 0.5) * 10, X + W * 2 / 3, yy + (rnd() - 0.5) * 10, X + W, yy); x.stroke(); }
      x.strokeStyle = '#c9a24e'; x.lineWidth = 9; x.strokeRect(X + 16, Y + 16, W - 32, H - 32); x.lineWidth = 2.5; x.strokeRect(X + 34, Y + 34, W - 68, H - 68);
      x.fillStyle = '#e2c066'; x.font = `bold 58px ${SERIF}`; x.fillText('HONOURS', X + W / 2, Y + 104);
      x.fillRect(X + 120, Y + 148, W - 240, 3); } // the names are lettered in live (atlasTex, below)
    // paintings: dark varnished canvases (the pictures are hung live, below)
    for (const key of ['pic1', 'pic2']) { const [X, Y, W, H] = REG[key];
      const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, '#77735a'); g.addColorStop(0.55, '#4f5838'); g.addColorStop(1, '#2d2a1c'); x.fillStyle = g; x.fillRect(X, Y, W, H);
      x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
      for (let i = 0; i < 26; i++) { const cx = X + rnd() * W, cy = Y + rnd() * H, r = 20 + rnd() * 90; const gg = x.createRadialGradient(cx, cy, 0, cx, cy, r); gg.addColorStop(0, `rgba(${rnd() < 0.5 ? '190,170,120' : '40,50,30'},${0.35 * rnd()})`); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
      const v = x.createRadialGradient(X + W / 2, Y + H / 2, W * 0.2, X + W / 2, Y + H / 2, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = v; x.fillRect(X, Y, W, H); x.restore();
    } // the pictures are hung live (atlasTex, below)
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
    // the Courts: the clubhouse's sign, the windscreens' boards, and a scoreboard for each court (sets, games, points)
    { const [X, Y, W, H] = REG.signC; x.fillStyle = '#1f4d34'; x.fillRect(X, Y, W, H); x.strokeStyle = '#d9c78f'; x.lineWidth = 5; x.strokeRect(X + 10, Y + 10, W - 20, H - 20);
      x.fillStyle = '#f1e9d2'; x.font = `bold 74px ${SERIF}`; x.fillText('T H E   C O U R T S', X + W / 2, Y + H / 2 + 4); }
    { const [X, Y, W, H] = REG.tad; x.fillStyle = '#1d3b2b'; x.fillRect(X, Y, W, H); x.fillStyle = '#e9e3cf'; x.font = `bold 64px ${SERIF}`; x.fillText('THE COURTS', X + W * 0.3, Y + H / 2 + 3);
      x.font = '600 44px "Helvetica Neue", Arial, sans-serif'; x.fillStyle = '#c9b77a'; x.fillText('ARENA  ·  III', X + W * 0.76, Y + H / 2 + 3); x.fillRect(X + W * 0.55, Y + 30, 3, H - 60); }
    [['ts1', 1, [2, 5, '30'], [1, 4, '15']], ['ts2', 2, [0, 2, '40'], [1, 3, 'AD']], ['ts3', 3, [1, 1, '0'], [0, 2, '15']]].forEach(([key, n, a, b]) => {
      const [X, Y, W, H] = REG[key]; x.fillStyle = '#183a28'; x.fillRect(X, Y, W, H); x.strokeStyle = '#e9e3cf'; x.lineWidth = 3; x.strokeRect(X + 6, Y + 6, W - 12, H - 12);
      x.fillStyle = '#e9e3cf'; x.font = `bold 34px ${SERIF}`; x.fillText(`COURT ${n}`, X + W / 2, Y + 32);
      x.font = '600 17px "Helvetica Neue", Arial, sans-serif'; x.fillStyle = '#c9b77a'; ['SETS', 'GAMES', 'POINTS'].forEach((t, i) => x.fillText(t, X + 130 + i * 72, Y + 66));
      [a, b].forEach((row, r) => { const yy = Y + 108 + r * 62; x.fillStyle = '#e9e3cf'; x.fillRect(X + 22, yy - 20, 64, 40); x.fillStyle = '#183a28'; x.font = `bold 24px ${SERIF}`; x.fillText(r ? 'B' : 'A', X + 54, yy + 2);
        row.forEach((v, i) => { x.fillStyle = '#0b0c0c'; x.fillRect(X + 104 + i * 72, yy - 24, 54, 48); x.fillStyle = '#f4f1e8'; x.font = `bold 30px "Helvetica Neue", Arial, sans-serif`; x.fillText(String(v), X + 131 + i * 72, yy + 2); }); });
    });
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
    led('escr', [['THE GRAND ARENA', 0.5, 0.2, 80, '#ffffff'], ['—   :   —', 0.5, 0.55, 150, '#ffcf4a'], ['VIYAT · BUILT BY K. LADDHA', 0.5, 0.86, 44, '#7fd0ff']]);
  }, { wrap: false });
  // live: the honours board letters cricket's greats and great matches, the two paintings are pictures of famous
  // grounds with a brass plate under each (content.js); the varnished backgrounds are kept and put back each time
  const x = t.image.getContext('2d'), keep = {};
  for (const k of ['hon', 'pic1', 'pic2']) keep[k] = x.getImageData(...REG[k]);
  // the honours boards are the Hall of Fame: the best innings played at the Ground in this browser, lettered in gilt,
  // and under them a few of the game's legends, read live
  let legends = null;
  const hall = () => {
    const [X, Y, W, H] = REG.hon; x.putImageData(keep.hon, X, Y);
    x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#55291a'; x.fillRect(X + 60, Y + 60, W - 120, 110); x.fillStyle = '#e2c066'; x.font = `bold 50px ${SERIF}`; x.fillText('HALL OF FAME', X + W / 2, Y + 104);
    const fit = (t, w) => { let n = t; while (x.measureText(n).width > w && n.length) n = n.slice(0, -1); return n; };
    const h = records.hall; let y = Y + 196;
    if (!h.length) { x.font = `italic 21px ${SERIF}`; x.fillStyle = 'rgba(226,192,102,0.8)'; x.fillText('Bat at the Ground (R at the crease)', X + W / 2, y); x.fillText('and the best innings are lettered here', X + W / 2, y + 30); y += 74; }
    h.forEach((e, i) => {
      x.fillStyle = '#e2c066'; x.textAlign = 'left'; x.font = `bold 26px ${SERIF}`; x.fillText(`${i + 1}. ${fit(e.name, 210)}`, X + 62, y);
      x.textAlign = 'right'; x.fillText(`${e.runs}`, X + W - 130, y); x.font = `italic 18px ${SERIF}`; x.fillText(`(${e.balls})`, X + W - 66, y);
      x.textAlign = 'center'; x.font = `13px ${SERIF}`; x.fillStyle = 'rgba(226,192,102,0.7)'; x.fillText(`${e.sixes ? `${e.sixes} × six · ` : ''}${new Date(e.date).toUTCString().slice(5, 16)}`, X + W / 2, y + 22);
      y += 54; });
    x.fillStyle = '#e2c066'; x.fillRect(X + 140, y - 10, W - 280, 2); x.font = `bold 18px ${SERIF}`; x.fillText('LEGENDS OF THE GAME', X + W / 2, y + 16); y += 50;
    x.font = `italic 23px ${SERIF}`;
    if (legends && legends.items.length) for (let k = 0; y < Y + H - 80; k++) { x.fillText(fit(legends.items[(legends.i + k) % legends.items.length].title, W - 100), X + W / 2, y); y += 38; }
    x.font = `13px ${SERIF}`; x.fillStyle = 'rgba(226,192,102,0.75)'; x.fillText('LETTERED BY K. LADDHA', X + W / 2, Y + H - 52); x.restore();
    t.needsUpdate = true;
  };
  subscribe('cricket', (f) => { legends = f; hall(); });
  // the scoreboards: the old board's number plates, the electronic board and the Grand Arena screen show the innings
  // being played, the last one when nobody is batting, and the target to beat (your best, plus one)
  for (const k of ['score', 'ebrd', 'escr']) keep[k] = x.getImageData(...REG[k]);
  const boards = () => {
    const L = records.live, last = records.last, best = records.best(), I = L || last;
    const ov = (b) => `${Math.floor(b / 6)}.${b % 6}`;
    { const [X, Y] = REG.score; x.putImageData(keep.score, X, Y); x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
      const plate = (px, py, w, h, v) => { if (v === undefined || v === null || v === '') return; x.fillStyle = '#26292a'; x.fillRect(X + px + 3, Y + py + 3, w - 6, h - 6); x.fillStyle = '#f1eee4'; let sz = h * 0.66 | 0; x.font = `bold ${sz}px ${SERIF}`; while (x.measureText(String(v)).width > w - 14 && sz > 12) x.font = `bold ${--sz}px ${SERIF}`; x.fillText(String(v), X + px + w / 2, Y + py + h / 2 + 2); };
      if (I) { plate(60, 72, 260, 120, I.runs); plate(430, 72, 164, 120, I.wkts); plate(704, 72, 260, 120, ov(I.balls)); plate(60, 264, 200, 90, (I.batter || 'YOU').slice(0, 8)); plate(764, 264, 200, 90, I.runs - (I.lastWkt || 0));
        plate(420, 264, 184, 90, I.lastWkt ?? '—'); plate(340, 414, 150, 70, 'V-1'); plate(534, 414, 150, 70, ov(I.balls)); plate(80, 414, 160, 70, I.extras || 0); }
      plate(784, 414, 160, 70, best ? best.runs + 1 : '—'); x.restore(); }
    const led = (key, lines) => { const [X, Y, W, H] = REG[key]; x.putImageData(keep[key], X, Y); x.fillStyle = '#050607'; x.fillRect(X, Y, W, H); x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const [tt, px, py, sz0, col] of lines) { let sz = sz0; x.fillStyle = col; x.font = `bold ${sz}px "Courier New", monospace`; while (x.measureText(tt).width > W * 0.94 && sz > 20) x.font = `bold ${sz -= 4}px "Courier New", monospace`; x.fillText(tt, X + px * W, Y + py * H); }
      x.fillStyle = 'rgba(0,0,0,0.55)'; for (let i = 0; i < W; i += 6) x.fillRect(X + i, Y, 2, H); for (let j = 0; j < H; j += 6) x.fillRect(X, Y + j, W, 2); x.restore(); };
    if (I) led('ebrd', [[L ? 'THE GROUND · LIVE' : 'THE GROUND · LAST INNINGS', 0.5, 0.14, 42, '#ffffff'], [`${I.runs} / ${I.wkts}`, 0.5, 0.45, 120, '#ffb43a'], [`OVERS  ${ov(I.balls)}`, 0.27, 0.8, 46, '#ffffff'], [`RUN RATE  ${I.balls ? (I.runs / I.balls * 6).toFixed(1) : '0.0'}`, 0.72, 0.8, 46, '#ffffff']]);
    const P = records.pens, PB = records.pensBest;
    if (P) led('escr', [['PENALTIES · LIVE', 0.5, 0.2, 76, '#ffffff'], [`${P.goals}  FROM  ${P.taken}`, 0.5, 0.55, 140, '#ffcf4a'], [P.last ? P.last : P.of === 'sudden death' ? 'SUDDEN DEATH' : `${P.of} PENALTIES`, 0.5, 0.86, 52, '#7fd0ff']]);
    else if (PB && !L) led('escr', [['BEST SHOOTOUT', 0.5, 0.2, 76, '#ffffff'], [`${PB.goals} GOALS  ·  ${PB.name}`, 0.5, 0.55, 110, '#ffcf4a'], [best ? `HIGH SCORE AT THE GROUND  ${best.runs} · ${best.name}` : 'VIYAT · BUILT BY K. LADDHA', 0.5, 0.86, 40, '#7fd0ff']]);
    else led('escr', L ? [['THE GROUND · LIVE', 0.5, 0.2, 76, '#ffffff'], [`${L.runs}/${L.wkts}  ·  ${ov(L.balls)} OV`, 0.5, 0.55, 130, '#ffcf4a'], [L.last ? `LAST BALL  ${L.last}` : `TARGET  ${best ? best.runs + 1 : '—'}`, 0.5, 0.86, 48, '#7fd0ff']]
      : best ? [['HIGH SCORE AT THE GROUND', 0.5, 0.2, 66, '#ffffff'], [`${best.runs}  ·  ${best.name}`, 0.5, 0.55, 120, '#ffcf4a'], ['VIYAT · BUILT BY K. LADDHA', 0.5, 0.86, 44, '#7fd0ff']]
      : [['THE GRAND ARENA', 0.5, 0.2, 80, '#ffffff'], ['—   :   —', 0.5, 0.55, 150, '#ffcf4a'], ['VIYAT · BUILT BY K. LADDHA', 0.5, 0.86, 44, '#7fd0ff']]);
    t.needsUpdate = true;
  };
  boards(); records.onChange(() => { boards(); hall(); });
  const hang = (key, it, im) => {
    const [X, Y, W, H] = REG[key]; x.putImageData(keep[key], X, Y);
    if (im) {
      cover(x, im, X, Y, W, H);
      const v = x.createRadialGradient(X + W / 2, Y + H / 2, W * 0.25, X + W / 2, Y + H / 2, W * 0.8); v.addColorStop(0, 'rgba(60,40,10,0.08)'); v.addColorStop(1, 'rgba(20,10,0,0.55)'); x.fillStyle = v; x.fillRect(X, Y, W, H); // varnish
    }
    if (it) { // the brass plate
      x.save();
      const pw = Math.min(W - 40, 300), ph = 40, px = X + (W - pw) / 2, py = Y + H - ph - 14;
      x.fillStyle = '#b8913e'; x.fillRect(px, py, pw, ph); x.strokeStyle = '#6e5320'; x.lineWidth = 2; x.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
      x.fillStyle = '#2b1d08'; x.font = `italic ${key === 'pic1' ? 20 : 17}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      let n = it.title; while (x.measureText(n).width > pw - 20) n = n.slice(0, -1); x.fillText(n, px + pw / 2, py + ph / 2 + 1);
      x.restore();
    }
    t.needsUpdate = true;
  };
  subscribe('grounds', (f) => ['pic1', 'pic2'].forEach((key, k) => {
    const it = f.items.length ? f.items[(f.i + k) % f.items.length] : null; hang(key, it, null);
    if (it && it.img) picture(it.img, (im) => { if (f.items[(f.i + k) % f.items.length] === it) hang(key, it, im); });
  }));
  return t;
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
// a square bar between two points a and b ([x, y, z]), w across
const _za = new THREE.Vector3(0, 0, 1);
function strut(B, mat, a, b, w) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
  const m = new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(_za, D.normalize()), new THREE.Vector3(1, 1, 1));
  B.addM(new THREE.BoxGeometry(w, w, L), mat, m);
}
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
function seatRow(B, M, x0, x1, y, z, fans) {
  if (fans) { const n = Math.floor((x1 - x0 - 0.3) / 0.55); for (let k = 0; k < n; k++) fans.push([x0 + 0.15 + (k + 0.5) * (x1 - x0 - 0.3) / n, y, z + 0.06, 0]); } // spectators' places along it
  const len = x1 - x0, cx = (x0 + x1) / 2;
  for (const oz of [-0.12, 0, 0.12]) B.box(len, 0.035, 0.1, M.green, cx, y + 0.42, z + oz);
  for (const oy of [0.62, 0.78]) B.box(len, 0.09, 0.03, M.green, cx, y + oy, z - 0.25 - (oy - 0.6) * 0.15);
  // iron frames at the two ends, and between them no closer than 3 m (a short bench has none in its middle); the back
  // posts stop at the top of the back rail, so no post stands up out of the bench
  const n = len > 4.2 ? Math.ceil((len - 0.2) / 3) : 1; for (let i = 0; i <= n; i++) { const x = x0 + 0.1 + (len - 0.2) * i / n; B.box(0.05, 0.42, 0.44, M.iron, x, y, z); B.box(0.05, 0.84, 0.05, M.iron, x, y, z - 0.26); }
  if (B.seatRow) B.seatRow(x0 + 0.3, z + 0.02, x1 - 0.3, z + 0.02, y + 0.455, 0, 0.9, 'bench'); // places to sit, facing +z
}
// a stadium seat, cheap: a pan (top and front lip) and a sloping back, six triangles; origin on the tread under the pan's
// middle, facing +z (drawn double sided, so the back shows from the row behind)
function seatGeometry() {
  const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  q([-0.22, 0.43, -0.2], [-0.22, 0.45, 0.2], [0.22, 0.45, 0.2], [0.22, 0.43, -0.2]); // the pan
  q([-0.22, 0.45, 0.2], [-0.22, 0.32, 0.21], [0.22, 0.32, 0.21], [0.22, 0.45, 0.2]); // its front lip
  q([-0.21, 0.46, -0.22], [0.21, 0.46, -0.22], [0.19, 0.86, -0.29], [-0.19, 0.86, -0.29]); // the back
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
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
  await tick();
  courts(ctx, kit, M, K, count);
  let n = 0, calls = 0; for (const g of groups) g.traverse((o) => { if (o.isMesh) { calls++; const gg = o.geometry; n += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
  console.log('[arena] triangles added', Math.round(n), 'meshes', calls);
  const [gx, gz] = GROUND, [bx, bz] = GRAND;
  return [{ name: 'The Ground', x: gx, z: gz, r: 90, text: 'Cricket: matches, teams and players, under lights that never go off. The great grounds of the game:' },
    { name: 'The Pavilion', x: gx, z: gz - 104, r: 25, text: 'The records room: scores, tournaments and statistics.' },
    { name: 'The Grand Arena', x: bx, z: bz, r: 320, text: 'The big occasions: tournaments and the sport you follow beyond cricket.' },
    { name: 'The Courts', x: COURTS[0] - 3, z: COURTS[1], r: 40, text: 'Tennis: three hard courts under floodlights, with a small covered stand along one side.' }];
}

// ---------- The Courts ----------
// three hard courts side by side (long axis north–south), chain-link round them with windscreens behind the
// baselines, nets that sag to the centre strap, an umpire's chair and players' benches at each net, floodlight
// poles along both ends, and a small covered stand along the west side
const CW = 19.2, CL = 38.4; // one court with its run-off (m)
function courtTex() {
  const k = 40, W = CW * k, H = CL * k; // px per metre
  return tex(W, H, (x) => {
    const cx = W / 2, cy = H / 2;
    x.fillStyle = '#3f7a55'; x.fillRect(0, 0, W, H); // the surround
    x.fillStyle = '#356f9a'; x.fillRect(cx - 5.485 * k, cy - 11.885 * k, 10.97 * k, 23.77 * k); // inside the lines
    speckle(x, W, H, 30000, 0.08); speckle(x, W, H, 12000, 0.06, true); blotch(x, W, H, 14, '20,30,30', 0.06, 60, 220);
    // wear: the paint scuffed pale where players stand most (behind the baselines' middle, about the service boxes),
    // and short dark rubber marks from shoes turning
    const worn = (px, py, rx, ry, a) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(205,222,228,${a})`); g.addColorStop(1, 'rgba(205,222,228,0)');
      x.save(); x.translate(cx + px * k, cy + py * k); x.scale(rx * k, ry * k); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, PI * 2); x.fill(); x.restore(); };
    for (const s of [-1, 1]) { worn(0, s * 12.6, 3.2, 1.6, 0.2); worn(0, s * 11.6, 1.6, 0.9, 0.16); worn(-1.8, s * 6.9, 1.4, 1.1, 0.08); worn(1.8, s * 6.9, 1.4, 1.1, 0.08); worn(0, s * 1.6, 3.5, 1.0, 0.06); }
    for (let i = 0; i < 160; i++) { const s = rnd() < 0.5 ? -1 : 1, px = (rnd() - 0.5) * 9, py = s * (11 + rnd() * 3.2) + (rnd() < 0.25 ? -s * 5 : 0);
      x.strokeStyle = `rgba(25,28,30,${0.05 + rnd() * 0.1})`; x.lineWidth = 2 + rnd() * 3; x.beginPath(); const a = rnd() * PI, l = (0.2 + rnd() * 0.5) * k;
      x.moveTo(cx + px * k, cy + py * k); x.quadraticCurveTo(cx + px * k + Math.cos(a) * l * 0.6, cy + py * k + Math.sin(a + 0.6) * l * 0.6, cx + px * k + Math.cos(a) * l, cy + py * k + Math.sin(a) * l); x.stroke(); }
    x.fillStyle = 'rgba(248,248,244,0.96)'; const l = 3, bl = 4;
    const v = (px, y0, y1, w = l) => x.fillRect(cx + px * k - w / 2, cy + y0 * k, w, (y1 - y0) * k), h = (py, x0, x1, w = l) => x.fillRect(cx + x0 * k, cy + py * k - w / 2, (x1 - x0) * k, w);
    for (const s of [-1, 1]) { v(s * 5.485, -11.885, 11.885); v(s * 4.115, -11.885, 11.885); h(s * 11.885, -5.485, 5.485, bl); h(s * 6.4, -4.115, 4.115); v(0, s > 0 ? 11.885 - 0.1 : -11.885, s > 0 ? 11.885 : -11.885 + 0.1); }
    v(0, -6.4, 6.4); // the centre service line
  }, { wrap: false });
}
// a mesh of thin lines on a clear ground: the net (square) and chain-link (diamonds)
function meshTex(diamond) {
  return tex(256, 256, (x, S) => {
    x.clearRect(0, 0, S, S);
    const n = 4, path = () => { x.beginPath(); for (let i = -n; i <= n * 2; i++) { const o = i * S / n;
      if (diamond) { x.moveTo(o, 0); x.lineTo(o + S, S); x.moveTo(o, S); x.lineTo(o + S, 0); } else { x.moveTo(o, 0); x.lineTo(o, S); x.moveTo(0, o); x.lineTo(S, o); } } };
    if (diamond) { x.lineCap = 'round'; path(); x.strokeStyle = '#596064'; x.lineWidth = 9; x.stroke(); path(); x.strokeStyle = '#b9c0c3'; x.lineWidth = 5; x.stroke(); path(); x.strokeStyle = '#e4e8e9'; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = '#7d8588'; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { x.beginPath(); x.arc(i * S / n, j * S / n, 6, 0, PI * 2); x.fill(); x.beginPath(); x.arc((i + 0.5) * S / n, (j + 0.5) * S / n, 6, 0, PI * 2); x.fill(); } } // where the wires twist round each other
    else { path(); x.strokeStyle = '#101010'; x.lineWidth = 18; x.stroke(); }
  });
}
// scale a geometry's uvs so a texture repeats every `tile` metres over a w x h panel
const tileUV = (g, w, h, tile) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); return g; };
function courts(ctx, kit, M, K, count) {
  const [cx, cz] = COURTS, Y = A_CY;
  if (!M.court) Object.assign(M, {
    court: new THREE.MeshStandardMaterial({ map: courtTex(), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2 }),
    net: new THREE.MeshStandardMaterial({ map: meshTex(false), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9 }),
    chain: new THREE.MeshStandardMaterial({ map: meshTex(true), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x1d3b2b, roughness: 0.95, side: THREE.DoubleSide }),
    ball: new THREE.MeshStandardMaterial({ color: 0xd8ec3a, roughness: 0.95 }),
    bottle: new THREE.MeshStandardMaterial({ color: 0x5d9bd6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.75 }),
  });
  const B = kit.building(cx, cz, 0, Y);
  const HX = CW * 1.5, HZ = CL / 2, FH = 3.6; // the enclosure's half sizes and the fence's height
  // the hard surface: a slab, and the three courts painted on it
  B.box(HX * 2 + 0.4, 0.4, HZ * 2 + 0.4, K.concrete, 0, -0.32, 0); B.floor(0, 0, HX * 2 + 0.4, HZ * 2 + 0.4, 0, 0.08, 0.5);
  for (const ox of [-CW, 0, CW]) {
    B.add(new THREE.PlaneGeometry(CW, CL), M.court, ox, 0.085, 0, 0, -PI / 2);
    // the net: posts 0.914 m outside the doubles lines, 1.07 m high, sagging to 0.914 m at the strap
    const P = [], U = [], I = [], N = 24, sag = (t) => 0.914 + 0.156 * t * t;
    for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, xx = t * 6.4; P.push(xx, 0.1, 0, xx, 0.08 + sag(t), 0); U.push((xx + 6.4) / 0.18, 0.1 / 0.18, (xx + 6.4) / 0.18, (0.08 + sag(t)) / 0.18);
      if (i < N) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    B.add(g, M.net, ox, 0, 0);
    const tape = []; for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1; tape.push(new THREE.Vector3(ox + t * 6.4, 0.08 + sag(t) - 0.02, 0)); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tape), 24, 0.03, 5), MAT.white); // the headband
    B.box(0.05, 0.9, 0.012, MAT.white, ox, 0.09, 0); // the centre strap
    for (const s of [-1, 1]) { B.cyl(0.045, 0.045, 1.07, M.green, ox + s * 6.4, 0.08, 0, 10); B.box(0.04, 0.04, 0.16, M.iron, ox + s * 6.4, 0.85, 0.08); }
    B.solid(ox, 0, 12.8, 0.1, 0, 1.15);
    // the umpire's chair (east of the net) and the players' benches (west of it)
    { const ux = ox + 7.3;
      for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) B.box(0.05, 1.9, 0.05, M.green, ux + dx, 0.08, dz);
      for (const y of [0.5, 1.0, 1.45]) B.box(0.05, 0.04, 0.62, M.green, ux + 0.32, 0.08 + y, 0); // the ladder's rungs
      B.box(0.75, 0.06, 0.75, M.green, ux, 1.98, 0); B.box(0.5, 0.06, 0.5, M.paint, ux, 2.4, 0); B.box(0.06, 0.6, 0.5, M.paint, ux + 0.24, 2.46, 0);
      for (const s of [-1, 1]) B.box(0.5, 0.05, 0.05, M.green, ux, 2.65, s * 0.25);
      B.solid(ux, 0, 0.8, 0.8, 0, 2.5); }
    for (const s of [-1, 1]) bench(B, M, ox - 7.6, 0.08, s * 2.4, PI / 2, 1.8);
    // by the benches: a wire basket of balls, a water cooler and a bin; under the chair, a towel rail
    { const bx = ox - 7.4, bz = 4.3;
      B.cyl(0.21, 0.21, 0.5, M.chain, bx, 0.36, bz, 12, true); B.cyl(0.215, 0.215, 0.03, MAT.alu, bx, 0.84, bz, 12); B.cyl(0.215, 0.215, 0.03, MAT.alu, bx, 0.36, bz, 12);
      for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) B.box(0.025, 0.3, 0.025, MAT.alu, bx + dx, 0.08, bz + dz);
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = i < 7 ? 0.14 : 0.06, y = i < 7 ? 0.8 : 0.85; B.add(new THREE.IcosahedronGeometry(0.034, 1), M.ball, bx + Math.cos(a) * r, y, bz + Math.sin(a) * r); }
      for (let i = 0; i < 3; i++) B.add(new THREE.IcosahedronGeometry(0.034, 1), M.ball, ox + (i - 1) * 2.3 + 0.7, 0.115, 11.2 + i * 0.6); // a few strays behind the baseline
      const wx = ox - 7.5, wz = -4.2;
      B.box(0.36, 0.95, 0.36, M.paint, wx, 0.08, wz); B.box(0.08, 0.05, 0.06, MAT.darkAlu, wx, 0.75, wz + 0.2);
      B.cyl(0.15, 0.15, 0.4, M.bottle, wx, 1.03, wz, 14); B.cyl(0.05, 0.15, 0.1, M.bottle, wx, 1.43, wz, 14);
      B.cyl(0.2, 0.18, 0.75, M.green, ox - 8.6, 0.08, 6.0, 12); B.cyl(0.22, 0.22, 0.05, MAT.darkAlu, ox - 8.6, 0.83, 6.0, 12);
      B.solid(bx, bz, 0.5, 0.5, 0, 0.9); B.solid(wx, wz, 0.4, 0.4, 0, 1.5);
      for (const y of [0.7, 1.1]) B.box(0.035, 0.035, 0.7, MAT.alu, ox + 7.62, y, 0); }
    // a scoreboard in the corner behind each court's south baseline, facing the court
    { const k = Math.round(ox / CW) + 1, sx = ox - 6.6, sz = HZ - 0.7;
      for (const dx of [-0.7, 0.7]) B.box(0.08, 2.1, 0.08, M.green, sx + dx, 0.08, sz);
      B.box(1.84, 1.24, 0.1, M.green, sx, 1.2, sz); B.box(1.9, 0.06, 0.18, M.green, sx, 2.44, sz);
      pic(B, M, 'ts' + (k + 1), 1.7, 1.1, sx, 1.82, sz - 0.056, PI); B.solid(sx, sz, 1.9, 0.2, 0, 2.5); }
    // the windscreens' boards, one behind each baseline
    pic(B, M, 'tad', 6.4, 0.8, ox, 1.75, -HZ + 0.07, 0); pic(B, M, 'tad', 6.4, 0.8, ox, 1.75, HZ - 0.07, PI);
  }
  // the fence: galvanised posts every 3 m and a top rail; chain-link all round, green windscreens behind the baselines,
  // a gate on the east side, and on the west (the stand's side) only a low wall, with a gap at the stand's aisle
  const side = (x0, z0, x1, z1, gaps, screen, low) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    const cuts = [[0, 0]].concat(gaps.map(([u, w]) => [u - w / 2, u + w / 2]), [[L, L]]);
    for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i][1], b = cuts[i + 1][0], l = b - a; if (l < 0.2) continue; const m = (a + b) / 2, px = x0 + dx * m, pz = z0 + dz * m;
      if (low) { B.box(l, 1.0, 0.12, M.green, px, 0.08, pz, ang); B.box(l + 0.04, 0.06, 0.2, M.paint, px, 1.08, pz, ang); B.solid(px, pz, l, 0.2, ang, 1.1); continue; }
      B.add(tileUV(new THREE.PlaneGeometry(l, FH - 0.1), l, FH - 0.1, 0.24), M.chain, px, 0.13 + (FH - 0.1) / 2, pz, ang);
      if (screen) B.add(new THREE.PlaneGeometry(l, 2.2), M.screen, px + Math.sin(ang) * 0.03, 0.15 + 1.1, pz + Math.cos(ang) * 0.03, ang);
      B.box(l, 0.05, 0.05, MAT.alu, px, FH, pz, ang); B.box(l, 0.04, 0.04, MAT.alu, px, 0.12, pz, ang);
      const n = Math.max(1, Math.round(l / 3)); for (let k = 0; k <= n; k++) { const u = a + l * k / n; B.cyl(0.04, 0.04, FH + 0.05, MAT.alu, x0 + dx * u, 0.08, z0 + dz * u, 8); }
      B.solid(px, pz, l, 0.15, ang, FH); }
    for (const [u, w] of gaps) if (!low) for (const s of [-1, 1]) { const uu = u + s * w / 2; B.cyl(0.05, 0.05, FH + 0.4, MAT.alu, x0 + dx * uu, 0.08, z0 + dz * uu, 8); }
  };
  side(-HX, -HZ, HX, -HZ, [], true); side(-HX, HZ, HX, HZ, [], true);
  side(HX, -HZ, HX, HZ, [[HZ, 2.6]], false); side(-HX, -HZ, -HX, HZ, [[HZ, 2.0]], false, true);
  // floodlight poles along both ends, each head of three lamps turned down onto the courts
  const o = new THREE.Object3D(), PH = 14;
  for (const ox of [-CW, 0, CW]) for (const s of [-1, 1]) {
    const px = ox, pz = s * (HZ + 1.2);
    B.box(0.9, 0.5, 0.9, K.concrete, px, -0.2, pz); B.cyl(0.24, 0.13, PH, MAT.alu, px, 0.3, pz, 12);
    for (let i = 1; i < 4; i++) B.cyl(0.26 - i * 0.03, 0.26 - i * 0.03, 0.12, MAT.darkAlu, px, 0.3 + i * 3.4, pz, 12); // the mast's joints
    B.box(0.06, 0.06, 0.5, MAT.darkAlu, px, 1.2, pz + s * 0.22); // a door for the cables at the foot
    B.cyl(0.36, 0.36, 0.12, MAT.darkAlu, px, PH + 0.25, pz, 12);
    o.position.set(px, PH + 0.6, pz); o.lookAt(ox, 0, s * 4); o.updateMatrix();
    const put = (g, mat, x, y, z) => { g.translate(x, y, z); B.addM(g, mat, o.matrix); };
    for (const y of [-0.62, 0.62]) put(new THREE.BoxGeometry(3.0, 0.1, 0.1), MAT.darkAlu, 0, y, -0.05);
    for (const x of [-1.45, 1.45]) put(new THREE.BoxGeometry(0.1, 1.34, 0.1), MAT.darkAlu, x, 0, -0.05);
    put(new THREE.BoxGeometry(3.0, 0.05, 0.7), K.steel, 0, -0.85, -0.3); // the service platform
    for (const x of [-1.45, 1.45]) put(new THREE.BoxGeometry(0.03, 0.5, 0.03), K.steel, x, -0.6, -0.62);
    put(new THREE.BoxGeometry(3.0, 0.03, 0.03), K.steel, 0, -0.35, -0.62);
    for (const x of [-0.95, 0, 0.95]) for (const y of [-0.3, 0.3]) { put(new THREE.BoxGeometry(0.8, 0.52, 0.42), MAT.darkAlu, x, y, -0.18); put(new THREE.CircleGeometry(0.22, 16), M.flood, x, y, 0.035);
      put(new THREE.BoxGeometry(0.84, 0.04, 0.16), MAT.darkAlu, x, y + 0.27, 0.06); } // each lamp with a glare visor
    ctx.colliders.push({ x: cx + px, z: cz + pz, r: 0.6, top: Y + PH + 1 }); B.solid(px, pz, 0.9, 0.9, 0, PH);
  }
  const sp = new THREE.SpotLight(0xfff2dc, 3200, 110, 0.95, 0.5, 2); sp.position.set(0, 34, 0); sp.target.position.set(0, 0, 0); B.group.add(sp, sp.target); ctx.lamps.push({ light: sp, day: 600, night: 3200 });
  const g = B.done(); noShadow(g, [M.court, M.net, M.chain, M.flood]); count(g);
  courtStand(ctx, kit, M, K, count, cx - HX - 2.2, cz);
  clubhouse(ctx, kit, M, K, count, cx, cz - HZ - 11.8);
}
// the clubhouse north of the courts, facing them: brick on a stone plinth under a tiled roof with a louvred turret,
// a white verandah of posts and brackets with a rail and benches, the club's name on its beam, tall sash windows
// lit warm at night, chimneys, and a flagpole at the east end
function clubhouse(ctx, kit, M, K, count, x, z) {
  const B = kit.building(x, z, 0, A_CY);
  const W = 20, D = 7, F = 0.6, WT = F + 4.0, VZ = D / 2 + 3.0; // width, depth, floor, wall top, the verandah's front
  // plinth and steps; the plinth's edges are walls, so the verandah is reached by the steps
  B.box(W + 0.8, 1.4, D + 3.9, M.stone, 0, -0.8, 1.45); B.floor(0, 1.45, W + 0.8, D + 3.9, 0, F);
  B.box(W + 1.0, 0.12, D + 4.1, M.stone, 0, F - 0.12, 1.45);
  B.stairs(3.2, 0.3, 0.15, 4, M.stone, 0, 0, VZ + 0.4 + 1.2, PI);
  for (const sx of [-1, 1]) { B.box(0.5, 0.9, 1.3, M.stone, sx * 1.85, 0, VZ + 0.4 + 0.6); B.solid(sx * 1.85, VZ + 1.0, 0.5, 1.3, 0, 0.9); // the steps' cheeks
    B.solid(sx * (W / 2 + 0.4), 1.45, 0.3, D + 3.9, 0, F); B.solid(sx * (W / 4 + 1.0), VZ + 0.4, W / 2 - 2.0, 0.3, 0, F); }
  B.solid(0, 1.45 - (D + 3.9) / 2, W + 0.8, 0.3, 0, F);
  // the walls: brick, a stone band at the floor and a cornice at the eaves; one solid block (not entered)
  B.box(W, WT - F, D, M.brick, 0, F, 0); B.box(W + 0.12, 0.22, D + 0.12, M.stone, 0, F, 0); B.box(W + 0.4, 0.3, D + 0.4, M.stone, 0, WT, 0);
  B.solid(0, 0, W, D, 0, WT + 3);
  // a sash window: warm glass, a white frame and glazing bars, a stone sill and lintel; (px, pz) on a face turned ry
  const win = (px, pz, ry, w = 1.4, h = 2.1, y0 = F + 0.9) => {
    const [ox, oz] = rot(0, 0.03, ry), X = px + ox, Z = pz + oz;
    B.box(w, h, 0.04, M.glaze, X, y0, Z, ry);
    for (const s of [-1, 1]) { const [a, b] = rot(s * (w / 2 - 0.04), 0.05, ry); B.box(0.08, h, 0.06, M.paint, px + a, y0, pz + b, ry); }
    for (const yy of [0, h / 2 - 0.03, h - 0.08]) { const [a, b] = rot(0, 0.05, ry); B.box(w, 0.08, 0.06, M.paint, px + a, y0 + yy, pz + b, ry); }
    { const [a, b] = rot(0, 0.06, ry); B.box(0.035, h, 0.04, M.paint, px + a, y0, pz + b, ry); B.box(w, 0.035, 0.04, M.paint, px + a, y0 + h * 0.25, pz + b, ry); B.box(w, 0.035, 0.04, M.paint, px + a, y0 + h * 0.75, pz + b, ry); }
    { const [a, b] = rot(0, 0.1, ry); B.box(w + 0.3, 0.1, 0.22, M.stone, px + a, y0 - 0.1, pz + b, ry); B.box(w + 0.36, 0.26, 0.12, M.stone, px + a, y0 + h, pz + b - 0 , ry); }
  };
  for (const wx of [-8.2, -5.4, -2.6, 2.6, 5.4, 8.2]) win(wx, D / 2, 0);
  for (const wx of [-7, -2.4, 2.4, 7]) win(wx, -D / 2, PI, 1.2, 1.6, F + 1.3);
  for (const sx of [-1, 1]) for (const wz of [-1.6, 1.6]) win(sx * W / 2, wz, sx * PI / 2, 1.2, 1.8);
  // the door: double leaves with panels, a fanlight and a stone surround
  { const dz = D / 2; B.box(1.9, 2.7, 0.06, M.green, 0, F, dz + 0.02); for (const s of [-1, 1]) { for (const yy of [0.35, 1.45]) B.box(0.6, 0.85, 0.04, M.green, s * 0.45, F + yy, dz + 0.06); B.box(0.05, 0.05, 0.08, M.brass, s * 0.1, F + 1.15, dz + 0.08); }
    B.box(0.03, 2.7, 0.07, M.iron, 0, F, dz + 0.05); B.box(1.9, 0.6, 0.04, M.glaze, 0, F + 2.75, dz + 0.03);
    for (const s of [-1, 1]) B.box(0.3, 3.5, 0.16, M.stone, s * 1.1, F, dz + 0.06); B.box(2.6, 0.35, 0.2, M.stone, 0, F + 3.45, dz + 0.08); }
  // the verandah: timber boards, eight posts with brackets, a beam with the sign, a lean-to roof back to the wall
  B.box(W + 0.4, 0.04, 3.0, K.wood, 0, F, D / 2 + 1.5);
  const VH = 3.1;
  for (let i = 0; i < 8; i++) { const px = -W / 2 + 0.3 + i * (W - 0.6) / 7;
    B.box(0.32, 0.2, 0.32, M.stone, px, F, VZ - 0.2); B.box(0.18, VH - 0.25, 0.18, M.paint, px, F + 0.2, VZ - 0.2); B.box(0.28, 0.14, 0.28, M.paint, px, F + VH - 0.1, VZ - 0.2);
    for (const s of [-1, 1]) if ((s < 0 && i > 0) || (s > 0 && i < 7)) strut(B, M.paint, [px, F + VH - 0.75, VZ - 0.2], [px + s * 0.6, F + VH, VZ - 0.2], 0.08);
    B.solid(px, VZ - 0.2, 0.3, 0.3, 0, F + VH); }
  B.box(W + 0.6, 0.55, 0.26, M.paint, 0, F + VH, VZ - 0.2); pic(B, M, 'signC', 4.4, 0.55, 0, F + VH + 0.275, VZ - 0.06);
  boxR(B, W + 0.9, 0.12, 3.6, K.tile, 0, F + VH + 0.78, D / 2 + 1.55, 0, 0.17);
  B.box(W + 0.9, 0.14, 0.16, MAT.darkAlu, 0, F + VH + 0.42, VZ + 0.12); // the gutter
  for (const sx of [-1, 1]) B.cyl(0.05, 0.05, F + VH + 0.4, MAT.darkAlu, sx * (W / 2 + 0.35), 0, VZ + 0.12, 8);
  for (const sx of [-1, 1]) { railing(B, M.paint, sx * 1.7, VZ - 0.2, sx * (W / 2 - 0.2), VZ - 0.2, F, 0.9, 0.16); B.solid(sx * (W / 4 + 0.75), VZ - 0.2, W / 2 - 1.9, 0.15, 0, F + 0.9); }
  for (const sx of [-1, 1]) bench(B, M, sx * 5.6, F, D / 2 + 0.75, 0, 2.2);
  for (const lx of [-6.7, 0, 6.7]) { B.cyl(0.012, 0.012, 0.35, M.iron, lx, F + VH - 0.4, D / 2 + 1.6, 6); B.add(new THREE.SphereGeometry(0.11, 10, 8), MAT.white, lx, F + VH - 0.45, D / 2 + 1.6); B.cyl(0.16, 0.05, 0.1, M.iron, lx, F + VH - 0.4, D / 2 + 1.6, 10); } // lamps under the roof (white globes; the windows do the glowing)
  // the main roof, with brick gable ends and a round vent in each
  const RH = 2.5; B.gable(W, D, RH, K.tile, 0, WT + 0.3, 0, 0, 0.45);
  for (const sx of [-1, 1]) { const g = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, RH)]));
    B.add(g, M.brick, sx * (W / 2 + 0.01), WT + 0.3, 0, sx * PI / 2); B.add(new THREE.CircleGeometry(0.4, 16), M.paint, sx * (W / 2 + 0.03), WT + 1.2, 0, sx * PI / 2); }
  // the turret on the ridge: louvres, a copper cap and a weather vane; two chimneys with pots
  { const ty = WT + 0.3 + RH - 0.4; B.box(1.7, 1.5, 1.7, M.paint, 0, ty, 0); for (let k = 0; k < 4; k++) B.box(1.8, 0.07, 1.8, M.green, 0, ty + 0.3 + k * 0.28, 0);
    B.add(new THREE.LatheGeometry([[1.35, 0], [1.1, 0.3], [0.45, 1.2], [0.0001, 1.5]].map(([r, y]) => new THREE.Vector2(r, y)), 4), M.copper, 0, ty + 1.5, 0, PI / 4);
    B.cyl(0.03, 0.03, 1.5, M.iron, 0, ty + 2.9, 0, 6); B.box(1.1, 0.05, 0.03, M.iron, 0, ty + 3.8, 0); B.box(0.45, 0.22, 0.02, M.iron, 0.5, ty + 3.7, 0);
    for (const sx of [-1, 1]) { B.box(0.9, 2.2, 0.7, M.brick, sx * 6.6, WT + 1.2, -1.6); B.box(1.05, 0.15, 0.85, M.stone, sx * 6.6, WT + 3.4, -1.6); for (const dx of [-0.2, 0.2]) B.cyl(0.11, 0.13, 0.4, M.pot, sx * 6.6 + dx, WT + 3.55, -1.6, 10); } }
  // the flagpole at the east end, with the club's flag
  { const fx = W / 2 + 2.5, fz = D / 2 + 2.6; B.box(0.8, 0.3, 0.8, M.stone, fx, -0.1, fz); B.cyl(0.08, 0.05, 9, M.paint, fx, 0.2, fz, 10); B.add(new THREE.SphereGeometry(0.1, 10, 8), M.brass, fx, 9.25, fz);
    pic(B, M, 'flag', 1.8, 1.15, fx + 0.92, 8.5, fz, 0); B.solid(fx, fz, 0.8, 0.8, 0, 9); }
  B.vehicleCircle(13, WT + RH + 2);
  count(B.done());
}
// the stand along the west fence: six stepped rows under a cantilevered canopy, brick ends and back, facing east
function courtStand(ctx, kit, M, K, count, x, z) {
  const B = kit.building(x, z, PI / 2, A_CY);
  const W = 26, rows = 6, run = 0.85, rise = 0.4, z0 = 1.0, fans = [];
  for (let i = 0; i < rows; i++) { const top = 0.5 + rise * i, zc = z0 - i * run; B.slab(W, run, top + 0.3, K.concrete, 0, top, zc);
    for (const sx of [-1, 1]) seatRow(B, M, sx > 0 ? 0.8 : -W / 2 + 0.4, sx > 0 ? W / 2 - 0.4 : -0.8, top, zc + 0.05, fans); }
  for (let i = 0; i < rows; i++) B.slab(1.2, run, 0.25 + rise * i, K.concrete, 0, 0.25 + rise * i, z0 - i * run); // the aisle's steps
  const back = z0 - rows * run + run / 2, hT = 0.5 + rise * rows;
  B.box(W + 0.8, hT + 3.2, 0.45, M.brick, 0, 0, back - 0.22); B.box(W + 1.0, 0.25, 0.65, M.stone, 0, hT + 3.2, back - 0.22);
  for (const s of [-1, 1]) { B.box(0.45, hT + 0.8, rows * run + 0.8, M.brick, s * (W / 2 + 0.15), 0, (z0 + back) / 2 + 0.2); B.box(0.65, 0.22, rows * run + 1.0, M.stone, s * (W / 2 + 0.15), hT + 0.8, (z0 + back) / 2 + 0.2); }
  B.box(W, 0.5, 0.25, M.paint, 0, 0, z0 + 0.55);
  for (const s of [-1, 0, 1]) { const cx = s * (W / 2 - 1.5); if (!s) continue; B.box(0.3, hT + 4.0, 0.3, MAT.darkAlu, cx, 0, back - 0.6); boxR(B, 0.26, 0.4, 7.6, MAT.darkAlu, cx, hT + 3.9, back + 3.0, 0, -0.1); }
  boxR(B, W + 1.2, 0.18, 7.8, M.membrane, 0, hT + 4.25, back + 3.1, 0, -0.1); B.box(W + 1.2, 0.4, 0.1, M.paint, 0, hT + 4.5, back + 7.0);
  // under the canopy: rafters across it, purlins along it, and struts from the columns to the arms
  const zc = back + 3.1, under = (z) => hT + 4.16 + 0.1 * (z - zc); // the canopy's underside at z
  for (let k = 0; k <= 10; k++) { const xx = -W / 2 + k * W / 10; boxR(B, 0.1, 0.2, 7.6, MAT.darkAlu, xx, under(zc) - 0.1, zc - 0.05, 0, -0.1); }
  for (const z of [back + 0.6, back + 3.0, back + 5.4]) B.box(W + 0.6, 0.12, 0.12, MAT.darkAlu, 0, under(z) - 0.32, z);
  for (const sx of [-1, 1]) { const cx = sx * (W / 2 - 1.5); strut(B, MAT.darkAlu, [cx, hT + 1.6, back - 0.45], [cx, under(back + 4.4) - 0.3, back + 4.4], 0.14); }
  pic(B, M, 'signC', 3.2, 0.4, 0, hT + 4.7, back + 7.06); // the club's name on the fascia
  // a rail along the front wall (open at the aisle) and handrails up both sides of the aisle
  for (const sx of [-1, 1]) railing(B, MAT.alu, sx * 0.75, z0 + 0.55, sx * (W / 2 - 0.1), z0 + 0.55, 0.5, 0.75, 0.6);
  for (const sx of [-1, 1]) { const x0 = sx * 0.66; strut(B, MAT.alu, [x0, 1.15, z0 + 0.3], [x0, 0.25 + rise * (rows - 1) + 0.9, back + run * 0.6], 0.05);
    for (let i = 0; i < rows; i += 2) B.cyl(0.025, 0.025, 0.9, MAT.alu, x0, 0.25 + rise * i, z0 - i * run, 6); }
  B.solid(0, back - 0.22, W + 0.8, 0.5, 0, hT + 3.2); for (const s of [-1, 1]) B.solid(s * (W / 2 + 0.15), (z0 + back) / 2 + 0.2, 0.45, rows * run + 0.8, 0, hT + 0.8);
  B.vehicleCircle(13, hT + 5);
  B.plain(crowd(fans, { fill: 0.3, seed: 21 })); // a thin crowd: a club match, not a final
  count(B.done());
}

// ---------- The Ground ----------
function ground(ctx, kit, M, K, count) {
  const [gx, gz] = GROUND;
  const B = kit.building(gx, gz, 0, A_GY);
  const hy = (x, z) => ctx.at(gx + x, gz + z) - A_GY;
  const ell = (d, t) => [Math.cos(t) * d * 1.12, Math.sin(t) * d];
  // the pitch, stumps and bails
  B.add(new THREE.PlaneGeometry(4, 24), M.pitch, 0, 0.09, 0, 0, -PI / 2);
  B.floor(0, 0, 4, 24, 0, 0.09, 0.4); // stand on the pitch, not in it
  for (const z of [-10.06, 10.06]) { for (const x of [-0.114, 0, 0.114]) B.cyl(0.018, 0.018, 0.71, MAT.white, x, 0.05, z, 8); for (const x of [-0.057, 0.057]) B.box(0.11, 0.02, 0.022, MAT.white, x, 0.76, z); }
  // the boundary rope, following the ground
  { const pts = []; for (let i = 0; i < 320; i++) { const [x, z] = ell(76, i / 320 * PI * 2); pts.push(new THREE.Vector3(x, hy(x, z) + 0.06, z)); }
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 640, 0.06, 6, true), MAT.white); }
  // a white picket fence round the boundary, with a gate below the Pavilion: real pickets (pointed boards, 15 cm
  // apart) nailed to two rails on the outside, posts every few metres. Built as geometry, not a cut-out picture,
  // so from across the ground it still reads as a fence and not as a broken row of teeth
  { const P = [], N = [], U = [];
    const tri = (a, b, c, n) => { P.push(...a, ...b, ...c); N.push(...n, ...n, ...n); U.push(0, 0, 0, 0, 0, 0); };
    const quad = (a, b, c, d, n) => { tri(a, b, c, n); tri(a, c, d, n); };
    const R = 78.6, gate = (x, z) => Math.abs(x) < 1.9 && z < 0;
    // walk the ellipse in equal steps of arc length
    const pts = []; { const n = 4000; let acc = 0, prev = ell(R, 0); pts.push([0, 0]);
      for (let i = 1; i <= n; i++) { const t = i / n * PI * 2, q = ell(R, t); acc += Math.hypot(q[0] - prev[0], q[1] - prev[1]); pts.push([t, acc]); prev = q; } }
    const total = pts[pts.length - 1][1], tAt = (s) => { let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][1] < s) lo = m; else hi = m; } const [t0, s0] = pts[lo], [t1, s1] = pts[hi]; return t0 + (t1 - t0) * (s - s0) / Math.max(s1 - s0, 1e-6); };
    const frame = (t) => { const [x, z] = ell(R, t), [x2, z2] = ell(R, t + 1e-3), tx = x2 - x, tz = z2 - z, l = Math.hypot(tx, tz); const T = [tx / l, tz / l], O = [T[1], -T[0]]; // O: outward
      return { x, z, y: hy(x, z), T, O: (O[0] * x + O[1] * z) < 0 ? [-O[0], -O[1]] : O }; };
    // pickets: 7.5 cm boards, 2.2 cm thick, 1.05 m to the shoulder and a point above, standing just inside the rails
    const nP = Math.round(total / 0.15), w = 0.0375, d = 0.011, h0 = -0.06, h1 = 1.02, h2 = 1.1;
    for (let i = 0; i < nP; i++) { const f = frame(tAt(i / nP * total)); if (gate(f.x, f.z)) continue;
      const at = (u, v, y) => [f.x + f.T[0] * u + f.O[0] * v, f.y + y, f.z + f.T[1] * u + f.O[1] * v];
      const In = [-f.O[0], 0, -f.O[1]], Ou = [f.O[0], 0, f.O[1]], Tp = [f.T[0], 0, f.T[1]], Tm = [-f.T[0], 0, -f.T[1]];
      const fi = -d - 0.006, bk = d - 0.006; // the board's inner (field) and outer faces
      // faces: inner, outer, two edges, two slopes of the point
      quad(at(-w, fi, h0), at(w, fi, h0), at(w, fi, h1), at(-w, fi, h1), In); tri(at(-w, fi, h1), at(w, fi, h1), at(0, fi, h2), In);
      quad(at(w, bk, h0), at(-w, bk, h0), at(-w, bk, h1), at(w, bk, h1), Ou); tri(at(w, bk, h1), at(-w, bk, h1), at(0, bk, h2), Ou);
      quad(at(w, fi, h0), at(w, bk, h0), at(w, bk, h1), at(w, fi, h1), Tp); quad(at(-w, bk, h0), at(-w, fi, h0), at(-w, fi, h1), at(-w, bk, h1), Tm);
      const sl = Math.hypot(w, h2 - h1), nA = [f.T[0] * (h2 - h1) / sl, w / sl, f.T[1] * (h2 - h1) / sl], nB = [-f.T[0] * (h2 - h1) / sl, w / sl, -f.T[1] * (h2 - h1) / sl];
      quad(at(w, fi, h1), at(w, bk, h1), at(0, bk, h2), at(0, fi, h2), nA); quad(at(-w, bk, h1), at(-w, fi, h1), at(0, fi, h2), at(0, bk, h2), nB);
    }
    // two rails behind the pickets (8 cm by 3.5 cm), broken at the gate
    const nR = Math.round(total / 0.6);
    for (const [ya, yb] of [[0.22, 0.3], [0.76, 0.84]]) for (let i = 0; i < nR; i++) {
      const a = frame(tAt(i / nR * total)), b = frame(tAt((i + 1) / nR * total)); if (gate(a.x, a.z) || gate(b.x, b.z)) continue;
      const p = (f, v, y) => [f.x + f.O[0] * v, f.y + y, f.z + f.O[1] * v], v0 = 0.006, v1 = 0.041;
      const on = [(a.O[0] + b.O[0]) / 2, 0, (a.O[1] + b.O[1]) / 2];
      quad(p(a, v1, ya), p(b, v1, ya), p(b, v1, yb), p(a, v1, yb), on); quad(p(b, v0, yb), p(b, v1, yb), p(a, v1, yb), p(a, v0, yb), [0, 1, 0]);
      quad(p(a, v0, ya), p(a, v1, ya), p(b, v1, ya), p(b, v0, ya), [0, -1, 0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    B.addM(g, M.paint, new THREE.Matrix4());
    // posts every 2.4 m behind the rails, capped
    const nPo = Math.round(total / 2.4);
    for (let i = 0; i < nPo; i++) { const f = frame(tAt(i / nPo * total)); if (gate(f.x, f.z)) continue; const px = f.x + f.O[0] * 0.085, pz = f.z + f.O[1] * 0.085, ry = Math.atan2(f.T[0], f.T[1]);
      B.box(0.09, 1.1, 0.09, M.paint, px, f.y - 0.05, pz, ry); B.box(0.12, 0.03, 0.12, M.paint, px, f.y + 1.05, pz, ry); }
    for (const s of [-1, 1]) { const z = -R, y = hy(s * 2.0, z); B.box(0.18, 1.3, 0.18, M.paint, s * 2.0, y, z); B.lathe([[0.06, 0], [0.12, 0.08], [0.0001, 0.24]], M.paint, s * 2.0, y + 1.3, z, 10); } }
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
  const g = B.done(); noShadow(g, [M.pitch, M.flood]); count(g);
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
  const fans = [];
  // each row in two blocks either side of a middle aisle, in line with the canopy's middle column, so no column stands
  // behind the middle of a bench (seatRow registers the places to sit along each block)
  for (let i = 0; i < rows; i++) { const top = 0.5 + rise * i, zc = z0 - i * run; B.slab(W, run, top + 0.3, K.concrete, 0, top, zc);
    for (const sx of [-1, 1]) seatRow(B, M, sx > 0 ? 0.7 : -W / 2 + 0.4, sx > 0 ? W / 2 - 0.4 : -0.7, top, zc + 0.05, fans); }
  const back = z0 - rows * run + run / 2, hT = 0.5 + rise * rows;
  B.box(W + 0.8, hT + 3.4, 0.5, M.brick, 0, 0, back - 0.25); B.box(W + 1.0, 0.3, 0.7, M.stone, 0, hT + 3.4, back - 0.25);
  for (const s of [-1, 1]) { B.box(0.5, hT + 1.0, rows * run + 0.9, M.brick, s * (W / 2 + 0.15), 0, (z0 + back) / 2 + 0.2); B.box(0.7, 0.25, rows * run + 1.1, M.stone, s * (W / 2 + 0.15), hT + 1.0, (z0 + back) / 2 + 0.2); }
  B.box(W, 0.6, 0.3, M.paint, 0, 0, z0 + 0.6);
  for (const s of [-1, 0, 1]) { const cx = s * (W / 2 - 1.5); B.box(0.35, hT + 4.6, 0.35, MAT.darkAlu, cx, 0, back - 0.7); boxR(B, 0.3, 0.45, 9.6, MAT.darkAlu, cx, hT + 4.5, back + 3.9, 0, -0.12); }
  boxR(B, W + 1.4, 0.2, 10.0, M.membrane, 0, hT + 4.9, back + 4.0, 0, -0.12); B.box(W + 1.4, 0.5, 0.12, M.paint, 0, hT + 5.25, back + 9.05);
  B.solid(0, back - 0.25, W + 0.8, 0.6, 0, hT + 3.4); for (const s of [-1, 1]) B.solid(s * (W / 2 + 0.15), (z0 + back) / 2 + 0.2, 0.5, rows * run + 0.9, 0, hT + 1);
  B.vehicleCircle(16, hT + 6);
  B.plain(crowd(fans, { fill: 0.55, seed: Math.round(x) })); // a good crowd in, with gaps to sit in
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
  for (const [fx, fh] of [[-0.25, 0.45], [0, 0.65], [0.22, 0.5], [0.1, 0.35], [-0.12, 0.4]]) B.flame(fx, L0 + 0.24, -3.95, fh * 1.35); B.box(0.9, 0.08, 0.3, M.iron, 0, L0 + 0.06, -4.0);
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
  // the balcony railing in one length a bay, between the columns: its posts stand at the columns, none in front of a bench
  for (const [a, b] of [[-14.6, -14], [-14, -10], [-10, -6], [-6, -2], [-2, 2], [2, 6], [6, 10], [10, 14], [14, 14.6]]) railing(B, M.paint, a, 9.18, b, 9.18, F1, 1.05, 0.13);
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
  for (const x of bays) bench(B, M, x, CE + 0.32, 7.4, 0, 2.3); // the members' benches along the balcony, one centred in each bay between the columns, facing the ground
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
  const rows = 4, rise = 0.48, run = 1.0, segs = [[-24.6, -20.4], [-18.0, -2.0], [2.0, 18.0], [20.4, 24.6]]; const members = [];
  for (let i = 0; i < rows; i++) {
    const top = L0 - rise * (i + 1), z = 9.0 + i * run + run / 2;
    for (const [a, b] of segs) { B.slab(b - a, run, top, M.stone, (a + b) / 2, top, z);
      // a bench in each bay of the verandah, parted on the line of every column, so from the ground no column stands behind
      // the middle of a bench
      const cuts = [-14, -10, -6, 6, 10, 14].filter((x) => x > a + 1 && x < b - 1), ends = [a, ...cuts, b];
      for (let k = 0; k + 1 < ends.length; k++) seatRow(B, M, ends[k] + (k ? 0.3 : 0.15), ends[k + 1] - (k + 2 < ends.length ? 0.3 : 0.15), top, z + 0.05, members); }
  }
  B.plain(crowd(members, { fill: 0.3, seed: 11 })); // members dotted along the benches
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
// A super-stadium for athletics and football. Its plan is a rounded rectangle (straight sides, quarter-circle corners)
// and every line of the bowl is an offset of the pitch wall, so a point is given by its cell (one structural bay of
// the ring), how far out it lies (s, metres from the pitch wall) and its offset across the bay (w). 78 bays: 12 m on the
// sides, 13 to a corner. Each bay line carries a raker beam under the tiers, a leaning column of the steel
// exoskeleton outside and a spoke of the cable roof above.
// Section, from the pitch outward: the lower tier (24 rows) rises from the pitch wall; behind it the ground concourse
// (L1, +6 m, on a podium reached by grand stairs) under the middle tier (14 rows) and its concourse (L2, +18 m); over
// them the steep upper tier (26 rows) with the top concourse (L3, +31.8 m) under its back. Vomitories lead from each
// concourse into its tier; helical ramp towers at the four corners climb from the podium to L2 and L3. A spoke-wheel
// roof (a compression ring on the exoskeleton, a tension ring over the pitch edge carrying the floodlight gantry, radial
// cables) holds a translucent membrane over the stands; twisted metal ribbons wrap the concourses as the facade.
// Walking: each tier is a sloping floor from its front row to its back (as a stair is), cut round the vomitory tunnels;
// the concourses are flat floors, rooms for the camera; rails and parapets are walls.
let GMAT = null;
function grandMaterials(K) {
  if (GMAT) return GMAT;
  const DS = THREE.DoubleSide;
  const S = (o, glow) => { const m = new THREE.MeshStandardMaterial({ side: DS, ...o }); if (glow) m.userData.glow = glow; return m; };
  GMAT = {
    fin: S({ color: 0xe9e1d2, roughness: 0.3, metalness: 0.6, emissive: 0xffc488, emissiveIntensity: 0 }, [0, 0.16]),
    steel: S({ color: 0xeef0f1, roughness: 0.38, metalness: 0.4 }),
    membrane: S({ color: 0xf7f4ee, roughness: 0.5, transparent: true, opacity: 0.52, depthWrite: false, emissive: 0xfff3e0, emissiveIntensity: 0 }, [0, 0.16]),
    strip: S({ color: 0x202020, emissive: 0xfff0d8, emissiveIntensity: 1 }, [0.8, 3.0]),
    led: S({ color: 0x0c0c0c, emissive: 0xffb45a, emissiveIntensity: 1 }, [0.9, 2.0]),
    flood: S({ color: 0x303030, emissive: 0xfffbf0, emissiveIntensity: 1 }, [0.5, 7]),
    track: S({ color: 0xa4432e, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 }),
    apron: S({ color: 0x587a42, roughness: 0.95 }),
    line: S({ color: 0xf2f2ee, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 }),
    podium: (() => { const m = K.concrete.clone(); m.color.set(0xeadfcd); m.side = DS; return m; })(),
  };
  return GMAT;
}

function grand(ctx, kit, M, K, count) {
  const [bx, bz] = GRAND, RY = Math.atan2(GROUND[0] - bx, GROUND[1] - bz); // the main front (local +z) faces the Ground
  const B = kit.building(bx, bz, RY, A_BY), Q = quads(), G = grandMaterials(K);
  const Lx = 60, Lz = 18, R0 = 48; // the pitch wall: straights of 2Lx and 2Lz between corners of radius R0

  // ---- the bays ----
  const cells = [];
  const mk = (c) => {
    c.t = [-c.n[1], c.n[0]]; c.ang = Math.atan2(c.n[0], c.n[1]); c.face = Math.atan2(-c.n[0], -c.n[1]);
    c.P = (s, w) => { const r = (R0 + s) * c.kk; return [c.q[0] + c.n[0] * r + c.t[0] * w, c.q[1] + c.n[1] * r + c.t[1] * w]; };
    c.V = (s, w, y) => { const p = c.P(s, w); return [p[0], y, p[1]]; };
    return c;
  };
  const side = (a0, a1, n, k, name) => { for (let i = 0; i < k; i++) { const l = (t) => [a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t], a = l(i / k), b = l((i + 1) / k), h = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    cells.push(mk({ side: true, name, grp: name, n, q: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], kk: 1, hw: () => h, i, k, off: (i + 0.5 - k / 2) * 2 * h })); } };
  const corner = (o, p, k) => { for (let i = 0; i < k; i++) { const p0 = p + i * PI / 2 / k, p1 = p0 + PI / 2 / k, pm = (p0 + p1) / 2, hs = Math.sin((p1 - p0) / 2);
    cells.push(mk({ side: false, grp: 'C' + Math.round(p / (PI / 2)), n: [Math.cos(pm), Math.sin(pm)], q: o, kk: Math.cos((p1 - p0) / 2), hw: (s) => (R0 + s) * hs, i, k })); } };
  side([Lx, -Lz], [Lx, Lz], [1, 0], 3, 'E'); corner([Lx, Lz], 0, 13); side([Lx, Lz], [-Lx, Lz], [0, 1], 10, 'N'); corner([-Lx, Lz], PI / 2, 13);
  side([-Lx, Lz], [-Lx, -Lz], [-1, 0], 3, 'W'); corner([-Lx, -Lz], PI, 13); side([-Lx, -Lz], [Lx, -Lz], [0, -1], 10, 'S'); corner([Lx, -Lz], PI * 1.5, 13);
  cells.forEach((c, ci) => { c.ci = ci; });
  const tower = (c) => !c.side && c.i === 6;

  // a bay offset: a number (metres from the bay's middle line), 'L' / 'R' (its edges) or { r, a } (r half widths + a metres)
  const W = (c, e, s) => (e === 'L' ? -c.hw(s) : e === 'R' ? c.hw(s) : typeof e === 'object' ? e.r * c.hw(s) + (e.a || 0) : e);
  // a quad in a bay from (s0, y0) to (s1, y1), across from e0 to e1
  const face = (mat, c, s0, y0, s1, y1, e0, e1, uv = []) => Q.quad(mat, c.V(s0, W(c, e0, s0), y0), c.V(s0, W(c, e1, s0), y0), c.V(s1, W(c, e1, s1), y1), c.V(s1, W(c, e0, s1), y1), ...uv);
  // a wall along the bay at offset w, from s0 to s1, between heights y0 and y1
  const wallS = (mat, c, w, s0, s1, y0, y1) => Q.quad(mat, c.V(s0, w, y0), c.V(s1, w, y0), c.V(s1, w, y1), c.V(s0, w, y1));
  // a box (floor, ramp, wall) over s0..s1 and e0..e1, squared to the bay (widths taken at the outer end)
  const rect = (c, s0, s1, e0, e1) => { const wa = W(c, e0, s1), wb = W(c, e1, s1), p = c.P((s0 + s1) / 2, (wa + wb) / 2); return [p[0], p[1], wb - wa, (s1 - s0) * c.kk, c.ang]; };
  const floorR = (c, s0, s1, e0, e1, y, t) => { const [x, z, w, d, a] = rect(c, s0, s1, e0, e1); B.floor(x, z, w + 0.06, d, a, y, t); };
  const rampR = (c, s0, s1, e0, e1, yA, yB, t, steps) => { const [x, z, w, d, a] = rect(c, s0, s1, e0, e1); B.ramp(x, z, w + 0.06, d, a, yA, yB, t, steps); }; // steps: where the treads are, so feet land on them
  const solidR = (c, s0, s1, e0, e1, top, bot, grow = 0.3) => { const [x, z, w, d, a] = rect(c, s0, s1, e0, e1); B.solid(x, z, w + grow, d, a, top, bot); };
  // a straight beam between two points
  const beam = (mat, A, C, w, h) => { const dx = C[0] - A[0], dy = C[1] - A[1], dz = C[2] - A[2], hz = Math.hypot(dx, dz);
    B.add(new THREE.BoxGeometry(w, h, Math.hypot(hz, dy)), mat, (A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2, Math.atan2(dx, dz), -Math.atan2(dy, hz)); };
  const E0 = (c, s, y) => c.V(s, -c.hw(s), y); // on the bay line at the start of a bay
  // spans of a bay with gaps cut out (gaps: [w0, w1] in metres), as [e0, e1] pairs
  const spans = (c, gaps, s = 58) => { let out = [['L', 'R']]; for (const [g0, g1] of gaps) out = out.flatMap(([a, b]) => [[a, g0], [g1, b]]); return out.filter(([a, b]) => W(c, b, s) - W(c, a, s) > 0.05); };

  // ---- the tiers ----
  const TI = [
    { n: 24, sW: 0.3, sF: 1.8, yF: 1.5, d: 0.85, rise: 0.375, yV: 6, sC: 22.2, t: 1e4 },
    { n: 14, sW: 20.2, sF: 21.2, yF: 14.5, d: 0.85, rise: 0.5, yV: 18, sC: 33.1, t: 2 },
    { n: 26, sW: 31, sF: 32, yF: 26, d: 0.8, rise: 0.58, yV: 31.8, sC: 46, t: 1.5 },
  ];
  for (const T of TI) {
    T.s = (j) => T.sF + j * T.d; T.y = (j) => T.yF + (j + 1) * T.rise; T.sB = T.s(T.n); T.yT = T.y(T.n - 1);
    T.r = (s) => T.yF + T.rise + (s - T.sF - T.d / 2) / T.d * T.rise; // the walking slope, through the middle of each tread
    T.j0 = Math.round((T.yV - T.yF) / T.rise) - 1; // the row the vomitories come out on (level with their concourse)
    T.jc = T.j0 + 1; while (T.y(T.jc) < T.yV + 3.4) T.jc++; // from this row back the vomitory is roofed over
    T.sof = (s) => T.yF - 1.2 + (s - T.sW) / (T.sB - T.sW) * (T.yT - T.yF); // the underside
  }
  const vomOf = (c, ti) => (c.side ? (c.k === 3 ? c.i === 1 : (ti === 2 ? [2, 4, 5, 7] : [1, 3, 6, 8]).includes(c.i)) : (ti === 2 ? [2, 6, 10] : [3, 9]).includes(c.i));
  const SW = 0.55 * 16, AW = 1.1, HT = 1.5, A = { r: -1, a: AW };
  const bandOf = (ti, j) => (ti === 1 ? 3 : ti === 0 ? 0 : j < 17 ? 0 : j < 21 ? 5 : 2); // red below, white in the middle, red to amber to gold above
  const sf = (y) => 50 + (y - 6) * 0.3; // the facade line, leaning out
  const sofAt = (s) => (s < 33.1 ? TI[1].sof(s) : TI[2].sof(s));
  // the players' tunnels: at pitch level from the plaza, under the podium and the lower tier, out at the touchline of
  // the north and south stands (the rows in front of the tunnel's mouth, JT of them, are cut away)
  const tun = (c) => c.side && (c.name === 'N' || c.name === 'S') && c.i === 2, JT = 5, TH = 3.2;
  // steps down from the front walkway of the lower tier to the pitch, through a gap in the pitch wall at the foot of an aisle
  const stepCell = (c) => !tun(c) && (c.side ? (c.k === 3 ? c.i === 1 : [1, 4, 7].includes(c.i)) : [3, 9].includes(c.i));
  // ---- the seats: a seat pan and a back, one instance a seat (each tier and each stand or corner one InstancedMesh), in the
  // team's colours: red with white lettering on the lower tier of the long stands, white in the middle, red going to amber
  // and gold up the top tier ----
  const seatInst = new Map(), seatsAt = new Map();
  const COL = { red: new THREE.Color(0xc8102e), deep: new THREE.Color(0xa00c22), white: new THREE.Color(0xecebe6), gold: new THREE.Color(0xf2b51c), amber: new THREE.Color(0xe8711a) };
  const mask = (txt) => { // lettering across a long stand: u (metres along it, -60..60) by row, from a small canvas
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 24; const x = cv.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 240, 24); x.font = 'bold 20px "Helvetica Neue", Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
    const m = x.measureText(txt).width; x.save(); x.translate(120, 13.5); x.scale(196 / m, 1); x.fillStyle = '#fff'; x.fillText(txt, 0, 0); x.restore();
    const d = x.getImageData(0, 0, 240, 24).data;
    return (u, j) => { const px = Math.floor((u + 60) * 2), py = 23 - j; return px >= 0 && px < 240 && py >= 0 && py < 24 && d[(py * 240 + px) * 4] > 110; };
  };
  const MASK = { N: mask('VIYAT'), S: mask('ARENA') };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const seatCol = (ti, c, j, u) => {
    if (ti === 1) return COL.white;
    if (ti === 0) return MASK[c.name] && MASK[c.name](u, j) ? COL.white : COL.red;
    const b = j + (hash(u, j) - 0.5) * 3; return b < 16 ? COL.red : b < 20.5 ? COL.amber : COL.gold;
  };
  // the seats along a row from st to e1 (bay offsets) on the tread from s1 - d to s1, its top at y; a seat every 0.5 m or so
  const putSeats = (ti, c, j, st, e1, y, s1) => {
    const sp = s1 - 0.37, wa = W(c, st, sp) + 0.04, wb = W(c, e1, sp) - 0.04, n = Math.floor((wb - wa) / 0.5); if (n < 1) return;
    const key = ti + '|' + c.grp, list = seatInst.get(key) || []; seatInst.set(key, list);
    const rk = ti + '|' + j + '|' + c.ci, row = seatsAt.get(rk) || []; seatsAt.set(rk, row);
    for (let k = 0; k < n; k++) { const w = wa + (k + 0.5) * (wb - wa) / n, [x, z] = c.P(sp, w); list.push([x, y, z, c.face, seatCol(ti, c, j, (c.off || 0) + w)]); row.push([x, z, y]); }
  };

  for (const [ti, T] of TI.entries()) for (const c of cells) {
    const vom = vomOf(c, ti), cutW = HT + 0.3;
    // the front: fascia (the pitch wall for the lower tier) with an LED band, a walkway behind it
    const yFt = T.yF + 1.05, yFb = ti ? T.yF - 1.2 : 0;
    const gapF = ti ? [] : tun(c) ? [[-cutW, cutW]] : stepCell(c) ? [[-c.hw(0) + 0.05, -c.hw(0) + AW + 0.15]] : [], frontS = spans(c, gapF, 0);
    for (const [e0, e1] of frontS) {
      face(M.standC, c, T.sW - 0.3, yFb, T.sW - 0.3, yFt, e0, e1); face(M.standC, c, T.sW - 0.3, yFt, T.sW, yFt, e0, e1); face(M.standC, c, T.sW, T.yF, T.sW, yFt, e0, e1);
      face(G.led, c, T.sW - 0.33, ti ? T.yF - 1.0 : 0.35, T.sW - 0.33, ti ? T.yF - 0.25 : 1.25, e0, e1);
    }
    for (const g of gapF) for (const w of g) { const v = (s, y) => c.V(s, w, y); Q.quad(M.standC, v(T.sW - 0.3, 0), v(T.sW, 0), v(T.sW, yFt), v(T.sW - 0.3, yFt)); } // the wall's ends at a gap
    const walkS = ti === 0 && tun(c) ? spans(c, [[-cutW, cutW]], 0) : [['L', 'R']];
    for (const [e0, e1] of walkS) face(M.standC, c, T.sW, T.yF, T.sF, T.yF, e0, e1);
    if (ti) face(M.standC, c, T.sW - 0.3, T.yF - 1.2, T.sB, T.yT - 1.2, 'L', 'R'); // the underside
    for (let j = 0; j < T.n; j++) {
      const s0 = T.s(j), s1 = s0 + T.d, y = T.y(j), yb = y - T.rise;
      const mouth = ti === 0 && tun(c) && j < JT, sp = (vom && j >= T.j0 && j < T.jc) || mouth ? [['L', -cutW], [cutW, 'R']] : [['L', 'R']];
      if (vom && j === T.j0) face(M.standC, c, s0, yb, s0, y, -cutW, cutW);
      if (ti === 0 && tun(c) && j === JT) face(M.standC, c, s0, TH, s0, yb, -cutW, cutW); // the head wall over the tunnel's mouth
      for (const [e0, e1] of sp) {
        const st = e0 === 'L' ? A : e0;
        if (e0 === 'L') { // the aisle at the start of the bay: each row in two half steps
          const sm = s0 + T.d / 2, ym = yb + T.rise / 2;
          face(M.standC, c, s0, yb, s0, ym, 'L', A); face(M.standC, c, s0, ym, sm, ym, 'L', A); face(M.standC, c, sm, ym, sm, y, 'L', A); face(M.standC, c, sm, y, s1, y, 'L', A);
          Q.quad(M.standC, c.V(s0, W(c, A, s0), ym), c.V(sm, W(c, A, sm), ym), c.V(sm, W(c, A, sm), y), c.V(s0, W(c, A, s0), y)); // the cheeks beside the half step
          Q.quad(M.standC, c.V(s0, -c.hw(s0), ym), c.V(sm, -c.hw(sm), ym), c.V(sm, -c.hw(sm), y), c.V(s0, -c.hw(s0), y));
        }
        face(M.standC, c, s0, yb, s0, y, st, e1); face(M.standC, c, s0, y, s1, y, st, e1);
        putSeats(ti, c, j, st, e1, y, s1);
      }
    }
    // the aisle's handrail
    { const w = -c.hw(T.sF) + AW / 2, a = c.V(T.sF + 0.4, w, T.r(T.sF + 0.4) + 0.95), b = c.V(T.sB - 0.4, -c.hw(T.sB) + AW / 2, T.r(T.sB - 0.4) + 0.95);
      beam(K.steel, a, b, 0.05, 0.05); }
    // the back: a wall up to a rail's height over the top row (open over the vomitory), glazed boxes above it
    const yBk = T.yT + 1.1, yBb = ti === 2 ? T.yT - 1.2 : T.yV, tunnelBack = vom && Math.abs(T.sC - T.sB) < 0.01;
    if (tunnelBack) { for (const [e0, e1] of [['L', -HT], [HT, 'R']]) face(M.standC, c, T.sB, yBb, T.sB, yBk, e0, e1); face(M.standC, c, T.sB, T.yV + 3.2, T.sB, yBk, -HT, HT); }
    else face(M.standC, c, T.sB, yBb, T.sB, yBk, 'L', 'R');
    face(M.standC, c, T.sB, yBk, T.sB + 0.3, yBk, 'L', 'R');
    if (ti < 2) face(M.glaze, c, T.sB + 0.05, yBk, T.sB + 0.05, TI[ti + 1].sof(T.sB + 0.05), 'L', 'R');
    // walking: the slope of the rows, the front walkway; rails at the front and the back
    const r = T.r, t = T.t;
    for (const [e0, e1] of walkS) floorR(c, T.sW, T.sF + 0.3, e0, e1, T.yF, ti ? 1 : 1e4);
    if (ti === 0 && tun(c)) { // the rows either side of the tunnel's mouth; over the tunnel itself a thin slope, clear above its roof
      rampR(c, T.sF, T.sB, 'L', -cutW, r(T.sF), r(T.sB), t); rampR(c, T.sF, T.sB, cutW, 'R', r(T.sF), r(T.sB), t);
      rampR(c, T.s(JT), T.sB, -cutW, cutW, r(T.s(JT)), r(T.sB), 0.4);
    } else if (!vom) rampR(c, T.sF, T.sB, 'L', 'R', r(T.sF), r(T.sB), t);
    else {
      const sm = T.s(T.j0), sc = T.s(T.jc);
      rampR(c, T.sF, sm, 'L', 'R', r(T.sF), r(sm), t);
      rampR(c, sm, T.sB, 'L', -cutW, r(sm), r(T.sB), t); rampR(c, sm, T.sB, cutW, 'R', r(sm), r(T.sB), t);
      rampR(c, sc, T.sB, -cutW, cutW, r(sc), r(T.sB), 0.5);
    }
    for (const [e0, e1] of frontS) solidR(c, T.sW - 0.3, T.sW, e0, e1, yFt, ti ? T.yF - 0.6 : -1e4, e0 === 'L' && e1 === 'R' ? 0.3 : 0);
    solidR(c, T.sB - 0.1, T.sB + 0.2, 'L', 'R', yBk, T.yT - 0.6);
    // the vomitory: a concrete tunnel from the concourse, open between parapets where it comes out among the rows
    if (vom) {
      const sm = T.s(T.j0), sE = T.sC, yV = T.yV, yH = yV + 3.2, sc = T.s(T.jc);
      face(G.podium, c, sm, yV, sE + 0.3, yV, -cutW, cutW);
      floorR(c, sm - T.d / 2, sE + 0.6, -cutW, cutW, yV, ti ? 0.6 : 1e4);
      for (const sg of [-1, 1]) {
        const wi = sg * HT, wo = sg * cutW;
        for (let j = T.j0 + 1; j < T.jc; j += 2) { // the parapets, two rows at a time
          const a = T.s(j), b = Math.min(T.s(j + 2), sc), top = T.y(Math.min(j + 1, T.jc - 1)) + 1.0;
          wallS(M.standC, c, wi, a, b, yV, top); wallS(M.standC, c, wo, a, b, T.y(j), top);
          Q.quad(M.standC, c.V(a, wi, top), c.V(b, wi, top), c.V(b, wo, top), c.V(a, wo, top));
          Q.quad(M.standC, c.V(a, wi, yV), c.V(a, wo, yV), c.V(a, wo, top), c.V(a, wi, top)); // its end
          const [px, pz] = c.P((a + b) / 2, sg * (HT + 0.15)); B.solid(px, pz, 0.3, (b - a) * c.kk, c.ang, top, yV - 0.5);
        }
        wallS(M.standC, c, wi, sc, sE, yV, yH);
        { const [px, pz] = c.P((sc + sE) / 2, sg * (HT + 0.15)); B.solid(px, pz, 0.3, (sE - sc) * c.kk, c.ang, yH, yV - 0.5); }
        // the cheek at the mouth, between the floor and the first row beside it
        wallS(M.standC, c, wi, sm, T.s(T.j0 + 1), yV, T.y(T.j0) + 0.01);
      }
      face(M.standC, c, sc, yH, sE, yH, -HT, HT); // the soffit
      face(M.standC, c, sc, yH, sc, T.y(T.jc) - T.rise, -cutW, cutW); // the head wall over the mouth
      face(G.strip, c, sc - 0.02, yH - 0.25, sc - 0.02, yH - 0.1, -HT + 0.2, HT - 0.2);
      face(G.strip, c, (sc + sE) / 2 - 0.15, yH - 0.03, (sc + sE) / 2 + 0.15, yH - 0.03, -0.9, 0.9);
      if (ti) { face(M.standC, c, sm, yV - 0.5, sE, yV - 0.5, -cutW, cutW); for (const sg of [-1, 1]) wallS(M.standC, c, sg * cutW, sm, sE, yV - 0.5, yV); }
    }
  }

  // ---- the players' tunnels: a lit concrete passage at pitch level from a portal in the podium wall, under the concourse
  // and the lower tier, coming out between parapets at the touchline ----
  {
    const T = TI[0], cutW = HT + 0.3, sJ = T.s(JT), sE = 58.3;
    for (const c of cells.filter(tun)) {
      face(G.podium, c, -0.3, 0.09, sE, 0.09, -HT, HT); // the floor
      for (const sg of [-1, 1]) {
        const wi = sg * HT, wo = sg * cutW;
        // the mouth: parapets either side, stepping up with the rows beside them
        const segs = [[T.sW - 0.3, T.sF, T.yF + 1.05, T.yF]]; for (let j = 0; j < JT; j++) segs.push([T.s(j), T.s(j + 1), T.y(j) + 1.0, T.y(j)]);
        for (const [a, b, top, yo] of segs) {
          wallS(M.standC, c, wi, a, b, 0, top); wallS(M.standC, c, wo, a, b, yo, top);
          Q.quad(M.standC, c.V(a, wi, top), c.V(b, wi, top), c.V(b, wo, top), c.V(a, wo, top));
          Q.quad(M.standC, c.V(a, wi, 0), c.V(a, wo, 0), c.V(a, wo, top), c.V(a, wi, top));
          const [px, pz] = c.P((a + b) / 2, sg * (HT + 0.15)); B.solid(px, pz, 0.3, (b - a) * c.kk, c.ang, top, -1);
        }
        // the passage: walls under the stand and the podium, the strip of light along each
        wallS(M.standC, c, wi, sJ, sE, 0, TH);
        { const [px, pz] = c.P((sJ + sE) / 2, sg * (HT + 0.15)); B.solid(px, pz, 0.3, (sE - sJ) * c.kk, c.ang, TH + 0.2, -1); }
        wallS(G.strip, c, wi * 0.995, sJ + 0.5, sE - 0.5, 2.55, 2.62);
        wallS(M.darkDS, c, wi * 0.995, sJ, sE, 0.1, 0.35); // a dark skirting
      }
      face(M.standC, c, sJ, TH, sE, TH, -HT, HT); // the roof
      for (let s0 = sJ + 2; s0 < sE - 1; s0 += 4) face(G.strip, c, s0, TH - 0.02, s0 + 1.4, TH - 0.02, -0.25, 0.25);
      // a rail along the front of the row over the mouth, for those sitting above it
      { const y = T.y(JT); beam(K.steel, c.V(sJ + 0.1, -cutW, y + 1.0), c.V(sJ + 0.1, cutW, y + 1.0), 0.06, 0.06); face(M.glaze, c, sJ + 0.1, y, sJ + 0.1, y + 0.95, -cutW, cutW);
        const [px, pz] = c.P(sJ + 0.1, 0); B.solid(px, pz, 2 * cutW, 0.2, c.ang, y + 1.05, TH + 0.3); }
      B.zone(...(() => { const [x, z, w, d, a] = rect(c, sJ - 0.2, sE, -HT, HT); return [x, z, w - 0.1, d, TH - 0.05, a, "The Players' Tunnel", 1.6, 0]; })());
    }
    // the steps: seven treads out from the gap in the pitch wall, down to the apron, with a handrail each side
    for (const c of cells.filter((c) => stepCell(c))) {
      const w0 = -c.hw(0) + 0.05, w1 = -c.hw(0) + AW + 0.15, go = 0.45, rs = T.yF / 8;
      for (let k = 0; k < 7; k++) { const [x, z, w, d, a] = rect(c, -go * (k + 1), -go * k, w0, w1); B.box(w, T.yF - rs * (k + 1), d, G.podium, x, 0, z, a); }
      { const [x, z, w, d, a] = rect(c, -0.02, T.sW, w0, w1); B.box(w, T.yF, d, G.podium, x, 0, z, a); }
      for (const k of [1, 3, 5]) face(G.strip, c, -go * k - 0.005, T.yF - rs * (k + 1) - 0.06, -go * k - 0.005, T.yF - rs * (k + 1) - 0.02, w0 + 0.1, w1 - 0.1);
      rampR(c, -go * 7.5, T.sW, w0, w1, 0.0, T.yF, 1e4, { y0: 0, y1: T.yF, n: 8, u0: go / 2, go }); // through the middle of each tread
      for (const w of [w0 + 0.06, w1 - 0.06]) { beam(K.steel, c.V(-go * 7 + 0.2, w, 0.25 + 0.95), c.V(0, w, T.yF + 0.95), 0.05, 0.05);
        for (const sp of [-go * 7 + 0.2, -go * 3.5, -0.1]) { const p = c.P(sp, w), yb = T.yF * (1 + sp / (go * 7 + 0.4)) ; B.box(0.04, 0.95 + 0.04, 0.04, K.steel, p[0], Math.max(0, yb), p[1], c.ang); } }
    }
  }

  // ---- concourses: floors, edges, ceilings and their lights; the podium ----
  const STAIR = { N: 30, S: 30, E: 20, W: 20 };
  const stairGap = (c) => { if (!c.side) return []; const h = STAIR[c.name] / 2, a = Math.max(-c.hw(0), -h - c.off), b = Math.min(c.hw(0), h - c.off); return b > a ? [[a - 0.3, b + 0.3]] : []; };
  for (const c of cells) {
    const tw = tower(c) ? [[-1.7, 1.7]] : [];
    // L1 and the podium deck in front of it
    face(G.podium, c, TI[0].sB, 6, 58, 6, 'L', 'R');
    if (tun(c)) { // over a players' tunnel the concourse is a slab, clear above the tunnel's roof; a portal in the podium wall
      for (const [e0, e1] of spans(c, [[-HT - 0.3, HT + 0.3]])) floorR(c, TI[0].sB, 58, e0, e1, 6, 1e4);
      floorR(c, TI[0].sB, 58, -HT - 0.3, HT + 0.3, 6, 0.6);
      for (const [e0, e1] of spans(c, [[-HT, HT]])) { face(G.podium, c, 58, 0, 58, 6, e0, e1); face(K.dark, c, 58.02, 0.05, 58.02, 0.5, e0, e1); }
      face(G.podium, c, 58, TH, 58, 6, -HT, HT); face(G.strip, c, 58.04, 5.25, 58.04, 5.4, 'R', 'L');
      face(MAT.darkAlu, c, 58.06, TH, 58.06, TH + 0.7, -HT - 0.5, HT + 0.5); face(G.strip, c, 58.08, TH + 0.25, 58.08, TH + 0.4, -HT - 0.3, HT + 0.3); // a dark lintel with a light
      for (const sg of [-1, 1]) { const p = c.P(58.2, sg * (HT + 0.25)); B.box(0.5, TH + 0.7, 0.4, MAT.darkAlu, p[0], 0, p[1], c.ang); }
    } else {
      floorR(c, TI[0].sB, 58, 'L', 'R', 6, 1e4);
      face(G.podium, c, 58, 0, 58, 6, 'R', 'L'); face(G.strip, c, 58.04, 5.25, 58.04, 5.4, 'R', 'L'); face(K.dark, c, 58.02, 0.05, 58.02, 0.5, 'R', 'L');
    }
    if (!stairGap(c).length) for (const f of tun(c) ? [-1] : [-1, 0]) { const w = f * c.hw(58) + (f ? 0.4 : 0), p = c.P(58.25, w); B.box(0.8, 5.2, 0.5, G.podium, p[0], 0, p[1], c.ang); } // pilasters on the podium wall
    for (const [e0, e1] of spans(c, [...stairGap(c), ...tw])) {
      face(G.podium, c, 57.7, 6, 57.7, 7.1, e0, e1); face(G.podium, c, 58, 6, 58, 7.1, e0, e1); face(G.podium, c, 57.7, 7.1, 58, 7.1, e0, e1);
      if (W(c, e1, 58) - W(c, e0, 58) > 0.05) solidR(c, 57.7, 58, e0, e1, 7.1, 5.4, e0 === 'L' && e1 === 'R' ? 0.3 : 0);
    }
    // L2
    const e2 = sf(18) - 0.3, e3 = sf(31.8) - 0.3;
    face(G.podium, c, TI[1].sB, 18, e2, 18, 'L', 'R'); face(M.standC, c, TI[1].sB, 17.4, e2, 17.4, 'L', 'R'); face(M.standC, c, e2, 17.4, e2, 18, 'L', 'R');
    floorR(c, TI[1].sB, e2, 'L', 'R', 18, 0.6);
    // L3, walled on its inner side (under the upper tier) except at the vomitories
    face(G.podium, c, TI[2].sC, 31.8, e3, 31.8, 'L', 'R'); face(M.standC, c, TI[2].sC, 31.2, e3, 31.2, 'L', 'R'); face(M.standC, c, e3, 31.2, e3, 31.8, 'L', 'R');
    floorR(c, TI[2].sC, e3, 'L', 'R', 31.8, 0.6);
    for (const [e0, e1] of spans(c, vomOf(c, 2) ? [[-HT, HT]] : [])) { face(M.standC, c, TI[2].sC, 31.2, TI[2].sC, TI[2].sof(TI[2].sC), e0, e1); solidR(c, TI[2].sC - 0.3, TI[2].sC, e0, e1, 33.2, 31.3, e0 === 'L' && e1 === 'R' ? 0.3 : 0); }
    // the outer edges of L2 and L3: concrete upstands, a light strip under each slab edge
    for (const [se, y] of [[e2, 18], [e3, 31.8]]) {
      for (const [e0, e1] of spans(c, tw)) { face(M.standC, c, se - 0.3, y, se - 0.3, y + 1.1, e0, e1); face(M.standC, c, se, y, se, y + 1.1, e0, e1); face(M.standC, c, se - 0.3, y + 1.1, se, y + 1.1, e0, e1);
        solidR(c, se - 0.3, se, e0, e1, y + 1.1, y - 0.5, e0 === 'L' && e1 === 'R' ? 0.3 : 0); }
      face(G.strip, c, se - 0.6, y - 0.62, se - 0.3, y - 0.62, 'L', 'R');
    }
    // ceiling lights: L1 under the middle tier and the L2 slab, L2 under the upper tier and the L3 slab, L3 under the upper tier
    for (const s of [27, 30.5]) face(G.strip, c, s - 0.15, TI[1].sof(s - 0.15) - 0.03, s + 0.15, TI[1].sof(s + 0.15) - 0.03, { r: -0.85 }, { r: 0.85 });
    for (const s of [37, 42]) face(G.strip, c, s - 0.15, TI[2].sof(s - 0.15) - 0.03, s + 0.15, TI[2].sof(s + 0.15) - 0.03, { r: -0.85 }, { r: 0.85 });
    face(G.strip, c, 41.9, 17.37, 42.1, 17.37, { r: -0.85 }, { r: 0.85 }); face(G.strip, c, 49.9, 31.17, 50.1, 31.17, { r: -0.85 }, { r: 0.85 });
    face(G.strip, c, 49.85, TI[2].sof(49.85) - 0.03, 50.15, TI[2].sof(50.15) - 0.03, { r: -0.85 }, { r: 0.85 });
    // rakers under the middle and upper tiers on the bay line, the columns that carry them
    for (const ti of [1, 2]) { const T = TI[ti], a = T.sW + 0.6, b = T.sB - 0.3; beam(M.standC, E0(c, a, T.sof(a) - 0.75), E0(c, b, T.sof(b) - 0.75), 0.7, 1.5); }
    for (const [s, y0] of [[25, 6], [31.5, 6], [40, 18]]) {
      const p = E0(c, s, 0), top = sofAt(s) - 1.4; B.box(0.9, top - y0, 0.9, M.standC, p[0], y0, p[2], c.ang);
      const [px, pz] = c.P(s, -c.hw(s)); B.solid(px, pz, 0.9, 0.9, c.ang, top, y0 - 1);
    }
  }

  // ---- the exoskeleton, the ribbon facade, the canopy over the podium ----
  const YF0 = 10, YF1 = 47, NFS = 8;
  for (const c of cells) {
    beam(G.steel, E0(c, sf(6), 6), E0(c, sf(55.5), 55.5), 1.2, 1.6);
    { const [px, pz] = c.P(sf(7), -c.hw(sf(7))); B.solid(px, pz, 1.4, 1.6, c.ang, 14, 0); }
    // the canopy at the foot of the ribbons, all round, lit underneath
    face(G.steel, c, sf(YF0) - 1.2, YF0, sf(YF0) + 2.2, YF0, 'L', 'R'); face(G.steel, c, sf(YF0) + 2.2, YF0, sf(YF0) + 2.2, YF0 + 0.5, 'L', 'R');
    face(G.strip, c, sf(YF0) + 1.6, YF0 - 0.03, sf(YF0) + 1.9, YF0 - 0.03, 'L', 'R');
    // four twisted ribbons a bay (the middle two left out where a tower's bridges pass)
    for (const f of [0.125, 0.375, 0.625, 0.875]) {
      if (tower(c) && (f === 0.375 || f === 0.625)) continue;
      const ph = (c.ci + f) / cells.length * PI * 2 * 6, amp = 0.75 + 0.6 * Math.sin(ph);
      let prev = null;
      for (let k = 0; k <= NFS; k++) {
        const y = YF0 + (YF1 - YF0) * k / NFS, s = sf(y), w = (2 * f - 1) * c.hw(s), al = amp * (1 - 2 * k / NFS) + 0.25;
        const p = c.P(s, w), dx = c.t[0] * Math.cos(al) + c.n[0] * Math.sin(al), dz = c.t[1] * Math.cos(al) + c.n[1] * Math.sin(al);
        const cur = [[p[0] - dx * 1.1, y, p[1] - dz * 1.1], [p[0] + dx * 1.1, y, p[1] + dz * 1.1]];
        if (prev) Q.quad(G.fin, prev[0], prev[1], cur[1], cur[0]);
        prev = cur;
      }
    }
  }

  // ---- the roof: a spoke wheel ----
  const RT = [sf(55.5), 55.5], RB = [sf(46.5), 46.5], IT = [4, 49], IB = [4, 43];
  const lerpY = (P0, P1, s) => P0[1] + (P1[1] - P0[1]) * (s - P0[0]) / (P1[0] - P0[0]);
  for (const c of cells) {
    for (const [P, sz, mat] of [[RT, 1.8, G.steel], [RB, 1.4, G.steel], [IT, 0.8, G.steel], [IB, 1.1, G.steel]]) beam(mat, c.V(P[0], -c.hw(P[0]) - 0.3, P[1]), c.V(P[0], c.hw(P[0]) + 0.3, P[1]), sz, sz);
    beam(G.steel, E0(c, RT[0], RT[1]), E0(c, IT[0], IT[1]), 0.4, 0.4); beam(G.steel, E0(c, RB[0], RB[1]), E0(c, IB[0], IB[1]), 0.45, 0.45);
    for (const s of [4, 18, 32, 46]) beam(G.steel, E0(c, s, lerpY(IB, RB, s)), E0(c, s, lerpY(IT, RT, s)), 0.25, 0.25);
    // the crown: metal cladding between the two outer rings
    face(M.clad, c, RB[0] + 0.6, RB[1], RT[0] + 0.8, RT[1], 'L', 'R');
    // the membrane: cushions between the lower spokes
    const NS = 4;
    for (let k = 0; k < NS; k++) {
      const sa = IB[0] + (RB[0] - IB[0]) * k / NS, sb = IB[0] + (RB[0] - IB[0]) * (k + 1) / NS, ya = lerpY(IB, RB, sa) + 0.3, yb = lerpY(IB, RB, sb) + 0.3, bulge = 0.7;
      Q.quad(G.membrane, c.V(sa, -c.hw(sa), ya), c.V(sa, 0, ya + bulge), c.V(sb, 0, yb + bulge), c.V(sb, -c.hw(sb), yb));
      Q.quad(G.membrane, c.V(sa, 0, ya + bulge), c.V(sa, c.hw(sa), ya), c.V(sb, c.hw(sb), yb), c.V(sb, 0, yb + bulge));
    }
    // the floodlight gantry under the inner ring: a catwalk, three lamp heads a bay aimed into the bowl
    face(MAT.darkAlu, c, 3.2, 42.2, 6.4, 42.2, 'L', 'R');
    const o = new THREE.Object3D();
    for (const f of [-0.6, 0, 0.6]) {
      const w = f * c.hw(5), p = c.V(5.2, w, 41.4), tgt = c.V(-58, w * 0.4, 0);
      o.position.set(...p); o.lookAt(...tgt); o.updateMatrix();
      const put = (g, mat, z) => { g.translate(0, 0, z); B.addM(g, mat, o.matrix); };
      put(new THREE.BoxGeometry(1.9, 1.1, 0.5), MAT.alu, 0); put(new THREE.PlaneGeometry(1.7, 0.9), G.flood, 0.26);
    }
  }
  // two big screens hung from the inner ring over the ends
  for (const c of cells.filter((c) => c.side && c.k === 3 && c.i === 1)) {
    const p = c.P(9, 0), ry = c.face; B.box(31, 13.4, 1.6, MAT.darkAlu, p[0], 28, p[1], ry);
    const [ox, oz] = rot(0, 0.82, ry); pic(B, M, 'escr', 30, 12.4, p[0] + ox, 34.7, p[1] + oz, ry, M.glowAtlas);
    for (const d of [-12, 12]) { const q = c.P(9, d); B.box(0.25, 2.6, 0.25, K.steel, q[0], 41.4, q[1]); }
  }

  // ---- the field: an apron, the running track, the turf with its markings, the goals, LED boards ----
  {
    const geo = (shape) => { const g = new THREE.ShapeGeometry(shape, 32); g.rotateX(-PI / 2); return g; };
    const wall = cells.map((c) => { const p = c.P(0, -c.hw(0)); return new THREE.Vector2(p[0], -p[1]); });
    B.add(geo(new THREE.Shape(wall)), G.apron, 0, 0.06, 0);
    const a = 42.195, stad = (r, P = new THREE.Shape()) => { P.moveTo(-a, -r); P.lineTo(a, -r); P.absarc(a, 0, r, -PI / 2, PI / 2, false); P.lineTo(-a, r); P.absarc(-a, 0, r, PI / 2, PI * 1.5, false); return P; };
    const ring = (r0, r1) => { const s = stad(r1); s.holes.push(stad(r0, new THREE.Path())); return s; };
    B.add(geo(ring(36.5, 47.2)), G.track, 0, 0.14, 0);
    for (let i = 0; i <= 8; i++) B.add(geo(ring(36.5 + i * 1.22, 36.56 + i * 1.22)), G.line, 0, 0.17, 0);
    const turf = geo(stad(36.5)), pp = turf.attributes.position, uv = turf.attributes.uv;
    for (let i = 0; i < pp.count; i++) uv.setXY(i, pp.getX(i) / 136.5, pp.getZ(i) / 136.5);
    B.add(turf, M.turf, 0, 0.14, 0);
    // walkable floors at the surfaces' own heights (the land under them is the building's base), so feet stand on the
    // turf, the track and the apron and do not sink into them: each rounded outline as strips across x
    const strips = (a, zh, r, y) => { B.floor(0, 0, 2 * a, 2 * (zh + r), 0, y, 0.4); // (thin: never a wall to anything below)
      for (let x = a, k = 1.5; x < a + r - 0.01; x += k) { const w = Math.min(k, a + r - x), m = x + w / 2 - a, h = zh + Math.sqrt(Math.max(0, r * r - m * m));
        for (const sx of [-1, 1]) B.floor(sx * (x + w / 2), 0, w, 2 * h, 0, y, 0.4); } };
    strips(Lx, Lz, R0, 0.06); // the apron, out to the pitch wall
    strips(a, 0, 47.2, 0.14); // the turf and the track
    const ln = (x, z, w, d) => B.box(w, 0.02, d, G.line, x, 0.16, z);
    ln(0, -34, 105.1, 0.12); ln(0, 34, 105.1, 0.12); ln(-52.5, 0, 0.12, 68); ln(52.5, 0, 0.12, 68); ln(0, 0, 0.12, 68);
    { const g = new THREE.RingGeometry(9.09, 9.21, 64); g.rotateX(-PI / 2); B.add(g, G.line, 0, 0.175, 0); }
    for (const sx of [-1, 1]) {
      const gx = sx * 52.5;
      ln(gx - sx * 8.25, -20.16, 16.5, 0.12); ln(gx - sx * 8.25, 20.16, 16.5, 0.12); ln(gx - sx * 16.5, 0, 0.12, 40.32);
      ln(gx - sx * 2.75, -9.16, 5.5, 0.12); ln(gx - sx * 2.75, 9.16, 5.5, 0.12); ln(gx - sx * 5.5, 0, 0.12, 18.32);
      B.cyl(0.12, 0.12, 0.02, G.line, gx - sx * 11, 0.16, 0, 12); B.cyl(0.12, 0.12, 0.02, G.line, 0, 0.16, 0, 12);
      for (const z of [-3.72, 3.72]) { B.cyl(0.06, 0.06, 2.44, G.line, gx, 0.14, z, 10); B.box(0.04, 2.3, 0.04, K.steel, gx + sx * 2, 0.14, z); boxR(B, 0.04, 0.04, 2.0, K.steel, gx + sx, 2.44, z, PI / 2); }
      B.box(0.12, 0.12, 7.56, G.line, gx, 2.44, 0); B.box(0.04, 0.04, 7.44, K.steel, gx + sx * 2, 2.42, 0);
      // LED boards behind the goal line and along the touchline
      B.box(0.25, 0.9, 50, MAT.darkAlu, sx * 62, 0.14, 0); Q.quad(G.led, [sx * 61.86, 0.25, 25 * sx], [sx * 61.86, 0.25, -25 * sx], [sx * 61.86, 0.98, -25 * sx], [sx * 61.86, 0.98, 25 * sx]);
      B.box(100, 0.9, 0.25, MAT.darkAlu, 0, 0.14, sx * 35.9); Q.quad(G.led, [-50 * sx, 0.25, sx * 35.76], [50 * sx, 0.25, sx * 35.76], [50 * sx, 0.98, sx * 35.76], [-50 * sx, 0.98, sx * 35.76]);
    }
  }

  // ---- the plaza, the grand stairs to the podium, lamp posts ----
  for (const c of cells) {
    face(G.podium, c, 58, 0.05, 104, 0.05, 'L', 'R');
    face(K.dark, c, 103.6, 0.07, 104, 0.07, 'L', 'R');
    floorR(c, 58, 104, 'L', 'R', 0.05, 0.3); // stand on the plaza's paving, not in it
    if (c.ci % 3 === 0) { const p = c.P(84, 0); B.cyl(0.14, 0.1, 9, K.steel, p[0], 0, p[1], 8); B.box(2.2, 0.22, 0.5, K.steel, p[0], 9, p[1], c.ang + PI / 2); B.box(2.0, 0.04, 0.36, G.strip, p[0], 8.98, p[1], c.ang + PI / 2); B.solid(p[0], p[1], 0.35, 0.35, 0, 9.2); }
  }
  for (const nm of ['N', 'S', 'E', 'W']) {
    const sc = cells.find((c) => c.name === nm), n = sc.n, mid = cells.filter((c) => c.name === nm), q = [(mid[0].q[0] + mid[mid.length - 1].q[0]) / 2, (mid[0].q[1] + mid[mid.length - 1].q[1]) / 2];
    const S = mk({ side: true, n, q, kk: 1, hw: () => STAIR[nm] / 2 }), WS = STAIR[nm], NR = 32, rise = 6 / NR, go = 0.3, run = NR * go;
    for (let i = 0; i < NR; i++) { const s0 = 58 + run - (i + 1) * go, pc = S.P((58 + s0 + go) / 2, 0); B.box(WS, (i + 1) * rise, s0 + go - 58, G.podium, pc[0], 0, pc[1], S.ang);
      if (i % 4 === 3) face(G.strip, S, s0 + go + 0.01, (i + 1) * rise - rise + 0.03, s0 + go + 0.01, (i + 1) * rise - rise + 0.08, { r: -0.97 }, { r: 0.97 }); } // a light in every fourth riser
    rampR(S, 58, 58 + run + go / 2, 'L', 'R', 6, 0, 1e4, { y0: 6, y1: 0, n: NR, u0: go, go }); // the slope through the middle of each tread (feet neither float at the back of a tread nor sink at its nosing)
    for (const sg of [-1, 1]) { // the cheek walls, stepping down
      for (const [a, b, h] of [[57.6, 58 + run * 0.5, 7.1], [58 + run * 0.5, 58 + run + 0.4, 4.2]]) {
        const p = S.P((a + b) / 2, sg * (WS / 2 + 0.6)); B.box(1.2, h, b - a, G.podium, p[0], 0, p[1], S.ang); B.solid(p[0], p[1], 1.2, b - a, S.ang, h);
      }
      const p = S.P(58 + run + 3, sg * (WS / 2 + 2.5)); B.cyl(0.18, 0.12, 12, K.steel, p[0], 0, p[1], 8); B.box(0.7, 0.9, 0.7, G.strip, p[0], 12, p[1]); B.solid(p[0], p[1], 0.4, 0.4, 0, 13);
    }
    // the name over the north and south fronts
    if (nm === 'N' || nm === 'S') { const p = S.P(sf(14) + 1.6, 0), ry = S.ang; B.box(66, 8.8, 1.0, MAT.darkAlu, p[0], 10.6, p[1], ry); const [ox, oz] = rot(0, 0.52, ry); pic(B, M, 'signG', 64, 8, p[0] + ox, 15, p[1] + oz, ry, M.glowAtlas); }
  }

  // ---- the ramp towers: a helical ramp round a concrete core, from the podium to L2 and L3, bridges to each ----
  for (const c of cells.filter(tower)) {
    const r0 = 3.6, r1 = 11, rc = 58.2 + r1, C = [c.q[0] + c.n[0] * (R0 + rc), c.q[1] + c.n[1] * (R0 + rc)], a0 = Math.atan2(-c.n[1], -c.n[0]), dir = 1;
    const legs = [[6, 18], [18, 31.8]], top = 37.6, at = (r, a) => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)];
    const radA = (a) => PI / 2 - a, tanA = (a) => -a; // box angles whose local z runs along the radius / the tangent at angle a
    B.cyl(r0, r0, top + 1, M.standC, C[0], 0, C[1], 32); B.cyl(r1 + 1.4, r1 + 1.4, 0.6, M.standC, C[0], top, C[1], 48); B.cyl(r1 + 1.5, r1 + 1.5, 0.12, G.strip, C[0], top - 0.12, C[1], 48);
    B.cyl(r1 + 0.3, r1 + 0.3, 6, G.podium, C[0], 0, C[1], 48); // the plinth, level with the podium
    const near = (a) => { let d = (a - a0) % (PI * 2); if (d < 0) d += PI * 2; return Math.min(d, PI * 2 - d); };
    for (const [y0, y1] of legs) {
      const S2 = PI * 4, N = 80;
      B.helix(C[0], C[1], 3.0, r1, a0, dir, S2, y0, y1, 0.45);
      for (let i = 0; i < N; i++) {
        const aa = a0 + dir * S2 * i / N, ab = a0 + dir * S2 * (i + 1) / N, ya = y0 + (y1 - y0) * i / N, yb = y0 + (y1 - y0) * (i + 1) / N;
        const V = (r, a, y) => { const p = at(r, a); return [p[0], y, p[1]]; };
        Q.quad(G.podium, V(r0, aa, ya), V(r1, aa, ya), V(r1, ab, yb), V(r0, ab, yb));
        Q.quad(M.standC, V(r0, aa, ya - 0.45), V(r1 + 0.3, aa, ya - 0.45), V(r1 + 0.3, ab, yb - 0.45), V(r0, ab, yb - 0.45));
        const opening = (Math.abs(ya - y0) < 1.2 || Math.abs(ya - y1) < 1.2) && near((aa + ab) / 2) < 0.16;
        if (!opening) { // the parapet, with a light strip along its inner face
          Q.quad(M.standC, V(r1, aa, ya), V(r1, ab, yb), V(r1, ab, yb + 1.1), V(r1, aa, ya + 1.1)); Q.quad(M.standC, V(r1 + 0.3, aa, ya - 0.45), V(r1 + 0.3, ab, yb - 0.45), V(r1 + 0.3, ab, yb + 1.1), V(r1 + 0.3, aa, ya + 1.1));
          Q.quad(M.standC, V(r1, aa, ya + 1.1), V(r1 + 0.3, aa, ya + 1.1), V(r1 + 0.3, ab, yb + 1.1), V(r1, ab, yb + 1.1));
          Q.quad(G.strip, V(r1 - 0.02, aa, ya + 0.85), V(r1 - 0.02, ab, yb + 0.85), V(r1 - 0.02, ab, yb + 0.95), V(r1 - 0.02, aa, ya + 0.95));
        } else Q.quad(M.standC, V(r1 + 0.3, aa, ya - 0.45), V(r1 + 0.3, ab, yb - 0.45), V(r1 + 0.3, ab, yb), V(r1 + 0.3, aa, ya));
      }
    }
    // walls for the walker: a ring round the ramp, open at the three levels on the bridge side; the core; a wall
    // under the first turn behind the way in; a landing and a stop at the top
    for (let k = 0; k < 24; k++) {
      const a = a0 + k * PI * 2 / 24, p = at(r1 + 0.15, a), ln = 2 * (r1 + 0.15) * Math.sin(PI / 24) + 0.25, ang = radA(a);
      const cuts = k === 0 ? [6, 18, 31.8] : [];
      let lo = -1e4; for (const y of cuts) { B.solid(p[0], p[1], ln, 0.3, ang, y + 0.02, lo); lo = y + 2.6; } B.solid(p[0], p[1], ln, 0.3, ang, top, lo);
    }
    for (const a of [0, PI / 4]) B.solid(C[0], C[1], 2 * 2.7, 2 * 2.7, a, top);
    { const a = a0 - dir * 0.3, pa = at((r0 + r1) / 2 - 0.3, a), ang = radA(a); B.solid(pa[0], pa[1], 0.3, r1 - 3.0, ang, 6 + 6 * (PI * 2 - 0.3) / (PI * 2) - 0.6, 4);
      Q.quad(M.standC, (() => { const p = at(r0, a); return [p[0], 6, p[1]]; })(), (() => { const p = at(r1, a); return [p[0], 6, p[1]]; })(), (() => { const p = at(r1, a); return [p[0], 11.3, p[1]]; })(), (() => { const p = at(r0, a); return [p[0], 11.3, p[1]]; })()); }
    { const a = a0 + dir * 0.32, pa = at((r0 + r1) / 2 - 0.3, a), ang = radA(a); B.solid(pa[0], pa[1], 0.3, r1 - 3.0, ang, 33, 31.4);
      const pl = at((r0 + r1) / 2 - 0.3, a0 + dir * 0.16); B.floor(pl[0], pl[1], r1 - 3.0, 2.0, tanA(a0 + dir * 0.16), 31.8, 0.5);
      const V = (r, aa, y) => { const p = at(r, aa); return [p[0], y, p[1]]; }; Q.quad(G.podium, V(r0, a0, 31.8), V(r1, a0, 31.8), V(r1, a, 31.8), V(r0, a, 31.8));
      Q.quad(M.standC, V(r0, a, 31.35), V(r1, a, 31.35), V(r1, a, 32.9), V(r0, a, 32.9)); }
    for (const a of [0, PI / 4]) { B.floor(C[0], C[1], 2 * r1 * 0.95, 2 * r1 * 0.42, a, 6, 1e4); B.floor(C[0], C[1], 2 * r1 * 0.42, 2 * r1 * 0.95, a, 6, 1e4); }
    // bridges from the tower to the podium, L2 and L3
    for (const [y, s0] of [[6, 57.6], [18, sf(18) - 0.6], [31.8, sf(31.8) - 0.6]]) {
      const s1 = 58.2 + 0.6; floorR(c, s0, s1, -1.6, 1.6, y, y === 6 ? 1e4 : 0.6);
      if (y > 6) { face(G.podium, c, s0, y, s1, y, -1.6, 1.6); face(M.standC, c, s0, y - 0.45, s1, y - 0.45, -1.6, 1.6);
        for (const sg of [-1, 1]) { wallS(M.standC, c, sg * 1.6, s0, s1, y - 0.45, y + 1.1); const [px, pz] = c.P((s0 + 58.15) / 2, sg * 1.75); B.solid(px, pz, 0.3, (58.15 - s0) * c.kk, c.ang, y + 1.1, y - 0.5); } }
    }
    ctx.colliders.push({ ...(() => { const [x, z] = B.toWorld(C[0], C[1]); return { x, z }; })(), r: r1 + 0.5, top: A_BY + top + 1, walk: false });
  }

  // ---- zones: the concourses are rooms for the camera (the sides whole, each corner in three) ----
  const groups = [];
  for (let i = 0; i < cells.length;) { const c = cells[i], n = c.side ? c.k : [4, 5, 4][c.i < 4 ? 0 : c.i < 9 ? 1 : 2]; groups.push(cells.slice(i, i + n)); i += n; }
  for (const gr of groups) for (const [s0, s1, base, ceil, cam] of [[TI[0].sB, sf(6), 6, 13.4, 5], [TI[1].sB, sf(18) - 0.3, 18, 25.9, 4.5], [TI[2].sC, sf(31.8) - 0.3, 31.8, 34.9, 3.2]]) {
    const c0 = gr[0], c1 = gr[gr.length - 1], nx = c0.n[0] + c1.n[0], nz = c0.n[1] + c1.n[1], l = Math.hypot(nx, nz), n = [nx / l, nz / l], t = [-n[1], n[0]];
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const c of gr) for (const s of [s0, s1]) for (const w of [-c.hw(s), c.hw(s)]) { const p = c.P(s, w), a = p[0] * t[0] + p[1] * t[1], b = p[0] * n[0] + p[1] * n[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    { const cm = gr[Math.floor(gr.length / 2)], p = cm.P(s0, 0), b = p[0] * n[0] + p[1] * n[1]; b0 = Math.max(b0, b - 1.5); }
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
    B.zone(t[0] * am + n[0] * bm, t[1] * am + n[1] * bm, a1 - a0, b1 - b0, ceil, Math.atan2(n[0], n[1]), 'The Concourse', cam, base);
  }

  // ---- seats to sit on: rows either side of three aisles of the main (north) stand (the crowd leaves them free) ----
  const sitFree = new Set();
  {
    const N = cells.filter((c) => c.name === 'N');
    for (const i of [2, 5, 8]) for (const [ti, rows] of [[0, [1, 4, 7, 14, 17, 20]], [1, [1, 4, 9]], [2, [1, 4, 7, 12, 17, 21]]]) {
      const T = TI[ti];
      // the three seats either side of the aisle, taken from the seats as laid, so a sitter lands on a seat
      for (const j of rows) { const ra = seatsAt.get(ti + '|' + j + '|' + N[i].ci) || [], rb = seatsAt.get(ti + '|' + j + '|' + N[i - 1].ci) || [];
        for (const [x, z, y] of [...ra.slice(0, 3), ...rb.slice(-3)]) { B.seat(x, z, y + 0.44, N[i].face, 'chair'); sitFree.add(x.toFixed(2) + ',' + z.toFixed(2)); } }
    }
  }

  Q.flush(B);
  {
    const geo = seatGeometry(), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide });
    const o = new THREE.Object3D(), col = new THREE.Color(); let total = 0;
    for (const [, list] of seatInst) {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, ry, c], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        const k = 0.9 + hash(x, z) * 0.14; m.setColorAt(i, col.copy(c).multiplyScalar(k)); });
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = false; m.receiveShadow = true;
      B.plain(m); total += list.length;
    }
    console.log('[arena] stadium seats', total, 'in', seatInst.size, 'instanced meshes');
    // the crowd: about two thirds full, in the stands' own groups so each is culled on its own
    let fans = 0;
    for (const [, list] of seatInst) { const m = crowd(list.filter(([x, , z]) => !sitFree.has(x.toFixed(2) + ',' + z.toFixed(2))).map(([x, y, z, ry]) => [x, y, z, ry]), { fill: 0.66, seed: 3 }); B.plain(m); fans += m.count; }
    console.log('[arena] crowd', fans);
  }
  // the rover and the lander keep out of the bowl
  for (const x of [-60, 0, 60]) { const [wx, wz] = B.toWorld(x, 0); ctx.colliders.push({ x: wx, z: wz, r: 126, top: A_BY + 60, walk: false }); }
  const sp2 = new THREE.SpotLight(0xfff0dc, 40000, 600, 0.9, 0.7, 2); sp2.position.set(0, 200, 0); sp2.target.position.set(0, 0, 0); B.group.add(sp2, sp2.target); ctx.lamps.push({ light: sp2, day: 10000, night: 40000 });
  const g = B.done(); noShadow(g, [M.seat, M.glaze, G.line, G.track, G.apron, M.turf]); count(g);
}
