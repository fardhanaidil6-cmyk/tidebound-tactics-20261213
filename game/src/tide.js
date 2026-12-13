'use strict';
/* Tidebound Tactics — tide.js
   The named mechanic: every 3 rounds the sea rises and drowns every
   height-0 tile for one round. Units standing in the flood take 4
   damage, so the whole battle is a fight over high ground on a clock. */

TB.FLOOD_PERIOD = 3;
TB.FLOOD_DAMAGE = 4;

TB.tideLabel = function tideLabel(state) {
  if (state.floodActive) return 'FLOOD! HIGH GROUND!';
  return 'FLOOD IN ' + state.floodIn;
};

/* Tiles that will drown when the flood lands — painted as a warning
   shimmer during the final round so the player can plan around it. */
TB.tilesThatWillFlood = function tilesThatWillFlood(state) {
  const tiles = [];
  for (let y = 0; y < TB.ROWS; y++) {
    for (let x = 0; x < TB.COLS; x++) {
      const ch = TB.terrainCharAt(state, x, y);
      if (ch !== 'W' && TB.terrainAt(state, x, y).height === 0) tiles.push({ x, y });
    }
  }
  return tiles;
};

TB.unitsInFlood = function unitsInFlood(state) {
  return state.units.filter((u) => u.alive && TB.isFlooded(state, u.x, u.y));
};

/* Advance the tide clock at the end of a full round (after the enemy
   phase). Returns 'rose', 'receded' or 'ticked' for the battle log. */
TB.advanceTideClock = function advanceTideClock(state) {
  if (state.floodActive) {
    state.floodActive = false;
    state.floodIn = TB.FLOOD_PERIOD;
    state.banner = { text: 'THE TIDE RECEDES', until: state.now + 1600 };
    TB.logEvent(state, 'The tide recedes. Wet sand is safe — for now.');
    return 'receded';
  }
  state.floodIn -= 1;
  if (state.floodIn > 0) {
    TB.logEvent(state, 'Tide clock: flood in ' + state.floodIn + '.');
    return 'ticked';
  }
  return TB.raiseTheFlood(state);
};

TB.raiseTheFlood = function raiseTheFlood(state) {
  state.floodActive = true;
  state.floodIn = 0;
  state.banner = { text: 'THE FLOOD RISES!', until: state.now + 2200 };
  TB.playTone(state, 90, 0.6, 'sine', 0.09);
  const caught = TB.unitsInFlood(state);
  for (const unit of caught) {
    TB.applyDamage(state, unit, TB.FLOOD_DAMAGE, 'the flood');
    TB.spawnSplash(state, unit.x, unit.y, '#bfefff');
  }
  TB.logEvent(state, caught.length
    ? 'Flood! ' + caught.map((u) => u.name).join(', ') + ' caught in low ground (-4).'
    : 'Flood! Everyone held high ground.');
  TB.checkBattleEnd(state);
  return 'rose';
};

/* How dangerous is this tile on the tide clock? Used by the AI and by
   the move-preview tint: 0 safe, 1 floods next round, 2 drowning now. */
TB.tideDangerAt = function tideDangerAt(state, x, y) {
  const ch = TB.terrainCharAt(state, x, y);
  if (ch === 'W' || TB.terrainAt(state, x, y).height > 0) return 0;
  if (state.floodActive) return 2;
  if (state.floodIn <= 1) return 1;
  return 0;
};

TB.describeTideForHud = function describeTideForHud(state) {
  if (state.floodActive) return 'Low tiles are drowned: wading costs +1.';
  if (state.floodIn === 1) return 'Next round the sea takes every low tile (-4 HP). Move up!';
  return 'Every 3rd round the sea drowns low tiles for 4 damage.';
};
