// The app reads its data from window.__DATA__ (inlined into index.html at build time).
// Under Node we provide the same object from data/data.json.
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
window.__DATA__ = JSON.parse(readFileSync(new URL('../../data/data.json', import.meta.url), 'utf8'));
