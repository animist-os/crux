# Elaboration {.new-page}

Three postfix operators elaborate a line the way a Schenkerian reading does: the dots fill leaps with passing steps, and `d` and `a` move the boundary between two notes. With `@` and a range, each acts on one place only.

## Passing steps

`A ...` is a postfix operator that operates on the mot preceding it, filling each leap between neighbouring pips with steps of 1 toward the next pip. Time is not divided: each new pip lasts as long as the pip before it, so the mot gets longer. Rests are not filled across.

```crux
[0, 1, 4, 3] ... // =>
[0 | 2, 3] ... // =>
[0, 1, 4, 1] @ [@1...2 ...]      // Only the leap from pip 1 to pip 2. // =>
```

## Delay and anticipation

`A d n` delays: each boundary between two pips moves later, and the pip after it keeps 1/2^n of its time. `A a n` anticipates: each boundary moves earlier, and the pip before it keeps 1/2^n of its time. `n` is 1 if left off, 0 changes nothing, and the total time stays the same. `n` is a number, a fraction, a name, a curly, or arithmetic in parentheses. Every boundary is worked out from the durations before the operator.

```crux
[0, 1, 2, 3] @ [@0...1 d]       // =>
[0, 1, 2, 3] @ [@0...1 d 2]     // =>
[0, 1, 2, 3] @ [@0...1 a]       // =>
[0, 1, 2, 3] @ [@0...1 a 2]     // =>
[0, 1, 2, 3] d                  // =>
```

An `@` entry hands its operators only the target, so the target of `d` or `a` is a range of two pips: `@0...1 d` delays pip 1. `@1 d` is an error that names the range to write. A rest is a pip like any other. `% ...`, `% d` and `% a` are errors.

```crux
[r, 0] d     // =>
```

A name right after `d` or `a` is its `n`. To call a user operator after them, use parentheses: `(A d) nb`, not `A d nb`.

## Nesting {.new-page}

A nested mot on the right of `.` elaborates a note in place: the note becomes a figure. With `/`, the figure takes the time of the note, so the line keeps its length.

```crux
[0, 2, 4] . [[0, 1, 0]/]          // A neighbour figure on every note. // =>
[0, 2, 4] . [0, [1, 0]/, 0]       // An appoggiatura on the second note only. // =>
[0, 2, 4] @ [@1 * [0, 1, 0]/]     // The same idea, by index. // =>
```

An elaboration can be elaborated again. Each level is one line, and each level keeps the time of the level before it:

```crux
line = [4 | 2, 2 | 2, 0 | 4]      // The background: a descent.
mid = line . [[1, 0]/]            // Each note takes an appoggiatura.
mid . [0, [0, -1, 0 | 2]/]        // Each resolution takes a lower mordent. // =>
```

The ornaments of `ornaments.crux` are defined this way: `turn = _ . [[1, 0, -1, 0]/]`.
