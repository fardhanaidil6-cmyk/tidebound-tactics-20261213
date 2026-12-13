'use strict';
/* Tidebound Tactics — ai.js
   Enemy phase brain. Each raider scores every tile it can reach by:
   can it hit someone, how hard, does it finish a wounded foe, is the
   tile cover / high ground, and will the flood drown it there. */

TB.scoreAiDestination = function scoreAiDestination(state, unit, x, y) {
  const ghost = Object.assign({}, unit, { x, y });
  let score = 0;
  const foes = TB.livingOf(state, 'player');
  let nearest = 99;
  for (const foe of foes) {
    nearest = Math.min(nearest, TB.manhattan(x, y, foe.x, foe.y));
    if (TB.canAttack(state, ghost, foe)) {
      const dmg = TB.previewDamage(state, ghost, foe);
      score += 40 + dmg * 6;
      if (dmg >= foe.hp) score += 120;              // take the kill
      if (unit.cls === 'netter' && foe.rooted === 0) score += 18;
      if (unit.cls === 'lantern' && foe.rooted > 0) score += 16;
    }
  }
  if (unit.cls === 'tidecaller') {
    for (const ally of TB.livingOf(state, 'enemy')) {
      if (ally !== unit && ally.hp <= ally.maxHp - 5 &&
          TB.manhattan(x, y, ally.x, ally.y) <= 2) score += 55;
    }
  }
  score -= nearest * 3;                              // close the distance
  const ground = TB.terrainAt(state, x, y);
  score += ground.cover * 7 + ground.defence * 6;    // hug cover / reef
  if (ground.height >= 2 && unit.range > 1) score += 14; // dune = +range
  const danger = TB.tideDangerAt(state, x, y);
  if (danger === 2) score -= 90;                     // never end drowning
  if (danger === 1) score -= 65;                     // nor about to drown
  if (unit.range > 1 && nearest <= 1) score -= 20;   // ranged keeps space
  return score;
};

TB.chooseAiMove = function chooseAiMove(state, unit) {
  const reachable = TB.reachableTiles(state, unit);
  let best = { x: unit.x, y: unit.y };
  let bestScore = TB.scoreAiDestination(state, unit, unit.x, unit.y);
  for (const node of reachable.values()) {
    const s = TB.scoreAiDestination(state, unit, node.x, node.y) - node.cost * 0.4;
    if (s > bestScore) { bestScore = s; best = { x: node.x, y: node.y }; }
  }
  return { dest: best, reachable };
};

TB.chooseAiTarget = function chooseAiTarget(state, unit) {
  if (unit.cls === 'tidecaller') {
    const hurt = TB.livingOf(state, 'enemy')
      .filter((a) => a !== unit && a.hp <= a.maxHp - 5 &&
        TB.manhattan(unit.x, unit.y, a.x, a.y) <= 2)
      .sort((a, b) => a.hp - b.hp)[0];
    if (hurt) return { kind: 'mend', target: hurt };
  }
  const targets = TB.livingOf(state, 'player')
    .filter((foe) => TB.canAttack(state, unit, foe))
    .sort((a, b) => {
      const da = TB.previewDamage(state, unit, a);
      const db = TB.previewDamage(state, unit, b);
      const killA = da >= a.hp ? 100 : 0;
      const killB = db >= b.hp ? 100 : 0;
      return (killB + db) - (killA + da);
    });
  return targets.length ? { kind: 'attack', target: targets[0] } : null;
};

/* Plan the whole enemy phase up front (move + action per raider) so the
   main loop can animate it step by step instead of teleporting. */
TB.planEnemyPhase = function planEnemyPhase(state) {
  return TB.turnOrder(state)
    .filter((u) => u.faction === 'enemy')
    .map((unit) => ({ unit }));
};

/* Execute one raider's activation: move along its path, then strike.
   Movement is instant in state; drawX/drawY tween in the renderer. */
TB.executeAiActivation = function executeAiActivation(state, unit) {
  if (!unit.alive) return;
  const { dest } = TB.chooseAiMove(state, unit);
  unit.x = dest.x; unit.y = dest.y;
  unit.moved = true;
  const choice = TB.chooseAiTarget(state, unit);
  if (choice && choice.kind === 'mend') TB.resolveMend(state, unit, choice.target);
  else if (choice) TB.resolveAttack(state, unit, choice.target);
  else TB.logEvent(state, unit.name + ' advances through the shallows.');
  TB.checkBattleEnd(state);
};
