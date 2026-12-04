// STAR CHART COMMAND — hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory and writes output/dossier.json with the vendored make.fun
// library, so the sealed scorer can read the entry back byte for byte.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The entry point is deliberately small: everything the game is lives in
// game/; this file only moves files and asks buildDossier to summarise
// them. If buildDossier refuses, the program prints every refusal it can
// find and exits 1, so a local run shows the problem before submission.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for a game entry: text budget for the dossier, at most
// 4 screenshots of 256 KiB, at most 993 files / 48 MiB under game/.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function collectFiles(dir: string, rel = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const childPath = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...collectFiles(childPath, childRel));
    else if (entry.isFile()) found.push({ path: childRel, bytes: statSync(childPath).size });
    else fail(`game/${childRel} is not a plain file (no symlinks or special files)`);
  }
  return found;
}

// Check the entry against the caps ourselves first, so a local run names
// every problem instead of stopping at buildDossier's first refusal.
function localChecks(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  else if (statSync(join(gameDir, 'index.html')).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  const files = existsSync(gameDir) ? collectFiles(gameDir) : [];
  if (files.length > 993) problems.push(`game/ holds ${files.length} files (max 993)`);
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > 50331648) problems.push(`game/ holds ${total} bytes (max 48 MiB)`);
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) problems.push('screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    for (const name of shots) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > DOSSIER_MAX_BYTES / 16) problems.push(`screenshots/${name} is ${bytes} bytes (max 256 KiB)`);
      const head = readFileSync(join(shotsDir, name)).subarray(0, 3);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      if (!isJpeg && !isPng) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return problems;
}

const problems = localChecks();
if (problems.length > 0) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

let dossier: string;
try {
  dossier = buildDossier(outDir, caps);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    console.error('main.ts: fix the files above, then run it again.');
    process.exit(1);
  }
  throw err;
}

writeFileSync(join(outDir, 'dossier.json'), dossier);
const sha = createHash('sha256').update(dossier).digest('hex');
console.log(`main.ts: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes, sha256 ${sha})`);
