# Erik Satie

Three piano pieces: the three that save most among the survey's nine. All three were first published between 1892 and 1912 and are in the public domain in the US.

Source: the Tonal Piano Corpus, https://github.com/hectorbellmann-art/tonal-piano-corpus, MusicXML entered from printed editions. **The corpus states no licence**, so the encoding's terms are unknown.

Changes from the source: the MusicXML was converted to Humdrum and then to Crux. The conversion drops grace notes, which removes 100 from Gnossienne No. 1. A piece without a key signature is read in C major.

`gnossienne-1.streams.keylane.crux` is a third program for Gnossienne No. 1. It writes each voice as a pitch stream and a rhythm stream combined, `(P) . (R)`, and saves 54.5% before the key lane against 51.4% for the joint program. It plays the same notes as `gnossienne-1.keylane.crux` and carries the same key lane. For the other two pieces the search kept rhythm and pitch together, so their third program would be the key-lane file again.

## Pieces

Each piece has a `.halfstep.crux` and a `.keylane.crux` program. See [../README.md](../README.md) for what they are and what the table measures.

| File | Piece | Key | Notes | Saving | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|
| `rose-croix-grand-prieur` | Sonneries de la Rose+Croix: Air du Grand Prieur | C major | 950 | 53.8% | 1.98 | 30.6% | -0.9 | 16.8% | 36 keys, 7 marks, 1 wrong |
| `gnossienne-1` | Gnossienne No. 1 | F minor | 735 | 49.7% | 1.60 | 70.7% | -3.1 | 19.0% | 4 keys, 8 marks |
| `preludes-flasques-2` | Véritables préludes flasques No. 2, Seul à la maison | C major | 241 | 38.7% | 1.80 | 76.3% | +13.8 | 22.8% | 28 keys, 0 marks |
