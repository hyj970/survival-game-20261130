// inventory.js — the player's pack: counted stacks, a 10-slot hotbar, and eating.
// Food is the survival loop's other half: berries are quick but small, cooked
// meat is the meal worth a campfire.
export const ITEMS = {
  wood:    { name: 'Wood',    color: '#a0714a', icon: '🪵', desc: 'Pine logs. Build and burn.' },
  stone:   { name: 'Stone',   color: '#9aa0a8', icon: '🪨', desc: 'Grey boulders. Tools and fire rings.' },
  fiber:   { name: 'Fiber',   color: '#c9b458', icon: '🌾', desc: 'Dry grass. Cord, torches, bandages.' },
  berries: { name: 'Berries', color: '#c65b7c', icon: '🫐', desc: 'Sweet valeberries. Eat to stave off hunger.' },
  meat:    { name: 'Raw Meat', color: '#d97b6c', icon: '🍖', desc: 'Wolf meat. Cook it at a campfire first.' },
  cooked:  { name: 'Cooked Meat', color: '#e8a34c', icon: '🍗', desc: 'Roasted over embers. A real meal.' },
  torch:   { name: 'Torch',    color: '#f2b544', icon: '🔥', desc: 'Carried flame. Keeps the cold and the wolves back.' },
  spear:   { name: 'Spear',    color: '#8a6f4d', icon: '🗡️', desc: 'A sharpened pine shaft. Swing at wolves.' },
  bandage: { name: 'Bandage',  color: '#f0e6d2', icon: '🩹', desc: 'Fiber and berry poultice. Mends wounds.' },
};

export const HOTBAR_SIZE = 10;

export function createInventory() {
  return {
    counts: { wood: 0, stone: 0, fiber: 0, berries: 0, meat: 0, cooked: 0, torch: 0, spear: 0, bandage: 0 },
    // Hotbar slots hold item keys in a fixed order the player can rearrange by picking.
    slots: ['wood', 'stone', 'fiber', 'berries', 'meat', 'cooked', 'torch', 'spear', 'bandage', null],
    selected: 0,
  };
}

export function addItem(inv, key, n = 1) {
  inv.counts[key] = (inv.counts[key] || 0) + n;
  return inv.counts[key];
}

export function hasItems(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv.counts[k] || 0) >= v);
}

export function spendItems(inv, cost) {
  if (!hasItems(inv, cost)) return false;
  for (const [k, v] of Object.entries(cost)) inv.counts[k] -= v;
  return true;
}

export function totalCarried(inv) {
  return Object.values(inv.counts).reduce((a, b) => a + b, 0);
}

// Eating: returns a short message for the toast line, or null when nothing edible is selected.
export function eatSelected(inv, player) {
  const key = inv.slots[inv.selected];
  if (key === 'berries' && inv.counts.berries > 0) {
    inv.counts.berries -= 1;
    player.hunger = Math.min(100, player.hunger + 18);
    return 'Ate berries (+18 hunger)';
  }
  if (key === 'cooked' && inv.counts.cooked > 0) {
    inv.counts.cooked -= 1;
    player.hunger = Math.min(100, player.hunger + 45);
    player.health = Math.min(100, player.health + 8);
    return 'Ate cooked meat (+45 hunger, +8 health)';
  }
  if (key === 'meat' && inv.counts.meat > 0) {
    player.hunger = Math.min(100, player.hunger + 8);
    player.health = Math.max(1, player.health - 5);
    return 'Raw meat! (+8 hunger, −5 health — cook it first)';
  }
  if (key === 'bandage' && inv.counts.bandage > 0) {
    inv.counts.bandage -= 1;
    player.health = Math.min(100, player.health + 30);
    return 'Bandaged up (+30 health)';
  }
  return null;
}
