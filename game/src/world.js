// world.js — builds the vale: terrain patches, the pond, and every gatherable node
// (pine trees, boulders, berry bushes, fiber grass). Nodes carry hit points so
// gathering them takes a few swings and pays out a few units of resource.
import { makeRng } from './rng.js';

export const WORLD_W = 2400;
export const WORLD_H = 1800;

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    trees: [],
    rocks: [],
    bushes: [],
    grass: [],
    flowers: [],
    patches: [],
    pond: { x: 1850, y: 420, rx: 260, ry: 150 },
    embers: [],
  };

  // Soft ground patches for texture.
  for (let i = 0; i < 90; i++) {
    world.patches.push({
      x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
      r: rng.range(30, 110), tone: rng.pick(['#2c4a2e', '#33522f', '#243d28', '#3a5a33']),
    });
  }
  for (let i = 0; i < 70; i++) {
    world.flowers.push({
      x: rng.range(40, WORLD_W - 40), y: rng.range(40, WORLD_H - 40),
      color: rng.pick(['#e8a2c0', '#f2d06b', '#c9a7eb', '#f5f5f5']),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  const farFromPond = (x, y, pad) => {
    const dx = (x - world.pond.x) / (world.pond.rx + pad);
    const dy = (y - world.pond.y) / (world.pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };
  const farFromSpawn = (x, y) => Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) > 160;

  const scatter = (count, minGap, make) => {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard++ < count * 40) {
      const x = rng.range(60, WORLD_W - 60);
      const y = rng.range(60, WORLD_H - 60);
      if (!farFromPond(x, y, 30) || !farFromSpawn(x, y)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < minGap)) continue;
      const node = make(x, y, rng);
      placed.push(node);
    }
    return placed;
  };

  world.trees = scatter(64, 90, (x, y, r) => ({
    kind: 'tree', x, y, hp: 3, maxHp: 3, size: r.range(0.85, 1.25),
    sway: r.range(0, Math.PI * 2), yield: 'wood', amount: r.int(2, 3),
  }));
  world.rocks = scatter(34, 100, (x, y, r) => ({
    kind: 'rock', x, y, hp: 4, maxHp: 4, size: r.range(0.8, 1.3),
    yield: 'stone', amount: r.int(2, 3),
  }));
  world.bushes = scatter(26, 110, (x, y, r) => ({
    kind: 'bush', x, y, hp: 2, maxHp: 2, size: r.range(0.9, 1.2),
    yield: 'berries', amount: r.int(2, 4), regrow: 0,
  }));
  world.grass = scatter(46, 70, (x, y, r) => ({
    kind: 'grass', x, y, hp: 1, maxHp: 1, size: r.range(0.8, 1.3),
    yield: 'fiber', amount: r.int(1, 2),
  }));

  // Drifting ember motes for mood, spawned around the map.
  for (let i = 0; i < 40; i++) {
    world.embers.push({
      x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
      vy: rng.range(-8, -3), vx: rng.range(-4, 4), size: rng.range(1, 2.6),
      phase: rng.range(0, Math.PI * 2),
    });
  }
  return world;
}

// A node is gone when its hp hits zero; bushes regrow after a while instead of vanishing.
export function harvestNode(world, node) {
  node.hp -= 1;
  if (node.hp > 0) return { done: false, yield: node.yield, amount: 0 };
  if (node.kind === 'bush') {
    node.hp = node.maxHp;
    node.regrow = 45; // seconds before berries return
    return { done: true, yield: node.yield, amount: node.amount };
  }
  const list = node.kind === 'tree' ? world.trees
    : node.kind === 'rock' ? world.rocks : world.grass;
  const i = list.indexOf(node);
  if (i >= 0) list.splice(i, 1);
  return { done: true, yield: node.yield, amount: node.amount };
}

export function updateWorld(world, dt, timeOfDay) {
  for (const b of world.bushes) if (b.regrow > 0) b.regrow -= dt;
  for (const e of world.embers) {
    e.y += e.vy * dt;
    e.x += (e.vx + Math.sin(timeOfDay * 0.7 + e.phase) * 3) * dt;
    if (e.y < -10) { e.y = WORLD_H + 10; e.x = Math.random() * WORLD_W; }
  }
}

export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}
