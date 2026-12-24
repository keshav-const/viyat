// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
// Music: calm ambient pieces composed live with Web Audio, no recordings and nothing to download. Each piece gets
// its own seed, and from it a key, a scale (church modes, pentatonics, raga-flavoured sets), a tempo, a chord
// progression, a shape (who comes in when) and three or four voices from:
//
//   pad      two or three detuned saws or triangles per chord tone through a slowly moving lowpass
//   bass     a soft sine on the chord roots
//   arp      short plucked notes walking the chord
//   bell     a sparse two-sine FM melody with rests, echoed by a feedback delay
//   breath   filtered noise swelling with the chords
//
// Everything goes through one generated reverb. Notes are scheduled a fraction of a second ahead from a 100 ms
// timer (never minutes ahead), each note's nodes are stopped and disconnected when it ends, and while the music is
// off nothing at all is scheduled.
//
//   const m = createMusic(ctx, out); m.setOn(true); m.next(); m.setWorld('ekatva'); m.now -> { title, pos, dur }

const MASTER = 0.25;   // the music's level into `out`
const FADE = 2;        // on/off fade, seconds
const XF = 3;          // cross-fade between pieces, seconds
const LOOK = 0.4;      // schedule this far ahead, seconds
const TICK = 100;      // scheduler period, ms

// a small seeded random generator (mulberry32), so each piece is its own
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// scales as semitones above the key; `light` decides the mood of the title
const SCALES = {
  dorian:     { s: [0, 2, 3, 5, 7, 9, 10], light: false },
  aeolian:    { s: [0, 2, 3, 5, 7, 8, 10], light: false },
  lydian:     { s: [0, 2, 4, 6, 7, 9, 11], light: true },
  mixolydian: { s: [0, 2, 4, 5, 7, 9, 10], light: true },
  majorPenta: { s: [0, 2, 4, 7, 9], light: true },        // Bhupali flavour
  minorPenta: { s: [0, 3, 5, 7, 10], light: false },
  yaman:      { s: [0, 2, 4, 6, 7, 9, 11], light: true },  // raised fourth, melody leans on 3rd, #4 and 7th
  bhairavi:   { s: [0, 1, 3, 5, 7, 8, 10], light: false }, // flat second, the dusk colour
  malkauns:   { s: [0, 3, 5, 8, 10], light: false },       // five notes, no fifth: wide and still
};
// which scales each place leans towards (null world = open space)
const WORLD_SCALES = {
  technova: ['dorian', 'aeolian', 'minorPenta', 'malkauns', 'dorian'],
  ekatva: ['yaman', 'majorPenta', 'lydian', 'dorian', 'bhairavi'],
  arena: ['majorPenta', 'mixolydian', 'lydian', 'yaman'],
  cosmos: ['aeolian', 'lydian', 'malkauns', 'bhairavi', 'minorPenta'],
  space: ['lydian', 'aeolian', 'malkauns', 'majorPenta', 'dorian', 'yaman', 'bhairavi'],
};
// chord progressions as scale degrees (wrapped to the scale's length)
const PROGS = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 6, 5, 4], [0, 2, 5, 3], [0, 4, 5, 3], [0, 3, 0, 5], [0, 1, 0, 4], [0, 5, 0, 3]];

