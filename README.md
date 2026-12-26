# Emberfall Vale

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/xinchenjj/makefun-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/xinchenjj/makefun-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A complete, original open-world game for the desktop browser. You are the
lantern-keeper of Emberfall Vale: a storm has snuffed the five beacons that
light the roads home, and shadow wisps have moved into the dark. Cross one
continuous vale — on foot, on horseback, and by boat — relight every beacon,
and drive the wisps out.

Everything is procedural: terrain, trees, buildings, characters, weather and
sound are drawn and synthesized in code. There are no image, font or audio
files and the game makes **no network requests**; it plays fully offline from
its own static files.

## How to play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts          # then open http://localhost:8080
```

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move |
| Shift | Sprint / gallop (uses stamina) |
| Mouse | Aim |
| Click / Space | Swing the lantern staff |
| F | Lantern flare — burst of light that damages nearby wisps (6s cooldown) |
| Q | Ember dash — quick burst of speed on foot |
| E | Talk, light a beacon, pray at a wayshrine, mount the horse, board / leave the boat |
| M | Full map with landmarks, beacons and your route |
| H / Esc | Help |
| N | Sound on/off |
| Enter | Start / continue |

## The world

One 5200×3800 vale with five biomes (meadow, pine forest, golden wheat
fields, rocky highland, snow) and seven named landmarks joined by a road
network: **Lantern Village**, **Pinewatch Tower**, **Sunken Bell Lake** (with
Bell Isle and a sunken bronze bell), **Ember Ruins**, **Frostcap Shrine**,
**Golden Windmill** and **Riverside Market**. A five-minute day cycle brings
dawn, dusk, night stars and fireflies; rain showers pass through.

## Quests and systems

- **Main quest — The Five Beacons:** light the beacons at Pinewatch, Bell
  Isle, the Ember Ruins, Frostcap and the Windmill. The HUD tracker, dotted
  golden trail, minimap and full map always show the route to the nearest one.
- **Side quest:** deliver Elder Maren's parcel to Miller June.
- **Villagers:** six named NPCs with dialogue and hints (elder, fisher,
  smith, miller, ranger, merchant).
- **Combat:** shadow wisps guard the far beacons; the Ruin Warden is a
  tougher boss. Aimed staff swings, knockback, health and stamina.
- **Vehicles:** ride Bramble the horse on land; sail the Bell Boat across
  the lake to Bell Isle (the island beacon cannot be reached on foot).
- **Collectibles:** 12 ember shards hidden off the roads, healing herbs, and fireflies at dusk places — gathering them recharges the lantern flare instantly.
- **Wayshrines & wildlife:** three wayshrines restore health/stamina and charge the flare; deer, rabbits and birds roam the vale. Dynamic lantern light casts real-time shadows, with water reflections and volumetric light shafts.
- **Win state:** light all five beacons for the ending card (time, shards,
  wisps banished), then keep exploring.

## Structure

```
main.ts                  Entry program (Node 22, stdlib only): copies game/ and
                         screenshots/ to /output and writes dossier.json via
                         vendor/makefun-game.ts (competition kit, unchanged).
vendor/makefun-game.ts   Vendored make.fun dossier library, copied unchanged
                         from the public competition kit.
serve.ts                 Tiny local static server for play-testing game/.
game/index.html          The game page (also mirrored at ./index.html).
game/src/world.js        World data: landmarks, beacons, roads, biomes,
                         deterministic generation, collision.
game/src/render.js       All drawing: terrain, water, y-sorted actors,
                         landmarks, weather, day/night, HUD, minimap, map,
                         title / help / win screens.
game/src/input.js        Keyboard + mouse with one-shot press queue.
game/src/main.js         Game loop, movement, combat, quests, vehicles,
                         dialogue, day cycle, generated audio, screenshot staging.
screenshots/             Four real renders (1280×720 PNG, each ≤256 KiB).
shots.json               Which ?shot= scene each screenshot was taken from.
LICENSE                  MIT (OSI-approved).
```

Screenshot scenes can be reproduced in any browser:
`game/index.html?shot=title|village|lake|ruins|map`.

## Entry notes (make.fun — Make the best open world game)

- `game/` is 6 files, well under the 993-file / 48 MiB caps.
- `screenshots/` holds 4 PNGs at 1280×720 (long edge ≤1280, short edge ≥480),
  each ≤256 KiB, rendered from the game's own code in headless Chrome.
- Run the entry program locally to verify the dossier builds:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts && ls out
```
