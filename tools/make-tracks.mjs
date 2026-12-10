// Drafts the 15 fixed tracks and writes ../tracks.js.
// It overwrites tracks.js, so only run it to start the tracks again; check with check-times.mjs.
// Each track comes from a fixed seed, so the same tracks are made every time.
// A track is kept only if the best computer rider gets round it without crashing,
// and the never-turbo rider can finish it. Gold and silver times come from those runs.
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

function draft(region, n, rng) {
  const diff = (region - 1) * 2 + (n - 1) * 0.6; // 0 … 6.4
  const target = [0, 11000 + n * 1300, 16000 + n * 1600, 22000 + n * 1900][region];
  const pick = (a, b) => a + (b - a) * rng();
  const feats = [['flat', 320]];
  let len = 320, base = 0, sinceCool = 0, coolNext = region === 3 ? 'shade' : null;
  const add = (f, l) => { feats.push(f); len += l; sinceCool += l; };
  while (len < target - 900) {
    // a cooling zone every so often
    const coolGap = region === 1 ? 2600 : region === 2 ? 3200 : 2900;
    if (sinceCool > coolGap && !(region === 1 && n === 1)) {
      const kind = region === 1 ? 'shade' : region === 2 ? 'pool' : coolNext;
      coolNext = coolNext === 'shade' ? 'pool' : 'shade';
      const l = round(pick(220, 340));
      add([kind, l], l); sinceCool = 0;
      continue;
    }
    const r = rng();
    const easy = region === 1 && n <= 2;
    if (r < 0.28) {
      const l = round(pick(380, 720)), h = Math.round(pick(28, 50 + diff * 10));
      add(['hill', l, h], l);
    } else if (r < 0.58) {
      const h = Math.round(pick(36, 60 + diff * 9));
      const up = round(h * pick(1.8, 2.5)), top = round(pick(100, 170 + diff * 25)), down = round(h * pick(1.6, 2.3));
      add(['table', up, h, top, down], up + top + down);
      if (!easy && rng() < 0.15 + diff * 0.05) { // a double
        const g = round(pick(60, 140)), h2 = Math.round(pick(36, 60 + diff * 8));
        const up2 = round(h2 * pick(1.8, 2.4)), top2 = round(pick(90, 160)), down2 = round(h2 * pick(1.6, 2.2));
        add(['flat', g], g); add(['table', up2, h2, top2, down2], up2 + top2 + down2);
      }
    } else if (r < 0.72) {
      const l = round(pick(500, 820));
      let h = Math.round(pick(40, 70 + diff * 6)) * (rng() < 0.5 ? 1 : -1);
      if (base + h > 260 || base + h < -180) h = -h;
      base += h; add(['step', l, h], l);
    } else if (r < 0.84 && region > 1) {
      const c = 3 + Math.floor(rng() * (2 + diff / 2)), l = round(pick(70, 100));
      add(['bumps', c, l, Math.round(pick(12, 18 + diff))], c * l);
    } else if (r < 0.9) {
      const l = round(pick(420, 620));
      add(['hill', l, -Math.round(pick(26, 50))], l);
    }
    const f = round(pick(80, 300 - diff * 15));
    add(['flat', f], f);
  }
  feats.push(['flat', 900]);
  return feats;
}

// Big jumps: a run-up, a steep kicker onto a long downhill landing, then a climb back up.
// Hit one on the turbo and there is time for a flip. One per track in the first region, two after that.
function withKickers(feats, region) {
  const out = [...feats];
  const spots = region === 1 ? [0.6] : [0.4, 0.75];
  for (const at of [...spots].reverse()) {
    let i = Math.round(out.length * at);
    while (i < out.length - 2 && out[i - 1][0] !== 'flat') i++;
    const k = region === 1 ? ['kicker', 132, 85, 900, 540] : ['kicker', 155, 100, 1000, 590];
    out.splice(i, 0, ['flat', 360], k, ['flat', 220], ['step', 1800, k[4]]);
  }
  return out;
}

const TRACKS = [];
const ceil1 = (v) => Math.ceil(v * 10) / 10;
for (const R of REGIONS) {
  for (let n = 1; n <= 5; n++) {
    let seed = R.n * 1000 + n * 37, tries = 0, made = null;
    while (!made) {
      if (++tries > 400) throw new Error(`No good draft for ${R.n}-${n}`);
      const rng = mulberry32(seed++);
      const def = { id: `t${R.n}-${n}`, region: R.n, n, name: NAMES[R.n - 1][n - 1], sky: R.sky, feats: withKickers(draft(R.n, n, rng), R.n) };
      const T = buildTrack(def);
      const best = botRun(T, HABITS.best), steady = botRun(T, HABITS.steady);
      if (best.time === null || best.crashes > 0 || best.overheats > 0) continue;
      if (steady.time === null) continue;
      const gold = ceil1(best.time * 1.03), silver = ceil1(gold * 1.12);
      made = { ...def, gold, silver, seed: seed - 1 };
      console.log(`${def.id} ${def.name.padEnd(15)} len ${String(T.len).padStart(5)}  best ${best.time.toFixed(2)}  gold ${gold}  silver ${silver}  steady ${steady.time.toFixed(1)}  tries ${tries}`);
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
