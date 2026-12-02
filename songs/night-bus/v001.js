// @title Night Bus
// @note Starter: a warm, late-night groove. Pick it, then tell your agent where to take it.
// @listen Soft keys and a lazy beat from the first second; a glassy melody joins on bar 5.

setcpm(88/4)

// knobs: drag these while it plays
const brightness = slider(1800, 300, 6000)  // dark ... bright
const space = slider(0.45, 0, 1)            // close ... far away
const energy = slider(0.35, 0, 0.8)         // calm ... busy

// heartbeat: a soft, lazy kick
kick: s("bd ~ ~ bd ~ ~ bd ~").bank("RolandTR808")
  .gain(.9).color("#ff6b6b")

// snap: a finger snap on 2 and 4
snap: s("~ cp ~ cp").bank("RolandTR808")
  .gain(.35).room(.3).color("#ffa94d")

// hats: quiet ticking, louder with "energy"
hats: s("hh*8").bank("RolandTR808")
  .gain(energy).pan(sine.fast(2)).color("#ffd43b")

// keys: warm electric-piano chords
keys: note("<[a2,e3,g3,c4] [f2,c3,e3,a3] [d2,a2,c3,f3] [e2,b2,d3,g#3]>")
  .struct("~ x ~ ~ x ~ x ~")
  .s("gm_epiano1").lpf(brightness).room(space).gain(.6)
  .color("#b197fc")

// bass: round, low notes that follow the chords
bass: note("<a1 f1 d1 e1>").struct("x ~ ~ x ~ ~ x ~")
  .s("triangle").lpf(500).decay(.4).sustain(.4).gain(.8)
  .color("#4dabf7")

// melody: a glassy little tune, from bar 5
melody: n("<[0 ~ 2 4] [~ 7 ~ 4] [2 ~ 0 ~] [~ 4 2 ~]>")
  .scale("A4:minor:pentatonic")
  .s("triangle").decay(.3).sustain(0).lpf(brightness)
  .delay(space).delaytime(.255).delayfeedback(.45).room(space)
  .gain(.45).mask("<0!4 1!4>")
  .color("#63e6be")
  ._punchcard()
