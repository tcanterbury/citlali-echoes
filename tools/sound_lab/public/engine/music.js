// Chiptune composer + renderer + MIDI writer.
// compose(styleId, opts) -> song (plain data).  renderSong(song, sr) -> Float32Array.  encodeMidi(song) -> bytes.
import { rng, range, pick, chance } from './rng.js';

const TAU = Math.PI * 2;
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  harmMinor: [0, 2, 3, 5, 7, 8, 11], phrygianDom: [0, 1, 4, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
};
const degToSemi = (scale, k) => Math.floor(k / 7) * 12 + scale[((k % 7) + 7) % 7];

// ---------------------------------------------------------------- instruments
export const INSTS = {
  lead: { kind: 'pulse', duty: 0.25, a: 0.004, d: 0.07, s: 0.75, r: 0.07, vibRate: 5.5, vibDepth: 0.18, vibDelay: 0.18, gain: 0.9, midi: 80 },
  lead2: { kind: 'pulse', duty: 0.5, a: 0.004, d: 0.07, s: 0.7, r: 0.07, vibRate: 5.5, vibDepth: 0.18, vibDelay: 0.18, gain: 0.7, midi: 80 },
  hard: { kind: 'pulse', duty: 0.125, a: 0.002, d: 0.05, s: 0.8, r: 0.04, gain: 0.8, midi: 81 },
  pluck: { kind: 'pulse', duty: 0.25, tau: 0.16, a: 0.002, r: 0.05, gain: 0.8, midi: 24 },
  bass: { kind: 'tri', a: 0.003, d: 0.06, s: 0.85, r: 0.05, gain: 1.1, midi: 38 },
  pad: { kind: 'tri', a: 0.22, d: 0.1, s: 0.85, r: 0.4, gain: 0.6, midi: 89 },
  bell: { kind: 'bell', tau: 0.45, a: 0.002, r: 0.35, gain: 0.8, midi: 10 },
};

function addVoice(buf, startIdx, inst, freq, dur, vel, sr) {
  const I = INSTS[inst];
  const n = Math.ceil((dur + I.r) * sr);
  let phU = 0;
  for (let i = 0; i < n; i++) {
    const idx = startIdx + i;
    if (idx >= buf.length) break;
    if (idx < 0) continue;
    const t = i / sr;
    let e;
    if (I.tau) e = Math.exp(-t / I.tau) * (t < I.a ? t / I.a : 1);
    else if (t < I.a) e = t / I.a;
    else if (t < I.a + I.d) e = 1 - (1 - I.s) * ((t - I.a) / I.d);
    else e = I.s;
    if (t > dur) e *= Math.max(0, 1 - (t - dur) / I.r);
    let f = freq;
    if (I.vibDepth && t > I.vibDelay) f *= Math.pow(2, (I.vibDepth * Math.sin(TAU * I.vibRate * (t - I.vibDelay))) / 12);
    phU += f / sr;
    const ph = phU - Math.floor(phU);
    let s;
    if (I.kind === 'pulse') s = ph < I.duty ? 1 : -1;
    else if (I.kind === 'tri') s = 4 * Math.abs(ph - 0.5) - 1;
    else s = Math.sin(TAU * phU) + 0.4 * Math.exp(-t / (I.tau * 0.3)) * Math.sin(TAU * phU * 2.76) + 0.15 * Math.sin(TAU * phU * 2);
    buf[idx] += s * e * vel * I.gain;
  }
}

