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
rev = _ * [0 | -1]       // Backward.
[0, 2, 4] rev            // =>
```

```crux
pal = _, _ * [0 | -1]    // A palindrome.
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

## Where an operator can go

An operator of your own goes where a built-in operator goes. It groups as the binary operators do, from the left.

```crux
nb = _ * [0, 1, 0]
tr = _, _ * $
[0, 2] nb tr 7                // First nb, then tr. // =>
[0, 1, 4, 3] @ [@1 nb]        // On one pip. // =>
[(([0] nb) tr 2), 9]          // In a mot, in parentheses. // =>
```

With `_` on its left it works on every voice:

```crux
nb = _ * [0, 1, 0]
[0, 2]
!
[4]
_ nb
```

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
