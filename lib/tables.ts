// Move and pruning tables for the two-phase search.
//
// Phase 1 works on (twist, flip, slice): orientation of the eight corners, the
// twelve edges, and which slots the four slice edges occupy. Phase 2 works on
// (corner permutation, U/D edge permutation, slice permutation) once everything
// is oriented and the slice edges are home.
//
// Every table here is bought once per process: the move tables are derived from
// the cubie model, the pruning tables by breadth-first search outward from the
// solved coordinate. Nothing reads the clock, so two runs agree byte for byte.

import { applyMove, fromFacelets, MOVE_EFFECT } from './cubie.ts';
import { SOLVED } from './geom.ts';

export const N_TWIST = 2187; // 3^7
export const N_FLIP = 2048; // 2^11
export const N_SLICE = 495; // C(12,4)
export const N_CP = 40320; // 8!
export const N_EP = 40320; // 8!
export const N_SP = 24; // 4!

/** Phase-2 move list: U U2 U' D D2 D' R2 F2 L2 B2 (move index = face*3 + power). */
export const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

const SLICE_IDS = [8, 9, 10, 11];
const UD_IDS = [0, 1, 2, 3, 4, 5, 6, 7];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

export function unrankPerm(rank: number, n: number): number[] {
  const digits = new Array<number>(n);
  let r = rank;
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const k = Math.floor(r / f);
    r -= k * f;
    digits[i] = avail[k];
    avail.splice(k, 1);
  }
  return digits;
}

export function rankPerm(p: number[]): number {
  const n = p.length;
  let r = 0;
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let less = 0;
    for (let v = 0; v < p[i]; v++) if (!seen[v]) less++;
    r += less * FACT[n - 1 - i];
    seen[p[i]] = 1;
  }
  return r;
}

/** rank -> the four slots holding slice edges, ascending. */
const SLICE_SLOTS: Int8Array[] = [];
{
  const found: { rank: number; slots: number[] }[] = [];
  const comb = (start: number, picked: number[]) => {
    if (picked.length === 4) {
      found.push({ rank: rankSet(picked), slots: picked.slice() });
      return;
    }
    for (let v = start; v < 12; v++) { picked.push(v); comb(v + 1, picked); picked.pop(); }
  };
  comb(0, []);
  for (const f of found) SLICE_SLOTS[f.rank] = Int8Array.from(f.slots);
}

/** Combinatorial rank of a 4-subset of 0..11 (0 for {0,1,2,3}, 494 for {8,9,10,11}). */
export function rankSet(slots: number[]): number {
  const a = slots.slice().sort((x, y) => x - y);
  let r = 0;
  for (let i = 0; i < a.length; i++) {
    const prev = i === 0 ? -1 : a[i - 1];
    for (let v = prev + 1; v < a[i]; v++) r += binom(12 - v - 1, a.length - i - 1);
  }
  return r;
}
function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

export const SLICE_GOAL = rankSet(SLICE_IDS);

/* ------------------------------------------------------------------ */
/* coordinates <-> states                                              */
/* ------------------------------------------------------------------ */

const solvedState = fromFacelets(SOLVED);
const SOLVED_CP = Array.from(solvedState.cp);
const SOLVED_EP = Array.from(solvedState.ep);

function stateFromCo(co: Int8Array): { cp: Int8Array; co: Int8Array; ep: Int8Array; eo: Int8Array } {
  return { cp: Int8Array.from(SOLVED_CP), co, ep: Int8Array.from(SOLVED_EP), eo: new Int8Array(12) };
}

function twistToCo(twist: number): Int8Array {
  const co = new Int8Array(8);
  let t = twist;
  let sum = 0;
  for (let i = 0; i < 7; i++) { co[i] = t % 3; sum += co[i]; t = Math.floor(t / 3); }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}
function coToTwist(co: Int8Array): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
function flipToEo(flip: number): Int8Array {
  const eo = new Int8Array(12);
  let f = flip; let sum = 0;
  for (let i = 0; i < 11; i++) { eo[i] = f & 1; sum ^= eo[i]; f >>= 1; }
  eo[11] = sum;
  return eo;
}
function eoToFlip(eo: Int8Array): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = (f << 1) | eo[i];
  return f;
}

