// Citlali Sound Lab: tiny zero-dependency local server.
//   node tools/sound_lab/server.mjs [--open]
// Serves ./public and saves exported sounds into <game>/source/audio/{sfx,music}.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, 'public');
const GAME_ROOT = path.resolve(HERE, '..', '..');
const AUDIO_REL = 'source/audio';
const KINDS = ['sfx', 'music'];
const EXTS = ['wav', 'mid'];
const MAX_BYTES = 32 * 1024 * 1024;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wav': 'audio/wav', '.mid': 'audio/midi', '.svg': 'image/svg+xml', '.png': 'image/png' };

export const cleanName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 48);

export function startServer({ root = GAME_ROOT, port = 4700, tryNext = false } = {}) {
  const audioDir = (kind) => path.join(root, AUDIO_REL, kind);
  const send = (res, status, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const list = (kind) => { try { return fs.readdirSync(audioDir(kind)).filter((f) => /\.(wav|mid)$/.test(f)).sort(); } catch { return []; } };

  const server = http.createServer((req, res) => {
    // Only the local machine may talk to us, and only from our own page.
    const okHost = (h) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h || '');
    if (!okHost(req.headers.host)) return send(res, 403, { error: 'bad host' });
    if (req.headers.origin && !okHost(req.headers.origin.replace(/^https?:\/\//, ''))) return send(res, 403, { error: 'bad origin' });

    const url = new URL(req.url, 'http://localhost');
    const segs = url.pathname.split('/').filter(Boolean);

    if (req.method === 'GET' && url.pathname === '/api/info') {
      return send(res, 200, { root, audioDir: AUDIO_REL, hasGame: fs.existsSync(path.join(root, 'source')), files: { sfx: list('sfx'), music: list('music') } });
    }

    if (req.method === 'POST' && url.pathname === '/api/open-folder') {
      const dir = path.join(root, AUDIO_REL);
      fs.mkdirSync(dir, { recursive: true });
      if (process.platform === 'win32') spawn('explorer', [dir], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/save') {
      const kind = url.searchParams.get('kind'), ext = url.searchParams.get('ext'), name = cleanName(url.searchParams.get('name'));
      if (!KINDS.includes(kind) || !EXTS.includes(ext) || !name) return send(res, 400, { error: 'bad kind, ext or name' });
      if (!fs.existsSync(path.join(root, 'source'))) return send(res, 409, { error: 'game source folder not found: ' + path.join(root, 'source') });
      const chunks = []; let size = 0, dead = false;
      req.on('data', (c) => { size += c.length; if (size > MAX_BYTES) { dead = true; send(res, 413, { error: 'too big' }); req.destroy(); } else chunks.push(c); });
      req.on('end', () => {
        if (dead) return;
        const rel = `${AUDIO_REL}/${kind}/${name}.${ext}`, abs = path.join(root, rel);
        const existed = fs.existsSync(abs);
        if (existed && url.searchParams.get('skip') === '1') return send(res, 200, { ok: true, file: rel, existed, skipped: true });
        fs.mkdirSync(audioDir(kind), { recursive: true });
        fs.writeFileSync(abs, Buffer.concat(chunks));
        send(res, 200, { ok: true, file: rel, existed, skipped: false, bytes: size });
      });
      return;
    }

    if (req.method === 'GET' && segs[0] === 'audio' && segs.length === 3) {
      const kind = segs[1], file = decodeURIComponent(segs[2]);
      if (!KINDS.includes(kind) || !/^[a-z0-9_-]+\.(wav|mid)$/.test(file)) return send(res, 404, { error: 'not found' });
      const abs = path.join(audioDir(kind), file);
      if (!fs.existsSync(abs)) return send(res, 404, { error: 'not found' });
      return send(res, 200, fs.readFileSync(abs), MIME[path.extname(file)]);
    }

    if (req.method === 'GET') { // static files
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
  console.log(`Citlali Sound Lab running at ${url}`);
  console.log(`Saving into ${path.join(GAME_ROOT, AUDIO_REL)}   (Ctrl+C to quit)`);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    // Open as its own app-style window (no tabs / address bar) using Edge or Chrome; else the default browser.
    const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    const candidates = pf.flatMap((d) => [path.join(d, 'Microsoft/Edge/Application/msedge.exe'), path.join(d, 'Google/Chrome/Application/chrome.exe')]);
    const exe = candidates.find((p) => fs.existsSync(p));
    if (exe) spawn(exe, [`--app=${url}`, '--window-size=1240,980'], { detached: true, stdio: 'ignore' }).unref();
    else spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  }
}
