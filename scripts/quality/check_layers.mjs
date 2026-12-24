// Dependency-direction gate: every import in src/js must follow the layer rules below.
// Run: node scripts/quality/check_layers.mjs   (exit 1 and a list of violations if any)
//
//   core      → core                      pure helpers, no DOM / storage / three.js
//   model     → core, model               pure calculations
//   scene     → core, model, scene        three.js
//   services  → core, model, services     storage, downloads (no UI, no 3D)
//   ui        → core, model, scene, services, ui
//   main.js   → anything
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../../src/js');
const ALLOWED = {
  core: ['core'],
  model: ['core', 'model'],
  scene: ['core', 'model', 'scene'],
  services: ['core', 'model', 'services'],
  ui: ['core', 'model', 'scene', 'services', 'ui'],
};
// three.js is only allowed in the 3D layer
const PACKAGES = { three: ['scene'] };

const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  });
const layerOf = (file) => relative(ROOT, file).split('/')[0].replace(/\.js$/, '');

const violations = [];
for (const file of files(ROOT)) {
  const from = layerOf(file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    const line = src.slice(0, m.index).split('\n').length;
    if (from === 'main') continue;
    if (!spec.startsWith('.')) {
      const ok = PACKAGES[spec.split('/')[0]];
      if (ok && !ok.includes(from)) violations.push(`${relative(ROOT, file)}:${line}  ${from} → package "${spec}" (only ${ok.join(', ')})`);
      continue;
    }
    const to = layerOf(resolve(dirname(file), spec));
    if (!ALLOWED[from]?.includes(to)) violations.push(`${relative(ROOT, file)}:${line}  ${from} → ${to}  (${spec})`);
  }
}

if (violations.length) {
  console.log(`Layer rule violations (${violations.length}):`);
  for (const v of violations) console.log('  ' + v);
  process.exit(1);
}
console.log(`Layers OK: ${files(ROOT).length} files follow core ← model ← scene/services ← ui ← main.`);
