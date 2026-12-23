import * as ohm from 'ohm-js';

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
export const g13 = ohm.grammar(BASE);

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
export const gNoCalls = ohm.grammar(flatten(BASE, PIN_RULES + '\n\n' + ELISION_RULES + '\n\n' + RHYTHM_RULES + '\n\n' + WORD_RULES));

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

export const g = ohm.grammar(flatten(BASE, PIN_RULES + '\n\n' + ELISION_RULES + '\n\n' + RHYTHM_RULES + '\n\n' + CALL_RULES + '\n\n' + WORD_RULES));
