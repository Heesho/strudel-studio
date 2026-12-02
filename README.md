# Strudel Studio

Make music with your AI coding agent. **No music or coding experience needed.**

You listen, point and pick. Your agent writes the code. The code plays in your browser,
lights up as it sounds, and makes a great-looking video.

Built on [Strudel](https://strudel.cc), live-coded music in the browser.

## Start (3 steps)

1. **Get it**: download this repo (green **Code** button → Download ZIP, then unzip), or
   `git clone` it.
2. **Open it with your agent**: Claude Code, Codex, Gemini/Antigravity, Cursor… any coding agent.
3. **Paste this to your agent:**

   > Read AGENTS.md and start the studio.

Your agent installs what's needed (it needs [Node.js](https://nodejs.org)), starts the studio and
opens it in your browser. Press **▶ Play**.

Prefer doing it yourself? `npm install`, then `npm start`.

## How it works

- **Pick a starter**: *Night Bus* (late-night, warm), *Sunlit Bounce* (happy, bouncy) or
  *Warehouse Spiral* (dark, hypnotic). Each one makes sound from the first second.
- **Play with the knobs**: every song has three: *brightness*, *space* and *energy*. Drag them
  while it plays.
- **Find out what's what**: each part of the song is a card on the right ("kick", "bass",
  "melody"…). **Solo** one to hear just it, **Mute** it to hear the song without it.
- **Say what you want, in any words**: "darker", "like rain on a window", "the drums are
  boring", "more like a club". Your agent makes a **new version**.
- **Compare and keep**: the studio flips between the old (**A**) and new (**B**) version at the
  same spot in the music. The lines that changed glow. Click **♥ Keep this one** on the one you
  like; your agent builds on it next time. Nothing you liked is ever overwritten.
- **Can't describe a sound?** Ask your agent for options. It plays 3–4 versions of a sound
  one after another, and you just say which number.
- **Use your own sounds**: drop recordings (voice memos, a clap, the rain) into `samples/`.
  Ask your agent to chop them up, play them backwards or turn them into a beat.
- **Make a video**: switch to **Show** (big code over moving visuals) and click **● Record**.

## Buttons

| Button | What it does |
|---|---|
| ▶ Play / ↻ Update | start, or apply your edits (also Ctrl+Enter, or space when not typing) |
| ■ | stop |
| Panic | cut all sound instantly |
| Volume | master volume; a limiter protects your ears from sudden loud changes |
| A / B | flip between two versions (keys **A** and **B**) |
| ♥ Keep this one | remember which version you liked |
| Loop bars | repeat a few bars so you can compare A and B at the same spot |
| Learn / Show | the workspace, or big code over visuals for watching and videos |
| ● Record | record a video of this tab with the studio's sound |

## For the curious

- Songs are plain text files: `songs/<song>/v001.js`, `v002.js`…
- `npm run check` runs every song through Strudel and reports what each part does (your agent
  uses it because it can't hear).
- `npm run intake` describes your own sounds in numbers for the same reason.
- `vocab/sounds.md` maps everyday words like "glassy" and "underwater" to sounds.
- No Node? `./open.sh songs/night-bus/v001.js` prints a strudel.cc link instead.

## Rights

Make original music. Remixing other people's songs is fine for practice, but releasing them
needs their permission. Note where your own sounds came from in `samples/sources.md`.

Strudel is free software under the AGPL-3.0, and so is this repo ([LICENSE](LICENSE)). The music
you make is yours.
