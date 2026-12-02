// @title Kaleidoscope Drift
// @note "Deeper and dreamier": 96 BPM instead of 122, E minor chords, a held sub bass instead of acid, soft half-time drums, detuned pads, an "ooh" choir and long reverbs.
// @listen The pad blooms open slowly; drums only arrive at bar 17, so give it a minute.

setcpm(96/4)

// knobs: drag these while it plays
const brightness = slider(1800, 300, 4000)  // murky ... airy
const space = slider(0.95, 0.3, 1)          // close ... endless
const energy = slider(0.2, 0, 0.5)          // still ... shuffling

const chords = "<[e2,b2,d3,f#3,g3] [c2,g2,b2,d3,e3] [b1,g2,b2,d3,f#3] [d2,a2,d3,e3,f#3]>/2"
const roots = "<0 -2 -3 -1>/2"   // chord roots as E-minor scale steps

// tide: pink noise breathing in and out like waves
tide: s("pink").attack(2).release(3)
  .gain(sine.range(.02, .07).slow(8))
  .lpf(sine.range(400, 1800).slow(8)).hpf(200)
  .pan(sine.slow(11)).color("#74c0fc")

// pad: detuned left vs right, blooming open slowly
pad: note(chords)
  .s("sawtooth").attack(2).release(4)
  .jux(x => x.add(note(.1)))
  .lpf(sine.range(300, brightness).slow(32)).lpq(2)
  .room(space).roomsize(10).gain(.22).color("#b197fc")

// choir: a soft "ooh" over the top
choir: note("<[b3,e4] [g3,e4] [f#3,d4] [a3,f#4]>/2")
  .s("sawtooth").vowel("<o u>/8")
  .attack(1.5).release(3)
  .room(space).roomsize(10).gain(.1)
  .mask("<0!8 1!24 0!4 1!28>").color("#f783ac")

// sub: long low notes with a gentle pulse
sub: note("<e1 c1 b0 d1>/2")
  .struct("x ~ ~ x ~ ~ x ~")
  .s("sine").attack(.03).release(.8)
  .lpf(250).gain(.75)
  .mask("<0!8 1!32 0!8 1!16>").color("#4dabf7")
  ._scope()

// arp: slow and sparse, bouncing through echoes
arp: n("{0 2 4 6 9}%8".add(roots))
  .scale("E4:minor")
  .s("triangle").attack(.02).decay(.5).sustain(0)
  .degradeBy(.3)
  .jux(rev)
  .lpf(perlin.range(900, 2600).slow(8))
  .delay(.6).delaytime(.469).delayfeedback(.7)
  .room(.8).roomsize(8).gain(.32)
  .mask("<0!4 1!60>").color("#63e6be")
  ._pianoroll()

// bells: rare, high and very far away
bells: n("{0 4 7 2 9 5 11}%7".add(roots))
  .scale("E5:minor").s("sine").slow(2)
  .decay(1.2).sustain(0)
  .degradeBy(.55).pan(rand)
  .room(.95).roomsize(12).gain(.13).color("#e599f7")

// kick: a soft half-time heartbeat
kick: s("bd ~ ~ ~ ~ ~ [~ bd] ~").bank("RolandTR808")
  .lpf(700).gain(.85)
  .mask("<0!16 1!24 0!8 1!16>").color("#ff6b6b")

// clap: one soft clap, in a big room
clap: s("~ ~ ~ ~ cp ~ ~ ~").bank("RolandTR808")
  .room(.9).roomsize(8).gain(.28)
  .mask("<0!16 1!24 0!8 1!16>").color("#ffa94d")

// shaker: quiet ticking
shaker: s("hh*8").bank("RolandTR808")
  .gain(perlin.range(.3, 1).mul(energy)).lpf(5000)
  .pan(sine.fast(2)).degradeBy(.3)
  .mask("<0!20 1!20 0!8 1!16>").color("#ffd43b")
