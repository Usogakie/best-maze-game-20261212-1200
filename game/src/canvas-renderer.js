// Everything the eye sees: stone corridors that read at a glance, a
// lantern whose light is the game's heartbeat, a green portal that can
// always be found, and a ledger sidebar that keeps the run counted.

import {
  VIEW_WIDTH,
  VIEW_HEIGHT,
  MAZE_ORIGIN_X,
  MAZE_ORIGIN_Y,
  MAZE_AREA_WIDTH,
  MAZE_AREA_HEIGHT,
  SIDEBAR_X,
  SIDEBAR_WIDTH,
  PALETTE,
  formatClock,
  FLARE_COOLDOWN_SECONDS,
} from "./game-config.js";
import { cellCoords } from "./maze-generator.js";
import { drawExploredMinimap, roundRectPath } from "./minimap-renderer.js";

export function mazeCellSize(level) {
  return Math.min(MAZE_AREA_WIDTH / level.maze.cols, MAZE_AREA_HEIGHT / level.maze.rows);
}

export function mazeOrigin(level) {
  const cell = mazeCellSize(level);
  return {
    cell,
    x: MAZE_ORIGIN_X + (MAZE_AREA_WIDTH - cell * level.maze.cols) / 2,
    y: MAZE_ORIGIN_Y + (MAZE_AREA_HEIGHT - cell * level.maze.rows) / 2,
  };
}

export function cellCenterPixels(level, cellIndex) {
  const { cell, x, y } = mazeOrigin(level);
  const coords = cellCoords(level.maze.cols, cellIndex);
  return { x: x + (coords.x + 0.5) * cell, y: y + (coords.y + 0.5) * cell, cell };
}

export function pixelToCell(level, pixelX, pixelY) {
  const { cell, x, y } = mazeOrigin(level);
  const cx = Math.floor((pixelX - x) / cell);
  const cy = Math.floor((pixelY - y) / cell);
  if (cx < 0 || cy < 0 || cx >= level.maze.cols || cy >= level.maze.rows) return null;
  return cy * level.maze.cols + cx;
}

function hashCell(index, salt) {
  let value = (index * 2654435761 + salt * 40503) >>> 0;
  value ^= value >> 13;
  value = (value * 1274126177) >>> 0;
  return ((value ^ (value >> 16)) >>> 0) / 4294967296;
}

export function drawWholeGame(ctx, game) {
  game.buttons = [];
  drawBackdrop(ctx, game);
  drawTopHud(ctx, game);
  drawMazePanel(ctx, game);
  drawSidebar(ctx, game);
  if (game.screen === "menu") drawMenuOverlay(ctx, game);
  if (game.screen === "paused") drawPauseOverlay(ctx, game);
  if (game.screen === "levelComplete") drawLevelCompleteOverlay(ctx, game);
  if (game.screen === "gameOver") drawGameOverOverlay(ctx, game);
  if (game.screen === "victory") drawVictoryOverlay(ctx, game);
}

