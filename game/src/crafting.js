// crafting.js — recipes and buildings. Gathering only matters because it feeds
// crafting, and crafting only matters because it answers a danger: fire holds
// the night back, a spear answers the wolves, cooked meat answers hunger.
import { hasItems, spendItems, addItem } from './inventory.js';

export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', icon: '🔥', kind: 'place',
    cost: { wood: 5, stone: 3 },
    desc: 'Warmth, light, cooking. Wolves keep their distance.',
  },
  {
    id: 'torch', name: 'Torch', icon: '🕯️', kind: 'item',
    cost: { wood: 2, fiber: 1 },
    desc: 'A carried flame. +warmth at night, wolves hesitate.',
  },
  {
    id: 'spear', name: 'Spear', icon: '🗡️', kind: 'item',
    cost: { wood: 3, stone: 2 },
    desc: 'Melee reach and real damage against wolves.',
  },
  {
    id: 'spikes', name: 'Wooden Spikes', icon: '🪵', kind: 'place',
    cost: { wood: 4 },
    desc: 'A ring of sharpened stakes. Wolves hurt themselves on it.',
  },
  {
    id: 'cooked', name: 'Cooked Meat', icon: '🍗', kind: 'item',
    cost: { meat: 1 }, needsFire: true,
    desc: 'Roast raw meat at a campfire. A real meal.',
  },
  {
    id: 'bandage', name: 'Bandage', icon: '🩹', kind: 'item',
    cost: { fiber: 2, berries: 1 },
    desc: 'Mends 30 health. Press the slot key, then click to use.',
  },
];

export function createBuildings() {
  return { campfires: [], spikes: [] };
}

export function canCraft(inv, recipe, nearFire) {
  if (recipe.needsFire && !nearFire) return { ok: false, why: 'Needs a campfire nearby' };
  if (!hasItems(inv, recipe.cost)) return { ok: false, why: 'Not enough resources' };
  return { ok: true, why: '' };
}

// Craft an item recipe (torch, spear, cooked meat, bandage).
export function craftItem(inv, recipe, nearFire) {
  const check = canCraft(inv, recipe, nearFire);
  if (!check.ok) return check;
  spendItems(inv, recipe.cost);
  addItem(inv, recipe.id === 'cooked' ? 'cooked' : recipe.id, 1);
  return { ok: true, why: `Crafted ${recipe.name}!` };
}

// Place a building at a world position; returns the placed building or null.
export function placeBuilding(buildings, recipe, x, y) {
  if (recipe.id === 'campfire') {
    const b = { kind: 'campfire', x, y, r: 150, lit: true, fuel: 120 };
    buildings.campfires.push(b);
    return b;
  }
  if (recipe.id === 'spikes') {
    const b = { kind: 'spikes', x, y, r: 46, hp: 3 };
    buildings.spikes.push(b);
    return b;
  }
  return null;
}

export function nearestCampfire(buildings, x, y, maxDist = 170) {
  let best = null;
  let bestD = maxDist;
  for (const f of buildings.campfires) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

export function updateBuildings(buildings, dt, raining) {
  for (const f of buildings.campfires) {
    f.fuel -= dt * (raining ? 1.6 : 1);
    if (f.fuel <= 0) f.lit = false;
  }
}
