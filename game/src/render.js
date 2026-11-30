// render.js — every pixel of Emberfall Vale: the vale itself, the survivor, the
// wolves, campfire light cutting through the night, and a HUD drawn in the same
// hand-painted palette as the world.
import { WORLD_W, WORLD_H } from './world.js';
import { ITEMS, HOTBAR_SIZE } from './inventory.js';
import { RECIPES } from './crafting.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;
const lctx = lightCanvas.getContext('2d');

export function cameraFor(player) {
  return {
    x: Math.max(0, Math.min(WORLD_W - VIEW_W, player.x - VIEW_W / 2)),
    y: Math.max(0, Math.min(WORLD_H - VIEW_H, player.y - VIEW_H / 2)),
  };
}

function nightAlpha(g) {
  // 0 in full day, ramping to 0.72 in deep night; dawn/dusk in between.
  const t = g.timeOfDay; // 0..1, 0 = dawn
  if (t < 0.45) return 0;
  if (t < 0.55) return ((t - 0.45) / 0.1) * 0.72;
  if (t < 0.92) return 0.72;
  return (1 - (t - 0.92) / 0.08) * 0.72;
}

function skyTint(g) {
  const t = g.timeOfDay;
  if (t < 0.45) return 'rgba(255, 190, 120, 0)'; // day: no tint
  if (t < 0.55) return `rgba(255, 120, 60, ${((t - 0.45) / 0.1) * 0.18})`; // dusk orange
  if (t < 0.92) return 'rgba(20, 30, 90, 0.10)'; // night blue
  return `rgba(255, 170, 110, ${(1 - (t - 0.92) / 0.08) * 0.16})`; // dawn
}

export function render(ctx, g) {
  const cam = g.camera;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGround(ctx, g, cam);
  drawPond(ctx, g, cam);
  drawNodes(ctx, g, cam);
  drawBuildings(ctx, g, cam);
  drawWolves(ctx, g, cam);
  drawPlayer(ctx, g, cam);
  drawParticles(ctx, g, cam);
  drawLighting(ctx, g, cam);
  drawHUD(ctx, g);
  if (g.screen !== 'play') drawScreenOverlay(ctx, g);
}

