'use strict';
/* Citlali, in the browser.
 * A direct port of the Playdate game's Lua (source/main.lua, world/, entities/, systems/light.lua,
 * ui/hud.lua, ui/dialog.lua, ui/intro.lua) onto a 400x240 canvas. It reads the SAME art (assets/images)
 * and the SAME room/item/string data (data.json, parsed from the game's Lua by tools/build_site.py),
 * so what you play here is the real tutorial: Valle -> A -> B -> C.
 * Colours are the Playdate's: black = dark olive, white = pale grey.
 */
(async () => {
  const W = 400, H = 240, T = 16, FPS = 30;
  const LIGHT = [177, 174, 167], DARK = [49, 47, 40];
  const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const IMG = '../assets/images/';
  const $ = (s) => document.querySelector(s);
  const qs = new URLSearchParams(location.search);

  // ---------------------------------------------------------------- loading
  const status = $('#loading');
  const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('missing ' + src)); i.src = src; });
  function recolor(img, invert) { // black/white art -> the two Playdate colours, alpha kept
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      let white = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114 > 127;
      if (invert) white = !white;
      const col = white ? LIGHT : DARK; p[i] = col[0]; p[i + 1] = col[1]; p[i + 2] = col[2];
    }
    g.putImageData(d, 0, 0); return c;
  }
  function slice(c, cw, ch) { // an "imagetable": cells left to right, top to bottom
    const out = [];
    for (let y = 0; y < c.height; y += ch) for (let x = 0; x < c.width; x += cw) {
      const s = document.createElement('canvas'); s.width = cw; s.height = ch;
      s.getContext('2d').drawImage(c, x, y, cw, ch, 0, 0, cw, ch); out.push(s);
    }
    return out;
  }
  const DATA = await (await fetch('../data.json')).json();
  const CFG = DATA.config, ITEMS = DATA.items, STR = DATA.strings, ROOMS = DATA.rooms, TM = DATA.timing;

  const names = {
    tiles: 'tiles-table-16-16', hero: 'hero/hero-table-16-16', actions: 'hero/actions-table-16-16',
    buttons: 'ui/buttons-table-16-16', twinkle: 'intro/twinkle-table-16-16', title: 'intro/title', subtitle: 'intro/subtitle',
    trail: 'intro/slash-trail', poses: 'intro/slash-poses-table-240-240', opening: 'intro/opening',
  };
  const props = ['carving', 'k_cactus', 'k_chest', 'k_pot', 'k_sign', 'k_torch', 'pedestal', 'pine_big', 'round_big', 'round_big2', 'tree_small', 'tree_small2'];
  const sprites = ['alacran', 'bat', 'coyote', 'ghost', 'snake'];
  const items = ['flashlight', 'huaraches', 'machete', 'heart', 'heart_empty', 'machete_fx_down', 'machete_fx_left', 'machete_fx_right', 'machete_fx_up'];
  const jobs = [];
  const A = {}; // everything loaded
  const add = (key, file, fn) => jobs.push(loadImg(IMG + file + '.png').then((i) => { A[key] = fn(i); }));
  for (const [k, f] of Object.entries(names)) add(k, f, (i) => recolor(i, false));
  add('openingInv', names.opening, (i) => recolor(i, true));
  props.forEach((n) => add('p_' + n, 'props/' + n, (i) => recolor(i)));
  sprites.forEach((n) => add('s_' + n, 'sprites/' + n, (i) => recolor(i)));
  add('snakeAnim', 'enemies/snake-table-16-16', (i) => slice(recolor(i), 16, 16));
  items.forEach((n) => add('i_' + n, 'items/' + n, (i) => recolor(i)));
  await Promise.all(jobs);
  A.tileCells = slice(A.tiles, T, T); A.heroCells = slice(A.hero, T, T); A.actionCells = slice(A.actions, T, T);
  A.btnCells = slice(A.buttons, T, T); A.twinkleCells = slice(A.twinkle, T, T); A.poseCells = slice(A.poses, 240, 240);
  status.remove();

  // ---------------------------------------------------------------- canvas, bayer, text
  const cv = $('#screen'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothing = false; g.imageSmoothingEnabled = false;
  const BAYER8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const th8 = (x, y) => (BAYER8[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
  const th4 = (x, y) => (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  const FONT = (bold) => `${bold ? 'bold ' : ''}12px Verdana, "DejaVu Sans", Tahoma, sans-serif`;
  const tctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const textCache = new Map();
  function textW(s, bold) { tctx.font = FONT(bold); return Math.ceil(tctx.measureText(s).width); }
  function textImg(s, color, bold) { // anti-aliased browser text -> hard 1-bit pixels, like the Playdate font
    const key = s + '|' + color.join() + '|' + !!bold;
    let c = textCache.get(key); if (c) return c;
    const w = textW(s, bold) + 2; c = document.createElement('canvas'); c.width = w; c.height = 16;
    const x = c.getContext('2d', { willReadFrequently: true }); x.font = FONT(bold); x.textBaseline = 'top'; x.fillStyle = '#000'; x.fillText(s, 0, 1);
    const d = x.getImageData(0, 0, w, 16), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const on = p[i + 3] > 120; p[i] = color[0]; p[i + 1] = color[1]; p[i + 2] = color[2]; p[i + 3] = on ? 255 : 0; }
    x.putImageData(d, 0, 0); textCache.set(key, c); return c;
  }
  const drawText = (ctx, s, x, y, color = DARK, bold = false) => { if (s) ctx.drawImage(textImg(s, color, bold), x, y); };

  const fillRect = (ctx, x, y, w, h, col) => { ctx.fillStyle = css(col); ctx.fillRect(x, y, w, h); };
  const strokeRect = (ctx, x, y, w, h, col) => { fillRect(ctx, x, y, w, 1, col); fillRect(ctx, x, y + h - 1, w, 1, col); fillRect(ctx, x, y, 1, h, col); fillRect(ctx, x + w - 1, y, 1, h, col); };
  function drawImg(ctx, img, x, y, flip) { // top-left x, y
    x = Math.round(x); y = Math.round(y);
    if (flip) { ctx.save(); ctx.translate(x + img.width, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
    else ctx.drawImage(img, x, y);
  }

  // ---------------------------------------------------------------- input
  const held = {}, edge = {}; let crankDeg = 0, crankHeld = 0;
  const press = (b) => { if (!held[b]) edge[b] = true; held[b] = true; };
  const release = (b) => { held[b] = false; };
  const btn = (b) => !!held[b], just = (b) => !!edge[b];
  const KEYMAP = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', x: 'A', k: 'A', ' ': 'A', enter: 'A', z: 'B', j: 'B', escape: 'B' };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'q' || k === ',') { crankHeld = -1; e.preventDefault(); return; }
    if (k === 'e' || k === '.') { crankHeld = 1; e.preventDefault(); return; }
    const b = KEYMAP[k]; if (!b) return;
    e.preventDefault(); if (!e.repeat) press(b);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'q' || k === ',' || k === 'e' || k === '.') { crankHeld = 0; return; }
    const b = KEYMAP[k]; if (b) release(b);
  });
  window.addEventListener('blur', () => { for (const k in held) held[k] = false; crankHeld = 0; });
  document.querySelectorAll('[data-btn]').forEach((el) => {
    const b = el.dataset.btn;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); press(b); el.classList.add('down'); });
    const up = () => { release(b); el.classList.remove('down'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); crankDeg += Math.sign(e.deltaY) * Math.min(60, Math.abs(e.deltaY) * 0.4); crankAngle += e.deltaY * 0.4; }, { passive: false });

  // the on-screen crank: drag it round
  const dial = $('#crank'), dg = dial.getContext('2d'); let crankAngle = 0, dragLast = null;
  const dialAng = (e) => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  dial.addEventListener('pointerdown', (e) => { dragLast = dialAng(e); dial.setPointerCapture(e.pointerId); });
  dial.addEventListener('pointermove', (e) => {
    if (dragLast === null) return;
    const a = dialAng(e); let d = a - dragLast; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    dragLast = a; crankDeg += d * 180 / Math.PI; crankAngle += d * 180 / Math.PI;
  });
  dial.addEventListener('pointerup', () => { dragLast = null; });
  function drawDial() {
    const s = dial.width; dg.clearRect(0, 0, s, s); dg.save(); dg.translate(s / 2, s / 2);
    dg.fillStyle = '#26241e'; dg.beginPath(); dg.arc(0, 0, s / 2 - 3, 0, 7); dg.fill(); dg.strokeStyle = '#8a877f'; dg.lineWidth = 3; dg.stroke();
    dg.rotate(crankAngle * Math.PI / 180); dg.fillStyle = '#b1aea7'; dg.fillRect(-3, -s / 2 + 8, 6, s / 2 - 18);
    dg.fillStyle = '#f2a516'; dg.beginPath(); dg.arc(0, -s / 2 + 10, 8, 0, 7); dg.fill(); dg.restore();
  }

  // ---------------------------------------------------------------- audio
  let muted = false; const sfx = new Audio('../assets/audio/item_get.wav'); sfx.volume = 0.6;
  const playSfx = () => { if (!muted) { try { sfx.currentTime = 0; sfx.play(); } catch (e) { /* ignore */ } } };
  $('#mute').addEventListener('click', (e) => { muted = !muted; e.currentTarget.textContent = muted ? 'Sound: off' : 'Sound: on'; });

  // ---------------------------------------------------------------- game state
  const flags = new Set(), has = (k) => flags.has(k), give = (k) => flags.add(k);
  const FACE = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  const Light = { battery: CFG.BATTERY_CAPACITY, level: 1, charge: 1, on: true };
  const Cam = { x: 0, y: 0 };
  const R = { def: null, solids: [], sprites: [], creatures: [], interactables: [], pedestals: [], pits: [], vines: [], enemies: [], frame: 0, cuts: [] };
  const P = { x: 0, y: 0, facing: 'down', dx: 0, dy: 1, rollFrames: 0, cooldown: 0, animT: 0, hp: CFG.PLAYER_MAX_HP, maxHp: CFG.PLAYER_MAX_HP, invuln: 0, knockFrames: 0, kx: 0, ky: 0, hurtFrames: 0, itemGet: false, swing: 0, swingCooldown: 0, swingId: 0, dead: false, img: null, flip: false, visible: true };
  const sword = { img: null, x: 0, y: 0, visible: false };
  let heldItem = null; // { icon, x, y }

  // ---- dialog
  const Dialog = { queue: [], cur: null, shown: 0, frame: 0 };
  function wrap(text, width) {
    const lines = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + ' ' + word : word;
        if (line && textW(t) > width) { lines.push(line); line = word; } else line = t;
      }
      lines.push(line);
    }
    return lines;
  }
  function dialogShow(text, icon, onClose) {
    const x = icon ? 34 : 10, lines = wrap(text, 392 - x - 12);
    Dialog.queue.push({ lines, text: lines.join('\n'), icon, onClose, born: Dialog.frame });
    if (!Dialog.cur) dialogNext();
  }
  function dialogNext() {
    const prev = Dialog.cur; Dialog.cur = Dialog.queue.shift() || null; Dialog.shown = 0;
    if (prev && prev.onClose) prev.onClose();
  }
  const dialogActive = () => !!Dialog.cur;
  function dialogUpdate() {
    Dialog.frame++; const cur = Dialog.cur; if (!cur) return;
    const pressed = just('A') && Dialog.frame > cur.born + 1, full = cur.text.length;
    if (Dialog.shown < full) { Dialog.shown = Math.min(full, Dialog.shown + 2); if (pressed) Dialog.shown = full; }
    else if (pressed) dialogNext();
  }
  function dialogDraw() {
    const cur = Dialog.cur; if (!cur) return;
    const X = 4, Y = 164, BW = 392, BH = 72;
    fillRect(g, X, Y, BW, BH, LIGHT); strokeRect(g, X, Y, BW, BH, DARK); strokeRect(g, X + 2, Y + 2, BW - 4, BH - 4, DARK);
    let x = 10;
    if (cur.icon) { fillRect(g, X + 8, Y + 8, 20, 20, DARK); drawImg(g, cur.icon, X + 10, Y + 10); x = 34; }
    let left = Dialog.shown;
    cur.lines.forEach((line, i) => { if (left <= 0) return; drawText(g, line.slice(0, left), X + x, Y + 8 + i * 16, DARK); left -= line.length + 1; });
    if (Dialog.shown >= cur.text.length && (Dialog.frame >> 4) % 2 === 0) drawText(g, '(A)', X + BW - 34, Y + BH - 22, DARK);
  }

  // ---- room loading
  function imgOf(name) { return A['p_' + name] || A['s_' + name]; }
  function convexCorners(def) {
    const w = def.w, h = def.h;
    const solid = (tx, ty) => (tx < 0 || ty < 0 || tx >= w || ty >= h) ? true : def.tiles[ty * w + tx] >= def.solidFrom;
    const cuts = [], r = 8;
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      if (def.tiles[ty * w + tx] < def.solidFrom) continue;
      const up = !solid(tx, ty - 1), dn = !solid(tx, ty + 1), lf = !solid(tx - 1, ty), rt = !solid(tx + 1, ty), px = tx * T, py = ty * T;
      if (up && lf) cuts.push([px, py, 0, 0]); if (up && rt) cuts.push([px + T - r, py, 1, 0]);
      if (dn && lf) cuts.push([px, py + T - r, 0, 1]); if (dn && rt) cuts.push([px + T - r, py + T - r, 1, 1]);
    }
    return cuts;
  }
  const cornerImg = (() => { // a black quarter-circle cut: everything outside radius 8
    const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.fillStyle = css(DARK);
    for (let y = 0; y < 8; y++) for (let xx = 0; xx < 8; xx++) { const dx = 8 - (xx + 0.5), dy = 8 - (y + 0.5); if (dx * dx + dy * dy > 64) x.fillRect(xx, y, 1, 1); }
    return c;
  })();
  const vineCache = new Map();
  function vineImage(w, h) { // dithered tangle with leaf strokes, as in Room.vineImage
    const k = w + 'x' + h; if (vineCache.has(k)) return vineCache.get(k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (0.5 > th4(xx, yy)) { x.fillStyle = css(LIGHT); x.fillRect(xx, yy, 1, 1); }
    x.fillStyle = css(LIGHT);
    for (let y = 2; y < h - 2; y += 6) for (let xx = 0; xx < w; xx++) x.fillRect(xx, Math.round(y + xx * 3 / w), 1, 1);
    for (let xx = 3; xx < w - 2; xx += 7) for (let y = 0; y < h; y++) x.fillRect(Math.round(xx + y * 2 / h), y, 1, 1);
    x.fillStyle = css(DARK);
    for (let y = 4; y < h - 3; y += 9) for (let xx = 4; xx < w - 3; xx += 8) x.fillRect(xx, y, 2, 2);
    vineCache.set(k, c); return c;
  }
  const spr = (img, x, y, cx, cy, z, extra) => Object.assign({ img, x, y, cx, cy, z, flip: false, visible: true }, extra);

  function loadRoom(def) {
    Object.assign(R, { def, solids: [], sprites: [], creatures: [], interactables: [], pedestals: [], pits: [], vines: [], enemies: [], frame: 0, cuts: convexCorners(def) });
    // walls: every tile at or above solidFrom
    for (let ty = 0; ty < def.h; ty++) for (let tx = 0; tx < def.w; tx++) if (def.tiles[ty * def.w + tx] >= def.solidFrom) R.solids.push({ x: tx * T, y: ty * T, w: T, h: T });
    for (const p of def.pits || []) R.pits.push(p);
    const feetBox = (s, rx, ry, rw, rh) => ({ x: s.x - s.img.width * s.cx + rx, y: s.y - s.img.height * s.cy + ry, w: rw, h: rh });
    for (const p of def.props || []) {
      const img = imgOf(p.img), s = spr(img, p.x, p.y, 0.5, 1, p.y);
      const cw = p.cw || (img.width >= 28 ? 8 : 6), ch = p.ch || 6;
      R.solids.push(feetBox(s, (img.width - cw) / 2, img.height - ch, cw, ch)); R.sprites.push(s);
    }
    for (const c of def.creatures || []) {
      const s = spr(imgOf(c.img), c.x, c.y, 0.5, 1, c.fly ? 5000 : c.y);
      if (!c.fly) R.solids.push(feetBox(s, 3, 10, 10, 6));
      R.sprites.push(s); R.creatures.push({ s, baseY: c.y, fly: c.fly });
    }
    for (const sg of def.signs || []) {
      const s = spr(imgOf(sg.img), sg.x, sg.y, 0.5, 1, sg.y); R.solids.push(feetBox(s, 4, 10, 8, 6)); R.sprites.push(s);
      const text = STR[sg.text];
      R.interactables.push({ x: sg.x, y: sg.y, use: () => dialogShow(text) });
    }
    for (const pd of def.pedestals || []) {
      const base = spr(A.p_pedestal, pd.x, pd.y, 0.5, 1, pd.y); R.solids.push(feetBox(base, 1, 7, 14, 9)); R.sprites.push(base);
      const item = ITEMS[pd.item], ped = { x: pd.x, y: pd.y, item: pd.item, taken: has(pd.item), icon: null };
      if (!ped.taken) { ped.icon = spr(A['i_' + item.icon], pd.x, pd.y - 12, 0.5, 1, pd.y + 1); R.sprites.push(ped.icon); }
      R.pedestals.push(ped);
      R.interactables.push({ x: pd.x, y: pd.y, use: () => {
        if (ped.taken) return;
        ped.taken = true; give(pd.item); playSfx();
        if (pd.item === 'flashlight') Light.battery = CFG.BATTERY_CAPACITY;
        if (ped.icon) R.sprites.splice(R.sprites.indexOf(ped.icon), 1);
        const icon = A['i_' + item.icon];
        showItem(icon);
        dialogShow(STR.got_item.replace('%s', item.name) + '\n' + item.text, icon, hideItem);
      } });
    }
    (def.vines || []).forEach((v, i) => {
      const key = def.name + '_vine' + (i + 1); if (has(key)) return;
      const s = spr(vineImage(v.w, v.h), v.x, v.y, 0, 0, v.y + v.h), solid = { x: v.x, y: v.y, w: v.w, h: v.h };
      R.solids.push(solid); R.sprites.push(s); R.vines.push({ ...v, key, sprite: s, solid });
    });
    for (const e of def.enemies || []) R.enemies.push(newEnemy(e));
    Light.dark = def.dark === true;
  }

  // ---- player
  const ROLL_CELL = 12, SWING_ROW = { down: 16, up: 20, left: 24, right: 24 }, SWING_POSE = [0, 1, 2, 2, 2, 2, 3, 3];
  const HURT_ROW = { down: 64, up: 68, left: 72, right: 72 }, HURT_FRAMES = 8, ITEM_GET_CELL = 76, DIR_CELL = { down: 0, up: 4, left: 8, right: 8 };
  function animate(moving) {
    if (P.rollFrames > 0) { const el = CFG.ROLL_FRAMES - P.rollFrames, k = Math.min(3, Math.floor(el * 4 / CFG.ROLL_FRAMES)); P.img = A.heroCells[ROLL_CELL + k]; P.flip = false; return; }
    if (P.itemGet) { P.img = A.actionCells[ITEM_GET_CELL + 1]; P.flip = false; return; }
    if (P.hurtFrames > 0) { P.flip = P.facing === 'right'; P.img = A.actionCells[HURT_ROW[P.facing] + (P.hurtFrames > HURT_FRAMES >> 1 ? 0 : 1)]; return; }
    if (P.swing > 0) { const el = CFG.SWORD_FRAMES - P.swing, pose = SWING_POSE[el] ?? 3; P.flip = P.facing === 'right'; P.img = A.actionCells[SWING_ROW[P.facing] + pose]; return; }
    let phase = 0; if (moving) { P.animT++; phase = Math.floor(P.animT / 6) % 4; } else P.animT = 0;
    P.flip = P.facing === 'right'; P.img = A.heroCells[DIR_CELL[P.facing] + phase];
  }
  function placePlayer(x, y, dx, dy) {
    P.x = x; P.y = y; P.dx = dx; P.dy = dy;
    P.facing = dx !== 0 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    Object.assign(P, { rollFrames: 0, cooldown: 0, swing: 0, knockFrames: 0, hurtFrames: 0, animT: 0 }); hideItem(); animate(false);
  }
  function showItem(icon) {
    const c = document.createElement('canvas'); c.width = c.height = 20; const x = c.getContext('2d'); fillRect(x, 0, 0, 20, 20, DARK); x.drawImage(icon, 2, 2);
    heldItem = { img: c }; P.itemGet = true; P.img = A.actionCells[ITEM_GET_CELL + 1]; P.flip = false;
  }
  function hideItem() { P.itemGet = false; heldItem = null; }
  // slide against the solids, one axis at a time (like moveWithCollisions)
  function moveBox(e, bx, by, bw, bh, nx, ny) {
    const hit = (x, y) => { const r = { x: x + bx, y: y + by, w: bw, h: bh }; for (const s of R.solids) if (rects(r, s)) return true; return false; };
    if (!hit(nx, e.y)) e.x = nx; if (!hit(e.x, ny)) e.y = ny;
  }
  const movePlayer = (nx, ny) => moveBox(P, -4, -8, 8, 8, nx, ny);
  function swordRect() { const f = FACE[P.facing], cx = P.x + f[0] * 14, cy = P.y - 8 + f[1] * 14; return { x: cx - 9, y: cy - 9, w: 18, h: 18 }; }
  function swingUpdate() {
    const r = swordRect(); sword.img = A['i_machete_fx_' + P.facing]; sword.x = r.x + r.w / 2; sword.y = r.y + r.h / 2; sword.visible = true;
    const el = CFG.SWORD_FRAMES - P.swing;
    if (el >= 1 && el <= 5) {
      for (const e of R.enemies) if (e.lastHit !== P.swingId && e.x + 7 > r.x && e.x - 7 < r.x + r.w && e.y > r.y && e.y - 12 < r.y + r.h) { e.lastHit = P.swingId; hitEnemy(e, 1, P.x, P.y); }
      for (let i = R.vines.length - 1; i >= 0; i--) { const v = R.vines[i]; if (rects(r, v)) { R.sprites.splice(R.sprites.indexOf(v.sprite), 1); R.solids.splice(R.solids.indexOf(v.solid), 1); give(v.key); R.vines.splice(i, 1); } }
    }
  }
  function interactNear(px, py, fx, fy) {
    let best = null, bd = 0;
    for (const it of R.interactables) { const dx = it.x - px, dy = (it.y - 4) - py, d = Math.hypot(dx, dy); if (d < 26 && (d < 12 || dx * fx + dy * fy >= 0) && (!best || d < bd)) { best = it; bd = d; } }
    return best;
  }
  function playerUpdate() {
    let mx = 0, my = 0;
    if (P.invuln > 0) P.invuln--; if (P.hurtFrames > 0) P.hurtFrames--;
    P.visible = P.invuln === 0 || P.hurtFrames > 0 || Math.floor(P.invuln / 3) % 2 === 0;
    if (P.knockFrames > 0) { P.knockFrames--; mx = P.kx; my = P.ky; }
    else if (P.swing > 0) { P.swing--; swingUpdate(); if (P.swing === 0) { sword.visible = false; P.swingCooldown = CFG.SWORD_COOLDOWN; } }
    else if (P.rollFrames > 0) { mx = P.dx * CFG.ROLL_SPEED; my = P.dy * CFG.ROLL_SPEED; P.rollFrames--; if (P.rollFrames === 0) P.cooldown = CFG.ROLL_COOLDOWN; }
    else {
      if (P.cooldown > 0) P.cooldown--; if (P.swingCooldown > 0) P.swingCooldown--;
      const ix = (btn('right') ? 1 : 0) - (btn('left') ? 1 : 0), iy = (btn('down') ? 1 : 0) - (btn('up') ? 1 : 0);
      if (ix || iy) {
        const len = Math.hypot(ix, iy); P.dx = ix / len; P.dy = iy / len;
        if (iy === 0) P.facing = ix < 0 ? 'left' : 'right'; else if (ix === 0) P.facing = iy < 0 ? 'up' : 'down';
        mx = P.dx * CFG.PLAYER_SPEED; my = P.dy * CFG.PLAYER_SPEED;
      }
      if (just('A')) {
        const f = FACE[P.facing], it = interactNear(P.x, P.y, f[0], f[1]);
        if (it) { it.use(); mx = my = 0; }
        else if (has('machete') && P.swingCooldown === 0) { P.swing = CFG.SWORD_FRAMES; P.swingId++; mx = my = 0; }
      }
      if (has('roll') && just('B') && P.cooldown === 0) P.rollFrames = CFG.ROLL_FRAMES;
    }
    if (mx || my) movePlayer(P.x + mx, P.y + my);
    animate(P.rollFrames === 0 && P.swing === 0 && (mx !== 0 || my !== 0));
    if (P.rollFrames === 0 && R.pits.some((p) => P.x >= p.x && P.x < p.x + p.w && P.y - 2 >= p.y && P.y - 2 < p.y + p.h)) fall();
  }
  function hurt(n, fx, fy) {
    if (P.invuln > 0 || P.dead) return;
    P.hp = Math.max(0, P.hp - n); P.invuln = CFG.INVULN_FRAMES;
    let dx = P.x - fx, dy = (P.y - 6) - (fy - 6), len = Math.hypot(dx, dy); if (len < 0.01) { dx = 0; dy = 1; len = 1; }
    P.kx = dx / len * 3; P.ky = dy / len * 3; P.knockFrames = 4; P.swing = 0; P.hurtFrames = HURT_FRAMES; sword.visible = false;
    if (P.hp === 0) die();
  }
  const fall = () => transition(() => { const a = RM.arrival; placePlayer(a.x, a.y, a.dx, a.dy); camReset(); });
  function die() {
    P.dead = true;
    transition(() => { reloadArrival(); P.hp = P.maxHp; P.invuln = 0; P.dead = false; dialogShow(STR.dead); });
  }

  // ---- enemies
  function newEnemy(d) { return { img: d.img === 'snake' ? A.snakeAnim[0] : A['s_' + d.img], frames: d.img === 'snake' ? A.snakeAnim : null, animT: 0, x: d.x, y: d.y, flip: false, visible: true, hp: d.hp || 2, dead: false, dx: 0, dy: 0, t: 0, knock: 0, kx: 0, ky: 0, flash: 0, lastHit: 0 }; }
  function hitEnemy(e, dmg, fx, fy) {
    e.hp -= dmg; let dx = e.x - fx, dy = (e.y - 6) - (fy - 6), len = Math.hypot(dx, dy); if (len < 0.01) { dx = 0; dy = 1; len = 1; }
    e.kx = dx / len * 3; e.ky = dy / len * 3; e.knock = 6; e.flash = 12; if (e.hp <= 0) e.dead = true;
  }
  function enemyUpdate(e) {
    if (e.dead) return;
    let mx = 0, my = 0;
    if (e.knock > 0) { e.knock--; mx = e.kx; my = e.ky; }
    else {
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < 80) { mx = dx / dist * 0.8; my = dy / dist * 0.8; }
      else {
        if (--e.t <= 0) {
          if (Math.random() < 0.4) { e.dx = e.dy = 0; } else { const a = Math.random() * Math.PI * 2; e.dx = Math.cos(a) * 0.5; e.dy = Math.sin(a) * 0.5; }
          e.t = 30 + Math.floor(Math.random() * 41);
        }
        mx = e.dx; my = e.dy;
      }
    }
    if (mx || my) { moveBox(e, -5, -6, 10, 6, e.x + mx, e.y + my); if (mx) e.flip = mx < 0; }
    if (e.frames) { e.animT = (mx || my) ? e.animT + 1 : 0; e.img = e.frames[Math.floor(e.animT / 4) % 4]; }
    if (e.flash > 0) { e.flash--; e.visible = Math.floor(e.flash / 2) % 2 === 0; } else e.visible = true;
    if (Math.abs(P.x - e.x) < 9 && Math.abs(P.y - e.y) < 8) hurt(1, e.x, e.y);
  }

  // ---- room update, light, camera
  function roomUpdate() {
    R.frame++;
    const flip = Math.floor(R.frame / 15) % 2 === 1;
    R.creatures.forEach((c, i) => { c.s.flip = flip; if (c.fly) c.s.y = c.baseY - 6 + Math.sin((R.frame + i * 7) / 8) * 3; });
    for (const p of R.pedestals) if (p.icon) p.icon.y = p.y - 12 - 2 + Math.sin(R.frame / 9) * 2;
    for (let i = R.enemies.length - 1; i >= 0; i--) { enemyUpdate(R.enemies[i]); if (R.enemies[i].dead) R.enemies.splice(i, 1); }
  }
  function lightUpdate() {
    const change = crankDeg + crankHeld * 12; crankDeg = 0; if (crankHeld) crankAngle += crankHeld * 12;
    const dark = R.def.dark;
    if (has('flashlight')) {
      const cap = CFG.BATTERY_CAPACITY;
      Light.battery = Math.min(cap, Light.battery + Math.abs(change) / 360 * CFG.CRANK_SECONDS_PER_REV);
      if (dark && Light.on) Light.battery = Math.max(0, Light.battery - 1 / 30);
      Light.charge = Light.battery / cap; Light.level = dark ? Light.charge : 1;
    } else { Light.charge = 0; Light.level = dark ? 0 : 1; }
  }
  const camReset = () => { Cam.started = false; };
  function camFollow(px, py) {
    const rw = R.def.w * T, rh = R.def.h * T;
    Cam.x = clamp(Math.floor(px - W / 2 + 0.5), 0, Math.max(0, rw - W)); Cam.y = clamp(Math.floor(py - H / 2 + 0.5), 0, Math.max(0, rh - H));
  }

  // ---- room manager (doors, wipes)
  const INWARD = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };
  const RM = { state: 'idle', t: 0, action: null, arrival: null };
  const findDoor = (def, name) => def.doors.find((d) => d.name === name);
  function enterRoom(name, spawn, door) {
    const def = ROOMS[name]; loadRoom(def);
    let x, y, dx, dy;
    if (door) { x = door.lx; y = door.ly; [dx, dy] = INWARD[door.edge]; }
    else { const sp = def.spawns && def.spawns[spawn]; if (sp) { x = sp.x; y = sp.y; } else { x = def.doors[0].lx; y = def.doors[0].ly; door = def.doors[0]; [dx, dy] = INWARD[door.edge]; } if (dx === undefined) { dx = 0; dy = 1; } }
    placePlayer(x, y, dx, dy);
    RM.arrival = { room: name, door: door ? door.name : null, spawn, x, y, dx, dy };
    camReset(); camFollow(P.x, P.y - 8);
  }
  function reloadArrival() { const a = RM.arrival; enterRoom(a.room, a.spawn, a.door ? findDoor(ROOMS[a.room], a.door) : null); }
  const busy = () => RM.state !== 'idle';
  function transition(fn) { if (RM.state !== 'idle') return; RM.action = fn; RM.state = 'out'; RM.t = 0; }
  let wipe = 0;
  function rmUpdate() {
    if (RM.state === 'idle') {
      if (!dialogActive()) { const d = R.def.doors.find((d) => P.x >= d.x && P.x < d.x + d.w && P.y >= d.y && P.y < d.y + d.h); if (d && /^cave/.test(d.targetRoom)) { // the cave (M4) is Playdate-only for now: no blocks, chests or lazo in this port yet
        const inward = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] }[d.edge] || [0, 0];
        P.x += inward[0] * 20; P.y += inward[1] * 20;
        dialogShow('The cave is only in the Playdate version for now.');
      } else if (d) transition(() => { const target = ROOMS[d.targetRoom]; enterRoom(d.targetRoom, null, findDoor(target, d.targetDoor)); }); }
    } else if (RM.state === 'out') {
      RM.t++; wipe = RM.t / 10;
      if (RM.t >= 10) { const fn = RM.action; RM.action = null; fn(); RM.state = 'in'; RM.t = 0; }
    } else if (RM.state === 'in') { RM.t++; wipe = 1 - RM.t / 10; if (RM.t >= 10) { RM.state = 'idle'; wipe = 0; } }
  }

  // ---------------------------------------------------------------- drawing
  function drawWorld() {
    fillRect(g, 0, 0, W, H, DARK);
    const def = R.def, tx0 = Math.max(0, Math.floor(Cam.x / T)), tx1 = Math.min(def.w - 1, Math.floor((Cam.x + W - 1) / T));
    const ty0 = Math.max(0, Math.floor(Cam.y / T)), ty1 = Math.min(def.h - 1, Math.floor((Cam.y + H - 1) / T));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const id = def.tiles[ty * def.w + tx]; if (id > 0) g.drawImage(A.tileCells[id - 1], tx * T - Cam.x, ty * T - Cam.y); }
    for (const c of R.cuts) {
      const cx = c[0] - Cam.x, cy = c[1] - Cam.y; if (cx <= -8 || cy <= -8 || cx >= W || cy >= H) continue;
      g.save(); g.translate(cx + (c[2] ? 8 : 0), cy + (c[3] ? 8 : 0)); g.scale(c[2] ? -1 : 1, c[3] ? -1 : 1); g.drawImage(cornerImg, 0, 0); g.restore();
    }
    for (const p of R.pits) {
      const px = p.x - Cam.x, py = p.y - Cam.y; fillRect(g, px, py, p.w, p.h, DARK);
      g.fillStyle = css(LIGHT); for (let y = 2; y < p.h - 2; y++) for (let x = 2; x < p.w - 2; x++) if (0.55 > th4(p.x + x, p.y + y)) g.fillRect(px + x, py + y, 1, 1);
      strokeRect(g, px, py, p.w, p.h, LIGHT);
    }
    const list = R.sprites.map((s) => ({ ...s, z: s.z })).filter((s) => s.visible);
    for (const e of R.enemies) if (e.visible) list.push({ img: e.img, x: e.x, y: e.y, cx: 0.5, cy: 1, z: Math.floor(e.y), flip: e.flip });
    if (P.visible && P.img) list.push({ img: P.img, x: P.x, y: P.y, cx: 0.5, cy: 1, z: Math.floor(P.y), flip: P.flip });
    if (sword.visible) list.push({ img: sword.img, x: sword.x, y: sword.y, cx: 0.5, cy: 0.5, z: 5000, flip: false });
    list.sort((a, b) => a.z - b.z);
    for (const s of list) drawImg(g, s.img, s.x - s.img.width * s.cx - Cam.x, s.y - s.img.height * s.cy - Cam.y, s.flip);
  }

  // darkness: a black layer with dithered holes (systems/light.lua)
  const mask = new Uint8Array(W * H), dkCanvas = document.createElement('canvas'); dkCanvas.width = W; dkCanvas.height = H;
  const dkCtx = dkCanvas.getContext('2d'), dkData = dkCtx.createImageData(W, H);
  function hole(cx, cy, r) {
    for (let t = 1; t <= 4; t++) {
      const a = t / 4, rr = r * (1.2 - 0.2 * t); if (rr <= 0) continue;
      const x0 = Math.max(0, Math.floor(cx - rr)), x1 = Math.min(W - 1, Math.ceil(cx + rr)), y0 = Math.max(0, Math.floor(cy - rr)), y1 = Math.min(H - 1, Math.ceil(cy + rr));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy; if (dx * dx + dy * dy <= rr * rr && a > th8(x, y)) mask[y * W + x] = 1;
      }
    }
  }
  function drawDarkness() {
    if (!R.def.dark) return;
    mask.fill(0);
    for (const p of R.pedestals) if (!p.taken) hole(p.x - Cam.x, p.y - 12 - Cam.y, 16);
    const px = P.x - Cam.x, py = P.y - 8 - Cam.y; hole(px, py, 12);
    if (Light.level > 0) {
      const Rr = 18 + 46 * Light.level, f = FACE[P.facing], sizes = [0.5, 0.65, 0.85];
      for (let k = 0; k < 3; k++) { const d = k * 0.6 * Rr; hole(px + f[0] * d, py + f[1] * d, Rr * sizes[k]); }
    }
    const d = dkData.data;
    for (let i = 0; i < W * H; i++) { const o = i * 4; if (mask[i]) d[o + 3] = 0; else { d[o] = DARK[0]; d[o + 1] = DARK[1]; d[o + 2] = DARK[2]; d[o + 3] = 255; } }
    dkCtx.putImageData(dkData, 0, 0); g.drawImage(dkCanvas, 0, 0);
  }

  // HUD (ui/hud.lua): dims with the flashlight, never below HUD_FLOOR
  const hudCanvas = document.createElement('canvas'); hudCanvas.width = W; hudCanvas.height = 40; const hg = hudCanvas.getContext('2d', { willReadFrequently: true });
  let hudKey = '', hudFrame = 0;
  function renderHud(dens, blinkOff) {
    const fg = document.createElement('canvas'); fg.width = W; fg.height = 40; const f = fg.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < 3; i++) {
      const units = P.hp - i * 2 >= 2 ? 2 : (P.hp - i * 2 === 1 ? 1 : 0), x = 6 + i * 18;
      f.drawImage(A.i_heart_empty, x, 3);
      if (units >= 2) f.drawImage(A.i_heart, x, 3); else if (units === 1) f.drawImage(A.i_heart, 0, 0, 8, 16, x, 3, 8, 16);
    }
    if (has('flashlight')) {
      strokeRect(f, 6, 24, 32, 11, LIGHT); fillRect(f, 38, 27, 2, 5, LIGHT);
      if (!blinkOff) { const segs = Math.ceil(Light.charge * 5 - 0.001); for (let i = 0; i < segs; i++) fillRect(f, 8 + i * 6, 26, 5, 7, LIGHT); }
    }
    const box = (x, label, item) => { strokeRect(f, x, 4, 24, 24, LIGHT); if (item) f.drawImage(A['i_' + item], x + 4, 8); drawText(f, label, x + 8, 26, LIGHT, true); };
    box(W - 62, 'A', has('machete') ? 'machete' : null); box(W - 32, 'B', has('roll') ? 'huaraches' : null);
    if (dens < 1) { const d = f.getImageData(0, 0, W, 40), p = d.data; for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) if (!(dens > th8(x, y))) p[(y * W + x) * 4 + 3] = 0; f.putImageData(d, 0, 0); }
    hg.clearRect(0, 0, W, 40);
    fillRect(hg, 0, 0, 62, 22, DARK); if (has('flashlight')) fillRect(hg, 0, 22, 46, 15, DARK); fillRect(hg, W - 64, 2, 58, 38, DARK);
    hg.drawImage(fg, 0, 0);
  }
  function drawHud() {
    hudFrame++;
    const dens = Math.floor(Math.max(CFG.HUD_FLOOR, Light.level) * 16 + 0.5) / 16, blinkOff = has('flashlight') && Light.charge < 0.25 && (hudFrame >> 3) % 2 === 0;
    const segs = Math.ceil(Light.charge * 5 - 0.001), key = [P.hp, dens, segs, blinkOff, has('flashlight'), has('machete'), has('roll')].join();
    if (key !== hudKey) { hudKey = key; renderHud(dens, blinkOff); }
    g.drawImage(hudCanvas, 0, 0);
  }
  const wipeData = g.createImageData(W, H);
  function drawWipe() {
    if (wipe <= 0) return;
    if (wipe >= 1) { fillRect(g, 0, 0, W, H, DARK); return; }
    const d = wipeData.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, on = wipe > th8(x, y); d[o] = DARK[0]; d[o + 1] = DARK[1]; d[o + 2] = DARK[2]; d[o + 3] = on ? 255 : 0; }
    dkCtx.putImageData(wipeData, 0, 0); g.drawImage(dkCanvas, 0, 0);
  }

  // ---------------------------------------------------------------- intro (ui/intro.lua)
  const Intro = { active: false, t: 0, clock: 0, base: 0, leaving: 0 };
  const EASE = { 'linear': (v) => v, 'ease-out quad': (v) => 1 - (1 - v) ** 2, 'ease-out cubic': (v) => 1 - (1 - v) ** 3, 'ease-out quint': (v) => 1 - (1 - v) ** 5,
    'ease-in-out': (v) => v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2, 'overshoot': (v) => { const c = 1.70158; return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2; } };
  const c01 = (v) => Math.max(0, Math.min(1, v));
  const buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bg = buf.getContext('2d', { willReadFrequently: true });
  const trailFaded = [];
  for (let i = 1; i <= 8; i++) { // the slash trail, dithered to i/8 opacity
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(A.trail, 0, 0);
    if (i < 8) { const d = x.getImageData(0, 0, W, H), p = d.data; for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (!(i / 8 > th8(xx, yy))) p[(yy * W + xx) * 4 + 3] = 0; x.putImageData(d, 0, 0); }
    trailFaded.push(c);
  }
  const promptStart = () => Math.max(TM.titleStart + TM.titleDur, TM.subStart + TM.subDur) + 250;
  function invertInto(ctx, src) { // swap the two colours (the black/white flash)
    const x = src.getContext('2d'), d = x.getImageData(0, 0, W, H), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const white = p[i] > 120; const c = white ? DARK : LIGHT; p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255; }
    ctx.putImageData(d, 0, 0);
  }
  function introDraw(t) {
    const pose = t < TM.windupStart ? 'opening' : t < TM.swingStart ? 'windup' : t < TM.finishStart ? 'swing' : 'finish';
    const flashing = t >= TM.flashStart && t < TM.flashEnd;
    const light = t < TM.flashStart || (flashing && Math.floor((t - TM.flashStart) / TM.flashInterval) % 2 === 1);
    fillRect(bg, 0, 0, W, H, DARK);
    if (pose === 'opening') bg.drawImage(A.openingInv, 0, 0); else bg.drawImage(A.poseCells[pose === 'windup' ? 0 : pose === 'swing' ? 1 : 2], 0, TM.poseY);
    if (t >= TM.slashStart) {
      const sweep = c01((t - TM.slashStart) / TM.slashSweep), fade = 1 - c01((t - TM.slashFadeStart) / TM.slashFadeDur), step = Math.round(fade * 8);
      if (sweep > 0 && step > 0) { bg.save(); bg.beginPath(); bg.rect(0, 0, Math.ceil(sweep * W), H); bg.clip(); bg.drawImage(trailFaded[step - 1], 0, 0); bg.restore(); }
    }
    if (light) { const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').drawImage(buf, 0, 0); invertInto(g, tmp); } else g.drawImage(buf, 0, 0);
    if (t >= TM.twinkleStart && t < TM.twinkleStart + TM.twinkleDur) { // XOR twinkle
      const f = Math.min(3, Math.floor((t - TM.twinkleStart) * 4 / TM.twinkleDur)), tw = A.twinkleCells[f];
      const tp = tw.getContext('2d').getImageData(0, 0, 16, 16).data, sc = g.getImageData(TM.twinkleX, TM.twinkleY, 16, 16), sp = sc.data;
      for (let i = 0; i < 256; i++) if (tp[i * 4 + 3] > 127 && tp[i * 4] > 120) { const white = sp[i * 4] > 120, c = white ? DARK : LIGHT; sp[i * 4] = c[0]; sp[i * 4 + 1] = c[1]; sp[i * 4 + 2] = c[2]; }
      g.putImageData(sc, TM.twinkleX, TM.twinkleY);
    }
    if (t >= TM.titleStart) { const e = EASE[TM.titleEase](c01((t - TM.titleStart) / TM.titleDur)); g.save(); g.beginPath(); g.rect(TM.titleX, TM.titleY, A.title.width, A.title.height); g.clip(); g.drawImage(A.title, Math.round(TM.titleX + (-1 + e) * TM.titleTravel), TM.titleY); g.restore(); }
    if (t >= TM.subStart) { const e = EASE[TM.subEase](c01((t - TM.subStart) / TM.subDur)); g.save(); g.beginPath(); g.rect(TM.subX, TM.subY, A.subtitle.width, A.subtitle.height); g.clip(); g.drawImage(A.subtitle, Math.round(TM.subX + (1 - e) * TM.subTravel), TM.subY); g.restore(); }
  }
  function introPrompt(clock) {
    if (Math.floor(clock / 600) % 2 === 1) return;
    const w1 = textW('Press', true), w2 = textW('to start', true), total = w1 + 5 + 16 + 5 + w2, x = Math.floor(TM.subX + 105 - total / 2), y = TM.subY + 31;
    drawText(g, 'Press', x, y, LIGHT, true); drawText(g, 'to start', x + w1 + 26, y, LIGHT, true); g.drawImage(A.btnCells[5], x + w1 + 5, y - 1);
  }
  function introUpdate() {
    Intro.clock = performance.now() - Intro.base; Intro.t = Math.min(Intro.clock, TM.duration);
    if ((just('A') || just('B')) && Intro.leaving === 0) {
      if (Intro.clock < promptStart()) { Intro.clock = promptStart(); Intro.t = Math.min(Intro.clock, TM.duration); Intro.base = performance.now() - Intro.clock; }
      else Intro.leaving = 1;
    }
    introDraw(Intro.t); if (Intro.clock >= promptStart()) introPrompt(Intro.clock);
    if (Intro.leaving > 0) {
      const a = Intro.leaving / 10, d = wipeData.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; d[o] = DARK[0]; d[o + 1] = DARK[1]; d[o + 2] = DARK[2]; d[o + 3] = a > th8(x, y) ? 255 : 0; }
      dkCtx.putImageData(wipeData, 0, 0); g.drawImage(dkCanvas, 0, 0);
      if (++Intro.leaving > 10) { Intro.active = false; camReset(); RM.state = 'in'; RM.t = 0; wipe = 1; }
    }
  }

  // ---------------------------------------------------------------- main loop
  function tick() {
    if (Intro.active) { introUpdate(); return; }
    if (!busy() && !dialogActive()) { playerUpdate(); roomUpdate(); lightUpdate(); }
    dialogUpdate(); rmUpdate(); camFollow(P.x, P.y - 8);
    drawWorld(); drawDarkness();
    if (heldItem) drawImg(g, heldItem.img, P.x - 10 - Cam.x, P.y - 26 - 10 - Cam.y);
    drawHud(); dialogDraw(); drawWipe();
  }
  let acc = 0, last = performance.now(), running = true;
  function loop(now) {
    if (running) { acc += Math.min(250, now - last); const step = 1000 / FPS; while (acc >= step) { tick(); for (const k in edge) delete edge[k]; acc -= step; } }
    last = now; drawDial(); requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- start (?room=room_c&give=flashlight,machete,roll&intro=0 for shortcuts)
  placePlayer(0, 0, 0, 1);
  enterRoom(DATA.start.room, DATA.start.spawn);
  const give0 = (qs.get('give') || '').split(',').filter(Boolean); give0.forEach(give);
  if (qs.get('room') && ROOMS[qs.get('room')]) { flags.forEach(() => {}); enterRoom(qs.get('room'), 'start'); }
  if (qs.get('intro') === '0' || qs.get('room')) { wipe = 0; } else { Intro.active = true; Intro.base = performance.now(); }
  $('#help').hidden = false;
  window.__citlali = { edge, P, R, Light, flags, RM, Dialog, press, release, tick, setRunning: (v) => { running = v; }, has, Intro, give, enter: (n) => enterRoom(n, 'start') };
  requestAnimationFrame(loop);
})().catch((e) => { const l = document.querySelector('#loading'); if (l) { l.textContent = 'Could not start: ' + e.message; l.style.color = '#d6336c'; } console.error(e); });