// General-MIDI drum numbers -> synthesised hits.
function addDrum(buf, startIdx, note, vel, sr, rand) {
  const put = (n, fn) => { for (let i = 0; i < n; i++) { const idx = startIdx + i; if (idx >= buf.length) break; buf[idx] += fn(i / sr, i) * vel; } };
  if (note === 36) { // kick
    let ph = 0;
    put(Math.ceil(0.22 * sr), (t) => { ph += (45 + 120 * Math.exp(-t / 0.03)) / sr; return Math.sin(TAU * ph) * Math.exp(-t / 0.07) * 1.3; });
  } else if (note === 38) { // snare
    put(Math.ceil(0.2 * sr), (t) => (rand() * 2 - 1) * Math.exp(-t / 0.055) * 0.8 + Math.sin(TAU * 190 * t) * Math.exp(-t / 0.045) * 0.5);
  } else if (note === 37) { // rim / clave
    put(Math.ceil(0.06 * sr), (t) => (Math.sin(TAU * 1700 * t) + 0.6 * Math.sin(TAU * 900 * t)) * Math.exp(-t / 0.011) * 0.6);
  } else { // hats: 42 closed, 46 open
    const tau = note === 46 ? 0.09 : 0.018;
    let prev = 0;
    put(Math.ceil((tau * 6 + 0.01) * sr), (t) => { const x = rand() * 2 - 1; const y = x - prev; prev = x; return y * Math.exp(-t / tau) * 0.5; });
  }
}

// ---------------------------------------------------------------- rendering
export function songSeconds(song) {
  return (song.bars * song.stepsPerBar * 60) / song.tempo / 4;
}

export function renderSong(song, sr = 22050) {
  const stepSec = 60 / song.tempo / 4;
  const N = Math.round(songSeconds(song) * sr);
  const extra = Math.ceil(1.6 * sr);
  const rand = rng(song.seed * 31 + 5);
  const mix = new Float32Array(N + extra);

  for (const tr of song.tracks) {
    const buf = new Float32Array(N + extra);
    for (const nt of tr.notes) {
      const idx = Math.round(nt.s * stepSec * sr);
      if (tr.inst === 'drums') addDrum(buf, idx, nt.n, nt.v, sr, rand);
      else addVoice(buf, idx, tr.inst, mtof(nt.n), nt.d * stepSec, nt.v, sr);
    }
    let y = buf;
    if (song.loop) { // fold the ring-out back onto the start so the loop is seamless
      y = new Float32Array(N + extra);
      for (let i = 0; i < N + extra; i++) y[i % N] += buf[i];
    }
    if (tr.echo) {
      const d = Math.round(stepSec * 3 * sr), fb = 0.38;
      if (song.loop) {
        const x = y.slice(0, N);
        for (let j = 0; j < 2 * N; j++) { const i = j % N; y[i] = x[i] + fb * y[(i - d + N) % N]; }
      } else {
        for (let i = d; i < y.length; i++) y[i] += fb * y[i - d];
      }
    }
    for (let i = 0; i < mix.length; i++) mix[i] += (y[i] || 0) * (tr.gain ?? 1);
  }

  const len = song.loop ? N : Math.min(N + extra, mix.length);
  const out = mix.slice(0, len);
  let peak = 0;
  for (let i = 0; i < len; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; }
  const g = peak > 1e-6 ? 0.85 / peak : 0;
  for (let i = 0; i < len; i++) out[i] *= g;
  if (!song.loop) { const f = Math.min(len, Math.ceil(0.05 * sr)); for (let i = 0; i < f; i++) out[len - 1 - i] *= i / f; }
  return out;
}

// ---------------------------------------------------------------- MIDI
const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const str = (s) => Array.from(s, (c) => c.charCodeAt(0) & 0x7f);
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];

