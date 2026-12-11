// Dune Rider: screens, controls, the race loop, ghosts, rivals, saving and sound.
import { DT, buildTrack, newRider, step, botInput, newBot, botRun, HABITS, KIND, kindAt } from './sim.js';
import { REGIONS, TRACKS } from './tracks.js';
import { makeView, resizeView, followCamera, render, KITS, RIVAL_KITS, kitIcon } from './draw.js';

// ── Saving (on this device only) ──
const KEY = 'dune-rider-v1';
const GHOST_KEY = (id) => `dune-rider-ghost3-${id}`;
const TRACKS_VERSION = 3; // version 2 added big jumps, the brake and flips; version 3 the stunt tracks and loops
let save = { best: {}, stars: {}, flips: {}, muted: false, easy: 'auto', kit: 0, seenHelp: false, seenIntro: false, v: TRACKS_VERSION };
try { save = { ...save, v: 1, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start fresh */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ } };
if (save.v !== TRACKS_VERSION) {
  // The tracks changed shape (in version 2, and again in 3). Stars and opened regions are kept. Best times
  // and ghosts from older tracks can't be compared with the new ones, so they are put aside (kept, not shown).
  if (Object.keys(save.best || {}).length) save[`bestV${save.v || 1}`] = save.best;
  save.best = {}; save.flips = {}; save.v = TRACKS_VERSION;
  try { Object.keys(localStorage).filter((k) => /^dune-rider-ghost2?-/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch { /* blocked */ }
  store();
}

const OPEN_AT = 4; // tracks with a star needed in a region to open the next
const inRegion = (r) => TRACKS.filter((t) => t.region === r);
const starsOf = (id) => save.stars[id] || 0;
const regionOpen = (r) => r === 1 || inRegion(r - 1).filter((t) => starsOf(t.id) > 0).length >= OPEN_AT;
// The next star to chase: finishing gives the first, beating silver the second, beating gold the third.
const nextStar = (t, s) => (s === 0 ? { name: 'Finish', time: null } : s === 1 ? { name: 'Silver', time: t.silver } : s === 2 ? { name: 'Gold', time: t.gold } : null);
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m ? `${m}:${s.toFixed(1).padStart(4, '0')}` : s.toFixed(1); };
const ordinal = (n) => ['1st', '2nd', '3rd'][n - 1] || `${n}th`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const touchOnly = matchMedia('(hover: none) and (pointer: coarse)');

// ── Sound: synthesised effects and an engine hum. No music. ──
let audio, noiseBuf, engine = null;
const ac = () => (audio ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, start, dur, vol, type = 'triangle', drop = 0.6) {
  if (save.muted) return;
  try {
    const a = ac(), t = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * drop, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* audio unavailable */ }
}
function hiss(vol, freq, type = 'lowpass') {
  if (save.muted) return;
  try {
    const a = ac();
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(a.destination); s.start();
  } catch { /* audio unavailable */ }
}
const sound = {
  beep: () => tone(620, 0, 0.12, 0.12, 'sine', 1),
  go: () => tone(930, 0, 0.25, 0.14, 'sine', 1),
  land: () => { tone(90, 0, 0.12, 0.25, 'sine', 0.5); hiss(0.05, 700); },
  perfect: () => { tone(90, 0, 0.12, 0.2, 'sine', 0.5); tone(880, 0.03, 0.12, 0.07, 'triangle', 1.2); },
  crash: () => { hiss(0.12, 500); tone(70, 0, 0.3, 0.25, 'sine', 0.5); },
  overheat: () => { hiss(0.08, 2500, 'highpass'); tone(300, 0, 0.4, 0.08, 'square', 0.5); },
  cool: () => hiss(0.05, 3000, 'highpass'),
  loopDone: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.14, 0.09, 'triangle', 1.1)),
  flip: () => { tone(660, 0, 0.12, 0.1, 'triangle', 1.3); tone(990, 0.1, 0.18, 0.1, 'triangle', 1.2); },
  flourish: () => [[0, 150, 0.5], [0.16, 150, 0.4], [0.32, 210, 0.45], [0.56, 120, 0.6]].forEach(([s, f, v]) => tone(f, s, 0.35, v, 'sine', 0.4)),
};
function engineStart() {
  if (save.muted || engine) return;
  try {
    const a = ac(); if (a.state === 'suspended') a.resume();
    const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.value = 45; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0;
    o.connect(f).connect(g).connect(a.destination); o.start(); engine = { o, g };
  } catch { /* audio unavailable */ }
}
function engineSet(v, turbo, on) {
  if (!engine) return;
  const t = ac().currentTime;
  engine.o.frequency.setTargetAtTime(42 + v * 0.16 + (turbo ? 16 : 0), t, 0.06);
  engine.g.gain.setTargetAtTime(on && !save.muted ? 0.028 : 0, t, 0.08);
}
function engineStop() {
  if (!engine) return;
  const e = engine; engine = null;
  try { e.g.gain.setTargetAtTime(0, ac().currentTime, 0.04); setTimeout(() => { try { e.o.stop(); } catch { /* already stopped */ } }, 300); } catch { /* audio unavailable */ }
}

