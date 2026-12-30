// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Saving a photo (photo mode, on a planet: O, then Enter or Save). The frame is drawn again and read back in the same
// task (the drawing buffer is not kept between frames), so the picture has no HUD in it. It goes on a 2-D canvas in a
// thin dark mount with a caption strip (the place, the world, the local time there and today's date, and a small
// VIYAT mark) and is downloaded as a PNG. The last six are kept as small thumbnails in this browser.

const KEY = 'viyat-photos', KEEP = 6;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; } };
const slug = (s) => String(s || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'somewhere';
const pad = (n) => String(n).padStart(2, '0');

export function createPhoto({ renderNow, info, toast, onSave = () => {} }) {
  // renderNow(): draws the frame and returns the WebGL canvas; info(): { world, place, local ('14:32'), date (Date) }
  const bar = document.createElement('div'); bar.id = 'photo-bar'; bar.className = 'mono';
  bar.innerHTML = '<button type="button" data-a="save">Save photo · Enter</button><button type="button" data-a="gal">Photos</button><button type="button" data-a="out">Leave</button><span class="small dim">O or Esc to leave</span>';
  const gal = document.createElement('div'); gal.id = 'photo-gal'; gal.hidden = true; gal.setAttribute('role', 'dialog'); gal.setAttribute('aria-label', 'Recent photos');
  gal.innerHTML = '<header><div><span class="mono small dim">Photo mode</span><h2>Recent photos</h2></div><button type="button" data-a="x" aria-label="Close">Close · Esc</button></header><div class="pg-grid"></div><p class="mono small dim">The last six, kept small in this browser. The full pictures are in your downloads.</p>';
  document.body.append(bar, gal);
  const galBtn = bar.querySelector('[data-a="gal"]');
  const count = () => { const n = load().length; galBtn.textContent = n ? `Photos · ${n}` : 'Photos'; galBtn.disabled = !n; };
  count();

  // the framed picture: returns the canvas
  function compose() {
    const gl = renderNow(), w = gl.width, h = gl.height;
    const m = Math.round(Math.max(w, h) * 0.014), strip = Math.round(Math.max(56, h * 0.085));
    const c = document.createElement('canvas'); c.width = w + m * 2; c.height = h + m + strip;
    const x = c.getContext('2d');
    x.fillStyle = '#111214'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(gl, m, m); // straight after the render, before the browser clears it
    x.strokeStyle = '#3A3B3D'; x.lineWidth = 1; x.strokeRect(m - 0.5, m - 0.5, w + 1, h + 1);
    const I = info(), d = I.date, y0 = m + h, mid = y0 + strip / 2, u = strip / 56; // u: one unit of type at the strip's size
    x.fillStyle = '#FFB200'; x.fillRect(m, mid - 13 * u, Math.max(2, 2 * u), 26 * u); // an amber rule before the caption
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#F4F2EC'; x.font = `300 ${Math.round(20 * u)}px Newsreader, Georgia, serif`;
    x.fillText(I.place, m + 12 * u, mid - 1 * u);
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const line = `${I.world.toUpperCase()}   ·   LOCAL ${I.local}   ·   ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    const withLine = I.people && I.people.length ? `   ·   WITH ${I.people.join(', ').toUpperCase()}` : ''; // a group photo: the friends in it
    x.fillStyle = '#B8B6B0'; x.font = `${Math.round(10 * u)}px "JetBrains Mono", monospace`;
    if ('letterSpacing' in x) x.letterSpacing = `${(1.2 * u).toFixed(1)}px`;
    x.fillText(line + withLine, m + 12 * u, mid + 15 * u);
    // the mark, right
    if ('letterSpacing' in x) x.letterSpacing = `${(4 * u).toFixed(1)}px`;
    x.font = `500 ${Math.round(13 * u)}px "JetBrains Mono", monospace`; x.fillStyle = '#E8E6E1'; x.textAlign = 'right';
    x.fillText('VIYAT', c.width - m - 2 * u, mid + 5 * u);
    const mw = x.measureText('VIYAT').width; x.fillStyle = '#FFB200';
    x.fillRect(c.width - m - mw - 16 * u, mid - 1 * u, 6 * u, 2 * u);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.textAlign = 'left';
    return { c, I };
  }
  function name(I) { const d = I.date; return `viyat-${slug(I.world)}-${slug(I.place)}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`; }
  function remember(c, I) { // a small JPEG thumbnail, the newest first
    const t = document.createElement('canvas'), tw = 240; t.width = tw; t.height = Math.round(c.height * tw / c.width);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    const list = load(); list.unshift({ at: I.date.getTime(), world: I.world, place: I.place, local: I.local, src: t.toDataURL('image/jpeg', 0.72) });
    for (let n = KEEP; n >= 1; n--) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); break; } catch (e) { /* full: keep fewer */ } }
    count();
  }
  function save() {
    let r; try { r = compose(); } catch (e) { toast('Could not save the photo'); return null; }
    const { c, I } = r, file = name(I), url = c.toDataURL('image/png');
    const a = document.createElement('a'); a.href = url; a.download = file; document.body.append(a); a.click(); a.remove();
    remember(c, I); toast(`Saved · ${file}`, { keep: true, ms: 2600 }); onSave(I);
    return { file, url, w: c.width, h: c.height };
  }
  function showGallery(on = gal.hidden) {
    gal.hidden = !on; if (!on) return;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    gal.querySelector('.pg-grid').innerHTML = load().map((p) => { const d = new Date(p.at); return `<figure><img src="${p.src}" alt="${p.place}, ${p.world}"><figcaption><span class="serif">${p.place}</span><span class="mono small dim">${p.world} · ${p.local} · ${d.getDate()} ${months[d.getMonth()]}</span></figcaption></figure>`; }).join('');
    gal.querySelector('[data-a="x"]').focus();
  }
  bar.querySelector('[data-a="save"]').addEventListener('click', (e) => { e.currentTarget.blur(); save(); });
  galBtn.addEventListener('click', (e) => { e.currentTarget.blur(); showGallery(true); });
  bar.querySelector('[data-a="out"]').addEventListener('click', (e) => { e.currentTarget.blur(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' })); }); // (shown on touch screens, where there is no Esc)
  gal.querySelector('[data-a="x"]').addEventListener('click', () => showGallery(false));
  gal.addEventListener('click', (e) => { if (e.target === gal) showGallery(false); });
  addEventListener('keydown', (e) => { if (!gal.hidden && e.code === 'Escape') { e.stopImmediatePropagation(); showGallery(false); } }, true);
  return { save, compose, showGallery, get galleryOpen() { return !gal.hidden; } };
}
