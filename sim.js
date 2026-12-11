// Dune Rider: the riding rules. Shared by the game, the track maker and the time checker.
// Everything here is exactly repeatable: a fixed time step and no randomness anywhere,
// so the same button presses always give the same run, and the target times are fair.

export const DT = 1 / 120;          // one physics step (seconds)
export const STEP = 4;              // the ground is sampled every 4 units
const G = 900;                      // gravity in the air (light, so big jumps hang in the air)
const G_SLOPE = 500;                // how much hills speed you up or slow you down on the ground
const V_GAS = 440;                  // top speed on the throttle
const V_TURBO = 600;                // top speed on turbo
const V_POOL = 230;                 // top speed in a flood pool
const BOOST = 70;                   // extra speed for a moment after a perfect landing
const LEAN = 6.2;                   // how fast the bike turns in the air (radians per second): a flip takes about a second
const BRAKE = 950;                  // braking force on the ground
const REVERSE = 140, V_REVERSE = 90; // after stopping, holding brake rolls the bike slowly backward
const FLIP_SLACK = 0.6;             // a flip counts if the bike turned at least a full circle less this much
const HEAT_UP = 34, HEAT_DOWN = 12, HEAT_COOL_ZONE = 70; // engine heat per second
export const OVERHEAT_TIME = 2.2;   // engine stops this long when it overheats
export const CRASH_TIME = 1.6;      // time to hop back on after a bad landing
export const START_X = 60;
export const BIKE = 1.45;           // the bike and rider are drawn this many times their old size (also used for the helmet check)
const HEAD_X = 10 * BIKE, HEAD_UP = 50 * BIKE; // where the helmet sits, measured from the wheels' contact point
const G_LOOP = 360;                 // gravity felt while riding round a loop (gentler, so Go alone gets round)
const LAUNCH = 420;                 // extra push from a standstill: snappy off the line

export const KIND = { sand: 0, rock: 1, pool: 2, shade: 3 };

// ── Building a track from its list of features ──
// Each feature adds to the ground, left to right:
//   ['flat', len]                   level ground
//   ['hill', len, h]                a smooth dune (h may be negative for a dip)
//   ['table', up, h, top, down]     ramp up, flat top, slope down (a tabletop jump)
//   ['step', len, h]                a smooth climb (h > 0) or descent (h < 0)
//   ['bumps', n, len, h]            n rocky whoops
//   ['pool', len]                   a flood pool: slows you, cools the engine
//   ['shade', len]                  palm shade: cools the engine
//   ['kicker', up, h, down, depth]  a big jump: a steep ramp up h, then a long slope down to depth below the start
//   ['loop', R]                     a loop-the-loop of radius R standing on a short flat (2.6 R long); the bike enters at its middle
export function buildTrack(def) {
  const ys = [0], kinds = [KIND.sand], zones = [], loops = [];
  let y = 0;
  const push = (yy, k = KIND.sand) => { ys.push(yy); kinds.push(k); };
  const xNow = () => (ys.length - 1) * STEP;
  for (const f of def.feats) {
    const [type] = f;
    if (type === 'flat' || type === 'shade') {
      const n = Math.round(f[1] / STEP), from = xNow();
      for (let i = 1; i <= n; i++) push(y, type === 'shade' ? KIND.shade : KIND.sand);
      if (type === 'shade') zones.push({ kind: 'shade', from, to: xNow() });
    } else if (type === 'pool') {
      const n = Math.round(f[1] / STEP), from = xNow();
      for (let i = 1; i <= n; i++) { const t = i / n; push(y - 10 * Math.sin(Math.PI * t), KIND.pool); }
      zones.push({ kind: 'pool', from, to: xNow() });
    } else if (type === 'hill') {
      const n = Math.round(f[1] / STEP), h = f[2];
      for (let i = 1; i <= n; i++) push(y + h * (1 - Math.cos(2 * Math.PI * i / n)) / 2);
    } else if (type === 'step') {
      const n = Math.round(f[1] / STEP), h = f[2];
      for (let i = 1; i <= n; i++) push(y + h * (1 - Math.cos(Math.PI * i / n)) / 2);
      y += h;
    } else if (type === 'table') {
      const [, up, h, top, down] = f;
      const nu = Math.round(up / STEP), nt = Math.round(top / STEP), nd = Math.round(down / STEP);
      for (let i = 1; i <= nu; i++) push(y + h * i / nu);
      for (let i = 1; i <= nt; i++) push(y + h);
      for (let i = 1; i <= nd; i++) push(y + h * (1 - i / nd));
    } else if (type === 'kicker') {
      const [, up, h, down, depth] = f;
      const nu = Math.round(up / STEP), nd = Math.round(down / STEP);
      for (let i = 1; i <= nu; i++) push(y + h * Math.pow(i / nu, 1.6)); // curves up: a launch ramp
      // the landing: a short rounded crest, a long straight drop, then a smooth run-out at the bottom
      const slopeShape = (t) => (t < 0.05 ? t / 0.05 : t > 0.7 ? (1 - t) / 0.3 : 1);
      const total = h + depth, area = nd * 0.825;
      let yy = y + h;
      for (let i = 1; i <= nd; i++) { yy -= total * slopeShape((i - 0.5) / nd) / area; push(yy); }
      y -= depth;
    } else if (type === 'loop') {
      const R = f[1], n = Math.round(2.6 * R / STEP), mid = xNow() + Math.round(n / 2) * STEP;
      for (let i = 1; i <= n; i++) push(y);
      loops.push({ x: mid, y, R });
    } else if (type === 'bumps') {
      const [, count, len, h] = f;
      const n = Math.round(len / STEP);
      for (let b = 0; b < count; b++) for (let i = 1; i <= n; i++) push(y + h * (1 - Math.abs(2 * i / n - 1)), KIND.rock);
    }
  }
  const h = Float64Array.from(ys);
  const len = (h.length - 1) * STEP;
  return { ...def, h, kinds: Uint8Array.from(kinds), zones, loops, len, finish: len - 500 };
}

