// Loteria card -> Playdate 1-bit conversion. Pure functions, no DOM: runs in the browser and in node.
//
// With DEFAULTS this reproduces tools/slice_loteria.py pixel for pixel (checked in test.mjs / by hand).
// Every card has the same layout: 1 px outline, white margin, art, a caption band on rows 70-76.
//   * art (everything outside the outline and caption band)  -> dithered
//   * caption band                                           -> white strip, text thresholded to black
//   * outline                                                -> thresholded at 0.5
export const W = 64, H = 86, CAP_TOP = 70, CAP_BOT = 76;

export const METHODS = [
  { id: 'bayer2', label: 'Ordered, Bayer 2x2 (coarse)' },
  { id: 'bayer4', label: 'Ordered, Bayer 4x4 (the default)' },
  { id: 'bayer8', label: 'Ordered, Bayer 8x8 (smooth)' },
  { id: 'fs', label: 'Floyd-Steinberg (error diffusion)' },
  { id: 'atkinson', label: 'Atkinson (crisp, loses extremes)' },
  { id: 'threshold', label: 'Threshold (no dither)' },
];

// bg / lo: null means "work it out from the card" (what the Python converter does).
export const DEFAULTS = {
  method: 'bayer4',
  contrast: 1.15,   // gain on the background-to-black ramp, before the curve
  curve: 1,         // 0 = straight line, 1 = full S-curve (smoothstep)
  brightness: 0,    // added after the gain; + lighter
  gamma: 1,         // > 1 darker mid-tones, < 1 lighter
  sharpen: 0,       // unsharp mask on the art before dithering
  separation: 0,    // 0 = judge by brightness, 1 = judge by colour distance from the background
  bg: null,         // [r, g, b] of the background, or null for the most common art colour
  lo: null,         // black point (0-1 brightness that becomes pure black), or null for auto
  capThr: 0.30,     // caption text threshold
};

export const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

const matrices = {};
export function bayer(n) {
  if (matrices[n]) return matrices[n];
  let m = [[0]];
  while (m.length < n) {
    const s = m.length, next = Array.from({ length: s * 2 }, () => new Array(s * 2));
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const v = 4 * m[y][x];
      next[y][x] = v; next[y][x + s] = v + 2; next[y + s][x] = v + 3; next[y + s][x + s] = v + 1;
    }
    m = next;
  }
  return (matrices[n] = m);
}

// What the card looks like to the converter: the most common art colour (the background), and the darkest tone.
export function analyse(px) {
  const cnt = new Map(), ls = [];
  for (let y = 3; y < CAP_TOP; y++) for (let x = 3; x < W - 3; x++) {
    const i = (y * W + x) * 4;
    if (px[i + 3] < 128) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    if (r === 255 && g === 255 && b === 255) continue;
    const k = (r << 16) | (g << 8) | b;
    cnt.set(k, (cnt.get(k) || 0) + 1);
    ls.push(lum(r, g, b));
  }
  if (!cnt.size) return { lo: 0, bgRGB: [255, 255, 255] };
  let best = -1, bc = 0;
  for (const [k, c] of cnt) if (c > bc) { bc = c; best = k; }   // first of equal counts wins, like Counter.most_common
  ls.sort((a, b) => a - b);
  return { lo: ls[Math.floor(ls.length * 0.05)], bgRGB: [(best >> 16) & 255, (best >> 8) & 255, best & 255] };
}

// px: RGBA bytes of a W x H card. Returns W*H bytes, 1 = white, 0 = black.
export function convert(px, params = {}, edits = null) {
  const p = { ...DEFAULTS, ...params };
  const st = analyse(px);
  const lo = p.lo == null ? st.lo : p.lo;
  const bgRGB = p.bg || st.bgRGB;
  const bg = Math.max(lum(bgRGB[0], bgRGB[1], bgRGB[2]), lo + 0.2);
  const out = new Uint8Array(W * H).fill(1);
  const L = new Float32Array(W * H), art = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = y * W + x, i = j * 4;
    if (px[i + 3] < 128) continue;                      // stray transparent pixel: white
    L[j] = lum(px[i], px[i + 1], px[i + 2]);
    if (y === 0 || y === H - 1 || x === 0 || x === W - 1) out[j] = L[j] < 0.5 ? 0 : 1;
    else if (y >= CAP_TOP && y <= CAP_BOT) out[j] = (y >= CAP_TOP + 1 && y <= CAP_BOT - 1 && L[j] < p.capThr) ? 0 : 1;
    else art[j] = 1;
  }
  // optional sharpen: unsharp mask with a 3x3 box blur, art pixels only
  let Ls = L;
  if (p.sharpen > 0) {
    Ls = new Float32Array(L);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const j = y * W + x; if (!art[j]) continue;
      let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += L[j + dy * W + dx];
      Ls[j] = L[j] + p.sharpen * (L[j] - s / 9);
    }
  }
  // tone value per art pixel: 1 = white, 0 = black
  const V = new Float32Array(W * H);
  for (let j = 0; j < W * H; j++) {
    if (!art[j]) continue;
    const norm = (Ls[j] - lo) / (bg - lo);
    let base = norm;
    if (p.separation > 0) {
      const i = j * 4, dr = px[i] - bgRGB[0], dg = px[i + 1] - bgRGB[1], db = px[i + 2] - bgRGB[2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / (255 * Math.sqrt(3));
      base = (1 - p.separation) * norm + p.separation * (1 - clamp01(dist / 0.5));
    }
    let x = clamp01(base * p.contrast + p.brightness);
    if (p.gamma !== 1) x = Math.pow(x, p.gamma);
    V[j] = (1 - p.curve) * x + p.curve * smooth(x);
  }
  // dither the art
  if (p.method.startsWith('bayer')) {
    const n = +p.method.slice(5), m = bayer(n);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = y * W + x; if (!art[j]) continue;
      out[j] = V[j] > (m[y % n][x % n] + 0.5) / (n * n) ? 1 : 0;
    }
  } else if (p.method === 'threshold') {
    for (let j = 0; j < W * H; j++) if (art[j]) out[j] = V[j] > 0.5 ? 1 : 0;
  } else {
    const fs = [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]];
    const at = [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]];
    const k = p.method === 'fs' ? fs : at, E = new Float32Array(V);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = y * W + x; if (!art[j]) continue;
      const old = E[j], nw = old > 0.5 ? 1 : 0, err = old - nw;
      out[j] = nw;
      for (const [dx, dy, w] of k) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && xx < W && yy < H && art[yy * W + xx]) E[yy * W + xx] += err * w;
      }
    }
  }
  if (edits) for (const key in edits) {                  // hand touch-ups win over everything
    const [x, y] = key.split(',').map(Number);
    if (x >= 0 && x < W && y >= 0 && y < H) out[y * W + x] = edits[key] ? 1 : 0;
  }
  return out;
}

export const diffCount = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
