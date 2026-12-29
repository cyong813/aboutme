// "Huddle", a little snow waltz. Paste this whole file into https://strudel.cc and press play.
// One cycle is one bar of three beats. The tune is 16 bars, 32 seconds.
// Uses only built-in synth sounds, so there are no samples to license.
setcps(0.5)

// 1. Music box: always playing
const box = note(`<
  [b4 ~ d5 g5 ~ ~] [f#5 ~ e5 b4 ~ ~] [c5 ~ e5 g5 ~ e5] [d5 ~ ~ a4 ~ ~]
  [b4 ~ d5 g5 ~ ~] [f#5 ~ a5 f#5 ~ d5] [e5 ~ g5 e5 ~ c5] [d5 ~ ~ ~ a4 ~]
  [g5 ~ ~ b5 ~ ~] [a5 ~ f#5 d5 ~ ~] [e5 ~ g5 c6 ~ b5] [g5 ~ ~ d5 ~ ~]
  [c5 ~ e5 a5 ~ g5] [f#5 ~ e5 d5 ~ a4] [b4 ~ d5 g5 ~ ~] [~ ~ d5 ~ b4 ~]
>`)
  .s("sine").fm(0.4).fmh(4).fmdecay(0.12).fmsustain(0) // fm is the "ting": higher is brighter
  .attack(0.012).decay(1.5).sustain(0).release(0.4)
  .velocity("0.9 0.7 0.78 0.85 0.7 0.74").gain(0.4)
  .lpf(3200).room(0.55).roomsize(5)

// 2. Waltz: a low note, then two soft chords
const waltz = stack(
  note("<g2 e2 c3 d3 g2 b2 c3 d3 e3 b2 c3 b2 a2 d3 g2 g2>")
    .s("triangle").lpf(420).attack(0.02).decay(1.4).sustain(0).release(0.2).gain(0.75),
  note(`<
    [d4,f#4,b4] [d4,g4,b4] [e4,g4,b4] [d4,f#4,a4] [d4,f#4,b4] [d4,f#4,a4] [e4,g4,b4] [d4,g4,a4]
    [d4,g4,b4] [d4,f#4,a4] [e4,g4,b4] [d4,g4,b4] [c4,e4,g4] [c4,f#4,a4] [d4,f#4,b4] [d4,g4,b4]
  >`).struct("~ x x")
    .s("triangle").lpf(1100).attack(0.01).decay(0.38).sustain(0).release(0.1).gain(0.13)
).room(0.3).roomsize(3)

// 3. Warmth: long, quiet chords
const warmth = note(`<
  [g3,d4,f#4] [g3,b3,e4] [g3,c4,e4] [f#3,a3,d4] [g3,b3,f#4] [f#3,b3,d4] [g3,c4,e4] [g3,a3,d4]
  [g3,b3,e4] [f#3,b3,d4] [g3,c4,e4] [g3,b3,d4] [a3,c4,e4] [f#3,c4,d4] [g3,b3,f#4] [g3,b3,d4]
>`)
  .s("sawtooth").lpf(620).attack(0.5).decay(0.4).sustain(0.7).release(0.9).gain(0.17)
  .room(0.6).roomsize(6)

// 4. Whistle: a slow second voice under the tune
const whistle = note("<b4 g4 g4 f#4 g4 f#4 e4 a4 b4 a4 g4 b4 e4 f#4 g4 g4>")
  .s("sine").vib(4.5).vibmod(0.09)
  .attack(0.18).decay(0.3).sustain(0.8).release(0.5).gain(0.2)
  .room(0.55).roomsize(5)

// 5. Snowlight: tiny high bells between the beats
const snowlight = stack(
  note(`<
    [~ d6 ~ g6 ~ b6] [~ e6 ~ g6 ~ b6] [~ e6 ~ g6 ~ c7] [~ d6 ~ f#6 ~ a6]
    [~ d6 ~ g6 ~ b6] [~ d6 ~ f#6 ~ b6] [~ e6 ~ g6 ~ c7] [~ d6 ~ g6 ~ a6]
    [~ e6 ~ g6 ~ b6] [~ d6 ~ f#6 ~ b6] [~ e6 ~ g6 ~ c7] [~ d6 ~ g6 ~ b6]
    [~ e6 ~ a6 ~ c7] [~ d6 ~ f#6 ~ c7] [~ d6 ~ g6 ~ b6] [~ d6 ~ g6 ~ d7]
  >`).s("sine").attack(0.002).decay(0.5).sustain(0).release(0.2).gain(0.25)
    .pan("0.35 0.65 0.3 0.7 0.4 0.6"),
  s("white*3").hpf(7500).attack(0.005).decay(0.05).sustain(0).velocity("0.6 1 0.8").gain(0.05)
).delay(0.3).delaytime(1 / 3).delayfeedback(0.35).room(0.5).roomsize(5)

stack(box, waltz, warmth, whistle, snowlight)
