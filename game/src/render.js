'use strict';
/* Tidebound Tactics — render.js
   All canvas painting: the tidal island, drawn unit figures per class,
   move/attack highlights, HP bars, tide clock, turn-order strip,
   objective panel, battle log and victory/defeat overlays. */

TB.PALETTE = {
  seaDeep: '#06222d', sea: '#0a3a4a', foam: '#bfefff',
  wetSand: '#c9a86a', drySand: '#e8c98a', dune: '#f2dcab',
  palm: '#2e7d5b', rock: '#4a4a58', shallow: '#2e8fa3', reef: '#8a6f8e',
  player: '#0e7c86', playerTrim: '#ffd166', enemy: '#b23a48', enemyTrim: '#2b2b3a',
  ink: '#10222b', parchment: '#f4e3bb', blue: 'rgba(64,156,255,0.62)',
  red: 'rgba(255,64,64,0.34)',
};

function tilePx(x) { return TB.BOARD_X + x * TB.TILE; }
function tilePy(y) { return TB.BOARD_Y + y * TB.TILE; }
function seeded(n) { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }

TB.drawScene = function drawScene(ctx, state) {
  ctx.fillStyle = TB.PALETTE.seaDeep;
  ctx.fillRect(0, 0, 1280, 800);
  TB.drawSeaBackdrop(ctx, state);
  TB.drawHeader(ctx, state);
  TB.drawBoard(ctx, state);
  TB.drawHighlights(ctx, state);
  const sorted = state.units.filter((u) => u.alive)
    .slice().sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) TB.drawUnit(ctx, state, unit);
  TB.drawParticles(ctx, state);
  TB.drawFloaters(ctx, state);
  TB.drawSidePanel(ctx, state);
  TB.drawFooter(ctx, state);
  if (state.banner && state.now < state.banner.until) TB.drawBanner(ctx, state);
  if (state.phase === 'victory' || state.phase === 'defeat') TB.drawEndOverlay(ctx, state);
};

TB.drawSeaBackdrop = function drawSeaBackdrop(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#0a3444'); g.addColorStop(0.55, '#06222d'); g.addColorStop(1, '#04161d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  ctx.strokeStyle = 'rgba(127,231,220,0.16)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 18 + seeded(i * 3) * 764;
    const x = seeded(i * 7) * 1240;
    const w = 26 + seeded(i * 11) * 46;
    const drift = Math.sin(state.now / 900 + i) * 6;
    ctx.beginPath();
    ctx.arc(x + drift, y, w / 2, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  /* moon + reflection, top right corner of the night sea */
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath(); ctx.arc(1218, 52, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(10,52,68,0.85)';
  ctx.beginPath(); ctx.arc(1206, 44, 20, 0, Math.PI * 2); ctx.fill();
};

TB.drawHeader = function drawHeader(ctx, state) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('TIDEBOUND TACTICS', 26, 44);
  ctx.fillStyle = '#cfe8e2';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('Every 3rd round the sea drowns the low tiles — fight for high ground, or swim.', 28, 70);
  /* tide clock pill */
  const label = TB.tideLabel(state);
  ctx.font = 'bold 21px Georgia, serif';
  const w = ctx.measureText(label).width + 92;
  const x = 774 - w;
  ctx.fillStyle = state.floodActive ? '#b23a48' : (state.floodIn <= 1 ? '#d97b29' : '#0e7c86');
  roundRect(ctx, x, 16, w, 42, 21); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  drawWaveGlyph(ctx, x + 26, 37, '#ffffff');
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 48, 44);
  /* round + phase */
  ctx.fillStyle = '#cfe8e2'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'right';
  const phaseText = state.phase === 'player' ? 'YOUR TURN'
    : state.phase === 'enemy' ? 'ENEMY TURN'
    : state.phase === 'victory' ? 'VICTORY' : 'DEFEAT';
  state.phaseLabel = phaseText;
  TB.drawTurnOrderStrip(ctx, state);
};