function drawGround(ctx, g, cam) {
  ctx.fillStyle = '#2e4d2c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const p of g.world.patches) {
    const x = p.x - cam.x, y = p.y - cam.y;
    if (x < -140 || x > VIEW_W + 140 || y < -140 || y > VIEW_H + 140) continue;
    ctx.fillStyle = p.tone;
    ctx.beginPath();
    ctx.ellipse(x, y, p.r, p.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Map border: a ring of dark pines hemming the vale in.
  ctx.fillStyle = '#1d331f';
  ctx.fillRect(-cam.x, -cam.y, WORLD_W, 26);
  ctx.fillRect(-cam.x, WORLD_H - 26 - cam.y, WORLD_W, 26);
  ctx.fillRect(-cam.x, -cam.y, 26, WORLD_H);
  ctx.fillRect(WORLD_W - 26 - cam.x, -cam.y, 26, WORLD_H);
  for (const f of g.world.flowers) {
    const x = f.x - cam.x, y = f.y - cam.y;
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPond(ctx, g, cam) {
  const p = g.world.pond;
  const x = p.x - cam.x, y = p.y - cam.y;
  const shimmer = Math.sin(g.elapsed * 1.4) * 4;
  ctx.fillStyle = '#2f6f8f';
  ctx.beginPath();
  ctx.ellipse(x, y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 200, 235, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x - 30 + shimmer, y - 12, p.rx * 0.55, p.ry * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(x, y, p.rx + 4, p.ry + 4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8e0c8';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Stillwater Pond', x, y + 4);
}

function drawNodes(ctx, g, cam) {
  const drawables = [];
  for (const t of g.world.trees) drawables.push({ y: t.y, f: () => drawTree(ctx, t, cam, g) });
  for (const r of g.world.rocks) drawables.push({ y: r.y, f: () => drawRock(ctx, r, cam) });
  for (const b of g.world.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b, cam) });
  for (const gr of g.world.grass) drawables.push({ y: gr.y, f: () => drawGrass(ctx, gr, cam) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();
}

function drawTree(ctx, t, cam, g) {
  const x = t.x - cam.x, y = t.y - cam.y;
  if (x < -80 || x > VIEW_W + 80 || y < -120 || y > VIEW_H + 80) return;
  const s = t.size;
  const sway = Math.sin(g.elapsed * 0.9 + t.sway) * 3;
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(x - 5 * s, y - 14 * s, 10 * s, 18 * s);
  ctx.fillStyle = '#2a5c2e';
  ctx.beginPath();
  ctx.moveTo(x + sway - 34 * s, y - 6 * s);
  ctx.lineTo(x + sway, y - 78 * s);
  ctx.lineTo(x + sway + 34 * s, y - 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#35703a';
  ctx.beginPath();
  ctx.moveTo(x + sway - 26 * s, y - 34 * s);
  ctx.lineTo(x + sway, y - 92 * s);
  ctx.lineTo(x + sway + 26 * s, y - 34 * s);
  ctx.closePath();
  ctx.fill();
  if (t.hp < t.maxHp) drawHpPips(ctx, x, y - 100 * s, t.hp, t.maxHp);
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x, y = r.y - cam.y;
  if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) return;
  const s = r.size;
  ctx.fillStyle = '#8b9096';
  ctx.beginPath();
  ctx.ellipse(x, y, 30 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a9adb2';
  ctx.beginPath();
  ctx.ellipse(x - 6 * s, y - 6 * s, 18 * s, 12 * s, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e7378';
  ctx.beginPath();
  ctx.ellipse(x + 12 * s, y + 6 * s, 10 * s, 6 * s, 0.4, 0, Math.PI * 2);
  ctx.fill();
  if (r.hp < r.maxHp) drawHpPips(ctx, x, y - 34 * s, r.hp, r.maxHp);
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
  const s = b.size;
  ctx.fillStyle = '#3f7038';
  ctx.beginPath();
  ctx.arc(x - 14 * s, y, 16 * s, 0, Math.PI * 2);
  ctx.arc(x + 14 * s, y, 16 * s, 0, Math.PI * 2);
  ctx.arc(x, y - 12 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  if (b.regrow <= 0) {
    ctx.fillStyle = '#c65b7c';
    for (const [dx, dy] of [[-12, -8], [8, -14], [14, 2], [-4, 4], [2, -4]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (b.hp < b.maxHp) drawHpPips(ctx, x, y - 36 * s, b.hp, b.maxHp);
}

function drawGrass(ctx, gr, cam) {
  const x = gr.x - cam.x, y = gr.y - cam.y;
  if (x < -40 || x > VIEW_W + 40 || y < -40 || y > VIEW_H + 40) return;
  ctx.strokeStyle = '#c9b458';
  ctx.lineWidth = 2.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 6 * gr.size, y);
    ctx.quadraticCurveTo(x + i * 8 * gr.size, y - 14 * gr.size, x + i * 10 * gr.size, y - 20 * gr.size);
    ctx.stroke();
  }
}

function drawHpPips(ctx, x, y, hp, max) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 14, y - 4, 28, 7);
  ctx.fillStyle = '#f2b544';
  ctx.fillRect(x - 13, y - 3, 26 * (hp / max), 5);
}

function drawBuildings(ctx, g, cam) {
  for (const s of g.buildings.spikes) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
    ctx.fillStyle = '#7a5a36';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = x + Math.cos(a) * 34, py = y + Math.sin(a) * 34;
      ctx.beginPath();
      ctx.moveTo(px - 5, py + 6);
      ctx.lineTo(px, py - 26);
      ctx.lineTo(px + 5, py + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`spikes ${'♥'.repeat(Math.max(0, s.hp))}`, x, y + 52);
  }
  for (const f of g.buildings.campfires) {
    const x = f.x - cam.x, y = f.y - cam.y;
    if (x < -200 || x > VIEW_W + 200 || y < -200 || y > VIEW_H + 200) continue;
    ctx.fillStyle = '#8b9096';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 26, y + Math.sin(a) * 14, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 6); ctx.lineTo(x + 20, y + 6);
    ctx.moveTo(x + 20, y - 6); ctx.lineTo(x - 20, y + 6);
    ctx.stroke();
    if (f.lit) {
      const flick = Math.sin(g.elapsed * 11 + x) * 4 + Math.sin(g.elapsed * 23) * 2;
      const grad = ctx.createRadialGradient(x, y - 8, 4, x, y - 8, 46 + flick);
      grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      grad.addColorStop(0.5, 'rgba(255, 140, 50, 0.75)');
      grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y - 8, 46 + flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.moveTo(x, y - 34 - flick);
      ctx.quadraticCurveTo(x + 12, y - 12, x, y - 2);
      ctx.quadraticCurveTo(x - 12, y - 12, x, y - 34 - flick);
      ctx.fill();
      ctx.fillStyle = '#f2b544';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAMPFIRE — warmth & cooking', x, y + 60);
    } else {
      ctx.fillStyle = '#cfd3d6';
      ctx.font = '12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('cold ashes (out of fuel)', x, y + 44);
    }
  }
}

function drawWolves(ctx, g, cam) {
  for (const w of g.wolves) {
    const x = w.x - cam.x, y = w.y - cam.y;
    if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) continue;
    const dir = g.player.x >= w.x ? 1 : -1;
    const bob = Math.sin(w.phase + g.elapsed * 6) * 2;
    ctx.fillStyle = '#5a5f6b';
    // tail
    ctx.beginPath();
    ctx.moveTo(x - dir * 22, y - 6 + bob);
    ctx.quadraticCurveTo(x - dir * 38, y - 16 + bob, x - dir * 34, y - 2 + bob);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#4a4f5a';
    ctx.stroke();
    // body
    ctx.fillStyle = '#6b707c';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // head
    ctx.beginPath();
    ctx.arc(x + dir * 24, y - 6 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    // ears
    ctx.beginPath();
    ctx.moveTo(x + dir * 18, y - 14 + bob); ctx.lineTo(x + dir * 16, y - 26 + bob); ctx.lineTo(x + dir * 24, y - 15 + bob);
    ctx.moveTo(x + dir * 28, y - 14 + bob); ctx.lineTo(x + dir * 28, y - 26 + bob); ctx.lineTo(x + dir * 33, y - 14 + bob);
    ctx.fill();
    // snout
    ctx.fillStyle = '#4a4f5a';
    ctx.beginPath();
    ctx.ellipse(x + dir * 34, y - 4 + bob, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // legs
    ctx.strokeStyle = '#545963';
    ctx.lineWidth = 4;
    for (const lx of [-14, -4, 8, 18]) {
      const step = Math.sin(w.phase + g.elapsed * 9 + lx) * 4;
      ctx.beginPath();
      ctx.moveTo(x + lx, y + 8 + bob);
      ctx.lineTo(x + lx + step, y + 18);
      ctx.stroke();
    }
    // glowing eyes at night
    const eyeGlow = nightAlpha(g) > 0.25 ? '#ff5a3c' : '#2b2b2b';
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(x + dir * 27, y - 9 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // hp pips
    if (w.hp < 3) drawHpPips(ctx, x, y - 34 + bob, w.hp, 3);
    if (w.biteTimer > 0) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SNAP!', x, y - 40);
    }
  }
}

function drawPlayer(ctx, g, cam) {
  const p = g.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  const bob = Math.abs(Math.sin(p.steps)) * 2.5;
  const hurt = p.hurtFlash > 0;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // cloak
  ctx.fillStyle = hurt ? '#c65b5b' : '#7a4a2e';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 14);
  ctx.quadraticCurveTo(x - 15, y - 8, x, y - 12);
  ctx.quadraticCurveTo(x + 15, y - 8, x + 13, y + 14);
  ctx.closePath();
  ctx.fill();
  // head + hood
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(x, y - 16, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hurt ? '#c65b5b' : '#7a4a2e';
  ctx.beginPath();
  ctx.arc(x, y - 19, 10, Math.PI, 0);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(x + p.facing * 3 - 2.5, y - 16, 1.6, 0, Math.PI * 2);
  ctx.arc(x + p.facing * 3 + 2.5, y - 16, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // held tool: axe, or spear when crafted
  const swing = p.swing > 0 ? Math.sin((p.swing / 0.28) * Math.PI) * -1.2 : 0;
  ctx.save();
  ctx.translate(x + p.facing * 12, y - 2 - bob);
  ctx.rotate(p.facing * 0.5 + swing * p.facing);
  ctx.strokeStyle = p.hasSpear ? '#8a6f4d' : '#6b4a2f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -26);
  ctx.stroke();
  if (p.hasSpear) {
    ctx.fillStyle = '#cfd3d6';
    ctx.beginPath();
    ctx.moveTo(-4, -26); ctx.lineTo(0, -38); ctx.lineTo(4, -26);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(10, -20); ctx.lineTo(0, -14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // torch glow in hand
  if (p.torchLit) {
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(x + p.facing * 16, y - 30 - bob, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // name tag
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Wren, the Vale-keeper', x, y - 46 - bob);
  // build ghost preview
  if (g.placing) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#f2b544';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(g.input.mouseWorldX - cam.x, g.input.mouseWorldY - cam.y, g.placing === 'campfire' ? 30 : 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f2b544';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Click to place ${g.placing} — right-click / Esc to cancel`, g.input.mouseX, g.input.mouseY - 14);
  }
}

function drawParticles(ctx, g, cam) {
  // Ember motes drift up from the vale floor; fireflies wake at night.
  for (const e of g.world.embers) {
    const x = e.x - cam.x, y = e.y - cam.y;
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) continue;
    const a = 0.25 + 0.25 * Math.sin(g.elapsed * 2 + e.phase);
    ctx.fillStyle = `rgba(255, 180, 90, ${Math.max(0.08, a)})`;
    ctx.beginPath();
    ctx.arc(x, y, e.size, 0, Math.PI * 2);
    ctx.fill();
  }
  if (nightAlpha(g) > 0.3) {
    for (let i = 0; i < 24; i++) {
      const fx = ((i * 173.3 + g.elapsed * 6) % WORLD_W);
      const fy = ((i * 97.7 + 200) % WORLD_H);
      const x = fx - cam.x, y = fy - cam.y;
      if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) continue;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(g.elapsed * 2 + i));
      ctx.fillStyle = `rgba(200, 255, 140, ${0.25 + glow * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (g.raining) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i++) {
      const rx = (i * 137.5 + g.elapsed * 420) % (VIEW_W + 40) - 20;
      const ry = (i * 89.3 + g.elapsed * 640) % (VIEW_H + 40) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }
  }
}

function drawLighting(ctx, g, cam) {
  const na = nightAlpha(g);
  if (na <= 0.01 && !g.buildings.campfires.some((f) => f.lit)) {
    ctx.fillStyle = skyTint(g);
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    return;
  }
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.fillStyle = `rgba(6, 10, 38, ${na})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Punch warm holes of light around every flame, then around the player.
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (sx, sy, r, strength) => {
    const grad = lctx.createRadialGradient(sx, sy, 4, sx, sy, r);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(sx, sy, r, 0, Math.PI * 2);
    lctx.fill();
  };
  for (const f of g.buildings.campfires) {
    if (!f.lit) continue;
    hole(f.x - cam.x, f.y - cam.y, 190 + Math.sin(g.elapsed * 9) * 10, 0.92);
  }
  hole(g.player.x - cam.x, g.player.y - cam.y, g.player.torchLit ? 190 : 110, 0.55);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  ctx.fillStyle = skyTint(g);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- HUD ----

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${value}`, x + 5, y + h - 4);
}

function drawHUD(ctx, g) {
  const p = g.player;
  // Top-left vitals panel.
  ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
  ctx.fillRect(12, 12, 268, 108);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, 268, 108);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  const phase = g.timeOfDay < 0.45 ? '☀ Day' : g.timeOfDay < 0.55 ? '🌇 Dusk' : g.timeOfDay < 0.92 ? '🌙 Night' : '🌅 Dawn';
  ctx.fillText(`${phase} ${g.day} — Emberfall Vale`, 22, 34);
  // Day clock dial.
  const cx = 262, cy = 30, r = 11;
  ctx.strokeStyle = '#c9a86a';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const ang = g.timeOfDay * Math.PI * 2 - Math.PI / 2;
  ctx.fillStyle = '#f2b544';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 8, cy + Math.sin(ang) * 8, 3.5, 0, Math.PI * 2);
  ctx.fill();
  bar(ctx, 22, 44, 238, 15, p.health / 100, '#c65b5b', '♥ Health', Math.round(p.health));
  bar(ctx, 22, 64, 238, 15, p.hunger / 100, '#e8a34c', '🍖 Hunger', Math.round(p.hunger));
  bar(ctx, 22, 84, 238, 15, p.warmth / 100, '#e86a4c', '🔥 Warmth', Math.round(p.warmth));

  // Top-right objective.
  ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
  ctx.fillRect(VIEW_W - 292, 12, 280, 86);
  ctx.strokeStyle = '#c9a86a';
  ctx.strokeRect(VIEW_W - 292, 12, 280, 86);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('Survive 5 days — dawn of Day 6 wins', VIEW_W - 282, 34);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`🐺 Wolves slain: ${g.wolvesSlain}   •   Wolves out: ${g.wolves.length}`, VIEW_W - 282, 56);
  ctx.fillText(g.objective, VIEW_W - 282, 78);

  // Toasts above the hotbar.
  ctx.textAlign = 'center';
  g.toasts.forEach((t, i) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life));
    ctx.fillStyle = 'rgba(12, 20, 16, 0.8)';
    const w = ctx.measureText(t.text).width + 24;
    ctx.fillRect(VIEW_W / 2 - w / 2, VIEW_H - 150 - i * 26, w, 22);
    ctx.fillStyle = '#f2e3c0';
    ctx.font = '13px Georgia, serif';
    ctx.fillText(t.text, VIEW_W / 2, VIEW_H - 134 - i * 26);
    ctx.globalAlpha = 1;
  });

  drawHotbar(ctx, g);
  if (g.craftOpen) drawCraftPanel(ctx, g);
  if (g.packOpen) drawPackPanel(ctx, g);
  // Controls hint, tucked above the hotbar so it never hides behind it.
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · Click/E gather & attack · F eat/use · C craft · I pack · Shift sprint · M mute', 14, VIEW_H - 78);
}

function drawHotbar(ctx, g) {
  const inv = g.inventory;
  const slotW = 52, gap = 6;
  const total = HOTBAR_SIZE * slotW + (HOTBAR_SIZE - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y0 = VIEW_H - 64;
  ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
  ctx.fillRect(x0 - 8, y0 - 8, total + 16, slotW + 16);
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const x = x0 + i * (slotW + gap);
    const key = inv.slots[i];
    ctx.fillStyle = i === inv.selected ? 'rgba(242, 181, 68, 0.35)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y0, slotW, slotW);
    ctx.strokeStyle = i === inv.selected ? '#f2b544' : '#8a7a5a';
    ctx.lineWidth = i === inv.selected ? 2.5 : 1;
    ctx.strokeRect(x, y0, slotW, slotW);
    if (key) {
      const item = ITEMS[key];
      ctx.font = '22px serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.icon, x + slotW / 2, y0 + 26);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(String(inv.counts[key] || 0), x + slotW / 2, y0 + 46);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '10px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1 === 10 ? 0 : i + 1), x + 4, y0 + 11);
  }
}

function drawCraftPanel(ctx, g) {
  const x0 = VIEW_W - 330, y0 = 116, w = 318;
  const h = 30 + RECIPES.length * 62;
  ctx.fillStyle = 'rgba(12, 20, 16, 0.88)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, y0, w, h);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('🔨 Crafting — click a recipe', x0 + 12, y0 + 22);
  RECIPES.forEach((r, i) => {
    const y = y0 + 34 + i * 62;
    const nearFire = !!g.nearFire;
    const affordable = Object.entries(r.cost).every(([k, v]) => (g.inventory.counts[k] || 0) >= v);
    const fireOk = !r.needsFire || nearFire;
    const ok = affordable && fireOk;
    ctx.fillStyle = ok ? 'rgba(242,181,68,0.14)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0 + 8, y, w - 16, 56);
    ctx.font = '20px serif';
    ctx.fillText(r.icon, x0 + 16, y + 26);
    ctx.fillStyle = ok ? '#fff' : '#b8a888';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText(r.name, x0 + 46, y + 18);
    ctx.font = '11px Georgia, serif';
    ctx.fillStyle = '#d8c8a0';
    ctx.fillText(r.desc, x0 + 46, y + 34);
    const cost = Object.entries(r.cost).map(([k, v]) => `${ITEMS[k].icon} ${v}`).join('  ');
    ctx.fillStyle = ok ? '#f2b544' : '#c65b5b';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(cost + (r.needsFire && !nearFire ? '  (needs campfire)' : ''), x0 + 46, y + 50);
  });
}

function drawPackPanel(ctx, g) {
  const x0 = VIEW_W - 330, y0 = 116, w = 300; // right side: never open with the craft panel
  ctx.fillStyle = 'rgba(12, 20, 16, 0.9)';
  ctx.fillRect(x0, y0, w, 250);
  ctx.strokeStyle = '#c9a86a';
  ctx.strokeRect(x0, y0, w, 250);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('🎒 Wren’s Pack', x0 + 12, y0 + 22);
  ctx.font = '12px Georgia, serif';
  let y = y0 + 48;
  for (const [key, item] of Object.entries(ITEMS)) {
    const n = g.inventory.counts[key] || 0;
    if (n <= 0) continue;
    ctx.fillStyle = '#fff';
    ctx.fillText(`${item.icon} ${item.name} × ${n}`, x0 + 14, y);
    ctx.fillStyle = '#b8a888';
    ctx.fillText(item.desc, x0 + 14, y + 14);
    y += 30;
  }
  if (y === y0 + 48) {
    ctx.fillStyle = '#b8a888';
    ctx.fillText('Empty. Chop a pine, crack a rock,', x0 + 14, y);
    ctx.fillText('pick berries — the vale provides.', x0 + 14, y + 16);
  }
}

function drawScreenOverlay(ctx, g) {
  ctx.fillStyle = 'rgba(8, 14, 10, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (g.screen === 'title') {
    ctx.fillStyle = '#f2b544';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERFALL VALE', VIEW_W / 2, 190);
    ctx.fillStyle = '#f2e3c0';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('Gather by day. Craft by firelight. Survive the wolves at night.', VIEW_W / 2, 232);
    ctx.fillStyle = '#fff';
    ctx.font = '16px Georgia, serif';
    ctx.fillText('WASD / arrows — move      Click or E — chop, mine, pick, fight', VIEW_W / 2, 300);
    ctx.fillText('C — craft campfire, torch, spear, spikes      F — eat / use selected item', VIEW_W / 2, 328);
    ctx.fillText('Gather wood, stone, fiber and berries. Build a campfire before dusk.', VIEW_W / 2, 356);
    ctx.fillText('Wolves come at night — fire holds them back, a spear ends them.', VIEW_W / 2, 384);
    ctx.fillText('Survive to the dawn of Day 6 to win. Hunger and cold are patient killers.', VIEW_W / 2, 412);
    ctx.fillStyle = '#f2b544';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('Click anywhere to begin', VIEW_W / 2, 480);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '13px Georgia, serif';
    ctx.fillText('An original game — art, sounds and story made for this vale. No network, no tracking.', VIEW_W / 2, 520);
  } else if (g.screen === 'paused') {
    ctx.fillStyle = '#f2e3c0';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('Paused', VIEW_W / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = '18px Georgia, serif';
    ctx.fillText('Esc to resume — the wolves wait for no one.', VIEW_W / 2, 340);
  } else if (g.screen === 'over') {
    ctx.fillStyle = '#c65b5b';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('The Vale Claims Another', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '18px Georgia, serif';
    ctx.fillText(`Wren survived ${g.day - 1} day${g.day - 1 === 1 ? '' : 's'} and slew ${g.wolvesSlain} ${g.wolvesSlain === 1 ? 'wolf' : 'wolves'}.`, VIEW_W / 2, 330);
    ctx.fillText('Press R to try again — the pines will still be there.', VIEW_W / 2, 362);
  } else if (g.screen === 'win') {
    ctx.fillStyle = '#f2b544';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('Dawn of Day 6 — You Endured!', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '18px Georgia, serif';
    ctx.fillText(`Wren kept the fire lit through five nights and slew ${g.wolvesSlain} wolves.`, VIEW_W / 2, 330);
    ctx.fillText('The vale is yours. Press R to play again.', VIEW_W / 2, 362);
  }
}
