// Dune Rider: everything is drawn here in code. No images, no people's faces or hair:
// the rider always wears a full helmet with a dark visor and a long-sleeved riding suit.
import { groundY, KIND, STEP } from './sim.js';

export const KITS = [
  { name: 'Gold', helmet: '#e8c84a', suit: '#1f5a43', bike: '#c9a227' },
  { name: 'Teal', helmet: '#3fb6a8', suit: '#20384a', bike: '#2a8f84' },
  { name: 'Coral', helmet: '#ef8a6a', suit: '#3b2f4a', bike: '#d96a4a' },
  { name: 'Sky', helmet: '#7fb8ec', suit: '#2b3f66', bike: '#4f8fd0' },
  { name: 'Olive', helmet: '#b9c46a', suit: '#3e4a2a', bike: '#8a9a3a' },
  { name: 'Plum', helmet: '#c58ad6', suit: '#3a2a4a', bike: '#9a5cb0' },
];
export const RIVAL_KITS = {
  blue: { helmet: '#5aa0f0', suit: '#1b3a66', bike: '#3a78c8' },
  red: { helmet: '#e0604f', suit: '#5a1f1f', bike: '#c4473a' },
};
const GHOST_KIT = { helmet: '#ffffff', suit: '#dfe9e4', bike: '#ffffff' };

const SKIES = {
  day: { top: '#5fb2e0', bottom: '#f7e2b0', far: '#e9c98f', mid: '#ddb36f', ground: '#e8c27c', edge: '#b98c4a', deep: '#cf9f5e', town: '#d7b98a' },
  dusk: { top: '#c85e4a', bottom: '#f6c27a', far: '#d58f62', mid: '#b97350', ground: '#c98f5a', edge: '#7e5232', deep: '#a8704a', town: '#a86a4e' },
  night: { top: '#06111f', bottom: '#1d3552', far: '#1c2c40', mid: '#273a4f', ground: '#5a4c3e', edge: '#2e261e', deep: '#463a2f', town: '#14202f' },
};