// titles: places per world and phrasings that suit all of them; l = light mood, d = dark, * = either
const PLACES = {
  technova: ['the Workshop', 'the Foundry', 'the antenna mast', 'the hangar'],
  ekatva: ['the Fort', 'the river', 'the Russet forest', 'the Amphitheatre'],
  arena: ['the Ground', 'the Pavilion', 'the Grand Arena'],
  cosmos: ['the Observatory', 'the Great Telescope', 'the Array'],
};
const PHRASES = {
  technova: [['d', 'Night shift at {p}'], ['l', 'Lights on at {p}'], ['l', 'Morning at {p}'], ['d', 'Late hours at {p}'],
    ['*', 'Quiet at {p}'], ['d', 'Wind past {p}'], ['l', 'Long shadows at {p}'], ['d', 'Sparks at {p}']],
  ekatva: [['l', 'Morning by {p}'], ['*', 'Over {p}'], ['d', '{P}, after the rain'], ['d', 'Mist on {p}'],
    ['d', 'Last light on {p}'], ['d', 'Night by {p}'], ['l', 'Sun on {p}'], ['l', 'A slow walk to {p}']],
  arena: [['l', 'Field of light at {p}'], ['d', 'Floodlights over {p}'], ['d', 'After the match at {p}'],
    ['l', 'Morning at {p}'], ['l', 'Long innings at {p}'], ['*', 'Quiet at {p}'], ['d', 'Evening at {p}']],
  cosmos: [['d', 'Night watch at {p}'], ['*', 'Long exposure at {p}'], ['l', 'Starlight on {p}'],
    ['d', 'Ice around {p}'], ['*', 'Waiting at {p}'], ['l', 'Clear sky over {p}']],
};
// whole titles that need no place
const TITLES = {
  technova: [['d', 'Basalt and thin air'], ['d', 'Slow machines'], ['l', 'Technova, first light']],
  ekatva: [['d', 'Ekatva, after the rain'], ['l', 'River light'], ['l', 'Over the Russet forest']],
  arena: [['l', 'Field of light at the Ground'], ['d', 'Floodlights'], ['d', 'The stands, emptying']],
  cosmos: [['*', 'Long exposure'], ['d', 'Ice and starlight'], ['l', 'Seeing far']],
  space: [['*', 'Drift between worlds'], ['d', 'Long way home'], ['*', 'Quiet orbit'], ['d', 'Between stars'],
    ['l', 'Coasting'], ['l', 'Slow descent'], ['d', 'Far side'], ['l', 'Sunrise from orbit'], ['*', 'Open sky'],
    ['d', 'Night side'], ['l', 'Home in view']],
};

function makeTitle(world, light, r, recent) {
  const fits = ([m]) => m === '*' || (m === 'l') === light;
  const options = (TITLES[world] || []).filter(fits).map(([, t]) => t);
  const places = PLACES[world];
  if (places) for (const [m, ph] of PHRASES[world]) {
    if (!fits([m])) continue;
    for (const p of places) options.push(ph.replace('{p}', p).replace('{P}', p[0].toUpperCase() + p.slice(1)));
  }
  const fresh = options.filter((t) => !recent.includes(t));
  const from = fresh.length ? fresh : options;
  return from[Math.floor(r() * from.length)];
}

