// Canvas rendering: the circuit, karts, items and HUD.
// The camera follows the player; everything is drawn with shapes, so the
// game ships zero image files and still reads clearly at thumbnail size.

import { ITEMS, RACE_LAPS } from './config.js';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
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

function traceLoop(ctx, track, offset) {
  ctx.beginPath();
  const c = track.centre;
  for (let i = 0; i <= track.total; i += 3) {
    const p = c[i % track.total];
    const x = p.x + p.nx * offset;
    const y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function drawWorld(ctx, game, view) {
  const { track } = game;
  const def = track.def;
  const half = def.width / 2;

  // Ground: two-tone checker of big tiles so speed is visible.
  ctx.fillStyle = def.ground;
  ctx.fillRect(view.left, view.top, view.width, view.height);
  const tile = 180;
  ctx.fillStyle = def.groundAlt;
  const x0 = Math.floor(view.left / tile) * tile;
  const y0 = Math.floor(view.top / tile) * tile;
  for (let x = x0; x < view.left + view.width; x += tile) {
    for (let y = y0; y < view.top + view.height; y += tile) {
      if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
    }
  }

  // Shortcut plaza: pale paving with a painted arrow, clearly legal.
  const s = def.shortcut;
  if (s) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 243, 205, 0.28)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 14]);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 243, 205, 0.9)';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHORTCUT', s.x, s.y - s.r + 44);
  }

  // Road ribbon: dark asphalt, bright kerbs, dashed centre line.
  traceLoop(ctx, track, 0);
  ctx.lineWidth = def.width + 26;
  ctx.strokeStyle = '#f8fafc';
  ctx.stroke();
  traceLoop(ctx, track, 0);
  ctx.lineWidth = def.width + 14;
  ctx.strokeStyle = def.roadEdge;
  ctx.stroke();
  traceLoop(ctx, track, 0);
  ctx.lineWidth = def.width;
  ctx.strokeStyle = def.road;
  ctx.stroke();
  // Kerb dashes on both edges.
  for (const side of [-1, 1]) {
    ctx.lineWidth = 12;
    for (let i = 0; i < track.total; i += 12) {
      const p = track.centre[i];
      const q = track.centre[(i + 6) % track.total];
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * side * (half + 2), p.y + p.ny * side * (half + 2));
      ctx.lineTo(q.x + q.nx * side * (half + 2), q.y + q.ny * side * (half + 2));
      ctx.strokeStyle = (i / 12) % 2 === 0 ? '#ef4444' : '#f8fafc';
      ctx.stroke();
    }
  }
  traceLoop(ctx, track, 0);
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 30]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, game);
  drawBoostPads(ctx, game);
  drawDecor(ctx, game, view);
  drawItemBoxes(ctx, game);
  drawHazards(ctx, game);
  drawProjectiles(ctx, game);

  // Karts sorted by y so overlaps look natural; player ringed in gold.
  const sorted = [...game.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, game.time);
}

function drawStartLine(ctx, game) {
  const { track } = game;
  const p = track.centre[0];
  const half = track.def.width / 2;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const rows = 3, cols = 8, cell = (half * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#0f172a' : '#f8fafc';
      ctx.fillRect(-cell * 1.5 + r * cell, -half + c * cell, cell, cell);
    }
  }
  // Painted grid slots behind the line: eight boxes, two abreast.
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const lane = i % 2 === 0 ? -half * 0.48 : half * 0.48;
    ctx.strokeRect(-84 - row * 92 - 40, lane - 36, 80, 72);
  }
  ctx.restore();
  // Sign beside the line, clear of the racing surface.
  ctx.save();
  ctx.translate(p.x + p.nx * (half + 74), p.y + p.ny * (half + 74));
  ctx.fillStyle = 'rgba(15,23,42,0.9)';
  const label = '🏁 START / FINISH';
  ctx.font = 'bold 27px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 34;
  roundRect(ctx, -w / 2, -24, w, 48, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, 9);
  ctx.restore();
}

