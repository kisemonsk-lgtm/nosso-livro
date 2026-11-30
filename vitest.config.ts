import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/server/**/*.ts'],
      // Adaptadores de infraestrutura só são exercitados com dependências reais.
      // A cobertura de regra de negócio é medida no resto de src/server.
      exclude: [
        'src/lib/db.ts',
        'src/lib/redis.ts',
        'src/server/store-prisma.ts',
        'src/server/domain.ts',
        'src/server/store.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 70,
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
