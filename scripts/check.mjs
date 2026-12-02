#!/usr/bin/env node
// Checks Strudel songs without a browser, using Strudel's real transpiler and pattern engine.
// The agent can't hear the music; this catches what can be caught without ears.
//
//   npm run check                       # latest version of every song
//   npm run check songs/night-bus       # latest version of one song
//   npm run check songs/night-bus/v002.js
//   npm run check -- --cycles 32 --json songs/night-bus
//
// It reports per layer: when it plays, how busy it is, its pitch range and the sounds it uses.
// It flags errors (exit code 1) and warnings: silent layers, an empty first bar, unknown sound
// names, risky layer names, very loud gains, very dense layers.
// It cannot tell you whether it sounds good. Only a listener can.

import module from 'node:module';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// @strudel/core imports @kabelsalat/web, whose package.json points Node at a build without
// ES exports. Point Node at the ES build instead.
const kabelsalat = pathToFileURL(path.join(ROOT, 'node_modules/@kabelsalat/web/dist/index.mjs')).href;
if (module.registerHooks) {
  module.registerHooks({
    resolve: (spec, ctx, next) => next(spec === '@kabelsalat/web' ? kabelsalat : spec, ctx),
  });
} else {
  console.error('Please use Node 22.15 or newer (node --version).');
  process.exit(2);
}

// Quiet Strudel's own console chatter while loading.
const realLog = console.log;
const realWarn = console.warn;
console.log = console.warn = () => {};
const core = await import('@strudel/core');
const { transpiler } = await import('@strudel/transpiler');
await core.evalScope(core, import('@strudel/mini'), import('@strudel/tonal'));
// (Strudel keeps logging "[eval] code updated" etc.; we print our report with realLog.)
const { repl, Pattern, pure, silence } = core;

// Browser-only pieces become harmless stand-ins.
globalThis.samples = async () => {};
globalThis.sliderWithID = (_id, value) => pure(value);
globalThis.slider = (value) => pure(value);
globalThis.initHydra = async () => {};
globalThis.H = () => pure(0);
for (const name of ['punchcard', 'pianoroll', 'scope', 'tscope', 'fscope', 'spiral', 'pitchwheel', 'spectrum', 'wordfall', 'markcss', 'draw', 'onPaint']) {
  for (const n of [name, `_${name}`]) if (!Pattern.prototype[n]) Pattern.prototype[n] = function () { return this; };
}

// ── args ────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};
const CYCLES = Number(opt('--cycles', 64));
const JSON_OUT = flag('--json');
const targets = argv.filter((a, i) => !a.startsWith('--') && !['--cycles'].includes(argv[i - 1]));

function latestIn(dir) {
  const files = fs.readdirSync(dir).filter((f) => /^v\d+.*\.js$/.test(f));
  files.sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10) || a.localeCompare(b));
  return files.length ? path.join(dir, files.at(-1)) : null;
}

let files = [];
if (!targets.length) {
  const songs = path.join(ROOT, 'songs');
  for (const d of fs.readdirSync(songs, { withFileTypes: true })) if (d.isDirectory()) files.push(latestIn(path.join(songs, d.name)));
} else {
  for (const t of targets) {
    const p = path.resolve(t);
    files.push(fs.statSync(p).isDirectory() ? latestIn(p) : p);
  }
}
files = files.filter(Boolean);

// ── known sound names (fetched once from Strudel's sample maps, then cached) ──

const CACHE = path.join(ROOT, '.cache', 'sound-names.json');
const MAPS = [
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/piano.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/Dirt-Samples.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/vcsl.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/mridangam.json',
  'https://raw.githubusercontent.com/tidalcycles/uzu-drumkit/main/strudel.json',
];
const ALIAS = 'https://raw.githubusercontent.com/todepond/samples/main/tidal-drum-machines-alias.json';
const SYNTHS = ['sine', 'sin', 'sawtooth', 'saw', 'square', 'sqr', 'triangle', 'tri', 'pink', 'white', 'brown', 'crackle', 'supersaw', 'pulse', 'bytebeat', 'user'];

