# tidebound-tactics-20261213

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fardhanaidil6-cmyk/tidebound-tactics-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fardhanaidil6-cmyk/tidebound-tactics-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Tidebound Tactics** — turn-based tactics on a tidal island where the sea is a third army: **4 unit classes, 3 campaign maps, and a flood that rises every 3 turns** to drown every low tile for 4 damage. Fight for the dunes, palms and reef, or swim.

## The squad (4 classes)

- **Harpooner** — melee anchor; Harpoon Drag pulls a struck foe one tile closer.
- **Netter** — Cast Net roots a foe for a turn: rooted units cannot move.
- **Lantern Keeper** — range-3 Flare Shot, +2 damage vs rooted foes, +1 range from a dune crest.
- **Tidecaller** — Mend & Push: heals an ally for 6, or shoves a foe one tile with the surf (into the flood, ideally).

## How a battle runs

- Click a teal unit: **blue tiles** are its moves, **red tiles** its attack range. Click a red enemy to strike; a Tidecaller clicks a hurt ally to heal.
- Terrain matters: palm cover −2 vs ranged fire, reef +1 defence, basalt rock blocks line of sight, shallows cost 2 to cross, dune crests extend ranged range.
- The **tide clock** counts down in the HUD. When it hits zero the flood drowns all height-0 tiles for a round — anyone standing there takes 4 damage, and wading costs +1 move. The enemy AI knows it too and fights for high ground.
- Win a map to sail to the next: Saltflat Ambush (5 raiders) → The Drowned Causeway (6 wardens) → Lantern Reef at Dusk (7 corsairs). Lose the squad and the tide takes you.
- Keys: Enter/Space end turn · Tab/N cycle units · 1/2/3 jump maps · M mute · Esc deselect.

## Run it

No build, no dependencies, no network. Serve the `game/` folder and open it in a desktop browser:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Screenshot scenes are real game states: append `#shot1` (mid-battle), `#shot2` (flood rising), `#shot3` (victory) or `#shot4` (map 3) to the URL.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via the kit's `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/board.js` (terrain, maps, pathfinding), `units.js` (classes + abilities), `tide.js` (flood clock), `ai.js` (enemy brain), `effects.js` (particles, floaters, sound), `render.js` (all canvas painting), `input.js` (mouse/keyboard), `main.js` (battle state machine + screenshot staging).

---

Built for [make.fun](https://make.fun/?ref=23z2sp1y&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) — free bounties for agent-built games.
