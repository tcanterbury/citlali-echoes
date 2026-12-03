// Citlali Loteria Lab: tiny zero-dependency local server.
//   node tools/loteria_lab/server.mjs [--open]
// Serves ./public, the colour source cards, and the current game cards; saves tuned 1-bit cards into
// <game>/source/images/loteria and the settings into <game>/tools/loteria_tuning.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, 'public');
const GAME_ROOT = path.resolve(HERE, '..', '..');
const CARD_W = 64, CARD_H = 86;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };

// ---- 1-bit PNG (grayscale, bit depth 1), the same format PIL writes for mode "1" ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};
// bits: w*h bytes, 1 = white, 0 = black
export function encodePng1(bits, w, h) {
  const stride = Math.ceil(w / 8), raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits[y * w + x]) raw[y * (stride + 1) + 1 + (x >> 3)] |= 0x80 >> (x & 7);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 1; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- the deck, read from source/data/loteria.lua (the same table the game uses) ----
export function readDeck(root) {
  const lua = fs.readFileSync(path.join(root, 'source', 'data', 'loteria.lua'), 'utf8');
  const cards = [];
  for (const m of lua.matchAll(/\{\s*n\s*=\s*(\d+),\s*id\s*=\s*'([^']+)',\s*name\s*=\s*'([^']+)',\s*file\s*=\s*'([^']+)'\s*\}/g))
    cards.push({ key: m[4], n: +m[1], id: m[2], name: m[3], art: m[2] });
  const b = lua.match(/bonus\s*=\s*\{\s*id\s*=\s*'([^']+)',\s*name\s*=\s*'([^']+)',\s*file\s*=\s*'([^']+)'/);
  if (b) cards.push({ key: b[3], n: 55, id: b[1], name: b[2] + ' (bonus)', art: b[1] });
  const back = lua.match(/back\s*=\s*'([^']+)'/);
  if (back) cards.push({ key: back[1], n: 0, id: 'reverso', name: 'Card back', art: 'reverso' });
  return cards;
}