async function knownSounds() {
  try {
    return JSON.parse(await fsp.readFile(CACHE, 'utf8'));
  } catch {}
  try {
    const names = new Set();
    for (const url of MAPS) {
      const json = await (await fetch(url)).json();
      for (const k of Object.keys(json)) if (k !== '_base') names.add(k.toLowerCase());
    }
    const alias = await (await fetch(ALIAS)).json();
    const out = { names: [...names], alias };
    await fsp.mkdir(path.dirname(CACHE), { recursive: true });
    await fsp.writeFile(CACHE, JSON.stringify(out));
    return out;
  } catch {
    return null; // offline: skip the sound-name check
  }
}

function mySampleNames() {
  const dir = path.join(ROOT, 'samples');
  const out = new Set();
  const audio = /\.(wav|mp3|ogg|flac|m4a|aac|aif|aiff|webm)$/i;
  const name = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) out.add(name(e.name));
    else if (audio.test(e.name)) out.add(name(e.name));
  }
  return out;
}

// ── evaluate ───────────────────────────────────────────────────────────

// Same trick as the studio: mute a layer by swapping the first letter of its label for "_".
function findLayers(code) {
  const layers = [];
  let offset = 0;
  for (const line of code.split('\n')) {
    const m = line.match(/^([A-Za-z_$][\w$]*):(?!:)/);
    if (m && !/^(https?|default|case)$/.test(m[1])) layers.push({ name: m[1], pos: offset });
    offset += line.length + 1;
  }
  return layers;
}

function only(code, layers, keep) {
  const chars = code.split('');
  for (const l of layers) if (l !== keep) chars[l.pos] = '_';
  return chars.join('');
}

async function evaluate(code) {
  let pattern = null;
  let error = null;
  const r = repl({
    defaultOutput: () => {},
    getTime: () => 0,
    transpiler,
    setInterval: () => 0,
    clearInterval: () => {},
    onEvalError: (e) => (error = e),
    afterEval: (o) => (pattern = o.pattern),
  });
  const realError = console.error;
  console.error = () => {}; // Strudel prints its own stack trace; we report the message instead
  try {
    const p = await r.evaluate(code, false);
    pattern = pattern || p;
  } catch (e) {
    error = error || e;
  } finally {
    console.error = realError;
  }
  return { pattern, error };
}

