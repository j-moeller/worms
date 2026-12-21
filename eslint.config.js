// `npm run lint`. The game's sources run in the browser; scripts/ and tests/ in Node.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'node_modules/', 'js/core/', 'concepts/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser, WORMLAB_PLANS: 'readonly' } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': ['warn', { destructuring: 'all' }],
      eqeqeq: ['error', 'smart'],
    },
  },
  { files: ['scripts/**', 'tests/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
];
