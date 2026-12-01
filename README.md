# Whiteout Station

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130-v2a/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130-v2a/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original top-down survival game for the [make.fun](https://make.fun)
**best-survival-game-20261130-2200** bounty. You are the keeper of
**Whiteout Station**, a polar research station in the middle of a blizzard.
Gather firewood and canned food by day, raise heaters and ice walls before
dark, and hold off the snow wolves through 5 nights of storm. Survive until
dawn of Day 6 — do not let the cold take you.

## How to play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080 in desktop Chrome. No network request, no build step.

- **WASD / Arrows** — walk the snow.
- **Click** — chop a frozen pine, open a supply crate, break an ice boulder,
  swing the axe at a wolf, or place the selected build. Hold to keep gathering.
- **1 / 2 / 3** — pick a build, then click the snow to place it
  (Heater · Ice Wall · Tent). Right-click cancels.
- **Q** eat a can of food · **M** mute · **P** pause · **R** restart after the run ends.

## The survival loop

- **Day (75 s):** the station grounds are safe. Frozen pines give firewood,
  supply crates give canned food, ice boulders give ice. Nodes regrow by the
  next dawn.
- **Night (45 s):** darkness closes in and snow wolves hunt. A blizzard can
  roll in on most nights, shrinking visibility and freezing you faster.
- **Warmth is the second hunger:** cold drains faster at night and in a
  storm, and at zero warmth your health falls. A lit heater makes a warm,
  lit circle; a tent shelters and slowly heals.
- **Ice walls** stand between you and the wolves — they chew the wall
  instead of you, until it shatters.
- **Win:** survive 5 nights. **Lose:** health reaches zero — frozen,
  starved, or taken down by wolves.

## Screenshots

All four are real renders of this game in desktop Chrome (`?shot=` scenes
from `game/src/shots.js`, seed 7):

1. `1-day.jpg` — Day 2 daylight: the station, a lit heater, ice walls, a
   tent, and the full HUD (health / food / warmth, inventory, build bar).
2. `2-storm.jpg` — Night 3 blizzard: low warmth, three snow wolves closing
   in with glowing eyes, a cracked ice wall.
3. `3-gather.jpg` — Mid-swing on a frozen pine, `+1 wood` floating up.
4. `4-craft.jpg` — Heater selected in the build bar, green ghost preview
   on open snow.

## Originality

Everything here is made for this entry: the name, the station, the art
(procedural 2D canvas — no borrowed assets), and the sounds (synthesised
WebAudio wind, chops, howls and crackles). No commercial game is copied.

## Structure

- `game/src/config.js` — tuning numbers, palette, day/night lengths
- `game/src/random.js` — seeded RNG for reproducible layouts
- `game/src/input.js` — keyboard + mouse, one-shot actions
- `game/src/audio.js` — procedural WebAudio sounds and wind
- `game/src/craft.js` — build recipes, costs, placement rules
- `game/src/player.js` — movement, facing, axe swing
- `game/src/world.js` — clock, storm, wolves, vitals, gather, build, win/lose
- `game/src/render.js` — canvas drawing: snow, station, wolves, storm, HUD
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=`)
- `game/src/main.js` — boot, fixed-step loop, screens
