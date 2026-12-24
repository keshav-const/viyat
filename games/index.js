// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The games and the journal, together: R on foot plays what is here (cricket on the Ground, penalties on the Grand
// Arena's pitch, the quiz at a place), J opens the journal of tasks. While a game is on it has the camera and the keys.
import { createCricket } from './cricket.js';
import { createPenalties } from './penalties.js';
import { createQuiz } from './quiz.js';
import { createTasks } from '../tasks.js';

export function createGames({ toast }) {
  const tasks = createTasks({ toast });
  const onTask = (id) => tasks.tick(id);
  const cricket = createCricket({ toast, onTask });
  const pens = createPenalties({ toast, onTask });
  const quiz = createQuiz({ toast, onTask, onRight: () => tasks.right() });
  const idle = { fwd: 0, side: 0, turn: 0, strafe: 0, up: false, down: false, run: false, jump: false, boost: false, dragging: false };

  // what R would do here, as a label (or null)
  function here(s, poi) {
    if (!s || !s.st || s.st.phase !== 'walk') return null;
    if (cricket.canPlay(s)) return ['cricket', 'Bat at the crease · R'];
    if (pens.canPlay(s)) return ['pens', 'Take penalties · R'];
    if (poi && quiz.has(poi.name)) return ['quiz', `${poi.name}: quiz · R`];
    return null;
  }
  function play(s, poi) {
    if (cricket.active || pens.active || quiz.active) return;
    const h = here(s, poi);
    if (!h) { if (poi && poi.name === 'The Grand Arena') toast('Walk down onto the pitch to take penalties', { ms: 2600 }); else toast('Nothing to play here · R works on the Ground, the Grand Arena pitch and at places with a quiz', { ms: 3200 }); return; }
    if (h[0] === 'cricket') cricket.start(s); else if (h[0] === 'pens') pens.start(s); else quiz.start(poi.name);
  }
  // the on-screen button for R (for touch screens and as a hint)
  const btn = document.createElement('button'); btn.type = 'button'; btn.hidden = true; btn.className = 'play-btn';
  btn.addEventListener('click', () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' })); btn.blur(); });
  const jbtn = document.createElement('button'); jbtn.type = 'button'; jbtn.textContent = 'Tasks · J'; jbtn.addEventListener('click', () => { tasks.toggle(); jbtn.blur(); });
  const bar = document.getElementById('w-actions'); if (bar) { bar.insertBefore(btn, bar.firstChild); bar.append(jbtn); }
  let lastLabel = null;
  function hud(s, poi) {
    const h = here(s, poi), label = h && !(cricket.active || pens.active || quiz.active) ? h[1] : null;
    if (label !== lastLabel) { lastLabel = label; btn.hidden = !label; if (label) btn.textContent = label; }
    if (poi) tasks.visit(poi.name);
  }
  return {
    tasks, play, hud, idle, here,
    frame(dt, s) { if (cricket.active) cricket.frame(dt, s); if (pens.active) pens.frame(dt, s); },
    leave() { cricket.stop(); pens.stop(); quiz.stop(); }, // leaving the surface ends any game
    get active() { return cricket.active || pens.active; }, // the ones that take the camera
    get busy() { return cricket.active || pens.active || quiz.active; },
  };
}
