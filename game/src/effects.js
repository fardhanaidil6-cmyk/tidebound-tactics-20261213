'use strict';
/* Tidebound Tactics — effects.js
   Juice with zero assets: floating damage numbers, splash particles,
   hit flashes, screen shake and WebAudio oscillator sound effects. */

TB.spawnFloater = function spawnFloater(state, x, y, text, color) {
  state.floaters.push({
    x: TB.BOARD_X + x * TB.TILE + TB.TILE / 2,
    y: TB.BOARD_Y + y * TB.TILE + 10,
    text, color, born: state.now, life: 1500,
  });
};

TB.spawnSplash = function spawnSplash(state, x, y, color) {
  const cx = TB.BOARD_X + x * TB.TILE + TB.TILE / 2;
  const cy = TB.BOARD_Y + y * TB.TILE + TB.TILE / 2;
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + (i % 3) * 0.3;
    state.particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * (0.5 + (i % 4) * 0.35),
      vy: Math.sin(angle) * (0.5 + (i % 4) * 0.35) - 0.8,
      color, born: state.now, life: 520 + (i % 5) * 70,
      size: 2 + (i % 3),
    });
  }
};

TB.updateEffects = function updateEffects(state, dtMs) {
  state.floaters = state.floaters.filter((f) => state.now - f.born < f.life);
  state.particles = state.particles.filter((p) => state.now - p.born < p.life);
  for (const p of state.particles) {
    p.x += p.vx * dtMs * 0.06;
    p.y += p.vy * dtMs * 0.06;
    p.vy += dtMs * 0.004;
  }
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dtMs / 320);
    const k = Math.min(1, dtMs / 140);
    u.drawX += (u.x - u.drawX) * k;
    u.drawY += (u.y - u.drawY) * k;
    if (Math.abs(u.x - u.drawX) < 0.01) u.drawX = u.x;
    if (Math.abs(u.y - u.drawY) < 0.01) u.drawY = u.y;
  }
};

TB.drawFloaters = function drawFloaters(ctx, state) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Georgia, serif';
  for (const f of state.floaters) {
    const t = (state.now - f.born) / f.life;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,22,29,0.85)';
    const y = f.y - t * 44;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.restore();
};

TB.drawParticles = function drawParticles(ctx, state) {
  ctx.save();
  for (const p of state.particles) {
    const t = (state.now - p.born) / p.life;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

/* Sound: tiny oscillator blips, created lazily on first user gesture.
   Silent in screenshot states and whenever audio is unavailable. */
TB.playTone = function playTone(state, freq, seconds, type, gain) {
  if (state.muted || state.shotMode) return;
  try {
    if (!state.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      state.audioCtx = new AC();
    }
    const ctx = state.audioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.6), ctx.currentTime + seconds);
    amp.gain.setValueAtTime(gain || 0.05, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  } catch (err) { /* audio is decoration; never break the battle */ }
};

TB.logEvent = function logEvent(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
};
