# User operators

A definition can leave holes (14.0). `_` is the left hole and `$` the right hole. A name whose definition has a free hole is open. An open name of two or more characters can stand where an operator goes: `X name Y` puts `X` in `_` and `Y` in `$`. This is a call.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3          // =>
```

The left side of a call is any expression: `(B * A) win 2`.

## Free holes

The free holes of an expression are the holes that nothing in it fills. A hole written in it is free. A name adds the free holes of its definition. A call fills the `_` and `$` of the name that it calls. So a name made from a call can have fewer holes than the name it calls.

```crux quiet
win = _ p ([0...$ - 1] * [0..._.count - $])    // Free _ and $: binary.
win3 = _ win 3                                 // Free _: postfix.
size = $ p [0]                                 // Free $: a helper.
```

## Binary and postfix

A name with a free `_` and a free `$` takes a right operand. A name with a free `_` and no free `$` takes none. A call binds as the binary operators do, left to right: `A nb win 3` is `(A nb) win 3`. Write a space before the name. Inside a mot a call stands in parentheses: `[(A win 2), 9]`.

```crux
nb = _ * [0, 1, 0]
[0, 2] nb                  // =>
[0, 1, 4, 3] @ [@1 nb]     // The target is _. // =>
```

## Helper names and the operands

A name with `$` and no `_` is a helper. It cannot be called, but a definition can use it, and it reads the holes of the call. So one right operand can carry two values. `$.count`, `$.duration` and `$.indexes` measure the right operand, as `_.count` and the others measure the left.

```crux
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
run = [0...5]
run winr [3, 2]      // Each window of 3, twice. // =>
```

```crux
fit = _ : | $.duration
[0] fit [3 | 2, 4]   // =>
```

## Statements

A statement with a free `_` is a `_` op. `_ win 3` works on every voice, and so does an open name alone on its line. A statement with a free `%` is a frame op: `% echo2` with `echo2 = _, _` plays every placed voice twice, and `echo` alone, with `echo = %, %`, does the same. `% win 2` is an error at the `p` in the body of `win`.

```crux
nb = _ * [0, 1, 0]
[2]
nb          // =>
```

## Choices

With `=` every call replays the choices of the body. With `?=` every call chooses again. An operand makes its choices once for its call, even when the body uses it twice:

```crux
twice ?= _, _
[{0...9}] twice, [{0...9}] twice    // =>
```

## Calls in @ entries

An open name in an `@` entry is a call, and the target is its `_`. With `keep = _`, write `@1 [keep]` for the voice in the place of the pip.

## Redefinition

A call keeps the shape that its name had where the call is written. A later definition gives the body, and a definition of another shape is an error at the call:

```crux error
op = _
wrap = _ op
op = _, $
[1] wrap
```

## More

The appendix has [examples](#appendix-examples) and [operators for a prelude](#operators-for-a-prelude). A host passes a prelude as `seedEnv`, and every program can then call its operators. A score can also load operators from a [library](#libraries).
