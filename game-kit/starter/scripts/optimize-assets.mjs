// npm run optimize-assets: shrink the models this game has copied into public/models/
// (meshopt compression, about 60% smaller, looks and animates the same). The loader in
// src/view/units.js already reads the shrunk files.
//   npm run optimize-assets            shrink every .glb under public/models/ that isn't shrunk yet
//   npm run optimize-assets -- --dry   only report sizes, change nothing
// Only touches this game's own copies. It refuses to run on the kit's assets/ folder.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, renameSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, sep, basename } from 'node:path';
import { tmpdir } from 'node:os';

const CLI = '@gltf-transform/cli@4.3.0'; // pinned; fetched on demand by npx, so `npm ci` stays small
const ROOT = resolve('public/models');
const DRY = process.argv.includes('--dry');

if (ROOT.split(sep).includes('assets') || ROOT.includes('game-kit')) {
  console.error('Refusing to run inside the kit: run this from a game that has copied the starter.');
  process.exit(1);
}
if (!existsSync(ROOT)) { console.error('No public/models/ folder here.'); process.exit(1); }

const glbs = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? glbs(join(dir, e.name)) : e.name.endsWith('.glb') ? [join(dir, e.name)] : []));
// A .glb's JSON header names its extensions; already-shrunk files list EXT_meshopt_compression.
const isShrunk = (file) => {
  const b = readFileSync(file);
  return b.toString('utf8', 20, 20 + b.readUInt32LE(12)).includes('EXT_meshopt_compression');
};

let before = 0;
let after = 0;
const tmp = mkdtempSync(join(tmpdir(), 'optimize-'));
for (const file of glbs(ROOT)) {
  const size = statSync(file).size;
  before += size;
  if (isShrunk(file)) { after += size; console.log(`skip  ${file.slice(ROOT.length + 1)} (already shrunk)`); continue; }
  if (DRY) { after += size; console.log(`would shrink ${file.slice(ROOT.length + 1)} (${(size / 1024).toFixed(0)} KB)`); continue; }
  const out = join(tmp, basename(file));
  execFileSync('npx', ['--yes', CLI, 'meshopt', file, out, '--level', 'high'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const small = statSync(out).size;
  if (small >= size) { after += size; console.log(`keep  ${file.slice(ROOT.length + 1)} (no saving)`); continue; }
  renameSync(out, file);
  after += small;
  console.log(`shrunk ${file.slice(ROOT.length + 1)}: ${(size / 1024).toFixed(0)} KB -> ${(small / 1024).toFixed(0)} KB`);
}
rmSync(tmp, { recursive: true, force: true });
console.log(`\nModels in public/models/: ${(before / 1e6).toFixed(2)} MB -> ${(after / 1e6).toFixed(2)} MB${before ? ` (${Math.round((100 * (before - after)) / before)}% smaller)` : ''}`);
console.log('Run `npm run check` and open the screenshots before merging.');
