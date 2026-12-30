// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Tasks: things to do on every world and between them, ticked off as you do them and kept in this browser. J opens
// the journal. Places are ticked by walking into them; the games and quizzes tick their own.
import { ach, add } from './achievements.js';

const TASKS = [
  ['technova', 'Technova', [
    ['visit:The Workshop', 'Walk into the Workshop'], ['visit:Antenna mast', 'Find the antenna mast'], ['visit:The Foundry', 'Visit the Foundry'], ['visit:The Launch Tower', 'Walk out to the Launch Tower'],
    ['quiz:The Workshop', 'Get 4 of 5 in the Workshop picture quiz'], ['quiz:Antenna mast', 'Get 4 of 5 in the computers quiz at the mast'],
    ['parts1', 'Build a model at the Workshop parts bench'], ['parts3', 'Build all three models at the parts bench']]],
  ['ekatva', 'Ekatva', [
    ['visit:The Fort', 'Climb up to the Fort'], ['visit:The river', 'Walk down to the river'], ['ford', 'Cross the river at a ford'], ['visit:Russet forest', 'Wander into the Russet forest'], ['visit:The Amphitheatre', 'Stand in the Amphitheatre'], ['visit:The Stepwell', 'Find the Stepwell'],
    ['quiz:The Fort', 'Get 4 of 5 in the Fort picture quiz'], ['quiz:The Amphitheatre', 'Get 4 of 5 in the film quiz at the Amphitheatre'],
    ['archery1', 'Shoot an end on the Fort\'s archery range'], ['archery10', 'Hit the middle of the gold (a ten)'], ['archery50', 'Score 50 or more at archery']]],
  ['arena', 'The Arena', [
    ['bat', 'Bat an innings at the Ground'], ['visit:The Courts', 'Walk onto the tennis Courts'], ['six', 'Hit a six'], ['thirty', 'Score 30 in an innings'], ['hof', 'Get lettered on the Hall of Fame'],
    ['pens5', 'Score all five penalties in the Grand Arena'], ['pens8', 'Score 8 in one shootout'], ['quiz:The Pavilion', 'Get 4 of 5 in the Pavilion cricket quiz']]],
  ['cosmos', 'Cosmos', [
    ['visit:The Observatory', 'Go inside the Observatory'], ['visit:The Great Telescope', 'Reach the Great Telescope'], ['visit:The Array', 'Walk among the Array'], ['visit:The Sundial', 'Find the great Sundial'],
    ['quiz:The Observatory', 'Get 4 of 5 in the Observatory sky quiz'], ['quiz:The Great Telescope', 'Get 4 of 5 in the deep-sky quiz'],
    ['gaze1', 'Find a constellation through the telescope'], ['gaze350', 'Score 350 or more in a night of stargazing']]],
  [null, 'Between the worlds', [
    ['worlds', 'Land on all four worlds'], ['trivia10', 'Answer 10 quiz questions right'], ['stars', "Find the maker's initials among the stars"], ['credits', 'Find out who made all this'],
    ['rally1', 'Finish a rover rally (R while driving)'], ['rally4', 'Finish the rover rally on all four worlds'], ['ghost', 'Beat your own ghost in a rover rally'],
    ['rings1', 'Fly a jetpack ring course'], ['rings4', 'Fly the ring course on all four worlds']]],
];
const ALL = TASKS.flatMap(([, , l]) => l.map(([id]) => id));
const NAME = Object.fromEntries(TASKS.flatMap(([, , l]) => l));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('viyat-tasks-' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('viyat-tasks-' + k, JSON.stringify(v)); } catch {} };

export function createTasks({ toast }) {
  const done = new Set(load('done', [])), worlds = new Set(load('worlds', []));
  let right = load('right', 0);
  const hear = []; let section = null, foot = null; // hear: whatever wants every report (missions.js); section: drawn above the tasks
  const el = document.createElement('aside'); el.id = 'journal'; el.hidden = true; el.setAttribute('aria-label', 'Tasks');
  document.body.append(el);
  function draw() {
    el.textContent = '';
    const head = document.createElement('div'); head.className = 'jn-head';
    head.innerHTML = `<span class="mono dim small">Journal<span class="kb-only"> · J</span></span><b class="mono"></b>`; head.querySelector('b').textContent = `${done.size} / ${ALL.length}`;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'jn-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', () => toggle(false)); head.append(x);
    el.append(head);
    const bar = document.createElement('div'); bar.className = 'jn-bar'; bar.innerHTML = '<i></i>'; bar.firstChild.style.width = `${done.size / ALL.length * 100}%`; el.append(bar);
    if (section) section(el); // the missions (missions.js)
    for (const [, title, list] of TASKS) {
      const h = document.createElement('h4'); h.className = 'mono small'; h.textContent = `${title} · ${list.filter(([id]) => done.has(id)).length}/${list.length}`; el.append(h);
      const ul = document.createElement('ul');
      for (const [id, text] of list) { const li = document.createElement('li'); li.className = done.has(id) ? 'done' : ''; li.textContent = text;
        if (id === 'worlds' && !done.has(id)) li.textContent += ` (${worlds.size}/4)`; if (id === 'trivia10' && !done.has(id)) li.textContent += ` (${Math.min(right, 10)}/10)`; ul.append(li); }
      el.append(ul);
    }
    if (foot) foot(el); // the achievements (achievements.js)
    const tip = document.createElement('p'); tip.className = 'mono dim small'; tip.innerHTML = '<span class="kb-only">R at a place: its game or quiz.</span><span class="tc-only">At a place, the amber button plays its game or quiz.</span> Places tick themselves when you walk in.'; el.append(tip);
    if (done.size === ALL.length) { const p = document.createElement('p'); p.className = 'serif jn-all'; p.textContent = 'Everything done. Keshav Laddha thanks you for exploring Viyat.'; el.append(p); }
  }
  function tick(id) {
    for (const f of hear) f(id); // every report, even of a task done before (a mission may want it again)
    if (!NAME[id] || done.has(id)) return; done.add(id); save('done', [...done]);
    toast(`Task done · ${NAME[id]} (${done.size}/${ALL.length})`, { keep: true, ms: 3600 }); if (done.size === ALL.length) ach('all');
    if (!el.hidden) draw();
  }
  function toggle(on = el.hidden) { el.hidden = !on; if (on) draw(); }
  return {
    tick, toggle,
    on(f) { hear.push(f); }, set section(f) { section = f; }, set foot(f) { foot = f; }, redraw() { if (!el.hidden) draw(); },
    visit(name) { if (/ford/i.test(name)) tick('ford'); tick('visit:' + name); },
    arrive(key) { if (!['technova', 'ekatva', 'arena', 'cosmos'].includes(key) || worlds.has(key)) return; worlds.add(key); save('worlds', [...worlds]); if (worlds.size >= 4) tick('worlds'); if (!el.hidden) draw(); },
    right() { right++; save('right', right); add('quiz'); if (right >= 10) tick('trivia10'); },
    get open() { return !el.hidden; }, get count() { return done.size; }, get total() { return ALL.length; },
  };
}
