#!/usr/bin/env node
// Describes the sounds in samples/ with numbers, because the agent can't hear them.
//
//   npm run intake            # every sound in samples/
//   npm run intake -- --json
//
// For each file: the name to use in Strudel, length, loudness, silence at the start, how many hits
// (onsets) it has, a rough tempo for loops, a rough pitch for tonal sounds, and what kind of sound
// it probably is (one-shot / loop / long recording). It also adds missing files to
// samples/sources.md so you can note where each sound came from.
//
// WAV files are read directly. Other formats (mp3, m4a, aiff...) are converted with ffmpeg or,
// on a Mac, the built-in afconvert.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES = path.join(ROOT, 'samples');
const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aac|aif|aiff|webm)$/i;
const JSON_OUT = process.argv.includes('--json');

const soundName = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'sound';

function listFiles() {
  const out = [];
  if (!fs.existsSync(SAMPLES)) return out;
  for (const e of fs.readdirSync(SAMPLES, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) {
      const files = fs.readdirSync(path.join(SAMPLES, e.name)).filter((f) => AUDIO.test(f)).sort();
      files.forEach((f, i) => out.push({ rel: `${e.name}/${f}`, name: soundName(e.name), n: i }));
    } else if (AUDIO.test(e.name)) out.push({ rel: e.name, name: soundName(e.name), n: 0 });
  }
  return out;
}

// ── decoding ────────────────────────────────────────────────────────────

function toWav(file) {
  if (/\.wav$/i.test(file)) return file;
  const out = path.join(os.tmpdir(), `intake-${process.pid}-${path.basename(file)}.wav`);
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-ac', '1', '-c:a', 'pcm_s16le', out]);
    return out;
  } catch {}
  try {
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', '-c', '1', file, out]);
    return out;
  } catch {}
  return null;
}

// Minimal WAV reader: PCM 8/16/24/32-bit and 32-bit float, any channel count → mono floats.
function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let fmt = null;
  let data = null;
  for (let o = 12; o + 8 <= b.length; ) {
    const id = b.toString('ascii', o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(o + 8), channels: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') data = b.subarray(o + 8, Math.min(b.length, o + 8 + size));
    o += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('WAV file has no audio data');
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytes * fmt.channels));
  const out = new Float32Array(frames);
  const float = fmt.format === 3 || (fmt.format === 0xfffe && fmt.bits === 32 && false);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * bytes;
      let v;
      if (float) v = data.readFloatLE(o);
      else if (fmt.bits === 16) v = data.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) v = data.readIntLE(o, 3) / 8388608;
      else if (fmt.bits === 32) v = data.readInt32LE(o) / 2147483648;
      else v = (data[o] - 128) / 128;
      sum += v;
    }
    out[i] = sum / fmt.channels;
  }
  return { samples: out, rate: fmt.rate };
}

// ── analysis ────────────────────────────────────────────────────────────

const db = (x) => (x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -Infinity);

function analyse({ samples: x, rate }) {
  const duration = x.length / rate;
  let peak = 0;
  let sq = 0;
  for (const v of x) {
    peak = Math.max(peak, Math.abs(v));
    sq += v * v;
  }
  const rms = Math.sqrt(sq / Math.max(1, x.length));

  // energy envelope in 10 ms frames
  const hop = Math.round(rate * 0.01);
  const env = [];
  for (let i = 0; i + hop <= x.length; i += hop) {
    let s = 0;
    for (let j = i; j < i + hop; j++) s += x[j] * x[j];
    env.push(Math.sqrt(s / hop));
  }
  const thresh = peak * 0.03;
  const lead = env.findIndex((e) => e > thresh);
  const leadingSilence = lead < 0 ? duration : lead * 0.01;

  // onsets: jumps in log energy
  const onsets = [];
  const loud = env.map((e) => 20 * Math.log10(e + 1e-6));
  for (let i = 0; i < loud.length; i++) {
    const rise = loud[i] - Math.min(loud[i - 1] ?? -120, loud[i - 2] ?? -120);
    if (rise > 9 && env[i] > peak * 0.1 && (!onsets.length || i - onsets.at(-1) > 8)) onsets.push(i);
  }

  // rough tempo from the spacing between onsets (only meaningful for loops)
  let bpm = null;
  if (onsets.length >= 4 && duration > 1.2) {
    const gaps = onsets.slice(1).map((o, i) => (o - onsets[i]) * 0.01).filter((g) => g > 0.1);
    gaps.sort((a, b) => a - b);
    const g = gaps[Math.floor(gaps.length / 2)];
    if (g) {
      bpm = 60 / g;
      while (bpm < 80) bpm *= 2;
      while (bpm > 170) bpm /= 2;
      bpm = Math.round(bpm);
    }
  }

  // rough pitch: autocorrelation around the loudest moment
  let pitch = null;
  const loudest = env.indexOf(Math.max(...env));
  const N = Math.min(4096, x.length);
  const start = Math.max(0, Math.min(x.length - N, loudest * hop - N / 2));
  if (N >= 1024) {
    const w = x.subarray(start, start + N);
    let best = 0;
    let bestLag = 0;
    const r0 = w.reduce((s, v) => s + v * v, 0) || 1;
    for (let lag = Math.floor(rate / 1500); lag <= Math.floor(rate / 50); lag++) {
      let s = 0;
      for (let i = 0; i + lag < N; i++) s += w[i] * w[i + lag];
      if (s > best) {
        best = s;
        bestLag = lag;
      }
    }
    if (bestLag && best / r0 > 0.5) {
      const hz = rate / bestLag;
      const midi = Math.round(69 + 12 * Math.log2(hz / 440));
      const names = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
      pitch = { hz: Math.round(hz), note: `${names[midi % 12]}${Math.floor(midi / 12) - 1}` };
    }
  }

  const kind = duration < 1.2 ? 'one-shot (a single hit)' : onsets.length >= 4 && bpm ? 'loop (repeating rhythm)' : 'long sound (texture, vocal or phrase)';
  return {
    seconds: Math.round(duration * 100) / 100,
    peakDb: db(peak),
    rmsDb: db(rms),
    leadingSilence: Math.round(leadingSilence * 100) / 100,
    hits: onsets.length,
    bpm,
    pitch,
    kind,
  };
}

