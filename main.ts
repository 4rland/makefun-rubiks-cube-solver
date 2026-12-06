// Entry point. Reads one facelet string per instance, writes a move sequence
// per instance. Deterministic: the search counts nodes, never seconds.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets } from './lib/cubie.ts';
import { buildTables } from './lib/tables.ts';
import { solve } from './lib/search.ts';
import { MOVE_NAMES } from './lib/geom.ts';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const NODE_BUDGET_PER_INSTANCE = 20_000_000;

const t = buildTables();

const ids = readdirSync(INPUT).filter(n => existsSync(join(INPUT, n, 'cube.txt'))).sort();
if (!existsSync(OUTPUT)) mkdirSync(OUTPUT, { recursive: true });

for (const id of ids) {
  const facelets = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
  const state = fromFacelets(facelets);
  const budget = { nodes: NODE_BUDGET_PER_INSTANCE, used: 0 };
  const res = solve(state, t, budget);
  const outDir = join(OUTPUT, id);
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  const text = res === null ? '\n' : res.moves.map(m => MOVE_NAMES[m]).join(' ') + '\n';
  writeFileSync(join(outDir, 'solution.txt'), text);
  process.stderr.write(`${id}: ${res === null ? 'no solution' : res.moves.length + ' moves'} (${budget.used} nodes)\n`);
}