// Strudel Studio page logic.
// The editor is Strudel's own <strudel-editor> (pinned in package.json, served from node_modules).
// This file adds: songs and versions from disk, live reload when the agent edits a file,
// A/B compare, keep-this-one, layer cards with solo/mute, changed-lines glow, save-back of your
// own tweaks (slider drags), plain-English errors, Show mode and recording.

import '/vendor/strudel/index.mjs';

const $ = (sel) => document.querySelector(sel);
const api = async (url, opts = {}) => {
  const res = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
};

const state = {
  songs: [],
  song: null, // slug
  a: null, // version file name for A
  b: null, // version file name for B
  active: null, // 'a' | 'b'
  loaded: null, // { path, rev, code } of the file in the editor, as on disk
  playing: false,
  muted: new Set(),
  soloed: new Set(),
  glowLines: new Set(),
  glowUntil: 0,
  saveTimer: null,
  conflict: null,
};

// ── editor ──────────────────────────────────────────────────────────────

const el = $('#editor');
await customElements.whenDefined('strudel-editor');
while (!el.editor) await new Promise((r) => setTimeout(r, 20));
const ed = el.editor; // StrudelMirror
const view = ed.editor; // CodeMirror EditorView

// Evaluate what's in the editor, with the studio's listening tweaks applied on top
// (mute/solo, loop, visuals). The tweaks never touch your file.
ed.evaluate = async (autostart = true) => {
  ed.flash();
  // Strudel loads its audio effects (worklets) on the first mouse click. Wait for that, so the
  // very first notes don't fail (e.g. .crush). Don't wait forever: keyboard starts have no click.
  await ed.prebaked;
  await Promise.race([globalThis.initAudioOnFirstClick?.(), new Promise((r) => setTimeout(r, 1500))]);
  await ed.repl.evaluate(studioCode(ed.code), autostart);
};

el.addEventListener('update', (e) => {
  const s = e.detail;
  if (s.started !== undefined && s.started !== state.playing) {
    state.playing = s.started;
    $('#play').textContent = s.started ? '↻ Update' : '▶ Play';
    $('#play').classList.toggle('playing', s.started);
  }
  if ('evalError' in s) showError(s.evalError);
});

// Strudel logs (e.g. "sound xyz not found") arrive as document events.
document.addEventListener('strudel.log', (e) => {
  const { message, type } = e.detail || {};
  if (!message || type === 'highlight') return;
  const m = String(message);
  if (/not found|error|failed/i.test(m)) log(m, /not found/i.test(m) ? 'warn' : 'error');
});

// Your own edits (typing, or dragging a slider) are saved back to the file after a moment.
// (Strudel also dispatches highlight updates many times a second; only real text changes count.)
const origDispatch = view.dispatch.bind(view);
let lastDoc = view.state.doc;
view.dispatch = (...trs) => {
  origDispatch(...trs);
  if (view.state.doc === lastDoc) return;
  lastDoc = view.state.doc;
  if (!state.loaded || state.suppressSave) return;
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 900);
  renderLayers();
};

// ── code transforms (same length, so Strudel's highlighting stays aligned) ──

