// Cinder Circuit — hand-in program (Node 22, standard library only).
//
// Copies this repository's game/ and screenshots/ into the output directory
// and writes /output/dossier.json, the summary the judge reads, using the
// vendored make.fun library. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader MAKEFUN_OUTPUT_DIR is unset and /output is used.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the competition's gate (see RULES.txt): the dossier library
// refuses anything over them, and the gate refuses the entry.
const CAPS: DossierCaps = {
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

// Walk a directory tree and return every entry (files + directories) with
// its relative path and size, so the caps can be checked before copying.
function walk(root: string, rel = ''): { path: string; bytes: number; dir: boolean }[] {
  const found: { path: string; bytes: number; dir: boolean }[] = [];
  for (const entry of readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true })) {
    const p = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const st = lstatSync(join(root, p));
    if (st.isDirectory()) {
      found.push({ path: p, bytes: 0, dir: true });
      found.push(...walk(root, p));
    } else if (st.isFile()) {
      found.push({ path: p, bytes: st.size, dir: false });
    } else {
      fail(`game/${p} is a link or special file; game/ holds plain files and directories only`);
    }
  }
  return found;
}

// Check the tree against the gate caps and report every breach at once.
function checkTree(): string[] {
  const problems: string[] = [];
  const entries = walk(join(repoRoot, 'game'));
  const files = entries.filter((e) => !e.dir);
  if (entries.length > CAPS.game_max_files) {
    problems.push(`game/ has ${entries.length} files and directories (max ${CAPS.game_max_files})`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > CAPS.game_max_bytes) {
    problems.push(`game/ files total ${total} bytes (max ${CAPS.game_max_bytes})`);
  }
  for (const e of entries) {
    if (Buffer.byteLength(e.path) > CAPS.game_path_max_bytes) {
      problems.push(`game/${e.path} path is over ${CAPS.game_path_max_bytes} bytes`);
    }
  }
  const index = files.find((f) => f.path === 'index.html');
  if (!index) problems.push('game/index.html is missing');
  else if (index.bytes > 1048576) problems.push(`game/index.html is ${index.bytes} bytes (max 1048576)`);

  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: bad file name`);
      }
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > CAPS.screenshots.max_bytes) {
        problems.push(`screenshots/${name} is ${bytes} bytes (max ${CAPS.screenshots.max_bytes})`);
      }
      const head = readFileSync(join(shotsDir, name)).subarray(0, 8);
      const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return problems;
}

const problems = checkTree();
if (problems.length > 0) {
  fail(`entry refused before copying:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
} catch (err) {
  if (err instanceof DossierError) {
    fail(`no dossier.json written: buildDossier refused the entry: ${err.message}`);
  }
  throw err;
}

console.log(`hand-in written to ${outDir}`);
