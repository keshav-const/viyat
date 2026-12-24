// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The maker's marks. A browser game ships its code to whoever plays it, so none of this can stop a determined copy;
// what it does is make the authorship visible everywhere a copy would show it: the console, the page's metadata,
// the star at the centre of the system, the boards in the worlds, a credits screen, and his initials in the sky.
import * as THREE from 'three';
import { MAKER, MAKER_HANDLE, subscribe, current, trivia, ago, lead } from './content.js';

const URL_GH = `https://github.com/${MAKER_HANDLE}`;
// "Viyat · Keshav Laddha · keshav-const", spelled out as character codes so a find-and-replace on the name misses it
const SIG = [86, 105, 121, 97, 116, 32, 183, 32, 75, 101, 115, 104, 97, 118, 32, 76, 97, 100, 100, 104, 97, 32, 183, 32, 107, 101, 115, 104, 97, 118, 45, 99, 111, 110, 115, 116];
export const signature = () => String.fromCharCode(...SIG);

// ---------- the console ----------
export function banner() {
  const big = 'font: 600 22px Georgia, serif; color: #FFB200; padding: 6px 0;';
  const small = 'font: 12px monospace; color: #B8B6B0;';
  console.log(`%cViyat%c\n${signature()}\nA small planetary system, every world and building made by hand in code.\n${URL_GH}`, big, small);
  Object.defineProperty(window, 'viyat', { value: Object.freeze({ maker: MAKER, github: URL_GH, credits: () => openCredits() }), configurable: false });
}

// ---------- the page's metadata: author, description, a humans line ----------
export function stamp() {
  const meta = (name, content) => { let m = document.querySelector(`meta[name="${name}"]`); if (!m) { m = document.createElement('meta'); m.name = name; document.head.append(m); } m.content = content; };
  meta('author', MAKER);
  meta('creator', `${MAKER} (${MAKER_HANDLE})`);
  meta('generator', signature());
  document.documentElement.dataset.maker = MAKER_HANDLE;
  document.head.append(document.createComment(` ${signature()} · ${URL_GH} `));
}

// ---------- the star: the centre of the system is the maker ----------
export function starCard() {
  const card = document.getElementById('star-card'); if (!card) return;
  const dd = card.querySelectorAll('dd');
  if (dd[0]) dd[0].textContent = `The maker of Viyat. Every world, building and line of this system was made by ${MAKER}.`;
  if (dd[2]) { dd[2].textContent = ''; const a = document.createElement('a'); a.href = URL_GH; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `github.com/${MAKER_HANDLE}`; dd[2].append(a); }
  if (dd[1]) subscribe('github', (f) => {
    const it = f.items[0];
    dd[1].textContent = it ? `Last pushed to ${it.title}${it.lang ? ` (${it.lang})` : ''}, ${ago(it.date)}.` : 'Building, somewhere on Earth.';
  });
}

// ---------- Luna's shelves: something to read, watch, look up at and remember, from the live feeds ----------
export function lunaShelves() {
  const panel = document.getElementById('luna-panel'); if (!panel) return;
  const rows = [...panel.querySelectorAll('.row')].filter((r) => /you supply/.test(r.textContent));
  const shelves = [['From the shelf', 'books'], ['On screen', 'screen'], ['In the sky', 'sky'], ['On this day', 'onthisday']];
  rows.forEach((row, i) => {
    const [label, key] = shelves[i] || []; if (!label) return;
    row.children[0].textContent = label;
    const v = row.children[1];
    subscribe(key, (f) => { const it = f.items[f.i % f.items.length]; v.textContent = !it ? '…' : key === 'onthisday' ? `${it.title}: ${lead(it.text, 120)}` : it.title; v.title = it ? lead(it.text, 300) : ''; });
  });
}

// ---------- a question on arriving at a world, its answer a little later ----------
export function arrivalTrivia(world, toast) {
  trivia(world).then((q) => {
    if (!q) return;
    setTimeout(() => toast(`Question · ${q.q}`, { keep: true, ms: 9000 }), 2500);
    setTimeout(() => toast(`Answer · ${q.a}`, { keep: true, ms: 6000 }), 11500);
  });
}

