// Run:  node --test tools/sound_lab/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { renderSfx, applyMods } from './public/engine/sfx.js';
import { SFX_ALL, makeSfx } from './public/engine/sfx-presets.js';
import { compose, renderSong, encodeMidi, songSeconds, ALL_STYLES, STYLES } from './public/engine/music.js';
import { encodeWav } from './public/engine/wav.js';
import { startServer } from './server.mjs';

const finite = (a) => a.every((x) => Number.isFinite(x));
const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('every sound kind renders: finite, audible, not clipping, not huge', () => {
  for (const k of SFX_ALL) {
    for (const seed of [1, 2, 3]) {
      const s = renderSfx(applyMods(makeSfx(k.id, seed)), 22050, seed);
      assert.ok(finite(s), k.id + ' has NaN');
      assert.ok(peak(s) > 0.5 && peak(s) <= 1, `${k.id} peak ${peak(s)}`);
      assert.ok(s.length > 200 && s.length < 22050 * 2, `${k.id} length ${s.length}`);
    }
  }
});

test('same seed -> identical sound; different seed -> different', () => {
  const a = renderSfx(makeSfx('hit', 5), 22050, 5), b = renderSfx(makeSfx('hit', 5), 22050, 5), c = renderSfx(makeSfx('hit', 6), 22050, 6);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('easy sliders do what they say', () => {
  const base = makeSfx('coin', 1);
  assert.ok(renderSfx(applyMods(base, { length: 2 })).length > renderSfx(applyMods(base)).length * 1.8);
  assert.equal(applyMods(base, { pitch: 12 }).freq, base.freq * 2);
  const crushed = renderSfx(applyMods(base, { crunch: 4 }));
  assert.ok(new Set(crushed).size < 40, 'crunch should leave few distinct sample values');
});

test('every music style composes and renders; loops are exactly bar-length', () => {
  for (const st of ALL_STYLES) {
    for (const seed of [1, 2, 3]) {
      const song = compose(st.id, { seed });
      const pcs = song.tracks.flatMap((t) => t.notes);
      assert.ok(pcs.length >= 8, st.id + ' too few notes');
      assert.ok(pcs.every((n) => Number.isFinite(n.s) && Number.isFinite(n.n) && n.d > 0), st.id + ' bad note');
      const pitched = song.tracks.filter((t) => t.inst !== 'drums').flatMap((t) => t.notes);
      assert.ok(pitched.every((n) => n.n >= 24 && n.n <= 100), `${st.id} pitch range ${Math.min(...pitched.map((n) => n.n))}..${Math.max(...pitched.map((n) => n.n))}`);
      const pcm = renderSong(song, 11025);
      assert.ok(finite(pcm), st.id + ' NaN');
      assert.ok(Math.abs(peak(pcm) - 0.85) < 0.01, st.id + ' not normalised');
      const expect = Math.round(songSeconds(song) * 11025);
      if (song.loop) assert.equal(pcm.length, expect, st.id + ' loop length');
      else assert.ok(pcm.length > expect, st.id + ' should have a tail');
    }
  }
});

test('songs are seeded and key/tempo/bars overrides work', () => {
  assert.deepEqual(compose('valle', { seed: 4 }), compose('valle', { seed: 4 }));
  assert.notDeepEqual(compose('valle', { seed: 4 }).tracks[2].notes, compose('valle', { seed: 5 }).tracks[2].notes);
  const s = compose('combate', { seed: 1, tempo: 100, key: 7, bars: 8 });
  assert.equal(s.tempo, 100); assert.equal(s.key, 7); assert.equal(s.bars, 8);
  assert.ok(Math.max(...s.tracks[0].notes.map((n) => n.s)) < 8 * 16);
});

test('loop seam: last samples and first samples are continuous (no click)', () => {
  for (const id of Object.keys(STYLES)) {
    const pcm = renderSong(compose(id, { seed: 1 }), 22050);
    const jump = Math.abs(pcm[0] - pcm[pcm.length - 1]);
    assert.ok(jump < 0.35, `${id} seam jump ${jump.toFixed(3)}`);
  }
});

test('WAV header is valid (16 and 8 bit)', () => {
  for (const bits of [16, 8]) {
    const w = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 22050, bits);
    const dv = new DataView(w.buffer);
    assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF');
    assert.equal(String.fromCharCode(...w.slice(8, 12)), 'WAVE');
    assert.equal(dv.getUint16(34, true), bits);
    assert.equal(dv.getUint32(24, true), 22050);
    assert.equal(w.length, 44 + 4 * (bits / 8));
    assert.equal(dv.getUint32(4, true), w.length - 8);
  }
});

test('MIDI file parses: header, track count, drums on channel 10', () => {
  const song = compose('combate', { seed: 1 });
  const m = encodeMidi(song);
  const dv = new DataView(m.buffer);
  assert.equal(String.fromCharCode(...m.slice(0, 4)), 'MThd');
  assert.equal(dv.getUint16(8, false), 1);                         // format 1
  assert.equal(dv.getUint16(10, false), song.tracks.length + 1);   // +tempo track
  assert.equal(dv.getUint16(12, false), 480);
  // walk the chunks and make sure lengths line up exactly with the file
  let off = 14, n = 0, sawDrumOn = false;
  while (off < m.length) {
    assert.equal(String.fromCharCode(...m.slice(off, off + 4)), 'MTrk');
    const len = dv.getUint32(off + 4, false);
    for (let i = off + 8; i < off + 8 + len; i++) if (m[i] === 0x99) sawDrumOn = true;
    off += 8 + len; n++;
  }
  assert.equal(off, m.length);
  assert.equal(n, song.tracks.length + 1);
  assert.ok(sawDrumOn);
});

test('server saves into <root>/source/audio, sanitises names, rejects bad hosts', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'soundlab-'));
  fs.mkdirSync(path.join(root, 'source'));
  const { server, port } = await startServer({ root, port: 0 });
  const call = (method, url, body, headers = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end(body);
  });
  try {
    let r = await call('POST', '/api/save?kind=sfx&name=' + encodeURIComponent('../../Evil Name!!') + '&ext=wav', Buffer.from('RIFFdata'));
    assert.equal(r.status, 200);
    const saved = JSON.parse(r.body);
    assert.equal(saved.file, 'source/audio/sfx/evil_name.wav');
    assert.ok(fs.existsSync(path.join(root, saved.file)));
    assert.equal(fs.readdirSync(path.join(root, 'source/audio/sfx')).length, 1);

    r = await call('POST', '/api/save?kind=sfx&name=evil_name&ext=wav&skip=1', Buffer.from('x'));
    assert.equal(JSON.parse(r.body).skipped, true);
    assert.equal(fs.readFileSync(path.join(root, saved.file), 'utf8'), 'RIFFdata');

    r = await call('POST', '/api/save?kind=../x&name=a&ext=wav', Buffer.from('x'));
    assert.equal(r.status, 400);
    r = await call('POST', '/api/save?kind=sfx&name=a&ext=exe', Buffer.from('x'));
    assert.equal(r.status, 400);
    r = await call('POST', '/api/save?kind=sfx&name=a&ext=wav', Buffer.from('x'), { Host: 'evil.example.com' });
    assert.equal(r.status, 403);
    r = await call('POST', '/api/save?kind=sfx&name=a&ext=wav', Buffer.from('x'), { Origin: 'http://evil.example.com' });
    assert.equal(r.status, 403);

    r = await call('GET', '/api/info');
    assert.deepEqual(JSON.parse(r.body).files.sfx, ['evil_name.wav']);
    r = await call('GET', '/audio/sfx/evil_name.wav');
    assert.equal(r.status, 200);
    r = await call('GET', '/audio/sfx/..%2f..%2fsecret.wav');
    assert.equal(r.status, 404);
    r = await call('GET', '/engine/../../server.mjs');
    assert.notEqual(r.status, 200);
  } finally {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
