# Fill and the frame {.new-page}

## Fill

`A : | T` repeats `A` until the result lasts exactly `T`. The pip that crosses the end is shortened. `T` is a number, a fraction, a name, a property read, a curly, or arithmetic in parentheses.

```crux
[0, 2, 4] : | 8          // =>
[0 | 2, 1 | 2] : | 3     // =>
```

## Count, duration and indexes

`A.count` is the number of pips in `A`. `A.duration` is its time, the sum of the absolute values of its timescales. `A.indexes` is the mot of the indices of `A`, `[0...A.count - 1]`.

## The frame

The frame is one span of time that all voices share. `%.duration = N` declares its length, above the first expression. Without it, a host can pass a length (Golden passes a fixed loop), or else the longest voice sets it. `%.duration` reads it, and `A : %` fills `A` to it. A voice or a `_` op can read it only when the program declares it or the host passes it: the longest voice is known too late.

## Frame ops

`%` is a placeholder, like `_`. It has no value of its own. When Crux runs a statement that contains `%`, it runs it once per voice, and each time `%` becomes that voice as a single, flattened mot.

A statement with `%` is a frame op. It adds no voice. It waits until every voice is evaluated, the `_` ops have run, and each voice has been placed in the frame. By then every random choice is made, so `%` is a fixed list of pips.

Placed means that each voice is made exactly as long as the frame: its `!N` offset becomes a leading rest, a short voice gets a rest at the end, and a long voice is cut, with a warning. So every `%` has the same duration. Crux places the voices only when the program declares the frame or has a frame op.

Frame ops are for operations on the whole piece that must keep the voices lined up:

| Crux | Effect |
|---|---|
| `% * [3, 0]` | The whole piece 3 steps up, then as written. |
| `% : 2` | The whole piece twice. |
| `% * [0 \| -1]` | The whole piece backward. |

```crux
[0, 1, 2, 3]     // Voice 1.
!8
[4, 5]           // Voice 2, at 8.
!
% * [3, 0]       // Each voice 3 higher, then as written.
```

The frame is 10, the end of voice 2. Voice 2 enters at 8 and again at 18. The output lasts 20. The right side of a frame op makes its random choices once, for all voices.

`%.duration` is a number, the length of the frame, and `A : %` fills `A` to that length. Neither one is the placeholder.