function drawWaveGlyph(ctx, cx, cy, color) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const dy of [-6, 3]) {
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy + dy);
    ctx.quadraticCurveTo(cx - 6, cy + dy - 7, cx, cy + dy);
    ctx.quadraticCurveTo(cx + 6, cy + dy + 7, cx + 13, cy + dy);
    ctx.stroke();
  }
  ctx.restore();
}

TB.drawTurnOrderStrip = function drawTurnOrderStrip(ctx, state) {
  const order = TB.turnOrder(state);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc6bd'; ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('TURN ORDER', 26, 104);
  order.forEach((unit, i) => {
    const x = 118 + i * 52, y = 88;
    const isSel = state.selected === unit;
    ctx.fillStyle = unit.faction === 'player' ? TB.PALETTE.player : TB.PALETTE.enemy;
    roundRect(ctx, x, y, 46, 26, 7); ctx.fill();
    ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(255,209,102,0.65)';
    ctx.lineWidth = isSel ? 3 : 1.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(TB.CLASSES[unit.cls].glyph + ' ' + unit.speed, x + 23, y + 18);
    if (unit.acted && unit.faction === 'player') {
      ctx.fillStyle = 'rgba(4,22,29,0.55)'; roundRect(ctx, x, y, 46, 26, 7); ctx.fill();
    }
  });
  ctx.textAlign = 'left';
};

