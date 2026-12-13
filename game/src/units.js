'use strict';
/* Tidebound Tactics — units.js
   Four classes per faction, each with a named ability, plus the rules
   for attacking, healing, rooting and shoving units around the island. */

TB.CLASSES = {
  harpooner: {
    title: 'Harpooner', glyph: 'H', hp: 22, move: 4, range: 1, minRange: 1,
    damage: 7, speed: 6, ability: 'Harpoon Drag',
    blurb: 'Melee anchor. Drags a struck foe one tile toward her.',
  },
  netter: {
    title: 'Netter', glyph: 'N', hp: 16, move: 4, range: 2, minRange: 1,
    damage: 3, speed: 8, ability: 'Cast Net',
    blurb: 'Roots a foe for a turn: rooted units cannot move.',
  },
  lantern: {
    title: 'Lantern Keeper', glyph: 'L', hp: 15, move: 3, range: 3, minRange: 2,
    damage: 6, speed: 5, ability: 'Flare Shot',
    blurb: 'Long-range fire. +1 range from a dune crest.',
  },
  tidecaller: {
    title: 'Tidecaller', glyph: 'T', hp: 15, move: 4, range: 2, minRange: 1,
    damage: 4, speed: 7, ability: 'Mend & Push',
    blurb: 'Heals an ally 6, or pushes a foe one tile with the surf.',
  },
};

TB.PLAYER_ROSTER = [
  { cls: 'harpooner', name: 'Mara' },
  { cls: 'netter', name: 'Joss' },
  { cls: 'lantern', name: 'Priya' },
  { cls: 'tidecaller', name: 'Sef' },
  { cls: 'harpooner', name: 'Bram' },
];

TB.ENEMY_NAMES = {
  harpooner: ['Gaff', 'Rook', 'Sable', 'Venn'],
  netter: ['Kelp', 'Mire', 'Ostra', 'Fen'],
  lantern: ['Ember', 'Cinder', 'Wick', 'Pyre'],
  tidecaller: ['Mael', 'Undine', 'Brine', 'Shoal'],
};
TB.ENEMY_ROSTERS = [
  ['harpooner', 'netter', 'lantern', 'harpooner', 'tidecaller'],
  ['harpooner', 'lantern', 'netter', 'tidecaller', 'harpooner', 'lantern'],
  ['netter', 'harpooner', 'lantern', 'tidecaller', 'harpooner', 'lantern', 'netter'],
];

let unitSerial = 0;
TB.makeUnit = function makeUnit(cls, name, faction, x, y) {
  const c = TB.CLASSES[cls];
  unitSerial += 1;
  return {
    id: unitSerial, cls, name, faction, x, y,
    drawX: x, drawY: y,
    hp: c.hp, maxHp: c.hp, move: c.move, range: c.range,
    minRange: c.minRange, damage: c.damage, speed: c.speed,
    alive: true, moved: false, acted: false, rooted: 0,
    flash: 0, bobSeed: (unitSerial * 1.618) % 6.28,
  };
};

TB.buildSquads = function buildSquads(state) {
  const units = [];
  state.map.playerSpawns.forEach(([x, y], i) => {
    const r = TB.PLAYER_ROSTER[i];
    units.push(TB.makeUnit(r.cls, r.name, 'player', x, y));
  });
  const nameUse = {};
  TB.ENEMY_ROSTERS[state.mapIndex].forEach((cls, i) => {
    const [x, y] = state.map.enemySpawns[i];
    const pool = TB.ENEMY_NAMES[cls];
    const nth = nameUse[cls] = (nameUse[cls] || 0) + 1;
    units.push(TB.makeUnit(cls, pool[(nth - 1) % pool.length], 'enemy', x, y));
  });
  return units;
};

/* Turn order strip: every living unit sorted by speed, fastest first.
   The strip in the HUD is this list, so what the player reads is real. */
TB.turnOrder = function turnOrder(state) {
  return state.units.filter((u) => u.alive)
    .slice().sort((a, b) => b.speed - a.speed || a.id - b.id);
};

TB.livingOf = function livingOf(state, faction) {
  return state.units.filter((u) => u.alive && u.faction === faction);
};

