// tools/compact-rhythms.js: bracket rhythms written as rhythm words. The tool
// checks the notes of a whole program itself; these tests check the spelling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compactRhythms } from '../tools/compact-rhythms.js';

const text = (src, options) => compactRhythms(src, options).text;
const becomes = (src, out) => {
  const r = compactRhythms(src);
  assert.notEqual(r.status, 'left', `${src}: ${r.reason}`);
  assert.equal(r.text, out);
  assert.equal(text(out), out, `a second run changes ${out}`);
};
const stays = src => becomes(src, src);

test('a rhythm becomes one word', () => {
  becomes('[4, 2] . <x, o, o, x>', '[4, 2] . xoox');
  becomes('[4, 2] . <x|3/2,x|/2>', '[4, 2] . x/_x/');
  becomes('[0...2] . <x | 1/2, x, x | 1/2>', '[0...2] . xx/_x/');
  becomes('[0...4] . <x|3/4,x|/4,x|/2,x|/2,x>', '[0...4] . x__x/xx/x');
  becomes('[4], <r | 8>, [4] . <x | 2>', '[4], r_______, [4] . x_');
  becomes('[0...2] . <<x, x>/, x>', '[0...2] . xx/x');
  becomes('[4, 2] @ [@1 <x, o>]', '[4, 2] @ [@1 xo]');
});

test('what a word cannot say, or says badly, stays in brackets', () => {
  for (const src of ['[4] . <x>', '[4], <r>', '[4], <r | 40>', '[4] . <x | /2>', 'n = 3\n[4] . <x | n>', '[4, 2] . <x | 5/2, x | /2>',
    'Tap = <x>\n[4, 2] . <Tap, r>', '[1, 2] <> [2, 3]', 'x = [2]\n[1, 2] <x> [2, 3]']) stays(src);
  // The rest of it still can.
  becomes('[4, 2] . <x, o, o, x | 12>', '[4, 2] . <xoo, x | 12>');
  becomes('[0...3] . <x|5/2,x|/2,x|/2,x|/2>', '[0...3] . <x|5/2,x|/2,xx/>');
  becomes('Tap = <x>\n[0...2] . <Tap, x, x, r>', 'Tap = <x>\n[0...2] . <Tap, xxr>');
  becomes('n = 2\n[0...3] . <<x, x>/ | n, x>', 'n = 2\n[0...3] . <xx/ | n, x>');
});

test('a long rhythm is a list of words, cut where it can be at 4 units', () => {
  becomes(`[0...15] . <${Array(16).fill('x').join(', ')}>`, '[0...15] . <xxxxxxxx, xxxxxxxx>');
});

test('a mot of times alone becomes a rhythm where it is one', () => {
  becomes('A = [0...4] . [|2,|,|,|,|6]\nA', 'A = [0...4] . x_xxxx_____\nA');
  becomes('R = [|, |2]\n[4, 2] . R', 'R = xx_\n[4, 2] . R');
  becomes('[0...3] . [|, |, |, |5/2]', '[0...3] . <xxx, x | 5/2>');
  becomes('join = _ . $\n[4, 2] join [|, |12]', 'join = _ . $\n[4, 2] join (<x, x | 12>)');
  becomes('[4, 2] . [|,|/2] // [|,|]', '[4, 2] . <x,x|/2> // [|,|]');
});

test('a mot of times that is not a rhythm stays', () => {
  stays('[|, |2]');                                    // it plays notes on 0
  stays('A = [4, 2]\nA, [|, |2]');                     // joined with a comma
  stays('[4, 2] * [|, |2]');                           // a fan of copies
  stays('[4, 2] . x_x . [|, |2]');                     // the line has a rhythm
  stays('R = [|, |2]\n[4, 2]');                        // not heard
  stays('[4, 2] . [|2]');
  // Of two lists on one line only one can be the rhythm.
  becomes('[4, 2] . [|, |2] . [|3, |]', '[4, 2] . xx_ . [|3, |]');
});

test('parentheses go when they hold only the word, and stay for a fit', () => {
  becomes('join = _ . $\n[4, 2] join (<x, o>)', 'join = _ . $\n[4, 2] join xo');
  becomes('[0, 1], (<r, r>), [2]', '[0, 1], rr, [2]');
  becomes('[0...2] . (<x|/2,x|/2,x>)/', '[0...2] . (xx/x)/');
  becomes('[0...2] . <x|/2,x|/2,x>/', '[0...2] . (xx/x)/');
  becomes('[0, 1] . (<x, x>)/', '[0, 1] . xx/');
  becomes('[4, 2] . (<x, o>).acts', '[4, 2] . (<x, o>).acts'.replace('<x, o>', 'xo'));
});

test('comments keep their text and their column', () => {
  becomes('[4, 2] . <x|/2,o|/2>// <x, o>', '[4, 2] . xo/ // <x, o>');
  becomes('A = [4, 2] . <x, o, o, x>   // one\nB = [1]                     // two\nA', 'A = [4, 2] . xoox           // one\nB = [1]                     // two\nA');
  becomes('A = [4] . <x, o> // one\nA', 'A = [4] . xo // one\nA');
});

test('a program that cannot be compared is left', () => {
  const src = '[4, 2] . <x, o>, Missing';
  const r = compactRhythms(src);
  assert.equal(r.status, 'left');
  assert.equal(r.text, src);
  assert.equal(text('// #import lib.crux\nA . <x, o>', { libraries: new Map([['lib.crux', 'A = [4, 2]']]) }), '// #import lib.crux\nA . xo');
  // A seeded curly draws from its place in the text.
  const seeded = '[4] . <x, o, o, o>, [{0...999}==beef, {0...999}==beef]';
  assert.equal(text(seeded), seeded);
});
