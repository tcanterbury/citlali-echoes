'use strict';
const $ = id => document.getElementById(id);
const clamp = v => Math.max(0, Math.min(1, v));

// ---- easings (title / subtitle slide) --------------------------------------
const EASES = {
  linear: v => v,
  'ease-out quad': v => 1 - Math.pow(1 - v, 2),
  'ease-out cubic': v => 1 - Math.pow(1 - v, 3),
  'ease-out quint': v => 1 - Math.pow(1 - v, 5),
  'ease-in-out': v => (v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2),
  'overshoot': v => { const c = 1.70158; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); },
};

// ---- the tuners ------------------------------------------------------------
// Every number the animation uses. Times are ms from the start of the intro.
// key, label, min, max, step, default (the approved v1 timing), optional unit.
const SCHEMA = [
  { group: 'Whole intro', color: '#d9e6c9', items: [
    { key: 'duration', label: 'Total length', min: 3000, max: 15000, step: 50, def: 7800, unit: 'ms' },
  ] },
  { group: 'Princess poses (shoulder → wind-up → swing → finish)', color: '#9db4ff', items: [
    { key: 'windupStart', label: 'Shoulder hold ends / wind-up pose', min: 200, max: 6000, step: 10, def: 2100, unit: 'ms' },
    { key: 'swingStart', label: 'Swing pose starts', min: 200, max: 7000, step: 10, def: 2900, unit: 'ms' },
    { key: 'finishStart', label: 'Finish pose starts', min: 200, max: 7000, step: 10, def: 3150, unit: 'ms' },
    { key: 'poseY', label: 'Princess Y offset (all poses)', min: -40, max: 60, step: 1, def: 18, unit: 'px' },
  ] },
  { group: 'Sword twinkle', color: '#ffe27a', items: [
    { key: 'twinkleStart', label: 'Start', min: 0, max: 6000, step: 10, def: 1480, unit: 'ms' },
    { key: 'twinkleDur', label: 'Duration (4 frames)', min: 80, max: 2000, step: 10, def: 650, unit: 'ms' },
    { key: 'twinkleX', label: 'X on the sword', min: 0, max: 384, step: 1, def: 152, unit: 'px' },
    { key: 'twinkleY', label: 'Y on the sword', min: 0, max: 224, step: 1, def: 58, unit: 'px' },
  ] },
  { group: 'Black / white flashes', color: '#ff9bd0', items: [
    { key: 'flashStart', label: 'Flashing starts', min: 0, max: 6000, step: 10, def: 2100, unit: 'ms' },
    { key: 'flashEnd', label: 'Flashing ends (stays black)', min: 0, max: 8000, step: 10, def: 3600, unit: 'ms' },
    { key: 'flashInterval', label: 'Time per flash', min: 40, max: 1000, step: 10, def: 250, unit: 'ms' },
  ] },
  { group: 'Slash trail (the white arc)', color: '#ff7a6b', items: [
    { key: 'slashStart', label: 'Slash trail starts', min: 200, max: 7000, step: 10, def: 2900, unit: 'ms' },
    { key: 'slashSweep', label: 'Trail sweep time', min: 40, max: 1500, step: 10, def: 400, unit: 'ms' },
    { key: 'slashFadeStart', label: 'Trail starts fading', min: 200, max: 8000, step: 10, def: 3400, unit: 'ms' },
    { key: 'slashFadeDur', label: 'Trail fade time', min: 20, max: 1500, step: 5, def: 275, unit: 'ms' },
  ] },
  { group: 'Title “Citlali” (slides in from the left)', color: '#7be0c3', items: [
    { key: 'titleStart', label: 'Start', min: 0, max: 8000, step: 10, def: 4000, unit: 'ms' },
    { key: 'titleDur', label: 'Slide time', min: 60, max: 3000, step: 10, def: 900, unit: 'ms' },
    { key: 'titleEase', label: 'Easing', type: 'select', def: 'ease-out cubic' },
    { key: 'titleTravel', label: 'Slide distance', min: 0, max: 400, step: 1, def: 215, unit: 'px' },
    { key: 'titleX', label: 'X', min: 0, max: 400, step: 1, def: 176, unit: 'px' },
    { key: 'titleY', label: 'Y', min: 0, max: 240, step: 1, def: 129, unit: 'px' },
  ] },
  { group: 'Subtitle “Echoes of the Future” (from the right)', color: '#c9a2ff', items: [
    { key: 'subStart', label: 'Start', min: 0, max: 9000, step: 10, def: 5050, unit: 'ms' },
    { key: 'subDur', label: 'Slide time', min: 60, max: 3000, step: 10, def: 1000, unit: 'ms' },
    { key: 'subEase', label: 'Easing', type: 'select', def: 'ease-out cubic' },
    { key: 'subTravel', label: 'Slide distance', min: 0, max: 400, step: 1, def: 215, unit: 'px' },
    { key: 'subX', label: 'X', min: 0, max: 400, step: 1, def: 169, unit: 'px' },
    { key: 'subY', label: 'Y', min: 0, max: 240, step: 1, def: 177, unit: 'px' },
  ] },
];

