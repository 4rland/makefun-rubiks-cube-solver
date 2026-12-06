// Cubie model derived from facelet geometry (lib/geom). Independent of the kit's
// baseline code: corner/edge slots, color sets, orientations and move tables are
// all derived here from the 3D facelet positions.

import { SOLVED, MOVE_PERM, applyMoves } from './geom.ts';

type St = Int8Array;

export const CORNER_SIGNS: number[][] = [
  [1, 1, 1],   // 0 URF
  [-1, 1, 1],  // 1 UFL
  [-1, 1, -1], // 2 ULB
  [1, 1, -1],  // 3 UBR
  [1, -1, 1],  // 4 DFR
  [-1, -1, 1], // 5 DLF
  [-1, -1, -1], // 6 DBL
  [1, -1, -1],  // 7 DRB
];
export const EDGE_SIGNS: number[][] = [
  [1, 1, 0],   // 0 UR
  [0, 1, 1],   // 1 UF
  [-1, 1, 0],  // 2 UL
  [0, 1, -1],  // 3 UB
  [1, -1, 0],  // 4 DR
  [0, -1, 1],  // 5 DF
  [-1, -1, 0], // 6 DL
  [0, -1, -1], // 7 DB
  [1, 0, 1],   // 8 FR
  [-1, 0, 1],  // 9 FL
  [-1, 0, -1], // 10 BL
  [1, 0, -1],  // 11 BR
];
const SLICE_IDS = [8, 9, 10, 11]; // FR FL BL BR
const SLICE_SET = new Set(SLICE_IDS);
const UDEDGE_IDS = [0, 1, 2, 3, 4, 5, 6, 7];

function faceletPoint(signs: number[], axis: number): number {
  // sticker on face with normal along `axis`: coordinate 3*sign along axis,
  // 2*sign along the other two nonzero axes, 0 along the zero axis.
  const p = [0, 0, 0];
  let axes = 0;
  for (let a = 0; a < 3; a++) if (signs[a] !== 0) axes++;
  for (let a = 0; a < 3; a++) {
    const s = signs[a];
    if (s === 0) { p[a] = 0; continue; }
    p[a] = (a === axis) ? 3 * s : 2 * s;
  }
  return p.join(',');
}

const CORNER_FACELETS: number[][] = [];
const EDGE_FACELETS: number[][] = [];
const KEY_INDEX = new Map<string, number>();
for (let f = 0; f < 6; f++) {
  const n = 'URFDLB'[f];
  // normal axis of face f
  const na = 'UDLRFB'.indexOf(n) % 3; // U/D -> 1, R/L -> 0, F/B -> 2
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    // point from lib/geom conventions: recompute here directly
    const u = [0,0,0]; const d = [0,0,0]; const na2 = [0,0,0];
    if (f === 0) { na2[1]=1; u[0]=1; d[2]=1; }
    if (f === 1) { na2[0]=1; u[2]=-1; d[1]=-1; }
    if (f === 2) { na2[2]=1; u[0]=1; d[1]=-1; }
    if (f === 3) { na2[1]=-1; u[0]=1; d[2]=-1; }
    if (f === 4) { na2[0]=-1; u[2]=1; d[1]=-1; }
    if (f === 5) { na2[2]=-1; u[0]=-1; d[1]=-1; }
    const p = [3*na2[0] + (c-1)*2*u[0] + (r-1)*2*d[0], 3*na2[1] + (c-1)*2*u[1] + (r-1)*2*d[1], 3*na2[2] + (c-1)*2*u[2] + (r-1)*2*d[2]];
    KEY_INDEX.set(p.join(','), 9*f + 3*r + c);
  }
}
// Axis helpers: face normal of (axis, sign).
const NORMAL: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
  const v = [0, 0, 0];
  v[a] = s;
  const face = a === 0 ? (s > 0 ? 1 : 4) : a === 1 ? (s > 0 ? 0 : 3) : (s > 0 ? 2 : 5);
  NORMAL[face] = v;
}
const cross = (a: number[], b: number[]) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a: number[], b: number[]) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

