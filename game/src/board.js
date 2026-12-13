'use strict';
/* Tidebound Tactics — board.js
   The tidal island: terrain grid, three campaign maps, movement costs,
   cover / height rules and pathfinding for both factions. */

const TB = window.TB || (window.TB = {});

TB.COLS = 11;
TB.ROWS = 8;
TB.TILE = 68;
TB.BOARD_X = 26;
TB.BOARD_Y = 122;

/* Terrain legend (one char per tile in the map strings below):
   .  wet sand      height 0, floods first, no cover
   ,  dry sand      height 1, safe from the first flood
   ^  dune crest    height 2, +1 range for ranged, cover vs ranged
   p  palm grove    height 1, cover: -2 damage taken, move cost 2
   #  basalt rock   height 3, impassable, blocks line of sight
   ~  shallows      height 0, move cost 2, floods first
   r  reef          height 1, +1 defence, move cost 2
   W  deep channel  impassable, never floods (it already is the sea) */
TB.TERRAIN = {
  '.': { name: 'Wet Sand',    height: 0, cost: 1, cover: 0, defence: 0, passable: true,  blocksSight: false },
  ',': { name: 'Dry Sand',    height: 1, cost: 1, cover: 0, defence: 0, passable: true,  blocksSight: false },
  '^': { name: 'Dune Crest',  height: 2, cost: 2, cover: 1, defence: 0, passable: true,  blocksSight: false },
  'p': { name: 'Palm Grove',  height: 1, cost: 2, cover: 2, defence: 0, passable: true,  blocksSight: false },
  '#': { name: 'Basalt Rock', height: 3, cost: 99, cover: 0, defence: 0, passable: false, blocksSight: true },
  '~': { name: 'Shallows',    height: 0, cost: 2, cover: 0, defence: 0, passable: true,  blocksSight: false },
  'r': { name: 'Reef',        height: 1, cost: 2, cover: 0, defence: 1, passable: true,  blocksSight: false },
  'W': { name: 'Deep Channel', height: 0, cost: 99, cover: 0, defence: 0, passable: false, blocksSight: false },
};

TB.MAPS = [
  {
    name: 'Map 1 · Saltflat Ambush',
    objective: 'Defeat all 5 Reef Raiders. Hold the dunes when the flood lands.',
    rows: [
      '..,,^^,,...',
      '.p.,..#.,p.',
      '..~~,,,.~~.',
      ',,~~.pp.,,,',
      '..,,^^,,r..',
      '.r.,..#.,r.',
      '..~~,,,,~~.',
      ',,,,^^,,,,,',
    ],
    playerSpawns: [[1, 6], [2, 7], [0, 5], [3, 6], [1, 4]],
    enemySpawns: [[9, 1], [8, 2], [10, 3], [7, 1], [9, 4]],
  },
  {
    name: 'Map 2 · The Drowned Causeway',
    objective: 'Cross the causeway and defeat all 6 Channel Wardens.',
    rows: [
      'WW,,^^,,WW.',
      'W.,p..#,.W,',
      '..~~,,~~...',
      ',,r,pp,r,,,',
      '..~~,,~~..#',
      '.p.,^^.,p..',
      'W.,,~~,,.W,',
      'WW,,,,,,WW.',
    ],
    playerSpawns: [[1, 6], [2, 7], [0, 4], [3, 5], [1, 3]],
    enemySpawns: [[9, 1], [8, 2], [10, 4], [7, 0], [9, 5], [6, 1]],
  },
  {
    name: 'Map 3 · Lantern Reef at Dusk',
    objective: 'Hold the high reef: defeat all 7 Storm Corsairs.',
    rows: [
      '^,..,##,.,^',
      ',p,~~,,~~,p',
      '..r,^^,r...',
      '~,,p##p,,~~',
      '..r,^^,r.,.',
      ',p,~~,,~~p,',
      '^,..,##,.,^',
      ',,,,^^,,,,,',
    ],
    playerSpawns: [[1, 6], [2, 7], [0, 5], [3, 6], [1, 4]],
    enemySpawns: [[9, 1], [8, 2], [10, 3], [7, 1], [9, 5], [6, 0], [10, 6]],
  },
];

TB.key = function tileKey(x, y) { return x + ',' + y; };
TB.inBounds = function inBounds(x, y) { return x >= 0 && y >= 0 && x < TB.COLS && y < TB.ROWS; };
TB.manhattan = function manhattan(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); };

