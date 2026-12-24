// Dependency-direction gate: every relative import must follow the layer rules in
// quality.config.json → "layers" (a folder may import only the folders listed for it).
// Files directly in the root (e.g. main.js) may import anything.
// Run: node scripts/quality/check_layers.mjs   (exit 1 and a list of violations if any)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';

import { fileURLToPath } from 'node:url';

const PROJECT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CFG = JSON.parse(readFileSync(join(PROJECT, 'quality.config.json'), 'utf8')).layers;
const ROOT = resolve(PROJECT, CFG.root);
const ALLOWED = CFG.allowed; // layer → layers it may import
const PACKAGES = CFG.packages || {}; // package → layers allowed to import it, e.g. { "three": ["scene"] }

const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(m?js|ts|jsx|tsx)$/.test(p) ? [p] : [];
  });
const layerOf = (file) => {
  const parts = relative(ROOT, file).split(/[\\/]/);
  return parts.length > 1 ? parts[0] : 'main'; // files at the root are entry points
};

const violations = [];
for (const file of files(ROOT)) {
  const from = layerOf(file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    const line = src.slice(0, m.index).split('\n').length;
    if (from === 'main' || !ALLOWED[from]) continue; // entry points and unlisted folders are not checked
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
console.log(`Layers OK: ${files(ROOT).length} files follow the layer rules.`);