// Corner sticker order: the U/D face first, then the other two ordered so that
// n0 . (n1 x n2) = -1 (one consistent chirality for all eight corners).
for (const s of CORNER_SIGNS) {
  const items: { fs: number; n: number[] }[] = [];
  for (let a = 0; a < 3; a++) if (s[a] !== 0) {
    const fs = KEY_INDEX.get(faceletPoint(s, a))!;
    items.push({ fs, n: NORMAL[fs[0] === 9 || fs[0] === 10 ? 0 : 0] });
    // normal = axis vector with this sign
    items[items.length - 1].n = [0, 0, 0];
    items[items.length - 1].n[a] = s[a];
  }
  // move the U/D one (axis 1) to the front
  const udIdx = items.findIndex(it => it.n[1] !== 0);
  if (udIdx !== 0) { const t = items[0]; items[0] = items[udIdx]; items[udIdx] = t; }
  const c = dot(items[0].n, cross(items[1].n, items[2].n));
  if (c !== -1) { const t = items[1]; items[1] = items[2]; items[2] = t; }
  CORNER_FACELETS.push(items.map(it => it.fs));
}
// Edge sticker order: the "family" face first (U/D face for U/D edges, F/B face
// for slice edges), then the other one.
const EDGE_FAMILY_AXIS = EDGE_SIGNS.map(s => (s[1] !== 0 ? 1 : 2)); // 1 => U/D, 2 => F/B
for (let k = 0; k < 12; k++) {
  const s = EDGE_SIGNS[k];
  const fam = EDGE_FAMILY_AXIS[k];
  const items: { fs: number; ax: number }[] = [];
  for (let a = 0; a < 3; a++) if (s[a] !== 0) items.push({ fs: KEY_INDEX.get(faceletPoint(s, a))!, ax: a });
  const i = items.findIndex(it => it.ax === fam);
  if (i !== 0) { const t = items[0]; items[0] = items[i]; items[i] = t; }
  EDGE_FACELETS.push(items.map(it => it.fs));
}

export function faceletColors(s: string): string[] { return s.split(''); }

// corner cubie id at slot k: position whose SOLVED color set matches.
const CORNER_SET_KEY = CORNER_FACELETS.map(fs => fs.map(i => SOLVED[i]).sort().join(','));
function cornerId(colors: string[], fs: number[]): number {
  const key = fs.map(i => colors[i]).sort().join(',');
  const k = CORNER_SET_KEY.indexOf(key);
  if (k < 0) throw new Error('corner color set not found');
  return k;
}
const EDGE_SET_KEY = EDGE_FACELETS.map(fs => fs.map(i => SOLVED[i]).sort().join(','));
function edgeId(colors: string[], fs: number[]): number {
  const key = fs.map(i => colors[i]).sort().join(',');
  const k = EDGE_SET_KEY.indexOf(key);
  if (k < 0) throw new Error('edge color set not found');
  return k;
}

// orientation conventions (consistent with slot order above):
// corner: co = index of the U/D-colored sticker in the ordered sticker list.
// edge:   eo = index of the primary-colored sticker: U/D-colored for U/D edges,
//         F/B-colored for slice edges.
export function fromFacelets(s: string): { cp: St; co: St; ep: St; eo: St } {
  const colors = s.split('');
  const cp = new Int8Array(8); const co = new Int8Array(8);
  const ep = new Int8Array(12); const eo = new Int8Array(12);
  for (let k = 0; k < 8; k++) {
    const fs = CORNER_FACELETS[k];
    cp[k] = cornerId(colors, fs);
    const c0 = colors[fs[0]], c1 = colors[fs[1]], c2 = colors[fs[2]];
    co[k] = (c0 === 'U' || c0 === 'D') ? 0 : (c1 === 'U' || c1 === 'D') ? 1 : 2;
  }
  for (let k = 0; k < 12; k++) {
    const fs = EDGE_FACELETS[k];
    const id = edgeId(colors, fs);
    ep[k] = id;
    // family axis of the *piece* (U/D edges: 1, slice edges: 2), and the sticker
    // of this slot that lies on a face along that axis comes first in fs order,
    // so eo tells whether that sticker is the piece's family colour.
    const fam = EDGE_FAMILY_AXIS[id];
    const famColors = fam === 1 ? ['U', 'D'] : ['F', 'B'];
    const c0 = colors[fs[0]], c1 = colors[fs[1]];
    eo[k] = famColors.includes(c0) ? 0 : famColors.includes(c1) ? 1 : 0;
  }
  return { cp, co, ep, eo };
}

export interface MoveEffect {
  cp: number[]; co: number[]; ep: number[]; eo: number[];
}

