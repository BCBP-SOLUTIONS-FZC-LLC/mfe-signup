// Flat config: TypeScript + React hooks, with the platform's rules (SDK imports through public
// subpaths, no identity headers, no raw storage, no unsafe HTML, API route templates).
import platform from '@bcbp-solutions-fzc-llc/eslint-plugin'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const SDK = '@bcbp-solutions-fzc-llc/frontend-sdk'
const HOST_ONLY = [
  ['security', ['installTrustedTypesPolicy']],
  ['config', ['loadRuntimeConfig', 'setRuntimeConfig']],
  ['core', ['initializeCore']],
  ['tracing', ['initializeTracing']],
  ['logging', ['initializeLogging']],
  ['metrics', ['initializeMetrics', 'startWebVitals']],
  ['i18n', ['initializeI18n']],
  ['flags', ['setFlagProvider']],
  ['react', ['installGlobalErrorHandlers']],
].map(([sub, importNames]) => ({ name: `${SDK}/${sub}`, importNames, message: 'Host-only SDK function: call it from src/app/bootstrap only.' }))

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  { files: ['src/**/*.{ts,tsx}'], ...platform.configs.recommended },
  {
    // The SDK's host-only functions are called from app/bootstrap only (LLD §3.2, platform LLD §5.1).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/app/bootstrap/**'],
    rules: { 'no-restricted-imports': ['error', { paths: HOST_ONLY }] },
  },
  {
    files: ['**/*.{js,mjs}', '.github/**/*.{js,mjs}', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Tests drive the real browser APIs the SDK wraps (storage, DOM) to set up fixtures.
    files: ['test/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
)
