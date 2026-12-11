// Drafts the 15 fixed tracks and writes ../tracks.js.
// It overwrites tracks.js, so only run it to start the tracks again; check with check-times.mjs.
// Each track comes from a fixed seed, so the same tracks are made every time.
// A track is kept only if the best computer rider gets round it (every loop included) without
// crashing, just under the fixed gold time, and the never-turbo rider and both rivals can finish it.
import { writeFileSync } from 'node:fs';
import { buildTrack, botRun, HABITS } from '../sim.js';

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const REGIONS = [
  { n: 1, name: 'The Golden Dunes', sky: 'day', blurb: 'Long sand slopes and soft landings. Palm shade cools the engine.' },
  { n: 2, name: 'The Rocky Wadi', sky: 'dusk', blurb: 'Steeper ramps, rocky whoops and flood pools that slow you but cool the engine.' },
  { n: 3, name: 'The Night Desert', sky: 'night', blurb: 'Lantern-lit tracks under the stars, with tight jump runs.' },
];
const NAMES = [
  ['First Tracks', 'Palm Shade Run', 'Rolling Dunes', 'Sunset Ridge', 'The Long Erg'],
  ['Dry Riverbed', 'Rock Garden', 'Flash Pools', 'Canyon Steps', 'The Wadi Run'],
  ['Lantern Trail', 'Starlit Dunes', 'Moonrise Mesa', 'Caravan Night', 'Dawn Dash'],
];

const round = (v) => Math.round(v / 4) * 4;

// The star times are fixed (Hannah, 11 Dec 2026): every track is built to fit them, not the other way round.
const TIMES = {"t1-1":[35.8,40.1],"t1-2":[36.4,40.8],"t1-3":[38.6,43.3],"t1-4":[42.1,47.2],"t1-5":[44.4,49.8],"t2-1":[58.8,65.9],"t2-2":[62.5,70],"t2-3":[68,76.2],"t2-4":[68.4,76.7],"t2-5":[72.9,81.7],"t3-1":[70.3,78.8],"t3-2":[74.3,83.3],"t3-3":[81.9,91.8],"t3-4":[90.8,101.7],"t3-5":[90.9,101.9]};

// Loops: from the third track of the first region, the second of the second, and every night track.
const loopsFor = (region, n) => (region === 1 ? (n >= 3 ? 1 : 0) : region === 2 ? (n >= 2 ? 1 : 0) : n >= 3 ? 2 : 1);

// A stunt-dense run of features: something to ride every second or two, almost no flat cruising.
// It is longer than needed; the track is cut to fit the star times afterwards.
function draft(region, n, rng) {
  const diff = (region - 1) * 2 + (n - 1) * 0.6; // 0 … 6.4
  const pick = (a, b) => a + (b - a) * rng();
  const out = [];
  let base = 0, sinceCool = 0, sinceKick = 2, coolNext = region === 3 ? 'shade' : null, len = 0;
  const add = (...fs) => { for (const f of fs) { out.push(f); const l = f[0] === 'table' ? f[1] + f[3] + f[4] : f[0] === 'kicker' ? f[1] + f[3] : f[0] === 'bumps' ? f[1] * f[2] : f[0] === 'loop' ? 2.6 * f[1] : f[1]; len += l; sinceCool += l; } };
  const gap = () => { const f = round(pick(80, 170)); add(['flat', f]); };
  while (len < 60000) {
    const coolGap = region === 1 ? 2400 : region === 2 ? 2900 : 2700;
    if (sinceCool > coolGap && !(region === 1 && n === 1)) {
      const kind = region === 1 ? 'shade' : region === 2 ? 'pool' : coolNext;
      coolNext = coolNext === 'shade' ? 'pool' : 'shade';
      const l = round(pick(220, 320)); add([kind, l]); sinceCool = 0; gap(); continue;
    }
    sinceKick++;
    const r = rng();
    if (sinceKick >= 5 && r < 0.45) {
      // a big kicker: real hang time, room for a flip, then the climb back up
      const k = region === 1 ? ['kicker', 132, 85, 900, 540] : ['kicker', 155, 100, 1000, 590];
      add(['flat', 300], k, ['flat', 160], ['step', 1500, k[4]]); sinceKick = 0;
    } else if (r < 0.4) {
      const h = Math.round(pick(44, 70 + diff * 9));
      const up = round(h * pick(1.7, 2.3)), top = round(pick(90, 150 + diff * 20)), down = round(h * pick(1.5, 2.1));
      add(['table', up, h, top, down]);
      if (rng() < 0.3 + diff * 0.05) { // a double
        const h2 = Math.round(pick(40, 64 + diff * 8));
        add(['flat', round(pick(60, 120))], ['table', round(h2 * pick(1.7, 2.2)), h2, round(pick(90, 150)), round(h2 * pick(1.5, 2))]);
      }
    } else if (r < 0.58) {
      // a drop, or a short sharp climb
      let h = Math.round(pick(70, 120 + diff * 8)) * (rng() < 0.55 ? -1 : 1);
      if (base + h > 300 || base + h < -260) h = -h;
      base += h; add(['step', round(pick(280, 420)), h]);
    } else if (r < 0.74) {
      add(['hill', round(pick(300, 480)), Math.round(pick(40, 64 + diff * 8)) * (rng() < 0.7 ? 1 : -1)]);
    } else if (r < 0.86 && region > 1) {
      const c = 3 + Math.floor(rng() * (2 + diff / 2)), l = round(pick(70, 96));
      add(['bumps', c, l, Math.round(pick(12, 18 + diff))]);
    } else {
      const h = Math.round(pick(36, 54));
      add(['table', round(h * 2), h, round(pick(60, 110)), round(h * 1.8)]);
    }
    gap();
  }
  return out;
}

