# The voice placeholder and names {.new-page}

## The _ op {#voice-ops}

`_` is the voice placeholder: it stands for the content of each voice. A statement with a free `_` is a `_` op (a global op before 12.0): a `_` written in it, or in an open name that it uses, that no call fills (see [User operators](#user-operators)). It adds no pips to its own voice. Crux applies it to each voice after all voices are evaluated, in the order written.

```crux
[0, 1, 2, 3]       // Voice 1.
!
[7, 6, 5, 4]       // Voice 2.
_ .j [|, | /2]     // Each voice takes the rhythm.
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

`r` is the rest. `a d p t z` are operators; `f j l m s` were, and each gives an error that names its new form. An operator letter must not touch a letter, digit, or `_` after it: `B p 3`, not `B p3`. After a dot, `count`, `duration` and `indexes` are properties. An assignment to `r`, to one of these letters, or to a property name runs, with a warning.