/** ep with the slice edges sitting on `slots`, the U/D edges filling the rest in order. */
function epFromSlots(slots: Int8Array): Int8Array {
  const ep = new Int8Array(12);
  const taken = new Uint8Array(12);
  for (let i = 0; i < 4; i++) { ep[slots[i]] = SLICE_IDS[i]; taken[slots[i]] = 1; }
  let ud = 0;
  for (let s = 0; s < 12; s++) if (!taken[s]) ep[s] = UD_IDS[ud++];
  return ep;
}
function slotsOfEp(ep: Int8Array): Int8Array {
  const out = new Int8Array(4);
  let k = 0;
  for (let s = 0; s < 12; s++) if (ep[s] >= 8) out[k++] = s;
  return out;
}

function cpFromPerm(perm: number[]): Int8Array {
  const cp = new Int8Array(8);
  for (let i = 0; i < 8; i++) cp[i] = perm[i];
  return cp;
}
function epUdFromPerm(perm: number[]): Int8Array {
  const ep = new Int8Array(12);
  for (let i = 0; i < 8; i++) ep[i] = perm[i];
  for (let i = 0; i < 4; i++) ep[8 + i] = SLICE_IDS[i];
  return ep;
}
/** ep with slice edges permuted as `perm` inside slots 8..11 (phase-2 slice coordinate). */
function epFromSlicePerm(perm: number[]): Int8Array {
  const ep = new Int8Array(12);
  for (let i = 0; i < 12; i++) ep[i] = i;
  for (let i = 0; i < 4; i++) ep[8 + i] = SLICE_IDS[perm[i]];
  return ep;
}

/* ------------------------------------------------------------------ */
/* tables                                                              */
/* ------------------------------------------------------------------ */

export interface Tables {
  twistNext: Uint16Array;
  flipNext: Uint16Array;
  sliceNext: Uint16Array;
  cpNext: Uint16Array;
  epNext: Uint16Array;
  spNext: Uint8Array;
  prTwistSlice: Uint8Array;
  prFlipSlice: Uint8Array;
  prCpSp: Uint8Array;
  prEpSp: Uint8Array;
}

const identState = () => ({
  cp: new Int8Array(8).map((_, i) => i),
  co: new Int8Array(8),
  ep: new Int8Array(12).map((_, i) => i),
  eo: new Int8Array(12),
});

