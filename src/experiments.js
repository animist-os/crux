// Experimental functions for Crux


/**
 * Generate a random Crux composition string with musical sense.
 * Uses heuristics to create varied, interesting compositions.
 * @returns {string} A valid Crux expression
 */
golden.generateRandomCruxString = function() {
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Heuristic: Generate a basic mot with 3-8 pips
  function generateBasicMot() {
    const len = rand(3, 8);
    const pips = [];
    for (let i = 0; i < len; i++) {
      const step = rand(-5, 7);

      // Heuristic: ~40% chance of having a timeScale modifier
      if (Math.random() < 0.4) {
        const timeOptions = ['| /2', '| /4', '| 2', '| 3/2'];
        pips.push(`${step} ${choice(timeOptions)}`);
      } else {
        pips.push(`${step}`);
      }
    }
    return `[${pips.join(', ')}]`;
  }

  // Heuristic: Sometimes include nested mots (20% chance per position)
  function generateMotWithNesting() {
    const len = rand(3, 6);
    const pips = [];
    for (let i = 0; i < len; i++) {
      if (Math.random() < 0.2 && i > 0 && i < len - 1) {
        // Generate nested mot with subdivision
        const nestedLen = rand(2, 4);
        const nested = [];
        for (let j = 0; j < nestedLen; j++) {
          nested.push(rand(-3, 5));
        }
        pips.push(`[${nested.join(',')}]/`);
      } else {
        pips.push(rand(-5, 7));
      }
    }
    return `[${pips.join(', ')}]`;
  }

  // Heuristic: Select diverse binary operators for musical variety
  // Never use the same operator twice
  // Steps and fold are written in their core forms (s, .s, f and l were
  // removed in Crux 12.0): 'steps' is * [0...k], 'cogSteps' is . [[0...k]],
  // 'fold' is X, X rev * k. 'rhythm' joins a rhythm mot and goes first, so
  // that it meets a pitch mot.
  const fanOps = ['*', '^', 'steps', 'fold'];
  const cogOps = ['.', '.^', 'cogSteps', 'rhythm'];
  const allOps = [...fanOps, ...cogOps];

  // Shuffle and select 1-3 operators
  const shuffled = allOps.sort(() => Math.random() - 0.5);
  const numOps = rand(1, 3);
  const selectedOps = shuffled.slice(0, numOps).sort((a, b) => (b === 'rhythm') - (a === 'rhythm'));

  // Generate RHS mots appropriate for each operator
  function generateRhsForOp(op) {
    // Heuristic: Different operators need different RHS patterns
    switch(op) {
      case '*':
      case '.':
        // Addition: use intervals, sometimes with rests
        const addPips = rand(2, 4);
        const vals = [];
        for (let i = 0; i < addPips; i++) {
          // Before 16.0 a rest stood here now and then. A rest is an act of a
          // rhythm now, and the right side of * or . is a pitch mot.
          vals.push(rand(-3, 5));
        }
        return `[${vals.join(', ')}]`;

      case '^':
      case '.^':
        // Multiply: use smaller values, sometimes negative for inversion
        return `[${Math.random() < 0.3 ? -1 : rand(2, 3)}]`;

      case 'steps':
        // Steps: the mot transposed by 0 through k
        return `* [0...${rand(1, 3)}]`;

      case 'cogSteps':
        // Steps per pip: each pip becomes a run of k + 1
        return `. [[0...${rand(1, 3)}]]`;

      case 'fold':
        // Fold: the mot, then its reversal displaced by k
        return `rev * ${rand(-2, 2)}`;

      case 'rhythm':
        // A rhythm: long, short, short
        return `. <x, x | /2, x | /2>`;

      default:
        return `[${rand(0, 3)}]`;
    }
  }

  // Build the expression
  let expr = Math.random() < 0.3 ? generateMotWithNesting() : generateBasicMot();

  // Apply selected operators with unique RHS for each
  for (const op of selectedOps) {
    const rhs = generateRhsForOp(op);
    // A mot with durations already has a rhythm: it takes no second one.
    if (op === 'rhythm' && expr.includes('|')) continue;
    if (op === 'fold') expr = `((${expr}), (${expr}) ${rhs})`;
    else expr += ['steps', 'cogSteps', 'rhythm'].includes(op) ? ` ${rhs}` : ` ${op} ${rhs}`;
  }

  // Heuristic: Sometimes add a repeat (40% chance)
  if (Math.random() < 0.4) {
    expr += ` : ${rand(2, 4)}`;
  }

  return expr;
}
