// Unit tests for the pure layers (core/ + model/). Browser-only layers (scene/, ui/, services/)
// are covered by the end-to-end smoke test (scripts/smoke_test.py).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.js'],
    setupFiles: ['tests/unit/setup.js'],
    coverage: {
      provider: 'v8',
      include: ['src/js/model/**', 'src/js/core/**'],
      // core/ and model/ are pure (no DOM, no storage); browser layers are covered by the smoke test
      reporter: ['text-summary', 'lcov', 'json-summary'], // lcov is what crapper/mutator read
      reportsDirectory: 'coverage',
    },
  },
});
