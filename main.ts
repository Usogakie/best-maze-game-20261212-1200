// Lanterndeep hand-in program.
//
// Copies the static game and its screenshots into the output directory and
// writes dossier.json with the kit's own buildDossier, so the dossier the
// judge reads is byte-for-byte the one the gate rebuilds. Node standard
// library only; two runs write identical bytes.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

// The output directory itself is never removed: the platform owns it and
// may have mounted it read-only around our writable corner.
mkdirSync(outputDir, { recursive: true });

cpSync(join(repoRoot, "game"), join(outputDir, "game"), { recursive: true });
cpSync(join(repoRoot, "screenshots"), join(outputDir, "screenshots"), { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);

console.log("Lanterndeep handed in: game, screenshots, and dossier.json written to " + outputDir);
