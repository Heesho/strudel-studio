# Sound guide: everyday words → Strudel recipes

This file is mainly for the agent. People describe sound with everyday words ("glassy",
"underwater", "crunchy", "like rain on a window"), not synth terms. Map their words to the
recipes below, make 2–4 candidates, and **let them pick by ear**. Never ask them to choose a
parameter ("want more lpq?").

Words don't mean the same thing for every instrument ("bright" drums ≠ "bright" pad), so treat each
mapping as a starting point for candidates, not a rule. Every recipe here passes
`npm run check`. Sound names come from Strudel's built-in sets; if you use a name not listed here,
run the check to make sure it exists.

## The three directions that work for almost everyone

Research on how non-musicians describe sound keeps finding the same three axes. Use them first:

| They say | Usually means | Try |
|---|---|---|
| bright, sparkly, airy ↔ dark, murky, muffled | how much high end | `.lpf(…)` up or down (300 dark … 8000 bright), `.hpf(…)` to thin out |
| smooth, soft, clean ↔ rough, crunchy, gritty, dirty | distortion / noise | `.shape(.2–.6)`, `.crush(4–8)`, `.coarse(4–16)`, `.distort(.5)` |
| heavy, big, fat, deep ↔ thin, small, light | low end and weight | lower octave, `.gain`, `.lpf` down, add a `sine` sub layer |

## More words

| They say | Try |
|---|---|
| far away, dreamy, spacey, big room | `.room(.6–.95).roomsize(4–10)`, `.delay(.4–.7).delayfeedback(.5–.7)`, slower `.attack(.5–2)` |
| close, dry, tight, punchy | `.room(0)`, shorter `.decay(.1)`, `.sustain(0)`, a little `.shape(.2)` |
| underwater, muffled, through a wall | `.lpf(300–600)`, big `.room`, slow wobble `.lpf(sine.range(300,700).slow(4))` |
| glassy, crystal, icy | high register, `s("sine")` or `s("triangle")` with `.fm(2–6).fmh(3)` or `.fmh(5)`, short decay, echo |
| warm, cozy, vintage | `gm_epiano1` / sawtooth with `.lpf(800–1500)`, a touch of `.shape(.1)`, small room |
| wide, swirly, surrounding | `.jux(rev)`, `.jux(x => x.add(note(.1)))` (detune), `.pan(sine.slow(4))`, `.phaser(.5)` |
| wobbly, wobble, wub | `.lpf(sine.range(200, 2000).fast(2))` (faster = wobblier), `.vib(4).vibmod(.2)` |
| busy, energetic, more going on ↔ calm, sparse, chill | more steps (`hh*16`), `.ply(2)`, `.off(1/8, …)` ↔ `.degradeBy(.3–.6)`, fewer steps, `.slow(2)` |
| bouncy, groovy, swing | `.swingBy(1/3, 4)`, octave-jumping bass `"c2 c3"`, offbeat chords `.struct("~ x ~ x")` |
| wonky, drunk, loose | `.late(rand.range(0, .02))`, `.nudge` / tiny random timing, `.speed(rand.range(.95, 1.05))` on samples |
| glitchy, stuttery, broken | `.ply("<1 2 1 [1 4]>")`, `.sometimesBy(.2, x => x.speed(2))`, `.chop(8)` with `.degradeBy(.2)`, `.crush(5)` |
| trippy, hypnotic | loops of 3, 5 or 7 over 4: `n("{0 2 4 6 7}%16")`; `.jux(rev)`; `.off(1/8, x => x.add(note(12)))`; slow LFOs everywhere |
| happy, sunny | major scale (`C:major`), higher register, plucky, bouncy bass |
| sad, moody, night | minor (`A:minor`), slower, softer drums, more room |
| tense, dark, scary | `E:phrygian`, low drones, `.lpq(10+)` resonance, dissonant pairs |
| build-up, rising | `.lpf(saw.range(300, 6000).slow(8))` (opens over 8 bars), `.ply` growing, add hats layer by layer with `.mask` |
| drop | everything back in at once after a few bars of silence/filter: `.mask("<1!8 0!2 1!8>")` patterns per layer |

