// Regel 7: scripts/version.mjs fäller en biblioteksändring utan höjd version eller README-rad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, readmeVersion, versionProblems } from '../scripts/version.mjs';

const readme = (v) => `# web-ui\n\n## Versionshistorik\n\n| Version | Ändring |\n|---|---|\n| ${v} | Något |\n| 3.0.0 | Äldre |\n`;

test('versioner jämförs som tal', () => {
  assert.equal(compareVersions('3.10.0', '3.9.0'), 1);
  assert.equal(compareVersions('3.9.0', '3.9.0'), 0);
});

test('README:s översta rad läses ur versionshistoriken', () => {
  assert.equal(readmeVersion(readme('3.9.1')), '3.9.1');
  assert.equal(readmeVersion('# utan historik'), null);
});

test('ändrat bibliotek med höjd version och rad går igenom', () => {
  assert.deepEqual(versionProblems({ changed: ['src/kh.css'], version: '3.9.1', baseVersion: '3.9.0', readme: readme('3.9.1') }), []);
});

test('ändrat bibliotek utan höjd version fäller', () => {
  const p = versionProblems({ changed: ['tokens.json'], version: '3.9.0', baseVersion: '3.9.0', readme: readme('3.9.0') });
  assert.equal(p.length, 1);
  assert.match(p[0], /Höj den/);
});

test('höjd version utan README-rad fäller', () => {
  const p = versionProblems({ changed: ['src/kh.js'], version: '3.9.1', baseVersion: '3.9.0', readme: readme('3.9.0') });
  assert.equal(p.length, 1);
  assert.match(p[0], /README/);
});

test('galleri, prov och skript kräver ingen höjning', () => {
  assert.deepEqual(versionProblems({ changed: ['gallery/index.html', 'test/kh.test.mjs', 'scripts/jamfor.mjs'], version: '3.9.0', baseVersion: '3.9.0', readme: readme('3.9.0') }), []);
});

test('utan bas kontrolleras bara README-raden', () => {
  assert.deepEqual(versionProblems({ changed: [], version: '3.9.0', baseVersion: null, readme: readme('3.9.0') }), []);
});
