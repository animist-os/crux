# Elision

An elision joins two phrases on the note that ends the first and starts the second. That note plays once (14.1).

## One shared pip

`A <> B` plays `A`, then `B` without its first pip. The last pip of `A` and the first pip of `B` must be the same pip.

```crux rows
A = [0...5]
---
A <> A * [0 | -1]
A, A * [0 | -1]
[0, 0, 1] <> [1, 2, 2]
```

If they differ, the run stops with an error at the operator. The error names the first pair that differs, with indices from 0:

```crux error
A = [0...4]
A <> [5, 4]
```

## A width, and the optional forms

`A <n> B` shares `n` pips: the last `n` of `A` and the first `n` of `B`, in order. `<1>` is `<>`. `A <?> B` and `A <n?> B` are the optional forms: when the pips differ, they play `A, B`. A width is one test, so `<2?>` never tries one pip. A side with fewer than `n` pips is a miss.

```crux rows
[0, 1, 2, 3] <3> [1, 2, 3, 4]
[0, 1, 2] <?> [2, 3]
[0, 1] <?> [3, 2]
[0, 1, 2] <2?> [2, 3]
```

The width is a whole number above 0, with no space, sign, point or leading zero: `<3>`, not `< 3>`, `<-1>` or `<1.5>`. Spaces around the operator are free.

## Named elision

`A <Tail> B` shares the pips of the phrase `Tail`. The last pips of `A` and the first pips of `B` must each be the pips of `Tail`, in order. So a phrase with the wrong pitches fails, also when the two sides agree. `Tail` is a closed name for a nonempty mot, or a number, which is one pip. Digits are always a width: `<4>` shares four pips, whatever `4` names.

```crux
T = [1, 2]
[0, 1, 2] <T> [1, 2, 3]    // =>
```

```crux error
T = [1, 3]
[0, 1, 2] <T> [1, 2, 3]
```

The name runs once, after both sides, as a reference written there would. A `?=` name draws again and an `=` name does not, so give the phrase one `=` binding. `<Tail?>` and an expression in the brackets, such as `<T * 2>`, are errors for now.

## The same pip

Two pips are the same when they have the same step, the same diad steps in order, the same tag, a time of the same sign within the time tolerance, and the same key. Two rests of the same time are the same pip. A rest and a note always differ. Keys compare by sound: `[0] k [V]` and `([-4] k [I]) * [4]` are the same key. A pip with a key and a pip with none differ. The shared pip is the pip of `A`.

```crux
[0, 2 | 2] <?> [2, 1]     // The times differ: no join. // =>
[r | 2] <> [r | 2, 0]     // Two rests of one time: a join. // =>
```

## Choices and the frame

The run evaluates each side once, as for the comma. A miss of `<?>` plays the values that the run already has. For a join that holds with a random choice, give both phrases one locked choice:

```crux
Peak = {4, 5}
A = [0...Peak]
B = [Peak...0]
A <> B          // =>
```

An elision cannot work on the frame, because voices could lose different amounts of time:

```crux error
[0, 1]
% <> [1]
```

Join each voice with `_` before it is placed:

```crux
[0, 1, 2]
!
[4, 3]
_ <?> [3, 2]
```

## Precedence {#elision-precedence}

An elision binds below `z` and above the comma (see [Precedence](#precedence)). A chain folds from the left, and each join compares against the result so far. A call stops at the operator: `A nb <> B` is `(A nb) <> B`. Inside a mot a join stands in parentheses: `[(A <> B), 0]`. A user operator can hold one:

```crux
join = _ <> $
[0, 1] join [1, 2]    // =>
```