function drawBackdrop(ctx, game) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  gradient.addColorStop(0, "#0c1626");
  gradient.addColorStop(0.6, "#081020");
  gradient.addColorStop(1, "#05080f");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Distant crystal motes drifting in the cavern air.
  for (let i = 0; i < 46; i += 1) {
    const px = hashCell(i, 7) * VIEW_WIDTH;
    const drift = (game.elapsed * (4 + hashCell(i, 11) * 7) + hashCell(i, 13) * VIEW_HEIGHT) % VIEW_HEIGHT;
    const py = VIEW_HEIGHT - drift;
    ctx.fillStyle = "rgba(143, 216, 255, " + (0.05 + hashCell(i, 17) * 0.12).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(px, py, 1 + hashCell(i, 19) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPanel(ctx, x, y, width, height, fill) {
  roundRectPath(ctx, x, y, width, height, 12);
  ctx.fillStyle = fill || PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTopHud(ctx, game) {
  drawPanel(ctx, 24, 16, VIEW_WIDTH - 48, 76);
  ctx.textBaseline = "middle";

  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = "800 27px Georgia, 'Times New Roman', serif";
  ctx.fillText("LANTERNDEEP", 44, 42);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "600 14.5px 'Segoe UI', sans-serif";
  const depthLabel = game.level.spec.endless
    ? game.level.spec.name
    : "Depth " + (game.level.index + 1) + " of 8 — " + game.level.spec.name;
  ctx.fillText(depthLabel, 44, 70);

  const stats = [
    { label: "TIME LEFT", value: formatClock(game.timeLeft), danger: game.timeLeft <= 15 && game.screen === "playing" },
    { label: "SCORE", value: String(Math.max(0, Math.round(game.score))) },
    { label: "STEPS", value: String(game.keeper.steps) },
    { label: "GEMS", value: game.gemsCollected + " / " + game.level.gems.length },
  ];
  let statX = 470;
  for (const stat of stats) {
    ctx.textAlign = "center";
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.font = "700 11.5px 'Segoe UI', sans-serif";
    ctx.fillText(stat.label, statX, 34);
    ctx.fillStyle = stat.danger ? PALETTE.danger : PALETTE.ink;
    ctx.font = "800 30px 'Segoe UI', sans-serif";
    const pulse = stat.danger ? 1 + 0.05 * Math.sin(game.elapsed * 9) : 1;
    ctx.save();
    ctx.translate(statX, 63);
    ctx.scale(pulse, pulse);
    ctx.fillText(stat.value, 0, 0);
    ctx.restore();
    statX += 128;
  }

  // Keys in hand and the flare's recharge, as little lanterns of their own.
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "700 11.5px 'Segoe UI', sans-serif";
  ctx.fillText("KEYS", 1004, 34);
  const totalKeys = Math.max(1, game.level.keys.length);
  for (let i = 0; i < totalKeys; i += 1) {
    drawKeyIcon(ctx, 1018 + i * 34, 62, 13, i < game.keysHeld ? PALETTE.keyGold : "#3a4c72");
  }
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.fillText("FLARE [SPACE]", 1136, 34);
  const flareReady = game.flareCooldown <= 0;
  const flareFraction = flareReady ? 1 : 1 - game.flareCooldown / FLARE_COOLDOWN_SECONDS;
  roundRectPath(ctx, 1136, 52, 104, 15, 7);
  ctx.fillStyle = "#0b1424";
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  if (flareFraction > 0) {
    roundRectPath(ctx, 1138, 54, 100 * flareFraction, 11, 5);
    ctx.fillStyle = flareReady ? PALETTE.lantern : "#8a6a2a";
    ctx.fill();
  }
  if (flareReady && game.screen === "playing") {
    // A bright core in the full bar says "ready" without squeezing text in.
    roundRectPath(ctx, 1144, 57, 88, 5, 2);
    ctx.fillStyle = PALETTE.lanternHot;
    ctx.fill();
  }
}

export function drawKeyIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.22);
  ctx.beginPath();
  ctx.arc(x - size * 0.35, y, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + size * 0.85, y);
  ctx.moveTo(x + size * 0.55, y);
  ctx.lineTo(x + size * 0.55, y + size * 0.42);
  ctx.moveTo(x + size * 0.85, y);
  ctx.lineTo(x + size * 0.85, y + size * 0.42);
  ctx.stroke();
  ctx.restore();
}

function drawMazePanel(ctx, game) {
  drawPanel(ctx, 24, 104, MAZE_AREA_WIDTH + 24, MAZE_AREA_HEIGHT + 24, "#0a1322");
  const level = game.level;
  const { cell, x: originX, y: originY } = mazeOrigin(level);
  ctx.save();
  roundRectPath(ctx, originX - 4, originY - 4, cell * level.maze.cols + 8, cell * level.maze.rows + 8, 8);
  ctx.clip();
  drawCorridorFloors(ctx, game, originX, originY, cell);
  drawBreadcrumbTrail(ctx, game, originX, originY, cell);
  drawHintThread(ctx, game, originX, originY, cell);
  drawHoverAndRoute(ctx, game, originX, originY, cell);
  drawStartRune(ctx, game, originX, originY, cell);
  drawExitPortal(ctx, game, originX, originY, cell);
  drawPickupsAndHazards(ctx, game, originX, originY, cell);
  drawStoneWalls(ctx, game, originX, originY, cell);
  drawBronzeGates(ctx, game, originX, originY, cell);
  for (const guardian of game.guardians) drawGuardianWarden(ctx, game, guardian, originX, originY, cell);
  drawLanternKeeper(ctx, game, originX, originY, cell);
  drawParticles(ctx, game);
  drawLanternDarkness(ctx, game, originX, originY, cell);
  drawExitBeacon(ctx, game, originX, originY, cell);
  drawFloatingTexts(ctx, game);
  ctx.restore();
  if (game.catchFlash > 0) {
    ctx.fillStyle = "rgba(255, 60, 85, " + (game.catchFlash * 0.32).toFixed(3) + ")";
    roundRectPath(ctx, 24, 104, MAZE_AREA_WIDTH + 24, MAZE_AREA_HEIGHT + 24, 12);
    ctx.fill();
  }
}

function drawCorridorFloors(ctx, game, originX, originY, cell) {
  const level = game.level;
  for (let index = 0; index < level.maze.cols * level.maze.rows; index += 1) {
    const { x, y } = cellCoords(level.maze.cols, index);
    const px = originX + x * cell;
    const py = originY + y * cell;
    ctx.fillStyle = game.explored[index]
      ? ((x + y) % 2 === 0 ? PALETTE.floorSeen : "#31496e")
      : ((x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB);
    ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
    // A crystal glint in some floors: the cavern is alive, not graph paper.
    if (hashCell(index, level.index + 3) > 0.86) {
      const gx = px + cell * (0.25 + hashCell(index, 23) * 0.5);
      const gy = py + cell * (0.25 + hashCell(index, 29) * 0.5);
      ctx.fillStyle = "rgba(143, 216, 255, 0.5)";
      ctx.beginPath();
      ctx.moveTo(gx, gy - cell * 0.13);
      ctx.lineTo(gx + cell * 0.07, gy);
      ctx.lineTo(gx, gy + cell * 0.13);
      ctx.lineTo(gx - cell * 0.07, gy);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawBreadcrumbTrail(ctx, game, originX, originY, cell) {
  ctx.fillStyle = "rgba(255, 233, 168, 0.55)";
  for (const cellIndex of game.trailCells) {
    const { x, y } = cellCoords(game.level.maze.cols, cellIndex);
    ctx.beginPath();
    ctx.arc(originX + (x + 0.5) * cell, originY + (y + 0.5) * cell, Math.max(1.6, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

// While the flare burns, a thread of light stitches the true route to the
// exit across the stone — the tool that changes how a run is planned.
function drawHintThread(ctx, game, originX, originY, cell) {
  if (game.flareTime <= 0 || !game.hintPath || game.hintPath.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
  ctx.lineWidth = Math.max(2.5, cell * 0.12);
  ctx.lineCap = "round";
  ctx.setLineDash([cell * 0.32, cell * 0.24]);
  ctx.lineDashOffset = -game.elapsed * cell * 1.6;
  ctx.beginPath();
  game.hintPath.forEach((cellIndex, i) => {
    const { x, y } = cellCoords(game.level.maze.cols, cellIndex);
    const px = originX + (x + 0.5) * cell;
    const py = originY + (y + 0.5) * cell;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawHoverAndRoute(ctx, game, originX, originY, cell) {
  if (game.screen === "playing" && game.hoverCell !== null && game.hoverCell !== undefined) {
    const { x, y } = cellCoords(game.level.maze.cols, game.hoverCell);
    ctx.strokeStyle = "rgba(255, 243, 196, 0.75)";
    ctx.lineWidth = 2;
    roundRectPath(ctx, originX + x * cell + 2, originY + y * cell + 2, cell - 4, cell - 4, 5);
    ctx.stroke();
  }
  if (game.keeper.autoPath.length > 0) {
    ctx.fillStyle = "rgba(255, 209, 102, 0.8)";
    for (const cellIndex of game.keeper.autoPath) {
      const { x, y } = cellCoords(game.level.maze.cols, cellIndex);
      ctx.beginPath();
      ctx.arc(originX + (x + 0.5) * cell, originY + (y + 0.5) * cell, Math.max(2, cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStartRune(ctx, game, originX, originY, cell) {
  const { x, y } = cellCoords(game.level.maze.cols, game.level.start);
  const cx = originX + (x + 0.5) * cell;
  const cy = originY + (y + 0.5) * cell;
  ctx.save();
  ctx.strokeStyle = "rgba(207, 224, 255, 0.85)";
  ctx.lineWidth = Math.max(1.6, cell * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#cfe0ff";
  ctx.font = "800 " + Math.max(10, cell * 0.4) + "px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("S", cx, cy + 1);
  ctx.restore();
}

function drawExitPortal(ctx, game, originX, originY, cell) {
  const { x, y } = cellCoords(game.level.maze.cols, game.level.exit);
  const cx = originX + (x + 0.5) * cell;
  const cy = originY + (y + 0.5) * cell;
  const pulse = 1 + 0.09 * Math.sin(game.elapsed * 4.2);
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.15 * pulse);
  glow.addColorStop(0, "rgba(92, 242, 184, 0.75)");
  glow.addColorStop(0.55, "rgba(92, 242, 184, 0.28)");
  glow.addColorStop(1, "rgba(92, 242, 184, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 1.15 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Swirling doorway: two arcs chasing each other around a bright heart.
  for (let ring = 0; ring < 2; ring += 1) {
    ctx.strokeStyle = ring === 0 ? PALETTE.exitGlow : PALETTE.exitCore;
    ctx.lineWidth = Math.max(2.4, cell * (0.13 - ring * 0.04));
    ctx.lineCap = "round";
    const radius = cell * (0.4 - ring * 0.11) * pulse;
    const startAngle = game.elapsed * (ring === 0 ? 2.2 : -3.1) + ring * 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, startAngle + Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle + Math.PI, startAngle + Math.PI * 2.45);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.exitCore;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.13 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#06392a";
  ctx.font = "800 " + Math.max(9, cell * 0.3) + "px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", cx, exitLabelY(cy, cell, originY));
  ctx.restore();
}

// The EXIT label rides above the portal, or below it when the portal
// hugs the cavern's top edge and the label would clip out of the panel.
function exitLabelY(cy, cell, originY) {
  const above = cy - cell * 0.62;
  return above < originY + 9 ? cy + cell * 0.62 : above;
}

// A slim beacon of exit-light above the darkness: the goal is always
// findable, the route to it never given away for free.
function drawExitBeacon(ctx, game, originX, originY, cell) {
  const { x, y } = cellCoords(game.level.maze.cols, game.level.exit);
  const cx = originX + (x + 0.5) * cell;
  const cy = originY + (y + 0.5) * cell;
  const pulse = 0.5 + 0.5 * Math.sin(game.elapsed * 4.2);
  ctx.save();
  ctx.fillStyle = "rgba(92, 242, 184, " + (0.16 + pulse * 0.2).toFixed(3) + ")";
  ctx.beginPath();
  ctx.arc(cx, cy, cell * (0.55 + pulse * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.exitCore;
  ctx.font = "800 " + Math.max(9, cell * 0.3) + "px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", cx, exitLabelY(cy, cell, originY));
  ctx.restore();
}

function drawPickupsAndHazards(ctx, game, originX, originY, cell) {
  const level = game.level;
  const centerOf = (cellIndex) => {
    const coords = cellCoords(level.maze.cols, cellIndex);
    return { x: originX + (coords.x + 0.5) * cell, y: originY + (coords.y + 0.5) * cell };
  };

  for (const trap of level.traps) {
    const { x: cx, y: cy } = centerOf(trap.cell);
    const recentlySprung = game.elapsed - trap.sprungAt < 1.2;
    ctx.save();
    ctx.fillStyle = recentlySprung ? "#5a2c1c" : "#3d2b33";
    roundRectPath(ctx, cx - cell * 0.36, cy - cell * 0.36, cell * 0.72, cell * 0.72, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 138, 92, 0.65)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = recentlySprung ? PALETTE.trap : "#c8d4ea";
    for (let spike = -1; spike <= 1; spike += 1) {
      const baseX = cx + spike * cell * 0.22;
      ctx.beginPath();
      ctx.moveTo(baseX - cell * 0.09, cy + cell * 0.24);
      ctx.lineTo(baseX, cy - cell * 0.26);
      ctx.lineTo(baseX + cell * 0.09, cy + cell * 0.24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  for (const orb of level.orbs) {
    if (orb.taken) continue;
    const { x: cx, y: cy } = centerOf(orb.cell);
    const bob = Math.sin(game.elapsed * 3 + orb.cell) * cell * 0.05;
    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, cell * 0.5);
    glow.addColorStop(0, "rgba(125, 215, 255, 0.8)");
    glow.addColorStop(1, "rgba(125, 215, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.orb;
    ctx.strokeStyle = "#e8f8ff";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#07304a";
    ctx.font = "800 " + Math.max(9, cell * 0.3) + "px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+7s", cx, cy + bob + 1);
    ctx.restore();
  }

  for (const gem of level.gems) {
    if (gem.taken) continue;
    const { x: cx, y: cy } = centerOf(gem.cell);
    const sparkle = 0.85 + 0.15 * Math.sin(game.elapsed * 5 + gem.cell * 1.3);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sparkle, sparkle);
    ctx.fillStyle = PALETTE.gem;
    ctx.strokeStyle = "#ecd9ff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.3);
    ctx.lineTo(cell * 0.2, -cell * 0.05);
    ctx.lineTo(0, cell * 0.32);
    ctx.lineTo(-cell * 0.2, -cell * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.3);
    ctx.lineTo(cell * 0.1, -cell * 0.05);
    ctx.lineTo(-cell * 0.1, -cell * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const key of level.keys) {
    if (key.taken) continue;
    const { x: cx, y: cy } = centerOf(key.cell);
    const bob = Math.sin(game.elapsed * 3.6 + key.cell) * cell * 0.06;
    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, cell * 0.55);
    glow.addColorStop(0, "rgba(255, 207, 77, 0.65)");
    glow.addColorStop(1, "rgba(255, 207, 77, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.55, 0, Math.PI * 2);
    ctx.fill();
    drawKeyIcon(ctx, cx - cell * 0.05, cy + bob, cell * 0.42, PALETTE.keyGold);
    ctx.restore();
  }
}

function drawStoneWalls(ctx, game, originX, originY, cell) {
  const level = game.level;
  const thickness = Math.max(4, cell * 0.17);
  ctx.save();
  ctx.lineCap = "round";
  // Shadow pass first, then the lit stone face, then a bright top edge:
  // walls read as raised rock, corridors as the space between.
  const passes = [
    { color: "rgba(3, 6, 12, 0.55)", width: thickness + 3, dy: 2.5 },
    { color: PALETTE.wallFace, width: thickness, dy: 0 },
    { color: PALETTE.wallTop, width: thickness * 0.55, dy: -thickness * 0.16 },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (let index = 0; index < level.maze.cols * level.maze.rows; index += 1) {
      const { x, y } = cellCoords(level.maze.cols, index);
      const px = originX + x * cell;
      const py = originY + y * cell + pass.dy;
      const walls = level.maze.walls[index];
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (y === level.maze.rows - 1 && (walls & 4)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (x === level.maze.cols - 1 && (walls & 2)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawBronzeGates(ctx, game, originX, originY, cell) {
  for (const gate of game.level.gates) {
    const { x, y } = cellCoords(game.level.maze.cols, gate.cell);
    const px = originX + x * cell;
    const py = originY + y * cell;
    ctx.save();
    if (gate.open) {
      ctx.strokeStyle = "rgba(201, 123, 63, 0.5)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      roundRectPath(ctx, px + 3, py + 3, cell - 6, cell - 6, 5);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#4a2c17";
      roundRectPath(ctx, px + 2, py + 2, cell - 4, cell - 4, 5);
      ctx.fill();
      ctx.strokeStyle = PALETTE.doorBronze;
      ctx.lineWidth = Math.max(2.4, cell * 0.1);
      for (let bar = 1; bar <= 3; bar += 1) {
        const bx = px + (cell * bar) / 4;
        ctx.beginPath();
        ctx.moveTo(bx, py + 3);
        ctx.lineTo(bx, py + cell - 3);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(px + 3, py + cell * 0.32);
      ctx.lineTo(px + cell - 3, py + cell * 0.32);
      ctx.moveTo(px + 3, py + cell * 0.68);
      ctx.lineTo(px + cell - 3, py + cell * 0.68);
      ctx.stroke();
      // The lock itself: a gold ring begging for its key.
      ctx.fillStyle = PALETTE.keyGold;
      ctx.beginPath();
      ctx.arc(px + cell / 2, py + cell / 2, Math.max(4, cell * 0.17), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4a2c17";
      ctx.beginPath();
      ctx.arc(px + cell / 2, py + cell / 2 - 1, Math.max(1.8, cell * 0.07), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px + cell / 2 - 1.4, py + cell / 2, 2.8, cell * 0.12);
    }
    ctx.restore();
  }
}

function drawGuardianWarden(ctx, game, guardian, originX, originY, cell) {
  const cx = originX + (guardian.x + 0.5) * cell;
  const cy = originY + (guardian.y + 0.5) * cell;
  const chasing = guardian.mode === "chase";
  const breathe = 1 + 0.04 * Math.sin(guardian.pulsePhase * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(breathe, breathe);
  // Ground shadow and a warning ring while hunting.
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.34, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  if (chasing) {
    ctx.strokeStyle = "rgba(255, 93, 115, " + (0.45 + 0.35 * Math.sin(game.elapsed * 8)).toFixed(3) + ")";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, cell * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Stone body: a cracked monolith with shoulders.
  const bodyGradient = ctx.createLinearGradient(0, -cell * 0.42, 0, cell * 0.4);
  bodyGradient.addColorStop(0, chasing ? "#7a3049" : "#4c5878");
  bodyGradient.addColorStop(1, chasing ? PALETTE.guardianDark : "#2c3652");
  ctx.fillStyle = bodyGradient;
  ctx.strokeStyle = chasing ? PALETTE.guardian : "#7d90b8";
  ctx.lineWidth = 2;
  roundRectPath(ctx, -cell * 0.3, -cell * 0.4, cell * 0.6, cell * 0.78, cell * 0.16);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(10, 16, 30, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-cell * 0.12, -cell * 0.38);
  ctx.lineTo(-cell * 0.02, -cell * 0.1);
  ctx.lineTo(-cell * 0.16, cell * 0.12);
  ctx.moveTo(cell * 0.18, cell * 0.05);
  ctx.lineTo(cell * 0.08, cell * 0.3);
  ctx.stroke();
  // Burning eyes that lean toward the keeper.
  const lookX = Math.max(-1, Math.min(1, game.keeper.x - guardian.x)) * cell * 0.05;
  const lookY = Math.max(-1, Math.min(1, game.keeper.y - guardian.y)) * cell * 0.04;
  for (const side of [-1, 1]) {
    const eyeX = side * cell * 0.13 + lookX;
    const eyeY = -cell * 0.14 + lookY;
    const eyeGlow = ctx.createRadialGradient(eyeX, eyeY, 0, eyeX, eyeY, cell * 0.16);
    eyeGlow.addColorStop(0, chasing ? "rgba(255, 120, 140, 0.95)" : "rgba(255, 93, 115, 0.55)");
    eyeGlow.addColorStop(1, "rgba(255, 93, 115, 0)");
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, cell * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = chasing ? "#ffd7dd" : PALETTE.guardian;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, cell * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  // A grim mouth slit.
  ctx.strokeStyle = "rgba(8, 10, 20, 0.8)";
  ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(-cell * 0.13, cell * 0.14);
  ctx.lineTo(cell * 0.13, cell * 0.14);
  ctx.stroke();
  ctx.restore();
}

function drawLanternKeeper(ctx, game, originX, originY, cell) {
  const keeper = game.keeper;
  const cx = originX + (keeper.x + 0.5) * cell;
  const cy = originY + (keeper.y + 0.5) * cell;
  const bob = keeper.moving ? Math.abs(Math.sin(keeper.walkPhase)) * cell * 0.06 : Math.sin(game.elapsed * 2.2) * cell * 0.02;
  const facing = { east: 1, west: -1, north: 0, south: 0 }[keeper.heading];
  const invulnerableBlink = game.invulnerableTime > 0 && Math.floor(game.elapsed * 10) % 2 === 0;
  ctx.save();
  ctx.translate(cx, cy - bob);
  if (invulnerableBlink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.36 + bob, cell * 0.27, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Teal cloak, bell-shaped, with a golden trim.
  const cloak = ctx.createLinearGradient(0, -cell * 0.42, 0, cell * 0.38);
  cloak.addColorStop(0, "#2e8f86");
  cloak.addColorStop(1, "#175e63");
  ctx.fillStyle = cloak;
  ctx.strokeStyle = "#0d3f45";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.42);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.18, cell * 0.3, cell * 0.34);
  ctx.quadraticCurveTo(0, cell * 0.44, -cell * 0.3, cell * 0.34);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.18, 0, -cell * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.lantern;
  ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(-cell * 0.28, cell * 0.3);
  ctx.quadraticCurveTo(0, cell * 0.4, cell * 0.28, cell * 0.3);
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = "#1d6f6a";
  ctx.beginPath();
  ctx.arc(0, -cell * 0.26, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0d3f45";
  ctx.stroke();
  ctx.fillStyle = "#ffd9b3";
  ctx.beginPath();
  ctx.arc(facing * cell * 0.04, -cell * 0.23, cell * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#26324a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(facing * cell * 0.04 + side * cell * 0.055, -cell * 0.24, Math.max(1.3, cell * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern itself, swinging from the keeper's hand.
  const swing = Math.sin(keeper.walkPhase * 0.9) * cell * 0.05;
  const lanternX = (facing === 0 ? 1 : facing) * cell * 0.34 + swing;
  const lanternY = cell * 0.08 + Math.abs(Math.cos(keeper.walkPhase * 0.9)) * cell * 0.03;
  ctx.strokeStyle = "#0d3f45";
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.moveTo((facing === 0 ? 1 : facing) * cell * 0.16, -cell * 0.02);
  ctx.lineTo(lanternX, lanternY - cell * 0.14);
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, cell * 0.62);
  lampGlow.addColorStop(0, "rgba(255, 224, 150, 0.95)");
  lampGlow.addColorStop(0.4, "rgba(255, 209, 102, 0.45)");
  lampGlow.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(lanternX, lanternY, cell * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5a3d14";
  roundRectPath(ctx, lanternX - cell * 0.11, lanternY - cell * 0.16, cell * 0.22, cell * 0.32, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.lanternHot;
  roundRectPath(ctx, lanternX - cell * 0.07, lanternY - cell * 0.11, cell * 0.14, cell * 0.22, 2);
  ctx.fill();
  ctx.restore();
}

// Darkness with a lantern-shaped hole in it. Deeper levels shrink the
// light; the flare blows it wide for a few precious seconds.
function drawLanternDarkness(ctx, game, originX, originY, cell) {
  const level = game.level;
  let darkness = level.spec.darkness;
  let radiusCells = level.spec.lanternRadius;
  if (game.flareTime > 0) {
    darkness = Math.max(0.08, darkness - 0.55);
    radiusCells += 4.5;
  }
  if (game.screen === "menu") darkness = Math.min(darkness, 0.35);
  if (darkness <= 0.02) return;
  const cx = originX + (game.keeper.x + 0.5) * cell;
  const cy = originY + (game.keeper.y + 0.5) * cell;
  const flicker = 1 + 0.025 * Math.sin(game.elapsed * 11) + 0.018 * Math.sin(game.elapsed * 23 + 1.7);
  const radius = radiusCells * cell * flicker;
  const shade = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius);
  shade.addColorStop(0, "rgba(4, 7, 16, 0)");
  shade.addColorStop(0.62, "rgba(4, 7, 16, " + (darkness * 0.45).toFixed(3) + ")");
  shade.addColorStop(1, "rgba(3, 5, 12, " + darkness.toFixed(3) + ")");
  ctx.fillStyle = shade;
  ctx.fillRect(originX - 6, originY - 6, cell * level.maze.cols + 12, cell * level.maze.rows + 12);
}

function drawParticles(ctx, game) {
  for (const particle of game.particles) {
    const fade = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * fade + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx, game) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const floater of game.floaters) {
    const fade = Math.max(0, floater.life / floater.maxLife);
    ctx.globalAlpha = fade;
    ctx.font = "800 " + floater.size + "px 'Segoe UI', sans-serif";
    ctx.strokeStyle = "rgba(4, 8, 16, 0.85)";
    ctx.lineWidth = 4;
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

function drawSidebar(ctx, game) {
  const x = SIDEBAR_X;
  drawPanel(ctx, x, 104, SIDEBAR_WIDTH, MAZE_AREA_HEIGHT + 24);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = "800 17px 'Segoe UI', sans-serif";
  ctx.fillText("CHALK MAP", x + 18, 128);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "600 12px 'Segoe UI', sans-serif";
  ctx.fillText("fills in where your lantern has been", x + 18, 148);

  drawExploredMinimap(ctx, game, x + 18, 162, SIDEBAR_WIDTH - 36, 252);

  drawCompass(ctx, game, x + 44, 462);
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = "700 14.5px 'Segoe UI', sans-serif";
  ctx.fillText("Exit compass", x + 86, 446);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "600 12.5px 'Segoe UI', sans-serif";
  ctx.fillText("points to the portal, never the path", x + 86, 466);
  ctx.fillText("SPACE flare reveals the true route", x + 86, 484);

  ctx.fillStyle = PALETTE.ink;
  ctx.font = "800 14px 'Segoe UI', sans-serif";
  ctx.fillText("OBJECTIVE", x + 18, 522);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "600 13.5px 'Segoe UI', sans-serif";
  const objective = objectiveText(game);
  objective.forEach((line, i) => ctx.fillText(line, x + 18, 544 + i * 19));

  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "600 12px 'Segoe UI', sans-serif";
  ctx.fillText("WASD / arrows walk · click a corridor", x + 18, 648);
  ctx.fillText("P pause · R restart · M mute", x + 18, 667);
  if (game.bestScore > 0) {
    ctx.fillStyle = PALETTE.lantern;
    ctx.font = "700 12.5px 'Segoe UI', sans-serif";
    ctx.fillText("Best score: " + game.bestScore, x + 18, 690);
  }
}

function objectiveText(game) {
  const gatesLeft = game.level.gates.filter((gate) => !gate.open).length;
  const keysLeft = game.level.keys.filter((key) => !key.taken).length;
  if (game.level.gates.length === 0) {
    return ["Reach the green EXIT portal", "before the lantern clock runs out."];
  }
  if (gatesLeft === 0) {
    return ["Every bronze gate stands open.", "Run for the green EXIT portal!"];
  }
  if (game.keysHeld > 0) {
    return ["Key in hand — open a bronze gate,", "then find the green EXIT portal."];
  }
  return [
    "Find " + keysLeft + " golden key" + (keysLeft === 1 ? "" : "s") + " in the dead ends,",
    "open " + gatesLeft + " bronze gate" + (gatesLeft === 1 ? "" : "s") + ", reach the EXIT.",
  ];
}

function drawCompass(ctx, game, cx, cy) {
  const exit = cellCoords(game.level.maze.cols, game.level.exit);
  const angle = Math.atan2(exit.y - game.keeper.y, exit.x - game.keeper.x);
  ctx.save();
  ctx.fillStyle = "#0b1424";
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "700 10px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", cx, cy - 21);
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(-6, -7);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawButton(ctx, game, id, x, y, width, height, label, primary) {
  const hovered = game.mouse.x >= x && game.mouse.x <= x + width && game.mouse.y >= y && game.mouse.y <= y + height;
  ctx.save();
  roundRectPath(ctx, x, y, width, height, 10);
  if (primary) {
    const gradient = ctx.createLinearGradient(x, y, x, y + height);
    gradient.addColorStop(0, hovered ? "#ffe08a" : PALETTE.lantern);
    gradient.addColorStop(1, hovered ? "#f5b93f" : "#e09a26");
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = hovered ? "#22365c" : PALETTE.panelSoft;
  }
  ctx.fill();
  ctx.strokeStyle = primary ? "#8a5a12" : PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = primary ? "#3a2703" : PALETTE.ink;
  ctx.font = "800 " + (height >= 48 ? 19 : 15) + "px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + width / 2, y + height / 2 + 1);
  ctx.restore();
  game.buttons.push({ id, x, y, width, height });
}

function drawOverlayShade(ctx) {
  ctx.fillStyle = "rgba(4, 7, 15, 0.72)";
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

function drawMenuOverlay(ctx, game) {
  drawOverlayShade(ctx);
  const panelX = 300;
  const panelY = 62;
  const panelW = 680;
  const panelH = 596;
  drawPanel(ctx, panelX, panelY, panelW, panelH, "rgba(13, 22, 40, 0.97)");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // A hanging lantern over the title.
  const lanternX = VIEW_WIDTH / 2;
  const lanternY = panelY + 74;
  const glow = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, 120);
  glow.addColorStop(0, "rgba(255, 209, 102, 0.5)");
  glow.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lanternX, lanternY, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5a12";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lanternX, panelY + 6);
  ctx.lineTo(lanternX, lanternY - 26);
  ctx.stroke();
  ctx.fillStyle = "#5a3d14";
  roundRectPath(ctx, lanternX - 17, lanternY - 26, 34, 52, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.lanternHot;
  roundRectPath(ctx, lanternX - 11, lanternY - 18, 22, 36, 4);
  ctx.fill();

  ctx.fillStyle = PALETTE.lantern;
  ctx.font = "800 58px Georgia, 'Times New Roman', serif";
  ctx.fillText("LANTERNDEEP", VIEW_WIDTH / 2, panelY + 148);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "italic 600 17px Georgia, serif";
  ctx.fillText("Eight depths of stone, one lantern, and the way out is green.", VIEW_WIDTH / 2, panelY + 186);

  ctx.fillStyle = PALETTE.ink;
  ctx.font = "600 16.5px 'Segoe UI', sans-serif";
  const howTo = [
    "Walk with WASD or arrow keys — or click a corridor and",
    "the keeper finds the shortest true route there.",
    "Golden keys open bronze gates. Spike traps steal 5 seconds.",
    "Stone guardians hunt by lantern-light: caught means −8s.",
    "Blue orbs give +7s. SPACE flares the lantern to reveal",
    "the true route — but guardians see the flare too.",
  ];
  howTo.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, panelY + 228 + i * 25));

  drawButton(ctx, game, "play", VIEW_WIDTH / 2 - 150, panelY + 396, 300, 56, "▶  DESCEND", true);

  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "700 12px 'Segoe UI', sans-serif";
  ctx.fillText("CHOOSE A DEPTH", VIEW_WIDTH / 2, panelY + 478);
  for (let i = 0; i < 8; i += 1) {
    const bx = VIEW_WIDTH / 2 - 4 * 56 + i * 56 + 4;
    const unlocked = i <= game.highestDepth;
    drawButton(ctx, game, "depth-" + i, bx, panelY + 494, 48, 40, unlocked ? String(i + 1) : "🔒", i === game.selectedDepth);
  }
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = "600 13px 'Segoe UI', sans-serif";
  ctx.fillText("P pause · R restart depth · M mute · your chalk map remembers every corridor", VIEW_WIDTH / 2, panelY + 562);
}

function drawPauseOverlay(ctx, game) {
  drawOverlayShade(ctx);
  drawPanel(ctx, 440, 196, 400, 328, "rgba(13, 22, 40, 0.97)");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = "800 40px Georgia, serif";
  ctx.fillText("Lantern held high", VIEW_WIDTH / 2, 258);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "600 16px 'Segoe UI', sans-serif";
  ctx.fillText("The cavern waits. The clock does not move.", VIEW_WIDTH / 2, 296);
  drawButton(ctx, game, "resume", VIEW_WIDTH / 2 - 130, 330, 260, 50, "RESUME", true);
  drawButton(ctx, game, "restart", VIEW_WIDTH / 2 - 130, 394, 260, 46, "RESTART DEPTH", false);
  drawButton(ctx, game, "menu", VIEW_WIDTH / 2 - 130, 452, 260, 46, "BACK TO MENU", false);
}

function drawStars(ctx, cx, cy, earned) {
  for (let i = 0; i < 3; i += 1) {
    const x = cx + (i - 1) * 76;
    const filled = i < earned;
    ctx.save();
    ctx.translate(x, cy);
    ctx.fillStyle = filled ? PALETTE.lantern : "#2a3d63";
    ctx.strokeStyle = filled ? "#8a5a12" : PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const radius = point % 2 === 0 ? 30 : 13;
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawResultRows(ctx, rows, centerX, startY) {
  ctx.textBaseline = "middle";
  rows.forEach((row, i) => {
    const y = startY + i * 34;
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.inkDim;
    ctx.font = "600 16px 'Segoe UI', sans-serif";
    ctx.fillText(row[0], centerX - 190, y);
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.ink;
    ctx.font = "800 17px 'Segoe UI', sans-serif";
    ctx.fillText(row[1], centerX + 190, y);
  });
}

function drawLevelCompleteOverlay(ctx, game) {
  drawOverlayShade(ctx);
  drawPanel(ctx, 360, 92, 560, 536, "rgba(13, 22, 40, 0.97)");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.font = "800 42px Georgia, serif";
  ctx.fillText("Depth " + (game.level.index + 1) + " escaped!", VIEW_WIDTH / 2, 152);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "italic 600 16px Georgia, serif";
  ctx.fillText(game.level.spec.name + " — the lantern still burns.", VIEW_WIDTH / 2, 188);
  drawStars(ctx, VIEW_WIDTH / 2, 248, game.lastStars);
  drawResultRows(ctx, [
    ["Time left", formatClock(game.timeLeft)],
    ["Steps taken", String(game.keeper.steps)],
    ["Gems gathered", game.gemsCollected + " / " + game.level.gems.length],
    ["Depth score", "+" + game.lastDepthScore],
    ["Total score", String(Math.round(game.score))],
  ], VIEW_WIDTH / 2, 312);
  const isLastDepth = game.level.index >= 7 && !game.level.spec.endless;
  drawButton(ctx, game, "next", VIEW_WIDTH / 2 - 150, 496, 300, 54, isLastDepth ? "CLAIM THE HEART ▶" : "DESCEND DEEPER ▶", true);
  drawButton(ctx, game, "menu", VIEW_WIDTH / 2 - 110, 562, 220, 42, "MENU", false);
}

function drawGameOverOverlay(ctx, game) {
  drawOverlayShade(ctx);
  drawPanel(ctx, 360, 130, 560, 460, "rgba(20, 14, 28, 0.97)");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.danger;
  ctx.font = "800 44px Georgia, serif";
  ctx.fillText("The lantern went out", VIEW_WIDTH / 2, 196);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "italic 600 16px Georgia, serif";
  ctx.fillText("Darkness keeps Depth " + (game.level.index + 1) + " — this time.", VIEW_WIDTH / 2, 234);
  drawResultRows(ctx, [
    ["Depth reached", String(game.level.index + 1) + " — " + game.level.spec.name],
    ["Steps taken", String(game.keeper.steps)],
    ["Gems gathered", game.gemsCollected + " / " + game.level.gems.length],
    ["Score", String(Math.round(game.score))],
  ], VIEW_WIDTH / 2, 292);
  drawButton(ctx, game, "retry", VIEW_WIDTH / 2 - 150, 452, 300, 54, "RELIGHT & RETRY", true);
  drawButton(ctx, game, "menu", VIEW_WIDTH / 2 - 110, 518, 220, 42, "MENU", false);
}

function drawVictoryOverlay(ctx, game) {
  drawOverlayShade(ctx);
  drawPanel(ctx, 330, 82, 620, 556, "rgba(13, 26, 34, 0.97)");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = VIEW_WIDTH / 2;
  const glow = ctx.createRadialGradient(cx, 196, 0, cx, 196, 190);
  glow.addColorStop(0, "rgba(92, 242, 184, 0.4)");
  glow.addColorStop(1, "rgba(92, 242, 184, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, 196, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.font = "800 46px Georgia, serif";
  ctx.fillText("The Lantern Heart is yours", cx, 196);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = "italic 600 16.5px Georgia, serif";
  ctx.fillText("Eight depths down and back into the light, keeper.", cx, 236);
  drawStars(ctx, cx, 300, game.lastStars);
  drawResultRows(ctx, [
    ["Final score", String(Math.round(game.score))],
    ["Best score", String(game.bestScore)],
    ["Total steps", String(game.totalSteps)],
    ["Gems gathered", String(game.totalGems)],
  ], cx, 366);
  drawButton(ctx, game, "endless", cx - 170, 520, 340, 54, "ENTER THE ENDLESS DEEP ▶", true);
  drawButton(ctx, game, "menu", cx - 110, 586, 220, 42, "MENU", false);
}