// Move tables in cubie space: derived by applying one move to SOLVED and reading
// off the cubie permutation/orientation. Convention: new.cp[to] = old.cp[cp[to]],
// new.co[to] = (old.co[cp[to]] + co[to]) % 3; edges analogous with xor.
export const MOVE_EFFECT: MoveEffect[] = [];
const parsedSolved = fromFacelets(SOLVED);
for (let m = 0; m < 18; m++) {
  const sm = applyMoves(SOLVED, [m]);
  const pm = fromFacelets(sm);
  const effect: MoveEffect = { cp: [], co: [], ep: [], eo: [] };
  // pm.cp[to] = piece at slot to after move = cp_m[to]
  for (let to = 0; to < 8; to++) {
    const from = pm.cp[to];
    effect.cp[to] = from;
    // orientation added at slot to: co of that piece relative to its old slot
    // solve: co_new[to] = co_old[from] + delta => delta = co_new[to] - co_old[from] (solved state co=0)
    effect.co[to] = pm.co[to];
  }
  for (let to = 0; to < 12; to++) {
    const from = pm.ep[to];
    effect.ep[to] = from;
    effect.eo[to] = pm.eo[to];
  }
  MOVE_EFFECT.push(effect);
}

export function applyMove(state: {cp:St;co:St;ep:St;eo:St}, m: number): {cp:St;co:St;ep:St;eo:St} {
  const e = MOVE_EFFECT[m];
  const ncp = new Int8Array(8); const nco = new Int8Array(8);
  const nep = new Int8Array(12); const neo = new Int8Array(12);
  for (let to = 0; to < 8; to++) {
    const from = e.cp[to];
    ncp[to] = state.cp[from];
    nco[to] = (state.co[from] + e.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = e.ep[to];
    nep[to] = state.ep[from];
    neo[to] = state.eo[from] ^ e.eo[to];
  }
  return { cp: ncp, co: nco, ep: nep, eo: neo };
}

/* ---------- coordinates ---------- */

// twist: base-3 of co[0..6]
export function twistOf(co: St): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
export function twistOfMove(co: St, m: number): number {
  const e = MOVE_EFFECT[m];
  let t = 0;
  for (let i = 6; i >= 0; i--) {
    // new.co[i] = old.co[e.cp[i]] + e.co[i]
    t = t * 3 + ((state_co_of(co, e, i) + e.co[i]) % 3);
  }
  return t;
}
function state_co_of(co: St, e: MoveEffect, i: number): number { return co[e.cp[i]]; }

export function flipOf(eo: St): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + eo[i];
  return f;
}

// slice: combinatorial rank of the set of slots occupied by the 4 slice cubies.
export function sliceOf(cp: St): number {
  const slots: number[] = [];
  for (let s = 0; s < 12; s++) if (SLICE_SET.has(cp[s])) slots.push(s);
  return rankSubset(slots, 12);
}
export function rankSubset(slots: number[], n: number): number {
  // combinatorial rank (colex-ish), sorted ascending
  const a = slots.slice().sort((x, y) => x - y);
  let r = 0;
  for (let i = 0; i < a.length; i++) {
    // count subsets where previous elements match and this one is smaller
    const prev = i === 0 ? -1 : a[i - 1];
    for (let v = prev + 1; v < a[i]; v++) {
      // choose remaining k-i-1 elements from n - v - 1 remaining slots
      r += comb(n - v - 1, a.length - i - 1);
    }
  }
  return r;
}
function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return Math.round(r);
}

export const SLICE_SOLVED_INDEX = sliceOf(new Int8Array([0,1,2,3,4,5,6,7,8,9,10,11]).map((_, s) => s));

// phase-2 coordinates
const UDEDGE_POS = new Set(UDEDGE_IDS);
export function cpIndex(cp: St): number { return rankPerm(cp as unknown as number[]); }
export function epIndex(ep: St): number {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(UDEDGE_IDS.indexOf(ep[i]));
  return rankPerm(p);
}
export function spIndex(cp: St): number {
  const p: number[] = [];
  for (let s = 8; s < 12; s++) p.push(SLICE_IDS.indexOf(cp[s]));
  return rankPerm4(p);
}
export function rankPerm(p: number[]): number {
  const n = p.length;
  const fact = [1,1,2,6,24,120,720,5040,40320];
  let r = 0;
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let less = 0;
    for (let v = 0; v < p[i]; v++) if (!seen[v]) less++;
    r += less * fact[n - 1 - i];
    seen[p[i]] = 1;
  }
  return r;
}
export function rankPerm4(p: number[]): number {
  // rank of a permutation of 4 distinct values 0..3
  const fact = [1,1,2,6];
  let r = 0; const seen = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    let less = 0;
    for (let v = 0; v < p[i]; v++) if (!seen[v]) less++;
    r += less * fact[3 - i];
    seen[p[i]] = 1;
  }
  return r;
}