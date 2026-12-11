# Dune Rider

A free desert motocross game from Miftah Studios. Ride over dunes, time your jumps, lean to land cleanly and keep the engine cool. It plays in the Miftah Arcade.

Controls: hold **Go** (Space or →) to ride, **Brake** (← or A) to slow down and then roll backward, **Turbo** (Shift) for speed, and **Lean back / Lean forward** (↑ / ↓) in the air. Lean all the way round on a big jump for a backflip or frontflip. **R** restarts, **Esc** pauses. On touch screens the buttons sit Brake and the lean buttons on the left, Turbo and Go on the right.

Saves from earlier versions still load: stars, opened regions, colours and settings are kept. The tracks changed shape in version 2 (big jumps) and version 3 (stunt-packed tracks with loops), so older best times are set aside (kept in the save as `bestV1` / `bestV2`) and older ghosts are cleared. The gold and silver times did not change in version 3: the tracks were built to fit them.

Restart (R or ↻) is instant: back on the start line with the clock waiting for Go. Loops, the helmet crash and the camera zoom live in `sim.js` and `draw.js`.

- Plain HTML, CSS and JavaScript, drawn on a canvas; no engine, no build step.
- No accounts, ads or trackers. Best times, stars, ghosts and settings are saved on the device only (`localStorage` keys starting `dune-rider`).
- Works offline after the first visit (`sw.js`).
- No music: a synthesised engine hum and sound effects, with a mute button.
- Everything is drawn in code (`draw.js`). The rider always wears a full helmet with a dark visor and a long-sleeved suit: no face or hair is shown.
- Fits its window (and the arcade frame) with no scrolling, on phones upright or sideways.

## Tracks

3 regions × 5 tracks: The Golden Dunes, The Rocky Wadi and The Night Desert.

- `tracks.js` is the **fixed** list: every player rides the same tracks. Nothing is random.
- `sim.js` holds the riding rules. It uses a fixed time step, so the same button presses always give the same run. The game and the tools share it.
- The two rival riders are computer riders with fixed habits, so they ride the same way every time.
- `tools/make-tracks.mjs` drafted the tracks and set the gold and silver times. It overwrites `tracks.js`, so only run it to start again.
- After any change to `sim.js` or `tracks.js`, check every track:

```
node tools/check-times.mjs
```

It proves every gold time is beaten by a clean computer run, and that every track can be finished without the turbo.

## Stars

★ finish · ★★ beat the silver time · ★★★ beat the gold time.

**Easy landing** (home screen) straightens the bike before it lands. By default it's on in the first region only.

## Run locally

```
python -m http.server 5183
```

On `localhost` only, `window.__dune` lets you fast-forward a race for testing.
