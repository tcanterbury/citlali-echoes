import { W, H, DEFAULTS, METHODS, convert, analyse, lum, diffCount } from './engine.js';

const $ = (s) => document.querySelector(s);
const WEAK = new Set(['01_elgallo', '31_lasjaras', '38_elapache', '48_lachalupa', 'bonus_elote']);  // pale subject on pale ground
const SPEC = [
  { k: 'method', label: 'Dither', type: 'select' },
  { k: 'contrast', label: 'Contrast', min: 0.5, max: 2.5, step: 0.01 },
  { k: 'curve', label: 'S-curve', min: 0, max: 1, step: 0.01 },
  { k: 'brightness', label: 'Brightness', min: -0.5, max: 0.5, step: 0.01 },
  { k: 'gamma', label: 'Mid-tones', min: 0.4, max: 2.5, step: 0.01 },
  { k: 'sharpen', label: 'Sharpen', min: 0, max: 2, step: 0.05 },
  { k: 'separation', label: 'Colour vs light', min: 0, max: 1, step: 0.01 },
  { k: 'lo', label: 'Black point', type: 'auto', min: 0, max: 0.8, step: 0.01 },
  { k: 'bg', label: 'Background', type: 'bg' },
  { k: 'capThr', label: 'Caption text', min: 0.05, max: 0.6, step: 0.01 },
];

let cards = [], tuning, sel = 0, scope = 'card', tool = 'none', eyedrop = false, showOrig = false, zoom = +localStorage.getItem('loteriaZoom') || 4, pd = false;
const results = [];       // final bits per card (with touch-ups)
const undo = {};          // key -> [snapshots of that card's edits]
let gameBits = null, saveTimer = null;

// ---------- helpers ----------
const cur = () => cards[sel];
const defaultsNow = () => ({ ...DEFAULTS, ...tuning.defaults });
const resolved = (key) => ({ ...defaultsNow(), ...(tuning.overrides[key] || {}) });
const editsOf = (key) => tuning.edits[key] || {};
const hasEdits = (key) => Object.keys(editsOf(key)).length > 0;
const isTuned = (key) => Object.keys(tuning.overrides[key] || {}).length > 0 || hasEdits(key) || Object.keys(tuning.inks[key] || {}).length > 0;
const isPinned = (key) => !!tuning.pinned[key];
function status(msg, cls = '') { const s = $('#status'); s.textContent = msg; s.className = 'status ' + cls; }

// Ink: strokes drawn on the ORIGINAL are painted into the source pixels, then dithered like everything else.
const inksOf = (key) => tuning.inks[key] || {};
const hasInk = (key) => Object.keys(inksOf(key)).length > 0;
function applyInks(c) {
  c.px = c.px0.slice();
  const bgc = c.stats0.bgRGB, e = inksOf(c.key);
  for (const k in e) {
    const [x, y] = k.split(',').map(Number), i = (y * W + x) * 4, col = e[k] ? bgc : [0, 0, 0];
    c.px[i] = col[0]; c.px[i + 1] = col[1]; c.px[i + 2] = col[2]; c.px[i + 3] = 255;
  }
}
// With ink on the card, keep the automatic black point and background fixed to the PRISTINE art,
// so drawing a big black area doesn't shift the contrast of everything else.
function paramsFor(key, c) {
  const p = resolved(key);
  if (hasInk(key)) { if (p.lo == null) p.lo = c.stats0.lo; if (p.bg == null) p.bg = c.stats0.bgRGB; }
  return p;
}
function render(key, c) {
  const bits = convert(c.px, paramsFor(key, c));
  const e = editsOf(key);
  for (const k in e) { const [x, y] = k.split(',').map(Number); bits[y * W + x] = e[k] ? 1 : 0; }
  return bits;
}
const baseBits = (i) => convert(cards[i].px, paramsFor(cards[i].key, cards[i]));

