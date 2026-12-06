// Geometry of the 3x3x3 cube, derived from the net in RULES.txt.
//
// The 54-sticker string is Kociemba's order: U, R, F, D, L, B, nine stickers a
// face, row by row as the face is seen from outside with U up (F at the bottom
// of U's picture, F at the top of D's). Faces are numbered by FACES.
//
// Every sticker gets a 3D point: the axis of its face reaches +-3, the other
// two coordinates are -2, 0 or 2. A face turn rotates the stickers whose axis
// coordinate is +-3, which is exactly the layer of that face; rotating the
// points and matching them back recovers the sticker permutation.

export const FACES = 'URFDLB';

type Vec = [number, number, number];

const AXIS: Vec[] = [
  [0, 1, 0], // U
  [1, 0, 0], // R
  [0, 0, 1], // F
  [0, -1, 0], // D
  [-1, 0, 0], // L
  [0, 0, -1], // B
];
// Right and down directions inside each face's picture, U up.
const RIGHT: Vec[] = [
  [1, 0, 0],
  [0, 0, -1],
  [1, 0, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
];
const DOWN: Vec[] = [
  [0, 0, 1],
  [0, -1, 0],
  [0, -1, 0],
  [0, 0, -1],
  [0, -1, 0],
  [0, -1, 0],
];

const stickerPoint = (face: number, row: number, col: number): Vec => {
  const n = AXIS[face];
  const u = RIGHT[face];
  const d = DOWN[face];
  const a = (col - 1) * 2;
  const b = (row - 1) * 2;
  return [3 * n[0] + a * u[0] + b * d[0], 3 * n[1] + a * u[1] + b * d[1], 3 * n[2] + a * u[2] + b * d[2]];
};

const POINT = new Array<Vec>(54);
const POINT_KEY = new Array<string>(54);
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const i = 9 * f + 3 * r + c;
      POINT[i] = stickerPoint(f, r, c);
      POINT_KEY[i] = POINT[i].join(',');
    }
  }
}

const KEY_INDEX = new Map<string, number>();
for (let i = 0; i < 54; i++) KEY_INDEX.set(POINT_KEY[i], i);

/** Rotate a point a quarter turn about `axis`; sign +1 is counter-clockwise seen from +axis. */
const quarter = (p: Vec, axis: number, sign: number): Vec => {
  const a: Vec = [0, 0, 0];
  a[axis] = 1;
  // v' = v cos + (a x v) sin + a (a.v)(1 - cos), with cos = 0, sin = sign.
  const cross: Vec = [a[1] * p[2] - a[2] * p[1], a[2] * p[0] - a[0] * p[2], a[0] * p[1] - a[1] * p[0]];
  const dot = a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
  return [cross[0] * sign + a[0] * dot, cross[1] * sign + a[1] * dot, cross[2] * sign + a[2] * dot];
};

/**
 * The permutation of one quarter turn of `face`, clockwise seen from outside.
 * Read as: the sticker now in slot i came from slot perm[i]. Clockwise from
 * outside is a -90 degree turn about the face's outward axis.
 */
const quarterPerm = (face: number): number[] => {
  const perm = new Array<number>(54);
  for (let i = 0; i < 54; i++) perm[i] = i;
  const axisIdx = AXIS[face][0] ? 0 : AXIS[face][1] ? 1 : 2;
  const side = AXIS[face][axisIdx] > 0 ? 1 : -1;
  for (let i = 0; i < 54; i++) {
    const p = POINT[i];
    if (p[axisIdx] * side <= 0) continue;
    const q = quarter(p, axisIdx, -side);
    const to = KEY_INDEX.get(q.join(','));
    if (to === undefined) throw new Error('geometry: rotated sticker has no slot');
    perm[to] = i;
  }
  return perm;
};

/** All 18 moves: face * 3 + power; power 0 quarter, 1 half, 2 inverse quarter. */
export const MOVE_PERM: number[][] = [];
for (let face = 0; face < 6; face++) {
  const q = quarterPerm(face);
  const q2 = compose(q, q);
  const q3 = compose(q2, q);
  MOVE_PERM.push(q, q2, q3);
}

/** new[i] = old[a[i]] then old2[i] = new[b[i]] gives new2[i] = old[a[b[i]]]. */
function compose(a: number[], b: number[]): number[] {
  const out = new Array<number>(54);
  for (let i = 0; i < 54; i++) out[i] = a[b[i]];
  return out;
}

/** A facelet string after applying a list of move numbers. */
export function applyMoves(start: string, moves: number[]): string {
  let s = start;
  for (const m of moves) {
    const perm = MOVE_PERM[m];
    const out = new Array<string>(54);
    for (let i = 0; i < 54; i++) out[i] = s[perm[i]];
    s = out.join('');
  }
  return s;
}

export const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
export const MOVE_NAMES: string[] = [];
for (const f of FACES) MOVE_NAMES.push(f, f + '2', f + "'");