// A fixed "random-looking" number from a position, so scenery is the same every time.
const hash = (n) => { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function makeView(canvas) {
  return { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 1, scale: 1, camX: 0, camY: 0, ready: false };
}

export function resizeView(V) {
  const r = V.canvas.getBoundingClientRect();
  V.dpr = Math.min(2, window.devicePixelRatio || 1);
  V.w = Math.max(1, r.width); V.h = Math.max(1, r.height);
  V.canvas.width = Math.round(V.w * V.dpr); V.canvas.height = Math.round(V.h * V.dpr);
  // Show about 820 units across on a wide screen (but at least 340 units of height).
  // On a phone held upright, show about 560 units so the bike is a good size.
  V.scale = V.h > V.w ? Math.max(0.3, Math.min(1.5, V.w / 560)) : Math.max(0.3, Math.min(1.5, V.w / 820, V.h / 340));
}

export function followCamera(V, T, rider, snap) {
  const viewW = V.w / V.scale;
  const tx = rider.x - viewW * (V.h > V.w ? 0.24 : 0.3);
  // keep the ground ahead in view: look at the ground a little in front, not only at the bike
  const ahead = groundY(T, rider.x + viewW * 0.25);
  const ty = Math.min(rider.y, (rider.y + ahead) / 2 + 20);
  if (snap || !V.ready) { V.camX = tx; V.camY = ty; V.ready = true; }
  else { V.camX = tx; V.camY += (ty - V.camY) * 0.08; }
}

export function render(V, T, riders, opts) {
  const { ctx, w, h, scale } = V;
  const S = SKIES[T.sky] || SKIES.day;
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  const baseY = h * (h > w ? 0.6 : 0.66);
  const sx = (x) => (x - V.camX) * scale;
  const sy = (y) => baseY - (y - V.camY) * scale;

  // Sky
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, S.top); g.addColorStop(1, S.bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (T.sky === 'night') {
    ctx.fillStyle = '#f7f2e8';
    for (let i = 0; i < 70; i++) {
      const px = ((hash(i) * 1.3 * w - V.camX * scale * 0.02) % (w * 1.3) + w * 1.3) % (w * 1.3);
      const py = hash(i + 99) * h * 0.55, r = 0.6 + hash(i + 7) * 1.1;
      ctx.globalAlpha = 0.5 + hash(i + 3) * 0.5; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fbf3d0'; ctx.beginPath(); ctx.arc(w * 0.8, h * 0.17, Math.max(12, 22 * scale), 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = T.sky === 'dusk' ? 'rgba(255,230,170,0.85)' : 'rgba(255,250,225,0.9)';
    ctx.beginPath(); ctx.arc(w * 0.78, h * (T.sky === 'dusk' ? 0.42 : 0.16), Math.max(14, 28 * scale), 0, 7); ctx.fill();
  }

  // Far dunes, distant towns (domes and towers as plain shapes), nearer dunes
  layer(V, 0.15, h * 0.55, 60, 0.0021, S.far);
  towns(V, 0.25, h * 0.6, S.town);
  layer(V, 0.45, h * 0.66, 50, 0.004, S.mid);

  // Palms behind the track at shade zones; lanterns on night tracks
  const x0 = V.camX - 200, x1 = V.camX + w / scale + 200;
  for (const z of T.zones) {
    if (z.to < x0 || z.from > x1) continue;
    if (z.kind === 'shade') for (let x = z.from + 40; x < z.to; x += 90) palm(ctx, sx(x), sy(groundY(T, x)) - 2, scale * (0.9 + hash(x) * 0.3), T.sky);
  }
  if (T.sky === 'night') {
    for (let x = Math.ceil(x0 / 600) * 600; x < x1; x += 600) lantern(ctx, sx(x), sy(groundY(T, x)), scale);
  }

  // Ground
  // (the ground carries on flat before the start and after the end)
  const i0 = Math.max(0, Math.floor(x0 / STEP)), i1 = Math.min(T.h.length - 1, Math.ceil(x1 / STEP));
  ctx.beginPath(); ctx.moveTo(-10, h + 10); ctx.lineTo(-10, sy(T.h[i0]));
  for (let i = i0; i <= i1; i += 2) ctx.lineTo(sx(i * STEP), sy(T.h[i]));
  ctx.lineTo(w + 10, sy(T.h[i1])); ctx.lineTo(w + 10, h + 10); ctx.closePath();
  const gg = ctx.createLinearGradient(0, baseY - 40 * scale, 0, h);
  gg.addColorStop(0, S.ground); gg.addColorStop(1, S.deep);
  ctx.fillStyle = gg; ctx.fill();
  ctx.lineWidth = Math.max(2, 4 * scale); ctx.strokeStyle = S.edge; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-10, sy(T.h[i0]));
  for (let i = i0; i <= i1; i += 2) ctx.lineTo(sx(i * STEP), sy(T.h[i]));
  ctx.lineTo(w + 10, sy(T.h[i1]));
  ctx.stroke();

  // Rocky ground and pools
  for (let i = i0; i <= i1; i += 6) {
    if (T.kinds[i] === KIND.rock) {
      const X = sx(i * STEP), Y = sy(T.h[i]), r = (5 + hash(i) * 5) * scale;
      ctx.fillStyle = T.sky === 'night' ? '#6b625a' : '#9a8b7a';
      ctx.beginPath(); ctx.ellipse(X, Y + r * 0.6, r * 1.3, r, 0, 0, 7); ctx.fill();
    }
  }
  for (const z of T.zones) {
    if (z.to < x0 || z.from > x1) continue;
    if (z.kind === 'pool') {
      const top = sy(groundY(T, z.from)) - 7 * scale; // the water stands a little above the ground, so it is easy to see
      ctx.fillStyle = T.sky === 'night' ? 'rgba(70,130,190,0.75)' : 'rgba(80,160,220,0.8)';
      ctx.beginPath(); ctx.moveTo(sx(z.from), top);
      for (let x = z.from; x <= z.to; x += STEP * 2) ctx.lineTo(sx(x), Math.max(top, sy(groundY(T, x))));
      ctx.lineTo(sx(z.to), top); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.beginPath(); ctx.moveTo(sx(z.from) + 6, top + 1); ctx.lineTo(sx(z.to) - 6, top + 1); ctx.stroke();
      ctx.fillStyle = T.sky === 'night' ? '#2f4a2f' : '#4f8a3f'; // a few reeds at each end
      for (const rx of [z.from - 10, z.from + 4, z.to - 4, z.to + 12]) { const X = sx(rx), Y = sy(groundY(T, rx)); ctx.fillRect(X - 1.5 * scale, Y - 26 * scale, 3 * scale, 26 * scale); }
    } else if (z.kind === 'shade') {
      ctx.fillStyle = 'rgba(30,40,20,0.18)';
      ctx.beginPath(); ctx.moveTo(sx(z.from), sy(groundY(T, z.from)));
      for (let x = z.from; x <= z.to; x += STEP * 2) ctx.lineTo(sx(x), sy(groundY(T, x)));
      for (let x = z.to; x >= z.from; x -= STEP * 2) ctx.lineTo(sx(x), sy(groundY(T, x)) + 14 * scale);
      ctx.closePath(); ctx.fill();
    }
  }

  // Start and finish
  gate(ctx, sx(T.finish), sy(groundY(T, T.finish)), scale, true);
  if (V.camX < 300) gate(ctx, sx(60), sy(groundY(T, 60)), scale, false);
  camp(ctx, T, sx, sy, scale);

  // Riders: the ghost first (faint), then the rivals, then the player on top
  for (const R of riders) {
    ctx.globalAlpha = R.ghost ? 0.35 : 1;
    rider(ctx, sx(R.x), sy(R.y), R.ang, scale, R.ghost ? GHOST_KIT : R.kit, R, opts.tick);
  }
  ctx.globalAlpha = 1;
}

function layer(V, par, yBase, amp, freq, color) {
  const { ctx, w, h } = V, off = V.camX * V.scale * par;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) {
    const u = (x + off) * freq;
    ctx.lineTo(x, yBase - amp * (0.55 * Math.sin(u) + 0.3 * Math.sin(u * 2.3 + 1) + 0.15 * Math.sin(u * 5.1 + 2)) * Math.min(1.4, V.scale + 0.4));
  }
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
}

