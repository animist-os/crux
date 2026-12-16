# Elision {.new-page}

An elision happens when the ending of one phrase is identical to the beginning of the next phrase. In this case, the repetition is eliminated, and the remaining material serves both purposes at once. Most often an elision is only a single pip, but it can be a longer sequence.

## One shared pip

Assuming the last pip of mot `A` is the same as the first pip of mot `B`, then `A <> B` plays `A`, then `B` without its first pip.

```crux rows
A = [0...5]
---
A <> A * [0 | -1]
A, A * [0 | -1]
[0, 0, 1] <> [1, 2, 2]
```

## A width, and the optional forms

`A <n> B` shares `n` pips: the last `n` of `A` and the first `n` of `B`, in order. `<1>` is `<>`. `A <?> B` and `A <n?> B` are the optional forms: when the pips differ, they play `A, B`. A width is one test, so `<2?>` never tries one pip. A side with fewer than `n` pips is a miss.

```crux rows
[0, 1, 2, 3] <3> [1, 2, 3, 4]
[0, 1, 2] <?> [2, 3]
[0, 1] <?> [3, 2]
[0, 1, 2] <2?> [2, 3]
```

## Named elision

`A <Tail> B` shares the pips of the phrase `Tail`. The last pips of `A` and the first pips of `B` must each be the pips of `Tail`, in order.

```crux
T = [1, 2]
[0, 1, 2] <T> [1, 2, 3]    // =>
```
