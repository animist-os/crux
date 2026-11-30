// The BWV 578 example against its reference. examples/bach-bwv578.keylane.crux is a hand
// analysis that has been refactored more than once; this test says that a refactor kept the notes.
// The reference, test/fixtures/bach-bwv578.semitones.crux, holds the sounding pitches as plain
// semitones (Frank Nordberg's MIDI edition, see its header). The fold tests read a frozen copy of
// the example instead (test/fixtures/bach-bwv578.fold.crux), so they do not check this.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/index.js';
import { applyKeyLane } from '../tools/key-lane.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const program = fs.readFileSync(path.join(here, '..', 'examples', 'bach-bwv578.keylane.crux'), 'utf8');
const reference = fs.readFileSync(path.join(here, 'fixtures', 'bach-bwv578.semitones.crux'), 'utf8');

// Since its refactor (e3deaea) the example counts step 0 as the soprano's first note, the G an
// octave below the reference's: the reference counts from the G below middle C.
const OCTAVE = 12;

// Each voice as notes { at, len, pitch }, rests left out. Times and lengths in eighth notes.
function notes(voices, pitch) {
  return voices.map(voice => {
    let t = 0;
    const out = [];
    for (const p of voice) {
      const len = Math.abs(p.timeScale);
      if (p.tag !== 'r') out.push({ at: t, len, pitch: pitch(p) });
      t += len;
    }
    return out;
  });
}
const where = at => `bar ${Math.floor(at / 8) + 1} beat ${Math.floor((at % 8) / 2) + 1} (+${(at % 2) / 2} quarter)`;

const got = notes(applyKeyLane(program), p => p.pitch + OCTAVE);
const want = notes(golden.crux_interp(reference).sections.map(s => s.values), p => p.step);
const voiceNames = ['soprano', 'alto', 'tenor', 'pedal'];

test('BWV 578: the example plays the reference note for note', () => {
  assert.equal(got.length, want.length, 'voices');
  got.forEach((voice, v) => {
    const first = voice.findIndex((n, k) => {
      const e = want[v][k];
      return !e || n.at !== e.at || n.len !== e.len || n.pitch !== e.pitch;
    });
    if (first >= 0) {
      const n = voice[first], e = want[v][first];
      assert.fail(`${voiceNames[v]} note ${first}, ${where(n.at)}: got ${n.pitch} for ${n.len}, ` +
        (e ? `reference ${e.pitch} for ${e.len} at ${where(e.at)}` : 'reference has no more notes'));
    }
    assert.equal(voice.length, want[v].length, `${voiceNames[v]}: note count`);
  });
});

// The countersubject's short trill ends in a turn: a dotted eighth, then a lower neighbour and
// the return in two 32nds. The refactor of November 24 wrote it as a plain quarter in `crest`,
// which dropped it in all seven places that crest is used.
test('BWV 578: all seven turns of the countersubject trill are there', () => {
  const turns = got.flatMap((voice, v) => voice.flatMap((n, k) => {
    const [a, b] = [voice[k + 1], voice[k + 2]];
    return n.len === 3 / 2 && a?.len === 1 / 4 && b?.len === 1 / 4 && b.pitch === n.pitch && a.pitch < n.pitch
      ? [`${voiceNames[v]} bar ${Math.floor(n.at / 8) + 1}`] : [];
  }));
  assert.deepEqual(turns, ['soprano bar 7', 'soprano bar 34', 'soprano bar 42', 'alto bar 13', 'tenor bar 18', 'tenor bar 27', 'tenor bar 42']);
});

// Two notes where Nordberg's and Pierre Gouin's editions differ. The example has followed
// Nordberg here since November 24: the lane's III starts at 42:4, and the mark 61:3:4 n7.
test("BWV 578: bars 42 and 61 follow Nordberg's reading", () => {
  const at = (v, t) => got[v].find(n => n.at === t)?.pitch;
  assert.equal(at(0, 41 * 8 + 4 + 0.5), 21, 'soprano bar 42 beat 3, second note: E natural');
  assert.equal(at(1, 60 * 8 + 4 + 1.5), 22, 'alto bar 61 beat 3, last note: F natural');
});
