// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// What the games remember, in this browser: the innings being played (for the scoreboards), the last one, the Hall of
// Fame (the five best innings at the Ground, lettered on the Pavilion's honours boards), quiz bests and your name.
const K = 'viyat-rec-';
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(K + k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch {} };
const subs = new Set();
const emit = () => subs.forEach((cb) => { try { cb(); } catch (e) { console.error(e); } });

export const records = {
  live: null, // { runs, wkts, balls, extras, last, target, batter, speed } while an innings is on
  get last() { return load('last', null); },
  get hall() { return load('hall', []); }, // [{ name, runs, balls, sixes, date }] best first
  get name() { return load('name', ''); },
  set name(v) { save('name', String(v).slice(0, 14)); },
  best() { const h = this.hall; return h.length ? h[0] : null; },
  // would this innings be lettered?
  qualifies(runs) { const h = this.hall; return runs > 0 && (h.length < 5 || runs > h[h.length - 1].runs); },
  setLive(s) { this.live = s; emit(); },
  finish(inn, name) { // the innings is over: keep it as the last, and letter it if it is good enough
    save('last', inn); this.live = null;
    let lettered = false;
    if (name && this.qualifies(inn.runs)) {
      const h = this.hall; h.push({ name: name.toUpperCase(), runs: inn.runs, balls: inn.balls, sixes: inn.sixes, date: new Date().toISOString().slice(0, 10) });
      h.sort((a, b) => b.runs - a.runs || a.balls - b.balls); save('hall', h.slice(0, 5)); lettered = h.slice(0, 5).some((e) => e.runs === inn.runs && e.name === name.toUpperCase());
    }
    emit(); return lettered;
  },
  // penalties in the Grand Arena: the shootout being taken, and the best (most goals, then the longest run of goals)
  pens: null, // { goals, taken, of, streak, last } while a shootout is on
  setPens(p) { this.pens = p; emit(); },
  get pensBest() { return load('pens', null); },
  finishPens(r) { const b = load('pens', null); const better = !b || r.goals > b.goals || (r.goals === b.goals && r.streak > b.streak); if (better) save('pens', { ...r, name: (this.name || 'YOU').toUpperCase(), date: new Date().toISOString().slice(0, 10) }); this.pens = null; emit(); return better; },
  quizBest(id) { return load('quiz', {})[id] || 0; },
  setQuiz(id, score) { const q = load('quiz', {}); if (score > (q[id] || 0)) { q[id] = score; save('quiz', q); } },
  // stargazing, the rover-parts bench and archery: the best of each ({ v, name, date }); low: a time, where less is better
  gameBest(id) { return load('games', {})[id] || null; },
  setGameBest(id, v, low = false) { const g = load('games', {}), b = g[id]; const better = !b || (low ? v < b.v : v > b.v); if (better) { g[id] = { v, name: (this.name || 'YOU').toUpperCase(), date: new Date().toISOString().slice(0, 10) }; save('games', g); emit(); } return better; },
  // the rover rally's ghost: the best run on each world ({ t, splits, frames: [t, x, y, z, yaw, pitch, roll] × n at 10 Hz })
  ghost(id) { return load('ghost-' + id, null); },
  setGhost(id, g) { save('ghost-' + id, g); },
  onChange(cb) { subs.add(cb); return () => subs.delete(cb); },
};