TB.applyDamage = function applyDamage(state, target, amount, sourceLabel) {
  if (!target.alive) return 0;
  const dealt = Math.max(0, Math.min(amount, target.hp));
  target.hp -= amount;
  target.flash = 1;
  TB.spawnFloater(state, target.x, target.y, '-' + amount, '#ffdf6b');
  TB.spawnSplash(state, target.x, target.y, target.faction === 'enemy' ? '#ff8a5c' : '#7fe7dc');
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    TB.logEvent(state, target.name + ' is down (' + sourceLabel + ').');
    TB.playTone(state, 140, 0.25, 'sawtooth', 0.05);
  }
  return dealt;
};

TB.healUnit = function healUnit(state, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  TB.spawnFloater(state, target.x, target.y, '+' + healed, '#9dff8a');
  return healed;
};

/* Push/pull one tile if the landing tile is free and passable. Pushing a
   foe into deep water or off the reef is the Tidecaller's whole game. */
TB.shoveUnit = function shoveUnit(state, unit, dx, dy) {
  const nx = unit.x + dx, ny = unit.y + dy;
  if (!TB.inBounds(nx, ny)) return false;
  if (!TB.terrainAt(state, nx, ny).passable) return false;
  if (TB.unitAt(state, nx, ny)) return false;
  unit.x = nx; unit.y = ny;
  return true;
};

/* Resolve one attack including the class ability rider:
   Harpooner drags, Netter roots, Lantern flares (bonus vs rooted),
   Tidecaller pushes with surf. Returns a log line for the battle feed. */
TB.resolveAttack = function resolveAttack(state, attacker, target) {
  let dmg = TB.previewDamage(state, attacker, target);
  if (attacker.cls === 'lantern' && target.rooted > 0) dmg += 2;
  TB.applyDamage(state, target, dmg, attacker.name);
  TB.playTone(state, attacker.range > 1 ? 880 : 220, 0.12, 'triangle', 0.06);
  let note = attacker.name + ' hits ' + target.name + ' for ' + dmg + '.';
  if (target.alive && attacker.cls === 'netter') {
    target.rooted = 2;
    note += ' ' + target.name + ' is ROOTED.';
    TB.spawnFloater(state, target.x, target.y, 'ROOTED', '#c9f27f');
  }
  if (target.alive && attacker.cls === 'harpooner') {
    const dx = Math.sign(attacker.x - target.x);
    const dy = dx === 0 ? Math.sign(attacker.y - target.y) : 0;
    if (TB.shoveUnit(state, target, dx, dy)) note += ' Dragged closer!';
  }
  if (target.alive && attacker.cls === 'tidecaller') {
    const dx = Math.sign(target.x - attacker.x);
    const dy = dx === 0 ? Math.sign(target.y - attacker.y) : 0;
    if (TB.shoveUnit(state, target, dx, dy)) {
      note += ' Pushed back by surf!';
      if (TB.isFlooded(state, target.x, target.y)) {
        TB.applyDamage(state, target, 2, 'the flood');
        note += ' The flood bites for 2.';
      }
    }
  }
  attacker.acted = true;
  TB.logEvent(state, note);
  return note;
};

/* Tidecaller support action: mend an ally in range instead of attacking. */
TB.resolveMend = function resolveMend(state, healer, ally) {
  const healed = TB.healUnit(state, ally, 6);
  healer.acted = true;
  TB.playTone(state, 660, 0.18, 'sine', 0.05);
  TB.logEvent(state, healer.name + ' mends ' + ally.name + ' for ' + healed + '.');
  return healed;
};

TB.resetPhaseFlags = function resetPhaseFlags(state, faction) {
  for (const u of state.units) {
    if (u.faction !== faction) continue;
    u.moved = false;
    u.acted = false;
    if (u.rooted > 0) u.rooted -= 1;
  }
};

TB.checkBattleEnd = function checkBattleEnd(state) {
  if (state.phase === 'victory' || state.phase === 'defeat') return state.phase;
  if (TB.livingOf(state, 'enemy').length === 0) {
    state.phase = 'victory';
    state.banner = { text: 'VICTORY — THE ISLAND HOLDS', until: state.now + 4000 };
    TB.playTone(state, 784, 0.4, 'triangle', 0.07);
  } else if (TB.livingOf(state, 'player').length === 0) {
    state.phase = 'defeat';
    state.banner = { text: 'THE TIDE TAKES THE SQUAD', until: state.now + 4000 };
    TB.playTone(state, 110, 0.5, 'sawtooth', 0.06);
  }
  return state.phase;
};
