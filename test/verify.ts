import { applyMoves, SOLVED, MOVE_PERM } from '../lib/geom.ts';
const kit = await import('/home/hermes/makefun-hunt/kits/rubiks-cube-solver-01-run-20261206-kit/baselines/two-phase/cube.mjs');
let ok = 0, bad = 0;
for (let m = 0; m < 18; m++) {
  const mine = applyMoves(SOLVED, [m]);
  const c = new kit.Cube();
  c.turn(m);
  const theirs = c.toFacelets();
  if (mine === theirs) ok++; else { bad++; if (bad < 4) console.log('MISMATCH move', m, 'mine', mine, 'theirs', theirs); }
}
console.log('single moves ok', ok, 'bad', bad);
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let seqBad = 0;
for (let t = 0; t < 300; t++) {
  const seq = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () => Math.floor(rnd() * 18));
  const mine = applyMoves(SOLVED, seq);
  const c = new kit.Cube();
  for (const m of seq) c.turn(m);
  if (mine !== c.toFacelets()) { seqBad++; if (seqBad < 3) console.log('SEQ MISMATCH', seq, mine, c.toFacelets()); }
}
console.log('300 random sequences, bad =', seqBad);