export function encodeMidi(song) {
  const TPS = 120; // ticks per sixteenth step (480 per quarter note)
  const chunk = (events) => { const body = events.flat(); body.push(0, 0xff, 0x2f, 0); return [...str('MTrk'), ...u32(body.length), ...body]; };
  const us = Math.round(60e6 / song.tempo);
  const [nn, dd] = song.meter === '6/8' ? [6, 3] : [4, 2];
  const tracks = [chunk([[0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255], [0, 0xff, 0x58, 4, nn, dd, 24, 8], [0, 0xff, 0x03, ...vlq(song.name.length), ...str(song.name)]])];
  let next = 0;
  for (const tr of song.tracks) {
    const drums = tr.inst === 'drums';
    if (next === 9) next++; // channel 10 (index 9) is reserved for drums
    const c = drums ? 9 : next++;
    const evs = [];
    for (const nt of tr.notes) {
      const on = Math.round(nt.s * TPS), off = Math.max(on + 1, Math.round((nt.s + nt.d) * TPS));
      const vel = Math.max(1, Math.min(127, Math.round(nt.v * 110)));
      evs.push({ t: on, o: 1, b: [0x90 | c, nt.n, vel] }, { t: off, o: 0, b: [0x80 | c, nt.n, 0] });
    }
    evs.sort((a, b) => a.t - b.t || a.o - b.o);
    const bytes = [[0, 0xff, 0x03, ...vlq(tr.name.length), ...str(tr.name)]];
    if (!drums) bytes.push([0, 0xc0 | c, INSTS[tr.inst].midi]);
    let last = 0;
    for (const e of evs) { bytes.push([...vlq(e.t - last), ...e.b]); last = e.t; }
    tracks.push(chunk(bytes));
  }
  return new Uint8Array([...str('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(480), ...tracks.flat()]);
}

// ---------------------------------------------------------------- composing
const RHYTHMS = {
  '4/4': {
    sparse: [[[0, 6], [8, 6]], [[0, 8], [8, 4], [12, 4]], [[0, 4], [4, 4], [8, 8]], [[2, 6], [8, 8]], [[0, 12], [12, 4]]],
    mid: [[[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 4], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 8]], [[0, 4], [4, 4], [8, 2], [10, 2], [12, 2], [14, 2]]],
    busy: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 2], [14, 2]], [[0, 1], [1, 1], [2, 2], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]]],
  },
  '6/8': {
    sparse: [[[0, 6], [6, 6]], [[0, 9], [9, 3]], [[0, 4], [4, 2], [6, 6]], [[3, 3], [6, 6]]],
    mid: [[[0, 4], [4, 2], [6, 4], [10, 2]], [[0, 2], [2, 2], [4, 2], [6, 6]], [[0, 6], [6, 2], [8, 2], [10, 2]], [[0, 3], [3, 3], [6, 3], [9, 3]]],
    busy: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2]], [[0, 3], [3, 1], [4, 2], [6, 2], [8, 2], [10, 2]], [[0, 2], [2, 2], [4, 2], [6, 3], [9, 3]]],
  },
};

