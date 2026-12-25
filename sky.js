// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// The real sky, with no upkeep: Earth's Moon tonight (its phase from the date), and a calendar of what is on in the
// sky. Meteor showers and the seasons repeat every year from one table; full and new moons and supermoons are worked
// out from the Moon's orbit (Meeus, Astronomical Algorithms, ch. 47-49, the main terms); eclipses 2026-2035 come
// from NASA's catalogue (eclipse.gsfc.nasa.gov); spacewalks, dockings and landings are read live from Launch Library 2.
// Every event has a start and an end and is only "on" inside them, so nothing ever has to be taken out by hand.
// Test aid: ?date=2026-12-14 (or 2026-12-14T03:00) sets the clock to that local time (22:00 if no time is given).
import * as THREE from 'three';

const DAY = 864e5, HOUR = 36e5, RAD = Math.PI / 180;
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const OFFSET = (() => { const d = Q.get('date'); if (!d) return 0; const t = new Date(d.includes('T') ? d : d + 'T22:00').getTime(); return isNaN(t) ? 0 : t - Date.now(); })();
export const skyNow = () => Date.now() + OFFSET; // the clock everything in the sky runs on (the real one, unless ?date=)

const jd = (ms) => ms / DAY + 2440587.5, msOf = (jd) => (jd - 2440587.5) * DAY;
const sinD = (x) => Math.sin(x * RAD), cosD = (x) => Math.cos(x * RAD);
const mod = (x, m) => ((x % m) + m) % m;

