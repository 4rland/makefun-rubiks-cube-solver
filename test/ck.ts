import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { applyMoves, SOLVED } from '../lib/geom.ts';

const kit = '/home/hermes/makefun-hunt/kits/rubiks-cube-solver-01-run-20261206-kit';
const out = process.argv[2] ?? '/tmp/ro7';
const ids = readdirSync(join(kit, 'practice/input')).sort();
for (const id of ids) {
  const face = readFileSync(join(kit, 'practice/input', id, 'cube.txt'), 'utf8').trim();
  let sol = '';
  try { sol = readFileSync(join(out, id, 'solution.txt'), 'utf8').trim(); } catch { sol = ''; }
  const toks = sol === '' ? [] : sol.split(/\s+/);
  const idx: number[] = [];
  let ok = true;
  for (const tk of toks) {
    const f = 'URFDLB'.indexOf(tk[0]);
    const pw = tk.length === 1 ? 0 : tk[1] === '2' ? 1 : 2;
    if (f < 0) { ok = false; break; }
    idx.push(f * 3 + pw);
  }
  const res = ok ? applyMoves(face, idx) : face;
  console.log(id, 'tokens', toks.length, 'solved?', ok && res === SOLVED);
}
