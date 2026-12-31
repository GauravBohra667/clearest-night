import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import ts from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'test-results', 'playwright-report']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ts.configs.strict, hooks.configs.flat.recommended],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // The engine must stay free of the interface, the network and the clock.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['../*', 'react*'] }],
      'no-restricted-globals': ['error', 'fetch', 'window', 'document', 'localStorage', 'navigator'],
      'no-restricted-properties': ['error', { object: 'Date', property: 'now' }],
    },
  },
])
