'use strict';
/* Tidebound Tactics — main.js
   Battle state machine: player phase -> enemy AI phase -> tide clock,
   across a 3-map campaign. Also stages the four screenshot scenes
   (#shot1..#shot4) as real game states for the dossier cover set. */

TB.newBattle = function newBattle(mapIndex) {
  const state = {
    mapIndex, map: TB.MAPS[mapIndex], units: [], selected: null,
    reachable: new Map(), hover: null, phase: 'player', round: 1,
    floodIn: 2, floodActive: false, log: [], floaters: [], particles: [],
    banner: null, now: 0, muted: false, shotMode: false, audioCtx: null,
    enemyQueue: [], enemyTimer: 0,
  };
  state.units = TB.buildSquads(state);
  TB.selectUnit(state, state.units[0]);
  TB.logEvent(state, state.map.name + ' — your move. Flood in 2 rounds.');
  return state;
};

TB.endPlayerTurn = function endPlayerTurn(state) {
  if (state.phase === 'victory') {
    const next = state.mapIndex < 2 ? state.mapIndex + 1 : 0;
    Object.assign(state, TB.newBattle(next));
    state.banner = { text: state.map.name.toUpperCase(), until: state.now + 1800 };
    return;
  }
  if (state.phase === 'defeat') {
    const retry = state.mapIndex;
    Object.assign(state, TB.newBattle(retry));
    return;
  }
  if (state.phase !== 'player') return;
  state.phase = 'enemy';
  state.selected = null;
  state.reachable = new Map();
  TB.resetPhaseFlags(state, 'enemy');
  state.enemyQueue = TB.planEnemyPhase(state);
  state.enemyTimer = state.now + 450;
  state.banner = { text: 'ENEMY TURN', until: state.now + 900 };
  TB.playTone(state, 196, 0.16, 'triangle', 0.05);
};

TB.tickEnemyPhase = function tickEnemyPhase(state) {
  if (state.phase !== 'enemy' || state.now < state.enemyTimer) return;
  const next = state.enemyQueue.shift();
  if (next) {
    TB.selectUnit(state, next.unit);
    TB.executeAiActivation(state, next.unit);
    state.enemyTimer = state.now + 620;
    return;
  }
  if (state.phase === 'victory' || state.phase === 'defeat') return;
  TB.advanceTideClock(state);
  if (state.phase === 'victory' || state.phase === 'defeat') return;
  state.round += 1;
  state.phase = 'player';
  TB.resetPhaseFlags(state, 'player');
  const first = TB.livingOf(state, 'player')[0];
  if (first) TB.selectUnit(state, first);
  if (!state.banner || state.now > state.banner.until) {
    state.banner = { text: 'YOUR TURN — ROUND ' + state.round, until: state.now + 1100 };
  }
  TB.logEvent(state, 'Round ' + state.round + '. ' + TB.tideLabel(state) + '.');
};

/* ---- Screenshot staging: real states, posed mid-battle ---- */
function poseUnit(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (typeof hp === 'number') unit.hp = hp;
  return unit;
}

TB.stageShot1 = function stageShot1(state) {
  /* Cover: mid-battle on Saltflat Ambush, Mara selected on the dune,
     blue move tiles + red harpoon range both painted, FLOOD IN 2. */
  Object.assign(state, TB.newBattle(0));
  state.round = 3; state.floodIn = 2;
  poseUnit(state, 'Mara', 4, 4, 17);
  poseUnit(state, 'Joss', 3, 3, 16);
  poseUnit(state, 'Priya', 6, 4, 14);
  poseUnit(state, 'Sef', 4, 6, 12);
  const bram = poseUnit(state, 'Bram', 2, 5, 20);
  if (bram) bram.rooted = 1;
  poseUnit(state, 'Gaff', 5, 4, 15);
  poseUnit(state, 'Kelp', 8, 4, 11);
  poseUnit(state, 'Ember', 8, 2, 14);
  poseUnit(state, 'Rook', 7, 5, 19);
  poseUnit(state, 'Mael', 9, 3, 13);
  const mara = state.units.find((u) => u.name === 'Mara');
  TB.selectUnit(state, mara);
  state.log = [
    'Round 3. FLOOD IN 2.',
    'Mara can drag Gaff off the dune — red tile!',
    'Kelp roots Bram — he cannot move.',
    'Priya covers the flank, flare ready.',
  ];
  TB.spawnFloater(state, 5, 4, '-7', '#ffdf6b');
};