// Layers are labeled blocks: `drums: s("bd*4")`. Strudel mutes a label starting with "_"
// and solos a label starting with capital "S". We swap the first letter, keeping the length.
function findLayers(code) {
  const lines = code.split('\n');
  const layers = [];
  let offset = 0;
  const starts = [];
  for (let i = 0; i < lines.length; i++) {
    starts.push(offset);
    offset += lines[i].length + 1;
  }
  for (let i = 0; i < lines.length; i++) {
    // a layer label sits at column 0 (object keys like `fold: 1` are indented, so they don't count)
    const m = lines[i].match(/^()([A-Za-z_$][\w$]*):(?!:)\s*(.*)$/);
    if (!m || /^(https?|default|case)$/.test(m[2])) continue;
    const name = m[2];
    // description: comment lines right above (not @headers)
    const desc = [];
    for (let j = i - 1; j >= 0; j--) {
      const c = lines[j].match(/^\s*\/\/\s?(.*)$/);
      if (!c || /^\s*@/.test(c[1]) || /^[─—-]{3,}/.test(c[1].trim())) break;
      desc.unshift(c[1].replace(/^[─—-]+\s*|\s*[─—-]+$/g, '').trim());
    }
    const bare = name.replace(/^_/, '');
    const text = desc.filter(Boolean).join(' ').replace(new RegExp(`^${bare.replace(/\$/g, '\\$')}\\s*:\\s*`, 'i'), '');
    layers.push({ name, line: i, pos: starts[i] + m[1].length, desc: text });
  }
  // block extent: until the next layer
  for (let k = 0; k < layers.length; k++) {
    layers[k].endLine = k + 1 < layers.length ? layers[k + 1].line - 1 : lines.length - 1;
    const block = lines.slice(layers[k].line, layers[k].endLine + 1).join('\n');
    const col = block.match(/\.color\(\s*["'`]([^"'`]+)["'`]/);
    layers[k].color = col ? col[1] : null;
    layers[k].muted = layers[k].name.startsWith('_') || layers[k].name.endsWith('_');
  }
  return layers;
}

function studioCode(code) {
  const chars = code.split('');
  for (const l of findLayers(code)) {
    const key = l.name.replace(/^_/, '');
    if (state.muted.has(key)) chars[l.pos] = '_';
    else if (state.soloed.has(key) && /^[a-z]/.test(l.name) && l.name.length > 1) chars[l.pos] = 'S';
  }
  let out = chars.join('');
  const extra = [];
  if ($('#loopOn').checked) {
    const from = Math.max(1, Number($('#loopFrom').value) || 1) - 1;
    const len = Math.max(1, Number($('#loopLen').value) || 4);
    extra.push(`all(x => x.ribbon(${from}, ${len}))`);
  }
  if (document.body.classList.contains('show')) {
    extra.push(`all(x => x.pianoroll({ fold: 1, fill: 0, labels: false, background: 'transparent', playheadColor: '#ffffff55' }))`);
  }
  if (extra.length) out += '\n\n// studio\n' + extra.join('\n');
  return out;
}

// ── songs and versions ──────────────────────────────────────────────────

const songBySlug = (slug) => state.songs.find((s) => s.slug === slug);
const fileOf = (which) => (which === 'a' ? state.a : state.b);
const pathOf = (file) => `songs/${state.song}/${file}`;

async function refreshSongs() {
  const { body } = await api('/api/songs');
  state.songs = Array.isArray(body) ? body : [];
  const sel = $('#song');
  sel.innerHTML = '';
  for (const s of state.songs) {
    const o = document.createElement('option');
    o.value = s.slug;
    o.textContent = s.title;
    sel.append(o);
  }
  if (state.song) sel.value = state.song;
}

async function openSong(slug) {
  const song = songBySlug(slug);
  if (!song) return;
  state.song = slug;
  localStorage.setItem('studio.song', slug);
  $('#song').value = slug;
  state.muted.clear();
  state.soloed.clear();
  const files = song.versions.map((v) => v.file);
  const latest = files.at(-1);
  if (files.length > 1) {
    const prev = song.kept && song.kept !== latest && files.includes(song.kept) ? song.kept : files.at(-2);
    state.a = prev;
    state.b = latest;
  } else {
    state.a = latest;
    state.b = null;
  }
  await activate(state.b ? 'b' : 'a', { glowFrom: null });
}

// Put version A or B in the editor (and play it if music is on).
async function activate(which, { glowFrom } = {}) {
  if (state.loaded) await saveNow();
  const file = fileOf(which);
  if (!file) return;
  const { ok, body } = await api(`/api/file?path=${encodeURIComponent(pathOf(file))}`);
  if (!ok) return showAlert(`Couldn't open ${file}.`);
  const before = ed.code;
  state.active = which;
  state.loaded = { path: pathOf(file), rev: body.rev, code: body.code };
  setEditorCode(body.code);
  if (glowFrom !== null) glowChanges(glowFrom ?? before, body.code);
  renderChrome();
  if (state.playing) await ed.evaluate(true);
}

function setEditorCode(code) {
  state.suppressSave = true;
  ed.setCode(code);
  state.suppressSave = false;
  renderLayers();
}

function saveNow() {
  clearTimeout(state.saveTimer);
  const l = state.loaded;
  if (!l || ed.code === l.code || state.conflict) return state.savePromise || Promise.resolve();
  const run = (state.savePromise || Promise.resolve()).then(() => doSave(l));
  state.savePromise = run.finally(() => {
    if (state.savePromise === run) state.savePromise = null;
  });
  return state.savePromise;
}

async function doSave(l) {
  if (ed.code === l.code || state.conflict) return;
  const code = ed.code;
  const { ok, status, body } = await api('/api/file', {
    method: 'PUT',
    body: JSON.stringify({ path: l.path, code, rev: l.rev }),
  });
  if (ok) {
    l.rev = body.rev;
    l.code = code;
  } else if (status === 409) {
    state.conflict = body;
    showAlert(
      `Your agent changed this file while you were tweaking it.`,
      [
        ['Use the agent’s version', () => resolveConflict('theirs')],
        ['Keep my tweaks', () => resolveConflict('mine')],
      ],
    );
  }
}

async function resolveConflict(choice) {
  const c = state.conflict;
  state.conflict = null;
  hideAlert();
  if (choice === 'theirs') {
    const before = ed.code;
    state.loaded = { ...state.loaded, rev: c.rev, code: c.code };
    setEditorCode(c.code);
    glowChanges(before, c.code);
    if (state.playing) await ed.evaluate(true);
  } else {
    state.loaded.rev = c.rev; // overwrite theirs with mine on the next save
    state.loaded.code = c.code;
    await saveNow();
  }
}

// ── live updates from disk ──────────────────────────────────────────────

const events = new EventSource('/events');
events.onmessage = async (msg) => {
  const ev = JSON.parse(msg.data);
  if (ev.kind === 'samples') return loadMySamples(true);
  if (ev.kind !== 'songs' || !ev.path.endsWith('.js')) {
    if (ev.kind === 'songs' && ev.path.endsWith('notes.md')) {
      await refreshSongs();
      renderChrome();
    }
    return;
  }
  if (state.savePromise) await state.savePromise; // our own save echoing back
  const knownBefore = new Set((songBySlug(state.song)?.versions || []).map((v) => v.path));
  await refreshSongs();
  const [, slug, file] = ev.path.split('/');
  if (!state.song) return openSong(slug);

  // The file in the editor changed on disk (the agent edited it).
  if (state.loaded && ev.path === state.loaded.path && !ev.deleted && ev.rev !== state.loaded.rev) {
    if (ed.code !== state.loaded.code) {
      await saveNow(); // will raise the conflict banner
      return;
    }
    const { body } = await api(`/api/file?path=${encodeURIComponent(ev.path)}`);
    const before = ed.code;
    state.loaded = { path: ev.path, rev: body.rev, code: body.code };
    setEditorCode(body.code);
    glowChanges(before, body.code);
    toast(`Updated ${file}`);
    if (state.playing) await ed.evaluate(true);
    renderChrome();
    return;
  }

  // A brand-new version appeared: compare it against the one you were on.
  if (slug === state.song && !ev.deleted && !knownBefore.has(ev.path) && /^v\d+/.test(file)) {
    const from = fileOf(state.active) || state.a;
    const fromCode = ed.code;
    state.a = from;
    state.b = file;
    toast(`New version ${file.replace('.js', '')}: compare A and B`);
    await activate('b', { glowFrom: fromCode });
    return;
  }
  renderChrome();
};

// ── your own sounds ─────────────────────────────────────────────────────

async function loadMySamples(announce) {
  try {
    await ed.prebaked;
    const map = await (await fetch('/samples/strudel.json')).json();
    const names = Object.keys(map).filter((k) => k !== '_base');
    if (!names.length) return;
    await window.samples(map, map._base);
    if (announce) toast(`Your sounds are ready: ${names.join(', ')}`);
    log(`Your sounds: ${names.map((n) => `s("${n}")`).join(' ')}`);
  } catch (err) {
    log(`Couldn't load your sounds: ${err.message}`, 'warn');
  }
}

// ── rendering ───────────────────────────────────────────────────────────

function renderChrome() {
  const song = songBySlug(state.song);
  if (!song) return;
  const chips = $('#chips');
  chips.innerHTML = '';
  for (const v of song.versions) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = v.file.replace(/\.js$/, '');
    if (v.file === state.a) b.classList.add('isA');
    if (v.file === state.b) b.classList.add('isB');
    if (v.file === fileOf(state.active)) b.classList.add('playing');
    if (song.kept === v.file.replace(/\.js$/, '') || song.kept === v.file) {
      const h = document.createElement('span');
      h.className = 'heart';
      h.textContent = '♥';
      b.append(h);
    }
    b.title = [v.note, 'Click: compare with what is playing now. Shift-click: play only this one.']
      .filter(Boolean)
      .join('\n\n');
    b.onclick = (e) => {
      if (e.shiftKey || v.file === fileOf(state.active)) {
        state.a = v.file;
        state.b = null;
        activate('a', { glowFrom: null });
      } else {
        state.a = fileOf(state.active);
        state.b = v.file;
        activate('b');
      }
    };
    chips.append(b);
  }
  const comparing = !!(state.a && state.b);
  $('#ab').hidden = !comparing;
  $('#pickA small').textContent = state.a ? state.a.replace('.js', '') : '';
  $('#pickB small').textContent = state.b ? state.b.replace('.js', '') : '';
  $('#pickA').classList.toggle('on', state.active === 'a');
  $('#pickB').classList.toggle('on', state.active === 'b');

  const v = song.versions.find((x) => x.file === fileOf(state.active));
  const hasNote = v && (v.note || v.listen);
  $('#note').hidden = !hasNote;
  if (hasNote) {
    $('#noteTitle').textContent = `${v.file.replace('.js', '')}:`;
    $('#noteText').textContent = v.note || '';
    $('#noteListen').textContent = v.listen ? `🎧 Listen for: ${v.listen}` : '';
  }
}

function renderLayers() {
  const box = $('#layers');
  const layers = findLayers(ed.code || '');
  box.innerHTML = '';
  if (!layers.length) {
    box.innerHTML = '<div class="desc">No named layers in this song yet. Ask your agent to name them.</div>';
    return;
  }
  for (const l of layers) {
    const key = l.name.replace(/^_/, '');
    const card = document.createElement('div');
    card.className = 'layer';
    if (l.color) card.style.setProperty('--c', l.color);
    const changed = [...state.glowLines].some((n) => n >= l.line && n <= l.endLine) && Date.now() < state.glowUntil;
    card.classList.toggle('changed', changed);
    const muted = state.muted.has(key) || l.muted;
    card.classList.toggle('muted', muted);
    const named = /^[a-z]/.test(key) && key.length > 1 && key !== '$';
    card.innerHTML = `
      <div class="top">
        <span class="name" title="Jump to this layer in the code">${escapeHtml(key === '$' ? 'unnamed layer' : key)}</span>
        <button class="solo ${state.soloed.has(key) ? 'on' : ''}" ${named ? '' : 'disabled title="Only named layers (lowercase) can be soloed"'}>Solo</button>
        <button class="mute ${muted ? 'on' : ''}" ${l.muted ? 'disabled title="Muted in the code (_ at the start)"' : ''}>Mute</button>
      </div>
      ${l.desc ? `<div class="desc">${escapeHtml(l.desc)}</div>` : ''}`;
    card.querySelector('.name').onclick = () => {
      const pos = view.state.doc.line(l.line + 1).from;
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
      view.focus();
    };
    card.querySelector('.solo').onclick = () => toggleSet(state.soloed, key, true);
    card.querySelector('.mute').onclick = () => toggleSet(state.muted, key, false);
    box.append(card);
  }
}

async function toggleSet(set, key, exclusive) {
  if (set.has(key)) set.delete(key);
  else {
    if (exclusive) set.clear();
    set.add(key);
  }
  if (set === state.soloed) state.muted.delete(key);
  else state.soloed.delete(key);
  renderLayers();
  if (state.playing) await ed.evaluate(true);
}

// ── changed-lines glow ──────────────────────────────────────────────────

function changedLines(oldCode, newCode) {
  const a = oldCode.split('\n');
  const b = newCode.split('\n');
  // LCS table (songs are small)
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const changed = new Set();
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && a[i] === b[j]) {
      i++;
      j++;
    } else if (i < n && dp[i + 1][j] >= dp[i][j + 1]) i++;
    else changed.add(j++);
  }
  return changed;
}

function glowChanges(oldCode, newCode) {
  if (!oldCode || oldCode === newCode || /loading/.test(oldCode)) return;
  state.glowLines = changedLines(oldCode, newCode);
  state.glowUntil = Date.now() + 12000;
  renderLayers();
}

setInterval(() => {
  document.querySelectorAll('.cm-line.studio-glow').forEach((n) => n.classList.remove('studio-glow'));
  if (Date.now() > state.glowUntil) {
    if (state.glowLines.size) {
      state.glowLines = new Set();
      renderLayers();
    }
    return;
  }
  // CodeMirror only renders visible lines; map each rendered line back to its line number.
  for (const el of view.contentDOM.querySelectorAll('.cm-line')) {
    try {
      const n = view.state.doc.lineAt(view.posAtDOM(el)).number - 1;
      if (state.glowLines.has(n)) el.classList.add('studio-glow');
    } catch {}
  }
}, 300);

// ── messages ────────────────────────────────────────────────────────────

let lastError = null;
function showError(err) {
  const msg = err ? String(err.message || err) : null;
  if (msg === lastError) return;
  lastError = msg;
  if (!msg) {
    if (!state.conflict) hideAlert();
    return;
  }
  showAlert(`That change has a mistake in it, so the last version that worked keeps playing. Ask your agent to fix it. <code>${escapeHtml(msg)}</code>`);
  log(msg, 'error');
}

function showAlert(html, actions = []) {
  const a = $('#alert');
  a.innerHTML = `<span>${html}</span>`;
  for (const [label, fn] of actions) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    a.append(b);
  }
  a.hidden = false;
}
const hideAlert = () => ($('#alert').hidden = true);