// Put the loops in: each one after a short downhill run-up, spread along the track.
function withLoops(feats, count, region) {
  const out = [...feats];
  for (let k = count; k >= 1; k--) {
    let i = Math.round(out.length * (k / (count + 1)) * 0.5); // the loops land in the part of the draft that gets used
    while (i < out.length - 2 && out[i - 1][0] !== 'flat') i++;
    const R = region === 1 ? 105 : 115;
    out.splice(i, 0, ['step', 520, -90], ['flat', 140], ['loop', R], ['flat', 160], ['step', 520, 90]);
  }
  return out;
}

// The first `count` features plus a run-out flat of `tail`.
const cut = (feats, count, tail) => [['flat', 300], ...feats.slice(0, count), ['flat', Math.max(140, round(tail))], ['flat', 900]];

const TRACKS = [];
for (const R of REGIONS) {
  for (let n = 1; n <= 5; n++) {
    const id = `t${R.n}-${n}`, [gold, silver] = TIMES[id], want = gold / 1.03;
    let seed = R.n * 1000 + n * 37, tries = 0, made = null;
    while (!made) {
      if (++tries > 300) throw new Error(`No good draft for ${id}`);
      const rng = mulberry32(seed++);
      const nLoops = loopsFor(R.n, n);
      const all = withLoops(draft(R.n, n, rng), nLoops, R.n);
      const mk = (count, tail) => ({ id, region: R.n, n, name: NAMES[R.n - 1][n - 1], sky: R.sky, feats: cut(all, count, tail) });
      const timeOf = (def) => botRun(buildTrack(def), HABITS.best).time ?? 1e9;
      // the longest whole number of features that still finishes under the wanted time …
      let lo = 1, hi = all.length;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (timeOf(mk(m, 140)) <= want) lo = m; else hi = m - 1; }
      // … then stretch the run-out flat until the best rider's time sits just under it
      let tail = 140, t = timeOf(mk(lo, tail));
      for (let k = 0; k < 6 && want - t > 0.05; k++) { tail += (want - t) * 520; t = timeOf(mk(lo, tail)); }
      const def = mk(lo, tail);
      const T = buildTrack(def);
      if (T.loops.length < nLoops) continue;
      const best = botRun(T, HABITS.best), steady = botRun(T, HABITS.steady);
      const blue = botRun(T, HABITS.blue), red = botRun(T, HABITS.red);
      if (best.time === null || best.crashes || best.overheats || best.time > gold || best.time < want * 0.99) continue;
      if (best.loops !== T.loops.length) continue;
      if (steady.time === null || blue.time === null || red.time === null) continue;
      if (Math.max(...def.feats.filter((f) => f[0] === 'flat').slice(0, -2).map((f) => f[1])) > 620) continue; // no long cruising
      made = { ...def, gold, silver, seed: seed - 1 };
      console.log(`${id} ${def.name.padEnd(15)} len ${String(T.len).padStart(5)}  best ${best.time.toFixed(2)} (want ${want.toFixed(2)})  gold ${gold}  silver ${silver}  loops ${T.loops.length}  steady ${steady.time.toFixed(1)}  tries ${tries}`);
    }
    TRACKS.push(made);
  }
}

const out = `// The 15 fixed tracks. Drafted by tools/make-tracks.mjs; check with tools/check-times.mjs.
// Every player rides exactly these tracks. Gold and silver are target times in seconds.
export const REGIONS = ${JSON.stringify(REGIONS, null, 2)};

export const TRACKS = [
${TRACKS.map((t) => `  { id: '${t.id}', region: ${t.region}, n: ${t.n}, name: ${JSON.stringify(t.name)}, sky: '${t.sky}', gold: ${t.gold}, silver: ${t.silver},\n    feats: ${JSON.stringify(t.feats)} },`).join('\n')}
];
`;
writeFileSync(new URL('../tracks.js', import.meta.url), out);
console.log('Wrote tracks.js');
