import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

// Fixes from the last round of the independent review of 12.0 (step 9).

const golden = globalThis.golden;
const { motTime } = golden._cruxInternals;
const run = (src, options) => golden.crux_interp(src, undefined, options);
const strs = (src, options) => run(src, options).sections.map(String);

// A range with "|" on it, an error since 13.0.
const RANGE_PIPE = /->[^,\]]*\|/;

// A name, a curly of names and arithmetic on names in each timeScale and
// count position, with =, ?=, := and in play, each followed by another curly.
// The outputs were made with the 11.1.0 bundle (git show 814d741:dist/crux.cjs)
// under the seeds a, b and c, errors and NaN included. A name is not a
// property read: it takes the path of 11.1.0.
const PINNED_NAMES = [
  ["N = 2\nM = 3\nA := [0 -> 1 | N]\n[{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\nA = [0 -> 1 | N]\nA, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA ?= [0 -> 1 | N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\n([0 -> 1 | N]), [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA := [0 -> 1 | {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 -> 1 | {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 -> 1 | {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 -> 1 | {N, M}]), [{0 -> 99}]", "[0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 -> 1 | (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\nA = [0 -> 1 | (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA ?= [0 -> 1 | (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\n([0 -> 1 | (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA := [0 | N]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [0 | N]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [0 | N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([0 | N]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [0 | {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 | {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 | {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 | {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 | (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 | (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 | (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 | (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 | * N]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 | * N]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 | * N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 | * N]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 | * {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 | * {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 | * {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 | * {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 | * (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA = [0 | * (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA ?= [0 | * (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\n([0 | * (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA := [0 | / N]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 | / N]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 | / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 | / N]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 | / {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 | / {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 | / {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 | / {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 | / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA = [0 | / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA ?= [0 | / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\n([0 | / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA := [| N]\n[{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA = [| N]\nA, [{0 -> 99}]", "ERR Line 3, col 9:", "ERR Line 3, col 9:", "ERR Line 3, col 9:"],
  ["N = 2\nM = 3\nA ?= [| N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\n([| N]), [{0 -> 99}]", "ERR Line 3, col 6:", "ERR Line 3, col 6:", "ERR Line 3, col 6:"],
  ["N = 2\nM = 3\nA := [| {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [| {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [| {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([| {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [| (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [| (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [| (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([| (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [| * N]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [| * N]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [| * N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([| * N]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [| * {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [| * {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [| * {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([| * {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [| * (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [| * (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [| * (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([| * (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [| / N]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [| / N]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [| / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([| / N]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [| / {N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [| / {N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [| / {N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([| / {N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [| / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [| / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [| / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([| / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [r | / N]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [r | / N]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [r | / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([r | / N]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := (<r> * |/ {N, M})\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = (<r> * |/ {N, M})\nA, [{0 -> 99}]", "[r | NaN, 26]", "[r | NaN, 20]", "[r | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= (<r> * |/ {N, M})\nA, A, [{0 -> 99}]", "[r | NaN, r | NaN, 26]", "[r | NaN, r | NaN, 20]", "[r | NaN, r | NaN, 7]"],
  ["N = 2\nM = 3\n((<r> * |/ {N, M})), [{0 -> 99}]", "[r | NaN, 26]", "[r | NaN, 20]", "[r | NaN, 7]"],
  ["N = 2\nM = 3\nA := [r | / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA = [r | / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA ?= [r | / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\n([r | / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA := [{0, 1} | N]\n[{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\nA = [{0, 1} | N]\nA, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\n([{0, 1} | N]), [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA := [{0, 1} | {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [{0, 1} | {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([{0, 1} | {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [{0, 1} | (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\nA = [{0, 1} | (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\n([{0, 1} | (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA := [{0, 1} | / N]\n[{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\nA = [{0, 1} | / N]\nA, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\n([{0, 1} | / N]), [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA := [{0, 1} | / {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [{0, 1} | / {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | / {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([{0, 1} | / {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [{0, 1} | / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 21:", "ERR Line 3, col 21:", "ERR Line 3, col 21:"],
  ["N = 2\nM = 3\nA = [{0, 1} | / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 20:", "ERR Line 3, col 20:", "ERR Line 3, col 20:"],
  ["N = 2\nM = 3\nA ?= [{0, 1} | / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 21:", "ERR Line 3, col 21:", "ERR Line 3, col 21:"],
  ["N = 2\nM = 3\n([{0, 1} | / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | N]\n[{0 -> 99}]", "ERR Line 3, col 25:", "ERR Line 3, col 25:", "ERR Line 3, col 25:"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | N]\nA, [{0 -> 99}]", "ERR Line 3, col 24:", "ERR Line 3, col 24:", "ERR Line 3, col 24:"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 25:", "ERR Line 3, col 25:", "ERR Line 3, col 25:"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | N]), [{0 -> 99}]", "ERR Line 3, col 21:", "ERR Line 3, col 21:", "ERR Line 3, col 21:"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 27:", "ERR Line 3, col 27:", "ERR Line 3, col 27:"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 26:", "ERR Line 3, col 26:", "ERR Line 3, col 26:"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 27:", "ERR Line 3, col 27:", "ERR Line 3, col 27:"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 23:", "ERR Line 3, col 23:", "ERR Line 3, col 23:"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | / N]\n[{0 -> 99}]", "ERR Line 3, col 27:", "ERR Line 3, col 27:", "ERR Line 3, col 27:"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | / N]\nA, [{0 -> 99}]", "ERR Line 3, col 26:", "ERR Line 3, col 26:", "ERR Line 3, col 26:"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 27:", "ERR Line 3, col 27:", "ERR Line 3, col 27:"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | / N]), [{0 -> 99}]", "ERR Line 3, col 23:", "ERR Line 3, col 23:", "ERR Line 3, col 23:"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | / {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | / {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | / {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | / {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [{0 | 2, 1 | 3} | / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 29:", "ERR Line 3, col 29:", "ERR Line 3, col 29:"],
  ["N = 2\nM = 3\nA = [{0 | 2, 1 | 3} | / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 28:", "ERR Line 3, col 28:", "ERR Line 3, col 28:"],
  ["N = 2\nM = 3\nA ?= [{0 | 2, 1 | 3} | / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 29:", "ERR Line 3, col 29:", "ERR Line 3, col 29:"],
  ["N = 2\nM = 3\n([{0 | 2, 1 | 3} | / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 25:", "ERR Line 3, col 25:", "ERR Line 3, col 25:"],
  ["N = 2\nM = 3\nA := [0 | N/2]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [0 | N/2]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [0 | N/2]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([0 | N/2]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [0 | {N, M}/2]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 | {N, M}/2]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 | {N, M}/2]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 | {N, M}/2]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 | (N + 1)/2]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 | (N + 1)/2]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 | (N + 1)/2]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 | (N + 1)/2]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 | 2/N]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 | 2/N]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 | 2/N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 | 2/N]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 | 2/{N, M}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0 | 2/{N, M}]\nA, [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [0 | 2/{N, M}]\nA, A, [{0 -> 99}]", "[0 | NaN, 0 | NaN, 26]", "[0 | NaN, 0 | NaN, 20]", "[0 | NaN, 0 | NaN, 7]"],
  ["N = 2\nM = 3\n([0 | 2/{N, M}]), [{0 -> 99}]", "[0 | NaN, 26]", "[0 | NaN, 20]", "[0 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [0 | 2/(N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA = [0 | 2/(N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA ?= [0 | 2/(N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\n([0 | 2/(N + 1)]), [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA := [[0 | N, 1]/]\n[{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA = [[0 | N, 1]/]\nA, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA ?= [[0 | N, 1]/]\nA, A, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\n([[0 | N, 1]/]), [{0 -> 99}]", "ERR Line 3, col 9:", "ERR Line 3, col 9:", "ERR Line 3, col 9:"],
  ["N = 2\nM = 3\nA := [[0 | {N, M}, 1]/]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [[0 | {N, M}, 1]/]\nA, [{0 -> 99}]", "[0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\nA ?= [[0 | {N, M}, 1]/]\nA, A, [{0 -> 99}]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\n([[0 | {N, M}, 1]/]), [{0 -> 99}]", "[0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 7]"],
  ["N = 2\nM = 3\nA := [[0 | (N + 1), 1]/]\n[{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA = [[0 | (N + 1), 1]/]\nA, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA ?= [[0 | (N + 1), 1]/]\nA, A, [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\n([[0 | (N + 1), 1]/]), [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA := [0 -> 3] \\ N\n[{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA = [0 -> 3] \\ N\nA, [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\nA ?= [0 -> 3] \\ N\nA, A, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\n([0 -> 3] \\ N), [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA := [0 -> 3] \\ {N, M}\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [0 -> 3] \\ {N, M}\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [0 -> 3] \\ {N, M}\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([0 -> 3] \\ {N, M}), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [0 -> 3] \\ (N + 1)\n[{0 -> 99}]", "ERR Line 3, col 20:", "ERR Line 3, col 20:", "ERR Line 3, col 20:"],
  ["N = 2\nM = 3\nA = [0 -> 3] \\ (N + 1)\nA, [{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\nA ?= [0 -> 3] \\ (N + 1)\nA, A, [{0 -> 99}]", "ERR Line 3, col 20:", "ERR Line 3, col 20:", "ERR Line 3, col 20:"],
  ["N = 2\nM = 3\n([0 -> 3] \\ (N + 1)), [{0 -> 99}]", "ERR Line 3, col 16:", "ERR Line 3, col 16:", "ERR Line 3, col 16:"],
  ["N = 2\nM = 3\nA := [0, 1] : N\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["N = 2\nM = 3\nA = [0, 1] : N\nA, [{0 -> 99}]", "[0, 1, 0, 1, 26]", "[0, 1, 0, 1, 20]", "[0, 1, 0, 1, 7]"],
  ["N = 2\nM = 3\nA ?= [0, 1] : N\nA, A, [{0 -> 99}]", "[0, 1, 0, 1, 0, 1, 0, 1, 26]", "[0, 1, 0, 1, 0, 1, 0, 1, 20]", "[0, 1, 0, 1, 0, 1, 0, 1, 7]"],
  ["N = 2\nM = 3\n([0, 1] : N), [{0 -> 99}]", "[0, 1, 0, 1, 26]", "[0, 1, 0, 1, 20]", "[0, 1, 0, 1, 7]"],
  ["N = 2\nM = 3\nA := [0, 1] : {N, M}\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [0, 1] : {N, M}\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [0, 1] : {N, M}\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([0, 1] : {N, M}), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [0, 1] : (N + 1)\n[{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA = [0, 1] : (N + 1)\nA, [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
  ["N = 2\nM = 3\nA ?= [0, 1] : (N + 1)\nA, A, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\n([0, 1] : (N + 1)), [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA := [0 : N]\n[{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\nA = [0 : N]\nA, [{0 -> 99}]", "ERR Line 3, col 11:", "ERR Line 3, col 11:", "ERR Line 3, col 11:"],
  ["N = 2\nM = 3\nA ?= [0 : N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 12:", "ERR Line 3, col 12:", "ERR Line 3, col 12:"],
  ["N = 2\nM = 3\n([0 : N]), [{0 -> 99}]", "ERR Line 3, col 8:", "ERR Line 3, col 8:", "ERR Line 3, col 8:"],
  ["N = 2\nM = 3\nA := [0 : {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [0 : {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [0 : {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([0 : {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [0 : (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\nA = [0 : (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 13:", "ERR Line 3, col 13:", "ERR Line 3, col 13:"],
  ["N = 2\nM = 3\nA ?= [0 : (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 14:", "ERR Line 3, col 14:", "ERR Line 3, col 14:"],
  ["N = 2\nM = 3\n([0 : (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 10:", "ERR Line 3, col 10:", "ERR Line 3, col 10:"],
  ["N = 2\nM = 3\nA := [0 -> 2 | / N]\n[{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\nA = [0 -> 2 | / N]\nA, [{0 -> 99}]", "ERR Line 3, col 18:", "ERR Line 3, col 18:", "ERR Line 3, col 18:"],
  ["N = 2\nM = 3\nA ?= [0 -> 2 | / N]\nA, A, [{0 -> 99}]", "ERR Line 3, col 19:", "ERR Line 3, col 19:", "ERR Line 3, col 19:"],
  ["N = 2\nM = 3\n([0 -> 2 | / N]), [{0 -> 99}]", "ERR Line 3, col 15:", "ERR Line 3, col 15:", "ERR Line 3, col 15:"],
  ["N = 2\nM = 3\nA := [0 -> 2 | / {N, M}]\n[{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA = [0 -> 2 | / {N, M}]\nA, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA ?= [0 -> 2 | / {N, M}]\nA, A, [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\n([0 -> 2 | / {N, M}]), [{0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["N = 2\nM = 3\nA := [0 -> 2 | / (N + 1)]\n[{0 -> 99}]", "ERR Line 3, col 21:", "ERR Line 3, col 21:", "ERR Line 3, col 21:"],
  ["N = 2\nM = 3\nA = [0 -> 2 | / (N + 1)]\nA, [{0 -> 99}]", "ERR Line 3, col 20:", "ERR Line 3, col 20:", "ERR Line 3, col 20:"],
  ["N = 2\nM = 3\nA ?= [0 -> 2 | / (N + 1)]\nA, A, [{0 -> 99}]", "ERR Line 3, col 21:", "ERR Line 3, col 21:", "ERR Line 3, col 21:"],
  ["N = 2\nM = 3\n([0 -> 2 | / (N + 1)]), [{0 -> 99}]", "ERR Line 3, col 17:", "ERR Line 3, col 17:", "ERR Line 3, col 17:"],
];

test('step 9.1 and 9.2: names in a timeScale or a count: the draws, errors and NaN of 11.1.0', () => {
  for (const [src, ...want] of PINNED_NAMES) {
    ['a', 'b', 'c'].forEach((seed, i) => {
      golden.CRUX_SEED = seed;
      let got;
      try {
        got = golden.crux_interp(src).sections.map(String).join(' ; ');
      } catch (e) {
        got = 'ERR ' + e.message.split('\n')[0];
      } finally {
        golden.CRUX_SEED = undefined;
      }
      // 13.0: "|" on a range is an error, so a row whose range takes "|"
      // gives that error, unless it failed to parse in 11.1.0 too.
      if (RANGE_PIPE.test(src) && !/^ERR Line \d+, col \d+:$/.test(want[i])) {
        assert.match(got, /^ERR Line \d+, col \d+: .*A range cannot take "\|"/, `${JSON.stringify(src)} under ${seed}`);
        return;
      }
      assert.equal(got, want[i], `${JSON.stringify(src)} under ${seed}`);
    });
  }
});

test('step 9.1: a fill time still takes a name and a curly of names', () => {
  assert.deepEqual(strs('n = 3\nA = 2\n[0] : | n, [1] : | {A, A}/2, [2] : | {A, A}'), ['[0, 0, 0, 1, 2, 2]']);
});

test('step 9.3: the subdivide check sees nested mots, and a range of reads resolves', () => {
  assert.throws(() => golden.parse('[[[0 | %.duration]]/]'), /A subdivide inside a mot needs timeScales that are numbers/);
  assert.throws(() => golden.parse('[[1, [0 | 2, 1 | %.duration]]/]'), /A subdivide inside a mot needs timeScales that are numbers/);
  // 13.0: "|" on a range is an error; a curly range of reads still resolves.
  assert.throws(() => golden.parse('[[1, [0 -> 1 | %.duration]]/]'), /A range cannot take "\|"/);
  assert.deepEqual(strs('[0 | {%.duration -> %.duration}, 1 | {%.duration -> %.duration}]', { frameDuration: 4 }), ['[0 | 4, 1 | 4]']);
  assert.throws(() => run('[0 | {%.duration -> %.duration}]'), /The frame duration is not known here/);
});

test('step 9.4: no operator on the frame path sees a negative timeScale', () => {
  // 16.0 removed the negative timescale; the migration tools still run it (legacy).
  golden._cruxInternals.setLegacyRhythm(true);
  // f was removed in 12.0; the migration tool still runs it (legacy).
  golden._cruxInternals.setLegacyStepsFoldLens(true);
  try {
    assert.deepEqual(strs('[0]\n!\n[1]\n(% , [0 | -1]) t'), ['[0 | 2]', '[1, 0]']);
    assert.deepEqual(strs('[0]\n!\n[1]\n(% , [0 | -1]) /'), ['[0 | /2, 0 | /2]', '[1 | /2, 0 | /2]']);
    assert.deepEqual(strs('[0]\n!\n[1]\n% f [0 | -1] t'), ['[0, 0]', '[1, 1]']);
    assert.deepEqual(strs('[0]\n!\n[1]\n(% f [0 | -1]) /'), ['[0 | /2, 0 | /2]', '[1 | /2, 1 | /2]']);
  } finally {
    golden._cruxInternals.setLegacyStepsFoldLens(false);
    golden._cruxInternals.setLegacyRhythm(false);
  }
  // rev plays the frame backward.
  assert.deepEqual(strs('%.duration = 2\n[0, 1]\n(%) rev'), ['[1, 0]']);
});

test('step 9.5: the frame op check allows drift that grows with the time', () => {
  const r = run('[0 | 1/10] : 10\n!\n[1]\n% : 3000');
  assert.equal(r.sections[0].values.length, 30000);
  const [a, b] = r.sections.map(motTime);
  assert.ok(Math.abs(a - b) < 1e-9 * 3000);
});
