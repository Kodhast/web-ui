#!/usr/bin/env node
// Regel 7: en PR som ändrar biblioteket höjer `version` i package.json och lägger raden överst
// i README:s versionshistorik. Skriptet fäller när någon av dem saknas (körs i `npm run kontroll`).
// Biblioteket är det som publiceras (`files` i package.json): src/, tokens.json och icons.svg.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIBRARY = ['src/', 'tokens.json', 'icons.svg'];

/** -1, 0 eller 1 för två versioner på formen x.y.z. */
export function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}

/** Versionen på den första raden i README:s versionshistorik, eller null. */
export function readmeVersion(readme) {
  const section = readme.split('## Versionshistorik')[1] ?? '';
  return section.match(/^\| (\d+\.\d+\.\d+) \|/m)?.[1] ?? null;
}

/** Felen som text; tom lista när versionen är i ordning. `base` är null när basen saknas. */
export function versionProblems({ changed, version, baseVersion, readme }) {
  const problems = [];
  const top = readmeVersion(readme);
  if (top !== version) problems.push(`README:s versionshistorik börjar med ${top ?? 'ingen rad'}, package.json har ${version}.`);
  const libraryChanged = changed.some((f) => LIBRARY.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)));
  if (libraryChanged && baseVersion !== null && compareVersions(version, baseVersion) <= 0) {
    problems.push(`Biblioteket är ändrat men versionen är ${version} (main har ${baseVersion}). Höj den: major = brytande, minor = ny del eller variabel, patch = rättelse.`);
  }
  return problems;
}

const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function baseInfo(base) {
  try {
    git('rev-parse', '--verify', '--quiet', `${base}^{commit}`);
  } catch {
    return { changed: [], baseVersion: null };
  }
  // Merge-basen, så att det main fått efter grenen inte räknas som grenens ändring. En grund
  // klon i CI har ingen; där innehåller utcheckningen redan main, och toppen duger.
  let from = base;
  try {
    from = git('merge-base', base, 'HEAD').trim();
  } catch {}
  const changed = [...git('diff', '--name-only', from).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
  return { changed, baseVersion: JSON.parse(git('show', `${from}:package.json`)).version };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'origin/main';
  const { changed, baseVersion } = baseInfo(base);
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const problems = versionProblems({ changed, version, baseVersion, readme });
  if (baseVersion === null && process.env.CI) {
    console.error(`Ingen ${base} att jämföra med i CI – hämtningen av main misslyckades.`);
    process.exit(1);
  }
  if (baseVersion === null) console.log(`Ingen ${base} att jämföra med – bara README-raden kontrolleras (git fetch origin main).`);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`Versionen ${version} är i ordning.`);
}