const DEFAULTS = {};
SCHEMA.forEach(g => g.items.forEach(i => { DEFAULTS[i.key] = i.def; }));
const STORE = 'citlali-intro-tuning-v1';
let S = Object.assign({}, DEFAULTS);
try { Object.assign(S, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignore */ } };

let elapsed = 0, playing = false, previous = null;

// ---- timeline bars: one per sprite / effect ---------------------------------
const TRACKS = () => [
  ['Shoulder pose', '#9db4ff', 0, S.windupStart],
  ['Twinkle', '#ffe27a', S.twinkleStart, S.twinkleStart + S.twinkleDur],
  ['Flashes', '#ff9bd0', S.flashStart, S.flashEnd],
  ['Wind-up pose', '#ffb36b', S.windupStart, S.swingStart],
  ['Swing pose', '#ff7a6b', S.swingStart, S.finishStart],
  ['Finish pose', '#f0f0f0', S.finishStart, S.duration],
  ['Slash trail', '#ff7a6b', S.slashStart, S.slashFadeStart + S.slashFadeDur],
  ['Title', '#7be0c3', S.titleStart, S.titleStart + S.titleDur],
  ['Subtitle', '#c9a2ff', S.subStart, S.subStart + S.subDur],
];

function buildTracks() {
  const box = $('tracks');
  box.innerHTML = '';
  TRACKS().forEach(([name, color], i) => {
    const row = document.createElement('div');
    row.className = 'track';
    row.innerHTML = `<span class="tname">${name}</span><div class="lane"><i class="bar" id="bar${i}" style="background:${color}"></i></div><span class="tval" id="val${i}"></span>`;
    box.appendChild(row);
  });
  const head = document.createElement('div');
  head.className = 'playhead'; head.id = 'playhead';
  box.appendChild(head);
}

function updateTracks() {
  const D = S.duration;
  TRACKS().forEach(([, , a, b], i) => {
    const bar = $('bar' + i);
    const A = clamp(a / D), B = clamp(b / D);
    bar.style.left = (A * 100) + '%';
    bar.style.width = Math.max(0.4, (B - A) * 100) + '%';
    $('val' + i).textContent = `${(a / 1000).toFixed(2)}–${(b / 1000).toFixed(2)}s`;
  });
}

// scrub by clicking the lanes
function seekFromEvent(e) {
  const lane = $('tracks').querySelector('.lane').getBoundingClientRect();
  const f = clamp((e.clientX - lane.left) / lane.width);
  playing = false; elapsed = Math.round(f * S.duration); render();
}
let dragging = false;
$('tracks').addEventListener('pointerdown', e => { dragging = true; $('tracks').setPointerCapture(e.pointerId); seekFromEvent(e); });
$('tracks').addEventListener('pointermove', e => { if (dragging) seekFromEvent(e); });
$('tracks').addEventListener('pointerup', () => { dragging = false; });

