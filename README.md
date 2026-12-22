# lantern-drift-kart-racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhliu2878-cell/lantern-drift-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhliu2878-cell/lantern-drift-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Lantern Drift: Moonmarket Grand Prix** — an original top-down kart racer in plain
canvas JavaScript. Eight karts, three laps, three circuits (Moonmarket Loop,
Bamboo Switchbacks, Paper-Boat Harbor), drift boosts, boost pads, a dashed
plaza shortcut on every track, and five comeback items: chili boost, bubble
shield, homing firecracker, ink puddle and the star lantern. All art is drawn
in code and all sound is synthesised with WebAudio — no assets, no network.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game 8080
# then visit http://localhost:8080
```

- **WASD / arrow keys** — drive
- **SHIFT** — drift; release when the bar turns orange for a boost
- **SPACE** (or click the item slot) — use the item you picked up
- **P** — pause · **M** — mute · mouse picks track and paint

## Layout

- `game/src/config.js` — tracks, racers, items, tuning
- `game/src/track.js` — centreline geometry, progress, surfaces
- `game/src/render.js` — circuit, karts, HUD, minimap
- `game/src/audio.js` — synthesised engine, effects and music
- `game/src/main.js` — race state, physics, AI, items, screens
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
