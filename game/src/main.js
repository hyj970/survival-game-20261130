// main.js — Emberfall Vale: the game loop, the day/night clock, and every
// interaction (gather, attack, craft, build, eat). Survive 5 days; dawn of
// Day 6 is the win.
import { createWorld, harvestNode, updateWorld, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, updateNeeds, hurtPlayer } from './player.js';
import { createInventory, addItem, eatSelected, HOTBAR_SIZE } from './inventory.js';
import { RECIPES, createBuildings, craftItem, placeBuilding, nearestCampfire, updateBuildings } from './crafting.js';
import { createWolves, spawnNightWolves, updateWolves, hitWolvesAt } from './enemies.js';
import { createAudio, sfx, setNightMix, unlockAudio, toggleMute } from './audio.js';
import { createInput, updateMouseWorld, drainClick, drainQueue } from './input.js';
import { render, cameraFor } from './render.js';
import { makeRng, hashSeed } from './rng.js';

const DAY_LENGTH = 150; // seconds per full day
const WIN_DAY = 6;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame(seedText, input) {
  const seed = hashSeed(seedText || `vale-${Date.now()}`);
  const rng = makeRng(seed);
  return {
    seed,
    rng,
    world: createWorld(seed),
    player: createPlayer(),
    inventory: createInventory(),
    buildings: createBuildings(),
    wolves: createWolves(),
    day: 1,
    timeOfDay: 0.08, // morning
    elapsed: 0,
    screen: 'title',
    craftOpen: false,
    packOpen: false,
    placing: null,
    toasts: [],
    wolvesSlain: 0,
    objective: 'Gather wood, stone and fiber before dusk.',
    raining: false,
    rainTimer: 40,
    nearFire: false,
    camera: { x: 0, y: 0 },
    nightSpawned: false,
    audio: createAudio(),
    input,
    duskWarned: false,
  };
}

let g = newGame('emberfall-vale', createInput(canvas));

function toast(text) {
  g.toasts.push({ text, life: 4 });
  if (g.toasts.length > 4) g.toasts.shift();
}

function isNight() {
  return g.timeOfDay >= 0.5 && g.timeOfDay < 0.92;
}

function nightAmount() {
  if (g.timeOfDay < 0.45) return 0;
  if (g.timeOfDay < 0.55) return (g.timeOfDay - 0.45) / 0.1;
  if (g.timeOfDay < 0.92) return 1;
  return 1 - (g.timeOfDay - 0.92) / 0.08;
}

// ---- actions ----