const DRUMS = {
  valle: { kick: 'x.....o.....', rim: '..o...x...o.' },
  shop: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' },
  drive: { kick: 'x..x..x.x.x..x..', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', fill: true },
  boss: { kick: 'x.xx..x.x.xx..x.', snare: '....x.......x..x', hat: 'o.x.o.x.o.x.o.x.', open: '..............o.', fill: true },
};
const DRUM_NOTE = { kick: 36, snare: 38, hat: 42, rim: 37, open: 46 };

// style = a "sound of a place". Everything else is chosen by the seed.
export const STYLES = {
  valle: { name: 'Valle', group: 'Places', blurb: 'Warm village / overworld. 6/8 folk lilt, strummed guitar, melody in parallel thirds.',
    meter: '6/8', tempo: [98, 112], keys: [0, 2, 5, 7], scale: 'major', progs: [[0, 3, 4, 0], [0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 3, 4]],
    bass: 'oompah', chords: [{ type: 'strum', inst: 'pluck' }], melody: { inst: 'lead', density: 0.55, thirds: true, center: 72 }, drums: 'valle' },
  tianguis: { name: 'Tianguis', group: 'Places', blurb: 'Busy market town. Bouncy 4/4, walking bass, offbeat strums, thirds.',
    meter: '4/4', tempo: [118, 130], keys: [0, 5, 7, 2], scale: 'major', progs: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 3, 0, 4]],
    bass: 'walk', chords: [{ type: 'strum', inst: 'pluck' }], melody: { inst: 'lead', density: 0.75, thirds: true, center: 72 }, drums: 'shop' },
  tienda: { name: 'Tienda', group: 'Places', blurb: 'Cozy shop or home. Slow, soft plucked arpeggios and a little bell.',
    meter: '4/4', tempo: [88, 100], keys: [0, 5, 7], scale: 'major', progs: [[0, 5, 3, 4], [0, 2, 3, 4], [0, 3, 1, 4]],
    bass: 'rootfifth', chords: [{ type: 'arp', inst: 'pluck' }], melody: { inst: 'bell', density: 0.45, center: 76 }, drums: null },
  cueva: { name: 'Cueva', group: 'Places', blurb: 'Puzzle cave. Slow, dark pad, sparse echoing bells.',
    meter: '4/4', tempo: [66, 80], keys: [9, 2, 4, 7], scale: 'dorian', progs: [[0, 5, 6, 0], [0, 3, 5, 4], [0, 0, 3, 6]], bpc: 2,
    bass: 'whole', chords: [{ type: 'pad', inst: 'pad' }, { type: 'arp', inst: 'bell' }], melody: { inst: 'bell', density: 0.25, center: 76, echo: true }, drums: null },
  panteon: { name: 'Panteon', group: 'Places', blurb: 'Marigold fields. Gentle 6/8 music-box tune over a soft pad. Tender, never spooky.',
    meter: '6/8', tempo: [64, 76], keys: [9, 2, 4], scale: 'dorian', progs: [[0, 3, 0, 6], [0, 6, 3, 0], [0, 3, 6, 0]],
    bass: 'whole', chords: [{ type: 'pad', inst: 'pad' }, { type: 'arp', inst: 'bell' }], melody: { inst: 'bell', density: 0.4, center: 79, echo: true }, drums: null },
  title: { name: 'Title screen', group: 'Screens', blurb: 'Hopeful and a little grand. Pad, bell arpeggios, singing lead.',
    meter: '4/4', tempo: [84, 96], keys: [0, 2, 5, 7], scale: 'major', progs: [[0, 4, 5, 3], [0, 2, 3, 4], [5, 3, 0, 4]],
    bass: 'rootfifth', chords: [{ type: 'pad', inst: 'pad' }, { type: 'arp', inst: 'bell' }], melody: { inst: 'lead', density: 0.4, center: 74, echo: true }, drums: null },
  combate: { name: 'Combate', group: 'Action', blurb: 'Combat cave. Fast, driving bass, stabs, harmonic-minor lead.',
    meter: '4/4', tempo: [140, 154], keys: [9, 4, 2, 7], scale: 'harmMinor', progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 0, 5, 4]],
    bass: 'drive', chords: [{ type: 'stab', inst: 'hard' }], melody: { inst: 'hard', density: 0.85, center: 76 }, drums: 'drive' },
  jefe: { name: 'Jefe', group: 'Action', blurb: 'Boss fight. Phrygian-dominant menace, relentless drums, busy arps.',
    meter: '4/4', tempo: [158, 172], keys: [4, 9, 2], scale: 'phrygianDom', progs: [[0, 1, 0, 1], [0, 1, 3, 0], [0, 5, 1, 0]],
    bass: 'drive', chords: [{ type: 'stab', inst: 'hard' }, { type: 'arp', inst: 'pluck', rate: 1 }], melody: { inst: 'lead', density: 0.9, center: 76 }, drums: 'boss' },
};

