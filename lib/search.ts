// Two-phase search.
//
// Phase 1 drives the cube into the subgroup spanned by <U, D, R2, F2, L2, B2>.
// It runs on coordinates only — twist, flip, slice — through the move tables,
// so an interior node costs three lookups. The cubie state is replayed from the
// root only at a phase-1 leaf, where phase 2 needs the permutations.
//
// Phase 2 finishes inside that subgroup on (corner permutation, U/D edge
// permutation, slice permutation).
//
// Every cut is by counted work, never by the clock: the node budget is fixed,
// so two executions over the same input write the same bytes.

import { MOVE_EFFECT } from './cubie.ts';
import { P2_MOVES, SLICE_GOAL, type Tables } from './tables.ts';

const OPPOSITE = [3, 4, 5, 0, 1, 2]; // U<->D, R<->L, F<->B

export interface Cubies {
  cp: Int8Array;
  co: Int8Array;
  ep: Int8Array;
  eo: Int8Array;
}
export interface Budget {
  nodes: number;
  used: number;
}
export interface Solution {
  moves: number[];
  nodes: number;
}

const MAX_D1 = 14;
const MAX_TOTAL = 22;

export function solve(start: Cubies, t: Tables, budget: Budget): Solution | null {
  const twistNext = t.twistNext, flipNext = t.flipNext, sliceNext = t.sliceNext;
  const cpNext = t.cpNext, epNext = t.epNext, spNext = t.spNext;
  const prTS = t.prTwistSlice, prFS = t.prFlipSlice, prCS = t.prCpSp, prES = t.prEpSp;

  const twist0 = twistOfCo(start.co);
  const flip0 = flipOfEo(start.eo);
  const slice0 = sliceOfEp(start.ep);
  const inGroup = twist0 === 0 && flip0 === 0 && slice0 === SLICE_GOAL;

  const path = new Int32Array(MAX_D1 + 1);
  const p2path = new Int32Array(MAX_TOTAL + 1);
  let p2len = 0;
  let best: number[] | null = null;
  let bestLen = MAX_TOTAL + 1;
  const totalLimit = MAX_TOTAL;

  const root: Cubies = {
    cp: Int8Array.from(start.cp),
    co: Int8Array.from(start.co),
    ep: Int8Array.from(start.ep),
    eo: Int8Array.from(start.eo),
  };

  const budgetDone = () => budget.used >= budget.nodes;

  // --- phase 2 -------------------------------------------------------------
  const p2dfs = (cp: number, ep: number, sp: number, togo: number, lastFace: number, depth: number): boolean => {
    budget.used++;
    if (togo === 0) return cp === 0 && ep === 0 && sp === 0;
    for (let k = 0; k < 10; k++) {
      const m = P2_MOVES[k];
      const face = (m / 3) | 0;
      if (face === lastFace) continue;
      if (OPPOSITE[face] === lastFace && face < lastFace) continue;
      const ncp = cpNext[cp * 10 + k];
      const nep = epNext[ep * 10 + k];
      const nsp = spNext[sp * 10 + k];
      if (prCS[ncp * 24 + nsp] > togo - 1 || prES[nep * 24 + nsp] > togo - 1) continue;
      p2path[depth] = m;
      if (p2dfs(ncp, nep, nsp, togo - 1, face, depth + 1)) return true;
      if (budgetDone()) return false;
    }
    return false;
  };
  const phase2 = (cp: number, ep: number, sp: number, limit: number, lastFace: number): boolean => {
    const hc = prCS[cp * 24 + sp], he = prES[ep * 24 + sp];
    const lb = hc > he ? hc : he;
    for (let d = lb; d <= limit; d++) {
      if (p2dfs(cp, ep, sp, d, lastFace, 0)) { p2len = d; return true; }
      if (budgetDone()) return false;
    }
    return false;
  };

  // --- phase 1 -------------------------------------------------------------
  const st: Cubies = { cp: new Int8Array(8), co: new Int8Array(8), ep: new Int8Array(12), eo: new Int8Array(12) };
  const cp0 = new Int8Array(8), co0 = new Int8Array(8), ep0 = new Int8Array(12), eo0 = new Int8Array(12);
  const replay = (depth: number): Cubies => {
    st.cp.set(root.cp); st.co.set(root.co); st.ep.set(root.ep); st.eo.set(root.eo);
    for (let i = 0; i < depth; i++) {
      const e = MOVE_EFFECT[path[i]];
      cp0.set(st.cp); co0.set(st.co); ep0.set(st.ep); eo0.set(st.eo);
      for (let to = 0; to < 8; to++) { st.cp[to] = cp0[e.cp[to]]; st.co[to] = (co0[e.cp[to]] + e.co[to]) % 3; }
      for (let to = 0; to < 12; to++) { st.ep[to] = ep0[e.ep[to]]; st.eo[to] = eo0[e.ep[to]] ^ e.eo[to]; }
    }
    return st;
  };

  const p2set = new Uint8Array(18);
  for (const m of P2_MOVES) p2set[m] = 1;

  const atLeaf = (depth: number, lastFace: number): boolean => {
    // a phase-1 tail move that phase 2 could have played is a split the search
    // already covered at a shorter phase-1 depth
    if (depth > 0 && p2set[path[depth - 1]]) return false;
    const leafState = replay(depth);
    const cp = rankPerm8(leafState.cp);
    const ep = rankPermUd(leafState.ep);
    const sp = rankPermSp(leafState.ep);
    const limit = Math.min(totalLimit - depth, bestLen - 1 - depth);
    if (limit < 0) return false;
    const hc = prCS[cp * 24 + sp], he = prES[ep * 24 + sp];
    if ((hc > he ? hc : he) > limit) return false;
    if (!phase2(cp, ep, sp, limit, lastFace)) return false;
    const sol: number[] = [];
    for (let i = 0; i < depth; i++) sol.push(path[i]);
    for (let i = 0; i < p2len; i++) sol.push(p2path[i]);
    best = sol;
    bestLen = sol.length;
    return true;
  };

  const p1dfs = (twist: number, flip: number, slice: number, togo: number, lastFace: number, depth: number): boolean => {
    budget.used++;
    // the tighter of the two cuts: what this pass allows, and what is left of
    // the total length being tested
    const rem = totalLimit - depth < togo ? totalLimit - depth : togo;
    if (prTS[twist * 495 + slice] > rem || prFS[flip * 495 + slice] > rem) return false;
    if (togo === 0) {
      if (twist !== 0 || flip !== 0 || slice !== SLICE_GOAL) return false;
      return atLeaf(depth, lastFace);
    }
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === lastFace) continue;
      if (OPPOSITE[face] === lastFace && face < lastFace) continue;
      const ntwist = twistNext[twist * 18 + m];
      const nflip = flipNext[flip * 18 + m];
      const nslice = sliceNext[slice * 18 + m];
      path[depth] = m;
      if (p1dfs(ntwist, nflip, nslice, togo - 1, face, depth + 1)) return true;
      if (budgetDone()) return false;
    }
    return false;
  };

  // --- driver --------------------------------------------------------------
  // Iterative deepening on the total length: the shortest two-phase split that
  // exists within the phase-1 depth cap is the answer, and the first length
  // that yields one ends the search.
  if (inGroup) {
    const cp = rankPerm8(start.cp), ep = rankPermUd(start.ep), sp = rankPermSp(start.ep);
    if (cp === 0 && ep === 0 && sp === 0) return { moves: [], nodes: budget.used };
    const hc = prCS[cp * 24 + sp], he = prES[ep * 24 + sp];
    const lb = hc > he ? hc : he;
    for (let d = lb; d <= MAX_TOTAL; d++) {
      if (p2dfs(cp, ep, sp, d, -1, 0)) {
        p2len = d;
        const mv: number[] = [];
        for (let i = 0; i < d; i++) mv.push(p2path[i]);
        return { moves: mv, nodes: budget.used };
      }
      if (budgetDone()) return null;
    }
    return null;
  }

  const hTS = prTS[twist0 * 495 + slice0], hFS = prFS[flip0 * 495 + slice0];
  const h1 = hTS > hFS ? hTS : hFS;
  // Phase-1 depth grows from its lower bound; every pass explores that depth to
  // exhaustion, and a solution found earlier only shortens the phase-2 budget,
  // so the tree shrinks as the answer improves. Work is capped by the node
  // budget, never by the clock.
  for (let d1 = h1; d1 <= MAX_D1; d1++) {
    while (p1dfs(twist0, flip0, slice0, d1, -1, 0)) {
      if (budgetDone()) break;
    }
    if (budgetDone()) break;
  }
  return best === null ? null : { moves: best, nodes: budget.used };
}

