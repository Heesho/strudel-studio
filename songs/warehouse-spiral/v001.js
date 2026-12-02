// @title Warehouse Spiral
// @note Starter: dark, hypnotic and driving. Pick it, then tell your agent where to take it.
// @listen A pounding kick and a squelchy 3-note loop that keeps slipping against the beat.

setcpm(128/4)

// knobs: drag these while it plays
const brightness = slider(900, 200, 4000)   // murky ... squelchy
const space = slider(0.3, 0, 1)             // tight ... echoing
const energy = slider(0.45, 0, 0.9)         // sparse ... relentless

// kick: heavy four on the floor
kick: s("bd*4").bank("RolandTR909").gain(1).shape(.2)
  .color("#ff6b6b")

// rumble: dark low notes between the kicks
rumble: note("a0").struct("~ x x ~ ~ x x ~")
  .s("sawtooth").lpf(220).decay(.12).sustain(0).gain(.6)
  .color("#4dabf7")

// hats: 16ths with accents, louder with "energy"
hats: s("hh*16").bank("RolandTR909")
  .gain(energy.mul("<1 .6 .8 .6>*4")).hpf(6000)
  .color("#ffd43b")

// clap: one big clap on 2 and 4, in a dark room
clap: s("~ cp ~ cp").bank("RolandTR909").gain(.45)
  .room(space).roomsize(4).color("#ffa94d")

// spiral: a 3-note figure in a 16-step loop, so it lands in a new place every bar
spiral: n("{0 3 7}%16").scale("A2:minor")
  .s("sawtooth").lpf(brightness).lpq(12)
  .decay(.12).sustain(0).gain(.55)
  .delay(space).delaytime(.35).delayfeedback(.4)
  .color("#da77f2")
  ._punchcard()

// ride: a metallic shimmer from bar 5
ride: s("~ rd ~ rd").bank("RolandTR909").gain(.25)
  .mask("<0!4 1!4>").color("#e9ecef")
