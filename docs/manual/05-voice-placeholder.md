# The voice placeholder and names {.new-page}

## The _ op {#voice-ops}

`_` is the voice placeholder: it stands for the content of each voice. You can think of it as an iterator over a list of all the flattened single mots produced by each voice. A statement that contains `_` is a `_` op. It adds no voice of its own: Crux applies it to each voice after all voices are evaluated. Several `_` ops run in the order written.

```crux
[0, 1, 2, 3]       // Voice 1.
!
[7, 6, 5, 4]       // Voice 2.
_ . <x, x | /2>    // Each voice takes the rhythm.
_ . [10]           // Then each voice is transposed by 10.
```

An `!N` offset is added after the `_` ops, so its leading rest is not changed.

## Per-voice values

`_.count` is the number of pips in the voice that the `_` op works on, `_.duration` is its time, and `_.indexes` is the mot `[0..._.count - 1]`. They can be used wherever a number or a mot can, also inside a mot. An assignment that uses `_`, or a name defined that way, is deferred: it adds nothing to its voice, and Crux works it out again for each voice. Since 14.0 such a name is open: it can be called as an operator, and alone on its line it is a `_` op.

```crux
[0...3]                     // Voice 1.
!
[0...5]                     // Voice 2.
back = [_.count - 1...0]    // Deferred.
_ p back                    // Each voice in reverse order.
```

## The output of a voice

A voice plays the value of its last statement that is not a `_` op, a frame op, or a deferred assignment. An ordinary assignment counts.

## Names and operator letters

`r` is the rest. `a d p t z` are operators. These should not be used as names. `rev` and `unpack` are words of the language: a score that defines one of them uses its own. A word of two or more characters with only `x`, `o`, `r` and `_`, such as `xoox`, is a rhythm and cannot be a name. The same letters with capitals, such as `Xoox`, are reserved too. `X`, `O` and `R` alone are names. Inside a rhythm, `x`, `o` and `r` are always acts. An operator letter must not touch a letter, digit, or `_` after it: `B p 3`, not `B p3`. After a dot, `count`, `duration`, `indexes`, `pips` and `acts` are properties.