// ---- tuner controls ---------------------------------------------------------
function buildTuners() {
  const box = $('tuners');
  box.innerHTML = '';
  SCHEMA.forEach(g => {
    const card = document.createElement('fieldset');
    card.style.setProperty('--c', g.color);
    card.innerHTML = `<legend>${g.group}</legend>`;
    g.items.forEach(it => {
      const row = document.createElement('div');
      row.className = 'tuner';
      if (it.type === 'select') {
        row.innerHTML = `<label for="t_${it.key}">${it.label}</label><select id="t_${it.key}">${Object.keys(EASES).map(n => `<option>${n}</option>`).join('')}</select>`;
        card.appendChild(row);
        const sel = row.querySelector('select');
        sel.value = S[it.key];
        sel.addEventListener('change', () => { S[it.key] = sel.value; changed(); });
      } else {
        row.innerHTML = `<label for="t_${it.key}">${it.label}</label>
          <input id="t_${it.key}" type="range" min="${it.min}" max="${it.max}" step="${it.step}" value="${S[it.key]}">
          <input id="n_${it.key}" class="num" type="number" min="${it.min}" max="${it.max}" step="${it.step}" value="${S[it.key]}"><span class="unit">${it.unit || ''}</span>`;
        card.appendChild(row);
        const r = row.querySelector('input[type=range]'), n = row.querySelector('input[type=number]');
        const set = v => {
          if (v === '' || isNaN(Number(v))) return;
          S[it.key] = Number(v); r.value = S[it.key]; n.value = S[it.key]; changed();
        };
        r.addEventListener('input', () => set(r.value));
        n.addEventListener('input', () => set(n.value));
      }
    });
    box.appendChild(card);
  });
}

function syncTuners() {
  SCHEMA.forEach(g => g.items.forEach(it => {
    if (it.type === 'select') { $('t_' + it.key).value = S[it.key]; return; }
    $('t_' + it.key).value = S[it.key];
    $('n_' + it.key).value = S[it.key];
  }));
}

function changed() {
  save();
  $('timeline').max = S.duration;
  elapsed = Math.min(elapsed, S.duration);
  applyLayout();
  updateTracks();
  render();
}

// positions that do not depend on time
function applyLayout() {
  $('strip').parentElement.style.top = S.poseY + 'px';
  const sp = $('sparkle').style; sp.left = S.twinkleX + 'px'; sp.top = S.twinkleY + 'px';
  const tw = document.querySelector('.title-window').style; tw.left = S.titleX + 'px'; tw.top = S.titleY + 'px';
  const sw = document.querySelector('.subtitle-window').style; sw.left = S.subX + 'px'; sw.top = S.subY + 'px';
}

// ---- drawing one frame of the intro -----------------------------------------
function render() {
  const t = elapsed;
  const pose = t < S.windupStart ? 'opening' : t < S.swingStart ? 'windup' : t < S.finishStart ? 'swing' : 'finish';
  $('screen').dataset.pose = pose;
  // one black-background strip for both polarities: invert it for the white flashes
  const flashing = t >= S.flashStart && t < S.flashEnd;
  const flashOn = $('flashes').checked
    ? Math.floor((t - S.flashStart) / S.flashInterval) % 2 === 1
    : true;
  const light = t < S.flashStart || (flashing && flashOn);
  $('scene').classList.toggle('light', light);
  const frame = pose === 'windup' ? 0 : pose === 'swing' ? 1 : 2;
  $('strip').style.transform = `translateX(${-frame * 240}px)`;

  const sweep = clamp((t - S.slashStart) / S.slashSweep);
  $('slash').style.clipPath = `inset(0 ${(1 - sweep) * 100}% 0 0)`;
  $('slash').style.opacity = String(t < S.slashStart ? 0 : 1 - clamp((t - S.slashFadeStart) / S.slashFadeDur));

  const twinkleActive = t >= S.twinkleStart && t < S.twinkleStart + S.twinkleDur;
  $('sparkle').style.opacity = twinkleActive ? '1' : '0';
  if (twinkleActive) {
    const f = Math.min(3, Math.floor((t - S.twinkleStart) * 4 / S.twinkleDur));
    $('sparkle-strip').style.transform = `translateX(${-16 * f}px)`;
  }

  const te = EASES[S.titleEase] || EASES.linear, se = EASES[S.subEase] || EASES.linear;
  $('title').style.transform = `translateX(${(-1 + te(clamp((t - S.titleStart) / S.titleDur))) * S.titleTravel}px)`;
  $('subtitle').style.transform = `translateX(${(1 - se(clamp((t - S.subStart) / S.subDur))) * S.subTravel}px)`;
  $('title').style.visibility = t >= S.titleStart ? 'visible' : 'hidden';
  $('subtitle').style.visibility = t >= S.subStart ? 'visible' : 'hidden';

  const names = [];
  if (t < S.twinkleStart) names.push(pose === 'opening' ? 'Sword on shoulder' : '');
  if (twinkleActive) names.push('Sword twinkle');
  if (pose === 'opening' && t >= S.twinkleStart + S.twinkleDur) names.push('Hold the grin');
  if (pose === 'windup') names.push('Wind-up');
  if (pose === 'swing') names.push('Rising slash');
  if (pose === 'finish') names.push('Upper-right finish');
  if (flashing && pose !== 'opening') names.push('flash');
  if (t >= S.titleStart && t < S.titleStart + S.titleDur) names.push('title in');
  if (t >= S.subStart && t < S.subStart + S.subDur) names.push('subtitle in');
  if (t >= Math.max(S.titleStart + S.titleDur, S.subStart + S.subDur)) names.push('title hold');
  $('phase').textContent = names.filter(Boolean).join(' · ') || '…';
  $('time').textContent = `${(t / 1000).toFixed(2)} / ${(S.duration / 1000).toFixed(2)}s`;
  $('timeline').value = t;
  $('playhead').style.left = `calc(var(--lane-left) + (100% - var(--lane-left) - var(--val-w)) * ${t / S.duration})`;
  $('play').textContent = playing ? 'Pause' : t >= S.duration ? 'Play again' : 'Play intro';
}

