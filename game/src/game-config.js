// Lanterndeep tuning: canvas geometry, palette, and the campaign table.
// Every other module reads its numbers from here so the whole game can be
// rebalanced in one place.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// The play field: maze on the left, lantern-keeper's ledger on the right.
export const MAZE_ORIGIN_X = 36;
export const MAZE_ORIGIN_Y = 108;
export const MAZE_AREA_WIDTH = 884;
export const MAZE_AREA_HEIGHT = 576;
export const SIDEBAR_X = 948;
export const SIDEBAR_WIDTH = 296;
export const HUD_TOP_Y = 18;
export const HUD_HEIGHT = 74;

export const PALETTE = {
  abyss: "#070b14",
  panel: "#101a2e",
  panelEdge: "#2a3d63",
  panelSoft: "#16233d",
  ink: "#eaf1ff",
  inkDim: "#9db2d8",
  inkFaint: "#63779f",
  floorA: "#1d2c47",
  floorB: "#22334f",
  floorSeen: "#2a3f61",
  wallTop: "#4a6396",
  wallFace: "#33497a",
  wallEdge: "#7ea2dd",
  crystal: "#8fd8ff",
  lantern: "#ffd166",
  lanternHot: "#fff3c4",
  exitGlow: "#5cf2b8",
  exitCore: "#d9fff0",
  keyGold: "#ffcf4d",
  doorBronze: "#c97b3f",
  guardian: "#ff5d73",
  guardianDark: "#8e2438",
  trap: "#ff8a5c",
  orb: "#7dd7ff",
  gem: "#c792ff",
  trail: "#ffe9a8",
  danger: "#ff5d73",
  good: "#5cf2b8",
};

// One row per campaign depth. Mazes grow, the lantern shrinks, guardians
// multiply: each depth is harder for a reason the player can see.
export const CAMPAIGN_LEVELS = [
  { name: "The Bright Threshold", cols: 15, rows: 11, seconds: 95,  darkness: 0.10, lanternRadius: 7.5, guardians: 0, keys: 0, traps: 2,  orbs: 2, gems: 4, loops: 0.05 },
  { name: "First Shadows",        cols: 17, rows: 13, seconds: 105, darkness: 0.42, lanternRadius: 5.6, guardians: 0, keys: 1, traps: 4,  orbs: 2, gems: 5, loops: 0.06 },
  { name: "The Bronze Gate",      cols: 19, rows: 13, seconds: 115, darkness: 0.55, lanternRadius: 5.0, guardians: 1, keys: 1, traps: 6,  orbs: 3, gems: 6, loops: 0.07 },
  { name: "Crystal Warren",       cols: 21, rows: 15, seconds: 125, darkness: 0.66, lanternRadius: 4.6, guardians: 1, keys: 1, traps: 8,  orbs: 3, gems: 7, loops: 0.08 },
  { name: "Where Walls Breathe",  cols: 23, rows: 15, seconds: 135, darkness: 0.74, lanternRadius: 4.2, guardians: 2, keys: 2, traps: 10, orbs: 3, gems: 8, loops: 0.09 },
  { name: "The Drowned Stair",    cols: 25, rows: 17, seconds: 150, darkness: 0.80, lanternRadius: 3.9, guardians: 2, keys: 2, traps: 12, orbs: 4, gems: 9, loops: 0.10 },
  { name: "Guardian's Hollow",    cols: 27, rows: 19, seconds: 165, darkness: 0.86, lanternRadius: 3.6, guardians: 3, keys: 2, traps: 14, orbs: 4, gems: 10, loops: 0.11 },
  { name: "The Lantern Heart",    cols: 31, rows: 21, seconds: 190, darkness: 0.90, lanternRadius: 3.4, guardians: 3, keys: 3, traps: 16, orbs: 5, gems: 12, loops: 0.12 },
];

export const PLAYER_SPEED_CELLS = 6.4;      // cells per second while walking
export const GUARDIAN_SPEED_CELLS = 3.55;   // slower than the keeper, relentless
export const GUARDIAN_SIGHT_CELLS = 7;      // path distance that wakes a chase
export const TRAP_TIME_PENALTY = 5;         // seconds a spike trap steals
export const CATCH_TIME_PENALTY = 8;        // seconds a guardian catch steals
export const ORB_TIME_BONUS = 7;            // seconds a time orb returns
export const FLARE_COOLDOWN_SECONDS = 12;   // lantern flare recharge
export const FLARE_DURATION_SECONDS = 2.6;  // how long the flare burns bright
export const SCORE_PER_LEVEL = 1000;
export const SCORE_PER_SECOND_LEFT = 12;
export const SCORE_PER_GEM = 150;
export const SCORE_PER_STEP = 2;
export const SCORE_PER_TRAP = 120;
export const SCORE_PER_CATCH = 250;

export const DIRECTIONS = [
  { name: "north", dx: 0, dy: -1, wall: 1, opposite: 4 },
  { name: "east", dx: 1, dy: 0, wall: 2, opposite: 8 },
  { name: "south", dx: 0, dy: 1, wall: 4, opposite: 1 },
  { name: "west", dx: -1, dy: 0, wall: 8, opposite: 2 },
];

export function directionByName(name) {
  return DIRECTIONS.find((dir) => dir.name === name) || DIRECTIONS[1];
}

export function formatClock(totalSeconds) {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return minutes + ":" + String(seconds).padStart(2, "0");
}