function paintBits(canvas, bits, dark = pd) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), im = g.createImageData(W, H);
  const white = dark ? [177, 174, 167] : [255, 255, 255], black = dark ? [49, 47, 40] : [0, 0, 0];
  for (let j = 0; j < W * H; j++) { const c = bits[j] ? white : black; im.data.set(c, j * 4); im.data[j * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
}
function paintRGBA(canvas, px) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), im = g.createImageData(W, H);
  for (let j = 0; j < W * H; j++) { const a = px[j * 4 + 3] / 255; for (let c = 0; c < 3; c++) im.data[j * 4 + c] = px[j * 4 + c] * a + 255 * (1 - a); im.data[j * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
}
const setZoom = (c) => {
  c.style.width = W * zoom + 'px'; c.style.height = H * zoom + 'px';
  const g = c.parentElement.querySelector('.pgrid'); if (g) g.style.setProperty('--z', zoom + 'px');
};
function applyZoom(z, redraw = true) {
  zoom = Math.max(2, Math.min(16, Math.round(z)));
  $('#zoom').value = zoom; $('#zoomTxt').innerHTML = zoom + '&times;';
  try { localStorage.setItem('loteriaZoom', zoom); } catch {}
  if (redraw) drawMain();
}

// ---------- sidebar ----------
function buildThumbs() {
  const box = $('#thumbs'); box.innerHTML = '';
  cards.forEach((c, i) => {
    const d = document.createElement('div'); d.className = 'thumb'; d.dataset.i = i; d.title = c.name;
    d.innerHTML = '<canvas></canvas><span class="n">' + (c.n ? c.n : 'back') + '</span><span class="flags"></span>';
    d.addEventListener('click', () => select(i));
    c.el = d; box.appendChild(d);
  });
}
function updateThumb(i) {
  const c = cards[i]; paintBits(c.el.querySelector('canvas'), results[i], false);
  const f = c.el.querySelector('.flags');
  c.el.classList.toggle('pinned', isPinned(c.key));
  f.innerHTML = (isTuned(c.key) ? '<span class="dot ov"></span>' : '') + (tuning.done[c.key] ? '<span class="dot dn"></span>' : '') + (tuning.written.includes(c.key) ? '<span class="dot sv"></span>' : '');
}
function applyFilters() {
  const todo = $('#fTodo').checked, weak = $('#fWeak').checked, pins = $('#fPin').checked;
  cards.forEach((c, i) => { c.el.style.display = (i === sel || ((!todo || !tuning.done[c.key]) && (!weak || WEAK.has(c.key)) && (!pins || isPinned(c.key)))) ? '' : 'none'; });
}
function progress() {
  const n = cards.filter((c) => tuning.done[c.key]).length, t = cards.filter((c) => isTuned(c.key)).length, pn = cards.filter((c) => isPinned(c.key)).length;
  $('#prog').textContent = `${n} of ${cards.length} done  |  ${t} tuned` + (pn ? `  |  ${pn} pinned` : '');
  const pb = $('#pin'); if (pb) { pb.classList.toggle('on', isPinned(cur().key)); pb.querySelector('span').textContent = isPinned(cur().key) ? '📌 Pinned' : '📌 Pin for later'; }
}
function select(i) {
  sel = Math.max(0, Math.min(cards.length - 1, i));
  cards.forEach((c, k) => c.el.classList.toggle('sel', k === sel));
  cur().el.scrollIntoView({ block: 'nearest' });
  refresh(true); applyFilters();
}
function step(dir) {
  let i = sel + dir;
  while (i >= 0 && i < cards.length && cards[i].el.style.display === 'none') i += dir;
  if (i >= 0 && i < cards.length) select(i);
}

// ---------- controls ----------
function buildControls() {
  const box = $('#ctl'); box.innerHTML = '';
  for (const s of SPEC) {
    const row = document.createElement('div'); row.className = 'crow'; row.dataset.k = s.k;
    let inner = `<label>${s.label}</label>`;
    if (s.type === 'select') inner += `<select>${METHODS.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select>`;
    else if (s.type === 'bg') inner += '<span><span class="sw"></span> <small>use the pencil button &ldquo;Pick background&rdquo;</small></span><span class="val"></span>';
    else inner += `<input type="range" min="${s.min}" max="${s.max}" step="${s.step}"><span class="val"></span>`;
    inner += '<button class="rst" title="Back to the starting point">&#8634;</button>';
    row.innerHTML = inner; box.appendChild(row);
    const rng = row.querySelector('input'), sl = row.querySelector('select');
    if (rng) rng.addEventListener('input', () => setParam(s.k, +rng.value));
    if (sl) sl.addEventListener('change', () => setParam(s.k, sl.value));
    row.querySelector('.rst').addEventListener('click', () => resetParam(s.k));
  }
}
function target() { return scope === 'card' ? (tuning.overrides[cur().key] ||= {}) : tuning.defaults; }
function setParam(k, v) { target()[k] = v; changed(); }
function resetParam(k) {
  delete target()[k];
  if (scope === 'card' && !Object.keys(tuning.overrides[cur().key]).length) delete tuning.overrides[cur().key];
  changed();
}
function refreshControls() {
  const p = scope === 'card' ? resolved(cur().key) : defaultsNow(), src = scope === 'card' ? (tuning.overrides[cur().key] || {}) : tuning.defaults;
  const st = cur().stats0;
  for (const s of SPEC) {
    const row = document.querySelector(`.crow[data-k="${s.k}"]`);
    row.classList.toggle('ov', scope === 'card' && s.k in src); row.classList.toggle('chg', scope === 'defaults' && s.k in src);
    const rng = row.querySelector('input'), val = row.querySelector('.val'), sl = row.querySelector('select');
    if (sl) sl.value = p.method;
    else if (s.type === 'bg') {
      const c = p.bg || st.bgRGB; row.querySelector('.sw').style.background = `rgb(${c})`;
      val.textContent = p.bg ? 'set' : 'auto';
    } else if (s.type === 'auto') {
      const v = p.lo == null ? st.lo : p.lo; rng.value = v; val.textContent = (p.lo == null ? 'auto ' : '') + v.toFixed(2);
    } else { rng.value = p[s.k]; val.textContent = (+p[s.k]).toFixed(2); }
  }
  $('#resetCard').disabled = scope !== 'card';
}

// ---------- drawing ----------
function drawMain() {
  const c = cur(), key = c.key;
  $('#cardName').textContent = (c.n ? `${c.n}. ` : '') + c.name;
  const orig = $('#cOrig'), res = $('#cRes');
  paintRGBA(orig, c.px); setZoom(orig);
  if (showOrig) paintRGBA(res, c.px); else paintBits(res, results[sel]);
  setZoom(res); setZoom($('#cGame'));
  const st = c.stats0, p = resolved(key);
  $('#bgInfo').textContent = p.bg ? '(background picked)' : '';
  const n = Object.keys(editsOf(key)).length;
  const ni = Object.keys(inksOf(key)).length;
  $('#inkInfo').textContent = ni ? `${ni} inked pixel${ni > 1 ? 's' : ''}` : '';
  $('#editInfo').textContent = n ? `${n} touched-up pixel${n > 1 ? 's' : ''}` : '';
  paintBits($('#p1'), results[sel], true); paintBits($('#p2'), results[sel], true);
  $('#p2').style.width = W * 2 + 'px'; $('#p2').style.height = H * 2 + 'px';
  paintGameDiff();
}
function paintGameDiff() {
  if (!gameBits) return;
  const g = gameBits[cur().key];
  if (!g) { $('#gameInfo').textContent = '(no file yet)'; paintBits($('#cGame'), new Uint8Array(W * H).fill(1)); return; }
  paintBits($('#cGame'), g);
  const d = diffCount(g, results[sel]);
  $('#gameInfo').textContent = d ? `${d} pixels differ from Result` : 'matches Result';
}
function refresh(full) {
  if (full) { results[sel] = render(cur().key, cur()); }
  drawMain(); refreshControls(); updateThumb(sel); progress();
  const lbl = document.querySelector('#undo'); lbl.disabled = !(undo[cur().key] || []).length;
}
function changed() {
  if (scope === 'defaults') cards.forEach((c, i) => { results[i] = render(c.key, c); });
  else results[sel] = render(cur().key, cur());
  if (scope === 'defaults') cards.forEach((c, i) => updateThumb(i));
  refresh(false); queueSave();
}

// ---------- pencil + eyedropper ----------
function pxAt(e, canvas) { // inside the border, so the pixel under the cursor is exact at any zoom
  const r = canvas.getBoundingClientRect(), bx = canvas.clientLeft, by = canvas.clientTop;
  return [Math.floor((e.clientX - r.left - bx) / (canvas.clientWidth / W)), Math.floor((e.clientY - r.top - by) / (canvas.clientHeight / H))];
}
function pushUndo() { const k = cur().key; (undo[k] ||= []).push(JSON.stringify({ e: editsOf(k), i: inksOf(k) })); if (undo[k].length > 100) undo[k].shift(); }
function setLayer(store, k, obj) { if (Object.keys(obj).length) store[k] = obj; else delete store[k]; }
function paintAt(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H || tool === 'none') return;
  const k = cur().key, e = (tuning.edits[k] ||= {}), kk = x + ',' + y;
  if (tool === 'x') delete e[kk];
  else { const b = baseBits(sel)[y * W + x]; if (b === +tool) delete e[kk]; else e[kk] = +tool; }
  if (!Object.keys(e).length) delete tuning.edits[k];
  results[sel] = render(k, cur()); refresh(false); queueSave();
}
function undoEdit() {
  const k = cur().key, s = (undo[k] || []).pop(); if (s == null) return;
  const snap = JSON.parse(s); setLayer(tuning.edits, k, snap.e); setLayer(tuning.inks, k, snap.i);
  applyInks(cur()); results[sel] = render(k, cur()); refresh(false); queueSave();
}

