# Phrase elision in Crux

Implementation plan · 12 December 2026 · Proposed against Crux 14.0.0, source `ebc85d88c7b6`.

## Musical goal

A note can end one phrase and start another. Play it once. Keep both roles visible in the score and in Fold.

```crux
A = [0...5]
A <> A * |-1
```

The result is `[0...5...0]`. Change the peak in `A` and the return follows it. The join states exactly what must stay in common.

| Expression | Attacks | Time | What happens at 5 |
|---|---:|---:|---|
| `A, A * \|-1` | 12 | 12 | Two attacks |
| `(A, A * \|-1) t` | 11 | 12 | One attack lasting two units |
| `A <> A * \|-1` | 11 | 11 | One shared attack lasting one unit |

Keep chained ranges as they are. Use them to test simple arches. The two phrases can differ in rhythm outside the shared span.

## Surface syntax

The first release covers four forms. The named form follows in its own change.

| Form | Required overlap | If the overlap fails |
|---|---|---|
| `A <> B` | One pip | Report the mismatch |
| `A <3> B` | Exactly three pips | Report the mismatch |
| `A <?> B` | One pip | Play `A, B` |
| `A <3?> B` | Exactly three pips | Play `A, B` |

The later form `A <Tail> B` requires both sides to share the whole value of `Tail`.

`<1>` and `<1?>` spell out the defaults. Require a positive integer in base ten within the JavaScript safe integer range. Reject zero, signs, fractions, overflow and whitespace inside a token. Allow optional spaces around it. Treat `?` as part of the token.

A width selects one exact test. On a miss, `<3?>` never tries two pips or one. For example, `[0,1,2] <2?> [2,3]` gives `[0,1,2,2,3]`. The duplicate 2 matters.

## Two acceptance scores

### Bach, BWV 846

The subject ends with a descending fourth. That fourth also starts a three-part sequence. Keep both phrases intact in the source.

```crux
hold = _ @ [@-1 .j $]
R = [0, 1, 4, 3]
T = R ...
F = (T * |-1) ~ -1
Leap = F p [0, 1]
Tail = F p [2...5] * 1
H = [|2 : 3, |3]
Flick = [|/2 : 2]
Body = (T, Leap * [2, 1]) .j (H, Flick, H)
Subject = Body, Tail
ThreeFourths = Tail * [0, -2, -4] hold |2
Subject <4> ThreeFourths
```

Compare with `Body, ThreeFourths` and, later, `Subject <Tail> ThreeFourths`. All three give 22 attacks in 32 sixteenths. Output indices 10 through 13 belong to both phrases. Select any one of those notes in Fold to see both uses.

### One sound, two analyses

```crux
A = [0...{5,4}]
B = [5...0]
A <?> B
```

| Last step of A | Decision | Owner of the peak | Output |
|---|---|---|---|
| 5 | Share one pip | A and B | `[0...5...0]` |
| 4 | Concatenate | B alone | `[0...5...0]` |

The two branches sound identical. A playback comparison alone would miss a broken trace. With `<>`, the draw of 4 must fail at the join.

For a variable peak that always agrees, give both phrases the same locked choice.

```crux
Peak = {4,5}
A = [0...Peak]
B = [Peak...0]
A <> B
```

Also test `A = [0...{5,4}]` followed by `A <> A * |-1`. A run can reach either peak. Both uses of `A` must agree.

## Evaluation contract

1. Evaluate the left expression once, then the right expression once, in the current environment. Use the same operand rules as `FollowedBy`.

2. Compare the last `n` pips on the left with the first `n` on the right, in order.

3. On success, keep all of the left side and append the right side after its first `n` pips. Keep both origins for each shared pip.

4. On an optional miss, append the complete right side to the complete left side. Reuse both values.

5. On a strict miss, report the first difference at the operator. Stop that evaluation.

No branch draws again, retries a phrase, changes a lock or rewinds the generator. Preserve the existing behavior inside each operand, including `=`, `?=`, `:=`, pins and call arguments. Only an overlap mismatch permits fallback. Parse errors, unknown names and operand failures still propagate.

A short or empty side gives a mismatch. A complete overlap can consume all of either phrase. Repeated notes away from the boundary stay separate. Inspect only the requested pairs. Avoid allocating a buffer proportional to an unchecked width.

On success the count is `left.count + right.count - n`. The duration is the left duration plus the unshared right duration. The operator makes no time adjustment.

