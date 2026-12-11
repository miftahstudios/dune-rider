// Dune Rider: everything is drawn here in code. No images, no people's faces or hair:
// the rider always wears a full helmet with a dark visor and a long-sleeved riding suit.
// The look is flat and bright: solid shapes, a bold outline on the track and the bike, no textures.
import { groundY, KIND, STEP, BIKE } from './sim.js';

export const KITS = [
  { name: 'Gold', helmet: '#f5cf3a', suit: '#1f6a4c', bike: '#e8b21f' },
  { name: 'Teal', helmet: '#3fd0bf', suit: '#1f4058', bike: '#1fae9c' },
  { name: 'Coral', helmet: '#ff8f6b', suit: '#43335a', bike: '#f2683f' },
  { name: 'Sky', helmet: '#7fc4ff', suit: '#26437a', bike: '#3f92ea' },
  { name: 'Olive', helmet: '#c9d65a', suit: '#41502a', bike: '#94ab2c' },
  { name: 'Plum', helmet: '#d79bf0', suit: '#43305a', bike: '#a85dcb' },
];
export const RIVAL_KITS = {
  blue: { helmet: '#6ab0ff', suit: '#1b3a66', bike: '#2f7be0' },
  red: { helmet: '#ff6a55', suit: '#5a1f1f', bike: '#e0402e' },
};
const GHOST_KIT = { helmet: '#ffffff', suit: '#eef4f1', bike: '#ffffff' };
const INK = '#2a160a';        // the dark outline on the track and the bike
const GHOST_INK = '#ffffff';

// One bright sky per region, two flat silhouette layers behind the track, and the track itself.
const LOOKS = {
  day: { top: '#3fb3f2', bottom: '#bfe8fb', sun: '#fff6c8', far: '#f6d79a', mid: '#e9b464', sand: '#f6c86a', band: '#de9d40', rock: '#b9a58e', leaf: '#3f9a46', trunk: '#8a5a2c' },
  dusk: { top: '#ff7a55', bottom: '#ffd49a', sun: '#fff0c0', far: '#e58c6e', mid: '#c4644f', sand: '#efab62', band: '#c97a3a', rock: '#9b7f6c', leaf: '#3a7a3a', trunk: '#6e4424' },
  night: { top: '#16244f', bottom: '#3d548f', sun: '#fff8dc', far: '#2c3a6e', mid: '#1c2450', sand: '#d2a46a', band: '#9e7444', rock: '#7c7266', leaf: '#21503a', trunk: '#4a3420' },
};

// A fixed "random-looking" number from a position, so scenery is the same every time.
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function makeView(canvas) {
  return { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 1, base: 1, scale: 1, zoom: 1, camX: 0, camY: 0, ready: false, shake: 0 };
}

export function resizeView(V) {
  const r = V.canvas.getBoundingClientRect();
  V.dpr = Math.min(2, window.devicePixelRatio || 1);
  V.w = Math.max(1, r.width); V.h = Math.max(1, r.height);
  V.canvas.width = Math.round(V.w * V.dpr); V.canvas.height = Math.round(V.h * V.dpr);
  // Show about 800 units across on a wide screen (but at least 330 units of height).
  // On a phone held upright, show about 420 units so the bike is a good size.
  V.base = V.h > V.w ? Math.max(0.3, Math.min(1.6, V.w / 420)) : Math.max(0.3, Math.min(1.6, V.w / 800, V.h / 330));
  V.scale = V.base * V.zoom;
}

// The camera never rotates. It pulls back as the bike goes faster or flies higher, so the next
// obstacle is always in view, and settles back in on slow, technical bits.
export function followCamera(V, T, rider, snap) {
  const speed = rider.loop ? rider.v : rider.air ? Math.hypot(rider.vx, rider.vy) : rider.v;
  const want = 1 - Math.min(V.h > V.w ? 0.15 : 0.25, Math.max(0, speed - 280) / 320 * 0.14 + (rider.air ? Math.min(1, rider.airT) * 0.12 : 0) + (rider.loop ? 0.12 : 0));
  V.zoom = snap || !V.ready ? want : V.zoom + (want - V.zoom) * (want < V.zoom ? 0.05 : 0.02);
  V.scale = V.base * V.zoom;
  const viewW = V.w / V.scale;
  const ax = rider.loop ? rider.loop.L.x : rider.x;
  const tx = ax - viewW * (V.h > V.w ? 0.26 : 0.3);
  // keep the ground ahead in view: look at the ground a little in front, not only at the bike
  const ahead = groundY(T, ax + viewW * 0.25);
  const ry = rider.loop ? rider.loop.L.y + rider.loop.L.R * 0.7 : rider.y;
  const ty = Math.min(ry, (ry + ahead) / 2 + 20);
  if (snap || !V.ready) { V.camX = tx; V.camY = ty; V.ready = true; }
  else { V.camX = tx; V.camY += (ty - V.camY) * 0.08; }
}