function inkAt(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H || tool === 'none') return;
  const k = cur().key, e = (tuning.inks[k] ||= {}), kk = x + ',' + y;
  if (tool === 'x') delete e[kk]; else e[kk] = +tool;
  if (!Object.keys(e).length) delete tuning.inks[k];
  applyInks(cur()); results[sel] = render(k, cur()); refresh(false); queueSave();
}
function line(a, b, fn) { // every pixel between two pointer positions, so quick strokes have no gaps
  let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 400; n++) {
    fn(x0, y0); if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function showMarks(x, y) { // the same pixel lit on both panels: trace on one, watch the other
  const ok = x >= 0 && y >= 0 && x < W && y < H;
  document.querySelectorAll('.mark').forEach((m) => {
    m.style.display = ok ? 'block' : 'none';
    if (ok) { m.style.width = m.style.height = zoom + 'px'; m.style.left = 3 + x * zoom + 'px'; m.style.top = 3 + y * zoom + 'px'; }
  });
  $('#hoverInfo').textContent = ok ? `x ${x}, y ${y}` : '';
}

// ---------- saving ----------
function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const { defaults, overrides, edits, inks, done, pinned } = tuning;
    try { await fetch('/api/tuning', { method: 'PUT', body: JSON.stringify({ defaults, overrides, edits, inks, done, pinned }) }); } catch (e) { status('Could not save settings: ' + e.message, 'err'); }
  }, 400);
}
async function loadGameCard(key) {
  return new Promise((res) => {
    const im = new Image(); im.onload = () => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, W, H).data, bits = new Uint8Array(W * H);
      for (let j = 0; j < W * H; j++) bits[j] = d[j * 4] > 127 ? 1 : 0;
      res(bits);
    };
    im.onerror = () => res(null); im.src = `/game/${key}.png?t=${Date.now()}`;
  });
}
async function saveCard(i, quiet) {
  const c = cards[i], r = await fetch('/api/save-card?key=' + c.key, { method: 'POST', body: results[i] }), j = await r.json();
  if (!r.ok) throw new Error(j.error || r.status);
  tuning.written = j.written; gameBits[c.key] = results[i].slice(); updateThumb(i);
  if (!quiet) status('Saved ' + j.file, 'ok');
}
async function saveAll() {
  if (!confirm(`Write all ${cards.length} cards into source/images/loteria and rebuild docs/loteria_preview.png?\n(They are tracked in git, so you can undo it.)`)) return;
  try {
    for (let i = 0; i < cards.length; i++) { status(`Saving ${i + 1} of ${cards.length}...`); await saveCard(i, true); }
    const Z = 2, cols = 10, deck = cards.filter((c) => c.n >= 1), rows = Math.ceil(deck.length / cols);
    const sheet = document.createElement('canvas'); sheet.width = cols * (W * Z + 6) + 6; sheet.height = rows * (H * Z + 6) + 6;
    const g = sheet.getContext('2d'); g.fillStyle = 'rgb(110,110,110)'; g.fillRect(0, 0, sheet.width, sheet.height); g.imageSmoothingEnabled = false;
    const tmp = document.createElement('canvas');
    deck.forEach((c, k) => { paintBits(tmp, results[cards.indexOf(c)], false); g.drawImage(tmp, 6 + (k % cols) * (W * Z + 6), 6 + Math.floor(k / cols) * (H * Z + 6), W * Z, H * Z); });
    const blob = await new Promise((r) => sheet.toBlob(r, 'image/png'));
    const r = await fetch('/api/save-sheet', { method: 'POST', body: blob }), j = await r.json();
    if (!r.ok) throw new Error(j.error);
    status(`Saved all ${cards.length} cards and ${j.file}`, 'ok'); paintGameDiff();
  } catch (e) { status('Save failed: ' + e.message, 'err'); }
}