TB.terrainAt = function terrainAt(state, x, y) {
  if (!TB.inBounds(x, y)) return TB.TERRAIN.W;
  return TB.TERRAIN[state.map.rows[y][x]] || TB.TERRAIN['.'];
};

TB.terrainCharAt = function terrainCharAt(state, x, y) {
  return TB.inBounds(x, y) ? state.map.rows[y][x] : 'W';
};

TB.unitAt = function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
};

/* A tile is drowned while the flood stands on it: height-0 ground under
   the risen tide. Units caught there take damage (see tide.js) and the
   tile costs extra to wade through until the water recedes. */
TB.isFlooded = function isFlooded(state, x, y) {
  return state.floodActive && TB.terrainAt(state, x, y).height === 0 &&
    TB.terrainCharAt(state, x, y) !== 'W';
};

TB.moveCostInto = function moveCostInto(state, x, y) {
  const t = TB.terrainAt(state, x, y);
  if (!t.passable) return 99;
  return t.cost + (TB.isFlooded(state, x, y) ? 1 : 0);
};

/* Dijkstra flood-fill of every tile a unit can reach this turn.
   Returns a Map of "x,y" -> {x, y, cost, parent} so the caller can both
   paint the blue move highlights and rebuild the walked path. */
TB.reachableTiles = function reachableTiles(state, unit) {
  const budget = unit.move + (unit.rooted > 0 ? -99 : 0);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, parent: null };
  best.set(TB.key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!TB.inBounds(nx, ny)) continue;
      const occupant = TB.unitAt(state, nx, ny);
      if (occupant && occupant.faction !== unit.faction) continue;
      const step = TB.moveCostInto(state, nx, ny);
      const total = cur.cost + step;
      if (total > budget) continue;
      const k = TB.key(nx, ny);
      if (!best.has(k) || total < best.get(k).cost) {
        const node = { x: nx, y: ny, cost: total, parent: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  for (const [k, node] of [...best]) {
    const occupant = TB.unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
};

TB.pathTo = function pathTo(reachable, x, y) {
  let node = reachable.get(TB.key(x, y));
  if (!node) return [];
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.parent; }
  return path;
};

/* Line of sight: basalt rocks between shooter and target block the shot.
   Sampled along the grid line so diagonal shots feel fair. */
TB.hasLineOfSight = function hasLineOfSight(state, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(ax + (bx - ax) * i / steps);
    const y = Math.round(ay + (by - ay) * i / steps);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    if (TB.terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
};

/* Effective weapon range: standing on a dune crest extends ranged
   classes by one tile — high ground is worth fighting the tide for. */
TB.effectiveRange = function effectiveRange(state, unit) {
  const high = TB.terrainAt(state, unit.x, unit.y).height >= 2;
  return unit.range + (high && unit.range > 1 ? 1 : 0);
};

/* Every tile the unit could strike from where it stands (red highlights),
   honouring range, minimum range and line of sight. */
TB.attackTiles = function attackTiles(state, unit) {
  const tiles = [];
  const range = TB.effectiveRange(state, unit);
  for (let y = 0; y < TB.ROWS; y++) {
    for (let x = 0; x < TB.COLS; x++) {
      const d = TB.manhattan(unit.x, unit.y, x, y);
      if (d === 0 || d > range || d < unit.minRange) continue;
      if (!TB.hasLineOfSight(state, unit.x, unit.y, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
};

TB.canAttack = function canAttack(state, attacker, target) {
  const d = TB.manhattan(attacker.x, attacker.y, target.x, target.y);
  return d >= attacker.minRange && d <= TB.effectiveRange(state, attacker) &&
    TB.hasLineOfSight(state, attacker.x, attacker.y, target.x, target.y);
};

/* Damage preview with terrain folded in: palm cover blunts ranged fire,
   reef footing hardens a defender, height advantage adds sting. */
TB.previewDamage = function previewDamage(state, attacker, target) {
  const atkGround = TB.terrainAt(state, attacker.x, attacker.y);
  const defGround = TB.terrainAt(state, target.x, target.y);
  let dmg = attacker.damage;
  if (atkGround.height > defGround.height) dmg += 1;
  if (attacker.range > 1) dmg -= defGround.cover;
  dmg -= defGround.defence;
  return Math.max(1, dmg);
};
