// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Missions: a short story on each world, a few steps long, told by Luna. Each step waits for something the game
// already reports (a place reached, a scan, a beacon, a photo, a seat, a wave, a game finished, a course set, the
// station entered) and points the way with a pip on the compass and a highlighted label. The first landing on a
// world offers its mission once (Accept · J / Later); after that it waits in the journal. A finished mission gives
// a title and a suit stripe, kept in this browser.
import * as THREE from 'three';
import { RIVER, FORDS } from './fields.js';
import { ach } from './achievements.js';

const near = (n) => (e) => e.at === n || e.near === n; // standing at a place, or (for photos) close to it
const M = [
  { id: 'relay', world: 'technova', wn: 'Technova', name: 'The relay is down', title: 'Relay engineer', stripe: '#d9822b',
    offer: 'The relay on Technova\'s antenna mast has gone quiet. Want to help me get it talking again?',
    end: 'The relay is talking again. Technova sends its thanks, and a stripe for your suit.',
    steps: [
      { text: 'Drive the rover to the antenna mast', where: 'Antenna mast', luna: 'The relay lives on the antenna mast. Take the rover: E beside it, or F to call it over.',
        on: (e) => e.k === 'visit' && e.at === 'Antenna mast' && e.drive, miss: (e) => e.k === 'visit' && e.at === 'Antenna mast' && !e.drive && 'We made it, but on foot. The tools ride in the rover: F calls it, then drive in.' },
      { text: 'Scan the mast · Q', where: 'Antenna mast', luna: 'Let\'s see what is wrong. Point at the mast and scan.',
        on: (e) => e.k === 'scan' && (e.place === 'Antenna mast' || e.at === 'Antenna mast') },
      { text: 'Make a part at the Workshop bench · R', where: 'The Workshop', luna: 'The scan shows a burnt-out coupler. The parts bench in the Workshop can make a new one.',
        on: (e) => e.k === 'task' && e.id === 'parts1' },
      { text: 'Plant a beacon at the mast · G', where: 'Antenna mast', luna: 'Coupler fitted. Now mark the relay with a beacon so the survey crews can find it.',
        on: (e) => e.k === 'beacon' && e.at === 'Antenna mast' },
      { text: 'Photograph the mast after dusk · O, then Enter', where: 'Antenna mast', luna: 'Last thing: a picture of the dish lit up, for the logbook. It wants the dark: no need to wait, sit down (X, on a seat or a camp stool anywhere) and press R to rest until dusk.',
        on: (e) => e.k === 'photo' && near('Antenna mast')(e) && e.night, miss: (e) => e.k === 'photo' && near('Antenna mast')(e) && 'Lovely, but the dish lamps only show after dusk. Sit down (X) and rest until dusk (R), then try again.' },
    ] },
  { id: 'road', world: 'ekatva', wn: 'Ekatva', name: 'The keeper\'s road', title: 'Keeper of the road', stripe: '#e0b03a',
    offer: 'The old keepers of Ekatva walked a road from the Fort, over the river, to the stage. Shall we walk it together?',
    end: 'You have walked the keeper\'s road, end to end. Ekatva gives you its marigold stripe.',
    steps: [
      { text: 'Climb up to the Fort', where: 'The Fort', luna: 'Every keeper started at the Fort. Up the hill we go.', on: (e) => e.k === 'visit' && e.at === 'The Fort' },
      { text: 'Shoot an end on the Fort\'s range · R', where: 'The Fort', luna: 'The garrison trained with the bow up here. Loose one end of arrows, for old times\' sake.',
        on: (e) => e.k === 'task' && e.id === 'archery1' },
      { text: 'Cross the river at a ford', where: ['The ford', 'The upper ford', 'The lower ford'], luna: 'The road goes down to the river. Keepers crossed at the shallow fords, never the deep water.',
        on: (e) => e.k === 'cross' && e.ford, miss: (e) => e.k === 'cross' && !e.ford && 'Over, but through the deep water. The keepers kept to the fords: cross back and forth at one of them.' },
      { text: 'Scan the old trees of the Russet forest · Q', where: 'Russet forest', luna: 'Over the water lies the Russet forest, full of old stories. Scan its trees for the record.',
        on: (e) => e.k === 'scan' && (e.place === 'Russet forest' || e.at === 'Russet forest') },
      { text: 'Take a seat in the Amphitheatre · X', where: 'The Amphitheatre', luna: 'The road ends at the Amphitheatre, where the stories were told. Find a seat and rest a while.',
        on: (e) => e.k === 'sit' && e.at === 'The Amphitheatre' && !e.stool, miss: (e) => e.k === 'sit' && e.at === 'The Amphitheatre' && e.stool && 'The stool is handy, but the stories were told to the tiers: find a real seat on the steps.' },
    ] },
  { id: 'opening', world: 'arena', wn: 'The Arena', name: 'Opening day', title: 'Opening-day captain', stripe: '#3e9a5a',
    offer: 'It is opening day on The Arena, and the grounds need someone to open them. Fancy it?',
    end: 'The Arena is open for the season, captain. That green stripe is yours.',
    steps: [
      { text: 'Walk out to the Ground', where: 'The Ground', luna: 'Every season opens at the Ground. Out we go.', on: (e) => e.k === 'visit' && e.at === 'The Ground' },
      { text: 'Bat an innings · R at the crease', where: 'The Ground', luna: 'Tradition says the opener faces the first ball. Pads on.', on: (e) => e.k === 'task' && e.id === 'bat' },
      { text: 'Scan the records room in the Pavilion · Q', where: 'The Pavilion', luna: 'Nicely played. Scan the Pavilion\'s records room so your innings goes in the book.',
        on: (e) => e.k === 'scan' && (e.place === 'The Pavilion' || e.at === 'The Pavilion') },
      { text: 'Fly the jetpack rings · R on the pad', where: 'pad', luna: 'The flypast is yours. The ring course starts from the pad beside the Ground.',
        on: (e) => e.k === 'task' && e.id === 'rings1' },
      { text: 'Take a penalty shootout in the Grand Arena · R on the pitch', where: 'The Grand Arena', luna: 'Now over to the Grand Arena: the crowd wants a shootout before kick-off.',
        on: (e) => e.k === 'task' && e.id === 'pens' },
      { text: 'Wave to the stands in the Grand Arena · Z', where: 'The Grand Arena', luna: 'Last, a wave to the crowd. Opening day never ends without one.',
        on: (e) => e.k === 'wave' && e.at === 'The Grand Arena' },
    ] },
  { id: 'light', world: 'cosmos', wn: 'Cosmos', name: 'First light', title: 'First-light observer', stripe: '#3f74c4',
    offer: 'A new observing season starts on Cosmos tonight. Help me take its first light?',
    end: 'First light, logged. The season is open, and the observers\' blue stripe is yours.',
    steps: [
      { text: 'Reach the Observatory', where: 'The Observatory', luna: 'Observing starts at the Observatory. Let\'s open the dome.', on: (e) => e.k === 'visit' && e.at === 'The Observatory' },
      { text: 'Find a constellation through the telescope · R', where: 'The Observatory', luna: 'Warm up on something easy: find a constellation through the telescope.',
        on: (e) => e.k === 'task' && e.id === 'gaze1' },
      { text: 'Scan a dish at the Array · Q', where: 'The Array', luna: 'The Array keeps watch while we look. Walk among the dishes and scan one to check it is listening.',
        on: (e) => e.k === 'scan' && (e.place === 'The Array' || e.at === 'The Array') },
      { text: 'Photograph a moon of Cosmos · O, then Enter', where: 'moon', luna: 'Now the first plate: one of Cosmos\'s moons. Find one in the sky (drag down to look up; in photo mode you can look almost straight up), then frame it and take the picture.',
        on: (e, d) => e.k === 'photo' && e.moons.length && (d.moon = e.moons[0]), miss: (e) => e.k === 'photo' && 'No moon in that frame. Turn to the amber pip on the compass and look up.' },
      { text: (d) => `Set a course for ${d.moon || 'a moon of Cosmos'} on the star map · M in space`, space: true,
        luna: 'A good plate. Now let\'s see it close: from orbit (T), open the star map with M and set a course for it.',
        on: (e) => e.k === 'course' && e.moon && e.key.startsWith('cosmos-') },
      { text: 'Bring the plates to Mission Control · H, then I when docked', space: true, luna: 'Last step: take the plates home. Dock at Mission Control (H) and go inside (I).',
        on: (e) => e.k === 'interior' },
    ] },
];
const BY = Object.fromEntries(M.map((m) => [m.id, m]));
const KEY = 'viyat-missions';
const load = () => { try { return { active: null, step: 0, data: {}, done: [], offered: [], wear: null, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { active: null, step: 0, data: {}, done: [], offered: [], wear: null }; } };
const fmtM = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function createMissions({ toast, tasks, padOf = () => null, wear = () => {} }) {
  const S = load(); let world = null, lastAt, lastDrive, hinted = -1;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const cur = () => (S.active ? BY[S.active] : null), step = () => cur() && cur().steps[S.step];
  const txt = (st) => (typeof st.text === 'function' ? st.text(S.data) : st.text);

  // Luna's word: a small card above her, a line of text and (for an offer) two buttons
  const say = document.createElement('aside'); say.id = 'mis-say'; say.hidden = true; say.setAttribute('aria-live', 'polite');
  say.innerHTML = '<span class="mono small ms-k"></span><p class="serif"></p><div class="ms-b"></div>';
  const line = document.createElement('div'); line.id = 'mis-line'; line.className = 'mono'; line.hidden = true;
  line.innerHTML = '<span class="ml-k"></span><b></b><span class="ml-d"></span>';
  document.body.append(say, line);
  if (!document.getElementById('mis-css')) { // the open journal would cover the objective line and Luna's card: the line gives way (the journal
    // shows the step in hand, highlighted) and Luna speaks from beside it; while seated R rests, so the play button steps aside
    const c = document.createElement('style'); c.id = 'mis-css';
    c.textContent = `body:has(#journal:not([hidden])) #mis-line { display: none; }
body:has(#journal:not([hidden])) #mis-say { right: 368px; }
@media (max-width: 760px) { body:has(#journal:not([hidden])) #mis-say { right: 16px; bottom: 16px; z-index: 15; } }
body.seated .play-btn { display: none !important; }`;
    document.head.append(c);
  }
  let sayT = 0, offerFor = null, pend = null;
  function speak(k, text, buttons = [], ms = 9000) {
    if (document.body.matches('.playing, .racing, .photo')) { pend = [k, text, buttons, ms]; return; } // said once the game or the photo is over
    say.querySelector('.ms-k').textContent = k; say.querySelector('p').textContent = text;
    const b = say.querySelector('.ms-b'); b.textContent = ''; b.hidden = !buttons.length;
    for (const [label, fn, main] of buttons) { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; if (main) x.className = 'main'; x.addEventListener('click', () => { x.blur(); fn(); }); b.append(x); }
    say.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { say.hidden = true; if (offerFor) later(true); }, ms);
  }
  const hush = () => { clearTimeout(sayT); say.hidden = true; pend = null; };

  function accept(id) {
    const m = BY[id]; if (!m) return false; offerFor = null;
    S.active = id; S.step = 0; S.data = {}; save(); lastAt = undefined; hinted = -1;
    speak(`Luna · ${m.name} · 1 of ${m.steps.length}`, m.steps[0].luna); toast(`Mission · ${m.name}`, { keep: true, ms: 2600 }); tasks.redraw();
    return true;
  }
  function abandon() { if (!S.active) return; const m = cur(); S.active = null; S.step = 0; S.data = {}; save(); hush(); toast(`Mission set aside · ${m.name} · start it again from the journal`, { ms: 3200 }); tasks.redraw(); }
  function later(quiet) { offerFor = null; hush(); if (!quiet) toast('Missions wait in the journal · J', { ms: 2600 }); }
  function advance() {
    const m = cur(); S.step++; hinted = -1;
    if (S.step >= m.steps.length) {
      if (!S.done.includes(m.id)) S.done.push(m.id); if (S.done.length >= M.length) ach('missions'); S.active = null; S.step = 0; S.wear = m.stripe; save(); wear(S.wear);
      toast(`Mission complete · ${m.name} · title: ${m.title}`, { keep: true, ms: 5200 }); speak('Luna · mission complete', m.end, [], 10000);
    } else { save(); const st = m.steps[S.step]; toast(`Done · ${txt(m.steps[S.step - 1])}`, { ms: 2600 }); speak(`Luna · ${m.name} · ${S.step + 1} of ${m.steps.length}`, st.luna); lastAt = undefined; }
    tasks.redraw();
  }
  // something happened: does it finish the step in hand?
  function event(k, d = {}) {
    const m = cur(), st = step(); if (!st) return false;
    const e = { k, world, ...d }; if (!st.space && e.world !== m.world) return false;
    if (st.on(e, S.data)) { advance(); return true; }
    const h = st.miss && st.miss(e); if (h && hinted !== S.step) { hinted = S.step; speak('Luna', h, [], 7000); }
    return false;
  }
  tasks.on((id) => { if (!id.startsWith('visit:')) event('task', { id }); });

  // where the step in hand points: a place (the nearest of several), the rings pad, or the highest moon up
  function target(s) {
    const st = step(); if (!st || !s || s.key !== cur().world || !st.where) return null;
    const h = s.here;
    if (st.where === 'pad') { const p = padOf(s.key); return p && { name: 'Ring pad', pos: new THREE.Vector3(p[0], s.ground(p[0], p[1]) + 4, p[1]) }; }
    if (st.where === 'moon') {
      const up = (s.sky || []).filter((b) => b.moon && !b.other && b.dir[1] > 0.05).sort((a, b) => b.dir[1] - a.dir[1])[0]; if (!up) return { none: true };
      return { name: up.name, far: true, alt: Math.round(Math.asin(Math.min(1, up.dir[1])) * 57.3), pos: new THREE.Vector3(h.x + up.dir[0] * 900, h.y + up.dir[1] * 900, h.z + up.dir[2] * 900) };
    }
    const names = [].concat(st.where); let best = null, bd = Infinity;
    for (const q of s.pois) if (names.includes(q.name)) { const d = Math.hypot(q.x - h.x, q.z - h.z); if (d < bd) { bd = d; best = q; } }
    return best && { name: best.name, place: true, pos: new THREE.Vector3(best.x, s.ground(best.x, best.z) + 12, best.z) };
  }
  // Ekatva's river: which bank you are on (on foot or in the rover), and whether the way over went by a ford. Reaching
  // the other bank is a crossing (in the river's bed, more than 40 m from its line, counts as neither bank)
  let bank = 0, viaFord = false;
  function riverWatch(s) {
    if (!s || s.key !== 'ekatva' || !s.st || (s.st.phase !== 'walk' && s.st.phase !== 'drive')) { bank = 0; viaFord = false; return; }
    const h = s.here, dx = h.x - RIVER(h.z), side = dx > 40 ? 1 : dx < -40 ? -1 : 0;
    if (!side) { if (FORDS.some((fz) => Math.abs(h.z - fz) < 70)) viaFord = true; return; }
    if (bank && side !== bank) event('cross', { ford: viaFord, side });
    bank = side; viaFord = false;
  }
  // every frame: s is the surface (or null in space and indoors); show is false where the HUD is not ours
  let lastLine = '';
  function frame(s, show = true) {
    world = s ? s.key : null; riverWatch(s);
    if (pend && !document.body.matches('.playing, .racing, .photo')) { const p = pend; pend = null; speak(...p); }
    if (s && s.st) { const at = s.st.poi ? s.st.poi.name : null, drive = s.st.phase === 'drive';
      if (at !== lastAt || drive !== lastDrive) { lastAt = at; lastDrive = drive; if (at) event('visit', { at, drive }); } }
    const m = cur(), st = step(); line.hidden = !st || !show; if (line.hidden) return;
    let d = '';
    if (!st.space && world !== m.world) d = `on ${m.wn}`;
    else if (s) { const t = target(s), h = s.here;
      if (t && t.none) d = 'no moon is up yet: they rise in turn';
      else if (t && t.far) { const b = ((Math.atan2(t.pos.x - h.x, -(t.pos.z - h.z)) * 180 / Math.PI) + 360) % 360; d = `${t.name} · ${DIRS[Math.round(b / 45) % 8]}, ${t.alt}° up`; }
      else if (t && !(s.st.poi && s.st.poi.name === t.name)) d = fmtM(Math.hypot(t.pos.x - h.x, t.pos.z - h.z)); }
    const k = `${m.name} · ${S.step + 1}/${m.steps.length}`, key = k + txt(st) + d;
    if (key !== lastLine) { lastLine = key; line.querySelector('.ml-k').textContent = k; line.querySelector('b').textContent = txt(st); line.querySelector('.ml-d').textContent = d ? '· ' + d : ''; }
  }
  // the first landing on a world: offer its mission, once (and only when no other is under way)
  function arrive(key) {
    const m = M.find((x) => x.world === key); if (!m || S.offered.includes(key) || S.done.includes(m.id) || S.active) return;
    S.offered.push(key); save();
    setTimeout(() => { if (S.active) return; offerFor = m.id;
      speak(`Luna · a mission on ${m.wn}`, m.offer, [['Accept · J', () => { accept(m.id); tasks.toggle(true); }, true], ['Later', () => later(false)]], 30000); }, 4500);
  }
  addEventListener('keydown', (e) => { // while an offer is up, J takes it (and opens the journal at it)
    if (!offerFor || say.hidden || e.repeat) return;
    if (e.code === 'KeyJ') { e.preventDefault(); e.stopImmediatePropagation(); accept(offerFor); tasks.toggle(true); }
  }, true);

  // the journal's missions section
  tasks.section = (el) => {
    const h = document.createElement('h4'); h.className = 'mono small'; h.textContent = `Missions · ${S.done.length}/${M.length}`; el.append(h);
    const m = cur();
    if (m) {
      const box = document.createElement('div'); box.className = 'ms-cur';
      box.innerHTML = '<b class="serif"></b><span class="mono dim small"></span><ul></ul>';
      box.querySelector('b').textContent = m.name; box.querySelector('span').textContent = `${m.wn} · step ${S.step + 1} of ${m.steps.length}`;
      const ul = box.querySelector('ul');
      m.steps.forEach((st, i) => { const li = document.createElement('li'); li.className = i < S.step ? 'done' : i === S.step ? 'now' : ''; li.textContent = txt(st); ul.append(li); });
      const x = document.createElement('button'); x.type = 'button'; x.className = 'mono small'; x.textContent = 'Abandon'; x.addEventListener('click', abandon); box.append(x);
      el.append(box);
    }
    const ul = document.createElement('ul'); ul.className = 'ms-list';
    for (const o of M) {
      if (m && o.id === m.id) continue;
      const li = document.createElement('li'), ok = S.done.includes(o.id); li.className = ok ? 'done' : '';
      li.innerHTML = '<span></span><span class="mono dim small"></span>'; li.firstChild.textContent = o.name; li.children[1].textContent = ok ? `${o.wn} · ${o.title}` : o.wn;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mono small'; b.textContent = ok ? 'Again' : m ? 'Start instead' : 'Start';
      b.addEventListener('click', () => { accept(o.id); }); li.append(b); ul.append(li);
    }
    el.append(ul);
    if (S.done.length) { // the rewards: titles earned, and the stripes to wear
      const p = document.createElement('div'); p.className = 'ms-rew mono small';
      const t = document.createElement('span'); t.textContent = 'Title · '; const tb = document.createElement('b'); tb.textContent = BY[S.done[S.done.length - 1]].title; t.append(tb); p.append(t);
      const sw = document.createElement('span'); sw.className = 'ms-sw'; sw.append('Stripe ');
      for (const c of [null, ...S.done.map((id) => BY[id].stripe)]) { const b = document.createElement('button'); b.type = 'button'; b.style.background = c || '#c8372a'; b.title = c ? M.find((o) => o.stripe === c).title : 'The suit\'s own red';
        b.setAttribute('aria-label', 'Wear stripe: ' + b.title); if ((S.wear || null) === c) b.className = 'on'; b.addEventListener('click', () => { S.wear = c; save(); wear(c); tasks.redraw(); }); sw.append(b); }
      p.append(sw); el.append(p);
    }
  };
  return { event, frame, arrive, accept, abandon, label: (s) => { const t = target(s); return t && !t.none ? { name: t.name, pos: t.pos, mission: true, far: !!t.far } : null; },
    get state() { return S; }, get list() { return M; }, get stripe() { return S.wear; }, get offering() { return offerFor; },
    reset() { Object.assign(S, { active: null, step: 0, data: {}, done: [], offered: [], wear: null }); save(); hush(); tasks.redraw(); } }; // reset: for tests
}