TB.stageShot2 = function stageShot2(state) {
  /* The flood standing on the causeway: drowned low tiles, damage
     numbers over the caught, banner up, squad holding high ground. */
  Object.assign(state, TB.newBattle(1));
  state.round = 4; state.floodActive = true; state.floodIn = 0;
  poseUnit(state, 'Mara', 4, 3, 18);
  poseUnit(state, 'Joss', 3, 4, 12);
  poseUnit(state, 'Priya', 5, 5, 14);
  poseUnit(state, 'Sef', 4, 6, 15);
  poseUnit(state, 'Bram', 6, 4, 9);
  poseUnit(state, 'Gaff', 8, 3, 8);
  poseUnit(state, 'Ember', 7, 2, 10);
  poseUnit(state, 'Kelp', 7, 4, 7);
  poseUnit(state, 'Mael', 9, 4, 15);
  poseUnit(state, 'Rook', 8, 5, 16);
  poseUnit(state, 'Cinder', 9, 1, 14);
  const mara = state.units.find((u) => u.name === 'Mara');
  TB.selectUnit(state, mara);
  state.banner = { text: 'THE FLOOD RISES!', until: state.now + 60000 };
  state.log = [
    'Flood! Bram and Kelp caught in low ground (-4).',
    'Sef mends Joss for 6.',
    'High ground wins: dunes, palms, reef.',
  ];
  TB.spawnFloater(state, 6, 4, '-4', '#bfefff');
  TB.spawnFloater(state, 7, 4, '-4', '#bfefff');
  TB.spawnSplash(state, 6, 4, '#bfefff');
  TB.spawnSplash(state, 7, 4, '#bfefff');
};

TB.stageShot3 = function stageShot3(state) {
  /* Victory on map 1: squad standing, overlay up, campaign pip lit. */
  Object.assign(state, TB.newBattle(0));
  state.round = 6; state.floodIn = 1;
  poseUnit(state, 'Mara', 6, 6, 11);
  poseUnit(state, 'Joss', 5, 6, 9);
  poseUnit(state, 'Priya', 4, 6, 14);
  poseUnit(state, 'Sef', 3, 6, 13);
  poseUnit(state, 'Bram', 7, 6, 6);
  for (const u of state.units) if (u.faction === 'enemy') { u.alive = false; u.hp = 0; }
  state.phase = 'victory';
  TB.selectUnit(state, state.units.find((u) => u.name === 'Mara'));
  state.reachable = new Map();
  state.log = ['Ember is down (Priya).', 'All 5 Reef Raiders defeated.', 'Map 1 cleared in 6 rounds.'];
};

TB.stageShot4 = function stageShot4(state) {
  /* Map 3 at dusk: reef + rock terrain, Tidecaller selected with a
     push lined up, flood warning shimmer on the low tiles. */
  Object.assign(state, TB.newBattle(2));
  state.round = 5; state.floodIn = 1;
  poseUnit(state, 'Mara', 4, 4, 19);
  poseUnit(state, 'Joss', 3, 5, 13);
  poseUnit(state, 'Priya', 2, 4, 12);
  poseUnit(state, 'Sef', 5, 4, 15);
  poseUnit(state, 'Bram', 2, 6, 22);
  poseUnit(state, 'Kelp', 7, 4, 10);
  poseUnit(state, 'Gaff', 8, 3, 17);
  poseUnit(state, 'Ember', 8, 5, 14);
  poseUnit(state, 'Mael', 9, 4, 12);
  poseUnit(state, 'Rook', 7, 6, 20);
  poseUnit(state, 'Cinder', 9, 2, 9);
  poseUnit(state, 'Mire', 10, 5, 16);
  const sef = state.units.find((u) => u.name === 'Sef');
  TB.selectUnit(state, sef);
  state.log = [
    'Round 5. FLOOD IN 1 — low tiles shimmer.',
    'Sef can push Kelp into the shallows.',
    'Priya covers from the reef, flare ready.',
  ];
};

TB.bootGame = function bootGame() {
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const state = TB.newBattle(0);
  const hash = (window.location.hash || '').toLowerCase();
  const shots = { '#shot1': TB.stageShot1, '#shot2': TB.stageShot2,
    '#shot3': TB.stageShot3, '#shot4': TB.stageShot4 };
  if (shots[hash]) {
    state.shotMode = true;
    state.now = 1000;
    shots[hash](state);
    state.shotMode = true;
    state.now = 1000;
    for (const f of state.floaters) f.born = 850;
    for (const p of state.particles) p.born = 900;
    if (state.banner) state.banner.until = 60000;
  }
  TB.attachInput(canvas, state, {
    onEndTurn: () => TB.endPlayerTurn(state),
    onJumpMap: (i) => { if (!state.shotMode) Object.assign(state, TB.newBattle(i)); },
  });
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(80, t - last);
    last = t;
    if (!state.shotMode) {
      state.now += dt;
      TB.tickEnemyPhase(state);
      TB.updateEffects(state, dt);
    }
    TB.drawScene(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return state;
};

window.addEventListener('DOMContentLoaded', TB.bootGame);
