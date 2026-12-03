// Run:  node --test tools/loteria_lab/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import http from 'node:http';
import { W, H, DEFAULTS, METHODS, convert, applyDither, moveRect, analyse, bayer, diffCount } from './public/engine.js';
import { encodePng1, startServer, readDeck } from './server.mjs';

// a synthetic card: white margin, a grey disc on a pale-blue ground, a dark caption
function fakeCard() {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; let c = [255, 255, 255];
    if (y > 2 && y < 70 && x > 2 && x < W - 3) {
      c = [190, 210, 235];
      const d = Math.hypot(x - 32, y - 36); if (d < 18) c = [90 + d * 4, 90 + d * 4, 100 + d * 4];
    }
    if (y >= 72 && y <= 74 && x > 10 && x < 50 && x % 3 !== 0) c = [10, 10, 10];
    if (y === 0 || y === H - 1 || x === 0 || x === W - 1) c = [0, 0, 0];
    px.set([...c, 255], i);
  }
  return px;
}

test('bayer matrices match the Python 4x4 table', () => {
  assert.deepEqual(bayer(4), [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]);
  assert.equal(bayer(8).flat().length, 64);
  assert.deepEqual([...new Set(bayer(8).flat())].length, 64);
});

test('every dither method gives pure black and white, keeps the outline and the caption strip', () => {
  const px = fakeCard();
  for (const m of METHODS) {
    const out = convert(px, { method: m.id });
    assert.equal(out.length, W * H);
    assert.ok(out.every((v) => v === 0 || v === 1), m.id);
    for (let x = 0; x < W; x++) assert.equal(out[x], 0, m.id + ' top outline');
    for (let x = 1; x < W - 1; x++) { assert.equal(out[70 * W + x], 1, m.id + ' caption band row 70'); assert.equal(out[76 * W + x], 1, m.id + ' row 76'); }
    assert.ok(out[73 * W + 20] === 0 || out[73 * W + 21] === 0, m.id + ' caption text survives');
  }
});

test('defaults are what the converter uses, and settings do change the picture', () => {
  const px = fakeCard(), base = convert(px);
  assert.deepEqual(base, convert(px, { ...DEFAULTS }));
  assert.ok(diffCount(base, convert(px, { contrast: 2 })) > 0);
  assert.ok(diffCount(base, convert(px, { method: 'fs' })) > 0);
  assert.ok(diffCount(base, convert(px, { brightness: 0.3 })) > 0);
  assert.ok(diffCount(base, convert(px, { separation: 1 })) > 0);
  const blackest = convert(px, { brightness: -0.5 }), whitest = convert(px, { brightness: 0.5 });
  const dark = (o) => o.reduce((a, v) => a + (1 - v), 0);
  assert.ok(dark(blackest) > dark(base) && dark(base) > dark(whitest));
});

test('manual background and black point override the auto values', () => {
  const px = fakeCard(), st = analyse(px);
  assert.deepEqual(st.bgRGB, [190, 210, 235]);
  assert.deepEqual(convert(px, { bg: st.bgRGB, lo: st.lo }), convert(px));
  assert.ok(diffCount(convert(px, { bg: [90, 90, 100] }), convert(px)) > 0);
});

test('touch-up edits win over the dither', () => {
  const px = fakeCard(), out = convert(px, {}, { '30,30': 1, '31,30': 0 });
  assert.equal(out[30 * W + 30], 1); assert.equal(out[30 * W + 31], 0);
});

test('pick colour to dither: flat shade, black outline just inside the edge, only the picked colour', () => {
  const px = fakeCard(), base = convert(px);
  const spec = { picks: [[190, 210, 235]], lv: [50], tol: 10, outline: true };   // the pale-blue ground
  const out = applyDither(base.slice(), px, spec);
  assert.ok(out.every((v) => v === 0 || v === 1));
  assert.ok(diffCount(out, base) > 0);
  for (let x = 0; x < W; x++) assert.equal(out[x], 0, 'card outline untouched');
  for (let x = 1; x < W - 1; x++) assert.equal(out[72 * W + x], base[72 * W + x], 'caption untouched');
  // the ground borders the margin at row 3: that edge row is the outline, all black
  for (let x = 4; x < W - 4; x++) assert.equal(out[3 * W + x], 0, 'outline row ' + x);
  // far from any edge and from the disc the shade is the 50% pattern: half black
  let k = 0, n = 0; for (let y = 5; y < 13; y++) for (let x = 5; x < 13; x++) { n++; k += 1 - out[y * W + x]; }
  assert.equal(k, n / 2);
  // outline off: no all-black ring, level 0 = all white, level 100 = all black
  const off = applyDither(base.slice(), px, { ...spec, outline: false });
  assert.equal(off[3 * W + 10], (bayer(4)[3 % 4][10 % 4] + 0.5) / 16 < 0.5 ? 0 : 1);
  assert.ok(applyDither(base.slice(), px, { ...spec, lv: [0], outline: false })[10 * W + 10] === 1);
  assert.ok(applyDither(base.slice(), px, { ...spec, lv: [100], outline: false })[10 * W + 10] === 0);
  // skip mask protects pixels, and no picks is a no-op
  const skip = new Uint8Array(W * H); skip[3 * W + 10] = 1;
  assert.equal(applyDither(base.slice(), px, spec, skip)[3 * W + 10], base[3 * W + 10]);
  assert.deepEqual(applyDither(base.slice(), px, { picks: [], tol: 30 }), base);
});