// compose a piece: everything decided up front from the seed, nothing played yet
function compose(world, seed, recent) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const wk = world || 'space';
  const scaleName = pick(WORLD_SCALES[wk] || WORLD_SCALES.space);
  const sc = SCALES[scaleName], n = sc.s.length;
  const semis = (i) => sc.s[((i % n) + n) % n] + 12 * Math.floor(i / n);
  const root = 36 + Math.floor(r() * 12);                           // the key, in the bass register (C2..B2)
  const bpm = Math.round(wk === 'space' ? 60 + r() * 14 : 62 + r() * 28);
  const beat = 60 / bpm, step = beat / 2;                           // the grid is eighth notes
  const barsPerChord = r() < 0.5 ? 2 : 4, spc = barsPerChord * 8;   // steps per chord
  const chordDur = spc * step;
  let nChords = Math.round((150 + r() * 90) / chordDur);           // whole chords, kept within 150–240 s
  while (nChords * chordDur > 240) nChords--;
  while (nChords * chordDur < 150) nChords++;
  const seventh = r() < 0.5;
  // the chords: stacked scale steps on each degree, packed into a compact voicing for the pad
  const chords = pick(PROGS).map((deg) => {
    const d = deg % n, tones = [d, d + 2, d + 4].concat(seventh ? [d + 6] : []);
    const pad = tones.map((i) => { let m = root + 12 + semis(i); while (m > root + 31) m -= 12; return m; }).sort((a, b) => a - b);
    let bass = root + semis(d); if (bass > root + 7) bass -= 12;
    return { pad, bass, fifth: root + semis(d + 4) - (bass < root ? 12 : 0), arp: pad.map((m) => m + 12).concat(pad.slice(0, 2).map((m) => m + 24)) };
  });
  // voices: always the pad, then two or three of the rest, with at least one of arp or bell
  const voices = { pad: true };
  voices[r() < 0.5 ? 'arp' : 'bell'] = true;
  const rest = ['bass', 'arp', 'bell', 'breath'].filter((v) => !voices[v]).sort(() => r() - 0.5);
  for (let i = 0, extra = r() < 0.5 ? 1 : 2; i < extra; i++) voices[rest[i]] = true;
  // the shape: when each voice comes in and leaves (in chords), and a mid-piece break for the arp
  const enter = { pad: 0, breath: 0, bass: 1, bell: 1 + Math.floor(r() * 3), arp: 2 + Math.floor(r() * 2) };
  const leave = { pad: nChords, breath: nChords, bass: nChords - 1, bell: nChords - 1, arp: nChords - 1 - Math.floor(r() * 2) };
  const brk = Math.floor(nChords * (0.45 + r() * 0.15));
  return {
    world: wk, scaleName, semis, n, root, bpm, step, spc, chordDur, nChords, dur: nChords * chordDur, chords, voices,
    enter, leave, brk, brkLen: r() < 0.6 ? 1 + Math.floor(r() * 2) : 0,
    title: makeTitle(wk, sc.light, r, recent),
    padWave: r() < 0.55 ? 'sawtooth' : 'triangle', padOsc: r() < 0.5 ? 2 : 3, padSpread: 6 + r() * 9,
    padCut: 500 + r() * 800, padAtk: Math.min(chordDur * 0.4, 2 + r() * 2),
    arpEvery: r() < 0.7 ? 1 : 2, arpProb: 0.45 + r() * 0.4, arpPattern: pick(['up', 'updown', 'random']),
    arpDecay: 0.35 + r() * 0.5, arpWave: r() < 0.6 ? 'triangle' : 'sine',
    fmRatio: pick([2, 3, 3.5, 1.41]), fmIndex: 0.8 + r() * 2, delayTime: beat * pick([0.75, 1.5, 1]), delayFb: 0.28 + r() * 0.17,
    yaman: scaleName === 'yaman',
  };
}

