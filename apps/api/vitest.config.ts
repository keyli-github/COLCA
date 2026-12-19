import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { fileParallelism: false, include: ['test/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 30_000 } });