function towns(V, par, yBase, color) {
  const { ctx, w } = V, s = Math.max(0.5, V.scale), off = V.camX * V.scale * par, gap = 1700;
  ctx.fillStyle = color;
  const first = Math.floor(off / gap) - 1;
  for (let k = first; k < first + w / gap + 3; k++) {
    if (hash(k) < 0.35) continue;
    const cx = k * gap - off + hash(k + 5) * 400;
    for (let b = 0; b < 5; b++) {
      const bx = cx + b * 34 * s, bw = (22 + hash(k * 7 + b) * 16) * s, bh = (16 + hash(k * 3 + b) * 22) * s;
      ctx.fillRect(bx, yBase - bh, bw, bh + 40);
      if (b === 2) { ctx.beginPath(); ctx.arc(bx + bw / 2, yBase - bh, bw * 0.55, Math.PI, 0); ctx.fill(); }
      if (b === 4 && hash(k + 2) > 0.4) { ctx.fillRect(bx + bw * 0.3, yBase - bh - 34 * s, 7 * s, 34 * s); ctx.beginPath(); ctx.arc(bx + bw * 0.3 + 3.5 * s, yBase - bh - 34 * s, 5 * s, Math.PI, 0); ctx.fill(); }
    }
  }
}

function palm(ctx, x, y, s, sky) {
  const trunk = sky === 'night' ? '#3a2e22' : '#7a5a34', leaf = sky === 'night' ? '#1f3a2a' : '#3f7a3a';
  ctx.strokeStyle = trunk; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10 * s, y - 50 * s, x + 4 * s, y - 95 * s); ctx.stroke();
  ctx.strokeStyle = leaf; ctx.lineWidth = 7 * s;
  for (const [dx, dy] of [[-40, 10], [40, 12], [-30, -14], [32, -12], [0, -24]]) {
    ctx.beginPath(); ctx.moveTo(x + 4 * s, y - 95 * s); ctx.quadraticCurveTo(x + (4 + dx * 0.5) * s, y - (105 + dy * 0.2) * s, x + (4 + dx) * s, y - (95 - dy) * s); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function lantern(ctx, x, y, s) {
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 70 * s); ctx.lineTo(x + 14 * s, y - 70 * s); ctx.stroke();
  const glow = ctx.createRadialGradient(x + 14 * s, y - 58 * s, 1, x + 14 * s, y - 58 * s, 40 * s);
  glow.addColorStop(0, 'rgba(255,210,120,0.55)'); glow.addColorStop(1, 'rgba(255,210,120,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + 14 * s, y - 58 * s, 40 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffcf70'; ctx.fillRect(x + 9 * s, y - 66 * s, 10 * s, 14 * s);
  ctx.fillStyle = '#8a5a1a'; ctx.fillRect(x + 8 * s, y - 68 * s, 12 * s, 3 * s);
}

function gate(ctx, x, y, s, finish) {
  const H = 110 * s, W = 70 * s;
  ctx.fillStyle = '#5a3d1e';
  ctx.fillRect(x - 3 * s, y - H, 6 * s, H); ctx.fillRect(x + W - 3 * s, y - H + 4 * s, 6 * s, H);
  const cols = finish ? ['#e8c84a', '#1f5a43'] : ['#f7f2e8', '#c9a227'];
  const n = 6;
  for (let i = 0; i < n; i++) { ctx.fillStyle = cols[i % 2]; ctx.fillRect(x + (W / n) * i, y - H, W / n + 0.5, 18 * s); }
}

function camp(ctx, T, sx, sy, s) {
  const x0 = T.finish + 160;
  for (let k = 0; k < 3; k++) {
    const x = x0 + k * 110, X = sx(x), Y = sy(groundY(T, x));
    ctx.fillStyle = k % 2 ? '#e9dcc0' : '#c9a227';
    ctx.beginPath(); ctx.moveTo(X - 40 * s, Y); ctx.lineTo(X, Y - 50 * s); ctx.lineTo(X + 40 * s, Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(X - 8 * s, Y); ctx.lineTo(X, Y - 22 * s); ctx.lineTo(X + 8 * s, Y); ctx.fill();
  }
}

// The bike and rider. (x, y) is where the bike meets the ground; ang is the bike's tilt.
function rider(ctx, x, y, ang, s, kit, R, tick) {
  ctx.save(); ctx.translate(x, y);
  if (R.crash > 0) {
    // A gentle tumble: the bike lies on its side and the rider sits up beside it.
    ctx.save(); ctx.rotate(-ang + 0.25); ctx.scale(s, s);
    bike(ctx, kit, 0, true); ctx.restore();
    ctx.save(); ctx.rotate(-ang); ctx.scale(s, s);
    ctx.translate(-34, 0);
    ctx.strokeStyle = kit.suit; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(0, -6); ctx.lineTo(4, -22); ctx.stroke();
    helmet(ctx, kit, 6, 30, 0.2); ctx.restore();
    ctx.restore(); return;
  }
  ctx.rotate(-ang); ctx.scale(s, s);
  // dust from the back wheel when riding on the ground
  if (!R.air && R.v > 120 && !R.ghost) {
    ctx.fillStyle = 'rgba(230,200,150,0.5)';
    for (let i = 0; i < 4; i++) { const d = ((tick + i * 7) % 28) / 28; ctx.globalAlpha = (1 - d) * 0.5; ctx.beginPath(); ctx.arc(-22 - d * 40, -4 - d * 14 - i * 2, 3 + d * 8, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  if (R.turbo && !R.ghost) { // a puff from the exhaust
    ctx.fillStyle = 'rgba(255,190,90,0.8)'; const f = (tick % 6) / 6;
    ctx.beginPath(); ctx.arc(-26 - f * 10, -20, 4 + f * 3, 0, 7); ctx.fill();
  }
  bike(ctx, kit, R.wheel ?? tick * 0.4, false);
  if (R.braking && !R.ghost) { ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(-26, -19, 2.6, 0, 7); ctx.fill(); } // brake light
  // rider: legs, body, arms, helmet. Long sleeves, gloves, boots.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = kit.suit; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-2, -30); ctx.lineTo(6, -22); ctx.lineTo(0, -15); ctx.stroke();   // leg
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-2, -30); ctx.lineTo(6, -44); ctx.stroke();                     // body
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(6, -42); ctx.lineTo(14, -36); ctx.lineTo(19, -34); ctx.stroke();   // arm
  ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(19, -34, 3, 0, 7); ctx.fill();          // glove
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(-3, -17, 7, 5);                                     // boot
  helmet(ctx, kit, 9, 52, 0);
  ctx.restore();
}

function helmet(ctx, kit, x, y, tilt) {
  ctx.save(); ctx.translate(x, -y); ctx.rotate(tilt);
  ctx.fillStyle = kit.helmet; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#1b1f24'; ctx.beginPath(); ctx.ellipse(4, 0.5, 4.2, 3.6, 0, 0, 7); ctx.fill(); // dark visor
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(5, -1, 1.6, 1, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function bike(ctx, kit, spin, lying) {
  // canvas y points down; the bike is drawn above y = 0
  const wheel = (cx) => {
    ctx.fillStyle = '#1e1e1e'; ctx.beginPath(); ctx.arc(cx, -9, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#8c8c8c'; ctx.beginPath(); ctx.arc(cx, -9, 3.5, 0, 7); ctx.fill();
    if (!lying) { ctx.strokeStyle = '#555'; ctx.lineWidth = 1.2; const a = spin; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 8, -9 + Math.sin(a) * 8); ctx.lineTo(cx - Math.cos(a) * 8, -9 - Math.sin(a) * 8); ctx.stroke(); }
  };
  wheel(-16); wheel(17);
  ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, -9); ctx.lineTo(-4, -20); ctx.lineTo(10, -20); ctx.lineTo(17, -9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, -20); ctx.lineTo(17, -33); ctx.stroke();                     // forks to handlebar
  ctx.fillStyle = kit.bike;
  ctx.beginPath(); ctx.moveTo(-12, -24); ctx.lineTo(8, -26); ctx.lineTo(14, -22); ctx.lineTo(-6, -19); ctx.closePath(); ctx.fill(); // tank and seat
  ctx.beginPath(); ctx.moveTo(10, -14); ctx.lineTo(24, -18); ctx.lineTo(22, -12); ctx.closePath(); ctx.fill();               // front guard
  ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-26, -20); ctx.lineTo(-24, -16); ctx.closePath(); ctx.fill();             // back guard
}

// A small picture of the bike for the home screen's colour choice
export function kitIcon(kit) {
  const c = document.createElement('canvas'); c.width = 120; c.height = 90;
  const ctx = c.getContext('2d'); ctx.translate(60, 78); ctx.scale(1.4, 1.4);
  rider(ctx, 0, 0, 0, 1, kit, { crash: 0, air: true, v: 0, ghost: false }, 0);
  return c.toDataURL();
}