export function createMusic(ctx, out) {
  // the shared chain: everything → mix → (dry + reverb) → master (faded in and out) → out
  const master = ctx.createGain(); master.gain.value = 0; master.connect(out);
  const mix = ctx.createGain();
  const dry = ctx.createGain(); dry.gain.value = 0.75; mix.connect(dry).connect(master);
  // the reverb: a 3.5 s impulse of decaying noise that also darkens as it fades
  const conv = ctx.createConvolver();
  {
    const sr = ctx.sampleRate, len = Math.floor(sr * 3.5), ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let y = 0;
      for (let i = 0; i < len; i++) {
        const f = i / len, a = 0.15 + 0.8 * f;                     // one-pole lowpass, closing over time
        y = a * y + (1 - a) * (Math.random() * 2 - 1);
        d[i] = y * Math.exp(-f * 7) * (i < sr * 0.01 ? i / (sr * 0.01) : 1);
      }
    }
    conv.buffer = ir;
  }
  const wet = ctx.createGain(); wet.gain.value = 0.6; conv.connect(wet).connect(master);
  mix.connect(conv); let wetOn = true;
  // white noise for the breath voice, made once
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  let on = false, offAt = 0, world = null, cur = null, timer = 0;
  const retired = [], recent = [];

  // hold a param where it is now (where supported), so a new ramp starts from the current value
  const hold = (prm, t) => { if (prm.cancelAndHoldAtTime) prm.cancelAndHoldAtTime(t); else { prm.cancelScheduledValues(t); prm.setValueAtTime(prm.value, t); } };

  // a piece: its own output (for cross-fades), pad filter, arp filter and melody delay
  function makePiece(now) {
    const seed = (Math.random() * 4294967296) >>> 0;
    const c = compose(world, seed, recent);
    recent.push(c.title); if (recent.length > 8) recent.shift();
    const p = { c, r: rng(seed ^ 0x9e3779b9), k: 0, anchor: now, frozen: 0, resume: false, live: new Set(), mel: { deg: c.n, left: 0, rest: 0 }, arpI: 0 };
    p.out = ctx.createGain(); p.out.gain.setValueAtTime(0, now); p.out.gain.linearRampToValueAtTime(1, now + XF); p.out.connect(mix);
    // the pad's lowpass, nudged to a new place at each chord so the pad slowly opens and closes
    p.padF = ctx.createBiquadFilter(); p.padF.type = 'lowpass'; p.padF.frequency.value = c.padCut; p.padF.Q.value = 0.6; p.padF.connect(p.out);
    p.arpF = ctx.createBiquadFilter(); p.arpF.type = 'lowpass'; p.arpF.frequency.value = 1600 + p.r() * 1400; p.arpF.Q.value = 0.8; p.arpF.connect(p.out);
    // the melody's echo: delay → lowpass → feedback, so each repeat is softer and darker
    p.dIn = ctx.createGain(); p.dIn.gain.value = 0.45;
    p.dl = ctx.createDelay(2); p.dl.delayTime.value = Math.min(1.9, c.delayTime);
    p.dLp = ctx.createBiquadFilter(); p.dLp.type = 'lowpass'; p.dLp.frequency.value = 2200;
    p.dFb = ctx.createGain(); p.dFb.gain.value = c.delayFb;
    p.dIn.connect(p.dl); p.dl.connect(p.dLp); p.dLp.connect(p.dFb); p.dFb.connect(p.dl); p.dLp.connect(p.out);
    p.nodes = [p.out, p.padF, p.arpF, p.dIn, p.dl, p.dLp, p.dFb];
    return p;
  }

  // keep track of a note's nodes; when it ends, disconnect them all
  function track(p, srcs, nodes, stopAt) {
    const v = { srcs, stopAt };
    p.live.add(v);
    for (const s of srcs) s.stop(stopAt);
    srcs[0].onended = () => { p.live.delete(v); for (const x of nodes) x.disconnect(); };
  }
  const env = (g, t, peak, atk, len, rel) => {                   // slow swell, hold, slow release
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk);
    g.gain.setValueAtTime(peak, t + Math.max(atk, len)); g.gain.linearRampToValueAtTime(0, t + Math.max(atk, len) + rel);
    return t + Math.max(atk, len) + rel + 0.05;
  };

  // the pad: detuned saws or triangles per chord tone into the piece's slowly moving lowpass
  function padNote(p, m, t, len, atk) {
    const c = p.c, g = ctx.createGain(), srcs = [];
    const end = env(g, t, (c.padWave === 'triangle' ? 0.1 : 0.07) / c.padOsc, atk, len, 3);   // triangles are softer, so a touch louder
    for (let i = 0; i < c.padOsc; i++) {
      const o = ctx.createOscillator(); o.type = c.padWave; o.frequency.value = mtof(m);
      o.detune.value = (i - (c.padOsc - 1) / 2) * c.padSpread + (p.r() - 0.5) * 3;
      o.connect(g); o.start(t); srcs.push(o);
    }
    g.connect(p.padF);
    track(p, srcs, srcs.concat(g), end);
  }
  // the bass: a sine on the root with a whisper of its octave, slow in and slow out
  function bassNote(p, m, t, len) {
    const g = ctx.createGain(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o.frequency.value = mtof(m); o2.frequency.value = mtof(m + 12); g2.gain.value = 0.15;
    const end = env(g, t, 0.22, 1.2, len - 1, 2.5);
    o.connect(g); o2.connect(g2).connect(g); g.connect(p.out); o.start(t); o2.start(t);
    track(p, [o, o2], [o, o2, g2, g], end);
  }
  // the arp: a short pluck, panned a little left or right
  function arpNote(p, m, t) {
    const c = p.c, g = ctx.createGain(), o = ctx.createOscillator(), pan = ctx.createStereoPanner();
    o.type = c.arpWave; o.frequency.value = mtof(m); pan.pan.value = (p.r() - 0.5) * 0.8;
    const peak = 0.065 * (0.7 + p.r() * 0.3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + c.arpDecay);
    o.connect(g).connect(pan).connect(p.arpF); o.start(t);
    track(p, [o], [o, g, pan], t + c.arpDecay + 0.05);
  }
  // the bell: two sines, one bending the other's pitch (FM) with a brightness that dies away; it also feeds the echo
  function bellNote(p, m, t) {
    const c = p.c, f = mtof(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    car.frequency.value = f; mod.frequency.value = f * c.fmRatio;
    mg.gain.setValueAtTime(f * c.fmIndex, t); mg.gain.exponentialRampToValueAtTime(f * c.fmIndex * 0.05, t + 1.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
    pan.pan.value = (p.r() - 0.5) * 0.5;
    mod.connect(mg).connect(car.frequency); car.connect(g).connect(pan); pan.connect(p.out); pan.connect(p.dIn);
    car.start(t); mod.start(t);
    track(p, [car, mod], [car, mod, mg, g, pan], t + 3.85);
  }
  // the breath: noise through a wandering band-pass, swelling up and away over a chord
  function breath(p, t, len) {
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; s.playbackRate.value = 0.8 + p.r() * 0.4;
    bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(350 + p.r() * 500, t);
    bp.frequency.linearRampToValueAtTime(500 + p.r() * 900, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + len * 0.5); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(bp).connect(g).connect(p.out); s.start(t, p.r() * 1.5);
    track(p, [s], [s, bp, g], t + len + 0.05);
  }

  // one eighth-note step of the piece
  function step(p, k, t) {
    const c = p.c, r = p.r, ci = Math.floor(k / c.spc), j = k % c.spc, ch = c.chords[ci % c.chords.length];
    const has = (v) => c.voices[v] && ci >= c.enter[v] && ci < c.leave[v] && !(v === 'arp' && ci >= c.brk && ci < c.brk + c.brkLen);
    // chord change (or picking up mid-chord after being switched back on): pad, bass, breath
    if (j === 0 || p.resume) {
      const len = (c.spc - j) * c.step, atk = j === 0 ? c.padAtk : Math.min(1.5, len / 2);
      if (has('pad')) {
        for (const m of ch.pad) padNote(p, m, t, len, atk);
        p.padF.frequency.setTargetAtTime(c.padCut * (0.6 + r() * 1.1), t, c.chordDur / 3);
      }
      if (j === 0 && has('bass')) bassNote(p, ch.bass, t, c.spc >= 32 && r() < 0.35 ? len / 2 : len);
      if (j === 0 && has('breath') && r() < 0.65) breath(p, t, len);
      p.resume = false;
    }
    if (j === c.spc / 2 && c.spc >= 32 && has('bass') && r() < 0.35) bassNote(p, r() < 0.5 ? ch.fifth : ch.bass, t, c.spc / 2 * c.step);
    // the arp: walks the chord tones, skipping some steps so it breathes
    if (has('arp') && j % c.arpEvery === 0 && r() < c.arpProb) {
      const a = ch.arp, L = a.length; let i;
      if (c.arpPattern === 'up') i = p.arpI % L;
      else if (c.arpPattern === 'updown') { const q = p.arpI % (2 * L - 2); i = q < L ? q : 2 * L - 2 - q; }
      else i = Math.floor(r() * L);
      p.arpI++; arpNote(p, a[i], t + (r() - 0.5) * 0.012);
    }
    // the bell melody: short phrases of a few notes on the beat, then a rest of a bar or more
    if (has('bell') && j % 2 === 0) {
      const mel = p.mel;
      if (k < mel.rest) return;
      if (mel.left <= 0) { mel.left = 3 + Math.floor(r() * 4); }
      if (r() < 0.5) {
        mel.deg += [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)];
        mel.deg = Math.max(0, Math.min(Math.floor(c.n * 1.7), mel.deg));
        if (j === 0) {                                             // land on a chord tone at the chord change
          const pcs = ch.pad.map((m) => (m - c.root) % 12);
          for (let d = 0; d < c.n && !pcs.includes(c.semis(mel.deg) % 12); d++) mel.deg += mel.deg > c.n ? -1 : 1;
        }
        if (c.yaman && c.semis(mel.deg) % 12 === 7 && r() < 0.5) mel.deg++;   // Yaman: glide past the fifth
        bellNote(p, c.root + 24 + c.semis(mel.deg), t);
        if (--mel.left <= 0) mel.rest = k + 8 * (1 + Math.floor(r() * 3));
      }
    }
  }

  // schedule every step of the piece that falls before now + LOOK
  function schedule(p, now) {
    const total = p.c.nChords * p.c.spc;
    for (;;) {
      const t = p.anchor + p.k * p.c.step;
      if (t >= now + LOOK || p.k >= total) break;
      step(p, p.k, Math.max(t, now));
      p.k++;
    }
  }
  // stop a piece for good: silence what's still sounding and unplug its nodes
  function kill(p, at) {
    for (const v of p.live) if (v.stopAt > at) for (const s of v.srcs) { try { s.stop(at); } catch (e) { /* already stopped */ } }
    for (const x of p.nodes) x.disconnect();
  }
  // fade a piece out and let its tail ring, then kill it on a later tick
  function retire(p, now, fade) {
    hold(p.out.gain, now); p.out.gain.setTargetAtTime(0, now, fade / 3);
    p.deadAt = now + fade + 6; retired.push(p);
  }
  function switchPiece(now) { retire(cur, now, XF); cur = makePiece(now); }

  function tick(now = ctx.currentTime) {
    for (let i = retired.length - 1; i >= 0; i--) if (now > retired[i].deadAt) { kill(retired[i], now); retired.splice(i, 1); }
    // long after switching off, unplug the reverb so it costs nothing
    if (!on && wetOn && now > offAt + FADE + 4) { mix.disconnect(conv); wetOn = false; }
    if (!on) return;
    if (now - cur.anchor >= cur.c.dur - XF) switchPiece(now);
    schedule(cur, now);
  }

  cur = makePiece(ctx.currentTime);
  timer = setInterval(() => tick(), TICK);

  return {
    setOn(v) {
      v = !!v; if (v === on) return;
      const now = ctx.currentTime;
      on = v; hold(master.gain, now);
      if (on) {
        if (!wetOn) { mix.connect(conv); wetOn = true; }
        master.gain.linearRampToValueAtTime(MASTER, now + FADE);
        cur.anchor = now - cur.frozen; cur.resume = true;
      } else {
        master.gain.linearRampToValueAtTime(0, now + FADE);
        cur.frozen = Math.min(cur.c.dur, now - cur.anchor); offAt = now;
        // cut held notes once the fade has finished, so nothing plays on unheard
        for (const vv of cur.live) if (vv.stopAt > now + FADE + 0.1) for (const s of vv.srcs) { try { s.stop(now + FADE + 0.1); } catch (e) { /* ended */ } }
      }
    },
    next() {
      const now = ctx.currentTime;
      if (on) switchPiece(now);
      else { kill(cur, now); cur = makePiece(now); }
    },
    setWorld(key) { world = key || null; },
    get now() {
      const pos = on ? ctx.currentTime - cur.anchor : cur.frozen;
      return { title: cur.c.title, pos: Math.max(0, Math.min(cur.c.dur, pos)), dur: cur.c.dur };
    },
    dispose() {
      clearInterval(timer); on = false;
      const now = ctx.currentTime;
      kill(cur, now); for (const p of retired) kill(p, now); retired.length = 0;
      for (const x of [master, mix, dry, conv, wet]) x.disconnect();
    },
    _tick: tick,   // test hook: drive the scheduler by hand (e.g. in an OfflineAudioContext, which has no clock)
  };
}