// ---------- Earth's Moon ----------
// the Moon's elongation from the Sun (deg, 0 new, 180 full) and its distance (km), from the main periodic terms
function moonGeo(ms) {
  const T = (jd(ms) - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  const elong = mod(D + 6.289 * sinD(Mp) - 2.1 * sinD(M) + 1.274 * sinD(2 * D - Mp) + 0.658 * sinD(2 * D) + 0.214 * sinD(2 * Mp) + 0.11 * sinD(D), 360);
  const km = 385000.56 - 20905.355 * cosD(Mp) - 3699.111 * cosD(2 * D - Mp) - 2955.968 * cosD(2 * D) - 569.925 * cosD(2 * Mp) + 48.888 * cosD(M) - 3.149 * cosD(2 * F)
    + 246.158 * cosD(2 * D - 2 * Mp) - 152.138 * cosD(2 * D - M - Mp) - 170.733 * cosD(2 * D + Mp) - 204.586 * cosD(2 * D - M) - 129.62 * cosD(Mp - M) + 108.743 * cosD(D) + 104.755 * cosD(Mp + M);
  return { elong, km };
}
const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
// tonight's Moon: frac 0..1 through the month (0 new, 0.5 full), lit fraction, its name, waxing or not
export function moonTonight(ms = skyNow()) {
  const { elong, km } = moonGeo(ms), illum = (1 - cosD(elong)) / 2, frac = elong / 360;
  const pct = Math.round(illum * 100);
  // the quarter names belong to a moment; a day either side they read as that phase (a half-lit moon is "first quarter")
  const name = pct >= 98 ? PHASES[4] : pct <= 2 ? PHASES[0] : Math.abs(pct - 50) <= 3 ? PHASES[frac < 0.5 ? 2 : 6] : PHASES[frac < 0.5 ? (pct < 50 ? 1 : 3) : (pct < 50 ? 7 : 5)];
  return { frac, illum, pct, name, waxing: frac < 0.5, km: Math.round(km), text: `${name} · ${pct}%` };
}
// the true moment of the k-th new moon (k integer) or full moon (k + 0.5) since 2000, Meeus ch. 49
function truePhase(k) {
  const T = k / 1236.85, E = 1 - 0.002516 * T - 0.0000074 * T * T, full = mod(k, 1) > 0.25;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T, Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T, F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T, Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T;
  let j = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T;
  j += (full ? -0.40614 : -0.4072) * sinD(Mp) + (full ? 0.17302 : 0.17241) * E * sinD(M) + (full ? 0.01614 : 0.01608) * sinD(2 * Mp) + (full ? 0.01043 : 0.01039) * sinD(2 * F)
    + (full ? 0.00734 : 0.00739) * E * sinD(Mp - M) - (full ? 0.00515 : 0.00514) * E * sinD(Mp + M) + (full ? 0.00209 : 0.00208) * E * E * sinD(2 * M) - 0.00111 * sinD(Mp - 2 * F) - 0.00057 * sinD(Mp + 2 * F)
    + 0.00056 * E * sinD(2 * Mp + M) - 0.00042 * sinD(3 * Mp) + 0.00042 * E * sinD(M + 2 * F) + 0.00038 * E * sinD(M - 2 * F) - 0.00024 * E * sinD(2 * Mp - M) - 0.00017 * sinD(Om);
  return msOf(j) - 69e3; // TT to UT, near enough
}
// the new and full moons from a little before `from` to `to`, each with its distance (a supermoon is a full moon near perigee)
function moonPhases(from, to) {
  const out = []; let k = Math.floor((jd(from) - 2451550.1) / 29.530588861) - 1;
  for (; ; k += 0.5) {
    const t = truePhase(k); if (t > to) break; if (t < from - 2 * DAY) continue;
    out.push({ t, full: mod(k, 1) > 0.25, km: Math.round(moonGeo(t).km) });
  }
  return out;
}

// ---------- the yearly table ----------
// meteor showers, IMO working list: active window, peak (month, day), zenithal hourly rate, radiant (az, alt as seen from mid-northern
// latitudes before dawn, near enough for a game sky)
const SHOWERS = [
  { id: 'qua', name: 'Quadrantids', from: [12, 28], to: [1, 12], peak: [1, 4], zhr: 80, rad: [40, 55] },
  { id: 'lyr', name: 'Lyrids', from: [4, 14], to: [4, 30], peak: [4, 22], zhr: 18, rad: [80, 70] },
  { id: 'eta', name: 'Eta Aquariids', from: [4, 19], to: [5, 28], peak: [5, 6], zhr: 50, rad: [110, 25] },
  { id: 'sda', name: 'Southern Delta Aquariids', from: [7, 12], to: [8, 23], peak: [7, 31], zhr: 25, rad: [180, 35] },
  { id: 'per', name: 'Perseids', from: [7, 17], to: [8, 24], peak: [8, 12], zhr: 100, rad: [40, 60] },
  { id: 'dra', name: 'Draconids', from: [10, 6], to: [10, 10], peak: [10, 8], zhr: 10, rad: [320, 60] },
  { id: 'ori', name: 'Orionids', from: [10, 2], to: [11, 7], peak: [10, 21], zhr: 20, rad: [150, 50] },
  { id: 'leo', name: 'Leonids', from: [11, 6], to: [11, 30], peak: [11, 17], zhr: 15, rad: [120, 55] },
  { id: 'gem', name: 'Geminids', from: [12, 4], to: [12, 20], peak: [12, 14], zhr: 150, rad: [200, 70] },
  { id: 'urs', name: 'Ursids', from: [12, 17], to: [12, 26], peak: [12, 22], zhr: 10, rad: [10, 45] },
];
const local = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();
function showerIn(s, y) { // the shower whose peak falls in year y (a window that crosses New Year starts the year before)
  const y0 = s.from[0] > s.peak[0] ? y - 1 : y, y1 = s.to[0] < s.peak[0] ? y + 1 : y;
  return { start: local(y0, ...s.from), end: local(y1, ...s.to) + DAY - 1, peak: local(y, ...s.peak, 2) };
}
// equinoxes and solstices: Meeus ch. 27 mean values (good to well within the day)
function seasons(y) {
  const Y = (y - 2000) / 1000, P = (a, b, c, d, e) => msOf(a + b * Y + c * Y * Y + d * Y ** 3 + e * Y ** 4);
  return [
    ['March equinox', P(2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057)],
    ['June solstice', P(2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003)],
    ['September equinox', P(2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078)],
    ['December solstice', P(2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032)],
  ];
}
// eclipses 2026-2035, NASA's five-millennium catalogue (greatest eclipse, TD ≈ UT); penumbral lunar eclipses left out, as they are barely seen
const ECLIPSES = [
  ['2026-02-17T12:13', 'Annular solar eclipse', 'Annular over Antarctica; partial in s Argentina, Chile, s Africa'],
  ['2026-03-03T11:35', 'Total lunar eclipse', 'e Asia, Australia, Pacific, the Americas'],
  ['2026-08-12T17:47', 'Total solar eclipse', 'Total in Greenland, Iceland, Spain; partial in Europe, n North America, w Africa'],
  ['2026-08-28T04:14', 'Partial lunar eclipse', 'e Pacific, the Americas, Europe, Africa'],
  ['2027-02-06T16:01', 'Annular solar eclipse', 'Annular in Chile, Argentina, the Atlantic; partial in South America, w and s Africa'],
  ['2027-08-02T10:08', 'Total solar eclipse', 'Total in Morocco, Spain, Algeria, Libya, Egypt, Saudi Arabia, Yemen, Somalia'],
  ['2028-01-12T04:14', 'Partial lunar eclipse', 'the Americas, Europe, Africa'],
  ['2028-01-26T15:09', 'Annular solar eclipse', 'Annular in Ecuador, Peru, Brazil, Suriname, Spain, Portugal'],
  ['2028-07-06T18:21', 'Partial lunar eclipse', 'Europe, Africa, Asia, Australia'],
  ['2028-07-22T02:57', 'Total solar eclipse', 'Total in Australia and New Zealand; partial in SE Asia'],
  ['2028-12-31T16:53', 'Total lunar eclipse', 'Europe, Africa, Asia, Australia, Pacific'],
  ['2029-01-14T17:14', 'Partial solar eclipse', 'North and Central America'],
  ['2029-06-26T03:23', 'Total lunar eclipse', 'the Americas, Europe, Africa, Middle East'],
  ['2029-12-20T22:43', 'Total lunar eclipse', 'the Americas, Europe, Africa, Asia'],
  ['2030-06-01T06:29', 'Annular solar eclipse', 'Annular in Algeria, Tunisia, Greece, Turkey, Russia, n China, Japan'],
  ['2030-06-15T18:35', 'Partial lunar eclipse', 'Europe, Africa, Asia, Australia'],
  ['2030-11-25T06:52', 'Total solar eclipse', 'Total in Botswana, South Africa, Australia'],
  ['2031-05-21T07:16', 'Annular solar eclipse', 'Annular in Angola, Zambia, Tanzania, s India, Malaysia, Indonesia'],
  ['2031-11-14T21:08', 'Hybrid solar eclipse', 'Central over the Pacific and Panama; partial in s US, Central America'],
  ['2032-04-25T15:15', 'Total lunar eclipse', 'e Africa, Asia, Australia, Pacific'],
  ['2032-05-09T13:27', 'Annular solar eclipse', 'Annular over the s Atlantic; partial in s South America, s Africa'],
  ['2032-10-18T19:04', 'Total lunar eclipse', 'Africa, Europe, Asia, Australia'],
  ['2032-11-03T05:34', 'Partial solar eclipse', 'Asia'],
  ['2033-03-30T18:03', 'Total solar eclipse', 'Total in e Russia and Alaska; partial in North America'],
  ['2033-04-14T19:14', 'Total lunar eclipse', 'Europe, Africa, Asia, Australia'],
  ['2033-09-23T13:55', 'Partial solar eclipse', 's South America, Antarctica'],
  ['2033-10-08T10:56', 'Total lunar eclipse', 'Asia, Australia, Pacific, the Americas'],
  ['2034-03-20T10:19', 'Total solar eclipse', 'Total from Nigeria and Chad through Egypt, Saudi Arabia, Iran, Pakistan, India to China'],
  ['2034-09-12T16:19', 'Annular solar eclipse', 'Annular in Chile, Bolivia, Argentina, Paraguay, Brazil'],
  ['2034-09-28T02:48', 'Partial lunar eclipse', 'the Americas, Europe, Africa'],
  ['2035-03-09T23:06', 'Annular solar eclipse', 'Annular in New Zealand and the Pacific; partial in Australia'],
  ['2035-08-19T01:12', 'Partial lunar eclipse', 'the Americas, Europe, Africa, Middle East'],
  ['2035-09-02T01:57', 'Total solar eclipse', 'Total in China, Korea, Japan, the Pacific'],
].map(([d, name, where]) => ({ t: Date.parse(d + 'Z'), name, where }));

// ---------- live: spacewalks, dockings, landings (Launch Library 2, cached for hours: the free tier allows ~15 requests an hour) ----------
let live = []; const LKEY = 'viyat-live-ll2events';
(function loadLive(n = 0) {
  if (typeof fetch === 'undefined' || Q.has('shot')) return;
  try { const v = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (v && Date.now() - v.t < 4 * HOUR) { live = v.d; return; } if (v) live = v.d; } catch {}
  fetch('https://ll.thespacedevs.com/2.2.0/event/upcoming/?limit=10&mode=list', { signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((d) => { live = (d.results || []).filter((e) => e.date).map((e) => ({ name: e.name, type: e.type && e.type.name || 'Event', where: e.location || '', t: Date.parse(e.date) }));
      try { localStorage.setItem(LKEY, JSON.stringify({ t: Date.now(), d: live })); } catch {} })
    .catch(() => setTimeout(() => loadLive(n + 1), ([60, 300, 900][n] || 3600) * 1000)); // offline or rate-limited: ask again later, more and more rarely
})();

// ---------- the calendar ----------
// every event near `now`: { id, kind, name, note, start, end, peak, on }, sorted by start; `on` when now is inside its window
export function skyEvents(now = skyNow()) {
  const ev = [], y = new Date(now).getFullYear(), from = now - 40 * DAY, to = now + 120 * DAY;
  for (const yy of [y - 1, y, y + 1]) {
    for (const s of SHOWERS) { const w = showerIn(s, yy); ev.push({ id: `${s.id}${yy}`, kind: 'meteors', name: `${s.name} meteor shower`, short: s.name, note: `Peak ${day(w.peak)} · up to ${s.zhr} an hour in a dark sky`, start: w.start, end: w.end, peak: w.peak, shower: s }); }
    for (const [name, t] of seasons(yy)) ev.push({ id: `${name}${yy}`, kind: 'season', name, note: when(t), start: t - 12 * HOUR, end: t + 12 * HOUR, peak: t });
  }
  for (const p of moonPhases(from, to)) {
    const sup = p.full && p.km < 361900;
    ev.push({ id: `${p.full ? 'full' : 'new'}${Math.round(p.t / DAY)}`, kind: 'moon', name: sup ? 'Supermoon (full moon near perigee)' : p.full ? 'Full moon' : 'New moon', short: sup ? 'Supermoon' : p.full ? 'Full moon' : 'New moon',
      note: `${when(p.t)}${p.full ? ` · ${Math.round(p.km).toLocaleString('en-GB')} km away` : ' · dark skies, best for faint stars'}`, start: p.t - 18 * HOUR, end: p.t + 18 * HOUR, peak: p.t, full: p.full, sup });
  }
  for (const e of ECLIPSES) ev.push({ id: 'ecl' + e.t, kind: 'eclipse', name: e.name, note: `${when(e.t)} · ${e.where}`, start: e.t - 3 * HOUR, end: e.t + 3 * HOUR, peak: e.t });
  for (const e of live) ev.push({ id: 'll2' + e.t + e.name.slice(0, 12), kind: 'live', name: e.name, note: `${e.type} · ${when(e.t)}${e.where ? ' · ' + e.where : ''}`, start: e.t - 2 * HOUR, end: e.t + 2 * HOUR, peak: e.t });
  return ev.filter((e) => e.end > from && e.start < to).map((e) => ({ ...e, on: now >= e.start && now <= e.end })).sort((a, b) => a.start - b.start);
}
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const when = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// how busy the meteor sky is now: 0 none, ~1 at a big shower's peak; and the shower, for its radiant
export function meteorActivity(now = skyNow()) {
  let best = { rate: 0, shower: null };
  for (const e of skyEvents(now)) if (e.on && e.kind === 'meteors') {
    const dd = (now - e.peak) / DAY, r = Math.sqrt(e.shower.zhr / 150) * (0.2 + 0.8 * Math.exp(-dd * dd / 2.5));
    if (r > best.rate) best = { rate: r, shower: e.shower };
  }
  return best;
}
// what is on now and what comes next, for the card and for Luna
export function skyTonight(now = skyNow()) {
  const ev = skyEvents(now);
  return { on: ev.filter((e) => e.on), next: ev.filter((e) => e.start > now).sort((a, b) => a.peak - b.peak).slice(0, 7), moon: moonTonight(now) };
}

// ---------- meteors: short additive streaks on the sky, coming out of the shower's radiant ----------
// dist: how far from the eye they are drawn; minAlt: none below this (sine of the height), so they stay above the land
export function createMeteors({ dist = 2400, minAlt = 0.12, n = 16 } = {}) {
  const pos = new Float32Array(n * 6), col = new Float32Array(n * 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  obj.frustumCulled = false; obj.renderOrder = 1e6 + 2;
  const streaks = []; const rad = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ax = new THREE.Vector3();
  let acc = 0;
  return {
    obj, get streaking() { return streaks.length > 0; },
    // rate: meteors a second; vis: 0..1 how dark and clear the sky is; shower: its radiant, or null for strays
    update(dt, eye, rate, vis, shower) {
      obj.position.copy(eye);
      if (vis > 0.02 && rate > 0) { acc += dt * rate; while (acc > 1) { acc--; spawn(shower); } }
      else acc = 0;
      pos.fill(0); col.fill(0);
      for (let i = streaks.length - 1; i >= 0; i--) { const m = streaks[i]; m.t += dt; if (m.t > m.T) { streaks.splice(i, 1); continue; } }
      streaks.forEach((m, i) => {
        if (i >= n) return; const k = m.t / m.T, head = Math.min(1, k * 1.15), tail = Math.max(0, k - 0.35) * 1.1;
        a.copy(m.p).applyAxisAngle(m.ax, m.len * head).multiplyScalar(dist); b.copy(m.p).applyAxisAngle(m.ax, m.len * tail).multiplyScalar(dist);
        pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
        const f = Math.sin(Math.PI * k) * m.br * vis; col.set([f, f * 0.96, f * 0.88, 0, 0, 0], i * 6);
      });
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
  function spawn(shower) {
    if (streaks.length >= n) return;
    // the radiant: a point on the sky (east, up, south); a meteor starts 15-70° from it and runs away from it along a great circle
    if (shower) { const az = shower.rad[0] * RAD, alt = shower.rad[1] * RAD; rad.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)); }
    else rad.randomDirection();
    for (let tries = 0; tries < 8; tries++) {
      const p = new THREE.Vector3().randomDirection(); const ang = rad.angleTo(p);
      if (ang < 0.26 || ang > 1.2 || p.y < minAlt) continue;
      ax.crossVectors(rad, p).normalize();
      streaks.push({ p, ax: ax.clone(), t: 0, T: 0.35 + Math.random() * 0.6, len: 0.08 + Math.random() * 0.18, br: 0.6 + Math.random() ** 3 * 2.2 }); return;
    }
  }
}
