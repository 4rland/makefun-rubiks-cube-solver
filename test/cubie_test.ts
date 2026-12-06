import { applyMoves, SOLVED } from '../lib/geom.ts';
import { fromFacelets, applyMove, MOVE_EFFECT } from '../lib/cubie.ts';

function eq(a: Int8Array, b: Int8Array) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

let seed = 999;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const start = fromFacelets(SOLVED);
let bad = 0;
for (let t = 0; t < 200; t++) {
  const seq = Array.from({ length: 1 + Math.floor(rnd() * 25) }, () => Math.floor(rnd() * 18));
  let st = { cp: start.cp.slice(), co: start.co.slice(), ep: start.ep.slice(), eo: start.eo.slice() };
  for (const m of seq) st = applyMove(st, m);
  const ref = fromFacelets(applyMoves(SOLVED, seq));
  if (!eq(st.cp, ref.cp) || !eq(st.co, ref.co) || !eq(st.ep, ref.ep) || !eq(st.eo, ref.eo)) {
    bad++;
    if (bad <= 2) {
      console.log('MISMATCH seq', seq.join(','));
      console.log(' cube cp', Array.from(st.cp).join(','), 'co', Array.from(st.co).join(','), 'ep', Array.from(st.ep).join(','), 'eo', Array.from(st.eo).join(','));
      console.log(' geom cp', Array.from(ref.cp).join(','), 'co', Array.from(ref.co).join(','), 'ep', Array.from(ref.ep).join(','), 'eo', Array.from(ref.eo).join(','));
    }
  }
}
console.log('cubie table consistency: bad =', bad, '/200');
// print one move effect for inspection
console.log('move U effect cp', MOVE_EFFECT[0].cp.join(','), 'co', MOVE_EFFECT[0].co.join(','));