import * as ohm from 'ohm-js';

export const g = ohm.grammar(String.raw`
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
      | MulExpr dotTieOp PostfixExpr  -- dotTie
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
    // This allows identifiers like 'rr', 'rest', 'rhythm' to work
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

    ident = (letter | "_") (alnum | "_")+  -- withChars
          | letter                             -- single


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
  `);