export const INITIALS_DIR = new THREE.Vector3(0.42, 0.38, -0.82).normalize();
// ---------- his initials among the stars: a K and an L, a little brighter than the field round them ----------
export function initials(sky, R = 1.5e6) {
  const K = [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [2, 3], [3, 4], [2, 1], [3, 0]];
  const L = [[5, 0], [5, 1], [5, 2], [5, 3], [5, 4], [6, 0], [7, 0], [8, 0]];
  const dir = INITIALS_DIR;
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, dir);
  const step = 0.016, pos = [], col = [], line = [];
  const at = ([x, y]) => dir.clone().addScaledVector(right, (x - 4) * step).addScaledVector(up, (y - 2) * step).normalize().multiplyScalar(R);
  for (const p of [...K, ...L]) { const v = at(p); pos.push(v.x, v.y, v.z); col.push(1.0, 0.92, 0.78); }
  // faint lines join them, as a star chart would
  const strokes = [[[0, 0], [0, 4]], [[0, 2], [3, 4]], [[0, 2], [3, 0]], [[5, 4], [5, 0]], [[5, 0], [8, 0]]];
  for (const [a, b] of strokes) { const A = at(a).multiplyScalar(0.999), B = at(b).multiplyScalar(0.999); line.push(A.x, A.y, A.z, B.x, B.y, B.z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x8a7a5a, transparent: true, opacity: 0.18, depthWrite: false }));
  pts.name = lines.name = 'maker-initials';
  sky.add(pts, lines);
}

// ---------- credits: type his name anywhere, or press the line in the help sheet ----------
let creditsEl = null;
let onCredits = () => {};
export function openCredits() {
  onCredits();
  if (!creditsEl) {
    creditsEl = document.createElement('aside'); creditsEl.id = 'credits'; creditsEl.setAttribute('role', 'dialog'); creditsEl.setAttribute('aria-label', 'Credits');
    creditsEl.innerHTML = `<div class="cr-in"><span class="mono dim small">Viyat · credits</span><h2 class="serif"></h2><p class="serif cr-what"></p>
      <dl class="mono small"><dt>Design, worlds, code</dt><dd class="cr-maker"></dd><dt>Elsewhere</dt><dd><a class="cr-gh" target="_blank" rel="noopener"></a></dd>
      <dt>Read live from</dt><dd>Wikipedia · Spaceflight News API · Launch Library 2 · Open Trivia DB · GitHub</dd><dt>Built on</dt><dd>three.js · three-mesh-bvh</dd></dl>
      <p class="mono dim small cr-hint">His initials are written in the stars. Esc to close.</p><button type="button" class="cr-x">Close</button></div>`;
    creditsEl.querySelector('h2').textContent = MAKER;
    creditsEl.querySelector('.cr-what').textContent = 'Made this whole system by hand: the star, the four worlds, every fort, hangar, ground and telescope on them, and the ship that flies between them.';
    creditsEl.querySelector('.cr-maker').textContent = `${MAKER} (${MAKER_HANDLE})`;
    const a = creditsEl.querySelector('.cr-gh'); a.href = URL_GH; a.textContent = `github.com/${MAKER_HANDLE}`;
    creditsEl.querySelector('.cr-x').addEventListener('click', closeCredits);
    creditsEl.addEventListener('click', (e) => { if (e.target === creditsEl) closeCredits(); });
    document.body.append(creditsEl);
  }
  creditsEl.hidden = false;
}
function closeCredits() { if (creditsEl) creditsEl.hidden = true; }
// K does nothing in the game, so once K is pressed the next letters of his name are kept from the game (for a moment
// each): typing the name never moves you, scans or boards anything
export function creditsKeys() {
  const word = 'keshav'; let typed = '', last = 0;
  addEventListener('keydown', (e) => {
    if (creditsEl && !creditsEl.hidden) { if (e.code === 'Escape') closeCredits(); e.stopImmediatePropagation(); return; }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (!e.key || e.key.length !== 1) return;
    const ch = e.key.toLowerCase(), now = performance.now();
    if (typed && now - last > 1500) typed = '';
    if (word.startsWith(typed + ch)) {
      typed += ch; last = now;
      if (typed.length > 1) { e.stopImmediatePropagation(); e.preventDefault(); } // E S H A V after a K: not the game's
      if (typed === word) { typed = ''; openCredits(); }
    } else typed = ch === 'k' ? 'k' : '';
  }, true);
}

export function installMaker({ sky, toast, onCredits: oc }) {
  if (oc) onCredits = oc;
  banner(); stamp(); starCard(); lunaShelves(); creditsKeys();
  if (sky) initials(sky);
  // found: the view held on the initials (within about 4 degrees) for a second and a half
  let held = 0, lastT = 0; const _f = new THREE.Vector3();
  const gaze = (camera) => { const now = performance.now(), dt = Math.min(0.2, (now - lastT) / 1000); lastT = now; camera.getWorldDirection(_f); held = _f.dot(INITIALS_DIR) > 0.9975 ? held + dt : 0; if (held > 1.5) { held = -1e9; toast('Found · his initials, written in the stars', { keep: true, ms: 3500 }); return true; } return false; };
  return { arrivalTrivia: (world) => arrivalTrivia(world, toast), current, gaze };
}