Tempo feel: calm 70–95, groove 95–115, dance 118–128, fast 130–175. Set it with `setcpm(BPM/4)`.

## Recipes by family

Copy a line, rename the layer, then adjust. Layer names: lowercase, one word, unique.

### Drums
```js
// four on the floor (club)
drums: s("bd*4, ~ cp ~ cp, [~ hh]*4").bank("RolandTR909")
// lazy, late-night
drums: s("bd ~ ~ bd ~ ~ bd ~, ~ cp ~ cp").bank("RolandTR808")
// breakbeat
drums: s("bd ~ ~ bd ~ ~ sd ~, ~ ~ sd ~ ~ bd sd ~, hh*8").bank("RolandTR707")
// lo-fi, crunchy
drums: s("bd ~ sd ~, hh*8").bank("RolandTR808").crush(6).lpf(3000)
// glitchy club drums: stutters that come and go
drums: s("bd*4, hh*16").bank("RolandTR909").ply("<1 1 2 [1 4]>").degradeBy(.15)
```

### Bass
```js
// deep sub: felt more than heard
bass: note("<c1 a0 f0 g0>").struct("x ~ ~ x ~ ~ x ~").s("sine").lpf(200).gain(.8)
// acid: squelchy, the filter is the fun part
bass: n("0 ~ 0 [3 0] ~ 0 [7 5] ~").scale("C1:minor").s("sawtooth").decay(.18).sustain(0).lpf(1200).lpq(14).shape(.3)
// wobble
bass: note("<c1 c1 g0 a#0>").s("sawtooth").lpf(sine.range(200, 1800).fast(2)).lpq(8).gain(.6)
// bouncy octave bass
bass: note("<[c2 c3]*4 [a1 a2]*4>").s("sawtooth").lpf(900).decay(.15).sustain(0)
```

### Chords and pads
```js
// warm pad
pad: note("<[c3,e3,g3,b3] [a2,c3,e3,g3]>").s("sawtooth").attack(1).release(2).lpf(1200).room(.8).gain(.25)
// electric piano
keys: note("<[c3,e3,g3,b3] [a2,c3,e3,g3]>").struct("~ x ~ ~ x ~ x ~").s("gm_epiano1").gain(.6)
// organ
organ: note("<[c3,g3,c4] [a2,e3,a3]>").s("gm_drawbar_organ").gain(.4)
// soft choir "ooh"
choir: note("<[e3,b3] [c3,g3]>").s("sawtooth").vowel("o").attack(1).release(2).room(.9).gain(.12)
// dreamy wide pad (detuned left vs right)
pad: note("<[c3,e3,g3] [a2,c3,e3]>").s("sawtooth").jux(x => x.add(note(.1))).attack(2).release(4).lpf(900).room(.95).gain(.2)
```

### Melodies and leads
```js
// glassy bell
lead: n("0 2 4 7").scale("C5:major").s("sine").fm(4).fmh(3).decay(.4).sustain(0).delay(.4)
// marimba
lead: n("0 2 4 7").scale("C4:major").s("gm_marimba")
// music box
lead: n("0 4 2 7").scale("C5:major").s("gm_music_box").room(.5)
// piano
lead: n("0 2 4 7").scale("C4:minor").s("piano")
// flute
lead: n("0 ~ 2 4").scale("C5:minor:pentatonic").s("gm_flute").room(.4)
// plucky synth
lead: n("0 2 4 7").scale("C4:minor").s("triangle").decay(.2).sustain(0)
// supersaw (big, trance-like)
lead: n("0 2 4 7").scale("C4:minor").s("supersaw").lpf(3000).gain(.3)
```

