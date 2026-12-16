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

`%` is a lazy placeholder for the whole piece (program). `%.duration = N` is a way to declare its length. When used this way, it should be placed above the first expression in the program. In the absence of that definition, the longest voice sets it. `%.duration` reads it, and `A : %` fills `A` to fit it by repeating `A` (truncating as needed). A voice or a `_` op can read it only when the program declares it.

## Frame ops

`%` is a placeholder, like `_`. It has no value of its own. When Crux runs a statement that contains `%`, it runs it once per voice, and each time `%` becomes that voice as a single, flattened mot.

A statement with `%` is a frame op. It adds no voice. It waits until every voice is evaluated, the `_` ops have run, and each voice has been placed in the frame. By then every random choice is made, so `%` is a fixed list of pips.

Placed means that each voice is made exactly as long as the frame: its `!N` offset becomes a leading rest, a short voice gets a rest at the end, and a long voice is cut, with a warning. So every `%` has the same duration. Crux places the voices only when the program declares the frame or has a frame op.

Frame ops are for operations on the whole piece that must keep the voices lined up: {.new-page}


| Crux | Effect |
|---|---|
| `% * [3, 0]` | The whole piece 3 steps up, then as written. |
| `% : 2` | The whole piece twice. |
| `% * [0 \| -1]` | The whole piece backward. |

```crux
// #loop auto
[0, 1, 2, 3]     // Voice 1.
!8
[4, 5]           // Voice 2, at 8.
!
% * [3, 0]       // Each voice 3 higher, then as written.
```

In the above, notice the use of `// #loop auto`. In Golden the duration of the frame can be set by the panel, which may prevent these frame ops from working as expected. `auto` means Golden just lets Crux do its normal business of setting `%.duration` from the longest voice.
