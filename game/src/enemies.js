// enemies.js — the wolves of Emberfall Vale. They prowl in at dusk, hunt the
// player through the night, shy away from firelight, and bleed on the spikes.
// Killing one leaves raw meat: the night's danger becomes tomorrow's dinner.
import { makeRng } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';

export function createWolves() {
  return [];
}

export function spawnNightWolves(wolves, day, rng) {
  const count = Math.min(1 + day, 6);
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const cx = WORLD_W / 2 + Math.cos(angle) * 900;
    const cy = WORLD_H / 2 + Math.sin(angle) * 700;
    wolves.push({
      x: Math.max(40, Math.min(WORLD_W - 40, cx)),
      y: Math.max(40, Math.min(WORLD_H - 40, cy)),
      hp: 3, speed: rng.range(105, 135) + day * 6,
      attackCooldown: 0, howl: rng.range(0, 2),
      phase: rng.range(0, Math.PI * 2),
      state: 'stalk', // stalk -> chase -> flee
      biteTimer: 0,
    });
  }
  return count;
}

export function updateWolves(wolves, player, buildings, dt, isNight, rng) {
  const px = player.x, py = player.y;
  for (const w of wolves) {
    const d = Math.hypot(px - w.x, py - w.y);
    const nearFire = buildings.campfires.some(
      (f) => f.lit && Math.hypot(f.x - w.x, f.y - w.y) < f.r + 40);
    const nearTorch = player.torchLit && d < 170;
    if (w.howl > 0) w.howl -= dt;

    if (w.state === 'flee') {
      const dx = (w.x - px) / (d || 1), dy = (w.y - py) / (d || 1);
      w.x += dx * w.speed * 1.2 * dt;
      w.y += dy * w.speed * 1.2 * dt;
      if (d > 700) w.hp = 0; // ran off into the dark
      continue;
    }
    if (!isNight) { w.state = 'flee'; continue; }
    if ((nearFire || nearTorch) && d < 220) {
      // Circle the firelight, unwilling to come closer.
      const ang = Math.atan2(w.y - py, w.x - px) + dt * 0.6;
      const want = 230;
      w.x += (Math.cos(ang) * want + px - w.x) * dt * 0.8;
      w.y += (Math.sin(ang) * want + py - w.y) * dt * 0.8;
      continue;
    }
    // Chase, with a loping gait.
    const dx = (px - w.x) / (d || 1), dy = (py - w.y) / (d || 1);
    const lope = 1 + Math.sin(w.phase + performance.now() / 240) * 0.15;
    w.x += dx * w.speed * lope * dt;
    w.y += dy * w.speed * lope * dt;
    // Spikes hurt wolves that blunder onto them.
    for (const s of buildings.spikes) {
      if (Math.hypot(s.x - w.x, s.y - w.y) < s.r && s.hp > 0) {
        w.hp -= 1;
        s.hp -= 1;
        w.state = 'flee';
        break;
      }
    }
    if (d < 34 && w.attackCooldown <= 0) {
      w.attackCooldown = 1.1;
      w.biteTimer = 0.25;
      return { bite: true, wolf: w };
    }
    if (w.attackCooldown > 0) w.attackCooldown -= dt;
    if (w.biteTimer > 0) w.biteTimer -= dt;
  }
  // Remove the dead and the fled.
  for (let i = wolves.length - 1; i >= 0; i--) {
    if (wolves[i].hp <= 0) wolves.splice(i, 1);
  }
  return null;
}

// A spear swing (or an axe swing) at a world point: returns the wolf hit, if any.
export function hitWolvesAt(wolves, x, y, range, damage) {
  for (const w of wolves) {
    if (Math.hypot(w.x - x, w.y - y) < range) {
      w.hp -= damage;
      w.state = 'chase';
      return w;
    }
  }
  return null;
}

export function wolvesRemaining(wolves) {
  return wolves.filter((w) => w.state !== 'flee').length;
}