function log(text, cls = '') {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  const box = $('#log');
  box.prepend(d);
  while (box.children.length > 30) box.lastChild.remove();
}

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3500);
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ── controls ────────────────────────────────────────────────────────────

$('#play').onclick = () => ed.evaluate(true);
$('#stop').onclick = () => ed.stop();
$('#panic').onclick = () => {
  ed.stop();
  window.studioAudio.panic();
  toast('All sound stopped.');
};
$('#song').onchange = (e) => openSong(e.target.value);
$('#pickA').onclick = () => state.active !== 'a' && activate('a');
$('#pickB').onclick = () => state.active !== 'b' && activate('b');
$('#keep').onclick = async () => {
  const kept = fileOf(state.active).replace('.js', '');
  const other = fileOf(state.active === 'a' ? 'b' : 'a')?.replace('.js', '');
  await api('/api/verdict', { method: 'POST', body: JSON.stringify({ slug: state.song, kept, over: other }) });
  toast(`Kept ${kept}. Tell your agent what to try next.`);
  await refreshSongs();
  renderChrome();
};
for (const id of ['#loopOn', '#loopFrom', '#loopLen'])
  $(id).onchange = () => state.playing && ed.evaluate(true);

const vol = $('#volume');
vol.value = window.studioAudio.getVolume();
vol.oninput = () => window.studioAudio.setVolume(Number(vol.value));