function nearestNode(maxDist) {
  const p = g.player;
  const all = [
    ...g.world.trees, ...g.world.rocks,
    ...g.world.bushes.filter((b) => b.regrow <= 0), ...g.world.grass,
  ];
  let best = null, bestD = maxDist;
  for (const n of all) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearestWolf(maxDist) {
  let best = null, bestD = maxDist;
  for (const w of g.wolves) {
    const d = Math.hypot(w.x - g.player.x, w.y - g.player.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function swingAt(wx, wy) {
  const p = g.player;
  if (p.attackCooldown > 0) return;
  p.attackCooldown = 0.28;
  p.swing = 0.28;
  // Wolves first — a swing at a wolf is a fight, not a harvest.
  const wolf = hitWolvesAt(g.wolves, wx, wy, p.hasSpear ? 78 : 60, p.hasSpear ? 2 : 1);
  if (wolf) {
    sfx.chop(g.audio);
    if (wolf.hp <= 0) {
      g.wolvesSlain += 1;
      addItem(g.inventory, 'meat', 2);
      sfx.wolfDie(g.audio);
      toast('Wolf slain! +2 raw meat — cook it at a campfire.');
    } else {
      toast('You hit the wolf!');
    }
    return;
  }
  // A campfire drinks wood: click it with wood in the pack to stoke it.
  const fire = nearestCampfire(g.buildings, wx, wy, 60);
  if (fire && g.inventory.counts.wood > 0) {
    g.inventory.counts.wood -= 1;
    fire.fuel = Math.min(180, fire.fuel + 30);
    fire.lit = true;
    sfx.fire(g.audio);
    toast('Stoked the campfire (+30 fuel).');
    return;
  }
  // Otherwise: gather the nearest node to the click, if it is in reach.
  const node = nearestNode(110);
  if (node && Math.hypot(node.x - wx, node.y - wy) < 70) {
    sfx.chop(g.audio);
    const res = harvestNode(g.world, node);
    if (res.done) {
      addItem(g.inventory, res.yield, res.amount);
      sfx.pickup(g.audio);
      const names = { wood: 'wood', stone: 'stone', berries: 'berries', fiber: 'fiber' };
      toast(`+${res.amount} ${names[res.yield] || res.yield}`);
    }
    return;
  }
  // A swing at empty air still makes a sound, so the input always reads.
  sfx.chop(g.audio);
}

function gatherKey() {
  const p = g.player;
  const wolf = nearestWolf(p.hasSpear ? 78 : 60);
  if (wolf) { swingAt(wolf.x, wolf.y); return; }
  const node = nearestNode(110);
  if (node) { swingAt(node.x, node.y); return; }
  const fire = nearestCampfire(g.buildings, p.x, p.y, 70);
  if (fire && g.inventory.counts.wood > 0) { swingAt(fire.x, fire.y); return; }
  toast('Nothing in reach — walk up to a tree, rock, bush or wolf.');
}

function tryPlaceBuilding(wx, wy) {
  const recipe = RECIPES.find((r) => r.id === g.placing);
  if (!recipe) { g.placing = null; return; }
  const cost = recipe.cost;
  const ok = Object.entries(cost).every(([k, v]) => (g.inventory.counts[k] || 0) >= v);
  if (!ok) {
    toast(`Not enough resources for ${recipe.name}.`);
    g.placing = null;
    return;
  }
  for (const [k, v] of Object.entries(cost)) g.inventory.counts[k] -= v;
  placeBuilding(g.buildings, recipe, wx, wy);
  sfx.fire(g.audio);
  toast(`${recipe.name} built!`);
  g.placing = null;
}

function clickCraftPanel(mx, my) {
  const x0 = 1280 - 330, y0 = 116, w = 318;
  if (mx < x0 || mx > x0 + w || my < y0 || my > y0 + 30 + RECIPES.length * 62) return false;
  const i = Math.floor((my - y0 - 34) / 62);
  if (i < 0 || i >= RECIPES.length) return true;
  const recipe = RECIPES[i];
  if (recipe.kind === 'place') {
    const ok = Object.entries(recipe.cost).every(([k, v]) => (g.inventory.counts[k] || 0) >= v);
    if (!ok) { toast(`Not enough resources for ${recipe.name}.`); return true; }
    g.placing = recipe.id;
    toast(`Placing ${recipe.name} — click the ground. Right-click / Esc to cancel.`);
    return true;
  }
  const res = craftItem(g.inventory, recipe, !!g.nearFire);
  if (res.ok) {
    sfx.craft(g.audio);
    if (recipe.id === 'torch') g.player.torchLit = true;
    if (recipe.id === 'spear') g.player.hasSpear = true;
    toast(res.why);
  } else {
    toast(res.why);
  }
  return true;
}

function clickHotbar(mx, my) {
  const slotW = 52, gap = 6;
  const total = HOTBAR_SIZE * slotW + (HOTBAR_SIZE - 1) * gap;
  const x0 = (1280 - total) / 2;
  const y0 = 720 - 64;
  if (mx < x0 - 8 || mx > x0 + total + 8 || my < y0 - 8 || my > y0 + slotW + 8) return false;
  const i = Math.floor((mx - x0) / (slotW + gap));
  if (i >= 0 && i < HOTBAR_SIZE) {
    g.inventory.selected = i;
    sfx.click(g.audio);
  }
  return true;
}

function handleClick(mx, my) {
  unlockAudio(g.audio);
  if (g.screen === 'title') { g.screen = 'play'; sfx.dawn(g.audio); return; }
  if (g.screen === 'over' || g.screen === 'win') return;
  if (g.screen === 'paused') return;
  if (g.craftOpen && clickCraftPanel(mx, my)) return;
  if (clickHotbar(mx, my)) return;
  const wx = mx + g.camera.x, wy = my + g.camera.y;
  if (g.placing) { tryPlaceBuilding(wx, wy); return; }
  swingAt(wx, wy);
}

function handleQueue() {
  for (const a of drainQueue(g.input)) {
    if (a.type === 'restart' && (g.screen === 'over' || g.screen === 'win')) {
      const keepInput = g.input;
      g = newGame(`emberfall-vale-${Date.now()}`, keepInput);
      window.__game = g;
      g.screen = 'play';
      continue;
    }
    if (a.type === 'mute') {
      const muted = toggleMute(g.audio);
      toast(muted ? 'Sound muted (M to unmute)' : 'Sound on');
      continue;
    }
    if (a.type === 'pause') {
      if (g.screen === 'play') { g.screen = 'paused'; g.placing = null; }
      else if (g.screen === 'paused') g.screen = 'play';
      continue;
    }
    if (g.screen !== 'play') continue;
    if (a.type === 'gather') gatherKey();
    else if (a.type === 'toggleCraft') { g.craftOpen = !g.craftOpen; g.packOpen = false; sfx.click(g.audio); }
    else if (a.type === 'togglePack') { g.packOpen = !g.packOpen; g.craftOpen = false; sfx.click(g.audio); }
    else if (a.type === 'use') {
      const msg = eatSelected(g.inventory, g.player);
      if (msg) { sfx.eat(g.audio); toast(msg); }
      else toast('Nothing usable in the selected slot.');
    } else if (a.type === 'slot') {
      g.inventory.selected = a.index;
      sfx.click(g.audio);
    }
  }
}

// ---- day / night ----

function advanceClock(dt) {
  const before = g.timeOfDay;
  g.timeOfDay += dt / DAY_LENGTH;
  if (g.timeOfDay >= 1) {
    g.timeOfDay -= 1;
    g.day += 1;
    g.nightSpawned = false;
    g.duskWarned = false;
    if (g.day >= WIN_DAY) {
      g.screen = 'win';
      sfx.dawn(g.audio);
      return;
    }
    sfx.dawn(g.audio);
    toast(`☀️ Dawn of Day ${g.day} — you survived the night!`);
    for (const w of g.wolves) w.state = 'flee';
  }
  if (!g.duskWarned && before < 0.45 && g.timeOfDay >= 0.45) {
    g.duskWarned = true;
    sfx.dusk(g.audio);
    toast('🌇 Dusk — get to your fire. The wolves are coming.');
  }
  if (!g.nightSpawned && g.timeOfDay >= 0.5) {
    g.nightSpawned = true;
    const n = spawnNightWolves(g.wolves, g.day, g.rng);
    sfx.howl(g.audio);
    toast(`🐺 ${n} ${n === 1 ? 'wolf' : 'wolves'} slip out of the dark treeline…`);
  }
  // Weather: a passing shower now and then, worse for fires.
  g.rainTimer -= dt;
  if (g.rainTimer <= 0) {
    g.raining = !g.raining;
    g.rainTimer = g.raining ? g.rng.range(12, 25) : g.rng.range(35, 80);
    if (g.raining) toast('🌧️ Rain — campfires burn faster. Stay warm.');
  }
  setNightMix(g.audio, nightAmount());
}

// ---- frame ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateMouseWorld(g.input, g.camera);
  handleQueue();
  if (drainClick(g.input)) handleClick(g.input.mouseX, g.input.mouseY);
  if (g.screen === 'play') {
    g.elapsed += dt;
    advanceClock(dt);
    updatePlayer(g.player, g.input, g.world, dt);
    updateWorld(g.world, dt, g.timeOfDay);
    updateBuildings(g.buildings, dt, g.raining);
    g.nearFire = !!nearestCampfire(g.buildings, g.player.x, g.player.y, 170);
    updateNeeds(g.player, dt, isNight(), g.nearFire, g.raining);
    const bite = updateWolves(g.wolves, g.player, g.buildings, dt, isNight(), g.rng);
    if (bite) {
      hurtPlayer(g.player, 12);
      sfx.hurt(g.audio);
      toast('A wolf bit you! (−12 health)');
    }
    g.camera = cameraFor(g.player);
    // Objective line follows the phase of the day.
    if (isNight()) g.objective = g.nearFire ? 'By the fire — safe for now. Watch the treeline.' : 'Night! Reach firelight or fight.';
    else if (g.timeOfDay >= 0.45) g.objective = 'Dusk — finish gathering, light a fire.';
    else if (g.inventory.counts.wood >= 5 && g.inventory.counts.stone >= 3 && g.buildings.campfires.length === 0) g.objective = 'You can build a campfire — press C!';
    else g.objective = 'Gather wood, stone and fiber before dusk.';
    for (const t of g.toasts) t.life -= dt * 0.55;
    g.toasts = g.toasts.filter((t) => t.life > 0);
    if (g.player.health <= 0) {
      g.screen = 'over';
      sfx.wolfDie(g.audio);
    }
  } else if (g.screen === 'title') {
    g.elapsed += dt;
    g.camera = cameraFor(g.player);
  }
  render(ctx, g);
  requestAnimationFrame(frame);
}

// ---- screenshot staging (?shot=day|build|night|feast) ----
function stageShot(kind) {
  g.screen = 'play';
  const p = g.player;
  const inv = g.inventory;
  inv.counts.wood = 14; inv.counts.stone = 9; inv.counts.fiber = 8; inv.counts.berries = 6;
  if (kind === 'day') {
    g.timeOfDay = 0.2;
    p.x = 1150; p.y = 900;
    g.objective = 'Gather wood, stone and fiber before dusk.';
    toast('Chopped a pine! +3 wood');
  } else if (kind === 'build') {
    g.timeOfDay = 0.42;
    p.x = 1120; p.y = 960; // stand clear of the fire so its label stays readable
    inv.counts.meat = 2;
    placeBuilding(g.buildings, RECIPES.find((r) => r.id === 'campfire'), 1200, 820);
    placeBuilding(g.buildings, RECIPES.find((r) => r.id === 'spikes'), 1300, 950);
    g.craftOpen = true;
    g.nearFire = true;
    toast('Campfire built! Warmth and cooking.');
  } else if (kind === 'night') {
    g.timeOfDay = 0.68;
    p.x = 1130; p.y = 950; // stand clear of the fire so its label stays readable
    p.torchLit = true;
    p.hasSpear = true;
    inv.counts.torch = 1; inv.counts.spear = 1; inv.counts.meat = 2;
    placeBuilding(g.buildings, RECIPES.find((r) => r.id === 'campfire'), 1200, 820);
    g.wolves.push(
      { x: 980, y: 780, hp: 3, speed: 120, attackCooldown: 0, howl: 0, phase: 0, state: 'chase', biteTimer: 0 },
      { x: 1440, y: 760, hp: 2, speed: 125, attackCooldown: 0, howl: 0, phase: 1, state: 'chase', biteTimer: 0 },
      { x: 1360, y: 1080, hp: 3, speed: 118, attackCooldown: 0, howl: 0, phase: 2, state: 'chase', biteTimer: 0 },
    );
    g.nightSpawned = true;
    p.health = 82; p.hunger = 64; p.warmth = 71;
    toast('🐺 3 wolves slip out of the dark treeline…');
  } else if (kind === 'feast') {
    g.timeOfDay = 0.55;
    p.x = 1400; p.y = 1000; // right of the pack panel so nothing hides behind it
    inv.counts.meat = 3; inv.counts.cooked = 2; inv.counts.bandage = 1;
    placeBuilding(g.buildings, RECIPES.find((r) => r.id === 'campfire'), 1500, 880);
    g.packOpen = true;
    g.nearFire = true;
    p.hunger = 58;
    toast('Cooked meat ready! (+45 hunger)');
  }
  g.camera = cameraFor(p);
  g.nearFire = !!nearestCampfire(g.buildings, p.x, p.y, 170);
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot);

window.__game = g;
document.getElementById('status').textContent = 'Emberfall Vale loaded.';
requestAnimationFrame(frame);
