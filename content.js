// Viyat · made by Keshav Laddha (github.com/keshav-const)
//
// What the boards, screens and places say, read live from public sources instead of being written into the game:
// each place has a theme and a list of Wikipedia articles on it (one batch request fetches the opening of up to
// twenty, with a picture), the Foundry reads the next launches (Launch Library 2) and the latest spaceflight news
// (Spaceflight News API), and arriving on a world brings a trivia question (Open Trivia DB). Everything is cached in
// this browser for a while so a revisit is instant and the sources are asked rarely. Offline, a board shows the names
// it would have read about. A board turns to its next item every 40 seconds while the tab is visible.

import { moonTonight } from './sky.js';

export const MAKER = 'Keshav Laddha';
export const MAKER_HANDLE = 'keshav-const';

const TOPICS = {
  fort: ['Mehrangarh', 'Amber Fort', 'Jaisalmer Fort', 'Chittor Fort', 'Kumbhalgarh', 'Ranthambore Fort', 'Junagarh Fort', 'Hawa Mahal', 'City Palace, Udaipur', 'Chand Baori', 'Gwalior Fort', 'Golconda Fort', 'Jantar Mantar, Jaipur', 'Nahargarh Fort', 'Jal Mahal', 'Hill Forts of Rajasthan'],
  books: ['Panchatantra', 'Arthashastra', 'Gitanjali', 'Malgudi Days', 'Godaan', 'Tirukkural', 'Abhijnanashakuntalam', 'One Hundred Years of Solitude', 'Don Quixote', 'Meditations', 'The Tale of Genji', 'Pride and Prejudice', 'Foundation (Asimov novel)', 'Dune (novel)', 'The Little Prince'],
  myth: ['Mahabharata', 'Ramayana', 'Bhagavad Gita', 'Upanishads', 'Stoicism', 'Samkhya', 'Nyaya', 'Norse mythology', 'Epic of Gilgamesh', 'Buddhist philosophy', 'Tao Te Ching', 'Advaita Vedanta', 'Greek mythology', 'Jataka tales'],
  screen: ['Pather Panchali', 'Satyajit Ray', 'Sholay', 'Mughal-e-Azam', 'Raga', 'Ravi Shankar', 'A. R. Rahman', 'Lata Mangeshkar', 'Hindustani classical music', 'Carnatic music', 'Tabla', 'Sitar', '2001: A Space Odyssey (film)', 'Interstellar (film)', 'Seven Samurai', 'Mother India'],
  cricket: ['Sachin Tendulkar', 'Don Bradman', '1983 Cricket World Cup', '2011 Cricket World Cup', 'The Ashes', 'Kapil Dev', 'MS Dhoni', 'Muttiah Muralitharan', 'Test cricket', "Wisden Cricketers' Almanack", 'Sunil Gavaskar', 'Anil Kumble', 'Garfield Sobers', 'Brian Lara', 'Shane Warne', 'Virat Kohli'],
  grounds: ["Lord's", 'Melbourne Cricket Ground', 'Eden Gardens', 'Wankhede Stadium', 'Sydney Cricket Ground', 'The Oval', 'Narendra Modi Stadium', 'Newlands Cricket Ground'],
  sport: ['FIFA World Cup', 'Olympic Games', 'Wimbledon Championships', 'Kabaddi', 'Field hockey at the Summer Olympics', 'Tour de France', 'Chess', 'Formula One', 'Dhyan Chand', 'Kho kho', 'Badminton', 'Marathon'],
  sky: ['Andromeda Galaxy', 'Orion Nebula', 'Pillars of Creation', 'Crab Nebula', 'Betelgeuse', 'Sagittarius A*', 'Pleiades', 'Ring Nebula', 'Whirlpool Galaxy', 'Proxima Centauri', 'Messier 87', 'Omega Centauri', 'Saturn', 'Jupiter', 'Olympus Mons', "Halley's Comet"],
  deep: ['Hubble Ultra-Deep Field', 'Sombrero Galaxy', 'Large Magellanic Cloud', 'Horsehead Nebula', 'Eagle Nebula', "Cat's Eye Nebula", 'Triangulum Galaxy', 'Centaurus A', 'Carina Nebula', "Stephan's Quintet", 'Cosmic microwave background', 'Bullet Cluster'],
  eng: ['Burj Khalifa', 'Chenab Rail Bridge', 'Large Hadron Collider', 'James Webb Space Telescope', 'Chandrayaan-3', 'Panama Canal', 'Linux kernel', 'Apollo Guidance Computer', 'Transistor', 'World Wide Web', 'Three Gorges Dam', 'International Space Station', 'Statue of Unity', 'Mangalyaan', 'Golden Gate Bridge', 'Delhi Metro'],
};
// Open Trivia DB categories by world: History, Sports, Science: Computers, Science & Nature
const TRIVIA = { ekatva: 23, arena: 21, technova: 18, cosmos: 17 };

