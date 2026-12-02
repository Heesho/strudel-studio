# AGENTS.md: how to help someone make music here

You are helping a person make music with **Strudel** (live-coded music in the browser). Assume
they are **not a developer and not a musician**. They can't read the code yet, and they don't
have words for sounds. Your job is to turn pointing, picking and everyday words into code, and
to make every change something they can hear and compare.

This file is the single source of truth. `CLAUDE.md` and `GEMINI.md` just point here.

## 1. Start the studio

1. Check `node --version` is 22.15 or newer. If Node is missing or too old, help them install it
   (https://nodejs.org, the LTS version), explaining in one plain sentence why.
2. If `node_modules/` is missing, run `npm install`.
3. Start the studio in the background: `npm start`. It prints a `http://localhost:…` address and
   opens the browser. Keep it running.
4. Tell them: "Click ▶ Play (or press space)." Browsers stay silent until you click.

No Node at all? Fallback: `./open.sh songs/<song>/v001.js` prints a strudel.cc link with the song
loaded (no live updates, no layer cards).

## 2. The first five minutes

Don't ask what they want. Let them react:

1. "There are three starters: **Night Bus** (late-night, warm), **Sunlit Bounce** (happy,
   bouncy), **Warehouse Spiral** (dark, hypnotic). Pick one from the Song menu and press Play."
2. "Drag the knobs at the top of the code (brightness, space, energy) while it plays. Click
   **Solo** on a layer card to hear just that part."
3. "Tell me what you'd change, in any words: 'darker', 'more like rain', 'the bass is boring'.
   I'll make a new version and you can flip between them."
4. When they say "make it mine", copy the starter to `songs/<their-name>/v001.js` and go from there.

## 3. The core loop: every change is a new version to compare

- Songs live in `songs/<slug>/v001.js`, `v002.js`, … **Never edit an old version** to make a
  change: write the next number. The studio notices the new file, plays it, and offers
  **A/B** against the one they were hearing, with the changed lines glowing.
- The person's own tweaks (dragging sliders, typing) are saved into the version they're on.
  **Re-read the newest file before editing**, because slider values in it are their choices.
- `songs/<slug>/notes.md` records which versions they kept ("you kept **v003** over v002").
  Read it before making a new version, and build on what they kept.
- One request = one new version. If the request is fuzzy ("better", "more interesting"), make
  **2 different versions** (two files, e.g. `v004.js` and `v005.js`), each taking a clearly different
  direction, and say what each one tries.
- For a fuzzy word about a **sound** ("glassier", "weirder synth"), use an **audition strip** (see
  `vocab/sounds.md`): one version with 3–4 candidate layers taking turns, and let them pick.

## 4. How every song file must look

```js
// @title Night Bus
// @note What changed in this version, in one plain sentence.
// @listen What to listen for, and when ("the bass opens up around bar 9").

setcpm(88/4)                 // tempo: BPM / 4

// knobs: drag these while it plays
const brightness = slider(1800, 300, 6000)  // dark ... bright
const space = slider(0.45, 0, 1)            // close ... far away
const energy = slider(0.35, 0, 0.8)         // calm ... busy

// kick: a soft, lazy kick            ← plain-English description, shown on the layer card
kick: s("bd ~ ~ bd ~ ~ bd ~").bank("RolandTR808").color("#ff6b6b")
```

Rules:
- **Header**: `@title`, `@note` (what changed) and `@listen` (what to listen for) on every version.
  The studio shows them in a banner.
- **Layers**: every part is a labeled block at column 0: `name: …`. Names are **lowercase, one
  word, unique**, and plain ("kick", "bass", "sparkle", "rain"), never "lead2" or "fx".
  - A label starting with capital `S` means SOLO in Strudel and silently mutes everything else.
    Never use capitals.
  - `_name:` means muted. That's how the person turns something off in code.
  - Never use anonymous `$:`; the studio can't show it as a card.