### What counts as the same pip

Use these proposed defaults for the first release.

- Compare scale steps exactly, tags exactly, and all additional diad steps in order. Keep the primary pitch significant.

- Require the same sign and compare time scales with `sameTime`. Opposite signs can affect a later transformation. Keep the left value when numbers agree within tolerance.

- Use `sameKey` for attached key contexts. Compare before host key-lane processing. Source positions and trace identities never decide equality.

- Two explicit rests of equal duration can coincide. Ignore their unused step values. A rest and a note always differ.

- Reject unsupported structural values, including unresolved groups and `x` markers at a proposed join. Preserve the behavior of ordinary concatenation elsewhere.

- Refuse an operand carrying a frame mark on either side, including through a helper. Different voices can lose different amounts of time. Use `_` to join each voice before placement. An independent join inside a frame expression can still produce an ordinary mot.

A strict error should identify the requested width, the first failing pair and the conflicting values. Use zero-based pip indices and the existing line, column and call context.

```text
Line 3, col 3: <> needs one shared pip. A[4] ends on 4 and B[0] starts on 5.
Use <?> to keep both phrases when the boundary differs.
```

For a duration mismatch, show both lengths. For short inputs, show both counts. Never suggest a random retry.

## Grammar and grouping

Give elision its own level between comma and `z`. Fold chains from the left. The next join compares against the accumulated result. Parentheses let the writer choose a different boundary.

```text
A <> B * |-1        reads as  A <> (B * |-1)
A z B <> C z D      reads as  (A z B) <> (C z D)
I, A <> B, C        reads as  I, (A <> B), C
A <> B <?> C        reads as  (A <> B) <?> C
A mirror <> B       reads as  (A mirror) <> B
[(A <> B), 0]       one expression inside a mot
join = _ <> $       a strict binary user operator
```

Apply this sketch as an overlay in `src/grammar.js`. Keep `BASE` and `g13` intact. Include the numeric rule first and add the named alternative in the last stage.

```ohm
FollowedByExpr
    := FollowedByExpr "," Elided  -- fbyElided
    | FollowedByExpr "," ZipExpr  -- fby
    | Elided
    | ZipExpr

Elided
    = ZipExpr (elisionOp ZipExpr)+

elisionOp
    = "<" digit* "?"? ">"   -- numeric
    | "<" ident ">"         -- named
```

The two comma branches preserve the old tree for programs without elision. Update the active grammar and the `gNoCalls` diagnostic grammar. Leave `CallItem` alone so a call stops at the join. Keep `@` chains at their existing precedence. Use `@1 (A <> B)` for a replacement.

Parse `Elided` into binary `Elision` nodes with `x`, `y`, mode, width and the operator source span. A comma before an elision still builds `FollowedBy`. Preserve token positions for errors, edits and the cost model.

### Named overlap

`Subject <Tail> ThreeFourths` asserts the actual music of `Tail`. A four-note phrase with the wrong pitches must fail even if both sides agree.

Resolve a closed mot name under normal scope rules. Evaluate its value once after the operands. Require a nonempty mot. Compare both sides to it and to each other. A numeric binding in angle brackets denotes a one-pip mot. Use digits for a count.

Keep the name as evidence for the assertion, separate from the two sounding uses. A random name follows ordinary lock rules. Recommend a shared `=` binding for a stable witness. Defer `<Tail?>` and expressions inside angle brackets.

## Trace, Fold and source tools

Record the decision at evaluation time. The output alone cannot recover it. Each application needs its source span, mode, requested width, actual shared count and outcome. Retain the first mismatch on fallback for inspection. Record even a join of two empty phrases.

In `src/fold/trace.js`, map each result pip by index. For a shared pip, retain the left path as `next` and add the right path with its input index. Preserve earlier branches when a third phrase shares that same note. Clone the trace frame without changing either source pip.

Keep `crux_trace_frames` compatible for linear callers. Add a branch-aware traversal for Fold and selection. Share existing origins by reference. Guard against duplicate visits while keeping separate uses of the same definition distinct.

Update `src/fold/model.js` and the host selection view. Count one sounding attack and two phrase memberships. On fallback, display two independent histories. Keep overlapping memberships separate from the primary instance tree. Test selection from either phrase and from the shared note.

In `src/refactor/cost.js`, charge one operator token plus any explicit integer or name. Preserve old costs. Leave automatic discovery of overlapping reductions for follow-up work. The first release must read, play, explain and price a hand-written elision.

