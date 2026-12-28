// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Pieces the games share: a first-time tutorial panel, a player figure, and a few short synthesised sounds.
import { makePerson, KITS } from './people.js';

// a figure (kept for anything that still asks for one): a person from people.js in whites with a cap in col
export function figure(col, suitCol = 0xf3f0e6) { return makePerson({ ...KITS.fielder, shirt: suitCol, pants: suitCol, hatCol: col }).g; }

// ---------- a first-time tutorial for a game ----------
// A few short steps on a panel over the game, shown the first time (a flag in localStorage), with Back, Next and
// "Got it"; the "?" button in the game's HUD (or H) brings it back. The game asks isOpen to stay paused while it shows.
const CSS = `
.gamehud .tut { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(460px, 92vw); background: var(--console, #111214); border: 1px solid var(--rule, #3A3B3D); border-left: 2px solid var(--amber, #FFB200); padding: 18px 22px 16px; cursor: default; z-index: 3; box-shadow: 0 12px 40px rgba(0,0,0,0.5); }
.gamehud .tut[hidden], .gamehud .tut-q[hidden] { display: none; }
.gamehud .tut h2 { margin: 6px 0 8px; font-weight: 400; font-size: 30px; color: #fff; }
.gamehud .tut p { margin: 0 0 6px; color: var(--ink, #E8E6E1); font-size: 13px; line-height: 1.55; }
.gamehud .tut kbd { font: 11px 'JetBrains Mono', monospace; color: var(--amber, #FFB200); border: 1px solid var(--rule, #3A3B3D); padding: 1px 6px; margin: 0 1px; white-space: nowrap; }
.gamehud .tut .tut-n { display: flex; justify-content: space-between; align-items: center; color: var(--dim, #B8B6B0); }
.gamehud .tut .tut-dots { display: flex; gap: 5px; } .gamehud .tut .tut-dots i { width: 7px; height: 7px; border: 1px solid var(--dim, #B8B6B0); } .gamehud .tut .tut-dots i.on { background: var(--amber, #FFB200); border-color: var(--amber, #FFB200); }
.gamehud .tut .ck-end-b { justify-content: flex-end; } .gamehud .tut .tut-back { margin-right: auto; }
.gamehud .tut-q { position: absolute; top: 20px; left: 22px; width: 34px; height: 34px; padding: 0; display: grid; place-items: center; font: 16px 'JetBrains Mono', monospace; cursor: pointer; }
.gamehud .tut .tut-touch { margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--rule, #3A3B3D); }
.gamehud .tut .tut-touch .mono { color: var(--amber, #FFB200); margin-right: 6px; }
body.touch .gamehud .tut-q { width: 44px; height: 44px; top: calc(12px + env(safe-area-inset-top)); left: calc(12px + env(safe-area-inset-left)); }
body.touch .gamehud .tut { max-height: calc(100% - 24px); overflow: auto; padding: 14px 16px 12px; }
body.touch .gamehud .tut p { font-size: 14px; }
@media (max-height: 480px) { .gamehud .tut h2 { font-size: 22px; margin: 2px 0 4px; } .gamehud .tut p { line-height: 1.4; } }
`;
function css() { if (document.getElementById('games-kit-css')) return; const st = document.createElement('style'); st.id = 'games-kit-css'; st.textContent = CSS; document.head.append(st); }
// on a touch screen each game's cards end with how it plays by touch (the keys on the cards are the keyboard's)
const TOUCH = {
  'viyat-tut-cricket': 'Tap the side of the screen you want to hit it to, as the ball arrives. Hold <b>Lofted</b> to hit it in the air; <b>Switch hand</b> bats the other way round.',
  'viyat-tut-pens': 'Touch the goal where you want the ball to go, hold to build the power, and let go to shoot. Slide your finger to change the aim.',
  'viyat-tut-archery': 'Touch and hold to draw the bow, slide your finger to aim (mind the wind), let go to loose.',
  'viyat-tut-stars': 'Drag to move round the sky, pinch to zoom. <b>Hint</b> shows where the constellation is, for fewer points.',
  'viyat-tut-parts': 'Drag a part from the tray onto the model; turn it with <b>Rotate ⟲</b> and <b>Rotate ⟳</b>.',
  'viyat-tut-rally': 'Drive with the stick on the left, brake and boost on the right. <b>Restart</b> and <b>Quit</b> are on the right too.',
  'viyat-tut-rings': 'Hold <b>Jump</b> in the air for the jetpack and steer with the stick. <b>Restart</b> and <b>Quit</b> are on the right.',
};
export function tutorial(hud, { flag, title, steps, onClose = () => {} }) {
  css();
  const box = document.createElement('div'); box.className = 'tut'; box.hidden = true; box.setAttribute('role', 'dialog');
  box.innerHTML = `<div class="tut-n mono small"><span class="tut-k"></span><span class="tut-dots"></span></div><h2 class="serif"></h2><div class="tut-b"></div>
    <div class="ck-end-b"><button type="button" class="tut-back">Back</button><button type="button" class="tut-skip">Skip</button><button type="button" class="tut-next">Next</button></div>`;
  const q = document.createElement('button'); q.type = 'button'; q.className = 'tut-q'; q.textContent = '?'; q.title = 'How to play · H';
  hud.append(box, q);
  let i = 0, open = false;
  const seen = () => { try { return !!localStorage.getItem(flag); } catch { return true; } };
  function draw() {
    const s = steps[i]; box.querySelector('.tut-k').textContent = `${title} · how to play`; box.querySelector('h2').textContent = s.h; box.querySelector('.tut-b').innerHTML = s.p;
    if (document.body.classList.contains('touch') && TOUCH[flag] && i === steps.length - 1) box.querySelector('.tut-b').insertAdjacentHTML('beforeend', `<p class="tut-touch"><span class="mono small">By touch</span> ${TOUCH[flag]}</p>`);
    box.querySelector('.tut-dots').innerHTML = steps.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('');
    box.querySelector('.tut-back').style.visibility = i ? 'visible' : 'hidden'; box.querySelector('.tut-skip').hidden = i === steps.length - 1;
    box.querySelector('.tut-next').textContent = i === steps.length - 1 ? 'Got it' : 'Next';
  }
  const api = {
    get isOpen() { return open; },
    show(at = 0) { i = at; open = true; box.hidden = false; q.hidden = true; draw(); },
    close() { if (!open) return; open = false; box.hidden = true; q.hidden = false; try { localStorage.setItem(flag, '1'); } catch {} onClose(); },
    maybe() { if (!seen()) api.show(0); else { box.hidden = true; q.hidden = false; open = false; } },
    next() { if (i < steps.length - 1) { i++; draw(); } else api.close(); },
    back() { if (i > 0) { i--; draw(); } },
    // keys while it is open: Enter, Space or → for next, ← for back, Esc to close. True if the key was its.
    key(e) { if (!open) return false; if (e.repeat) return true; if (e.code === 'Escape') api.close(); else if (e.code === 'ArrowLeft') api.back(); else if (['Enter', 'Space', 'ArrowRight', 'NumpadEnter'].includes(e.code)) api.next(); return true; },
  };
  box.querySelector('.tut-next').addEventListener('click', (e) => { e.currentTarget.blur(); api.next(); });
  box.querySelector('.tut-back').addEventListener('click', (e) => { e.currentTarget.blur(); api.back(); });
  box.querySelector('.tut-skip').addEventListener('click', (e) => { e.currentTarget.blur(); api.close(); });
  q.addEventListener('click', (e) => { e.currentTarget.blur(); api.show(0); });
  return api;
}