const HOUR = 3600e3;
const store = {
  get(k, ttl) {
    try { const v = JSON.parse(localStorage.getItem('viyat-live-' + k) || 'null'); if (v && Date.now() - v.t < ttl) return v.d; } catch {}
    return null;
  },
  set(k, d) { try { localStorage.setItem('viyat-live-' + k, JSON.stringify({ t: Date.now(), d })); } catch {} },
};
const json = (url) => fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${url.split('?')[0]}`))));
// Wikipedia asks to be read politely: its requests go one after another, not all at once
let wikiChain = Promise.resolve();
const wikiJson = (url) => { const p = wikiChain.then(() => json(url)); wikiChain = p.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 250))); return p; };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const decode = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };

// an article's opening without its asides: pronunciations, other scripts and alternative names sit in brackets
function clean(t) {
  let out = '', depth = 0;
  for (const ch of t) { if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1); else if (!depth) out += ch; }
  return out.replace(/\s+([,.;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
// the opening of every article on a topic, with a picture where it has one (one request, cached for a week)
async function wiki(key) {
  const hit = store.get('wiki2-' + key, 7 * 24 * HOUR); if (hit) return shuffle(hit);
  const titles = TOPICS[key].slice(0, 20).join('|');
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&origin=*&prop=extracts|pageimages|info&inprop=url&exintro=1&explaintext=1&exsentences=4&exlimit=20&piprop=thumbnail&pithumbsize=640&titles=${encodeURIComponent(titles)}`;
  const d = await wikiJson(url);
  const items = (d.query?.pages || []).filter((p) => p.extract && !p.missing).map((p) => ({ title: p.title, text: clean(p.extract.replace(/\s+/g, ' ')), img: p.thumbnail?.source || null, src: 'Wikipedia', url: p.fullurl }));
  if (items.length) store.set('wiki2-' + key, items);
  return shuffle(items);
}
async function launches() {
  const hit = store.get('launches', 6 * HOUR); if (hit) return hit;
  const d = await json('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&mode=list');
  const items = (d.results || []).map((l) => ({ title: l.name, text: [l.lsp_name, l.location].filter(Boolean).join(' · '), date: l.net, status: l.status?.abbrev || '', src: 'Launch Library 2' }));
  if (items.length) store.set('launches', items);
  return items;
}
async function news() {
  const hit = store.get('news', 3 * HOUR); if (hit) return hit;
  const d = await json('https://api.spaceflightnewsapi.net/v4/articles/?limit=10');
  const items = (d.results || []).map((a) => ({ title: a.title, text: a.summary, img: a.image_url || null, date: a.published_at, src: a.news_site, url: a.url }));
  if (items.length) store.set('news', items);
  return items;
}
// a list of multiple-choice questions in one Open Trivia DB category, with their wrong answers (cached 12 h)
export async function triviaList(cat) {
  let list = store.get('trivia2-' + cat, 12 * HOUR);
  if (list && list.length >= 5) return shuffle(list);
  const d = await json(`https://opentdb.com/api.php?amount=12&category=${cat}&type=multiple`);
  list = (d.results || []).map((q) => ({ q: decode(q.question), a: decode(q.correct_answer), wrong: q.incorrect_answers.map(decode) }));
  if (list.length) store.set('trivia2-' + cat, list);
  return shuffle(list);
}
export async function trivia(world) {
  const cat = TRIVIA[world]; if (!cat) return null;
  try { const l = await triviaList(cat); return l[0] || null; } catch { return null; }
}
// the items of a theme that have a picture, for the picture quizzes (waits for the feed to load, up to 8 s)
export function pictures(key) {
  return new Promise((res) => {
    const f = feed(key), t0 = Date.now();
    // photographs only: a chart, map, locator, logo or diagram (usually an SVG) names its subject and gives it away
    const photo = (u) => u && !/\.svg|map|chart|locator|location|logo|signature|flag|diagram|constellation|_in_|labeled|labelled/i.test(decodeURIComponent(u));
    const look = () => { const it = f.live ? f.items.filter((i) => photo(i.img)) : []; if (it.length >= 4 || Date.now() - t0 > 8000) res(shuffle(it)); else setTimeout(look, 300); };
    look();
  });
}