/* coordinate readers on raw cubie arrays */

export function twistOfCo(co: Int8Array): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
export function flipOfEo(eo: Int8Array): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = (f << 1) | eo[i];
  return f;
}
function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export function sliceOfEp(ep: Int8Array): number {
  const a: number[] = [];
  for (let s = 0; s < 12; s++) if (ep[s] >= 8) a.push(s);
  let r = 0;
  for (let i = 0; i < 4; i++) {
    const prev = i === 0 ? -1 : a[i - 1];
    for (let v = prev + 1; v < a[i]; v++) r += binom(12 - v - 1, 4 - i - 1);
  }
  return r;
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
export function rankPerm8(p: Int8Array): number {
  let r = 0, seen = 0;
  for (let i = 0; i < 8; i++) {
    const v = p[i];
    let less = 0;
    for (let x = 0; x < v; x++) if (!(seen & (1 << x))) less++;
    r += less * FACT[7 - i];
    seen |= 1 << v;
  }
  return r;
}
export function rankPermUd(ep: Int8Array): number {
  let r = 0, seen = 0;
  for (let i = 0; i < 8; i++) {
    const v = ep[i];
    let less = 0;
    for (let x = 0; x < v; x++) if (!(seen & (1 << x))) less++;
    r += less * FACT[7 - i];
    seen |= 1 << v;
  }
  return r;
}
export function rankPermSp(ep: Int8Array): number {
  let r = 0, seen = 0;
  for (let i = 0; i < 4; i++) {
    const v = ep[8 + i] - 8;
    let less = 0;
    for (let x = 0; x < v; x++) if (!(seen & (1 << x))) less++;
    r += less * FACT[3 - i];
    seen |= 1 << v;
  }
  return r;
}