test('select & move: shifts the box, whitens what it left, clamps to the card, leaves the input alone', () => {
  const bits = new Uint8Array(W * H).fill(1);
  for (let y = 10; y < 14; y++) for (let x = 10; x < 13; x++) bits[y * W + x] = 0;      // a 3 x 4 black block
  const keep = bits.slice(), box = { x: 9, y: 9, w: 5, h: 6 };
  const mv = moveRect(bits, box, 20, 30);
  assert.deepEqual([mv.dx, mv.dy], [20, 30]);
  assert.deepEqual(bits, keep, 'input untouched');
  assert.equal(mv.bits[10 * W + 10], 1, 'vacated pixel is white');
  assert.equal(mv.bits[40 * W + 30], 0, 'block arrived');
  assert.equal(mv.bits.reduce((a, v) => a + (1 - v), 0), 12, 'same number of black pixels');
  const far = moveRect(bits, box, 500, 500);                                         // clamped: box ends on the last row/column
  assert.deepEqual([far.dx, far.dy], [W - 9 - 5, H - 9 - 6]);
  const back = moveRect(bits, box, -500, -500);
  assert.deepEqual([back.dx, back.dy], [-9, -9]);
  assert.deepEqual(moveRect(bits, box, 0, 0).bits, bits, 'no shift, no change');
  const over = moveRect(bits, { x: 10, y: 10, w: 3, h: 4 }, 1, 0);                  // overlapping source and target
  assert.equal(over.bits[10 * W + 10], 1); assert.equal(over.bits[10 * W + 11], 0); assert.equal(over.bits[10 * W + 13], 0);
});

test('encodePng1 writes a valid 1-bit grayscale PNG', () => {
  const bits = new Uint8Array(W * H); for (let i = 0; i < bits.length; i++) bits[i] = (i * 7 + (i >> 6)) % 3 ? 1 : 0;
  const png = encodePng1(bits, W, H);
  assert.equal(png.readUInt32BE(0), 0x89504e47);
  assert.equal(png.readUInt32BE(16), W); assert.equal(png.readUInt32BE(20), H); assert.equal(png[24], 1); assert.equal(png[25], 0);
  const idatLen = png.readUInt32BE(33), raw = zlib.inflateSync(png.subarray(41, 41 + idatLen)), stride = W / 8;
  for (let y = 0; y < H; y++) { assert.equal(raw[y * (stride + 1)], 0); for (let x = 0; x < W; x++) assert.equal((raw[y * (stride + 1) + 1 + (x >> 3)] >> (7 - (x & 7))) & 1, bits[y * W + x]); }
});

function fakeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lotlab-'));
  fs.mkdirSync(path.join(root, 'source', 'data'), { recursive: true });
  fs.mkdirSync(path.join(root, 'source', 'images', 'loteria'), { recursive: true });
  fs.mkdirSync(path.join(root, 'art', 'third_party', 'mexican-loteria-sprites'), { recursive: true });
  fs.writeFileSync(path.join(root, 'source', 'data', 'loteria.lua'), [
    'Loteria = {', "  back = 'back', bonus = { id = 'elelote', name = 'El Elote', file = 'bonus_elote' },", '  cards = {',
    "    { n = 1, id = 'elgallo', name = 'El Gallo', file = '01_elgallo' },", "    { n = 2, id = 'elcatrin', name = 'El Catrín', file = '02_elcatrin' },", '  },', '}', ''].join('\n'));
  return root;
}

test('server: deck, save-card, tuning, and refusing bad input', async () => {
  const root = fakeRoot();
  assert.deepEqual(readDeck(root).map((c) => c.key), ['01_elgallo', '02_elcatrin', 'bonus_elote', 'back']);
  assert.equal(readDeck(root)[1].name, 'El Catrín');
  const { server, port } = await startServer({ root, port: 4790, tryNext: true });
  const u = (p) => `http://127.0.0.1:${port}${p}`;
  try {
    const info = await (await fetch(u('/api/info'))).json();
    assert.equal(info.cards.length, 4);
    // save a card
    const bits = new Uint8Array(W * H).fill(1); bits[5] = 0;
    let r = await fetch(u('/api/save-card?key=01_elgallo'), { method: 'POST', body: bits });
    assert.equal(r.status, 200); assert.deepEqual((await r.json()).written, ['01_elgallo']);
    const f = path.join(root, 'source', 'images', 'loteria', '01_elgallo.png');
    assert.ok(fs.existsSync(f));
    // the game card is served back
    r = await fetch(u('/game/01_elgallo.png')); assert.equal(r.status, 200);
    // tuning round trip; PUT must not drop the written list
    r = await fetch(u('/api/tuning'), { method: 'PUT', body: JSON.stringify({ defaults: { contrast: 1.3 }, overrides: {}, edits: {}, done: { '01_elgallo': true }, written: ['hack'] }) });
    assert.deepEqual((await r.json()).written, ['01_elgallo']);
    const t = (await (await fetch(u('/api/info'))).json()).tuning;
    assert.equal(t.defaults.contrast, 1.3); assert.deepEqual(t.written, ['01_elgallo']);
    // bad input
    assert.equal((await fetch(u('/api/save-card?key=../../evil'), { method: 'POST', body: bits })).status, 400);
    assert.equal((await fetch(u('/api/save-card?key=01_elgallo'), { method: 'POST', body: new Uint8Array(10) })).status, 400);
    assert.equal((await fetch(u('/api/save-sheet'), { method: 'POST', body: 'not a png at all' })).status, 400);
    assert.equal((await fetch(u('/api/tuning'), { method: 'PUT', body: '[1]' })).status, 400);
    assert.equal((await fetch(u('/art/..%2F..%2Fsecret.png'))).status, 404);
    assert.equal((await fetch(u('/..%2Fserver.mjs'))).status, 404);
    const evil = await new Promise((res) => http.get({ host: '127.0.0.1', port, path: '/api/info', headers: { Host: 'evil.example.com' } }, (x) => { x.resume(); res(x.statusCode); }));
    assert.equal(evil, 403);
  } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
});
