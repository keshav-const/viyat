// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// How a friend's quick phrase reaches you: a chime, an alert card with their number, name and words (and where they
// are), and the words said aloud by the browser's own speech, a little higher or lower for each player number so
// voices can be told apart. Quiet when Sound is Off; speech needs nothing but the browser.
const PITCH = [1, 1.25, 0.85, 1.12, 0.75, 1.35, 0.95]; // by player number
const RATE = [1, 1.05, 0.95, 1.08, 0.92, 1.02, 0.98];

export function createVoice(getCtx) {
  const box = document.createElement('div'); box.id = 'tg-alerts'; box.setAttribute('aria-live', 'polite'); document.body.append(box);
  const off = () => document.body.dataset.sound === 'Off';
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)); } catch {} };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

  function chime(k = 1) {
    const ctx = getCtx(); if (!ctx || off()) return;
    const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55); g.connect(ctx.destination);
    for (const [f, d] of [[880 * k, 0], [1318 * k, 0.09]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(t + d); o.stop(t + 0.6); }
  }
  function say(text, num) {
    if (off() || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text); const i = Math.max(0, (num || 1) - 1) % PITCH.length;
      u.pitch = PITCH[i]; u.rate = RATE[i]; u.volume = 0.9; if (voices.length) u.voice = voices[(num || 1) % voices.length];
      speechSynthesis.speak(u);
    } catch {}
  }
  // an alert card: colour, number, name, words, and a line under (where, or a countdown)
  function alert({ color, num, name, text, sub = '', ms = 4200 }) {
    const el = document.createElement('div'); el.className = 'tg-alert'; el.style.setProperty('--c', color || '#e0a030');
    el.innerHTML = '<i class="mono"></i><div><b></b><span class="serif"></span><em class="mono small"></em></div>';
    el.querySelector('i').textContent = num ?? ''; el.querySelector('b').textContent = name || ''; el.querySelector('span').textContent = text; el.querySelector('em').textContent = sub;
    box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
    return el;
  }
  return { chime, say, alert, hide(v) { box.hidden = v; } };
}
