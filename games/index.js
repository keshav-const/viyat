// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The games and the journal, together: R on foot plays what is here (cricket on the Ground, penalties on the Grand
// Arena's pitch, the quiz at a place, the jetpack rings at their pad; in the rover, the rally), J opens the journal of
// tasks. While a game is on it has the camera and the keys (the timed courses leave both to the normal controls).
import { createCricket } from './cricket.js';
import { createPenalties } from './penalties.js';
import { createQuiz, QUIZ } from './quiz.js';
import { createStars } from './stars.js';
import { createArchery } from './archery.js';
import { createParts } from './parts.js';
import { createRally } from './rally.js';
import { createRings } from './rings.js';
import { createTasks } from '../tasks.js';
import { createTouchBar } from './touchbar.js';

export function createGames({ toast }) {
  const tasks = createTasks({ toast });
  const onTask = (id) => tasks.tick(id);
  const cricket = createCricket({ toast, onTask });
  const pens = createPenalties({ toast, onTask });
  const quiz = createQuiz({ toast, onTask, onRight: () => tasks.right() });
  // the games kept at a place (R there plays it, or offers a choice when the place has a quiz too)
  const stars = createStars({ toast, onTask }), archery = createArchery({ toast, onTask }), parts = createParts({ toast, onTask });
  const AT = { 'The Observatory': [stars, 'Stargazing'], 'The Great Telescope': [stars, 'Stargazing'], 'The Fort': [archery, 'Archery'], 'The Workshop': [parts, 'Rover-parts bench'] }, mine = [stars, archery, parts];
  // the timed courses (rover rally, jetpack rings): played with the normal controls and camera, so not in mine
  const rally = createRally({ toast, onTask, blocked: () => tasks.open }), rings = createRings({ toast, onTask, blocked: () => tasks.open }), courses = [rally, rings];
  createTouchBar({ cricket, pens, quiz, stars, archery, parts, rally, rings }); // the buttons and gestures a touch screen needs in the games
  const idle = { fwd: 0, side: 0, turn: 0, strafe: 0, up: false, down: false, run: false, jump: false, boost: false, dragging: false };

  // what R would do here, as a label (or null)
  function here(s, poi) {
    if (!s || !s.st) return null;
    const c = rally.here(s) || rings.here(s); if (c) return c;
    if (s.st.phase !== 'walk') return null;
    if (cricket.canPlay(s)) return ['cricket', 'Bat at the crease · R'];
    if (pens.canPlay(s)) return ['pens', 'Take penalties · R'];
    if (poi && AT[poi.name]) return ['place', `${poi.name}: ${AT[poi.name][1]}${quiz.has(poi.name) ? ' or quiz' : ''} · R`];
    if (poi && quiz.has(poi.name)) return ['quiz', `${poi.name}: quiz · R`];
    return null;
  }
  function play(s, poi) {
    if (cricket.active || pens.active || quiz.active || mine.some((g) => g.active) || courses.some((g) => g.active) || picks) return;
    const h = here(s, poi);
    if (h && h[0] === 'rally-walk') { toast('Get in the rover (E), then press R for the rally', { ms: 2600 }); return; }
    if (h && h[0] === 'rings') { rings.start(s); return; }
    if (!h) { if (poi && poi.name === 'The Grand Arena') toast('Walk down onto the pitch to take penalties', { ms: 2600 }); else toast('Nothing to play here · R works on the Ground, the Grand Arena pitch and at places with a quiz', { ms: 3200 }); return; }
    if (h[0] === 'place') { const [g, label] = AT[poi.name], go = () => g.start(s, poi.name);
      if (quiz.has(poi.name)) choose(poi.name, [[label, go], [`Quiz · ${QUIZ[poi.name].title}`, () => quiz.start(poi.name)]]); else go(); return; }
    if (h[0] === 'cricket') cricket.start(s); else if (h[0] === 'pens') pens.start(s); else quiz.start(poi.name);
  }
  // a small chooser: 1, 2 or a click picks, Esc closes
  let picks = null;
  const pick = document.createElement('div'); pick.id = 'g-pick'; pick.hidden = true; document.body.append(pick);
  if (!document.getElementById('g-pick-css')) { const c = document.createElement('style'); c.id = 'g-pick-css'; c.textContent = `#g-pick { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 13; background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); border-left: 2px solid var(--amber, #FFB200); padding: 12px 14px; display: grid; gap: 8px; min-width: 260px; }
#g-pick[hidden] { display: none; } #g-pick button { text-align: left; } #g-pick kbd { font: 11px 'JetBrains Mono', monospace; color: var(--amber, #FFB200); margin-right: 8px; }`; document.head.append(c); }
  function choose(title, opts) {
    picks = opts; pick.textContent = ''; const h = document.createElement('span'); h.className = 'mono dim small'; h.textContent = `${title} · what to play`; pick.append(h);
    opts.forEach(([label, fn], i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd>${i + 1}</kbd>`; b.append(label); b.addEventListener('click', () => { closePick(); fn(); }); pick.append(b); });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'mono small'; x.textContent = 'Not now · Esc'; x.addEventListener('click', closePick); pick.append(x); pick.hidden = false;
  }
  function closePick() { picks = null; pick.hidden = true; }
  addEventListener('keydown', (e) => {
    if (!picks) return; const n = /^(Digit|Numpad)[1-9]$/.test(e.code) ? +e.code.slice(-1) : 0;
    if (n && picks[n - 1]) { e.preventDefault(); e.stopImmediatePropagation(); const fn = picks[n - 1][1]; closePick(); fn(); }
    else if (e.code === 'Escape' || e.code === 'KeyR') { e.preventDefault(); e.stopImmediatePropagation(); closePick(); }
  }, true);
  // the on-screen button for R (for touch screens and as a hint)
  const btn = document.createElement('button'); btn.type = 'button'; btn.hidden = true; btn.className = 'play-btn';
  btn.addEventListener('click', () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' })); btn.blur(); });
  const jbtn = document.createElement('button'); jbtn.type = 'button'; jbtn.textContent = 'Tasks · J'; jbtn.addEventListener('click', () => { tasks.toggle(); jbtn.blur(); });
  const bar = document.getElementById('w-actions'); if (bar) { bar.insertBefore(btn, bar.firstChild); bar.append(jbtn); }
  let lastLabel = null;
  function hud(s, poi) {
    const h = here(s, poi), label = h && !(cricket.active || pens.active || quiz.active || mine.some((g) => g.active)) ? h[1] : null;
    if (picks && !h) closePick(); // walked away
    if (label !== lastLabel) { lastLabel = label; btn.hidden = !label; if (label) btn.textContent = label; }
    if (poi) tasks.visit(poi.name);
  }
  return {
    tasks, play, hud, idle, here, padOf: (k) => rings.pad(k),
    // start one game directly (a head-to-head's shared start): the same as R where it is played
    startKind(kind, s) { closePick(); if (kind === 'cricket') cricket.start(s); else if (kind === 'pens') pens.start(s); else if (kind === 'archery') archery.start(s, 'The Fort'); else if (kind === 'rings') rings.start(s); else if (kind === 'rally') rally.start(s); },
    frame(dt, s) { if (cricket.active) cricket.frame(dt, s); if (pens.active) pens.frame(dt, s); for (const g of mine) if (g.active) g.frame(dt, s); for (const g of courses) g.frame(dt, s);
      document.body.classList.toggle('racing', courses.some((g) => g.active)); }, // a run on a course keeps the screen to the essentials
    leave() { cricket.stop(); pens.stop(); quiz.stop(); for (const g of mine) g.stop(); for (const g of courses) g.leave(); closePick(); }, // leaving the surface ends any game
    get active() { return cricket.active || pens.active || mine.some((g) => g.active); }, // the ones that take the camera
    get busy() { return cricket.active || pens.active || quiz.active || mine.some((g) => g.active) || courses.some((g) => g.active); },
  };
}