export function groundY(T, x) {
  const i = x / STEP;
  if (i <= 0) return T.h[0];
  if (i >= T.h.length - 1) return T.h[T.h.length - 1];
  const a = Math.floor(i), f = i - a;
  return T.h[a] + (T.h[a + 1] - T.h[a]) * f;
}
export function slopeAt(T, x) {
  return Math.atan2(groundY(T, x + STEP) - groundY(T, x - STEP), 2 * STEP);
}
export function kindAt(T, x) {
  const i = Math.round(x / STEP);
  return T.kinds[Math.max(0, Math.min(T.kinds.length - 1, i))];
}

const wrap = (a) => { a %= 2 * Math.PI; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };

// ── One rider ──
export function newRider(T) {
  const x = START_X;
  return {
    x, y: groundY(T, x), v: 0, vx: 0, vy: 0, ang: slopeAt(T, x), air: false,
    heat: 0, over: 0, crash: 0, boost: 0, tick: 0, finished: null, turbo: false, event: null,
    spin: 0, airT: 0, lastAir: 0, flip: null, wheel: 0, ws: 0, braking: false, loop: null, loops: 0, lean: 0,
  };
}

// Where a bike in the air will touch down, so a rider (or Easy landing) can line up with the ground.
export function predictLanding(T, r) {
  let { x, y, vy } = r; const vx = r.vx, d = 1 / 60;
  for (let i = 0; i < 300; i++) {
    vy -= G * d; x += vx * d; y += vy * d;
    if (y <= groundY(T, x)) return { x, slope: slopeAt(T, x), time: (i + 1) * d };
  }
  return { x, slope: 0, time: 5 };
}