function tick(now) {
  if (playing && previous !== null) {
    elapsed = Math.min(S.duration, elapsed + (now - previous) * Number($('speed').value));
    if (elapsed >= S.duration) playing = false;
    render();
  }
  previous = now;
  requestAnimationFrame(tick);
}

// ---- buttons ----------------------------------------------------------------
$('play').addEventListener('click', () => { if (elapsed >= S.duration) elapsed = 0; playing = !playing; previous = null; render(); });
$('replay').addEventListener('click', () => { elapsed = 0; playing = true; previous = null; render(); });
$('timeline').addEventListener('input', e => { playing = false; elapsed = Number(e.target.value); render(); });
$('flashes').addEventListener('change', render);
$('reset').addEventListener('click', () => { S = Object.assign({}, DEFAULTS); syncTuners(); changed(); });
$('copy').addEventListener('click', () => {
  const text = JSON.stringify(S, null, 2);
  $('json').value = text;
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  $('copy').textContent = 'Copied ✓';
  setTimeout(() => { $('copy').textContent = 'Copy settings'; }, 1500);
});
$('paste').addEventListener('click', () => {
  try {
    const o = JSON.parse($('json').value);
    Object.keys(DEFAULTS).forEach(k => { if (k in o) S[k] = o[k]; });
    syncTuners(); changed();
  } catch (e) { $('json').value = 'Not valid JSON: ' + e.message; }
});
// keyboard: space = play/pause, arrows = step 50 ms (shift: 500)
document.addEventListener('keydown', e => {
  if (e.target.matches('input[type=number], textarea, select')) return;
  if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    const d = (e.shiftKey ? 500 : 50) * (e.code === 'ArrowLeft' ? -1 : 1);
    playing = false; elapsed = Math.max(0, Math.min(S.duration, elapsed + d)); render();
  }
});

new ResizeObserver(() => { $('screen').style.transform = `scale(${$('display').clientWidth / 400})`; }).observe($('display'));
document.addEventListener('visibilitychange', () => { previous = null; });

const hashT = /[#&]t=(\d+)/.exec(location.hash); // index.html#t=3300 opens at 3.3 s
if (hashT) elapsed = Math.min(S.duration, Number(hashT[1]));
buildTuners();
buildTracks();
applyLayout();
updateTracks();
$('timeline').max = S.duration;
render();
requestAnimationFrame(tick);
Promise.all(Array.from(document.images, img => img.decode())).then(() => {
  $('phase').textContent = 'Ready — press Play intro';
}).catch(() => { $('phase').textContent = 'An artwork file could not load.'; });
