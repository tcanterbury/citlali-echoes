import { renderSfx, applyMods, CRUNCH_LEVELS, DEFAULTS } from './engine/sfx.js';
import { SFX_GROUPS, SFX_ALL, sfxKind, makeSfx } from './engine/sfx-presets.js';
import { compose, renderSong, encodeMidi, songSeconds, ALL_STYLES, styleInfo, NOTE_NAMES } from './engine/music.js';
import { encodeWav } from './engine/wav.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const cleanName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 48);
const randSeed = () => 1 + Math.floor(Math.random() * 9999);

const G = { tab: 'sfx', sr: 22050, bits: 16 };
const F = { kind: 'swing', seed: 1, params: {}, mods: { pitch: 0, length: 1, crunch: 0 }, pcm: null, peaks: null, hist: [], name: '' };
const M = { style: 'valle', seed: 1, key: 'auto', tempo: null, bars: 16, song: null, pcm: null, hist: [], name: '' };

// ------------------------------------------------------------------ toast
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), err ? 5000 : 2600);
}

// ------------------------------------------------------------------ audio
const A = { ctx: null, src: null, t0: 0, dur: 1, loop: false, raf: 0 };
const audioCtx = () => { A.ctx ??= new AudioContext(); if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx; };
const lofi = (pcm) => (G.bits === 8 ? pcm.map((x) => Math.round(x * 127) / 127) : pcm);

function startBuffer(buf, loop) {
  stopAudio();
  const c = audioCtx(), s = c.createBufferSource();
  s.buffer = buf; s.loop = loop; s.connect(c.destination);
  s.onended = () => { if (A.src === s) { A.src = null; refreshPlayState(); } };
  s.start();
  Object.assign(A, { src: s, t0: c.currentTime, dur: buf.duration, loop });
  refreshPlayState(); tick();
}
function playPcm(pcm, loop = false) {
  const buf = audioCtx().createBuffer(1, pcm.length, G.sr);
  buf.copyToChannel(lofi(pcm), 0);
  startBuffer(buf, loop);
}
function stopAudio() {
  if (A.src) { const s = A.src; A.src = null; s.onended = null; try { s.stop(); } catch {} }
  refreshPlayState();
}
const playFrac = () => (A.src ? (A.loop ? ((A.ctx.currentTime - A.t0) % A.dur) / A.dur : Math.min(1, (A.ctx.currentTime - A.t0) / A.dur)) : null);
function tick() { cancelAnimationFrame(A.raf); draw(); if (A.src) A.raf = requestAnimationFrame(tick); }
function refreshPlayState() {
  const on = !!A.src && G.tab === 'music';
  $('#musPlay').classList.toggle('playing', on);
  $('#musPlay span').textContent = on ? 'Stop' : 'Play';
  if (!A.src) draw();
}

// ------------------------------------------------------------------ canvases
function fit(cv) {
  const dpr = devicePixelRatio || 1, w = Math.max(10, Math.round(cv.clientWidth * dpr)), h = Math.round(cv.height * 1);
  if (cv.width !== w) cv.width = w;
  return cv.getContext('2d');
}
const INK = '#232119', BG = '#cdcabd';