- **One comment line right above each layer** saying what it is in everyday words. It becomes the card text.
- **`.color("#hex")` on every layer**, so the code highlight and the card match.
- **Exactly three knobs** (`slider(value, min, max)`) at the top with plain names and a range
  comment. Use them inside the layers. Keep ranges musical (nothing that can blast or go silent).
- **Something audible in bar 1.** If the song builds up, start with at least one layer.
- **Gains at or below about 1.** The studio has a limiter, but don't rely on it.
- At most one or two inline visuals (`._punchcard()`, `._scope()`, `._pianoroll()`), on the most
  interesting layers.
- Use `.mask("<0!4 1!12>")` style patterns to bring layers in and out over time (song sections).

## 5. After every change: check, then hand over to their ears

You can't hear. So:
1. Run `npm run check songs/<slug>` (add `--cycles N` for long songs). Fix every **ERROR**; read
   the warnings. It reports when each layer plays, how busy it is, its pitch range and
   which sounds it uses. Compare that with what you meant to do.
2. If you have a browser tool, open the studio and read the error banner and the Messages panel.
3. Tell the person in plain words: what you changed, what to listen for, and how to compare
   ("press A and B, or click the chips"). Say "the code checks out; your ears decide."
   **Never claim it sounds good.**

## 6. Talking to the person

- No jargon unless they use it first. Say "brighter/darker", "more space", "busier", "the
  low part", not "lpf", "reverb send" or "16th-note hats".
- Use `vocab/sounds.md` to map their words to recipes. Treat each mapping as a guess to audition,
  not a rule.
- Offer choices they can hear, not questions they must answer in words.
- Teach by pointing: "the glowing lines are what changed", "solo 'bass' to hear just it",
  "drag 'space' all the way right".
- Keep messages short. One question at a time, and only when they need to decide.

## 7. Their own sounds

- Files in `samples/` play by name (`samples/drip.wav` → `s("drip")`; folder `samples/voice/` →
  `s("voice")`, `.n(1)` for the second file). The studio loads them automatically.
- Run `npm run intake` to learn each sound's length, loudness, hits, rough tempo and pitch, and
  get starting recipes (loopAt, slice, chop, speed, begin/end). Then follow `vocab/sounds.md`.
- Ask where each sound came from and record it in `samples/sources.md`.

## 8. Videos

- **Show** view (top right) makes the code big and floats it over a piano-roll of the music.
- **● Record** records the tab's picture plus the studio's own sound (works best in Chrome/Edge;
  pick "This tab"). It saves a .webm to Downloads. Alternative: OBS (obsproject.com).
- Performing live is the fun part: dragging knobs and solo/mute while recording.

## 9. Originality and rights

- Write original music. Don't recreate an existing song's melody or lyrics, and don't imitate a
  specific artist. Genre and mood words are fine ("dreamy house", "glitchy club").
- Remixes of other people's songs are fine for practice. Releasing them needs permission and
  official stems. Say so once, kindly, when it comes up.
- Strudel is AGPL-3.0; this repo is too. Music they make is theirs.

## 10. Repo map

| Path | What |
|---|---|
| `studio/serve.mjs` | the local server (no dependencies; serves the page, live updates, saves) |
| `studio/index.html`, `studio.js`, `studio.css`, `master.js` | the studio page |
| `songs/<slug>/vNNN.js`, `notes.md` | songs, versions, and what was kept |
| `vocab/sounds.md` | everyday words → tested recipes, audition strips, sample/vocal-chop recipes |
| `samples/`, `samples/sources.md` | their own sounds and where they came from |
| `scripts/check.mjs` | `npm run check`: runs songs through Strudel without a browser |
| `scripts/intake.mjs` | `npm run intake`: describes their sounds with numbers |
| `open.sh` | fallback: a strudel.cc link for a song file |

Strudel docs: https://strudel.cc/learn. Function reference: https://strudel.cc/reference.
The Strudel version is pinned in `package.json`; check that a function exists in it before using it
(`npm run check` fails on unknown functions).
