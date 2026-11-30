# Josquin des Prez

Nine canonic sections: the three that save most in each of the survey's Josquin collections (masses, motets and chansons).

Source: the Josquin Research Project scores, https://github.com/josquin-research-project/jrp-scores.

**Licence: CC BY-NC 4.0** (https://creativecommons.org/licenses/by-nc/4.0/), not the repository's MIT licence. Use these files only for non-commercial purposes, and credit the Josquin Research Project.

Changes from the source: each section was converted to Crux and refactored. JRP's editorial accidentals are read as sounding. A modal piece is read in the major scale of its key signature, or in its relative minor when the final is that minor's tonic, so step 0 is that scale's tonic, not the final. The file header names the JRP work and section.

## Pieces

Each piece has a `.halfstep.crux` and a `.keylane.crux` program. See [../README.md](../README.md) for what they are and what the table measures.

### Josquin chansons

| File | Piece | Key | Notes | Saving | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|
| `guillaume-se-va-chaufer` | Guillaume se va chaufer (JRP Jos2817, section A) | F major | 166 | 71.1% | 3.69 | 91.6% | -0.6 | 4.8% | 0 keys, 0 marks |
| `dictez-moy-bergere` | Dictez moy bergere (JRP Jos2810, section A) | C major | 348 | 62.9% | 2.56 | 43.7% | +11.5 | 5.2% | 14 keys, 0 marks |
| `se-congie-prens` | Se congie prens (JRP Jos2831, section A) | C major | 398 | 59.9% | 2.29 | 38.7% | +10.3 | 6.8% | 6 keys, 2 marks |

### Josquin masses

| File | Piece | Key | Notes | Saving | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|
| `missa-hercules-agnus-dei-2` | Missa Hercules dux Ferrarie, Agnus dei: Agnus dei II (JRP Jos1101e, section B) | A minor | 472 | 70.1% | 2.50 | 40.0% | -0.2 | 4.9% | 0 keys, 0 marks |
| `missa-hercules-pleni-sunt-celi` | Missa Hercules dux Ferrarie, Sanctus: Pleni sunt celi (JRP Jos1101d, section B) | C major | 298 | 66.9% | 2.68 | 54.4% | +0.2 | 6.7% | 2 keys, 0 marks |
| `missa-malheur-me-bat-agnus-dei-2` | Missa Malheur me bat, Agnus dei: Agnus dei II (JRP Jos0901e, section B) | A minor | 359 | 63.1% | 2.41 | 33.7% | -0.5 | 2.8% | 2 keys, 0 marks |

### Josquin motets

| File | Piece | Key | Notes | Saving | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|
| `sit-nomen-domini` | Sit nomen domini (JRP Jos1810, section A) | C major | 536 | 71.7% | 4.22 | 53.7% | -0.2 | 3.2% | 0 keys, 0 marks |
| `o-dulcis-amica` | O dulcis amica (JRP Jos2609, section A) | C major | 306 | 66.2% | 2.89 | 56.9% | -0.2 | 0.0% | 0 keys, 0 marks |
| `ave-virgo-sanctissima` | Ave virgo sanctissima (JRP Jos2312, section A) | C major | 824 | 65.9% | 3.10 | 30.2% | -0.1 | 2.4% | 0 keys, 0 marks |

## Key context example

`en-lombre.halfstep.crux`, `en-lombre.keylane.crux` and `en-lombre.keycontext.crux` are En l'ombre d'ung buissonnet (JRP Jos2813, section A) in three versions: half steps, the key lane the survey fitted (5 keys and 2 note marks, 128 bits, one wrong note: the Altus F in bar 16) and a key context on the cadence figure, `M1 = [...] k [0]`, with one lane key, `1 IV` (15 bits, no wrong notes). The whole program drops from 921 bits to 808, and the half-step version is 966. See "Key contexts" in `docs/crux-key-lane.md`.
