import { defineConfig } from '@rstest/core'
import { pluginReact } from '@rsbuild/plugin-react'

export default defineConfig({
  plugins: [pluginReact()],
  source: { define: { __ENVIRONMENT__: JSON.stringify('test'), __BUILD_VERSION__: JSON.stringify('0.0.0-test') } },
  testEnvironment: 'happy-dom',
  testEnvironmentOptions: {
    happyDom: { url: 'http://localhost:5008/' },
  },
  setupFiles: ['./test/setup.ts'],
  include: ['test/{unit,integration,contract,e2e}/**/*.test.{ts,tsx}'],
  coverage: {
    provider: 'istanbul',
    reporters: ['text', 'json-summary'],
    reportsDirectory: 'coverage',
    include: ['src/**/*.{ts,tsx}'],
    exclude: ['src/**/*.d.ts', 'src/**/*.css'],
  },
})