// Advance one step. input: { gas, turbo, brake, lean } with lean = +1 (back, nose up), -1 (forward), 0.
// assist: turn the bike toward the landing slope when there is no lean input (Easy landing).
export function step(T, r, input, assist = false) {
  r.event = null; r.flip = null;
  r.tick++;
  const zoneKind = kindAt(T, r.x);
  if (r.crash > 0) {
    r.crash -= DT;
    if (r.crash <= 0) { r.crash = 0; r.head = false; r.air = false; r.y = groundY(T, r.x); r.v = 0; r.ang = slopeAt(T, r.x); r.event = 'back-on'; }
    coolDown(r, zoneKind, false);
    return r;
  }
  if (r.over > 0) { r.over -= DT; if (r.over <= 0) { r.over = 0; r.event = 'cooled'; } }
  const engine = r.over === 0;
  const gas = engine && (input.gas || input.turbo);
  const turbo = engine && input.turbo && gas;
  const brake = !!input.brake && !gas;
  r.turbo = turbo; r.braking = brake;
  r.lean += ((input.lean || 0) - r.lean) * Math.min(1, 12 * DT); // how far the rider's body leans (drawing only)

  // Engine heat
  if (turbo) r.heat += HEAT_UP * DT; else coolDown(r, zoneKind, true);
  if (turbo && (zoneKind === KIND.shade || zoneKind === KIND.pool)) r.heat -= HEAT_COOL_ZONE * DT;
  if (r.heat >= 100) { r.heat = 100; r.over = OVERHEAT_TIME; r.event = 'overheat'; }
  if (r.heat < 0) r.heat = 0;
  if (r.boost > 0) r.boost -= DT;

  if (r.loop) {
    rideLoop(T, r, gas, turbo);
  } else if (!r.air) {
    const s = slopeAt(T, r.x);
    let target = turbo ? V_TURBO : gas ? V_GAS : 0;
    if (r.boost > 0 && gas) target += BOOST;
    if (zoneKind === KIND.pool) target = Math.min(target, V_POOL);
    const pull = -G_SLOPE * Math.sin(s);
    if (brake) {
      // Brake: slow down hard, then (still holding) roll slowly backward, unless a downhill holds you still.
      if (r.v > 0) { r.v += (-BRAKE + pull) * DT; if (r.v < 0) r.v = 0; }
      else { const nv = r.v + (-REVERSE + pull) * DT; r.v = nv > 0 ? 0 : Math.max(-V_REVERSE, nv); }
    } else if (r.v < 0) {
      // rolling backward after braking: Go drives forward again, otherwise the bike stops
      r.v += (gas ? 900 : 60 - 0.45 * r.v) * DT;
      if (!gas && r.v > 0) r.v = 0;
    } else {
      let acc;
      if (gas && r.v < target) acc = 1.3 * (target - r.v) + 40 + (r.v < 300 ? LAUNCH * (1 - r.v / 300) : 0);
      else if (r.v > target && gas) acc = -2.2 * (r.v - target);
      else acc = -(50 + 0.45 * r.v) - (zoneKind === KIND.pool ? 400 : 0);
      acc += pull;
      r.v = Math.max(0, r.v + acc * DT);
    }
    r.ws = r.v / 9;
    const nx = Math.max(START_X - 50, r.x + r.v * Math.cos(s) * DT);
    const L = r.v > 0 && T.loops.find((l) => r.x < l.x && nx >= l.x);
    if (L) {
      // Into a loop: from here the bike rides round the circle until it comes back to the bottom.
      r.loop = { L, th: 0 }; r.x = L.x; r.y = L.y; r.ang = 0; r.event = 'loop-in';
      r.wheel += r.ws * DT;
      return r;
    }
    const s2 = slopeAt(T, nx);
    const vyNow = r.v * Math.sin(s), vyNext = r.v * Math.sin(s2);
    if ((vyNext - vyNow) / DT < -G && r.v > 60) {
      // The ground falls away faster than gravity can pull the bike down: take off.
      r.air = true; r.vx = r.v * Math.cos(s); r.vy = vyNow;
      r.x = nx; r.y += r.vy * DT; r.ang = s; r.spin = 0; r.airT = 0; r.launchSlope = s;
      r.event = 'takeoff';
    } else {
      r.x = nx; r.y = groundY(T, nx); r.ang = s2;
    }
  } else {
    r.vy -= G * DT; r.vx *= 1 - 0.02 * DT;
    const px = r.x;
    r.x += r.vx * DT; r.y += r.vy * DT;
    // A low hop into a loop's entrance still catches the loop (never sail through it)
    const LA = T.loops.find((l) => px < l.x && r.x >= l.x && r.y - l.y < 40);
    if (LA) {
      r.air = false; r.v = Math.max(0, r.vx); r.spin = 0; r.lastAir = r.airT;
      r.loop = { L: LA, th: 0 }; r.x = LA.x; r.y = LA.y; r.ang = 0; r.event = 'loop-in';
      return r;
    }
    r.airT += DT;
    // the back wheel: brake stops it spinning, the throttle spins it up
    if (input.brake) r.ws *= 1 - 6 * DT; else if (gas) r.ws += (70 - r.ws) * 2 * DT;
    const angBefore = r.ang;
    let lean = input.lean || 0;
    if (!lean && assist) {
      const p = predictLanding(T, r), d = wrap(p.slope - r.ang);
      if (Math.abs(d) > 0.02) r.ang += Math.sign(d) * Math.min(Math.abs(d), LEAN * 0.8 * DT);
    }
    r.ang += lean * LEAN * DT;
    r.spin += r.ang - angBefore;
    const gy = groundY(T, r.x);
    // Helmet first: if the rider's head touches the ground (upside down, or on its back), that's a crash.
    const ca = Math.cos(r.ang), sa = Math.sin(r.ang);
    const hx = r.x + HEAD_X * ca - HEAD_UP * sa, hy = r.y + HEAD_X * sa + HEAD_UP * ca;
    if (r.airT > 0.12 && hy <= groundY(T, hx)) { headCrash(T, r); }
    else if (r.y <= gy) {
      // Just after take-off, still rising over the last bit of the lip: ride over it, don't count a landing.
      if (r.vy > 0 && r.airT < 0.06) r.y = gy;
      else land(T, r, gy);
    }
  }

  r.wheel += r.ws * DT;
  if (r.finished === null && !r.loop && r.x >= T.finish) {
    // the exact moment the front of the bike crossed the line
    const back = (r.x - T.finish) / Math.max(1, r.air ? r.vx : r.v * Math.cos(r.ang));
    r.finished = Math.max(0, r.tick * DT - back);
    r.event = 'finish';
  }
  return r;
}

