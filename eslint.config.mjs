import next from 'eslint-config-next/core-web-vitals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.next*/**', '**/generado/**', '**/next-env.d.ts', '.datos/**', '**/playwright-report/**'] },
  ...next.map((c) => ({ ...c, files: ['apps/web/**/*.{ts,tsx,mjs}'], settings: { ...c.settings, next: { rootDir: 'apps/web' } } })),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ['packages/reglas/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ regex: '^(?!\\./|vitest$)', message: 'packages/reglas no usa base de datos, red ni otros paquetes.' }] }] },
  },
);