function suggest(f, a) {
  const id = f.n ? `s("${f.name}").n(${f.n})` : `s("${f.name}")`;
  const rhythm = f.n ? `s("${f.name}*4").n(${f.n})` : `s("${f.name}*4")`;
  const tips = [];
  if (a.kind.startsWith('one-shot')) tips.push(`${rhythm} to play it in a rhythm`);
  if (a.kind.startsWith('loop')) {
    const bars = a.bpm ? Math.max(1, Math.round((a.seconds * a.bpm) / 60 / 4)) : 1;
    tips.push(`${id}.loopAt(${bars}).cut(1) to fit ${bars} bar${bars > 1 ? 's' : ''}`, `${id}.loopAt(${bars}).chop(8) to cut it up`);
  }
  if (a.kind.startsWith('long')) tips.push(`${id}.slice(16, "0 ~ 3 [3 3] ~ 7 12 ~").cut(1) for chops`, `${id}.speed(-1).room(.8) backwards`);
  if (a.leadingSilence > 0.05) tips.push(`.begin(${Math.min(0.5, Math.round((a.leadingSilence / a.seconds) * 100) / 100)}) skips the silence at the start`);
  if (a.peakDb < -12) tips.push(`it's quiet: try .gain(1.5)`);
  return tips;
}

// ── run ────────────────────────────────────────────────────────────────

const files = listFiles();
const results = [];
for (const f of files) {
  const full = path.join(SAMPLES, f.rel);
  const wav = toWav(full);
  if (!wav) {
    results.push({ ...f, error: "can't read this format here (install ffmpeg, or save it as .wav)" });
    continue;
  }
  try {
    const a = analyse(readWav(wav));
    results.push({ ...f, ...a, try: suggest(f, a) });
  } catch (err) {
    results.push({ ...f, error: err.message });
  } finally {
    if (wav !== full) fs.rmSync(wav, { force: true });
  }
}

// add missing files to sources.md so the person can note where each came from
const sourcesFile = path.join(SAMPLES, 'sources.md');
let sources = fs.existsSync(sourcesFile) ? await fsp.readFile(sourcesFile, 'utf8') : '# Where each sound came from\n\n';
const missing = files.filter((f) => !sources.includes(`\`${f.rel}\``));
if (missing.length) {
  sources = sources.replace(/\n*$/, '\n') + missing.map((f) => `- \`${f.rel}\`: source? license? (mine / CC-BY / CC0 / not cleared)\n`).join('');
  await fsp.writeFile(sourcesFile, sources);
}

if (JSON_OUT) console.log(JSON.stringify(results, null, 2));
else if (!results.length) console.log('No sounds in samples/ yet. Drop .wav/.mp3 files (or a folder of them) in there.');
else {
  for (const r of results) {
    const id = r.n ? `s("${r.name}").n(${r.n})` : `s("${r.name}")`;
    console.log(`\n${r.rel}  →  ${id}`);
    if (r.error) {
      console.log(`  ✗ ${r.error}`);
      continue;
    }
    const bits = [`${r.seconds}s`, `peak ${r.peakDb} dB`, `${r.hits} hit${r.hits === 1 ? '' : 's'}`];
    if (r.bpm) bits.push(`~${r.bpm} BPM`);
    if (r.pitch) bits.push(`pitch ~${r.pitch.note} (${r.pitch.hz} Hz)`);
    if (r.leadingSilence > 0.05) bits.push(`${r.leadingSilence}s silence at start`);
    console.log(`  ${r.kind}: ${bits.join(', ')}`);
    for (const t of r.try) console.log(`  try: ${t}`);
  }
  if (missing.length) console.log(`\nAdded ${missing.length} file(s) to samples/sources.md: please note where they came from.`);
}