function drawWave() {
  const cv = $('#sfxWave'), c = fit(cv), W = cv.width, H = cv.height;
  c.fillStyle = BG; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(35,33,25,.25)'; c.fillRect(0, H / 2, W, 1);
  if (!F.pcm) return;
  const n = F.pcm.length, step = n / W;
  c.fillStyle = INK;
  for (let x = 0; x < W; x++) {
    let lo = 0, hi = 0;
    for (let i = Math.floor(x * step), e = Math.min(n, Math.floor((x + 1) * step) + 1); i < e; i++) { const v = F.pcm[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    c.fillRect(x, H / 2 - hi * (H / 2 - 4), 1, Math.max(1, (hi - lo) * (H / 2 - 4)));
  }
  const p = G.tab === 'sfx' ? playFrac() : null;
  if (p != null) { c.fillStyle = '#d9482b'; c.fillRect(Math.floor(p * W), 0, 2, H); }
}

const TRACK_COLORS = ['#232119', '#d9482b', '#1f7a46', '#2b5fa8', '#8a5a00', '#6b3fa0', '#555'];
function drawRoll() {
  const cv = $('#musRoll'), c = fit(cv), W = cv.width, H = cv.height, song = M.song;
  c.fillStyle = BG; c.fillRect(0, 0, W, H);
  if (!song) return;
  const total = song.bars * song.stepsPerBar, drumH = Math.round(H * 0.2), top = H - drumH - 6;
  for (let b = 0; b <= song.bars; b++) { c.fillStyle = b % 4 === 0 ? 'rgba(35,33,25,.35)' : 'rgba(35,33,25,.14)'; c.fillRect(Math.round((b / song.bars) * W), 0, 1, H); }
  const pitched = song.tracks.filter((t) => t.inst !== 'drums');
  const ns = pitched.flatMap((t) => t.notes.map((n) => n.n));
  const lo = Math.min(...ns), hi = Math.max(...ns), rows = hi - lo + 1, rh = Math.max(3, top / rows);
  song.tracks.forEach((t, ti) => {
    c.fillStyle = TRACK_COLORS[ti % TRACK_COLORS.length];
    for (const n of t.notes) {
      const x = (n.s / total) * W, w = Math.max(2, (n.d / total) * W - 1);
      if (t.inst === 'drums') { const lane = n.n === 36 ? 2 : n.n === 38 ? 1 : 0; c.fillRect(x, top + 6 + lane * (drumH / 3), Math.max(2, w), drumH / 3 - 1); }
      else c.fillRect(x, ((hi - n.n) / rows) * top, w, Math.min(rh, 6));
    }
  });
  const p = G.tab === 'music' ? playFrac() : null;
  if (p != null) { c.fillStyle = '#d9482b'; c.fillRect(Math.floor(p * W), 0, 2, H); }
}
const draw = () => (G.tab === 'sfx' ? drawWave() : drawRoll());

// ------------------------------------------------------------------ sound effects
const ADV = [
  ['wave', 'Wave', 'select', ['square', 'saw', 'triangle', 'sine', 'noise']],
  ['duty', 'Pulse width', 0.05, 0.95, 0.01], ['freq', 'Pitch Hz', 40, 8000, 1], ['slide', 'Slide oct/s', -6, 6, 0.05],
  ['arp', 'Arp notes', 'text'], ['arpTime', 'Arp step s', 0, 0.3, 0.005], ['arpLoop', 'Loop arp', 'check'],
  ['vibDepth', 'Vibrato', 0, 6, 0.1], ['vibRate', 'Vib speed', 1, 40, 0.5], ['repeatRate', 'Repeat Hz', 0, 30, 0.5], ['gate', 'Chop Hz', 0, 40, 0.5],
  ['attack', 'Attack s', 0.001, 0.3, 0.001], ['sustain', 'Sustain s', 0, 1, 0.005], ['decay', 'Decay s', 0.005, 1.5, 0.005], ['punch', 'Punch', 0, 1, 0.05],
  ['noiseMix', 'Noise mix', 0, 1, 0.05], ['lp', 'Low-pass Hz', 100, 22050, 50], ['lpSweep', 'LP sweep', -12, 12, 0.25], ['hp', 'High-pass Hz', 0, 3000, 10],
  ['crush', 'Bit depth', 2, 16, 1], ['rateDiv', 'Rate divide', 1, 8, 1],
];

function buildAdv() {
  const grid = $('#advGrid'); grid.replaceChildren();
  for (const [key, label, type, a, b, step] of ADV) {
    const v = F.params[key] ?? DEFAULTS[key];
    const lab = el('label', {}, el('span', { textContent: label }));
    let input;
    if (type === 'select') { input = el('select'); a.forEach((o) => input.append(el('option', { value: o, textContent: o }))); input.value = v; input.onchange = () => setParam(key, input.value); lab.append(input); }
    else if (type === 'text') { input = el('input', { type: 'text', value: (v || []).join(', '), title: 'Semitone steps, e.g. 0, 4, 7, 12' }); input.onchange = () => setParam(key, input.value.split(/[ ,]+/).filter(Boolean).map(Number).filter(Number.isFinite)); lab.append(input); }
    else if (type === 'check') { input = el('input', { type: 'checkbox', checked: !!v }); input.onchange = () => setParam(key, input.checked); lab.append(input); }
    else {
      input = el('input', { type: 'range', min: Math.min(a, v), max: Math.max(b, v), step, value: v });
      const out = el('output', { textContent: +(+v).toFixed(3) });
      input.oninput = () => (out.textContent = +(+input.value).toFixed(3));
      input.onchange = () => setParam(key, +input.value);
      lab.append(input, out);
    }
    grid.append(lab);
  }
}
function setParam(k, v) { F.params[k] = v; renderFx(true); }

function renderFx(play) {
  const p = applyMods(F.params, F.mods);
  F.pcm = renderSfx(p, G.sr, F.seed);
  $('#sfxInfo').textContent = `${Math.round((F.pcm.length / G.sr) * 1000)} ms  ·  take #${F.seed}`;
  $('#oPitch').textContent = (F.mods.pitch > 0 ? '+' : '') + F.mods.pitch + ' st';
  $('#oLength').textContent = '×' + (+F.mods.length).toFixed(2);
  $('#oCrunch').textContent = CRUNCH_LEVELS[F.mods.crunch].label;
  updateLua();
  if (play) playPcm(F.pcm); else draw();
}
function selectKind(id, { seed = 1, play = true } = {}) {
  const k = sfxKind(id);
  F.kind = id; F.seed = seed; F.params = makeSfx(id, seed); F.mods = { pitch: 0, length: 1, crunch: 0 };
  $('#mPitch').value = 0; $('#mLength').value = 1; $('#mCrunch').value = 0;
  $('#sfxTitle').textContent = k.label; $('#sfxHint').textContent = k.hint;
  if (!F.nameTouched) { F.name = id; $('#sfxName').value = id; }
  document.querySelectorAll('#sfxKinds .chip').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
  buildAdv(); renderFx(play);
}
function sfxAnother() { F.hist.push(F.seed); selectKind(F.kind, { seed: randSeed() }); }
function sfxPrev() { const s = F.hist.pop(); if (s) selectKind(F.kind, { seed: s }); else toast('No earlier take'); }

function buildKinds() {
  const box = $('#sfxKinds');
  for (const g of SFX_GROUPS) {
    const chips = el('div', { className: 'chips' });
    g.items.forEach((k) => chips.append(el('button', { className: 'chip', textContent: k.label, title: k.hint, onclick: () => { F.hist.length = 0; F.nameTouched = false; selectKind(k.id); } })));
    chips.querySelectorAll('.chip').forEach((c, i) => (c.dataset.id = g.items[i].id));
    box.append(el('div', {}, el('h3', { textContent: g.name }), chips));
  }
}

// ------------------------------------------------------------------ music
function buildStyles() {
  const box = $('#musKinds'), groups = [];
  ALL_STYLES.forEach((s) => { let g = groups.find((x) => x.name === s.group); if (!g) groups.push((g = { name: s.group, items: [] })); g.items.push(s); });
  for (const g of groups) {
    const chips = el('div', { className: 'chips' });
    g.items.forEach((s) => { const b = el('button', { className: 'chip', textContent: s.name, title: s.blurb, onclick: () => { M.hist.length = 0; M.tempo = null; M.nameTouched = false; selectStyle(s.id); } }); b.dataset.id = s.id; chips.append(b); });
    box.append(el('div', {}, el('h3', { textContent: g.name }), chips));
  }
  const key = $('#musKey');
  key.append(el('option', { value: 'auto', textContent: 'Auto' }));
  NOTE_NAMES.forEach((n, i) => key.append(el('option', { value: i, textContent: n })));
}
function buildSong() {
  const o = { seed: M.seed, bars: M.bars };
  if (M.key !== 'auto') o.key = +M.key;
  if (M.tempo) o.tempo = M.tempo;
  M.song = compose(M.style, o); M.pcm = null;
  const s = M.song, info = styleInfo(M.style), secs = songSeconds(s);
  $('#musTitle').textContent = info.name; $('#musHint').textContent = info.blurb;
  $('#musTempo').value = s.tempo; $('#oTempo').textContent = s.tempo + ' BPM';
  $('#barsLabel').style.display = s.loop ? '' : 'none';
  $('#musInfo').textContent = `${NOTE_NAMES[s.key]} ${s.scale}  ·  ${s.meter}  ·  ${s.bars} bars  ·  ${secs.toFixed(0)}s  ·  ${s.loop ? 'loops' : 'plays once'}  ·  take #${M.seed}`;
  updateLua();
}
function selectStyle(id, { seed = 1, play = true } = {}) {
  M.style = id; M.seed = seed;
  if (!M.nameTouched) { M.name = id; $('#musName').value = id; }
  document.querySelectorAll('#musKinds .chip').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
  buildSong(); if (play) playMusic(true); else draw();
}
function playMusic(restart) {
  if (A.src && !restart && G.tab === 'music') return stopAudio();
  M.pcm ??= renderSong(M.song, G.sr);
  playPcm(M.pcm, M.song.loop);
}
function musAnother() { M.hist.push(M.seed); M.tempo = null; selectStyle(M.style, { seed: randSeed() }); }
function musPrev() { const s = M.hist.pop(); if (s) { M.tempo = null; selectStyle(M.style, { seed: s }); } else toast('No earlier take'); }

// ------------------------------------------------------------------ saving
async function api(kind, name, ext, bytes, skip = false) {
  const r = await fetch(`/api/save?kind=${kind}&name=${encodeURIComponent(name)}&ext=${ext}${skip ? '&skip=1' : ''}`, { method: 'POST', body: bytes });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'save failed (' + r.status + ')');
  return j;
}
const sfxWav = () => encodeWav(F.pcm, G.sr, G.bits);
const musWav = () => { M.pcm ??= renderSong(M.song, G.sr); return encodeWav(M.pcm, G.sr, G.bits); };
async function saveOne(kind, name, ext, bytes) {
  name = cleanName(name);
  if (!name) return toast('Give it a file name first', true);
  try {
    const j = await api(kind, name, ext, bytes);
    toast(`Saved ${j.file}${j.existed ? '  (replaced the old one)' : ''}`);
    refreshLib();
  } catch (e) { toast('Could not save: ' + e.message, true); }
}
function download(bytes, name, mime) {
  const a = el('a', { href: URL.createObjectURL(new Blob([bytes], { type: mime })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function starterPack() {
  const btn = $('#pack'); btn.disabled = true;
  const saveSfx = G.sr, jobs = [];
  for (const k of SFX_ALL) jobs.push({ kind: 'sfx', name: k.id, make: () => encodeWav(renderSfx(applyMods(makeSfx(k.id, 1)), G.sr, 1), G.sr, G.bits) });
  for (const s of ALL_STYLES) jobs.push({ kind: 'music', name: s.id, make: () => encodeWav(renderSong(compose(s.id, { seed: 1 }), G.sr), G.sr, G.bits) });
  let made = 0, skipped = 0, failed = null;
  for (let i = 0; i < jobs.length && !failed; i++) {
    toast(`Starter pack ${i + 1}/${jobs.length}: ${jobs[i].name}…`);
    await new Promise((r) => setTimeout(r, 0));
    try { const j = await api(jobs[i].kind, jobs[i].name, 'wav', jobs[i].make(), true); j.skipped ? skipped++ : made++; } catch (e) { failed = e; }
  }
  btn.disabled = false; refreshLib();
  if (failed) toast('Starter pack stopped: ' + failed.message, true);
  else toast(`Starter pack done: ${made} new, ${skipped} already existed (left alone).`);
}

// ------------------------------------------------------------------ library + lua snippet
async function refreshLib() {
  try {
    const info = await (await fetch('/api/info')).json();
    $('#libPath').textContent = info.root + '\\' + info.audioDir.replace(/\//g, '\\');
    const box = $('#lib'); box.replaceChildren();
    const mk = (kind, files) => {
      if (!files.length) return;
      box.append(el('h4', { textContent: kind === 'sfx' ? 'Sound effects' : 'Music' }));
      for (const f of files) {
        if (f.endsWith('.mid')) { box.append(el('button', { className: 'mid', textContent: f, title: 'MIDI file (not previewable here)' })); continue; }
        box.append(el('button', { textContent: '▶ ' + f, onclick: async () => {
          const buf = await audioCtx().decodeAudioData(await (await fetch(`/audio/${kind}/${f}`)).arrayBuffer());
          startBuffer(buf, false);
        } }));
      }
    };
    mk('sfx', info.files.sfx); mk('music', info.files.music);
    if (!box.children.length) box.append(el('span', { className: 'none', textContent: 'Nothing saved yet. Make a sound and press Save to game, or try the starter pack below.' }));
    if (!info.hasGame) toast('Warning: game folder not found at ' + info.root, true);
  } catch { $('#lib').textContent = 'Server not reachable. Start it with tools/sound_lab/start.ps1'; }
}
function updateLua() {
  let s;
  if (G.tab === 'sfx') {
    const n = cleanName($('#sfxName').value) || F.kind;
    s = `-- load once at startup\nlocal sfx_${n.replace(/-/g, '_')} = playdate.sound.sampleplayer.new("audio/sfx/${n}")\n\n-- play whenever it happens\nsfx_${n.replace(/-/g, '_')}:play()`;
  } else {
    const n = cleanName($('#musName').value) || M.style;
    s = M.song?.loop
      ? `local music = playdate.sound.fileplayer.new("audio/music/${n}")\nmusic:play(0)   -- 0 = loop forever\n-- music:setVolume(0.7)   music:stop()`
      : `local jingle = playdate.sound.fileplayer.new("audio/music/${n}")\njingle:play()   -- plays once`;
  }
  $('#lua').textContent = s;
}

// ------------------------------------------------------------------ wiring
function setTab(t) {
  stopAudio(); G.tab = t;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  $('#sfx').classList.toggle('on', t === 'sfx'); $('#music').classList.toggle('on', t === 'music');
  updateLua(); requestAnimationFrame(draw);
}
function wire() {
  document.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  $('#sfxPlay').onclick = () => playPcm(F.pcm); $('#sfxAnother').onclick = sfxAnother; $('#sfxPrev').onclick = sfxPrev;
  $('#sfxName').oninput = (e) => { F.nameTouched = true; updateLua(); };
  $('#sfxSave').onclick = () => saveOne('sfx', $('#sfxName').value, 'wav', sfxWav());
  $('#sfxDownload').onclick = () => download(sfxWav(), (cleanName($('#sfxName').value) || F.kind) + '.wav', 'audio/wav');
  for (const [id, key, f] of [['mPitch', 'pitch', Number], ['mLength', 'length', Number], ['mCrunch', 'crunch', Number]]) {
    $('#' + id).oninput = (e) => { F.mods[key] = f(e.target.value); renderFx(false); };
    $('#' + id).onchange = () => renderFx(true);
  }
  $('#mReset').onclick = () => { F.mods = { pitch: 0, length: 1, crunch: 0 }; $('#mPitch').value = 0; $('#mLength').value = 1; $('#mCrunch').value = 0; renderFx(true); };

  $('#musPlay').onclick = () => playMusic(false); $('#musAnother').onclick = musAnother; $('#musPrev').onclick = musPrev;
  $('#musName').oninput = () => { M.nameTouched = true; updateLua(); };
  $('#musSave').onclick = () => saveOne('music', $('#musName').value, 'wav', musWav());
  $('#musMidi').onclick = () => saveOne('music', $('#musName').value, 'mid', encodeMidi(M.song));
  $('#musDownload').onclick = () => download(musWav(), (cleanName($('#musName').value) || M.style) + '.wav', 'audio/wav');
  $('#musKey').onchange = (e) => { M.key = e.target.value; buildSong(); playMusic(true); };
  $('#musBars').onchange = (e) => { M.bars = +e.target.value; buildSong(); playMusic(true); };
  $('#musTempo').oninput = (e) => ($('#oTempo').textContent = e.target.value + ' BPM');
  $('#musTempo').onchange = (e) => { M.tempo = +e.target.value; buildSong(); playMusic(true); };
  $('#musAuto').onclick = () => { M.tempo = null; M.key = 'auto'; $('#musKey').value = 'auto'; buildSong(); playMusic(true); };

  $('#optRate').onchange = (e) => { G.sr = +e.target.value; M.pcm = null; if (G.tab === 'sfx') renderFx(false); };
  $('#optBits').onchange = (e) => { G.bits = +e.target.value; };
  $('#pack').onclick = starterPack;
  $('#openFolder').onclick = () => fetch('/api/open-folder', { method: 'POST' });
  $('#copyLua').onclick = () => { navigator.clipboard?.writeText($('#lua').textContent); toast('Copied'); };
  addEventListener('resize', draw);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); return (G.tab === 'sfx' ? $('#sfxSave') : $('#musSave')).click(); }
    if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(), sfx = G.tab === 'sfx';
    if (k === ' ' || k === 'a') { e.preventDefault(); (sfx ? $('#sfxPlay') : $('#musPlay')).click(); }
    else if (k === 'b' || k === 'r') (sfx ? $('#sfxAnother') : $('#musAnother')).click();
  });
}

buildKinds(); buildStyles(); wire();
selectKind('swing', { play: false });
selectStyle('valle', { play: false });
setTab(location.hash === '#music' ? 'music' : 'sfx');
refreshLib();
