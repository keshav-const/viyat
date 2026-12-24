// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The quizzes at the places: five questions, four answers each, fifteen seconds a question. Picture quizzes ask what
// a photograph shows (the fort's forts, the Workshop's engineering, the Observatory's sky), the others are trivia in
// the place's theme (Open Trivia DB). Keys 1-4 or a click to answer; the best score at each place is kept.
import { pictures, triviaList } from '../content.js';
import { records } from './records.js';
import { makeSound } from './kit.js';

// the quiz at each place: a picture quiz of a theme, or trivia from a category
export const QUIZ = {
  'The Fort': { pic: 'fort', title: 'Forts and palaces', ask: 'Which is this?' },
  'The river': { cat: 10, title: 'Books' },
  'Russet forest': { cat: 20, title: 'Mythology' },
  'The Amphitheatre': { cat: 11, title: 'Film' },
  'The Pavilion': { pic: 'cricket', title: 'Cricket', ask: 'Who or what is this?' },
  'The Workshop': { pic: 'eng', title: 'Great engineering', ask: 'What is this?' },
  'Antenna mast': { cat: 18, title: 'Computers' },
  'The Foundry': { cat: 28, title: 'Vehicles' },
  'The Observatory': { pic: 'sky', title: 'The sky', ask: 'What is this?' },
  'The Great Telescope': { pic: 'deep', title: 'Deep sky', ask: 'What is this?' },
  'The Array': { cat: 17, title: 'Science and nature' },
};
const N = 5, TIME = 15;
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function createQuiz({ toast, onTask = () => {}, onRight = () => {} }) {
  const sound = makeSound();
  const el = document.createElement('aside'); el.id = 'quiz'; el.hidden = true; el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="qz-in"><div class="qz-head"><span class="mono dim small qz-k"></span><span class="mono small qz-n"></span></div>
    <div class="qz-pic" hidden><img alt=""></div><h3 class="serif qz-q"></h3><div class="qz-opts"></div><div class="qz-time"><i></i></div>
    <div class="qz-end" hidden><h2 class="serif qz-end-t"></h2><p class="mono small qz-end-s"></p><div class="ck-end-b"><button type="button" class="qz-again">Again · R</button><button type="button" class="qz-leave">Leave · Esc</button></div></div>
    <p class="mono dim small qz-src"></p></div>`;
  document.body.append(el);
  const $ = (c) => el.querySelector(c);
  let st = null, timer = 0;

  async function start(place) {
    const def = QUIZ[place]; if (!def) return false;
    st = { place, def, i: 0, right: 0, qs: null, locked: true, t0: 0 };
    el.hidden = false; $('.qz-end').hidden = true; $('.qz-k').textContent = `${place} · ${def.title}`; $('.qz-q').textContent = 'Fetching questions…'; $('.qz-opts').textContent = ''; $('.qz-pic').hidden = true;
    $('.qz-src').textContent = def.pic ? 'Pictures and names from Wikipedia' : 'Questions from Open Trivia DB';
    document.body.classList.add('playing');
    try {
      if (def.pic) {
        const items = await pictures(def.pic);
        if (items.length < 4) throw new Error('few');
        st.qs = items.slice(0, N).map((it) => ({ q: def.ask, img: it.img, a: it.title, wrong: shuffle(items.filter((o) => o !== it)).slice(0, 3).map((o) => o.title) }));
      } else {
        const list = await triviaList(def.cat);
        if (list.length < 3) throw new Error('few');
        st.qs = list.slice(0, N);
      }
    } catch { if (st && st.place === place) { stop(); toast('The quiz needs a connection · try again in a moment', { ms: 3200 }); } return false; }
    if (!st || st.place !== place) return false;
    ask(); return true;
  }
  function ask() {
    const q = st.qs[st.i]; st.locked = false; st.t0 = performance.now();
    $('.qz-n').textContent = `${st.i + 1} of ${st.qs.length} · ${st.right} right`;
    $('.qz-q').textContent = q.q;
    const pic = $('.qz-pic'); pic.hidden = !q.img; if (q.img) pic.querySelector('img').src = q.img;
    const box = $('.qz-opts'); box.textContent = '';
    shuffle([q.a, ...q.wrong]).forEach((o, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'qz-opt'; b.dataset.ok = o === q.a ? '1' : ''; b.innerHTML = `<kbd>${k + 1}</kbd>`; b.append(document.createTextNode(o)); b.addEventListener('click', () => answer(b)); box.append(b); });
    cancelAnimationFrame(timer); const tick = () => { if (!st || st.locked) return; const k = (performance.now() - st.t0) / 1000 / TIME; $('.qz-time i').style.width = `${Math.max(0, 1 - k) * 100}%`; if (k >= 1) answer(null); else timer = requestAnimationFrame(tick); }; tick();
  }
  function answer(b) {
    if (!st || st.locked) return; st.locked = true;
    const ok = b && b.dataset.ok === '1';
    for (const o of el.querySelectorAll('.qz-opt')) { if (o.dataset.ok === '1') o.classList.add('right'); else if (o === b) o.classList.add('wrong'); o.disabled = true; }
    if (ok) { st.right++; onRight(); } sound(ok ? 'right' : 'wrong');
    setTimeout(() => { if (!st) return; st.i++; if (st.i < st.qs.length) ask(); else end(); }, ok ? 900 : 1700);
  }
  function end() {
    const n = st.qs.length, best = records.quizBest(st.place); records.setQuiz(st.place, st.right);
    if (st.right >= 4) onTask('quiz:' + st.place);
    $('.qz-end').hidden = false; $('.qz-opts').textContent = ''; $('.qz-pic').hidden = true; $('.qz-q').textContent = '';
    $('.qz-end-t').textContent = `${st.right} of ${n}`;
    $('.qz-end-s').textContent = st.right > best ? (best ? `A new best here (was ${best})` : 'Your first score here') : `Best here: ${best} of ${n}`;
    st.over = true;
  }
  function stop() { st = null; cancelAnimationFrame(timer); el.hidden = true; document.body.classList.remove('playing'); }
  $('.qz-again').addEventListener('click', () => st && start(st.place));
  $('.qz-leave').addEventListener('click', stop);
  addEventListener('keydown', (e) => {
    if (!st || ['Slash', 'F1', 'KeyN', 'KeyL'].includes(e.code)) return; e.stopImmediatePropagation(); e.preventDefault();
    if (e.code === 'Escape') stop();
    else if (/^Digit[1-4]$/.test(e.code) || /^Numpad[1-4]$/.test(e.code)) { const b = el.querySelectorAll('.qz-opt')[+e.code.slice(-1) - 1]; if (b) answer(b); }
    else if (e.code === 'KeyR' && st.over) start(st.place);
  }, true);
  return { start, stop, get active() { return !!st; }, has: (place) => !!QUIZ[place] };
}
