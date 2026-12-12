# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Usogakie/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Usogakie/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lanterndeep

Built for the make.fun bounty **"Make the best maze game"**
(`best-maze-game-20261212-1200`). New to make.fun? Join with referral code
`nc97zkkt`: <https://make.fun/?ref=nc97zkkt>

## The game

You are the lantern keeper, descending eight depths of living stone. Every
depth is a fresh procedural maze — bigger, darker, and better guarded than
the one above it. Your lantern is your map: the chalk map in the sidebar
fills in only where your light has truly been, while a green portal marks
the way out and a compass points toward it (never along the path).

Golden keys hide in dead ends and open the bronze gates that block the true
route. Spike traps steal 5 seconds, stone guardians hunt you by
lantern-light and cost 8 seconds when they catch you, and blue time orbs
give 7 seconds back. Your one great tool is the **flare**: SPACE blows the
lantern wide and stitches a thread of light along the true route to the
exit — but guardians see the flare too, and hunt from farther away while it
burns. Every run is timed, every step counted, and every depth scored with
stars for speed and gems. Clear all eight depths to claim the Lantern
Heart, then keep going in the Endless Deep.

## How to play

- **WASD / arrow keys** — walk (smooth gliding, instant turns)
- **Mouse click** — click any corridor and the keeper auto-walks the
  shortest true route there; hover highlights the target cell
- **SPACE** — lantern flare (reveals the route, 12 s cooldown)
- **P / Esc** — pause · **R** — restart depth · **M** — mute

## Run it

Static files, no build step, no network requests, no dependencies:

```sh
python3 -m http.server --directory game 8080
```

Then open <http://localhost:8080> in a desktop browser.

## Structure

- `game/index.html` — the stage
- `game/src/game-config.js` — palette, geometry, campaign table, tuning
- `game/src/maze-generator.js` — seeded recursive-backtracker carving with loops
- `game/src/pathfinding.js` — BFS routes, distance fields
- `game/src/level-campaign.js` — exit, gates, keys, traps, treasure, guardian dens
- `game/src/player-controller.js` — keeper movement and click-to-walk
- `game/src/guardian-ai.js` — patrol and lantern-light hunting
- `game/src/canvas-renderer.js` — stone, light, HUD, and every screen
- `game/src/minimap-renderer.js` — the chalk map that fills as you explore
- `game/src/sound-engine.js` — procedural WebAudio, no audio files
- `game/src/input-handler.js` — keyboard and mouse intentions
- `game/src/main.js` — the run: screens, clock, score, flare
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=nc97zkkt&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
