// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Head-to-head: stand where a game starts (the crease at the Ground, the Grand Arena's penalty spot, the Fort's
// archery range, a jetpack-rings pad, or in your rover on a world with a rally course), open a friend's card and
// challenge them. They get the challenge on screen (Enter accepts, Esc says not now); accepting takes them to you.
// When both of you are in place, a shared count of three starts both games at once; each of you plays your own run
// (in the rally you see each other's rovers on the course), each result is sent to the other, and the winner is
// called on both screens. Quitting a game part way, or leaving, hands the win to the other.
export const DUELS = {
  cricket: { name: 'Cricket', what: 'an innings at the Ground', unit: 'runs' },
  pens: { name: 'Penalties', what: 'a penalty shootout', unit: 'goals' },
  archery: { name: 'Archery', what: 'three ends at the Fort', unit: 'points' },
  rally: { name: 'Rover rally', what: 'a rover rally race', low: true },
  rings: { name: 'Jetpack rings', what: 'the jetpack rings', low: true },
};
const HOW = { // what the challenged player has to do to be ready, once they have been brought over
  cricket: 'Walk to the crease', pens: 'Walk onto the penalty spot', archery: 'Stand at the archery range',
  rally: 'Call your rover (F) and get in (E)', rings: 'Stand on the rings pad',
};