for (const b of document.querySelectorAll('#view button')) {
  b.onclick = () => {
    document.querySelectorAll('#view button').forEach((x) => x.classList.toggle('on', x === b));
    document.body.classList.toggle('show', b.dataset.view === 'show');
    document.body.classList.toggle('learn', b.dataset.view !== 'show');
    if (state.playing) ed.evaluate(true);
  };
}

// keys A / B to flip (when not typing in the code)
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('.cm-editor, input, select')) return;
  if (e.key === 'a' && state.b) activate('a');
  if (e.key === 'b' && state.b) activate('b');
  if (e.key === ' ') {
    e.preventDefault();
    state.playing ? ed.stop() : ed.evaluate(true);
  }
});

// level meter
const meter = $('#meter').getContext('2d');
(function drawMeter() {
  const db = window.studioAudio.level();
  const w = Math.max(0, Math.min(1, (db + 60) / 60)) * 80;
  meter.clearRect(0, 0, 80, 10);
  meter.fillStyle = db > -6 ? '#ff5c7a' : db > -18 ? '#f1fa8c' : '#50fa7b';
  meter.fillRect(0, 0, w, 10);
  requestAnimationFrame(drawMeter);
})();

// ── recording: this tab's picture + the studio's own sound ─────────────

let recorder = null;
$('#record').onclick = async () => {
  if (recorder) return recorder.stop();
  const audio = window.studioAudio.current?.record.stream;
  if (!audio) return toast('Press Play first, then Record.');
  let screen;
  try {
    screen = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30 },
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
    });
  } catch {
    return toast('Recording cancelled.');
  }
  const stream = new MediaStream([...screen.getVideoTracks(), ...audio.getAudioTracks()]);
  const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    screen.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: recorder.mimeType });
    const ext = recorder.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.song}-${(fileOf(state.active) || '').replace('.js', '')}-${Date.now()}.${ext}`;
    a.click();
    recorder = null;
    $('#record').classList.remove('rec');
    $('#record').textContent = '● Record';
    toast('Video saved to your Downloads folder.');
  };
  screen.getVideoTracks()[0].onended = () => recorder?.stop();
  recorder.start(1000);
  $('#record').classList.add('rec');
  $('#record').textContent = '■ Stop recording';
};

// ── start ───────────────────────────────────────────────────────────────

await refreshSongs();
const startSong = new URLSearchParams(location.search).get('song') || localStorage.getItem('studio.song');
await openSong(songBySlug(startSong) ? startSong : state.songs[0]?.slug);
if (!state.songs.length) showAlert('No songs yet. Ask your agent to make one in <code>songs/</code>.');
loadMySamples(false);