function headCrash(T, r) {
  r.air = false; r.y = groundY(T, r.x); r.v = 0; r.spin = 0; r.lastAir = r.airT;
  r.crash = CRASH_TIME; r.event = 'crash'; r.crashAng = r.ang; r.head = true;
}

// Riding round a loop. th goes 0 → 2π, starting at the bottom and climbing the far side first.
// The bike keeps going only while it is fast enough to stay pressed against the loop; too slow near
// the top and it falls off: a crash just past the loop, so nobody is ever stuck.
function rideLoop(T, r, gas, turbo) {
  const { L } = r.loop, R = L.R;
  let th = r.loop.th;
  const target = turbo ? V_TURBO : gas ? V_GAS : 0;
  let acc = -G_LOOP * Math.sin(th);
  if (gas && r.v < target) acc += 0.9 * (target - r.v) + 40;
  else if (!gas) acc -= 40;
  r.v += acc * DT;
  const grip = r.v * r.v / R + G_LOOP * Math.cos(th); // >0 while the wheels stay pressed on
  if (r.v <= 20 || (th > Math.PI / 2 && th < 3 * Math.PI / 2 && grip < 0)) {
    r.loop = null; r.x = L.x + 1.4 * R; r.y = groundY(T, r.x); r.v = 0; r.ang = slopeAt(T, r.x);
    r.crash = CRASH_TIME; r.event = 'crash'; r.crashAng = r.ang; r.head = true;
    return;
  }
  th += r.v * DT / R;
  r.ws = r.v / 9;
  if (th >= 2 * Math.PI) {
    r.loop = null; r.x = L.x + 0.5; r.y = groundY(T, r.x); r.ang = slopeAt(T, r.x);
    r.loops++; r.event = 'loop';
    return;
  }
  r.loop.th = th;
  r.x = L.x + R * Math.sin(th); r.y = L.y + R - R * Math.cos(th); r.ang = th;
}

function coolDown(r, zoneKind, engineOn) {
  r.heat -= (r.over > 0 ? 20 : HEAT_DOWN) * DT;
  if (zoneKind === KIND.shade || zoneKind === KIND.pool) r.heat -= HEAT_COOL_ZONE * DT;
  if (!engineOn && r.heat < 0) r.heat = 0;
}