## Delivery sequence

Keep each review near 400 changed lines. Split the host work by repository. Keep new syntax behind a development gate until the core and trace checks pass.

- [ ] **PR 1 · Grammar and trees.** Add numeric forms, source spans and AST construction. Cover grouping, malformed tokens, user calls and old trees. Keep the existing migration grammars stable.

- [ ] **PR 2 · Evaluation.** After PR 1, add the boundary comparison and join in `src/index.js`. Test locks, frame marks, errors and both acceptance scores. Record the decision without replaying either operand.

- [ ] **PR 3 · Source tools.** After PR 2, check AST visitors, height, pip locations and references on both sides. Test repeat rewrites, time scales and cost. Check `tools/migrate-postfix-zip.js` against the new comma branch.

- [ ] **PR 4 · Trace.** After PR 2, register the new node and add exact dual origins. Test repeated values, nested joins, empty fallback and seeded trace parity.

- [ ] **PR 5 · Fold.** After PRs 3 and 4, add overlapping phrase membership and selection tests. Verify metrics and tiers. Preserve single ownership for counting notes.

- [ ] **PR 6 · Documentation and integration.** After PR 5, update `GRAMMAR.md`, help, the agent guide, examples and release notes. Refresh bundles through the normal build. Check Golden and Wad separately before enabling their syntax support.

- [ ] **PR 7 · Named elision.** After the numeric forms stabilize, add name resolution, comparison, pricing, trace evidence and diagnostics. Repeat the host and documentation checks with the Bach example.

## Release checks

- [ ] Add `test/elision.test.js`. Cover exact width, optional fallback, short and empty inputs, complete containment, unequal lengths, rests, diads, key changes and fractional durations.

- [ ] Test `[0,0,1] <> [1,2,2]`. Expect `[0,0,1,2,2]`. Check both input mots again after the join.

- [ ] Check `[0] <> [0] <> [0]`. Expect one pip, three uses and two successful joins.

- [ ] Exercise `test/call-grammar.test.js`, user operators, frame guards, random choices, trace, Fold and the migration tools. Preserve all old source locations and error behavior.

- [ ] Compare random draws with a comma control. Keep source offsets fixed for position-sensitive seeds. Include a later independent draw to detect extra consumption. Test both outcomes without depending on a particular frequency.

- [ ] Run `npm test`, `npm run build -- --no-install` and `node build.js --check --no-install`. Repeat the acceptance scores against the generated CommonJS and Doh bundles.

- [ ] In the hosts, play both stochastic outcomes and select the peak. Check that fallback has one owner and success has two. Confirm strict failure highlights the operator. Repeat with the Bach tail and verify the key lane after the join.

### Evidence from planning

A scratch Ohm grammar accepted 17 syntax cases. It preserved all 176 existing parse trees that Crux 14 accepted in `examples/` and `test/fixtures/`. The same three files failed both grammars. These checks cover parsing only.

An independent comparison of Crux 14 operands exercised both stochastic outcomes across 64 seeds. Both gave the same eleven steps. The Bach reference `Subject, ThreeFourths \ -4` matched `Body, ThreeFourths`. The proposed operators still need implementation.

## Future project · Constrained stochasticism

**Analysis asks whether two realized phrases share music. A compositional system could ask which choices would let them share it.** Keep that second question outside this implementation.

```crux
A = [0...{3,4,5}]
B = [{4,5,6}...0]
```

Suppose a composer requires the two phrases to meet. The shared step can be 4 or 5. A system could choose among valid pairs before it renders either phrase. The elision operators in this plan only inspect the choices the run has already made.

This deserves a separate design for systems of composition. A single locked motive can link several voices, and a later cadence can restrict an earlier choice. A local redraw could break a relationship elsewhere.

### Design questions for a composition system

- How does a composer declare a constraint and its scope across voices, sections or an entire piece?

- Should valid solutions retain their original relative probabilities? How should shared choices and unequal weights affect the distribution?

- How do locks, fresh choices, pins and seeds interact with a global search? Can a composer reproduce the same solution after an edit?

- How should Crux distinguish an impossible constraint from a search that exhausted its budget?

- Can Fold explain which musical relationships ruled out a choice?

Start with finite pitch sets, one shared peak and a second constraint on the same choice. Compare feasible assignments and their weights by enumeration. Leave solver syntax and algorithms open. Preserve the evaluation rules of existing scores.
