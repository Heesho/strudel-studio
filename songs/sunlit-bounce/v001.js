// @title Sunlit Bounce
// @note Starter: bright, bouncy and happy. Pick it, then tell your agent where to take it.
// @listen A bouncing bass and offbeat chords straight away; the marimba tune answers every bar.

setcpm(118/4)

// knobs: drag these while it plays
const brightness = slider(3000, 400, 9000)  // dull ... sparkly
const space = slider(0.25, 0, 1)            // close ... far away
const energy = slider(0.5, 0, 0.9)          // relaxed ... busy

// kick: four on the floor
kick: s("bd*4").bank("RolandTR909").gain(.95)
  .color("#ff6b6b")

// clap: on 2 and 4
clap: s("~ cp ~ cp").bank("RolandTR909").gain(.5).room(.2)
  .color("#ffa94d")

// shaker: offbeat open hats plus ticking, busier with "energy"
shaker: s("[~ oh]*4, hh*16").bank("RolandTR909")
  .gain(energy).degradeBy(.2).color("#ffd43b")

// bass: jumps between low and high octave
bass: note("<[c2 c3]*4 [a1 a2]*4 [f1 f2]*4 [g1 g2]*4>")
  .s("sawtooth").lpf(900).lpq(6).decay(.15).sustain(0).gain(.7)
  .color("#4dabf7")

// stabs: short chords on the offbeat
stabs: note("<[c4,e4,g4] [a3,c4,e4] [f3,a3,c4] [g3,b3,d4]>")
  .struct("~ x ~ x ~ x ~ x")
  .s("square").lpf(brightness).decay(.12).sustain(0)
  .room(space).gain(.3).color("#b197fc")

// marimba: the happy tune
marimba: n("<[0 2 4 7] [4 2 ~ 0] [5 4 2 4] [~ 7 9 7]>")
  .scale("C5:major")
  .s("gm_marimba").delay(space).delaytime(.19).delayfeedback(.3)
  .gain(.6).color("#63e6be")
  ._punchcard()
