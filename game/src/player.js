// player.js — the survivor: movement, gathering swings, spear attacks, and the
// slow drains (hunger, warmth, health) that make every day a set of trade-offs.
import { WORLD_W, WORLD_H, inPond } from './world.js';

export function createPlayer() {
  return {
    x: WORLD_W / 2, y: WORLD_H / 2,
    vx: 0, vy: 0, facing: 1, // 1 right, -1 left
    speed: 190,
    health: 100, hunger: 100, warmth: 100,
    swing: 0, // swing animation timer
    swingTarget: null,
    attackCooldown: 0,
    hurtFlash: 0,
    hasSpear: false,
    torchLit: false,
    steps: 0,
  };
}

export function updatePlayer(p, input, world, dt) {
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my) || 1;
  const sprint = input.sprint && p.hunger > 10;
  const speed = p.speed * (sprint ? 1.45 : 1) * (p.hunger <= 0 ? 0.7 : 1);
  p.vx = (mx / len) * speed;
  p.vy = (my / len) * speed;
  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  // The pond is wadeable but slow; the map edge is a wall.
  const inWater = inPond(world, nx, ny);
  if (!inWater || true) {
    p.x = Math.max(24, Math.min(WORLD_W - 24, nx));
    p.y = Math.max(24, Math.min(WORLD_H - 24, ny));
  }
  if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
  if (mx !== 0 || my !== 0) p.steps += dt * (sprint ? 11 : 7);
  if (p.swing > 0) p.swing -= dt;
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
}

export function hurtPlayer(p, amount) {
  p.health = Math.max(0, p.health - amount);
  p.hurtFlash = 0.35;
}

// The survival drains. Warmth falls at night unless the player is near fire or
// carries a lit torch; hunger always falls; starving or freezing drains health.
export function updateNeeds(p, dt, isNight, nearFire, raining) {
  p.hunger = Math.max(0, p.hunger - dt * 0.55);
  if (isNight) {
    const warmRate = nearFire ? 6 : (p.torchLit ? 1.5 : -4.5);
    p.warmth = Math.max(0, Math.min(100, p.warmth + warmRate * dt));
  } else {
    p.warmth = Math.min(100, p.warmth + dt * 5);
  }
  if (raining && !nearFire) p.warmth = Math.max(0, p.warmth - dt * 2);
  if (nearFire) p.health = Math.min(100, p.health + dt * 2.5);
  // Starving and freezing both outpace a campfire's healing: the fire buys
  // time, it does not forgive an empty belly or a frozen coat.
  if (p.hunger <= 0) p.health = Math.max(0, p.health - dt * 4);
  if (p.warmth <= 0) p.health = Math.max(0, p.health - dt * 4);
}
