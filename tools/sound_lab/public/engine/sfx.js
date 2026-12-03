// sfxr-style one-shot synth. A sound is a plain object of parameters (see DEFAULTS).
import { rng } from './rng.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const DEFAULTS = {
  wave: 'square',     // square | saw | triangle | sine | noise
  duty: 0.5,          // square pulse width
  dutySweep: 0,       // pulse width change per second
  freq: 440,          // start pitch, Hz (for noise: how fast the noise changes)
  slide: 0,           // pitch slide, octaves per second
  slideAccel: 0,      // slide acceleration, octaves per second^2
  minFreq: 20,
  vibDepth: 0,        // vibrato depth, semitones
  vibRate: 8,         // vibrato speed, Hz
  arp: [],            // semitone steps, e.g. [0,4,7,12]
  arpTime: 0,         // seconds per arp step (0 = off)
  arpLoop: false,     // loop the arp instead of holding the last note
  repeatRate: 0,      // restart the pitch slide N times per second (0 = off)
  gate: 0,            // chop the sound on/off N times per second (0 = off)
  attack: 0.002,
  sustain: 0.05,
  decay: 0.2,
  punch: 0,           // extra loudness at the start of the sustain
  noiseMix: 0,        // 0..1 blend of noise into the tone
  lp: 22050,          // low-pass cutoff, Hz
  lpSweep: 0,         // low-pass cutoff change, octaves per second
  hp: 0,              // high-pass cutoff, Hz (0 = off)
  crush: 16,          // bit depth (16 = clean)
  rateDiv: 1,         // sample-rate divider (1 = clean, 3 = crunchy)
  volume: 0.9,        // peak level after normalising
};

export const CRUNCH_LEVELS = [
  { label: 'Clean', crush: 16, rateDiv: 1 },
  { label: 'Light', crush: 12, rateDiv: 1 },
  { label: 'Crunchy', crush: 8, rateDiv: 1 },
  { label: 'Gritty', crush: 6, rateDiv: 2 },
  { label: 'Trashed', crush: 4, rateDiv: 3 },
];

// "Easy sliders": pitch (semitones), length (multiplier), crunch (index into CRUNCH_LEVELS).
export function applyMods(params, mods = {}) {
  const q = { ...DEFAULTS, ...params };
  const len = mods.length || 1;
  const m = Math.pow(2, (mods.pitch || 0) / 12);
  q.freq *= m; q.minFreq *= m;
  q.attack = Math.max(0.001, q.attack * len);
  q.sustain *= len; q.decay *= len; q.arpTime *= len;
  q.slide /= len; q.slideAccel /= len * len; q.repeatRate /= len;
  q.lpSweep /= len; q.dutySweep /= len;
  const c = CRUNCH_LEVELS[mods.crunch || 0];
  if (c) { q.crush = Math.min(q.crush, c.crush); q.rateDiv = Math.max(q.rateDiv, c.rateDiv); }
  return q;
}

export function renderSfx(params, sr = 22050, seed = 1) {
  const p = { ...DEFAULTS, ...params };
  const attack = Math.max(0.001, p.attack);
  const total = Math.min(attack + p.sustain + p.decay, 20);
  const N = Math.max(8, Math.ceil(total * sr));
  const out = new Float32Array(N);
  const rand = rng(seed);
  const arp = Array.isArray(p.arp) ? p.arp : [];
  const useLp = p.lp < sr * 0.45 || p.lpSweep !== 0;
  const hpA = p.hp > 0 ? Math.exp((-TAU * p.hp) / sr) : 0;
  const period = p.repeatRate > 0 ? 1 / p.repeatRate : 0;

  let phase = 0, held = rand() * 2 - 1;
  let lp1 = 0, lp2 = 0, hpPrevIn = 0, hpOut = 0;

  for (let i = 0; i < N; i++) {
    const t = i / sr;
    const tf = period ? t % period : t;
    let f = p.freq * Math.pow(2, p.slide * tf + 0.5 * p.slideAccel * tf * tf);
    if (p.arpTime > 0 && arp.length) {
      const k = Math.floor(t / p.arpTime);
      const idx = p.arpLoop ? k % arp.length : Math.min(k, arp.length - 1);
      f *= Math.pow(2, arp[idx] / 12);
    }
    if (p.vibDepth) f *= Math.pow(2, (p.vibDepth * Math.sin(TAU * p.vibRate * t)) / 12);
    f = clamp(f, p.minFreq, sr / 2);

    phase += f / sr;
    if (phase >= 1) { phase -= Math.floor(phase); held = rand() * 2 - 1; }

    let s;
    switch (p.wave) {
      case 'square': s = phase < clamp(p.duty + p.dutySweep * t, 0.05, 0.95) ? 1 : -1; break;
      case 'saw': s = 2 * phase - 1; break;
      case 'triangle': s = 4 * Math.abs(phase - 0.5) - 1; break;
      case 'sine': s = Math.sin(TAU * phase); break;
      default: s = held;
    }
    if (p.noiseMix > 0 && p.wave !== 'noise') s = s * (1 - p.noiseMix) + held * p.noiseMix;

    let e;
    if (t < attack) e = t / attack;
    else if (t < attack + p.sustain) e = 1 + p.punch * 2 * (1 - (t - attack) / Math.max(p.sustain, 1e-6));
    else { const x = clamp((t - attack - p.sustain) / Math.max(p.decay, 1e-6), 0, 1); e = (1 - x) * (1 - x); }

    if (useLp) {
      const fc = clamp(p.lp * Math.pow(2, p.lpSweep * t), 20, sr * 0.45);
      const a = 1 - Math.exp((-TAU * fc) / sr);
      lp1 += a * (s - lp1); lp2 += a * (lp1 - lp2); s = lp2;
    }
    if (hpA) { hpOut = hpA * (hpOut + s - hpPrevIn); hpPrevIn = s; s = hpOut; }
    if (p.gate > 0 && (t * p.gate) % 1 >= 0.5) s = 0;
    out[i] = s * e;
  }

  // Normalise so every sound lands at the same loudness, then do the lo-fi crunch.
  let peak = 0;
  for (let i = 0; i < N; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; }
  const g = peak > 1e-6 ? p.volume / peak : 0;
  const levels = p.crush < 16 ? Math.pow(2, p.crush - 1) : 0;
  const div = Math.max(1, Math.round(p.rateDiv));
  let hold = 0;
  for (let i = 0; i < N; i++) {
    if (i % div === 0) hold = out[i] * g;
    out[i] = levels ? Math.round(hold * levels) / levels : hold;
  }
  const fade = Math.min(N, Math.ceil(0.003 * sr));
  for (let i = 0; i < fade; i++) out[N - 1 - i] *= i / fade;
  return out;
}
