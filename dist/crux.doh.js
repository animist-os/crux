// =============================================================================
// AUTO-GENERATED FILE - DO NOT EDIT BY HAND
// -----------------------------------------------------------------------------
// This file is the Doh-wrapped distribution of the Crux DSL. It is produced by
// crux/build.js, which concatenates crux/src/{grammar,index,decompose}.js and
// wraps the result in a Doh.Module callback so that:
//
//   - ohm is injected from the Doh dependency list (no require / globalThis)
//   - golden is the Doh.Module callback parameter (with = {} as the SPR/
//     globals binding), so the standalone golden bootstrap from src/index.js
//     is stripped, and there is no module.exports trailer.
//
// To change anything in this file, edit the corresponding source under
// crux/src/ (or the template in crux/build.js) and re-run `node build.js`
// from inside crux/. When run from a disrupterbox checkout, the build copies
// the result back here. See docs/crux-rebuild.md in the disrupterbox repo.
//
// Source:    crux/src/{grammar,index,decompose}.js, crux/src/fold/{trace,thematic,model}.js
// Version:   16.1.3 (source 0316683b4d7a)
// Generated: 2026-12-23T22:43:23.327Z
// =============================================================================
Doh.Module('crux', [
  'ohm',
  //'crux_provenance_index',
], function (ohm, golden = {}) {

// === Grammar ===
// The 13.0 grammar text. The 14.0 grammars below are built from it.
const BASE = String.raw`
  Crux {

    Prog
      = nls? Section ProgRest* trailingSpace      -- withContent
      | nls? trailingSpace                         -- empty

    // A "rest" of the program: a SectionSep followed by another Section.
    // Modeled this way so the parse visitor can recover each section's
    // entry offset from its preceding separator.
    ProgRest
      = SectionSep Section

    trailingSpace = (nl | hspace | comment)*

    Section
      = nls* ListOf<Stmt, nls+>

    // "!" stands alone on its line (12.0). The rule still reads a statement on
    // the same line, and the parse action gives the error, with a plain message.
    SectionSep
      = (nls | hspace | comment)* "!" SectionOffset? (nls | hspace | comment)*

    // Optional absolute-time offset on a section separator: !N introduces the next
    // section as a parallel voice entering at time N (measured from t=0). Bare !
    // is equivalent to !0. Fractional offsets allowed (e.g. !1/2). Negative
    // offsets are not currently supported and are rejected at AST construction.
    SectionOffset
      = hspaces? number hspaces? "/" hspaces? number  -- frac
      | hspaces? number                               -- num

    Stmt
      = FrameDeclStmt
      | EvalAssignStmt
      | UnlockedAssignStmt
      | MacroAssignStmt
      | ExprStmt

    // Evaluating assignment - evaluates expr and stores the result (flattened Mot)
    EvalAssignStmt
      = ident ":=" Expr

    // Locked assignment (=) - stores the expression AST for later substitution.
    // Every use of the name in a run makes the same choices.
    MacroAssignStmt
      = ident "=" Expr

    // Unlocked assignment (?=) - as =, but every use chooses again.
    UnlockedAssignStmt
      = ident "?=" Expr

    ExprStmt
      = Expr

    // The frame declaration (12.0): %.duration = N, where N is a number, a
    // fraction or arithmetic on numbers. Any other N parses as -- other, so
    // that the parse action can give a plain error.
    FrameDeclStmt
      = "%" "." "duration" "=" ArithExpr &(nl | end)  -- num
      | "%" "." "duration" "=" Expr                    -- other

  Expr
      = FollowedByExpr

  FollowedByExpr
      = FollowedByExpr "," ZipExpr   -- fby
      | ZipExpr

  // Binary zip: below the other binary operators, above ",". So
  // A * 2 z B * 3 is (A * 2) z (B * 3), and A z B, C is (A z B), C.
  ZipExpr
      = ZipExpr zipOp MulExpr   -- zip
      | MulExpr

  // Binary operators at lower precedence than postfix operators
  MulExpr
      = MulExpr ".*" PostfixExpr -- dotStar
      | MulExpr ".^" PostfixExpr -- dotExpand
      | MulExpr dotStepsOp PostfixExpr -- dotSteps
      | MulExpr ".->" PostfixExpr -- oldDotSteps
      | MulExpr dotJamOp PostfixExpr -- dotJam      // jam: set timeScales (12.0)
      | MulExpr dotDurOp PostfixExpr -- dotDur      // 11.1 name of .j: parses only to give an error
      | MulExpr dotMirrorOp PostfixExpr  -- dotMirror   // removed in 7.0: parses only to give an error
      | MulExpr dotLensOp PostfixExpr  -- dotLens
      | MulExpr dotTieOp PostfixExpr  -- dotTie      // removed in 15.0: parses only to give an error
      | MulExpr ".," PostfixExpr  -- dotZip
      | MulExpr stepsOp PostfixExpr  -- steps
      | MulExpr "->" PostfixExpr  -- oldSteps

      | MulExpr jamOp PostfixExpr   -- jam         // no fan form since 12.0: parses only to give an error
      | MulExpr durOp PostfixExpr   -- dur         // 11.1 name of .j: parses only to give an error
      | MulExpr mirrorOp PostfixExpr   -- mirror      // removed in 7.0: parses only to give an error
      | MulExpr lensOp PostfixExpr   -- lens
      | MulExpr foldOp PostfixExpr   -- fold
      | MulExpr pickOp PostfixExpr -- pick
      | MulExpr "*" PostfixExpr  -- mul
      | MulExpr "^" PostfixExpr  -- expand
      | MulExpr "." PostfixExpr  -- dot
      | MulExpr "~" PostfixExpr  -- rotate
      | MulExpr ".~" PostfixExpr  -- dotRotate
      | MulExpr kOp KeySpec       -- key
      | MulExpr "@" PostfixExpr  -- atIndex
      | MulExpr ">" PostfixExpr  -- displace
      | MulExpr "||" PostfixExpr  -- motTimeScale  // deprecated in 11.1: write * [| k]
      | PostfixExpr

  // Postfix operators (tie, repeat, fill, subdivide, zip, drop) at higher precedence than binary operators
  // Fill (12.0): X : | T repeats X until it lasts T, and cuts the last pass.
  // These apply to their immediate left operand.
  // zipColumns: postfix z, removed in 10.0. It parses only to give an error that
  // names the binary form; "A z B" is the binary zip in ZipExpr.
  PostfixExpr
      = PostfixExpr "/"                          -- subdivide
      | PostfixExpr zipOp ~PriExpr               -- zipColumns   // removed in 10.0: parses only to give an error
      | PostfixExpr tieOp                        -- tiePostfix
      | PostfixExpr dots ~RandNum                -- dotsPost     // 13.0: X ... fills each leap; X .. keeps only the notes between
      | PostfixExpr stepsOp ~"[" PostfixArg        -- stepsArg     // removed in 13.0 (was 12.1 X s k): parses only to give an error
      | PostfixExpr stepsOp ~"["                 -- stepsBare    // removed in 13.0 (was 12.1 X s): parses only to give an error
      | PostfixExpr delayOp ~("[" | "|") PostfixArg  -- delayArg     // 12.2: X d n delays each pip by 1 - 2^-n of its time
      | PostfixExpr delayOp ~("[" | "|")         -- delayBare    // 12.2: X d, n = 1
      | PostfixExpr anticOp ~"[" PostfixArg      -- anticArg     // 12.2: X a n anticipates each pip by 1 - 2^-n of the time before it
      | PostfixExpr anticOp ~"["                 -- anticBare    // 12.2: X a, n = 1
      | PostfixExpr hspaces? ":" hspaces? "|" hspaces? (TimeScale | NumRef)  -- fill
      | PostfixExpr hspaces? ":" hspaces? RandNum  -- repeatPostRand
      | PostfixExpr hspaces? ":" hspaces? NumRef   -- repeatPostName
      | PostfixExpr hspaces? ":" hspaces? number   -- repeatPost
      | PostfixExpr hspaces? ":" hspaces? "%"      -- fillFrame   // 12.0: X : | %.duration
      | PostfixExpr hspaces? "\\" hspaces? RandNum  -- dropRand
      | PostfixExpr hspaces? "\\" hspaces? number   -- drop
      | PriExpr

  // The argument of delay and anticipation (12.2), and of the removed
  // postfix steps (X s k, an error since 13.0): X d 2, X d 1/2, X d (1/2), X d n.
  // A name may not be an operator letter, so "A s z B" is (A s) z B.
  PostfixArg
      = number "/" number        -- frac
      | RandNum                  -- rand
      | ~opLetter NumRef         -- name

  PriExpr
      = globalPlaceholder ~("." memberProp)  -- globalPlaceholder
      | "%" ~("." memberProp)        -- frame   // 12.0: each placed voice, in a frame op
      | AtTarget                     -- atTarget
      | Pip                          -- pipAsMot
      | ident                          -- ref
      | "[[" NestedBody "]]"       -- nestedMot
      | "[" AtIndexList "]"  -- atIndexMot
      | "[" MotBody "]"            -- mot
      | number                        -- numAsMot
      | "(" Expr ")"                  -- parens
      | Curly                           -- curlyAsExpr

  AtIndexList
      = NonemptyListOf<AtIndexEntry, atIndexSep>
  
  atIndexSep = hspaces? "," hspaces?

  // One entry of X @ [...]: @index, @first...last or @first..last, then one
  // or more operators with their arguments, read as an ordinary binary
  // expression whose leftmost operand is the target: @1 * -3, @1...3 * [3] t.
  // The target may appear only there (checked in the parse action).
  // An entry with no operator replaces its target with the value (11.1):
  // @6 7, @0 2 | 2, @2 [5, 4], @1...3 [7 | 3], @4 [].
  AtIndexEntry
      = &"@" ZipExpr &(atIndexSep | "]")          -- chain
      | AtTarget hspaces? SingleValue &(atIndexSep | "]")  -- replace

  // The pips an entry works on: one index, an inclusive range (@1...3), or
  // the pips strictly between two indices (@0..-1, 13.0). A negative index
  // counts from the end of the mot.
  AtTarget
      = "@" index dots index  -- range
      | "@" index             -- single

  NestedBody
      = ListOf<NestedElem, ",">       -- nestedAbsolute

  NestedElem
      = MotLiteral "/"                 -- motSubdivide
      | NestedMotLiteral "/"           -- nestedSubdivide
      | SingleValue                    -- single
      | MotLiteral                     -- mot
      | NestedMotLiteral               -- nested

  MotLiteral = "[" MotBody "]"
  NestedMotLiteral = "[[" NestedBody "]]"

  // Abbreviated nested mot that closes with a single ']' so it can be followed by more values inside the same mot
  NestedMotAbbrev = "[[" MotBody "]"

  MotBody
      = ListOf<Entry, ",">            -- absolute

    Entry
      = Value hspaces? ":" hspaces? RandNum  -- repeatPip
      | Value                                 -- plain

    Value
      = SingleValue

    SingleValue
      = SingleValue hspaces? "&" ~"&" hspaces? DiadValue  -- diad
      | MotLiteral hspaces? "*" hspaces? MotLiteral   -- inlineMulMots
      | MotLiteral "/"                                -- motSubdivide
      | NestedMotLiteral "/"                          -- nestedSubdivide
      | NestedMotLiteral
      | NestedMotAbbrev
      | MotLiteral
      | ~(Pip valueEnd) MotNum
      | Pip
      | Range
      | Curly
      | CurlyPip
      | ident hspaces? "*" hspaces? MotLiteral      -- inlineMulRefMot
      | "(" Expr ")"                                -- exprInMot
      | ident                                   -- refInMot

    // Values that can appear on the right side of a diad &
    DiadValue
      = Pip
      | Range
      | Curly
      | CurlyPip
      | ident                                   -- refInDiad
      | "(" Expr ")"                            -- exprInDiad

    // A range with RandNum ends: in a diad, a curly position, and a bare
    // range outside brackets (0...3). See rangeOp.
    Range
      = RandNum rangeOp RandNum

    // ---- Arithmetic with names, inside a mot only ----
    // Inside [ ... ] a value may be arithmetic on numbers and on names bound
    // to a single number, with no parentheses needed:
    //   [P - 1 | 2, P * 2]   [P...P - 1]   [2 * (P + 1)]
    // Outside a mot, * stays a mot operator (T * 2 is fan-add), so none of
    // these rules are reachable from PriExpr.
    //
    // P * 2 can also be read as a mot expression. stepOrExpr keeps both
    // readings: arithmetic when every name is a single number, the mot
    // expression when a name holds a longer mot, so [(b1 * -2)] still works.
    MotNum
      = MotRange hspaces? "|" hspaces? TimeScale             -- rangeWithTimeMulPipeImplicit
      | MotRange hspaces? "|" hspaces? "/" hspaces? RandNum  -- rangeWithTimeDivPipe
      | MotRange &valueEnd                                   -- rangeNoTimeScale
      | &(MulExpr valueEnd) RefStep &valueEnd                -- stepOrExpr
      | RefStep hspaces? "|" hspaces? TimeScale              -- withTimeMulPipeImplicit
      | RefStep hspaces? "|" hspaces? "*" hspaces? RandNum   -- withTimeMulPipe
      | RefStep hspaces? "|" hspaces? "/" hspaces? RandNum   -- withTimeDivPipe
      | RefStep &valueEnd                                    -- step

    // A lone name is left to refInMot, so [a] still splices the mot a.
    RefStep
      = ~(ident valueEnd) RefArithExpr

    // The range in curlies: two points only.
    RefRange
      = RefRangeEnd rangeOp RefRangeEnd

    // A range inside a mot may chain through more points, and the two forms
    // may mix: [0...2...0] is [0, 1, 2, 1, 0], [0...2..0] is [0, 1, 2, 1].
    // Each point is a target, not a distance. Curly braces keep the
    // two-point RefRange.
    MotRange
      = RefRangeEnd (rangeOp RefRangeEnd)+

    RefRangeEnd
      = RefArithExpr
      | RandNum

    // Identifier used where a number is expected. Must evaluate to one pip.
    NumRef
      = ident

    RefArithExpr
      = RefArithExpr hspaces? "+" hspaces? RefArithMulExpr  -- add
      | RefArithExpr hspaces? "-" hspaces? RefArithMulExpr  -- sub
      | RefArithMulExpr

    RefArithMulExpr
      = RefArithMulExpr hspaces? "*" hspaces? RefArithPrimary  -- mul
      | RefArithMulExpr hspaces? "/" hspaces? RefArithPrimary  -- div
      | RefArithPrimary

    RefArithPrimary
      = "(" hspaces? RefArithExpr hspaces? ")"  -- parens
      | MemberAccess
      | NumRef
      | number

  Pip
      = Range hspaces? "|" hspaces? TimeScale               -- rangeWithTimeMulPipeImplicit
      | Range hspaces? "|" hspaces? "/" hspaces? RandNum    -- rangeWithTimeDivPipe
      | Range                                                -- rangeNoTimeScale
      | StepValue hspaces? "|" hspaces? TimeScale              -- withTimeMulPipeImplicit
      | StepValue hspaces? "|" hspaces? "*" hspaces? RandNum  -- withTimeMulPipe
      | StepValue hspaces? "|" hspaces? "/" hspaces? RandNum  -- withTimeDivPipe
      | StepValue hspaces? "|"                                  -- withPipeNoTs
      | "|" hspaces? TimeScale                               -- pipeOnlyTs
      | "|" hspaces? "*" hspaces? RandNum                    -- pipeOnlyMul
      | "|" hspaces? "/" hspaces? RandNum                    -- pipeOnlyDiv
      | "|"                                                 -- pipeBare
      | StepValue                                            -- noTimeScale
      | Special hspaces? "|" hspaces? TimeScale             -- specialWithTimeMulPipeImplicit
      | Special hspaces? "|" hspaces? "*" hspaces? RandNum -- specialWithTimeMulPipe
      | Special hspaces? "|" hspaces? "/" hspaces? RandNum -- specialWithTimeDivPipe
      | Special                                              -- special
      | Curly hspaces? "|" hspaces? TimeScale               -- curlyWithTimeMulPipeImplicit
      | Curly hspaces? "|" hspaces? "*" hspaces? RandNum    -- curlyWithTimeMulPipe
      | Curly hspaces? "|" hspaces? "/" hspaces? RandNum    -- curlyWithTimeDivPipe
      | CurlyPip hspaces? "|" hspaces? TimeScale            -- curlyPipWithTimeMulPipeImplicit
      | CurlyPip hspaces? "|" hspaces? "*" hspaces? RandNum -- curlyPipWithTimeMulPipe
      | CurlyPip hspaces? "|" hspaces? "/" hspaces? RandNum -- curlyPipWithTimeDivPipe

    StepValue
      = number hspaces? "/" hspaces? number  -- frac
      | PlainNumber                          -- plain
      | ArithExpr                            -- arith

    RandNum
      = Curly
      | ParenArithExpr
      | MemberAccess
      | number

    // Parenthesized arithmetic expressions for use in numeric contexts
    // Require parens to avoid ambiguity with other uses of operators
    ParenArithExpr
      = "(" hspaces? ArithExpr hspaces? ")"

    ArithExpr
      = ArithExpr hspaces? "+" hspaces? ArithMulExpr  -- add
      | ArithExpr hspaces? "-" hspaces? ArithMulExpr  -- sub
      | ArithMulExpr

    ArithMulExpr
      = ArithMulExpr hspaces? "*" hspaces? ArithPrimary  -- mul
      | ArithMulExpr hspaces? "/" hspaces? ArithPrimary  -- div
      | ArithPrimary

    ArithPrimary
      = "(" hspaces? ArithExpr hspaces? ")"  -- parens
      | MemberAccess
      | number

  // Curly-of-pips: choose one full pip-like value (number/special/pipe forms/etc.)
  CurlyPip
      = "{" ListOf<Pip, ","> "}" seedSuffix?
    Curly
      = "{" CurlyBody "}" seedSuffix?
    CurlyBody
      = ListOf<CurlyEntry, ",">              -- list
    CurlyEntry
      = RefRange  -- range
      | number "/" number  -- frac
      | number  -- num
      | MemberAccess  -- member
      | ident   -- ref

    // _.count is the pip count of the voice a global op is working on, and
    // _.duration its time.
    MemberAccess
      = ident "." memberProp  -- prop
      | "_" "." memberProp    -- placeholder
      | "%" "." memberProp    -- frame   // 12.0: %.duration, the frame duration

    // Only known properties, so x . y stays a tile-add of two mots.
    // count is pips and duration is time (12.0). length is the old name of
    // count, deprecated in 12.0. indexes is the mot 0 to count - 1 (13.0).
    memberProp = ("count" | "duration" | "length" | "indexes") ~(letter | digit | "_")

    // What follows a curly. Lexical, so a seed name must touch its sigil:
    // {0, 1}$ m [1] is a frozen curly, then the mirror operator.
    //   $      frozen: chosen once per run
    //   $name  frozen-seeded: chosen once, from the seed
    //   ?name  seeded: chosen at each evaluation, a sequence set by the seed
    seedSuffix
      = "$" seedChar+  -- frozenSeeded
      | "$"            -- frozen
      | "?" seedChar+  -- seeded
    seedChar = letter | digit | "_"

    TimeScale
      = RandNum "/" RandNum  -- frac
      | RandNum               -- plain

    Special
      = specialChar

    // Special characters only match when NOT followed by alphanumeric
    // This allows identifiers like 'r1', 'rest', 'rhythm' to work
    specialChar
      = "r" ~alnum

    globalPlaceholder = "_" ~(alnum | "_")

    // Key context: X k K. K is c (chromatic), a path of Roman numerals in the
    // figure's own frame and time, as in [I | 4, V | 2, r], or any mot of
    // degrees, as in [0] or [0 | 4, 3 | 4]. A path holds only numerals and
    // rests; anything else is read as a mot. Inside k [...] the numeral words
    // I to VII and i to vii are keys, not names.
    KeySpec
      = keyChromatic                              -- chromatic
      | "[" NonemptyListOf<KeyPathEntry, ","> "]" -- path
      | PostfixExpr                               -- expr

    KeyPathEntry
      = keyNumeral hspaces? "|" hspaces? TimeScale            -- numeralTime
      | keyNumeral hspaces? "|" hspaces? "/" hspaces? RandNum -- numeralDiv
      | keyNumeral                                            -- numeral
      | specialChar hspaces? "|" hspaces? TimeScale           -- restTime
      | specialChar hspaces? "|" hspaces? "/" hspaces? RandNum -- restDiv
      | specialChar                                           -- rest

    // The key context operator letter. Lexical, so "key" stays a name.
    kOp = "k" ~(alnum | "_")
    keyChromatic = "c" ~(alnum | "_")
    keyNumeral = ("b" | "#")? keyRoman ("+" | "-" | "~")? ~(alnum | "_")
    keyRoman = "vii" | "iii" | "ii" | "iv" | "vi" | "v" | "i"
             | "VII" | "III" | "II" | "IV" | "VI" | "V" | "I"

    // The zip operator letter. Lexical, so "zeta" stays a name.
    zipOp = "z" ~(alnum | "_")

    // Pick: X p I takes the pips of X at the indices in I. Lexical, so
    // "pluck", "pip" and "p2" stay names.
    pickOp = "p" ~(alnum | "_")

    // Steps: A s k played A transposed by 0, 1, to k (6.0 to 11). Removed in
    // 12.0: .s and the bracketed A s [k] parse only to give an error that
    // gives the core form, A * [0...k] and A . [[0...k]]. Before 6.0 steps
    // was ->, which between mots now gives an error too. In 12.1 and 12.2 a
    // postfix s filled the leaps of a mot; since 13.0 that is X ..., and
    // X s and X s k parse only to give an error. s stays in opLetter, so
    // that A d s does not read s as the argument of d.
    stepsOp = "s" ~(alnum | "_")
    opLetter = ("a" | "d" | "f" | "j" | "k" | "l" | "m" | "p" | "r" | "s" | "t" | "z") ~(alnum | "_")
    dotStepsOp = ".s" ~(alnum | "_")

    // Jam, tie, and the removed lens, fold and mirror (lens and fold parse only
    // to give an error since 12.0). Lexical like the letters above (9.0):
    // "jam", "lens" and "tie" stay names, and the letter must not touch what
    // follows it.
    jamOp = "j" ~(alnum | "_")
    lensOp = "l" ~(alnum | "_")
    foldOp = "f" ~(alnum | "_")
    tieOp = "t" ~(alnum | "_")
    mirrorOp = "m" ~(alnum | "_")
    dotJamOp = ".j" ~(alnum | "_")
    // d and .d were the 11.1 names of jam (.j). They parse only to give an
    // error that names .j.
    durOp = "d" ~(alnum | "_")
    // Delay and anticipation (12.2): postfix, when no bracket or pipe follows.
    // "X d [..]" and "X d | v" are still the binary durOp error above.
    delayOp = "d" ~(alnum | "_")
    anticOp = "a" ~(alnum | "_")
    dotDurOp = ".d" ~(alnum | "_")
    dotLensOp = ".l" ~(alnum | "_")
    dotTieOp = ".t" ~(alnum | "_")
    dotMirrorOp = ".m" ~(alnum | "_")

    ident
      = (letter | "_") (alnum | "_")+  -- withChars
      | letter                         -- single


    // A decimal has a digit on both sides of the point (13.0), so 0...5 is
    // 0 ... 5. A leading-dot decimal (.5) parses only to give an error.
    number
      = sign? digit+ ("." digit+)?  -- decimal
      | sign? "." digit+            -- leadingDot

    // Prevent bare number from capturing the start of a range
    PlainNumber
      = number ~ (hspaces? rangeOp)

    // The range operators (13.0). a...b is a, the notes between, b; a..b is
    // only the notes between. Lexical, longest first, so that A...5 is never
    // (A ..) . 5. -> is the old spelling of ...: it still reads as ..., with
    // a warning, in a mot, a curly, a RandNum and a diad. Postfix dots
    // (X ..., X ..) take only dots.
    dots = "..." | ".."
    rangeOp = dots | "->"

    sign = "+" | "-"

    // Index for [@index op value] and [@first...last op value] (lexical rule - no space skipping)
    index = sign? digit+

    // What may follow a value inside a mot
    valueEnd = "," | "]" | "&" | ":"

    hspace = " " | "\t"
    hspaces = hspace+

    // Line comments
    comment = "//" (~nl any)*

    // Make newlines significant by not skipping them as whitespace
    // Override Ohm's built-in 'space' rule to skip spaces/tabs/comments but not newlines
    space := hspace | comment

    // Newline separator (for statements)
    nl = "\r\n" | "\n" | "\r"
    nls = nl+

  }
  `;

// The 13.0 grammar. The migrate tools that read parse failures use it.
const g13 = ohm.grammar(BASE);

// 14.0 grammars. They are written as rules in Ohm's forms for a grammar
// that extends another (+= tries a new alternative first, := replaces a rule,
// = adds one), and applied to the 13.0 text, so that each 14.0 grammar is a
// flat grammar of its own: Ohm reads a grammar that extends another, even an
// empty one, about a fifth slower. The rule and case names stay those of
// 13.0, so a program that parses under 13.0 gives the same tree.
function flatten(base, rules) {
  let text = base;
  const added = [];
  for (const chunk of rules.split(/\n[ \t]*\n/)) {
    const code = chunk.split('\n').filter(l => !l.trim().startsWith('//')).join('\n').trim();
    if (!code) continue;
    const m = /^(\w+)\s*(\+=|:=|=)\s*([\s\S]*)$/.exec(code);
    if (!m) throw new Error('grammar.js: cannot read the rule ' + code.slice(0, 40));
    const [, name, op, body] = m;
    if (op === '=') { added.push(chunk); continue; }
    const head = new RegExp(`\\n( {2,4})${name}\\n( +)= [^\\n]*(\\n\\2\\| [^\\n]*)*`);
    const found = head.exec(text);
    if (!found) throw new Error(`grammar.js: no rule ${name} to change`);
    const [all, outer, inner] = found;
    const now = op === ':='
      ? `\n${outer}${name}\n${inner}= ${body}`
      : all.replace(`\n${inner}= `, `\n${inner}= ${body}\n${inner}| `);
    text = text.slice(0, found.index) + now + text.slice(found.index + all.length);
  }
  const end = text.lastIndexOf('}');
  return text.slice(0, end) + added.join('\n\n') + '\n' + text.slice(end);
}

// 14.0: the pin of a curly is "==" ({0, 1}==, {0, 1}==beef), so that "$" can
// be the right hole of a user operator. "$" after a curly still parses, so
// that the parse action can give an error that names "==" (or, for
// tools/migrate-user-operators.js, read it as before).
const PIN_RULES = String.raw`
    // What follows a curly. Lexical, so a seed name must touch its sigil:
    // {0, 1}== m [1] is a frozen curly, then the mirror operator.
    //   ==      frozen: chosen once per run
    //   ==name  frozen-seeded: chosen once, from the seed
    //   ?name   seeded: chosen at each evaluation, a sequence set by the seed
    //   $, $name  the pin of 13.0: an error that names ==
    seedSuffix
      := "==" seedChar+  -- frozenSeeded
      | "=="             -- frozen
      | "?" seedChar+    -- seeded
      | "$" seedChar*    -- oldPin

`;

// Phrase elision (see docs/plans/phrase-elision.md): A <> B
// plays the last pip of A and the first pip of B once. A <n> B shares n pips;
// A <?> B and A <n?> B play A, B when the pips differ. Its own level between
// "," and z, chained from the left: A <> B <?> C is (A <> B) <?> C, and
// A z B <> C z D is (A z B) <> (C z D). A comma before an elision still builds
// FollowedBy. The two comma cases keep the tree of 13.0 for a program with no
// elision. A call tail stops at the operator (CallItem does not read "<").
// The index.js parse action refuses it when elision is turned off (tests).
const ELISION_RULES = String.raw`

  FollowedByExpr
      := FollowedByExpr "," Elided  -- fbyElided
      | FollowedByExpr "," ZipExpr  -- fby
      | Elided
      | ZipExpr

  Elided
      = ZipExpr (elisionOp ZipExpr)+

  // A width is digits with no space inside the brackets: <>, <3>, <?>, <3?>.
  // A name is the phrase both sides share: <Tail> (14.1). Any other text of
  // digits, signs, points, spaces and ? in angle brackets parses only to give
  // an error: < 3>, <-1>, <1.5>, <3 ?>. So do <Tail?> and an expression in
  // the brackets (<Tail * 2>), which are not supported yet.
  elisionOp
      = "<" digit* "?"? ">"                            -- numeric
      | "<" ident ">"                                  -- named
      | "<" ident "?" ">"                              -- namedOptional
      | "<" (hspace | digit | sign | "." | "?" | "/")* ">"  -- malformed
      | "<" (~(">" | nl) any)+ ">"                     -- expression

`;

// Rhythm mots (docs/plans/rhythmic-mots.md): <x, o, o, x | 8>. A literal is
// an operand, and the replacement of an at-index entry (@2 <x>). All its rules
// are lexical: the spaces a literal may hold are written out. Between two
// operands angle brackets are still an elision: A <x> B shares the phrase x,
// and A <x, o> B is an error.
//   x  move to the next pitch and attack it
//   o  attack the last pitch again
//   r  rest
// An act lasts one unit, or its scale: x | 3, x | /2, x | 3/2, x | n, x | $.
// A group is a literal or the name of a rhythm. It expands in place, or with
// "/" fits into one unit in proportion to its durations.
const RHYTHM_RULES = String.raw`

  PriExpr
      += rhythmLiteral  -- rhythm

  // T.pips and T.acts: the two halves of a bon. Lexical: no space around
  // the point, so A . pips with spaces is still Cog with a name pips.
  PriExpr
      += halfRead  -- half

  halfRead
      = (ident | "_" | "$") "." ("pips" | "acts") ~(alnum | "_")

  // (X).pips and (X).acts: a half of any expression. No space after ")".
  PriExpr
      += "(" Expr ")" #halfSuffix  -- parenHalf

  halfSuffix
      = "." ("pips" | "acts") ~(alnum | "_")

  AtIndexEntry
      += AtTarget hspaces? rhythmLiteral &(atIndexSep | "]")  -- replaceRhythm

  rhythmLiteral
      = "<" hspace* rhythmPip (hspace* "," hspace* rhythmPip)* hspace* ">"

  // A word (xoox, in WORD_RULES) comes before a single act, which would take
  // only its first letter.
  rhythmPip
      = (rhythmWordGroup | rhythmAct | rhythmGroup) (hspace* "|" hspace* rhythmScale)?

  rhythmGroup
      = (rhythmLiteral | ident) (hspace* "/")?

  // The three letters are always acts here, also when the score has a name
  // x, o or r.
  rhythmAct
      = ("x" | "o" | "r") ~(alnum | "_")

  rhythmScale
      = (digit+ hspace*)? "/" hspace* digit+  -- fraction
      | digit+ "." digit+                     -- decimal
      | digit+                                -- whole
      | "$"                                   -- hole
      | ident                                 -- name

`;

// Rhythm words (docs/plans/compact-rhythm-words.md): xoox is <x, o, o, x>. A
// word is a second spelling of a rhythm literal, and its parse action builds
// the same RhythmLit.
//   _  hold the act before it for one more place
//   /  close a beat: the places since the last slash share one unit
// A word has two or more places, so x, o, r and x/ stay as they are. It is a
// complete token: a name that goes on after the letters (xor1, rest) is never
// split, so a slash before such a name ends the word.
// "//" starts a comment, so it never belongs to a word.
//
// rhythmNameShape is a word with no slash. It cannot be a name, so ident and
// callWord refuse it. x/o between square brackets is still a division: the
// arithmetic of a mot reads names, not words.
//
// These rules come last, so that a word is tried before a name or a rest.
const WORD_RULES = String.raw`

  ident
      := ~rhythmNameShape (letter | "_") (alnum | "_")+  -- withChars
      | letter                                           -- single

  rhythmWord
      = &wordStart wordBeat (~"//" "/" wordBeat?)*

  wordStart
      = actLetter wordChar      -- letters
      | actLetter "/" wordBeat  -- slash

  wordBeat
      = wordChar+ ~nameEnd

  nameEnd
      = alnum | "_"

  wordChar
      = actLetter | "_"

  actLetter
      = "x" | "o" | "r"

  rhythmNameShape
      = actLetter wordChar+ ~nameEnd

  PriExpr
      += rhythmWord  -- rhythmWord

  // xoox.count: a property of the word itself.
  PriExpr
      += rhythmWord "." memberProp  -- wordRead

  AtIndexEntry
      += AtTarget hspaces? rhythmWord &(atIndexSep | "]")  -- replaceRhythmWord

  // @0 x/o divides two names, as it did before 16.1 and as [x/o] does. As a
  // rhythm it is xo. Tried first. @0 x/xr/ is not arithmetic, so it is a word.
  AtIndexEntry
      += AtTarget hspaces? &letterDivision SingleValue &(atIndexSep | "]")  -- replaceDivision

  letterDivision
      = actLetter "/" actLetter ~nameEnd

  // A word as a group of a rhythm literal: <xoox | 2, x>. A slash after a
  // space fits all of it into one unit.
  rhythmWordGroup
      = rhythmWord (hspace+ "/")?

  // Parses only to give an error: a word as an item of a pitch mot.
  Entry
      += wordInMot  -- word

  NestedElem
      += wordInMot  -- word

  wordInMot
      = &rhythmNameShape rhythmWord (~("," | "]" | nl) any)*

`;

// With no calls: the grammar that gives the message of a program that does
// not parse, so that the message does not list the call forms.
const gNoCalls = ohm.grammar(flatten(BASE, PIN_RULES + '\n\n' + ELISION_RULES + '\n\n' + RHYTHM_RULES + '\n\n' + WORD_RULES));

// 14.0: user operators. One new alternative reads a call word after a
// complete MulExpr, and a flat tail after it: the operands, operators and
// postfixes that follow, in source order. The parse action of the call groups
// the tail (see resolveCall in index.js), because the grammar cannot know
// which names take a right operand.
const CALL_RULES = String.raw`

  // X name Y, X name: a call. Tried before the 13.0 alternatives, which never
  // match a call word, so every program that parses under 13.0 parses the
  // same way here. A call word does not touch what stands before it: the
  // lexified ~#nameChar is read before any space is skipped, so r_x is never
  // the rest r and a call _x, and (A d)nb is not a call.
  MulExpr
      += MulExpr ~#nameChar callWord (~#(nameChar callWord) CallItem)*  -- call

  // A word with no operator before it (P xoox). Parses only to give an error.
  // Not in WORD_RULES: Ohm cannot write the message of a failure at ~#, and
  // gNoCalls is the grammar that writes them.
  MulExpr
      += MulExpr ~#nameChar rhythmWord PostfixExpr*  -- wordNoOperator

  // @N name ...: the replace of 13.0 (13.0 tried chain first, but chain
  // never matched a name right after the target). Read first, so that a call
  // in chain does not take it. @N name word ... is left to chain. The name
  // must stand apart from the target: @1hi keeps the reading of 13.0.
  AtIndexEntry
      += &(AtTarget #hspaces callWord) ~(AtTarget hspaces? ident callWord) AtTarget hspaces? SingleValue &(atIndexSep | "]")  -- replaceWord

  // @N %: the placed voice replaces the target (14.0, in a frame op).
  AtIndexEntry
      += AtTarget hspaces? "%" &(atIndexSep | "]")  -- replaceFrame

  // One part of the tail of a call. The postfixes come first, with the
  // lookaheads of their PostfixExpr forms. An operand is a PriExpr: the
  // postfixes after it are parts of their own.
  CallItem
      = "/"                                   -- subdivide
      | tieOp                                 -- tie
      | dots ~RandNum                         -- dotsPost
      | delayOp ~("[" | "|") PostfixArg       -- delayArg
      | delayOp ~("[" | "|")                  -- delayBare
      | anticOp ~"[" PostfixArg               -- anticArg
      | anticOp ~"["                          -- anticBare
      | ":" "|" (TimeScale | NumRef)          -- fill
      | ":" RandNum                           -- repeatRand
      | ":" NumRef                            -- repeatName
      | ":" "%"                               -- fillFrame
      | "\\" RandNum                          -- dropRand
      | binOp PostfixExpr                     -- bin
      | kOp KeySpec                           -- key
      | ~callOpLetter &(ident "." memberProp) PriExpr  -- propOperand
      | callWord                              -- word
      | ~callOpLetter ~zipOp ~"<" PriExpr     -- operand
      | letter ~(alnum | "_") &("," | ")" | "]" | nl | end)  -- letterOperand

  // The binary operators of MulExpr, longest first.
  binOp
      = ".*" | ".^" | dotStepsOp | ".->" | dotJamOp | dotDurOp | dotMirrorOp | dotLensOp | dotTieOp | ".,"
      | stepsOp | "->" | jamOp | durOp | mirrorOp | lensOp | foldOp | pickOp
      | "*" | "^" | ".~" | "." | "~" | "@" | ">" | "||"

  // A name of two or more characters in the place of an operator. Single
  // letters stay with the built-in operators. A property read (food.count)
  // is read as an operand before a name is read as a call word.
  // A rhythm word (xoox) is an operand, never a call.
  callWord = ~rhythmNameShape (letter | "_") (alnum | "_")+

  // The operator letters that cannot be an operand in a call tail. The rest
  // r can.
  callOpLetter = ("a" | "d" | "f" | "j" | "k" | "l" | "m" | "p" | "s" | "t" | "z") ~(alnum | "_")

  // $ (14.0): the right hole. It stands where an operand can, and, in a mot,
  // where a name can ([0...$ - 1], [$], {0, $}, $.count). Right after a
  // curly, $ is the old pin (see seedSuffix in CruxPins).
  PriExpr
      += "$" ~("." memberProp)  -- dollar

  MemberAccess
      += "$" "." memberProp  -- dollar

  NumRef
      := ident | "$"

  RefStep
      := ~((ident | "$") valueEnd) RefArithExpr

  // A call in a mot stands in parentheses: [(A win 2), 9]. bareCall parses
  // only to give the error that says so. Its lookahead reads only a name or
  // a number and a word, so it costs little on the values 13.0 reads.
  SingleValue
      := &((ident | number) callWord) MulExpr          -- bareCall
      | SingleValue hspaces? "&" ~"&" hspaces? DiadValue  -- diad
      | MotLiteral hspaces? "*" hspaces? MotLiteral   -- inlineMulMots
      | MotLiteral "/"                                -- motSubdivide
      | NestedMotLiteral "/"                          -- nestedSubdivide
      | NestedMotLiteral
      | NestedMotAbbrev
      | MotLiteral
      | ~(Pip valueEnd) MotNum
      | Pip
      | Range
      | Curly
      | CurlyPip
      | (ident | "$") hspaces? "*" hspaces? MotLiteral      -- inlineMulRefMot
      | "(" Expr ")"                                -- exprInMot
      | (ident | "$")                                   -- refInMot

  DiadValue
      := Pip
      | Range
      | Curly
      | CurlyPip
      | (ident | "$")                           -- refInDiad
      | "(" Expr ")"                            -- exprInDiad

  CurlyEntry
      := RefRange  -- range
      | number "/" number  -- frac
      | number  -- num
      | MemberAccess  -- member
      | (ident | "$")   -- ref

  nameChar = alnum | "_"

`;

const g = ohm.grammar(flatten(BASE, PIN_RULES + '\n\n' + ELISION_RULES + '\n\n' + RHYTHM_RULES + '\n\n' + CALL_RULES + '\n\n' + WORD_RULES));


// === Main Implementation ===
// (golden is provided by the Doh.Module callback parameter above)
// this just makes the code portable to golden
golden._crux_uuid_cnt = 1;
golden.getCruxUUID = function() {
  return '' + golden._crux_uuid_cnt++;
}


// Grammar is now imported from grammar.js

// Helper to wrap primitive values for arithmetic expressions
function wrapArithNode(node) {
  if (typeof node === 'number') {
    return new ArithNumber(node);
  }
  return node;
}

// Names that an assignment cannot make usable. r in a mot is always the rest,
// and count, duration, length and indexes after a dot are always properties.
// A program may still assign to one, so the parse records a warning. An
// operator letter (a d k p t z, and the removed f j l m s) gets no warning
// (15.2): as an operand the name reads as the name.
const RESERVED_OPERATOR_NAMES = {
  r: ['the rest', 'a rest'],
  // Properties (12.0). A.count is always the property, never the dot operator
  // with a name count.
  count: ['the pip count property (A.count)', 'the property'],
  duration: ['the time property (A.duration)', 'the property'],
  length: ['the old name of the pip count property (A.length, now A.count)', 'the property'],
  indexes: ['the index property (A.indexes)', 'the property'],
};

// Warnings found by the parse in progress. parseInternal resets it.
let _parseWarnings = [];

// Warnings found by the run in progress (crux_interp resets it). One per
// position: an operator evaluated many times warns once.
let _runWarnings = null;
function noteRunWarning(w) {
  if (!_runWarnings) return;
  if (_runWarnings.some(x => x.kind === w.kind && x.position === w.position)) return;
  _runWarnings.push(w);
}

// The env key a global op binds to the voice it is working on (_).
const GLOBAL_PLACEHOLDER_KEY = '__globalPlaceholder__';

// The env key that holds the frame duration once Crux knows it (12.0): from
// the start of a run when it is declared or the host passes it. A Symbol, so
// that no name in a program can be the same key.
const FRAME_KEY = Symbol('frameDuration');

// The frame declaration of the parse in progress, and whether an expression
// statement came before the statement being parsed (reset by
// parseWithWarnings).
let _frameDecl = null;
let _seenExprStmt = false;

// Frame ops (12.0): a frame op came before the statement being parsed, in the
// program text (reset by parseWithWarnings).
let _seenFrameOp = false;

// The env key a frame op binds to the placed voice it is working on (%). A
// Symbol, as FRAME_KEY is.
const FRAME_VOICE_KEY = Symbol('frameVoice');

// The free holes of each name defined so far, in the parse in progress (14.0;
// reset by parseWithWarnings, from the host's bindings). A hole is free when
// nothing in the expression fills it: "_" (the left hole), "%" (the frame).
// A name with a free hole is open: its definition is deferred. In 13.0 terms
// a name is deferred when its expression uses _, or uses a name that is
// deferred: wl = _.count, then n = wl - 1.
let _holesTable = new Map();

// The holes written in the statement being parsed (14.0). The parse action
// of each hole adds it, so that a hole in a mot that the parse folds away
// (as [[_.count | 0]/]) still counts, as the flags of 13.0 did.
let _writtenHoles = new Set();

// A property read with its place, for the error of the frame (14.0). Not
// enumerable: the AST shape stays as before.
function withSource(read, node) {
  Object.defineProperty(read, 'source', { value: node.source });
  return read;
}

// A definition with the place of its name, for errors in a call (14.0).
function placed(assign, nameNode) {
  assign.where = sourcePlace(nameNode);
  return assign;
}

// The input and position map of the parse in progress (14.0), so that the
// places a call keeps for its errors are in the source as given (with ";").
let _parseInput = null;
let _parsePositionMap = null;

// "line L, col C" of a parse node, in the source as given.
function sourcePlace(node) {
  try {
    const at = node.source.startIdx;
    if (_parseInput === null) {
      const lc = node.source.getLineAndColumn();
      return `line ${lc.lineNum}, col ${lc.colNum}`;
    }
    const pos = _parsePositionMap ? (_parsePositionMap[at] ?? at) : at;
    const before = _parseInput.slice(0, pos).split('\n');
    return `line ${before.length}, col ${before[before.length - 1].length + 1}`;
  } catch (e) {
    return '';
  }
}

// A name read in a value: $ is the right hole (14.0).
function noteHoleName(name) {
  if (name === '$') _writtenHoles.add('$');
}

// Parse an expression and return it with the holes written in it.
function parseWritten(expr) {
  const saved = _writtenHoles;
  _writtenHoles = new Set();
  try {
    const parsed = expr.parse();
    return { parsed, written: _writtenHoles };
  } finally {
    _writtenHoles = saved;
  }
}

// The free holes of an AST. lookup(name) gives the free holes of a name it
// uses (as a Ref, a NumRef or name.count), or undefined. With written, the
// holes written in the AST count too: _, _.count and the like, and %. A read
// of %.duration is not a hole.
function freeHoles(ast, lookup, written = true) {
  const holes = new Set();
  const seen = new Set();
  const add = set => { if (set) for (const h of set) holes.add(h); };
  const walk = node => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node instanceof GlobalPlaceholder) { if (written) holes.add('_'); return; }
    if (node instanceof FramePlaceholder) { if (written) holes.add('%'); return; }
    if (node instanceof MemberAccess) {
      if (node.placeholder) { if (written) holes.add('_'); } else if (node.objName === '$') { if (written) holes.add('$'); } else if (!node.frame) add(lookup(node.objName));
      return;
    }
    if (node instanceof Ref || node instanceof NumRef) {
      if (node.name === '$') { if (written) holes.add('$'); } else add(lookup(node.name));
      return;
    }
    if (node instanceof Call) {
      // A call fills the _ and $ of its name; a free % of the name stays.
      const callee = lookup(node.name);
      if (callee && callee.has('%')) holes.add('%');
      walk(node.left);
      walk(node.right);
      return;
    }
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node instanceof Map || node instanceof Set) return;
    for (const k of Object.keys(node)) walk(node[k]);
  };
  walk(ast);
  return holes;
}

// The free holes of a name, from the table of the parse in progress.
function tableHoles(name) {
  return _holesTable.get(name);
}

// The table of free holes a parse starts from: the host's bindings (seedEnv).
// A binding from crux_env carries its holes. For any other MacroBinding they
// are worked out from its expression, against the whole seed: a name it uses
// is looked up in the seed, and its own name means the binding it had before
// (MacroBinding.self). A cycle adds no holes. Any other value is closed.
function holesTableFrom(seedEnv) {
  const table = new Map();
  if (!seedEnv) return table;
  const seed = seedEnv instanceof Map ? seedEnv : new Map(seedEnv);
  const memo = new Map();
  const busy = new Set();
  const holesOf = binding => {
    if (!(binding instanceof MacroBinding)) return new Set();
    if (binding.holes) return new Set(binding.holes);
    if (memo.has(binding)) return memo.get(binding);
    if (busy.has(binding)) return new Set();
    busy.add(binding);
    const self = binding.self;
    const lookup = name => {
      const b = self && name === self.name ? (self.had ? self.prior : undefined) : seed.get(name);
      return b === undefined ? undefined : holesOf(b);
    };
    const holes = freeHoles(binding.expr, lookup, true);
    busy.delete(binding);
    memo.set(binding, holes);
    return holes;
  };
  for (const [name, value] of seed) {
    if (typeof name === 'string') table.set(name, holesOf(value));
  }
  return table;
}

// A seedEnv as an entry point takes it: the entries for the parse, and what
// the run reads. A Map or an array is read again; a one-shot iterator gives
// the run a one-shot iterator over the same entries, as before 14.0.
function splitSeed(seedEnv) {
  if (!seedEnv || seedEnv instanceof Map || Array.isArray(seedEnv)) return { parseSeed: seedEnv || null, runSeed: seedEnv };
  const once = typeof seedEnv[Symbol.iterator] === 'function' && seedEnv[Symbol.iterator]() === seedEnv;
  const entries = [...seedEnv];
  return { parseSeed: entries, runSeed: once ? entries[Symbol.iterator]() : entries };
}

// Parse an assignment's expression and report whether it is deferred: it has
// a free hole. Records the name's free holes in the table.
function parseNotingPlaceholder(expr, name) {
  const { parsed, written } = parseWritten(expr);
  // A % operand makes an open name (14.0): the statement that uses it is a
  // frame op.
  const holes = new Set([...written, ...freeHoles(parsed, tableHoles, false)]);
  _holesTable.set(name, holes);
  return { parsed, usesPlaceholder: holes.size > 0, holes };
}

// A mot literal from its parsed values. Any Mot literal inside it is a nested
// subdivision, converted recursively to NestedMot, so that hierarchical
// nesting like [0, [1, [2,3]]] yields [0, 1/2, 2/4, 3/4].
function motLiteralFromValues(parsedValues) {
  const wrapNestedDeep = (val) => {
    if (val instanceof Mot || val instanceof NestedMot) {
      const inner = Array.isArray(val.values) ? val.values.map(wrapNestedDeep) : [];
      return new NestedMot(inner);
    }
    return val;
  };
  return new Mot(parsedValues.map(wrapNestedDeep));
}

// The line and column of a parse node, from 1, or {} with no position.
function lineAndCol(node) {
  try {
    const lc = node.source.getLineAndColumn();
    return { line: lc.lineNum, col: lc.colNum };
  } catch (e) { return {}; }
}

// Rhythm words (16.1, WORD_RULES in grammar.js). A word starts with an act
// letter and has two or more places. A place is a letter or "_".
const RHYTHM_WORD = '[xor](?:/?[xor_])(?:/?[xor_])*/?';
const isRhythmWord = text => new RegExp(`^${RHYTHM_WORD}$`).test(text);

// The items of the RhythmLit of a word: one for each x, o and r, each with
// the time of its place and of the holds after it. The places of a beat share
// one unit. A place after the last slash is a unit. The times add as
// fractions and divide once, so that x_x_x/ has the same scales as <x | 2/5, ...>.
// A scale of one unit is null, as in a literal that writes no "|".
function wordItems(node) {
  const start = node.source.startIdx;
  const { line, col } = lineAndCol(node);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const items = [];
  const times = [];
  const beats = node.sourceString.split('/');
  let at = 0;
  beats.forEach((beat, b) => {
    const share = b < beats.length - 1 ? beat.length : 1;
    for (const ch of beat) {
      if (ch !== '_') {
        items.push({ act: ch, scale: null, pos: start + at, where: line ? `Line ${line}, col ${col + at}: ` : '' });
        times.push([0, 1]);
      }
      const [n, d] = times[times.length - 1];
      const num = n * share + d;
      const den = d * share;
      const k = gcd(num, den);
      times[times.length - 1] = [num / k, den / k];
      at++;
    }
    at++; // the slash
  });
  items.forEach((item, i) => {
    const [n, d] = times[i];
    if (n !== d) item.scale = n / d;
  });
  return items;
}

// The at-index entry that puts a rhythm in place of its target.
function replaceWithRhythm(targetNode, lit, entry) {
  const t = targetNode.parse();
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: lit.parse(), text: entry.sourceString.trim(), pos: targetNode.source.startIdx, replace: true };
}

function noteReservedName(nameNode) {
  const name = nameNode.sourceString;
  if (!Object.prototype.hasOwnProperty.call(RESERVED_OPERATOR_NAMES, name)) return;
  _parseWarnings.push({
    kind: 'reserved-name',
    name,
    position: nameNode.source.startIdx,
    message: `"${name}" is ${RESERVED_OPERATOR_NAMES[name][0]}. Assigning to it makes a name that later code can read as ${RESERVED_OPERATOR_NAMES[name][1]}. Use another name.`,
  });
}

// Jam (12.0) is the cog form .j only. The fan j, and d and .d (the 11.1 names
// of jam), are parse errors that name the new form.
const JAM_ERRORS = {
  'j': '"j" has no fan form since Crux 12.0. To set timeScales write "A .j R"; with one pip on the right it sets them all, as in "A .j [| 2]". To replace a pip write "A @ [@i value]". tools/migrate-jam.js rewrites old programs.',
  'd': '"X d [..]" was the Crux 11.1 name of jam. Write ".j": "A .j R" sets the timeScales of A from R. Since 12.2, "X d" with no bracket delays the pips of X. tools/migrate-jam.js rewrites old programs.',
  '.d': '".d" was the Crux 11.1 name of jam. Write ".j": "A .j R" sets the timeScales of A from R. tools/migrate-jam.js rewrites old programs.',
};

// Read only by tools/migrate-jam.js: parse and run j, .j, d and .d as in
// Crux 11.1, to compare an old program with its rewrite.
let _legacyJam = false;

// 16.0 removed ".j", the negative timescale and the rest inside a pitch mot:
// a rhythm mot and "rev" say each of them. They still parse, to give an error
// that names the form to write. Read only by tools/migrate-rhythm.js: run the
// three old forms as in Crux 15, to compare an old program with its rewrite.
let _legacyRhythm = false;
const MIGRATE_RHYTHM = ' tools/migrate-rhythm.js rewrites old programs.';
const RHYTHM_ERRORS = {
  jam: '".j" was removed in Crux 16.0. Join a rhythm to the pitches: "[4, 2] . <x | 3, x>". To change one act of a joined mot write "T @ [@-1 <x | 4>]", and to scale all of them "T.pips . (T.acts . <x | 2>)".' + MIGRATE_RHYTHM,
  neg: 'A negative timescale was removed in Crux 16.0. To play a mot backward write "X rev": "X, X rev" for "X * [0, 0 | -1]".' + MIGRATE_RHYTHM,
  rest: 'A rest inside a pitch mot was removed in Crux 16.0. Put the rest in a rhythm: "[4, 2] . <x, r, x>" for "[4, r, 2]", and "<r | 8>" for "[r | 8]". A rest alone is still "r" or "r | 8".' + MIGRATE_RHYTHM,
};
// An entry of a mot literal that is a rest: "r", "r | 2", "r: 3".
const REST_ENTRY = /^r(?![A-Za-z0-9_])/;
function refuseRestEntries(list) {
  if (_legacyRhythm) return;
  for (const child of list.asIteration().children) {
    if (REST_ENTRY.test(child.sourceString.trim())) throw atEntryError(child, RHYTHM_ERRORS.rest);
  }
}
function refuseNegative(pip) {
  if (!_legacyRhythm && pip.timeScale < 0) throw new Error(RHYTHM_ERRORS.neg);
}
function refuseWrittenNegative(node, value) {
  // A fill time is not a timescale: it has its own message.
  if (!_legacyRhythm && !_inFillTarget && typeof value === 'number' && value < 0) throw atEntryError(node, RHYTHM_ERRORS.neg);
  return value;
}

// 12.0 removed steps (s, .s), fold (f) and lens (l, .l): each is a short form
// of the core operators. They still parse, to give an error that names the
// form to write. Read only by tools/migrate-steps-fold-lens.js: parse and run
// them as in 11.1, to compare an old program with its rewrite.
let _legacyStepsFoldLens = false;

// tools/migrate-user-operators.js: read "$" after a curly as the pin of 13.0
// (frozen, or frozen-seeded with a name). Otherwise it is an error that names
// "==" (14.0).
let _legacyPins = false;

// Phrase elision (A <> B, A <n> B, A <?> B, A <n?> B; see
// docs/plans/phrase-elision.md). On. The grammar always reads it; the parse
// refuses it when this is off. Set by _cruxInternals.setElision (tests).
let _elision = true;
// Tests: when on, a voice that is a rhythm keeps its acts in the result, so
// that a test can read them. Set by _cruxInternals.setKeepActs.
let _keepActs = false;
const STEPS_FOLD_LENS_ERRORS = {
  s: '"X s [k]" (steps with a mot on the right) was removed in Crux 12.0. Write "X * [0...k]": [0, 3] * [0...2] plays [0, 3] 0, 1 and 2 steps up. Since 13.0, postfix "X ..." fills the leaps of X with steps: [0, 3] ... plays [0, 1, 2, 3].',
  '.s': '".s" (cog steps) was removed in Crux 12.0. Write "X . [[0...k]]": [0, 3] . [[0...2]] makes each pip a run of three.',
  f: '"f" (fold) was removed in Crux 12.0. Write "X, X rev * [k]": X, then X backwards k steps up.',
  l: '"l" (lens) was removed in Crux 12.0. For the windows of k pips of a name N with at least k pips, write "N p ([0...k - 1] * [0...N.count - k])".',
  '.l': '".l" (cog lens) was removed in Crux 12.0. For a window of k pips from each pip of a name N, write "(N, N) p ([0...k - 1] * N.indexes)".',
};
const STEPS_FOLD_LENS_RULES = { MulExpr_steps: 's', MulExpr_dotSteps: '.s', MulExpr_fold: 'f', MulExpr_lens: 'l', MulExpr_dotLens: '.l' };
function stepsFoldLensError(node, op) {
  return atEntryError(node, STEPS_FOLD_LENS_ERRORS[op] + ' tools/migrate-steps-fold-lens.js rewrites old programs.');
}

// 12.0: "!" or "!N" stands alone on its line. Only a comment can follow it.
// The grammar still reads a statement next to "!", so that this check can
// give a plain message. A line is a logical line: the parse text has each ";"
// as a newline.
function checkBangLine(bang, offsetOpt) {
  const text = bang.source.sourceString;
  const isBlank = c => c === ' ' || c === '\t';
  const isNl = c => c === '\n' || c === '\r';
  let i = bang.source.startIdx - 1;
  while (i >= 0 && isBlank(text[i])) i--;
  const before = i >= 0 && !isNl(text[i]) ? text[i] : null;
  let j = offsetOpt.numChildren ? offsetOpt.source.endIdx : bang.source.endIdx;
  while (j < text.length && isBlank(text[j])) j++;
  const after = j < text.length && !isNl(text[j]) && !text.startsWith('//', j) ? text[j] : null;
  if (before === null && after === null) return;
  const mark = '"' + text.slice(bang.source.startIdx, offsetOpt.numChildren ? offsetOpt.source.endIdx : bang.source.endIdx).trim() + '"';
  let fix;
  if (before === '!' || after === '!') fix = 'Put each "!" on a line of its own.';
  else if (before !== null) fix = `Move the statement before ${mark} to the line above.`;
  else fix = `Move the statement after ${mark} to the next line.`;
  throw atEntryError(bang, `${mark} must stand alone on its line. Only a comment can follow it. ${fix}`);
}

// .length still reads the pip count (12.0), with a warning that names .count.
// tools/migrate-length.js rewrites old programs. A node can be parsed twice
// (MotNum_stepOrExpr), so one warning per position.
function noteDeprecatedProperty(propNode) {
  if (propNode.sourceString !== 'length') return;
  const position = propNode.source.startIdx;
  if (_parseWarnings.some(w => w.kind === 'deprecated-property' && w.position === position)) return;
  _parseWarnings.push({
    kind: 'deprecated-property',
    name: 'length',
    position,
    message: 'The property .length is deprecated. Write .count: A.count is the number of pips in A, and A.duration is its time. tools/migrate-length.js rewrites old programs.',
  });
}

// The operators that are errors on a frame on their left (12.0), by the name
// of their grammar case, with the reason.
const FRAME_OP_LENGTHS = 'it would give voices of different lengths';
const FRAME_OP_RESTS = 'it moves notes by the pad rests of each voice';
const FRAME_OP_REFUSED = {
  MulExpr_dot: ['.', FRAME_OP_LENGTHS], MulExpr_dotStar: ['.*', FRAME_OP_LENGTHS], MulExpr_dotExpand: ['.^', FRAME_OP_LENGTHS],
  MulExpr_dotSteps: ['.s', FRAME_OP_LENGTHS], MulExpr_dotJam: ['.j', FRAME_OP_LENGTHS], MulExpr_dotLens: ['.l', FRAME_OP_LENGTHS],
  MulExpr_dotZip: ['.,', FRAME_OP_LENGTHS], MulExpr_lens: ['l', FRAME_OP_LENGTHS],
  MulExpr_pick: ['p', FRAME_OP_LENGTHS], MulExpr_atIndex: ['@', FRAME_OP_LENGTHS],
  PostfixExpr_drop: ['\\', FRAME_OP_LENGTHS], PostfixExpr_dropRand: ['\\', FRAME_OP_LENGTHS],
  PostfixExpr_stepsBare: ['s', FRAME_OP_LENGTHS], PostfixExpr_stepsArg: ['s', FRAME_OP_LENGTHS],
  PostfixExpr_dotsPost: [null, FRAME_OP_LENGTHS],
  PostfixExpr_delayBare: ['d', FRAME_OP_RESTS], PostfixExpr_delayArg: ['d', FRAME_OP_RESTS],
  PostfixExpr_anticBare: ['a', FRAME_OP_RESTS], PostfixExpr_anticArg: ['a', FRAME_OP_RESTS],
  MulExpr_rotate: ['~', FRAME_OP_RESTS], MulExpr_dotRotate: ['.~', FRAME_OP_RESTS], ZipExpr_zip: ['z', FRAME_OP_RESTS],
  MulExpr_motTimeScale: ['||', 'it is deprecated'],
};

// True if the chain of leftmost operands from a parse node reaches %, with
// no call on the way: the shape of a frame op in 13.0.
function leftChainIsFrame(node) {
  for (let n = node; ;) {
    if (n.ctorName === 'PriExpr_frame') return true;
    if (n.isTerminal() || n.ctorName === 'MulExpr_call') return false;
    if (n.ctorName === 'PriExpr_parens') { n = n.child(1); continue; }
    n = n.child(0);
  }
}

// % can stand in any operand position (14.0). An operator that refuses the
// frame is refused here, as in 13.0, when its left operand reaches % by the
// chain of leftmost operands with no call: the outermost one first. Anything
// else the run refuses when the left operand has the mark (see
// frameMarked), in a call too.
function checkFrameOpForm(expr) {
  const walk = n => {
    if (n.isTerminal()) return;
    const name = n.ctorName;
    // A removed operator (12.0) gives its own error, not a frame error.
    if (!_legacyStepsFoldLens && STEPS_FOLD_LENS_RULES[name]) throw stepsFoldLensError(n.child(1), STEPS_FOLD_LENS_RULES[name]);
    const refused = FRAME_OP_REFUSED[name];
    if (refused && leftChainIsFrame(n.child(0))) {
      // Postfix dots name the spelling that was written: ... or ..
      const op = refused[0] || n.child(1).sourceString;
      throw atEntryError(n, `"${op}" cannot work on the frame: ${refused[1]}. Use _, which has no such limit.`);
    }
    n.children.forEach(walk);
  };
  walk(expr);
}

// The rule of 13.0 that one part of a call tail stands for, or null for a
// call word or an operand.
function frameTailRule(c) {
  const kind = c.ctorName.startsWith('CallItem_') ? c.ctorName.slice('CallItem_'.length) : null;
  if (kind === 'bin') return `MulExpr_${BIN_BY_TEXT[c.child(0).sourceString.trim()]}`;
  if (kind === 'key') return 'MulExpr_key';
  const rename = { tie: 'tiePostfix', repeatRand: 'repeatPostRand', repeatName: 'repeatPostName' };
  if (CALL_POSTFIX.has(kind)) return `PostfixExpr_${rename[kind] || kind}`;
  return null;
}

// The text of the refused operator of one part of a call tail.
function frameTailOp(c) {
  const refused = FRAME_OP_REFUSED[frameTailRule(c)];
  return (refused && refused[0]) || c.child(0).sourceString.trim();
}

// The parse actions, with the refusal of the frame on each operator of
// FRAME_OP_REFUSED (14.0): the node gets the error it gives at the run when
// its left operand has the mark. The text is the parse error of 13.0.
function withFrameRefusals(actions) {
  for (const [rule, [op, why]] of Object.entries(FRAME_OP_REFUSED)) {
    const f = actions[rule];
    if (!f) continue;
    const wrapped = function (...args) {
      return noteFrameRefusal(f.apply(this, args), this, op || args[1].sourceString, why);
    };
    Object.defineProperty(wrapped, 'length', { value: f.length });
    actions[rule] = wrapped;
  }
  return actions;
}

// Give an operator node its refusal of the frame: node is the parse node of
// the operator, whose start is the place of the error.
function noteFrameRefusal(ast, node, op, why) {
  if (!ast || typeof ast !== 'object' || !frameLeftSlot(ast)) return ast;
  const source = node.source;
  Object.defineProperty(ast, 'frameRefuse', {
    configurable: true,
    value: () => {
      const e = atEntryError({ source }, `"${op}" cannot work on the frame: ${why}. Use _, which has no such limit.`);
      e.frameRefusal = true;
      return e;
    },
  });
  return ast;
}

// Where the left operand of an operator node is: [holder, key], or null.
function frameLeftSlot(ast) {
  if (ast instanceof ZipInfix) return [ast.parts, 0];
  if ('x' in ast) return [ast, 'x'];
  if ('expr' in ast) return [ast, 'expr'];
  return null;
}

// A declaration stands above the first expression statement, once.
function checkFrameDeclPlace(node) {
  if (_frameDecl) {
    throw atEntryError(node, 'A program has one frame declaration. Remove the second "%.duration = N".');
  }
  if (_seenExprStmt) {
    throw atEntryError(node, 'The frame declaration "%.duration = N" must stand above the first expression of the program. Move it to the top. Definitions can come before it.');
  }
}

function frameDeclValueError(node, what) {
  return atEntryError(node, `The frame duration takes a number, a fraction or arithmetic on numbers, such as "%.duration = 16 * 4". It takes no ${what}.`);
}

// True if an arithmetic AST holds a property read.
function usesMemberAccess(node) {
  if (node instanceof MemberAccess) return true;
  if (node && typeof node === 'object' && 'left' in node && 'right' in node) {
    return usesMemberAccess(node.left) || usesMemberAccess(node.right);
  }
  return false;
}

// X : A.duration repeats X A.duration times. That is seldom what is meant, so a
// count that is a direct .duration read warns and names the fill (12.0). Only a
// direct read: not through a name and not inside arithmetic.
function noteCountFromDuration(rn, spec, inMot = false) {
  if (!(spec instanceof MemberAccess) || spec.propName !== 'duration') return;
  if (rn.numChildren !== 1 || rn.child(0).ctorName !== 'MemberAccess') return;
  const read = rn.sourceString.trim();
  const fill = spec.frame ? ': %' : `: | ${read}`;
  const what = spec.frame ? 'the frame' : 'that time';
  _parseWarnings.push({
    kind: 'count-from-duration',
    name: read,
    position: rn.source.startIdx,
    message: inMot
      // A count on a pip, inside a mot (12.0): there is no fill inside a mot.
      ? `": ${read}" is a count: it repeats the pip ${read} times. There is no fill inside a mot. To repeat a mot until it lasts ${what}, write "${fill}" after the mot.`
      : `": ${read}" is a count: it repeats the mot ${read} times. To repeat the mot until it lasts ${what}, write "${fill}".`,
  });
}

// X | \N is a drop on the one pip "X |", so it leaves no pips. A pipe before
// the backslash is taken as a slip for the divide form | /N, and the warning
// names it. Returns true when it warned, so that the run gives no drop-all
// warning for the same operator.
function notePipeThenDrop(exprNode, bsNode, countNode) {
  const pip = exprNode.sourceString.trim();
  if (!pip.endsWith('|')) return false;
  const n = countNode.sourceString.trim();
  const position = bsNode.source.startIdx;
  if (_parseWarnings.some(w => w.kind === 'pipe-then-drop' && w.position === position)) return true;
  _parseWarnings.push({
    kind: 'pipe-then-drop',
    name: '\\',
    position,
    message: `"| \\${n}" is a drop, not a duration: it drops pips from the one pip "${pip}"${Number(n) === 0 ? '' : ', and the result has no pips'}. To divide the time of the pip by ${n}, write "| /${n}".`,
  });
  return true;
}

// One constructor per binary operator of MulExpr (14.0). The 13.0 parse
// actions and the tail of a call (resolveCall) share them. left parses the
// left operand when called, so that each operator keeps its order of checks
// and parses.
const BIN = {
  mul(left, _times, y) {
    return new Mul(left(), y.parse());
  },
  expand(left, _hat, y) {
    return new Expand(left(), y.parse());
  },
  dotStar(left, _dotStar, y) {
    return new Dot(left(), y.parse());
  },
  dotExpand(left, _dotHat, y) {
    return new DotExpand(left(), y.parse());
  },
  jam(left, j, y) {
    if (!_legacyJam) throw atEntryError(j, JAM_ERRORS.j);
    const op = new LegacyJamOp(left(), y.parse());
    op.opPos = j.source.startIdx; // read by tools/migrate-jam.js
    return op;
  },
  dotJam(left, _dj, y) {
    if (_legacyJam) return new LegacyDotJam(left(), y.parse());
    if (!_legacyRhythm) throw atEntryError(_dj, RHYTHM_ERRORS.jam);
    return new DotJam(left(), y.parse());
  },
  dur(left, d, y) {
    if (!_legacyJam) throw atEntryError(d, JAM_ERRORS.d);
    return new DotJam(left(), y.parse());
  },
  dotDur(left, dd, y) {
    if (!_legacyJam) throw atEntryError(dd, JAM_ERRORS['.d']);
    return new DotJam(left(), y.parse());
  },
  steps(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 's');
    return new Steps(left(), y.parse());
  },
  dotSteps(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, '.s');
    return new DotSteps(left(), y.parse());
  },
  oldSteps(_left, arrow, _y) {
    throw stepsArrowError(arrow, '->', '[0, 3] * [0...2]');
  },
  oldDotSteps(_left, arrow, _y) {
    throw stepsArrowError(arrow, '.->', '[0, 3] . [[0...2]]');
  },
  mirror(_left, op, _y) {
    throw mirrorRemovedError(op, 'm');
  },
  dotMirror(_left, op, _y) {
    throw mirrorRemovedError(op, '.m');
  },
  lens(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 'l');
    return new Lens(left(), y.parse());
  },
  dotLens(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, '.l');
    return new DotLens(left(), y.parse());
  },
  dotTie(_left, op, _y) {
    throw dotTieRemovedError(op);
  },
  dotZip(left, _dotcomma, y) {
    return new DotZip(left(), y.parse());
  },
  fold(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 'f');
    return new FoldOp(left(), y.parse());
  },
  pick(left, _p, y) {
    return new PickOp(left(), y.parse());
  },
  dot(left, _dot, y) {
    return new Dot(left(), y.parse());
  },
  rotate(left, _tilde, y) {
    return new RotateOp(left(), y.parse());
  },
  dotRotate(left, _dottilde, y) {
    return new DotRotate(left(), y.parse());
  },
  key(left, _k, spec) {
    return new KeyOp(left(), spec.parse());
  },
  atIndex(left, _at, y) {
    return new AtIndexOp(left(), y.parse());
  },
  displace(left, _gt, y) {
    return new DisplaceOp(left(), y.parse());
  },
  // || is the old mot timeScale operator (11.1). It still runs.
  motTimeScale(left, _doublePipe, y) {
    return new MotTimeScaleOp(left(), y.parse(), msg => atEntryError(y, msg));
  },
};

// One constructor per postfix operator (14.0), shared as BIN is. left parses
// the operand when called. leftNode is anything with a sourceString: the
// operand's parse node, or the text of the left side of a call.
const POST = {
  dropRand(left, leftNode, backslash, rn) {
    const piped = notePipeThenDrop(leftNode, backslash, rn);
    return new DropTransform(left(), rn.parse(), backslash.source.startIdx, piped);
  },
  subdivide(left) {
    return new Subdivide(left());
  },
  tie(left) {
    return new TieOp(left());
  },
  // Postfix dots (13.0): X ... fills each leap of X; X .. keeps only the
  // notes between its pips.
  dotsPost(left, dots) {
    return new DotsPost(left(), dots.sourceString === '..');
  },
  // Delay and anticipation (12.2): move the boundaries between pips.
  delay(left, arg) { return new BoundaryShift(left(), arg ? arg.parse() : null, 1); },
  antic(left, arg) { return new BoundaryShift(left(), arg ? arg.parse() : null, -1); },
  // X : | T fills the time T (12.0). T is a timeScale or a name.
  fill(left, target) {
    const saved = _inFillTarget;
    _inFillTarget = true;
    let time;
    try { time = target.parse(); } finally { _inFillTarget = saved; }
    return new FillOp(left(), time);
  },
  repeatRand(left, rn) {
    const parsedExpr = left();
    const randSpec = rn.parse(); // number or RandomRange/RandomChoice
    noteCountFromDuration(rn, randSpec);
    // If the randSpec parsed to a plain number, behave like numeric repeat
    if (typeof randSpec === 'number') {
      const zero = new Pip(0, 1);
      zero._pipeOnly = true; // a time-only pip stays time-only through a repeat
      const zeroMot = new Mot(Array(randSpec).fill(zero));
      return new Mul(parsedExpr, zeroMot);
    }
    return new RepeatByCount(parsedExpr, randSpec);
  },
  // X : name repeats X as many times as the number bound to name.
  repeatName(left, ref) {
    return new RepeatByCount(left(), ref.parse());
  },
  // X : % (12.0) is X : | %.duration.
  fillFrame(left) {
    return new FillOp(left(), frameDurationRead());
  },
};

// User operators (14.0). The grammar reads a call word after a complete
// MulExpr, then a flat tail (CallItem in grammar.js). resolveCall groups it.
// In this version every call is an error: parseInternal then gives the parse
// error of 13.0, so a program that does not parse under 13.0 gets the same
// message as before. callSummary (in _cruxInternals) runs the grouping alone,
// for the tests.

// The shapes callSummary passes: { name: 'bin' | 'post' }, or null.
let _callShapes = null;
// The summaries of the calls of the parse in progress, under callSummary.
let _callProbe = null;

// True if a parse node holds a call (14.0).
function cstHasCall(node) {
  if (node.ctorName === 'MulExpr_call') return true;
  return !node.isTerminal() && node.children.some(cstHasCall);
}

// True if a parse node holds a rhythm word (16.1).
function cstHasWord(node) {
  if (node.ctorName === 'rhythmWord') return true;
  return !node.isTerminal() && node.children.some(cstHasWord);
}

// The shape of a call from the free holes of its name: 'bin' when it has
// a free _ and a free $, 'post' when it has a free _ and no free $, null when
// it is not an operator.
function shapeOfHoles(holes) {
  if (!holes || !holes.has('_')) return null;
  return holes.has('$') ? 'bin' : 'post';
}

// The shape of a call of `name`, from the table of the parse in progress.
function callShape(name) {
  if (_callShapes) return _callShapes[name] ?? null;
  return shapeOfHoles(tableHoles(name));
}

// The holes as a short text, to keep on a call and compare at the use.
const holesKey = holes => [...(holes || [])].sort().join('');

// A name in the place of an operator that cannot be called there. The
// error says why, by what the name is.
function notAnOperatorError(n, name) {
  const holes = _callShapes ? null : tableHoles(name);
  if (!_callShapes && !holes) {
    // A glued operator letter (9.0): x l3 is x l 3 when l3 is not a name.
    const glued = /^([adfjklmpstz])([A-Za-z0-9_]+)$/.exec(name);
    if (glued) {
      const [, op, rest] = glued;
      let where = '';
      try { where = n.source.getLineAndColumnMessage(); } catch (e) { /* no position */ }
      return new Error(`${where}"${op}" is an operator and must not touch what follows it. Write "${op} ${rest}", not "${name}", or use another name if "${name}" is a name.`);
    }
    return atEntryError(n, `"${name}" stands where an operator goes, but no name "${name}" is defined above. A user operator is a name defined with _, as in "${name} = _ * [0, 7]", above the line that calls it.`);
  }
  if (holes && holes.has('$')) {
    return atEntryError(n, `"${name}" has $ but no _, so it cannot be called: it is a helper. Use it inside a definition that has _, as in "take = _ p ${name}".`);
  }
  if (holes && holes.has('%')) {
    return atEntryError(n, `"${name}" has only the frame % open, so it takes no operand. Write it alone as a statement.`);
  }
  return atEntryError(n, `"${name}" stands where an operator goes, but its definition has no _, so it is not a user operator. Write an operator between the two, as in "X, ${name}" or "X * ${name}".`);
}

// The binary operators of a call tail, by their text, to their BIN names.
const BIN_BY_TEXT = {
  '.*': 'dotStar', '.^': 'dotExpand', '.s': 'dotSteps', '.->': 'oldDotSteps', '.j': 'dotJam',
  '.d': 'dotDur', '.m': 'dotMirror', '.l': 'dotLens', '.t': 'dotTie', '.,': 'dotZip',
  s: 'steps', '->': 'oldSteps', j: 'jam', d: 'dur', m: 'mirror', l: 'lens', f: 'fold', p: 'pick',
  '*': 'mul', '^': 'expand', '.~': 'dotRotate', '.': 'dot', '~': 'rotate', '@': 'atIndex',
  '>': 'displace', '||': 'motTimeScale',
};

// The postfix kinds of a call tail (CallItem_<kind>).
const CALL_POSTFIX = new Set(['subdivide', 'tie', 'dotsPost', 'delayArg', 'delayBare', 'anticArg', 'anticBare',
  'fill', 'repeatRand', 'repeatName', 'fillFrame', 'dropRand']);

// Apply one postfix item of a call tail to an operand. left parses the
// operand; leftNode has the operand's text (for the drop warning).
function applyCallPostfix(kind, n, left, leftNode, sum) {
  const c = i => n.child(i);
  switch (kind) {
    case 'subdivide': return { ast: POST.subdivide(left), sum: `(/ ${sum})` };
    case 'tie': return { ast: POST.tie(left), sum: `(t ${sum})` };
    case 'dotsPost': return { ast: POST.dotsPost(left, c(0)), sum: `(${c(0).sourceString} ${sum})` };
    case 'delayArg': return { ast: POST.delay(left, c(1)), sum: `(d ${sum} ${c(1).sourceString.trim()})` };
    case 'delayBare': return { ast: POST.delay(left, null), sum: `(d ${sum})` };
    case 'anticArg': return { ast: POST.antic(left, c(1)), sum: `(a ${sum} ${c(1).sourceString.trim()})` };
    case 'anticBare': return { ast: POST.antic(left, null), sum: `(a ${sum})` };
    case 'fill': return { ast: POST.fill(left, c(2)), sum: `(: | ${sum} ${c(2).sourceString.trim()})` };
    case 'repeatRand': return { ast: POST.repeatRand(left, c(1)), sum: `(: ${sum} ${c(1).sourceString.trim()})` };
    case 'repeatName': return { ast: POST.repeatName(left, c(1)), sum: `(: ${sum} ${c(1).sourceString.trim()})` };
    case 'fillFrame': return { ast: POST.fillFrame(left), sum: `(: % ${sum})` };
    case 'dropRand': return { ast: POST.dropRand(left, leftNode, c(0), c(1)), sum: `(\\ ${sum} ${c(1).sourceString.trim()})` };
    default: throw new Error(`Crux: unknown postfix in a call: ${kind}`);
  }
}

// Group the tail of a call, left to right, as the binary operators are. A
// binary call takes the next operand: a PriExpr or a name, with the postfixes
// that follow it, since a postfix binds tighter than a binary operator. A
// postfix anywhere else applies to all of the left side: A nb t is (A nb) t.
// Returns { ast, summary }.
function resolveCall(node, leftNode, wordNode, tail) {
  const items = [{ kind: 'word', node: wordNode }];
  for (const it of tail.children) {
    const c = it.child(0);
    items.push({ kind: c.ctorName.slice('CallItem_'.length), node: c });
  }
  const base = node.source.startIdx;
  const textBefore = n => ({ sourceString: node.sourceString.slice(0, n.source.startIdx - base) });
  let acc = leftNode.parse();
  let sum = leftNode.sourceString.trim();
  for (let i = 0; i < items.length;) {
    const { kind, node: n } = items[i];
    if (kind === 'word') {
      const name = n.sourceString;
      const shape = callShape(name);
      if (shape === 'post') {
        acc = newCall(name, 'post', acc, null, n);
        sum = `(${name} ${sum})`;
        i++;
        continue;
      }
      if (shape !== 'bin') throw notAnOperatorError(n, name);
      const r = items[i + 1];
      // A one-letter name that is also an operator letter (t, d, a, p...) is
      // the right operand when it is defined: [1] pair t, with t = [7].
      const letterName = r && (r.kind === 'letterOperand'
        || (['tie', 'delayBare', 'anticBare'].includes(r.kind) && tableHoles(r.node.sourceString.trim()) !== undefined));
      if (!r || (r.kind !== 'operand' && r.kind !== 'propOperand' && r.kind !== 'word' && !letterName)) {
        throw atEntryError(n, `"${name}" takes a right operand, as in "X ${name} 3". Nothing that can be an operand follows it.`);
      }
      let right = r.kind === 'word' || letterName
        ? new Ref(r.node.sourceString.trim(), r.node.source.startIdx)
        : r.node.children[r.node.children.length - 1].parse();
      let rsum = r.node.sourceString.trim();
      let j = i + 2;
      for (; j < items.length && CALL_POSTFIX.has(items[j].kind); j++) {
        const prev = right;
        const out = applyCallPostfix(items[j].kind, items[j].node, () => prev, r.node, rsum);
        right = out.ast;
        rsum = out.sum;
      }
      acc = newCall(name, 'bin', acc, right, n);
      sum = `(${name} ${sum} ${rsum})`;
      i = j;
      continue;
    }
    const prev = acc;
    if (kind === 'bin') {
      const op = n.child(0);
      const text = op.sourceString.trim();
      acc = BIN[BIN_BY_TEXT[text]](() => prev, op, n.child(1));
      sum = `(${text} ${sum} ${n.child(1).sourceString.trim()})`;
    } else if (kind === 'key') {
      acc = BIN.key(() => prev, n.child(0), n.child(1));
      sum = `(k ${sum} ${n.child(1).sourceString.trim()})`;
    } else if (CALL_POSTFIX.has(kind)) {
      const out = applyCallPostfix(kind, n, () => prev, textBefore(n), sum);
      acc = out.ast;
      sum = out.sum;
    } else {
      const before = node.sourceString.slice(0, n.source.startIdx - base).trim();
      const prevItem = items[i - 1];
      const post = prevItem && prevItem.kind === 'word' && callShape(prevItem.node.sourceString) === 'post';
      throw atEntryError(n, post
        ? `"${prevItem.node.sourceString}" takes no right operand, so "${n.sourceString.trim()}" after "${before}" has no operator before it. Write an operator, as in "${before}, ${n.sourceString.trim()}".`
        : `"${n.sourceString.trim()}" follows "${before}" with no operator between them. Write an operator, as in "${before}, ${n.sourceString.trim()}".`);
    }
    const refused = FRAME_OP_REFUSED[frameTailRule(n)];
    if (refused) noteFrameRefusal(acc, node, frameTailOp(n), refused[1]);
    i++;
  }
  return { ast: acc, summary: sum };
}

// tools/migrate-user-operators.js: the replace entries whose value names an
// open name, recorded by the parse in progress, or null.
let _entryProbe = null;

// An entry with no operator (11.1): the value replaces the target.
function replaceEntry(targetNode, valueNode, text) {
  if (_entryProbe) {
    const lone = valueNode.child(0).ctorName === 'SingleValue_refInMot';
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(valueNode.sourceString.trim());
    const holes = name && tableHoles(name[0]);
    if (holes && holes.has('_')) {
      _entryProbe.push({ start: valueNode.source.startIdx, end: valueNode.source.endIdx, name: name[0], lone });
    }
  }
  const t = targetNode.parse();
  const value = motLiteralFromValues([valueNode.parse()]);
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: value, text, pos: targetNode.source.startIdx, replace: true };
}

// An entry @N name ... whose name is open (14.0): a call on the target. The
// value was read as the replace of 13.0, so the three shapes that can be a
// call are taken apart here: the name alone, name * [mot], and name * 2 (and
// other mot arithmetic, read as the mot expression). Any other shape is an
// error. Longer forms (@1 nb win 2) are read by chain.
function entryCall(entry, targetNode, valueNode, name, holes) {
  const text = entry.sourceString.trim();
  const target = targetNode.source.sourceString.slice(targetNode.source.startIdx, targetNode.source.endIdx).trim();
  const shape = shapeOfHoles(holes);
  const t = targetNode.parse();
  const nameNode = { source: valueNode.source };
  const call = () => {
    if (shape !== 'post') {
      throw atEntryError(entry, `at-index entry "${text}": "${name}" takes a right operand, as in "${target} ${name} 2".`);
    }
    return newCall(name, 'post', t, null, nameNode);
  };
  // The case of SingleValue: a named alternative, or MotNum for mot arithmetic.
  let v = valueNode.child(0);
  let ast = null;
  if (v.ctorName === 'SingleValue_refInMot') {
    ast = call();
  } else if (v.ctorName === 'SingleValue_inlineMulRefMot') {
    ast = new Mul(call(), v.child(4).parse());
  } else if (v.ctorName === 'MotNum' && v.child(0).ctorName === 'MotNum_stepOrExpr') {
    // The mot reading of name * 2: the call takes the place of the name.
    const mulNode = v.child(0).child(0);
    const parsed = mulNode.parse();
    let node = parsed;
    let parent = null;
    while (node && !(node instanceof Ref) && node.x) { parent = node; node = node.x; }
    if (node instanceof Ref && node.name === name && parent) {
      parent.x = call();
      ast = parsed;
    }
  }
  if (!ast) {
    throw atEntryError(entry, `at-index entry "${text}": "${name}" is a user operator, so the entry calls it on ${target}, and "${valueNode.sourceString.trim().slice(name.length).trim()}" cannot follow the call here. To put the value of ${name} in place of the pip, write "${target} [${name}]"; to call it and go on, write an operator after it, as in "${target} ${name} * [0, 7]".`);
  }
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: ast, text, pos: targetNode.source.startIdx };
}

// A call of a user operator (14.0): name, 'bin' or 'post', the left operand,
// the right operand or null, the place of the name, and the free holes the
// name had where the call is written.
class Call {
  constructor(name, shape, left, right, pos = null, holes = '', where = '') {
    this.name = name;
    this.shape = shape;
    this.left = left;
    this.right = right;
    this.pos = pos;
    this.holes = holes;
    this.where = where; // "line L, col C", for errors
  }

  eval(env) {
    const binding = env.get(this.name);
    const caller = _callStack.length ? _callStack[_callStack.length - 1].name : null;
    const at = caller ? `where "${caller}" calls it` : 'where it is called';
    if (!(binding instanceof MacroBinding) || binding instanceof OperandBinding) {
      throw new Error(`${this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : ''}"${this.name}" is called ${at}, but it is ${binding === undefined ? 'not defined' : 'not a user operator'} now.`);
    }
    const holes = holesOfBinding(binding, env);
    const shape = shapeOfHoles(holes);
    if (shape !== this.shape || holesKey(holes) !== this.holes) {
      const was = this.shape === 'bin' ? 'a right operand' : 'no right operand';
      const now = shape === 'bin' ? 'takes a right operand' : shape === 'post' ? 'takes no right operand' : 'is not a user operator';
      throw new Error(`${this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : ''}"${this.name}" took ${was} ${at}, but it ${now} now. A call keeps the shape and the holes its name had where the call is written: define the new "${this.name}" under another name.`);
    }
    // The body reads _ and $ as lazy operands, with the hole bindings of
    // this place. Names are looked up where the body runs, as for any name.
    const body = new Map(env);
    const [left, right] = this.operands(env);
    body.set(GLOBAL_PLACEHOLDER_KEY, left);
    if (right) body.set('$', right);
    else body.delete('$');
    _callStack.push({ name: this.name, where: this.where });
    try {
      return binding.evalIn(body);
    } catch (e) {
      // Name the call once for each call it went through.
      if (e && typeof e.message === 'string' && !(e._cruxCalls && e._cruxCalls.has(this))) {
        if (!e._cruxCalls) Object.defineProperty(e, '_cruxCalls', { value: new Set() });
        e._cruxCalls.add(this);
        e.message += `\nIn the body of "${this.name}"${binding.where ? ` (defined at ${binding.where})` : ''}, called at ${this.where || 'an unknown place'}.`;
      }
      throw e;
    } finally {
      _callStack.pop();
    }
  }
}

// The operand bindings of this call. Inside the read of an operand, the nth
// evaluation of this call in that read gets the same bindings at every read,
// so that reading an operand twice replays its choices (twice = _, _ on
// ([{0...99}] hold)). Anywhere else each evaluation gets new bindings.
//
// The bindings are new at each use of a locked name, but their records are
// not: inside a lock, the nth evaluation of this call in one use has the same
// records at every use (w = [0] up up, with up ?= _ * [{0...9}], is the same
// at each w). In a frame op the lock is that of the op, so the voices share
// the records too (14.0).
Call.prototype.operands = function (env) {
  const keys = lockedOperandKeys(this);
  const make = () => {
    const made = [new OperandBinding(this.left, env, '_'), this.right ? new OperandBinding(this.right, env, '$') : null];
    if (keys) made.forEach((b, side) => { if (b) b.recordKey = keys[side]; });
    return made;
  };
  const scope = _operandReads[_operandReads.length - 1];
  if (!scope) return make();
  const n = scope.counts.get(this) || 0;
  scope.counts.set(this, n + 1);
  let made = scope.owner.nested.get(this);
  if (!made) scope.owner.nested.set(this, made = []);
  if (!made[n]) made[n] = make();
  return made[n];
};

// The reads of operands in progress, innermost last: { owner, counts }.
const _operandReads = [];

// The calls being evaluated, innermost last (14.0), for errors.
const _callStack = [];

// A new call node from the resolver, with the holes of the name where it is
// written and its place.
function newCall(name, shape, left, right, n) {
  const where = sourcePlace(n);
  const holes = _callShapes ? (shape === 'bin' ? '$_' : '_') : holesKey(tableHoles(name));
  return new Call(name, shape, left, right, n.source.startIdx, holes, where);
}

// The free holes of a binding: from the parse that made it, or worked out
// from its expression with the bindings of env.
function holesOfBinding(binding, env, busy = new Set()) {
  if (binding.holes) return binding.holes;
  // Worked out for this run only: a host's binding is not changed.
  const cache = runState().holesCache || (runState().holesCache = new WeakMap());
  if (cache.has(binding)) return cache.get(binding);
  if (busy.has(binding)) return new Set();
  busy.add(binding);
  const self = binding.self;
  const lookup = name => {
    const b = self && name === self.name ? (self.had ? self.prior : undefined) : env.get(name);
    return b instanceof MacroBinding ? holesOfBinding(b, env, busy) : b === undefined ? undefined : new Set();
  };
  const holes = freeHoles(binding.expr, lookup, true);
  busy.delete(binding);
  cache.set(binding, holes);
  return holes;
}

const s = g.createSemantics().addOperation('parse', withFrameRefusals({
  Prog_empty(_leadingNls, _trailingNls) {
    return new Prog([], []);
  },

  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const sections = [firstSection.parse()];
    const offsets = [0];
    // Where each section after the first starts: the position of its "!", in
    // the parsed text. parseWithWarnings maps them to the original source.
    const starts = [0];
    for (const r of rests.children) {
      const { offset, stmts, start } = r.parse();
      sections.push(stmts);
      offsets.push(offset);
      starts.push(start);
    }
    const prog = new Prog(sections, offsets);
    prog.sectionStarts = starts;
    prog.frameDeclared = _frameDecl ? _frameDecl.duration : null;
    return prog;
  },

  ProgRest(sep, section) {
    // sep.child(1) is the "!" of the separator.
    return { offset: sep.parse(), stmts: section.parse(), start: sep.child(1).source.startIdx };
  },

  SectionSep(_pre, bang, offsetOpt, _post) {
    checkBangLine(bang, offsetOpt);
    // offsetOpt is an iteration of zero or one SectionOffset
    if (offsetOpt.numChildren === 0) return 0;
    return offsetOpt.child(0).parse();
  },

  SectionOffset_num(_h, num) {
    const n = Number(num.sourceString);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Section offset must be a non-negative finite number, got ${num.sourceString}`);
    }
    return n;
  },

  SectionOffset_frac(_h1, num, _h2, _slash, _h3, denom) {
    const a = Number(num.sourceString);
    const b = Number(denom.sourceString);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= 0) {
      throw new Error(`Section offset must be a non-negative finite number, got ${num.sourceString}/${denom.sourceString}`);
    }
    return a / b;
  },

  Section(_leadingNls, stmts) {
    return stmts.parse();
  },

  // An assignment whose expression uses _ depends on the voice a global op is
  // working on. It is deferred: bound with no evaluation, it adds nothing to
  // its section, and it is worked out each time a global op uses it. := with
  // _ is deferred the same way as =.
  EvalAssignStmt(name, _colonEquals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    if (usesPlaceholder) return placed(new MacroAssign(name.sourceString, parsed, true, true, holes), name);
    return new EvalAssign(name.sourceString, parsed);
  },

  MacroAssignStmt(name, _equals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    return placed(new MacroAssign(name.sourceString, parsed, true, usesPlaceholder, holes), name);
  },

  UnlockedAssignStmt(name, _equals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    return placed(new MacroAssign(name.sourceString, parsed, false, usesPlaceholder, holes), name);
  },

  // %.duration = N (12.0). A declaration, not a statement of a voice.
  FrameDeclStmt_num(_pct, _dot, _duration, _eq, expr, _end) {
    checkFrameDeclPlace(this);
    const parsed = expr.parse();
    if (usesMemberAccess(parsed)) throw frameDeclValueError(this, 'property read');
    const n = typeof parsed === 'number' ? parsed : parsed.eval(new Map());
    if (!Number.isFinite(n) || n <= 0) {
      throw atEntryError(this, `The frame duration must be a number above 0, got ${expr.sourceString.trim()}.`);
    }
    _frameDecl = new FrameDecl(n);
    return _frameDecl;
  },

  FrameDeclStmt_other(_pct, _dot, _duration, _eq, expr) {
    checkFrameDeclPlace(this);
    const text = expr.sourceString;
    throw frameDeclValueError(this, text.includes('{') ? 'curly' : /[A-Za-z_]/.test(text) ? 'name' : 'mot');
  },

  ExprStmt(expr) {
    _seenExprStmt = true;
    const { parsed, written } = parseWritten(expr);
    // Only a call fills $ (14.0).
    if (written.has('$') || freeHoles(parsed, tableHoles, false).has('$')) {
      throw atEntryError(this, HOLE_OUTSIDE);
    }
    // The phase of the statement comes from its free holes (14.0): the holes
    // written in it, and the free holes of the names it uses.
    const holes = new Set([...written, ...freeHoles(parsed, tableHoles, false)]);
    // A frame op (12.0): a statement with a free %.
    if (holes.has('%')) {
      if (holes.has('_')) {
        throw atEntryError(this, 'A statement cannot have both _ and % as operands, or a name defined with _ and a % operand. Write the _ op and the frame op as two statements.');
      }
      checkFrameOpForm(expr);
      _seenFrameOp = true;
      return new FrameOpStmt(parsed, this.sourceString.trim(), this.source.startIdx);
    }
    // A statement with a free _ is a _ op (14.0): the _ written, or the _ of
    // an open name it uses (w alone, with w = _ * [0, 7], or win3).
    if (holes.has('_')) {
      if (_seenFrameOp) {
        throw atEntryError(this, 'This _ op is written after a frame op, but every _ op runs before the voices are placed in the frame. Move it above the frame ops.');
      }
      return new GlobalOpStmt(parsed);
    }
    return parsed;
  },

  FollowedByExpr_fby(x, _comma, y) {
    return new FollowedBy(x.parse(), y.parse());
  },

  // A comma before an elision: I, A <> B is I, (A <> B).
  FollowedByExpr_fbyElided(x, _comma, y) {
    return new FollowedBy(x.parse(), y.parse());
  },

  // A <> B <?> C is (A <> B) <?> C: each join compares against the result
  // so far.
  Elided(first, ops, rest) {
    if (!_elision) throw atEntryError(ops.child(0), `"${ops.child(0).sourceString}" (phrase elision) is turned off.`);
    let out = first.parse();
    for (let i = 0; i < ops.numChildren; i++) {
      const op = ops.child(i);
      const { width, optional, witness } = op.parse();
      out = new Elision(out, rest.child(i).parse(), width, optional, op.sourceString, op.source.startIdx, op.source.endIdx, sourcePlace(op), witness);
    }
    return out;
  },

  // <> and <?> share one pip. A width is a whole number above 0 in base ten,
  // with no leading zero, up to Number.MAX_SAFE_INTEGER.
  elisionOp_numeric(_lt, digits, question, _gt) {
    const text = digits.sourceString;
    const optional = question.numChildren > 0;
    if (text === '') return { width: 1, optional };
    const width = Number(text);
    if (/^0/.test(text)) throw elisionWidthError(this);
    if (!Number.isSafeInteger(width)) throw atEntryError(this, `"${this.sourceString}": the width of an elision is at most ${Number.MAX_SAFE_INTEGER}.`);
    return { width, optional };
  },

  elisionOp_malformed(_lt, _chars, _gt) {
    throw elisionWidthError(this);
  },

  // <Tail> (14.1): both sides share the whole value of Tail. The name must be
  // closed: a name with a free hole is a user operator, not a phrase.
  elisionOp_named(_lt, id, _gt) {
    const name = id.sourceString;
    const holes = tableHoles(name);
    if (holes && holes.size) throw atEntryError(this, `"${this.sourceString}": ${name} is a user operator (it has a free ${[...holes][0]}). The name in an elision is a phrase, a mot with no holes.`);
    return { width: null, optional: false, witness: new Ref(name, id.source.startIdx) };
  },

  elisionOp_namedOptional(_lt, id, _q, _gt) {
    throw atEntryError(this, `"${this.sourceString}": a named elision has no optional form yet. Write <${id.sourceString}> for a join that must hold, or <n?> with a count.`);
  },

  elisionOp_expression(_lt, chars, _gt) {
    const text = chars.sourceString;
    if (isRhythmWord(text)) {
      throw atEntryError(this, `"${this.sourceString}": between two phrases, angle brackets are an elision and take the name of a phrase. "${text}" is a rhythm. To join it to pitches write "[4, 2] . ${text}".`);
    }
    throw atEntryError(this, `"${this.sourceString}": an elision takes a count or a name in its brackets, with no space, as in <3> or <Tail>. For anything else, name the phrase first: T = ..., then <T>.`);
  },

  PostfixExpr_drop(expr, _h1, _backslash, _h2, n) {
    const piped = notePipeThenDrop(expr, _backslash, n);
    return new DropTransform(expr.parse(), Number(n.sourceString), _backslash.source.startIdx, piped);
  },

  PostfixExpr_dropRand(expr, _h1, _backslash, _h2, rn) {
    return POST.dropRand(() => expr.parse(), expr, _backslash, rn);
  },

  PostfixExpr_subdivide(expr, _slash) {
    return POST.subdivide(() => expr.parse());
  },

  PostfixExpr_tiePostfix(expr, _t) {
    return POST.tie(() => expr.parse());
  },

  PostfixExpr_dotsPost(expr, dots) {
    return POST.dotsPost(() => expr.parse(), dots);
  },

  // Postfix steps (12.1, 12.2) was replaced by postfix dots in 13.0.
  PostfixExpr_stepsBare(expr, s) {
    throw stepsPostRemovedError(s, expr.sourceString.trim(), null);
  },

  PostfixExpr_stepsArg(expr, s, arg) {
    throw stepsPostRemovedError(s, expr.sourceString.trim(), arg.sourceString.trim());
  },

  // Delay and anticipation (12.2): move the boundaries between pips.
  PostfixExpr_delayBare(expr, _d) { return POST.delay(() => expr.parse(), null); },
  PostfixExpr_delayArg(expr, _d, arg) { return POST.delay(() => expr.parse(), arg); },
  PostfixExpr_anticBare(expr, _a) { return POST.antic(() => expr.parse(), null); },
  PostfixExpr_anticArg(expr, _a, arg) { return POST.antic(() => expr.parse(), arg); },

  PostfixArg_frac(n, _slash, d) {
    return Number(n.sourceString) / Number(d.sourceString);
  },

  PostfixExpr_zipColumns(_expr, z) {
    throw atEntryError(z, 'postfix z was removed in Crux 10.0. Write (A, B, C)z as A z B z C. Binary z binds looser than the other binary operators, so (A * 2, B)z is A * 2 z B. tools/migrate-postfix-zip.js rewrites old programs.');
  },

  // Binary zip: A z B is (A, B)z. A z B z C is one three-way zip.
  // A parenthesised zip on the left, (A z B) z C, stays a single operand.
  ZipExpr_zip(x, _z, y) {
    const left = x.parse();
    const right = y.parse();
    // Flatten only an unparenthesised chain: the left node is itself a zip.
    const leftIsBareZip = left instanceof ZipInfix && x.numChildren === 1 && x.child(0).ctorName === 'ZipExpr_zip';
    return new ZipInfix(leftIsBareZip ? [...left.parts, right] : [left, right]);
  },

  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, n) {
    const parsedExpr = expr.parse();
    const count = n.parse();

    // Multiply by a zero-mot of length N
    const zero = new Pip(0, 1);
    zero._pipeOnly = true; // so that a time-only pip stays time-only through a repeat
    const zeroMot = new Mot(Array(count).fill(zero));
    return new Mul(parsedExpr, zeroMot);
  },

  // X : | T fills the time T (12.0). T is a timeScale or a name.
  PostfixExpr_fill(expr, _h1, _colon, _h2, _pipe, _h3, target) {
    return POST.fill(() => expr.parse(), target);
  },

  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) {
    return POST.repeatRand(() => expr.parse(), rn);
  },

  PostfixExpr_repeatPostName(expr, _h1, _colon, _h2, ref) {
    return POST.repeatName(() => expr.parse(), ref);
  },

  // A call (14.0): see resolveCall.
  MulExpr_call(left, word, tail) {
    const { ast, summary } = resolveCall(this, left, word, tail);
    if (_callProbe) _callProbe.push(summary);
    return ast;
  },

  MulExpr_mul(x, _times, y) {
    return BIN.mul(() => x.parse(), _times, y);
  },

  MulExpr_expand(x, _hat, y) {
    return BIN.expand(() => x.parse(), _hat, y);
  },

  MulExpr_dotStar(x, _dotStar, y) {
    return BIN.dotStar(() => x.parse(), _dotStar, y);
  },

  MulExpr_dotExpand(x, _dotHat, y) {
    return BIN.dotExpand(() => x.parse(), _dotHat, y);
  },

  MulExpr_jam(x, j, y) {
    return BIN.jam(() => x.parse(), j, y);
  },

  MulExpr_dotJam(x, _dj, y) {
    return BIN.dotJam(() => x.parse(), _dj, y);
  },

  MulExpr_dur(x, d, y) {
    return BIN.dur(() => x.parse(), d, y);
  },

  MulExpr_dotDur(x, dd, y) {
    return BIN.dotDur(() => x.parse(), dd, y);
  },

  // s, .s, f, l and .l were removed in 12.0. They still parse, to give an
  // error that names the form to write (or, for tools/migrate-steps-fold-lens.js,
  // to run as before).
  MulExpr_steps(x, op, y) {
    return BIN.steps(() => x.parse(), op, y);
  },

  MulExpr_dotSteps(x, op, y) {
    return BIN.dotSteps(() => x.parse(), op, y);
  },

  MulExpr_oldSteps(_x, arrow, _y) {
    return BIN.oldSteps(() => _x.parse(), arrow, _y);
  },

  MulExpr_oldDotSteps(_x, arrow, _y) {
    return BIN.oldDotSteps(() => _x.parse(), arrow, _y);
  },

  

  // m and .m were removed in 7.0. They still parse, to give this error.
  MulExpr_mirror(_x, op, _y) {
    return BIN.mirror(() => _x.parse(), op, _y);
  },

  MulExpr_dotMirror(_x, op, _y) {
    return BIN.dotMirror(() => _x.parse(), op, _y);
  },

  MulExpr_lens(x, op, y) {
    return BIN.lens(() => x.parse(), op, y);
  },

  MulExpr_dotLens(x, op, y) {
    return BIN.dotLens(() => x.parse(), op, y);
  },
  // .t (cog tie) was removed in 15.0. It still parses, to give this error.
  MulExpr_dotTie(x, op, y) {
    return BIN.dotTie(() => x.parse(), op, y);
  },

  

  MulExpr_dotZip(x, _dotcomma, y) {
    return BIN.dotZip(() => x.parse(), _dotcomma, y);
  },

  MulExpr_fold(x, op, y) {
    return BIN.fold(() => x.parse(), op, y);
  },

  MulExpr_pick(x, _p, y) {
    return BIN.pick(() => x.parse(), _p, y);
  },

  MulExpr_dot(x, _dot, y) {
    return BIN.dot(() => x.parse(), _dot, y);
  },

  MulExpr_rotate(x, _tilde, y) {
    return BIN.rotate(() => x.parse(), _tilde, y);
  },
  MulExpr_dotRotate(x, _dottilde, y) {
    return BIN.dotRotate(() => x.parse(), _dottilde, y);
  },

  MulExpr_key(x, _k, spec) {
    return BIN.key(() => x.parse(), _k, spec);
  },

  KeySpec_chromatic(_c) {
    return { kind: 'chromatic' };
  },
  KeySpec_path(_open, entries, _close) {
    return { kind: 'numerals', entries: entries.parse() };
  },
  KeySpec_expr(expr) {
    return { kind: 'mot', expr: expr.parse() };
  },
  KeyPathEntry_numeralTime(n, _h1, _pipe, _h2, ts) {
    return { area: parseKeyNumeral(n.sourceString), dur: keySpanDuration(resolveKeyTs(ts.parse())) };
  },
  KeyPathEntry_numeralDiv(n, _h1, _pipe, _h2, _slash, _h3, d) {
    return { area: parseKeyNumeral(n.sourceString), dur: keySpanDuration(1 / resolveKeyTs(d.parse())) };
  },
  KeyPathEntry_numeral(n) {
    return { area: parseKeyNumeral(n.sourceString), dur: 1 };
  },
  KeyPathEntry_restTime(_r, _h1, _pipe, _h2, ts) {
    return { area: null, dur: keySpanDuration(resolveKeyTs(ts.parse())) };
  },
  KeyPathEntry_restDiv(_r, _h1, _pipe, _h2, _slash, _h3, d) {
    return { area: null, dur: keySpanDuration(1 / resolveKeyTs(d.parse())) };
  },
  KeyPathEntry_rest(_r) {
    return { area: null, dur: 1 };
  },

  MulExpr_atIndex(x, _at, y) {
    return BIN.atIndex(() => x.parse(), _at, y);
  },

  MulExpr_displace(x, _gt, y) {
    return BIN.displace(() => x.parse(), _gt, y);
  },

  MulExpr_motTimeScale(x, doublePipe, y) {
    return BIN.motTimeScale(() => x.parse(), doublePipe, y);
  },

  PriExpr_globalPlaceholder(_underscore) {
    _writtenHoles.add('_');
    return new GlobalPlaceholder();
  },

  PriExpr_frame(_pct) {
    _writtenHoles.add('%');
    return new FramePlaceholder();
  },
  // A rhythm word (16.1): xoox is <x, o, o, x>. The parse action builds the
  // literal, so nothing after the parse knows which spelling was written.
  rhythmWord(_start, _first, _slashes, _rest) {
    return new RhythmLit(wordItems(this), this.sourceString);
  },
  PriExpr_wordRead(word, _dot, prop) {
    noteDeprecatedProperty(prop);
    const read = withSource(new MemberAccess(word.sourceString, prop.sourceString), this);
    // The literal to read, in place of a name in the environment.
    Object.defineProperty(read, 'literal', { value: word.parse() });
    return new Mot([new Pip(read, 1, null, this.source.startIdx)]);
  },
  AtIndexEntry_replaceDivision(targetNode, _h, _shape, valueNode, _end) {
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },
  AtIndexEntry_replaceRhythmWord(targetNode, _h, word, _end) {
    return replaceWithRhythm(targetNode, word, this);
  },
  rhythmWordGroup(word, _h, slash) {
    return { group: word.parse(), name: null, slash: slash.children.length > 0 };
  },
  MulExpr_wordNoOperator(left, word, _rest) {
    const text = left.sourceString.trim();
    throw atEntryError(word, `"${word.sourceString}" is a rhythm, and it follows "${text}" with no operator between them. Write an operator, as in "${text} . ${word.sourceString}".`);
  },
  wordInMot(_shape, word, rest) {
    const text = word.sourceString;
    const prop = /^\s*\.\s*(count|duration|length|indexes)(?![A-Za-z0-9_])/.exec(rest.sourceString);
    if (prop) {
      const read = `${text}.${prop[1]}`;
      throw atEntryError(this, `Inside a mot, a property of a rhythm stands in parentheses: write "(${read})" for "${read}".`);
    }
    throw atEntryError(this, `"${text}" is a rhythm, and a pitch mot cannot hold a rhythm. Join them with ".", as in "[4, 2] . ${text}".`);
  },

  PriExpr_ref(name) {
    return new Ref(name.sourceString, name.source.startIdx);
  },
  // $ (14.0): the right operand of a call, read as a name.
  PriExpr_dollar(_d) {
    _writtenHoles.add('$');
    return new Ref('$', this.source.startIdx);
  },
  PriExpr_pipAsMot(pip) {
    return new Mot([pip.parse()]);
  },
  PriExpr_numAsMot(n) {
    return new Mot([new Pip(n.parse(), 1, null, n.source.startIdx)]);
  },

  PriExpr_mot(_openBracket, body, _closeBracket) {
    return motLiteralFromValues(body.parse().values);
  },

  PriExpr_atIndexMot(_openBracket, atIndexList, _closeBracket) {
    // Returns an AtIndexMot containing the list of entries
    const entries = atIndexList.parse();
    return new AtIndexMot(entries);
  },

  AtIndexList(list) {
    return list.parse();
  },

  // An entry: the target, then binary operators. The expression is parsed as
  // any other; its leftmost operand is the AtTarget, read by AtIndexOp.
  AtIndexEntry_chain(_at, expr, _end) {
    const text = expr.sourceString.trim();
    // Walk the leftmost spine: count binary operators down to the target.
    let ops = 0;
    let innermost = null; // the operator nearest the target
    let n = expr;
    for (;;) {
      if ((n.ctorName === 'ZipExpr' || n.ctorName === 'MulExpr' || n.ctorName === 'PostfixExpr' || n.ctorName === 'PriExpr') && n.numChildren === 1) {
        n = n.child(0);
      } else if (n.ctorName.startsWith('MulExpr_') || n.ctorName === 'ZipExpr_zip' || n.ctorName.startsWith('PostfixExpr_')) {
        // 12.1: a postfix right after the target applies to it (@1..2 s, @1 t).
        ops++;
        innermost = n.ctorName;
        n = n.child(0);
      } else {
        break;
      }
    }
    // 12.2: d or a directly on a single target has no boundary to move.
    if (n.ctorName === 'PriExpr_atTarget' && innermost && /^PostfixExpr_(delay|antic)/.test(innermost)
        && !n.sourceString.includes('..')) {
      const target = n.sourceString.trim();
      const op = innermost.startsWith('PostfixExpr_delay') ? 'd' : 'a';
      const i = Number(target.slice(1));
      const range = i === 0 ? '@0...1' : `@${i - 1}...${i}`;
      const fix = range + text.slice(target.length);
      throw atEntryError(this, `at-index entry "${text}": "${op}" moves the boundary between two pips, so its target must be a range. Write "${fix}" for the boundary before pip ${i === 0 ? 1 : i}.`);
    }
    if (ops === 0 || n.ctorName !== 'PriExpr_atTarget') {
      const at = n.ctorName === 'PriExpr_atTarget' ? n : expr;
      if (at === n && n.sourceString.includes('..') && /\s/.test(n.sourceString.trim())) {
        // @2 ... 3 is the index range @2...3, written with spaces (13.0).
        const target = n.sourceString.trim().replace(/\s+/g, '');
        throw atEntryError(this, `at-index entry "${text}" is the index range ${target} with no operator and no value. Write an operator or a value after it, as in "${target} * -3", "${target} 7" or "${target} ...".`);
      }
      const target = at.sourceString.trim().split(/\s/)[0];
      throw atEntryError(this, `at-index entry "${text}" needs an operator or a value after ${target}, as in "${target} * -3" or "${target} 7".`);
    }
    // "@3 .5" reads as the dot operator, but looks like a number. Refused, so
    // that it does not mean one or the other in silence.
    const afterTarget = expr.sourceString.trim().slice(n.sourceString.trim().length);
    if (/^\s*\.\d/.test(afterTarget)) {
      const target = n.sourceString.trim();
      const value = afterTarget.trim();
      throw atEntryError(this, `at-index entry "${text}" is ambiguous. To put the number in place of the pip write "${target} 0${value}"; to add it write "${target} * 0${value}"; for the dot operator write "${target} . ${value.slice(1)}".`);
    }
    const saved = _atEntryTargetStart;
    _atEntryTargetStart = n.source.startIdx;
    let ast;
    try { ast = expr.parse(); } finally { _atEntryTargetStart = saved; }
    const t = n.child(0).parse(); // the AtTarget, for its indices
    return { first: t.first, last: t.last, between: t.between, target: t.text, expr: ast, text, pos: n.source.startIdx };
  },

  // An entry with no operator (11.1): the value replaces the target, the one
  // pip or the whole range. "@6 7" gives a pip of duration 1; "@2 [5, 4]"
  // puts two pips in the place of one; "@4 []" removes the pip.
  // @N name ... (14.0): the replace of 13.0, read first so that a call in
  // chain does not take it.
  AtIndexEntry_replaceWord(_t, _h0, word, targetNode, _h, valueNode, _end) {
    // An open name in an entry is a call (14.0): @1 nb, @1 nb * [0, 7],
    // @1 nb * 2. A closed name replaces the target, as in 13.0.
    const name = word.sourceString;
    const holes = tableHoles(name);
    if (!_entryProbe && holes && holes.has('_')) return entryCall(this, targetNode, valueNode, name, holes);
    // An open name with no free _ (a helper with $) cannot be called, and is
    // not a value either.
    if (!_entryProbe && holes && holes.size) throw notAnOperatorError(word, name);
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },

  AtIndexEntry_replace(targetNode, _h, valueNode, _end) {
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },

  // @N <x | 4>: a rhythm replaces the target.
  AtIndexEntry_replaceRhythm(targetNode, _h, lit, _end) {
    return replaceWithRhythm(targetNode, lit, this);
  },

  // T.pips, T.acts: a half of a bon. _ and $ are the holes of a user operator.
  halfRead(obj, _dot, prop) {
    const name = obj.sourceString;
    let read;
    if (name === '_') {
      _writtenHoles.add('_');
      read = new GlobalPlaceholder();
    } else {
      if (name === '$') _writtenHoles.add('$');
      read = new Ref(name, obj.source.startIdx);
    }
    return new HalfRead(read, prop.sourceString, name);
  },

  // (X).pips, (X).acts.
  PriExpr_parenHalf(_open, e, _close, suffix) {
    return new HalfRead(e.parse(), suffix.sourceString.slice(1), '(...)');
  },

  // Rhythm mots: <x, o, o, x | 8>. A rhythm word is above, at rhythmWord.
  rhythmLiteral(_lt, _h1, first, _h2, _comma, _h3, rest, _h4, _gt) {
    return new RhythmLit([first.parse(), ...rest.children.map(c => c.parse())], this.sourceString);
  },
  rhythmPip(body, _h1, _pipe, _h2, scale) {
    const item = body.parse();
    const sc = scale.children[0];
    item.scale = sc ? sc.parse() : null;
    item.pos = this.source.startIdx;
    const { line, col } = lineAndCol(this);
    item.where = line ? `Line ${line}, col ${col}: ` : '';
    return item;
  },
  rhythmAct(letter) {
    return { act: letter.sourceString };
  },
  rhythmGroup(node, _h, slash) {
    const group = node.ctorName === 'ident' ? new Ref(node.sourceString, node.source.startIdx) : node.parse();
    return { group, name: node.ctorName === 'ident' ? node.sourceString : null, slash: slash.children.length > 0 };
  },
  rhythmScale_fraction(num, _h1, _slash, _h2, den) {
    const n = num.sourceString === '' ? 1 : Number(num.sourceString);
    const d = Number(den.sourceString);
    if (d === 0) throw atEntryError(this, `"${this.sourceString}": a duration cannot be divided by zero.`);
    if (n === 0) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return n / d;
  },
  rhythmScale_decimal(_a, _dot, _b) {
    const v = Number(this.sourceString);
    if (!(v > 0)) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return v;
  },
  rhythmScale_whole(_digits) {
    const v = Number(this.sourceString);
    if (!(v > 0)) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return v;
  },
  rhythmScale_hole(_d) {
    _writtenHoles.add('$');
    return new NumRef('$');
  },
  rhythmScale_name(name) {
    return new NumRef(name.sourceString);
  },

  // @N % (14.0): the frame replaces the target.
  AtIndexEntry_replaceFrame(targetNode, _h, _pct, _end) {
    _writtenHoles.add('%');
    const t = targetNode.parse();
    return { first: t.first, last: t.last, between: t.between, target: t.text, expr: new FramePlaceholder(), text: this.sourceString.trim(), pos: targetNode.source.startIdx };
  },

  PriExpr_atTarget(t) {
    if (this.source.startIdx !== _atEntryTargetStart) {
      const text = this.sourceString.trim();
      throw atEntryError(this, `"${text}" can only start an at-index entry, as in X @ [${text} * 2].`);
    }
    return t.parse();
  },

  // @a...b is inclusive; @a..b selects the pips strictly between (13.0).
  AtTarget_range(_at, a, dots, b) {
    return new AtTarget(a.parse(), b.parse(), this.sourceString.trim(), dots.sourceString === '..');
  },

  AtTarget_single(_at, a) {
    const i = a.parse();
    return new AtTarget(i, i, this.sourceString.trim());
  },

  PriExpr_nestedMot(_openBrackets, body, _closeBrackets) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  NestedBody_nestedAbsolute(values) {
    return { kind: 'nestedAbsolute', values: values.parse() };
  },

  NestedElem_motSubdivide(node, _slash) {
    // node is a MotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    const mot = new Mot(parsed.values);
    return subdivide(mot, this);
  },

  NestedElem_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed, this);
  },

  NestedElem_single(x) {
    if (!_legacyRhythm && REST_ENTRY.test(x.sourceString.trim())) throw atEntryError(x, RHYTHM_ERRORS.rest);
    return x.parse();
  },

  NestedElem_mot(node) {
    // node is a MotLiteral; reuse Mot parse by delegating through the MotBody
    const body = node.children[1];
    const parsed = body.parse();
    return new Mot(parsed.values);
  },

  NestedElem_nested(node) {
    // node is a NestedMotLiteral
    const body = node.children[1];
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  MotLiteral(_ob, body, _cb) {
    const parsed = body.parse();
    return new Mot(parsed.values);
  },

  NestedMotLiteral(_obb, body, _cbb) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  NestedMotAbbrev(_obb, body, _cb) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  

  MotBody_absolute(values) {
    refuseRestEntries(values);
    return { kind: 'absolute', values: values.parse() };
  },
  
  

  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    // Pip-level repetition: [0: 3] or [0|/2 : 4]
    const spec = count.parse();
    noteCountFromDuration(count, spec, true);
    return new RepeatPip(value.parse(), spec);
  },

  Entry_plain(value) {
    return value.parse();
  },


  SingleValue(x) {
    return x.parse();
  },
  SingleValue_diad(left, _h1, _amp, _h2, right) {
    const l = left.parse();
    // A range on the right of & may take "|": [0 & 2...4 | 2] is the
    // duration of the diad. Anywhere else "|" on a range is an error (13.0).
    const saved = _diadRangeStart;
    _diadRangeStart = right.source.startIdx;
    let r;
    try { r = right.parse(); } finally { _diadRangeStart = saved; }
    return new DiadOp(l, r);
  },
  SingleValue_motSubdivide(node, _slash) {
    // node is a MotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    const mot = new Mot(parsed.values);
    return subdivide(mot, this);
  },
  SingleValue_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed, this);
  },
  SingleValue_inlineMulMots(aNode, _h1, _star, _h2, bNode) {
    // [X] * [Y] inside a mot is the fan add of X and Y, as it is outside.
    return new NestedMotExpr(new Mul(aNode.parse(), bNode.parse()));
  },
  SingleValue_inlineMulRefMot(name, _h1, _star, _h2, motNode) {
    // Convert `ident * [mot]` inside a Mot into a NestedMotExpr of the Mul
    noteHoleName(name.sourceString);
    const ref = new Ref(name.sourceString, name.source.startIdx);
    const rhs = motNode.parse(); // Mot
    return new NestedMotExpr(new Mul(ref, rhs));
  },
  SingleValue_refInMot(name) {
    // Treat bare identifier inside a Mot as a nested subdivision of the referenced motif
    noteHoleName(name.sourceString);
    return new NestedMotExpr(new Ref(name.sourceString, name.source.startIdx));
  },
  SingleValue_exprInMot(_op, expr, _cp) {
    // Parenthesized expression inside Mot; subdivide its evaluated Mot
    return new NestedMotExpr(expr.parse());
  },
  DiadValue_refInDiad(name) {
    noteHoleName(name.sourceString);
    return new NestedMotExpr(new Ref(name.sourceString, name.source.startIdx));
  },
  DiadValue_exprInDiad(_op, expr, _cp) {
    return new NestedMotExpr(expr.parse());
  },
  CurlyPip(_o, list, _c, seedOpt) {
    const options = list.parse();
    // options are outputs of Pip_* semantics: Pip | RangePipe | RandomPip
    const obj = new RandomPipChoiceFromPips(options);
    applySeedSuffix(obj, seedOpt);
    return obj;
  },
  Curly(_o, body, _c, seedOpt) {
    const obj = body.parse();
    obj.seed = null;
    applySeedSuffix(obj, seedOpt);
    return obj;
  },

  // Timescale collection skips at parse layer; this is for AST building only

  // The suffix of a curly gives its flavor (see chooseIndex).
  seedSuffix_frozenSeeded(_sigil, chars) {
    return { mode: 'frozenSeeded', seed: stringToSeed(chars.sourceString) };
  },
  seedSuffix_frozen(_sigil) {
    return { mode: 'frozen', seed: null };
  },
  seedSuffix_seeded(_sigil, chars) {
    return { mode: 'seeded', seed: stringToSeed(chars.sourceString) };
  },
  // The pin of 13.0 (14.0 writes ==).
  seedSuffix_oldPin(_sigil, chars) {
    const name = chars.sourceString;
    if (_legacyPins) {
      return name ? { mode: 'frozenSeeded', seed: stringToSeed(name) } : { mode: 'frozen', seed: null };
    }
    throw atEntryError(this, `The pin of a curly is "==" since Crux 14.0: write "==${name}", not "$${name}", right after the "}". tools/migrate-user-operators.js rewrites old programs.`);
  },

  CurlyBody_list(entries) {
    const items = entries.parse();
    // If single RandomRange entry, return it directly
    if (items.length === 1 && items[0] instanceof RandomRange) {
      return items[0];
    }
    const allNumLits = items.every(x => x && typeof x === 'object' && x.__kind === 'numLit');
    const allRefs = items.every(x => x instanceof Ref);
    const allMemberAccess = items.every(x => x instanceof MemberAccess);
    if (allNumLits) {
      const positions = items.map(x => x.pos);
      const options = items.map(x => x.value);
      return new RandomChoice(options, positions);
    }
    if (allRefs) return new RandomRefChoice(items);
    if (allMemberAccess) return new RandomMemberChoice(items);
    // Backward-compat: plain numbers (without position data)
    const allNums = items.every(x => typeof x === 'number');
    if (allNums) return new RandomChoice(items);
    throw new Error('Curly list must be all numbers or all identifiers');
  },

  // {a...b} picks one whole number from a to b; {a..b} one of the whole
  // numbers strictly between (13.0). Ends that hold no name are checked here.
  CurlyEntry_range(range) {
    const r = range.parse(); // a Range of two points
    const between = r.ops[0] === 'between';
    const a = constantEnd(r.start);
    const b = constantEnd(r.end);
    if (a !== null && b !== null) {
      const problem = curlyRangeProblem(a, b, between, range.sourceString.trim());
      if (problem) throw atEntryError(range, problem);
    }
    return new RandomRange(r.start, r.end, r.startPos, r.endPos, between);
  },

  CurlyEntry_num(n) {
    return { __kind: 'numLit', value: n.parse(), pos: n.source.startIdx };
  },

  CurlyEntry_frac(n, _slash, d) {
    const num = n.parse();
    const den = d.parse();
    return { __kind: 'numLit', value: num / den, pos: n.source.startIdx };
  },

  CurlyEntry_ref(name) {
    noteHoleName(name.sourceString);
    return new Ref(name.sourceString, name.source.startIdx);
  },

  CurlyEntry_member(ma) {
    return ma.parse();
  },

  NumRef(name) {
    noteHoleName(name.sourceString);
    return new NumRef(name.sourceString);
  },

  // ---- Arithmetic with names, inside a mot only ----
  RefRange(start, op, end) {
    return new Range(start.parse(), end.parse(), start.source.startIdx, end.source.startIdx, [], [], [op.parse()]);
  },
  // [a...b] or a chain [a...b..c]. Points between the first and the last go
  // to Range.via, and the operator before each point to Range.ops.
  MotRange(first, ops, rest) {
    // Parse in source order: first, via..., last
    const start = first.parse();
    const kinds = ops.children.map(o => o.parse());
    const parsed = rest.children.map(e => ({ value: e.parse(), pos: e.source.startIdx }));
    const last = parsed.pop();
    return new Range(
      start, last.value, first.source.startIdx, last.pos,
      parsed.map(e => e.value), parsed.map(e => e.pos), kinds,
    );
  },
  // ... is inclusive, .. is the notes between. -> is the old spelling of
  // ... (13.0) and reads the same.
  rangeOp(_op) {
    const text = this.sourceString;
    return text === '..' ? 'between' : 'inclusive';
  },
  RefStep(expr) {
    return expr.parse();
  },
  // "|" on a range is an error (13.0).
  MotNum_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, _ts) {
    throw rangePipeError(this);
  },
  MotNum_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, _d) {
    throw rangePipeError(this);
  },
  MotNum_rangeNoTimeScale(range, _end) {
    return range.parse();
  },
  // P * 2 or (b1 * -2): arithmetic and a mot expression are both possible.
  // Keep the mot expression as the fallback only when it covers the same
  // text and the arithmetic actually uses a name.
  MotNum_stepOrExpr(mulExpr, _end1, step, _end2) {
    const arith = step.parse();
    const pos = step.source.startIdx;
    // A call is never part of mot arithmetic (14.0): when the mot reading
    // holds one, keep the arithmetic, as 13.0 does. Nor is a rhythm word: x/o
    // in a mot divides two names.
    if (!arithUsesName(arith) || mulExpr.source.endIdx !== step.source.endIdx || cstHasCall(mulExpr) || cstHasWord(mulExpr)) {
      return new Pip(arith, 1, null, pos);
    }
    let where = '';
    try { const lc = step.source.getLineAndColumn(); where = `Line ${lc.lineNum}, col ${lc.colNum}: `; } catch (e) { /* no position */ }
    return new ArithOrMotExpr(arith, mulExpr.parse(), pos, where + step.sourceString.trim());
  },
  MotNum_withTimeMulPipeImplicit(n, _h1, _pipe, _h2, ts) {
    return new Pip(n.parse(), ts.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
      return new Pip(n.parse(), { _frac: true, num: 1, den: divisor }, null, n.source.startIdx);
    }
    return new Pip(n.parse(), 1 / divisor, null, n.source.startIdx);
  },
  MotNum_step(n, _end) {
    return new Pip(n.parse(), 1, null, n.source.startIdx);
  },
  RefArithExpr_add(left, _h1, _plus, _h2, right) {
    return new ArithAdd(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithExpr_sub(left, _h1, _minus, _h2, right) {
    return new ArithSub(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithMulExpr_mul(left, _h1, _star, _h2, right) {
    return new ArithMul(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithMulExpr_div(left, _h1, _slash, _h2, right) {
    return new ArithDiv(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithPrimary_parens(_op, _h1, expr, _h2, _cp) {
    return expr.parse();
  },

  MemberAccess_prop(obj, _dot, prop) {
    noteDeprecatedProperty(prop);
    return withSource(new MemberAccess(obj.sourceString, prop.sourceString), this);
  },

  // %.duration (12.0): the frame duration. The frame has no pip count.
  MemberAccess_frame(_pct, _dot, prop) {
    if (prop.sourceString !== 'duration') {
      throw atEntryError(this, `The frame has no pip count, so "%.${prop.sourceString}" is an error. %.duration is the frame duration.`);
    }
    return frameDurationRead();
  },

  PostfixExpr_fillFrame(expr, _h1, _colon, _h2, _pct) {
    return POST.fillFrame(() => expr.parse());
  },

  // $.count, $.duration, $.indexes (14.0): the right operand of a call.
  MemberAccess_dollar(_d, _dot, prop) {
    noteDeprecatedProperty(prop);
    _writtenHoles.add('$');
    return withSource(new MemberAccess('$', prop.sourceString, '$'), this);
  },

  // [A win 2, 9]: a call in a mot needs parentheses (14.0).
  SingleValue_bareCall(_name, _word, expr) {
    const text = expr.sourceString.trim();
    throw atEntryError(expr, `Inside a mot, a call stands in parentheses: write "(${text})" for "${text}". Without them, "*" and the other signs in a mot are arithmetic.`);
  },

  MemberAccess_placeholder(_underscore, _dot, prop) {
    noteDeprecatedProperty(prop);
    _writtenHoles.add('_');
    // Marked, so that a name spelled as the key is not read as _ (14.0).
    const read = withSource(new MemberAccess(GLOBAL_PLACEHOLDER_KEY, prop.sourceString, '_'), this);
    Object.defineProperty(read, 'placeholder', { value: true }); // not enumerable: the AST shape stays as before
    return read;
  },

  // Parenthesized arithmetic expression
  ParenArithExpr(_openParen, _h1, expr, _h2, _closeParen) {
    return expr.parse();
  },

  // Arithmetic operations
  ArithExpr_add(left, _h1, _plus, _h2, right) {
    return new ArithAdd(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithExpr_sub(left, _h1, _minus, _h2, right) {
    return new ArithSub(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithMulExpr_mul(left, _h1, _star, _h2, right) {
    return new ArithMul(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithMulExpr_div(left, _h1, _slash, _h2, right) {
    return new ArithDiv(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithPrimary_parens(_openParen, _h1, expr, _h2, _closeParen) {
    return expr.parse();
  },

  Range(start, op, end) {
    // Record source positions for the range endpoints so tools can locate them in source
    const a = start.parse();
    const kind = op.parse();
    const b = end.parse();
    const aPos = start.source.startIdx;
    const bPos = end.source.startIdx;
    return new Range(a, b, aPos, bPos, [], [], [kind]);
  },

  PriExpr_parens(_openParen, e, _closeParen) {
    return e.parse();
  },

  PriExpr_curlyAsExpr(c) {
    // Treat bare Curly as a single-pip Mot chosen randomly at evaluation
    const rn = c.parse();
    return new Mot([new RandomPip(rn, 1)]);
  },

  index(_sign, _digits) {
    return parseInt(this.sourceString, 10);
  },

  number_decimal(_sign, _wholeDigits, _point, _fracDigits) {
    return parseFloat(this.sourceString);
  },

  // .5 is not a number since 13.0, so that 0...5 and A..5 read one way.
  number_leadingDot(_sign, _point, _digits) {
    const text = this.sourceString;
    throw atEntryError(this, `"${text}" is not a number: a decimal needs a digit before the point. Write "${text.replace('.', '0.')}".`);
  },

  Pip_noTimeScale(n) {
    return new Pip(n.parse(), 1, null, n.source.startIdx);
  },

  Pip_special(sym) {
    return new Pip(0, 1, sym.sourceString, sym.source.startIdx);
  },

  Pip_specialWithTimeMulPipe(sym, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(0, m.parse(), sym.sourceString, sym.source.startIdx);
  },

  Pip_specialWithTimeDivPipe(sym, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
      return new Pip(0, { _frac: true, num: 1, den: divisor }, sym.sourceString, sym.source.startIdx);
    }
    return new Pip(0, 1 / divisor, sym.sourceString, sym.source.startIdx);
  },

  Pip_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },

  Pip_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
      return new Pip(n.parse(), { _frac: true, num: 1, den: divisor }, null, n.source.startIdx);
    }
    return new Pip(n.parse(), 1 / divisor, null, n.source.startIdx);
  },

  StepValue_arith(expr) {
    return expr.parse();
  },
  StepValue_frac(n, _h1, _slash, _h2, d) {
    return n.parse() / d.parse();
  },
  StepValue_plain(n) {
    return n.parse();
  },

  Pip_withTimeMulPipeImplicit(n, _h1, _pipe, _h2, ts) {
    return new Pip(n.parse(), ts.parse(), null, n.source.startIdx);
  },

  Pip_withPipeNoTs(n, _h1, _pipe) {
    const p = new Pip(n.parse(), 1, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'ts'; // jam: set the step from the RHS, keep the LHS timeScale
    return p;
  },

  Pip_pipeOnlyTs(_pipe, _h1, ts) {
    const p = new Pip(0, ts.parse(), null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step'; // preserve LHS step, override timeScale with RHS
    return p;
  },

  Pip_pipeOnlyMul(_pipe, _h1, _star, _h2, m) {
    // treat as override to provided factor; allow RandNum
    const p = new Pip(0, m.parse(), null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step';
    return p;
  },

  Pip_pipeOnlyDiv(_pipe, _h1, _slash, _h2, d) {
    const divisor = d.parse();
    let ts;
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
      ts = { _frac: true, num: 1, den: divisor };
    } else {
      ts = 1 / divisor;
    }
    const p = new Pip(0, ts, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step';
    return p;
  },

  Pip_pipeBare(_pipe) {
    const p = new Pip(0, 1, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step'; // preserve LHS step, override timeScale with RHS (defaults to 1)
    return p;
  },

  // Range pip with pipe scaling (maps to cog-wise over expansion). Only on
  // the right of a diad, where it is the duration of the diad (13.0).
  Pip_rangeWithTimeMulPipeImplicit(range, _h1, _pipe, _h2, ts) {
    if (this.source.startIdx !== _diadRangeStart) throw rangePipeError(this);
    const r = range.parse();
    const tsVal = ts.parse();
    return new RangePipe(r, { kind: 'mul', factor: tsVal });
  },

  Pip_rangeWithTimeDivPipe(range, _h1, _pipe, _h2, _slash, _h3, d) {
    if (this.source.startIdx !== _diadRangeStart) throw rangePipeError(this);
    const r = range.parse();
    const rhs = d.parse(); // number or RandNum
    return new RangePipe(r, { kind: 'div', rhs });
  },

  Pip_rangeNoTimeScale(range) {
    return range.parse();
  },

  Pip_specialWithTimeMulPipeImplicit(sym, _h1, _pipe, _h2, ts) {
    return new Pip(0, ts.parse(), sym.sourceString, sym.source.startIdx);
  },

  // Curly pip with pipe scaling
  Pip_curlyWithTimeMulPipeImplicit(curly, _h1, _pipe, _h2, ts) {
    const obj = curly.parse();
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, ts.parse());
  },
  Pip_curlyWithTimeMulPipe(curly, _h1, _pipe, _h2, _star, _h3, m) {
    const obj = curly.parse();
    // Defer random timeScale resolution to eval by storing an op spec
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, { kind: 'mul', rhs: m.parse() });
  },
  Pip_curlyWithTimeDivPipe(curly, _h1, _pipe, _h2, _slash, _h3, d) {
    const obj = curly.parse();
    // Defer random timeScale resolution to eval by storing an op spec
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, { kind: 'div', rhs: d.parse() });
  },

  // Curly-of-pips with outer timescale forms
  Pip_curlyPipWithTimeMulPipeImplicit(curlyPip, _h1, _pipe, _h2, ts) {
    const obj = curlyPip.parse(); // RandomPipChoiceFromPips
    obj.extraTs = ts.parse();
    return obj;
  },
  Pip_curlyPipWithTimeMulPipe(curlyPip, _h1, _pipe, _h2, _star, _h3, m) {
    const obj = curlyPip.parse();
    obj.extraTs = { kind: 'mul', rhs: m.parse() };
    return obj;
  },
  Pip_curlyPipWithTimeDivPipe(curlyPip, _h1, _pipe, _h2, _slash, _h3, d) {
    const obj = curlyPip.parse();
    obj.extraTs = { kind: 'div', rhs: d.parse() };
    return obj;
  },


  TimeScale_frac(n, _slash, d) {
    const num = n.parse();
    const den = d.parse();
    // If either is a RandNum, MemberAccess, or ArithExpr, return a special object for later resolution.
    // 12.0: also when either holds a property read (a curly of reads), or a name in a fill time.
    if (num instanceof RandomRange || num instanceof RandomChoice || num instanceof MemberAccess ||
        num instanceof ArithAdd || num instanceof ArithSub || num instanceof ArithMul || num instanceof ArithDiv ||
        den instanceof RandomRange || den instanceof RandomChoice || den instanceof MemberAccess ||
        den instanceof ArithAdd || den instanceof ArithSub || den instanceof ArithMul || den instanceof ArithDiv ||
        holdsRead(num) || holdsRead(den) || (_inFillTarget && (holdsName(num) || holdsName(den)))) {
      return { _frac: true, num: num, den: den };
    }
    return refuseWrittenNegative(this, num / den);
  },

  TimeScale_plain(n) {
    return refuseWrittenNegative(this, n.parse());
  },

  NonemptyListOf(x, _sep, xs) {
    return [x.parse()].concat(xs.parse());
  },

  EmptyListOf() {
    return [];
  },

  _iter(...children) {
    return children.map(c => c.parse());
  },

  _terminal() {
    return this.sourceString;
  },

}));

// Collect text rewrite edits for ": N" repeat sugar using CST spans (no re-parsing).
// We rewrite only the suffix ": N" (or ": <number>") to " * [0, 0, ...]" and leave the left expr as-is.
const repeatRewriteSem = g.createSemantics().addOperation('collectRepeatSuffixRewrites', {
  Prog_empty(_leadingNls, _trailingNls) {
    return [];
  },
  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const out = [];
    const first = firstSection.collectRepeatSuffixRewrites();
    if (Array.isArray(first)) out.push(...first);
    for (const r of rests.children) {
      const v = r.collectRepeatSuffixRewrites();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  ProgRest(_sep, section) { return section.collectRepeatSuffixRewrites(); },
  SectionSep(_pre, _bang, _offsetOpt, _post) { return []; },
  Section(_leadingNls, stmts) {
    const out = [];
    for (const s of stmts.children) {
      const v = s.collectRepeatSuffixRewrites();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  Stmt(node) { return node.collectRepeatSuffixRewrites(); },
  EvalAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  ExprStmt(expr) { return expr.collectRepeatSuffixRewrites(); },
  Expr(e) { return e.collectRepeatSuffixRewrites(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  FollowedByExpr_fbyElided(x, _comma, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  Elided(x, _ops, ys) { return [...x.collectRepeatSuffixRewrites(), ...ys.children.flatMap(y => y.collectRepeatSuffixRewrites())]; },
  PostfixExpr(x) { return x.collectRepeatSuffixRewrites(); },
  MulExpr(x) { return x.collectRepeatSuffixRewrites(); },
  ZipExpr(x) { return x.collectRepeatSuffixRewrites(); },
  // Explicit handlers for MulExpr variants to ensure traversal
  MulExpr_dotStar(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_oldDotSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_oldSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  ZipExpr_zip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dur(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotDur(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mul(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_pick(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectRepeatSuffixRewrites(), ...spec.collectRepeatSuffixRewrites()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectRepeatSuffixRewrites(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  // A call (14.0): its left side only. The tail is left as written.
  MulExpr_call(x, _word, _tail) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_subdivide(x, _slash) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_dotsPost(x, _d) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_stepsBare(x, _s) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_stepsArg(x, _s, _k) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_delayBare(x, _d) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_delayArg(x, _d, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_anticBare(x, _a) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_anticArg(x, _a, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, _rn) { return x.collectRepeatSuffixRewrites(); },
  // Core targets: numeric :N, and :<RandNum> only when it's a number literal
  PostfixExpr_repeatPost(_expr, h1, _colon, _h2, n) {
    // A rhythm literal keeps its repeat: R * [0, 0] is the fan, not R twice.
    if (/^\(*\s*</.test(_expr.sourceString)) return [];
    const raw = String(n.sourceString).trim();
    let num = Number(raw);
    if (!Number.isFinite(num)) return [];
    num = Math.max(0, Math.trunc(num));
    const zeros = (num <= 0) ? '[]' : ('[' + Array(num).fill('0').join(', ') + ']');
    const start = h1.source.startIdx;
    const end = n.source.startIdx + n.sourceString.length;
    return [{ start, end, text: ' * ' + zeros }];
  },
  PostfixExpr_repeatPostName(x, _h1, _colon, _h2, _ref) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_fill(x, _h1, _colon, _h2, _pipe, _h3, _t) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_fillFrame(x, _h1, _colon, _h2, _pct) { return x.collectRepeatSuffixRewrites(); },
  FrameDeclStmt_num(_p, _d, _du, _eq, _e, _end) { return []; },
  FrameDeclStmt_other(_p, _d, _du, _eq, _e) { return []; },
  PostfixExpr_repeatPostRand(_expr, h1, _colon, _h2, rn) {
    if (/^\(*\s*</.test(_expr.sourceString)) return [];
    const raw = String(rn.sourceString).trim();
    // Only rewrite when RN is plainly numeric; leave curly/refs as-is
    if (raw.startsWith('{')) return [];
    let num = Number(raw);
    if (!Number.isFinite(num)) return [];
    num = Math.max(0, Math.trunc(num));
    const zeros = (num <= 0) ? '[]' : ('[' + Array(num).fill('0').join(', ') + ']');
    const start = h1.source.startIdx;
    const end = rn.source.startIdx + rn.sourceString.length;
    return [{ start, end, text: ' * ' + zeros }];
  },
  PriExpr(_node) { return []; },
  MotBody(_node) { return []; },
  SingleValue(_x) { return []; },
  // Default: flatten child results
  _iter(...children) {
    const out = [];
    for (const c of children) {
      const v = (c && typeof c.collectRepeatSuffixRewrites === 'function') ? c.collectRepeatSuffixRewrites() : [];
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  NonemptyListOf(x, _sep, xs) {
    return [...x.collectRepeatSuffixRewrites(), ...xs.collectRepeatSuffixRewrites()];
  },
  EmptyListOf() { return []; },
  _terminal() { return []; }
});

// The pins of 13.0 ("$" after a curly) in a parse tree (14.0, for
// tools/migrate-user-operators.js).
const pinSites = g.createSemantics().addOperation('pins', {
  _nonterminal(...children) { return children.flatMap(c => c.pins()); },
  _iter(...children) { return children.flatMap(c => c.pins()); },
  _terminal() { return []; },
  seedSuffix_oldPin(_sigil, chars) {
    return [{ start: this.source.startIdx, end: this.source.endIdx, name: chars.sourceString }];
  },
});

// Collect all source indices of timescale numbers across the entire program.
// This inspects syntactic forms only (no evaluation), so indices map to original source.
const tsSemantics = g.createSemantics().addOperation('collectTs', {
  Prog_empty(_leadingNls, _trailingNls) {
    return [];
  },
  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const out = [];
    const first = firstSection.collectTs();
    if (Array.isArray(first)) out.push(...first);
    for (const r of rests.children) {
      const v = r.collectTs();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  ProgRest(_sep, section) { return section.collectTs(); },
  SectionSep(_pre, _bang, _offsetOpt, _post) { return []; },
  Section(_leadingNls, stmts) {
    const out = [];
    for (const s of stmts.children) {
      const v = s.collectTs();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  Stmt(node) { return node.collectTs(); },
  EvalAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  ExprStmt(expr) { return expr.collectTs(); },
  Expr(e) { return e.collectTs(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectTs(), ...y.collectTs()]; },
  FollowedByExpr_fbyElided(x, _comma, y) { return [...x.collectTs(), ...y.collectTs()]; },
  Elided(x, _ops, ys) { return [...x.collectTs(), ...ys.children.flatMap(y => y.collectTs())]; },
  PostfixExpr(x) { return x.collectTs(); },
  MulExpr(x) { return x.collectTs(); },
  ZipExpr(x) { return x.collectTs(); },
  // Explicit handlers for each MulExpr variant to satisfy environments that don't use defaults
  MulExpr_dotStar(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_oldDotSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_oldSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  ZipExpr_zip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },

  MulExpr_mirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dur(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotDur(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  
  MulExpr_mul(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_pick(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectTs(), ...spec.collectTs()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectTs(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  // A call (14.0) and the parts of its tail.
  MulExpr_call(x, _word, tail) { return [...x.collectTs(), ...tail.collectTs()]; },
  CallItem(item) { return item.collectTs(); },
  CallItem_subdivide(_s) { return []; },
  CallItem_tie(_t) { return []; },
  CallItem_dotsPost(_d) { return []; },
  CallItem_delayArg(_d, _n) { return []; },
  CallItem_delayBare(_d) { return []; },
  CallItem_anticArg(_a, _n) { return []; },
  CallItem_anticBare(_a) { return []; },
  CallItem_fill(_colon, _pipe, t) { return t.collectTs(); },
  CallItem_repeatRand(_colon, rn) { return rn.collectTs(); },
  CallItem_repeatName(_colon, _ref) { return []; },
  CallItem_fillFrame(_colon, _pct) { return []; },
  CallItem_dropRand(_bs, rn) { return rn.collectTs(); },
  CallItem_bin(_op, y) { return y.collectTs(); },
  CallItem_key(_k, spec) { return spec.collectTs(); },
  CallItem_word(_w) { return []; },
  CallItem_operand(x) { return x.collectTs(); },
  CallItem_letterOperand(_l, _end) { return []; },
  CallItem_propOperand(_n, _d, _p, x) { return x.collectTs(); },
  PriExpr_dollar(_d) { return []; },
  MemberAccess_dollar(_d, _dot, _p) { return []; },
  SingleValue_bareCall(_l, _w, _x) { return []; },
  PostfixExpr_subdivide(x, _slash) { return x.collectTs(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectTs(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectTs(); },
  PostfixExpr_dotsPost(x, _d) { return x.collectTs(); },
  PostfixExpr_stepsBare(x, _s) { return x.collectTs(); },
  PostfixExpr_stepsArg(x, _s, _k) { return x.collectTs(); },
  PostfixExpr_delayBare(x, _d) { return x.collectTs(); },
  PostfixExpr_delayArg(x, _d, _n) { return x.collectTs(); },
  PostfixExpr_anticBare(x, _a) { return x.collectTs(); },
  PostfixExpr_anticArg(x, _a, _n) { return x.collectTs(); },
  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, _n) { return expr.collectTs(); },
  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) { return [...expr.collectTs(), ...rn.collectTs()]; },
  PostfixExpr_repeatPostName(expr, _h1, _colon, _h2, _ref) { return expr.collectTs(); },
  // The fill time is a timeScale: its index is collected with the others.
  PostfixExpr_fill(expr, _h1, _colon, _h2, _pipe, _h3, t) { return [...expr.collectTs(), ...t.collectTs()]; },
  PostfixExpr_fillFrame(expr, _h1, _colon, _h2, _pct) { return expr.collectTs(); },
  FrameDeclStmt_num(_p, _d, _du, _eq, _e, _end) { return []; },
  FrameDeclStmt_other(_p, _d, _du, _eq, _e) { return []; },
  // A property read holds no timeScale literal.
  MemberAccess_prop(_o, _d, _p) { return []; },
  MemberAccess_placeholder(_o, _d, _p) { return []; },
  MemberAccess_frame(_o, _d, _p) { return []; },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectTs(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, rn) { return [...x.collectTs(), ...rn.collectTs()]; },
  PriExpr_globalPlaceholder(_underscore) { return []; },
  PriExpr_ref(_name) { return []; },
  PriExpr_mot(_ob, body, _cb) { return body.collectTs(); },
  PriExpr_atIndexMot(_ob, atIndexList, _cb) { return atIndexList.collectTs(); },
  AtIndexList(list) { return list.collectTs(); },
  AtIndexEntry_chain(_at, expr, _end) { return expr.collectTs(); },
  AtIndexEntry_replace(_target, _h, value, _end) { return value.collectTs(); },
  AtIndexEntry_replaceRhythm(_target, _h, _lit, _end) { return []; },
  AtIndexEntry_replaceRhythmWord(_target, _h, _word, _end) { return []; },
  AtIndexEntry_replaceDivision(_target, _h, _shape, value, _end) { return value.collectTs(); },
  rhythmWord(_start, _first, _slashes, _rest) { return []; },
  PriExpr_wordRead(_word, _dot, _prop) { return []; },
  MulExpr_wordNoOperator(_left, _word, _rest) { return []; },
  wordInMot(_shape, _word, _chars) { return []; },
  rhythmLiteral(_lt, _h1, _first, _h2, _comma, _h3, _rest, _h4, _gt) { return []; },
  halfRead(_obj, _dot, _prop) { return []; },
  PriExpr_parenHalf(_open, e, _close, _suffix) { return e.collectTs(); },
  AtIndexEntry_replaceWord(_t, _h0, _w, _target, _h, value, _end) { return value.collectTs(); },
  AtIndexEntry_replaceFrame(_t, _h, _pct, _end) { return []; },
  PriExpr_atTarget(_t) { return []; },
  PriExpr_nestedMot(_ob, body, _cb) { return body.collectTs(); },
  NestedBody_nestedAbsolute(values) { return values.collectTs(); },
  PriExpr_parens(_op, e, _cp) { return e.collectTs(); },
  MotBody_absolute(values) { return values.collectTs(); },

  MotLiteral(_ob, body, _cb) { return body.collectTs(); },
  NestedMotLiteral(_ob, body, _cb) { return body.collectTs(); },
  NestedMotAbbrev(_ob, body, _cb) { return body.collectTs(); },

  // NestedElem variants
  NestedElem_motSubdivide(mot, _slash) { return mot.collectTs(); },
  NestedElem_nestedSubdivide(nested, _slash) { return nested.collectTs(); },
  NestedElem_single(value) { return value.collectTs(); },
  NestedElem_mot(mot) { return mot.collectTs(); },
  NestedElem_nested(nested) { return nested.collectTs(); },

  SingleValue(x) { return x.collectTs(); },
  SingleValue_diad(left, _h1, _amp, _h2, right) { return [...left.collectTs(), ...right.collectTs()]; },
  SingleValue_motSubdivide(node, _slash) { return node.collectTs(); },
  SingleValue_nestedSubdivide(nested, _slash) { return nested.collectTs(); },
  SingleValue_inlineMulMots(mot1, _h1, _star, _h2, mot2) { return [...mot1.collectTs(), ...mot2.collectTs()]; },
  SingleValue_inlineMulRefMot(_ref, _h1, _star, _h2, mot) { return mot.collectTs(); },
  SingleValue_exprInMot(_op, expr, _cp) { return expr.collectTs(); },
  SingleValue_refInMot(_ref) { return []; },
  DiadValue_refInDiad(_ref) { return []; },
  DiadValue_exprInDiad(_op, expr, _cp) { return expr.collectTs(); },

  Range(_a, _op, _b) { return []; },
  Pip_noTimeScale(_n) { return []; },
  RefRange(_a, _op, _b) { return []; },
  MotRange(_a, _ops, _rest) { return []; },
  MotNum_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  MotNum_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  MotNum_rangeNoTimeScale(_range, _end) { return []; },
  MotNum_stepOrExpr(_mulExpr, _end1, _step, _end2) { return []; },
  MotNum_withTimeMulPipeImplicit(_n, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  MotNum_withTimeMulPipe(_n, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  MotNum_withTimeDivPipe(_n, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  MotNum_step(_n, _end) { return []; },
  // Default: flatten children
  _iter(...children) {
    const out = [];
    for (const c of children) {
      const v = (c && typeof c.collectTs === 'function') ? c.collectTs() : [];
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  _terminal() { return []; },
  NonemptyListOf(x, _sep, xs) { return [...x.collectTs(), ...xs.collectTs()]; },
  EmptyListOf() { return []; },

  // TimeScale forms
  TimeScale_frac(n, _slash, d) {
    return [n.source.startIdx, d.source.startIdx];
  },
  TimeScale_plain(n) {
    return [n.source.startIdx];
  },

  // Pipe implicit timescale after number / special / range / curly
  Pip_withTimeMulPipeImplicit(_n, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_withTimeMulPipe(_n, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_withTimeDivPipe(_n, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  Pip_specialWithTimeMulPipeImplicit(_sym, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_specialWithTimeMulPipe(_sym, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_specialWithTimeDivPipe(_sym, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  Pip_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  Pip_rangeNoTimeScale(_range) { return []; },

  Pip_curlyWithTimeMulPipeImplicit(_curly, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_curlyWithTimeMulPipe(_curly, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_curlyWithTimeDivPipe(_curly, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  // Pipe-only forms
  Pip_pipeOnlyTs(_pipe, _h1, ts) { return ts.collectTs(); },
  Pip_pipeOnlyMul(_pipe, _h1, _star, _h2, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_pipeOnlyDiv(_pipe, _h1, _slash, _h2, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  Pip_withPipeNoTs(_n, _h1, _pipe) { return []; },
  Pip_pipeBare(_pipe) { return []; },

  // Curly-of-pips with outer timescale forms
  Pip_curlyPipWithTimeMulPipeImplicit(_curlyPip, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_curlyPipWithTimeMulPipe(_curlyPip, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_curlyPipWithTimeDivPipe(_curlyPip, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  // RandNum used as timescale (number or curly)
  RandNum(node) { return node.collectTs(); },
  Curly(_o, body, _c, _seedOpt) { return body.collectTs(); },
  CurlyBody_list(entries) { return entries.collectTs(); },
  CurlyEntry_range(range) { return range.collectTs(); },
  CurlyEntry_num(n) { return [n.source.startIdx]; },
  CurlyEntry_frac(n, _slash, _d) { return [n.source.startIdx]; },
  CurlyEntry_ref(_name) { return []; },
  // Curly-of-pips: collect timescale indices from each contained pip
  CurlyPip(_o, list, _c, _seedOpt) { return list.collectTs(); },

  // Entry with repetition
  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    return [...value.collectTs(), ...count.collectTs()];
  },
  Entry_plain(value) { return value.collectTs(); },

  number_decimal(_sign, _wholeDigits, _point, _fracDigits) { return []; },
  number_leadingDot(_sign, _point, _digits) { return []; },
  ident_withChars(_first, _rest) { return []; },
  ident_single(_letter) { return []; },
});

// Helper: Get the final statement's root AST and environment
function getFinalRootAstAndEnv(prog, seedEnv) {
  // Seed with global bindings so the stats walk (pip_depth/leaves) for a source
  // that references globals doesn't trip on an "undeclared" lookup. A MacroBinding
  // carries the raw expr AST that the height/leaf walkers expect.
  const env = new Map();
  if (seedEnv) for (const [k, v] of seedEnv) env.set(k, v instanceof MacroBinding ? v.expr : v);
  let last = null;

  // Process all sections to build up the environment
  for (const stmts of prog.sections) {
    for (const stmt of stmts) {
      if (stmt instanceof GlobalOpStmt || stmt instanceof FrameDecl || stmt instanceof FrameOpStmt) continue;
      if (stmt instanceof MacroAssign && stmt.deferred) {
        env.set(stmt.name, stmt.expr);
        continue;
      }
      last = stmt;
      if (stmt instanceof EvalAssign || stmt instanceof MacroAssign) {
        env.set(stmt.name, stmt.expr);
      }
    }
  }

  const root = (last instanceof EvalAssign || last instanceof MacroAssign) ? last.expr : last;
  return { root, env };
}

class Prog {
  constructor(sections, offsets) {
    this.sections = sections; // array of arrays of statements (one entry per voice)
    // Parallel array of voice entry offsets, in absolute time. offsets[0] is
    // always 0 (first voice anchors the arrangement at t=0). Each subsequent
    // entry corresponds to the !N value that precedes its section. Bare !
    // produces an offset of 0 (simultaneous entry).
    this.offsets = Array.isArray(offsets) ? offsets : sections.map(() => 0);
  }

  interp(seedEnv, options = {}) {
    // seedEnv (optional): bindings supplied by the host, e.g. the globals another
    // program defined (see golden.crux_env). Copied, so this program's own
    // assignments overlay locally and the caller's map is not changed.
    const env = seedEnv ? new Map(seedEnv) : new Map();
    for (const [name, binding] of Object.entries(PRIMITIVE_OPERATORS)) {
      if (!env.has(name)) env.set(name, binding);
    }
    // The frame duration Crux knows before it evaluates a voice (12.0): the
    // declared one, else the one the host passes (options.frameDuration).
    const host = options && options.frameDuration != null ? options.frameDuration : null;
    const declared = this.frameDeclared ?? null;
    let frame = declared !== null ? { duration: declared, source: 'declared' }
      : host !== null ? { duration: host, source: 'host' } : null;
    env.delete(FRAME_KEY);
    if (frame) env.set(FRAME_KEY, frame.duration);
    const sections = [];
    const sectionOffsets = [];
    const sectionIndex = []; // the section of each voice, for warnings
    const globalOps = [];
    const frameOps = [];

    for (let secIdx = 0; secIdx < this.sections.length; secIdx++) {
      const stmts = this.sections[secIdx];
      const offset = this.offsets[secIdx] || 0;
      let lastValue = new Mot([]);
      let hasNonGlobalStmt = false;
      for (const stmt of stmts) {
        const result = stmt.eval(env);
        if (result instanceof GlobalOpMarker) {
          globalOps.push(result);
          continue;
        }
        if (result instanceof FrameOpMarker) {
          frameOps.push(result.stmt);
          continue;
        }
        if (result === DEFERRED_ASSIGN || result === FRAME_DECL) continue;
        lastValue = result;
        hasNonGlobalStmt = true;
      }

      if (!hasNonGlobalStmt) continue;

      sections.push(lastValue);
      sectionOffsets.push(offset);
      sectionIndex.push(secIdx);
    }

    for (const { expr } of globalOps) {
      for (let i = 0; i < sections.length; i++) {
        env.set('__globalPlaceholder__', sections[i]);
        sections[i] = expr.eval(env);
      }
    }
    env.delete('__globalPlaceholder__');

    // A voice that is a rhythm with no pitches is silent and takes its time.
    if (!_keepActs) for (let i = 0; i < sections.length; i++) sections[i] = silenceActs(sections[i]);
    for (let i = 0; i < sections.length; i++) sections[i] = spreadOrnaments(sections[i]);

    // The frame duration from the voices, when it was not known: the end of
    // the longest voice after the _ ops, offset included. A tie goes to the
    // first voice.
    // Whether the run had made an open or frozen choice when it found the
    // frame duration from the voices (frame-random below).
    let randomFrame = false;
    if (!frame) {
      randomFrame = runState().draws > 0;
      frame = { duration: 0, source: 'none' };
      for (let i = 0; i < sections.length; i++) {
        const end = (sectionOffsets[i] || 0) + motTime(sections[i]);
        if (frame.source === 'none' || (end > frame.duration && !sameTime(end, frame.duration))) {
          frame = { duration: end, source: `voice ${i + 1}` };
        }
      }
      env.set(FRAME_KEY, frame.duration);
    }
    // In use when the program declares the frame or has a frame op.
    const frameUsed = declared !== null || frameOps.length > 0;
    if (frameUsed && randomFrame && frame.source.startsWith('voice')) {
      noteRunWarning({
        kind: 'frame-random', name: '%.duration', position: frameOps.length ? frameOps[0].position : 0,
        message: 'The frame duration follows random choices, so it can change from run to run. Set %.duration to fix it.',
      });
    }

    // Prepend a leading rest to each voice that has a positive entry offset.
    // This places the voice at absolute time N in the arrangement timeline by
    // consuming N units of silence at the head of the voice mot. Done after
    // global ops so the offset never gets transformed by them.
    // With the frame in use (12.0) placement does this and more: see placeVoice.
    if (frameUsed) {
      for (let i = 0; i < sections.length; i++) {
        const position = (this.sectionStarts && this.sectionStarts[sectionIndex[i]]) || 0;
        sections[i] = placeVoice(sections[i], sectionOffsets[i] || 0, frame.duration, i + 1, position);
      }
      runFrameOps(frameOps, sections, env);
    } else {
      for (let i = 0; i < sections.length; i++) {
        const offset = sectionOffsets[i] || 0;
        if (offset > 0 && sections[i] && Array.isArray(sections[i].values)) {
          const restPip = new Pip(0, offset, 'r');
          sections[i] = new Mot([restPip, ...sections[i].values]);
        }
      }
    }

    // Compute program info for the final statement. With a seedEnv this is
    // best-effort: a seeded binding of an unexpected shape must not sink the
    // sections already computed, so the stats fall back to 0. Without a seedEnv
    // an error here is thrown, as before.
    let pip_depth = 0;
    let leaves = [];
    try {
      const { root, env: finalEnv } = getFinalRootAstAndEnv(this, seedEnv);
      pip_depth = golden.computeExprHeight(root, finalEnv);
      leaves = golden.collectMotLeavesWithDepth(root, finalEnv);
    } catch (e) {
      if (!seedEnv) throw e;
      pip_depth = 0;
      leaves = [];
    }

    let pip_count = 0;
    for (const { mot } of leaves) {
      pip_count += mot.values.length;
    }

    // duration: the end of the longest voice, as time (12.0): the sum of the
    // absolute values of the timeScales (motTime). Before 12.0 it added signed
    // timeScales, so [0 | 3, 1 | -2] reported 1. With the frame in use, a
    // duration within the tolerance of the frame duration is the frame duration.
    let duration = 0;
    for (const mot of sections) {
      if (mot && mot.values) duration = Math.max(duration, motTime(mot));
    }
    if (frameUsed && sameTime(duration, frame.duration)) duration = frame.duration;

    return {
      sections,
      pip_count,
      pip_depth,
      duration,
      quanta_count: duration,
      frame: { duration: frame.duration, source: frame.source, used: frameUsed },
    };
  }
}

// Placement (12.0): with the frame in use every voice lasts the frame
// duration F. The offset becomes a leading rest. A voice that ends before F
// gets one rest at its end, and an empty voice is one rest of F. A voice that
// goes past F is cut at F, as a fill cuts, and a voice that enters at or after
// F is one rest of F. Both give a voice-cut warning with the time lost. Every
// choice was made when the voice was evaluated: its pips are fixed here.
function placeVoice(mot, offset, F, voice, position) {
  // A placed voice holds positive time. A sign means something only on the
  // right of * or ^, and a placed voice is always on the left.
  const content = mot.values.map(positiveTime);
  const time = motTime({ values: content });
  const round = x => Number(x.toFixed(9));
  if (offset > F || sameTime(offset, F)) {
    noteRunWarning({
      kind: 'voice-cut', name: `voice ${voice}`, voice, lost: round(time), position,
      message: `Voice ${voice} enters at ${round(offset)}, at or after the end of the frame at ${round(F)}, so it is one rest of ${round(F)}. Time lost: ${round(time)}.`,
    });
    return new Mot([padRest(F)]);
  }
  if (content.length === 0) return new Mot([padRest(F)]);
  const values = offset > 0 ? [padRest(offset), ...content] : content;
  const end = offset + time;
  if (sameTime(end, F)) return new Mot(endOnF(values, F));
  if (end < F) return new Mot(endOnF([...values, padRest(F - end)], F));
  const { values: kept, cut } = cutAtTime(values, F);
  if (cut) markPlacementCut(kept[kept.length - 1], values[kept.length - 1], kept.length - 1);
  noteRunWarning({
    kind: 'voice-cut', name: `voice ${voice}`, voice, lost: round(end - F), position,
    message: `Voice ${voice} lasts ${round(end)}, past the end of the frame at ${round(F)}. It is cut at ${round(F)}. Time lost: ${round(end - F)}.`,
  });
  // A cut stops within the tolerance of F: end on F, as every voice does.
  return new Mot(endOnF(kept, F));
}

// A copy of a pip with a positive timeScale, or the pip itself.
function positiveTime(p) {
  if (!(p.timeScale < 0)) return p;
  const q = clonePip(p);
  q.timeScale = -p.timeScale;
  return q;
}

// A rest that placement adds: of the offset, at the end, or for a whole voice.
// The trace gives it no origin (src/fold/trace.js).
function padRest(time) {
  const r = new Pip(0, time, 'r');
  r.padRest = true;
  return r;
}

// A voice that ends within the tolerance of F ends on F. The difference goes
// to the last pip that has more time than the difference, so that no pip goes
// to zero or below. So an operator that repeats the voice does not repeat the
// difference too.
function endOnF(values, F) {
  let total = 0;
  for (const p of values) total += pipTime(p);
  const diff = F - total;
  if (diff === 0 || values.length === 0) return values;
  for (let i = values.length - 1; i >= 0; i--) {
    const time = pipTime(values[i]);
    if (time + diff > 0 && time > Math.abs(diff)) {
      const q = clonePip(values[i]);
      q.timeScale = time + diff;
      return [...values.slice(0, i), q, ...values.slice(i + 1)];
    }
  }
  return values;
}

// The frame ops (12.0), in the order written, on each placed voice. % is the
// voice. The right side makes its choices once for all voices: each op has a
// lock record, as a locked name has (enterLock). The first voice records the
// choices and the others replay them. The record is keyed (14.0): by the
// curly and its evaluation number in the voice, so that a voice that
// evaluates a curly more times than another does not shift the choices of the
// others. The operands of each call share keyed records across the voices, as
// in any lock (lockedOperandKeys). After each op every voice must last the same
// time.
function runFrameOps(frameOps, sections, env) {
  // A host binding can run Crux inside a frame op: keep the outer state.
  const saved = [_inFrameOps, _markScope, _frameVoice];
  _inFrameOps = true;
  _markScope = null;
  try {
    runFrameOpsInner(frameOps, sections, env);
  } finally {
    [_inFrameOps, _markScope, _frameVoice] = saved;
  }
}

// The index of the voice the frame op in progress works on.
let _frameVoice = 0;

// True while the frame ops run.
let _inFrameOps = false;

// The generator for a count drawn on a mot: the mot's own, else Math.random.
// A placed voice, and what an operator makes of it, is a new mot with no
// generator. In a frame op such a mot draws from the run generator, so that a
// seeded run gives the same count each time (12.0). Outside the frame ops
// nothing changes.
function motRng(mot) {
  return mot._rng || (_inFrameOps ? runRng() : null) || Math.random;
}

function runFrameOpsInner(frameOps, sections, env) {
  for (const op of frameOps) {
    const record = { locked: true };
    for (let i = 0; i < sections.length; i++) {
      env.set(FRAME_VOICE_KEY, sections[i]);
      _frameVoice = i;
      const leave = enterLock(record);
      try {
        // A frame op can bring a sign back (% , [0 | -1]): store positive time
        // again. The voice keeps no mark.
        const out = requireMot(op.expr.eval(env));
        // A frame op makes at most MAX_FILL_PIPS pips, as a fill does (14.0).
        if (out.values.length > MAX_FILL_PIPS) {
          throw new Error(`The frame op "${op.text}" made more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS) for a voice.`);
        }
        if (out.values.some(p => p.timeScale < 0)) sections[i] = new Mot(out.values.map(positiveTime));
        else if (out.frameMark) {
          sections[i] = copyMot(out);
          delete sections[i].frameMark;
        } else sections[i] = out;
      } finally {
        leave();
      }
    }
    // The tolerance grows with the time: many additions drift (12.0).
    const times = sections.map(motTime);
    // A time that is not finite (% * [0 | /0]) is an error (14.0).
    const lost = times.find(t => !Number.isFinite(t));
    if (lost !== undefined) {
      throw new Error(`The frame op "${op.text}" made a voice whose time is not finite (${lost}). A frame op must keep a finite time.`);
    }
    if (times.some(t => Math.abs(t - times[0]) >= TIME_EPSILON * Math.max(1, Math.abs(times[0])))) {
      throw new Error(`The frame op "${op.text}" made voices of different lengths (${times.map(t => Number(t.toFixed(9))).join(', ')}). A frame op must keep the voices the same length.`);
    }
  }
  env.delete(FRAME_VOICE_KEY);
}

// Under crux_trace a pip has an origin (src/fold/trace.js). A pip that
// placement shortened gets a frame that says so, as a fill's cut pip does.
function markPlacementCut(q, p, index) {
  if (!p.origin) return;
  q.origin = {
    kind: 'op', op: 'place', app: 0, exact: true, copy: 0, index,
    arg: { step: 0, ts: q.timeScale / p.timeScale }, cut: true, next: p.origin,
  };
}

// Evaluating assignment (:=) - evaluates expr and stores the result (flattened Mot)
class EvalAssign {
  constructor(name, expr) {
    this.name = name;
    this.expr = expr;
  }

  eval(env) {
    const value = this.expr.eval(env);
    env.set(this.name, value);
    return value;
  }
}

// Macro assignment (= locked, ?= unlocked) - stores the expression AST for
// later substitution. When referenced, the stored expression is evaluated in
// the current context. A locked name makes the same choices at every use in a
// run (see enterLock).
class MacroAssign {
  constructor(name, expr, locked = true, deferred = false, holes = null) {
    this.name = name;
    this.expr = expr;
    this.locked = locked;
    // deferred: the expression uses _, so it has a value only inside a global
    // op. Bound with no evaluation; the statement adds nothing to its section.
    this.deferred = deferred;
    // The free holes of the expression (14.0), as the parse found them.
    this.holes = holes || new Set();
    this.where = ''; // "line L, col C" of the name, for errors in calls
  }

  eval(env) {
    // Store the expression AST itself (wrapped to distinguish from evaluated values).
    // A name used in its own definition, A = A * [1, 0], means the binding A
    // had before this statement. Names are otherwise looked up when used, so
    // without this the definition would expand into itself without end.
    const self = refersToName(this.expr, this.name, env)
      ? { name: this.name, had: env.has(this.name), prior: env.get(this.name) }
      : null;
    const binding = new MacroBinding(this.expr, this.locked, self, this.name);
    binding.holes = this.holes;
    binding.where = this.where;
    env.set(this.name, binding);
    if (this.deferred) return DEFERRED_ASSIGN;
    // Evaluate once to return the "preview" value, but don't store that.
    // For a locked name this is the first use: it makes the record.
    return withLock(binding, () => this.expr.eval(binding.envFor(env)));
  }
}

// Wrapper to distinguish macro bindings from evaluated Mot values
class MacroBinding {
  constructor(expr, locked = true, self = null, name = null) {
    this.expr = expr;
    this.locked = locked;
    this.self = self; // { name, had, prior } when expr uses its own name
    this.name = name;
  }

  // The environment to evaluate expr in: env itself, or, when expr uses its
  // own name, env with that name bound to what it was before the definition.
  envFor(env) {
    if (!this.self) return env;
    const e = new Map(env);
    if (this.self.had) e.set(this.self.name, this.self.prior);
    else e.delete(this.self.name);
    return e;
  }

  evalIn(env) {
    // A cycle that refersToName cannot see (a name defined after the
    // definitions that use it) would otherwise end in a stack overflow.
    if (++_macroDepth > MAX_MACRO_DEPTH) {
      _macroDepth = 0;
      throw new Error(`'${this.name}' expands into itself. A name used in its own definition means its earlier value; define that value first.`);
    }
    try {
      return withLock(this, () => this.expr.eval(this.envFor(env)));
    } finally {
      if (_macroDepth > 0) _macroDepth--;
    }
  }
}

// An operand of a call (14.0): the operand's expression, with the hole
// bindings of the place of the call, read lazily by the body as _ or $. It is
// locked: it makes its choices once for the call, and each call has its own
// record. An operand that is a locked name keeps that name's record, since
// the innermost locked binding records.
class OperandBinding extends MacroBinding {
  constructor(expr, env, name) {
    super(expr, true, null, name);
    this.env = env;
    this.holes = new Set();
    // The target of the @ entry the call stands in, if any: an entry in the
    // body must not change what the operand's @N reads.
    this.targets = _atTargets.length ? _atTargets.slice() : null;
    // The operands of the calls inside this operand, kept for its lifetime.
    this.nested = new Map();
  }

  envFor(_env) {
    return this.env;
  }

  evalIn(_env) {
    _operandReads.push({ owner: this, counts: new Map() });
    const saved = this.targets ? _atTargets.splice(0, _atTargets.length, ...this.targets) : null;
    try {
      return withLock(this, () => this.expr.eval(this.env));
    } finally {
      if (saved) _atTargets.splice(0, _atTargets.length, ...saved);
      _operandReads.pop();
    }
  }
}

const MAX_MACRO_DEPTH = 500;
let _macroDepth = 0;

// True if the AST uses `name` as a reference (Ref, NumRef, or name.count),
// also through the definitions of other names it uses: in A = C, [9] with
// C = A * [2], A is used through C.
function refersToName(ast, name, env) {
  // scope: names that a definition with a previous self reads as its earlier
  // binding (14.0), on the way down. Such a name is not the current `name`.
  const seenBindings = new Set();
  const lookup = (other, scope) => (scope.has(other) ? scope.get(other) : env && env.get(other));
  const via = (node, scope) => {
    const other = node instanceof MemberAccess ? node.objName : node.name;
    const b = lookup(other, scope);
    if (!(b instanceof MacroBinding) || seenBindings.has(b)) return false;
    seenBindings.add(b);
    let inner = scope;
    if (b.self) {
      inner = new Map(scope);
      inner.set(b.self.name, b.self.had ? b.self.prior : undefined);
    }
    return walk(b.expr, inner, new Set());
  };
  const names = node => (node instanceof MemberAccess ? node.objName : node.name);
  const walk = (node, scope, seen) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return false;
    seen.add(node);
    const isUse = node instanceof Ref || node instanceof NumRef || node instanceof MemberAccess || node instanceof Call;
    if (isUse) {
      // A call uses its name too (14.0), then its operands.
      if (names(node) === name && !scope.has(name)) return true;
      if (via(node, scope)) return true;
      if (!(node instanceof Call)) return false;
    }
    if (Array.isArray(node)) return node.some(n => walk(n, scope, seen));
    if (node instanceof Map || node instanceof Set) return false;
    for (const k of Object.keys(node)) if (walk(node[k], scope, seen)) return true;
    return false;
  };
  return walk(ast, new Map(), new Set());
}

// The macro binding a Ref names, or null. Lets operators look at the AST
// structure of a named operand. Evaluate parts of binding.expr inside
// withLock(binding, ...) so a locked name replays its choices.
function macroBindingOf(ast, env) {
  let binding = null;
  if (ast instanceof Ref && env.has(ast.name)) binding = env.get(ast.name);
  else if (ast instanceof GlobalPlaceholder && env.has(GLOBAL_PLACEHOLDER_KEY)) binding = env.get(GLOBAL_PLACEHOLDER_KEY);
  if (!(binding instanceof MacroBinding)) return null;
  // An operand that is a name or a hole (14.0): the structure is that of
  // what it names, as for the written form, read in the operand's env and
  // inside the operand's lock and then the name's.
  if (binding instanceof OperandBinding && (binding.expr instanceof Ref || binding.expr instanceof GlobalPlaceholder)) {
    const inner = macroBindingOf(binding.expr, binding.env);
    if (inner) {
      const innerLocks = inner instanceof StructView ? inner.locks : [inner];
      return new StructView(inner.expr, inner.envFor(binding.env), [binding, ...innerLocks]);
    }
  }
  return binding;
}

// The structure of an operand that names a definition (14.0): the AST to
// read, the env to read it in, and the bindings whose locks enclose the
// reading, outermost first. Read with enterLock as a binding is.
class StructView {
  constructor(expr, env, locks) {
    this.expr = expr;
    this.env = env;
    this.locks = locks;
  }

  envFor(_env) {
    return this.env;
  }
}

class GlobalPlaceholder {
  eval(env) {
    if (env.has(GLOBAL_PLACEHOLDER_KEY)) {
      const v = env.get(GLOBAL_PLACEHOLDER_KEY);
      return v instanceof MacroBinding ? v.evalIn(env) : v;
    }
    throw new Error('_ placeholder used outside of a global operation');
  }
}

class GlobalOpStmt {
  constructor(expr) {
    this.expr = expr;
  }
  eval(_env) {
    return new GlobalOpMarker(this.expr);
  }
}

// What a deferred assignment (one that uses _) returns: it adds nothing to its
// section.
const DEFERRED_ASSIGN = Object.freeze({ deferredAssign: true });

// %.duration = N (12.0). The run reads prog.frameDeclared before it evaluates
// a voice. The statement itself adds nothing to its section.
const FRAME_DECL = Object.freeze({ frameDecl: true });
class FrameDecl {
  constructor(duration) {
    this.duration = duration;
  }

  eval(_env) {
    return FRAME_DECL;
  }
}

class GlobalOpMarker {
  constructor(expr) {
    this.expr = expr;
  }
}

// % (12.0): the placed voice a frame op is working on.
class FramePlaceholder {
  eval(env) {
    if (env.has(FRAME_VOICE_KEY)) return frameMarked(env.get(FRAME_VOICE_KEY));
    throw new Error('% used outside of a frame op');
  }
}

// A frame op (12.0): a statement with a % operand. It adds nothing to its
// section. The run applies it to each placed voice, after placement.
class FrameOpStmt {
  constructor(expr, text, position) {
    this.expr = expr;
    this.text = text;
    this.position = position;
  }
  eval(_env) {
    return new FrameOpMarker(this);
  }
}

// The mark (14.0). While the frame ops run, a placed voice carries a mark,
// and so does a result made from a marked operand: through operators, calls,
// names and ",". A marked result holds time that is not negative, so that no
// operator reads a sign through the frame: (% , [0 | -1]) t ties positive
// times. An operator that refuses the frame (FRAME_OP_REFUSED) gives its
// error when its left operand has the mark, in a call too. .count of a marked
// operand is the error of %.count. The mark is the own field frameMark of a mot,
// so that the copies of the trace keep it. runFrameOpsInner takes it off.
function frameMarked(m) {
  if (m.frameMark) return m;
  const out = m instanceof Mot && m.values.some(p => p.timeScale < 0)
    ? new Mot(m.values.map(positiveTime))
    : copyMot(m);
  out.frameMark = true;
  return out;
}

// A copy of a mot with all its own fields, the hidden ones too (fillPasses,
// read by the trace).
function copyMot(m) {
  return Object.create(Object.getPrototypeOf(m), Object.getOwnPropertyDescriptors(m));
}

// The marks seen by the evaluation in progress: { seen }, or null at the top
// of a frame op.
let _markScope = null;

// The eval of an operator while the frame ops run: the result has the mark
// when a marked value was made inside it. A refused operator reads its left
// operand through a gate.
function markEval(orig) {
  return function (env) {
    if (!_inFrameOps) return orig.call(this, env);
    const outer = _markScope;
    const scope = { seen: this.frameMark === true };
    _markScope = scope;
    const restore = this.frameRefuse ? gateLeft(this) : null;
    let out;
    try {
      out = orig.call(this, env);
    } finally {
      _markScope = outer;
      if (restore) restore();
    }
    if (scope.seen && out && typeof out === 'object' && Array.isArray(out.values)) out = frameMarked(out);
    if (out && out.frameMark && outer) outer.seen = true;
    return out;
  };
}

// Put a gate in place of the left operand of a refused operator, for one
// evaluation. A refusal from inside the left operand becomes the refusal of
// this operator, so that the outermost one is named, as the parse of 13.0
// named it. Returns the function that puts the operand back.
function gateLeft(node) {
  const [holder, key] = frameLeftSlot(node);
  const left = holder[key];
  holder[key] = {
    eval(env) {
      let v;
      try {
        v = left.eval(env);
      } catch (e) {
        // An error from the body of a call keeps its place and its call.
        throw e && e.frameRefusal && !e._cruxCalls ? node.frameRefuse() : e;
      }
      if (v && v.frameMark) throw node.frameRefuse();
      return v;
    },
  };
  return () => { holder[key] = left; };
}

// A property read keeps the mark inside (14.0): its value is a number.
function markMemberEval(orig) {
  return function (env) {
    if (!_inFrameOps || this.frame) return orig.call(this, env);
    const outer = _markScope;
    const scope = { seen: false };
    _markScope = scope;
    const prop = this.propRead || this.propName;
    const countError = () => atEntryError({ source: this.source }, `The frame has no pip count, so "%.${prop}" is an error. %.duration is the frame duration.`);
    let out;
    try {
      out = orig.call(this, env);
    } catch (e) {
      // A refusal inside the read is not one of the operator around it.
      if (e && e.frameRefusal) e.frameRefusal = false;
      // A count of a marked operand is that error before any other.
      throw scope.seen && prop !== 'duration' && !(e && e._cruxCalls) ? countError() : e;
    } finally {
      _markScope = outer;
    }
    if (scope.seen && prop !== 'duration') throw countError();
    return out;
  };
}

class FrameOpMarker {
  constructor(stmt) {
    this.stmt = stmt;
  }
}

class FollowedBy {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = this.x.eval(env);
    const right = this.y.eval(env);

    const xv = requireMot(left);
    const yv = requireMot(right);
    const attacks = v => v.some(isAttackAct), notes = v => v.some(isNote);
    if ((attacks(xv.values) && notes(yv.values)) || (notes(xv.values) && attacks(yv.values))) {
      throw new Error('A rhythm cannot join pitches with a comma, unless it is only rests. Join them with ".": [4, 2] . <x, o, o, x>.');
    }
    return new Mot([...xv.values, ...yv.values]);
  }
}

// Phrase elision (in development): A <n> B plays A, then B without its first
// n pips, when those are the last n pips of A. width is n; optional (<?>,
// <n?>) plays A, B when they differ. token is the operator as written; pos and
// end are its place in the parsed text (ast.positionMap gives the source as
// given), and where is "line L, col C" for errors.
//
// Each side is evaluated once, as for ",". Nothing is drawn again: a miss of
// <?> plays the two values it has, and a miss of <> is an error. The result
// carries the decision as its hidden field `elision` (see elisionRecord), so
// that the trace can read it without evaluating either side again.
class Elision {
  constructor(x, y, width, optional, token, pos, end, where, witness = null) {
    this.x = x;
    this.y = y;
    // <Tail>: witness is the Ref of Tail and the width is its count, known
    // only when it runs.
    this.witness = witness;
    this.width = width;
    this.optional = optional;
    this.token = token;
    this.pos = pos;
    this.end = end;
    this.where = where;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    // Voices in a frame can lose different amounts of time.
    if (left.frameMark || right.frameMark) {
      throw new Error(`${this.at()}"${this.token}" cannot work on the frame: voices could lose different amounts of time. Join each voice with _ before it is placed.`);
    }
    const a = left.values, b = right.values;
    // The witness runs once, after both sides, as a reference there would.
    const w = this.witness ? this.witnessValues(env) : null;
    const n = w ? w.length : this.width;
    const mismatch = w ? elisionMismatchNamed(a, b, w, this) : elisionMismatch(a, b, n, this);
    const record = elisionRecord(this, a.length, b.length, mismatch, n);
    if (w) {
      record.witness = { name: this.witness.name, pos: this.witness.pos, count: n };
      Object.defineProperty(record.witness, 'values', { value: w });
    }
    if (mismatch && !this.optional) {
      const e = new Error(this.at() + (w ? elisionNamedMessage(this, a, b, w, mismatch) : elisionMessage(this, a, b, mismatch)));
      Object.defineProperty(e, 'elision', { value: record });
      throw e;
    }
    const out = new Mot(mismatch ? [...a, ...b] : [...a, ...b.slice(n)]);
    Object.defineProperty(out, 'elision', { value: record });
    return out;
  }

  // The pips of the witness: a closed name for a nonempty mot, or for one
  // number (a one-pip mot).
  witnessValues(env) {
    const name = this.witness.name;
    const binding = env.has(name) ? env.get(name) : undefined;
    if (binding instanceof MacroBinding && holesOfBinding(binding, env).size) {
      throw new Error(`${this.at()}"${this.token}": ${name} is a user operator (it has a free ${[...holesOfBinding(binding, env)][0]}). The name in an elision is a phrase, a mot with no holes.`);
    }
    let v = this.witness.eval(env);
    if (typeof v === 'number') v = new Mot([new Pip(v, 1)]);
    if (!(v instanceof Mot)) throw new Error(`${this.at()}"${this.token}": ${name} is not a mot.`);
    if (v.frameMark) throw new Error(`${this.at()}"${this.token}" cannot work on the frame: voices could lose different amounts of time. Join each voice with _ before it is placed.`);
    if (!v.values.length) throw new Error(`${this.at()}"${this.token}": ${name} is empty. A named elision needs a phrase of one pip or more.`);
    return v.values;
  }

  // "Line L, col C: ", or ''.
  at() {
    return this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : '';
  }
}

// The decision of one evaluation of an elision: the node (with its place,
// token, width and mode), the counts of the two sides, the pips shared (0 on
// a miss), joined or not, and the first mismatch or null.
function elisionRecord(node, leftCount, rightCount, mismatch, width = node.width) {
  return {
    node, pos: node.pos, end: node.end, token: node.token, width, optional: node.optional,
    leftCount, rightCount, shared: mismatch ? 0 : width, joined: !mismatch, mismatch, witness: null,
  };
}

// <Tail>: the last n pips of a and the first n of b must each be the n pips
// of the witness w, in order. Returns null, { kind: 'short' }, or the first
// difference: { kind, pair, left, right, against } with against 'x' (a left
// pip and the witness), 'y' (a right pip and the witness) or null (a left
// and a right pip).
function elisionMismatchNamed(a, b, w, node) {
  const n = w.length;
  if (a.length < n || b.length < n) return { kind: 'short' };
  for (let i = 0; i < n; i++) {
    const li = a.length - n + i;
    for (const [p, side, k] of [[a[li], 'x', li], [b[i], 'y', i], [w[i], 'w', i]]) {
      if (!(p instanceof Pip) || Array.isArray(p.values) || p.tag === 'x' || typeof p.step !== 'number' || typeof p.timeScale !== 'number') {
        const label = side === 'w' ? node.witness.name : elisionSide(node, side);
        throw new Error(`${node.at()}"${node.token}" cannot compare ${label}[${k}]: it is ${p && p.tag === 'x' ? 'an x marker' : 'not a single pip'}.`);
      }
    }
    for (const [p, q, against] of [[a[li], w[i], 'x'], [b[i], w[i], 'y'], [a[li], b[i], null]]) {
      const kind = pipDifference(p, q);
      if (kind) return { kind, pair: i, left: li, right: i, against };
    }
  }
  return null;
}

// The message of a strict miss of <Tail>, after "Line L, col C: ".
function elisionNamedMessage(node, a, b, w, m) {
  const name = node.witness.name, n = w.length;
  const L = elisionSide(node, 'x'), R = elisionSide(node, 'y');
  const pips = k => `${ELISION_COUNT_WORDS[k] ?? k} ${k === 1 ? 'pip' : 'pips'}`;
  const needs = `${node.token} needs the ${n === 1 ? 'pip' : pips(n)} of ${name} at the end of ${L} and the start of ${R}.`;
  if (m.kind === 'short') {
    const short = a.length < n ? [L, a.length] : [R, b.length];
    return `${needs} ${name} has ${pips(n)} and ${short[0]} has ${pips(short[1])}.`;
  }
  const [p, pl, q, ql] = m.against === 'x' ? [a[m.left], `${L}[${m.left}]`, w[m.pair], `${name}[${m.pair}]`]
    : m.against === 'y' ? [b[m.right], `${R}[${m.right}]`, w[m.pair], `${name}[${m.pair}]`]
      : [a[m.left], `${L}[${m.left}]`, b[m.right], `${R}[${m.right}]`];
  let why;
  if (m.kind === 'pitch') why = `${pl} is ${soundText(p)} and ${ql} is ${soundText(q)}.`;
  else if (m.kind === 'time') why = `${pl} and ${ql} are both ${soundText(p)}, but their lengths differ: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else if (m.kind === 'sign') why = `${pl} and ${ql} are both ${soundText(p)}, but their times differ in sign: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else why = `${pl} and ${ql} are both ${soundText(p)}, but under different keys.`;
  return `${needs} ${why}`;
}

// The first reason the last n pips of a differ from the first n of b, or
// null when they are the same: { kind: 'short' } when a side has fewer than
// n pips, else { kind, pair, left, right } with the zero-based indices of the
// two pips. Only the n pairs are read, in order. A value that is not a pip
// (a group) or an x marker cannot be compared: an error, whatever the mode.
function elisionMismatch(a, b, n, node) {
  if (a.length < n || b.length < n) return { kind: 'short' };
  for (let i = 0; i < n; i++) {
    const li = a.length - n + i;
    for (const [p, side, k] of [[a[li], 'x', li], [b[i], 'y', i]]) {
      if (!(p instanceof Pip) || Array.isArray(p.values) || p.tag === 'x' || typeof p.step !== 'number' || typeof p.timeScale !== 'number') {
        throw new Error(`${node.at()}"${node.token}" cannot compare ${elisionSide(node, side)}[${k}]: it is ${p && p.tag === 'x' ? 'an x marker' : 'not a single pip'}.`);
      }
    }
    const kind = pipDifference(a[li], b[i]);
    if (kind) return { kind, pair: i, left: li, right: i };
  }
  return null;
}

// How two pips differ for an elision, or null when they are the same pip.
// Two rests are the same when their times are: their steps are not heard.
// Times must have the same sign (a later operator can reverse one) and agree
// within TIME_EPSILON. Keys compare by value (sameKeyValue). Places and trace
// origins are not compared.
function pipDifference(p, q) {
  const rest = p.tag === 'r';
  if (rest !== (q.tag === 'r')) return 'pitch';
  if (!rest) {
    if (p.step !== q.step || (p.tag ?? null) !== (q.tag ?? null)) return 'pitch';
    const pd = p.diad || [], qd = q.diad || [];
    if (pd.length !== qd.length || pd.some((s, i) => s !== qd[i])) return 'pitch';
  }
  if ((p.timeScale < 0) !== (q.timeScale < 0)) return 'sign';
  // Equal times are the same, infinite ones included ([0 | /0] plays).
  if (p.timeScale !== q.timeScale && !sameTime(p.timeScale, q.timeScale)) return 'time';
  // A rest is not heard, so its key is not compared.
  if (!rest && !sameKeyValue(p, q)) return 'key';
  return null;
}

// Two pips sound under the same key: neither has one, or both resolve to the
// same key (soundKey). Unlike sameKey, which ties use, how and where the key
// was written is not read: two evaluations of A k [I] give the same key.
function sameKeyValue(p, q) {
  const x = p.key, y = q.key;
  if (!x || !y) return !x && !y;
  return x === y || soundKey(x) === soundKey(y);
}

// What a key does to the pitches, as a string. The host gives the home scale
// (pitch = home(step) + inflection, tools/key-lane.js), and the interpreter
// does not know it, so two keys are the same when they give the same pitches
// under every home scale:
//   numeral  its degree (key + base, mod 7), alter, mode and ~. The name, the
//            case and the octave are not read: [I] at base 7 is [I].
//   degree   (the mot form, k [3]) its degree (key + base, mod 7). The mode
//            comes from the home scale, by the same rule for both keys.
//            Degree 0 is the home scale itself.
//   c        its anchor, base, exactly.
// A degree and a numeral are never the same: whether k [0] sounds as k [I]
// depends on the home scale (it does under Major). An unknown form compares
// its fields as written.
const soundKeys = new WeakMap();
function soundKey(k) {
  let byBase = soundKeys.get(k.area);
  if (!byBase) soundKeys.set(k.area, (byBase = new Map()));
  if (byBase.has(k.base)) return byBase.get(k.base);
  const a = k.area, deg = n => ((n % 7) + 7) % 7;
  let out;
  if (!a) out = 'none';
  else if (a.chromatic) out = 'c:' + k.base;
  else if (a.rule) out = 'degree:' + deg(a.key + k.base);
  else if (Array.isArray(a.local)) out = ['numeral', deg(a.key + k.base), a.alter || 0, a.local.join(' '), a.dir ? '~' : ''].join(':');
  else out = 'as written:' + k.base + ':' + JSON.stringify(a);
  byBase.set(k.base, out);
  return out;
}

const ELISION_COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// The name of one side in a message: the name written there, else left or right.
function elisionSide(node, side) {
  const e = node[side];
  if (e instanceof Ref) return e.name;
  if (e instanceof GlobalPlaceholder) return '_';
  return side === 'x' ? 'left' : 'right';
}

// The message of a strict miss, after "Line L, col C: ".
function elisionMessage(node, a, b, m) {
  const n = node.width;
  const L = elisionSide(node, 'x'), R = elisionSide(node, 'y');
  const pips = k => `${ELISION_COUNT_WORDS[k] ?? k} ${k === 1 ? 'pip' : 'pips'}`;
  const needs = `${node.token} needs ${n === 1 ? 'one shared pip' : `${ELISION_COUNT_WORDS[n] ?? n} shared pips`}.`;
  const fix = `\nUse ${node.token.slice(0, -1)}?> to keep both phrases when the boundary differs.`;
  if (m.kind === 'short') return `${needs} ${L} has ${pips(a.length)} and ${R} has ${pips(b.length)}.${fix}`;
  const p = a[m.left], q = b[m.right];
  const l = `${L}[${m.left}]`, r = `${R}[${m.right}]`;
  let why;
  if (m.kind === 'pitch') why = n === 1 ? `${l} ends on ${soundText(p)} and ${r} starts on ${soundText(q)}.` : `${l} is ${soundText(p)} and ${r} is ${soundText(q)}.`;
  else if (m.kind === 'time') why = `${l} and ${r} are both ${soundText(p)}, but their lengths differ: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else if (m.kind === 'sign') why = `${l} and ${r} are both ${soundText(p)}, but their times differ in sign: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else why = `${l} and ${r} are both ${soundText(p)}, but under different keys.`;
  return `${needs} ${why}${fix}`;
}

// A pip as heard, with no time: 4, 4 & 7, r.
function soundText(p) {
  if (p.tag === 'r') return 'r';
  const tag = p.tag ? ` (${p.tag})` : '';
  return `${p.step}${(p.diad || []).map(s => ` & ${s}`).join('')}${tag}`;
}

// A timeScale as a short text: 2, 1/3, -1, 0.75.
function timeText(ts) {
  const sign = ts < 0 ? '-' : '';
  const t = Math.abs(ts);
  if (Number.isInteger(t)) return sign + t;
  const inv = Math.round(1 / t);
  if (inv && sameTime(t, 1 / inv)) return `${sign}1/${inv}`;
  return sign + String(+t.toFixed(6));
}

class Mul {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const fan = rhythmTimes(xv, yv);
    if (fan) return fan;
    const values = [];
    for (let yi of yv.values) {
      refuseNegative(yi);
      const reverse = yi.timeScale < 0;
      let absYi = yi;
      if (reverse) {
        absYi = carryKey(new Pip(yi.step, Math.abs(yi.timeScale), yi.tag), yi);
      }

      const isZeroRepeat = absYi.step === 0 && absYi.timeScale === 1 && !absYi.tag;
      const leftSourceMot = isZeroRepeat ? requireMot(this.x.eval(env)) : xv;

      const base = reverse ? [...leftSourceMot.values].reverse() : leftSourceMot.values;
      for (let xi of base) {
        values.push(xi.mul(absYi));
      }
    }
    return new Mot(values);
  }
}

class Expand {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    rhythmGuard('^', xv, yv);
    const values = [];
    for (let yi of yv.values) {
      refuseNegative(yi);
      const reverse = yi.timeScale < 0;
      let absYi = yi;
      if (reverse) {
        absYi = carryKey(new Pip(yi.step, Math.abs(yi.timeScale), yi.tag), yi);
      }

      const source = reverse ? [...xv.values].reverse() : xv.values;
      for (let xi of source) {
        values.push(xi.expand(absYi));
      }
    }
    return new Mot(values);
  }
}

// Repeat node that multiplies by a zero-mot whose length is drawn from a RandNum
class RepeatByCount {
  constructor(expr, randSpec) {
    this.expr = expr;       // AST node producing a Mot
    this.randSpec = randSpec; // number | RandomRange | RandomChoice
  }

  eval(env) {
    // Evaluate left to get its Mot (for RNG continuity)
    const leftMot = requireMot(this.expr.eval(env));
    const rng = motRng(leftMot);
    const raw = resolveRandNumToNumber(this.randSpec, rng, env);
    if (!Number.isFinite(raw)) throw new Error('repeat count must be a finite number');
    const count = Math.max(0, Math.trunc(raw));
    const zero = new Pip(0, 1);
    zero._pipeOnly = true; // so that a time-only pip stays time-only through a repeat
    const zeroMot = new Mot(Array(count).fill(zero));
    // Multiply the realized leftMot by zeroMot
    return new Mul(new Mot(leftMot.values, leftMot.rng_seed), zeroMot).eval(env);
  }
}

// The most pips that a fill can make. A fill to a long time of a short X is
// stopped here with an error, so that a typo does not hang the host.
const MAX_FILL_PIPS = 100000;

// The pips of `values` up to the time `limit`. A pip that crosses the limit is
// shortened to end there and keeps its step, tag, diad, key and the sign of its
// timeScale. A nested mot is cut inside. A last piece shorter than
// TIME_EPSILON is dropped. Returns { values, time, cut }, where cut is true
// when the last pip was shortened.
function cutAtTime(values, limit) {
  const out = [];
  let t = 0;
  let cut = false;
  for (const p of values) {
    if (t > limit || sameTime(t, limit)) break;
    const d = pipTime(p);
    if (t + d <= limit || sameTime(t + d, limit)) {
      out.push(p);
      t += d;
      continue;
    }
    const left = limit - t;
    const q = clonePip(p);
    if (Array.isArray(p.values)) q.values = cutAtTime(p.values, left).values;
    else q.timeScale = (p.timeScale < 0 ? -1 : 1) * left;
    out.push(q);
    t = limit;
    cut = true;
    break;
  }
  return { values: out, time: t, cut };
}

// Fill (12.0): X : | T repeats X until the result lasts exactly T, and cuts
// the last pass short. T is evaluated once. X is evaluated once before the
// passes and then once for each pass, as X : n evaluates it (Mul with a mot of
// zeros), so a fill that makes n passes makes the same choices as X : n.
class FillOp {
  constructor(expr, target) {
    this.expr = expr;     // AST node producing a Mot
    this.target = target; // number | { _frac, num, den } | RandNum node | NumRef
  }

  time(env) {
    const rng = runRng() || Math.random;
    // A fill time can be a name or a curly of names (fill is new in 12.0).
    return resolveTimeSpec(this.target, rng, env, true);
  }

  eval(env) {
    const T = this.time(env);
    if (typeof T !== 'number' || !Number.isFinite(T) || T < 0) {
      throw new Error(`Fill time must be a finite number of 0 or more, got ${T}`);
    }
    // As Mul does for X : n: one evaluation before the passes.
    requireMot(this.expr.eval(env));
    // Each pip is multiplied by a zero pip, as X : n multiplies by [0, 0, ...].
    const unit = new Pip(0, 1);
    unit._pipeOnly = true; // as the zero pip of X : n
    const values = [];
    let total = 0;
    let passes = 0;
    while (total < T && !sameTime(total, T)) {
      const pass = requireMot(this.expr.eval(env));
      passes++;
      if (motTime(pass) < TIME_EPSILON) {
        throw new Error(`Fill: one pass of the mot lasts 0, so it cannot fill ${T}`);
      }
      const { values: part, time } = cutAtTime(pass.values.map(p => p.mul(unit)), T - total);
      if (values.length + part.length > MAX_FILL_PIPS) {
        throw new Error(`Fill: more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS) to fill ${T}`);
      }
      for (const p of part) values.push(p);
      total += time;
    }
    const out = new Mot(values);
    // For the trace: the number of passes, which are the last evaluations of X.
    Object.defineProperty(out, 'fillPasses', { value: passes });
    return out;
  }
}

class Dot {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    // A rhythm on either side: join the pitches and the rhythm into a bon.
    if (motKind(xv.values) === 'rhythm' || this.y instanceof RhythmLit) {
      const joined = joinDot(xv, requireMot(this.y.eval(env)));
      if (joined) return joined;
    }

    // If RHS is a Mot literal, build a mask that preserves NestedMot groupings
    let rhsMask = null;

    // Dereference macro bindings to get the underlying AST for introspection.
    // The mask is built inside the binding's lock, so a locked name replays.
    const yBinding = macroBindingOf(this.y, env);
    const yAst = yBinding ? yBinding.expr : this.y;
    const yEnv = yBinding ? yBinding.envFor(env) : env;
    const leaveLock = enterLock(yBinding);
    try {
    // Handle bare NestedMot on RHS (e.g., [[0,0]])
    if (yAst instanceof NestedMot || yAst instanceof NestedMotExpr) {
      const m = requireMot(yAst.eval(yEnv));
      const pairs = [];
      for (const v of m.values) {
        if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
      }
      rhsMask = [{ kind: 'subdiv', pairs }];
    } else if (yAst instanceof Mot) {
      rhsMask = yAst.values.map((entry) => {
        // Subdivision grouping: NestedMot or NestedMotExpr
        if (entry instanceof NestedMot || entry instanceof NestedMotExpr) {
          const m = requireMot(entry.eval(yEnv));
          const pairs = [];
          for (const v of m.values) {
            if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
          }
          return { kind: 'subdiv', pairs };
        }
        // Otherwise, resolve the single entry to a Pip
        const mv = new Mot([entry]).eval(yEnv);
        let chosen = null;
        for (const v of mv.values) {
          if (v instanceof Pip) { chosen = v; break; }
        }
        if (chosen == null) chosen = new Pip(0, 1);
        return { kind: 'simple', value: chosen };
      });

    }
    } finally { leaveLock(); }

    // When no mask available, use legacy dot behavior
    if (!rhsMask) {
      const yv = requireMot(this.y.eval(env));
      const joined = joinDot(xv, yv);
      if (joined) return joined;
      // An empty right side leaves the left as it is, as X . [] does.
      if (yv.values.length === 0) return xv;
      const values = [];
      for (let xi = 0; xi < xv.values.length; xi++) {
        const left = xv.values[xi];
        const right = yv.values[xi % yv.values.length];
        if ((left.tag || right.tag)) {
          if (left.hasTag('r') || right.hasTag('r')) {
            values.push(new Pip(left.step, left.timeScale * right.timeScale, 'r'));
            continue;
          }
          values.push(left);
          continue;
        }
        values.push(left.mul(right));
      }
      return new Mot(values);
    }

    // With mask: apply subdivision coercion where specified; otherwise behave like dot per-position
    const m = rhsMask.length;
    const values = [];
    for (let xi = 0; xi < xv.values.length; xi++) {
      const left = xv.values[xi];
      const mask = rhsMask[xi % m];
      if (mask && mask.kind === 'subdiv' && Array.isArray(mask.pairs) && mask.pairs.length > 0) {
        const orn = _ornNext++;
        for (const p of mask.pairs) {
          const combinedTag = left.tag ?? p.tag ?? null;
          const child = carryKey(new Pip(left.step + p.d, left.timeScale * p.ts, combinedTag), left, p.d);
          setOrn(child, child._orn ?? orn);
          // Associate child also with the RHS contributor if available in simple form
          values.push(child);
        }
        continue;
      }
      // Simple per-position pairing (preserve legacy tag handling)
      const right = (mask && mask.kind === 'simple') ? mask.value : new Pip(0, 1);
      if ((left.tag || right.tag)) {
        if (left.hasTag('r') || right.hasTag('r')) {
          const child = new Pip(left.step, left.timeScale * right.timeScale, 'r');
          values.push(child);
          continue;
        }
        values.push(left);
        continue;
      }
      values.push(left.mul(right));
    }
    return new Mot(values);
  }
}

// Jam as in Crux 4.0 to 11.1 (tools/migrate-jam.js only): a right-hand pip sets the step. Its timeScale sets the duration,
// except a timeScale of 1, which keeps the left duration: X j [7] changes the
// step only, X j [7 | 3] both. A rest tag on the right makes a rest by the same
// rule. Pipe-only pips: `| 3` and `|` set the duration and keep the step, and
// `7 |` sets the step and keeps the duration (the same as `7`).
function isUnitTimeScale(ts) {
  if (typeof ts === 'number') return ts === 1;
  if (ts && typeof ts === 'object' && ts._frac && typeof ts.num === 'number' && typeof ts.den === 'number') return ts.num / ts.den === 1;
  return false;
}

function jamPip(a, r) {
  if (r._pipeOnly === true) {
    if (r._jamPass === 'ts') return carryKey(new Pip(r.step, a.timeScale, r.tag), r);
    if (r._jamPass === 'step') return carryKey(new Pip(a.step, r.timeScale, a.tag), a);
    return carryKey(new Pip(a.step, a.timeScale, a.tag), a);
  }
  const ts = isUnitTimeScale(r.timeScale) ? a.timeScale : r.timeScale;
  return carryKey(new Pip(r.step, ts, r.tag), r);
}

// Crux 11.1 jam, kept only for tools/migrate-jam.js (_legacyJam).
class LegacyJamOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (const r of right.values) {
      for (const a of left.values) out.push(jamPip(a, r));
    }
    return new Mot(out);
  }
}

class LegacyDotJam {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    const m = right.values.length;
    for (let i = 0; i < left.values.length; i++) {
      out.push(jamPip(left.values[i], right.values[i % m]));
    }
    return new Mot(out);
  }
}

// Jam (12.0): X .j R sets the timeScale of each pip of X to the timeScale of
// the pip of R at that position; R cycles. The steps of R are not read, and
// the sign of its timeScales is ignored. A rest in R sets the timeScale only.
// Each pip keeps its step, tag, diad and key. There is no fan form. (In 11.1
// this was .d; before, .j also set steps.)
function absTimeScale(ts) {
  if (typeof ts === 'number') return Math.abs(ts);
  if (ts && typeof ts === 'object' && ts._frac && typeof ts.num === 'number' && typeof ts.den === 'number') {
    return ts.num / ts.den < 0 ? { ...ts, num: Math.abs(ts.num), den: Math.abs(ts.den) } : ts;
  }
  return ts;
}

function jamTimePip(a, r) {
  const out = carryKey(new Pip(a.step, absTimeScale(r.timeScale), a.tag, a.sourcePos), a);
  if (a.diad) out.diad = [...a.diad];
  return out;
}

class DotJam {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const m = right.values.length;
    if (m === 0) return left;
    const out = [];
    for (let i = 0; i < left.values.length; i++) {
      out.push(jamTimePip(left.values[i], right.values[i % m]));
    }
    return new Mot(out);
  }
}

class DotExpand {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const values = [];
    if (xv.values.length && !yv.values.length) throw emptyCogError('.^');

    for (let xi = 0; xi < xv.values.length; xi++) {
      let yi = xi % yv.values.length;
      const left = xv.values[xi];
      const right = yv.values[yi];
      if ((left.tag || right.tag)) {
        if (left.hasTag('r') || right.hasTag('r')) {
          values.push(new Pip(left.step, left.timeScale * right.timeScale, 'r'));
          continue;
        }
        values.push(left);
        continue;
      }
      values.push(left.expand(right));
    }
    return new Mot(values);
  }
}

class RotateOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (const r of right.values) {
      const k = Math.trunc(r.step);
      if (left.values.length === 0) {
        continue;
      }
      const n = left.values.length;
      // Rotate left by k (positive k => left, negative k => right)
      let rot = ((-k % n) + n) % n; // convert to equivalent rotate-right amount
      const rotated = left.values.slice(-rot).concat(left.values.slice(0, -rot));
      for (const v of rotated) out.push(v);
    }
    return new Mot(out);
  }
}

// A cog reads its right side as a pattern, pip by pip (14.0).
function emptyCogError(op) {
  return new Error(`The right side of "${op}" is empty. "${op}" needs at least one pip on its right, as in X ${op} [1].`);
}

class DotRotate {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    const n = left.values.length;
    if (n === 0) return new Mot([]);
    if (!right.values.length) throw emptyCogError('.~');

    // Per-element circular indexing: each position i gets rotated by right[i].step
    for (let i = 0; i < n; i++) {
      const r = right.values[i % right.values.length];
      const k = Math.trunc(r.step);
      // Pick element at position (i + k) mod n, circularly
      const idx = ((i + k) % n + n) % n;
      out.push(left.values[idx]);
    }
    return new Mot(out);
  }
}

class Steps {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Fan semantics: A s [k | ts] is A * [0 | ts, 1 | ts, ..., k | ts]. Each copy
    // goes through Pip.mul, so diads and keys move as with *, and a negative
    // timeScale reverses the left mot in each copy.
    for (const r of right.values) {
      const k = Math.trunc(r.step);
      const dir = k >= 0 ? 1 : -1;
      const count = Math.abs(k);
      refuseNegative(r);
      const ts = Math.abs(r.timeScale);
      const base = r.timeScale < 0 ? [...left.values].reverse() : left.values;
      for (let t = 0; t <= count; t++) {
        const shift = new Pip(dir * t + 0, ts);
        for (const v of base) out.push(v.mul(shift));
      }
    }
    return new Mot(out);
  }
}

class DotSteps {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Cog semantics: at each position i, expand left[i] into a run up to k_i
    for (let i = 0; i < left.values.length; i++) {
      const li = left.values[i];
      const ri = right.values[i % right.values.length];
      const k = Math.trunc(ri.step);
      const dir = k >= 0 ? 1 : -1;
      const count = Math.abs(k);
      // As [li] s [ri]: one pip reversed is the same pip, so only |ts| is used.
      const ts = Math.abs(ri.timeScale);
      for (let t = 0; t <= count; t++) {
        out.push(li.mul(new Pip(dir * t + 0, ts)));
      }
    }
    return new Mot(out);
  }
}

// Neighbor, DotNeighbor, and Anticip operators removed

class Lens {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    const out = [];
    if (n === 0) return new Mot([]);
    for (const r of right.values) {
      const rawK = Math.trunc(r.step);
      let size = Math.abs(rawK);
      if (!Number.isFinite(size) || size <= 0) size = 1;
      if (size > n) size = n;
      if (size === n) {
        for (const a of left.values) out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
        continue;
      }
      if (rawK >= 0) {
        // forward windows
        for (let s = 0; s <= n - size; s++) {
          for (let j = 0; j < size; j++) {
            const a = left.values[s + j];
            out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
          }
        }
      } else {
        // reverse windows: start from the last valid start and move backward
        for (let s = n - size; s >= 0; s--) {
          for (let j = 0; j < size; j++) {
            const a = left.values[s + j];
            out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
          }
        }
      }
    }
    return new Mot(out);
  }
}

class DotLens {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    if (n === 0) return new Mot([]);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = left.values[i];
      const r = right.values[i % right.values.length];
      let k = Math.trunc(Math.abs(r.step));
      if (!Number.isFinite(k) || k <= 0) k = 1;
      if (k > n) k = n;
      for (let j = 0; j < k; j++) {
        const b = left.values[(i + j) % n];
        out.push(carryKey(new Pip(b.step, b.timeScale * r.timeScale, b.tag), b));
      }
    }
    return new Mot(out);
  }
}

class DotZip {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Interleave up to LHS length, cycling RHS if needed
    const len = left.values.length;

    for (let i = 0; i < len; i++) {
      out.push(left.values[i]);
      if (right.values.length > 0) {
        out.push(right.values[i % right.values.length]);
      }
    }

    return new Mot(out);
  }
}

// Round-robin interleave of value lists; shorter lists drop out when exhausted.
function interleaveColumns(parts) {
  if (parts.length === 0) return new Mot([]);
  if (parts.length === 1) return new Mot(parts[0]);
  const maxLen = Math.max(...parts.map(p => p.length));
  const out = [];
  for (let i = 0; i < maxLen; i++) {
    for (let j = 0; j < parts.length; j++) {
      if (i < parts[j].length) out.push(parts[j][i]);
    }
  }
  return new Mot(out);
}

// ZipInfix: A z B z C. Each operand is evaluated whole (a comma list in
// parentheses is one operand), then the results are interleaved round-robin.
class ZipInfix {
  constructor(parts) {
    this.parts = parts;
  }

  eval(env) {
    return interleaveColumns(this.parts.map(p => requireMot(p.eval(env)).values));
  }
}

// Fold: concatenate mot with its reverse, transposed by RHS step
// [0,1,2] f [0] → [0,1,2,2,1,0]
// [4,5,6] f [2] → [4,5,6,8,7,6]
class FoldOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [...left.values];

    for (const r of right.values) {
      const reversed = [...left.values].reverse();
      for (const p of reversed) {
        out.push(carryKey(new Pip(p.step + r.step, p.timeScale * r.timeScale, p.tag), p, r.step));
      }
    }

    return new Mot(out);
  }
}

// Pick: X p I takes, for each pip of I in order, the pip of X at that index.
// The index is the step of the I pip, cut toward zero; a negative index counts
// from the end. An index outside X is skipped. The I pip's timeScale multiplies
// the picked pip's (its sign is ignored: one pip reversed is the same pip). A
// rest in I gives a rest of its duration. The picked pip keeps its step, tag,
// diad and key.
function pickIndex(r, n) {
  if (r.tag === 'r') return null;
  let i = Math.trunc(r.step);
  if (i < 0) i += n;
  return i >= 0 && i < n ? i : -1;
}

class PickOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    const out = [];
    for (const r of right.values) {
      const ts = Math.abs(r.timeScale);
      const i = pickIndex(r, n);
      if (i === null) out.push(new Pip(0, ts, 'r', r.sourcePos));
      else if (i >= 0) {
        const time = new Pip(0, ts);
        time._pipeOnly = true; // the pick sets a time only
        out.push(left.values[i].mul(time));
      }
    }
    return new Mot(out);
  }
}

// Displace: prepend rest(s) to shift a mot forward in time
// [0,1,2] > [1] → [r, 0, 1, 2]  (displaced by 1 unit)
// [0,1,2] > [1/2] → [r | /2, 0, 1, 2]  (displaced by half a unit)
// [0,1,2] > [2] → [r | 2, 0, 1, 2]  (displaced by 2 units)
// Negative displacement removes time from the front (anticipation)
// [0,1,2] > [-1] → [1, 2]  (first pip dropped, like arriving early)
class DisplaceOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));

    if (right.values.length === 0) return left;

    // Sum all RHS pip steps to get total displacement amount
    // Use the first pip's step as the displacement value
    const dispPip = right.values[0];
    const amount = dispPip.step;

    if (amount === 0) return left;

    if (amount > 0) {
      // Positive: prepend a rest with timeScale = amount
      const restPip = new Pip(0, amount, 'r');
      return new Mot([restPip, ...left.values]);
    } else {
      // Negative: anticipation — trim from front by |amount| time units
      const trimAmount = Math.abs(amount);
      let trimmed = 0;
      let startIdx = 0;
      const values = left.values;

      for (let i = 0; i < values.length; i++) {
        const pipDur = values[i].timeScale;
        if (trimmed + pipDur <= trimAmount) {
          trimmed += pipDur;
          startIdx = i + 1;
        } else if (trimmed < trimAmount) {
          // Partial trim of this pip
          const remaining = pipDur - (trimAmount - trimmed);
          const partialPip = carryKey(new Pip(values[i].step, remaining, values[i].tag), values[i]);
          return new Mot([partialPip, ...values.slice(i + 1)]);
        } else {
          break;
        }
      }

      if (startIdx >= values.length) return new Mot([]);
      return new Mot(values.slice(startIdx));
    }
  }
}

// MotTimeScale: scale all pip timeScales in a mot by a factor
// [0,1,2] || [2] → [0 | 2, 1 | 2, 2 | 2]  (all durations doubled)
// [0,1,2] || [1/2] → [0 | /2, 1 | /2, 2 | /2]  (all durations halved)
// A negative factor is the negative timescale that 16.0 removed.
class MotTimeScaleOp {
  constructor(x, y, errorAt = msg => new Error(msg)) {
    this.x = x;
    this.y = y;
    this.errorAt = errorAt;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));

    if (right.values.length === 0) return left;

    // Use first pip's step as the scale factor (treating it as a multiplier)
    // If step is 0, use the timeScale from the pip (for pipe-only entries like [|2])
    const factorPip = right.values[0];
    let factor;
    if (factorPip.step === 0 && factorPip.timeScale !== 1) {
      // Pipe-only form: [|2] or [|/3] — use the timeScale directly as the factor
      factor = factorPip.timeScale;
    } else {
      factor = factorPip.step;
    }

    if (!_legacyRhythm && factor < 0) throw this.errorAt(RHYTHM_ERRORS.neg);
    if (factor === 0) return left;
    if (factor === 1) return left;

    const out = left.values.map(pip => {
      const np = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
      if (pip.diad) np.diad = [...pip.diad]; // a diad keeps its other steps
      return np;
    });
    return new Mot(out);
  }
}


// ---- key contexts: X k K ----
// A key context gives the notes of a figure their key. It lives on each pip as
// `key = { area, base, ctx }`: `area` is the key as the context wrote it, in the
// figure's own frame; `base` is how far the figure has been transposed since the
// context was attached; `ctx` names the application (so ties do not merge two
// notes that sit under different contexts). The interpreter only carries keys;
// a host (Golden, tools/key-lane.js) turns them into inflections.

// Give `out` the key of `src`, its frame moved by `delta` scale steps. Returns `out`.
function carryKey(out, src, delta = 0) {
  const k = src && src.key;
  if (k) out.key = delta ? { ...k, base: k.base + delta } : k;
  if (src && src._orn !== undefined && out._orn === undefined) setOrn(out, src._orn);
  carryActMarks(out, src);
  return out;
}

// A hidden field of a pip: not enumerable, so it does not show in a host's
// copy of the pip, in JSON or in a deep compare.
function setMark(pip, name, value) {
  Object.defineProperty(pip, name, { value, writable: true, configurable: true, enumerable: false });
  return pip;
}

// A copy of a pip, or of a nested mot, with its own fields and its hidden marks.
function clonePip(p) {
  const q = Object.assign(Object.create(Object.getPrototypeOf(p)), p);
  if (p instanceof Pip) {
    if (p._orn !== undefined) setOrn(q, p._orn);
    carryActMarks(q, p);
  }
  return q;
}

// The marks of a note of a bon (see joinRhythm): _act says whether the note
// came from an x or an o, and _notes holds the notes of an ornament that one
// x took, relative to the pip's own step.
function carryActMarks(out, src) {
  if (!src || !(out instanceof Pip)) return out;
  if (src._act !== undefined && out._act === undefined) setMark(out, '_act', src._act);
  if (src._notes !== undefined && out._notes === undefined) setMark(out, '_notes', src._notes);
  return out;
}

// Ornament marks (groundwork for rhythm mots, docs/plans/rhythmic-mots.md).
// `/` gives the notes of one ornament the same mark, so that a later reader
// can tell which notes stand in one pitch slot. The mark is not enumerable:
// it does not show in a host's copy of a pip, in JSON or in a deep compare.
// A copy made without carryKey loses the mark, and motSlots then goes by the
// times alone.
let _ornNext = 1;
function setOrn(pip, id) {
  if (id === undefined || !(pip instanceof Pip)) return pip;
  Object.defineProperty(pip, '_orn', { value: id, writable: true, configurable: true, enumerable: false });
  return pip;
}

// The pitch slots of a list of pips, as [start, end) index pairs in order.
// A pip that lasts one unit or more, or that has a tag, is a slot. A run of
// shorter pips with the same ornament mark is one slot while their times add
// up to one unit at most, so two copies of an ornament side by side are two
// slots, and a note moved away from its ornament is a slot of its own.
function motSlots(values) {
  const slots = [];
  const n = values.length;
  const short = v => v instanceof Pip && !v.tag && pipTime(v) < 1 - TIME_EPSILON;
  let i = 0;
  while (i < n) {
    const p = values[i];
    let j = i + 1;
    if (short(p)) {
      let sum = pipTime(p);
      while (j < n && short(values[j]) && values[j]._orn === p._orn && sum + pipTime(values[j]) <= 1 + TIME_EPSILON) {
        sum += pipTime(values[j]);
        j++;
      }
    }
    slots.push([i, j]);
    i = j;
  }
  return slots;
}

// True when two pips sound under the same key: neither has one, or both have
// the same context area at the same transposition.
function sameKey(a, b) {
  const x = a.key, y = b.key;
  if (x === y) return true;
  return !!x && !!y && x.ctx === y.ctx && x.area === y.area && x.base === y.base;
}

const KEY_NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
const KEY_MAJOR = [0, 2, 4, 5, 7, 9, 11];
const KEY_HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const KEY_MELODIC_MINOR = [0, 2, 3, 5, 7, 9, 11];
const KEY_NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10];

// "V", "ii", "ii+", "ii-", "ii~", "bVI" -> a key area on that degree of the
// figure's frame, the same areas as the key lane's numerals. Throws on a bad one.
function parseKeyNumeral(text) {
  const m = /^([b#]?)([IViv]+)([+~-]?)$/.exec(text);
  const key = m ? KEY_NUMERALS.indexOf(m[2].toLowerCase()) : -1;
  const upper = m && m[2] === m[2].toUpperCase(), lower = m && m[2] === m[2].toLowerCase();
  if (!m || key < 0 || (!upper && !lower)) throw new Error(`Key context: "${text}" is not a key. Use Roman numerals: I, V, ii, ii+, ii-, ii~, bVI.`);
  if (upper && m[3]) throw new Error(`Key context: "${text}": +, - and ~ go with lower case only.`);
  const local = upper ? KEY_MAJOR : m[3] === '+' ? KEY_MELODIC_MINOR : m[3] === '-' ? KEY_NATURAL_MINOR : KEY_HARMONIC_MINOR;
  return { key, local, alter: m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0, name: text, ...(m[3] === '~' ? { dir: true } : {}) };
}

// A key path length must be a plain number: no random choices or names.
function resolveKeyTs(v) {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && v._frac && typeof v.num === 'number' && typeof v.den === 'number') return v.num / v.den;
  throw new Error('Key context: key lengths must be plain numbers.');
}

function keySpanDuration(ts) {
  const d = ts && typeof ts === 'object' && ts._frac ? ts.num / ts.den : Math.abs(ts);
  if (!(d > 0)) throw new Error('Key context: every key needs a positive length.');
  return d;
}

// X k K. K is `c` (chromatic), a path of Roman numerals, or a mot of degrees
// (major where the home scale has a major third above the degree, harmonic
// minor elsewhere, as in the key lane's mot form). Degrees count from the
// figure's own 0 and lengths are in its own time. A rest leaves that stretch
// to the enclosing context. The last key holds to the end of X. A note that
// already has a key keeps it: the innermost context wins.
class KeyOp {
  constructor(x, spec) {
    this.x = x;
    this.spec = spec; // { kind: 'chromatic' } | { kind: 'numerals', entries } | { kind: 'mot', expr }
  }

  spans(env) {
    if (this.spec.kind === 'chromatic') return [{ start: 0, area: { chromatic: true, name: 'c' } }];
    let entries;
    if (this.spec.kind === 'numerals') {
      entries = this.spec.entries;
    } else {
      const k = requireMot(this.spec.expr.eval(env));
      entries = k.values.map(p => {
        if (!(p instanceof Pip)) throw new Error('Key context: the key must be a flat mot of degrees, as in [0 | 4, 3 | 4].');
        if (p.tag === 'r') return { area: null, dur: keySpanDuration(p.timeScale) };
        if (p.tag || p.diad || !Number.isInteger(p.step)) throw new Error('Key context: keys are integer degrees or rests, as in [0 | 4, 3 | 4].');
        return { area: { key: p.step, rule: true, name: String(p.step) }, dur: keySpanDuration(p.timeScale) };
      });
    }
    if (!entries.length) throw new Error('Key context: the key is empty.');
    let t = 0;
    return entries.map(e => { const s = { start: t, area: e.area }; t += e.dur; return s; });
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    const spans = this.spans(env);
    const ctx = {};
    let t = 0, si = 0;
    const out = mot.values.map(p => {
      if (!(p instanceof Pip)) return p;
      const at = t;
      t += keyTime(p.timeScale);
      if (p.key || p.tag === 'r') return p;
      while (si + 1 < spans.length && spans[si + 1].start <= at + 1e-9) si++;
      const area = spans[si].area;
      if (!area) return p;
      const q = clonePip(p);
      q.key = { area, base: 0, ctx };
      return q;
    });
    const res = new Mot(out, mot.rng_seed);
    res._rng = mot._rng;
    return res;
  }
}

function keyTime(ts) {
  return ts && typeof ts === 'object' && ts._frac ? Math.abs(ts.num / ts.den) : Math.abs(ts);
}
// ---- end key contexts ----

// DiadOp: the & operator for pip-level chords within a mot
// [0 & 4, 2 & 5] creates pips with multiple simultaneous steps
class DiadOp {
  constructor(left, right) {
    this.left = left;   // left value (Pip, Mot, etc.)
    this.right = right; // right value (Pip, Mot, etc.)
  }
}

// Subdivide postfix operator: divides all timescales by the length of the mot
// Example: [0,1,2]/ → [0|/3, 1|/3, 2|/3]
// Example: [[2,2]]/ → [2|/2, 2|/2]
class Subdivide {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    if (mot.values.length === 0) return new Mot([]);
    // Normalize by total duration (sum of timeScales), not element count, so the
    // mot occupies unit time even when pips carry non-unit timescales.
    const total = subdivideTotalDuration(mot.values);
    if (total === 0) return new Mot([]);
    const factor = 1 / total;
    const orn = _ornNext++;
    const out = mot.values.map(pip => {
      const q = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
      if (pip._pipeOnly) q._pipeOnly = true;
      return setOrn(q, q._orn ?? orn);
    });
    return new Mot(out);
  }
}

// Total duration of a value list: a Pip contributes its timeScale, any other
// element (e.g. a nested mot) contributes one unit. Used by the trailing `/`
// subdivide so normalization is by occupied time, not element count.
function subdivideTotalDuration(values) {
  return values.reduce((s, v) => s + (v instanceof Pip ? v.timeScale : 1), 0);
}

// True when a value in a mot holds a property read after a pipe:
// a pip, a range, a curly pip, a curly of pips, a repeated pip or a diad.
function valueHoldsRead(v) {
  if (!v || typeof v !== 'object') return false;
  if (v instanceof Pip) return holdsRead(v.timeScale);
  if (v instanceof RangePipe) return holdsRead(v.op.factor) || holdsRead(v.op.rhs);
  if (v instanceof RandomPip) return holdsRead(v.timeScale) || holdsRead(v.timeScale && v.timeScale.rhs);
  if (v instanceof RandomPipChoiceFromPips) {
    return holdsRead(v.extraTs) || holdsRead(v.extraTs && v.extraTs.rhs) || v.options.some(valueHoldsRead);
  }
  if (v instanceof RepeatPip) return valueHoldsRead(v.value);
  if (v instanceof DiadOp) return valueHoldsRead(v.left) || valueHoldsRead(v.right);
  if (v instanceof Mot || v instanceof NestedMot) return v.values.some(valueHoldsRead);
  return false;
}

// Helper function to subdivide a Mot or NestedMot directly. It runs at parse
// time, inside a mot. A timeScale that holds a property read is an
// error that names the position (12.0; before, it gave NaN). A curly gives
// what it gave in 11.1.
function subdivide(motOrNested, node = null) {
  if (node && motOrNested && Array.isArray(motOrNested.values) && motOrNested.values.some(valueHoldsRead)) {
    throw atEntryError(node, `A subdivide inside a mot needs timeScales that are numbers, and "${node.sourceString.trim()}" has a property read after a pipe. Write the subdivide after the mot: "[0 | %.duration] /".`);
  }
  if (motOrNested instanceof Mot) {
    if (motOrNested.values.length === 0) return new Mot([]);
    const total = subdivideTotalDuration(motOrNested.values);
    if (total === 0) return new Mot([]);
    const factor = 1 / total;
    const orn = _ornNext++;
    const out = motOrNested.values.map(pip => {
      if (pip instanceof Pip) {
        const q = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
        return setOrn(q, q._orn ?? orn);
      }
      return pip;
    });
    return new Mot(out);
  }
  if (motOrNested instanceof NestedMot) {
    if (motOrNested.values.length === 0) return new NestedMot([]);
    const total = subdivideTotalDuration(motOrNested.values);
    if (total === 0) return new NestedMot([]);
    const factor = 1 / total;
    const orn = _ornNext++;
    const out = motOrNested.values.map(v => {
      if (v instanceof Pip) {
        const q = carryKey(new Pip(v.step, v.timeScale * factor, v.tag), v);
        return setOrn(q, q._orn ?? orn);
      }
      return v;
    });
    return new NestedMot(out);
  }
  return motOrNested;
}

class TieOp {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const values = left.values;
    if (values.length === 0) return new Mot([]);
    const out = [];
    let acc = values[0];
    for (let i = 1; i < values.length; i++) {
      const cur = values[i];
      if (acc.step === cur.step && acc.tag === cur.tag && sameKey(acc, cur)) {
        // merge durations (sum timeScales)
        acc = carryKey(new Pip(acc.step, acc.timeScale + cur.timeScale, acc.tag), acc);
      } else {
        out.push(acc);
        acc = cur;
      }
    }
    out.push(acc);
    return new Mot(out);
  }
}

// The notes between a and b (13.0), the shared rule of ranges, curlies and
// postfix dots: start at a, step by 1 toward b, and give each value strictly
// before b. a is not given, and a value within 1e-9 of b counts as b. The walk
// keeps the fraction of a: between(1/2, 3) is 1.5, 2.5. A step of 1 that does
// not change the value (past 2^53) is an error, so the walk cannot hang.
// limit caps the number of values.
const RANGE_EPSILON = 1e-9;
function between(a, b, limit = Infinity) {
  if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) {
    throw new Error(`A range needs a number at each end, got ${a} and ${b}.`);
  }
  const out = [];
  const dir = b > a ? 1 : -1;
  for (let j = 1; ; j++) {
    const v = a + dir * j;
    if (dir * (b - v) <= RANGE_EPSILON) break;
    if (v === a + dir * (j - 1)) {
      throw new Error(`The range from ${a} to ${b} cannot be walked in steps of 1: at ${v} a step of 1 does not change the number.`);
    }
    out.push(v);
    if (out.length > limit) throw new Error(`A range or postfix dots give more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS).`);
  }
  return out;
}

// Postfix dots (13.0): X ... puts between(left, right) between each pair of
// neighbouring pips of X (what X s was in 12.1). X .. gives only those notes,
// and not the pips of X. Nothing is subdivided: each new pip copies the
// timeScale and key of the pip on its left. Rests and nested pips are not
// filled across; the step of a diad is its first step, and a new pip is not a
// diad. [0, 4, 1] ... -> [0, 1, 2, 3, 4, 3, 2, 1]; [0, 4, 1] .. -> [1, 2, 3, 3, 2].
class DotsPost {
  constructor(x, betweenOnly) {
    this.x = x;
    this.betweenOnly = betweenOnly; // true for X ..
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    if (motKind(left.values) === 'rhythm') throw new Error('A rhythm has no pitches, so there are no leaps to fill.');
    const values = left.values;
    const plain = p => p && !Array.isArray(p.values) && p.tag !== 'r' && typeof p.step === 'number' && Number.isFinite(p.step);
    const out = [];
    for (let i = 0; i < values.length; i++) {
      const a = values[i];
      if (!this.betweenOnly) out.push(a);
      const b = values[i + 1];
      if (!plain(a) || !plain(b)) continue;
      for (const step of between(a.step, b.step, MAX_FILL_PIPS - out.length)) {
        out.push(carryKey(new Pip(step, a.timeScale, null, a.sourcePos), a));
      }
    }
    return new Mot(out, left.rng_seed);
  }
}

// X s and X s k (12.1, 12.2) were replaced by postfix dots in 13.0.
function stepsPostRemovedError(node, x, k) {
  const fix = k === null
    ? `Write "${x} ...": [0, 3] ... is [0, 1, 2, 3].`
    : `Write "(${x} ^ 1/${k}) ... ^ ${k}" for steps of ${k}: ([1, 4] ^ 1/2) ... ^ 2 is [1, 3, 4]. "${x} ..." gives steps of 1.`;
  return atEntryError(node, `Postfix "s" was replaced by postfix "..." in Crux 13.0. ${fix}`);
}

// Delay and anticipation (12.2): X d n and X a n move every boundary between
// two neighbouring pips, L and R, and keep the total time. With f = 1 - 2^-n
// (n defaults to 1, so f = 1/2; n = 0 changes nothing):
//   d  the boundary moves later by f of R's duration: R keeps 2^-n of its time
//   a  the boundary moves earlier by f of L's duration: L keeps 2^-n of its time
// Every boundary is worked out from the durations of X before the operator.
// Durations are |timeScale|, and a negative timeScale keeps its sign. A
// boundary with a nested pip on either side is left as it is. Steps, tags,
// diads and keys are kept. [0, 1] d -> [0 | 3/2, 1 | /2].
class BoundaryShift {
  constructor(x, size, dir) {
    this.x = x;
    this.size = size; // null (n = 1), a number, or a RandNum / name node
    this.dir = dir;   // 1 delay, -1 anticipation
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const name = this.dir > 0 ? 'Delay (d)' : 'Anticipation (a)';
    let n = 1;
    if (this.size !== null) {
      n = resolveRandNumToNumber(this.size, motRng(left), env);
      if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${name}: the number after the operator must be a number`);
      if (n < 0) throw new Error(`${name}: the number after the operator cannot be negative`);
    }
    const f = 1 - Math.pow(2, -n);
    const values = left.values;
    if (f === 0 || values.length < 2) return left;
    const nested = p => Array.isArray(p.values);
    const dur = p => Math.abs(p.timeScale);
    const delta = new Array(values.length).fill(0);
    for (let i = 0; i + 1 < values.length; i++) {
      const L = values[i], R = values[i + 1];
      if (nested(L) || nested(R)) continue;
      const shift = this.dir > 0 ? f * dur(R) : f * dur(L);
      delta[i] += this.dir * shift;
      delta[i + 1] -= this.dir * shift;
    }
    const out = values.map((p, i) => {
      if (delta[i] === 0) return p;
      const q = clonePip(p);
      q.timeScale = (p.timeScale < 0 ? -1 : 1) * Math.max(0, dur(p) + delta[i]);
      return q;
    });
    return new Mot(out, left.rng_seed);
  }
}

function requireMot(value) {
  if (!(value instanceof Mot) && !(value instanceof NestedMot) && !(value instanceof NestedMotExpr)) {
    throw new Error('Mot required!');
  }
  return value;
}

// Generators and records for one run. A run is one crux_interp or crux_env.
// Under a run seed (golden.CRUX_SEED) all open and frozen choices share one
// generator, so two mots do not start from the same state and pick alike.
// With no run seed they use Math.random. `draws` counts open and frozen
// draws (result.random). `frozen` holds the choice of each `{...}$` curly,
// `seq` the generator of each `{...}?name` curly, `records` the choices of
// each locked binding, `operands` the records of the calls in each locked
// binding (lockedOperandKeys). Made new at the start of each run, and when the run
// seed changes.
let _run = null;
function resetRunRng() {
  _run = { seed: golden.CRUX_SEED, rng: null, draws: 0, frozen: new Map(), seq: new Map(), records: new Map(), keyed: new Map(), operands: new Map() };
}
function runState() {
  if (!_run || _run.seed !== golden.CRUX_SEED) resetRunRng();
  return _run;
}
function runRng() {
  if (golden.CRUX_SEED == null) return null;
  const r = runState();
  return r.rng || (r.rng = createSeededRng(golden.CRUX_SEED));
}

// Flavors of a curly, from its suffix:
//   {0, 1}        open: chosen at each evaluation, from the run
//   {0, 1}?name   seeded: chosen at each evaluation, a sequence set by the seed
//   {0, 1}$       frozen: chosen at the first evaluation in a run, from the run
//   {0, 1}$name   frozen-seeded: chosen from the seed, the same every time
// A curly with a seed and no mode (built in code) is frozen-seeded.

// The curly's own generator for a seeded flavor, else null. warm: stepped by
// the source positions of the curly, so two curlies with one seed can differ.
// A `?name` curly keeps its generator for the run.
function curlyRng(value, warm) {
  if (value.seed == null) return null;
  const make = () => {
    const local = createSeededRng(value.seed);
    if (warm) warmUpRng(local, computeWarmupStepsForRandNum(value));
    local.curly = true;
    return local;
  };
  if (value.seedMode !== 'seeded') return make();
  const r = runState();
  if (!r.seq.has(value)) r.seq.set(value, make());
  return r.seq.get(value);
}

// Locked names. A choice is recorded by the innermost locked name being
// evaluated. The first use of the name in a run records its choices in
// order. Each later use replays them. When a use asks for more choices than
// the record has, new ones are made and added.
let _lockStack = [];
function enterLock(binding) {
  if (binding instanceof StructView) {
    const leaves = binding.locks.map(enterLock);
    return () => { for (let i = leaves.length - 1; i >= 0; i--) leaves[i](); };
  }
  if (!binding || !binding.locked) return () => {};
  const r = runState();
  // A record shared by several bindings has a key of its own (14.0).
  const key = binding.recordKey || binding;
  let choices = r.records.get(key);
  if (!choices) r.records.set(key, choices = []);
  const frame = { choices, cursor: 0, key, calls: new Map() };
  // In a frame op the record is also keyed (14.0): by the curly and its
  // evaluation number in this use. A voice that evaluates a curly more times
  // than another does not shift the choices of the others.
  // After the first voice only the keyed record is read: a position of the
  // ordered record can belong to another curly.
  if (_inFrameOps) {
    if (!r.keyed.has(key)) r.keyed.set(key, new Map());
    frame.keyed = r.keyed.get(key);
    frame.counts = new Map();
    frame.keyedOnly = _frameVoice > 0;
  }
  _lockStack.push(frame);
  return () => { _lockStack.pop(); };
}
// The record keys of the operands of one evaluation of a call, [left, right],
// or null outside a lock. The nth evaluation of the call in this use of the
// innermost lock has the keys of its nth evaluation in the other uses.
function lockedOperandKeys(call) {
  const frame = _lockStack[_lockStack.length - 1];
  if (!frame) return null;
  const n = frame.calls.get(call) || 0;
  frame.calls.set(call, n + 1);
  const r = runState();
  let byCall = r.operands.get(frame.key);
  if (!byCall) r.operands.set(frame.key, byCall = new Map());
  let list = byCall.get(call);
  if (!list) byCall.set(call, list = []);
  return list[n] || (list[n] = [{}, {}]);
}
function withLock(binding, fn) {
  const leave = enterLock(binding);
  try { return fn(); } finally { leave(); }
}

// Choose an index in [0, n) for one evaluation of a curly. gen is the
// curly's own generator (curlyRng), rng the generator of the enclosing mot.
function chooseIndex(value, gen, rng, n) {
  const frame = _lockStack[_lockStack.length - 1];
  let list = null;
  if (frame && frame.keyed) {
    // The nth evaluation of this curly in this use, made by an earlier use.
    const k = frame.counts.get(value) || 0;
    frame.counts.set(value, k + 1);
    if (!frame.keyed.has(value)) frame.keyed.set(value, []);
    list = frame.keyed.get(value);
    if (k < list.length) { frame.cursor++; return list[k] % n; }
  }
  // A record holds the index as drawn: a replay over another range reduces it.
  let idx;
  if (frame && frame.keyedOnly) idx = drawIndex(value, gen, rng, n);
  else if (frame && frame.cursor < frame.choices.length) idx = frame.choices[frame.cursor++];
  else {
    idx = drawIndex(value, gen, rng, n);
    if (frame) { frame.choices.push(idx); frame.cursor = frame.choices.length; }
  }
  if (list) list.push(idx);
  return idx % n;
}
function drawIndex(value, gen, rng, n) {
  if (gen) return Math.floor(gen() * n);
  if (value.seedMode === 'frozen') {
    const r = runState();
    if (r.frozen.has(value)) return r.frozen.get(value) % n;
    const idx = drawRunIndex(rng, n);
    r.frozen.set(value, idx);
    return idx;
  }
  return drawRunIndex(rng, n);
}
function drawRunIndex(rng, n) {
  // A curly inside a seeded curly draws from that curly's generator.
  if (!rng.curly) runState().draws++;
  return Math.floor(rng() * n);
}

// Set a curly's seed and flavor from its parsed suffix (seedSuffix).
function applySeedSuffix(obj, seedOpt) {
  if (!seedOpt || !seedOpt.children || seedOpt.children.length === 0) return;
  const { mode, seed } = seedOpt.children[0].parse();
  obj.seed = seed;
  obj.seedMode = mode;
}

// Deterministic RNG factory (xorshift32 over a hashed seed)
function createSeededRng(seed) {
  let state = hashSeedTo32Bit(seed);
  if (state === 0) state = 0x1; // avoid zero state
  return function rng() {
    // xorshift32
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    // Convert to [0,1)
    return ((state >>> 0) / 0x100000000);
  };
}

function hashSeedTo32Bit(seed) {
  const s = String(seed);
  let h = 2166136261 >>> 0; // FNV-1a 32-bit
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function warmUpRng(rng, steps) {
  for (let i = 0; i < steps; i++) rng();
}

function computeWarmupStepsForRandNum(value) {
  let posSalt = 0;
  if (value && typeof value === 'object') {
    // RandomRange has startPos/endPos when numeric endpoints came from source
    if ('startPos' in value && typeof value.startPos === 'number') posSalt ^= value.startPos | 0;
    if ('endPos' in value && typeof value.endPos === 'number') posSalt ^= value.endPos | 0;
    // RandomChoice may carry positions array
    if (Array.isArray(value.positions)) {
      for (const p of value.positions) if (typeof p === 'number') posSalt ^= p | 0;
    }
  }
  // Seed is already a 32-bit number (via stringToSeed), but defend just in case
  const seedNum = (typeof value.seed === 'number') ? value.seed : hashSeedTo32Bit(value.seed ?? 0);
  // Mix seed with position salt to get a small step count in [1..256]
  const mixed = (seedNum ^ posSalt) >>> 0;
  return (mixed & 0xff) + 1;
}

class Ref {
  constructor(name, pos = null) {
    this.name = name;
    this.pos = pos; // source offset of the name (used by crux_trace)
  }

  eval(env) {
    if (!env.has(this.name)) {
      if (this.name === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.name);
    }
    const binding = env.get(this.name);
    // If it's a macro binding, evaluate the stored expression
    if (binding instanceof MacroBinding) {
      return binding.evalIn(env);
    }
    return binding;
  }
}

// Identifier used in a numeric position (range endpoint, arithmetic).
// The binding must evaluate to exactly one pip; its step is the value.
class NumRef {
  constructor(name) {
    this.name = name;
  }

  eval(env) {
    if (!env || !env.has(this.name)) {
      if (this.name === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.name);
    }
    let value = env.get(this.name);
    if (value instanceof MacroBinding) {
      value = value.evalIn(env);
    }
    if (typeof value === 'number') return value;
    if (value && typeof value.eval === 'function' && !(value instanceof Mot)) {
      value = value.eval(env);
    }
    if (value instanceof Mot) {
      const pips = value.eval(env).values;
      if (pips.length === 1 && pips[0] instanceof Pip && typeof pips[0].step === 'number') {
        return pips[0].step;
      }
    }
    const err = new Error(`'${this.name}' must be a single number to be used here`);
    err.notSingleNumber = true;
    throw err;
  }
}

const HOLE_OUTSIDE = '"$" is the right operand of a user operator, and no call fills it here. Use $ in a definition with _, as in "win = _ p ([0...$ - 1] * [0..._.count - $])", and call it as "X win 3".';

// True when an arithmetic node refers to a name (NumRef) anywhere.
function arithUsesName(node) {
  if (node instanceof NumRef) return true;
  if (node && typeof node === 'object' && 'left' in node && 'right' in node) {
    return arithUsesName(node.left) || arithUsesName(node.right);
  }
  return false;
}

// Two times that differ by less than this are the same time (12.0), so ten
// pips of 1/10 fill 1 exactly.
const TIME_EPSILON = 1e-9;
function sameTime(a, b) {
  return Math.abs(a - b) < TIME_EPSILON;
}

// The time of a pip is the absolute value of its timeScale. A negative
// timeScale reverses on the right of * or ^. It is never negative time.
function pipTime(pip) {
  if (pip && Array.isArray(pip.values)) return motTime(pip);
  return Math.abs(Number(pip.timeScale));
}

// The time of a mot: the sum of the times of its pips.
function motTime(mot) {
  let t = 0;
  for (const p of mot.values) t += pipTime(p);
  return t;
}

// %.duration (12.0): a property read of the frame. It is told from a name by
// the flag frame, set here, and never by its name.
function frameDurationRead() {
  const read = new MemberAccess('%', 'duration', '%');
  read.frame = true;
  return read;
}

// A property read: A.count (pips), A.duration (time), the deprecated
// A.length (pips), and A.indexes (13.0), the mot 0 to A.count - 1. On _ it
// reads the voice a global op is working on. A mot splices A.indexes (see
// Mot.eval); where one number is needed it is an error unless A has one pip.
class MemberAccess {
  constructor(objName, propName, displayName = null) {
    this.objName = objName;
    this.propName = propName;
    this.displayName = displayName || objName; // '_' for _.count
  }

  eval(env) {
    if (this.frame) {
      if (!env.has(FRAME_KEY)) {
        throw new Error('The frame duration is not known here. A read of %.duration in a voice or in a _ op needs a declared frame: write "%.duration = N" at the top of the program, or run it under a host that passes a frame duration.');
      }
      return env.get(FRAME_KEY);
    }
    if (!this.literal && !env.has(this.objName)) {
      if (this.objName === GLOBAL_PLACEHOLDER_KEY) {
        throw new Error(`_.${this.propName} used outside of a global operation`);
      }
      if (this.objName === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.objName);
    }
    // xoox.count reads the word (16.1), and any other read a name.
    let obj = this.literal ? this.literal.eval(env) : env.get(this.objName);

    // Handle MacroBinding - evaluate the stored expression first
    if (obj instanceof MacroBinding) {
      obj = obj.evalIn(env);
    }

    if (this.propName === 'count' || this.propName === 'length' || this.propName === 'duration' || this.propName === 'indexes') {
      // A mot: one evaluation, then its pips or its time.
      if (obj instanceof Mot) {
        const evaluated = obj.eval(env);
        if (this.propName === 'duration') return motTime(evaluated);
        const n = evaluated.values.length;
        if (this.propName === 'indexes') {
          if (n === 1) return 0;
          const err = new Error(`'${this.displayName}.indexes' must be a single number to be used here, but ${this.displayName} has ${n} pips.`);
          err.notSingleNumber = true;
          throw err;
        }
        return n;
      }
      throw new Error(`Property '${this.propName}' not supported on ${this.displayName}`);
    }

    throw new Error(`Unknown property: ${this.propName}`);
  }

  // The number of indexes of A.indexes: the pip count of A.
  indexCount(env) {
    const count = new MemberAccess(this.objName, 'count', this.displayName);
    Object.defineProperty(count, 'source', { value: this.source });
    Object.defineProperty(count, 'propRead', { value: this.propName });
    if (this.literal) Object.defineProperty(count, 'literal', { value: this.literal });
    return count.eval(env);
  }
}

// Arithmetic expression nodes
class ArithAdd {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) + this.right.eval(env);
  }
}

class ArithSub {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) - this.right.eval(env);
  }
}

class ArithMul {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) * this.right.eval(env);
  }
}

class ArithDiv {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    const denominator = this.right.eval(env);
    if (denominator === 0) throw new Error('Division by zero');
    return this.left.eval(env) / denominator;
  }
}

class ArithNumber {
  constructor(value) {
    this.value = value;
  }
  eval(env) {
    return this.value;
  }
}

class Range {
  constructor(start, end, startPos = null, endPos = null, via = [], viaPos = [], ops = null) {
    this.start = start;
    this.end = end;
    // Source indices of numeric endpoints when available
    this.startPos = startPos;
    this.endPos = endPos;
    // Points between start and end in a chained range [a...b..c]
    this.via = via;
    this.viaPos = viaPos;
    // The operator before each point after the first (13.0): 'inclusive'
    // for ... (and the old ->), 'between' for ..
    this.ops = ops || new Array(via.length + 1).fill('inclusive');
  }

  // Source indices of every written point, in order: start, via..., end
  pointPositions() {
    return [this.startPos, ...this.viaPos, this.endPos].filter(p => typeof p === 'number');
  }

  expandToPips(rng = Math.random, env = null) {
    return this.chainPips(rng, env).pips;
  }

  expandChainToPips(rng = Math.random, env = null) {
    return this.chainPips(rng, env).pips;
  }

  // The values between each pair of neighbouring points are always given
  // (see between). A point is given once if a ... count starts at it or
  // lands on it, and not given if only .. touches it. Two neighbouring points that are equal and both
  // given are one pip: [0...0...0] is [0]. Each written point is evaluated
  // once, so a curly joint is one draw. A given point keeps its own source
  // position; a value between takes the position of the point it leaves.
  // All pips have timeScale 1.
  // Also returns, for each written point, the index of the pip that sounds
  // it, or null for a point that is not given. A point merged into the one
  // before it maps to that pip.
  chainPips(rng = Math.random, env = null) {
    const values = [this.start, ...this.via, this.end].map(v => resolveRandNumToNumber(v, rng, env));
    const positions = [this.startPos, ...this.viaPos, this.endPos];
    // A ... count gives its right point only when it lands on it: [0...3.67]
    // is [0, 1, 2, 3], as [0 -> 3.67] was in 12.x. A point that starts a ...
    // count is always given.
    const lands = (a, b) => { const d = Math.abs(b - a); return Math.abs(d - Math.round(d)) <= RANGE_EPSILON; };
    const given = values.map((v, i) => this.ops[i] === 'inclusive'
      || (this.ops[i - 1] === 'inclusive' && lands(values[i - 1], v)));
    const result = [];
    const points = [];
    let lastIsPoint = false; // the last pip is the point before this one
    for (let i = 0; i < values.length; i++) {
      if (!given[i]) {
        points.push(null);
        lastIsPoint = false;
      } else if (lastIsPoint && Math.abs(result[result.length - 1].step - values[i]) <= RANGE_EPSILON) {
        points.push(result.length - 1);
      } else {
        result.push(new Pip(values[i], 1, null, positions[i]));
        points.push(result.length - 1);
        lastIsPoint = true;
      }
      if (i + 1 < values.length) {
        const fill = between(values[i], values[i + 1]);
        for (const n of fill) result.push(new Pip(n, 1, null, positions[i]));
        if (fill.length > 0) lastIsPoint = false;
      }
    }
    return { pips: result, points };
  }
}

class RandomRange {
  constructor(start, end, startPos = null, endPos = null, between = false) {
    this.start = start;
    this.end = end;
    // {a..b} picks from the numbers strictly between a and b (13.0)
    this.between = between;
    this.seed = null;
    // Source indices of endpoints inside {a -> b} when numeric
    this.startPos = startPos;
    this.endPos = endPos;
  }
}

class RandomChoice {
  constructor(options, positions = null) {
    this.options = options; // array of numbers
    this.seed = null;
    // Optional source indices for each numeric option when parsed from CurlyBody_list
    this.positions = Array.isArray(positions) ? positions : null;
  }
}

// Random choice among references to previously assigned mots.
// At evaluation, pick one reference uniformly, resolve its Mot from env, and expand.
class RandomRefChoice {
  constructor(refs) {
    this.refs = refs; // array of Ref
    this.seed = null;
  }
}

// Random choice among member access expressions (e.g., {p.length, q.length})
// At evaluation, pick one member access uniformly and evaluate it to get a number.
class RandomMemberChoice {
  constructor(members) {
    this.members = members; // array of MemberAccess
    this.seed = null;
  }
}

// A pip whose step is chosen from a Curly (RandomRange or RandomChoice)
// and then paired with a fixed timeScale
class RandomPip {
  constructor(randnum, timeScale = 1) {
    this.randnum = randnum; // RandomRange | RandomChoice { seed? }
    // timeScale can be a number or an op spec { kind:'mul'|'div', rhs:number|RandNum }
    this.timeScale = timeScale;
  }

  toString() {
    // Render as the resolved step with its timeScale; since evaluation resolves it,
    // this method is used only if someone prints before eval. Fall back to step=0.
    const ts = Math.abs(this.timeScale);
    if (ts === 1) {
      return String(0);
    }
    const inv = 1 / ts;
    const invRounded = Math.round(inv);
    const isInvInt = Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0;
    if (isInvInt) {
      return `0/${invRounded}`;
    }
    const tsStr = Number.isInteger(ts) ? String(ts) : String(+ts.toFixed(6)).replace(/\.0+$/, '');
    return `0*${tsStr}`;
  }
}

// Choose one of several fully specified pip-like values (already Pip/RangePipe/etc.)
class RandomPipChoiceFromPips {
  constructor(options) {
    this.options = options; // array of Pip-like nodes
    this.seed = null;
    this.extraTs = null; // optional extra timescale to apply after selection
  }

  toString() {
    // Non-evaluated form: print as a generic random pip
    return '{pip}';
  }
}

// A deferred range + pipe scaling that expands during evaluation
class RangePipe {
  constructor(range, op) {
    this.range = range;        // Range
    this.op = op;              // { kind:'mul', factor:number } | { kind:'div', rhs:number|RandNum }
  }

  toString() {
    // Non-critical representation
    return '[range|ts]';
  }
}
class RepeatPip {
  constructor(value, count) {
    this.value = value; // Value node to repeat (Pip, Range, etc.)
    this.count = count; // number or RandNum (RandomRange | RandomChoice)
  }
}

// True when a timeScale or a count holds a property read (12.0): X.count,
// X.duration, X.length or %.duration, also in a curly, a range end, a fraction
// or arithmetic. Only such a value takes the resolution added in 12.0. A
// number, a curly, a name or a curly of names goes down the path of 11.1, so
// that a program with no read makes the same draws in the same order.
function holdsRead(v) {
  if (v instanceof MemberAccess || v instanceof RandomMemberChoice) return true;
  if (v instanceof RandomRange) return holdsRead(v.start) || holdsRead(v.end);
  if (v && typeof v === 'object') {
    if (v._frac) return holdsRead(v.num) || holdsRead(v.den);
    if ('left' in v && 'right' in v) return holdsRead(v.left) || holdsRead(v.right);
  }
  return false;
}

// True when a fill time holds a name or a curly of names. Fill is new in 12.0,
// so a name works there: X : | n, X : | {A, B}/2.
function holdsName(v) {
  if (v instanceof NumRef || v instanceof RandomRefChoice) return true;
  if (v && typeof v === 'object') {
    if (v._frac) return holdsName(v.num) || holdsName(v.den);
    if ('left' in v && 'right' in v) return holdsName(v.left) || holdsName(v.right);
  }
  return false;
}

// True while the parse reads the time of a fill (X : | T).
let _inFillTarget = false;

// A timeScale spec: a number, a fraction { _frac, num, den } whose parts can be
// specs, or a RandNum (curly, property read, arithmetic, name).
function resolveTimeSpec(spec, rng, env, names = false) {
  const part = v => (names && v instanceof RandomRefChoice ? chooseName(v, rng, env) : resolveRandNumToNumber(v, rng, env));
  if (typeof spec === 'number') return spec;
  if (spec && typeof spec === 'object' && spec._frac) {
    const num = part(spec.num);
    const den = part(spec.den);
    return num / den;
  }
  return part(spec);
}

// A curly of names as a fill time (12.0): X : | {A, B}. The name chosen must
// hold one number. Only a fill reads it: elsewhere a curly of names stays as
// it was in 11.1.
function chooseName(value, rng, env) {
  if (value.refs.length === 0) throw new Error('empty random choice');
  const idx = chooseIndex(value, curlyRng(value, true), rng, value.refs.length);
  return new NumRef(value.refs[idx].name).eval(env);
}

function resolveRandNumToNumber(value, rng, env = null) {
  if (typeof value === 'number') return value;
  if (value instanceof NumRef) {
    if (!env) throw new Error('Environment required to evaluate ' + value.name);
    return value.eval(env);
  }
  if (value instanceof MemberAccess) {
    if (!env) throw new Error('Environment required to evaluate member access');
    return value.eval(env);
  }
  // Handle arithmetic expression nodes
  if (value instanceof ArithAdd || value instanceof ArithSub ||
      value instanceof ArithMul || value instanceof ArithDiv) {
    if (!env) throw new Error('Environment required to evaluate arithmetic expression');
    return value.eval(env);
  }
  if (value instanceof RandomRange) {
    const gen = curlyRng(value, true);
    const start = resolveRandNumToNumber(value.start, gen || rng, env);
    const end = resolveRandNumToNumber(value.end, gen || rng, env);
    const problem = curlyRangeProblem(start, end, value.between);
    if (problem) throw new Error(problem);
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    if (value.between) return chooseIndex(value, gen, rng, hi - lo - 1) + lo + 1;
    return chooseIndex(value, gen, rng, hi - lo + 1) + lo;
  }
  if (value instanceof RandomChoice) {
    if (value.options.length === 0) throw new Error('empty random choice');
    const idx = chooseIndex(value, curlyRng(value, true), rng, value.options.length);
    return value.options[idx];
  }
  if (value instanceof RandomMemberChoice) {
    if (!env) throw new Error('Environment required to evaluate member choice');
    if (value.members.length === 0) throw new Error('empty member choice');
    const idx = chooseIndex(value, curlyRng(value, true), rng, value.members.length);
    return value.members[idx].eval(env);
  }
  throw new Error('Unsupported RandNum');
}

// Seed helpers for IDE-side annotation
function formatSeed4(seed) {
  // Ensure 4 lowercase hex chars
  const s = String(seed).toLowerCase().replace(/[^0-9a-f]/g, '');
  const padded = (s + '0000').slice(0, 4);
  return padded;
}

function generateSeed4() {
  const n = Math.floor(Math.random() * 0x10000);
  return n.toString(16).padStart(4, '0');
}

// Collect seeds from a parsed AST (Prog or any node)
function collectCurlySeedsFromAst(root) {
  const seeds = [];
  const visited = new Set();
  const visit = (node) => {
    if (node == null) return;
    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    if (node instanceof RandomRange || node instanceof RandomChoice || node instanceof RandomRefChoice || node instanceof RandomPipChoiceFromPips) {
      if (node.seed != null) seeds.push(formatSeed4(node.seed));
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    for (const key of Object.keys(node)) {
      visit(node[key]);
    }
  };
  visit(root);
  return seeds;
}

function collectCurlySeedsFromSource(input) {
  const prog = parse(input);
  return collectCurlySeedsFromAst(prog);
}

// Give every curly that lacks a seed a 4-hex seed and keep its flavor: an
// open curly `{...}` becomes seeded `{...}?hhhh`, a frozen `{...}==` becomes
// frozen-seeded `{...}==hhhh`. A curly that has a seed is left as it is, and
// so is the old pin `$` (an error since 14.0).
function rewriteCurlySeeds(input, seedProvider = generateSeed4) {
  const lines = input.split(/\r?\n/);
  const out = [];
  // Group 1: a bare `==`. Otherwise the curly must have no suffix at all.
  const pattern = /\{[^{}]*\}(?:(\s*==)(?![0-9A-Za-z_])|(?!\s*==|\s*\$|\s*\?[0-9A-Za-z_]))/g;
  const seedOne = (m, bare) => bare ? m + seedProvider() : m + '?' + seedProvider();
  for (const line of lines) {
    const idx = line.indexOf('//');
    if (idx === -1) {
      out.push(line.replace(pattern, seedOne));
    } else {
      const code = line.slice(0, idx);
      const comment = line.slice(idx);
      out.push(code.replace(pattern, seedOne) + comment);
    }
  }
  return out.join('\n');
}

class Pip {
  constructor(step, timeScale = 1, tag = null, sourcePos = null) {
    this.step = step;
    this.timeScale = timeScale;
    this.tag = tag; // string label for special tokens (e.g., 'x', 'r')
    this.sourcePos = sourcePos; // character position in source (for UI tracking)
    this.diad = null; // array of additional simultaneous steps (for & chords), or null
  }

  // Create a clone of this pip with a new diad array
  withDiad(extraSteps) {
    const p = carryKey(new Pip(this.step, this.timeScale, this.tag, this.sourcePos), this);
    p.diad = extraSteps;
    return p;
  }

  // Get all steps (primary + diad steps) as an array
  allSteps() {
    if (!this.diad) return [this.step];
    return [this.step, ...this.diad];
  }

  mul(that) {
    const combinedTag = this.tag ?? that.tag ?? null;
    const out = new Pip(this.step + that.step, this.timeScale * that.timeScale, combinedTag, this.sourcePos);
    // A key context moves with its figure (the left side): the right side's step
    // transposes it. A context on the right side (a transposition path) stays put.
    if (this.key) carryKey(out, this, that.step); else if (that.key) carryKey(out, that);
    setOrn(out, this._orn ?? that._orn);
    carryActMarks(out, this._act !== undefined || this._notes !== undefined ? this : that);
    // Two time-only pips (`|2` and `|3`) give a time-only pip.
    if (this._pipeOnly && that._pipeOnly) out._pipeOnly = true;
    // Propagate diad: add that.step to each diad voice independently
    if (this.diad || that.diad) {
      const leftSteps = this.allSteps();
      const rightSteps = that.allSteps();
      // If both have diads, combine them element-wise (pad shorter with primary step)
      if (this.diad && that.diad) {
        const maxLen = Math.max(leftSteps.length, rightSteps.length);
        const combined = [];
        for (let i = 0; i < maxLen; i++) {
          const ls = i < leftSteps.length ? leftSteps[i] : leftSteps[0];
          const rs = i < rightSteps.length ? rightSteps[i] : rightSteps[0];
          combined.push(ls + rs);
        }
        out.step = combined[0];
        out.diad = combined.length > 1 ? combined.slice(1) : null;
      } else if (this.diad) {
        // Only left has diad: add that.step to each
        out.diad = this.diad.map(s => s + that.step);
      } else {
        // Only right has diad: add this.step to each
        out.diad = that.diad.map(s => this.step + s);
      }
    }
    return out;
  }

  expand(that) {
    const combinedTag = this.tag ?? that.tag ?? null;
    // + 0 turns -0 into 0, so [0] ^ [-1] is [0].
    const out = new Pip(this.step * that.step + 0, this.timeScale * that.timeScale, combinedTag, this.sourcePos);
    carryKey(out, this.key ? this : that);
    setOrn(out, this._orn ?? that._orn);
    if (this._act !== undefined) setMark(out, '_act', this._act);
    // ^ scales the steps, so it scales the notes of an ornament about the note it lands on.
    if (this._notes !== undefined) {
      setMark(out, '_notes', this._notes.map(n => ({ ...n, d: n.d * that.step + 0, diad: n.diad ? n.diad.map(x => x * that.step + 0) : null })));
    }
    if (this._pipeOnly && that._pipeOnly) out._pipeOnly = true;
    // Propagate diad: multiply each diad voice independently
    if (this.diad || that.diad) {
      const leftSteps = this.allSteps();
      const rightSteps = that.allSteps();
      if (this.diad && that.diad) {
        const maxLen = Math.max(leftSteps.length, rightSteps.length);
        const combined = [];
        for (let i = 0; i < maxLen; i++) {
          const ls = i < leftSteps.length ? leftSteps[i] : leftSteps[0];
          const rs = i < rightSteps.length ? rightSteps[i] : rightSteps[0];
          combined.push(ls * rs + 0);
        }
        out.step = combined[0];
        out.diad = combined.length > 1 ? combined.slice(1) : null;
      } else if (this.diad) {
        out.diad = this.diad.map(s => s * that.step + 0);
      } else {
        out.diad = that.diad.map(s => this.step * s + 0);
      }
    }
    return out;
  }

  toString() {
    const tag_str = this.tag ? `${this.tag}` : '';
    let step_str;
    if (this.tag == 'r' || this.tag == 'x' || this.tag == 'o') {
      step_str = tag_str;
    } else {
      step_str = `${this.step}`;
    }
    // Append diad steps with &
    if (this.diad && this.diad.length > 0) {
      step_str = step_str + this.diad.map(s => ` & ${s}`).join('');
    }
    let ts = this.timeScale;
    // Handle unresolved fractional timeScales
    if (ts && typeof ts === 'object' && ts._frac) {
      return `${step_str} | ${ts.num}/${ts.den}`;
    }
    ts = Math.abs(ts);
    if (ts === 1) {
      return `${step_str}`;
    }
    // Prefer division form when ts is (approximately) 1/n
    const inv = 1 / ts;
    const invRounded = Math.round(inv);
    const isInvInt = Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0;
    if (isInvInt) {
      return `${step_str} | /${invRounded}`;
    }
    // Fallback to pipe form
    const tsStr = Number.isInteger(ts) ? String(ts) : String(+ts.toFixed(6)).replace(/\.0+$/, '');
    return `${step_str} | ${tsStr}`;
  }

  hasTag(tag) {
    return this.tag === tag;
  }
}


// ---- At-index: X @ [@i op arg, @a..b op arg ...] ----
// Each entry applies ordinary operators to a target: the pip at an index, or
// the pips of an inclusive range, as one mot. The result takes the place of
// the target. Indices are positions in the original mot.

// Start offset of the AtTarget that the entry being parsed may hold; any other
// AtTarget is refused at parse time.
let _atEntryTargetStart = -1;

// Start offset of the right side of the diad being parsed: a range there may
// take "|" (13.0). Anywhere else "|" on a range is an error.
let _diadRangeStart = -1;

// Targets of the entries being evaluated, innermost last.
const _atTargets = [];

// Errors found while parsing an entry, with the line and column, as Ohm gives them.
// "->" between mots was the steps operator before 6.0; steps itself was
// removed in 12.0, so the message gives the core form.
function stepsArrowError(node, was, example) {
  return atEntryError(node, `"${was}" between mots is no longer the steps operator. Fan over a range instead: ${example}. To fill the leaps of a mot, write postfix "...": [0, 3] ... is [0, 1, 2, 3]. A range is written [0...3].`);
}

// "|" may not touch a range (13.0), on either end, in either form.
const RANGE_PIPE_MESSAGE = 'A range cannot take "|". Write the durations one of these ways: "[0...3] * [0|2]" for every pip, "[0 | 2, 0..3, 3 | 2]" for the two ends only, "[0...3] @ [@3 3|2]" for only the last pip.';
function rangePipeError(node) {
  return atEntryError(node, `"${node.sourceString.trim()}": ${RANGE_PIPE_MESSAGE}`);
}

// The value of a range end that holds no name, no property and no curly, or
// null.
function constantEnd(v) {
  if (typeof v === 'number') return v;
  if ((v instanceof ArithAdd || v instanceof ArithSub || v instanceof ArithMul || v instanceof ArithDiv)
      && !arithUsesName(v) && !usesMemberAccess(v)) {
    return v.eval(new Map());
  }
  return null;
}

// What is wrong with the ends of a range in curlies (13.0), or null. text is
// the range as written, when known.
function curlyRangeProblem(a, b, isBetween, text = null) {
  const shown = text ? `{${text}}` : `{${a}${isBetween ? '..' : '...'}${b}}`;
  if (!Number.isInteger(a) || !Number.isInteger(b)) {
    return `A range in curlies picks a whole number, so its ends must be whole numbers: "${shown}" has the ends ${a} and ${b}.`;
  }
  if (isBetween && Math.abs(b - a) < 2) {
    return `"${shown}" has no whole number between its ends, so there is nothing to choose from. Write "{${a}...${b}}" to include the ends.`;
  }
  return null;
}

function dotTieRemovedError(node) {
  return atEntryError(node, '".t" (cog tie) was removed in Crux 15.0. "X t" still joins neighbouring pips with the same step.');
}

function mirrorRemovedError(node, was) {
  const now = was === 'm' ? 'X ^ [-1] * [2c]' : 'X ^ [-1] . [2c]';
  return atEntryError(node, `"${was}" (mirror) was removed in Crux 7.0. To mirror X about c, write ${now}. About 0 that is X ^ [-1]. tools/migrate-mirror.js rewrites old programs.`);
}

function elisionWidthError(node) {
  return atEntryError(node, `"${node.sourceString}": the width of an elision is a whole number above 0 with no space, sign or point inside the brackets, as in <3> or <3?>. <> and <?> share one pip.`);
}

function atEntryError(node, message) {
  let where = '';
  try {
    const lc = node.source.getLineAndColumn();
    where = `Line ${lc.lineNum}, col ${lc.colNum}: `;
  } catch (e) { /* no position */ }
  return new Error(where + message);
}

// Trace hook. Pips that come out of an entry are new pips to the trace
// (src/fold/trace.js), as the pips of the 3.x `@` were: drop any trace origin
// (pips made by Pip.mul keep the left pip's origin under trace), so that the
// `@` frame is the only frame an entry adds. No effect outside a trace.
function freshAtPip(p) {
  if (!p || !p.origin) return p;
  const q = clonePip(p);
  delete q.origin;
  return q;
}

// The leftmost operand of an entry: evaluates to the target mot.
class AtTarget {
  constructor(first, last, text, between = false) {
    this.first = first;
    this.last = last;
    this.text = text;
    this.between = between; // @a..b: the pips strictly between (13.0)
  }

  eval(env) {
    const t = _atTargets[_atTargets.length - 1];
    if (!t) throw new Error(`"${this.text}" can only start an at-index entry, as in X @ [${this.text} * 2].`);
    return t;
  }
}

// The right side of `X @ [...]`. Entries: { first, last, expr, text }.
class AtIndexMot {
  constructor(entries) {
    this.entries = entries;
  }

  eval(env) {
    // AtIndexMot doesn't evaluate directly - it's consumed by AtIndexOp
    // But if evaluated standalone, return a placeholder Mot
    return new Mot([]);
  }
}

// AtIndexOp: the `@` binary operator.
// - A negative end counts from the back of the original mot. A range is cut
//   at the ends of the mot; an entry wholly outside it is skipped.
// - first after last (after negative ends are resolved) is an error, and so
//   are two entries that share a pip.
// - @a..b (13.0) drops the two ends after negative ends are resolved and the
//   order is checked. A .. entry that selects no pip is skipped with a warning.
// - Entries are evaluated from the highest index down, so that a change of
//   length does not move the others, and random draws come in the 3.x order.
// - An entry whose result is empty removes its target.
// @a..b with no pip strictly between a and b, in a mot of n pips (13.0).
function noteEmptyBetween(e, n) {
  const target = e.target.replace(/\s+/g, '');
  const inclusive = target.replace('..', '...');
  noteRunWarning({
    kind: 'empty-between-selection',
    name: target,
    position: e.pos,
    message: `at-index entry "${e.text}" selects no pip, so it is skipped: "${target}" is only the pips strictly between the two indices (mot of ${n} pips). For the pips from the first index to the last, write "${inclusive}".`,
  });
}

class AtIndexOp {
  constructor(x, y) {
    this.x = x; // LHS mot
    this.y = y; // RHS AtIndexMot
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    if (!(this.y instanceof AtIndexMot)) {
      throw new Error('@ operator requires [@index operator value, ...] on the right side, as in X @ [@1 * 2]');
    }
    const n = left.values.length;
    const spans = [];
    for (const e of this.y.entries) {
      let a = e.first < 0 ? n + e.first : e.first;
      let b = e.last < 0 ? n + e.last : e.last;
      if (a > b) throw new Error(`at-index entry "${e.text}": the first index comes after the last (mot of ${n} pips).`);
      if (e.between) { a += 1; b -= 1; }
      a = Math.max(a, 0);
      b = Math.min(b, n - 1);
      if (a > b) {
        if (e.between) noteEmptyBetween(e, n);
        continue;
      }
      spans.push({ a, b, e });
    }
    spans.sort((p, q) => p.a - q.a);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i].a <= spans[i - 1].b) {
        throw new Error(`at-index entries "${spans[i - 1].e.text}" and "${spans[i].e.text}" both change pip ${spans[i].a}.`);
      }
    }
    const values = [...left.values];
    for (let i = spans.length - 1; i >= 0; i--) {
      const { a, b, e } = spans[i];
      const target = new Mot(left.values.slice(a, b + 1), left.rng_seed);
      target._rng = left._rng;
      _atTargets.push(target);
      let out;
      try {
        out = requireMot(e.expr.eval(env));
      } finally {
        _atTargets.pop();
      }
      values.splice(a, b - a + 1, ...replaceHalf(left.values, a, b, out.values, e).map(freshAtPip));
    }
    return new Mot(values);
  }
}

// Rhythm mots (docs/plans/rhythmic-mots.md). The value of a rhythm is a Mot
// whose pips are acts: step 0, the duration as timeScale, and the tag 'x'
// (move to the next pitch and attack), 'o' (attack the last pitch again) or
// 'r' (rest). So the operators that only move pips or scale time work on a
// rhythm as they are. A rest written in a rhythm has the hidden mark _act
// 'r', so that <r> is known as a rhythm; the rest r of a pitch mot has none.
const isActPip = v => v instanceof Pip && (v.tag === 'x' || v.tag === 'o' || v.tag === 'r');
const isAttackAct = v => v instanceof Pip && (v.tag === 'x' || v.tag === 'o');
const isNote = v => !(v instanceof Pip) || !v.tag;
// 'rhythm' when a list of pips holds an x or an o, or holds no note and a
// rest written in a rhythm. 'pitch' when it holds a note. '' when it is empty
// or holds only the plain rest r.
function motKind(values) {
  let pitch = false, rhythmRest = false;
  for (const v of values) {
    if (isAttackAct(v)) return 'rhythm';
    if (isNote(v)) pitch = true;
    else if (v._act === 'r') rhythmRest = true;
  }
  return pitch ? 'pitch' : rhythmRest ? 'rhythm' : '';
}
// A rest of a rhythm.
function rhythmRest(time, pos = null) {
  return setMark(new Pip(0, time, 'r', pos), '_act', 'r');
}

// A rhythm that plays with no pitches is silent and takes its time: each act
// becomes a rest of its duration.
function silenceActs(mot) {
  if (!mot || !Array.isArray(mot.values) || motKind(mot.values) !== 'rhythm') return mot;
  return new Mot(mot.values.map(v => {
    if (!isActPip(v)) return v;
    const rest = new Pip(0, v.timeScale, 'r', v.sourcePos);
    if (v.origin) rest.origin = v.origin; // under crux_trace
    return rest;
  }), mot.rng_seed);
}

// True when a list of pips already has a rhythm: it is a bon. A rest, a note
// that came from an act, a note longer than one unit, and a shorter note that
// is not part of an ornament each say so. [4 | 3, 2] is a bon, [[1, 0]/, 0]
// is a pitch mot.
function hasRhythm(values) {
  for (const v of values) {
    if (!(v instanceof Pip)) continue;
    if (v.tag === 'r' || v._act !== undefined || v._notes !== undefined) return true;
    const t = pipTime(v);
    if (t > 1 + TIME_EPSILON) return true;
    if (t < 1 - TIME_EPSILON && v._orn === undefined) return true;
  }
  return false;
}

const BON_HAS_RHYTHM = 'The mot on the pitch side already has a rhythm. Use T.pips . <x, o> to replace it. Use T.pips . (T.acts . <x | 2>) to scale its durations.';

// The note that an x makes from one pitch slot. A slot of one note gives that
// note. An ornament gives one pip on the note it lands on (its last note),
// with the notes of the ornament in _notes: d is the step and w the share of
// the time, both relative to the pip.
// _from says where the note came from, for crux_trace: the pitch pip, the
// act pip, and take, one object for each time a slot is taken, shared with
// the o acts that repeat it. It is not copied to later pips.
function attackFromSlot(notes, time, act = null) {
  const land = notes[notes.length - 1];
  const out = new Pip(land.step, time, null, land.sourcePos);
  if (land.key) out.key = land.key;
  if (land.diad) out.diad = [...land.diad];
  setMark(out, '_act', 'x');
  setMark(out, '_from', { pitch: land, act, take: {} });
  if (notes.length > 1) {
    const total = notes.reduce((sum, n) => sum + pipTime(n), 0);
    setMark(out, '_notes', notes.map(n => ({
      d: n.step - land.step,
      w: pipTime(n) / total,
      diad: n.diad ? n.diad.map(x => x - land.step) : null,
      pos: n.sourcePos ?? null,
      src: n,
    })));
  }
  return out;
}

// The note that an o makes: the last pitch heard again. After an ornament
// that is the note it landed on.
function reattack(last, time, act = null) {
  const out = new Pip(last.step, time, null, last.sourcePos);
  if (last.key) out.key = last.key;
  if (last.diad) out.diad = [...last.diad];
  if (last._from) setMark(out, '_from', { ...last._from, act });
  return setMark(out, '_act', 'o');
}

// A rest that an r of a rhythm made in a join.
function restFromAct(act) {
  return setMark(rhythmRest(act.timeScale, act.sourcePos), '_from', { act });
}

// Join a pitch mot and a rhythm into a bon (docs/plans/rhythmic-mots.md).
// rhythmLeads false is P . R: the rhythm repeats until the pitches are used.
// It stops at an x that would read past the last pitch, and at the end of the
// pass that used the last pitch. rhythmLeads true is R . P: the rhythm plays
// once and the pitches repeat when an x needs more.
// x takes the next pitch slot, o attacks the last pitch again and r rests. An
// o with no pitch before it acts as an x.
function joinRhythm(pitches, acts, rhythmLeads) {
  if (hasRhythm(pitches)) throw new Error(BON_HAS_RHYTHM);
  const slots = motSlots(pitches).map(([a, b]) => pitches.slice(a, b));
  const n = slots.length;
  const out = [];
  if (n === 0) {
    // No pitches: the rests before the first attack play, once.
    for (const a of acts) {
      if (a.tag !== 'r') {
        if (rhythmLeads) throw new Error('The rhythm has an attack and there is no pitch for it.');
        break;
      }
      out.push(restFromAct(a));
    }
    return new Mot(out);
  }
  if (acts.length === 0 || !acts.some(isAttackAct)) {
    throw new Error(acts.length === 0
      ? 'An empty rhythm cannot play the pitches.'
      : 'A rhythm of rests alone never plays the pitches.');
  }
  let next = 0;    // the slot the next x takes
  let last = null; // the last note heard
  for (let pass = 0; ; pass++) {
    const before = next;
    for (const a of acts) {
      if (a.tag === 'r') {
        out.push(restFromAct(a));
      } else if (a.tag === 'o' && last) {
        last = reattack(last, a.timeScale, a);
        out.push(last);
      } else {
        if (!rhythmLeads && next >= n) return new Mot(out);
        last = attackFromSlot(slots[next % n], a.timeScale, a);
        out.push(last);
        next++;
      }
    }
    if (rhythmLeads || next >= n) return new Mot(out);
    if (next === before) {
      throw new Error('A rhythm with no x never leaves the first pitch, so it cannot finish. Write an x, or put the rhythm on the left: <o> . [0, 1, 2].');
    }
  }
}

// X . Y when one side is a rhythm, or null when neither is.
function joinDot(xv, yv) {
  const kx = motKind(xv.values), ky = motKind(yv.values);
  if (kx !== 'rhythm' && ky !== 'rhythm') return null;
  if (kx === 'rhythm' && ky === 'rhythm') return scaleRhythm(xv.values, yv.values);
  return kx === 'rhythm' ? joinRhythm(yv.values, xv.values, true) : joinRhythm(xv.values, yv.values, false);
}

// R . S: Cog for two rhythms. The result has one act for each act of R. S
// repeats over the acts of R. The durations multiply. The letters combine in
// the order x, o, r, and the later one wins: x changes nothing, o turns an
// attack into a reattack, r silences any act.
const ACT_ORDER = { x: 0, o: 1, r: 2 };
function scaleRhythm(acts, by) {
  const out = [];
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i], s = by[i % by.length];
    const tag = ACT_ORDER[s.tag] > ACT_ORDER[a.tag] ? s.tag : a.tag;
    const time = pipTime(a) * pipTime(s);
    out.push(tag === 'r' ? rhythmRest(time, a.sourcePos) : new Pip(0, time, tag, a.sourcePos));
  }
  return new Mot(out);
}

// True when two notes sound the same pitch: the step, the diad and the key.
function sameSound(a, b) {
  if (a.step !== b.step || !sameKey(a, b)) return false;
  const x = a.diad || [], y = b.diad || [];
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// The act of each pip of a bon: 'r' for a rest, 'o' for a note that came from
// an o and still repeats the note before it, 'x' for any other note. So an o
// that an edit left without its pitch reads as an x, and no operator has to
// promote it.
function bonActs(values) {
  const out = [];
  let last = null;
  for (const v of values) {
    if (!(v instanceof Pip)) { out.push('x'); continue; }
    if (v.tag === 'r') { out.push('r'); continue; }
    out.push(v._act === 'o' && v._notes === undefined && last && sameSound(v, last) ? 'o' : 'x');
    last = v;
  }
  return out;
}

// T.pips: the pitch slots that the x acts of a bon took, as a pitch mot. An
// ornament comes back as an ornament, with its proportions.
function halfPips(values, name) {
  if (values.some(isAttackAct)) throw new Error(`${name}.pips: a rhythm has no pitches.`);
  if (!hasRhythm(values)) return new Mot(values);
  const acts = bonActs(values);
  const out = [];
  values.forEach((v, i) => {
    if (acts[i] !== 'x') return;
    if (v._notes === undefined) {
      const q = new Pip(v.step, 1, null, v.sourcePos);
      if (v.key) q.key = v.key;
      if (v.diad) q.diad = [...v.diad];
      if (v.origin) q.origin = v.origin;
      out.push(q);
      return;
    }
    const orn = _ornNext++;
    for (const n of v._notes) {
      const q = new Pip(v.step + n.d, n.w, null, n.pos ?? v.sourcePos);
      if (v.key) q.key = v.key;
      if (n.diad) q.diad = n.diad.map(x => v.step + x);
      if (v.origin) q.origin = n.src && n.src.origin ? originForNote(v.origin, n.src.origin) : v.origin;
      out.push(setOrn(q, orn));
    }
  });
  return new Mot(out);
}

// T.acts: the acts of a bon, as a rhythm. A pitch mot gives one x for each
// pitch slot, and a rhythm gives itself.
function halfActs(values) {
  if (motKind(values) === 'rhythm') return new Mot(values);
  if (!hasRhythm(values)) return new Mot(motSlots(values).map(([a]) => new Pip(0, 1, 'x', values[a].sourcePos)));
  const acts = bonActs(values);
  return new Mot(values.map((v, i) => {
    const q = acts[i] === 'r' ? rhythmRest(pipTime(v), v.sourcePos) : new Pip(0, pipTime(v), acts[i], v.sourcePos);
    if (v.origin) q.origin = v.origin;
    return q;
  }));
}

class HalfRead {
  constructor(obj, prop, name) {
    this.obj = obj;   // Ref or GlobalPlaceholder
    this.prop = prop; // 'pips' or 'acts'
    this.name = name;
  }

  eval(env) {
    const mot = requireMot(this.obj.eval(env));
    return this.prop === 'pips' ? halfPips(mot.values, this.name) : halfActs(mot.values);
  }
}

// X unpack: every sounding attack becomes an x of its own. An ornament
// becomes its notes, each with its real duration. Rests stay. A pitch mot
// unpacks as it plays with no rhythm: one unit for each pitch slot.
class Unpack {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    if (motKind(mot.values) === 'rhythm') throw new Error('unpack: a rhythm alone has no pitches to unpack. Join it with pitches first.');
    const out = [];
    for (const v of spreadOrnaments(mot).values) {
      if (!(v instanceof Pip) || v.tag === 'r') { out.push(v); continue; }
      const q = clonePip(v);
      out.push(setMark(q, '_act', 'x'));
    }
    return new Mot(out);
  }
}

// The primitive postfix words. Each is bound as a user operator with the
// hole _, so that X unpack parses and runs as a call, and a score that
// defines the name takes its place.
const PRIMITIVE_OPERATORS = {};
function primitiveOperator(name, node) {
  const binding = new MacroBinding(node, true, null, name);
  binding.holes = new Set(['_']);
  PRIMITIVE_OPERATORS[name] = binding;
}
primitiveOperator('unpack', new Unpack(new GlobalPlaceholder()));

// What an at-index entry puts in the place of the pips a to b of a bon
// (docs/plans/rhythmic-mots.md, "@ replaces the half you name"). A rhythm
// replaces the act and keeps the pitch. Pitches replace the pitch and keep
// the act and its duration. Anything else replaces both, as before.
function replaceHalf(values, a, b, out, entry) {
  if (!entry.replace || out.length === 0 || motKind(values) === 'rhythm') return out;
  if (motKind(out) === 'rhythm') {
    if (!values.some(isNote)) return out;
    if (a !== b) throw new Error(`at-index entry "${entry.text}": a rhythm replaces one act of a bon at a time. Write one entry for each act.`);
    const target = values[a];
    let last = null;
    for (let i = a - 1; i >= 0 && !last; i--) if (values[i] instanceof Pip && !values[i].tag) last = values[i];
    const made = [];
    let usedX = false;
    const attack = time => {
      if (usedX) throw new Error(`at-index entry "${entry.text}": a replacement of several acts can hold one x at most, because a second x needs a pitch. Replace both halves in parentheses, as in ([7, 5] . <x, x>).`);
      usedX = true;
      const q = clonePip(target);
      q.timeScale = time;
      return setMark(q, '_act', 'x');
    };
    for (const act of out) {
      const time = pipTime(act);
      if (act.tag === 'r') made.push(rhythmRest(time, target.sourcePos));
      else if (target.tag === 'r') made.push(act.tag === 'o' && last ? (last = reattack(last, time)) : rhythmRest(time, target.sourcePos));
      else if (act.tag === 'o' && last) made.push(last = reattack(last, time));
      else made.push(last = attack(time));
    }
    return made;
  }
  // Pitches on a bon: one pitch slot for each target keeps the acts.
  if (!hasRhythm(values) || hasRhythm(out)) return out;
  const slots = motSlots(out);
  if (slots.length !== b - a + 1) return out;
  return slots.map(([s, e], i) => {
    const target = values[a + i];
    const q = attackFromSlot(out.slice(s, e), pipTime(target));
    if (target instanceof Pip && target._act !== undefined && !target.tag) setMark(q, '_act', target._act);
    return q;
  });
}

// crux_trace: a copy of the frames of an act down to the frame of the join
// (bon: true), with the origin of one note of the ornament below it.
function originForNote(origin, noteOrigin) {
  const copy = { ...origin };
  if (origin.bon || !origin.next) {
    if (origin.bon) copy.next = noteOrigin;
    return copy;
  }
  copy.next = originForNote(origin.next, noteOrigin);
  return copy;
}

// A voice as a host gets it: an ornament that one x took becomes its notes
// again, each with its share of the time.
function spreadOrnaments(mot) {
  if (!mot || !Array.isArray(mot.values) || !mot.values.some(v => v instanceof Pip && v._notes !== undefined)) return mot;
  const out = [];
  for (const v of mot.values) {
    if (!(v instanceof Pip) || v._notes === undefined) { out.push(v); continue; }
    for (const n of v._notes) {
      const q = new Pip(v.step + n.d, v.timeScale * n.w, v.tag, n.pos ?? v.sourcePos);
      if (v.key) q.key = v.key;
      if (n.diad) q.diad = n.diad.map(x => v.step + x);
      // Under crux_trace: the path of the act, ending at this note's own pitch.
      if (v.origin) q.origin = n.src && n.src.origin ? originForNote(v.origin, n.src.origin) : v.origin;
      out.push(q);
    }
  }
  return new Mot(out, mot.rng_seed);
}

// "^" with a rhythm on either side.
function rhythmGuard(op, xv, yv) {
  if (motKind(xv.values) !== 'rhythm' && motKind(yv.values) !== 'rhythm') return;
  throw new Error(`A rhythm has no pitches, so "${op}" cannot change it.`);
}

// X * Y when one side is a rhythm, or null when neither is, and null for a
// rhythm times a time-only mot (R * |2, R : 2): there the pip arithmetic of
// Mul scales each act.
function rhythmTimes(xv, yv) {
  const kx = motKind(xv.values), ky = motKind(yv.values);
  if (kx !== 'rhythm' && ky !== 'rhythm') return null;
  if (kx === 'rhythm' && ky === 'rhythm') throw new Error('"*" with two rhythms has no meaning. To scale a rhythm by a rhythm, write R . S.');
  if (ky === 'rhythm') {
    throw new Error('"*" with a rhythm on the right has no meaning yet. To start the rhythm at each pitch in turn, put the rhythm on the left: R * P. To join them, write P . R.');
  }
  if (yv.values.length > 0 && yv.values.every(v => v instanceof Pip && v._pipeOnly && !v.tag)) return null;
  return fanRhythm(xv.values, yv.values);
}

// R * P: the fan. The rhythm starts at each pitch in turn. A copy reads
// ahead for its later x acts, and stops before it reads past the last pitch.
// A pitch with a time scales its copy: R * 4|2 starts at 4 and doubles the
// durations.
function fanRhythm(acts, pitches) {
  if (pitches.some(v => v instanceof Pip && v.tag === 'r')) {
    throw new Error('The pitches of a fan (R * P) cannot hold a rest.');
  }
  const slots = motSlots(pitches).map(([a, b]) => pitches.slice(a, b));
  const n = slots.length;
  const out = [];
  for (let start = 0; start < n; start++) {
    const first = slots[start];
    const scale = first.length === 1 ? pipTime(first[0]) : 1;
    let next = start, last = null;
    for (const a of acts) {
      const time = pipTime(a) * scale;
      if (a.tag === 'r') {
        out.push(setMark(rhythmRest(time, a.sourcePos), '_from', { act: a }));
      } else if (a.tag === 'o' && last) {
        out.push(last = reattack(last, time, a));
      } else {
        if (next >= n) break;
        out.push(last = attackFromSlot(slots[next], time, a));
        next++;
      }
    }
  }
  return new Mot(out);
}

// X rev: the sound of X backward.
// - A pitch mot: its pips in reverse order. An ornament turns around too.
// - A rhythm: the acts in reverse order, with their durations. A group is an
//   x and the o acts that repeat it, across rests. In the new order the first
//   attack of each group is the x and the others are o.
// - A bon: both. An ornament that one x took turns around inside its act and
//   always keeps an x.
class Rev {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    const values = mot.values;
    const rhythm = motKind(values) === 'rhythm';
    if (!rhythm && !hasRhythm(values)) return new Mot([...values].reverse());
    // The group of each act: a new one at each x, and at an o with no attack before it.
    const acts = rhythm ? values.map(v => v.tag) : bonActs(values);
    const group = [];
    let g = -1;
    acts.forEach((a, i) => {
      if (a === 'r') group[i] = null;
      else if (a === 'x' || g < 0) group[i] = ++g;
      else group[i] = g;
    });
    const seen = new Set();
    const out = [];
    for (let i = values.length - 1; i >= 0; i--) {
      const v = values[i];
      if (acts[i] === 'r') { out.push(rhythm ? rhythmRest(pipTime(v), v.sourcePos) : v); continue; }
      const first = !seen.has(group[i]);
      seen.add(group[i]);
      if (rhythm) { out.push(new Pip(0, pipTime(v), first ? 'x' : 'o', v.sourcePos)); continue; }
      const q = clonePip(v);
      if (v instanceof Pip && v._notes !== undefined) {
        const notes = v._notes;
        const land = v.step + notes[0].d; // the ornament now lands on its first note
        q.step = land;
        const landDiad = notes[0].diad ? notes[0].diad.map(x => v.step + x) : null;
        q.diad = landDiad;
        setMark(q, '_notes', [...notes].reverse().map(n => ({
          ...n, d: v.step + n.d - land, diad: n.diad ? n.diad.map(x => v.step + x - land) : null,
        })));
        setMark(q, '_act', 'x');
      } else if (q instanceof Pip) {
        setMark(q, '_act', first ? 'x' : 'o');
      }
      out.push(q);
    }
    return new Mot(out);
  }
}
primitiveOperator('rev', new Rev(new GlobalPlaceholder()));

class RhythmLit {
  // items: { act, scale, pos, where } or { group, name, slash, scale, pos, where }.
  // scale is null, a number or a NumRef.
  constructor(items, text = '') {
    this.items = items;
    this.text = text;
  }

  eval(env) {
    const out = [];
    for (const it of this.items) {
      let scale = 1;
      if (it.scale !== null && it.scale !== undefined) {
        scale = typeof it.scale === 'number' ? it.scale : it.scale.eval(env);
        if (typeof scale !== 'number' || !(scale > 0)) {
          throw new Error(`${it.where || ''}A duration in a rhythm must be a number above zero.`);
        }
      }
      if (it.act) {
        out.push(it.act === 'r' ? rhythmRest(scale, it.pos) : new Pip(0, scale, it.act, it.pos));
        continue;
      }
      if (it.name && (!env || !env.has(it.name))) {
        throw new Error(`${it.where || ''}"${it.name}" in a rhythm is not a name that the score defines.`);
      }
      const value = it.group.eval(env);
      const acts = value instanceof Mot ? value.values : null;
      if (!acts || !acts.every(isActPip)) {
        throw new Error(`${it.where || ''}"${it.name ?? 'a group'}" in a rhythm must be a rhythm.`);
      }
      let factor = scale;
      if (it.slash) {
        const total = motTime({ values: acts });
        if (!(total > 0)) continue;
        factor = scale / total;
      }
      for (const a of acts) {
        out.push(a.tag === 'r' ? rhythmRest(a.timeScale * factor, a.sourcePos) : new Pip(0, a.timeScale * factor, a.tag, a.sourcePos));
      }
    }
    return new Mot(out);
  }

  toString() {
    return this.text;
  }
}

class Mot {
  constructor(values, rng_seed = null) {
    this.values = values;
    // Deterministic RNG seed (number|string|null). If null, use Math.random.
    this.rng_seed = rng_seed;
    this._rng = null; // lazily initialized RNG function when seed provided
  }

  eval(env) {
    const resolved = [];
    // Determine RNG: the mot's own seed, else the generator all mots share
    // under the run seed (runRng), else Math.random.
    if (this.rng_seed != null) {
      if (this._rng == null) this._rng = createSeededRng(this.rng_seed);
    } else {
      this._rng = runRng();
    }
    const rng = this._rng || Math.random;

    for (const value of this.values) {
      if (value instanceof Pip) {
        // Resolve random timeScale if present
        let ts = value.timeScale;
        // A timeScale that holds a property read (12.0) is resolved
        // by resolveTimeSpec. Any other goes down the path of 11.1, so that
        // its draws come in the same order.
        if (holdsRead(ts)) {
          ts = resolveTimeSpec(ts, rng, env);
        } else {
          const isRandNum = ts instanceof RandomRange || ts instanceof RandomChoice || ts instanceof MemberAccess ||
                            ts instanceof ArithAdd || ts instanceof ArithSub || ts instanceof ArithMul || ts instanceof ArithDiv;
          if (isRandNum) {
            ts = resolveRandNumToNumber(ts, rng, env);
          } else if (ts && typeof ts === 'object' && ts._frac) {
            // Handle fractional timeScales with random components
            const numIsRandNum = ts.num instanceof RandomRange || ts.num instanceof RandomChoice || ts.num instanceof MemberAccess ||
                                 ts.num instanceof ArithAdd || ts.num instanceof ArithSub || ts.num instanceof ArithMul || ts.num instanceof ArithDiv;
            const denIsRandNum = ts.den instanceof RandomRange || ts.den instanceof RandomChoice || ts.den instanceof MemberAccess ||
                                 ts.den instanceof ArithAdd || ts.den instanceof ArithSub || ts.den instanceof ArithMul || ts.den instanceof ArithDiv;
            const num = numIsRandNum ? resolveRandNumToNumber(ts.num, rng, env) : ts.num;
            const den = denIsRandNum ? resolveRandNumToNumber(ts.den, rng, env) : ts.den;
            ts = num / den;
          }
        }
        // A.indexes as a step splices the indices of A (13.0).
        if (value.step instanceof MemberAccess && value.step.propName === 'indexes') {
          const count = value.step.indexCount(env);
          for (let i = 0; i < count; i++) resolved.push(new Pip(i, ts, null, value.sourcePos));
          continue;
        }
        // Resolve a computed step, e.g. [(P - 1)] or [p.length]
        let step = value.step;
        if (step instanceof NumRef || step instanceof MemberAccess ||
            step instanceof ArithAdd || step instanceof ArithSub ||
            step instanceof ArithMul || step instanceof ArithDiv) {
          step = resolveRandNumToNumber(step, rng, env);
        }
        if (step !== value.step) {
          const np = carryKey(new Pip(step, ts, value.tag, value.sourcePos), value);
          np.diad = value.diad;
          resolved.push(np);
        } else if (ts !== value.timeScale) {
          const np = carryKey(new Pip(value.step, ts, value.tag), value);
          if (value._pipeOnly) np._pipeOnly = true;
          resolved.push(np);
        } else {
          resolved.push(value);
        }
      } else if (value instanceof Range) {
        const pips = value.expandToPips(rng, env);
        for (const p of pips) { resolved.push(p); }
      } else if (value instanceof RepeatPip) {
        // Pip-level repetition: expand the value N times
        const countRaw = value.count;
        const count = Math.max(0, Math.trunc(resolveRandNumToNumber(countRaw, rng, env)));
        for (let i = 0; i < count; i++) {
          // Evaluate the inner value and clone results
          const innerMot = new Mot([value.value]).eval(env);
          for (const p of innerMot.values) {
            resolved.push(p);
          }
        }
      } else if (value instanceof RandomPip) {
        // Resolve the step from the contained randnum using its seed if present
        const step = resolveRandNumToNumber(value.randnum, rng, env);
        let ts = 1;
        const spec = value.timeScale;
        if (typeof spec === 'number') {
          ts = spec;
        } else if (holdsRead(spec)) {
          // A timeScale that holds a property read (12.0)
          ts = resolveTimeSpec(spec, rng, env);
        } else if (spec instanceof RandomRange || spec instanceof RandomChoice || spec instanceof MemberAccess ||
                   spec instanceof ArithAdd || spec instanceof ArithSub || spec instanceof ArithMul || spec instanceof ArithDiv) {
          // Direct RandomRange/RandomChoice/MemberAccess/ArithExpr as timescale
          ts = resolveRandNumToNumber(spec, rng, env);
        } else if (spec && typeof spec === 'object') {
          const rhsRaw = spec.rhs;
          const rhsVal = typeof rhsRaw === 'number' ? rhsRaw : resolveRandNumToNumber(rhsRaw, rng, env);
          if (spec.kind === 'mul') ts = rhsVal;
          else if (spec.kind === 'div') ts = 1 / rhsVal;
          else ts = 1;
        }
        // Get position from the randnum
        const pos = value.randnum.startPos || (value.randnum.positions && value.randnum.positions[0]) || null;
        const np = new Pip(step, ts, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomPipChoiceFromPips) {
        // Choose an option using seed if present
        const idx = chooseIndex(value, curlyRng(value, false), rng, value.options.length);
        const chosen = value.options[idx];
        // Evaluate the chosen node in the same pipeline as other values
        // First, lift chosen into a Mot for reuse of existing logic
        const chosenMot = new Mot([chosen]);
        const evaluated = chosenMot.eval(env); // resolves ranges/randoms/etc
        for (const p of evaluated.values) {
          // Apply extraTs if present
          let ts = p.timeScale;
          const extra = value.extraTs;
          if (extra != null) {
            if (typeof extra === 'number') {
              ts = ts * extra;
            } else if (holdsRead(extra)) {
              // | T after a curly of pips, where T holds a property read (12.0)
              ts = ts * resolveTimeSpec(extra, rng, env);
            } else if (extra && typeof extra === 'object') {
              const rhsRaw = extra.rhs;
              const rhsVal = typeof rhsRaw === 'number' ? rhsRaw : resolveRandNumToNumber(rhsRaw, rng, env);
              if (extra.kind === 'mul') ts = ts * rhsVal;
              else if (extra.kind === 'div') ts = ts * (1 / rhsVal);
            }
          }
          const np = carryKey(new Pip(p.step, ts, p.tag), p);
          resolved.push(np);
        }
      } else if (value instanceof Ref) {
        // Inline referenced motif values inside a Mot list
        const mv = requireMot(value.eval(env));
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof RangePipe) {
        // Expand range and apply scaling per element
        const expanded = value.range.expandToPips(rng, env);
        if (value.op.kind === 'mul') {
          // A factor that holds a property read is resolved (12.0).
          // Any other is used as 11.1 used it.
          const factor = holdsRead(value.op.factor) ? resolveTimeSpec(value.op.factor, rng, env) : value.op.factor;
          for (const p of expanded) { const np = new Pip(p.step, p.timeScale * factor); resolved.push(np); }
        } else {
          // div by number or RandNum
          const denom = typeof value.op.rhs === 'number' ? value.op.rhs : resolveRandNumToNumber(value.op.rhs, rng, env);
          for (const p of expanded) { const np = new Pip(p.step, p.timeScale * (1 / denom)); resolved.push(np); }
        }
      } else if (value instanceof RandomRange) {
        const num = resolveRandNumToNumber(value, rng, env);
        const pos = value.startPos;
        const np = new Pip(num, 1, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomChoice) {
        const num = resolveRandNumToNumber(value, rng, env);
        // Use position of first option as representative position
        const pos = (value.positions && value.positions.length > 0) ? value.positions[0] : null;
        const np = new Pip(num, 1, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomRefChoice) {
        // Choose a referenced mot and inline its values
        if (!Array.isArray(value.refs) || value.refs.length === 0) {
          throw new Error('empty random mot choice');
        }
        const idx = chooseIndex(value, curlyRng(value, false), rng, value.refs.length);
        const ref = value.refs[idx];
        const chosen = requireMot(ref.eval(env));
        for (const p of chosen.values) { resolved.push(p); }
      } else if (value instanceof Mot) {
        // Inline nested Mot inside a Mot (e.g., [ [0,1], 2 ])
        const mv = value.eval(env);
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof NestedMotExpr) {
        // Evaluate nested expression and inline its subdivided values
        const mv = requireMot(value.eval(env));
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof NestedMot) {
        // Inline nested mot content
        const nm = value.eval(env);
        for (const p of nm.values) { resolved.push(p); }
      } else if (value instanceof DiadOp) {
        // Resolve diad: combine left and right into a single Pip with diad array
        const leftMot = new Mot([value.left]).eval(env);
        const rightMot = new Mot([value.right]).eval(env);
        if (leftMot.values.length > 0) {
          const basePip = leftMot.values[0];
          // Collect all right-side steps as additional diad voices
          const extraSteps = [];
          for (const rp of rightMot.values) {
            extraSteps.push(rp.step);
            if (rp.diad) extraSteps.push(...rp.diad);
          }
          // Merge with any existing diad on the base pip
          const allDiad = basePip.diad ? [...basePip.diad, ...extraSteps] : extraSteps;
          const diadPip = basePip.withDiad(allDiad);
          // A diad has one duration. It is written on the first step or
          // after the last: [12 | 4 & 15 & 19] and [12 & 15 & 19 | 4] are the
          // same pip (and the second is how a diad prints). The first step's
          // duration wins when both are written.
          const lastPip = rightMot.values[rightMot.values.length - 1];
          if (basePip.timeScale === 1 && lastPip && lastPip.timeScale !== 1) diadPip.timeScale = lastPip.timeScale;
          resolved.push(diadPip);
        }
      } else {
        throw new Error('Unsupported mot value: ' + String(value));
      }
    }
    // Preserve RNG state if this motif will be evaluated again (e.g., inside repeats)
    const out = new Mot(resolved);
    out.rng_seed = this.rng_seed;
    out._rng = this._rng;
    return out;
  }

  toString() {
    const body = this.values.map(value => value.toString()).join(', ');
    // A rhythm prints as it is written.
    return motKind(this.values) === 'rhythm' ? '<' + body + '>' : '[' + body + ']';
  }
}

class NestedMot {
  constructor(values) {
    this.values = values;
  }

  eval(env) {
    // Nested mots now default to NO scaling (keep original timescales).
    // Use the / postfix operator to get subdivision behavior.
    //
    // Simply flatten all pieces without any timescale adjustment.
    const pieces = [];
    for (const v of this.values) {
      let pieceValues;
      if (v instanceof NestedMot) {
        pieceValues = v.eval(env).values;
      } else if (v instanceof Mot) {
        pieceValues = v.eval(env).values;
      } else {
        pieceValues = new Mot([v]).eval(env).values;
      }
      // Clone pips to avoid mutating nested results downstream
      pieces.push(pieceValues.map(p => {
        const q = carryKey(new Pip(p.step, p.timeScale, p.tag), p);
        if (p._pipeOnly) q._pipeOnly = true;
        return q;
      }));
    }

    if (pieces.length === 0) return new Mot([]);

    // Just flatten - no timescale adjustment
    const out = [];
    for (const chunk of pieces) {
      for (const p of chunk) out.push(p);
    }
    return new Mot(out);
  }

  toString() {
    return '[[' + this.values.map(value => value.toString()).join(', ') + ']]';
  }
}

class NestedMotExpr {
  constructor(expr) {
    this.expr = expr;
  }

  eval(env) {
    // Evaluate the inner expression to get a mot.
    // NEW BEHAVIOR: Just return the mot as-is, preserving timescales.
    // Use the / postfix operator if subdivision is needed.
    const innerMot = requireMot(this.expr.eval(env));

    // Just return the mot as-is - no automatic subdivision
    if (innerMot.values.length === 0) return new Mot([]);

    const preservedValues = innerMot.values.map(pip =>
      carryKey(new Pip(pip.step, pip.timeScale, pip.tag), pip)
    );

    return new Mot(preservedValues);
  }

  toString() {
    return '[[' + this.expr.toString() + ']]';
  }
}

// Inside a mot, P * 2 or (b1 * -2) is arithmetic, and every name in it must
// hold a single number. Before 6.0 a name that held a longer mot switched the
// expression to the mot operator (fan add), so the meaning of * depended on
// the length of a value. Now that is an error. The fan add is still written
// with a mot on the right, [T * [2]], or outside the mot, T * 2.
class ArithOrMotExpr extends NestedMotExpr {
  constructor(arith, expr, sourcePos = null, where = '') {
    super(expr);
    this.arith = arith;
    this.sourcePos = sourcePos;
    this.where = where;
  }

  eval(env) {
    let n;
    try {
      n = this.arith.eval(env);
    } catch (e) {
      if (e && e.notSingleNumber) {
        const m = /^(Line \d+, col \d+: )?(.*)$/s.exec(this.where);
        throw new Error(`${m[1] || ''}inside a mot, "${m[2]}" is arithmetic, and ${e.message}. For the fan add, put a mot on the right ([${m[2].replace(/(\S+)$/, '[$1]')}]) or write it outside the mot.`);
      }
      throw e;
    }
    return new Mot([new Pip(n, 1, null, this.sourcePos)]);
  }
}


// Drop operator: drops N elements from the end (positive N) or start (negative N)
class DropTransform {
  constructor(expr, count, position, quiet = false) {
    this.expr = expr;
    this.count = count;
    this.position = position; // of the backslash, for the drop-all warning
    this.quiet = quiet;       // true when the parse gave pipe-then-drop
  }

  eval(env) {
    const motif = requireMot(this.expr.eval(env));
    const values = motif.values.slice();
    const n = values.length;
    if (n === 0) return new Mot([]);

    // Resolve count (may be a RandNum)
    let k;
    if (typeof this.count === 'number') {
      k = Math.trunc(this.count);
    } else {
      // RandNum (RandomRange | RandomChoice)
      const rng = motRng(motif);
      const num = resolveRandNumToNumber(this.count, rng, env);
      k = Math.trunc(num);
    }

    // A drop of every pip is seldom meant. The run goes on with an empty mot.
    if (Math.abs(k) >= n && !this.quiet && this.position != null) {
      noteRunWarning({
        kind: 'drop-all',
        name: '\\',
        position: this.position,
        message: `"\\ ${k}" drops ${Math.abs(k)} ${Math.abs(k) === 1 ? 'pip' : 'pips'} from a mot of ${n}, so the result has no pips.`,
      });
    }

    // Positive k: drop last k elements (equivalent to slice 0 to n-k)
    // Negative k: drop first |k| elements (equivalent to slice |k| to n)
    if (k >= 0) {
      const end = Math.max(0, n - k);
      return new Mot(values.slice(0, end));
    } else {
      const start = Math.min(n, -k);
      return new Mot(values.slice(start));
    }
  }
}


// utilities

function stringToSeed(str) {
  let hash = 5381;
  let i = str.length;

  while (i) {
    hash = (hash * 33) ^ str.charCodeAt(--i);
  }

  // Ensure the hash is a positive 32-bit integer
  return hash >>> 0; 
}



// ---- Depth analysis (parse-time; no evaluation) ----

const BINARY_TRANSFORMS = new Set([
  Mul, Expand, Dot, DotExpand, Steps, DotSteps,
  Lens, DotLens, DotJam,
  RotateOp, DotRotate, DotZip,
  DisplaceOp, MotTimeScaleOp,
]);

function isBinaryTransformNode(node) {
  for (const C of BINARY_TRANSFORMS) {
    if (node instanceof C) return true;
  }
  return false;
}

// Collect leaf Mots with their binary-transform depth from the root.
// - followRefs: when true, inline assignment RHS at Ref sites without adding depth.
// - excludeConcat: when true, do not count concatenation (FollowedBy) as a transform.
golden.collectMotLeavesWithDepth = function(root, env, { followRefs = true, excludeConcat = true } = {}) {
  const out = [];
  const visitingRef = new Set(); // names being expanded on the current path

  function visit(node, depth) {
    if (!node) return;

    if (isBinaryTransformNode(node)) {
      visit(node.x, depth + 1);
      visit(node.y, depth + 1);
      return;
    }

    if (node instanceof ZipInfix) {
      // A z B z C counts as one binary transform over all its operands
      for (const p of node.parts) visit(p, depth + 1);
      return;
    }

    if (node instanceof Call) {
      // A call (14.0) counts as one transform over its operands.
      visit(node.left, depth + 1);
      if (node.right) visit(node.right, depth + 1);
      return;
    }

    // An elision is a concatenation that shares pips: as ",".
    if (excludeConcat && (node instanceof FollowedBy || node instanceof Elision)) {
      visit(node.x, depth);
      visit(node.y, depth);
      return;
    }

    if (node instanceof DropTransform) {
      visit(node.expr, depth);
      return;
    }

    if (node instanceof TieOp) {
      // TieOp is transparent - doesn't affect depth
      visit(node.x, depth);
      return;
    }

    if (node instanceof KeyOp) {
      // A key context is transparent - it changes no step or time
      visit(node.x, depth);
      return;
    }

    if (node instanceof Subdivide) {
      // Subdivide is transparent - doesn't affect depth
      visit(node.x, depth);
      return;
    }

    if (node instanceof FillOp) {
      // A fill is a repeat: transparent, at the depth of its mot.
      visit(node.expr, depth);
      return;
    }

    if (node instanceof RepeatByCount) {
      // RepeatByCount is transparent - doesn't affect depth
      // Visit the expression at the current depth
      visit(node.expr, depth);
      // The zero-mot is a child of the implicit Mul, so at depth+1
      const count = typeof node.randSpec === 'number' ? node.randSpec : 5;
      const zeroMot = new Mot(Array(Math.max(0, Math.trunc(count))).fill(new Pip(0, 1)));
      out.push({ mot: zeroMot, depth: depth + 1 });
      return;
    }

    if (node instanceof Ref) {
      if (!followRefs) return;
      if (!env.has(node.name)) return;
      // A name already being expanded on this path is a definition that uses
      // itself (A = A * [1, 0]); stop there rather than expand without end.
      const key = node.name;
      if (visitingRef.has(key)) return;
      visitingRef.add(key);
      visit(env.get(node.name), depth);
      visitingRef.delete(key);
      return;
    }

    if (node instanceof Mot) {
      out.push({ mot: node, depth });
      return;
    }

    // Fallback: descend any obvious binary pair
    if (node && typeof node === 'object' && 'x' in node && 'y' in node) {
      visit(node.x, depth);
      visit(node.y, depth);
    }
  }

  visit(root, 0);
  return out;
}

// Height (max distance to any leaf Mot) measured in binary transforms.
// Concatenation, slice, repeat do not contribute height.
golden.computeExprHeight = function(root, env, { followRefs = true, excludeConcat = true } = {}) {
  const memo = new Map();
  const visitingRef = new Set();

  function height(node) {
    if (!node) return 0;
    if (memo.has(node)) return memo.get(node);

    if (node instanceof DropTransform) {
      const h = height(node.expr);
      memo.set(node, h);
      return h;
    }

    if (node instanceof RepeatByCount || node instanceof FillOp) {
      const h = height(node.expr);
      memo.set(node, h);
      return h;
    }

    if (node instanceof KeyOp) {
      const h = height(node.x);
      memo.set(node, h);
      return h;
    }

    if (excludeConcat && (node instanceof FollowedBy || node instanceof Elision)) {
      const h = Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    if (isBinaryTransformNode(node)) {
      const h = 1 + Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    if (node instanceof ZipInfix) {
      const h = 1 + Math.max(0, ...node.parts.map(height));
      memo.set(node, h);
      return h;
    }

    if (node instanceof Call) {
      // A call (14.0) counts as one transform over its operands.
      const h = 1 + Math.max(height(node.left), node.right ? height(node.right) : 0);
      memo.set(node, h);
      return h;
    }

    if (node instanceof Ref) {
      if (!followRefs || !env.has(node.name)) {
        memo.set(node, 0);
        return 0;
      }
      const key = node.name;
      if (visitingRef.has(key)) {
        memo.set(node, 0);
        return 0;
      }
      visitingRef.add(key);
      const h = height(env.get(node.name));
      visitingRef.delete(key);
      memo.set(node, h);
      return h;
    }

    if (node instanceof Mot) {
      memo.set(node, 0);
      return 0;
    }

    // Default: if it looks like a binary pair, compute as such; else leaf
    if (node && typeof node === 'object' && 'x' in node && 'y' in node) {
      const h = Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    memo.set(node, 0);
    return 0;
  }

  return height(root);
}



// Convenience: compute Mot depths from the final statement's root.
golden.computeMotDepthsFromRoot = function(source, options = {}) {
  const { ast } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  return golden.collectMotLeavesWithDepth(root, env, options);
}

// Convenience: compute expression height from the final statement's root.
golden.computeHeightFromLeaves = function(source, options = {}) {
  const { ast } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  return golden.computeExprHeight(root, env, options);
}

// Get program info: pip count, pip tree depth, and duration (unit durations in bottom-most mot)
golden.CruxProgramInfo = function(code) {
  const prog = parse(code);
  const { root, env } = getFinalRootAstAndEnv(prog);

  // Compute pip tree depth (height of expression tree)
  const pip_depth = golden.computeExprHeight(root, env);

  // Collect all leaf mots with their depths
  const leaves = golden.collectMotLeavesWithDepth(root, env);

  // Count total pips across all leaf mots
  let pip_count = 0;
  for (const { mot } of leaves) {
    pip_count += mot.values.length;
  }

  // Find the bottom-most mot (deepest leaf) and count its unit durations
  let duration = 0;
  let maxDepth = -1;
  for (const { mot, depth } of leaves) {
    if (depth > maxDepth) {
      maxDepth = depth;
      // Count unit durations in this mot
      duration = 0;
      for (const pip of mot.values) {
        duration += pip.timeScale;
      }
    }
  }

  return { pip_count, pip_depth, duration, quanta_count: duration };
}

// Find all source indices where a timescale literal appears in the source program.
golden.findAllTimescaleIndices = function(source) {
  // Preprocess to handle semicolons, but keep position mapping
  const { source: processed, positionMap } = preprocessSource(source);
  const matchResult = g.match(processed);
  if (matchResult.failed()) return [];
  const idxs = tsSemantics(matchResult).collectTs();
  // Map back to original positions
  const mapped = mapIndicesToOriginal(idxs, positionMap);
  // Deduplicate and sort for stability
  const uniq = Array.from(new Set(mapped)).sort((a, b) => a - b);
  return uniq;
}





// Helper: Map processed indices back to original source positions
function mapIndicesToOriginal(indices, positionMap) {
  if (!positionMap) return indices;
  return indices.map(idx => positionMap[idx] !== undefined ? positionMap[idx] : idx);
}

// Return arrays of indices (per Mot, left-to-right) of numeric pips whose Mot is exactly targetDepth from the root.
// Numeric pip = Pip with no tag (excludes special/tagged, random, range, etc.).
golden.findNumericValueIndicesAtDepth = function(source, targetDepth, options = {}) {
  const { ast, positionMap } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  const leaves = golden.collectMotLeavesWithDepth(root, env, options);
  const result = [];

  for (const { mot, depth } of leaves) {
    if (depth !== targetDepth) continue;
    const idxs = [];
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      // Include plain numeric Pips with source positions (excludes tagged pips like 'r')
      if (v instanceof Pip && typeof v.sourcePos === 'number' && !v.tag) {
        idxs.push(v.sourcePos);
      }
      // Include explicit range endpoint literals
      else if (v instanceof Range) {
        idxs.push(...v.pointPositions());
      }
      // Include endpoints for deferred range with pipe scaling
      else if (v instanceof RangePipe && v.range) {
        idxs.push(...v.range.pointPositions());
      }
      // Include curly-based random specs
      else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') idxs.push(v.startPos);
        if (typeof v.endPos === 'number') idxs.push(v.endPos);
      } else if (v instanceof RandomChoice) {
        if (Array.isArray(v.positions)) {
          for (const p of v.positions) if (typeof p === 'number') idxs.push(p);
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') idxs.push(rnd.startPos);
          if (typeof rnd.endPos === 'number') idxs.push(rnd.endPos);
        } else if (rnd instanceof RandomChoice) {
          if (Array.isArray(rnd.positions)) {
            for (const p of rnd.positions) if (typeof p === 'number') idxs.push(p);
          }
        }
      }
    }
    result.push(idxs);
  }
  return mapIndicesToOriginal(result.flat(), positionMap);
}


// Return arrays of indices (per Mot, left-to-right) of numeric pips whose Mot depth >= minDepth.
golden.findNumericValueIndicesAtDepthOrAbove = function(source, minDepth, options = {}) {
  const { ast, positionMap } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  const leaves = golden.collectMotLeavesWithDepth(root, env, options);
  const result = [];

  for (const { mot, depth } of leaves) {
    // "or above" means shallower or equal depth (closer to root)
    if (depth > minDepth) continue;
    const idxs = [];
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      // Include plain numeric Pips with source positions (excludes tagged pips like 'r')
      if (v instanceof Pip && typeof v.sourcePos === 'number' && !v.tag) {
        idxs.push(v.sourcePos);
      }
      // Include explicit range endpoints
      else if (v instanceof Range) {
        idxs.push(...v.pointPositions());
      }
      // Include endpoints for deferred range with pipe scaling
      else if (v instanceof RangePipe && v.range) {
        idxs.push(...v.range.pointPositions());
      }
      // Include curly-based random specs
      else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') idxs.push(v.startPos);
        if (typeof v.endPos === 'number') idxs.push(v.endPos);
      } else if (v instanceof RandomChoice) {
        if (Array.isArray(v.positions)) {
          for (const p of v.positions) if (typeof p === 'number') idxs.push(p);
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') idxs.push(rnd.startPos);
          if (typeof rnd.endPos === 'number') idxs.push(rnd.endPos);
        } else if (rnd instanceof RandomChoice) {
          if (Array.isArray(rnd.positions)) {
            for (const p of rnd.positions) if (typeof p === 'number') idxs.push(p);
          }
        }
      }
    }
    result.push(idxs);
  }
  return mapIndicesToOriginal(result.flat(), positionMap);
}


// Public: seed any unseeded curly randoms with $hhhh
golden.CruxRewriteCurlySeeds = function(input) {
  return rewriteCurlySeeds(String(input || ''));
}

// Public: desugar only the :N textual suffixes to " * [0,0,...]" using CST spans.
// Preserves all other whitespace and // comments.
golden.CruxDesugarRepeats = function(input) {
  const src = String(input || '');
  // Parse on a comment-stripped shadow to align indices, like parse()
  const matchResult = g.match(src);
  if (matchResult.failed()) return src;
  const edits = repeatRewriteSem(matchResult).collectRepeatSuffixRewrites();
  if (!Array.isArray(edits) || edits.length === 0) return src;
  // Coalesce non-overlapping edits (they should already be non-overlapping)
  const sorted = edits.slice().sort((a, b) => a.start - b.start);
  let out = '';
  let cur = 0;
  for (const e of sorted) {
    const { start, end, text } = e;
    if (start < cur) continue; // skip overlapping
    out += src.slice(cur, start) + text;
    cur = end;
  }
  out += src.slice(cur);
  return out;
}



// Preprocess source for parsing: replace semicolons with newlines and trim.
// Returns { source, positionMap } where positionMap[processedIdx] = originalIdx
function preprocessSource(input) {
  // Track how much we trim from the start
  const trimmed = input.trim();
  const trimStart = input.indexOf(trimmed);

  // Replace semicolons: "\s*;\s*" becomes "\n"
  // We need to track position changes character by character
  let processed = '';
  const positionMap = [];

  const regex = /\s*;\s*/g;
  let lastIndex = 0;
  let match;

  // Process trimmed input
  const source = trimmed;
  regex.lastIndex = 0;

  while ((match = regex.exec(source)) !== null) {
    // Copy unchanged portion before the match
    const beforeMatch = source.substring(lastIndex, match.index);
    for (let i = 0; i < beforeMatch.length; i++) {
      positionMap.push(trimStart + lastIndex + i);
      processed += beforeMatch[i];
    }

    // Replace the semicolon pattern with a single newline
    // Map the newline back to the position of the semicolon
    const semiPos = source.indexOf(';', match.index);
    positionMap.push(trimStart + semiPos);
    processed += '\n';

    lastIndex = match.index + match[0].length;
  }

  // Copy remaining portion
  const remaining = source.substring(lastIndex);
  for (let i = 0; i < remaining.length; i++) {
    positionMap.push(trimStart + lastIndex + i);
    processed += remaining[i];
  }

  return { source: processed, positionMap };
}

// Internal helper: parse with optional preprocessing
// The parser's message for a failed match. One case is made plainer: an
// operator letter written against what follows it (l3, s2, x jam). The guard
// on the letter fails right after it, and Ohm's reason ("Expected not (an
// alpha-numeric character ...)") does not say why.
const GLUED_OP_REASON = 'Expected not (an alpha-numeric character or "_")';
function parseFailureMessage(matchResult, source) {
  const msg = matchResult.message;
  const dotsHint = rangeFailureHint(source, matchResult.getRightmostFailurePosition());
  if (dotsHint) return msg.slice(0, msg.lastIndexOf('\n') + 1) + dotsHint;
  const callHint = callFailureHint(source, matchResult.getRightmostFailurePosition());
  if (callHint) return msg + '\n' + callHint;
  if (!msg.endsWith(GLUED_OP_REASON)) return msg;
  const pos = matchResult.getRightmostFailurePosition();
  const m = /(\.?[a-z])$/.exec(source.slice(Math.max(0, pos - 2), pos));
  const word = /^[A-Za-z0-9_]+/.exec(source.slice(pos));
  if (!m || !word) return msg;
  const op = m[1].length === 2 && source[pos - 2] === '.' ? m[1] : m[1].slice(-1);
  const glued = op + word[0];
  const hint = `"${op}" is an operator and must not touch what follows it. Write "${op} ${word[0]}", not "${glued}", or use another name if "${glued}" is a name.`;
  return msg.slice(0, msg.length - GLUED_OP_REASON.length) + hint;
}

// Hints for parse failures near a user operator (14.0): a one-letter
// operator name, a call word with no space before it, and $ outside a
// definition. Only for a name the source defines with a hole.
// The word at pos, or the one that ends there, or ''.
function wordAt(source, pos) {
  let start = pos;
  while (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) start--;
  const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(start));
  return word ? word[0] : '';
}

// True if the source defines `name` on a line with _ or $ in it: a name with
// a hole, by the text alone (for messages of a parse that failed).
function definedOpenName(source, name) {
  if (!name) return false;
  return new RegExp(`(^|\\n)[ \\t]*${name}[ \\t]*(\\?=|:=|=)[^\\n]*(\\b_\\b|\\$)`).test(source);
}

function callFailureHint(source, pos) {
  const definedOpen = name => definedOpenName(source, name);
  if (source[pos] === '$') {
    return '"$" is the right operand of a user operator, and an operator is missing before it. Use $ in a definition with _, as in "win = _ p ([0...$ - 1] * [0..._.count - $])".';
  }
  // The word at the failure, or the one that ends there.
  let start = pos;
  while (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) start--;
  const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(start));
  if (!word) return null;
  const name = word[0];
  pos = start;
  if (name.length === 1 && /[ \t]/.test(source[pos - 1] || '') && definedOpen(name)) {
    return `"${name}" is defined with a hole, but a user operator's name has two or more characters, so "${name}" cannot be called. Rename it, as in "${name}${name} = ..." and "X ${name}${name}".`;
  }
  if (name.length > 1 && /[\])0-9]/.test(source[pos - 1] || '') && definedOpen(name)) {
    const before = /[^\s]*$/.exec(source.slice(0, pos))[0];
    return `A call word needs a space before it: write "${before} ${name}", not "${before}${name}".`;
  }
  return null;
}

// Plainer messages for parse failures at a range or at postfix dots (13.0),
// from the text on the line before and after the failure.
function rangeFailureHint(source, pos) {
  const lineStart = source.lastIndexOf('\n', pos - 1) + 1;
  const lineEnd = source.indexOf('\n', pos);
  const before = source.slice(lineStart, pos);
  const after = source.slice(pos, lineEnd < 0 ? source.length : lineEnd);
  // "|" on the left end of a range: [0|2...3], [0 | {1,2}...3]
  if (/\|\s*(\{[^{}]*\}[$?=\w]*)?[^,[\]&|{}]*?(\.\.|->)[^,[\]&|{}]*$/.test(before) || (/\|[^,[\]&|{}]*$/.test(before) && /^\s*(\.\.|->)/.test(after))) {
    return RANGE_PIPE_MESSAGE;
  }
  // "|" on the right end, with what the duration rules do not read: [0...3 | * 2],
  // [0...1 | N]. Not after a diad, whose range may take "|".
  const entry = before.slice(Math.max(before.lastIndexOf(','), before.lastIndexOf('[')) + 1);
  if (!entry.includes('&') && /(\.\.|->)[^,[\]&|{}]*\|[^,[\]&|]*$/.test(entry)) return RANGE_PIPE_MESSAGE;
  // A chain in curlies: {0...3...1}
  if (/\{[^{}]*(\.\.|->)[^{}]*$/.test(before) && /^[^{}]*?(\.\.|->)/.test(before.slice(before.lastIndexOf('{')).replace(/^\{[^.>-]*(\.\.\.?|->)/, '') + after)) {
    return 'A range in curlies has two points, as in {0...3}. To choose among more, write the numbers: {0, 1, 2, 3}.';
  }
  const dots = /(\.\.\.?)\s*$/.exec(before);
  if (!dots) return null;
  // Dots with nothing after them inside a mot: [P..., 3]
  if (/^\s*[,\]]/.test(after)) {
    return `A range needs an end after "${dots[1]}", as in [P${dots[1]}3]. Inside a mot, dots after a value are always a range. For postfix dots on a name in a mot, write it in parentheses: [(P ${dots[1]}), 3].`;
  }
  // A value after postfix dots: A ... 5, @2...3 ... 7
  if (/^\s*[-+\d{(]/.test(after)) {
    return `Postfix "${dots[1]}" takes no value after it. A range outside a mot has a number, a curly or a parenthesised arithmetic expression at each end, as in 0...5. For a range from a name, write it in a mot: [A${dots[1]}5].`;
  }
  return null;
}

// A rhythm word on the left of a definition (16.1). Read from the text before
// the parse: the grammar stops at a use of the name (P * xx, [xx + 1]) or at the
// definition with a general message, and this one says what to do.
// The place is in the input as given: the source of the parse has a new line for
// each ";".
//
// The same letters with capitals (Xoox, RO) are reserved: a later version may
// give X, O and R a meaning in a rhythm word. They have none yet, so only a
// definition is an error. X, O and R alone are names.
function refuseWordDefinition(source, input, positionMap) {
  const m = new RegExp(`(^|\\n)([ \\t]*)(${RHYTHM_WORD}|[xorXOR][xorXOR_]+)[ \\t]*(?::=|\\?=|=(?!=))`).exec(source);
  if (!m) return;
  const at = m.index + m[1].length + m[2].length;
  const { line, column } = locateWarning({ position: at }, input, positionMap);
  const word = m[3];
  const why = isRhythmWord(word) ? 'is a rhythm' : 'is reserved for rhythms';
  throw new Error(`Line ${line}, col ${column}: "${word}" ${why} and cannot be a name. Use another name, as in "Knock = xoox". tools/migrate-rhythm-words.js renames it in old programs.`);
}

function parseInternal(input, preprocess = true, seedEnv = null) {
  const { source, positionMap } = preprocess ? preprocessSource(input) : { source: input, positionMap: null };
  refuseWordDefinition(source, input, positionMap);
  const matchResult = g.match(source);
  // A program that does not parse gives the message of the grammar with no
  // calls (13.0 with the pin of 14.0), which does not list the call forms.
  // Every program that it reads, the grammar with calls reads the same way.
  if (matchResult.failed()) {
    // The message of the grammar with no calls, unless that grammar stops at
    // a call of a name the program defines with a hole and the grammar with
    // calls read farther: then the failure is after the call, and its place
    // is the one to show.
    const plain = gNoCalls.match(source);
    const at = plain.failed() ? plain.getRightmostFailurePosition() : -1;
    const farther = at >= 0 && matchResult.getRightmostFailurePosition() > at && definedOpenName(source, wordAt(source, at));
    const use = plain.failed() && !farther ? plain : matchResult;
    throw new Error(parseFailureMessage(use, source));
  }
  const ast = parseWithWarnings(matchResult, input, positionMap, seedEnv);
  return { ast, positionMap };
}

// A warning with its position in the source as given, and its 1-based line
// and column.
function locateWarning(w, input, positionMap) {
  const position = positionMap ? (positionMap[w.position] ?? w.position) : w.position;
  if (typeof position !== 'number') return { ...w };
  const before = String(input).slice(0, position).split('\n');
  return { ...w, position, line: before.length, column: before[before.length - 1].length + 1 };
}

// Run the parse semantics and attach the warnings it found to the AST as
// ast.warnings. Positions are in the original input; line and column are
// 1-based.
function parseWithWarnings(matchResult, input, positionMap, seedEnv = null) {
  _parseWarnings = [];
  _holesTable = holesTableFrom(seedEnv);
  // The primitive postfix words: a score's own definition takes their place.
  for (const name of Object.keys(PRIMITIVE_OPERATORS)) {
    if (!_holesTable.has(name)) _holesTable.set(name, new Set(['_']));
  }
  _writtenHoles = new Set();
  _parseInput = String(input);
  _parsePositionMap = positionMap;
  _frameDecl = null;
  _seenExprStmt = false;
  _seenFrameOp = false;
  let ast;
  let found;
  try {
    ast = s(matchResult).parse();
  } finally {
    found = _parseWarnings;
    _parseWarnings = [];
  }
  ast.warnings = found.map(w => locateWarning(w, input, positionMap));
  ast.input = String(input);
  ast.positionMap = positionMap;
  ast.sectionRanges = sectionRanges(ast, String(input), positionMap);
  return ast;
}

// The place of each section in the source, from the parse. One entry per
// section, in order: { start, end, line_start, line_end, voice }.
//   start, end   character offsets into the source as given (end exclusive).
//                Section 1 starts at 0. Each later section starts at its "!",
//                so the "!" and its offset belong to the section they begin.
//                A section ends where the next one starts; the last ends at
//                the end of the source. The ranges cover the source with no
//                gap and no overlap.
//   line_start, line_end
//                1-based lines of the first and last character (a line ends
//                at "\n"). A "!" stands alone on its logical line. A
//                line can hold code and a "!" only through ";", as in
//                "[0]; !; [1]", and such a line is in two sections.
//   voice        the 1-based index of the section in the result's sections,
//                or null for a section that plays nothing (only definitions
//                that use _, global ops, or nothing at all).
// A comment is not a statement, so a "!" in a comment starts no section. A
// comment line between the last statement of a section and the next "!" is in
// the earlier section; one after the "!" is in the later section.
function sectionRanges(prog, input, positionMap) {
  if (!prog || !Array.isArray(prog.sections) || prog.sections.length === 0) return [];
  const starts = (prog.sectionStarts || [0]).map((p, i) => {
    if (i === 0) return 0;
    return positionMap ? (positionMap[p] ?? p) : p;
  });
  const lineAt = pos => {
    let line = 1;
    for (let i = input.indexOf('\n'); i !== -1 && i < pos; i = input.indexOf('\n', i + 1)) line++;
    return line;
  };
  let voice = 0;
  return prog.sections.map((stmts, i) => {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : input.length;
    const plays = stmts.some(st => !(st instanceof GlobalOpStmt) && !(st instanceof FrameDecl) && !(st instanceof FrameOpStmt) && !(st instanceof MacroAssign && st.deferred));
    const line_start = lineAt(start);
    const line_end = end > start ? lineAt(end - 1) : line_start;
    return { start, end, line_start, line_end, voice: plays ? ++voice : null };
  });
}

// Parse raw source with semicolon support - preserves source positions for utility functions.
// Returns { ast, positionMap } where positionMap can translate processed -> original positions
function parseRaw(input) {
  return parseInternal(input, true);
}

// Public parse function with preprocessing for convenience (semicolons, trim).
// Returns just the AST for backward compatibility. seedEnv (optional): the
// host's bindings, as crux_interp takes them. The parse reads which of them
// are open (14.0).
function parse(input, seedEnv) {
  const { ast } = parseInternal(input, true, seedEnv || null);
  return ast;
}

golden.parse = parse;

// Warnings for a source without running it: the parse warnings, as in
// crux_interp's result. Returns [] when the source does not parse.
golden.CruxWarnings = function (input, seedEnv) {
  try {
    return parse(input, seedEnv).warnings || [];
  } catch (_) {
    return [];
  }
};

// The place of each section in the source, without running the program:
// prog.sectionRanges, as crux_interp returns it in section_ranges. Throws when
// the source does not parse. Hosts read their comment directives before a run
// and use this to tell which section a line is in.
golden.CruxSectionRanges = function (input, seedEnv) {
  return parse(input, seedEnv).sectionRanges;
};

// options (12.0): { frameDuration }, the frame duration in Crux units that the
// host passes. Used only when the program declares none.
// Run f with the run state of its own, and put back the run state of the
// caller after it: a host value can run a program in the middle of a run (in
// a frame op too) and leave its choices as they were.
function isolatedRun(f) {
  const saved = [_run, _lockStack, _frameVoice, _inFrameOps, _markScope];
  const lists = [_operandReads, _callStack, _atTargets];
  const savedLists = lists.map(l => l.splice(0));
  _lockStack = [];
  _frameVoice = 0;
  _inFrameOps = false;
  _markScope = null;
  try {
    return f();
  } finally {
    [_run, _lockStack, _frameVoice, _inFrameOps, _markScope] = saved;
    lists.forEach((l, i) => { l.length = 0; l.push(...savedLists[i]); });
  }
}

golden.crux_interp = function (input, seedEnv, options) {
  const frameDuration = options ? options.frameDuration : undefined;
  if (frameDuration != null && (typeof frameDuration !== 'number' || !Number.isFinite(frameDuration) || frameDuration <= 0)) {
    throw new Error(`crux_interp: options.frameDuration must be a finite number above 0, got ${frameDuration}`);
  }
  const { parseSeed, runSeed } = splitSeed(seedEnv);
  const prog = parse(input, parseSeed);
  const saved = _runWarnings;
  _runWarnings = [];
  let value, runWarnings;
  try {
    value = isolatedRun(() => {
      resetRunRng();
      const v = prog.interp(runSeed, { frameDuration });
      // random: the run drew from the run generator (an open or frozen choice
      // was made). A host can skip running the program again when it is false.
      v.random = runState().draws > 0;
      return v;
    });
  } finally {
    runWarnings = _runWarnings;
    _runWarnings = saved;
  }
  // warnings: problems that do not stop the run, such as an assignment to a
  // reserved operator letter. Each is { kind, name, message, position, line, column }.
  value.warnings = [...(prog.warnings || []), ...runWarnings.map(w => locateWarning(w, prog.input, prog.positionMap))];
  // section_ranges: where each section is in the source (see sectionRanges).
  // Comments, directive lines among them, are not read: a host reads them
  // itself.
  return { ...value, section_ranges: prog.sectionRanges || [] };
}

// Parse and evaluate a source for its bindings only, and return the populated
// environment (a Map). Sections and voices are ignored. `=` names are
// MacroBindings (lazy ASTs), `:=` names are evaluated Mots, operator aliases
// are op entries: the shape crux_interp takes as seedEnv. An optional seedEnv
// is copied and layered under the source's own bindings. Throws on a bad
// reference. Hosts use this to share definitions between programs.
golden.crux_env = function (input, seedEnv) {
  return bindingsFor(input, seedEnv);
};

function bindingsFor(input, seedEnv, library) {
  const { parseSeed, runSeed } = splitSeed(seedEnv);
  const prog = parse(input, parseSeed);
  const env = runSeed ? new Map(runSeed) : new Map();
  if (library) {
    if (prog.sections.length > 1) throw new Error('A library cannot have a section separator.');
    for (const stmt of prog.sections[0] || []) {
      if (!(stmt instanceof MacroAssign || stmt instanceof EvalAssign)) {
        throw new Error('A library can contain only definitions and comments.');
      }
      if (stmt.where) stmt.where = library + ', ' + stmt.where;
    }
  }
  // A declared frame duration is known while the source runs (12.0). It is
  // not a binding, so it is not in the map returned.
  env.delete(FRAME_KEY);
  if (prog.frameDeclared != null) env.set(FRAME_KEY, prog.frameDeclared);
  // The primitive postfix words (rev, unpack) are known while the source
  // runs. They are not bindings of the source, so they are not returned.
  const primitives = Object.entries(PRIMITIVE_OPERATORS).filter(([name]) => !env.has(name));
  for (const [name, binding] of primitives) env.set(name, binding);
  try {
    isolatedRun(() => {
      resetRunRng();
      for (const stmts of prog.sections) for (const stmt of stmts) stmt.eval(env);
    });
  } finally {
    env.delete(FRAME_KEY);
    for (const [name, binding] of primitives) if (env.get(name) === binding) env.delete(name);
  }
  return env;
}

// Host helpers. Keep file names out of the grammar and library positions
// out of the score. A host resolves all imports before parsing the score.
const IMPORT_LINE = /^[ \t]*\/\/[ \t]*#import\b(.*)$/m;
golden.crux_has_imports = source => IMPORT_LINE.test(source);

// libraries: Map(name -> text) or resolve(name, importer) -> text or
// { id, source }. Equal ids refer to one library for this run only.
golden.crux_imports = function (source, libraries, { id, seedEnv } = {}) {
  const active = new Set(id ? [id] : []);
  const loaded = new Set();
  let env = seedEnv;
  function visit(text, parent) {
    if (!golden.crux_has_imports(text)) return;
    const lines = text.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      const match = IMPORT_LINE.exec(lines[i]);
      if (!match) continue;
      const name = match[1].split('//', 1)[0].trim();
      try {
        if (!name || !/^\s/.test(match[1])) throw new Error('Write // #import ornaments.crux on its own line.');
        const entry = typeof libraries === 'function' ? libraries(name, parent) : libraries?.get(name);
        const key = typeof entry === 'string' ? name : entry?.id;
        const body = typeof entry === 'string' ? entry : entry?.source;
        if (!key || typeof body !== 'string') throw new Error('Library not found.');
        if (loaded.has(key)) continue;
        if (active.has(key)) throw new Error('Circular import: ' + [...active, key].join(' -> '));
        active.add(key);
        visit(body, key);
        active.delete(key);
        env = bindingsFor(body, env, key);
        loaded.add(key);
      } catch (cause) {
        const error = new Error(`#import ${name} (line ${i + 1}): ${cause.message}`, { cause });
        error.importLine = i + 1;
        throw error;
      }
    }
  }
  visit(source, id);
  return env;
};

// The mark of the frame (14.0, see frameMarked) on every operator, on a mot,
// on % and on a property read. Outside the frame ops each eval is as before.
for (const C of [FramePlaceholder, FollowedBy, Elision, Mul, Expand, RepeatByCount, FillOp, Dot, LegacyJamOp, LegacyDotJam, DotJam,
  DotExpand, RotateOp, DotRotate, Steps, DotSteps, Lens, DotLens, DotZip, ZipInfix, FoldOp, PickOp, DisplaceOp,
  MotTimeScaleOp, KeyOp, Subdivide, TieOp, DotsPost, BoundaryShift, AtIndexOp, Mot, NestedMot, NestedMotExpr,
  ArithOrMotExpr, DropTransform]) {
  C.prototype.eval = markEval(C.prototype.eval);
}
MemberAccess.prototype.eval = markMemberEval(MemberAccess.prototype.eval);

// Internals for src/fold/trace.js (crux_trace). Not a public API.
golden._cruxInternals = {
  preprocessSource, Pip, Mot, NestedMot, NestedMotExpr, Ref, GlobalPlaceholder,
  FollowedBy, Elision, Mul, Expand, RepeatByCount, FillOp, Dot, MotTimeScaleOp,
  DotJam, LegacyJamOp, LegacyDotJam, DotExpand, RotateOp, DotRotate, Steps, DotSteps,
  Lens, DotLens, DotZip, ZipInfix, FoldOp, DisplaceOp, Subdivide,
  PickOp, pickIndex,
  // Ornament marks and pitch slots (groundwork for rhythm mots).
  motSlots, clonePip,
  // Rhythm mots: the literal, and what a list of pips is.
  isRhythmWord, RhythmLit, motKind, silenceActs, hasRhythm, joinRhythm, spreadOrnaments,
  scaleRhythm, bonActs, halfPips, halfActs, HalfRead, Unpack, Rev, fanRhythm,
  // Time (12.0): the time of a pip or a mot, and the tolerance for equal times.
  TIME_EPSILON, sameTime, pipTime, motTime, cutAtTime, MAX_FILL_PIPS,
  FrameDecl, FRAME_KEY, FRAME_VOICE_KEY, FramePlaceholder, FrameOpStmt,
  TieOp, AtIndexOp, DropTransform, KeyOp, DotsPost, BoundaryShift,
  // Number of at-index entries being evaluated: inside one, the trace adds no frames.
  atEntryDepth: () => _atTargets.length,
  // tools/migrate-jam.js: parse and run j, .j, d and .d as in Crux 11.1.
  setLegacyJam: on => { _legacyJam = !!on; },
  // tools/migrate-rhythm.js: run .j, a negative timescale and a rest inside a
  // pitch mot as in Crux 15. Returns the previous setting.
  setLegacyRhythm: on => { const was = _legacyRhythm; _legacyRhythm = !!on; return was; },
  // Returns the previous setting, so that a caller can put it back.
  setLegacyStepsFoldLens: on => { const was = _legacyStepsFoldLens; _legacyStepsFoldLens = !!on; return was; },
  // tools/migrate-user-operators.js: read the pin "$" of 13.0. Returns the
  // previous setting.
  setLegacyPins: on => { const was = _legacyPins; _legacyPins = !!on; return was; },
  // Phrase elision: the parse refuses it when this is off. On by default.
  // Returns the previous setting.
  setElision: on => { const was = _elision; _elision = !!on; return was; },
  // Rhythm mots: keep the acts of a rhythm voice in the result (tests).
  // Returns the previous setting.
  setKeepActs: on => { const was = _keepActs; _keepActs = !!on; return was; },
  // tools/migrate-user-operators.js: where a 13.0 text needs a rewrite for
  // 14.0, in offsets of the text as given. pins: each "$" after a curly
  // ({ start, end, name }, the "$" and its seed name). entries: each replace
  // entry whose value starts with an open name ({ start, end, name, lone },
  // lone when the value is the name alone). error: the parse error that
  // stopped the search for entries, or null. Null when the text does not
  // match the grammar.
  migrationSites: input => {
    const savedPins = _legacyPins;
    const savedProbe = _entryProbe;
    _legacyPins = true;
    _entryProbe = [];
    try {
      const { source, positionMap } = preprocessSource(input);
      const match = g.match(source);
      if (match.failed()) return null;
      // A parse error stops the search for entries, not for pins.
      let error = null;
      try { parseWithWarnings(match, input, positionMap); } catch (e) { error = String(e && e.message); }
      const at = i => (positionMap ? (positionMap[i] ?? i) : i);
      const span = x => ({ ...x, start: at(x.start), end: at(x.end - 1) + 1 });
      return { pins: pinSites(match).pins().map(span), entries: _entryProbe.map(span), error };
    } finally {
      _legacyPins = savedPins;
      _entryProbe = savedProbe;
    }
  },
  // test/call-grammar.test.js (14.0): parse with calls allowed, and return
  // how each call groups, as "(name left right)". shapes: { name: 'bin' |
  // 'post' }.
  callSummary: (input, shapes, seedEnv) => {
    const saved = [_callShapes, _callProbe];
    _callShapes = shapes || null;
    _callProbe = [];
    try {
      parseInternal(input, true, seedEnv || null);
      return _callProbe;
    } finally {
      [_callShapes, _callProbe] = saved;
    }
  },
  Call,
};

// Find the pip at a specific character position in the source code.
// Returns { pip, mot, motPath } or null if no pip found at that position.
// motPath is a string like "sections[0].values[2]" for structural tracking.
golden.findPipAtPosition = function(source, position) {
  // Reuse findAllPipsWithPositions and find the closest match
  const allPips = golden.findAllPipsWithPositions(source);

  // Find the pip at or nearest to the requested position
  // For exact match, return immediately
  const exactMatch = allPips.find(item => item.position === position);
  if (exactMatch) return exactMatch;

  // Otherwise find the closest pip before this position
  const before = allPips.filter(item => item.position <= position);
  if (before.length === 0) return null;

  before.sort((a, b) => b.position - a.position);
  return before[0];
}

// Get all pips with their positions and structural paths.
// Returns array of { pip, mot, motPath, position, depth } objects.
// Useful for building UI registries that track pips across edits.
// This function walks the raw AST before evaluation to capture source positions.
golden.findAllPipsWithPositions = function(source) {
  const { ast, positionMap } = parseRaw(source);
  const result = [];

  function collectPipsFromMot(mot, path, depth = 0) {
    if (!mot || !mot.values) return;
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      const pipPath = `${path}.values[${i}]`;

      if (v instanceof Pip && typeof v.sourcePos === 'number') {
        const origPos = positionMap ? positionMap[v.sourcePos] : v.sourcePos;
        result.push({ pip: v, mot, motPath: pipPath, position: origPos, depth });
      } else if (v instanceof Range) {
        // A range [a...b..c]: expand once so every point reports the same
        // realisation (random endpoints) and a huge range is built only once.
        // A merged point maps to the note that sounds it; a point that is not
        // given (only .. touches it) has no pip.
        const { pips, points } = v.chainPips();
        const all = [
          { pos: v.startPos, tag: 'start', extra: { rangeStart: true } },
          ...v.viaPos.map((pos, j) => ({ pos, tag: `via${j}`, extra: { rangeVia: j } })),
          { pos: v.endPos, tag: 'end', extra: { rangeEnd: true } },
        ];
        all.forEach((pt, i) => {
          if (typeof pt.pos !== 'number') return;
          const origPos = positionMap ? positionMap[pt.pos] : pt.pos;
          const pip = points[i] === null ? null : pips[points[i]];
          result.push({ pip, mot, motPath: `${pipPath}[${pt.tag}]`, position: origPos, depth, ...pt.extra });
        });
      } else if (v instanceof RandomChoice && Array.isArray(v.positions)) {
        for (let j = 0; j < v.positions.length; j++) {
          if (typeof v.positions[j] === 'number') {
            const origPos = positionMap ? positionMap[v.positions[j]] : v.positions[j];
            result.push({ pip: null, mot, motPath: `${pipPath}.choices[${j}]`, position: origPos, depth, randomChoice: j });
          }
        }
      } else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') {
          const origPos = positionMap ? positionMap[v.startPos] : v.startPos;
          result.push({ pip: null, mot, motPath: `${pipPath}[start]`, position: origPos, depth, randomRangeStart: true });
        }
        if (typeof v.endPos === 'number') {
          const origPos = positionMap ? positionMap[v.endPos] : v.endPos;
          result.push({ pip: null, mot, motPath: `${pipPath}[end]`, position: origPos, depth, randomRangeEnd: true });
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomChoice && Array.isArray(rnd.positions)) {
          for (let j = 0; j < rnd.positions.length; j++) {
            if (typeof rnd.positions[j] === 'number') {
              const origPos = positionMap ? positionMap[rnd.positions[j]] : rnd.positions[j];
              result.push({ pip: null, mot, motPath: `${pipPath}.choices[${j}]`, position: origPos, depth, randomChoice: j });
            }
          }
        } else if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') {
            const origPos = positionMap ? positionMap[rnd.startPos] : rnd.startPos;
            result.push({ pip: null, mot, motPath: `${pipPath}[start]`, position: origPos, depth, randomRangeStart: true });
          }
          if (typeof rnd.endPos === 'number') {
            const origPos = positionMap ? positionMap[rnd.endPos] : rnd.endPos;
            result.push({ pip: null, mot, motPath: `${pipPath}[end]`, position: origPos, depth, randomRangeEnd: true });
          }
        }
      }
    }
  }

  function walkExpr(expr, path, depth = 0) {
    if (!expr) return;

    if (expr instanceof Mot) {
      collectPipsFromMot(expr, path, depth);
    } else if (isBinaryTransformNode(expr)) {
      walkExpr(expr.x, `${path}.x`, depth + 1);
      walkExpr(expr.y, `${path}.y`, depth + 1);
    } else if (expr instanceof FollowedBy || expr instanceof Elision) {
      walkExpr(expr.x, `${path}.x`, depth);
      walkExpr(expr.y, `${path}.y`, depth);
    } else if (expr instanceof KeyOp) {
      walkExpr(expr.x, `${path}.x`, depth);
    } else if (expr instanceof FillOp) {
      walkExpr(expr.expr, `${path}.expr`, depth);
    }
  }

  // Walk all sections
  if (ast && ast.sections) {
    for (let i = 0; i < ast.sections.length; i++) {
      const stmts = ast.sections[i]; // Array of statements
      for (let j = 0; j < stmts.length; j++) {
        const stmt = stmts[j];
        if (stmt instanceof EvalAssign || stmt instanceof MacroAssign) {
          // Walk assignment expression
          walkExpr(stmt.expr, `sections[${i}][${j}].${stmt.name}`, 0);
        } else {
          // Walk statement expression directly
          walkExpr(stmt, `sections[${i}][${j}]`, 0);
        }
      }
    }
  }

  // Sort by position for easier consumption
  result.sort((a, b) => a.position - b.position);
  return result;
}







// === Version (stamped by crux/build.js from crux/package.json) ===
golden.cruxExampleLibraries = new Map([["ornaments.crux","// Each ornament divides the time of the note it decorates.\n// Use [4] au for one note, or [0,2,4] au for a whole phrase.\nappoggiatura_upper = _ . [[1,0]/]\nappoggiatura_lower = _ . [[-1,0]/]\nau = appoggiatura_upper\nal = appoggiatura_lower\n\n// Return to the main note and hold it for half the time.\nmordent_upper = _ . [[0,1,0|2]/]\nmordent_lower = _ . [[0,-1,0|2]/]\n\n// Circle the main note, starting above or below it.\nturn = _ . [[1,0,-1,0]/]\nturn_inverted = _ . [[-1,0,1,0]/]\n\n// Two alternations, then settle on the main note.\ntrill = _ . [[0,1,0,1,0|2]/]\n\n// Short names for the mordents, as au and al.\nmu = mordent_upper\nml = mordent_lower\n\n// A grace note: a quick note from above or below, then the main note.\ngrace_upper = _ . [[1,0|3]/]\ngrace_lower = _ . [[-1,0|3]/]\n\n// Slide up into the main note from a third below.\nslide = _ . [[-2,-1,0|2]/]\n\n// Hold the main note for half the time, then turn.\nturn_after = _ . [[0|4,1,0,-1,0]/]\n\n// Start the trill on the step above.\ntrill_upper = _ . [[1,0,1,0]/]\n\n// A trill that ends with a turn below, into the next note.\ntrill_turn = _ . [[0,1,0,1,0,-1,0|2]/]\n\n// A trill of $ alternations, then the main note. [0|2] trills 2 is [0|2] trill.\ntrills = _ . [(([0,1] : $, [0|2])/)]\n"],["minimalist.crux","// Sliding windows. ABCD lens 2 plays AB BC CD. A negative width\n// visits the same windows from the other end, CD BC AB.\n// Count the pips between zero and the requested width.\n// Start with one pip even at zero, then clip to the length of the cell.\nlens_span = [0, 0..($)]\nlens_offsets = _.indexes p lens_span.indexes\nlens_last = [_.count - lens_offsets.count]\n\n// The first step toward $ is 1 or -1. At zero use 1.\n// Pick index 1 for the first window or -1 for the last.\nlens_direction = [0...($), 1] p [1]\nlens_start = [0, 0, lens_last] p lens_direction\nlens = _ p (lens_offsets * [lens_start...lens_last - lens_start] . ($).acts)\n\n// Start a window at every pip. ABCD lens_wrap 2 plays AB BC CD DA.\nlens_wrap = (_, _) p (lens_offsets * _.indexes . ($).acts)\n\n// Step phasing. Repeat each rotation $ times before moving left one pip.\nphase = _ ~ ([0] : $ * _.indexes)\n\n// Change the length of the cell. Picks past the end drop out.\n// ABC shed plays ABC BC C. ABC grow plays A AB ABC.\nshed = _ p ([_.indexes] * _.indexes)\ngrow = ((_ rev shed)) rev\n\n// Keep the length of the cell. Reveal or mute one position per pass.\n// ABC build plays A-- AB- ABC. ABC thin plays ABC AB- A--.\ncycle_mask = ([0] : _.count, <r> : _.count)\nbuild = _ : _.count . (cycle_mask p ([_.indexes] * ((_.indexes) rev)))\nthin = _ : _.count . (cycle_mask p ([_.indexes] * _.indexes))\n\n// Go out and back without doubling either end when the cell repeats.\npendulum = _, (_ p [_.count - 1..0])\n"],["rhythm.crux","// Rhythm helpers. Each is a user operator: write it after its left side.\n//\n//   // #import rhythm.crux\n//   knock = xoox\n//   [4, 2] . (knock hold |8)       plays 4 4 4 2|8\n\n// Make the last act longer. Pass the time with its pipe: hold |4.\n// It scales the act, so it is four times as long as it was.\n// A rest at the end gets longer too. Without the pipe, hold 4 moves the\n// last note up by 4.\nhold = _ @ [@-1 * $]\n\n// The same for the first act: lean |3.\nlean = _ @ [@0 * $]\n\n// The phrase, then the phrase backward and $ steps up.\n// [4, 2] fold 1 plays 4 2 3 5.\nfold = _, _ rev * $\n\n// Scale the durations of a bon with a rhythm. The attacks and the rests keep\n// their places. Use only x in the rhythm: ([4] . xor) retime x_\n// plays 4|2 4|2 r|2. On a pitch mot it gives each pitch one x.\nretime = _.pips . (_.acts . $)\n"]]);
golden.cruxVersion = "16.1.3";
golden.cruxBuiltAt = "2026-12-23T22:43:23.327Z";
golden.cruxSourceHash = "0316683b4d7a";

// === Decomposition Engine ===
// Crux Decomposition Engine
// Given a flat evaluated mot, discover candidate Crux programs that produce it.

// ============================================================================
// AST Node Types
// ============================================================================
// Each node implements toString() producing valid Crux syntax.
// Verification round-trips through golden.crux_interp().

class DLiteral {
  constructor(pips) {
    // pips: [{step, timeScale}]
    this.pips = pips;
  }
  toString() {
    const parts = this.pips.map(p => {
      const step = p.step;
      const ts = p.timeScale ?? 1;
      if (ts === 1) return `${step}`;
      // Negative timeScale signals retrograde in Mul/Expand operators.
      // Preserve the sign so round-trip verification works.
      const absTs = Math.abs(ts);
      const neg = ts < 0 ? '-' : '';
      if (absTs === 1) return `${step} | ${neg}1`;
      const inv = 1 / absTs;
      const invRounded = Math.round(inv);
      if (Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0) {
        return `${step} | ${neg}/${invRounded}`;
      }
      const tsStr = Number.isInteger(absTs) ? String(absTs) : String(+absTs.toFixed(6)).replace(/\.0+$/, '');
      return `${step} | ${neg}${tsStr}`;
    });
    return '[' + parts.join(', ') + ']';
  }
  get isPrimary() { return true; }
}

class DRange {
  constructor(from, to) {
    this.from = from;
    this.to = to;
  }
  toString() {
    return `[${this.from}...${this.to}]`;
  }
  get isPrimary() { return true; }
}

class DBinOp {
  constructor(opStr, left, right) {
    this.opStr = opStr;
    this.left = left;
    this.right = right;
  }
  toString() {
    const l = this.left.isPrimary ? this.left.toString() : `(${this.left.toString()})`;
    const r = this.right.isPrimary ? this.right.toString() : `(${this.right.toString()})`;
    return `${l} ${this.opStr} ${r}`;
  }
  get isPrimary() { return false; }
}

// X rev: X backward (16.0; before, a negative timescale on the right of *).
class DRev {
  constructor(left) { this.left = left; }
  toString() {
    const l = this.left.isPrimary ? this.left.toString() : `(${this.left.toString()})`;
    return `${l} rev`;
  }
  get isPrimary() { return false; }
}
// X backward and moved by `offset` steps.
function retrograde(ref, offset) {
  const rev = new DRev(ref);
  return offset === 0 ? rev : new DBinOp('*', rev, new DLiteral([{ step: offset, timeScale: 1 }]));
}

class DConcat {
  constructor(parts) {
    // parts: AST[]
    this.parts = parts;
  }
  toString() {
    return this.parts.map(p => p.toString()).join(', ');
  }
  get isPrimary() { return false; }
}

class DRepeat {
  constructor(expr, count) {
    this.expr = expr;
    this.count = count;
  }
  toString() {
    const e = this.expr.isPrimary ? this.expr.toString() : `(${this.expr.toString()})`;
    return `${e} : ${this.count}`;
  }
  get isPrimary() { return false; }
}

// A rhythm mot with one x for each note: <x | /2, x>. Joined to the steps
// with ".", it repeats until the pitches are used, so a rhythm with a period
// is written once.
class DRhythmMask {
  constructor(timeScales) {
    // timeScales: number[] — the duration of each act
    this.timeScales = timeScales;
  }
  toString() {
    const parts = this.timeScales.map(ts => {
      ts = Math.abs(ts);
      if (ts === 1) return 'x';
      const inv = 1 / ts;
      const invRounded = Math.round(inv);
      if (Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0) {
        return `x | /${invRounded}`;
      }
      const tsStr = Number.isInteger(ts) ? String(ts) : String(+ts.toFixed(6)).replace(/\.0+$/, '');
      return `x | ${tsStr}`;
    });
    return '<' + parts.join(', ') + '>';
  }
  get isPrimary() { return true; }
}

class DAssign {
  constructor(name, expr) {
    this.name = name;
    this.expr = expr;
  }
  toString() {
    return `${this.name} = ${this.expr.toString()}`;
  }
  get isPrimary() { return false; }
}

class DRef {
  constructor(name) {
    this.name = name;
  }
  toString() {
    return this.name;
  }
  get isPrimary() { return true; }
}

class DProgram {
  constructor(assignments, finalExpr) {
    // assignments: [{name, expr}] — variable assignments in order
    // finalExpr: AST node — the final expression that produces the output
    this.assignments = assignments;
    this.finalExpr = finalExpr;
  }
  toString() {
    const lines = this.assignments.map(a => `${a.name} = ${a.expr.toString()}`);
    lines.push(this.finalExpr.toString());
    return lines.join('\n');
  }
  get isPrimary() { return false; }
}


// ============================================================================
// Analyzers (Phase 1)
// ============================================================================

function analyzeIntervals(pips) {
  const deltas = [];
  const absDeltas = [];
  for (let i = 1; i < pips.length; i++) {
    const d = pips[i].step - pips[i - 1].step;
    deltas.push(d);
    absDeltas.push(Math.abs(d));
  }
  return { deltas, absDeltas };
}

function analyzeProgressions(pips, deltas) {
  // Find maximal contiguous runs where the delta is constant.
  // A run needs >= 3 pips (>= 2 deltas) to be interesting.
  const runs = [];
  if (deltas.length === 0) return runs;

  let runStart = 0;
  for (let i = 1; i <= deltas.length; i++) {
    if (i < deltas.length && deltas[i] === deltas[runStart]) continue;
    // Run of constant delta from runStart to i-1 (in delta-space)
    // which covers pip indices runStart to i (inclusive)
    const pipStart = runStart;
    const pipEnd = i; // inclusive index in pips
    const pipCount = pipEnd - pipStart + 1;
    if (pipCount >= 3) {
      runs.push({
        start: pipStart,
        end: pipEnd,        // inclusive pip index
        startVal: pips[pipStart].step,
        endVal: pips[pipEnd].step,
        delta: deltas[runStart],
        length: pipCount,
      });
    }
    runStart = i;
  }
  return runs;
}

function analyzeRepeats(pips) {
  // Check if the full sequence (or a prefix) repeats a shorter pattern.
  const len = pips.length;
  const results = [];

  for (let period = 1; period <= Math.floor(len / 2); period++) {
    let matches = true;
    for (let i = period; i < len; i++) {
      const ref = i % period;
      if (pips[i].step !== pips[ref].step ||
          Math.abs(pips[i].timeScale - pips[ref].timeScale) > 1e-10) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const count = Math.floor(len / period);
      const remainder = len % period;
      results.push({
        period,
        count: remainder === 0 ? count : count,
        isTruncated: remainder !== 0,
        remainder,
      });
    }
  }
  return results;
}

function analyze(pips) {
  const { deltas, absDeltas } = analyzeIntervals(pips);
  const progressions = analyzeProgressions(pips, deltas);
  const repeats = analyzeRepeats(pips);
  return { deltas, absDeltas, progressions, repeats };
}


// ============================================================================
// Rhythm Factoring
// ============================================================================

function isUniformTs(pips) {
  if (pips.length === 0) return true;
  const ts0 = pips[0].timeScale;
  return pips.every(p => Math.abs(p.timeScale - ts0) < 1e-10);
}

function allTsOne(pips) {
  return pips.every(p => Math.abs(p.timeScale - 1) < 1e-10);
}

// Strip timeScales from pips, returning step-only pips (all ts=1).
function stripRhythm(pips) {
  return pips.map(p => ({ step: p.step, timeScale: 1 }));
}

// Extract the timeScale sequence from pips.
function extractRhythm(pips) {
  return pips.map(p => p.timeScale);
}

// Compress a rhythm into its shortest period, or null when it has none.
// P . R repeats R until the pitches are used, so a period that divides the
// length gives the same notes.
function compressRhythm(timeScales) {
  const len = timeScales.length;
  for (let p = 1; p < len; p++) {
    if (len % p !== 0) continue;
    if (timeScales.every((ts, i) => Math.abs(Math.abs(ts) - Math.abs(timeScales[i % p])) < 1e-10)) {
      return new DRhythmMask(timeScales.slice(0, p));
    }
  }
  return null;
}

// Build the rhythm expression for use in `steps . rhythmExpr`.
function buildRhythmExpr(timeScales) {
  const compressed = compressRhythm(timeScales);
  if (compressed) return compressed;
  return new DRhythmMask(timeScales);
}


// ============================================================================
// Variable Hoisting
// ============================================================================
// Identifies repeated sub-expressions in a candidate AST and hoists them
// into named variable assignments. The goal is to reveal repetition and
// structural relationships — not to save characters. A hoist that costs
// characters but names a motif used three times is a clear win.

const MIN_HOIST_LEN = 5; // min toString() length to consider hoisting

// Variable names: aa, ab, ac, ... az, ba, bb, ...
// Two-char names avoid single-letter operator conflicts (j, m, l, c, g, r, p, t, z).
function generateVarName(index) {
  const first = String.fromCharCode(97 + Math.floor(index / 26));
  const second = String.fromCharCode(97 + (index % 26));
  return first + second;
}

// Walk every node in the AST tree, calling visitor(node) for each.
function walkAST(node, visitor) {
  visitor(node);
  if (node instanceof DBinOp) {
    walkAST(node.left, visitor);
    walkAST(node.right, visitor);
  } else if (node instanceof DConcat) {
    for (const part of node.parts) walkAST(part, visitor);
  } else if (node instanceof DRepeat) {
    walkAST(node.expr, visitor);
  } else if (node instanceof DProgram) {
    for (const a of node.assignments) walkAST(a.expr, visitor);
    walkAST(node.finalExpr, visitor);
  }
}

// Collect all sub-expressions and their occurrence counts.
// Returns Map<serialized_string, {count, node}>.
function collectSubExpressions(node) {
  const map = new Map();
  walkAST(node, (subNode) => {
    // Skip DRef nodes (already hoisted) and the root itself
    if (subNode instanceof DRef) return;
    if (subNode === node) return;
    const key = subNode.toString();
    if (key.length < MIN_HOIST_LEN) return;
    if (!map.has(key)) {
      map.set(key, { count: 0, node: subNode });
    }
    map.get(key).count++;
  });
  return map;
}

// Return a new AST with all nodes matching targetKey replaced by replacement.
function substituteAST(node, targetKey, replacement) {
  if (node.toString() === targetKey) return replacement;
  if (node instanceof DBinOp) {
    const newLeft = substituteAST(node.left, targetKey, replacement);
    const newRight = substituteAST(node.right, targetKey, replacement);
    if (newLeft === node.left && newRight === node.right) return node;
    return new DBinOp(node.opStr, newLeft, newRight);
  }
  if (node instanceof DConcat) {
    let changed = false;
    const newParts = node.parts.map(p => {
      const np = substituteAST(p, targetKey, replacement);
      if (np !== p) changed = true;
      return np;
    });
    return changed ? new DConcat(newParts) : node;
  }
  if (node instanceof DRepeat) {
    const newExpr = substituteAST(node.expr, targetKey, replacement);
    if (newExpr === node.expr) return node;
    return new DRepeat(newExpr, node.count);
  }
  if (node instanceof DProgram) {
    let changed = false;
    const newAssignments = node.assignments.map(a => {
      const newExpr = substituteAST(a.expr, targetKey, replacement);
      if (newExpr !== a.expr) { changed = true; return { ...a, expr: newExpr }; }
      return a;
    });
    const newFinal = substituteAST(node.finalExpr, targetKey, replacement);
    if (newFinal !== node.finalExpr) changed = true;
    return changed ? new DProgram(newAssignments, newFinal) : node;
  }
  return node;
}

// Evaluate a standalone Crux expression and return its pip values.
function evalExpr(code) {
  try {
    const result = golden.crux_interp(code);
    const mot = result.sections.at(-1);
    if (!mot?.values) return null;
    return mot.values.map(p => ({ step: p.step, timeScale: p.timeScale }));
  } catch { return null; }
}

// After hoisting, try to express variables in terms of each other.
// Detects transposition (aa * [N]) and retrograde (aa rev * [N]).
// Returns the number of inter-variable relationships found.
function findVariableRelationships(assignments) {
  // Evaluate each variable's expression to get pip values
  const evalMap = new Map();
  for (const assign of assignments) {
    const pips = evalExpr(assign.expr.toString());
    if (pips) evalMap.set(assign.name, pips);
  }

  let count = 0;

  for (let i = 1; i < assignments.length; i++) {
    const laterPips = evalMap.get(assignments[i].name);
    if (!laterPips || laterPips.length === 0) continue;

    for (let j = 0; j < i; j++) {
      const earlierPips = evalMap.get(assignments[j].name);
      if (!earlierPips || earlierPips.length === 0) continue;
      if (earlierPips.length !== laterPips.length) continue;

      const earlierName = assignments[j].name;

      // Check transposition: later = earlier + constant offset
      const offset = laterPips[0].step - earlierPips[0].step;
      if (offset !== 0) {
        let isTransposition = true;
        for (let k = 0; k < earlierPips.length; k++) {
          if (laterPips[k].step - earlierPips[k].step !== offset) { isTransposition = false; break; }
          if (Math.abs(laterPips[k].timeScale - earlierPips[k].timeScale) > 1e-10) { isTransposition = false; break; }
        }
        if (isTransposition) {
          assignments[i].expr = new DBinOp('*', new DRef(earlierName),
            new DLiteral([{ step: offset, timeScale: 1 }]));
          assignments[i].derivedFrom = earlierName;
          count++;
          break;
        }
      }

      // Check retrograde: later = reverse(earlier) + offset
      const retroOffset = laterPips[0].step - earlierPips[earlierPips.length - 1].step;
      let isRetrograde = true;
      for (let k = 0; k < earlierPips.length; k++) {
        const rev = earlierPips.length - 1 - k;
        if (laterPips[k].step - earlierPips[rev].step !== retroOffset) { isRetrograde = false; break; }
        if (Math.abs(laterPips[k].timeScale - earlierPips[rev].timeScale) > 1e-10) { isRetrograde = false; break; }
      }
      if (isRetrograde) {
        assignments[i].expr = retrograde(new DRef(earlierName), retroOffset);
        assignments[i].derivedFrom = earlierName;
        count++;
        break;
      }
    }
  }

  return count;
}

// Attempt to hoist repeated sub-expressions into variables, then
// look for inter-variable relationships (transposition, retrograde).
// Returns {code, score, kind} or null if no hoisting was beneficial.
//
// Selection criterion: structural value = occurrences × expression length.
// This prioritizes naming motifs that appear many times and/or are
// non-trivial expressions, regardless of whether it saves characters.
function attemptHoist(node, targetPips, baseKind) {
  const assignments = [];
  let currentNode = node;
  let varIndex = 0;

  while (true) {
    const freqs = collectSubExpressions(currentNode);
    let bestKey = null;
    let bestValue = 0;
    let bestNode = null;
    let bestCount = 0;

    for (const [key, { count, node: exprNode }] of freqs) {
      if (count < 2) continue;
      // Structural value: how much repetition does naming this reveal?
      // More occurrences and longer expressions = more structure exposed.
      const value = count * key.length;
      if (value > bestValue) {
        bestValue = value;
        bestKey = key;
        bestNode = exprNode;
        bestCount = count;
      }
    }

    if (!bestKey) break;

    const name = generateVarName(varIndex);
    varIndex++;
    currentNode = substituteAST(currentNode, bestKey, new DRef(name));
    assignments.push({ name, expr: bestNode, uses: bestCount });
  }

  if (assignments.length === 0) return null;

  // Snapshot the hoisted-only version before trying relationships.
  const hoistOnlyAssignments = assignments.map(a => ({ ...a }));

  // Phase 2: try to express variables in terms of each other.
  // This reveals structural relationships between motifs.
  const relationships = findVariableRelationships(assignments);

  let program = new DProgram(assignments, currentNode);
  let code = program.toString();

  // Verify the full program round-trips correctly
  if (!verify(code, targetPips)) {
    if (relationships > 0) {
      // Relationship rewrites broke verification — fall back to hoist-only.
      const fallback = new DProgram(hoistOnlyAssignments, currentNode);
      const fallbackCode = fallback.toString();
      if (!verify(fallbackCode, targetPips)) return null;
      return {
        code: fallbackCode,
        score: scoreHoisted(fallbackCode, targetPips, hoistOnlyAssignments, 0),
        kind: baseKind,
      };
    }
    return null;
  }

  return {
    code,
    score: scoreHoisted(code, targetPips, assignments, relationships),
    kind: baseKind,
  };
}


// ============================================================================
// Discoverers (Phase 2)
// ============================================================================
// Discoverers operate on step-only pips (all ts=1). Rhythm is handled
// separately via factoring and joined again with "." in the main discover() flow.

function discoverRanges(pips, features) {
  const candidates = [];

  // Check if full sequence is a single range (all deltas = +1 or all = -1)
  if (features.deltas.length > 0) {
    const allSame = features.deltas.every(d => d === features.deltas[0]);
    if (allSame && (features.deltas[0] === 1 || features.deltas[0] === -1)) {
      candidates.push({
        node: new DRange(pips[0].step, pips[pips.length - 1].step),
        kind: 'range',
      });
    }
  }

  // Check for sub-ranges within progressions (delta = ±1, length >= 3)
  // Only if the full sequence isn't already a single range
  if (candidates.length === 0 && features.progressions.length > 0) {
    const unitRuns = features.progressions.filter(
      r => (r.delta === 1 || r.delta === -1) && r.length >= 3
    );
    // Only emit sub-range candidates if they cover a meaningful portion
    if (unitRuns.length > 0) {
      const parts = buildSegmentedCandidate(pips, unitRuns, (run) => {
        return new DRange(run.startVal, run.endVal);
      });
      if (parts && parts.length < pips.length) {
        candidates.push({
          node: parts.length === 1 ? parts[0] : new DConcat(parts),
          kind: 'range-segments',
        });
      }
    }
  }

  return candidates;
}

function discoverRepeats(pips, features) {
  const candidates = [];
  if (features.repeats.length === 0) return candidates;

  // Prefer the smallest period with an exact (non-truncated) repeat
  const exactRepeats = features.repeats.filter(r => !r.isTruncated && r.count >= 2);
  const truncatedRepeats = features.repeats.filter(r => r.isTruncated && r.count >= 2);

  for (const rep of exactRepeats) {
    const patternPips = pips.slice(0, rep.period);
    candidates.push({
      node: new DRepeat(new DLiteral(patternPips), rep.count),
      kind: 'repeat',
    });
  }

  // Truncated: full repeats + literal remainder
  for (const rep of truncatedRepeats) {
    const patternPips = pips.slice(0, rep.period);
    const remainderPips = pips.slice(rep.count * rep.period);
    candidates.push({
      node: new DConcat([
        new DRepeat(new DLiteral(patternPips), rep.count),
        new DLiteral(remainderPips),
      ]),
      kind: 'repeat-truncated',
    });
  }

  return candidates;
}

function discoverProgressions(pips, features) {
  const candidates = [];

  // Check for constant-value sequences (delta=0)
  if (features.deltas.length > 0 && features.deltas.every(d => d === 0)) {
    if (pips.length >= 2) {
      candidates.push({
        node: new DRepeat(new DLiteral([pips[0]]), pips.length),
        kind: 'constant-repeat',
      });
    }
  }

  // Check for non-unit arithmetic progressions covering the full sequence
  for (const run of features.progressions) {
    if (run.start !== 0 || run.end !== pips.length - 1) continue;
    if (run.delta === 1 || run.delta === -1 || run.delta === 0) continue;
    const count = run.length;
    const rangeEnd = count - 1;

    if (run.startVal === 0) {
      candidates.push({
        node: new DBinOp('^', new DRange(0, rangeEnd), new DLiteral([{ step: run.delta, timeScale: 1 }])),
        kind: 'progression',
      });
    } else {
      const scaled = new DBinOp('^', new DRange(0, rangeEnd), new DLiteral([{ step: run.delta, timeScale: 1 }]));
      candidates.push({
        node: new DBinOp('*', scaled, new DLiteral([{ step: run.startVal, timeScale: 1 }])),
        kind: 'progression',
      });
    }
  }

  // Sub-sequence progressions: build segmented candidate
  const nonUnitRuns = features.progressions.filter(
    r => r.delta !== 1 && r.delta !== -1 && r.delta !== 0 && r.length >= 3
  );
  if (nonUnitRuns.length > 0) {
    const parts = buildSegmentedCandidate(pips, nonUnitRuns, (run) => {
      const count = run.length;
      const rangeEnd = count - 1;
      if (run.startVal === 0) {
        return new DBinOp('^', new DRange(0, rangeEnd), new DLiteral([{ step: run.delta, timeScale: 1 }]));
      } else {
        const scaled = new DBinOp('^', new DRange(0, rangeEnd), new DLiteral([{ step: run.delta, timeScale: 1 }]));
        return new DBinOp('*', scaled, new DLiteral([{ step: run.startVal, timeScale: 1 }]));
      }
    });
    if (parts && parts.length < pips.length) {
      candidates.push({
        node: parts.length === 1 ? parts[0] : new DConcat(parts),
        kind: 'progression-segments',
      });
    }
  }

  return candidates;
}

// Helper: given runs that cover portions of pips, build a DConcat
// filling gaps with DLiteral. runNodeFn(run) returns the AST for that run.
function buildSegmentedCandidate(pips, runs, runNodeFn) {
  // Sort runs by start position
  const sorted = [...runs].sort((a, b) => a.start - b.start);

  // Remove overlapping runs (keep the longer one)
  const filtered = [];
  for (const run of sorted) {
    if (filtered.length === 0) {
      filtered.push(run);
    } else {
      const prev = filtered[filtered.length - 1];
      if (run.start <= prev.end) {
        // Overlap: keep the longer one
        if (run.length > prev.length) {
          filtered[filtered.length - 1] = run;
        }
      } else {
        filtered.push(run);
      }
    }
  }

  const parts = [];
  let cursor = 0;

  for (const run of filtered) {
    // Gap before this run
    if (run.start > cursor) {
      parts.push(new DLiteral(pips.slice(cursor, run.start)));
    }
    parts.push(runNodeFn(run));
    cursor = run.end + 1;
  }

  // Trailing gap
  if (cursor < pips.length) {
    parts.push(new DLiteral(pips.slice(cursor)));
  }

  return parts;
}

// ============================================================================
// Kernel Discovery
// ============================================================================
// Finds a short motif (the "kernel") and shows how the surface derives from
// transformations of it. Reveals thematic self-similarity — the generative
// heart of the material — even when the resulting program is longer than the literal.

const MIN_KERNEL_LEN = 3;
const MAX_KERNEL_LEN_CAP = 8;
const MAX_KERNEL_CANDIDATES = 50;
const MIN_KERNEL_COVERAGE = 0.4;
const KERNEL_TRANSFORM_COUNT = 3; // identity, transposition, retrograde (phase 1)

// Interval profile: the sequence of step deltas between adjacent pips.
// Two subsequences with the same profile are the same kernel modulo transposition.
function intervalProfile(pips) {
  const profile = [];
  for (let i = 1; i < pips.length; i++) {
    profile.push(pips[i].step - pips[i - 1].step);
  }
  return profile.join(',');
}

// Generate candidate kernels from the surface. Deduplicates by interval profile
// and weights toward earlier positions (the generating motif often appears first)
// and shorter lengths (more parsimonious).
function generateKernelCandidates(pips) {
  const maxLen = Math.min(MAX_KERNEL_LEN_CAP, Math.floor(pips.length / 2));
  if (maxLen < MIN_KERNEL_LEN) return [];

  const seen = new Map(); // intervalProfile -> true
  const candidates = [];

  for (let len = MIN_KERNEL_LEN; len <= maxLen; len++) {
    for (let start = 0; start <= pips.length - len; start++) {
      const sub = pips.slice(start, start + len);
      const profile = intervalProfile(sub);

      if (!seen.has(profile)) {
        seen.set(profile, true);
        // Weight: prefer earlier positions and shorter kernels
        const positionWeight = 1 / (1 + start);
        const parsimonyWeight = 1 / len;
        const weight = positionWeight * 0.7 + parsimonyWeight * 0.3;
        candidates.push({ pips: sub, startIndex: start, length: len, weight });
      }
    }
  }

  candidates.sort((a, b) => b.weight - a.weight);
  return candidates.slice(0, MAX_KERNEL_CANDIDATES);
}

// --- Transformation Matchers ---
// Each takes kernel K and target T (same length, step-only),
// returns {transform, params, buildAST(kernelRef)} or null.

function matchIdentity(K, T) {
  for (let i = 0; i < K.length; i++) {
    if (K[i].step !== T[i].step) return null;
  }
  return {
    transform: 'identity',
    params: {},
    buildAST: (ref) => ref,
  };
}

function matchTransposition(K, T) {
  const offset = T[0].step - K[0].step;
  if (offset === 0) return null; // that's identity
  for (let i = 1; i < K.length; i++) {
    if (T[i].step - K[i].step !== offset) return null;
  }
  return {
    transform: 'transposition',
    params: { offset },
    buildAST: (ref) => new DBinOp('*', ref, new DLiteral([{ step: offset, timeScale: 1 }])),
  };
}

function matchRetrograde(K, T) {
  const n = K.length;
  const offset = T[0].step - K[n - 1].step;
  for (let i = 0; i < n; i++) {
    if (T[i].step - K[n - 1 - i].step !== offset) return null;
  }
  return {
    transform: 'retrograde',
    params: { offset },
    buildAST: (ref) => retrograde(ref, offset),
  };
}

// Try all matchers in priority order, return first match.
function matchWindow(kernel, window) {
  return matchIdentity(kernel, window)
      || matchTransposition(kernel, window)
      || matchRetrograde(kernel, window)
      || null;
}

// Scan the surface for all windows that match the kernel under some transformation.
function findKernelMatches(kernel, surface) {
  const kLen = kernel.length;
  const matches = [];

  for (let i = 0; i <= surface.length - kLen; i++) {
    const window = surface.slice(i, i + kLen);
    const m = matchWindow(kernel, window);
    if (m) {
      matches.push({ start: i, end: i + kLen - 1, ...m });
    }
  }

  return matches;
}

// Greedy non-overlapping selection. Pick earliest match first among those
// at the best quality tier, mark pips as covered, repeat.
function selectCoverage(matches, surfaceLen) {
  // Sort by start position (prefer earlier matches for stable coverage)
  const sorted = [...matches].sort((a, b) => a.start - b.start);

  const covered = new Uint8Array(surfaceLen);
  const selected = [];

  for (const m of sorted) {
    let overlaps = false;
    for (let i = m.start; i <= m.end; i++) {
      if (covered[i]) { overlaps = true; break; }
    }
    if (overlaps) continue;

    for (let i = m.start; i <= m.end; i++) covered[i] = 1;
    selected.push(m);
  }

  const coveredCount = covered.reduce((sum, v) => sum + v, 0);
  return { selected, coverage: coveredCount / surfaceLen };
}

// Score a kernel candidate. Coverage dominates, structure rewards named variables,
// parsimony rewards shorter kernels, diversity rewards varied transforms.
function scoreKernel(coverage, kernelLength, uniqueTransforms, namedVarCount, surfaceLength) {
  const coverageScore = coverage;
  const parsimonyScore = 1 - (kernelLength / surfaceLength);
  const diversityScore = uniqueTransforms / KERNEL_TRANSFORM_COUNT;
  const structureScore = namedVarCount * 0.15;

  const total = coverageScore * 0.50
              + parsimonyScore * 0.10
              + diversityScore * 0.10
              + structureScore * 0.30;

  return { coverage: coverageScore, parsimony: parsimonyScore,
           diversity: diversityScore, structure: structureScore, total };
}

// Build a DProgram from the kernel, selected matches, and surface.
function buildKernelProgram(kernel, selected, surface) {
  const kernelName = 'nug';
  const kernelRef = new DRef(kernelName);
  const assignments = [];

  // First assignment: the kernel itself
  assignments.push({ name: kernelName, expr: new DLiteral(kernel) });

  // Group matches by transform signature (same transform+params = same variable)
  const groups = new Map();
  for (const m of selected) {
    const sig = m.transform + ':' + JSON.stringify(m.params);
    if (!groups.has(sig)) groups.set(sig, { matches: [], buildAST: m.buildAST, transform: m.transform });
    groups.get(sig).matches.push(m);
  }

  // Create a named variable for each non-identity group
  let varIndex = 0;
  const matchToRef = new Map();

  for (const [sig, group] of groups) {
    if (group.transform === 'identity') {
      for (const m of group.matches) matchToRef.set(m, kernelRef);
      continue;
    }

    const varName = generateVarName(varIndex++);
    const expr = group.buildAST(kernelRef);
    assignments.push({ name: varName, expr });

    const ref = new DRef(varName);
    for (const m of group.matches) matchToRef.set(m, ref);
  }

  // Build final expression: refs in surface order, with literal gaps
  const sortedMatches = [...selected].sort((a, b) => a.start - b.start);
  const parts = [];
  let cursor = 0;

  for (const m of sortedMatches) {
    if (m.start > cursor) {
      parts.push(new DLiteral(surface.slice(cursor, m.start)));
    }
    parts.push(matchToRef.get(m));
    cursor = m.end + 1;
  }

  if (cursor < surface.length) {
    parts.push(new DLiteral(surface.slice(cursor)));
  }

  const finalExpr = parts.length === 1 ? parts[0] : new DConcat(parts);
  return new DProgram(assignments, finalExpr);
}

// Main kernel discoverer. Called from discoverSteps().
function discoverKernels(pips, features) {
  const candidates = [];
  if (pips.length < 6) return candidates; // too short for kernel analysis

  const kernelCandidates = generateKernelCandidates(pips);

  for (const kc of kernelCandidates) {
    const matches = findKernelMatches(kc.pips, pips);
    if (matches.length < 2) continue; // need at least 2 occurrences

    const { selected, coverage } = selectCoverage(matches, pips.length);
    if (coverage < MIN_KERNEL_COVERAGE) continue;

    // Count unique transform types and named variables
    const uniqueTransforms = new Set(selected.map(m => m.transform)).size;
    const transformGroups = new Set(selected.map(m =>
      m.transform + ':' + JSON.stringify(m.params)));
    const hasIdentity = selected.some(m => m.transform === 'identity');
    // Named vars = kernel + non-identity groups
    const namedVarCount = 1 + (transformGroups.size - (hasIdentity ? 1 : 0));

    const kernelScore = scoreKernel(
      coverage, kc.length, uniqueTransforms, namedVarCount, pips.length);

    const program = buildKernelProgram(kc.pips, selected, pips);

    candidates.push({
      node: program,
      kind: 'kernel',
      kernelScore,
    });
  }

  // Sort by kernel score descending, return top 3
  candidates.sort((a, b) => b.kernelScore.total - a.kernelScore.total);
  return candidates.slice(0, 3);
}


// Run all step-only discoverers on a pip sequence.
function discoverSteps(pips, features) {
  const candidates = [];
  candidates.push(...discoverRanges(pips, features));
  candidates.push(...discoverRepeats(pips, features));
  candidates.push(...discoverProgressions(pips, features));
  candidates.push(...discoverKernels(pips, features));
  return candidates;
}

function discover(pips, features) {
  const candidates = [];

  // Always include the literal as a baseline (with original timeScales)
  candidates.push({ node: new DLiteral(pips), kind: 'literal' });

  if (allTsOne(pips)) {
    // All timeScales are 1: run discoverers directly, no factoring needed
    candidates.push(...discoverSteps(pips, features));
  } else {
    // Mixed timeScales: factor rhythm out, decompose steps, join them with "."
    const stepPips = stripRhythm(pips);
    const rhythm = extractRhythm(pips);
    const stepFeatures = analyze(stepPips);

    // Discover on step-only sequence
    const stepCandidates = discoverSteps(stepPips, stepFeatures);

    // Build rhythm expression
    const rhythmExpr = buildRhythmExpr(rhythm);

    // For each step decomposition, join the rhythm
    for (const sc of stepCandidates) {
      if (sc.node instanceof DProgram) {
        // DProgram can't be wrapped in DBinOp — add rhythm as a named
        // assignment and join it only to the final expression.
        const rhythmAssign = { name: 'rhythm', expr: rhythmExpr };
        const newFinal = new DBinOp('.', sc.node.finalExpr, new DRef('rhythm'));
        const newProgram = new DProgram(
          [...sc.node.assignments, rhythmAssign],
          newFinal
        );
        candidates.push({
          node: newProgram,
          kind: sc.kind + '+rhythm',
          kernelScore: sc.kernelScore,
        });
      } else {
        candidates.push({
          node: new DBinOp('.', sc.node, rhythmExpr),
          kind: sc.kind + '+rhythm',
        });
      }
    }

    // Also try: step literal . compressed-rhythm (if rhythm compresses well)
    // This separates rhythm even when steps don't compress,
    // which can still be a win if the rhythm mask is very compact.
    const rhythmCompressed = compressRhythm(rhythm);
    if (rhythmCompressed) {
      const rhythmStr = rhythmCompressed.toString();
      const fullMaskStr = new DRhythmMask(rhythm).toString();
      // Only emit if the compressed rhythm is shorter than the full mask
      if (rhythmStr.length < fullMaskStr.length) {
        candidates.push({
          node: new DBinOp('.', new DLiteral(stepPips), rhythmCompressed),
          kind: 'rhythm-factor',
        });
      }
    }

    // Also run discoverers on original pips (with timeScales) for repeat detection.
    // A sequence like [0|/2, 3|/2, 0|/2, 3|/2] repeats including its rhythm.
    candidates.push(...discoverRepeats(pips, features));
  }

  return candidates;
}


// ============================================================================
// Assembler (Phase 3)
// ============================================================================

function verify(code, targetPips) {
  try {
    const result = golden.crux_interp(code);
    const lastSection = result.sections[result.sections.length - 1];
    if (!lastSection || !lastSection.values) return false;
    const actual = lastSection.values;
    if (actual.length !== targetPips.length) return false;
    for (let i = 0; i < actual.length; i++) {
      if (actual[i].step !== targetPips[i].step) return false;
      if (Math.abs(actual[i].timeScale - targetPips[i].timeScale) > 1e-10) return false;
    }
    return true;
  } catch (e) {
    return false;
  }
}

// Measure compression of the step portion only (exclude the rhythm).
function compressionOf(code, targetPips) {
  const jIndex = Math.max(code.lastIndexOf(' . <'), code.lastIndexOf(' . rhythm'));
  let codeLen, baseLen;
  if (jIndex !== -1) {
    codeLen = code.substring(0, jIndex).length;
    baseLen = new DLiteral(stripRhythm(targetPips)).toString().length;
  } else {
    codeLen = code.length;
    baseLen = new DLiteral(targetPips).toString().length;
  }
  return 1 - (codeLen / baseLen);
}

// Score a candidate without hoisting.
function score(code, targetPips) {
  const compression = compressionOf(code, targetPips);
  return {
    compression,
    structure: 0,
    total: compression,
  };
}

// Score a hoisted candidate. Structure dominates: each named variable
// reveals a reusable motif, and each additional use of that variable
// reveals repetition. This matters more than character savings.
//
// Inter-variable relationships (transposition, retrograde) are the
// highest-value structural insight — they show how motifs transform
// into each other. These are rewarded heavily.
function scoreHoisted(code, targetPips, assignments, relationships = 0) {
  const compression = compressionOf(code, targetPips);

  // Structure score: reward naming motifs and their reuse.
  // Base credit for extracting a variable (0.15), plus credit for
  // each additional use beyond the first two (the minimum for hoisting).
  let structure = 0;
  for (const { uses } of assignments) {
    structure += 0.15;                         // named a motif
    structure += (uses - 2) * 0.05;            // extra reuses beyond the pair
  }

  // Inter-variable relationships: a variable expressed as a transformation
  // of another variable is a major structural insight (e.g., ac = aa * [-2]
  // says "this motif is a transposition of that motif"). Reward heavily.
  structure += relationships * 0.40;

  return {
    compression,
    structure,
    total: compression + structure,
  };
}

function assemble(targetPips, candidates) {
  const results = [];

  for (const candidate of candidates) {
    const { node, kind } = candidate;
    const code = node.toString();
    if (verify(code, targetPips)) {
      let finalCode = code;
      let finalScore = score(code, targetPips);
      let finalKind = kind;

      if (kind.startsWith('kernel') && candidate.kernelScore) {
        // Kernel programs have their own variable structure — skip hoisting.
        // Use kernel-specific scoring that rewards coverage and structure.
        finalScore = {
          compression: compressionOf(code, targetPips),
          ...candidate.kernelScore,
        };
      } else if (kind !== 'literal') {
        // Attempt variable hoisting for non-literal, non-kernel candidates
        const hoisted = attemptHoist(node, targetPips, kind);
        if (hoisted) {
          finalCode = hoisted.code;
          finalScore = hoisted.score;
          finalKind = hoisted.kind;
        }
      }

      results.push({
        code: finalCode,
        score: finalScore,
        kind: finalKind,
      });
    }
  }

  // Sort by total score descending (higher compression = better)
  results.sort((a, b) => b.score.total - a.score.total);

  // Deduplicate by code string
  const seen = new Set();
  const deduped = results.filter(r => {
    if (seen.has(r.code)) return false;
    seen.add(r.code);
    return true;
  });

  // Extract rhythm masks into a named `rhythm` variable for readability.
  // This makes it easier to compare compressed code with the flattened literal
  // because both share the same `rhythm` reference.
  for (const result of deduped) {
    if (result.kind === 'literal') continue;
    if (result.kind.startsWith('kernel')) continue; // kernel programs handle rhythm internally
    const lines = result.code.split('\n');
    const lastLine = lines[lines.length - 1];
    const jIdx = lastLine.lastIndexOf(' . <');
    if (jIdx === -1) continue;

    const stepPart = lastLine.substring(0, jIdx);
    const rhythmPart = lastLine.substring(jIdx + 3);

    lines[lines.length - 1] = `rhythm = ${rhythmPart}`;
    lines.push(`${stepPart} . rhythm`);
    const newCode = lines.join('\n');

    if (verify(newCode, targetPips)) {
      result.code = newCode;
    }
  }

  return { candidates: deduped };
}


// ============================================================================
// Public API
// ============================================================================

function normalizePips(input) {
  if (typeof input === 'string') {
    const result = golden.crux_interp(input);
    const lastSection = result.sections[result.sections.length - 1];
    if (!lastSection || !lastSection.values) return [];
    return lastSection.values.map(p => ({ step: p.step, timeScale: p.timeScale }));
  }
  if (Array.isArray(input)) {
    return input.map(p => ({ step: p.step, timeScale: p.timeScale ?? 1 }));
  }
  return [];
}

golden.decompose = function (input, options = {}) {
  const pips = normalizePips(input);
  if (pips.length === 0) return { candidates: [] };

  // Single-pip: not worth decomposing
  if (pips.length === 1) {
    const lit = new DLiteral(pips);
    return {
      candidates: [{ code: lit.toString(), score: { compression: 0, total: 0 }, kind: 'literal' }],
    };
  }

  const features = analyze(pips);
  const candidates = discover(pips, features);
  return assemble(pips, candidates);
};


// === Fold view ===
// --- src/fold/trace.js ---
(function () {
// Crux trace: where each output pip came from.
//
//   golden.crux_trace(source) -> the crux_interp result, plus for each pip an
//   `origin`: the outermost frame of a linked list of frames (frame.next is the
//   next inner frame, the last one is the literal). golden.crux_trace_frames(pip)
//   returns the frames as an array, innermost first.
//
// Frames:
//   { kind: 'lit', pos, step, ts, tag }              the literal pip (pos is null and
//                                                     external is true for a pip
//                                                     from the host's seedEnv)
//   { kind: 'ref', name, use, index, pos }           passed through definition `name`;
//                                                     a call of a user operator (14.0)
//                                                     is such a use, with `call: true`
//                                                     and the place of the call
//   { kind: 'op', op, app, copy, index, arg, exact } passed through an operator
//                                                     (a fill frame can also carry `cut`)
//
// An elision (A <> B, in development) is an exact operator whose op is the
// token as written. Each of its frames has `elision`, the decision of that
// evaluation (shared by the frames of one app): { token, width, optional,
// joined, shared, leftCount, rightCount, mismatch, pos, end }. A pip that both
// sides share has `shared: true`, its left path as `next` (copy 0, index in
// A) and its right path in `branches`: [{ copy: 1, index, next }], index in
// B. A third join that shares the note again adds a frame of its own, so the
// branches of the earlier join stay below it. golden.crux_trace_frames follows
// `next` only, as before; golden.crux_trace_paths follows the branches too.
// The result of crux_trace lists every decision in `elisions`, in the order
// of evaluation, also one whose join made no pips ([] <?> []). A named
// elision (<Tail>, 14.1) has `witness`: { name, pos, count, use }, the
// evidence for the join. Its pips are not in the output, so it adds no path.
//
// `use` is unique to one evaluation of one reference. `app` is unique to one
// evaluation of one operator. `index` is the pip's position in the operand (op)
// or in the definition's value (ref). `pos` values are offsets in the source
// as given. Op frames can also carry `reverse` (fan copy played backwards),
// `kept` (non-exact operator passed this pip through unchanged) and `out`
// (non-exact operator: the pip's step and timeScale after the operator).
//
// `next` follows the left operand. The frame of `*`, `^` and `.` also has
// `right`: { origin, index, arg }, the origin of the right-hand pip that applied
// and its index in the right mot. `arg` is the value of that pip, `right` is
// where it came from, so in `zz * toon` each note reaches `zz` by `next` and
// `toon` by `right.origin`. `right.arg` is the value of the left-hand pip, the
// same frame seen from the right (16.1.3; not in the join of a rhythm and
// pitches). No function here follows `right`; the metrics do (metrics.js). There is none when the
// right-hand pip has no origin, or when a `.` splits the left pip.
// The operators inside an `@` entry add no frames; the pips of an entry are new
// pips to the `@` frame. A new pip of `@` that took the place of one operand pip also has `from`:
// { origin, index, part, parts }, the operand pip's origin and index, and the
// new pip's place in the run of pips that replaced it (see markReplaced).
//
// The trace works by wrapping the evaluator's methods for the length of one
// call. crux_interp is not changed and does no extra work. Pips that the
// evaluator shares between uses are never changed: a frame is added to a copy.
const EXACT = { FollowedBy: ',', Elision: '<>', Mul: '*', Expand: '^', RepeatByCount: ':', FillOp: ':', Dot: '.', MotTimeScaleOp: '||', PickOp: 'p' };
const GENERIC = {
  DotJam: '.j', DotExpand: '.^', RotateOp: '~', DotRotate: '.~', Steps: 's', DotSteps: '.s',
  Lens: 'l', DotLens: '.l', DotZip: '.,', ZipInfix: 'z',
  FoldOp: 'f', DisplaceOp: '>>', Subdivide: '/', TieOp: 't',
  AtIndexOp: '@', DropTransform: '\\', DotsPost: '...', BoundaryShift: 'd',
};

let T = null; // trace state while a trace runs

function isMotLike(v) {
  return v != null && typeof v === 'object' && Array.isArray(v.values);
}

// A copy with the hidden marks of rhythm mots (index.js: clonePip).
function clonePip(p, origin) {
  const q = golden._cruxInternals.clonePip(p);
  q.origin = origin;
  return q;
}

// A rest that placement added (12.0), as an operator passed it on: a copy
// with no origin that is still marked.
function padRestOf(p) {
  if (p.padRest && !p.origin) return p;
  const q = golden._cruxInternals.clonePip(p);
  delete q.origin;
  q.padRest = true;
  return q;
}

function withValues(mot, values) {
  const m = Object.assign(Object.create(Object.getPrototypeOf(mot)), mot);
  m.values = values;
  return m;
}

function mapPos(pos) {
  if (typeof pos !== 'number') return null;
  return T.positionMap && T.positionMap[pos] != null ? T.positionMap[pos] : pos;
}

// node: the AST node that made the pip, when known. A pip written in a
// binding of the host's seedEnv has no place in the traced source.
function litFrame(p, node = null) {
  if (T.external && (T.external.has(p) || (node && T.external.has(node)))) {
    return { kind: 'lit', pos: null, external: true, step: p.step, ts: p.timeScale, tag: p.tag ?? null, next: null };
  }
  return { kind: 'lit', pos: mapPos(p.sourcePos), step: p.step, ts: p.timeScale, tag: p.tag ?? null, next: null };
}

// Every object reachable from the bindings of a seedEnv: their ASTs and the
// pips of their values (14.0).
function externalObjects(seedEnv) {
  const seen = new WeakSet();
  const walk = node => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node instanceof Map || node instanceof Set) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    for (const k of Object.keys(node)) walk(node[k]);
  };
  for (const [name, value] of seedEnv) if (typeof name === 'string') walk(value);
  return seen;
}

function originOf(p) {
  return p && p.origin ? p.origin : null;
}

// The right side of `*`, `^` and `.`: where the pip that moved this copy came
// from, and its index there. x is the left-hand pip: `right.arg` is its value,
// as `arg` is the value of y. Nothing for a pip with no origin.
function rightOf(y, index, x) {
  const origin = originOf(y);
  if (!origin) return null;
  return { right: { origin, index, ...(x ? { arg: { step: x.step, ts: Math.abs(x.timeScale) } } : null) } };
}

function motChildren(cap) {
  return cap.filter(isMotLike);
}

// Exact operators: output pip k comes from operand pip srcs[k].
function exactMap(name, node, out, cap) {
  const kids = motChildren(cap);
  const n = out.values.length;
  const app = ++T.app;
  const op = name === 'Elision' ? node.token : EXACT[name];
  const res = new Array(n);
  const put = (k, src, extra) => {
    // A rest that placement added (12.0) has no origin, and keeps none.
    if (src.padRest) { res[k] = padRestOf(out.values[k]); return; }
    res[k] = clonePip(out.values[k], { kind: 'op', op, app, exact: true, ...extra, next: originOf(src) });
  };
  // A join of a rhythm and pitches (rhythm mots): the evaluator says where
  // each note came from.
  if ((name === 'Dot' || name === 'Mul') && out.values.some(p => p._from)) return rhythmMap(op, app, out, kids);
  if (name === 'FollowedBy') {
    const [a, b] = kids;
    if (!a || !b || a.values.length + b.values.length !== n) return null;
    a.values.forEach((p, i) => put(i, p, { copy: 0, index: i, arg: null }));
    b.values.forEach((p, i) => put(a.values.length + i, p, { copy: 1, index: i, arg: null }));
    return res;
  }
  if (name === 'Elision') return elisionMap(out, kids, put, res);
  if (name === 'Mul' || name === 'Expand') {
    const [x0, y, ...more] = kids;
    if (!x0 || !y) return null;
    let k = 0, extra = 0;
    for (let c = 0; c < y.values.length; c++) {
      const yi = y.values[c];
      const reverse = yi.timeScale < 0;
      const absTs = Math.abs(yi.timeScale);
      let base = x0;
      if (name === 'Mul' && yi.step === 0 && absTs === 1 && !yi.tag) base = more[extra++];
      if (!base) return null;
      const m = base.values.length;
      for (let j = 0; j < m; j++) {
        if (k >= n) return null;
        const index = reverse ? m - 1 - j : j;
        put(k++, base.values[index], { copy: c, index, arg: { step: yi.step, ts: absTs }, reverse, ...rightOf(yi, c, base.values[index]) });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'PickOp') {
    // Output pip k is the pip of x at the index that I[k] names. A rest made
    // from I has no operand pip: a frame with exact: false, like other new pips.
    const [x, y] = kids;
    if (!x || !y) return null;
    const pickIndex = golden._cruxInternals.pickIndex;
    let k = 0;
    for (const r of y.values) {
      const index = pickIndex(r, x.values.length);
      if (index === -1) continue;
      if (k >= n) return null;
      if (index === null) {
        const p = out.values[k];
        res[k++] = clonePip(p, {
          kind: 'op', op, app, exact: false, kept: false, copy: 0, index: -1, arg: null,
          out: { step: p.step, ts: p.timeScale }, next: null,
        });
      } else {
        put(k++, x.values[index], { copy: 0, index, arg: { step: 0, ts: Math.abs(r.timeScale) } });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'RepeatByCount') {
    const [x] = kids;
    const m = x ? x.values.length : 0;
    if (!m || n % m !== 0) return null;
    for (let k = 0; k < n; k++) put(k, x.values[k % m], { copy: Math.floor(k / m), index: k % m, arg: null });
    return res;
  }
  if (name === 'FillOp') {
    // A fill (12.0) is a repeat whose last pass can be cut. Its passes are the
    // last evaluations of X. The pip that the cut shortened has `cut` on its
    // frame, and arg.ts is its new time over its old time.
    const passes = out.fillPasses ?? 0;
    if (passes > kids.length) return null;
    const runs = kids.slice(kids.length - passes);
    let k = 0;
    for (let c = 0; c < runs.length; c++) {
      for (let j = 0; j < runs[c].values.length && k < n; j++) {
        const src = runs[c].values[j];
        const ts = src.timeScale ? out.values[k].timeScale / src.timeScale : 1;
        put(k++, src, { copy: c, index: j, arg: { step: 0, ts }, ...(ts !== 1 ? { cut: true } : {}) });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'Dot' && kids[0] && kids[0].values.length !== n) return dotSplitMap(node, out, kids, app);
  if (name === 'Dot' || name === 'MotTimeScaleOp') {
    const [x] = kids;
    if (!x || x.values.length !== n) return null;
    const right = name === 'Dot' ? cogRight(node, x, out, kids.slice(1)) : null;
    for (let k = 0; k < n; k++) {
      const a = x.values[k], b = out.values[k];
      const ts = a.timeScale ? b.timeScale / a.timeScale : 1;
      const arg = name === 'Dot' ? { step: b.step - a.step, ts } : { step: 0, ts };
      put(k, a, { copy: 0, index: k, arg, ...(right ? rightOf(right[k % right.length], k % right.length, a) : null) });
    }
    return res;
  }
  return null;
}

// The join of a rhythm and pitches: P . R, R . P and the fan R * P. Each
// output pip has _from: { pitch, act, take } (index.js: attackFromSlot).
// `next` leads to the pitch, and `right` to the act. `act` is the letter.
// A pitch that one x took alone gives an exact frame. A pitch that an x and
// its o acts play several times gives each of them the frame of a split, as
// X . [[0, 0]] does: not exact, `out`, and `from` with the part and the number
// of parts. A rest of the rhythm is a new pip, and `next` leads to its act.
function rhythmMap(op, app, out, kids) {
  const find = pip => {
    for (const m of kids) {
      const i = m.values.indexOf(pip);
      if (i >= 0) return i;
    }
    return -1;
  };
  const parts = new Map();
  for (const p of out.values) {
    const take = p._from && p._from.take;
    if (take) parts.set(take, (parts.get(take) || 0) + 1);
  }
  const seen = new Map();
  return out.values.map(p => {
    const f = p._from || {};
    const act = f.act ? { act: f.act.tag, ...rightOf(f.act, find(f.act)) } : null;
    if (!f.pitch) {
      return clonePip(p, {
        kind: 'op', op, app, exact: false, bon: true, kept: false, copy: 0, index: -1, arg: null,
        out: { step: p.step, ts: p.timeScale }, ...act, next: originOf(f.act),
      });
    }
    const index = find(f.pitch);
    const next = originOf(f.pitch);
    const n = parts.get(f.take) || 1;
    if (n === 1) {
      const ts = f.pitch.timeScale ? p.timeScale / Math.abs(f.pitch.timeScale) : 1;
      return clonePip(p, { kind: 'op', op, app, exact: true, bon: true, copy: 0, index, arg: { step: p.step - f.pitch.step, ts }, ...act, next });
    }
    const part = seen.get(f.take) || 0;
    seen.set(f.take, part + 1);
    return clonePip(p, {
      kind: 'op', op, app, exact: false, bon: true, kept: false, copy: 0, index, arg: null,
      out: { step: p.step, ts: p.timeScale }, ...act, next,
      from: { origin: next, index, part, parts: n },
    });
  });
}

// The right-hand pips of a Dot that splits no pips: output pip k takes pip k
// mod their number. Dot evaluates an operator expression whole (one mot), and
// a mot literal entry by entry (one mot each, of which it takes the first
// pip). It also reads a name for a literal in that way, past the reference, so
// the use of the name is added here. Null when the pips do not give the steps
// of the output.
function cogRight(node, x, out, ys) {
  const I = golden._cruxInternals;
  const firsts = ys.map(m => m.values[0]);
  const fits = pips => pips.length > 0 && pips.every(Boolean) && out.values.every((b, k) =>
    b.tag != null || Math.abs(x.values[k].step + pips[k % pips.length].step - b.step) < 1e-9);
  const pips = [ys.length === 1 ? ys[0].values : firsts, firsts].find(fits);
  if (!pips) return null;
  const y = node && node.y;
  const top = originOf(pips[0]);
  if (!(y instanceof I.Ref) || (top && top.kind === 'ref' && top.name === y.name)) return pips;
  const external = Boolean(T.external && T.external.has(y));
  const use = ++T.use;
  return pips.map((p, index) => clonePip(p, {
    kind: 'ref', name: y.name, use, index, pos: external ? null : mapPos(y.pos), ...(external ? { external } : null),
    next: originOf(p) || litFrame(p),
  }));
}

// Dot whose right side splits pips: `X . [[0,1]/, [0,0]]`. A nested mot on
// the right (a subdivision group) turns one left pip into one pip per pip of
// the group. The kids after X are the right side as Dot evaluated it: one mot
// for a bare nested mot, or one mot per entry of a mot literal. Output pips of
// a group of one keep the exact frame. The pips of a larger group get the
// frame that `@` gives the parts of a split: not exact, `out`, `next` the left
// pip's origin and `from` (the left pip, its index, the part and the number of
// parts), so the fold model reads them as split notes and the lineage reaches
// the definitions the left pip came from. Returns null when the group sizes do
// not add up to the output.
function dotSplitMap(node, out, kids, app) {
  const I = golden._cruxInternals;
  const isGroup = a => a instanceof I.NestedMot || a instanceof I.NestedMotExpr;
  const [x, ...ys] = kids;
  const y = node && node.y;
  let per = null;
  if (isGroup(y) && ys.length === 1) per = [ys[0].values.length || 1];
  else if (y instanceof I.Mot && Array.isArray(y.values) && ys.length === y.values.length) {
    per = y.values.map((e, k) => (isGroup(e) ? ys[k].values.length || 1 : 1));
  }
  if (!per || !per.length) return null;
  const n = out.values.length;
  const sizes = x.values.map((_, i) => per[i % per.length]);
  if (sizes.reduce((a, b) => a + b, 0) !== n) return null;
  const res = new Array(n);
  let k = 0;
  x.values.forEach((a, i) => {
    for (let j = 0; j < sizes[i]; j++, k++) {
      const b = out.values[k];
      if (sizes[i] === 1) {
        const arg = { step: b.step - a.step, ts: a.timeScale ? b.timeScale / a.timeScale : 1 };
        res[k] = clonePip(b, { kind: 'op', op: '.', app, exact: true, copy: 0, index: i, arg, next: originOf(a) });
        continue;
      }
      const next = originOf(a);
      res[k] = clonePip(b, {
        kind: 'op', op: '.', app, exact: false, kept: false, copy: 0, index: i, arg: null,
        out: { step: b.step, ts: b.timeScale }, next,
        from: { origin: next, index: i, part: j, parts: sizes[i] },
      });
    }
  });
  return res;
}

// An elision: the pips of A, then the pips of B after the shared ones. A
// shared pip keeps the left pip's path as `next` and adds the right pip's path
// as a branch. On a miss of <?> it is a comma. Returns null when the counts do
// not add up.
function elisionMap(out, kids, put, res) {
  const d = out.elision;
  const [a, b] = kids;
  if (!d || !a || !b) return null;
  const n = d.shared;
  const left = a.values.length;
  if (left + b.values.length - n !== out.values.length) return null;
  const elision = elisionDecision(d);
  const put1 = (k, src, extra) => put(k, src, { arg: null, elision, ...extra });
  a.values.forEach((p, i) => put1(i, p, { copy: 0, index: i }));
  for (let j = 0; j < n; j++) {
    const f = res[left - n + j].origin;
    if (!f) continue;
    f.shared = true;
    f.branches = [{ copy: 1, index: j, next: originOf(b.values[j]) }];
  }
  for (let j = n; j < b.values.length; j++) put1(left + j - n, b.values[j], { copy: 1, index: j });
  return res;
}

// The decision of one evaluation, with positions in the source as written.
// One object per evaluation: its frames share it, and the trace lists it in
// `elisions` (also when the join made no pips).
const decisions = new WeakMap();
function elisionDecision(d) {
  let e = decisions.get(d);
  if (!e) {
    e = {
      token: d.token, width: d.width, optional: d.optional, joined: d.joined, shared: d.shared,
      leftCount: d.leftCount, rightCount: d.rightCount, mismatch: d.mismatch,
      pos: mapPos(d.pos), end: typeof d.end === 'number' ? mapPos(d.end - 1) + 1 : null,
      witness: d.witness ? witnessOf(d.witness) : null,
    };
    decisions.set(d, e);
    if (T) T.elisions.push(e);
  }
  return e;
}

// <Tail> (14.1): the name is evidence for the join, not a sounding use. Its
// name, its place, its count, and the use its reference made in the trace
// (the pips of that use are not in the output).
function witnessOf(w) {
  const f = w.values && w.values[0] && w.values[0].origin;
  return { name: w.name, pos: mapPos(w.pos), count: w.count, use: f && f.kind === 'ref' && f.name === w.name ? f.use : null };
}

function sameValue(a, b) {
  return a.step === b.step && a.timeScale === b.timeScale && (a.tag ?? null) === (b.tag ?? null);
}

// Every other operator: one frame per pip, exact: false.
function genericMap(op, out, cap) {
  const kids = motChildren(cap);
  const x = kids[0];
  const app = ++T.app;
  const xs = x ? x.values : [];
  const byObj = new Map(xs.map((p, i) => [p, i]));
  const res = out.values.map((p, k) => {
    let index = byObj.has(p) ? byObj.get(p) : -1;
    if (index < 0 && p.origin) index = xs.findIndex(q => q.origin === p.origin && sameValue(p, q));
    if (index >= 0) {
      if (xs[index].padRest) return padRestOf(p); // a rest that placement added (12.0)
      return clonePip(p, { kind: 'op', op, app, exact: false, kept: true, copy: 0, index, arg: null, next: originOf(xs[index]) });
    }
    // A rest that placement added, copied (f, s) or changed in time (/): still no origin.
    if (!originOf(p) && p.tag === 'r' && (p.padRest || (xs.length === out.values.length && xs[k].padRest))) return padRestOf(p);
    // Changed pip: keep the operand pip it came from, when that can be known.
    let next = originOf(p);
    let from = -1;
    if (!next && xs.length === out.values.length) { from = k; next = originOf(xs[k]); }
    if (next && from < 0) from = xs.findIndex(q => q.origin === next);
    return clonePip(p, {
      kind: 'op', op, app, exact: false, kept: false, copy: 0, index: from, arg: null,
      out: { step: p.step, ts: p.timeScale }, next,
    });
  });
  if (op === '@') markReplaced(res, xs);
  return res;
}

// `@` only: a run of new pips (no operand index) between two pips whose
// operand index is known (or an end of the mot) replaced the operand pips in
// the same gap. When that gap holds exactly one operand pip, each pip of the
// run gets `from` on its frame: the origin and index of the operand pip, its
// own place in the run and the run's length. `index` and `next` stay as they
// are.
function markReplaced(res, xs) {
  const idx = res.map(p => p.origin.index);
  for (let k = 0; k < res.length;) {
    if (idx[k] >= 0) { k++; continue; }
    let e = k;
    while (e < res.length && idx[e] < 0) e++;
    const lo = k > 0 ? idx[k - 1] : -1;
    const hi = e < res.length ? idx[e] : xs.length;
    if (hi - lo === 2) {
      const index = lo + 1;
      for (let j = k; j < e; j++) {
        res[j].origin.from = { origin: originOf(xs[index]), index, part: j - k, parts: e - k };
      }
    }
    k = e;
  }
}

function post(name, node, out, cap) {
  if (!isMotLike(out)) return out;
  const vals = out.values;
  if (name === 'Mot' || name === 'RhythmLit') {
    if (!vals.some(p => !p.origin && !p.padRest)) return out;
    return withValues(out, vals.map(p => (p.origin || p.padRest ? p : clonePip(p, litFrame(p, node)))));
  }
  if (name === 'HalfRead') {
    // T.pips and T.acts read a half of T. They add no frame. The half, and not
    // T, is the operand of the operator around it: the acts have step 0.
    const kids = motChildren(cap);
    const src = kids.length ? kids[kids.length - 1].values : [];
    return withValues(out, vals.map((p, k) => {
      if (p.origin || p.padRest) return p;
      return clonePip(p, (src.length === vals.length && originOf(src[k])) || litFrame(p));
    }));
  }
  if (name === 'Ref' && node.name === '$') name = 'Hole';
  if (name === 'Ref' || name === 'Call') {
    // A reference, or a call of a user operator (14.0): a use of a definition.
    const use = ++T.use;
    const external = T.external && T.external.has(node);
    const pos = external ? null : mapPos(node.pos);
    const frame = { kind: 'ref', name: node.name, use, index: 0, pos };
    if (name === 'Call') frame.call = true;
    if (external) frame.external = true;
    return withValues(out, vals.map((p, index) =>
      clonePip(p, { ...frame, index, next: originOf(p) || litFrame(p) })));
  }
  if (name === 'GlobalPlaceholder' || name === 'Hole') {
    // _ in a _ op, or a read of an operand in the body of a user operator
    // (_ or $, 14.0): each read is a use of its own.
    const app = ++T.app;
    const use = ++T.use;
    const op = name === 'Hole' ? '$' : '_';
    return withValues(out, vals.map((p, index) =>
      clonePip(p, { kind: 'op', op, app, use, exact: true, copy: 0, index, arg: null, next: originOf(p) })));
  }
  if (name === 'FramePlaceholder') {
    // % in a frame op (12.0): the placed voice, as _ is the voice in a _ op.
    // The rests of the offset and of placement have no origin and get none.
    const app = ++T.app;
    return withValues(out, vals.map((p, index) => (p.origin
      ? clonePip(p, { kind: 'op', op: '%', app, exact: true, copy: 0, index, arg: null, next: p.origin })
      : p)));
  }
  if (name === 'KeyOp') return out; // a key context keeps its pips (and their origins); its key mot is not traced
  if (name === 'NestedMot' || name === 'NestedMotExpr') {
    // Structural: the same pips, copied. Carry the origin across.
    const kids = motChildren(cap);
    const all = kids.flatMap(m => m.values);
    const last = kids.length ? kids[kids.length - 1].values : [];
    const src = all.length === vals.length ? all : (last.length === vals.length ? last : null);
    if (src) return withValues(out, vals.map((p, k) => clonePip(p, originOf(src[k]) || litFrame(p))));
    return withValues(out, genericMap('[]', out, cap));
  }
  if (name === 'Elision') {
    // The decision stays on the result, hidden, as Elision.eval left it.
    if (out.elision) elisionDecision(out.elision);
    const mapped = exactMap(name, node, out, cap) || genericMap(node.token, out, cap);
    const m = withValues(out, mapped);
    if (out.elision) Object.defineProperty(m, 'elision', { value: out.elision });
    return m;
  }
  if (name in EXACT) {
    const mapped = exactMap(name, node, out, cap);
    if (mapped) return withValues(out, mapped);
    return withValues(out, genericMap(EXACT[name], out, cap));
  }
  return withValues(out, genericMap(GENERIC[name] || name, out, cap));
}

function install() {
  const I = golden._cruxInternals;
  const saved = [];
  const wrapEval = (name) => {
    const C = I[name];
    if (!C || !Object.prototype.hasOwnProperty.call(C.prototype, 'eval')) return;
    const orig = C.prototype.eval;
    saved.push([C.prototype, 'eval', orig]);
    C.prototype.eval = function (env) {
      // Inside an at-index entry the operators add no frames: the `@` adds one
      // frame per pip for the whole entry, as before 4.0 (AtIndexOp in index.js).
      if (I.atEntryDepth() > 0) return orig.call(this, env);
      const parent = T.cap;
      const cap = [];
      T.cap = cap;
      let out;
      try { out = orig.call(this, env); } finally { T.cap = parent; }
      // A subclass without its own eval reports its own name.
      const own = this.constructor && I[this.constructor.name] === this.constructor ? this.constructor.name : name;
      out = post(own, this, out, cap);
      if (parent) parent.push(out);
      return out;
    };
  };
  for (const name of ['Mot', 'RhythmLit', 'HalfRead', 'NestedMot', 'NestedMotExpr', 'Ref', 'Call', 'GlobalPlaceholder', 'FramePlaceholder', 'KeyOp',
    ...Object.keys(EXACT), ...Object.keys(GENERIC)]) wrapEval(name);
  // Pips made by mul/expand/withDiad keep the left pip's origin, and a rest
  // that placement added stays marked (12.0), so a copy of it by any frame
  // operator keeps no origin.
  for (const m of ['mul', 'expand', 'withDiad']) {
    const orig = I.Pip.prototype[m];
    saved.push([I.Pip.prototype, m, orig]);
    I.Pip.prototype[m] = function (...args) {
      const out = orig.apply(this, args);
      if (this.origin && out && !out.origin) out.origin = this.origin;
      if (this.padRest && out && out !== this && out.tag === 'r' && !out.origin) out.padRest = true;
      return out;
    };
  }
  const rnd = Math.random;
  saved.push([Math, 'random', rnd]);
  Math.random = function () { T.unseededRandom = true; return rnd(); };
  return () => { for (const [obj, key, fn] of saved.reverse()) obj[key] = fn; };
}

// options (12.0): { frameDuration }, passed on to crux_interp, and (14.0)
// seedEnv, the host's bindings, passed on as crux_interp's seedEnv.
golden.crux_trace = function (source, options) {
  if (T) throw new Error('crux_trace is not re-entrant');
  let seedEnv = options && options.seedEnv ? options.seedEnv : undefined;
  // Read once: crux_interp gets the entries, and the trace knows their pips.
  if (seedEnv && !(seedEnv instanceof Map)) seedEnv = new Map(seedEnv);
  T = { use: 0, app: 0, cap: null, unseededRandom: false, elisions: [],
    positionMap: golden._cruxInternals.preprocessSource(source).positionMap,
    external: seedEnv ? externalObjects(seedEnv) : null };
  const uninstall = install();
  try {
    const result = golden.crux_interp(source, seedEnv, options);
    return { ...result, trace: true, unseededRandom: T.unseededRandom, source, elisions: T.elisions };
  } finally {
    uninstall();
    T = null;
  }
};

// Frames of one traced pip, innermost (the literal) first.
golden.crux_trace_frames = function (pip) {
  const out = [];
  for (let f = pip && pip.origin; f; f = f.next) out.push(f);
  return out.reverse();
};

// Every path of one traced pip, each innermost (the literal) first, as
// crux_trace_frames gives one. A pip shared by an elision has one path per
// phrase it belongs to: the first path is that of crux_trace_frames (the left
// side at each join), and each branch adds the paths below it. Two uses of one
// definition are two paths, even when their frames below the use are the same
// objects. A frame met again on the same path ends that path (no cycle);
// options.limit (default 10000) caps the number of paths, and a result cut
// there has `truncated: true`.
golden.crux_trace_paths = function (pip, options = {}) {
  const limit = options.limit ?? 10000;
  const paths = [];
  const walk = (frame, above, onPath) => {
    if (paths.length >= limit) { paths.truncated = true; return; }
    const chain = above.slice();
    const seen = new Set(onPath);
    const forks = [];
    for (let f = frame; f && !seen.has(f); f = f.next) {
      seen.add(f);
      chain.push(f);
      if (Array.isArray(f.branches)) for (const b of f.branches) forks.push([b, chain.slice(), new Set(seen)]);
    }
    paths.push(chain.slice().reverse());
    for (const [b, upper, s] of forks) {
      // The branch takes the place of the frame's next: the right side's
      // path, under the frames above and at the join.
      const { branches: _b, ...at } = upper[upper.length - 1];
      walk(b.next, [...upper.slice(0, -1), { ...at, copy: b.copy, index: b.index, branch: true, next: b.next }], s);
    }
  };
  if (pip && pip.origin) walk(pip.origin, [], new Set());
  return paths;
};


})();

// --- src/fold/thematic.js ---
const thematicFolds = (function () {
// Crux fold model, stops 6 to 8: relations that the program does not state.
//
//   6  unstated exact repeats: equal sub-runs stack on one copy
//   7  near-misses: runs that are still alone move onto a theme cell, with
//      bent notes. Then themes fold onto themes.
//   8  themes only: each theme shows its own run. Short stated cells stack on
//      a note of a theme, and everything else stacks on one residue marker.
//
// Called from foldModel (model.js). It works on the stop 5 picture, where each
// position is one "slot": one literal pip of one dictionary entry. Every note
// on a slot moves with it. See docs/plans/crux-fold-view.md, "Later folds".
//
// Terms used here:
// - A run is a sequence of slots of one entry that are next to each other in
//   the source: no rest between them and no other definition use. A rest
//   breaks a run.
// - An entry is stated when it is a program definition used more than once.
//   Its notes are explained by the program. Passages (definitions used once)
//   and top-level literals are not stated.
// - A theme cell is 3 or more slots of a stated entry, next to each other in
//   one run, that are still in place after the near-misses.
// - A move takes a slot onto a target slot. It keeps the transform:
//   slot step = sign * (target step + bent) + b, sign -1 when mirrored.
//   Moves chain, and bents add up along the chain in the last target's frame.

const EPS = 1e-9;
const r6 = x => String(Math.round(x * 1e6) / 1e6 || 0);
const near = (a, b) => Math.abs(a - b) < 1e-6;
const z = x => (x === 0 ? 0 : x);
// mirror, reverse
const ORIENTS = [[false, false], [true, false], [false, true], [true, true]];

function orient(win, mir, rev) {
  const seq = rev ? win.slice().reverse() : win;
  return seq.map(S => ({
    S, s: mir ? -S.s : S.s, d: S.d, tag: S.tag,
    diad: S.diad ? S.diad.map(o => (mir ? -o : o)).sort((a, b) => a - b) : null,
  }));
}

// Shape key up to transposition and uniform stretch.
function shapeKey(seq) {
  const s0 = seq[0].s, d0 = seq[0].d;
  return seq.map(x => `${r6(x.s - s0)}:${r6(x.d / d0)}:${x.diad ? x.diad.map(r6).join('&') : ''}:${x.tag ?? ''}`).join(' ');
}

// The smallest key over the four orientations. seq[k].S is the slot at
// canonical index k, so two windows with the same key map slot to slot.
function canon(win) {
  let best = null;
  for (const [mir, rev] of ORIENTS) {
    const seq = orient(win, mir, rev);
    const key = shapeKey(seq);
    if (!best || key < best.key) best = { key, mir, rev, seq };
  }
  return best;
}

// The best match of `win` against an equal-length window of one of `targets`
// (each { slots }). Rhythm equal up to uniform stretch, at least half of the
// notes exact, at most maxBent(L, ratio) bent notes, and no note bent by more
// than maxBend steps. Ranked by exact notes, then length, then fewest bent
// notes; the first found wins a tie.
function bestMatch(win, targets, maxBent, maxBend, best = null) {
  const L = win.length;
  for (const T of targets) {
    for (let j = 0; j + L <= T.slots.length; j++) {
      const tw = T.slots.slice(j, j + L);
      if (tw.some(X => win.includes(X))) continue;
      for (const [mir, rev] of ORIENTS) {
        const seq = orient(tw, mir, rev);
        const ratio = win[0].d / seq[0].d;
        if (!win.every((S, k) => near(S.d, seq[k].d * ratio))) continue;
        // The transposition that keeps the most notes exact; on a tie, the
        // smallest one.
        const tally = new Map();
        let b = null, exact = 0;
        for (let k = 0; k < L; k++) {
          const key = r6(win[k].s - seq[k].s);
          tally.set(key, (tally.get(key) || 0) + 1);
        }
        for (const [key, c] of tally) {
          const x = Number(key);
          if (c > exact || (c === exact && Math.abs(x) < Math.abs(b))) { exact = c; b = x; }
        }
        const bent = L - exact;
        if (bent > maxBent(L, ratio) || 2 * exact < L) continue;
        if (!win.every((S, k) => Math.abs(S.s - seq[k].s - b) <= maxBend + EPS)) continue;
        if (!best || exact > best.exact || (exact === best.exact && (L > best.win.length ||
            (L === best.win.length && bent < best.bent)))) {
          best = { win, target: T, seq, mir, rev, b, exact, bent, ratio };
        }
      }
    }
  }
  return best;
}

// The move of win[k] in match m.
function moveFor(S, k, m) {
  const T = m.seq[k].S;
  const off = S.s - (m.seq[k].s + m.b);
  return { to: T, bent: z(m.mir ? -off : off), mir: m.mir, rev: m.rev, b: m.b };
}

// Slot X next to the target of a move from N, on the side of S.
// S sits at N's index + d in its own run.
function edgeTarget(S, N, d, m, maxBend) {
  const T = m.to;
  const X = T.run.slots[T.k + d * (m.rev ? -1 : 1)];
  if (!X || X === S || X === N) return null;
  if (!near(S.d * T.d, X.d * N.d)) return null;
  const sgn = m.mir ? -1 : 1;
  const b = N.s - sgn * (T.s + m.bent);
  const bent = z(sgn * (S.s - b) - X.s);
  if (Math.abs(bent) > maxBend + EPS) return null;
  return { to: X, bent, mir: m.mir, rev: m.rev, b };
}

/**
 * notes:   the model's notes, with pos[1..5]
 * recs:    every pip of every voice (model.js), rec.note set for sounding pips
 * entries: dictionary entries in stop 5 layout order
 * relate(rec, use): { a, b } so that a step in rec's owner body maps to
 *          a * step + b in the body of the definition use `use`, or null
 */
function thematicFolds({ notes, recs, entries, relate, written }, options = {}) {
  const minLength = options.minLength ?? 3;
  // Stop 7 never matches fewer than 3 notes, whatever minLength is.
  const nearLength = Math.max(3, minLength);
  const themeLength = options.themeLength ?? 3;
  // A theme folds onto another theme on a match of foldLength notes or more.
  // A shorter match counts only when it is all of both themes, or all of the
  // target and all but one note of the theme that folds.
  const foldLength = options.foldLength ?? 5;
  // Stop 8 shows the program's themes. With showFound, the repeats that the
  // fold found outside them are units too. Without it they go to the residue.
  const showFound = !!options.showFound;
  const gap = options.gap ?? 0.5;
  // A bent note moves at most a third (2 scale steps) from the theme.
  const maxBend = options.maxBend ?? 2;
  const stated = E => E.name != null && E.count >= 2;
  // 3 notes: exact only. 4 notes: 1 bent, or 2 when the durations are equal
  // (no stretch). Longer: 2.
  const maxBent = (L, ratio) => (L <= 3 ? 0 : L === 4 ? (near(ratio, 1) ? 2 : 1) : 2);

  // Slots: one per stop 5 position.
  const firstInstance = new Map();
  const slotByKey = new Map();
  const slotOfNote = [];
  for (const n of notes) {
    if (!firstInstance.has(n.entry)) firstInstance.set(n.entry, n.instance);
    // t and d are written durations: the folds match on them. x and w are
    // the shown layout of stop 5, which the layouts below keep.
    const shown = n.pos[5];
    const p = written ? written[n.id] : shown;
    const key = n.entry + '|' + r6(p.t);
    let S = slotByKey.get(key);
    if (!S) {
      S = { id: slotByKey.size, key, entry: entries.find(E => E.id === n.entry), t: p.t, s: shown.step, d: p.d,
        x: shown.t, w: shown.d, capped: !!shown.capped,
        diad: n.diad, tag: n.tag, notes: [], first: null };
      slotByKey.set(key, S);
    }
    S.notes.push(n);
    if (!S.first && n.instance === firstInstance.get(n.entry)) S.first = n;
    slotOfNote[n.id] = S;
  }
  const allSlots = [...slotByKey.values()];
  const slotsOf = new Map(entries.map(E => [E.id, []]));
  for (const S of allSlots) {
    S.first ||= S.notes[0];
    slotsOf.get(S.entry.id).push(S);
  }
  for (const list of slotsOf.values()) list.sort((a, b) => a.t - b.t);

  // Runs.
  const runs = [];
  for (const E of entries) {
    let cur = null;
    for (const S of slotsOf.get(E.id)) {
      const prev = cur && cur.slots[cur.slots.length - 1];
      const joined = prev && near(prev.t + prev.d, S.t) && prev.first.voice === S.first.voice &&
        Math.abs(prev.first.index - S.first.index) === 1;
      if (!joined) { cur = { order: runs.length, entry: E, slots: [] }; runs.push(cur); }
      S.k = cur.slots.length;
      cur.slots.push(S);
      S.run = cur;
    }
  }

  const move6 = new Map();
  const move7 = new Map();
  const moveAt = (S, stop) => (stop >= 6 && move6.get(S)) || (stop >= 7 && move7.get(S)) || null;
  const finalOf = (S, stop) => {
    let cur = S, bent = 0;
    for (let g = 0; g < 64; g++) {
      const m = moveAt(cur, stop);
      if (!m) break;
      bent = m.bent + (m.mir ? -bent : bent);
      cur = m.to;
    }
    return { S: cur, bent: z(bent) };
  };

  // Stop 6: unstated exact repeats. Longest first, then most frequent.
  const assigned = new Set();
  const found = [];
  const rank = o => (stated(o.run.entry) ? o.run.entry.count : 0);
  const maxRun = runs.reduce((m, R) => Math.max(m, R.slots.length), 0);
  for (let L = maxRun; L >= minLength; L--) {
    const byKey = new Map();
    for (const R of runs) {
      for (let i = 0; i + L <= R.slots.length; i++) {
        const win = R.slots.slice(i, i + L);
        // A slot that moved is gone. A slot that stayed as the copy of an
        // earlier repeat can be the copy again (fixed), but cannot move.
        if (win.some(S => move6.has(S))) continue;
        const fixed = win.some(S => assigned.has(S));
        const c = canon(win);
        let list = byKey.get(c.key);
        if (!list) byKey.set(c.key, (list = []));
        list.push({ run: R, start: i, slots: win, c, fixed });
      }
    }
    const keys = [...byKey.values()].filter(l => l.length >= 2).sort((a, b) => b.length - a.length);
    for (const list of keys) {
      const picked = [];
      const used = new Set();
      for (const o of list) {
        if (o.slots.some(S => move6.has(S) || used.has(S)) || (!o.fixed && o.slots.some(S => assigned.has(S)))) continue;
        picked.push(o);
        o.slots.forEach(S => used.add(S));
      }
      if (picked.length < 2) continue;
      // The copy that stays: in the most used stated definition, else the first.
      // A fixed copy comes before a free one of the same rank.
      const rep = picked.slice().sort((a, b) => rank(b) - rank(a) || (b.fixed ? 1 : 0) - (a.fixed ? 1 : 0))[0];
      // A stated definition moves only as a whole run: the fold does not cut
      // the program's own cells apart. A part of one can still be the copy
      // that stays, and it counts as an occurrence.
      const whole = o => o.slots.length === o.run.slots.length;
      const movers = picked.filter(o => o !== rep && !o.fixed && (!stated(o.run.entry) || whole(o)));
      if (!movers.length) continue;
      // A short shape is weak evidence: it needs 3 occurrences, or a mover
      // that is a whole stated definition.
      if (L < 4 && picked.length < 3 && !movers.some(o => stated(o.run.entry))) continue;
      const kept = [rep, ...movers];
      const group = { id: 'F' + (found.length + 1), length: L, rep, occurrences: kept };
      for (const o of kept) {
        o.slots.forEach(S => { assigned.add(S); S.found ||= group; });
        if (o === rep) continue;
        const mir = o.c.mir !== rep.c.mir, rev = o.c.rev !== rep.c.rev;
        o.c.seq.forEach((x, k) => {
          const T = rep.c.seq[k].S;
          move6.set(x.S, { to: T, bent: 0, mir, rev, b: x.S.s - (mir ? -T.s : T.s) });
        });
      }
      found.push(group);
    }
  }

  // Stop 7, first part: runs that are still alone, onto stated cells.
  const statedRuns = runs.filter(R => stated(R.entry) && R.slots.length >= minLength);
  const nearMatches = [];
  const free = S => !assigned.has(S) && !stated(S.entry);
  for (;;) {
    let best = null;
    for (const R of runs) {
      if (stated(R.entry)) continue;
      const segs = [];
      let cur = [];
      for (const S of R.slots) {
        if (free(S)) cur.push(S);
        else { if (cur.length) segs.push(cur); cur = []; }
      }
      if (cur.length) segs.push(cur);
      for (const seg of segs) {
        for (let L = seg.length; L >= nearLength; L--) {
          for (let i = 0; i + L <= seg.length; i++) best = bestMatch(seg.slice(i, i + L), statedRuns, maxBent, maxBend, best);
        }
      }
    }
    if (!best) break;
    const match = { kind: 'run', theme: best.target.entry.id, name: best.target.entry.name, notes: best.win.length, bent: best.bent,
      mirror: best.mir, reverse: best.rev, transpose: best.b, stretch: best.ratio, slots: best.win, bentNotes: [] };
    best.win.forEach((S, k) => {
      const mv = moveFor(S, k, best);
      assigned.add(S);
      S.near = match;
      move7.set(S, mv);
      if (mv.bent) match.bentNotes.push({ step: S.s, bent: mv.bent });
    });
    nearMatches.push(match);
  }

  // Stop 7, second part: a single note left alone at the edge of a repeat or
  // a near-miss joins it as a bent note, when the target has a note there
  // with the same rhythm, that note is itself explained (stated or matched),
  // the bend is maxBend steps or less, and the match stays within the bent
  // limits with the note added.
  const edgeJoins = [];
  for (const R of runs) {
    if (stated(R.entry)) continue;
    R.slots.forEach((S, k) => {
      if (!free(S)) return;
      for (const d of [-1, 1]) {
        const N = R.slots[k - d], far = R.slots[k + d];
        if (!N || free(N) || !assigned.has(N) || (far && free(far))) continue;
        const m = move6.get(N) || move7.get(N);
        if (!m) continue;
        const mv = edgeTarget(S, N, d, m, maxBend);
        if (!mv || !(stated(mv.to.entry) || assigned.has(mv.to))) continue;
        const group = N.near ? N.near.slots : N.found.occurrences.find(o => o.slots.includes(N)).slots;
        const bentNow = N.near ? N.near.bent : 0;
        const L = group.length + 1, nb = bentNow + (mv.bent ? 1 : 0);
        if (mv.bent && (nb > maxBent(L, S.d / mv.to.d) || 2 * (L - nb) < L)) continue;
        edgeJoins.push({ S, mv });
        return;
      }
    });
  }
  for (const { S, mv } of edgeJoins) {
    const match = { kind: 'edge', theme: mv.to.entry.id, name: mv.to.entry.name, notes: 1, bent: mv.bent ? 1 : 0,
      mirror: mv.mir, reverse: mv.rev, transpose: mv.b, stretch: 1, slots: [S], bentNotes: mv.bent ? [{ step: S.s, bent: mv.bent }] : [] };
    assigned.add(S);
    S.near = match;
    move7.set(S, mv);
    nearMatches.push(match);
  }

  // Stop 7, third part: themes fold onto themes. Theme cells are ranked by
  // the notes that land on them so far. Each tries to fold onto a cell ranked
  // above it that is still a theme, by the same rules as a near-miss: whole
  // or a part of 3 or more notes on either side. The match must cover all of
  // the target, or all but one note of the theme that folds: a short common
  // fragment (a triad, three notes of a scale) does not make two themes one.
  // Two themes are two shapes in the program, so one bent note at most, and
  // none in a match shorter than foldLength.
  const themeBent = (L, ratio) => (L < foldLength ? 0 : Math.min(1, maxBent(L, ratio)));
  const landed = new Map();
  for (const S of allSlots) {
    const F = finalOf(S, 7).S;
    landed.set(F, (landed.get(F) || 0) + S.notes.length);
  }
  const cells = [];
  for (const R of runs) {
    if (!stated(R.entry)) continue;
    let cur = [];
    const flush = () => { if (cur.length >= themeLength) cells.push({ entry: R.entry, slots: cur }); cur = []; };
    for (const S of R.slots) { if (!moveAt(S, 7)) cur.push(S); else flush(); }
    flush();
  }
  const cellsPerEntry = new Map();
  for (const C of cells) {
    const k = (cellsPerEntry.get(C.entry.id) || 0) + 1;
    cellsPerEntry.set(C.entry.id, k);
    C.id = C.entry.id + (k > 1 ? '.' + k : '');
    C.landed = C.slots.reduce((n, S) => n + (landed.get(S) || 0), 0);
  }
  const ranked = cells.slice().sort((a, b) => b.landed - a.landed ||
    entries.indexOf(a.entry) - entries.indexOf(b.entry) || a.slots[0].t - b.slots[0].t);
  const alive = [];
  const themeFolds = [];
  for (const C of ranked) {
    let best = null;
    for (let L = C.slots.length; L >= nearLength; L--) {
      const whole = L >= C.slots.length - 1;
      const targets = alive.filter(D => (L >= foldLength ? whole || L === D.slots.length : whole && L === D.slots.length));
      for (let i = 0; i + L <= C.slots.length; i++) best = bestMatch(C.slots.slice(i, i + L), targets, themeBent, maxBend, best);
    }
    if (!best) { alive.push(C); continue; }
    const D = best.target;
    const fold = { from: C.id, name: C.entry.name, onto: D.id, ontoName: D.entry.name, landed: C.landed,
      length: best.win.length, of: C.slots.length, exact: best.exact, bent: best.bent,
      mirror: best.mir, reverse: best.rev, transpose: best.b, stretch: best.ratio,
      steps: C.slots.map(S => S.s), ontoSteps: D.slots.map(S => S.s), bentNotes: [], edge: null, leftover: [] };
    best.win.forEach((S, k) => {
      const mv = moveFor(S, k, best);
      move7.set(S, mv);
      S.themeFold = fold;
      if (mv.bent) fold.bentNotes.push({ step: S.s, onto: mv.to.s, bent: mv.bent });
    });
    // Notes of C outside the match: one alone at an edge joins as a bent note
    // when D has a note there; the others stack on the nearest matched note.
    const i0 = C.slots.indexOf(best.win[0]);
    const i1 = i0 + best.win.length - 1;
    for (const [rest, N, d] of [[C.slots.slice(0, i0).reverse(), C.slots[i0], -1], [C.slots.slice(i1 + 1), C.slots[i1], 1]]) {
      if (!rest.length) continue;
      const mv = rest.length === 1 ? edgeTarget(rest[0], N, d, move7.get(N), maxBend) : null;
      const L = best.win.length + 1, nb = best.bent + (mv && mv.bent ? 1 : 0);
      if (mv && D.slots.includes(mv.to) && (!mv.bent || (nb <= maxBent(L, best.ratio) && 2 * (L - nb) >= L))) {
        move7.set(rest[0], mv);
        rest[0].themeFold = fold;
        fold.bent += mv.bent ? 1 : 0;
        fold.edge = { step: rest[0].s, onto: mv.to.s, bent: mv.bent };
        if (mv.bent) fold.bentNotes.push({ step: rest[0].s, onto: mv.to.s, bent: mv.bent });
        continue;
      }
      for (const S of rest) { S.leftover = { fold, host: N }; fold.leftover.push(S.s); }
    }
    themeFolds.push(fold);
  }

  // Stop 8. Kinds of the slots still in place.
  const themeOf = new Map();
  for (const C of alive) for (const S of C.slots) themeOf.set(S, C);
  const kept8 = allSlots.filter(S => !moveAt(S, 7));
  const kindOf = S => (themeOf.has(S) ? 'theme' : S.leftover ? 'leftover' : S.found ? 'found' : stated(S.entry) ? 'cell' : 'residue');

  // Where each slot stacks at stop 8: a theme slot, a found slot, or nothing
  // (the residue marker).
  const hostSlot = new Map();
  for (const S of kept8) {
    const k = kindOf(S);
    if (k === 'theme' || k === 'found') hostSlot.set(S, S);
  }
  for (const S of kept8) {
    if (kindOf(S) === 'leftover') hostSlot.set(S, finalOf(S.leftover.host, 7).S);
  }

  // A short stated cell stacks on a note of the theme next to it in its own
  // definition (for example the last note of T = T9, [2] goes on T9). The note:
  // the cell's place in the theme's frame, then the theme note nearest in
  // time, then nearest in step.
  const recsByVoice = [];
  for (const rec of recs) (recsByVoice[rec.voice] ||= [])[rec.index] = rec;
  const anchorOf = S => {
    const n = S.first;
    const rec = recsByVoice[n.voice][n.index];
    const own = rec.a.owner;
    if (!own) return null;
    const inside = r => r && r.a.frames.some(f => f.kind === 'ref' && f.use === own.use);
    const list = recsByVoice[n.voice];
    const pick = r => {
      const rel = relate(r, own.use);
      if (!rel || !rel.a) return null;
      const AS = slotOfNote[r.note.id];
      const x = (S.s - rel.b) / rel.a;
      const ratio = AS.d / r.note.pos[1].d;
      return { AS, dt: (n.pos[1].t - r.note.pos[1].t) * ratio, dstep: x - AS.s };
    };
    for (let i = n.index - 1; i >= 0 && inside(list[i]); i--) {
      if (list[i].sounding && list[i].note.entry !== n.entry) return pick(list[i]);
    }
    for (let i = n.index + 1; i < list.length && inside(list[i]); i++) {
      if (list[i].sounding && list[i].note.entry !== n.entry) return pick(list[i]);
    }
    return null;
  };
  const nearestIn = (list, t, s) => {
    let best = null, bd = Infinity, bs = Infinity;
    for (const X of list) {
      const lt = X.t - list[0].t;
      const d = Math.max(0, lt - t, t - (lt + X.d));
      const ds = Math.abs(X.s - s);
      if (d < bd - EPS || (Math.abs(d - bd) < EPS && ds < bs - EPS)) { best = X; bd = d; bs = ds; }
    }
    return best;
  };
  const cellSlots = kept8.filter(S => kindOf(S) === 'cell');
  const anchors = new Map(cellSlots.map(S => [S, anchorOf(S)]).filter(([, a]) => a));
  for (let round = 0, changed = true; changed && round <= cellSlots.length; round++) {
    changed = false;
    for (const [S, a] of anchors) {
      if (hostSlot.has(S)) continue;
      const F = finalOf(a.AS, 7).S;
      const H = hostSlot.get(F);
      if (!H) continue;
      const C = themeOf.get(H);
      const target = C && F === H ? nearestIn(C.slots, (F.t - C.slots[0].t) + a.dt, F.s + a.dstep) : H;
      hostSlot.set(S, target);
      changed = true;
    }
  }

  // Lay a unit out: its slots in order, keeping the time between slots of one
  // entry less the slots that left it. Returns local times.
  function compact(list) {
    const inUnit = new Set(list);
    const local = new Map();
    let cursor = 0, prev = null;
    for (const S of list) {
      if (prev && prev.entry === S.entry) {
        let g = S.x - (prev.x + prev.w);
        for (const X of slotsOf.get(S.entry.id)) {
          if (X.t > prev.t + EPS && X.t < S.t - EPS && !inUnit.has(X)) g -= X.w;
        }
        cursor += Math.max(0, g);
      } else if (prev) cursor += gap / 2;
      local.set(S, cursor);
      cursor += S.w;
      prev = S;
    }
    return local;
  }

  // Place units side by side. A marker unit has no slots and one position.
  const MARKER = 0.5;
  function place(units) {
    let x = 0;
    const at = new Map();
    for (const U of units) {
      U.x = x;
      if (U.marker) {
        U.width = MARKER;
      } else {
        let lo = Infinity, hi = -Infinity;
        for (const [S, p] of U.local) { lo = Math.min(lo, p.t); hi = Math.max(hi, p.t + S.w); }
        U.width = hi - lo;
        for (const [S, p] of U.local) at.set(S, { t: x + p.t - lo, step: p.step, d: S.w, capped: S.capped, unit: U });
      }
      x += U.width + gap;
    }
    return at;
  }

  const unitFor = (kind, id, name, slots) => {
    const lt = compact(slots);
    const local = new Map(slots.map(S => [S, { t: lt.get(S), step: S.s }]));
    return { kind, id, name, slots, local };
  };

  // Stops 6 and 7: entries side by side, less the slots that moved.
  const layouts = {};
  for (const stop of [6, 7]) {
    const units = [];
    for (const E of entries) {
      const slots = slotsOf.get(E.id).filter(S => !moveAt(S, stop));
      if (slots.length) units.push(unitFor('entry', E.id, E.name, slots));
    }
    layouts[stop] = { units, at: place(units) };
  }

  // Stop 8: theme cells in source order, then found shapes outside themes,
  // then one residue marker.
  const units8 = [];
  const byOrder = (a, b) => entries.indexOf(a.entry) - entries.indexOf(b.entry) || a.slots[0].t - b.slots[0].t;
  for (const C of alive.slice().sort(byOrder)) {
    const U = unitFor('theme', C.id, C.entry.name, C.slots.slice());
    U.cell = C;
    units8.push(U);
  }
  for (const g of showFound ? found : []) {
    if (moveAt(g.rep.slots[0], 7) || kindOf(g.rep.slots[0]) !== 'found') continue;
    units8.push(unitFor('found', g.id, null, g.rep.slots.slice().sort((a, b) => a.t - b.t)));
  }
  const residueUnit = { kind: 'residue', id: 'residue', name: null, slots: [], local: new Map(), marker: true };
  const placeOf = S => {
    const F = finalOf(S, 7).S;
    const k = kindOf(F);
    if (k === 'theme' || (k === 'found' && showFound)) return { F, H: F, kind: k };
    const H = k === 'found' ? null : hostSlot.get(F);
    return H && (showFound || kindOf(H) !== 'found') ? { F, H, kind: 'attached' } : { F, H: null, kind: 'residue' };
  };
  const places = notes.map(n => placeOf(slotOfNote[n.id]));
  if (places.some(p => p.kind === 'residue')) units8.push(residueUnit);
  const at8 = place(units8);
  const residuePos = { t: residueUnit.x, step: 0, d: MARKER, unit: residueUnit };

  // Explained by: the program, unless a theme of the program folded onto
  // another theme, then by that fold (near, or repeat when exact).
  const foldOn = S => {
    for (let cur = S, g = 0; cur && g < 64; g++) {
      if (cur.themeFold) return cur.themeFold;
      if (cur.leftover) return cur.leftover.fold;
      const m = moveAt(cur, 7);
      if (!m) return null;
      cur = m.to;
    }
    return null;
  };
  const explainedOf = S => {
    if (stated(S.entry)) {
      const f = foldOn(S);
      return f ? (f.bent ? 'near' : 'repeat') : 'program';
    }
    return S.found ? 'repeat' : S.near ? 'near' : null;
  };

  const out = notes.map((n, k) => {
    const S = slotOfNote[n.id];
    const pl = places[k];
    const pos = [6, 7].map(stop => {
      const p = layouts[stop].at.get(finalOf(S, stop).S);
      return p.capped ? { t: p.t, step: p.step, d: p.d, capped: true } : { t: p.t, step: p.step, d: p.d };
    });
    const p8 = pl.H ? at8.get(pl.H) : residuePos;
    pos.push(p8.capped ? { t: p8.t, step: p8.step, d: p8.d, capped: true } : { t: p8.t, step: p8.step, d: p8.d });
    const owner = pl.F.entry.name ?? pl.F.entry.id;
    return { pos, bent: finalOf(S, 7).bent, explainedBy: explainedOf(S),
      // rep: a note of the slot this note sits on at stop 8, the theme's (or
      // found shape's) own note there. The cells stop opens the themes from it.
      fold8: { unit: p8.unit.id, kind: pl.kind, owner: pl.kind === 'attached' || pl.kind === 'residue' ? owner : null,
        rep: pl.H ? pl.H.first.id : null },
      unit6: layouts[6].at.get(finalOf(S, 6).S).unit, unit7: layouts[7].at.get(finalOf(S, 7).S).unit, unit8: p8.unit };
  });

  const explained = { program: 0, repeat: 0, near: 0, none: 0 };
  for (const o of out) explained[o.explainedBy ?? 'none']++;
  const tally = key => {
    const m = new Map();
    for (const o of out) m.set(o[key], (m.get(o[key]) || 0) + 1);
    return m;
  };
  const t6 = tally('unit6'), t7 = tally('unit7'), t8 = tally('unit8');
  const groupOwners = list => {
    const m = new Map();
    for (const o of list) m.set(o.fold8.owner, (m.get(o.fold8.owner) || 0) + 1);
    return [...m].map(([owner, notes]) => ({ owner, notes }));
  };
  const describe = (U, t) => ({ id: U.id, kind: U.kind, name: U.name, x: U.x, width: U.width,
    positions: U.marker ? 1 : U.slots.length, notes: t.get(U) || 0 });
  const units8Out = units8.map(U => {
    const mine = out.filter(o => o.unit8 === U);
    const att = mine.filter(o => o.fold8.kind === 'attached');
    const d = describe(U, t8);
    d.own = mine.length - att.length;
    d.attached = groupOwners(att);
    d.attachedNotes = att.length;
    return d;
  });
  const slotSummary = list => list.map(S => ({ entry: S.entry.id, t: S.t, step: S.s }));
  const residueNotes = out.filter(o => o.fold8.kind === 'residue');

  return {
    notes: out.map(o => ({ pos: o.pos, bent: o.bent, explainedBy: o.explainedBy, fold8: o.fold8, unit8: units8.indexOf(o.unit8) })),
    summary: {
      minLength,
      slots: allSlots.length,
      runs: runs.length,
      explained,
      attachedNotes: out.filter(o => o.fold8.kind === 'attached').length,
      units: { 6: layouts[6].units.map(U => describe(U, t6)), 7: layouts[7].units.map(U => describe(U, t7)), 8: units8Out },
      found: found.map(g => ({ id: g.id, length: g.length, count: g.occurrences.length,
        occurrences: g.occurrences.map(o => ({ entry: o.run.entry.id, slots: slotSummary(o.slots), rep: o === g.rep })) })),
      near: nearMatches.map(m => ({ kind: m.kind, theme: m.theme, notes: m.notes, bent: m.bent, mirror: m.mirror, reverse: m.reverse,
        transpose: m.transpose, stretch: m.stretch, from: m.slots[0].entry.id, slots: slotSummary(m.slots), bentNotes: m.bentNotes })),
      themeFolds: themeFolds.map(f => ({ ...f })),
      themes: units8Out.filter(u => u.kind !== 'residue'),
      residue: { positions: residueNotes.length ? 1 : 0, notes: residueNotes.length,
        unexplained: residueNotes.filter(o => o.explainedBy === null).length,
        cells: groupOwners(residueNotes.filter(o => o.explainedBy !== null)) },
    },
  };
}

return thematicFolds;
})();

// --- src/fold/model.js ---
(function () {
// Crux fold model: how a traced program folds back to what it writes.
//
//   golden.crux_fold_model(trace) -> plain data (see foldModel below)
//   golden.crux_fold(source)      -> crux_fold_model(crux_trace(source))
//
// No DOM. Hosts draw it. Stop 0 (notes as heard) is the host's job, because
// pitch is the host's job: the host adds regime, tonic and key lane to the
// stop 1 position. Stops 1 to 5 are positions in time and scale steps.
//
//   1  plain scale steps, as played
//   2  transposition removed: each instance at its own step 0
//   3  mirror, reverse and stretch removed: each instance takes its source's shape
//   4  repetition removed: equal instances stack on the first one in the voice
//   5  nesting removed: one copy of each shape, side by side (one shared layout)
//      From here on a width compares the notes of one shape only: each
//      shape is scaled so that its most common duration is 1, and no note is
//      wider than `capWidth` (4). A note cut by the cap has `capped: true`.
//   6  unstated exact repeats removed (thematic.js)
//   7  near-misses folded onto the program's definitions (thematic.js)
//   8  themes only, with a residue group for what no theme explains (thematic.js)
//   9+ one stop for each level after stop 8, laid out in the order (and, at
//      the cells stop, the place) the shapes had at the stop before on the
//      slider (see `shown` below):
//      - with options.core ('a b / c'; a host reads it from `// #core`), one
//        focus level for each level named there. A level before the last shows the named
//        definitions whole; the last shows the cell-level entries of its
//        names, with the notes their hosts write stacked on them. At these
//        stops a note that belongs to no named shape is hidden.
//      - without it (or with options.core []), one stop, cells: the themes of
//        stop 8 open to the cell level, where partial and edited statements
//        of a definition fold onto it (an edited note keeps its offset in
//        cellBent), and the pips that `@` put in the place of one pip stack
//        on that pip (note.split)
//
// The model keeps every stop. `shown` lists the stops a host's slider shows:
// all but 5 (nesting), and 8 (themes) only when options.core gives no
// level. options.shown (an array of stop numbers) replaces the rule. "The
// stop before" of a level is the last shown stop under it.
//
// A note's owner is the innermost definition it passed through. Frames inside
// the owner are the definition's own body and always apply. Frames outside it
// place the instance, and the stops take them away. A pip changed by an
// operator that the fold cannot undo (exact: false) is "edited": its owner is
// the innermost definition outside that operator, and its value after the
// operator is used as its source.
const EPS = 1e-9;
const r9 = x => Math.round(x / EPS) * EPS;
const round9 = x => Math.round(x * 1e9) / 1e9;
const z = x => (x === 0 ? 0 : x); // no -0 in the output
// 'place': placement in the frame (12.0), which only cuts a pip at the end.
// '%': the placed voice in a frame op, as '_' is the voice in a _ op.
const TRANSPARENT = new Set([',', '_', ':', 'place', '%']);
// An elision (A <> B) is a comma that shares pips: its frames place nothing.
const transparent = f => TRANSPARENT.has(f.op) || !!f.elision;

function framesOf(pip) {
  const out = [];
  for (let f = pip && pip.origin; f; f = f.next) out.push(f);
  return out.reverse();
}

// Apply one frame to (s, d). mode: { transpose, mirror, stretch }.
function apply(f, s, d, mode) {
  if (f.kind !== 'op' || !f.exact) return [s, d];
  // A fill (12.0) is a repeat, but the pip its cut shortened keeps that time.
  if (transparent(f)) return f.cut && mode.stretch ? [s, d * Math.abs(f.arg.ts)] : [s, d];
  const a = f.arg || { step: 0, ts: 1 };
  const ts = Math.abs(a.ts ?? 1);
  if (f.op === '*' || f.op === '.') {
    if (mode.transpose) s += a.step;
  } else if (f.op === '^') {
    if (mode.mirror) s = s * a.step;
  }
  if (mode.stretch) d *= ts;
  return [s, d];
}

const FULL = { transpose: true, mirror: true, stretch: true };
const NO_TRANSPOSE = { transpose: false, mirror: true, stretch: true };

// Step map from rec's owner body to the body of definition use `use`, as
// { a, b } (step -> a * step + b), or null when rec is not inside that use.
function relate(rec, use) {
  const fr = rec.a.frames;
  const o = fr.indexOf(rec.a.owner);
  const j = fr.findIndex(f => f.kind === 'ref' && f.use === use);
  if (o < 0 || j <= o) return null;
  const f = s => { for (let i = o + 1; i < j; i++) [s] = apply(fr[i], s, 1, FULL); return s; };
  const b = f(0);
  return { a: f(1) - b, b };
}

function frameKey(f) {
  if (f.kind === 'ref') return 'r' + f.use;
  if (f.kind === 'op') return 'o' + f.app + ':' + f.copy;
  return 'l';
}

// Without `level` the owner is the innermost definition. With it the owner is
// at the theme level:
// - level.named: definitions picked by hand. The outermost of them that the
//   pip passed through owns it.
// - else the owner climbs from the innermost definition C, and again from
//   where it lands. When C is never used by itself (level.part: each use of
//   C is inside a definition that is used more than once), it goes to the
//   definition next around it, if that one is used 3 times or more: a shape
//   stated twice is more often a passage that returns than a theme. If not,
//   it goes to the outermost definition D
//   around it for which level.inside(C, D) holds: most uses of C are inside
//   D, and D is used more than once.
// With `cells` (the cell level: the cells stop and the core) an edited pip can stay with its
// innermost definition as a bent note (cellBend), and a pip that `@` put in
// the place of another goes where that pip was (splitPart).
function analysePip(pip, level = null, cells = null, frames = framesOf(pip)) {
  return (cells && splitPart(frames, cells)) || analyseFrames(frames, pip, level, cells);
}

function analyseFrames(frames, pip, level, cells) {
  let e = -1;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.kind === 'op' && !f.exact && !f.kept) e = i;
  }
  const bend = cells && e >= 0 ? cellBend(frames, cells) : null;
  if (bend !== null) e = -1;
  let owner = -1;
  for (let i = e + 1; i < frames.length; i++) if (frames[i].kind === 'ref') { owner = i; break; }
  if (level && owner >= 0) {
    let named = -1;
    for (let i = frames.length - 1; i >= owner; i--) {
      if (frames[i].kind === 'ref' && level.named.has(frames[i].name)) { named = i; break; }
    }
    if (named >= 0) owner = named;
    else {
      for (let moved = true; moved;) {
        moved = false;
        const C = frames[owner].name;
        // The climb stops at an operator that makes two or more copies of C
        // (a sequence): what is around it states C several times.
        let end = frames.length;
        for (let i = owner + 1; i < frames.length; i++) if (frames[i].kind === 'op' && level.fan(frames[i])) { end = i; break; }
        if (level.part(C)) {
          let next = -1;
          for (let i = owner + 1; i < end; i++) if (frames[i].kind === 'ref') { next = i; break; }
          if (next >= 0 && level.uses(frames[next].name) >= 3) { owner = next; moved = true; continue; }
        }
        for (let i = end - 1; i > owner; i--) {
          if (frames[i].kind === 'ref' && level.inside(C, frames[i].name)) { owner = i; moved = true; break; }
        }
      }
    }
  }
  let s, d, start;
  if (e >= 0) {
    const out = frames[e].out || { step: pip.step, ts: pip.timeScale };
    s = out.step; d = Math.abs(out.ts); start = e + 1;
  } else if (frames.length && frames[0].kind === 'lit') {
    s = frames[0].step; d = Math.abs(Number(frames[0].ts)); start = 1;
  } else {
    // No trace (for example the rest that a voice entry offset adds).
    s = pip.step; d = Math.abs(pip.timeScale); start = frames.length;
  }
  const bodyEnd = owner >= 0 ? owner : start; // owner-less: every frame places the pip
  for (let i = start; i < bodyEnd; i++) [s, d] = apply(frames[i], s, d, FULL);
  const body = { s, d };
  const outer = frames.slice(owner >= 0 ? owner + 1 : start);
  const at = mode => {
    let x = body.s, y = body.d;
    for (const f of outer) [x, y] = apply(f, x, y, mode);
    return { s: x, d: y };
  };
  const lit = frames[0] && frames[0].kind === 'lit' ? frames[0] : null;
  const ownerFrame = owner >= 0 ? frames[owner] : null;
  let canon;
  if (ownerFrame) canon = ownerFrame.index;
  else if (outer.length) canon = outer[outer.length - 1].index;
  else canon = null;
  // Instance: the owner use plus every frame outside it.
  const pathFrames = owner >= 0 ? frames.slice(owner) : outer;
  const instanceKey = pathFrames.length ? pathFrames.map(frameKey).join('/') : null;
  return { frames, edited: e >= 0, owner: ownerFrame, body, full: at(FULL), noTranspose: at(NO_TRANSPOSE), canon, instanceKey, lit, outer,
    bend: bend ?? 0 };
}

// Cell level: a pip that operators with exact: false changed stays with the
// innermost definition when the frames inside each such operator lead to a
// literal through a definition, the operator kept the duration, and it made
// one pip from one pip (cells.oneToMany holds the frames of operators that
// made two pips from one). Returns the bend in the definition's own frame: the
// step the outermost operator gave, less the step the frames inside it give,
// divided by the scale of the exact frames between the definition and that
// operator. Returns null when a condition fails: the pip stays edited.
function cellBend(frames, cells) {
  if (!frames.length || frames[0].kind !== 'lit') return null;
  const o = frames.findIndex(f => f.kind === 'ref');
  if (o < 0) return null;
  let s = frames[0].step, d = Math.abs(Number(frames[0].ts)), c = -1, bent = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i];
    if (f.kind === 'op' && !f.exact && !f.kept) {
      if (i < o || !f.out || cells.oneToMany.has(f) || Math.abs(Math.abs(f.out.ts) - d) > 1e-6) return null;
      c = i;
      bent = f.out.step - s;
    }
    [s, d] = apply(f, s, d, FULL);
  }
  const g = x => { for (let i = o + 1; i < c; i++) [x] = apply(frames[i], x, 1, FULL); return x; };
  const a = g(1) - g(0);
  if (Math.abs(a) < EPS) return null;
  return z(round9(bent / a));
}

// Cell level, splits. The changing frame of the pip is an `@` frame with
// `from`: the pip is one of `from.parts` pips that took the place of one
// operand pip. That pip is analysed as if the `@` had kept it (the frames of
// from.origin, the `@` as a kept frame, then the frames outside the `@`),
// and the part takes its owner, canon and body. Its bend is its step after
// the `@`, less the replaced pip's step there, taken back into the owner's
// frame, plus the replaced pip's own bend. Returns null when the durations
// of the parts do not add up to the replaced pip's duration, or the replaced
// pip has no owner inside the `@`: the pip stays edited. A run of one pip
// (parts: 1) is a replacement, not a split: it is bent, with no `split`.
// A replaced pip that is itself a part follows the same rule again; `split`
// and `slot` then come from the innermost `@`.
function splitPart(frames, cells) {
  let e = -1;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.kind === 'op' && !f.exact && !f.kept) e = i;
  }
  const f = frames[e];
  if (!f || !f.from || !f.out) return null;
  const inner = framesOf({ origin: f.from.origin });
  const v = inner.length ? valueOf(inner) : null;
  if (!v) return null;
  const parts = cells.parts.get(f.app + '|' + f.from.index);
  if (!parts || parts.size !== f.from.parts) return null;
  let sum = 0;
  for (const d of parts.values()) sum += d;
  if (Math.abs(sum - v.d) > 1e-6) return null;
  const at = Object.assign({}, f, { kept: true, index: f.from.index });
  delete at.out;
  delete at.from;
  const vframes = [...inner, at, ...frames.slice(e + 1)];
  const R = splitPart(vframes, cells) || analyseFrames(vframes, null, null, cells);
  // A replaced pip that is a part itself was expanded again: its chain holds
  // this `@` too.
  const chain = R.chain || vframes;
  const o = R.owner ? chain.indexOf(R.owner) : -1;
  const c = chain.indexOf(at);
  if (o < 0 || o > c) return null;
  const g = x => { for (let i = o + 1; i < c; i++) [x] = apply(chain[i], x, 1, FULL); return x; };
  const a = g(1) - g(0);
  if (Math.abs(a) < EPS) return null;
  const bend = z(round9((f.out.step - v.s) / a + R.bend));
  let split = R.split, slot = R.slot;
  if (!split && f.from.parts > 1) {
    split = { part: f.from.part, parts: f.from.parts };
    slot = f.app + '|' + f.from.index;
  }
  return { ...R, frames, chain, edited: false, bend, split: split ?? null, slot: slot ?? null };
}

// Step and duration of a pip from its frames, innermost first: the value
// after the outermost operator that changed it, or the literal, then the
// exact frames outside.
function valueOf(frames) {
  let k = -1;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.kind === 'op' && !f.exact && !f.kept && f.out) k = i;
  }
  let s, d;
  if (k >= 0) { s = frames[k].out.step; d = Math.abs(frames[k].out.ts); }
  else if (frames[0].kind === 'lit') { s = frames[0].step; d = Math.abs(Number(frames[0].ts)); }
  else return null;
  for (let i = k + 1; i < frames.length; i++) [s, d] = apply(frames[i], s, d, FULL);
  return { s, d };
}

// One level of the dictionary. A(rec) is the pip's analysis and K(rec) its
// instance key. Returns the instances, the entries in layout order, and
// per-pip layout data: { I, off, shownOff, shown, capped }. With `partial`
// (the cell level) a part of an entry joins that entry. Pips with the same
// `slot` in one instance (the parts of one split) are one slot: one key in
// the signature, one offset, the width of the pip they replaced.
function buildLevel(all, A, K, gap, capWidth, partial = false) {
  const info = new Map();
  // Instances: start time and canonical offsets (stop 3).
  const inst = new Map();
  for (const rec of all) {
    const a = A(rec), key = K(rec);
    let I = inst.get(key);
    if (!I) {
      I = { key, voice: rec.voice, t0: rec.t, t1: rec.t + rec.d, recs: [], name: a.owner ? a.owner.name : null, ownerPos: a.owner ? a.owner.pos : null };
      inst.set(key, I);
    }
    I.t0 = Math.min(I.t0, rec.t);
    I.t1 = Math.max(I.t1, rec.t + rec.d);
    I.recs.push(rec);
    info.set(rec, { I });
  }
  for (const I of inst.values()) {
    const order = I.recs.slice().sort((x, y) => (A(x).canon ?? x.index) - (A(y).canon ?? y.index) || x.index - y.index);
    const slots = new Map(), keys = [];
    let off = 0;
    for (const rec of order) {
      const first = slotOf(A, rec, slots);
      if (first) { info.get(rec).off = info.get(first).off; continue; }
      info.get(rec).off = off;
      off += A(rec).body.d;
      keys.push(pipKey(A, rec));
    }
    I.length = off;
    I.order = order;
    I.signature = (I.name ?? '#') + '|' + keys.join(',');
  }

  // Dictionary: one entry per distinct shape.
  const entries = new Map();
  const byName = new Map();
  const instancesSorted = [...inst.values()].sort((x, y) => x.voice - y.voice || x.t0 - y.t0);
  for (const I of instancesSorted) {
    if (!I.recs.some(r => r.sounding)) continue;
    let E = entries.get(I.signature);
    if (!E) {
      const n = (byName.get(I.name) || 0) + 1;
      byName.set(I.name, n);
      const litPos = Math.min(...I.recs.map(r => (A(r).lit && A(r).lit.pos != null ? A(r).lit.pos : Infinity)));
      E = { id: (I.name ?? '_') + (n > 1 ? '#' + n : ''), name: I.name, signature: I.signature, count: 0,
        instances: [], firstInVoice: new Map(), litPos: Number.isFinite(litPos) ? litPos : null,
        refPos: I.ownerPos, length: I.length, pips: I.recs.filter(r => r.sounding).length };
      entries.set(I.signature, E);
    }
    E.count++;
    E.instances.push({ voice: I.voice, t0: I.t0, t1: I.t1 });
    if (!E.firstInVoice.has(I.voice)) E.firstInVoice.set(I.voice, I.t0);
    I.entry = E;
  }
  if (partial) joinParts(inst, entries);
  // Shown widths (stops 5 to 8). A written duration means something only
  // beside the other durations of its own shape, so each shape gets its own
  // unit: the most common duration of its sounding pips (the shorter one on a
  // tie). No pip is wider than capWidth units.
  for (const I of inst.values()) {
    const E = I.entry;
    if (!E || I.part) continue;
    if (E.unit === undefined) {
      const tally = new Map(), slots = new Map();
      for (const rec of I.order) if (rec.sounding && !slotOf(A, rec, slots)) tally.set(r9(A(rec).body.d), (tally.get(r9(A(rec).body.d)) || 0) + 1);
      let unit = 0, best = 0;
      for (const [d, n] of tally) if (d > 0 && (n > best || (n === best && d < unit))) { unit = d; best = n; }
      E.unit = unit || 1;
    }
    let off = 0;
    const slots = new Map();
    for (const rec of I.order) {
      const w = A(rec).body.d / E.unit, R = info.get(rec);
      const first = slotOf(A, rec, slots);
      if (first) { Object.assign(R, { shownOff: info.get(first).shownOff, shown: info.get(first).shown, capped: info.get(first).capped }); continue; }
      R.shownOff = off;
      R.shown = Math.min(w, capWidth);
      R.capped = w > capWidth + 1e-9;
      off += R.shown;
      if (partial) (E.layout ||= new Map()).set(pipKey(A, rec), R);
    }
    E.shownLength = off;
  }
  // A part takes the places of its pips in the whole entry.
  for (const I of inst.values()) {
    if (!I.part) continue;
    for (const rec of I.order) {
      const W = I.entry.layout.get(pipKey(A, rec)), R = info.get(rec);
      Object.assign(R, { off: W.off, shownOff: W.shownOff, shown: W.shown, capped: W.capped });
    }
  }
  // Folded layout: entries side by side in source order. `slot` is the shown
  // layout. `at` is the same layout in written durations, which the later
  // folds match on.
  const entryList = [...entries.values()].sort((x, y) => (x.litPos ?? Infinity) - (y.litPos ?? Infinity) || x.id.localeCompare(y.id));
  let x = 0, xw = 0;
  for (const E of entryList) {
    E.slot = { x, width: E.shownLength, unit: E.unit };
    E.at = xw;
    x += E.shownLength + gap;
    xw += E.length + gap;
    E.residue = E.name == null && E.count === 1;
  }
  return { inst, entryList, info };
}

// The first pip of rec's slot seen so far in `slots`, or undefined (and rec
// is now the first). Pips with no slot are each their own.
function slotOf(A, rec, slots) {
  const sl = A(rec).slot;
  if (sl == null) return undefined;
  const first = slots.get(sl);
  if (!first) slots.set(sl, rec);
  return first;
}

function pipKey(A, r) {
  const a = A(r);
  return [a.canon ?? '', r9(a.body.s), r9(a.body.d), r.tag ?? ''].join(':');
}

// Partial statements (cell level). An entry whose pips are all pips of a
// larger entry of the same definition (same canon, body step, body duration
// and tag) is a part of it, and its instances join that entry. Of two larger
// entries, the one with more pips wins, then the first in source order.
// Entry ids are given again, so that they count the entries that are left.
function joinParts(inst, entries) {
  const list = [...entries.values()];
  const keys = new Map(list.map(E => [E, new Set(E.signature.slice(E.signature.indexOf('|') + 1).split(','))]));
  const order = list.slice().sort((x, y) => (x.litPos ?? Infinity) - (y.litPos ?? Infinity) || x.id.localeCompare(y.id));
  for (const P of list) {
    if (P.name == null) continue;
    const mine = keys.get(P);
    let best = null;
    for (const F of order) {
      const theirs = keys.get(F);
      if (F === P || F.name !== P.name || theirs.size <= mine.size || (best && theirs.size <= keys.get(best).size)) continue;
      if ([...mine].every(k => theirs.has(k))) best = F;
    }
    if (best) P.partOf = best;
  }
  for (const I of inst.values()) {
    const P = I.entry;
    if (!P || !P.partOf) continue;
    const F = P.partOf;
    I.part = true;
    I.entry = F;
    F.count++;
    F.instances.push({ voice: I.voice, t0: I.t0, t1: I.t1 });
    if (!F.firstInVoice.has(I.voice) || F.firstInVoice.get(I.voice) > I.t0) F.firstInVoice.set(I.voice, I.t0);
  }
  const byName = new Map();
  for (const E of list) {
    if (E.partOf) { entries.delete(E.signature); continue; }
    const n = (byName.get(E.name) || 0) + 1;
    byName.set(E.name, n);
    E.id = (E.name ?? '_') + (n > 1 ? '#' + n : '');
  }
}

function foldModel(trace, options = {}) {
  if (!trace || !trace.trace) throw new Error('foldModel needs the result of crux_trace');
  if (trace.unseededRandom) {
    throw new Error('The fold needs a fixed program, and this one has random choices without a seed. Give each random choice a seed (or freeze the seeds) and try again.');
  }
  const gap = options.gap ?? 0.5;
  const capWidth = options.capWidth ?? 4;
  const notes = [];
  const all = []; // every pip, rests included
  const voices = [];

  trace.sections.forEach((mot, voice) => {
    let t = 0;
    mot.values.forEach((pip, index) => {
      const d = Math.abs(pip.timeScale);
      const a = analysePip(pip);
      const sounding = pip.tag !== 'r';
      const rec = { pip, voice, index, t, d, step: pip.step, tag: pip.tag ?? null, sounding, a,
        diad: pip.diad ? pip.diad.map(x => x - pip.step) : null };
      if (rec.a.instanceKey === null) rec.a.instanceKey = `p${voice}:${index}`;
      rec.instance = `${voice}|${rec.a.instanceKey}`;
      all.push(rec);
      t += d;
    });
    voices.push({ voice, duration: t, pips: mot.values.length });
  });

  // Elision: a pip that two phrases share has one record above, on its
  // first path (its owner's). Each other path adds a ghost: the same pip as
  // a member of the other phrase. Ghosts shape instances and dictionary
  // entries, so the right phrase keeps its shared pips. They are never
  // notes, and nothing counts them as notes.
  const ghosts = [];
  for (const rec of all) {
    if (!rec.a.frames.some(f => f.shared)) continue;
    for (const path of golden.crux_trace_paths(rec.pip).slice(1)) {
      const g = { ...rec, ghost: true, path, a: analysePip(rec.pip, null, null, path) };
      if (g.a.instanceKey === null) g.a.instanceKey = `p${rec.voice}:${rec.index}`;
      g.instance = `${rec.voice}|${g.a.instanceKey}`;
      delete g.note;
      ghosts.push(g);
    }
  }
  const phrases = ghosts.length ? all.concat(ghosts) : all; // records for shapes, not for notes
  const framesFor = rec => rec.path || undefined;

  // Stops 3 to 5: the innermost definition owns a note.
  const { entryList, info } = buildLevel(phrases, rec => rec.a, rec => rec.instance, gap, capWidth);

  // Theme level, for stops 6 to 8. A definition that is used mostly inside
  // a larger one belongs to it, so a theme built from smaller definitions is
  // one shape (analysePip). options.themes (a host reads it from
  // `// #theme A B`) picks the themes by hand.
  const usesOf = new Map(); // name -> Map(instance key -> names of the definitions around it)
  for (const rec of phrases) {
    if (!rec.sounding) continue;
    const fr = rec.a.frames;
    for (let i = 1; i < fr.length; i++) {
      if (fr[i].kind !== 'ref') continue;
      let uses = usesOf.get(fr[i].name);
      if (!uses) usesOf.set(fr[i].name, (uses = new Map()));
      const key = rec.voice + '|' + fr.slice(i).map(frameKey).join('/');
      if (!uses.has(key)) uses.set(key, new Set(fr.slice(i + 1).filter(f => f.kind === 'ref').map(f => f.name)));
    }
  }
  const insideMemo = new Map();
  const inside = (C, D) => {
    const k = C + '\n' + D;
    if (!insideMemo.has(k)) {
      const uses = usesOf.get(C), outer = usesOf.get(D);
      let n = 0;
      if (uses && outer && outer.size >= 2) for (const around of uses.values()) if (around.has(D)) n++;
      insideMemo.set(k, !!uses && 2 * n > uses.size);
    }
    return insideMemo.get(k);
  };
  const copies = new Map(); // operator application -> highest copy index
  for (const rec of phrases) {
    for (const f of rec.a.frames) if (f.kind === 'op' && f.copy != null) copies.set(f.app, Math.max(copies.get(f.app) || 0, f.copy));
  }
  const used = name => (usesOf.get(name) || { size: 0 }).size >= 2;
  const partMemo = new Map();
  const part = C => {
    // A name with no sounding note (a rhythm, or a mot of rests) has no uses.
    if (!partMemo.has(C)) partMemo.set(C, usesOf.has(C) && [...usesOf.get(C).values()].every(around => [...around].some(used)));
    return partMemo.get(C);
  };
  const picked = options.themes ?? [];
  const level = { named: new Set(picked.filter(name => usesOf.has(name))), inside, part, fan: f => (f.op === '*' || f.op === '^' || f.op === 's') && (copies.get(f.app) || 0) >= 1, uses: name => (usesOf.get(name) || { size: 0 }).size };
  for (const rec of phrases) {
    rec.th = analysePip(rec.pip, level, null, framesFor(rec));
    if (rec.th.instanceKey === null) rec.th.instanceKey = `p${rec.voice}:${rec.index}`;
    rec.thInstance = `${rec.voice}|${rec.th.instanceKey}`;
  }
  const themeLevel = buildLevel(phrases, rec => rec.th, rec => rec.thInstance, gap, capWidth);

  // Notes and their positions.
  const written = []; // the theme level layout in written durations, by note id
  const themeNotes = []; // what the later folds read: the theme level as their stop 5
  for (const rec of all) {
    if (!rec.sounding) continue;
    const R = info.get(rec), I = R.I;
    const E = I.entry;
    const p1 = { t: rec.t, step: z(rec.a.full.s), d: rec.d };
    const p2 = { t: rec.t, step: z(rec.a.noTranspose.s), d: rec.d };
    const p3 = { t: I.t0 + R.off, step: z(rec.a.body.s), d: rec.a.body.d };
    const p4 = { t: E.firstInVoice.get(rec.voice) + R.off, step: z(rec.a.body.s), d: rec.a.body.d };
    const p5 = { t: E.slot.x + R.shownOff, step: z(rec.a.body.s), d: R.shown };
    if (R.capped) p5.capped = true;
    const T = themeLevel.info.get(rec), TE = T.I.entry;
    rec.note = {
      id: notes.length, voice: rec.voice, index: rec.index, tag: rec.tag, diad: rec.diad,
      step: rec.step, edited: rec.a.edited, owner: I.name, ownerUse: rec.a.owner ? rec.a.owner.use : null, entry: E.id, instance: rec.instance,
      theme: TE.id,
      litPos: rec.a.lit ? rec.a.lit.pos : null, refPos: I.ownerPos,
      pos: [null, p1, p2, p3, p4, p5],
    };
    notes.push(rec.note);
    const t5 = { t: TE.slot.x + T.shownOff, step: z(rec.th.body.s), d: T.shown };
    if (T.capped) t5.capped = true;
    written.push({ t: TE.at + T.off, d: rec.th.body.d });
    themeNotes.push({ id: rec.note.id, voice: rec.voice, index: rec.index, tag: rec.tag, diad: rec.diad,
      entry: TE.id, instance: rec.thInstance, pos: [null, p1, null, null, null, t5] });
  }

  // Stops 6 to 8, on the theme level.
  const themeRecs = all.map(rec => Object.assign(Object.create(rec), { a: rec.th, note: rec.sounding ? themeNotes[rec.note.id] : undefined }));
  const th = thematicFolds({ notes: themeNotes, recs: themeRecs, entries: themeLevel.entryList, relate, written },
    { gap, minLength: options.minLength, themeLength: options.themeLength, foldLength: options.foldLength, showFound: options.showFound });
  notes.forEach((n, k) => {
    n.pos.push(...th.notes[k].pos);
    n.bent = th.notes[k].bent;
    n.explainedBy = th.notes[k].explainedBy;
    n.fold8 = th.notes[k].fold8;
  });

  // The cell level (the cells stop and the core). A changed pip of an operator that made two pips
  // from one is not one pip for one pip (oneToMany). The pips that `@` put in
  // the place of one operand pip (`from`) are the parts of a split: `parts`
  // holds their durations, by `@` application and operand index. A part that
  // a later `@` replaced is not in the output, but its frame is on the
  // from.origin chain of the pips that replaced it.
  const changed = new Map();
  const parts = new Map();
  const seen = new Set();
  const addParts = frames => {
    for (const f of frames) {
      if (f.kind !== 'op' || !f.from || !f.out || seen.has(f)) continue;
      seen.add(f);
      const pk = f.app + '|' + f.from.index;
      if (!parts.has(pk)) parts.set(pk, new Map());
      parts.get(pk).set(f, Math.abs(f.out.ts));
      addParts(framesOf({ origin: f.from.origin }));
    }
  };
  for (const rec of phrases) {
    for (const f of rec.a.frames) {
      if (f.kind !== 'op' || f.exact || f.kept) continue;
      const k = f.app + '|' + f.index;
      if (!changed.has(k)) changed.set(k, new Set());
      changed.get(k).add(f);
    }
    addParts(rec.a.frames);
  }
  const oneToMany = new Set();
  for (const set of changed.values()) if (set.size > 1) for (const f of set) oneToMany.add(f);
  for (const rec of phrases) {
    rec.cl = analysePip(rec.pip, null, { oneToMany, parts }, framesFor(rec));
    if (rec.cl.instanceKey === null) rec.cl.instanceKey = `p${rec.voice}:${rec.index}`;
    rec.clInstance = `${rec.voice}|${rec.cl.instanceKey}`;
  }
  const cellLevel = buildLevel(phrases, rec => rec.cl, rec => rec.clInstance, gap, capWidth, true);
  for (const rec of all) {
    if (!rec.sounding) continue;
    const n = rec.note;
    n.cell = cellLevel.info.get(rec).I.entry.id;
    n.cellBent = rec.cl.bend;
    if (rec.cl.split) n.split = { ...rec.cl.split };
  }

  // Stops 9 and on: the focus levels that options.core (`// #core a b / c`
  // to a host) names by hand, one stop for each level; or, without them, the
  // cells stop.
  const themed = th.summary.units[8].some(u => u.kind === 'theme');
  let shown = null; // set by focusLevels, before the levels are laid out
  let ladder = null; // set by focusLevels: { derived, line, ancestors }
  const levels = focusLevels(cellLevel);
  notes.forEach((n, k) => { n.focus = levels.map(Lv => Lv.at[k]); });
  const nStops = 9 + levels.length;
  const last = levels[levels.length - 1];

  // Counts.
  const distinct = (fn) => new Set(notes.map(fn)).size;
  const pk = (n, s) => `${s >= 5 ? '' : n.voice}|${r9(n.pos[s].t)}|${r9(n.pos[s].step)}`;
  const instanceCount = distinct(n => n.instance);
  const counts = {
    notes: notes.length,
    edited: notes.filter(n => n.edited).length,
    cellEdited: all.filter(rec => rec.sounding && rec.cl.edited).length,
    cellBent: notes.filter(n => n.cellBent && !n.split).length,
    cellSplit: notes.filter(n => n.split).length,
    // Hidden notes (stops 9 and on) are not counted.
    positions: Array.from({ length: nStops }, (_, s) => (s === 0 ? null : new Set(notes.filter(n => !n.pos[s].hidden).map(n => pk(n, s))).size)),
    shapes: [instanceCount, instanceCount, instanceCount, instanceCount, distinct(n => n.voice + '|' + n.entry), entryList.length,
      th.summary.units[6].length, th.summary.units[7].length, th.summary.units[8].filter(u => u.kind !== 'residue').length,
      ...levels.map(Lv => Lv.units.filter(u => u.kind !== 'residue').length)],
    pipsWritten: distinct(n => pk(n, 5)),
    entries: entryList.length,
    explained: th.summary.explained,
    attached: th.summary.attachedNotes,
    core: last.kind === 'core' ? last.counts : null,
  };
  counts.positions[0] = counts.positions[1];
  counts.leverage = counts.pipsWritten ? counts.notes / counts.pipsWritten : 0;

  return {
    voices,
    notes,
    instances: buildInstanceTrees(all, voices.length),
    memberships: phraseMemberships(all, trace.elisions),
    dictionary: entryList.map(E => ({
      id: E.id, name: E.name, count: E.count, pips: E.pips, residue: E.residue,
      litPos: E.litPos, refPos: E.refPos, slot: E.slot, instances: E.instances,
    })),
    counts,
    thematic: th.summary,
    inward: { themed, ladder, levels: levels.map(Lv => Lv.info) },
    shown,
    stops: ['heard', 'scale steps', 'no transposition', 'no mirror, reverse or stretch', 'no repetition', 'no nesting',
      'no unstated repeats', 'near-misses folded', 'themes only', ...levels.map(Lv => Lv.title)],
  };

  // Stops 9 and on, one stop for each level. options.core names focus levels
  // by hand, 'a nugb / nug', or names only the core, 'nug', and the fold
  // derives the levels before it (deriveLadder). A string is read as the
  // `// #core` directive is written, an array of names derives, an array of
  // arrays is as written, and [] or no option means no focus level. The fold
  // does not read comments: the host reads `// #core` and passes it.
  // '/ nug' is the core alone. Each level is one stop, in order. Only what
  // the option states is used.
  // At a focus level a note that belongs to no named shape is hidden: it
  // keeps its position of the stop before on the slider (pos.hidden is true),
  // and counts do not count it.
  // - A level before the last shows whole definitions, as written: a note
  //   belongs to the outermost named definition of the level that it passed
  //   through (analysePip with only `named`). buildLevel gives one copy of
  //   each shape. Kind: shape.
  // - The last level is the core: cell-level entries of the named
  //   definitions. Each note is one of three kinds:
  //   - core: its cell is a core entry. It sits on its own slot of that entry.
  //   - attached: not a core note, and its cell-level owner use is the host
  //     use of a core statement. Going outward from the core definition, the
  //     host is the first definition use whose definition writes notes of its
  //     own (is the cell-level owner of some note). The note stacks on the
  //     core note of that host use that is nearest in time (the earlier on a
  //     tie).
  //   - hidden: every other note.
  //   The themes of stop 8 play no part: the core is picked by hand.
  // With no focus level there is one stop after 8, cells (cellsLevel).
  // Every level is laid out by layOut: the order of the shapes, and at the
  // cells stop their place, come from the stop before.
  function focusLevels(L) {
    const { lists: given, derive } = readCore(options.core ?? '');
    let lists = given, core = null, ancestors = null;
    if (derive) {
      core = coreLevel(L, given[0]);
      ({ lists, ancestors } = deriveLadder(core, given[0]));
    }
    if (lists.length) ladder = { derived: derive, line: lineOf(lists), ...(ancestors ? { ancestors } : {}) };
    const made = lists.length
      ? lists.map((names, i) => Object.assign(i === lists.length - 1 ? core || coreLevel(L, names) : shapeLevel(names), { title: names.join(' ') }))
      : [cellsLevel(L)];
    shown = shownStops(9 + made.length, lists.length > 0);
    return made.map((Lv, i) => layOut(Lv, 9 + i));
  }

  // The levels that options.core gives, as lists of names, and
  // whether the levels before the core are to be derived. A value with `/`
  // (or an array of arrays) is as written; empty levels are dropped, so
  // `/ nug` is the core alone. A value with names and no `/` (or an array of
  // names) is the core, and derive is true.
  function readCore(given) {
    const names = l => [...new Set(l.map(String).flatMap(x => x.split(/[\s,]+/)).filter(Boolean))];
    if (typeof given === 'string') {
      if (given.includes('/')) return { lists: given.split('/').map(x => names([x])).filter(l => l.length), derive: false };
      const core = names([given]);
      return { lists: core.length ? [core] : [], derive: core.length > 0 };
    }
    if (!Array.isArray(given)) return { lists: [], derive: false };
    if (given.some(Array.isArray)) return { lists: given.map(x => names(Array.isArray(x) ? x : [x])).filter(l => l.length), derive: false };
    const core = names(given);
    return { lists: core.length ? [core] : [], derive: core.length > 0 };
  }

  // The directive value that gives these levels when written out. One level
  // (the core alone) is written `/ nug`, so that it is not derived again.
  function lineOf(lists) {
    const line = lists.map(l => l.join(' ')).join(' / ');
    return lists.length === 1 ? '/ ' + line : line;
  }

  // The derived ladder (`// #core nug`). C is the core level of the given
  // names. At the cell level:
  // 1. An ancestor is a definition that a core or attached note of C passed
  //    through, outside the core definition. The definitions a note passed
  //    through are the ref frames of its chain from its cell-level owner
  //    outward.
  // 2. Its share is the part of the notes that passed through it that are
  //    core or attached. An ancestor with a share below 1/2 is not a level.
  // 3. A definition is real when it writes a note of its own (it is the
  //    cell-level owner of a note), or when, going inward from it along its
  //    notes, the first real definitions or cores reached are two or more
  //    different ones. A definition that is not real is a wrapper, and is not
  //    a level.
  // 4. A definition that is used once is a passage, not a shape that
  //    returns, and is not a level (a voice section that is mostly the
  //    subject).
  // 5. The height of a level ancestor is 1 plus the greatest height of the
  //    level ancestors inside it (0 when there are none).
  // 6. One level for each height, the greatest first, then the core; names
  //    in source order. Past options.maxLevels (4) heights, the ones nearest
  //    the core are kept.
  function deriveLadder(C, given) {
    const coreNames = new Set([...C.names, ...(C.cells || [])]);
    const recs = all.filter(rec => rec.sounding);
    const chainOf = rec => rec.cl.chain || rec.cl.frames;
    const paths = recs.map((rec, j) => {
      const fr = chainOf(rec), o = rec.cl.owner ? fr.indexOf(rec.cl.owner) : -1;
      const refs = [];
      for (let i = Math.max(o, 0); o >= 0 && i < fr.length; i++) if (fr[i].kind === 'ref') refs.push(i);
      return { fr, o, refs, kind: C.place[j].kind };
    });
    const total = new Map(), hit = new Map(), ancestor = new Set(), own = new Set();
    for (const P of paths) {
      if (P.o >= 0) own.add(P.fr[P.o].name);
      const on = P.kind === 'core' || P.kind === 'attached';
      for (const name of new Set(P.refs.map(i => P.fr[i].name))) {
        total.set(name, (total.get(name) || 0) + 1);
        if (!on) continue;
        hit.set(name, (hit.get(name) || 0) + 1);
        if (!coreNames.has(name)) ancestor.add(name);
      }
    }
    const share = name => (hit.get(name) || 0) / total.get(name);
    const realMemo = new Map();
    const real = name => {
      if (realMemo.has(name)) return realMemo.get(name);
      realMemo.set(name, false); // a definition that holds itself is not real by that
      let r = own.has(name);
      if (!r) {
        const reached = new Set();
        for (const P of paths) {
          for (const j of P.refs) {
            if (P.fr[j].name !== name) continue;
            for (let i = j - 1; i >= P.o; i--) {
              const f = P.fr[i];
              if (f.kind === 'ref' && (coreNames.has(f.name) || real(f.name))) { reached.add(f.name); break; }
            }
          }
        }
        r = reached.size >= 2;
      }
      realMemo.set(name, r);
      return r;
    };
    const level = new Set([...ancestor].filter(name => share(name) >= 0.5 && real(name) && (usesOf.get(name) || { size: 0 }).size >= 2));
    const inner = new Map([...level].map(name => [name, new Set()]));
    for (const P of paths) {
      const on = P.refs.filter(i => level.has(P.fr[i].name));
      for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) {
        const x = P.fr[on[a]].name, y = P.fr[on[b]].name;
        if (x !== y) inner.get(y).add(x);
      }
    }
    const heightMemo = new Map();
    const height = name => {
      if (heightMemo.has(name)) return heightMemo.get(name);
      heightMemo.set(name, 1);
      let h = 0;
      for (const x of inner.get(name)) h = Math.max(h, height(x));
      heightMemo.set(name, h + 1);
      return h + 1;
    };
    const src = trace.source || '';
    const at = name => {
      const m = new RegExp('^[ \\t]*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[ \\t]*=(?!=)', 'm').exec(src);
      return m ? m.index : Infinity;
    };
    const byHeight = new Map();
    for (const name of level) {
      const h = height(name);
      if (!byHeight.has(h)) byHeight.set(h, []);
      byHeight.get(h).push(name);
    }
    const max = options.maxLevels ?? 4;
    const heights = [...byHeight.keys()].sort((x, y) => x - y).slice(0, Math.max(0, max)).reverse();
    const lists = [...heights.map(h => byHeight.get(h).sort((x, y) => at(x) - at(y) || x.localeCompare(y))), given];
    const ancestors = [...ancestor].sort((x, y) => at(x) - at(y) || x.localeCompare(y)).map(name => ({
      name, share: round9(share(name)), real: real(name), height: level.has(name) ? height(name) : null }));
    return { lists, ancestors };
  }

  // The stops the slider shows, of the n stops of the model: every stop but
  // 5 (nesting), and 8 (themes) only when there is no focus level (`core`).
  // options.shown, an array of stop numbers, replaces the rule: numbers the
  // model does not have are left out, the rest are sorted, and stop 0 is
  // always first.
  function shownStops(n, core) {
    const given = options.shown;
    const list = Array.isArray(given)
      ? [...new Set(given.map(Number))].filter(k => Number.isInteger(k) && k > 0 && k < n).sort((a, b) => a - b)
      : Array.from({ length: n }, (_, k) => k).filter(k => k > 0 && k !== 5 && !(k === 8 && core));
    return [0, ...list];
  }

  // The stop before stop k: the last shown stop under k. Stop 0 has no
  // position in the model (the host adds pitch to stop 1), so it reads as 1.
  function stopBefore(k) {
    return Math.max(1, ...shown.filter(s => s < k));
  }

  // Units of a level: one for each entry, in source order (layOut orders and
  // places them). Returns the units and a map from entry to unit.
  function packUnits(entries) {
    const units = [], unitOf = new Map();
    for (const E of entries) {
      const U = { kind: 'entry', id: E.id, name: E.name, count: E.count, width: E.shownLength };
      units.push(U);
      unitOf.set(E, U);
    }
    return { units, unitOf };
  }

  // The position of rec on its own slot of level B, from the start of its unit.
  function slotPos(B, rec, a) {
    const R = B.info.get(rec);
    const p = { t: R.shownOff, step: z(a.body.s), d: R.shown };
    if (R.capped) p.capped = true;
    return p;
  }

  // Order and place of the units of level Lv at stop k, then positions,
  // focus entries and the summary. The stop before (b) is the last shown
  // stop under k (stopBefore), so that no note passes through the layout of
  // a stop the slider does not show. The key of a unit is the smallest x at
  // stop b of its notes that are shown there; when b is 8, a note on the
  // residue marker does not count, unless the unit has no other notes.
  // Ties keep source order. The residue marker comes last. At the cells stop
  // (Lv.keep) a unit starts at its key when there is room, and otherwise
  // right after the unit before it; at a focus level the units are packed
  // side by side from 0. Each place `h` is { kind, U, r } (r: the position
  // from the start of U) or { kind: 'hidden' }. Attached notes add no
  // position. A hidden note keeps the position of the stop before.
  function layOut(Lv, k) {
    const { place, units } = Lv;
    const b = stopBefore(k);
    const key = new Map(), any = new Map();
    const low = (m, U, t) => m.set(U, Math.min(m.has(U) ? m.get(U) : Infinity, t));
    place.forEach((h, j) => {
      if (!h.U) return;
      const p = notes[j].pos[b];
      low(any, h.U, p.t);
      if (!p.hidden && !(b === 8 && notes[j].fold8.kind === 'residue')) low(key, h.U, p.t);
    });
    const keyOf = U => (key.has(U) ? key.get(U) : any.has(U) ? any.get(U) : Infinity);
    const order = units.map((U, i) => ({ U, i }))
      .sort((a, b) => (a.U.kind === 'residue') - (b.U.kind === 'residue') || keyOf(a.U) - keyOf(b.U) || a.i - b.i)
      .map(o => o.U);
    let x = 0;
    for (const U of order) {
      U.x = Lv.keep && Number.isFinite(keyOf(U)) ? Math.max(x, keyOf(U)) : x;
      x = U.x + U.width + gap;
      U.keys = new Set();
      U.notes = 0;
    }
    notes.forEach((n, j) => {
      const h = place[j];
      if (!h.U) { n.pos[k] = { ...n.pos[b], hidden: true }; return; }
      const p = n.pos[k] = { ...h.r, t: h.U.x + h.r.t };
      if (h.kind !== 'attached') h.U.keys.add(r9(p.t) + '|' + r9(p.step));
      h.U.notes++;
      if (h.kind === 'attached') h.U.attached = (h.U.attached || 0) + 1;
    });
    for (const U of order) { U.positions = U.keys.size; delete U.keys; }
    const at = place.map(h => ({ kind: h.kind, unit: h.U ? h.U.id : null, entry: h.U && h.U.kind === 'entry' ? h.U.id : null, host: h.host ?? null }));
    const hidden = place.filter(h => h.kind === 'hidden').length;
    const info = { names: Lv.names, ...(Lv.cells && Lv.cells.length ? { cells: Lv.cells } : {}), missing: Lv.missing, kind: Lv.kind, units: order, shown: place.length - hidden,
      attached: place.filter(h => h.kind === 'attached').length, hidden };
    return { kind: Lv.kind, title: Lv.title, at, units: order, info, counts: Lv.counts };
  }

  // The cells stop (no focus level): the themes of stop 8 open to the cell
  // level. A note that sits on a theme at stop 8 goes to the place of its
  // slot's own note (fold8.rep) on that note's cell-level entry. Only the
  // entries that a theme reaches are shown. Found units (showFound) keep
  // their stop 8 layout, and the residue marker stays one position. With no
  // theme at stop 8, every note opens in place and all entries are shown.
  function cellsLevel(L) {
    const recOf = [];
    for (const rec of all) if (rec.sounding) recOf[rec.note.id] = rec;
    const units8 = th.summary.units[8];
    const host = notes.map((n, k) => {
      if (!themed) return { kind: 'cell', rec: recOf[k] };
      const u = units8[th.notes[k].unit8];
      if (u.kind === 'theme') return { kind: 'cell', rec: recOf[n.fold8.rep] };
      return { kind: u.kind, u };
    });
    const reached = new Set(host.filter(h => h.rec).map(h => L.info.get(h.rec).I.entry));
    const units = [], unitOf = new Map();
    const add = (key, U) => { units.push(U); unitOf.set(key, U); };
    for (const E of L.entryList) if (reached.has(E)) add(E, { kind: 'entry', id: E.id, name: E.name, count: E.count, width: E.shownLength });
    for (const u of units8) if (u.kind === 'found' && host.some(h => h.u === u)) add(u, { kind: 'found', id: u.id, name: u.name, width: u.width });
    const res = units8.find(u => u.kind === 'residue');
    if (res && host.some(h => h.kind === 'residue')) add(res, { kind: 'residue', id: 'residue', name: null, width: res.width });
    const place = host.map((h, k) => {
      if (h.rec) return { kind: 'cell', U: unitOf.get(L.info.get(h.rec).I.entry), r: slotPos(L, h.rec, h.rec.cl) };
      const U = unitOf.get(h.u);
      if (h.kind === 'found') {
        const p8 = notes[k].pos[8];
        const r = { t: p8.t - h.u.x, step: p8.step, d: p8.d };
        if (p8.capped) r.capped = true;
        return { kind: 'found', U, r };
      }
      return { kind: 'residue', U, r: { t: 0, step: 0, d: U.width } };
    });
    return { kind: 'cells', title: 'cells', keep: true, place, units, names: [], missing: [], counts: null };
  }

  function shapeLevel(names) {
    const named = new Set(names);
    const level = { named, inside: () => false, part: () => false, fan: () => false, uses: () => 0 };
    const an = new Map();
    for (const rec of phrases) {
      const a = analysePip(rec.pip, level, null, framesFor(rec));
      if (a.instanceKey === null) a.instanceKey = `p${rec.voice}:${rec.index}`;
      an.set(rec, a);
    }
    const A = rec => an.get(rec);
    const B = buildLevel(phrases, A, rec => `${rec.voice}|${A(rec).instanceKey}`, gap, capWidth, true);
    const { units, unitOf } = packUnits(B.entryList.filter(E => E.name != null && named.has(E.name)));
    const place = all.filter(rec => rec.sounding).map(rec => {
      const U = unitOf.get(B.info.get(rec).I.entry);
      return U ? { kind: 'shape', U, r: slotPos(B, rec, A(rec)) } : { kind: 'hidden' };
    });
    const found = names.filter(name => units.some(U => U.name === name));
    return { kind: 'shapes', place, units, names: found, missing: names.filter(name => !found.includes(name)), counts: null };
  }

  // A core name whose definition writes no pips of its own (`S = a, b, c`)
  // is a composite core. It has no cell-level entry; its notes sit on the
  // entries that they reach (here a, b, rn and c). A note is a core note of
  // a composite when it passed through it: other uses of the same entries
  // are not. `cells` lists the entries a composite reaches, by name, and
  // `missing` only the names that are not definitions.
  function coreLevel(L, given) {
    const recs = all.filter(rec => rec.sounding);
    const entryOf = rec => L.info.get(rec).I.entry;
    const chainOf = rec => rec.cl.chain || rec.cl.frames;
    const refTo = (rec, set) => chainOf(rec).some(f => f.kind === 'ref' && set.has(f.name));
    const names = [], composite = [], missing = [];
    for (const name of given) {
      if (L.entryList.some(E => E.name === name)) names.push(name);
      else if (recs.some(rec => refTo(rec, new Set([name])))) composite.push(name);
      else missing.push(name);
    }
    const comp = new Set(composite);
    const viaEntries = new Set(comp.size ? recs.filter(rec => refTo(rec, comp)).map(entryOf) : []);
    const isCore = rec => names.includes(entryOf(rec).name) || (viaEntries.has(entryOf(rec)) && refTo(rec, comp));
    const cells = [...new Set([...viaEntries].map(E => E.name).filter(name => name != null && !names.includes(name)))];
    // The key of a definition use: the voice and every frame from the use
    // outward (as in usesOf).
    const useKey = (rec, i) => rec.voice + '|' + chainOf(rec).slice(i).map(frameKey).join('/');
    const writes = new Set(recs.filter(rec => rec.cl.owner).map(rec => rec.cl.owner.name));
    const coreAt = new Map(); // host use key -> core recs in it
    for (const rec of recs) {
      if (!isCore(rec)) continue;
      const fr = chainOf(rec), o = fr.indexOf(rec.cl.owner);
      for (let i = o + 1; o >= 0 && i < fr.length; i++) {
        if (fr[i].kind !== 'ref' || !writes.has(fr[i].name)) continue;
        const key = useKey(rec, i);
        if (!coreAt.has(key)) coreAt.set(key, []);
        coreAt.get(key).push(rec);
        break;
      }
    }
    const { units, unitOf } = packUnits(L.entryList.filter(E => names.includes(E.name) || viaEntries.has(E)));
    const own = rec => ({ U: unitOf.get(entryOf(rec)), r: slotPos(L, rec, rec.cl) });
    const counts = { stated: 0, bent: 0, split: 0, attached: 0, hidden: 0 };
    const place = recs.map(rec => {
      const n = rec.note;
      if (isCore(rec)) {
        counts.stated++;
        if (n.split) counts.split++;
        else if (n.cellBent) counts.bent++;
        return { kind: 'core', ...own(rec) };
      }
      const o = rec.cl.owner ? chainOf(rec).indexOf(rec.cl.owner) : -1;
      const list = o >= 0 && coreAt.get(useKey(rec, o));
      if (!list) { counts.hidden++; return { kind: 'hidden' }; }
      let best = null;
      for (const c of list) {
        const dt = Math.abs(c.t - rec.t), bt = best && Math.abs(best.t - rec.t);
        if (!best || dt < bt - EPS || (Math.abs(dt - bt) <= EPS && c.t < best.t)) best = c;
      }
      counts.attached++;
      return { kind: 'attached', ...own(best), host: rec.cl.owner.name };
    });
    return { kind: 'core', place, units, names: [...names, ...composite], cells, missing, counts };
  }
}

// Instance tree per voice: definition uses and operator copies, outermost
// first, with runs of literal pips as leaves. Concatenation is transparent.
function buildInstanceTrees(all, nVoices) {
  const roots = [];
  for (let v = 0; v < nVoices; v++) roots.push({ kind: 'voice', voice: v, level: 0, t0: Infinity, t1: -Infinity, first: Infinity, last: -1, children: [] });
  for (const rec of all) {
    const root = roots[rec.voice];
    let node = root;
    touch(node, rec);
    const fr = rec.a.frames;
    let level = 0;
    for (let i = fr.length - 1; i >= 1; i--) {
      const f = fr[i];
      if (f.kind === 'op' && (transparent(f) || f.kept)) continue;
      const key = frameKey(f);
      let child = node._map && node._map.get(key);
      if (!child) {
        if (f.kind === 'ref') level++;
        child = f.kind === 'ref'
          ? { kind: 'ref', name: f.name, use: f.use, pos: f.pos, level }
          : { kind: 'op', op: f.op, app: f.app, copy: f.copy, arg: f.arg, exact: f.exact, reverse: !!f.reverse, level };
        Object.assign(child, { t0: Infinity, t1: -Infinity, first: Infinity, last: -1, children: [] });
        (node._map ||= new Map()).set(key, child);
        node.children.push(child);
      } else if (f.kind === 'ref') level++;
      node = child;
      touch(node, rec);
    }
    // Leaf: a run of literal pips (or edited pips) directly under this node.
    const lit = fr[0] && fr[0].kind === 'lit' ? fr[0] : null;
    const lastChild = node.children[node.children.length - 1];
    if (lastChild && lastChild.kind === 'lit' && lastChild.last === rec.index - 1) {
      touch(lastChild, rec);
      if (lit && lit.pos != null) lastChild.pos = Math.min(lastChild.pos ?? Infinity, lit.pos);
    } else {
      const leaf = { kind: 'lit', level: level + 1, pos: lit ? lit.pos : null, edited: !lit, t0: Infinity, t1: -Infinity, first: Infinity, last: -1, children: [] };
      touch(leaf, rec);
      node.children.push(leaf);
    }
  }
  const clean = n => { delete n._map; n.children.forEach(clean); return n; };
  return roots.map(clean);
}

// Overlapping phrases (elision, in development). A note that two phrases
// share is one sounding attack with one owner in the instance tree and the
// counts (its left phrase), and one membership for each phrase it belongs
// to. Returns { uses, joins, counts }, apart from the instance tree:
//   uses   one entry per definition use: { use, name, pos, voice, notes },
//          the notes of the use through every path, shared notes included
//   joins  one entry per evaluation of an elision (trace.elisions, in the
//          order of evaluation): its decision (token, pos, end, width,
//          optional, joined, shared, leftCount, rightCount, mismatch), its
//          voice (null when none of its pips is in the output, as for
//          [] <?> []) and its shared notes. A named join (<Tail>) has
//          `witness`: { name, pos, count, use }, the evidence for the join.
//          It is not a membership: no note belongs to the witness.
//   counts { attacks, memberships }: the shared notes, and their phrase
//          memberships
// A shared note also gets `uses`: one { owner, use, refs, joins } per path
// (refs and joins outermost first; the first is its primary history).
function phraseMemberships(all, decisions = []) {
  const uses = new Map(), joins = new Map();
  for (const d of decisions) joins.set(d, { ...d, voice: null, notes: [] });
  let attacks = 0, memberships = 0;
  for (const rec of all) {
    const fr = rec.a.frames;
    const shared = fr.some(f => f.shared);
    const paths = shared ? golden.crux_trace_paths(rec.pip) : [fr];
    const id = rec.note ? rec.note.id : null;
    for (const path of paths) {
      for (const f of path) {
        if (f.kind === 'ref' && id !== null) {
          let u = uses.get(f.use);
          if (!u) uses.set(f.use, (u = { use: f.use, name: f.name, pos: f.pos, voice: rec.voice, notes: [] }));
          if (u.notes[u.notes.length - 1] !== id) u.notes.push(id);
        }
        if (f.elision && !joins.has(f.elision)) joins.set(f.elision, { ...f.elision, voice: null, notes: [] });
        if (f.elision && joins.get(f.elision).voice === null) joins.get(f.elision).voice = rec.voice;
        if (f.elision && f.shared && id !== null && f.copy === 0) {
          const J = joins.get(f.elision);
          if (!J.notes.includes(id)) J.notes.push(id);
        }
      }
    }
    if (paths.length < 2 || id === null) continue;
    attacks++;
    memberships += paths.length;
    rec.note.uses = paths.map(path => {
      const a = analyseFrames(path, rec.pip, null, null);
      const out = path.slice().reverse();
      return {
        owner: a.owner ? a.owner.name : null, use: a.owner ? a.owner.use : null,
        refs: out.filter(f => f.kind === 'ref').map(f => ({ name: f.name, use: f.use })),
        joins: out.filter(f => f.elision).map(f => ({ token: f.elision.token, pos: f.elision.pos, side: f.copy, index: f.index,
          witness: f.elision.witness ? f.elision.witness.name : null })),
      };
    });
  }
  for (const u of uses.values()) u.notes.sort((x, y) => x - y);
  return { uses: [...uses.values()].sort((x, y) => x.use - y.use), joins: [...joins.values()], counts: { attacks, memberships } };
}

// Selection over phrase memberships. sel is { note: id } or { use }. Returns
// { uses, notes, shared }: the definition uses selected (for a note, every
// phrase it belongs to; for a use, that use), the notes of those uses, and
// the notes among them that more than one phrase shares, each with its uses.
function foldSelect(model, sel) {
  const byUse = new Map(model.memberships.uses.map(u => [u.use, u]));
  let picked;
  if (sel && sel.note != null) {
    const n = model.notes[sel.note];
    if (!n) return { uses: [], notes: [], shared: [] };
    picked = n.uses ? n.uses.map(u => u.use) : [n.ownerUse];
  } else picked = [sel && sel.use];
  picked = [...new Set(picked)].filter(u => byUse.has(u));
  const notes = new Set();
  for (const u of picked) for (const id of byUse.get(u).notes) notes.add(id);
  const ids = [...notes].sort((x, y) => x - y);
  return {
    uses: picked.map(u => ({ use: u, name: byUse.get(u).name })),
    notes: ids,
    shared: ids.filter(id => model.notes[id].uses).map(id => ({ note: id, uses: model.notes[id].uses.map(u => ({ use: u.use, name: u.owner })) })),
  };
}

function touch(n, rec) {
  n.t0 = Math.min(n.t0, rec.t);
  n.t1 = Math.max(n.t1, rec.t + rec.d);
  n.first = Math.min(n.first, rec.index);
  n.last = Math.max(n.last, rec.index);
  if (rec.sounding) n.notes = (n.notes || 0) + 1;
}

golden.crux_fold_model = foldModel;
golden.crux_fold_select = foldSelect;

// The run options of crux_trace, from the options of a fold entry point:
// frameDuration (12.0) and seedEnv, the host's bindings (14.0).
function frameOption(options) {
  if (!options) return undefined;
  const out = {};
  if (options.frameDuration != null) out.frameDuration = options.frameDuration;
  if (options.seedEnv) out.seedEnv = options.seedEnv;
  return Object.keys(out).length ? out : undefined;
}
golden.crux_fold = function (source, options) {
  return foldModel(golden.crux_trace(source, frameOption(options)), options);
};

})();

// --- src/fold/tiers.js ---
(function () {
// Crux tiers: how the notes of a program divide between the core, the levels
// and the rest, for `// #core` as written.
//
//   golden.crux_read_core(text, names) -> { names, levels, missing } or null
//     text is the value of `// #core`. With a `/` the last group is the core
//     and the groups before it are levels, outermost first. Without one, all
//     the names are the core and there are no levels. names is the list of
//     definition names; a name that is not one goes to missing. Unlike the
//     fold (model.js), no level is derived: only the levels written count.
//
//   golden.crux_tier_notes(trace, source) -> [{ refs, home }]
//     One entry for each note that sounds (not `r`, not `x`), voice by voice.
//     trace is the result of golden.crux_trace(source). refs are the names of
//     the definitions the note passed through, innermost first. home is the
//     definition whose line holds the note's literal pip, or null for a pip
//     written in a voice line.
//
//   golden.crux_tiers(notes, core) -> counts
//     notes as crux_tier_notes gives them; core as crux_read_core gives it.
//       via        notes that pass through a core name
//       own        notes whose home is a core name
//       levelVia   notes that pass through a level but not a core name
//       levelAll   notes that pass through a level (a level derived from the
//                  core reaches the core too, so these can also be in via)
//       rest       the other notes: via + levelVia + rest is the note count
//       restRoots, restCounts
//                  the homes of the rest and their counts, largest first,
//                  then by name; '(voice)' for pips written in a voice line
//
//   golden.crux_program_tiers(source, options) -> { notes, core, ...counts } or null
//     The three above for one program text. options.core is the text of the
//     `// #core` line; the host reads it, since Crux does not read comments.
//     null without options.core.
//
// Golden (golden.CruxMot.stats), tools/fold-report.js and Wad report these
// numbers, so they agree. See docs/crux-fold.md in Disrupterbox.
// The run options of crux_trace, from the options of a fold entry point:
// frameDuration (12.0) and seedEnv, the host's bindings (14.0).
function frameOption(options) {
  if (!options) return undefined;
  const out = {};
  if (options.frameDuration != null) out.frameDuration = options.frameDuration;
  if (options.seedEnv) out.seedEnv = options.seedEnv;
  return Object.keys(out).length ? out : undefined;
}

const DEF_LINE = /^([A-Za-z_][A-Za-z0-9_]*)\s*:?=\s*(.*?)\s*(\/\/\s*(.*))?$/;

function readCore(text, names) {
  if (!text || !String(text).trim()) return null;
  const groups = String(text).split('/').map(g => g.trim().split(/\s+/).filter(Boolean));
  const core = groups.pop();
  const levels = groups.filter(g => g.length);
  const known = new Set(names);
  const missing = [...levels.flat(), ...core].filter(n => !known.has(n));
  const coreKnown = core.filter(n => known.has(n));
  if (!coreKnown.length) return { names: [], levels: [], missing };
  return { names: coreKnown, levels: levels.map(g => g.filter(n => known.has(n))).filter(g => g.length), missing };
}

// The definitions of a program, one per line, with the offsets of their lines.
function defLines(source) {
  const defs = [];
  let off = 0;
  for (const line of String(source).split('\n')) {
    const m = line.match(DEF_LINE);
    if (m) defs.push({ name: m[1], pos: off, end: off + line.length });
    off += line.length + 1;
  }
  return defs;
}

function tierNotes(trace, source) {
  const defs = defLines(source);
  const defAt = pos => {
    if (typeof pos !== 'number') return null;
    let best = null;
    for (const d of defs) if (d.pos <= pos) best = d;
    return best && pos <= best.end ? best : null;
  };
  const notes = [];
  for (const sec of trace.sections) {
    for (const p of sec.values) {
      if (p.tag === 'r' || p.tag === 'x') continue;
      const frames = golden.crux_trace_frames(p);
      const lit = frames[0] && frames[0].kind === 'lit' ? frames[0] : null;
      const d = lit ? defAt(lit.pos) : null;
      notes.push({ refs: frames.filter(f => f.kind === 'ref').map(f => f.name), home: d ? d.name : null });
    }
  }
  return notes;
}

function tiers(notes, core) {
  const names = new Set((core && core.names) || []);
  const levels = new Set(((core && core.levels) || []).flat());
  const through = (n, set) => n.refs.some(r => set.has(r));
  const out = { via: 0, own: 0, levelVia: 0, levelAll: 0, rest: 0, restRoots: [], restCounts: [] };
  const restBy = new Map();
  for (const n of notes) {
    if (names.has(n.home)) out.own++;
    const inLevel = levels.size > 0 && through(n, levels);
    if (inLevel) out.levelAll++;
    if (through(n, names)) { out.via++; continue; }
    if (inLevel) { out.levelVia++; continue; }
    const home = n.home || '(voice)';
    restBy.set(home, (restBy.get(home) || 0) + 1);
  }
  const rest = [...restBy].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  out.rest = notes.length - out.via - out.levelVia;
  out.restRoots = rest.map(r => r[0]);
  out.restCounts = rest.map(r => r[1]);
  return out;
}

function programTiers(source, options = {}) {
  const text = options.core;
  if (!text || !String(text).trim()) return null;
  const trace = golden.crux_trace(source, frameOption(options));
  const core = readCore(text, defLines(source).map(d => d.name));
  if (!core || !core.names.length) return null;
  const notes = tierNotes(trace, source);
  return { notes: notes.length, core, ...tiers(notes, core) };
}

golden.crux_read_core = readCore;
golden.crux_tier_notes = tierNotes;
golden.crux_tiers = tiers;
golden.crux_program_tiers = programTiers;

})();

// --- src/fold/metrics.js ---
(function () {
// Crux reduction metrics: how well a program derives its music from melodic
// roots (or `#core`) through faithful, hierarchical structural transformations.
//
//   golden.crux_reduction_metrics(trace, source, options) -> metrics
//     trace is the result of golden.crux_trace(source).
//     options (all optional):
//       defs   [{ name, value: [{ s, d }] }]  (evaluated definition values)
//       core   { names, levels, missing }     (result of golden.crux_read_core),
//              or the text of a `// #core` line, read with crux_read_core.
//              Without it there is no core. The metrics do not read
//              comments: a host reads `// #core` and passes it.
//
//   golden.crux_program_metrics(source, options) -> metrics
//     Runs golden.crux_trace(source) and returns
//     reductionMetrics(trace, source, options).
//
// Rules:
// - Melodic floor: a definition carries melodic structure only when it has at
//   least 2 sounding notes and at least 2 distinct pitch steps (at least 1
//   non-zero interval). 1-note mots (A = [0]) and scalar constants (P = 3)
//   carry zero melodic lineage.
// - Constant-pitch repeated mots (len >= 2, 1 distinct pitch, e.g. hold = [0:4]
//   or a single-note ground bass) cannot originate structural melodic credit,
//   but honest placement via `*`, `||`, `z` or rhythm-only `.` lands in the
//   smaller tier (transposed / rhythmic / pedal) rather than literal residue.
//   Attempting to smuggle a melody onto a pedal mot via pitched `.` or heavy
//   `@` edits lands in literal.
// - Structural ops (full tier): `^` (excluding `^ 0`), retrograde (`X rev`),
//   `~`, `\`, `z`/`zip`/`.,`, `>>`, `/`, `f`, `s`, postfix `...`, `l`, pitched `.` (1-to-1
//   non-zero step delta or pitched split), and faithful `@` bends.
// - `rev` of a palindrome (the same steps and durations backward) is a
//   repetition. A score that defines its own `rev` gets no credit by the name.
// - Smaller tier: `*` (transposition / sequence fan), `|` / `||` (uniform
//   scaling), rhythm-only `.`, and honest pedal/ostinato placement.
// - Non-transformative (zero credit): verbatim repetition (`:`, bare `,`,
//   unchanged `ref`).
// - Per-hop fidelity gate: an `@` application is faithful only when at least 2
//   distinct operand slots survive unedited (`keptSlots >= 2`) and at least
//   50% of the notes in that application are kept (`kept / total >= 0.5`).
//   Unfaithful `@` edits or `^ 0` break melodic lineage at that hop.
// - Per-hop fidelity metric: mean survival ratio across faithful structural
//   generations (1.0 for a generation with no `@` bends, `kept / total` for a
//   faithful `@` hop).
//
// - Two operands, two lines of descent (16.1.3). A note of `A * B`, `A ^ B` or
//   `A . B` comes from a pip of A and from a pip of B. Each line of descent is
//   judged by the rules above, and the best one counts: structural, then
//   smaller, then repetition, then literal. So `cell * tune` scores as
//   `tune * cell` does. The right side is a line of descent only when it moves
//   the notes by two steps or more that differ: a rhythm, a scalar or a
//   constant on the right gives the notes no shape.
//
// Shared by Golden (golden.CruxMot.stats), tools/fold-report.js, and
// scripts/backfill_crux_program_stats.mjs so every host reports the same
// numbers.
// The run options of crux_trace, from the options of a fold entry point:
// frameDuration (12.0) and seedEnv, the host's bindings (14.0).
function frameOption(options) {
  if (!options) return undefined;
  const out = {};
  if (options.frameDuration != null) out.frameDuration = options.frameDuration;
  if (options.seedEnv) out.seedEnv = options.seedEnv;
  return Object.keys(out).length ? out : undefined;
}

const DEF_LINE = /^([A-Za-z_][A-Za-z0-9_]*)\s*:?=\s*(.*?)\s*(\/\/\s*(.*))?$/;
// '...' is the trace name of postfix ... and .. (13.0), which replaced postfix s.
const STRUCT_OPS = new Set(['^', '~', '\\', 'z', '.,', '>>', 'f', 's', '...', 'l', '/']);
const INLINE_SHAPE_OPS = new Set(['^', '~', '\\', 'z', '.,', '>>', 'f', 's', '...', 'l', '/', '.', '@']);

function roundTo(x, places) {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

function contourOf(steps) {
  if (!steps.length) return '';
  const base = steps[0];
  return steps.map(s => String(roundTo(s - base, 3))).join(',');
}

function parseDefLines(source) {
  const defs = [], lines = [];
  for (const line of String(source).split('\n')) {
    const m = line.match(DEF_LINE);
    if (m) {
      defs.push({ name: m[1], expr: m[2] });
      lines.push(line);
    }
  }
  return { defs, lines };
}

function evaluateDefs(source, run) {
  const { defs, lines } = parseDefLines(source);
  if (!defs.length) return defs;
  // The replay leaves out the declaration line, so the program's declared
  // frame duration goes in as the run option, ahead of the host's (12.0).
  try {
    const declared = golden.parse(source, run && run.seedEnv).frameDeclared;
    if (declared != null) run = { ...run, frameDuration: declared };
  } catch (e) { /* the source does not parse: the replay fails the same way */ }
  try {
    const r = golden.crux_interp(lines.join('\n') + '\n' + defs.map(d => d.name).join('\n!\n'), run && run.seedEnv, run);
    if (r.sections.length === defs.length) {
      defs.forEach((d, k) => {
        d.value = r.sections[k].values.map(p => ({ s: p.tag === 'r' || p.tag === 'x' ? null : p.step, d: p.timeScale }));
      });
      return defs;
    }
  } catch (e) { /* fall back to per-definition evaluation */ }
  for (let k = 0; k < defs.length; k++) {
    try {
      const r = golden.crux_interp(lines.slice(0, k + 1).join('\n') + '\n' + defs[k].name, run && run.seedEnv, run);
      defs[k].value = r.sections[0].values.map(p => ({ s: p.tag === 'r' || p.tag === 'x' ? null : p.step, d: p.timeScale }));
    } catch (e) {
      defs[k].value = [];
    }
  }
  return defs;
}

// `X rev` (16.0) is a call of a primitive operator, so the trace has a hole
// frame `_` and a use of the name `rev`. Here it becomes one operator frame.
// size is the length of X: rev reads slot index of X at size - 1 - index.
function readRev(frames) {
  return frames.map((f, i) => {
    if (f.kind !== 'ref' || !f.call || f.name !== 'rev') return f;
    const hole = frames[i - 1];
    const size = hole && hole.op === '_' ? hole.index + f.index + 1 : null;
    return { kind: 'op', op: 'rev', app: `rev${f.use}`, index: f.index, size, reverse: true };
  });
}

// The most lines of descent read for one note. Nested fans multiply them.
const MAX_LINES = 32;

// The apps of `*`, `^` and `.` whose right side has a shape: right-hand pips of
// two or more different steps, that come from somewhere. The act of a rhythm
// (`act`) is not a pitch.
function shapedRights(trace) {
  const steps = new Map();
  const seen = new Set();
  const visit = first => {
    for (let f = first; f && !seen.has(f); f = f.next) {
      seen.add(f);
      if (!f.right || !f.right.arg || !f.arg) continue;
      let s = steps.get(f.app);
      if (!s) { s = new Set(); steps.set(f.app, s); }
      s.add(roundTo(f.arg.step, 4));
      visit(f.right.origin);
    }
  };
  for (const sec of trace.sections || []) for (const p of sec.values || []) visit(p.origin);
  return new Set([...steps].filter(([, s]) => s.size >= 2).map(([app]) => app));
}

// Every line of descent of a pip, each innermost frame first. The first is the
// left one, as golden.crux_trace_frames gives it. On a line that goes through a
// right side, the frame of the operator is seen from there (`arg` is the
// left-hand pip), and the frames below it get an app of their own for each
// playing of the right side. In a `*` each playing is also a use of its own, as
// `X * [0, 0]` uses X twice. A line through a right side with no shape is `shapeless`. It
// can only show a pedal mot.
function linesOfDescent(pip, shaped) {
  const below = first => {
    const chain = [];
    for (let f = first; f; f = f.next) chain.push(f);
    chain.reverse();
    const lines = [chain];
    chain.forEach((f, i) => {
      if (!f.right || !f.right.arg) return;
      // In a fan each left-hand pip plays the right side once. A dot plays it
      // once for each turn of its cycle, where left and right step together.
      const pass = f.op === '.' ? f.index - f.right.index : f.index;
      const mark = `<${f.app}:${pass}`;
      const seen = { ...f, app: `${f.app}>`, copy: pass, index: f.right.index, arg: f.right.arg, right: undefined };
      for (const line of below(f.right.origin)) {
        if (lines.length >= MAX_LINES) return;
        const own = line.map(g => (g.kind === 'op' ? { ...g, app: `${g.app}${mark}` }
          : g.kind === 'ref' && f.op === '*' ? { ...g, use: `${g.use}${mark}` } : g));
        const whole = [...own, seen, ...chain.slice(i + 1)];
        whole.shapeless = Boolean(line.shapeless) || !shaped.has(f.app);
        lines.push(whole);
      }
    });
    return lines;
  };
  return below(pip.origin);
}

// The key of one playing of an inline operator: its app, the outermost
// definition use around it, and its copy in each `*` around it. A sequence of a
// shape is the shape again, not one longer shape.
function playingOf(frames, i, fans = '*') {
  let use = 0;
  const copies = [];
  for (let k = i + 1; k < frames.length; k++) {
    if (frames[k].kind === 'ref') use = frames[k].use;
    else if (fans.includes(frames[k].op)) copies.push(frames[k].copy);
  }
  return `${frames[i].app}|${use}|${copies.join('.')}`;
}

function buildDefInfo(rawDefs) {
  const map = new Map();
  for (const d of rawDefs) {
    const steps = (d.value || []).filter(p => p && p.s != null).map(p => p.s);
    const len = steps.length;
    const distinctSteps = new Set(steps.map(s => roundTo(s, 4))).size;
    map.set(d.name, {
      name: d.name,
      len,
      steps,
      distinctSteps,
      isMelodic: len >= 2 && distinctSteps >= 2,
      isPedal: len >= 2 && distinctSteps === 1,
      contour: contourOf(steps),
    });
  }
  return map;
}

function reductionMetrics(trace, source, options = {}) {
  const rawDefs = Array.isArray(options.defs) ? options.defs : evaluateDefs(source, frameOption(options));
  const defMap = buildDefInfo(rawDefs);

  let core = options.core ?? null;
  if (typeof core === 'string') {
    core = typeof golden.crux_read_core === 'function'
      ? golden.crux_read_core(core, [...defMap.keys()])
      : null;
  }
  const hasCore = Boolean(core && Array.isArray(core.names) && core.names.length > 0);
  const coreNames = new Set(hasCore ? core.names : []);
  const validCoreNames = new Set([...coreNames].filter(n => {
    const d = defMap.get(n);
    return d && d.isMelodic;
  }));

  // Pre-pass: gather all sounding notes with their frames, plus per-app stats
  // for `@` (per-instance fidelity), `.` (pitched vs rhythm-only), def reuse,
  // and inline structural op contours.
  const allNotes = [];
  const shaped = shapedRights(trace);
  const defUses = new Map();       // defName -> Set<useId>
  const atStats = new Map();       // app -> { total, kept, keptSlots: Set<index> }
  const dotStats = new Map();      // app -> { pitched, split, splitSteps: Map<index, Set<step>> }
  const opInstances = new Map();   // playingOf(frames, i) -> number[] (steps)
  const revSlots = new Map();      // playing of a rev -> { size, slots: Map<index, 'step|duration'> }

  for (const sec of trace.sections || []) {
    for (const p of sec.values || []) {
      if (p.tag === 'r' || p.tag === 'x') continue;
      const lines = linesOfDescent(p, shaped).map(l => {
        const frames = defMap.has('rev') ? l.slice() : readRev(l);
        frames.shapeless = Boolean(l.shapeless);
        return frames;
      });
      allNotes.push({ p, lines });
      // The lines of one note share the frames outside the operator where they
      // part. Each operator counts the note once.
      const counted = new Set();
      for (const frames of lines) for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        if (f.kind === 'op') {
          if (counted.has(f.app)) continue;
          counted.add(f.app);
        }
        if (f.kind === 'ref') {
          if (frames.shapeless) continue;
          let s = defUses.get(f.name);
          if (!s) { s = new Set(); defUses.set(f.name, s); }
          s.add(f.use);
        } else if (f.kind === 'op') {
          if (f.op === 'rev') {
            const key = playingOf(frames, i, '*^');
            let st = revSlots.get(key);
            if (!st) { st = { size: f.size, slots: new Map() }; revSlots.set(key, st); }
            if (!st.slots.has(f.index)) st.slots.set(f.index, `${roundTo(p.step, 4)}|${roundTo(p.timeScale, 6)}`);
          }
          if (f.op === '@') {
            let st = atStats.get(f.app);
            if (!st) { st = { total: 0, kept: 0, keptSlots: new Set() }; atStats.set(f.app, st); }
            st.total++;
            if (f.kept) {
              st.kept++;
              if (typeof f.index === 'number' && f.index >= 0) st.keptSlots.add(f.index);
            }
          } else if (f.op === '.') {
            let st = dotStats.get(f.app);
            if (!st) { st = { pitched: false, split: false, splitSteps: new Map() }; dotStats.set(f.app, st); }
            if (f.exact && f.arg && Math.abs(f.arg.step) > 1e-6) {
              st.pitched = true;
            } else if (!f.exact) {
              st.split = true;
              if (f.out && typeof f.out.step === 'number') {
                const idx = typeof f.index === 'number' ? f.index : -1;
                let ss = st.splitSteps.get(idx);
                if (!ss) { ss = new Set(); st.splitSteps.set(idx, ss); }
                ss.add(roundTo(f.out.step, 4));
                if (ss.size > 1) st.pitched = true;
              }
            }
          }
          if (f.reverse || INLINE_SHAPE_OPS.has(f.op)) {
            const key = playingOf(frames, i);
            let arr = opInstances.get(key);
            if (!arr) { arr = []; opInstances.set(key, arr); }
            arr.push(p.step);
          }
        }
      }
    }
  }

  const isFaithfulAt = app => {
    const st = atStats.get(app);
    if (!st || !st.total) return true;
    return st.keptSlots.size >= 2 && (st.kept / st.total) >= 0.5;
  };
  const atFidelity = app => {
    const st = atStats.get(app);
    return st && st.total ? st.kept / st.total : 1;
  };
  // A slot with no entry is a rest, or a note that a later operator took away.
  const isPalindrome = (frames, i) => {
    const { size, slots } = revSlots.get(playingOf(frames, i, '*^'));
    if (size == null) return false;
    for (let i = 0; i < size; i++) if (slots.get(i) !== slots.get(size - 1 - i)) return false;
    return true;
  };
  const isPitchedDot = app => {
    const st = dotStats.get(app);
    return Boolean(st && st.pitched);
  };

  // Root contours so identity-equivalent transforms (e.g. retrograde of a
  // palindrome) do not inflate the distinct derived shape count.
  const rootContours = new Set();
  const coreContours = new Set();
  for (const [name, d] of defMap) {
    if (validCoreNames.has(name)) coreContours.add(d.contour);
  }

  let total = allNotes.length;
  let struct = 0, small = 0, rep = 0, lit = 0;
  let sumGen = 0, maxGen = 0;
  let sumNoteFid = 0, fidNotes = 0;
  const derivedShapes = new Set();

  let coreStruct = 0, coreSmall = 0, coreRaw = 0;
  let coreSumGen = 0, coreMaxGen = 0;
  let coreSumNoteFid = 0, coreFidNotes = 0;
  const coreDerivedShapes = new Set();

  // Helper: record contour for an inline structural op (one not already captured
  // as its own small/reused derived definition).
  const recordInlineShape = (frames, opIdx, targetSet, excludeSet) => {
    const steps = opInstances.get(playingOf(frames, opIdx));
    if (!steps || steps.length < 2) return;
    const c = contourOf(steps);
    if (c && (!excludeSet || !excludeSet.has(c))) targetSet.add(c);
  };

  // One line of descent: its class for the program (`cls`) and for the core
  // (`core`, null when it does not pass through one).
  const judge = frames => {
    const none = cls => ({ cls, gen: 0, fid: 0, core: null });
    const firstRefIdx = frames.findIndex(f => f.kind === 'ref' && defMap.has(f.name));
    if (firstRefIdx < 0) return none('lit');
    const firstDef = defMap.get(frames[firstRefIdx].name);

    // Case 1: note originates in a constant-pitch repeated mot (e.g. hold = [0:4]).
    if (firstDef.isPedal) {
      let smuggled = false;
      let placed = false;
      for (let i = firstRefIdx + 1; i < frames.length; i++) {
        const f = frames[i];
        if (f.kind !== 'op') continue;
        if (f.op === '.' && isPitchedDot(f.app)) { smuggled = true; break; }
        if (f.op === '@' && !isFaithfulAt(f.app)) { smuggled = true; break; }
        if (f.op === '*' || f.op === '||' || f.op === 'z' || f.op === '.,' || f.op === '.') {
          placed = true;
        }
      }
      return { ...none(smuggled ? 'lit' : placed ? 'small' : 'rep'), pedal: true };
    }

    // Case 2: find the first melodic definition along the note's lineage
    // (skipping 1-note constants like A = [0] or P = 3).
    let startIdx = -1;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].kind === 'ref') {
        const d = defMap.get(frames[i].name);
        if (d && d.isMelodic) { startIdx = i; break; }
      }
    }
    if (startIdx < 0) return none('lit');

    const rootName = frames[startIdx].name;
    const rootDef = defMap.get(rootName);
    rootContours.add(rootDef.contour);

    let structHops = 0, smallHops = 0;
    let genStruct = 0;
    let hopFids = [];
    let curHopHasStruct = false;
    let curHopFid = 1;
    let lastStructOpIdx = -1;

    let passedCore = validCoreNames.has(rootName);
    let cStructHops = 0, cSmallHops = 0;
    let cGenStruct = 0;
    let cHopFids = [];
    let cCurHopHasStruct = false;
    let cCurHopFid = 1;
    let cLastStructOpIdx = -1;

    for (let i = startIdx + 1; i < frames.length; i++) {
      const f = frames[i];
      if (f.kind === 'op') {
        if (f.op === ',' || f.elision || f.op === '_' || f.op === ':' || f.op === 'place' || f.op === '%') continue;
        if (f.op === 'rev' && isPalindrome(frames, i)) continue;
        if (f.op === '@') {
          if (!isFaithfulAt(f.app)) {
            // Unfaithful overwrite: reset lineage at this hop.
            structHops = 0; smallHops = 0; genStruct = 0; hopFids = [];
            curHopHasStruct = false; curHopFid = 1; lastStructOpIdx = -1;
            passedCore = false;
            cStructHops = 0; cSmallHops = 0; cGenStruct = 0; cHopFids = [];
            cCurHopHasStruct = false; cCurHopFid = 1; cLastStructOpIdx = -1;
            continue;
          }
          const fid = atFidelity(f.app);
          if (fid < 1) {
            structHops++;
            curHopHasStruct = true;
            curHopFid = Math.min(curHopFid, fid);
            lastStructOpIdx = i;
            if (passedCore) {
              cStructHops++;
              cCurHopHasStruct = true;
              cCurHopFid = Math.min(cCurHopFid, fid);
              cLastStructOpIdx = i;
            }
          }
        } else if (f.op === '.') {
          if (isPitchedDot(f.app)) {
            structHops++;
            curHopHasStruct = true;
            lastStructOpIdx = i;
            if (passedCore) {
              cStructHops++;
              cCurHopHasStruct = true;
              cLastStructOpIdx = i;
            }
          } else {
            smallHops++;
            if (passedCore) cSmallHops++;
          }
        } else if (f.reverse || STRUCT_OPS.has(f.op)) {
          if (f.op === '^' && f.arg && f.arg.step === 0) {
            // `^ 0` flattens pitch contour to a constant: breaks melodic lineage.
            structHops = 0; smallHops = 0; genStruct = 0; hopFids = [];
            curHopHasStruct = false; curHopFid = 1; lastStructOpIdx = -1;
            passedCore = false;
            cStructHops = 0; cSmallHops = 0; cGenStruct = 0; cHopFids = [];
            cCurHopHasStruct = false; cCurHopFid = 1; cLastStructOpIdx = -1;
            continue;
          }
          structHops++;
          curHopHasStruct = true;
          lastStructOpIdx = i;
          if (passedCore) {
            cStructHops++;
            cCurHopHasStruct = true;
            cLastStructOpIdx = i;
          }
        } else if (f.op === '*' || f.op === '||') {
          const nonTrivial =
            (f.op === '*' && f.arg && (Math.abs(f.arg.step) > 1e-6 || Math.abs(f.arg.ts - 1) > 1e-6)) ||
            (f.op === '||' && f.arg && Math.abs(f.arg.ts - 1) > 1e-6);
          if (nonTrivial) {
            smallHops++;
            if (passedCore) cSmallHops++;
          }
        }
      } else if (f.kind === 'ref') {
        const d = defMap.get(f.name);
        if (!d || !d.isMelodic) continue;

        const uses = (defUses.get(f.name) || new Set()).size;
        // A named definition is treated as a shape unit (rather than a one-off
        // voice-section concatenation) when it is reused or short (<= 16 notes)
        // AND its own contour actually reflects the op rather than a giant
        // multi-phrase assembly like `phrase1` or `s1`.
        const opSteps = lastStructOpIdx >= 0 ? opInstances.get(playingOf(frames, lastStructOpIdx)) : null;
        const isDirectDerivedDef = Boolean(opSteps && d.len <= Math.max(16, opSteps.length + 2) && (uses >= 2 || d.len === opSteps.length));

        if (curHopHasStruct) {
          genStruct++;
          hopFids.push(curHopFid);
          if (isDirectDerivedDef) {
            if (d.contour && d.contour !== rootDef.contour) derivedShapes.add(d.contour);
          } else if (lastStructOpIdx >= 0) {
            recordInlineShape(frames, lastStructOpIdx, derivedShapes, rootContours);
          }
          curHopHasStruct = false;
          curHopFid = 1;
          lastStructOpIdx = -1;
        }
        if (passedCore && cCurHopHasStruct) {
          cGenStruct++;
          cHopFids.push(cCurHopFid);
          if (isDirectDerivedDef) {
            if (d.contour && !coreContours.has(d.contour)) coreDerivedShapes.add(d.contour);
          } else if (cLastStructOpIdx >= 0) {
            recordInlineShape(frames, cLastStructOpIdx, coreDerivedShapes, coreContours);
          }
          cCurHopHasStruct = false;
          cCurHopFid = 1;
          cLastStructOpIdx = -1;
        }
        if (!passedCore && validCoreNames.has(f.name)) {
          passedCore = true;
        }
      }
    }

    if (curHopHasStruct) {
      genStruct++;
      hopFids.push(curHopFid);
      if (lastStructOpIdx >= 0) recordInlineShape(frames, lastStructOpIdx, derivedShapes, rootContours);
    }
    if (passedCore && cCurHopHasStruct) {
      cGenStruct++;
      cHopFids.push(cCurHopFid);
      if (cLastStructOpIdx >= 0) recordInlineShape(frames, cLastStructOpIdx, coreDerivedShapes, coreContours);
    }

    const mean = fids => (fids.length ? fids.reduce((x, y) => x + y, 0) / fids.length : 1);
    const res = none('lit');
    if (structHops > 0) {
      res.cls = 'struct';
      res.gen = genStruct;
      res.fid = mean(hopFids);
    } else if (smallHops > 0) res.cls = 'small';
    else if ((defUses.get(rootName) || new Set()).size > 1) res.cls = 'rep';
    if (passedCore) {
      res.core = cStructHops > 0
        ? { cls: 'struct', gen: cGenStruct, fid: mean(cHopFids) }
        : { cls: cSmallHops > 0 ? 'small' : 'raw', gen: 0, fid: 0 };
    }
    return res;
  };

  const RANK = { struct: 4, small: 3, rep: 2, raw: 2, lit: 1 };
  const better = (x, y) => {
    if (!x || !y) return x || y;
    return (RANK[y.cls] - RANK[x.cls] || y.gen - x.gen || y.fid - x.fid) > 0 ? y : x;
  };

  for (const { lines } of allNotes) {
    let best = null, bestCore = null;
    let pedal = null;
    for (const frames of lines) {
      const r = judge(frames);
      if (r.pedal) { pedal = better(pedal, r); continue; }
      if (frames.shapeless) continue;
      best = better(best, r);
      bestCore = better(bestCore, r.core);
    }
    // A pedal mot speaks for a note that no melody accounts for.
    if (!best || best.cls === 'lit') best = better(best, pedal);
    if (best.cls === 'struct') {
      struct++;
      sumGen += best.gen;
      maxGen = Math.max(maxGen, best.gen);
      sumNoteFid += best.fid;
      fidNotes++;
    } else if (best.cls === 'small') small++;
    else if (best.cls === 'rep') rep++;
    else lit++;
    if (!bestCore) continue;
    if (bestCore.cls === 'struct') {
      coreStruct++;
      coreSumGen += bestCore.gen;
      coreMaxGen = Math.max(coreMaxGen, bestCore.gen);
      coreSumNoteFid += bestCore.fid;
      coreFidNotes++;
    } else if (bestCore.cls === 'small') coreSmall++;
    else coreRaw++;
  }

  const out = {
    notes: total,
    struct,
    small,
    rep,
    lit,
    shapes: derivedShapes.size,
    meanGen: struct ? roundTo(sumGen / struct, 2) : 0,
    maxGen,
    fidelity: fidNotes ? roundTo(sumNoteFid / fidNotes, 3) : 0,
  };
  if (hasCore) {
    out.coreStruct = coreStruct;
    out.coreSmall = coreSmall;
    out.coreRaw = coreRaw;
    out.coreShapes = coreDerivedShapes.size;
    out.coreMeanGen = coreStruct ? roundTo(coreSumGen / coreStruct, 2) : 0;
    out.coreMaxGen = coreMaxGen;
    out.coreFidelity = coreFidNotes ? roundTo(coreSumNoteFid / coreFidNotes, 3) : 0;
  }
  return out;
}

function programMetrics(source, options = {}) {
  const trace = golden.crux_trace(source, frameOption(options));
  return reductionMetrics(trace, source, options);
}

golden.crux_reduction_metrics = reductionMetrics;
golden.crux_program_metrics = programMetrics;

})();


});
