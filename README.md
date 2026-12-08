# Sunday League: Rooftop Cup

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/xyzar29/sunday-league-rooftop-cup/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/xyzar29/sunday-league-rooftop-cup/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete 5-a-side soccer game that plays offline in a desktop browser: **Rooftop Blues** vs **Red Ravens** on a rooftop pitch above the city, three minutes a side, half-time at 1:30, and a full-time result with the goalscorers. You control the ringed Blue nearest the ball — auto-switching as play moves — while your teammates make runs, the Ravens press, tackle, pass and shoot, and both keepers position themselves and dive at shots. A pass travels, a charged shot rises over the keeper, and a goal brings a GOAL! banner, confetti and a roaring crowd. Everything is original: the teams, the players, the art drawn in canvas and the sounds synthesised live with WebAudio. No network, no files beyond this repository.

## How to play

- **Move** — WASD or arrow keys. You drive the Blue player with the yellow ring and arrow; the game switches control to the Blue nearest the ball.
- **Pass** — click toward a teammate, or press Space for a quick pass toward the mouse.
- **Shoot** — hold click (or Space) to charge, release to fire. A charged shot rises; aim at the far corner. Near the goal a quick click shoots straight away.
- **Sprint** — hold Shift. Sprinting drains stamina (the green bar, bottom left); it comes back when you ease off.
- **Switch player** — Tab or Q cycles the controlled Blue.
- **Pause** — P or Esc.
- **Play again** — R, or click the Play Again button on the full-time screen.

Goals, throw-ins and goal kicks restart play at once, so the match keeps flowing. Win the match and the Blues lift the Rooftop Cup.

## How to run locally

Any static server works — the game makes no network requests at all:

```sh
cd game
python3 -m http.server 8080
```

Then open <http://localhost:8080> in desktop Chrome. Or open `game/index.html` through any static host of your choice.

## Layout

- `game/index.html` — the page and the canvas.
- `game/src/config.js` — pitch, teams, physics and shared helpers.
- `game/src/input.js` — keyboard and mouse state.
- `game/src/ball.js` — ball physics, posts, goals and restarts.
- `game/src/players.js` — the squads, the controlled player and the AI.
- `game/src/match.js` — match state, clock, score, goalscorers and screenshots poses.
- `game/src/render.js` — everything drawn: pitch, crowd, players, scoreboard, screens.
- `game/src/audio.js` — synthesised whistles, kicks, crowd and goal horn.
- `game/src/main.js` — boot, frame loop, passing and shooting.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.
- `screenshots/` — four real renders of the game (kickoff, open play, goal, full-time).
- `shots.json` — the `?shot=` query each screenshot was taken with.

## License

MIT — see `LICENSE`.
