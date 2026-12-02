#!/usr/bin/env node
// Strudel Studio local server. Zero dependencies: only Node's standard library.
//
//   node studio/serve.mjs [--port 4321] [--open]
//
// - serves the studio page and the pinned Strudel editor from node_modules
// - lists songs and their versions (songs/<slug>/vNNN.js)
// - pushes "file changed" events to the page (Server-Sent Events), so agent edits show up live
// - saves edits from the page back to disk, refusing stale saves (revision check)
// - serves your own sounds from samples/ with an auto-generated strudel.json

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(ROOT, 'studio');
const SONGS = path.join(ROOT, 'songs');
const SAMPLES = path.join(ROOT, 'samples');
const VENDOR = path.join(ROOT, 'node_modules', '@strudel', 'repl', 'dist');

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const START_PORT = Number(argValue('--port', process.env.PORT || 4321));
const OPEN = args.includes('--open');

const AUDIO_EXT = new Set(['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac', '.aif', '.aiff', '.webm']);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.webm': 'audio/webm',
  '.wasm': 'application/wasm',
};

const rev = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);

// Resolve a request path inside a base folder; returns null if it escapes the folder.
function safeJoin(base, rel) {
  const p = path.resolve(base, '.' + path.sep + decodeURIComponent(rel));
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isObj ? MIME['.json'] : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

async function serveFile(res, file, extraHeaders = {}) {
  try {
    const data = await fsp.readFile(file);
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extraHeaders });
    res.end(data);
  } catch {
    send(res, 404, 'Not found');
  }
}

async function readBody(req, limit = 2_000_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

// ── songs ───────────────────────────────────────────────────────────────

// Header lines at the top of a version file: // @title ..., // @note ..., // @listen ...
function parseHeader(code) {
  const meta = {};
  for (const line of code.split('\n').slice(0, 30)) {
    const m = line.match(/^\s*\/\/\s*@(\w+)\s+(.*)$/);
    if (m) meta[m[1]] = (meta[m[1]] ? meta[m[1]] + ' ' : '') + m[2].trim();
  }
  return meta;
}

async function listSongs() {
  let dirs = [];
  try {
    dirs = (await fsp.readdir(SONGS, { withFileTypes: true })).filter((d) => d.isDirectory());
  } catch {
    return [];
  }
  const songs = [];
  for (const d of dirs) {
    const dir = path.join(SONGS, d.name);
    const files = (await fsp.readdir(dir)).filter((f) => /^v\d+.*\.js$/.test(f)).sort(byVersion);
    if (!files.length) continue;
    const versions = [];
    for (const f of files) {
      const code = await fsp.readFile(path.join(dir, f), 'utf8');
      const meta = parseHeader(code);
      versions.push({ file: f, path: `songs/${d.name}/${f}`, rev: rev(code), ...meta });
    }
    let notes = '';
    try {
      notes = await fsp.readFile(path.join(dir, 'notes.md'), 'utf8');
    } catch {}
    const kept = [...notes.matchAll(/kept \*\*(v[\w-]+)\*\*/g)].map((m) => m[1]);
    songs.push({
      slug: d.name,
      title: versions.at(-1).title || versions[0].title || d.name,
      versions,
      kept: kept.at(-1) || null,
    });
  }
  songs.sort((a, b) => a.slug.localeCompare(b.slug));
  return songs;
}

function byVersion(a, b) {
  const na = parseInt(a.slice(1), 10);
  const nb = parseInt(b.slice(1), 10);
  return na - nb || a.localeCompare(b);
}

function songPath(rel) {
  if (typeof rel !== 'string' || !/^songs\/[\w.-]+\/[\w.-]+\.js$/.test(rel)) return null;
  return safeJoin(ROOT, rel);
}

// ── samples ─────────────────────────────────────────────────────────────

async function walk(dir, base = dir) {
  let out = [];
  let entries = [];
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(await walk(p, base));
    else if (AUDIO_EXT.has(path.extname(e.name).toLowerCase())) out.push(path.relative(base, p));
  }
  return out.sort();
}

const soundName = (s) =>
  s
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'sound';

// samples/drip.wav -> "drip"; samples/voice/*.wav -> "voice" (n picks the file)
async function sampleMap(host) {
  const files = await walk(SAMPLES);
  const map = { _base: `http://${host}/samples/` };
  for (const f of files) {
    const parts = f.split(path.sep);
    const name = parts.length > 1 ? soundName(parts[0]) : soundName(parts[0]);
    (map[name] ||= []).push(parts.map(encodeURIComponent).join('/'));
  }
  return map;
}

// ── live updates (Server-Sent Events) ─────────────────────────────────

const clients = new Set();
function broadcast(event) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) res.write(data);
}

