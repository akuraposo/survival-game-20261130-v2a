// The researcher: position, facing, swing timer and hurt flash. Movement is
// pure here; the world supplies the collision test, so this file never needs
// to know what a tree or a wall is.

import { PLAYER, WORLD } from './config.js';

export function createPlayer(x, y) {
  return {
    x, y,
    facing: 0, // radians; 0 = east, -PI/2 = north
    moving: false,
    swing: 0, // seconds left of the current swing, 0 = idle
    swingX: 0, swingY: 0, // where the swing is aimed
    hurtTimer: 0,
    walkPhase: 0,
  };
}

/**
 * Move the player along `dir` for dt seconds. `collides(x, y, radius)`
 * answers whether the circle would overlap something solid; the move slides
 * along obstacles by trying x and y separately.
 */
export function updatePlayer(player, dir, dt, collides) {
  player.moving = dir.x !== 0 || dir.y !== 0;
  if (player.moving) {
    player.facing = Math.atan2(dir.y, dir.x);
    player.walkPhase += dt * 11;
    const step = PLAYER.speed * dt;
    const nx = player.x + dir.x * step;
    const ny = player.y + dir.y * step;
    if (!collides(nx, player.y, PLAYER.radius)) player.x = nx;
    if (!collides(player.x, ny, PLAYER.radius)) player.y = ny;
    player.x = Math.max(PLAYER.radius + 8, Math.min(WORLD.width - PLAYER.radius - 8, player.x));
    player.y = Math.max(PLAYER.radius + 8, Math.min(WORLD.height - PLAYER.radius - 8, player.y));
  }
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
  if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - dt);
}

/** Start a swing toward (x, y); returns false while still swinging. */
export function startSwing(player, x, y) {
  if (player.swing > 0) return false;
  player.swing = PLAYER.swingSeconds;
  player.swingX = x;
  player.swingY = y;
  player.facing = Math.atan2(y - player.y, x - player.x);
  return true;
}
