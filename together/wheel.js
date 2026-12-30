// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The emote wheel: hold Z (or tap Emotes on a touch screen) and a ring of gestures and quick phrases opens round the
// middle of the screen; point at one and let go (or click it, or press its number). A tap of Z still waves.
// A phrase is said aloud on every friend's screen and comes with a fitting gesture.
export const ITEMS = [
  { id: 'wave', label: 'Wave', gesture: 'wave' },
  { id: 'cheer', label: 'Cheer', gesture: 'cheer' },
  { id: 'point', label: 'Point', gesture: 'point' },
  { id: 'thumbs', label: 'Thumbs up', gesture: 'thumbs' },
  { id: 'bow', label: 'Bow', gesture: 'bow' },
  { id: 'here', label: 'Over here!', say: 'Over here!', gesture: 'wave' },
  { id: 'follow', label: 'Follow me', say: 'Follow me!', gesture: 'point' },
  { id: 'look', label: 'Look at this!', say: 'Look at this!', gesture: 'point' },
  { id: 'wait', label: 'Wait for me', say: 'Wait for me!', gesture: 'wave' },
  { id: 'nice', label: 'Nice one!', say: 'Nice one!', gesture: 'thumbs' },
  { id: 'race', label: 'Race you?', say: 'Race you?', gesture: 'cheer' },
  { id: 'bye', label: 'See you!', say: 'See you later!', gesture: 'wave' },
];
export const BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function createWheel(onPick) {
  const el = document.createElement('div'); el.id = 'tg-wheel'; el.hidden = true; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Gestures and phrases');
  const N = ITEMS.length, R = 150;
  el.innerHTML = '<div class="tw-hub mono small">Gestures · phrases<span>let go to choose</span></div>';
  ITEMS.forEach((it, i) => {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2, b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'menuitem'); b.className = it.say ? 'tw-say' : 'tw-act';
    b.style.transform = `translate(calc(${(Math.cos(a) * R).toFixed(1)}px - 50%), calc(${(Math.sin(a) * R).toFixed(1)}px - 50%))`;
    b.innerHTML = `<i class="mono">${i < 9 ? i + 1 : i === 9 ? 0 : ''}</i>`; b.append(it.label);
    b.addEventListener('pointerenter', () => mark(i)); b.addEventListener('click', () => pick(i));
    el.append(b);
  });
  document.body.append(el);
  const btns = [...el.querySelectorAll('button')];
  let sel = -1, open = false;
  function mark(i) { sel = i; btns.forEach((b, k) => b.classList.toggle('on', k === i)); }
  function show() { if (open) return; open = true; el.hidden = false; mark(-1); }
  function hide() { open = false; el.hidden = true; }
  function pick(i) { const it = ITEMS[i]; hide(); if (it) onPick(it); }
  // pointing: the slot in the direction of the pointer from the middle (beyond a small dead zone)
  addEventListener('pointermove', (e) => {
    if (!open) return; const dx = e.clientX - innerWidth / 2, dy = e.clientY - innerHeight / 2; if (Math.hypot(dx, dy) < 50) { mark(-1); return; }
    const a = (Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2); mark(Math.round(a / (Math.PI * 2) * N) % N);
  });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'Escape') { e.stopImmediatePropagation(); hide(); return; }
    const m = /^Digit(\d)$/.exec(e.code); if (m) { e.preventDefault(); e.stopImmediatePropagation(); const d = +m[1]; pick(d === 0 ? 9 : d - 1); }
  }, true);
  return {
    show, hide, get open() { return open; },
    // Z let go: choose what is pointed at; if nothing, leave it open for a click
    release() { if (open && sel >= 0) pick(sel); },
  };
}