// ---------- start ----------
async function loadArt(c) {
  return new Promise((res, rej) => {
    const im = new Image(); im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
      c.px0 = g.getImageData(0, 0, W, H).data; c.stats0 = analyse(c.px0); c.px = c.px0; res();
    };
    im.onerror = () => rej(new Error('missing art ' + c.art)); im.src = `/art/${c.art}.png`;
  });
}
async function init() {
  const info = await (await fetch('/api/info')).json();
  cards = info.cards;
  if (!cards.length) { status('No cards found in source/data/loteria.lua', 'err'); return; }
  tuning = { defaults: {}, overrides: {}, edits: {}, inks: {}, done: {}, pinned: {}, written: [], ...info.tuning };
  for (const k of ['defaults', 'overrides', 'edits', 'inks', 'done', 'pinned']) tuning[k] ||= {};
  tuning.written ||= [];
  await Promise.all(cards.map(loadArt));
  cards.forEach((c) => { if (hasInk(c.key)) applyInks(c); });
  gameBits = {}; await Promise.all(cards.map(async (c) => { gameBits[c.key] = await loadGameCard(c.key); }));
  cards.forEach((c, i) => { results[i] = render(c.key, c); });
  buildThumbs(); buildControls(); cards.forEach((c, i) => updateThumb(i));
  select(Math.max(0, cards.findIndex((c) => !tuning.done[c.key])));
  status(`Ready. ${cards.length} cards. Settings autosave; "Save card" writes the PNG the game uses.`);
}

