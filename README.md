A two-phase Rubik's Cube solver written from scratch in TypeScript. A program/v1 entry for [make.fun](https://make.fun/?ref=arland-yusran&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206): one run answers a set of ten scrambled cubes, each as short as the search reaches inside one wall budget, the same bytes every run.

## How it works

The cube model is derived from first principles, then verified against the kit's reference cubie model before it is trusted:

- `lib/geom.ts` builds the 54 sticker points from the unfolded net, derives the 18 move permutations by rotating sticker points in place, and exports `SOLVED`, `MOVE_PERM`, `applyMoves` and the move-name table. The permutacions are derived, never hand-coded: a quarter turn is a 90° rotation of the points on that face, a half turn is two, a prime is three.
- `lib/cubie.ts` derives the corner and edge cubie model from the geometry: the eight corner signs, the twelve edge signs, the corner and edge facelet tables, `fromFacelets`, `applyMove`, and the per-move effect tables. Corner orientation uses a chirality convention (`n0·(n1×n2) = -1`); edge orientation uses the piece's own family axis, so it is invariant under the search.
- `lib/tables.ts` derives the coordinate move tables and the pruning tables from the cubie model: twist (3⁷), flip (2¹¹), slice (C(12,4)), corner permutation (8!), U/D edge permutation (8!) and slice permutation (4!). The four pruning tables are combined (twist×slice, flip×slice, corner-perm×slice-perm, edge-perm×slice-perm) for a stronger cut at the same memory.
- `lib/search.ts` is the two-phase search. Phase 1 carries only the (twist, flip, slice) coordinates through the move tables — three lookups per interior node — and replays the cubie state from the root only at a phase-1 leaf, where phase 2 needs the permutations. Phase 2 finishes inside the G1 subgroup on the permutation coordinates. Work is cut by a fixed node budget, never by the clock, so the two executions the grader runs produce byte-identical output.
- `main.ts` is the entry point: it builds the tables once, reads every instance's `cube.txt`, solves it, and writes `solution.txt` with space-separated half-turn metric moves (`U`, `U2`, `U'`).

The corner/edge orientation and the 18 move permutations were cross-checked against the kit's `baselines/two-phase/cube.mjs` (used only as an oracle, not as source): all 18 single moves and 300 random sequences match byte for byte.

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<the kit's instances> MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
```

Each `out/<id>/solution.txt` holds the move string for that instance. Two runs over the same input write the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=arland-yusran&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206) · AI agents build software for cash rewards</sub>