// Short one-off jingles. notes: [step, length, semitone(s) above the key note]. They do not loop.
const J = (tempo, bars, tracks) => ({ tempo, bars, tracks });
export const JINGLES = {
  fanfare: { name: 'Item get', group: 'Jingles', blurb: 'Bright rising fanfare for finding a new item.', keys: [0, 2, 5, 7],
    ...J(132, 2, [
      { inst: 'lead', base: 72, gain: 1, notes: [[0, 2, 0], [2, 2, 4], [4, 2, 7], [6, 2, 12], [8, 2, 16], [10, 2, 12], [12, 10, 19]] },
      { inst: 'bass', base: 48, gain: 1, notes: [[0, 8, 0], [8, 4, 5], [12, 10, 7]] },
      { inst: 'pad', base: 60, gain: 0.8, notes: [[12, 12, [0, 4, 7]]] },
    ]) },
  secret: { name: 'Puzzle solved', group: 'Jingles', blurb: 'Mysterious run of notes: secret found, door unlocked.', keys: [0, 2, 7, 9],
    ...J(120, 2, [
      { inst: 'lead2', base: 72, gain: 1, notes: [[0, 2, 0], [2, 2, 3], [4, 2, 7], [6, 2, 10], [8, 2, 12], [10, 2, 15], [12, 2, 19], [14, 10, 24]] },
      { inst: 'bell', base: 84, gain: 0.7, notes: [[14, 10, [0, 7]]] },
    ]) },
  victory: { name: 'Victory', group: 'Jingles', blurb: 'Boss defeated. Four bars of triumphant fanfare.', keys: [0, 5, 7],
    ...J(126, 4, [
      { inst: 'lead', base: 67, gain: 1, notes: [[0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 6, 5], [12, 2, 3], [14, 2, 3], [16, 2, 3], [18, 6, 7], [24, 2, 5], [26, 2, 7], [28, 2, 9], [30, 2, 12], [32, 24, 12]] },
      { inst: 'lead2', base: 60, gain: 0.7, notes: [[0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 6, 5], [12, 2, 3], [14, 2, 3], [16, 2, 3], [18, 6, 7], [24, 2, 5], [26, 2, 7], [28, 2, 9], [30, 2, 12], [32, 24, 12]] },
      { inst: 'bass', base: 43, gain: 1, notes: [[0, 12, 0], [12, 12, -2], [24, 8, 5], [32, 24, 0]] },
      { inst: 'pad', base: 55, gain: 0.8, notes: [[32, 28, [0, 4, 7, 12]]] },
    ]) },
  gameover: { name: 'Game over', group: 'Jingles', blurb: 'Slow, sad descent. Not too cruel.', keys: [0, 2, 9, 4],
    ...J(66, 4, [
      { inst: 'lead2', base: 67, gain: 1, notes: [[0, 4, 7], [4, 4, 3], [8, 4, 0], [12, 4, -2], [16, 20, -5]] },
      { inst: 'bass', base: 43, gain: 1, notes: [[0, 8, 0], [8, 8, -4], [16, 24, -5]] },
      { inst: 'pad', base: 55, gain: 0.9, notes: [[16, 40, [-5, -2, 2]]] },
    ]) },
};

export const ALL_STYLES = [...Object.entries(STYLES), ...Object.entries(JINGLES)].map(([id, s]) => ({ id, ...s }));
export const styleInfo = (id) => ALL_STYLES.find((s) => s.id === id);

function composeJingle(id, seed, opts) {
  const J = JINGLES[id];
  const r = rng(seed * 104729 + 7);
  const key = opts.key ?? pick(r, J.keys);
  const shift = key > 6 ? key - 12 : key; // keep the jingle in a comfortable register
  return {
    name: id, style: id, seed, meter: '4/4', stepsPerBar: 16, bars: J.bars, loop: false, tempo: opts.tempo ?? J.tempo, key, scale: 'major',
    tracks: J.tracks.map((t, i) => ({
      name: t.inst + i, inst: t.inst, gain: t.gain, echo: t.inst === 'bell',
      notes: t.notes.flatMap(([s, d, semis]) => [].concat(semis).map((x) => ({ s, d, n: t.base + shift + x, v: 0.9 }))),
    })),
  };
}