function summarize(pattern, cycles) {
  const haps = pattern.queryArc(0, cycles).filter((h) => h.hasOnset());
  const perCycle = new Array(cycles).fill(0);
  const sounds = new Set();
  let lo = Infinity;
  let hi = -Infinity;
  let maxGain = 0;
  for (const h of haps) {
    const v = typeof h.value === 'object' ? h.value : { s: String(h.value) };
    perCycle[Math.min(cycles - 1, Math.floor(h.whole.begin.valueOf()))]++;
    const s = v.s ?? (v.note !== undefined || v.n !== undefined ? 'triangle' : undefined);
    if (s) sounds.add(v.bank ? `${v.bank}:${s}` : String(s));
    const note = typeof v.note === 'number' ? v.note : typeof v.note === 'string' ? core.noteToMidi?.(v.note) : undefined;
    if (Number.isFinite(note)) {
      lo = Math.min(lo, note);
      hi = Math.max(hi, note);
    }
    const g = Number(v.gain ?? 1) * Number(v.velocity ?? 1) * Number(v.postgain ?? 1);
    if (Number.isFinite(g)) maxGain = Math.max(maxGain, g);
  }
  const active = perCycle.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  return {
    events: haps.length,
    firstBar: active.length ? active[0] + 1 : null,
    barsPlaying: active.length,
    maxPerBar: Math.max(0, ...perCycle),
    noteRange: Number.isFinite(lo) ? [midiName(lo), midiName(hi)] : null,
    sounds: [...sounds],
    maxGain: Math.round(maxGain * 100) / 100,
  };
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const midiName = (m) => `${NAMES[Math.round(m) % 12]}${Math.floor(Math.round(m) / 12) - 1}`;

function soundKnown(sound, known, mine) {
  if (!known) return true;
  const [bank, s] = sound.includes(':') ? sound.split(':') : [null, sound];
  const name = String(s).toLowerCase().split(':')[0];
  // .bank() renames every sound in the layer, synths included ("white" -> "RolandTR909_white")
  if (bank && (SYNTHS.includes(name) || name.startsWith('gm_') || name.startsWith('z_'))) return false;
  if (SYNTHS.includes(name) || name.startsWith('gm_') || name.startsWith('z_') || mine.has(name)) return true;
  if (!bank) return known.names.includes(name);
  const b = known.alias?.[bank] || bank;
  return known.names.includes(`${b}_${name}`.toLowerCase()) || known.names.includes(`${bank}_${name}`.toLowerCase());
}

// ── run ────────────────────────────────────────────────────────────────

const known = await knownSounds();
const mine = mySampleNames();
const report = [];
let failed = false;

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const code = await fsp.readFile(file, 'utf8');
  const errors = [];
  const warnings = [];
  const layers = findLayers(code);

  if (!/^\s*\/\/\s*@note\s+\S/m.test(code)) warnings.push('No "// @note" line saying what changed in this version.');
  const seen = new Set();
  for (const l of layers) {
    if (l.name !== '$' && seen.has(l.name)) errors.push(`Two layers are both called "${l.name}"; the second one silently replaces the first.`);
    seen.add(l.name);
    if (/^S[A-Za-z0-9]/.test(l.name)) errors.push(`Layer "${l.name}" starts with a capital S. Strudel treats that as SOLO and mutes everything else. Use lowercase.`);
    else if (/[A-Z]/.test(l.name)) warnings.push(`Layer "${l.name}" has capitals; use lowercase names.`);
    if (l.name === '$') warnings.push('An unnamed "$:" layer: give it a plain name (e.g. "drums:") so it shows up as a card.');
  }

  const whole = await evaluate(code);
  if (whole.error) {
    errors.push(`Strudel can't run this: ${whole.error.message || whole.error}`);
  }
  const result = { file: rel, layers: [], errors, warnings };
  if (!whole.error && whole.pattern) {
    const all = summarize(whole.pattern, CYCLES);
    result.total = all;
    if (all.events === 0) errors.push(`Nothing plays at all in ${CYCLES} bars.`);
    else if (all.firstBar > 1) warnings.push(`Nothing plays in bar 1; the first sound is in bar ${all.firstBar}.`);
    for (const l of layers) {
      if (l.name.startsWith('_') || l.name.endsWith('_')) {
        result.layers.push({ name: l.name, muted: true });
        continue;
      }
      const one = await evaluate(only(code, layers, l));
      if (one.error || !one.pattern) continue;
      const s = summarize(one.pattern, CYCLES);
      result.layers.push({ name: l.name, ...s });
      if (s.events === 0) warnings.push(`Layer "${l.name}" never plays in ${CYCLES} bars.`);
      if (s.maxPerBar > 96) warnings.push(`Layer "${l.name}" plays ${s.maxPerBar} sounds in one bar; that can crackle on slower computers.`);
      if (s.maxGain > 1.3) warnings.push(`Layer "${l.name}" reaches gain ${s.maxGain}; keep gains at or below about 1.`);
      for (const snd of s.sounds) if (!soundKnown(snd, known, mine)) warnings.push(`Layer "${l.name}" uses sound "${snd}", which isn't in Strudel's sound list or samples/. Check the name.`);
    }
  }
  if (!known) warnings.push('(Offline: skipped the sound-name check.)');
  if (errors.length) failed = true;
  report.push(result);
}

if (JSON_OUT) {
  realLog(JSON.stringify(report, null, 2));
} else {
  for (const r of report) {
    realLog(`\n${r.errors.length ? '✗' : '✓'} ${r.file}`);
    for (const l of r.layers) {
      if (l.muted) {
        realLog(`   ${l.name.padEnd(12)} (muted)`);
        continue;
      }
      const when = l.events ? `bars ${l.firstBar}+, plays in ${l.barsPlaying}/${CYCLES}` : 'never plays';
      const range = l.noteRange ? `, notes ${l.noteRange[0]}–${l.noteRange[1]}` : '';
      realLog(`   ${l.name.padEnd(12)} ${when}, up to ${l.maxPerBar}/bar${range}; ${l.sounds.join(', ')}`);
    }
    for (const e of r.errors) realLog(`   ERROR: ${e}`);
    for (const w of r.warnings) realLog(`   warning: ${w}`);
  }
  realLog(failed ? '\nSome songs have errors.' : '\nNo errors. (This checks the code, not the sound: a listener still decides.)');
}
process.exit(failed ? 1 : 0);
