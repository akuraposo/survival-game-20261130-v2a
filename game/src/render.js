// Everything the eye sees: the snowy station grounds, the researcher, the
// wolves, the storm, and the HUD. The renderer never changes game state —
// it reads world.state and paints a 1280x720 logical frame, scaled to the
// window. Night and storm are painted as a darkness layer with light cut
// out around the player and every lit heater.

import { FONT, NIGHTS_TO_WIN, PALETTE, VIEW, WORLD } from './config.js';
import { BUILD_ORDER, RECIPES, canAfford, costText } from './craft.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(lerp(ca[2], cb[2], t))})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const darkLayer = document.createElement('canvas');
  darkLayer.width = VIEW.width;
  darkLayer.height = VIEW.height;
  const darkCtx = darkLayer.getContext('2d');

  // Screen-space snowfall, recycled forever.
  const flakes = [];
  for (let i = 0; i < 170; i += 1) {
    flakes.push({
      x: Math.random() * VIEW.width, y: Math.random() * VIEW.height,
      size: 1 + Math.random() * 2.6, speed: 26 + Math.random() * 46, sway: Math.random() * Math.PI * 2,
    });
  }

  function camera(state) {
    const p = state.player;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2)),
    };
  }

  function drawGround(state, cam, night) {
    ctx.fillStyle = mixHex(PALETTE.snowDay, PALETTE.snowNight, night);
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Wind-blown drifts.
    for (const d of state.drifts) {
      const sx = d.x - cam.x;
      const sy = d.y - cam.y;
      if (sx < -160 || sx > VIEW.width + 160 || sy < -60 || sy > VIEW.height + 60) continue;
      ctx.fillStyle = mixHex(PALETTE.drift, PALETTE.driftNight, night);
      ctx.globalAlpha = 0.35 + 0.3 * d.shade;
      ctx.beginPath();
      ctx.ellipse(sx, sy, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // World edge: the treeline the storm comes from.
    ctx.strokeStyle = mixHex('#7d94a8', '#2c3a4e', night);
    ctx.lineWidth = 10;
    ctx.setLineDash([26, 18]);
    ctx.strokeRect(14 - cam.x, 14 - cam.y, WORLD.width - 28, WORLD.height - 28);
    ctx.setLineDash([]);
  }

  function drawStation(state, cam, night) {
    const s = state.station;
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    // Shadow on the snow.
    ctx.fillStyle = 'rgba(30, 45, 66, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, s.halfH + 14, s.halfW + 26, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    // Walls, roof, chimney.
    ctx.fillStyle = PALETTE.stationWall;
    roundRect(ctx, -s.halfW, -s.halfH, s.halfW * 2, s.halfH * 2, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.stationRoof;
    ctx.beginPath();
    ctx.moveTo(-s.halfW - 18, -s.halfH + 26);
    ctx.lineTo(0, -s.halfH - 52);
    ctx.lineTo(s.halfW + 18, -s.halfH + 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8f0f6';
    ctx.beginPath();
    ctx.moveTo(-s.halfW - 18, -s.halfH + 26);
    ctx.lineTo(0, -s.halfH - 52);
    ctx.lineTo(s.halfW + 18, -s.halfH + 26);
    ctx.lineTo(s.halfW + 6, -s.halfH + 30);
    ctx.lineTo(0, -s.halfH - 34);
    ctx.lineTo(-s.halfW - 6, -s.halfH + 30);
    ctx.closePath();
    ctx.fill();
    // Chimney + smoke puffs.
    ctx.fillStyle = '#4a4f58';
    ctx.fillRect(s.halfW - 62, -s.halfH - 74, 26, 44);
    // Door and windows; windows glow warm at night.
    ctx.fillStyle = PALETTE.stationTrim;
    ctx.fillRect(-16, s.halfH - 62, 32, 62);
    ctx.fillStyle = '#27313d';
    ctx.fillRect(-10, s.halfH - 52, 20, 44);
    const lit = night > 0.4;
    ctx.fillStyle = lit ? '#ffd98a' : '#9fc3d8';
    ctx.fillRect(-s.halfW + 22, -s.halfH + 30, 44, 34);
    ctx.fillRect(s.halfW - 66, -s.halfH + 30, 44, 34);
    ctx.fillStyle = PALETTE.stationTrim;
    ctx.fillRect(-s.halfW + 20, -s.halfH + 28, 48, 4);
    ctx.fillRect(s.halfW - 68, -s.halfH + 28, 48, 4);
    // Sign on the wall face, between the windows and the door, so it never
    // sits under the roof line or behind a HUD panel.
    ctx.fillStyle = '#f2e6c9';
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('WHITEOUT STATION', 0, -14);
    ctx.restore();
  }

  function drawNode(state, node, cam, night) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    if (x < -80 || x > VIEW.width + 80 || y < -100 || y > VIEW.height + 80) return;
    const wobble = Math.sin(node.wobble + (node.maxHits - node.hits)) * 0.05 * (node.maxHits - node.hits);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wobble);
    if (node.kind === 'pine') {
      ctx.fillStyle = PALETTE.trunk;
      ctx.fillRect(-5, -6, 10, 22);
      ctx.fillStyle = mixHex(PALETTE.pine, '#1d3a2e', night * 0.6);
      for (let i = 0; i < 3; i += 1) {
        const w = 52 - i * 13;
        const top = -66 + i * 22;
        ctx.beginPath();
        ctx.moveTo(0, top - 8);
        ctx.lineTo(-w / 2, top + 26);
        ctx.lineTo(w / 2, top + 26);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.pineSnow;
      ctx.beginPath();
      ctx.moveTo(0, -74);
      ctx.lineTo(-20, -44);
      ctx.lineTo(20, -44);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'crate') {
      ctx.fillStyle = 'rgba(30, 45, 66, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 16, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.crate;
      roundRect(ctx, -26, -22, 52, 40, 4);
      ctx.fill();
      ctx.strokeStyle = PALETTE.crateDark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-26, -22); ctx.lineTo(26, 18);
      ctx.moveTo(26, -22); ctx.lineTo(-26, 18);
      ctx.stroke();
      ctx.fillStyle = '#f2e6c9';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SUPPLY', 0, -28);
    } else {
      ctx.fillStyle = 'rgba(30, 45, 66, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mixHex(PALETTE.ice, PALETTE.iceDeep, night * 0.5);
      ctx.beginPath();
      ctx.moveTo(-30, 12);
      ctx.lineTo(-18, -26);
      ctx.lineTo(4, -34);
      ctx.lineTo(28, -12);
      ctx.lineTo(30, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(-18, -26);
      ctx.lineTo(4, -34);
      ctx.lineTo(12, -16);
      ctx.lineTo(-6, -10);
      ctx.closePath();
      ctx.fill();
    }
    // Hits left: small ticks under a weakened node.
    if (node.hits < node.maxHits) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < node.hits; i += 1) ctx.fillRect(-12 + i * 10, 24, 7, 7);
    }
    ctx.restore();
  }

  function drawStructure(state, s, cam, night, time) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -120 || x > VIEW.width + 120 || y < -120 || y > VIEW.height + 120) return;
    ctx.save();
    ctx.translate(x, y);
    if (s.kind === 'heater') {
      const flicker = 1 + Math.sin(time * 9 + s.id) * 0.12;
      const glow = ctx.createRadialGradient(0, -8, 6, 0, -8, 90 * flicker);
      glow.addColorStop(0, 'rgba(255, 154, 60, 0.55)');
      glow.addColorStop(1, 'rgba(255, 154, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -8, 90 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.heater;
      roundRect(ctx, -22, -26, 44, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#20242c';
      ctx.fillRect(-26, 8, 52, 8);
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-10, -26);
      ctx.quadraticCurveTo(-16, -44, 0, -48 - 6 * flicker);
      ctx.quadraticCurveTo(16, -44, 10, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.arc(0, -30, 6 * flicker, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'wall') {
      ctx.fillStyle = 'rgba(30, 45, 66, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 20, 40, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(191, 230, 242, 0.92)';
      roundRect(ctx, -34, -34, 68, 52, 6);
      ctx.fill();
      ctx.strokeStyle = '#7fb8d4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-34, -8); ctx.lineTo(34, -8);
      ctx.moveTo(0, -34); ctx.lineTo(0, 18);
      ctx.stroke();
      if (s.hp < s.maxHp) {
        ctx.strokeStyle = '#e5484d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-20, -30); ctx.lineTo(-4, -8); ctx.lineTo(-18, 12);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(30, 45, 66, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 18, 44, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tent;
      ctx.beginPath();
      ctx.moveTo(-40, 16);
      ctx.lineTo(0, -38);
      ctx.lineTo(40, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a34d12';
      ctx.beginPath();
      ctx.moveTo(-12, 16);
      ctx.lineTo(0, -14);
      ctx.lineTo(12, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2e6c9';
      ctx.beginPath();
      ctx.moveTo(-40, 16);
      ctx.lineTo(0, -38);
      ctx.lineTo(8, -22);
      ctx.lineTo(-32, 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWolf(state, wolf, cam, night, time) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) return;
    const angle = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
    const bob = Math.sin(time * 7 + wolf.id * 2) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(30, 45, 66, 0.3)';
    ctx.beginPath();
    ctx.ellipse(-4, 12, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail, body, head, ears.
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(-26, -4);
    ctx.lineTo(-44, -12);
    ctx.lineTo(-42, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wolf.flash > 0 ? '#ffffff' : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(26, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(20, -10); ctx.lineTo(24, -20); ctx.lineTo(30, -10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, -10); ctx.lineTo(35, -19); ctx.lineTo(39, -9);
    ctx.closePath();
    ctx.fill();
    // Snout + glowing eyes (a soft halo at night so the threat reads in the dark).
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(34, -4); ctx.lineTo(46, 0); ctx.lineTo(34, 5);
    ctx.closePath();
    ctx.fill();
    if (night > 0.3) {
      ctx.fillStyle = 'rgba(255, 210, 60, 0.28)';
      ctx.beginPath();
      ctx.arc(28, -6, 9, 0, Math.PI * 2);
      ctx.arc(28, 6, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(28, -6, 2.6, 0, Math.PI * 2);
    ctx.arc(28, 6, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Health pips above a hurt wolf.
    if (wolf.hp < 30) {
      ctx.rotate(-angle);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-20, -30, 40, 5);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(-20, -30, 40 * (wolf.hp / 30), 5);
    }
    ctx.restore();
  }

  function drawPlayer(state, cam, time) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.fillStyle = 'rgba(30, 45, 66, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 16 - bob, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Swing arc: the axe in flight.
    if (p.swing > 0) {
      const progress = 1 - p.swing / 0.34;
      const arc = -1.1 + progress * 2.2;
      ctx.strokeStyle = '#e8f0f6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 44, p.facing + arc - 0.5, p.facing + arc + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#8d99ad';
      const hx = Math.cos(p.facing + arc) * 44;
      const hy = Math.sin(p.facing + arc) * 44;
      ctx.fillRect(hx - 3, hy - 9, 6, 18);
    }
    // Body: orange parka, hood, face, backpack.
    ctx.rotate(p.facing + Math.PI / 2);
    ctx.fillStyle = '#a34d12';
    ctx.beginPath();
    ctx.arc(0, 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerCoat;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#27313d';
    ctx.beginPath();
    ctx.arc(0, -4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(0, -5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerCoat;
    ctx.beginPath();
    ctx.arc(0, -11, 9, Math.PI, 0);
    ctx.fill();
    ctx.restore();
    if (p.hurtTimer > 0) {
      ctx.strokeStyle = 'rgba(229, 72, 77, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(state, cam) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats(state, cam) {
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.strokeStyle = 'rgba(16, 24, 36, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawSnowfall(state, dt) {
    const wind = state.storm > 0 ? 120 + state.storm * 160 : 24;
    const count = state.storm > 0 ? 170 : state.isNight ? 110 : 70;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < count; i += 1) {
      const f = flakes[i];
      f.y += f.speed * dt * (1 + state.storm);
      f.x += (Math.sin(f.sway) * 12 + wind * 0.4) * dt;
      f.sway += dt * 2;
      if (f.y > VIEW.height + 4) { f.y = -4; f.x = Math.random() * VIEW.width; }
      if (f.x > VIEW.width + 4) f.x = -4;
      if (f.x < -4) f.x = VIEW.width + 4;
      ctx.globalAlpha = 0.35 + (f.size / 3.6) * 0.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Night darkness with warm holes cut around the player and heaters. */
  function drawDarkness(state, cam, visibility) {
    const night = state.nightFactor;
    if (night <= 0.02 && state.storm <= 0.02) return;
    const alpha = Math.max(night * 0.82, state.storm * 0.45);
    darkCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.fillStyle = `rgba(10, 18, 34, ${alpha})`;
    darkCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.globalCompositeOperation = 'destination-out';
    const px = state.player.x - cam.x;
    const py = state.player.y - cam.y;
    const viewRadius = Math.min(visibility, 560);
    let hole = darkCtx.createRadialGradient(px, py, 20, px, py, viewRadius);
    hole.addColorStop(0, 'rgba(0,0,0,0.96)');
    hole.addColorStop(0.75, 'rgba(0,0,0,0.55)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    darkCtx.fillStyle = hole;
    darkCtx.beginPath();
    darkCtx.arc(px, py, viewRadius, 0, Math.PI * 2);
    darkCtx.fill();
    for (const s of state.structures) {
      if (s.kind !== 'heater') continue;
      const hx = s.x - cam.x;
      const hy = s.y - cam.y;
      hole = darkCtx.createRadialGradient(hx, hy, 10, hx, hy, 190);
      hole.addColorStop(0, 'rgba(0,0,0,0.95)');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = hole;
      darkCtx.beginPath();
      darkCtx.arc(hx, hy, 190, 0, Math.PI * 2);
      darkCtx.fill();
    }
    darkCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(darkLayer, 0, 0);
    // Storm whiteout: pale streaks at the edges.
    if (state.storm > 0.05) {
      const grad = ctx.createLinearGradient(0, 0, VIEW.width, 0);
      grad.addColorStop(0, `rgba(230, 238, 246, ${0.22 * state.storm})`);
      grad.addColorStop(0.5, 'rgba(230, 238, 246, 0)');
      grad.addColorStop(1, `rgba(230, 238, 246, ${0.22 * state.storm})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function bar(x, y, w, h, fraction, color, label, valueText) {
    ctx.fillStyle = PALETTE.barBack;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    if (fraction > 0.01) {
      roundRect(ctx, x, y, Math.max(h, w * fraction), h, h / 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, y + h / 2 + 4);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w - 8, y + h / 2 + 4);
  }

  function drawHud(state, screen, opts) {
    const night = state.nightFactor;
    ctx.textBaseline = 'alphabetic';
    // Top-left: clock + night pips.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, 14, 12, 250, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 19px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(opts.clockText, 26, 38);
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = state.storm > 0.4 ? '#9fd4e8' : PALETTE.hudMuted;
    ctx.fillText(state.storm > 0.4 ? '❄ BLIZZARD — visibility low' : state.isNight ? 'Night — wolves are hunting' : 'Daylight — gather & build', 26, 58);
    for (let i = 0; i < NIGHTS_TO_WIN; i += 1) {
      ctx.fillStyle = i < state.day - 1 || (state.isNight && i === state.day - 1) ? '#ffd23c' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(196 + i * 14, 66, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Top-centre: vitals.
    const barW = 210;
    const barX = VIEW.width / 2 - barW / 2;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, barX - 14, 12, barW + 28, 84, 10);
    ctx.fill();
    bar(barX, 20, barW, 18, state.hp / 100, PALETTE.barHp, '♥ HEALTH', `${Math.ceil(state.hp)}`);
    bar(barX, 44, barW, 18, state.hunger / 100, PALETTE.barHunger, '🍲 FOOD', `${Math.ceil(state.hunger)}`);
    bar(barX, 68, barW, 18, state.warmth / 100, PALETTE.barWarm, '🔥 WARMTH', `${Math.ceil(state.warmth)}`);
    // Top-right: inventory.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, VIEW.width - 264, 12, 250, 64, 10);
    ctx.fill();
    const inv = [
      ['🪵', 'WOOD', state.inventory.wood],
      ['🥫', 'CANS', state.inventory.cans],
      ['🧊', 'ICE', state.inventory.ice],
    ];
    inv.forEach(([icon, label, count], i) => {
      const x = VIEW.width - 250 + i * 82;
      ctx.font = '20px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(icon, x, 42);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 17px ' + FONT;
      ctx.fillText(String(count), x + 30, 42);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '10px ' + FONT;
      ctx.fillText(label, x + 2, 60);
      ctx.fillStyle = PALETTE.hudText;
    });
    // Messages under the clock.
    ctx.textAlign = 'left';
    state.messages.forEach((m, i) => {
      ctx.globalAlpha = Math.min(1, m.life);
      ctx.fillStyle = PALETTE.hudPanel;
      roundRect(ctx, 14, 86 + i * 28, 360, 24, 6);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '13px ' + FONT;
      ctx.fillText(m.text, 24, 86 + i * 28 + 17);
    });
    ctx.globalAlpha = 1;
    // Bottom: build bar.
    const bw = 560;
    const bx = VIEW.width / 2 - bw / 2;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, bx, VIEW.height - 58, bw, 46, 10);
    ctx.fill();
    BUILD_ORDER.forEach((kind, i) => {
      const x = bx + 12 + i * 184;
      const selected = state.selectedBuild === kind;
      const afford = canAfford(kind, state.inventory);
      ctx.fillStyle = selected ? 'rgba(255, 180, 84, 0.35)' : afford ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)';
      roundRect(ctx, x, VIEW.height - 52, 172, 34, 8);
      ctx.fill();
      ctx.fillStyle = selected ? '#ffb454' : PALETTE.hudText;
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(`${RECIPES[kind].key} · ${RECIPES[kind].name}`, x + 10, VIEW.height - 38);
      ctx.fillStyle = afford ? PALETTE.hudMuted : '#e5484d';
      ctx.font = '11px ' + FONT;
      ctx.fillText(costText(kind), x + 10, VIEW.height - 24);
    });
    // Objective + controls.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, 14, VIEW.height - 58, 330, 46, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(`Survive ${NIGHTS_TO_WIN} nights — ${state.kills} wolves driven off`, 26, VIEW.height - 40);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '11px ' + FONT;
    ctx.fillText('WASD move · Click gather / build · Q eat · P pause', 26, VIEW.height - 24);
    // Ghost preview for the selected build.
    if (state.selectedBuild && opts.ghost) {
      const g = opts.ghost;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = g.ok ? '#7ddc8a' : '#e5484d';
      ctx.beginPath();
      ctx.arc(g.x, g.y, RECIPES[state.selectedBuild].radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(16, 24, 36, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(g.ok ? `${RECIPES[state.selectedBuild].name} — click to place` : g.reason, g.x, g.y - RECIPES[state.selectedBuild].radius - 10);
      ctx.fillText(g.ok ? `${RECIPES[state.selectedBuild].name} — click to place` : g.reason, g.x, g.y - RECIPES[state.selectedBuild].radius - 10);
    }
    if (opts.muted) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '12px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText('🔇 muted', VIEW.width - 16, VIEW.height - 66);
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 14, 24, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, VIEW.width / 2 - 300, VIEW.height / 2 - 130, 600, 260, 14);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - 58);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '16px ' + FONT;
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, VIEW.height / 2 - 8 + i * 28));
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '13px ' + FONT;
    ctx.fillText('Press Space or click to continue', VIEW.width / 2, VIEW.height / 2 + 96);
  }

  function draw(state, screen, opts) {
    const dt = opts.dt ?? 1 / 60;
    const night = state.nightFactor;
    const cam = camera(state);
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawGround(state, cam, night);
    drawStation(state, cam, night);
    const sorted = [...state.nodes.filter((n) => n.alive), ...state.structures].sort((a, b) => a.y - b.y);
    for (const item of sorted) {
      if (item.kind === 'heater' || item.kind === 'wall' || item.kind === 'tent') drawStructure(state, item, cam, night, opts.time ?? 0);
      else drawNode(state, item, cam, night);
    }
    // Dead nodes: stumps and empty crate spots still show as faint marks.
    for (const node of state.nodes) {
      if (node.alive) continue;
      const x = node.x - cam.x;
      const y = node.y - cam.y;
      ctx.fillStyle = 'rgba(90, 70, 50, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const wolf of state.wolves) drawWolf(state, wolf, cam, night, opts.time ?? 0);
    drawPlayer(state, cam, opts.time ?? 0);
    drawParticles(state, cam);
    drawFloats(state, cam);
    drawDarkness(state, cam, opts.visibility ?? 9999);
    drawSnowfall(state, dt);
    drawHud(state, screen, opts);
    if (screen === SCREEN_TITLE) {
      overlay('WHITEOUT STATION', [
        'You are the keeper of a polar research station.',
        'Gather firewood and canned food by day. Build heaters',
        'and ice walls before dark. Survive 5 nights of blizzard',
        'and snow wolves — do not let the cold take you.',
      ], '#ffb454');
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['The storm waits for no one — but it waits for you.', 'P or Esc to keep going.'], '#9fd4e8');
    } else if (screen === SCREEN_OVER) {
      if (state.won) {
        overlay('YOU SURVIVED ❄', [
          state.cause,
          `Nights: ${NIGHTS_TO_WIN} · Wolves driven off: ${state.kills}`,
          `Gathered: ${state.gathered.wood} wood, ${state.gathered.cans} cans, ${state.gathered.ice} ice.`,
        ], '#7ddc8a');
      } else {
        overlay('THE WHITEOUT TOOK YOU', [
          state.cause,
          `You reached Night ${state.day} · Wolves driven off: ${state.kills}`,
          'Press R to try again.',
        ], '#e5484d');
      }
    }
  }

  return { draw, camera };
}