export function buildTables(): Tables {
  const twistNext = new Uint16Array(N_TWIST * 18);
  const flipNext = new Uint16Array(N_FLIP * 18);
  const sliceNext = new Uint16Array(N_SLICE * 18);
  const cpNext = new Uint16Array(N_CP * P2_MOVES.length);
  const epNext = new Uint16Array(N_EP * P2_MOVES.length);
  const spNext = new Uint8Array(N_SP * P2_MOVES.length);

  for (let c = 0; c < N_TWIST; c++) {
    const st = stateFromCo(twistToCo(c));
    for (let m = 0; m < 18; m++) twistNext[c * 18 + m] = coToTwist(applyMove(st, m).co);
  }
  for (let c = 0; c < N_FLIP; c++) {
    const st = stateFromCo(new Int8Array(8));
    st.eo = flipToEo(c);
    for (let m = 0; m < 18; m++) flipNext[c * 18 + m] = eoToFlip(applyMove(st, m).eo);
  }
  for (let c = 0; c < N_SLICE; c++) {
    const st = stateFromCo(new Int8Array(8));
    st.ep = epFromSlots(SLICE_SLOTS[c]);
    for (let m = 0; m < 18; m++) sliceNext[c * 18 + m] = rankSet(Array.from(slotsOfEp(applyMove(st, m).ep)));
  }
  for (let c = 0; c < N_CP; c++) {
    const st = stateFromCo(new Int8Array(8));
    st.cp = cpFromPerm(unrankPerm(c, 8));
    for (let k = 0; k < P2_MOVES.length; k++) cpNext[c * P2_MOVES.length + k] = rankPerm(Array.from(applyMove(st, P2_MOVES[k]).cp));
  }
  for (let c = 0; c < N_EP; c++) {
    const st = stateFromCo(new Int8Array(8));
    const perm = unrankPerm(c, 8);
    st.ep = epUdFromPerm(perm);
    for (let k = 0; k < P2_MOVES.length; k++) {
      const nxt = applyMove(st, P2_MOVES[k]).ep;
      const p: number[] = [];
      for (let i = 0; i < 8; i++) p.push(nxt[i]);
      epNext[c * P2_MOVES.length + k] = rankPerm(p);
    }
  }
  for (let c = 0; c < N_SP; c++) {
    const st = stateFromCo(new Int8Array(8));
    st.ep = epFromSlicePerm(unrankPerm(c, 4));
    for (let k = 0; k < P2_MOVES.length; k++) {
      const nxt = applyMove(st, P2_MOVES[k]).ep;
      const p: number[] = [];
      for (let i = 0; i < 4; i++) p.push(nxt[8 + i] - 8);
      spNext[c * P2_MOVES.length + k] = rankPerm(p);
    }
  }

  const prTwistSlice = bfs2(N_TWIST, N_SLICE, (i, m) => twistNext[i * 18 + m], (s, m) => sliceNext[s * 18 + m], SLICE_GOAL, 18);
  const prFlipSlice = bfs2(N_FLIP, N_SLICE, (i, m) => flipNext[i * 18 + m], (s, m) => sliceNext[s * 18 + m], SLICE_GOAL, 18);
  const prCpSp = bfs2(N_CP, N_SP, (i, k) => cpNext[i * 10 + k], (s, k) => spNext[s * 10 + k], 0, 10);
  const prEpSp = bfs2(N_EP, N_SP, (i, k) => epNext[i * 10 + k], (s, k) => spNext[s * 10 + k], 0, 10);

  return { twistNext, flipNext, sliceNext, cpNext, epNext, spNext, prTwistSlice, prFlipSlice, prCpSp, prEpSp };
}

function bfs(size: number, next: (i: number, m: number) => number, nMoves: number, goal: number): Uint8Array {
  const pr = new Uint8Array(size).fill(255);
  pr[goal] = 0;
  let frontier = new Int32Array(size);
  let len = 1;
  frontier[0] = goal;
  let depth = 0;
  while (len > 0) {
    let nextLen = 0;
    const nf = new Int32Array(len * 3 + 16);
    for (let q = 0; q < len; q++) {
      const s = frontier[q];
      for (let m = 0; m < nMoves; m++) {
        const t = next(s, m);
        if (pr[t] === 255) { pr[t] = depth + 1; nf[nextLen++] = t; }
      }
    }
    frontier = nf;
    len = nextLen;
    depth++;
  }
  return pr;
}

function bfs2(
  sizeA: number,
  sizeB: number,
  nextA: (i: number, k: number) => number,
  nextB: (i: number, k: number) => number,
  goalB: number,
  nMoves: number,
): Uint8Array {
  const pr = new Uint8Array(sizeA * sizeB).fill(255);
  const goal = 0 * sizeB + goalB;
  pr[goal] = 0;
  let frontier = new Int32Array(1024);
  let len = 1;
  frontier[0] = goal;
  let depth = 0;
  while (len > 0) {
    const nf = new Int32Array(len * nMoves + 16);
    let nextLen = 0;
    for (let q = 0; q < len; q++) {
      const s = frontier[q];
      const a = (s / sizeB) | 0;
      const b = s - a * sizeB;
      for (let k = 0; k < nMoves; k++) {
        const na = nextA(a, k);
        const nb = nextB(b, k);
        const t = na * sizeB + nb;
        if (pr[t] === 255) { pr[t] = depth + 1; nf[nextLen++] = t; }
      }
    }
    frontier = nf;
    len = nextLen;
    depth++;
  }
  return pr;
}