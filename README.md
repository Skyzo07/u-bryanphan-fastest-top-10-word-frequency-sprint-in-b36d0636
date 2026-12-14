# Fastest Top-10 Word Frequency Sprint in Node

![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)
![Node 22](https://img.shields.io/badge/node-22-green)
![License MIT](https://img.shields.io/badge/license-MIT-lightgrey)

Entry for the make.fun bounty
[u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636).

`main.ts` (plain JavaScript, Node 22 standard library only) reads the single
file in `$MAKEFUN_INPUT_DIR` (fallback `/input`), counts lowercase words, and
writes the ten most frequent to `$MAKEFUN_OUTPUT_DIR` (fallback `/output`),
sorted by count descending, then word ascending.

## Approach

One pass over the input bytes:

- Words of up to 3 letters go into a direct array indexed by their exact
  5-bit-per-letter packing (the packing ranges for lengths 1–3 are disjoint).
- Words of 4–6 letters use the same packing as an exact key in an
  open-addressing hash table with interleaved `[key, start, len, count]`
  slots, so equality is a single integer compare — no string allocation.
- Longer words use a 31-multiplier hash accumulated during the scan, with a
  full byte comparison on a key match (native `Buffer.compare` memcmp above
  16 letters), so hash collisions can never merge distinct words, including
  the 3,000-letter families and `constructor`.
- The table starts sized to the input and grows (rehashing) if the distinct
  count approaches its load limit.
- The best ten are kept by insertion over the distinct words only, comparing
  counts first and words byte-by-byte only on ties.

Verified against all four public examples and randomized fuzz cases
(including long shared-prefix words, mixed whitespace, ties at 10th place,
and a 200k-distinct-word grow-path case). On the 1.37 MB practice example the
counting core runs in roughly 11 ms in-process on this machine, versus
roughly 50 ms for a split-and-Map baseline measured beside it.
