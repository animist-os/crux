# User operators {.new-page}

You can define your own operators. In a definition, `_` stands for what is written on the left of the operator, and `$` for what is written on its right.

```crux
nb = _ * [0, 1, 0]       // A neighbour figure: up a step and back.
[0, 2] nb                // =>
```

```crux
tr = _, _ * $            // Play it, then again $ steps higher.
[0, 1, 2] tr 4           // =>
```

The name of an operator has two or more characters, with a space before it. An operator with no `$` in its definition, such as `nb`, takes nothing on its right.

## Examples

```crux
long = _ @ [@-1 * $]     // Scale the last note by $.
[0, 2, 4] long |3        // =>
```

```crux
pal = _, _ rev           // A palindrome.
[0, 1, 2] pal            // =>
```

```crux
seq = _ * [0...$ - 1]    // A sequence on $ steps, each one step higher.
[0, 2] seq 3             // =>
```

```crux
fit = _ : | $.duration   // Repeat the left to the time of the right.
[0, 1] fit [3 | 2, 2]    // =>
```

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])    // Windows of $ pips.
[0...4] win 3            // =>
```

`_.count`, `_.duration` and `_.indexes` measure the left side, and `$.count`, `$.duration` and `$.indexes` the right side.


## Random choices

With `=` every use of the operator makes the same choices. With `?=` every use chooses again.

```crux
same = _ * [{0...9}]
new ?= _ * [{0...9}]
[0] same, [0] same       // =>
[0] new, [0] new         // =>
```

## More

The appendix has more [examples](#appendix-examples) and a set of [operators for a prelude](#operators-for-a-prelude). A score can load operators from a [library](#libraries).