export function render(V, T, riders, opts) {
  const { ctx, w, h, scale } = V;
  const L = LOOKS[T.sky] || LOOKS.day;
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  if (V.shake > 0) { // a small shake on a crash only
    const k = V.shake * 7;
    ctx.translate(Math.sin(opts.tick * 1.7) * k, Math.cos(opts.tick * 2.3) * k);
  }
  const baseY = h * (h > w ? 0.62 : 0.68);
  const sx = (x) => (x - V.camX) * scale;
  const sy = (y) => baseY - (y - V.camY) * scale;

  // Sky: one bright colour with a soft blend toward the horizon
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.8);
  g.addColorStop(0, L.top); g.addColorStop(1, L.bottom);
  ctx.fillStyle = g; ctx.fillRect(-20, -20, w + 40, h + 40);
  if (T.sky === 'night') {
    ctx.fillStyle = '#f7f2e8';
    for (let i = 0; i < 60; i++) {
      const px = ((hash(i) * 1.3 * w - V.camX * scale * 0.02) % (w * 1.3) + w * 1.3) % (w * 1.3);
      const py = hash(i + 99) * h * 0.5, r = 0.8 + hash(i + 7) * 1.2;
      ctx.fillRect(px, py, r, r);
    }
    disc(ctx, w * 0.8, h * 0.16, Math.max(14, 24 * V.base), L.sun);
    disc(ctx, w * 0.8 + Math.max(6, 10 * V.base), h * 0.16 - Math.max(3, 5 * V.base), Math.max(12, 20 * V.base), L.top); // a crescent
  } else {
    disc(ctx, w * 0.8, h * (T.sky === 'dusk' ? 0.36 : 0.16), Math.max(16, 30 * V.base), L.sun);
  }

  // Two flat silhouette layers: far and near
  const region = T.region || 1;
  if (region === 2) { mesas(V, 0.12, h * 0.56, L.far); rocks(V, 0.3, h * 0.64, L.mid); }
  else if (region === 3) { dunes(V, 0.12, h * 0.55, 56, 0.0022, L.far); towns(V, 0.3, h * 0.64, L.mid); }
  else { dunes(V, 0.12, h * 0.54, 60, 0.0021, L.far); dunes(V, 0.3, h * 0.64, 46, 0.0042, L.mid); palmsFar(V, 0.3, h * 0.64, L.mid); }

  const x0 = V.camX - 260, x1 = V.camX + w / scale + 260;
  // Palms at shade zones and lanterns on night tracks stand behind the track
  for (const z of T.zones) {
    if (z.to < x0 || z.from > x1 || z.kind !== 'shade') continue;
    for (let x = z.from + 40; x < z.to; x += 90) palm(ctx, sx(x), sy(groundY(T, x)) + 4 * scale, scale * (0.95 + hash(x) * 0.3), L);
  }
  if (T.sky === 'night') for (let x = Math.ceil(x0 / 600) * 600; x < x1; x += 600) lantern(ctx, sx(x), sy(groundY(T, x)), scale);

  // Loops stand behind the riders
  for (const lp of T.loops || []) if (lp.x + lp.R > x0 && lp.x - lp.R < x1) loopRing(ctx, sx(lp.x), sy(lp.y + lp.R), lp.R * scale, scale, L);

  // The track: sand below a darker band, under a bold dark line
  // (the ground carries on flat before the start and after the end)
  const i0 = Math.max(0, Math.floor(x0 / STEP)), i1 = Math.min(T.h.length - 1, Math.ceil(x1 / STEP));
  const surface = (dy) => {
    ctx.moveTo(-20, sy(T.h[i0]) + dy);
    for (let i = i0; i <= i1; i += 2) ctx.lineTo(sx(i * STEP), sy(T.h[i]) + dy);
    ctx.lineTo(w + 20, sy(T.h[i1]) + dy);
  };
  const band = Math.max(6, 16 * scale);
  ctx.fillStyle = L.band; ctx.beginPath(); surface(0); ctx.lineTo(w + 20, h + 40); ctx.lineTo(-20, h + 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = L.sand; ctx.beginPath(); surface(band); ctx.lineTo(w + 20, h + 40); ctx.lineTo(-20, h + 40); ctx.closePath(); ctx.fill();

  // Rocky ground and pools
  ctx.lineWidth = Math.max(1.5, 2.5 * scale); ctx.strokeStyle = INK;
  for (let i = i0 - (i0 % 6); i <= i1; i += 6) {
    if (T.kinds[i] !== KIND.rock) continue;
    const X = sx(i * STEP), Y = sy(T.h[i]), r = (6 + hash(i) * 5) * scale;
    ctx.fillStyle = L.rock; ctx.beginPath(); ctx.arc(X, Y + r * 0.7, r, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3, 7 * scale);
  ctx.beginPath(); surface(0); ctx.stroke();
  for (const z of T.zones) {
    if (z.to < x0 || z.from > x1 || z.kind !== 'pool') continue;
    const top = sy(groundY(T, z.from)) - 8 * scale; // the water stands a little above the ground, so it is easy to see
    ctx.fillStyle = T.sky === 'night' ? '#4d8fd6' : '#55b8f0';
    ctx.beginPath(); ctx.moveTo(sx(z.from), top);
    for (let x = z.from; x <= z.to; x += STEP * 2) ctx.lineTo(sx(x), Math.max(top, sy(groundY(T, x))));
    ctx.lineTo(sx(z.to), top); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.beginPath(); ctx.moveTo(sx(z.from) + 8 * scale, top + 2 * scale); ctx.lineTo(sx(z.to) - 8 * scale, top + 2 * scale); ctx.stroke();
    ctx.fillStyle = L.leaf; // reeds at each end
    for (const rx of [z.from - 12, z.from + 4, z.to - 4, z.to + 14]) { const X = sx(rx), Y = sy(groundY(T, rx)); ctx.fillRect(X - 2 * scale, Y - 30 * scale, 4 * scale, 30 * scale); }
  }

  // Start and finish
  gate(ctx, sx(T.finish), sy(groundY(T, T.finish)), scale, true);
  if (V.camX < 400) gate(ctx, sx(60), sy(groundY(T, 60)), scale, false);
  camp(ctx, T, sx, sy, scale);

  // Riders: the ghost first (faint), then the rivals, then the player on top
  for (const R of riders) {
    ctx.globalAlpha = R.ghost ? 0.4 : 1;
    rider(ctx, sx(R.x), sy(R.y), R.ang, scale * BIKE, R.ghost ? GHOST_KIT : R.kit, R, opts.tick);
  }
  ctx.globalAlpha = 1;
}

const disc = (ctx, x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };

function dunes(V, par, yBase, amp, freq, color) {
  const { ctx, w, h } = V, off = V.camX * V.scale * par;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-20, h + 40);
  for (let x = -20; x <= w + 28; x += 8) {
    const u = (x + off) * freq;
    ctx.lineTo(x, yBase - amp * (0.6 * Math.sin(u) + 0.3 * Math.sin(u * 2.1 + 1)) * Math.min(1.4, V.base + 0.4));
  }
  ctx.lineTo(w + 20, h + 40); ctx.closePath(); ctx.fill();
}

