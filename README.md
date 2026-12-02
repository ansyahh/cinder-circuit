# Cinder Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ansyahh/cinder-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ansyahh/cinder-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Cinder Circuit is an original top-down 2D racing game built for the
[make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Race three laps around the Cinder Loop — a closed circuit with a hairpin,
S-curves and a long straight — against three rival drivers, with drifting,
tire marks, lap times and a live position battle.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server, e.g. `node serve.ts` then http://localhost:8080). No network
needed; everything is drawn and generated in code.

- **Drive:** Arrow keys or WASD — Up/W accelerate, Down/S brake, Left/Right
  or A/D steer. Steer hard at speed to drift.
- **Race:** 3 laps from a 3-2-1-GO start. Grass slows you down, walls scrape
  you. First across the line after lap 3 wins.
- **HUD:** lap counter, speed in km/h, lap times, live position and a minimap.
- **Keys:** P / Esc pause, R restart, Enter start, M mute.
- **Mouse:** click Start / Restart buttons on the title and results screens.

## Layout

- `game/` — the playable game as static files (`index.html` + ES modules
  under `game/src/`, no libraries, no network requests).
- `screenshots/` — four renders of the game's own code (title, mid-race,
  final-lap battle, results).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
