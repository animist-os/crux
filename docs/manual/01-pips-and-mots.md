# Pips and mots

## The pip

A pip gives a displacement from a reference pitch, measured in scale steps. It contains a timescale as a second value, separated by the `|` character. This can be omitted to represent the default value of `1`. The timescale multiplies the host's unit duration.

| Pip | Meaning |
|---|---|
| `2` | Two steps up spanning one unit of duration. |
| `-1 \| 2` | One step down for two units. |
| `2 \| 1/2` | Two steps up for half a unit. |
| `r \| 2` | Rest for two units. |
| `\| 2` | Step 0 for two units. On the right of `*` it changes durations only. |
| `0 & 2 & 4 \| /2` | Reference, two steps up, and four steps up, together for one half unit. |

## The mot

A mot is an ordered sequence of non-overlapping pips. Successive durations determine onset times.

The rendering environment declares a reference "tonic" or root pitch and a "regime" which determines how many scale steps appear within an octave. With these declared, any mot can be expressed in standard notation. For example, take C3 as the root, the major scale as the regime, and a quarter note as the time unit:

```crux staff
[0, 1, 2, 3, 2]
```

## Nesting

A nested mot expands in place. Postfix `/` scales the total time of a mot to one unit: for a nested mot, one unit of the parent mot.

```crux rows durations
[0, [2, 4], 1]
[0, [2, 4]/, 1]
```

## Ranges

Within a mot, `a...b` counts by ones from `a`, and gives `b` when the count lands on it. `a..b` leaves the ends out. Every pip of a range has timescale 1. A range takes no `|`: to give its pips another duration, write `[0...3] * [0 | /2]`.

```crux rows
[0...3]
[0..3]
[0...3...-2]
[0...3] * [0 | /2]
```
