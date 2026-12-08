// main.ts — the entry program for the Sunday League: Rooftop Cup entry.
// Node 22, standard library only. It copies game/ and screenshots/ from
// beside this file into the output directory (MAKEFUN_OUTPUT_DIR, or
// '/output' by default) and writes /output/dossier.json with buildDossier
// from ./vendor/makefun-game.ts. It writes the same bytes on every run:
// no timestamps, no random order — files are copied in sorted path order.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The caps the bounty hands buildDossier: the dossier text cap, the
// screenshot caps, and the game tree caps from the competition's gate.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Every entry under a directory, files and directories alike, in sorted
// path order, so the copy is deterministic.
function entriesSorted(dir: string): string[] {
  const out: string[] = [];
  const walk = (rel: string): void => {
    const names = readdirSync(rel === '' ? dir : join(dir, rel)).sort();
    for (const name of names) {
      const path = rel === '' ? name : `${rel}/${name}`;
      out.push(path);
      if (lstatSync(join(dir, path)).isDirectory()) walk(path);
    }
  };
  walk('');
  return out;
}

// Copy one tree (game/ or screenshots/) into the output directory, refusing
// anything that is not a plain file or directory. Returns the problems found.
function copyTree(name: 'game' | 'screenshots', srcDir: string, dstDir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(srcDir)) {
    problems.push(`${name}/: no such directory beside main.ts`);
    return problems;
  }
  if (!lstatSync(srcDir).isDirectory()) {
    problems.push(`${name}/: not a directory`);
    return problems;
  }
  mkdirSync(dstDir, { recursive: true });
  for (const rel of entriesSorted(srcDir)) {
    const src = join(srcDir, rel);
    const dst = join(dstDir, rel);
    const st = lstatSync(src);
    if (st.isDirectory()) {
      mkdirSync(dst, { recursive: true });
    } else if (st.isFile()) {
      cpSync(src, dst);
    } else {
      problems.push(`${name}/${rel}: a symbolic link or special file, not a plain file`);
    }
  }
  return problems;
}

function main(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  const problems: string[] = [];
  problems.push(...copyTree('game', join(HERE, 'game'), join(OUT_DIR, 'game')));
  problems.push(...copyTree('screenshots', join(HERE, 'screenshots'), join(OUT_DIR, 'screenshots')));

  // The dossier's own limits, printed for context when buildDossier refuses.
  const limitsNote =
    `dossier cap ${DOSSIER_MAX_BYTES} bytes, at most ${DOSSIER_MAX_IMAGES} images, ` +
    `game/index.html at most ${INDEX_HTML_MAX_BYTES} bytes, paths at most ${GAME_PATH_MAX_BYTES} bytes`;

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(OUT_DIR, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      for (const p of problems) console.error(`main.ts: ${p}`);
      console.error(`main.ts: dossier refused (${limitsNote}): ${err.message}`);
      if (err.limit) console.error(`main.ts: cap refused: ${err.limit}`);
      process.exit(1);
    }
    throw err;
  }
  if (problems.length > 0) {
    for (const p of problems) console.error(`main.ts: ${p}`);
    process.exit(1);
  }
  if (dossier.length > DOSSIER_MAX_BYTES) {
    fail(`dossier.json is ${dossier.length} bytes, over the ${DOSSIER_MAX_BYTES} a dossier may be`);
  }
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);
  const gameCount = entriesSorted(join(OUT_DIR, 'game')).length;
  const shotCount = entriesSorted(join(OUT_DIR, 'screenshots')).length;
  console.log(
    `main.ts: wrote ${OUT_DIR} (${gameCount} game entries, ${shotCount} screenshots, dossier.json ${dossier.length} bytes)`,
  );
}

main();
