# Compact rhythm words in the Crux library

[Back to the plan](compact-rhythm-words.md)

Each link points to the original line. Read each pair as two alternatives.
The first line is the bracket form. The second is the word.
Long lines show one phrase from the score. The source files now use the words, except for the rhythms under
"Where brackets still help".

## Beethoven and the rhythm library

The [rhythm library](../../examples/libraries/rhythm.crux#L4) calls this figure `knock`.
The [Fifth Symphony reduction](../../examples/reductions/beethoven-fifth.crux#L11) calls it `Knock`.
Keep the musical name. Only its definition changes.

```crux
Knock = <x,o,o,x>
Knock = xoox
```

With `hold` from the library, `[4, 2] . (knock hold |8)` plays 4, 4, 4, 2.
The last note lasts eight units. The library can still change the last act independently.

## Attacks and rests

Follow the pitch cursor in the cello line. Each `x` takes another pitch. Each `o` repeats the last one.

[Bach · Cello Suite, BWV 1007 · Upper](../../examples/reductions/bwv1007.crux#L14)

```crux
Upper = Nug * 9 . <x,o,x,o,o,o,x,o>
Upper = Nug * 9 . xoxoooxo
```

[Bach · BWV 1007 · Inner](../../examples/reductions/bwv1007.crux#L15)

```crux
Inner = [4...7] . <x,o>
Inner = [4...7] . xo
```

[Bach · Musical Offering · Andante](../../examples/reductions/bwv1079-andante.crux#L25)

```crux
Link = 15, [13|5/4], [12,10,13,12] . <x,o,x,r,x,o,x> * |/4
Link = 15, [13|5/4], [12,10,13,12] . xoxrxox * |/4
```

[Bach · Ricercar a 3 · M109](../../examples/reductions/bwv1079-ricercar-a3.crux#L96)

```crux
[11] . <x,r,o,r,o,r> * |/2
[11] . xroror * |/2
```

## Holds in whole units

Count the underscores after each attack. A hold adds time without another attack.

[Twinkle](../../examples/reductions/twinkle.crux#L5)

```crux
Pairs = <x,o,x,o,x,o,x|2>
Pairs = xoxoxox_
```

[Purcell · Z 807](../../examples/reductions/purcell-z807.crux#L20)

```crux
Tap = 0 . <x|3,o,o|2>
Tap = 0 . x__oo_
```

[Satie · Flasques II](../../examples/reductions/satie-flasques-2.crux#L22)

```crux
Last = <x,r,x,r,o,x|2>
Last = xrxrox_
```

[Satie · Answer](../../examples/reductions/satie-flasques-2.crux#L28)

```crux
Answer = (Bell . <x,x,o|2,x|2>) * (Drop \1)
Answer = (Bell . xxo_x_) * (Drop \1)
```

[Scarlatti · K 491](../../examples/reductions/scarlatti-k491.crux#L19)

```crux
Pulse = 0 . <x|4,o|4,o|4>
Pulse = 0 . x___o___o___
```

## Within a beat

In Snap the first attack takes three of four places. Sigh divides the same beat into 2 + 1 + 1.

[Bach · Augmentation canon · Snap](../../examples/reductions/bwv1079-augmentation.crux#L13)

```crux
Snap = <x|3/4,x|/4>
Snap = x__x/
```

[Bach · Canon a 4 · Sigh](../../examples/reductions/bwv1079-canon-a4.crux#L18)

```crux
Sigh = Cell . <x|/2,x|/4,x|/4>
Sigh = Cell . x_xx/
```

[Bach · Canon regium · Down](../../examples/reductions/bwv1079-regium.crux#L20)

```crux
Down = Ladder . (<x|/4,x|3/4>:3, <x|/8>)
Down = Ladder . (xx__/:3, <x|/8>)
```

[Bach · Augmentation canon · Chain](../../examples/reductions/bwv1079-augmentation.crux#L19)

```crux
[1,0,-1] . <x|3/4,o|/4,o|3/4,x|/4,o|3/4,x|/4>
[1,0,-1] . x__o/o__x/o__x/
```

[Bach · Art of Fugue · Canon alla decima](../../examples/bach-aof-canon-decima.keylane.crux#L49)

```crux
[-1, -2, -1] . <x | 1/2, x | 1/2, x, r>
[-1, -2, -1] . xx/xr
```

## Across the beat

Swing spans two units. The first attack fills beat one and the first third of beat two.
The next attack takes the other two thirds. Tail keeps four separate rests when it applies Swing.

[Twelve-bar blues · Swing](../../examples/reductions/blues.crux#L8)

```crux
Swing = <x|4/3,x|2/3>
Swing = x/_x_/
```

[Twelve-bar blues · Tail](../../examples/reductions/blues.crux#L14)

```crux
Tail = [3,0] . (<x,x,o,o,r,r,r,r> . Swing)
Tail = [3,0] . (xxoorrrr . Swing)
```

[Bach · Augmentation canon · Dot](../../examples/reductions/bwv1079-augmentation.crux#L14)

```crux
Dot = <x|5/4,x|/4,x|/4,x|/4>
Dot = x/_xxx/
```

[Bach · Canon a 4 · Dotted](../../examples/reductions/bwv1079-canon-a4.crux#L16)

```crux
Dotted = <x|3/2,x|/2>
Dotted = x/_x/
```

[Bach · Canon a 4 · Head](../../examples/reductions/bwv1079-canon-a4.crux#L22)

```crux
8 . <x|3/2,o|/2>
8 . x/_o/
```

[Ockeghem · Turns](../../examples/reductions/ockeghem-prenez.crux#L31)

```crux
Turn * 2 . <x|/2,x,x|/2>
Turn * 2 . xx/_x/
```

[Satie · Grand Prieur](../../examples/reductions/satie-grand-prieur.crux#L27)

```crux
hold = _ . <x|3/2,r|/2>
hold = _ . x/_r/
```

[Bach · Sonata finale · Figure3](../../examples/bach-bwv1079/15-sonata-allegro-finale.crux#L34)

```crux
Figure3 = ([12, 11, 19] . <x, x | /2, r, x | /2>)
Figure3 = ([12, 11, 19] . x/xr/_x/)
```

[Scarlatti · K 244 · Rise](../../examples/reductions/scarlatti-k244.crux#L38)

```crux
[1...5] . <x|3/2,x|/2,x,x,x>
[1...5] . x/_x/xxx
```

## Where brackets still help

In Steps, a whole beat contains only a hold. In Leap4 both a note and a rest cross beats.
Compare how quickly you can find each onset in the two spellings.

[Bach · Canon a 4 · Steps](../../examples/reductions/bwv1079-canon-a4.crux#L21)

```crux
Steps = [5...7,6] . <x|/2,x|/2,x|5/2,x|/2> * [0,-1]
Steps = [5...7,6] . xx/x/_/_x/ * [0,-1]
```

[Bach · Sonata finale · Leap4](../../examples/bach-bwv1079/15-sonata-allegro-finale.crux#L50)

```crux
Leap4 = [-5, -10]/, ([-14, -17, -14, -12, -12] . <x | /2, x, x | /2, x | 3/2, r, x | /2>)
Leap4 = [-5, -10]/, ([-14, -17, -14, -12, -12] . xx/_x/x/_r/_x/)
```

[Scarlatti · K 491 · chant](../../examples/reductions/scarlatti-k491.crux#L27)

```crux
chant = ($ . <x|2,o|3/2,o|/2>, _):2, _:3, [$|12]
chant = ($ . x/_/o/_o/, _):2, _:3, [$|12]
```