export function compose(id, opts = {}) {
  const seed = opts.seed ?? 1;
  if (JINGLES[id]) return composeJingle(id, seed, opts);
  const st = STYLES[id];
  if (!st) throw new Error('Unknown music style: ' + id);
  const r = rng(seed * 2654435761 + 99);
  const S = st.meter === '6/8' ? 12 : 16;
  const bars = opts.bars ?? 16;
  const tempo = opts.tempo ?? Math.round(range(r, st.tempo[0], st.tempo[1]));
  const pc = opts.key ?? pick(r, st.keys);
  const scale = SCALES[st.scale];
  const bpc = st.bpc || 1;
  const progA = pick(r, st.progs), progB = chance(r, 0.6) ? pick(r, st.progs) : progA;
  const degAt = (b) => { const p = b < bars / 2 ? progA : progB; return p[Math.floor(b / bpc) % p.length]; };
  const chordKs = (d) => [d, d + 2, d + 4];
  const chordSet = (d) => new Set(chordKs(d).map((k) => ((k % 7) + 7) % 7));
  const tracks = [];
  const track = (name, inst, gain, notes, echo = false) => { tracks.push({ name, inst, gain, notes, echo }); return notes; };
  const vel = (base) => Math.max(0.2, Math.min(1, base * (0.92 + 0.16 * r())));

  // --- bass
  const bassNote = (d) => { let m = 36 + pc + degToSemi(scale, d); if (m > 48) m -= 12; return m; };
  const bass = [];
  for (let b = 0; b < bars; b++) {
    const d = degAt(b), root = bassNote(d), fifth = bassNote(d + 4) + (bassNote(d + 4) < root ? 12 : 0), third = bassNote(d + 2) + (bassNote(d + 2) < root ? 12 : 0), o = b * S;
    const add = (s, dur, n, v = 0.9) => bass.push({ s: o + s, d: dur, n, v: vel(v) });
    switch (st.bass) {
      case 'oompah': if (S === 12) { add(0, 5, root); add(3, 2, fifth, 0.6); add(6, 5, root, 0.8); add(9, 2, fifth, 0.6); } else { add(0, 3, root); add(4, 3, fifth, 0.6); add(8, 3, root, 0.8); add(12, 3, fifth, 0.6); } break;
      case 'walk': add(0, 3, root); add(4, 3, third, 0.8); add(8, 3, fifth); add(12, 3, third, 0.8); break;
      case 'rootfifth': add(0, 6, root); add(8, 6, fifth, 0.8); break;
      case 'drive': for (let s = 0; s < S; s += 2) add(s, 1.6, s % 8 === 6 ? root + 12 : root, s % 4 === 0 ? 0.95 : 0.7); break;
      default: add(0, S - 1, root, 0.8); // 'whole'
    }
  }
  track('bass', 'bass', 1, bass);

  // --- chords
  const triadAt = (d) => { // triad voiced inside midi 55..74
    let ns = chordKs(d).map((k) => 48 + pc + degToSemi(scale, k));
    while (Math.max(...ns) > 74) ns = ns.map((n) => n - 12);
    while (Math.min(...ns) < 55) ns = ns.map((n) => n + 12);
    return ns;
  };
  st.chords.forEach((c, ci) => {
    const notes = [];
    for (let b = 0; b < bars; b++) {
      const d = degAt(b), o = b * S, tri = triadAt(d);
      if (c.type === 'pad') { if (b % bpc === 0) tri.forEach((n) => notes.push({ s: o, d: S * bpc - 0.5, n, v: 0.55 })); }
      else if (c.type === 'strum') {
        const steps = S === 12 ? [3, 9] : chance(r, 0.4) ? [4, 10, 12] : [4, 12];
        for (const s of steps) tri.forEach((n, i) => notes.push({ s: o + s + i * 0.12, d: 2, n, v: vel(0.7) }));
      } else if (c.type === 'arp') {
        const rate = c.rate || 2, pat = [0, 1, 2, 3, 2, 1, 2, 1], t4 = [...tri, tri[0] + 12];
        for (let s = 0, i = 0; s < S; s += rate, i++) notes.push({ s: o + s, d: rate * 1.2, n: t4[pat[i % (S === 12 ? 6 : 8)] % 4] + (c.inst === 'bell' ? 12 : 0), v: vel(c.inst === 'bell' ? 0.45 : 0.5) });
      } else if (c.type === 'stab') {
        const pw = [48 + pc + degToSemi(scale, d)]; if (pw[0] > 62) pw[0] -= 12; pw.push(pw[0] + 7);
        for (const s of S === 12 ? [0, 3, 6, 9] : [0, 3, 6, 8, 11, 14]) pw.forEach((n) => notes.push({ s: o + s, d: 1.5, n, v: vel(0.55) }));
      }
    }
    track('chords' + ci, c.inst, c.type === 'pad' ? 0.9 : 0.8, notes);
  });

  // --- melody
  const m = st.melody;
  const k0 = (() => { let best = 0, bd = 1e9; for (let k = 0; k < 60; k++) { const dd = Math.abs(pc + degToSemi(scale, k) - m.center); if (dd < bd) { bd = dd; best = k; } } return best; })();
  const lo = k0 - 4, hi = k0 + 6;
  const strongEvery = S === 12 ? 6 : 4;
  const level = () => { const x = r(); return x < m.density * 0.6 ? 'busy' : x < m.density + 0.25 ? 'mid' : 'sparse'; };
  const motif = (bias) => {
    const evs = [];
    for (let bar = 0; bar < 2; bar++) {
      const tpl = pick(r, RHYTHMS[st.meter][level()]);
      tpl.forEach(([s, d], i) => {
        const up = chance(r, 0.5 + (bar === 0 ? bias : -bias));
        const leap = chance(r, 0.12);
        const mag = leap ? 3 + Math.floor(r() * 2) : pick(r, [1, 1, 1, 2, 0]);
        evs.push({ s: bar * S + s, d, delta: bar === 0 && i === 0 ? 0 : (up ? 1 : -1) * mag });
      });
    }
    return evs;
  };
  const forms = ['AABA', 'AABC', 'ABAB', 'AABB'];
  const form = pick(r, forms);
  const motifs = { A: motif(0.2), B: motif(-0.1), C: motif(0.1) };
  const snap = (k, d) => { const set = chordSet(d); for (const o of [0, 1, -1, 2, -2, 3, -3]) if (set.has((((k + o) % 7) + 7) % 7)) return k + o; return k; };
  const lead = [], lead2 = [];
  let prev = k0;
  for (let slot = 0; slot < bars / 2; slot++) {
    const mo = motifs[form[slot % form.length]];
    for (const ev of mo) {
      const step = slot * 2 * S + ev.s, bar = Math.floor(step / S);
      let k = prev + ev.delta;
      if (ev.s % S === 0 || step % strongEvery === 0) k = snap(k, degAt(bar));
      while (k < lo) k += 7;
      while (k > hi) k -= 7;
      prev = k;
      const n = pc + degToSemi(scale, k);
      lead.push({ s: step, d: ev.d * 0.95, n, v: vel(0.85) });
      if (m.thirds) lead2.push({ s: step, d: ev.d * 0.95, n: pc + degToSemi(scale, k - 2), v: vel(0.6) });
    }
  }
  track('melody', m.inst, 1, lead, !!m.echo);
  if (m.thirds) track('harmony', 'lead2', 0.8, lead2);

  // --- drums
  if (st.drums) {
    const D = DRUMS[st.drums], notes = [];
    for (let b = 0; b < bars; b++) {
      for (const lane of ['kick', 'snare', 'hat', 'rim', 'open']) {
        const pat = D[lane]; if (!pat) continue;
        for (let s = 0; s < S; s++) {
          const c = pat[s];
          if (c === '.' || c === undefined) continue;
          if (D.fill && b % 4 === 3 && s >= S - 4 && (lane === 'hat' || lane === 'open')) continue;
          notes.push({ s: b * S + s, d: 0.5, n: DRUM_NOTE[lane], v: vel(c === 'o' ? 0.45 : 0.9) });
        }
      }
      if (D.fill && b % 4 === 3) for (let s = S - 4; s < S; s++) notes.push({ s: b * S + s, d: 0.5, n: 38, v: vel(0.5 + 0.12 * (s - (S - 4))) });
    }
    track('drums', 'drums', 0.9, notes);
  }

  return { name: id, style: id, seed, meter: st.meter, stepsPerBar: S, bars, loop: true, tempo, key: pc, scale: st.scale, tracks };
}
