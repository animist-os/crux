# Composer survey examples

Crux programs for 39 pieces by six composers, from a survey that ran the refactoring search over scores the way the Bach keyboard survey did. Each folder holds the three pieces that save most in each of its collections, 13 collections in all.

These are reading copies. No app reads this folder.

## Licences

**These files are not under the repository's MIT licence.** Each comes from an encoding with its own terms, which its folder's README gives.

| Folder | Pieces | Programs | Encoding licence |
|---|---|---|---|
| [josquin/](josquin/README.md) | 9 | 18 | CC BY-NC 4.0 |
| [ockeghem/](ockeghem/README.md) | 3 | 6 | CC BY-NC 4.0 |
| [scarlatti/](scarlatti/README.md) | 3 | 6 | CC BY-NC-SA 4.0 |
| [chopin/](chopin/README.md) | 6 | 12 | CC BY 4.0 |
| [satie/](satie/README.md) | 3 | 7 | None stated |
| [bach-split-streams/](bach-split-streams/README.md) | 15 | 30 | Rights reserved (WTC, Inventions, Sinfonias), none stated (Art of Fugue) |

## The programs

- `.halfstep.crux`: accidentals are written in the voices as half steps. `7/2` is step 3 raised a semitone, F-sharp in C major.
- `.keylane.crux`: voices hold integer scale steps, and the `// #keyLane` directive gives the accidentals. The lane was fitted to the score. In some pieces it gets a few notes wrong, and the tables count them.
- `satie/gnossienne-1.streams.keylane.crux`: a third program for one piece. Its folder README explains it.

Every file starts with the piece and its source, then `#pitchRegime`, `#tonic`, `#meter` and `#quanta`. Step 0 is the tonic. Hosts place it at 48 + `#tonic`, an octave below where the score has it.

Every program was checked on crux 7ec02c6. Each plays the same steps as the survey program it was copied from, and each key-lane file gives the same pitches with `applyKeyLane`. The survey programs themselves were checked note for note against the scores.

```js
import fs from 'node:fs';
import './src/index.js';
import { applyKeyLane } from './tools/key-lane.js';

const code = fs.readFileSync('examples/survey/chopin/etude-op25-no12.keylane.crux', 'utf8');
golden.crux_interp(code).sections; // one mot of scale steps per voice
applyKeyLane(code);                // per voice, pips with `pitch` in semitones above the tonic
```

## What the tables measure

- **Saving:** 1 minus the program's bits over the bits of the notes written out literally. It is measured on the key-lane program with its lane.
- **Leverage:** sounding notes per written pip.
- **Core reach:** the share of notes owned by the three definitions that own the most.
- **Lane fit:** the key-lane program's saving minus the half-step program's, in points.
- **Residue:** the share of notes in shapes used only once.
- **Key lane:** keys and note marks in the lane, and how many notes it gets wrong.
