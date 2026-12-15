# Fill and the frame {.new-page}

## Fill

`A : | T` repeats `A` until the result lasts exactly `T`. The pip that crosses the end is shortened. `T` is a number, a fraction, a name, a property read, a curly, or arithmetic in parentheses.

```crux
[0, 2, 4] : | 8          // =>
[0 | 2, 1 | 2] : | 3     // =>
```

## Count, duration and indexes

`A.count` is the number of pips in `A`. `A.duration` is its time, the sum of the absolute values of its timescales. `A.indexes` is the mot of the indices of `A`, `[0...A.count - 1]`.

```crux
A = [0 | 2, 1 | -3]
[A.count, A.duration]    // =>
A.indexes                // =>
```

## The frame

The frame is one span of time that all voices share. `%.duration = N` declares its length, above the first expression. Without it, a host can pass a length (Golden passes a fixed loop), or else the longest voice sets it. `%.duration` reads it, and `A : %` fills `A` to it. A voice or a `_` op can read it only when the program declares it or the host passes it: the longest voice is known too late.

When the program declares the frame or has a frame op, Crux places every voice in it. The offset becomes a leading rest, a short voice gets a rest at its end, and a long voice is cut, with a warning.

## Frame ops

A statement with a free `%` is a frame op: a `%` written in it, or in an open name that it uses. `%.duration` and `A : %` read a number, and are not holes. A frame op runs on each placed voice, after the `_` ops. Since 14.0, `%` can stand where any operand can, also on the right. On the left of an operator, these work on `%`: the binary `*` `^` `>` and the comma, and the postfix `: N`, `: | T`, `: %`, `/` and `t`. So all voices keep one length. The rest of the op makes its random choices once for all voices.

```crux
[0, 1, 2, 3]     // Voice 1.
!8
[4, 5]           // Voice 2, at 8.
!
% * [3, 0]       // Each voice 3 higher, then as written.
```

The frame is 10, the end of voice 2. Voice 2 enters at 8 and again at 18. The output lasts 20. With `_ * [3, 0]` the program runs as before 12.0, and nothing is padded.
