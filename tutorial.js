// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The tutorial: six short cards the first time you board (skip it, or come back to it from the help sheet). Enter or
// → for the next card, ← for the last, Esc to skip. While it is open the game's keys wait.
const STEPS = [
  ['Welcome to Viyat', 'A small planetary system made by hand in code. Fly between four worlds, land on them, walk, drive, and play. This takes a minute; skip it if you know your way.', []],
  ['Flying', 'Click a world (or its marker) to set a course and the ship flies there. Or fly yourself:', [['W S', 'throttle'], ['A D', 'turn'], ['↑ ↓ or drag', 'pitch'], ['1 – 4', 'speed: manoeuvre to warp'], ['Esc', 'cancel the course']]],
  ['Landing', 'In orbit round a world, land on it. The lander comes down by itself; take over any time.', [['G', 'land (in orbit)'], ['Shift', 'settle onto the ground'], ['E', 'step outside'], ['T', 'leave the planet']]],
  ['On foot', 'Every world has places to find: their names float over them (M hides the labels).', [['W A S D', 'walk · Shift runs'], ['Space', 'jump · again: jetpack'], ['E', 'drive the rover · board the lander'], ['Q', 'scan what is in view'], ['C', 'first or third person']]],
  ['Things to do', 'Cricket on the Ground and penalties in the Grand Arena (both on The Arena), a quiz at most places, a journal of tasks, and a short mission on each world that Luna guides you through.', [['R', 'play what is here'], ['J', 'the journal: tasks and missions'], ['I', 'read more about the place you are at']]],
  ['Any time', 'The help sheet has every key, and you can change them there.', [['?', 'every key · change keys'], ['N', 'sound: vacuum, ambience, music, off'], ['L', 'Luna, your companion'], ['P', 'graphics level']]],
];

// the same cards on a touch screen: buttons and gestures instead of keys
const TOUCH = [
  null,
  ['Flying', 'Tap a world (or its marker) to set a course and the ship flies there. Or fly yourself:', [['Left thumb', 'steer: a stick appears under it'], ['Throttle', 'slide it up and down; it stays put'], ['Brake · Roll', 'the round buttons'], ['Speed', 'manoeuvre to warp, top left'], ['Cancel course', 'top right']]],
  ['Landing', 'In orbit round a world, land on it. The lander comes down by itself; move the stick to take over any time.', [['Land', 'the amber button, in orbit'], ['Down', 'hold it to settle onto the ground'], ['Step out', 'the amber button once down'], ['··· › Leave the planet', 'back to orbit']]],
  ['On foot', 'Every world has places to find: their names float over them.', [['Left thumb', 'walk · Sprint runs'], ['Jump', 'again in the air: jetpack'], ['Drag', 'look round'], ['Amber button', 'get in the rover · board the lander · play'], ['··· › Scan', 'what is in view']]],
  ['Things to do', 'Cricket on the Ground and penalties in the Grand Arena (both on The Arena), a quiz at most places, a journal of tasks, and a short mission on each world that Luna guides you through.', [['Amber button', 'play what is here'], ['··· › Tasks', 'the journal: tasks and missions'], ['The place card', 'read more about where you are']]],
  ['Any time', 'Everything else is in the ··· menu, top right.', [['Help', 'every gesture and button'], ['Sound · Graphics', 'vacuum to music · lighter or richer'], ['Luna', 'your companion'], ['Tonight in the sky', 'the real sky from Earth']]],
];
const touch = () => document.body.classList.contains('touch');

export function createTutorial({ onClose = () => {} } = {}) {
  const el = document.createElement('aside'); el.id = 'tutorial'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tut-t');
  el.innerHTML = `<div class="tut-in"><div class="tut-top"><span class="mono dim small tut-n"></span><button type="button" class="tut-skip mono small">Skip tutorial</button></div>
    <h2 class="serif" id="tut-t"></h2><p class="serif tut-p"></p><dl class="tut-keys mono"></dl>
    <div class="tut-foot"><div class="tut-dots"></div><button type="button" class="tut-back">Back</button><button type="button" class="tut-next">Next</button></div></div>`;
  document.body.append(el);
  const $ = (c) => el.querySelector(c);
  let i = 0;
  function draw() {
    const [t, p, keys] = (touch() && TOUCH[i]) || STEPS[i];
    $('.tut-n').textContent = `${i + 1} of ${STEPS.length}`; $('#tut-t').textContent = t; $('.tut-p').textContent = p;
    const dl = $('.tut-keys'); dl.textContent = ''; for (const [k, v] of keys) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
    dl.hidden = !keys.length;
    $('.tut-back').disabled = i === 0; $('.tut-next').textContent = i === STEPS.length - 1 ? 'Start' : 'Next';
    const dots = $('.tut-dots'); dots.textContent = ''; STEPS.forEach((_, k) => { const d = document.createElement('i'); if (k === i) d.className = 'on'; dots.append(d); });
  }
  function open(from = 0) { i = from; draw(); el.hidden = false; setTimeout(() => $('.tut-next').focus(), 30); }
  function close() { if (el.hidden) return; el.hidden = true; try { localStorage.setItem('viyat-tut-start', '1'); } catch {} onClose(); }
  const go = (d) => { if (i + d >= STEPS.length) return close(); i = Math.max(0, i + d); draw(); };
  $('.tut-next').addEventListener('click', () => go(1)); $('.tut-back').addEventListener('click', () => go(-1)); $('.tut-skip').addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (el.hidden) return; e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(); } else if (e.code === 'ArrowRight' || e.code === 'Enter') { e.preventDefault(); go(1); } else if (e.code === 'ArrowLeft') { e.preventDefault(); go(-1); }
  }, true);
  const seen = () => { try { return !!localStorage.getItem('viyat-tut-start'); } catch { return true; } };
  return { open, close, firstTime() { if (!seen()) open(0); }, get isOpen() { return !el.hidden; } };
}
