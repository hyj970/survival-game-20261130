// input.js — keyboard and mouse state, translated into game intents.
// WASD / arrows move, Shift sprints, E gathers or uses, C opens crafting,
// Tab or I opens the pack, 1-0 pick a hotbar slot, Esc pauses, M mutes.
export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false, sprint: false,
    mouseX: 0, mouseY: 0, mouseWorldX: 0, mouseWorldY: 0,
    clicked: false, clickWorldX: 0, clickWorldY: 0,
    pressedKeys: new Set(),
    queue: [], // one-shot actions: { type: 'gather' | 'use' | 'craft' | ... }
  };

  const keyMap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const dir = keyMap[e.code];
    if (dir) { input[dir] = true; e.preventDefault(); }
    input.pressedKeys.add(e.code);
    if (e.code === 'KeyE') input.queue.push({ type: 'gather' });
    if (e.code === 'KeyC') input.queue.push({ type: 'toggleCraft' });
    if (e.code === 'Tab' || e.code === 'KeyI') { input.queue.push({ type: 'togglePack' }); e.preventDefault(); }
    if (e.code === 'KeyF') input.queue.push({ type: 'use' });
    if (e.code === 'KeyR') input.queue.push({ type: 'restart' });
    if (e.code === 'KeyM') input.queue.push({ type: 'mute' });
    if (e.code === 'Escape') input.queue.push({ type: 'pause' });
    if (e.code === 'Space') { input.queue.push({ type: 'gather' }); e.preventDefault(); }
    if (/^Digit[0-9]$/.test(e.code)) {
      const n = Number(e.code.slice(5));
      input.queue.push({ type: 'slot', index: n === 0 ? 9 : n - 1 });
    }
  });
  window.addEventListener('keyup', (e) => {
    const dir = keyMap[e.code];
    if (dir) input[dir] = false;
    input.pressedKeys.delete(e.code);
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
    input.clicked = true;
    input.clickWorldX = input.mouseWorldX;
    input.clickWorldY = input.mouseWorldY;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.sprint = false;
  });
  return input;
}

// Translate screen-space mouse into world space with the camera.
export function updateMouseWorld(input, camera) {
  input.mouseWorldX = input.mouseX + camera.x;
  input.mouseWorldY = input.mouseY + camera.y;
  if (input.clicked) {
    input.clickWorldX = input.mouseWorldX;
    input.clickWorldY = input.mouseWorldY;
  }
}

export function drainClick(input) {
  const was = input.clicked;
  input.clicked = false;
  return was;
}

export function drainQueue(input) {
  const q = input.queue;
  input.queue = [];
  return q;
}
