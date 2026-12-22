#!/usr/bin/env node
// Example of using the bundled Crux distribution

const golden = require('./dist/crux.cjs');

console.log('🎵 Crux Musical Motif DSL - Example Usage\n');

// Example 1: Basic multiplication
console.log('1️⃣  Basic: [0,1,2] * [3]');
const ex1 = golden.crux_interp('[0,1,2] * [3]');
console.log('   Result:', ex1.sections[0].values.map(p => p.step));
console.log('');

// Example 2: Zip operator (minimalist interleaving)
console.log('2️⃣  Zip: [0,2,4] z [0,1]');
const ex2 = golden.crux_interp('[0,2,4] z [0,1]');
console.log('   Result:', ex2.sections[0].values.map(p => p.step));
console.log('');

// Example 3: Random with seed (reproducible)
console.log('3️⃣  Random: [{1...6}?cafe] :8');
const ex3 = golden.crux_interp('[{1...6}?cafe] :8');
console.log('   Result:', ex3.sections[0].values.map(p => p.step));
console.log('');

// Example 4: Nested subdivision
console.log('4️⃣  Nested: [0,[1,2],3]');
const ex4 = golden.crux_interp('[0,[1,2],3]');
console.log('   Result:', ex4.sections[0].values.map(p => [p.step, p.timeScale]));
console.log('');

// Example 5: Fan over a range
console.log('5️⃣  Range fan: [0,3] * [0...2]');
const ex5 = golden.crux_interp('[0,3] * [0...2]');
console.log('   Result:', ex5.sections[0].values.map(p => p.step));
console.log('');

// Example 6: Using analysis functions
console.log('6️⃣  Analysis: Depth computation');
const depths = golden.computeMotDepthsFromRoot('[0,1] * [2,3]');
console.log('   Depths:', depths.map(d => `depth=${d.depth}, pips=${d.mot.values.length}`));
console.log('');

// Example 7: Twinkle Twinkle Little Star (from tutorial)
console.log('7️⃣  Music: Twinkle Twinkle (Ah, vous dirai-je Maman)');
const twinkle = golden.crux_interp('[0,4,5...0]');
console.log('   Motif:', twinkle.sections[0].values.map(p => p.step));
console.log('');

console.log('✨ All examples completed successfully!');
console.log('');
console.log('📚 For more examples, see examples/README.md');
console.log('🔧 To modify Crux, edit src/index.js and run: npm run build');