// Flat-topped mesas, far away in the wadi
function mesas(V, par, yBase, color) {
  const { ctx, w, h } = V, s = Math.max(0.6, V.base), off = V.camX * V.scale * par, gap = 520 * s;
  ctx.fillStyle = color; ctx.fillRect(-20, yBase, w + 40, h);
  const first = Math.floor(off / gap) - 1;
  for (let k = first; k < first + w / gap + 3; k++) {
    const cx = k * gap - off + hash(k) * 140 * s, top = (70 + hash(k + 3) * 70) * s, half = (110 + hash(k + 9) * 90) * s;
    ctx.beginPath(); ctx.moveTo(cx - half, yBase + 2); ctx.lineTo(cx - half * 0.7, yBase - top); ctx.lineTo(cx + half * 0.7, yBase - top); ctx.lineTo(cx + half, yBase + 2); ctx.closePath(); ctx.fill();
  }
}

// Nearer rock spires and boulders
function rocks(V, par, yBase, color) {
  const { ctx, w, h } = V, s = Math.max(0.6, V.base), off = V.camX * V.scale * par, gap = 260 * s;
  ctx.fillStyle = color; ctx.fillRect(-20, yBase, w + 40, h);
  const first = Math.floor(off / gap) - 1;
  for (let k = first; k < first + w / gap + 3; k++) {
    const cx = k * gap - off + hash(k + 1) * 100 * s, ht = (30 + hash(k + 4) * 60) * s, wd = (40 + hash(k + 6) * 50) * s;
    ctx.beginPath(); ctx.moveTo(cx - wd, yBase + 2); ctx.lineTo(cx - wd * 0.4, yBase - ht); ctx.lineTo(cx + wd * 0.2, yBase - ht * 1.1); ctx.lineTo(cx + wd, yBase + 2); ctx.closePath(); ctx.fill();
  }
}