TB.drawBoard = function drawBoard(ctx, state) {
  /* island slab with a foam edge */
  ctx.fillStyle = '#08303f';
  roundRect(ctx, TB.BOARD_X - 12, TB.BOARD_Y - 12, TB.COLS * TB.TILE + 24, TB.ROWS * TB.TILE + 24, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(191,239,255,0.75)'; ctx.lineWidth = 3; ctx.stroke();
  for (let y = 0; y < TB.ROWS; y++) {
    for (let x = 0; x < TB.COLS; x++) TB.drawTile(ctx, state, x, y);
  }
  ctx.strokeStyle = 'rgba(16,34,43,0.35)'; ctx.lineWidth = 1;
  for (let x = 0; x <= TB.COLS; x++) {
    ctx.beginPath(); ctx.moveTo(tilePx(x), tilePy(0)); ctx.lineTo(tilePx(x), tilePy(TB.ROWS)); ctx.stroke();
  }
  for (let y = 0; y <= TB.ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(tilePx(0), tilePy(y)); ctx.lineTo(tilePx(TB.COLS), tilePy(y)); ctx.stroke();
  }
};

TB.drawTile = function drawTile(ctx, state, x, y) {
  const ch = TB.terrainCharAt(state, x, y);
  const px = tilePx(x), py = tilePy(y), s = TB.TILE;
  const jitter = seeded(x * 31 + y * 57) * 10 - 5;
  const base = { '.': '#c9a86a', ',': '#e8c98a', '^': '#f2dcab', p: '#dcc084',
    '#': '#565664', '~': '#2e8fa3', r: '#a8899e', W: '#0a4a63' }[ch];
  ctx.fillStyle = shade(base, jitter);
  ctx.fillRect(px, py, s, s);
  if (ch === '.' || ch === ',') {
    ctx.fillStyle = 'rgba(120,90,40,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + seeded(x * 9 + y * 4 + i) * 52, py + 8 + seeded(y * 9 + x + i * 3) * 52, 1.8, 0, 7);
      ctx.fill();
    }
  }
  if (ch === '^') {
    ctx.strokeStyle = 'rgba(160,120,50,0.8)'; ctx.lineWidth = 3;
    for (const dy of [20, 34, 48]) {
      ctx.beginPath(); ctx.arc(px + s / 2, py + dy + 12, 22, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    }
    ctx.fillStyle = '#8a6a2a'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('+RANGE', px + s / 2, py + 16);
  }
  if (ch === 'p') drawPalm(ctx, px + s / 2, py + s - 8, seeded(x + y * 13));
  if (ch === '#') drawBasalt(ctx, px, py, s, seeded(x * 3 + y));
  if (ch === 'r') {
    ctx.fillStyle = '#c98bb0';
    for (let i = 0; i < 4; i++) {
      const rx = px + 12 + seeded(x + i * 7 + y) * 44, ry = py + 14 + seeded(y + i * 5) * 40;
      ctx.beginPath(); ctx.arc(rx, ry, 5 + (i % 3) * 2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#5c3a54'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('REEF +DEF', px + s / 2, py + 15);
  }
  if (ch === '~' || ch === 'W') drawWaterLines(ctx, state, px, py, s, x + y);
  if (TB.isFlooded(state, x, y)) {
    ctx.fillStyle = 'rgba(23,120,168,0.78)';
    ctx.fillRect(px, py, s, s);
    drawWaterLines(ctx, state, px, py, s, x * 2 + y);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('DROWNED', px + s / 2, py + 15);
  } else if (state.floodIn === 1 && !state.floodActive &&
             TB.terrainAt(state, x, y).height === 0 && ch !== 'W') {
    const pulse = 0.14 + 0.1 * Math.sin(state.now / 240 + x + y);
    ctx.fillStyle = 'rgba(64,180,255,' + pulse.toFixed(3) + ')';
    ctx.fillRect(px, py, s, s);
  }
};

function drawWaterLines(ctx, state, px, py, s, seedBase) {
  ctx.strokeStyle = 'rgba(191,239,255,0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = py + 16 + i * 18;
    const off = Math.sin(state.now / 500 + seedBase + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(px + 8 + off, yy);
    ctx.quadraticCurveTo(px + 20 + off, yy - 6, px + 32 + off, yy);
    ctx.quadraticCurveTo(px + 44 + off, yy + 6, px + 56 + off, yy);
    ctx.stroke();
  }
}

function drawPalm(ctx, cx, baseY, seed) {
  ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + 6, baseY - 26, cx + 12, baseY - 44); ctx.stroke();
  ctx.strokeStyle = '#2e7d5b'; ctx.lineWidth = 4.5;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.95 + i * 0.38 + seed * 0.2;
    ctx.beginPath(); ctx.moveTo(cx + 12, baseY - 44);
    ctx.quadraticCurveTo(cx + 12 + Math.cos(a) * 20, baseY - 44 + Math.sin(a) * 16 - 6,
      cx + 12 + Math.cos(a) * 30, baseY - 44 + Math.sin(a) * 24 + 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#5c4426';
  ctx.beginPath(); ctx.arc(cx + 8, baseY - 40, 4, 0, 7); ctx.arc(cx + 16, baseY - 39, 4, 0, 7); ctx.fill();
}

function drawBasalt(ctx, px, py, s, seed) {
  ctx.fillStyle = '#3c3c4a';
  ctx.beginPath();
  ctx.moveTo(px + 8, py + s - 6); ctx.lineTo(px + 18, py + 16); ctx.lineTo(px + 34, py + 6);
  ctx.lineTo(px + 50, py + 18); ctx.lineTo(px + s - 8, py + s - 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6a6a7e';
  ctx.beginPath();
  ctx.moveTo(px + 18, py + 16); ctx.lineTo(px + 34, py + 6); ctx.lineTo(px + 40, py + s - 6);
  ctx.lineTo(px + 24, py + s - 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 30, py + 14); ctx.lineTo(px + 36, py + 34); ctx.stroke();
}

TB.drawHighlights = function drawHighlights(ctx, state) {
  const sel = state.selected;
  if (!sel || !sel.alive) return;
  if (sel.faction === 'player' && !sel.moved && state.phase === 'player') {
    for (const node of state.reachable.values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      ctx.fillStyle = TB.PALETTE.blue;
      ctx.fillRect(tilePx(node.x) + 3, tilePy(node.y) + 3, TB.TILE - 6, TB.TILE - 6);
      ctx.strokeStyle = 'rgba(190,225,255,0.95)'; ctx.lineWidth = 2;
      ctx.strokeRect(tilePx(node.x) + 3, tilePy(node.y) + 3, TB.TILE - 6, TB.TILE - 6);
      if (TB.tideDangerAt(state, node.x, node.y) > 0) {
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillText('~!', tilePx(node.x) + TB.TILE / 2, tilePy(node.y) + 20);
      }
    }
  }
  if (!sel.acted && state.phase === 'player') {
    for (const t of TB.attackTiles(state, sel)) {
      const foe = TB.unitAt(state, t.x, t.y);
      ctx.fillStyle = foe && foe.faction !== sel.faction ? 'rgba(255,40,40,0.55)' : TB.PALETTE.red;
      ctx.fillRect(tilePx(t.x) + 13, tilePy(t.y) + 13, TB.TILE - 26, TB.TILE - 26);
      ctx.strokeStyle = 'rgba(255,120,120,0.98)'; ctx.lineWidth = 2.5;
      ctx.strokeRect(tilePx(t.x) + 13, tilePy(t.y) + 13, TB.TILE - 26, TB.TILE - 26);
    }
  }
  /* selection ring + bobbing chevron */
  const cx = tilePx(sel.drawX) + TB.TILE / 2;
  const cy = tilePy(sel.drawY) + TB.TILE - 8;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(cx, cy, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
  const bob = Math.sin(state.now / 260) * 4;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(cx - 10, tilePy(sel.drawY) - 16 + bob);
  ctx.lineTo(cx + 10, tilePy(sel.drawY) - 16 + bob);
  ctx.lineTo(cx, tilePy(sel.drawY) - 4 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#10222b'; ctx.lineWidth = 1.5; ctx.stroke();
};

/* Drawn figure per class: cloak body, head, faction trim and the class
   weapon — harpoon, net, lantern on a pole, or wave staff. Enemies get
   horned hoods and coral cloaks so factions read at a glance. */
TB.drawUnit = function drawUnit(ctx, state, unit) {
  const cx = tilePx(unit.drawX) + TB.TILE / 2;
  const groundY = tilePy(unit.drawY) + TB.TILE - 9;
  const bob = Math.sin(state.now / 420 + unit.bobSeed) * 1.6;
  const playerSide = unit.faction === 'player';
  const cloak = unit.flash > 0.4 ? '#ffffff' : (playerSide ? TB.PALETTE.player : TB.PALETTE.enemy);
  const trim = playerSide ? TB.PALETTE.playerTrim : '#ffd9a0';
  ctx.fillStyle = 'rgba(4,22,29,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, groundY + 3, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
  const topY = groundY - 46 + bob;
  /* cloak */
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 16, groundY); ctx.quadraticCurveTo(cx - 15, topY + 12, cx - 8, topY + 6);
  ctx.lineTo(cx + 8, topY + 6); ctx.quadraticCurveTo(cx + 15, topY + 12, cx + 16, groundY);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(4,22,29,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  /* belt + trim stripe */
  ctx.fillStyle = trim; ctx.fillRect(cx - 12, groundY - 16, 24, 4);
  /* head */
  ctx.fillStyle = playerSide ? '#e8b58a' : '#c98a6a';
  ctx.beginPath(); ctx.arc(cx, topY - 2, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(4,22,29,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  /* eyes */
  ctx.fillStyle = '#10222b';
  ctx.beginPath(); ctx.arc(cx - 3.5, topY - 3, 1.6, 0, 7); ctx.arc(cx + 3.5, topY - 3, 1.6, 0, 7); ctx.fill();
  if (playerSide) {
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(cx, topY - 6, 10.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 12, topY - 8, 24, 3.5);
  } else {
    ctx.fillStyle = TB.PALETTE.enemyTrim;
    ctx.beginPath(); ctx.arc(cx, topY - 5, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 9, topY - 12); ctx.quadraticCurveTo(cx - 17, topY - 20, cx - 14, topY - 27); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 9, topY - 12); ctx.quadraticCurveTo(cx + 17, topY - 20, cx + 14, topY - 27); ctx.stroke();
  }
  drawClassWeapon(ctx, state, unit, cx, topY, groundY);
  if (unit.rooted > 0) {
    ctx.strokeStyle = '#c9f27f'; ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(cx - 16, groundY - 4 + i * 6); ctx.lineTo(cx + 16, groundY - 12 + i * 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 16, groundY - 12 + i * 6); ctx.lineTo(cx + 16, groundY - 4 + i * 6); ctx.stroke();
    }
  }
  TB.drawHpBar(ctx, state, unit, cx, topY - 30);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,22,29,0.8)';
  const label = unit.name + ' · ' + TB.CLASSES[unit.cls].glyph;
  ctx.strokeText(label, cx, groundY + 15);
  ctx.fillText(label, cx, groundY + 15);
};

function drawClassWeapon(ctx, state, unit, cx, topY, groundY) {
  ctx.lineCap = 'round';
  if (unit.cls === 'harpooner') {
    ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 14, groundY - 2); ctx.lineTo(cx + 24, topY - 26); ctx.stroke();
    ctx.fillStyle = '#dfe9ec';
    ctx.beginPath(); ctx.moveTo(cx + 24, topY - 38); ctx.lineTo(cx + 29, topY - 22); ctx.lineTo(cx + 19, topY - 22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + 22, topY - 18); ctx.quadraticCurveTo(cx + 30, topY - 8, cx + 24, topY + 2); ctx.stroke();
  } else if (unit.cls === 'netter') {
    ctx.strokeStyle = 'rgba(240,240,210,0.95)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx + 20, topY + 8, 15, 0, Math.PI * 2); ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(cx + 20 + i * 6, topY - 5); ctx.lineTo(cx + 20 + i * 6, topY + 21); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 7, topY + 8 + i * 6); ctx.lineTo(cx + 33, topY + 8 + i * 6); ctx.stroke();
    }
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath(); ctx.arc(cx + 20, topY - 8, 3.5, 0, 7); ctx.fill();
  } else if (unit.cls === 'lantern') {
    ctx.strokeStyle = '#5c4426'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 12, groundY - 2); ctx.lineTo(cx + 12, topY - 30);
    ctx.lineTo(cx + 24, topY - 30); ctx.stroke();
    const glow = 0.55 + 0.25 * Math.sin(state.now / 300 + unit.bobSeed);
    ctx.fillStyle = 'rgba(255,190,70,' + glow.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(cx + 24, topY - 16, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2c18'; ctx.fillRect(cx + 17, topY - 27, 14, 20);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(cx + 19.5, topY - 24, 9, 14);
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(cx + 24, topY - 17, 3.4, 0, 7); ctx.fill();
  } else if (unit.cls === 'tidecaller') {
    ctx.strokeStyle = '#2e6f8e'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx - 15, groundY - 2); ctx.lineTo(cx - 20, topY - 24); ctx.stroke();
    ctx.strokeStyle = '#7fe7dc'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx - 20, topY - 30, 9, Math.PI * 0.2, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = '#bfefff';
    ctx.beginPath(); ctx.arc(cx - 20, topY - 30, 4.5, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(127,231,220,0.8)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - 29, topY - 14);
    ctx.quadraticCurveTo(cx - 24, topY - 20, cx - 19, topY - 14);
    ctx.quadraticCurveTo(cx - 14, topY - 8, cx - 9, topY - 14); ctx.stroke();
  }
}

TB.drawHpBar = function drawHpBar(ctx, state, unit, cx, y) {
  const w = 46, h = 8, x = cx - w / 2;
  ctx.fillStyle = 'rgba(4,22,29,0.85)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, h + 3, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.28 ? '#ffb84d' : '#ff5252';
  if (frac > 0) { roundRect(ctx, x, y, w * frac, h, 3); ctx.fill(); }
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(unit.hp + '/' + unit.maxHp, cx, y + h - 0.5);
};

TB.drawSidePanel = function drawSidePanel(ctx, state) {
  const x = 800, w = 454;
  ctx.fillStyle = 'rgba(8,42,54,0.92)';
  roundRect(ctx, x, 16, w, 700, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('OBJECTIVE', x + 20, 50);
  ctx.fillStyle = '#eef6f2'; ctx.font = '16px Georgia, serif';
  wrapText(ctx, state.map.objective, x + 20, 76, w - 40, 21);
  ctx.fillStyle = '#9fc6bd'; ctx.font = 'italic 14px Georgia, serif';
  wrapText(ctx, TB.describeTideForHud(state), x + 20, 122, w - 40, 19);
  const foesLeft = TB.livingOf(state, 'enemy').length;
  const squadLeft = TB.livingOf(state, 'player').length;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillStyle = '#7fe7dc'; ctx.fillText('Squad standing: ' + squadLeft + ' / 5', x + 20, 168);
  ctx.fillStyle = '#ff9d8a'; ctx.fillText('Raiders left: ' + foesLeft, x + 248, 168);
  TB.drawSelectedCard(ctx, state, x, w);
  TB.drawClassLegend(ctx, state, x, w);
  TB.drawBattleLog(ctx, state, x, w);
  TB.drawEndTurnButton(ctx, state, x, w);
};

TB.drawSelectedCard = function drawSelectedCard(ctx, state, x, w) {
  const sel = state.selected;
  ctx.fillStyle = 'rgba(244,227,187,0.96)';
  roundRect(ctx, x + 16, 186, w - 32, 132, 12); ctx.fill();
  ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left';
  if (!sel) {
    ctx.fillStyle = '#5c4426'; ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText('Click a teal unit to command it.', x + 34, 250);
    return;
  }
  const c = TB.CLASSES[sel.cls];
  ctx.fillStyle = sel.faction === 'player' ? '#0e7c86' : '#b23a48';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(sel.name + ' — ' + c.title, x + 34, 220);
  ctx.fillStyle = '#3a2c18'; ctx.font = '15px Georgia, serif';
  ctx.fillText('HP ' + sel.hp + '/' + sel.maxHp + '   Move ' + sel.move +
    '   Range ' + sel.minRange + '–' + TB.effectiveRange(state, sel) +
    '   Damage ' + sel.damage + '   Speed ' + sel.speed, x + 34, 246);
  ctx.font = 'bold 15px Georgia, serif'; ctx.fillStyle = '#8a4a12';
  ctx.fillText('Ability: ' + c.ability, x + 34, 270);
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = '#5c4426';
  wrapText(ctx, c.blurb + ' Standing on ' + TB.terrainAt(state, sel.x, sel.y).name + '.', x + 34, 292, w - 68, 18);
};

TB.drawClassLegend = function drawClassLegend(ctx, state, x, w) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('FOUR CLASSES — blue = move · red = attack range', x + 20, 348);
  const lines = [
    ['H', 'Harpooner', 'melee 7, drags foe closer'],
    ['N', 'Netter', 'range 2, roots foe (no move)'],
    ['L', 'Lantern Keeper', 'range 3, +2 vs rooted, dune +range'],
    ['T', 'Tidecaller', 'heals ally 6 or pushes foe into flood'],
  ];
  lines.forEach(([glyph, title, desc], i) => {
    const y = 362 + i * 30;
    ctx.fillStyle = '#0e7c86'; roundRect(ctx, x + 20, y, 26, 22, 6); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(glyph, x + 33, y + 16);
    ctx.textAlign = 'left'; ctx.fillStyle = '#eef6f2'; ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(title, x + 56, y + 16);
    ctx.fillStyle = '#b9d6ce'; ctx.font = '14px Georgia, serif';
    ctx.fillText(desc, x + 196, y + 16);
  });
  ctx.fillStyle = '#9fc6bd'; ctx.font = 'italic 13.5px Georgia, serif';
  ctx.fillText('Terrain: palm cover −2 vs ranged · reef +1 def · rock blocks sight.', x + 20, 492);
};

TB.drawBattleLog = function drawBattleLog(ctx, state, x, w) {
  ctx.fillStyle = 'rgba(4,22,29,0.65)';
  roundRect(ctx, x + 16, 506, w - 32, 118, 10); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('BATTLE LOG', x + 30, 528);
  ctx.font = '14px Georgia, serif';
  const recent = state.log.slice(-4);
  recent.forEach((line, i) => {
    ctx.fillStyle = i === recent.length - 1 ? '#ffffff' : '#a9c8c0';
    wrapText(ctx, '• ' + line, x + 30, 550 + i * 20, w - 60, 18);
  });
};

TB.END_TURN_RECT = { x: 816, y: 640, w: 422, h: 56 };
TB.drawEndTurnButton = function drawEndTurnButton(ctx, state, x, w) {
  const r = TB.END_TURN_RECT;
  const active = state.phase !== 'enemy';
  ctx.fillStyle = active ? '#d97b29' : '#37505a';
  roundRect(ctx, r.x, r.y, r.w, r.h, 14); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 23px Georgia, serif'; ctx.textAlign = 'center';
  const label = state.phase === 'victory' ? (state.mapIndex < 2 ? 'NEXT MAP ▸' : 'PLAY AGAIN ▸')
    : state.phase === 'defeat' ? 'TRY THIS MAP AGAIN ▸'
    : active ? 'END TURN ▸  (Enter)' : 'ENEMY TURN…';
  ctx.fillText(label, r.x + r.w / 2, r.y + 37);
};

TB.drawFooter = function drawFooter(ctx, state) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe8e2'; ctx.font = '15px Georgia, serif';
  ctx.fillText('Click unit → blue tile moves · red tile attacks · Tidecaller: click hurt ally to heal · Tab cycles · 1/2/3 maps · M mute', 26, 712);
  ctx.fillStyle = '#7fa89e'; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('Campaign: win a map to sail to the next. Three maps, one rising sea.', 26, 738);
  /* campaign pips */
  for (let i = 0; i < 3; i++) {
    const cx = 26 + i * 34, cy = 764;
    ctx.fillStyle = i < state.mapIndex ? '#5fd35f' : i === state.mapIndex ? '#ffd166' : '#37505a';
    ctx.beginPath(); ctx.arc(cx + 10, cy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10222b'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), cx + 10, cy + 4);
  }
  ctx.textAlign = 'left'; ctx.fillStyle = '#cfe8e2'; ctx.font = '14px Georgia, serif';
  ctx.fillText(state.map.name, 140, 769);
  ctx.textAlign = 'right'; ctx.font = 'bold 15px Georgia, serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText('Round ' + state.round + ' · ' + (state.phaseLabel || ''), 774, 769);
  ctx.textAlign = 'left';
};

TB.drawBanner = function drawBanner(ctx, state) {
  const remain = state.banner.until - state.now;
  const alpha = Math.min(1, remain / 500);
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(4,22,29,0.78)';
  roundRect(ctx, 170, 138, 560, 66, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.banner.text, 450, 182);
  ctx.restore();
};

TB.drawEndOverlay = function drawEndOverlay(ctx, state) {
  const won = state.phase === 'victory';
  ctx.fillStyle = 'rgba(4,22,29,0.55)';
  ctx.fillRect(TB.BOARD_X - 12, TB.BOARD_Y - 12, TB.COLS * TB.TILE + 24, TB.ROWS * TB.TILE + 24);
  ctx.fillStyle = won ? 'rgba(14,90,80,0.95)' : 'rgba(90,26,36,0.95)';
  roundRect(ctx, 150, 252, 620, 230, 20); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(won ? 'VICTORY!' : 'DEFEAT', 460, 330);
  ctx.fillStyle = '#ffffff'; ctx.font = '19px Georgia, serif';
  const survivors = TB.livingOf(state, 'player').map((u) => u.name).join(', ');
  wrapText(ctx, won
    ? state.map.name + ' cleared in ' + state.round + ' rounds. Survivors: ' + survivors + '.'
    : 'The squad went under on ' + state.map.name + ' in round ' + state.round + '.',
    460, 366, 540, 25, true);
  ctx.font = 'italic 16px Georgia, serif'; ctx.fillStyle = '#cfe8e2';
  ctx.fillText(won && state.mapIndex < 2 ? 'The next island is already flooding…' : 'The tide always comes back. So do we.', 460, 428);
  ctx.font = 'bold 18px Georgia, serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText(won ? (state.mapIndex < 2 ? 'Press Enter for the next map ▸' : 'Campaign complete — Enter to play again') : 'Press Enter to retry this map', 460, 458);
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, centered) {
  const words = String(text).split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, centered ? x : x, yy);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