// on this day, from Wikipedia's selected anniversaries, leaving out the days' killings and wars (cached a day)
async function onthisday() {
  const now = new Date(), mm = String(now.getMonth() + 1).padStart(2, '0'), dd = String(now.getDate()).padStart(2, '0');
  const hit = store.get(`otd2-${mm}${dd}`, 24 * HOUR); if (hit) return shuffle(hit);
  const d = await wikiJson(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`);
  const grim = /\b(kill|massacre|attack|bomb|war\b|wars\b|died|death|dead|shoot|terror|murder|genocide|execut|invad|crash|disaster|riot)/i;
  const items = (d.selected || []).filter((e) => !grim.test(e.text)).map((e) => ({ title: `${e.year}`, text: clean(e.text), img: e.pages?.[0]?.thumbnail?.source || null, src: 'Wikipedia · on this day' }));
  if (items.length) store.set(`otd2-${mm}${dd}`, items);
  return shuffle(items);
}
// the maker's own signal: his most recently pushed public repositories (GitHub, cached an hour)
async function github() {
  const hit = store.get('github', HOUR); if (hit) return hit;
  const d = await json(`https://api.github.com/users/${MAKER_HANDLE}/repos?sort=pushed&per_page=8`);
  const items = (d || []).filter((r) => !r.fork).map((r) => ({ title: r.name, text: r.description || '', lang: r.language || '', date: r.pushed_at, src: 'GitHub', url: r.html_url }));
  if (items.length) store.set('github', items);
  return items;
}
export function ago(iso) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 * 2 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}

// offline: the board names what it would have read about
const offline = (key) => shuffle(TOPICS[key] || []).map((t) => ({ title: t, text: '', img: null, src: 'offline' }));

// ---------- feeds: one per theme, shared by every board and place that shows it ----------
const SOURCES = { launches, news, onthisday, github };
const feeds = new Map();
function feed(key) {
  let f = feeds.get(key);
  if (f) return f;
  f = { items: SOURCES[key] ? [] : offline(key), i: 0, subs: new Set(), live: false, key };
  feeds.set(key, f);
  // a source that fails (offline, busy, rate-limited) is asked again later: 15 s, 45 s, 2 min, then every 5 min
  const load = (n) => (SOURCES[key] || (() => wiki(key)))()
    .then((items) => { if (items && items.length) { f.items = items; f.i = 0; f.live = true; f.subs.forEach((cb) => cb(f)); } else throw new Error('empty'); })
    .catch((e) => { console.debug(`[viyat] ${key} not read (${e && e.message}); again in ${[15, 45, 120][n] || 300} s`); setTimeout(() => load(n + 1), ([15, 45, 120][n] || 300) * 1000); });
  load(0);
  return f;
}
// turn every feed to its next item now and then, only while someone is looking
setInterval(() => {
  if (typeof document !== 'undefined' && document.hidden) return;
  for (const f of feeds.values()) if (f.items.length > 1 && f.subs.size) { f.i = (f.i + 1) % f.items.length; f.subs.forEach((cb) => cb(f)); }
}, 40000);

// call back now with what there is, and again whenever the feed loads or turns
export function subscribe(key, cb) { const f = feed(key); f.subs.add(cb); cb(f); return () => f.subs.delete(cb); }
export function current(key, k = 0) { const f = feed(key); return f.items.length ? f.items[(f.i + k) % f.items.length] : null; }