// Distant palm silhouettes on the near dune layer (day region)
function palmsFar(V, par, yBase, color) {
  const { ctx, w } = V, s = Math.max(0.5, V.base) * 0.7, off = V.camX * V.scale * par, gap = 700 * s;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  const first = Math.floor(off / gap) - 1;
  for (let k = first; k < first + w / gap + 3; k++) {
    if (hash(k + 11) < 0.4) continue;
    const x = k * gap - off + hash(k) * 200 * s, y = yBase + 10;
    ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6 * s, y - 80 * s); ctx.stroke();
    for (const a of [-2.6, -2.1, -1.5, -1.0, -0.5]) { ctx.beginPath(); ctx.ellipse(x + 6 * s + Math.cos(a) * 22 * s, y - 80 * s + Math.sin(a) * 10 * s, 24 * s, 6 * s, a + Math.PI / 2 + 1.4, 0, 7); ctx.fill(); }
  }
  ctx.lineCap = 'butt';
}

// Domes and towers as plain shapes (night region)
function towns(V, par, yBase, color) {
  const { ctx, w, h } = V, s = Math.max(0.6, V.base), off = V.camX * V.scale * par, gap = 900 * s;
  ctx.fillStyle = color; ctx.fillRect(-20, yBase, w + 40, h);
  const first = Math.floor(off / gap) - 1;
  for (let k = first; k < first + w / gap + 3; k++) {
    if (hash(k) < 0.25) continue;
    const cx = k * gap - off + hash(k + 5) * 300 * s;
    for (let b = 0; b < 5; b++) {
      const bx = cx + b * 38 * s, bw = (26 + hash(k * 7 + b) * 16) * s, bh = (20 + hash(k * 3 + b) * 26) * s;
      ctx.fillRect(bx, yBase - bh, bw, bh + 4);
      if (b === 2) { ctx.beginPath(); ctx.arc(bx + bw / 2, yBase - bh, bw * 0.55, Math.PI, 0); ctx.fill(); }
      if (b === 4 && hash(k + 2) > 0.4) { ctx.fillRect(bx + bw * 0.3, yBase - bh - 40 * s, 8 * s, 40 * s); ctx.beginPath(); ctx.arc(bx + bw * 0.3 + 4 * s, yBase - bh - 40 * s, 6 * s, Math.PI, 0); ctx.fill(); }
      if (hash(k * 5 + b) > 0.55) { ctx.fillStyle = '#ffd27a'; ctx.fillRect(bx + bw * 0.4, yBase - bh * 0.6, 5 * s, 7 * s); ctx.fillStyle = color; } // a lit window
    }
  }
}

function palm(ctx, x, y, s, L) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // trunk: outline, then colour
  for (const [c, wd] of [[INK, 11], [L.trunk, 7]]) {
    ctx.strokeStyle = c; ctx.lineWidth = wd * s;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10 * s, y - 55 * s, x + 4 * s, y - 100 * s); ctx.stroke();
  }
  ctx.fillStyle = L.leaf; ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * s;
  for (const a of [-2.9, -2.3, -1.6, -0.9, -0.25]) {
    ctx.beginPath(); ctx.ellipse(x + 4 * s + Math.cos(a) * 26 * s, y - 100 * s + Math.sin(a) * 12 * s + 6 * s, 30 * s, 8 * s, a + Math.PI / 2 + 1.5, 0, 7); ctx.fill(); ctx.stroke();
  }
}