const pending = new Map();
function watchFolder(dir, kind) {
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.watch(dir, { recursive: true }, (_type, name) => {
      if (!name) return;
      const rel = `${kind}/${name.split(path.sep).join('/')}`;
      clearTimeout(pending.get(rel));
      pending.set(
        rel,
        setTimeout(async () => {
          pending.delete(rel);
          const event = { kind, path: rel };
          if (kind === 'songs' && rel.endsWith('.js')) {
            try {
              event.rev = rev(await fsp.readFile(path.join(ROOT, rel), 'utf8'));
            } catch {
              event.deleted = true;
            }
          }
          broadcast(event);
        }, 120),
      );
    });
  } catch (err) {
    console.warn(`(could not watch ${kind}/ for changes: ${err.message}; reload the page by hand)`);
  }
}

// ── routes ──────────────────────────────────────────────────────────────

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  if (p === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify({ kind: 'hello' })}\n\n`);
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      clients.delete(res);
    });
    return;
  }

  if (p === '/api/songs' && req.method === 'GET') return send(res, 200, await listSongs());

  if (p === '/api/file' && req.method === 'GET') {
    const file = songPath(url.searchParams.get('path'));
    if (!file) return send(res, 400, { error: 'Only songs/<song>/<file>.js can be read here.' });
    try {
      const code = await fsp.readFile(file, 'utf8');
      return send(res, 200, { code, rev: rev(code) });
    } catch {
      return send(res, 404, { error: 'No such file.' });
    }
  }

  if (p === '/api/file' && req.method === 'PUT') {
    const body = await readBody(req);
    const file = songPath(body.path);
    if (!file || typeof body.code !== 'string') return send(res, 400, { error: 'Bad save request.' });
    let current = null;
    try {
      current = await fsp.readFile(file, 'utf8');
    } catch {}
    if (current !== null && body.rev && rev(current) !== body.rev) {
      // Someone else (usually the agent) changed the file since the page loaded it.
      return send(res, 409, { error: 'conflict', code: current, rev: rev(current) });
    }
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file, body.code);
    return send(res, 200, { rev: rev(body.code) });
  }

  if (p === '/api/verdict' && req.method === 'POST') {
    const body = await readBody(req);
    if (!/^[\w.-]+$/.test(body.slug || '') || !/^v[\w-]+$/.test(body.kept || ''))
      return send(res, 400, { error: 'Bad verdict.' });
    const notes = path.join(SONGS, body.slug, 'notes.md');
    const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const over = /^v[\w-]+$/.test(body.over || '') ? ` over ${body.over}` : '';
    const line = `- ${when}: you kept **${body.kept}**${over}${body.comment ? ` (${String(body.comment).slice(0, 300)})` : ''}\n`;
    let existing = '';
    try {
      existing = await fsp.readFile(notes, 'utf8');
    } catch {
      existing = `# ${body.slug}\n\nWhat changed in each version, and which ones you kept.\n\n`;
    }
    await fsp.writeFile(notes, existing.replace(/\n*$/, '\n') + line);
    return send(res, 200, { ok: true });
  }

  if (p === '/samples/strudel.json') {
    return send(res, 200, await sampleMap(req.headers.host), { 'Access-Control-Allow-Origin': '*' });
  }
  if (p.startsWith('/samples/')) {
    const file = safeJoin(SAMPLES, p.slice('/samples/'.length));
    return file ? serveFile(res, file, { 'Access-Control-Allow-Origin': '*' }) : send(res, 403, 'Forbidden');
  }

  if (p.startsWith('/vendor/strudel/')) {
    const file = safeJoin(VENDOR, p.slice('/vendor/strudel/'.length));
    return file ? serveFile(res, file) : send(res, 403, 'Forbidden');
  }

  const file = safeJoin(STUDIO, p === '/' ? 'index.html' : p.slice(1));
  if (!file || file.endsWith('.mjs')) return send(res, 404, 'Not found');
  return serveFile(res, file);
}

// ── start ───────────────────────────────────────────────────────────────

if (!fs.existsSync(path.join(VENDOR, 'index.mjs'))) {
  console.error('\n  The Strudel editor is not installed yet. Run this first:\n\n    npm install\n');
  process.exit(1);
}

watchFolder(SONGS, 'songs');
watchFolder(SAMPLES, 'samples');

function listen(port, triesLeft = 10) {
  const server = http.createServer((req, res) =>
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: err.message });
    }),
  );
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && triesLeft > 0) listen(port + 1, triesLeft - 1);
    else {
      console.error(err.message);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  🎛  Strudel Studio is running at ${url}\n  (press Ctrl+C to stop)\n`);
    if (OPEN) {
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
      execFile(cmd, [url], () => {});
    }
  });
}
listen(START_PORT);
