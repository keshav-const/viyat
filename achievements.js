// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Achievements: badges for doing something well or doing a lot of it, apart from the journal's tasks. Any module can
// call ach(id) (a feat) or add(id, n) (a running total, kept across visits); both work before the list is set up.
// They are kept in this browser and shown at the foot of the journal.
const LIST = [
  ['soft', 'Featherlight', 'Touch the lander down at under half a metre a second'],
  ['tour', 'Grand tour', 'Land on all four worlds in one visit, without reloading'],
  ['splash', 'Splashdown', 'Float the rover on open water'],
  ['flat', 'Flat out', 'Drive the rover at 70 km/h'],
  ['fumes', 'Running on fumes', 'Fly the jetpack until its tank is empty'],
  ['walk', 'Long walk', 'Walk 5 km on foot, all told', 5000],
  ['drive', 'Road trip', 'Drive 25 km in the rover, all told', 25000],
  ['beacons', 'Trail of lights', 'Plant 10 beacons', 10],
  ['places', 'Wanderer', 'Find 15 different named places', 15],
  ['night', 'Night shift', 'Take a photo after dark'],
  ['moons', 'Two moons', 'Photograph two moons in one frame'],
  ['fifty', 'Half-century', 'Score 50 in one innings'],
  ['sixes', 'Hat-trick of sixes', 'Hit three sixes in one innings'],
  ['golds', 'Three in the gold', 'Shoot three tens in one round of archery'],
  ['tenpens', 'Double figures', 'Score 10 goals in one penalty shootout'],
  ['hopper', 'Star-hopper', 'Find five constellations in one night'],
  ['quiz', 'Quiz master', 'Answer 25 quiz questions right', 25],
  ['missions', 'Mission specialist', 'Complete every mission'],
  ['all', 'Completionist', 'Tick off every task in the journal'],
];
const BY = Object.fromEntries(LIST.map((a) => [a[0], a]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('viyat-ach-' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('viyat-ach-' + k, JSON.stringify(v)); } catch {} };

const got = new Map(Object.entries(load('got', {}))); // id → when (ms)
const tot = load('tot', {}); // running totals
const sets = Object.fromEntries(Object.entries(load('sets', {})).map(([k, v]) => [k, new Set(v)])); // distinct things seen
let toast = null, redraw = null, saveT = 0;
const early = []; // feats before setup, toasted once it is

export const achCount = () => got.size, achTotal = LIST.length;
export function ach(id) {
  if (!BY[id] || got.has(id)) return;
  got.set(id, Date.now()); save('got', Object.fromEntries(got));
  if (toast) announce(id); else early.push(id);
  if (redraw) redraw();
}
function announce(id) {
  toast(`Achievement · ${BY[id][1]} · ${BY[id][2]} (${got.size}/${LIST.length})`, { keep: true, ms: 4800 });
}
// a running total: kept every few seconds (distances add up every frame)
export function add(id, n = 1) {
  tot[id] = (tot[id] || 0) + n;
  const now = performance.now(); if (n >= 1 || now - saveT > 4000) { saveT = now; save('tot', tot); }
  const goal = BY[id] && BY[id][3]; if (goal && tot[id] >= goal) ach(id);
}
// one more of a kind (a place found): counts toward id once per name
export function seen(id, name) {
  const s = sets[id] || (sets[id] = new Set()); if (s.has(name)) return; s.add(name);
  save('sets', Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, [...v]])));
  tot[id] = s.size; save('tot', tot); const goal = BY[id] && BY[id][3]; if (goal && s.size >= goal) ach(id);
}

// set up once the HUD exists: toasts, the journal's section, and the per-frame watch on the surface
export function installAchievements({ toast: t, tasks }) {
  toast = t; for (const id of early.splice(0)) announce(id);
  redraw = () => tasks.redraw();
  tasks.on((id) => { if (id.startsWith('visit:')) seen('places', id.slice(6)); });
  tasks.foot = (el) => {
    const h = document.createElement('h4'); h.className = 'mono small'; h.textContent = `Achievements · ${got.size}/${LIST.length}`; el.append(h);
    const ul = document.createElement('ul'); ul.className = 'ach-list';
    for (const [id, name, text, goal] of LIST) {
      const li = document.createElement('li'); li.className = got.has(id) ? 'done' : '';
      const b = document.createElement('b'); b.textContent = name; const s = document.createElement('span'); s.textContent = text;
      if (goal && !got.has(id)) { const v = tot[id] || 0; s.textContent += goal >= 1000 ? ` (${(v / 1000).toFixed(1)} of ${goal / 1000} km)` : ` (${Math.min(v, goal)}/${goal})`; }
      li.append(b, s); ul.append(li);
    }
    el.append(ul);
  };
  // the surface, every frame: distances on foot and by rover, top speed
  let last = null, lastPhase = null;
  return {
    frame(s) {
      const st = s && s.st; if (!st || (st.phase !== 'walk' && st.phase !== 'drive')) { last = null; return; }
      const h = s.here;
      if (last && lastPhase === st.phase) { const d = Math.hypot(h.x - last.x, h.z - last.z); if (d > 0.001 && d < 8) add(st.phase === 'walk' ? 'walk' : 'drive', d); }
      last = { x: h.x, z: h.z }; lastPhase = st.phase;
      if (st.phase === 'drive' && s.rover && Math.abs(s.rover.speed) * 3.6 >= 70) ach('flat');
    },
  };
}