function lantern(ctx, x, y, s) {
  ctx.strokeStyle = INK; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 74 * s); ctx.lineTo(x + 16 * s, y - 74 * s); ctx.stroke();
  ctx.globalAlpha = 0.25; disc(ctx, x + 16 * s, y - 60 * s, 30 * s, '#ffd27a'); ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffcf5a'; ctx.fillRect(x + 10 * s, y - 68 * s, 12 * s, 16 * s);
  ctx.lineWidth = 2.5 * s; ctx.strokeRect(x + 10 * s, y - 68 * s, 12 * s, 16 * s);
}

// A loop-the-loop: the riding surface is the inside of the ring
function loopRing(ctx, X, Y, r, s, L) {
  const t = Math.max(8, 18 * s);
  ctx.lineWidth = t; ctx.strokeStyle = L.band;
  ctx.beginPath(); ctx.arc(X, Y, r + t / 2, 0, 7); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3, 7 * s);
  ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.stroke();
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.beginPath(); ctx.arc(X, Y, r + t, 0, 7); ctx.stroke();
  // two legs holding it up
  ctx.lineWidth = Math.max(3, 6 * s);
  ctx.beginPath(); ctx.moveTo(X - r * 0.7, Y + r * 0.72); ctx.lineTo(X - r * 0.9, Y + r + 2); ctx.moveTo(X + r * 0.7, Y + r * 0.72); ctx.lineTo(X + r * 0.9, Y + r + 2); ctx.stroke();
}

function gate(ctx, x, y, s, finish) {
  const H = 130 * s, W = 90 * s;
  ctx.fillStyle = '#6a4420'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 3 * s);
  for (const px of [x - 4 * s, x + W - 4 * s]) { ctx.fillRect(px, y - H, 8 * s, H); ctx.strokeRect(px, y - H, 8 * s, H); }
  const cols = finish ? ['#ffffff', '#1f1f1f'] : ['#f6f0e0', '#e8b21f'];
  const n = 8;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = cols[(i + j) % 2]; ctx.fillRect(x + (W / n) * i, y - H + j * 11 * s, W / n + 0.5, 11 * s); }
  ctx.strokeRect(x, y - H, W, 22 * s);
}

function camp(ctx, T, sx, sy, s) {
  const x0 = T.finish + 180;
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 3 * s); ctx.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const x = x0 + k * 120, X = sx(x), Y = sy(groundY(T, x));
    ctx.fillStyle = k % 2 ? '#f3e6c8' : '#e8b21f';
    ctx.beginPath(); ctx.moveTo(X - 44 * s, Y); ctx.lineTo(X, Y - 56 * s); ctx.lineTo(X + 44 * s, Y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(X - 9 * s, Y); ctx.lineTo(X, Y - 24 * s); ctx.lineTo(X + 9 * s, Y); ctx.fill();
  }
}