// short sounds on their own small audio context (made on first use, which is always after a key or a click)
export function makeSound() {
  let ac = null, bed = null;
  // a crowd's voice: noise through a few vowel-like bands, each wavering on its own (thousands of voices never rise and
  // fall together), swelling in and dying away; dur seconds, at gain, with a scatter of whistles over a big one
  const crowd = (t, dur, gain, whistles = 0) => {
    const len = Math.ceil(ac.sampleRate * (dur + 0.2)), b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let p = 0; for (let i = 0; i < len; i++) { p = p * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = p; } }
    const src = ac.createBufferSource(); src.buffer = b; const out = ac.createGain();
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.45, dur * 0.2)); out.gain.setValueAtTime(gain, t + dur * 0.35); out.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    for (const [f, q, k] of [[420, 1.6, 1], [880, 1.8, 0.9], [1650, 2.2, 0.6], [2900, 3, 0.3]]) {
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ac.createGain(); g.gain.value = k;
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 2.5 + Math.random() * 4; lg.gain.value = k * 0.35; lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + dur + 0.2);
      src.connect(bp).connect(g).connect(out);
    }
    out.connect(ac.destination); src.start(t); src.stop(t + dur + 0.2);
    for (let i = 0; i < whistles; i++) { const o = ac.createOscillator(), g = ac.createGain(), t0 = t + 0.2 + Math.random() * dur * 0.5, f = 1900 + Math.random() * 1300;
      o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f * (1.05 + Math.random() * 0.2), t0 + 0.35); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain * 0.12, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 0.55); }
  };
  return (kind) => {
    try {
      if (kind === 'bed-off') { if (bed) { const b = bed; bed = null; b.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.4); setTimeout(() => b.src.stop(), 2500); } return; }
      if (document.body.dataset.sound === 'Off') return;
      ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime;
      // the crowd's murmur under a game: a long loop of soft, low babble, faded in (stopped by 'bed-off')
      if (kind === 'bed') { if (bed) return; const len = ac.sampleRate * 6, b = ac.createBuffer(2, len, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let p = 0; for (let i = 0; i < len; i++) { p = p * 0.7 + (Math.random() * 2 - 1) * 0.3; d[i] = p * (0.75 + 0.25 * Math.sin(i / ac.sampleRate * (1.3 + c) * 6.283)); } }
        const src = ac.createBufferSource(); src.buffer = b; src.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.8; const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(0.05, t, 0.8); src.connect(bp).connect(g).connect(ac.destination); src.start(t); bed = { src, g }; return; }
      const noise = (dur, f, q, gain, attack = 0.002) => { const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(); s.buffer = b; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(bp).connect(g).connect(ac.destination); s.start(t); };
      const tone = (f, dur, gain) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02); };
      if (kind === 'hit') { noise(0.12, 1800, 1.2, 0.6); tone(920, 0.09, 0.35); }
      if (kind === 'kick') { noise(0.1, 700, 1, 0.7); tone(140, 0.12, 0.5); }
      if (kind === 'bowl') noise(0.25, 300, 0.8, 0.12, 0.05);
      if (kind === 'wicket') { noise(0.3, 2600, 3, 0.4); noise(1.4, 500, 0.5, 0.18, 0.2); }
      if (kind === 'post') { tone(1250, 0.5, 0.25); tone(1870, 0.35, 0.12); }
      if (kind === 'groan') crowd(t, 1.6, 0.09);
      if (kind === 'cheer') crowd(t, 3.6, 0.2, 5);
      if (kind === 'ooh') crowd(t, 1.8, 0.11);
      if (kind === 'right') { tone(660, 0.15, 0.2); setTimeout(() => tone(990, 0.2, 0.2), 0); }
      if (kind === 'wrong') tone(180, 0.3, 0.25);
      if (kind === 'done') { tone(660, 0.18, 0.18); setTimeout(() => tone(880, 0.18, 0.18), 120); setTimeout(() => tone(1320, 0.4, 0.16), 240); } // a job finished, no crowd about
    } catch {}
  };
}
