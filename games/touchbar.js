// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The games on a touch screen. The games read the keyboard and the pointer; this adds what a finger cannot do
// through those alone, without the games having to know:
//  - a column of buttons on the right for the keys a game needs (leave, hint, rotate, lofted shot, switch hands,
//    restart and quit on a timed course), and one line saying how to play by touch;
//  - a finger put down on a game counts as the pointer moving there first (a mouse is always somewhere; a finger
//    only once it lands), so aiming where you touch works in cricket, penalties and archery;
//  - a pinch on the stargazing view is turned into the wheel it zooms with.
const key = (code, type = 'keydown', extra = {}) => dispatchEvent(new KeyboardEvent(type, { code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true, ...extra }));
const tap = (code, extra) => { key(code, 'keydown', extra); setTimeout(() => key(code, 'keyup', extra), 60); };

export function createTouchBar(G) {
  // G: { cricket, pens, quiz, stars, archery, parts, rally, rings }
  const bar = document.createElement('div'); bar.id = 'g-touch'; bar.hidden = true;
  const hint = document.createElement('div'); hint.id = 'g-touch-hint'; hint.className = 'mono'; hint.hidden = true;
  document.body.append(bar, hint);
  const B = (label, onDown, onUp) => ({ label, onDown, onUp });
  const hold = (label, code) => B(label, () => key(code), () => key(code, 'keyup'));
  const press = (label, code, extra) => B(label, () => tap(code, extra));
  const leave = press('Leave', 'Escape');
  // what each game gets: [buttons, the line]
  function layout() {
    if (G.cricket.active) return ['cricket', [hold('Lofted', 'ShiftLeft'), press('Switch hand', 'KeyX'), leave], 'Tap where you want to hit it, as the ball arrives · hold Lofted to hit it in the air'];
    if (G.pens.active) return ['pens', [leave], 'Touch where to aim · hold to build power · let go to shoot'];
    if (G.archery.active) return ['archery', [leave], 'Touch and hold to draw · slide to aim · let go to loose'];
    if (G.stars.active) return ['stars', [press('Hint', 'Space'), leave], 'Drag the sky · pinch to zoom · find the named constellation'];
    if (G.parts.active) return ['parts', [press('Rotate ⟲', 'KeyR', { shiftKey: true }), press('Rotate ⟳', 'KeyR'), leave], 'Drag a part onto the model · rotate it with the buttons'];
    if (G.quiz.active) return ['quiz', [leave], ''];
    if (G.rally.active) return ['rally', [press('Restart', 'KeyR'), press('Quit', 'Escape')], ''];
    if (G.rings.active) return ['rings', [press('Restart', 'KeyR'), press('Quit', 'Escape')], ''];
    return null;
  }
  let sig = '';
  function draw() {
    const touch = document.body.classList.contains('touch');
    const L = touch ? layout() : null;
    // a game's own how-to-play card has the screen while it shows; its finish card has its own buttons
    const covered = !!document.querySelector('.gamehud:not([hidden]) .tut:not([hidden]), .gamehud:not([hidden]) .ck-end:not([hidden]), #quiz .qz-end:not([hidden])');
    const s = L && !covered ? L[0] : '';
    if (s === sig) return; sig = s;
    bar.hidden = hint.hidden = !s; bar.classList.toggle('course', s === 'rally' || s === 'rings'); if (!s) { bar.textContent = ''; return; } // (a course keeps the stick and the round buttons: its buttons go top left)
    bar.replaceChildren(...L[1].map((b) => {
      const el = document.createElement('button'); el.type = 'button'; el.textContent = b.label;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch {} b.onDown(); });
      const up = () => { if (!el.classList.contains('on')) return; el.classList.remove('on'); b.onUp && b.onUp(); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
      return el;
    }));
    hint.textContent = L[2]; hint.hidden = !L[2];
  }
  setInterval(draw, 150);

  // a finger landing on a game moves the pointer there first
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !(e.target instanceof Element)) return;
    const hud = e.target.closest('.gamehud'); if (!hud || G.stars.active || e.target.closest('button, input, form, .tut, .ck-end')) return; // (the sky is dragged, not aimed at)
    e.target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: 'mouse', buttons: 1, isPrimary: true }));
  }, true);

  // two fingers on the stargazing view: a pinch, given to it as the wheel; the drag under the first finger ends
  const fingers = new Map(); let pinch = null, synth = false;
  const starsHud = (t) => t instanceof Element && G.stars.active && t.closest('.gamehud') && !t.closest('button, .tut, .ck-end');
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !starsHud(e.target)) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY, e.target]);
    if (fingers.size === 2) {
      e.stopImmediatePropagation(); const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), hud: e.target.closest('.gamehud') };
      const [id0, f0] = [...fingers.entries()][0]; synth = true; f0[2].dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: f0[0], clientY: f0[1], pointerId: id0, pointerType: 'touch' })); synth = false;
    }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return; const f = fingers.get(e.pointerId); f[0] = e.clientX; f[1] = e.clientY;
    if (!pinch) return; e.stopImmediatePropagation();
    if (fingers.size < 2) return; const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    pinch.hud.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: (pinch.d - d) * 2.5, clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }));
    pinch.d = d;
  }, true);
  const lift = (e) => { if (synth || !fingers.has(e.pointerId)) return; fingers.delete(e.pointerId); if (pinch) { e.stopImmediatePropagation(); if (!fingers.size) pinch = null; } };
  addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true);
  return { draw };
}