export function createDuel({ net, av, opts, voice, toast }) {
  let D = null; // { id, kind, foe, mine (I challenged), phase: ask|set|count|play|done, ready: {me, foe}, res: {me, foe}, t, startT }
  const bar = document.createElement('div'); bar.id = 'tg-duel'; bar.hidden = true; document.body.append(bar);
  const ask = document.createElement('div'); ask.id = 'tg-duel-ask'; ask.hidden = true; document.body.append(ask);
  let asked = null, askT = 0;

  const nameOf = (pid) => (net.member(pid) || {}).name || 'Your friend';
  const send = (d) => D && net.send(D.foe, { ...d, id: D.id });
  function end(quiet) { D = null; bar.hidden = true; if (!quiet) draw(); }

  // a challenge, from a player's card
  function challenge(pid) {
    if (D) { toast('Finish the head-to-head you are in first', { ms: 2200 }); return; }
    const kind = opts.duelHere(); if (!kind) { toast('Stand where a game starts first: the crease, the penalty spot, the Fort\'s range, a rings pad, or in your rover near a rally', { ms: 3600 }); return; }
    const s = av.latest(pid), mine = opts.local(); if (!s || !mine || s.w !== mine.w) { toast(`${nameOf(pid)} needs to be on this world`, { ms: 2400 }); return; }
    D = { id: Math.random().toString(36).slice(2, 9), kind, foe: pid, mine: true, phase: 'ask', ready: { me: false, foe: false }, res: {}, t: performance.now() };
    net.send(pid, { t: 'duel?', id: D.id, kind }); draw();
  }
  function showAsk(pid, d) {
    const m = net.member(pid); if (!m) return; asked = { pid, ...d }; askT = performance.now();
    const G = DUELS[d.kind];
    ask.innerHTML = `<i class="mono" style="--c:${m.color}">${m.num}</i><div><b class="mono small"></b><span class="serif"></span><em class="mono small">Enter to accept · Esc not now</em></div><button type="button" class="tg-yes">Accept</button><button type="button" class="tg-no mono small">Not now</button>`;
    ask.style.setProperty('--c', m.color); ask.querySelector('b').textContent = m.name; ask.querySelector('span').textContent = `challenges you to ${G.what}`;
    ask.querySelector('.tg-yes').onclick = accept; ask.querySelector('.tg-no').onclick = () => decline('no');
    ask.hidden = false; voice.chime(1.2); setTimeout(() => voice.say(`${m.name} challenges you to ${G.what}`, m.num), 200);
  }
  function accept() {
    if (!asked) return; const a = asked; asked = null; ask.hidden = true;
    if (D) { net.send(a.pid, { t: 'duel-no', id: a.id, why: 'busy' }); return; }
    D = { id: a.id, kind: a.kind, foe: a.pid, mine: false, phase: 'set', ready: { me: false, foe: false }, res: {}, t: performance.now() };
    send({ t: 'duel-ok' });
    if (opts.duelHere() !== a.kind) { const s = av.latest(a.pid), m = net.member(a.pid); if (s && m) opts.goTo(s, m); toast(`${HOW[a.kind]} · the race starts when you are both ready`, { ms: 4200 }); }
    draw();
  }
  function decline(why) { if (!asked) return; net.send(asked.pid, { t: 'duel-no', id: asked.id, why }); asked = null; ask.hidden = true; }
  function cancel(why) { if (!D) return; send({ t: 'duel-x', why }); end(); toast(why === 'left' ? 'Head-to-head called off' : 'You called off the head-to-head', { ms: 2200 }); }
  addEventListener('keydown', (e) => {
    if (!asked || ask.hidden) return;
    if (e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); accept(); }
    else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); decline('no'); }
  }, true);

  function msg(pid, d) {
    if (d.t === 'duel?') { if (D || asked) net.send(pid, { t: 'duel-no', id: d.id, why: 'busy' }); else showAsk(pid, d); return true; }
    if (!d.t || !d.t.startsWith('duel')) return false;
    if (asked && asked.id === d.id && d.t === 'duel-x') { asked = null; ask.hidden = true; return true; }
    if (!D || D.id !== d.id || pid !== D.foe) return true;
    if (d.t === 'duel-no') { toast(d.why === 'busy' ? `${nameOf(pid)} is busy right now` : `${nameOf(pid)} said not now`, { ms: 2400 }); end(); }
    else if (d.t === 'duel-ok') { D.phase = 'set'; toast(`${nameOf(pid)} accepted · ${DUELS[D.kind].name} when you are both ready`, { ms: 3000 }); }
    else if (d.t === 'duel-rdy') D.ready.foe = !!d.v;
    else if (d.t === 'duel-go') go();
    else if (d.t === 'duel-end') { D.res.foe = { v: d.v, text: d.text }; settle(); }
    else if (d.t === 'duel-x') { toast(`${nameOf(pid)} called off the head-to-head`, { ms: 2600 }); end(); }
    draw(); return true;
  }
  // the shared count: three, two, one, go (both games start on go)
  function go() {
    if (!D || D.phase !== 'set') return; D.phase = 'count'; let n = 3;
    const tick = () => { if (!D || D.phase !== 'count') return;
      if (n > 0) { toast(`${DUELS[D.kind].name} vs ${nameOf(D.foe)} · ${n}`, { ms: 900 }); voice.chime(0.9 + (3 - n) * 0.08); n--; setTimeout(tick, 1000); return; }
      voice.chime(1.4); D.phase = 'play'; D.startT = performance.now(); opts.duelStart(D.kind); draw(); };
    tick();
  }
  // a game ended (every game sends this)
  addEventListener('viyat-game-end', (e) => {
    const g = e.detail; if (!D || D.phase !== 'play' || g.game !== D.kind || D.res.me) return;
    D.res.me = { v: g.v, text: g.text }; send({ t: 'duel-end', v: g.v, text: g.text }); settle(); draw();
  });
  function settle() {
    if (!D || !D.res.me || !D.res.foe) return;
    const G = DUELS[D.kind], a = D.res.me.v, b = D.res.foe.v, foe = nameOf(D.foe);
    let r; if (a == null && b == null) r = 0; else if (a == null) r = -1; else if (b == null) r = 1; else r = a === b ? 0 : (G.low ? a < b : a > b) ? 1 : -1;
    const head = r > 0 ? 'You win!' : r < 0 ? `${foe} wins` : 'A draw';
    const m = net.member(net.me) || {}, fm = net.member(D.foe) || {};
    voice.alert({ color: r < 0 ? fm.color : m.color, num: r < 0 ? fm.num : m.num, name: `${G.name} · head-to-head`, text: head, sub: `You ${D.res.me.text || 'stopped'} · ${foe} ${D.res.foe.text || 'stopped'}`, ms: 7000 });
    voice.chime(r > 0 ? 1.3 : 0.85); setTimeout(() => voice.say(head, r < 0 ? fm.num : m.num), 250);
    if (r > 0) dispatchEvent(new CustomEvent('viyat-cheer'));
    D.phase = 'done'; setTimeout(() => { if (D && D.phase === 'done') end(); }, 6000);
  }

  let rdyT = 0, lastRdy = null;
  function frame() {
    if (asked && performance.now() - askT > 30000) decline('timeout');
    if (!D) return;
    if (!net.member(D.foe)) { toast(`${nameOf(D.foe)} left · head-to-head over`, { ms: 2400 }); if (D.phase === 'play' && !D.res.me) { D.res.foe = { v: null }; } end(); return; }
    const now = performance.now();
    if (D.phase === 'ask' && now - D.t > 32000) { toast(`${nameOf(D.foe)} did not answer`, { ms: 2200 }); end(); return; }
    if (D.phase === 'set') {
      if (now - D.t > 150000) { cancel('slow'); return; }
      if (now - rdyT > 300) { rdyT = now; const r = opts.duelHere() === D.kind && !opts.gamesBusy(); D.ready.me = r; if (r !== lastRdy) { lastRdy = r; send({ t: 'duel-rdy', v: r }); draw(); } }
      if (D.mine && D.ready.me && D.ready.foe) { send({ t: 'duel-go' }); go(); }
    }
    // quit part way (the game closed without a result): the run counts as stopped
    if (D && D.phase === 'play' && !D.res.me && now - D.startT > 2500 && !opts.gamesBusy()) { D.res.me = { v: null, text: 'stopped' }; send({ t: 'duel-end', v: null, text: 'stopped' }); settle(); draw(); }
  }
  function draw() {
    if (!D) { bar.hidden = true; return; }
    const G = DUELS[D.kind], foe = nameOf(D.foe);
    const state = D.phase === 'ask' ? `waiting for ${foe} to answer…` : D.phase === 'set' ? `you: ${D.ready.me ? 'ready' : HOW[D.kind].toLowerCase()} · ${foe}: ${D.ready.foe ? 'ready' : 'getting there'}`
      : D.phase === 'count' ? 'get set…' : D.phase === 'play' ? (D.res.me ? `done · waiting for ${foe}` : `go! ${foe} is playing too`) : 'over';
    bar.innerHTML = `<b class="mono small">Head-to-head · ${G.name} vs <span></span></b><span class="mono small tg-st"></span>${D.phase === 'ask' || D.phase === 'set' ? '<button type="button" class="mono small">Call off</button>' : ''}`;
    bar.querySelector('b span').textContent = foe; bar.querySelector('.tg-st').textContent = state;
    const b = bar.querySelector('button'); if (b) b.onclick = () => cancel('me');
    bar.hidden = false;
  }
  return { challenge, msg, frame, clear() { if (D) cancel('left'); asked = null; ask.hidden = true; }, get active() { return !!D; }, get kind() { return D && D.kind; } };
}
