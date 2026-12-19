import js from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
import playwright from 'eslint-plugin-playwright';
import prettier from 'eslint-config-prettier';

export default [
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        // Type-aware linting. Playwright's own best practices call this out:
        // a missing await on an assertion is the classic silent failure, and
        // no-floating-promises is the only thing that catches it statically.
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
    },
    rules: {
      ...tseslint.configs.recommended.rules,
      // TypeScript already resolves identifiers; no-undef only produces false
      // positives on ambient Node globals here.
      'no-undef': 'off',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Spec files only. The helpers in tests/utils legitimately use APIs that
    // are anti-patterns inside a test, such as scoping with first().
    files: ['tests/**/*.spec.ts'],
    plugins: { playwright },
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-force-option': 'error',
      'playwright/expect-expect': 'error',
      // This suite is white box against one static site: a test routinely asks
      // the page what it can do - whether the pointer can hover, whether the
      // viewport is a phone - and asserts the branch that answer selects.
      'playwright/no-conditional-in-test': 'off',
      'playwright/no-conditional-expect': 'off',
    },
  },
  prettier,
  {
    ignores: [
      'node_modules/**',
      '.yarn/**',
      'playwright-report/**',
      'test-results/**',
      'reports/**',
      // The site itself: hand written, no build step, and not typed here.
      'assets/**',
      'scripts/**',
      // The published report this site reads, pinned byte for byte.
      'contract/**',
      'tests/fixtures/**',
    ],
  },
];
