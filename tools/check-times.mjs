// Proves every star in Dune Rider can be earned: run after any change to sim.js or tracks.js.
//   node tools/check-times.mjs
// For each track: the best computer rider must beat the gold time with no crash and get round every loop,
// and a rider who never uses the turbo must still reach the finish (one star for everyone).
import { buildTrack, botRun, HABITS } from '../sim.js';
import { TRACKS } from '../tracks.js';

let bad = 0;
for (const def of TRACKS) {
  const T = buildTrack(def);
  const best = botRun(T, HABITS.best), steady = botRun(T, HABITS.steady);
  const blue = botRun(T, HABITS.blue), red = botRun(T, HABITS.red);
  const problems = [];
  if (best.time === null || best.time > def.gold) problems.push(`best rider ${best.time?.toFixed(2)} does not beat gold ${def.gold}`);
  if (best.crashes) problems.push(`best rider crashed ${best.crashes}×`);
  if (best.loops !== T.loops.length) problems.push(`best rider got round ${best.loops} of ${T.loops.length} loops`);
  if (!(def.silver > def.gold)) problems.push('silver must be slower than gold');
  if (steady.time === null) problems.push('the no-turbo rider never finishes');
  if (blue.time === null || red.time === null) problems.push('a rival never finishes');
  if (problems.length) bad++;
  console.log(`${def.id} ${def.name.padEnd(15)} gold ${String(def.gold).padStart(5)} (best ${best.time?.toFixed(1)})  silver ${String(def.silver).padStart(5)}  blue ${blue.time?.toFixed(1)}  red ${red.time?.toFixed(1)}  no-turbo ${steady.time?.toFixed(1)}  loops ${best.loops}/${T.loops.length}  ${problems.length ? 'PROBLEM: ' + problems.join('; ') : 'ok'}`);
}
if (bad) { console.log(`${bad} track(s) have problems.`); process.exit(1); }
console.log(`All ${TRACKS.length} tracks pass: every gold time is beaten by a clean run, and every track can be finished without the turbo.`);
