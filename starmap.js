// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The star map (M in space): the whole system seen from above on a flat 2-D canvas. The Star, the four worlds on their
// orbits at their live places, their moons, Mission Control, the vessel and its heading, and the course if one is set.
// Drag to pan, scroll or pinch to zoom; hover for a card; click a world, a moon, the base or the Star to set a course.
// It reads the live scene each frame and owns nothing in it: main.js passes in what it needs.

// a few places on each world (the same names as on the ground: surface.js)
const PLACES = {
  technova: ['The Workshop', 'Antenna mast', 'The Foundry'],
  ekatva: ['The Fort', 'The river and its fords', 'Russet forest', 'The Amphitheatre'],
  arena: ['The Ground', 'The Pavilion', 'The Grand Arena'],
  cosmos: ['The Observatory', 'The Array', 'The Great Telescope'],
};
const AMBER = '#FFB200', INK = '#E8E6E1', DIM = '#8A8984', RULE = '#3A3B3D';
const MONO = (px) => `${px}px "JetBrains Mono", monospace`;

export function createStarMap(o) {
  // o: { bodies, station, star, moons (list), moonTarget(m), ship, fwd(), flight, journeyTime(d), stopDist(b), fmtKm, fmtT, levelName(), go(target) }
  const root = document.createElement('div'); root.id = 'starmap'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Star map');
  root.innerHTML = `<canvas aria-label="Map of the system: click a world or a moon to set a course"></canvas>
    <header class="sm-head"><div><span class="mono small dim">Star map</span><h2>The system</h2></div>
      <div class="sm-btns"><button type="button" data-a="fit">Whole system<span class="kb-only"> · 0</span></button><button type="button" data-a="ship">Vessel · V</button><button type="button" data-a="x" aria-label="Close">Close · M</button></div></header>
    <aside class="sm-card" hidden><span class="mono small sm-k"></span><h3></h3><dl class="mono"></dl><p class="mono small dim sm-w"></p></aside>
    <p class="sm-foot mono small dim"><span class="kb-only">Drag to pan · scroll or pinch to zoom · click to set a course · Esc to close</span><span class="tc-only">Drag to pan · pinch to zoom · tap a world, then tap again to fly there</span></p>
    <div class="sm-scale mono small"><i></i><span></span></div>`;
  document.body.append(root);
  const cv = root.querySelector('canvas'), cx = cv.getContext('2d'), card = root.querySelector('.sm-card');
  const view = { x: 0, z: 0, s: 1 }; // centre (world units) and scale (px per unit)
  let raf = 0, hover = null, W = 0, H = 0, dpr = 1;
  const ptrs = new Map(); let drag = null, pinchD = 0;

  // a world's colour on the map: from its air and its ground (main.js swaps b.atmo for the air mesh, so read the uniform)
  const cols = new Map(), colour = (b) => { if (!cols.has(b)) { const at = Array.isArray(b.atmo) ? b.atmo : b.atmo.material.uniforms.uAtmo.value.toArray(); cols.set(b, at.map((v, i) => Math.round(255 * Math.min(1, v * 0.55 + b.shine[i] * 0.7)))); } return cols.get(b); };
  const outer = () => Math.min(Math.max(...o.bodies.map((b) => b.orbit), Math.hypot(o.station.pos.x, o.station.pos.z), Math.hypot(o.ship.pos.x, o.ship.pos.z)), 400000) * 1.08; // the system, the base and the vessel
  function fit() { view.x = 0; view.z = 0; view.s = Math.min(W, H - 120) / (2 * outer()); }
  function onShip() { view.x = o.ship.pos.x; view.z = o.ship.pos.z; view.s = Math.max(view.s, Math.min(W, H) / 30000); }
  const sx = (x) => W / 2 + (x - view.x) * view.s, sz = (z) => H / 2 + (z - view.z) * view.s;
  const toWorld = (px, py) => [view.x + (px - W / 2) / view.s, view.z + (py - H / 2) / view.s];
  function zoomAt(k, px, py) {
    const [wx, wz] = toWorld(px, py), lim = outer();
    view.s = Math.min(Math.max(view.s * k, Math.min(W, H) / (lim * 6)), Math.min(W, H) / 600);
    view.x = wx - (px - W / 2) / view.s; view.z = wz - (py - H / 2) / view.s;
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  // everything that can be pointed at, with its place on screen this frame
  function things() {
    const out = [{ t: o.star, kind: 'star', r: Math.max(7, o.star.R * view.s) }];
    for (const b of o.bodies) out.push({ t: b, kind: 'world', r: Math.max(5, b.Rmax * view.s) });
    out.push({ t: o.station, kind: 'base', r: 5 });
    const showMoons = view.s * 4000 > 9; // only once they part from their planet
    if (showMoons) for (const m of o.moons) out.push({ t: o.moonTarget(m), m, kind: 'moon', r: Math.max(2.5, m.r * view.s) });
    for (const p of out) { p.x = sx(p.t.pos.x); p.y = sz(p.t.pos.z); }
    return out;
  }

  // zoomed in, the view rides with the world nearest its centre (they move on their orbits while you look)
  let anchor = null; const last = { x: 0, z: 0 };
  function ride() {
    if (anchor) { view.x += anchor.pos.x - last.x; view.z += anchor.pos.z - last.z; }
    anchor = null; let bd = Math.min(W, H) / 2 / view.s;
    if (view.s * 60000 > Math.min(W, H) * 2) for (const b of o.bodies) { const d = Math.hypot(b.pos.x - view.x, b.pos.z - view.z); if (d < bd) { bd = d; anchor = b; } }
    if (anchor) { last.x = anchor.pos.x; last.z = anchor.pos.z; }
  }
  function draw() {
    raf = requestAnimationFrame(draw); ride();
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.fillStyle = '#0B0B0C'; cx.fillRect(0, 0, W, H);
    // a faint grid every power of ten that suits the zoom
    const step = 10 ** Math.ceil(Math.log10(80 / view.s));
    cx.strokeStyle = 'rgba(232,230,225,0.035)'; cx.lineWidth = 1; cx.beginPath();
    const [x0, z0] = toWorld(0, 0), [x1, z1] = toWorld(W, H);
    for (let x = Math.floor(x0 / step) * step; x < x1; x += step) { const p = Math.round(sx(x)) + 0.5; cx.moveTo(p, 0); cx.lineTo(p, H); }
    for (let z = Math.floor(z0 / step) * step; z < z1; z += step) { const p = Math.round(sz(z)) + 0.5; cx.moveTo(0, p); cx.lineTo(W, p); }
    cx.stroke();
    // orbits (seen from above: a tilted orbit is a slightly squashed ring)
    for (const b of o.bodies) {
      cx.strokeStyle = hover && hover.t === b ? 'rgba(255,178,0,0.45)' : 'rgba(232,230,225,0.16)'; cx.beginPath();
      cx.ellipse(sx(0), sz(0), b.orbit * view.s, b.orbit * view.s * Math.abs(Math.cos(b.inc)), b.node, 0, Math.PI * 2); cx.stroke(); // squashed across its line of nodes
    }
    const list = things();
    // moons' paths round their planets
    for (const p of list) if (p.kind === 'moon') { const b = p.m.body; cx.strokeStyle = 'rgba(232,230,225,0.08)'; cx.beginPath(); cx.arc(sx(b.pos.x), sz(b.pos.z), p.m.dist * view.s, 0, Math.PI * 2); cx.stroke(); }
    // the course
    const f = o.flight, tgt = f.target || f.pending;
    if (tgt && ['align', 'travel', 'undock', 'docked', 'dockAlign'].includes(f.mode)) {
      cx.strokeStyle = AMBER; cx.setLineDash([6, 6]); cx.lineWidth = 1.5; cx.beginPath();
      cx.moveTo(sx(o.ship.pos.x), sz(o.ship.pos.z)); cx.lineTo(sx(tgt.pos.x), sz(tgt.pos.z)); cx.stroke(); cx.setLineDash([]); cx.lineWidth = 1;
    }
    cx.textBaseline = 'middle';
    for (const p of list) {
      const sel = tgt === p.t || (tgt && p.m && tgt.key === p.t.key), hov = hover && hover.t.key === p.t.key;
      if (p.kind === 'star') {
        const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3); g.addColorStop(0, 'rgba(255,236,200,0.9)'); g.addColorStop(0.35, 'rgba(255,200,120,0.25)'); g.addColorStop(1, 'rgba(255,190,110,0)');
        cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2); cx.fill();
        cx.fillStyle = '#FFF4E0'; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
      } else if (p.kind === 'world') {
        const b = p.t, c = colour(b);
        cx.fillStyle = `rgb(${c})`; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
        // the night half, away from the star
        const a = Math.atan2(b.pos.z, b.pos.x); cx.fillStyle = 'rgba(0,0,0,0.55)'; cx.beginPath(); cx.arc(p.x, p.y, p.r, a - Math.PI / 2, a + Math.PI / 2); cx.fill();
        if (b.ring) { cx.strokeStyle = 'rgba(220,230,240,0.5)'; cx.beginPath(); cx.ellipse(p.x, p.y, p.r * 2.1, p.r * 0.7, -0.4, 0, Math.PI * 2); cx.stroke(); }
      } else if (p.kind === 'moon') {
        const c = p.m.tint.map((v) => Math.round(255 * Math.min(1, v * (0.35 + p.m.alb * 1.6))));
        cx.fillStyle = `rgb(${c})`; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
      } else { // the base: a small square
        cx.strokeStyle = INK; cx.strokeRect(p.x - 4.5, p.y - 4.5, 9, 9); cx.fillStyle = INK; cx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
      if (sel || hov) { // corner brackets like the markers in flight
        const h = p.r + 6, k = Math.min(7, h); cx.strokeStyle = sel ? AMBER : INK; cx.beginPath();
        for (const [ux, uy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { cx.moveTo(p.x + ux * h, p.y + uy * (h - k)); cx.lineTo(p.x + ux * h, p.y + uy * h); cx.lineTo(p.x + ux * (h - k), p.y + uy * h); }
        cx.stroke();
      }
      // labels: worlds, the base and the Star always; moons when there is room
      if (p.kind !== 'moon' || view.s * p.m.dist > 40 || hov || sel) {
        cx.font = MONO(p.kind === 'moon' ? 9 : 11); cx.fillStyle = sel ? AMBER : p.kind === 'moon' ? DIM : INK;
        cx.fillText((p.t.name + (p.t.num ? ' · ' + p.t.num : '')).toUpperCase(), p.x + p.r + 8, p.y);
        if (p.kind === 'world') { cx.font = MONO(9); cx.fillStyle = DIM; cx.fillText(p.t.what.toUpperCase(), p.x + p.r + 8, p.y + 13); }
      }
    }
    // the vessel: an amber arrow along its heading
    const fw = o.fwd(), ang = Math.atan2(fw.z, fw.x), px = sx(o.ship.pos.x), py = sz(o.ship.pos.z);
    cx.save(); cx.translate(px, py); cx.rotate(ang); cx.fillStyle = AMBER; cx.beginPath(); cx.moveTo(9, 0); cx.lineTo(-6, -5); cx.lineTo(-3, 0); cx.lineTo(-6, 5); cx.closePath(); cx.fill(); cx.restore();
    cx.font = MONO(9); cx.fillStyle = AMBER; cx.fillText('YOU', px + 12, py + 12);
    // the scale bar: a round number of km near 120 px
    const km = 120 / view.s * o.KM, nice = 10 ** Math.floor(Math.log10(km)), n = km / nice >= 5 ? 5 : km / nice >= 2 ? 2 : 1, len = n * nice / o.KM * view.s;
    const bar = root.querySelector('.sm-scale'); bar.firstChild.style.width = len.toFixed(0) + 'px'; bar.lastChild.textContent = o.fmtKm(n * nice / o.KM);
    if (hover) showCard(hover);
  }

  function showCard(p) {
    const t = p.t, range = Math.max(0, o.ship.pos.distanceTo(t.pos) - o.stopDist(t));
    card.querySelector('.sm-k').textContent = p.kind === 'world' ? `World ${t.num} · ${t.what}` : p.kind === 'moon' ? `Moon of ${p.m.body.name}` : p.kind === 'base' ? 'Base' : 'The centre · you';
    card.querySelector('h3').textContent = t.name;
    const rows = [['Distance', o.fmtKm(range)], ['Travel', `≈ ${o.fmtT(o.journeyTime(range))} at ${o.levelName()}`]];
    if (p.kind === 'world') { rows.push(['Places', PLACES[t.key].join(' · ')]); const ms = o.moons.filter((m) => m.body === t).map((m) => m.name); rows.push(['Moons', ms.join(' · ') || 'none']); }
    if (p.kind === 'moon') rows.push(['Size', `${Math.round(p.m.r * 2 * o.KM).toLocaleString('en-GB')} km across`]);
    card.querySelector('dl').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    card.querySelector('.sm-w').textContent = (p.kind === 'moon' ? p.m.note : p.kind === 'star' ? 'Too hot to land: a course here ends in a wide orbit.' : o.flight.target === t ? 'Course set' : finger ? '' : 'Click to set a course') + (finger ? (p.kind === 'moon' || p.kind === 'star' ? ' · ' : '') + 'Tap again to set a course' : '');
    card.hidden = false;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x = p.x + p.r + 150, y = p.y - ch / 2; if (x + cw > W - 16) x = p.x - p.r - 18 - cw; // clear of its label
    if (x < 8 || x + cw > W - 8) { x = (W - cw) / 2; y = p.y > H / 2 ? p.y - p.r - 40 - ch : p.y + p.r + 40; } // a narrow screen: above or below it
    card.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.min(Math.max(y, 90), H - ch - 50))}px)`;
  }
  let finger = false, tapped = null; // the last pointer was a finger: things are bigger to hit, and a tap shows the card first
  function pick(px, py) {
    let best = null, bd = Infinity;
    for (const p of things()) { const d = Math.hypot(p.x - px, p.y - py) - p.r; const lim = (p.kind === 'moon' ? 8 : 14) + (finger ? 12 : 0); if (d < lim && d < bd + (p.kind === 'moon' ? 4 : 0)) { bd = d; best = p; } }
    return best;
  }

  cv.addEventListener('pointerdown', (e) => {
    finger = e.pointerType === 'touch' || e.pointerType === 'pen';
    ptrs.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(d / Math.max(pinchD, 1), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinchD = d; return; }
    if (drag) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
      if (drag.moved) { view.x -= (e.clientX - drag.lx) / view.s; view.z -= (e.clientY - drag.ly) / view.s; cv.style.cursor = 'grabbing'; }
      drag.lx = e.clientX; drag.ly = e.clientY; if (drag.moved) { hover = null; card.hidden = true; return; }
    }
    if (finger) return; // a finger only picks when it lifts
    hover = pick(e.clientX, e.clientY); cv.style.cursor = hover ? 'pointer' : 'grab'; if (!hover) card.hidden = true;
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (drag && !drag.moved && e.type === 'pointerup') { const p = pick(e.clientX, e.clientY);
      if (finger) { // first tap: its card; a second tap on the same thing: the course; a tap on nothing: the card goes
        if (p && tapped === p.t && !card.hidden) { tapped = null; close(); o.go(p.t); } else { hover = p; tapped = p ? p.t : null; if (p) showCard(p); else card.hidden = true; }
      } else if (p) { close(); o.go(p.t); } }
    drag = null; cv.style.cursor = 'grab';
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', (e) => { if (!drag && e.pointerType === 'mouse') { hover = null; card.hidden = true; } }); // (a finger leaves on every lift: its card stays)
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  root.querySelector('[data-a="fit"]').addEventListener('click', (e) => { fit(); e.currentTarget.blur(); });
  root.querySelector('[data-a="ship"]').addEventListener('click', (e) => { onShip(); e.currentTarget.blur(); });
  root.querySelector('[data-a="x"]').addEventListener('click', () => close());
  // while it is open the map has the keyboard: M or Esc closes, 0 fits, V finds the vessel, + and - zoom
  addEventListener('keydown', (e) => {
    if (root.hidden || justOpened) return; // (not the key press that opened it, which may reach this listener after main.js's)
    if (e.code === 'Slash' || e.code === 'F1') return; // the help still opens
    e.stopImmediatePropagation();
    if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) close();
    else if (e.code === 'Digit0') fit(); else if (e.code === 'KeyV') onShip();
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomAt(1.25, W / 2, H / 2); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomAt(0.8, W / 2, H / 2);
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  }, true);
  addEventListener('resize', () => { if (!root.hidden) { const s = view.s; size(); view.s = s; } });

  let fitted = false, back = null, justOpened = false;
  function open() {
    if (!root.hidden) return; back = document.activeElement; root.hidden = false; justOpened = true; setTimeout(() => { justOpened = false; }, 0); size(); if (!fitted) { fit(); fitted = true; }
    document.body.classList.add('mapping'); hover = null; tapped = null; card.hidden = true; raf = requestAnimationFrame(draw); root.querySelector('[data-a="x"]').focus();
  }
  function close() {
    if (root.hidden) return; root.hidden = true; cancelAnimationFrame(raf); document.body.classList.remove('mapping'); ptrs.clear(); drag = null;
    if (back && back.blur) back.blur();
  }
  function screenOf(key) { const p = things().find((q) => q.t.key === key); return p ? [Math.round(p.x), Math.round(p.y)] : null; } // (tests)
  return { open, close, screenOf, zoomAt: (k, x, y) => zoomAt(k, x, y), toggle: () => (root.hidden ? open() : close()), get isOpen() { return !root.hidden; }, el: root };
}
