// `npm run lint`. TypeScript is linted with type information (typescript-eslint, recommendedTypeChecked), so the
// rules see the same types as tsc. The game's sources run in the browser; scripts/ and tests/ in Node.
// src/sim.js is the engine, kept as plain JavaScript and typed by src/sim.d.ts; it gets the JavaScript rules only.
// No HTML from strings, anywhere: pages are built element by element (src/dom.ts), and the browser enforces the same
// (Trusted Types, index.html). So every way of handing the browser markup or code as a string is banned here.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const NO_HTML = 'builds DOM from a string of HTML: build the elements instead (h, svgEl in src/dom.ts)';
const shared = {
  'no-empty': ['error', { allowEmptyCatch: true }],
  'prefer-const': ['warn', { destructuring: 'all' }],
  eqeqeq: ['error', 'smart'],
  'no-restricted-properties': ['error',
    ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'createContextualFragment', 'parseFromString', 'setHTMLUnsafe', 'parseHTMLUnsafe', 'srcdoc']
      .map((property) => ({ property, message: NO_HTML })),
    ...['write', 'writeln'].map((property) => ({ object: 'document', property, message: NO_HTML }))],
  'no-restricted-globals': ['error', { name: 'DOMParser', message: NO_HTML }],
  'no-eval': 'error',
  'no-new-func': 'error',
};

export default defineConfig(
  { ignores: ['dist/', 'node_modules/', 'js/core/', 'concepts/'] },
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: { ...shared, 'no-implied-eval': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }] }, // TypeScript: its own no-implied-eval
  },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      ...shared,
      '@typescript-eslint/no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      // node:test's test() returns a promise the runner itself waits for
      '@typescript-eslint/no-floating-promises': ['error', { allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test', 'describe', 'it', 'suite'] }] }],
    },
  },
  { files: ['**/*.d.ts'], rules: { '@typescript-eslint/no-unused-vars': 'off' } },
  { files: ['scripts/**', 'tests/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
);