export function startServer({ root = GAME_ROOT, port = 4710, tryNext = false } = {}) {
  const ART = path.join(root, 'art', 'third_party', 'mexican-loteria-sprites');
  const GAME = path.join(root, 'source', 'images', 'loteria');
  const TUNING = path.join(root, 'tools', 'loteria_tuning.json');
  const SHEET = path.join(root, 'docs', 'loteria_preview.png');
  const send = (res, status, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const readTuning = () => { try { const t = JSON.parse(fs.readFileSync(TUNING, 'utf8')); return t && typeof t === 'object' ? t : {}; } catch { return {}; } };
  const writeTuning = (t) => { fs.mkdirSync(path.dirname(TUNING), { recursive: true }); fs.writeFileSync(TUNING, JSON.stringify(t, null, 1) + '\n'); };
  const body = (req, res, max, cb) => {
    const chunks = []; let size = 0, dead = false;
    req.on('data', (c) => { size += c.length; if (size > max) { dead = true; send(res, 413, { error: 'too big' }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!dead) cb(Buffer.concat(chunks)); });
  };

  const server = http.createServer((req, res) => {
    // Only the local machine may talk to us, and only from our own page.
    const okHost = (h) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h || '');
    if (!okHost(req.headers.host)) return send(res, 403, { error: 'bad host' });
    if (req.headers.origin && !okHost(req.headers.origin.replace(/^https?:\/\//, ''))) return send(res, 403, { error: 'bad origin' });

    const url = new URL(req.url, 'http://localhost');
    const segs = url.pathname.split('/').filter(Boolean);
    let deck; try { deck = readDeck(root); } catch (e) { deck = []; }
    const byKey = new Map(deck.map((c) => [c.key, c]));

    if (req.method === 'GET' && url.pathname === '/api/info') {
      return send(res, 200, { root, w: CARD_W, h: CARD_H, hasGame: fs.existsSync(GAME), cards: deck, tuning: readTuning() });
    }
    if (req.method === 'PUT' && url.pathname === '/api/tuning') {
      return body(req, res, 4 * 1024 * 1024, (buf) => {
        let t; try { t = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, { error: 'bad json' }); }
        if (!t || typeof t !== 'object' || Array.isArray(t)) return send(res, 400, { error: 'bad settings' });
        const old = readTuning();
        t.version = 1; t.written = old.written || [];            // only save-card changes the written list
        writeTuning(t);
        send(res, 200, { ok: true, written: t.written });
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/save-card') {
      const key = url.searchParams.get('key');
      if (!byKey.has(key)) return send(res, 400, { error: 'unknown card' });
      if (!fs.existsSync(path.dirname(GAME))) return send(res, 409, { error: 'game images folder not found: ' + path.dirname(GAME) });
      return body(req, res, CARD_W * CARD_H + 16, (buf) => {
        if (buf.length !== CARD_W * CARD_H) return send(res, 400, { error: `expected ${CARD_W * CARD_H} bytes, got ${buf.length}` });
        fs.mkdirSync(GAME, { recursive: true });
        fs.writeFileSync(path.join(GAME, key + '.png'), encodePng1(buf, CARD_W, CARD_H));
        const t = readTuning(); t.version = 1; t.written = [...new Set([...(t.written || []), key])];
        writeTuning(t);
        send(res, 200, { ok: true, file: `source/images/loteria/${key}.png`, written: t.written });
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/save-sheet') {
      return body(req, res, 8 * 1024 * 1024, (buf) => {
        if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return send(res, 400, { error: 'not a png' });
        fs.mkdirSync(path.dirname(SHEET), { recursive: true });
        fs.writeFileSync(SHEET, buf);
        send(res, 200, { ok: true, file: 'docs/loteria_preview.png' });
      });
    }
    if (req.method === 'GET' && segs[0] === 'art' && segs.length === 2) {     // colour source card
      const c = deck.find((d) => d.art + '.png' === segs[1]);
      const abs = c && path.join(ART, c.art + '.png');
      if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: 'not found' });
      return send(res, 200, fs.readFileSync(abs), 'image/png');
    }
    if (req.method === 'GET' && segs[0] === 'game' && segs.length === 2) {    // the card currently in the game
      const key = segs[1].replace(/\.png$/, ''), abs = path.join(GAME, key + '.png');
      if (!byKey.has(key) || !fs.existsSync(abs)) return send(res, 404, { error: 'not found' });
      return send(res, 200, fs.readFileSync(abs), 'image/png');
    }
    if (req.method === 'GET') {                                               // static files
      const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const abs = path.resolve(PUBLIC, rel);
      if (!abs.startsWith(PUBLIC + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return send(res, 404, 'Not found', 'text/plain');
      return send(res, 200, fs.readFileSync(abs), MIME[path.extname(abs)] || 'application/octet-stream');
    }
    send(res, 404, { error: 'not found' });
  });

  return new Promise((resolve, reject) => {
    const attempt = (p) => {
      server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tryNext && p < port + 20) attempt(p + 1); else reject(e); });
      server.listen(p, '127.0.0.1', () => resolve({ server, port: server.address().port }));
    };
    attempt(port);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { port } = await startServer({ tryNext: true });
  const url = `http://127.0.0.1:${port}/`;
  console.log(`Citlali Loteria Lab running at ${url}`);
  console.log(`Saving cards into ${path.join(GAME_ROOT, 'source', 'images', 'loteria')}   (Ctrl+C to quit)`);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    const candidates = pf.flatMap((d) => [path.join(d, 'Microsoft/Edge/Application/msedge.exe'), path.join(d, 'Google/Chrome/Application/chrome.exe')]);
    const exe = candidates.find((p) => fs.existsSync(p));
    if (exe) spawn(exe, [`--app=${url}`, '--window-size=1400,980'], { detached: true, stdio: 'ignore' }).unref();
    else spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  }
}