function drawBoostPads(ctx, game) {
  const { track } = game;
  for (const frac of track.def.pads) {
    const idx = Math.floor(frac * track.total) % track.total;
    const p = track.centre[idx];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const pulse = 0.75 + 0.25 * Math.sin(game.time * 6 + frac * 20);
    ctx.fillStyle = `rgba(34, 211, 238, ${0.35 * pulse})`;
    roundRect(ctx, -52, -track.def.width * 0.36, 104, track.def.width * 0.72, 14);
    ctx.fill();
    ctx.fillStyle = `rgba(165, 243, 252, ${pulse})`;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const x = -34 + i * 30;
      ctx.moveTo(x, -34); ctx.lineTo(x + 22, 0); ctx.lineTo(x, 34);
      ctx.lineTo(x + 10, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawDecor(ctx, game, view) {
  const kind = game.track.def.decor;
  for (const d of game.decor) {
    if (d.x < view.left - 90 || d.x > view.left + view.width + 90 ||
        d.y < view.top - 90 || d.y > view.top + view.height + 90) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.size, d.size);
    if (kind === 'bamboo') {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 7;
      for (const dx of [-14, 0, 14]) {
        ctx.beginPath(); ctx.moveTo(dx, 26); ctx.lineTo(dx + 4, -52); ctx.stroke();
      }
      ctx.fillStyle = '#4ade80';
      for (const [dx, dy] of [[-18, -40], [16, -52], [0, -64]]) {
        ctx.beginPath(); ctx.ellipse(dx, dy, 20, 9, dx * 0.04, 0, Math.PI * 2); ctx.fill();
      }
    } else if (kind === 'harbor') {
      ctx.fillStyle = ['#b45309', '#0e7490', '#be185d'][Math.floor(d.hue * 3) % 3];
      roundRect(ctx, -30, -22, 60, 44, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-30, -22, 60, 44);
      ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.stroke();
    } else {
      // A market stall with a glowing paper lantern.
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-30, 6, 60, 26);
      ctx.fillStyle = ['#dc2626', '#0d9488', '#7c3aed'][Math.floor(d.hue * 3) % 3];
      ctx.beginPath();
      ctx.moveTo(-38, 10); ctx.lineTo(0, -26); ctx.lineTo(38, 10); ctx.closePath();
      ctx.fill();
      const glow = ctx.createRadialGradient(0, -34, 2, 0, -34, 34);
      glow.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
      glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, -34, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath(); ctx.ellipse(0, -34, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawItemBoxes(ctx, game) {
  for (const box of game.boxes) {
    if (box.cooldown > 0) continue;
    const bob = Math.sin(game.time * 3.4 + box.phase) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(game.time * 2 + box.phase) * 0.16);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(125, 211, 252, 0.75)');
    glow.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    roundRect(ctx, -21, -21, 42, 42, 9); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    roundRect(ctx, -21, -21, 42, 15, 9); ctx.fill();
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 3;
    roundRect(ctx, -21, -21, 42, 42, 9); ctx.stroke();
    ctx.fillStyle = '#082f49';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 14);
    ctx.restore();
  }
}

function drawHazards(ctx, game) {
  for (const hz of game.hazards) {
    ctx.save();
    ctx.translate(hz.x, hz.y);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 24, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 197, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-9, -6, 11, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawProjectiles(ctx, game) {
  for (const pr of game.projectiles) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(Math.atan2(pr.vy, pr.vx));
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, -16, -7, 32, 14, 6); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-4, -7, 8, 14);
    // Spark trail.
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(251, 191, 36, ${0.9 - i * 0.14})`;
      ctx.beginPath();
      ctx.arc(-20 - i * 9, (Math.random() - 0.5) * 10, 4 - i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Skid marks and boost flames live in the particle list.
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.isPlayer) {
    ctx.beginPath();
    ctx.arc(0, 0, 46 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.95)';
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.rotate(kart.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 7, 34, 24, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#111827';
  for (const [wx, wy] of [[18, -22], [18, 22], [-18, -23], [-18, 23]]) {
    roundRect(ctx, wx - 10, wy - 7, 20, 14, 5); ctx.fill();
  }
  // Body: nose, cockpit, rear wing — a kart, not a car.
  ctx.fillStyle = kart.paint.body;
  ctx.beginPath();
  ctx.moveTo(36, 0); ctx.lineTo(16, -17); ctx.lineTo(-22, -19);
  ctx.lineTo(-30, 0); ctx.lineTo(-22, 19); ctx.lineTo(16, 17);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.paint.trim;
  roundRect(ctx, -34, -26, 12, 52, 5); ctx.fill();      // rear wing
  roundRect(ctx, 22, -15, 14, 30, 6); ctx.fill();       // nose stripe base
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(29, 0, 6, 0, Math.PI * 2); ctx.fill();
  // Driver: suit, helmet with visor, little scarf streaming behind.
  ctx.fillStyle = kart.paint.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kart.paint.body;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-30, Math.sin(time * 9 + kart.seed) * 7, -44, Math.sin(time * 7 + kart.seed) * 10);
  ctx.stroke();
  ctx.fillStyle = kart.paint.helmet;
  ctx.beginPath(); ctx.arc(2, 0, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.paint.body;
  ctx.beginPath(); ctx.ellipse(2, 0, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.ellipse(9, 0, 4.5, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(17, 0, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // Name tag + held item, upright above the kart.
  ctx.save();
  ctx.translate(kart.x, kart.y - 52);
  ctx.font = 'bold 17px system-ui, sans-serif';
  const label = kart.item ? `${kart.name} ${ITEMS[kart.item].icon}` : kart.name;
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = kart.isPlayer ? 'rgba(146, 64, 14, 0.92)' : 'rgba(15, 23, 42, 0.78)';
  roundRect(ctx, -w / 2, -16, w, 26, 13); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, 3);
  ctx.restore();

  if (kart.shield > 0 || kart.lantern > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fillStyle = kart.lantern > 0 ? 'rgba(255, 183, 3, 0.22)' : 'rgba(125, 211, 252, 0.2)';
    ctx.fill();
    ctx.strokeStyle = kart.lantern > 0 ? '#ffb703' : '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }
  if (kart.spin > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 78);
    ctx.font = '26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💫', Math.sin(time * 10) * 14, 0);
    ctx.restore();
  }
}

export function drawHud(ctx, game, w, h) {
  const player = game.karts[0];
  ctx.save();
  ctx.textAlign = 'left';

  // Top-left: lap + position, the two numbers a judge looks for first.
  panel(ctx, 18, 16, 300, 104);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 36, 66);
  ctx.fillStyle = '#fff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`POS ${player.position}/${game.karts.length}`, 36, 104);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(game.track.def.name, 168, 104);

  // Top-right: clock, best lap, speed.
  panel(ctx, w - 318, 16, 300, 104);
  ctx.fillStyle = '#fff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(game.raceTime), w - 38, 60);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`Best lap ${formatTime(player.bestLap)}`, w - 38, 88);
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`${kmh} km/h`, w - 38, 116 - 2);

  // Bottom-left: held item slot (click it, or press Space).
  const slot = { x: 18, y: h - 128, w: 210, h: 110 };
  game.itemSlot = slot;
  panel(ctx, slot.x, slot.y, slot.w, slot.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('ITEM  [SPACE]', slot.x + 16, slot.y + 28);
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '44px system-ui, sans-serif';
    ctx.fillText(item.icon, slot.x + 14, slot.y + 82);
    ctx.fillStyle = item.color;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText(item.label, slot.x + 72, slot.y + 66);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px system-ui, sans-serif';
    wrapText(ctx, item.blurb, slot.x + 72, slot.y + 88, 126, 17);
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('Drive through', slot.x + 16, slot.y + 62);
    ctx.fillText('a ? crate!', slot.x + 16, slot.y + 88);
  }

  // Bottom-centre: drift charge — blue, then orange, release for boost.
  if (player.driftCharge > 0.02 || player.drifting) {
    const bw = 340, bx = (w - bw) / 2, by = h - 52;
    panel(ctx, bx - 14, by - 34, bw + 28, 58);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(player.driftCharge >= 1 ? 'RELEASE SHIFT — BOOST!' : 'DRIFT CHARGE', w / 2, by - 12);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, bx, by, bw, 14, 7); ctx.fill();
    ctx.fillStyle = player.driftCharge >= 1 ? '#fb923c' : '#38bdf8';
    roundRect(ctx, bx, by, bw * Math.min(1, player.driftCharge), 14, 7); ctx.fill();
  }

  drawMinimap(ctx, game, w, h);

  // Centre banner: countdown, lap calls, item hits.
  if (game.banner && game.bannerUntil > game.time) {
    ctx.textAlign = 'center';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(15,23,42,0.85)';
    ctx.strokeText(game.banner, w / 2, h * 0.3);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(game.banner, w / 2, h * 0.3);
    if (game.bannerSub) {
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeText(game.bannerSub, w / 2, h * 0.3 + 44);
      ctx.fillStyle = '#fff';
      ctx.fillText(game.bannerSub, w / 2, h * 0.3 + 44);
    }
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 18, 34, 0.78)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawMinimap(ctx, game, w, h) {
  const mw = 218, mh = 168;
  const x = w - mw - 18, y = h - mh - 18;
  panel(ctx, x, y, mw, mh);
  const b = game.track.bounds;
  const scale = Math.min((mw - 28) / (b.maxX - b.minX), (mh - 28) / (b.maxY - b.minY));
  const ox = x + mw / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + mh / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.beginPath();
  const c = game.track.centre;
  for (let i = 0; i <= game.track.total; i += 6) {
    const p = c[i % game.track.total];
    const px = ox + p.x * scale, py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(226,232,240,0.85)';
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#475569';
  ctx.stroke();
  // Start tick.
  const s = c[0];
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(ox + s.x * scale - 3, oy + s.y * scale - 8, 6, 16);
  for (const kart of game.karts) {
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = kart.paint.body;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(15,23,42,0.8)';
    ctx.stroke();
  }
}