// ── Elements ──
const $ = (id) => document.getElementById(id);
const el = {
  home: $('home'), race: $('race'), regions: $('regions'), back: $('back'), mute: $('mute'), helpBtn: $('help-btn'), help: $('help'),
  easy: $('easy'), kits: $('kits'), where: $('where'), pauseBtn: $('pause-btn'), stage: $('stage'), cv: $('cv'),
  time: $('time'), restartBtn: $('restart-btn'), say: $('say'), paused: $('paused'), resume: $('resume'), restart: $('restart'), quit: $('quit'),
  result: $('result'), resStars: $('res-stars'), resTitle: $('res-title'), resText: $('res-text'), next: $('next'), again: $('again'), toHome: $('to-home'),
  pad: $('pad'), heatFill: $('heat-fill'), heatNum: $('heat-num'), intro: $('intro'), resFlips: $('res-flips'),
  tipsAgain: $('tips-again'), introTargets: $('intro-targets'), tipsNote: $('tips-note'),
};
const V = makeView(el.cv);

// ── Home ──
function renderHome() {
  el.regions.innerHTML = '';
  for (const R of REGIONS) {
    const open = regionOpen(R.n), list = inRegion(R.n);
    const done = list.filter((t) => starsOf(t.id) > 0).length;
    const box = document.createElement('section'); box.className = 'region';
    box.innerHTML = `<h2>${R.name}</h2><p class="sub">${open ? `${R.blurb} ${done} of 5 with a star.` : `Opens when 4 tracks in ${REGIONS[R.n - 2].name} have a star.`}</p>`;
    const grid = document.createElement('div'); grid.className = 'tracks';
    for (const t of list) {
      const b = document.createElement('button'); b.className = 'tr'; b.disabled = !open;
      const s = starsOf(t.id), best = save.best[t.id], next = nextStar(t, s);
      b.innerHTML = `<b>${t.n}</b><span class="st" aria-hidden="true">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span><span class="bt">${next ? (next.time ? `${next.name} ${fmt(next.time)}` : 'Ride it!') : best ? `Best ${fmt(best)}` : ''}</span>`;
      b.title = t.name;
      b.setAttribute('aria-label', `${t.name}${open ? `, ${s} of 3 stars${next?.time ? `, next star: ${next.name} in ${fmt(next.time)} seconds` : ''}${best ? `, best ${fmt(best)} seconds` : ''}` : ', locked'}`);
      b.onclick = () => { location.hash = `t=${t.id}`; };
      grid.append(b);
    }
    box.append(grid); el.regions.append(box);
  }
  for (const b of el.easy.children) b.setAttribute('aria-checked', String(b.dataset.v === save.easy));
  [...el.kits.children].forEach((b, i) => b.setAttribute('aria-checked', String(i === save.kit)));
}
for (const b of el.easy.children) b.onclick = () => { save.easy = b.dataset.v; store(); renderHome(); };
KITS.forEach((k, i) => {
  const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${k.name} colours`);
  b.innerHTML = `<img alt="" src="${kitIcon(k)}">`;
  b.onclick = () => { save.kit = i; store(); renderHome(); };
  el.kits.append(b);
});

// ── Controls ──
const keys = { go: false, turbo: false, brake: false, back: false, fwd: false };
const held = new Map(); // pointerId → button key
function padKeys() { const s = new Set(held.values()); return s; }
function syncPad() { const s = padKeys(); for (const b of el.pad.querySelectorAll('button')) b.classList.toggle('on', s.has(b.dataset.k) || keys[b.dataset.k]); }
el.pad.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  e.preventDefault(); held.set(e.pointerId, b.dataset.k);
  try { b.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  engineStart(); syncPad();
  if (b.dataset.k === 'go' || b.dataset.k === 'turbo') goPressed();
});
const release = (e) => { if (held.delete(e.pointerId)) syncPad(); };
el.pad.addEventListener('pointerup', release);
el.pad.addEventListener('pointercancel', release);
el.pad.addEventListener('lostpointercapture', release);
el.pad.addEventListener('contextmenu', (e) => e.preventDefault());

// Exactly the keys the help, the home screen and the legend under the track list.
const KEYMAP = { Space: 'go', ArrowRight: 'go', ArrowLeft: 'brake', KeyA: 'brake', ShiftLeft: 'turbo', ShiftRight: 'turbo', ArrowUp: 'back', ArrowDown: 'fwd' };
addEventListener('keydown', (e) => {
  if (!race || el.help.open) return;
  const k = KEYMAP[e.code];
  if (k) { e.preventDefault(); keys[k] = true; engineStart(); syncPad(); if (k === 'go' || k === 'turbo') goPressed(); return; }
  if (e.code === 'KeyR') restartRace();
  else if (e.code === 'Escape') togglePause();
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) { keys[k] = false; syncPad(); } });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; held.clear(); syncPad(); });

function currentInput() {
  const s = padKeys();
  const turbo = keys.turbo || s.has('turbo');
  const gas = turbo || keys.go || s.has('go');
  const brake = keys.brake || s.has('brake');
  const lean = (keys.back || s.has('back') ? 1 : 0) - (keys.fwd || s.has('fwd') ? 1 : 0);
  return { gas, turbo, brake, lean };
}

// ── A race ──
const built = new Map(), rivalTimes = new Map();
const trackOf = (def) => { if (!built.has(def.id)) built.set(def.id, buildTrack(def)); return built.get(def.id); };
function rivalTime(def, key) {
  const k = `${def.id}:${key}`;
  if (!rivalTimes.has(k)) rivalTimes.set(k, botRun(trackOf(def), HABITS[key]).time);
  return rivalTimes.get(k);
}
function loadGhost(id) { try { return JSON.parse(localStorage.getItem(GHOST_KEY(id)) || 'null'); } catch { return null; } }

let race = null, sayTimer = null;
const GHOST_EVERY = 6; // record the ghost 20 times a second

function say(text, ms = 1100, big = false) {
  el.say.textContent = text; el.say.classList.toggle('big', big);
  clearTimeout(sayTimer); if (ms) sayTimer = setTimeout(() => { el.say.textContent = ''; }, ms);
}

function startRace(def) {
  const T = trackOf(def);
  race = {
    def, T, me: newRider(T), phase: save.seenIntro ? 'ready' : 'intro', acc: 0, last: performance.now(),
    flips: { back: 0, front: 0 },
    rivals: ['blue', 'red'].map((key) => ({ key, r: newRider(T), bot: newBot(HABITS[key]), kit: RIVAL_KITS[key], time: rivalTime(def, key) })),
    ghost: loadGhost(def.id), rec: [], seen: new Set(), endAt: 0,
    assist: save.easy === 'on' || (save.easy === 'auto' && def.region === 1),
  };
  const R = REGIONS[def.region - 1];
  el.where.textContent = `${R.name} · ${def.n}. ${def.name}`;
  el.introTargets.textContent = `Silver ${fmt(def.silver)} · Gold ${fmt(def.gold)}`;
  el.result.hidden = true; el.paused.hidden = true; el.say.textContent = '';
  el.intro.hidden = race.phase !== 'intro';
  if (race.phase === 'ready') say(`Hold Go to ride · Silver ${fmt(def.silver)} · Gold ${fmt(def.gold)}`, 0);
  V.shake = 0;
  V.ready = false;
  requestAnimationFrame(() => { resizeView(V); followCamera(V, T, race.me, true); draw(); });
  engineStart();
  loop();
}
// The first race starts the moment Go is pressed, and the tips go away.
function goPressed() {
  const rc = race;
  if (!rc || (rc.phase !== 'intro' && rc.phase !== 'ready') || el.help.open) return;
  el.intro.hidden = true; save.seenIntro = true; store();
  rc.phase = 'ride'; rc.last = performance.now(); rc.acc = 0; say('Go!', 700, true); sound.go();
}
// Restart is instant: straight back to the start line, the clock waiting for Go.
function restartRace() { if (race) { engineStop(); startRace(race.def); } }

function togglePause() {
  if (!race || race.phase === 'done') return;
  if (race.phase === 'paused') { race.phase = race.before; race.last = performance.now(); el.paused.hidden = true; el.intro.hidden = race.phase !== 'intro'; loop(); }
  else { race.before = race.phase; race.phase = 'paused'; el.paused.hidden = false; el.intro.hidden = true; el.say.textContent = ''; engineSet(0, false, false); }
}

let looping = false;
function loop() {
  if (looping) return; looping = true;
  const frame = (now) => {
    if (!race || race.phase === 'paused' || race.phase === 'done' || el.race.hidden) { looping = false; return; }
    update(now); draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function update(now) {
  const rc = race;
  if (V.shake > 0) V.shake = Math.max(0, V.shake - 1 / 60);
  if (el.help.open) { rc.last = now; return; } // wait while the help is open
  if (rc.phase === 'intro' || rc.phase === 'ready') return; // waits on the start line until Go is pressed
  rc.acc += Math.min(0.1, (now - rc.last) / 1000); rc.last = now;
  while (rc.acc >= DT) { rc.acc -= DT; tick(rc); }
  if (rc.phase === 'end' && now >= rc.endAt) finishRace();
  engineSet(rc.me.v, rc.me.turbo, rc.phase === 'ride' && (rc.me.over === 0) && currentInput().gas);
}

function tick(rc) {
  const { T, me } = rc;
  const input = rc.phase === 'ride' ? currentInput() : { gas: false, turbo: false, brake: false, lean: 0 };
  step(T, me, input, rc.assist);
  if (me.finished === null && me.tick % GHOST_EVERY === 0) rc.rec.push(Math.round(me.x), Math.round(me.y), Math.round(me.ang * 100), me.crash > 0 ? 1 : 0);
  for (const v of rc.rivals) if (v.r.x < T.len) step(T, v.r, botInput(T, v.r, v.bot));
  const big = me.lastAir >= 0.25; // name the landing after a real jump, not after every little bump
  const flip = me.flip;
  if (flip) {
    rc.flips[flip.dir] += flip.n; sound.flip();
    const word = `${flip.n > 1 ? `${flip.n}× ` : ''}${flip.dir === 'back' ? 'BACKFLIP' : 'FRONTFLIP'}!`;
    say(me.event === 'perfect' ? `${word} Perfect landing!` : me.event === 'rough' ? `${word} Rough landing` : word, 1400);
  }
  switch (me.event) {
    case 'perfect': sound.perfect(); if (big && !flip) say('Perfect landing!', 800); break;
    case 'clean': sound.land(); break;
    case 'rough': sound.land(); if (!flip) say('Rough landing', 800); break;
    case 'crash': sound.crash(); say(`${me.head ? 'Helmet bump!' : 'Whoops!'} Back on in a moment · ${touchOnly.matches ? 'tap ↻' : 'press R'} to restart`, 1800); if (!reduced.matches) V.shake = 0.35; break;
    case 'loop': sound.loopDone(); say('LOOP!', 900); break;
    case 'overheat': sound.overheat(); say('Engine too hot! Cooling down…', 2000); break;
    case 'cooled': sound.cool(); break;
    case 'finish': rc.phase = 'end'; rc.endAt = performance.now() + 1400; sound.flourish(); say('Finish!', 1400, true); break;
  }
  if (rc.phase === 'ride') {
    const k = kindAt(T, me.x);
    if (k === KIND.shade && !rc.seen.has('shade')) { rc.seen.add('shade'); say('Palm shade: the engine cools here', 1600); }
    if (k === KIND.pool && !rc.seen.has('pool')) { rc.seen.add('pool'); say('Flood pool: slow, but it cools the engine', 1600); }
  }
}

function ghostAt(g, tick) {
  if (!g) return null;
  const d = g.d, n = d.length / 4, f = tick / GHOST_EVERY, i = Math.floor(f);
  if (i >= n - 1) return null;
  const a = i * 4, b = a + 4, t = f - i;
  return { x: d[a] + (d[b] - d[a]) * t, y: d[a + 1] + (d[b + 1] - d[a + 1]) * t, ang: (d[a + 2] + (d[b + 2] - d[a + 2]) * t) / 100, crash: d[a + 3], ghost: true, air: true, v: 0 };
}


function draw() {
  if (!race) return;
  const rc = race, me = rc.me;
  if (!V.w) resizeView(V);
  followCamera(V, rc.T, me, reduced.matches);
  const kit = KITS[save.kit] || KITS[0];
  const list = [];
  const g = ghostAt(rc.ghost, me.tick); if (g) list.push(g);
  for (const v of rc.rivals) list.push({ ...v.r, kit: v.kit });
  list.push({ ...me, kit });
  render(V, rc.T, list, { tick: me.tick });
  const t = me.finished ?? me.tick * DT;
  el.time.textContent = fmt(t);
  const heat = Math.round(me.heat);
  el.heatFill.style.width = `${heat}%`;
  el.heatNum.textContent = me.over > 0 ? 'Cooling…' : `Engine ${heat}%`;
  el.heatNum.parentElement.classList.toggle('hot', heat >= 75 || me.over > 0);
}

function finishRace() {
  const rc = race; rc.phase = 'done'; engineStop();
  const def = rc.def, t = rc.me.finished;
  const stars = 1 + (t <= def.silver ? 1 : 0) + (t <= def.gold ? 1 : 0);
  const wasOpen = REGIONS.map((R) => regionOpen(R.n));
  const prevBest = save.best[def.id];
  const newBest = !prevBest || t < prevBest;
  if (newBest) save.best[def.id] = t;
  if (newBest || !rc.ghost) {
    try { localStorage.setItem(GHOST_KEY(def.id), JSON.stringify({ t, d: rc.rec })); } catch { /* storage full: keep the old ghost */ }
  }
  save.stars[def.id] = Math.max(starsOf(def.id), stars);
  const flipCount = rc.flips.back + rc.flips.front;
  save.flips[def.id] = Math.max(save.flips[def.id] || 0, flipCount);
  store();
  const kinds = [rc.flips.back && `${rc.flips.back} backflip${rc.flips.back > 1 ? 's' : ''}`, rc.flips.front && `${rc.flips.front} frontflip${rc.flips.front > 1 ? 's' : ''}`].filter(Boolean);
  el.resFlips.textContent = flipCount ? `Flips: ${flipCount} (${kinds.join(', ')})` : 'Flips: 0. Try one on a big jump!';
  const place = 1 + rc.rivals.filter((v) => v.time !== null && v.time < t).length;
  const opened = REGIONS.filter((R, i) => !wasOpen[i] && regionOpen(R.n));
  el.resStars.innerHTML = `<span aria-hidden="true">${'★'.repeat(stars)}<span class="off">${'★'.repeat(3 - stars)}</span></span>`;
  el.resStars.setAttribute('aria-label', `${stars} of 3 stars`);
  el.resTitle.textContent = place === 1 ? `You finished 1st!` : `You finished ${ordinal(place)}`;
  const parts = [`Time ${fmt(t)}.${newBest && prevBest ? ' A new best!' : ''}`];
  const had = Math.min(starsOf(def.id), 3); // (already includes this run)
  const won = ['Finish star', 'Silver star', 'Gold star'].slice(0, stars);
  parts.push(`Stars this run: ${won.join(', ')}.`);
  const next = nextStar(def, had);
  parts.push(next ? `Next: ${next.name} — beat ${fmt(next.time)}.` : 'All three stars on this track!');
  if (opened.length) parts.push(`${opened.map((R) => R.name).join(' and ')} is now open!`);
  el.resText.textContent = parts.join(' ');
  const idx = TRACKS.indexOf(def), nxt = TRACKS[idx + 1];
  el.next.hidden = !nxt || !regionOpen(nxt.region);
  el.next.onclick = () => { location.hash = `t=${nxt.id}`; };
  el.result.hidden = false; el.say.textContent = '';
  (el.next.hidden ? el.again : el.next).focus();
}

// ── Screens ──
function showHome() {
  race = null; engineStop();
  el.home.hidden = false; el.race.hidden = true; el.back.hidden = true;
  renderHome();
}
function route() {
  const m = location.hash.match(/^#t=(t\d-\d)$/);
  const def = m && TRACKS.find((t) => t.id === m[1]);
  if (def && regionOpen(def.region)) {
    el.home.hidden = true; el.race.hidden = false; el.back.hidden = false;
    engineStop(); startRace(def);
  } else { if (location.hash) history.replaceState(null, '', location.pathname); showHome(); }
}
addEventListener('hashchange', route);
el.back.onclick = () => { location.hash = ''; };
el.quit.onclick = el.toHome.onclick = () => { location.hash = ''; };
el.again.onclick = restartRace;
el.restart.onclick = restartRace;
el.resume.onclick = togglePause;
el.pauseBtn.onclick = togglePause;
document.addEventListener('visibilitychange', () => { if (document.hidden && race && race.phase === 'ride') togglePause(); });
el.restartBtn.onclick = restartRace;
el.tipsAgain.onclick = () => {
  save.seenIntro = false; store();
  if (race && (race.phase === 'ready' || race.phase === 'intro' || (race.phase === 'paused' && (race.before === 'ready' || race.before === 'intro')))) { el.help.close(); restartRace(); }
  else el.tipsNote.textContent = 'The tips will show on the start line of your next race.';
};
new ResizeObserver(() => { if (race) { resizeView(V); draw(); } }).observe(el.stage);

const setMute = () => { el.mute.textContent = save.muted ? '🔇' : '🔊'; el.mute.setAttribute('aria-pressed', String(save.muted)); el.mute.setAttribute('aria-label', save.muted ? 'Sound off' : 'Sound on'); };
el.mute.onclick = () => { save.muted = !save.muted; store(); setMute(); if (save.muted) engineStop(); else if (race) engineStart(); };
el.helpBtn.onclick = () => { if (race && race.phase === 'ride') togglePause(); el.help.showModal(); };
el.help.addEventListener('close', () => { save.seenHelp = true; store(); el.tipsNote.textContent = ''; });

setMute();
route();
if (!save.seenHelp) el.help.showModal();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// Testing on this computer only: fast-forward a race through the game's own code.
if (location.hostname === 'localhost') {
  window.__dune = { get race() { return race; }, ticks(n) { for (let i = 0; i < n && race; i++) tick(race); draw(); }, ticksNoDraw(n) { for (let i = 0; i < n && race; i++) tick(race); }, finish: () => finishRace(), keys };
}
