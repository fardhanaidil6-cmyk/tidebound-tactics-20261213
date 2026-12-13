'use strict';
/* Tidebound Tactics — input.js
   Mouse + keyboard command layer: select a unit, click a blue tile to
   move, click a red enemy to attack, click a hurt ally with the
   Tidecaller to mend. Enter ends the turn, Tab cycles the squad. */

TB.tileFromPointer = function tileFromPointer(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (1280 / rect.width);
  const py = (event.clientY - rect.top) * (800 / rect.height);
  return {
    px, py,
    x: Math.floor((px - TB.BOARD_X) / TB.TILE),
    y: Math.floor((py - TB.BOARD_Y) / TB.TILE),
  };
};

TB.selectUnit = function selectUnit(state, unit) {
  state.selected = unit;
  state.reachable = unit && !unit.moved && unit.faction === 'player'
    ? TB.reachableTiles(state, unit) : new Map();
};

TB.cycleSelection = function cycleSelection(state) {
  const ready = TB.livingOf(state, 'player').filter((u) => !u.acted);
  if (!ready.length) return;
  const idx = ready.indexOf(state.selected);
  TB.selectUnit(state, ready[(idx + 1) % ready.length]);
  TB.playTone(state, 520, 0.06, 'sine', 0.03);
};

TB.handleBoardClick = function handleBoardClick(state, x, y) {
  if (state.phase !== 'player' || !TB.inBounds(x, y)) return;
  const clicked = TB.unitAt(state, x, y);
  const sel = state.selected;
  if (sel && sel.faction === 'player' && !sel.acted && clicked && clicked !== sel) {
    if (clicked.faction === 'enemy' && TB.canAttack(state, sel, clicked)) {
      TB.resolveAttack(state, sel, clicked);
      TB.afterPlayerAction(state);
      return;
    }
    if (clicked.faction === 'player' && sel.cls === 'tidecaller' &&
        clicked.hp < clicked.maxHp &&
        TB.manhattan(sel.x, sel.y, clicked.x, clicked.y) <= 2) {
      TB.resolveMend(state, sel, clicked);
      TB.afterPlayerAction(state);
      return;
    }
  }
  if (clicked && clicked.faction === 'player') {
    TB.selectUnit(state, clicked);
    TB.playTone(state, 620, 0.06, 'sine', 0.03);
    return;
  }
  if (sel && sel.faction === 'player' && !sel.moved && state.reachable.has(TB.key(x, y))) {
    sel.x = x; sel.y = y; sel.moved = true;
    TB.playTone(state, 340, 0.09, 'triangle', 0.04);
    TB.spawnSplash(state, x, y, '#e8c98a');
    TB.logEvent(state, sel.name + ' moves to ' + TB.terrainAt(state, x, y).name + '.');
    state.reachable = new Map();
    if (TB.tideDangerAt(state, x, y) === 1) {
      TB.logEvent(state, 'Careful: ' + sel.name + ' stands where the flood lands next round!');
    }
    return;
  }
  if (clicked && clicked.faction === 'enemy') TB.selectUnit(state, clicked);
};

TB.afterPlayerAction = function afterPlayerAction(state) {
  TB.checkBattleEnd(state);
  if (state.phase !== 'player') return;
  const next = TB.livingOf(state, 'player').find((u) => !u.acted);
  if (next) TB.selectUnit(state, next);
  else {
    state.selected = null;
    state.reachable = new Map();
    TB.logEvent(state, 'Squad spent — press END TURN.');
  }
};

TB.attachInput = function attachInput(canvas, state, hooks) {
  canvas.addEventListener('click', (event) => {
    const p = TB.tileFromPointer(canvas, event);
    const r = TB.END_TURN_RECT;
    if (p.px >= r.x && p.px <= r.x + r.w && p.py >= r.y && p.py <= r.y + r.h) {
      hooks.onEndTurn();
      return;
    }
    TB.handleBoardClick(state, p.x, p.y);
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = TB.tileFromPointer(canvas, event);
    state.hover = TB.inBounds(p.x, p.y) ? { x: p.x, y: p.y } : null;
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); hooks.onEndTurn(); }
    else if (event.key === 'Tab' || event.key === 'n' || event.key === 'N') { event.preventDefault(); TB.cycleSelection(state); }
    else if (event.key === 'm' || event.key === 'M') state.muted = !state.muted;
    else if (event.key === '1' || event.key === '2' || event.key === '3') {
      hooks.onJumpMap(Number(event.key) - 1);
    } else if (event.key === 'Escape') TB.selectUnit(state, null);
  });
};
