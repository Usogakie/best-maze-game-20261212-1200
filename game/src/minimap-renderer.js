// The keeper's chalk map: it fills in only where the lantern has truly
// been, so the sidebar always shows a run in progress — explored stone,
// the keeper's dot, keys and gates once seen, and the exit's green glimmer
// once its light has been found (a faint compass shimmer before that).

import { PALETTE } from "./game-config.js";
import { cellCoords } from "./maze-generator.js";

export function drawExploredMinimap(ctx, game, x, y, width, height) {
  const level = game.level;
  const { cols, rows } = level.maze;
  const cell = Math.min(width / cols, height / rows);
  const mapWidth = cell * cols;
  const mapHeight = cell * rows;
  const originX = x + (width - mapWidth) / 2;
  const originY = y + (height - mapHeight) / 2;

  ctx.save();
  roundRectPath(ctx, x - 6, y - 6, width + 12, height + 12, 10);
  ctx.fillStyle = "#0b1424";
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (let index = 0; index < cols * rows; index += 1) {
    const { x: cx, y: cy } = cellCoords(cols, index);
    const px = originX + cx * cell;
    const py = originY + cy * cell;
    if (!game.explored[index]) {
      ctx.fillStyle = "#0e1830";
      ctx.fillRect(px, py, cell, cell);
      continue;
    }
    ctx.fillStyle = (cx + cy) % 2 === 0 ? "#33507e" : "#2c4773";
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = "#8fb0e6";
    ctx.lineWidth = Math.max(1, cell * 0.14);
    ctx.beginPath();
    const walls = level.maze.walls[index];
    if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (walls & 2) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    if (walls & 4) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    ctx.stroke();
  }

  // Breadcrumb chalk: where the keeper has already walked.
  ctx.fillStyle = "rgba(255, 233, 168, 0.85)";
  for (const cellIndex of game.trailCells) {
    const { x: cx, y: cy } = cellCoords(cols, cellIndex);
    ctx.beginPath();
    ctx.arc(originX + (cx + 0.5) * cell, originY + (cy + 0.5) * cell, Math.max(1.1, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  drawMinimapMarker(ctx, level, originX, originY, cell, level.start, "#cfe0ff", "S");
  for (const key of level.keys) {
    if (!key.taken && game.explored[key.cell]) {
      drawMinimapMarker(ctx, level, originX, originY, cell, key.cell, PALETTE.keyGold, "K");
    }
  }
  for (const gate of level.gates) {
    if (!gate.open && game.explored[gate.cell]) {
      drawMinimapMarker(ctx, level, originX, originY, cell, gate.cell, PALETTE.doorBronze, "G");
    }
  }
  for (const guardian of game.guardians) {
    if (game.explored[guardian.cell]) {
      const pulse = 0.55 + 0.45 * Math.sin(game.elapsed * 6 + guardian.pulsePhase);
      ctx.fillStyle = "rgba(255, 93, 115, " + pulse.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(
        originX + (guardian.x + 0.5) * cell,
        originY + (guardian.y + 0.5) * cell,
        Math.max(2.2, cell * 0.3),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // The exit: bold once discovered, a shy shimmer at the map's edge of
  // knowledge before that, so the goal is always worth hunting.
  if (game.explored[level.exit]) {
    drawMinimapMarker(ctx, level, originX, originY, cell, level.exit, PALETTE.exitGlow, "EXIT");
  } else {
    const { x: ex, y: ey } = cellCoords(cols, level.exit);
    const shimmer = 0.25 + 0.2 * Math.sin(game.elapsed * 3.4);
    ctx.fillStyle = "rgba(92, 242, 184, " + shimmer.toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(originX + (ex + 0.5) * cell, originY + (ey + 0.5) * cell, Math.max(2.4, cell * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }

  // Keeper dot with a lantern halo, always on top.
  const keeperX = originX + (game.keeper.x + 0.5) * cell;
  const keeperY = originY + (game.keeper.y + 0.5) * cell;
  const halo = ctx.createRadialGradient(keeperX, keeperY, 0, keeperX, keeperY, cell * 1.5);
  halo.addColorStop(0, "rgba(255, 209, 102, 0.55)");
  halo.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(keeperX, keeperY, cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lanternHot;
  ctx.strokeStyle = "#8a5a12";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(keeperX, keeperY, Math.max(2.6, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMinimapMarker(ctx, level, originX, originY, cell, cellIndex, color, label) {
  const { x: cx, y: cy } = cellCoords(level.maze.cols, cellIndex);
  const px = originX + (cx + 0.5) * cell;
  const py = originY + (cy + 0.5) * cell;
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(4, 8, 16, 0.8)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (cell >= 9) {
    ctx.fillStyle = "#0a1120";
    ctx.font = "700 " + Math.max(7, cell * 0.52) + "px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, px, py + 0.5);
  }
}

export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