function land(T, r, gy) {
  const s = slopeAt(T, r.x);
  const diff = Math.abs(wrap(r.ang - s));
  const along = Math.max(0, r.vx * Math.cos(s) + r.vy * Math.sin(s));
  // Count flips against the ground, not the sky: from the launch slope round to the landing slope.
  const rel = r.spin - (s - (r.launchSlope ?? s));
  const turns = Math.floor((Math.abs(rel) + FLIP_SLACK) / (2 * Math.PI));
  r.lastAir = r.airT;
  if (turns > 0 && diff < 0.6) r.flip = { n: turns, dir: rel > 0 ? 'back' : 'front' }; // a flip that ends in a crash counts for nothing
  r.air = false; r.y = gy; r.ang = s; r.spin = 0;
  if (diff < 0.12) { r.v = along; r.boost = 0.8; r.event = 'perfect'; }
  else if (diff < 0.32) { r.v = along; r.event = 'clean'; }
  else if (diff < 0.6) { r.v = along * 0.55; r.event = 'rough'; }
  else { r.v = 0; r.crash = CRASH_TIME; r.event = 'crash'; r.crashAng = r.ang; }
}

// ── Computer riders: used for the rival riders and to prove the target times. ──
// A rider is a set of habits: when to use the turbo, how quickly to react in the air,
// and how carefully to line up a landing. The same habits always give the same ride.
export const HABITS = {
  best: { hi: 97, lo: 55, react: 0, aim: 0, shadeTurbo: true, cap: 1e9 },
  blue: { hi: 85, lo: 45, react: 9, aim: 0.06, shadeTurbo: true, cap: 505 },  // rival: a little slower than gold
  red: { hi: 70, lo: 30, react: 16, aim: 0.13, shadeTurbo: false, cap: 425 }, // rival: beatable without the turbo
  steady: { hi: 0, lo: 0, react: 30, aim: 0.2, shadeTurbo: false, cap: 1e9 }, // never uses the turbo
};

export function newBot(habits) { return { habits, latch: false, airTicks: 0 }; }

export function botInput(T, r, bot) {
  const H = bot.habits;
  const k = kindAt(T, r.x);
  const coolAhead = H.shadeTurbo && (k === KIND.shade || k === KIND.pool);
  if (r.heat >= H.hi && !coolAhead) bot.latch = false;
  else if (r.heat <= H.lo) bot.latch = H.hi > 0;
  let lean = 0;
  if (r.air) {
    bot.airTicks++;
    if (bot.airTicks > H.react) {
      const p = predictLanding(T, r);
      const d = wrap(p.slope + H.aim - r.ang);
      if (Math.abs(d) > LEAN * DT) lean = Math.sign(d);
    }
  } else bot.airTicks = 0;
  // A rival keeps to a steady pace: off the throttle while faster than its cruising speed.
  const cruising = !r.air && !r.loop && r.v > H.cap && !loopAhead(T, r);
  return { gas: !cruising, turbo: !cruising && bot.latch && r.over === 0, lean };
}

// A rival doesn't ease off just before a loop: it needs the speed to get round.
function loopAhead(T, r) { return T.loops.some((l) => l.x > r.x && l.x - r.x < 900); }

// Ride a whole track with a computer rider. Returns the finish time and what happened.
export function botRun(T, habits, maxSeconds = 300) {
  const r = newRider(T), b = newBot(habits);
  let crashes = 0, overheats = 0, loops = 0, loopFalls = 0;
  const ticks = Math.round(maxSeconds / DT);
  for (let i = 0; i < ticks && r.finished === null; i++) {
    step(T, r, botInput(T, r, b));
    if (r.event === 'crash') crashes++;
    if (r.event === 'overheat') overheats++;
    if (r.event === 'loop') loops++;
    if (r.event === 'crash' && r.head && r.crash === CRASH_TIME && r.x > 0) loopFalls += T.loops.some((l) => Math.abs(r.x - l.x - 1.4 * l.R) < 1) ? 1 : 0;
  }
  return { time: r.finished, crashes, overheats, loops, loopFalls };
}
