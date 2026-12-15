# Elaboration {.new-page}

Four postfix operators elaborate a line the way a Schenkerian reading does: the dots fill leaps with passing steps, and `d` and `a` move the boundary between two notes. With `@` and a range, each acts on one place only.

## Passing steps

`A ...` fills each leap between neighbouring pips with steps of 1 toward the next pip. `A ..` gives only those steps, without the pips of `A`. Time is not divided: each new pip lasts as long as the pip before it, so the mot gets longer. Rests are not filled across. These are the range forms `a...b` and `a..b`, on a mot that exists.

```crux
[0, 1, 4, 3] ...                 // =>
[0, 4, 1] ..                     // =>
[0 | 2, 3] ...                   // =>
[0, 1, 4, 3] @ [@1...2 ...]      // Only the leap from pip 1 to pip 2. // =>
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