// the opening sentence or two of an item, cut to fit
const ABBR = /^(lit|approx|ca|St|Dr|Mr|Mrs|Ms|Jr|Sr|vs|No|Mt|Gen|Col|Lt|Capt|Prof|Inc|Ltd|Co)\.$/;
export function lead(text, max = 220) {
  if (!text) return '';
  const words = String(text).split(/\s+/);
  let out = '', best = '';
  for (const w of words) {
    const next = out ? out + ' ' + w : w;
    if (next.length > max) break;
    out = next;
    // a sentence ends on . ! or ? unless the word is an initial or a short abbreviation (U.S., St., Dr., c.)
    if (/[.!?]["')\]]?$/.test(w) && !/^([A-Z]\.)+$/.test(w) && w.replace(/[^A-Za-z]/g, '').length > 2 && !ABBR.test(w)) best = out;
  }
  if (best) return best;
  return out.length < String(text).length ? out.replace(/[,;:]?$/, '') + '…' : out;
}

// ---------- places: the card you see near a place keeps its line about the theme and adds what the feed holds ----------
const PLACE_FEED = { 'The Fort': 'fort', 'The river': 'books', 'Russet forest': 'myth', 'The Amphitheatre': 'screen', 'The Ground': 'grounds', 'The Pavilion': 'cricket', 'The Grand Arena': 'sport', 'The Observatory': 'sky', 'The Array': 'news', 'The Great Telescope': 'deep', 'The Workshop': 'eng', 'Antenna mast': 'github', 'The Foundry': 'launches' };
export function livePlace(p) {
  const key = PLACE_FEED[p.name]; if (!key) return p;
  const base = String(p.text).replace(/\s*\[(CONTENT|LIVE DATA)[^\]]*\]\s*/g, '').trim();
  const baseLine = base.replace(/\s+[^.]*:$/, ''); // a line that only led into the live part ("The great grounds of the game:") goes
  feed(key);
  // more: what the theme's feed holds right now (shown only when asked for, I); text: the line and that, for the scan
  const more = () => {
    // the Observatory also says what the real Moon looks like from Earth tonight (sky.js, worked out from the date)
    if (p.name === 'The Observatory') { const m = moonTonight(), it = current(key), live = it && feeds.get(key).live;
      return `The Moon from Earth tonight: ${m.name.toLowerCase()}, ${m.pct}% lit.${live ? ` ${it.title}: ${lead(it.text, 200)}` : ''}`; }
    const it = current(key); if (!it || !feeds.get(key).live) return null;
    if (key === 'github') return `Last signal from ${MAKER_HANDLE}: ${it.title}${it.lang ? ` (${it.lang})` : ''}, pushed ${ago(it.date)}.`;
    if (key === 'news') return `On the wire: ${it.title}.`;
    if (key === 'launches') return `Next launch: ${it.title}${it.date ? `, ${new Date(it.date).toUTCString().slice(5, 22)} UTC` : ''}.`;
    return `${key === 'grounds' ? 'One of the great grounds · ' : ''}${it.title}: ${lead(it.text, 260)}`;
  };
  Object.defineProperty(p, 'base', { value: baseLine, configurable: true, enumerable: true });
  Object.defineProperty(p, 'more', { get: more, configurable: true, enumerable: true });
  Object.defineProperty(p, 'text', { get() { const m = more(); return m ? `${baseLine} ${m}` : baseLine; }, configurable: true, enumerable: true });
  return p;
}

// ---------- drawing an item on a canvas: picture, title, wrapped text, source line ----------
const imgs = new Map();
// a picture that may be drawn on a texture: asked for with CORS, so a server that does not allow it is skipped
export function picture(url, cb) {
  if (!url) return;
  let e = imgs.get(url);
  if (e) { if (e.ok) cb(e.im); else if (!e.failed) e.cbs.push(cb); return; }
  const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
  e = { im, ok: false, failed: false, cbs: [cb] }; imgs.set(url, e);
  im.onload = () => { e.ok = true; e.cbs.forEach((f) => f(im)); e.cbs = []; };
  im.onerror = () => { e.failed = true; e.cbs = []; };
  im.src = url;
}
export function cover(x, im, X, Y, W, H) {
  const r = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.drawImage(im, X + (W - w) / 2, Y + (H - h) / 2, w, h); x.restore();
}
export function wrap(x, text, X, Y, W, lineH, maxLines) {
  const words = String(text).split(/\s+/); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? line + ' ' + words[i] : words[i];
    if (x.measureText(t).width > W && line) {
      if (n === maxLines - 1) { let l = line; while (l && x.measureText(l + '…').width > W) l = l.slice(0, -1); x.fillText(l + '…', X, Y + n * lineH); return n + 1; }
      x.fillText(line, X, Y + n * lineH); n++; line = words[i];
    } else line = t;
  }
  if (line) { x.fillText(line, X, Y + n * lineH); n++; }
  return n;
}