// ---------- wiring ----------
document.querySelectorAll('input[name=scope]').forEach((r) => r.addEventListener('change', () => { scope = document.querySelector('input[name=scope]:checked').value; refreshControls(); }));
$('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
$('#fTodo').onchange = $('#fWeak').onchange = $('#fPin').onchange = applyFilters;
function togglePin() {
  const k = cur().key; if (tuning.pinned[k]) delete tuning.pinned[k]; else tuning.pinned[k] = true;
  updateThumb(sel); progress(); applyFilters(); queueSave();
  status(tuning.pinned[k] ? `Pinned ${cur().name}. Use "Next pinned" or the pinned filter to come back.` : `Unpinned ${cur().name}.`);
}
$('#pin').onclick = togglePin;
$('#nextPin').onclick = () => {
  for (let d = 1; d <= cards.length; d++) { const i = (sel + d) % cards.length; if (isPinned(cards[i].key)) { select(i); return; } }
  status('No pinned cards yet. Press P on a card to pin it.');
};
$('#resetCard').onclick = () => { delete tuning.overrides[cur().key]; changed(); };
$('#undo').onclick = undoEdit;
$('#clearInk').onclick = () => { if (!hasInk(cur().key)) return; pushUndo(); delete tuning.inks[cur().key]; applyInks(cur()); results[sel] = render(cur().key, cur()); refresh(false); queueSave(); };
$('#clearEdits').onclick = () => { pushUndo(); delete tuning.edits[cur().key]; results[sel] = render(cur().key, cur()); refresh(false); queueSave(); };
document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => {
  tool = b.dataset.tool; document.querySelectorAll('.tool').forEach((x) => x.classList.toggle('on', x === b));
  $('#cRes').classList.toggle('pencil', tool !== 'none'); $('#cOrig').classList.toggle('pencil', tool !== 'none' && !eyedrop);
}));
$('#eyedrop').onclick = () => { eyedrop = !eyedrop; $('#cOrig').classList.toggle('pencil', tool !== 'none' && !eyedrop); $('#eyedrop').classList.toggle('on', eyedrop); $('#cOrig').classList.toggle('armed', eyedrop); };
$('#cOrig').addEventListener('click', (e) => {
  if (!eyedrop) return;
  const [x, y] = pxAt(e, $('#cOrig')), i = (y * W + x) * 4, px = cur().px;
  if (x < 0 || y < 0 || x >= W || y >= H || px[i + 3] < 128) return;
  setParam('bg', [px[i], px[i + 1], px[i + 2]]); eyedrop = false; $('#eyedrop').classList.remove('on'); $('#cOrig').classList.remove('armed');
});
let drawing = null, lastPt = null;
const bigTool = () => tool !== 'none';
for (const [id, apply] of [['#cOrig', (x, y) => inkAt(x, y)], ['#cRes', (x, y) => paintAt(x, y)]]) {
  const cvs = $(id);
  cvs.addEventListener('pointerdown', (e) => {
    if (!bigTool() || (id === '#cOrig' && eyedrop)) return;
    drawing = id; pushUndo(); cvs.setPointerCapture(e.pointerId); lastPt = pxAt(e, cvs); apply(...lastPt);
  });
  cvs.addEventListener('pointermove', (e) => {
    const p = pxAt(e, cvs); showMarks(...p);
    if (drawing === id && lastPt && (p[0] !== lastPt[0] || p[1] !== lastPt[1])) { line(lastPt, p, (x, y) => { if (x !== lastPt[0] || y !== lastPt[1]) apply(x, y); }); lastPt = p; }
  });
  cvs.addEventListener('pointerup', () => { drawing = null; lastPt = null; });
  cvs.addEventListener('pointerleave', () => { if (!drawing) showMarks(-1, -1); });
}
$('#pd').onchange = () => { pd = $('#pd').checked; drawMain(); };
$('#zoom').oninput = () => applyZoom(+$('#zoom').value);
const setFocus = (on) => { document.body.classList.toggle('focus', on); $('#focus').classList.toggle('on', on); if (on && zoom < 8) applyZoom(10); };
$('#focus').onclick = () => setFocus(!document.body.classList.contains('focus'));
$('#grid').onchange = () => document.body.classList.toggle('grid', $('#grid').checked);
// Ctrl + wheel over the panels zooms, keeping the pixel under the cursor where it was
document.querySelector('.panels').addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  const c = e.target.closest('canvas'), before = zoom;
  const main = document.querySelector('main'), r = c ? c.getBoundingClientRect() : null;
  const fx = r ? (e.clientX - r.left) / r.width : 0, fy = r ? (e.clientY - r.top) / r.height : 0;
  applyZoom(zoom + (e.deltaY < 0 ? 1 : -1));
  if (c && zoom !== before) {
    const r2 = c.getBoundingClientRect();
    main.scrollLeft += (r2.left + fx * r2.width) - e.clientX; main.scrollTop += (r2.top + fy * r2.height) - e.clientY;
  }
}, { passive: false });

