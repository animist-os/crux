# Bach, rhythm and pitch as separate streams

Fifteen pieces from the Bach keyboard survey: the three that save most in each of five collections. Every voice is written as a pitch stream and a rhythm stream combined, `(P) . (R)`, in both programs. The table's Joined column is the saving of the program that keeps rhythm and pitch together, from the earlier survey run. Joined saves more on average (41.1% against 37.4% over all 144 pieces).

Sources:

- The Well-Tempered Clavier, https://github.com/humdrum-tools/bach-wtc, and the Inventions and Sinfonias, https://github.com/humdrum-tools/inventions, encoded by David Huron. Their file headers read "Copyright 1994, David Huron" and "Rights to all derivative electronic formats reserved."
- The Art of Fugue, https://github.com/craigsapp/art-of-the-fugue, which states no licence.

**These files are derived electronic formats of those encodings.** They are not under the repository's MIT licence, and the rights statement above applies to them.

Changes from the source: each piece is read as written and converted to Crux. Contrapunctus 12 holds both mirror fugues (rectus and inversus) in one program.

## Pieces

Each piece has a `.halfstep.crux` and a `.keylane.crux` program. See [../README.md](../README.md) for what they are and what the table measures.

### Art of Fugue

| File | Piece | Key | Notes | Saving | Joined | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|---|
| `aof-canon-12th` | Art of Fugue, Canon alla Duodecima | D minor | 989 | 65.4% | 70.2% | 2.82 | 45.5% | +5.4 | 3.1% | 32 keys, 16 marks |
| `aof-canon-10th` | Art of Fugue, Canon alla Decima | D minor | 1,391 | 60.9% | 63.9% | 2.55 | 36.8% | +0.9 | 4.7% | 47 keys, 22 marks |
| `aof-contrapunctus-12-pair` | Art of Fugue, Contrapunctus 12, both mirror fugues | D minor | 2,040 | 49.3% | 53.1% | 2.21 | 45.5% | +13.5 | 4.9% | 46 keys, 11 marks |

### Inventions

| File | Piece | Key | Notes | Saving | Joined | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|---|
| `invention-05` | Invention No. 5 in E-flat major | E-flat major | 734 | 65.1% | 68.7% | 3.67 | 68.4% | +14.1 | 6.5% | 17 keys, 4 marks |
| `invention-08` | Invention No. 8 in F major | F major | 598 | 63.6% | 66.7% | 2.73 | 57.7% | +14.1 | 5.0% | 8 keys, 2 marks |
| `invention-14` | Invention No. 14 in B-flat major | B-flat major | 592 | 61.6% | 59.2% | 2.29 | 61.3% | +4.6 | 16.4% | 13 keys, 0 marks |

### Sinfonias

| File | Piece | Key | Notes | Saving | Joined | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|---|
| `sinfonia-15` | Sinfonia No. 15 in B minor | B minor | 672 | 53.4% | 56.3% | 1.74 | 45.2% | +1.0 | 19.5% | 12 keys, 1 mark |
| `sinfonia-07` | Sinfonia No. 7 in E minor | E minor | 727 | 49.1% | 48.6% | 1.61 | 56.5% | +7.9 | 27.9% | 18 keys, 1 mark |
| `sinfonia-02` | Sinfonia No. 2 in C minor | C minor | 736 | 44.3% | 46.5% | 1.50 | 53.8% | +6.9 | 28.9% | 18 keys, 2 marks |

### WTC fugues

| File | Piece | Key | Notes | Saving | Joined | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|---|
| `wtc1-fugue-21` | WTC I, Fugue No. 21 in B-flat major | B-flat major | 952 | 56.9% | 60.9% | 2.13 | 52.2% | +6.5 | 20.2% | 17 keys, 1 mark |
| `wtc1-fugue-05` | WTC I, Fugue No. 5 in D major | D major | 780 | 53.9% | 51.5% | 1.65 | 50.5% | +1.6 | 34.5% | 11 keys, 2 marks |
| `wtc1-fugue-10` | WTC I, Fugue No. 10 in E minor | E minor | 810 | 51.0% | 56.6% | 2.54 | 54.6% | +7.6 | 9.8% | 28 keys, 33 marks |

### WTC preludes

| File | Piece | Key | Notes | Saving | Joined | Leverage | Core reach | Lane fit | Residue | Key lane |
|---|---|---|---|---|---|---|---|---|---|---|
| `wtc1-prelude-11` | WTC I, Prelude No. 11 in F major | F major | 572 | 53.1% | 56.8% | 2.10 | 60.0% | +10.3 | 21.7% | 15 keys, 2 marks |
| `wtc2-prelude-08` | WTC II, Prelude No. 8 in D-sharp minor | D-sharp minor | 952 | 53.0% | 57.4% | 1.92 | 35.9% | +12.7 | 20.5% | 27 keys, 9 marks |
| `wtc1-prelude-03` | WTC I, Prelude No. 3 in C-sharp major | C-sharp major | 810 | 52.1% | 53.8% | 1.64 | 48.1% | +5.3 | 24.3% | 23 keys, 0 marks |