// The bike and rider. (x, y) is where the bike meets the ground; ang is the bike's tilt.
// The rider's body leans with the lean buttons (R.lean: +1 back, -1 forward), so anyone watching sees it.
function rider(ctx, x, y, ang, s, kit, R, tick) {
  const ink = R.ghost ? GHOST_INK : INK;
  ctx.save(); ctx.translate(x, y);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (R.crash > 0) {
    // A gentle tumble: the bike lies on its side and the rider sits up beside it.
    ctx.save(); ctx.rotate(-ang + 0.25); ctx.scale(s, s);
    bike(ctx, kit, 0, ink); ctx.restore();
    ctx.save(); ctx.rotate(-ang); ctx.scale(s, s); ctx.translate(-38, 0);
    limb(ctx, [[-16, -4], [0, -6], [4, -24]], 8, kit.suit, ink);
    helmet(ctx, kit, 6, -32, 0.2, ink); ctx.restore();
    ctx.restore(); return;
  }
  ctx.rotate(-ang); ctx.scale(s, s);
  // dust from the back wheel when riding on the ground
  if (!R.air && !R.loop && R.v > 120 && !R.ghost) {
    ctx.fillStyle = '#f3dfb4';
    for (let i = 0; i < 3; i++) { const d = ((tick + i * 9) % 27) / 27; ctx.globalAlpha = (1 - d) * 0.8; disc(ctx, -24 - d * 36, -4 - d * 12 - i * 2, 3 + d * 7, '#f3dfb4'); }
    ctx.globalAlpha = 1;
  }
  if (R.turbo && !R.ghost) { // a puff from the exhaust
    const f = (tick % 6) / 6;
    disc(ctx, -28 - f * 12, -20, 5 + f * 3, '#ffb347'); disc(ctx, -28 - f * 12, -20, 2.5 + f * 1.5, '#fff1b0');
  }
  bike(ctx, kit, R.wheel ?? tick * 0.4, ink);
  if (R.braking && !R.ghost) { disc(ctx, -27, -20, 3, '#ff3a2a'); }
  // rider: lean moves the hips and shoulders back or forward over the bike
  const ln = Math.max(-1, Math.min(1, R.lean || 0));
  const hip = [-3 - 5 * ln, -30 + Math.abs(ln) * 2];
  const sh = [7 - 13 * ln, -46 + Math.abs(ln) * 6];
  limb(ctx, [hip, [6, -21], [1, -13]], 8, kit.suit, ink);           // leg to the foot peg
  limb(ctx, [hip, sh], 11, kit.suit, ink);                           // body
  limb(ctx, [sh, [sh[0] + (19 - sh[0]) * 0.55, -36 - ln * 2], [19, -35]], 6.5, kit.suit, ink); // arm to the handlebar
  disc(ctx, 19, -35, 3.4, '#262626');                                // glove
  ctx.fillStyle = '#262626'; ctx.fillRect(-2, -16, 8, 5);            // boot
  helmet(ctx, kit, sh[0] + 3, sh[1] - 9, -ln * 0.25, ink);
  ctx.restore();
}

// A thick limb with an outline: the outline is drawn first, a little wider
function limb(ctx, pts, wd, color, ink) {
  for (const [c, lw] of [[ink, wd + 3.5], [color, wd]]) {
    ctx.strokeStyle = c; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
}

function helmet(ctx, kit, x, y, tilt, ink) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.fillStyle = kit.helmet; ctx.strokeStyle = ink; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b1f24'; ctx.beginPath(); ctx.ellipse(4.5, 0.8, 4.8, 4, 0, 0, 7); ctx.fill(); // dark visor
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(5.6, -0.8, 1.8, 1.1, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function bike(ctx, kit, spin, ink) {
  // canvas y points down; the bike is drawn above y = 0
  const wheel = (cx) => {
    disc(ctx, cx, -9, 10.5, ink);
    disc(ctx, cx, -9, 8, '#2b2b2b');
    disc(ctx, cx, -9, 3.8, '#c9c9c9');
    ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(spin) * 7, -9 + Math.sin(spin) * 7); ctx.lineTo(cx - Math.cos(spin) * 7, -9 - Math.sin(spin) * 7); ctx.stroke();
  };
  wheel(-16); wheel(18);
  limb(ctx, [[-16, -9], [-4, -20], [10, -20], [18, -9]], 3, '#4a4a4a', ink); // frame
  limb(ctx, [[10, -20], [18, -35]], 3, '#4a4a4a', ink);                       // forks to handlebar
  ctx.fillStyle = kit.bike; ctx.strokeStyle = ink; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-13, -24); ctx.lineTo(9, -27); ctx.lineTo(15, -22); ctx.lineTo(-6, -18); ctx.closePath(); ctx.fill(); ctx.stroke(); // tank and seat
  ctx.beginPath(); ctx.moveTo(11, -14); ctx.lineTo(26, -19); ctx.lineTo(24, -12); ctx.closePath(); ctx.fill(); ctx.stroke();               // front guard
  ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-28, -21); ctx.lineTo(-25, -16); ctx.closePath(); ctx.fill(); ctx.stroke();            // back guard
  ctx.fillStyle = '#262626'; ctx.fillRect(-12, -27, 12, 3);                                                                                // seat
}

// A small picture of the bike for the home screen's colour choice
export function kitIcon(kit) {
  const c = document.createElement('canvas'); c.width = 120; c.height = 90;
  const ctx = c.getContext('2d'); ctx.translate(60, 80); ctx.scale(1.25, 1.25);
  rider(ctx, 0, 0, 0, 1, kit, { crash: 0, air: true, v: 0, ghost: false, lean: 0 }, 0);
  return c.toDataURL();
}