### Textures
```js
// ocean / tide: pink noise breathing in and out
tide: s("pink").attack(2).release(3).gain(sine.range(.02, .07).slow(8)).lpf(1200)
// vinyl crackle
dust: s("crackle*4").gain(.1)
// a drone
drone: note("c2").s("sawtooth").lpf(400).attack(2).release(4).room(.9).gain(.2)
```

## Audition strips: when words aren't enough

When someone says something fuzzy ("make the melody more… glassy?"), don't guess once. Write
2–4 candidate **layers** in one new version, each playing in turn for 2 bars, with plain names
and comments. In the studio each one gets its own card, so they can solo the one they like.

```js
// glassy: sine bell, bright and pingy
glassy: n("0 2 4 7").scale("C5:major").s("sine").fm(4).fmh(3).decay(.4).sustain(0)
  .mask("<1 1 0 0 0 0 0 0>")
// musicbox: a tiny wind-up music box
musicbox: n("0 2 4 7").scale("C5:major").s("gm_music_box")
  .mask("<0 0 1 1 0 0 0 0>")
// soft: a soft triangle, rounder and warmer
soft: n("0 2 4 7").scale("C5:major").s("triangle").decay(.3).sustain(0).lpf(2000)
  .mask("<0 0 0 0 1 1 0 0>")
// crystal: high and far away, with echoes
crystal: n("0 2 4 7").scale("C6:major").s("sine").decay(.6).sustain(0).delay(.6).room(.8)
  .mask("<0 0 0 0 0 0 1 1>")
```

Put the order in `// @listen` ("1–2 glassy, 3–4 music box, 5–6 soft, 7–8 crystal; solo a card to
hear one alone"). When they pick, make the next version with only that one.

## Your own sounds (samples)

Anything in `samples/` is playable by name: `samples/drip.wav` → `s("drip")`;
a folder `samples/voice/` → `s("voice")`, and `n(0)`, `n(1)`… picks the file. Run
`npm run intake` to see each file's length, loudness, hits and rough tempo. You can't hear them,
so use those numbers to choose a recipe.

```js
// one-shot (a hit): play it in a rhythm
hit: s("drip*4").speed("<1 1.5 .75 2>")
// loop: stretch it to fit 2 bars exactly (this changes its pitch)
loop: s("myloop").loopAt(2).cut(1)
// chop: cut into 8 pieces and play them in order (good for long recordings)
chops: s("myloop").loopAt(2).chop(8)
// backwards and lower: instant dreamy texture
haze: s("drip").speed(-.5).room(.9).gain(.6)
// just part of it: begin/end are 0..1 of the file
part: s("myloop").begin(.25).end(.5)
// granular-ish smear
smear: s("myloop").striate(16).slow(4).room(.6)
```

### Vocal chops (remix style)
Cut a vocal into slices and replay the slices in a new rhythm. `slice(16, …)` picks which of 16
pieces plays on each step; `splice` does the same but stretches each piece to fill its step.

```js
// vocal: 16 slices, replayed in a new order with stutters
vocal: s("voice").slice(16, "0 ~ 3 [3 3] ~ 7 12 ~").cut(1).gain(.9)
// vocal stretched to the step, pitched up an octave every 4th bar
vocal: s("voice").splice(8, "0 1 [2 2] 3 ~ 5 6 [7 0]").speed("<1 1 1 2>").cut(1)
// stutter build: more repeats as it goes
vocal: s("voice").slice(16, "4").ply("<1 2 4 8>").cut(1)
// reversed vocal swell into the drop
swell: s("voice").speed(-1).begin(.5).room(.8).lpf(saw.range(500, 8000).slow(4))
```

Remixing someone else's song is fine for practice on your own computer. **Releasing** it needs
permission and their official stems. Original vocals (record your own) are always safe.
Write where each sound came from in `samples/sources.md`.
