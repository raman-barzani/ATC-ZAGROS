import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['backend/src/**/*.ts'],
      exclude: ['backend/src/index.ts', 'backend/src/database/postgresRepository.ts'],
      // NFR-07: at least 80 % coverage on the alert engine
      thresholds: {
        'backend/src/alerts/**/*.ts': { lines: 80, statements: 80, functions: 80 },
      },
    },
  },
});
