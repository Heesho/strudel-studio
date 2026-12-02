// @title Kaleidoscope Drift
// @note The first jam: trippy. Loops of 5, 7 and 3 steps drift against the 4/4 beat.
// @listen The arp never repeats the same way twice; the acid bass filter opens over 16 bars.

setcpm(122/4)

// knobs: drag these while it plays
const brightness = slider(3200, 300, 6000)  // closed ... wide-open acid
const space = slider(0.5, 0, 1)             // dry ... echoing
const energy = slider(0.5, 0, 0.9)          // sparse ... busy hats

// kick: drops out for the intro and a breakdown
kick: s("bd*4").bank("RolandTR909").gain(.95)
  .mask("<0!4 1!20 0!8 1!32>").color("#ff6b6b")

// hats: 16ths wandering around the stereo field
hats: s("hh*16").bank("RolandTR909")
  .gain(perlin.range(.15, .5).mul(energy.mul(2))).pan(sine.fast(3))
  .degradeBy(.25).hpf(7000)
  .mask("<0!2 1!62>").color("#ffd43b")

// openhat: on the offbeat
openhat: s("~ oh ~ oh").bank("RolandTR909").gain(.35)
  .mask("<0!8 1!16 0!8 1!32>").color("#fff3bf")

// rims: 5 hits spread over 8 steps, rotating every bar, smeared by echo
rims: s("rim(5,8,<0 2 3>)").bank("RolandTR808")
  .gain(.5).room(.4).delay(space.mul(.8)).delaytime(.367).delayfeedback(.55)
  .pan(sine.slow(5)).color("#ffa94d")

// acid: squelchy bass, the filter sweeps open and closed
acid: n("0 ~ 0 [3 0] ~ 0 [7 5] ~")
  .scale("<E1:phrygian!3 C1:lydian>")
  .s("sawtooth").decay(.18).sustain(0)
  .lpf(sine.range(300, brightness).slow(16)).lpq(16)
  .shape(.35).gain(.7)
  .mask("<0!4 1!60>").color("#4dabf7")
  ._scope()

// arp: the kaleidoscope, 5 notes stretched over 16 steps, mirrored left/right
arp: n("{0 2 4 6 7}%16".add("<0 -2 3 1>"))
  .scale("E4:phrygian")
  .s("triangle").decay(.12).sustain(0)
  .fm(sine.range(0, 5).slow(32)).fmh(1.5)
  .off(1/8, x => x.add(note(12)).gain(.25))
  .jux(rev)
  .lpf(perlin.range(900, 6000).slow(4))
  .delay(space).delaytime(.367).delayfeedback(.6)
  .room(.5).gain(.45).color("#63e6be")
  ._pianoroll()

// bells: a 7-step sparkle that drifts against everything
bells: n("{0 4 2 6 3 7 5}%7".sub("<0 1>"))
  .scale("E5:phrygian").s("sine")
  .decay(.3).sustain(0).gain(.22)
  .degradeBy(.4).pan(rand)
  .room(.9).roomsize(6)
  .mask("<0!12 1!12 0!8 1!32>").color("#e599f7")

// pad: slow chords with a phaser swirl
pad: note("<[e2,b2,e3,g3] [c2,g2,e3,b3] [d2,a2,f#3,c4] [e2,b2,d3,f3]>/2")
  .s("sawtooth").attack(1.2).release(2.5)
  .lpf(sine.range(350, 1400).slow(24)).lpq(4)
  .phaser(.6).phaserdepth(.8)
  .room(.9).roomsize(8).gain(.28).color("#b197fc")