$('#save').onclick = () => saveCard(sel).then(() => paintGameDiff()).catch((e) => status('Save failed: ' + e.message, 'err'));
$('#done').onclick = async () => {
  try { await saveCard(sel, true); tuning.done[cur().key] = true; updateThumb(sel); queueSave(); progress(); status(`Saved and marked done: ${cur().name}`, 'ok'); step(1); }
  catch (e) { status('Save failed: ' + e.message, 'err'); }
};
$('#saveAll').onclick = saveAll;
window.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'radio';
  if (e.ctrlKey && e.key === 's') { e.preventDefault(); $('#save').click(); }
  else if (e.ctrlKey && e.key === 'z') { e.preventDefault(); undoEdit(); }
  else if (!typing && e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  else if (!typing && e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  else if (!typing && e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') $('#done').click();
  else if (!typing && !e.ctrlKey && (e.key === '+' || e.key === '=')) applyZoom(zoom + 1);
  else if (!typing && !e.ctrlKey && (e.key === '-' || e.key === '_')) applyZoom(zoom - 1);
  else if (!typing && !e.ctrlKey && (e.key === 'f' || e.key === 'F')) $('#focus').click();
  else if (!typing && !e.ctrlKey && (e.key === 'p' || e.key === 'P')) togglePin();
  else if (!typing && (e.key === 'c' || e.key === 'C') && !showOrig && !e.ctrlKey) { showOrig = true; drawMain(); }
});
window.addEventListener('keyup', (e) => { if ((e.key === 'c' || e.key === 'C') && showOrig) { showOrig = false; drawMain(); } });
applyZoom(zoom, false);
init().catch((e) => status('Could not start: ' + e.message, 'err'));
