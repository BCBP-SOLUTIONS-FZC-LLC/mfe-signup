// The sign-up page is its own host (LLD §2.3, §14.1): the SDK is bundled, there is no federation
// container that anything loads. The preset runs with role 'shell' for CSP-safe output and chunk
// integrity; the federation container it also emits is unused (LLD §16 #10).
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginPlatform } from '@bcbp-solutions-fzc-llc/webpack-preset/rsbuild'
import { readFileSync } from 'node:fs'

const assets = { js: 'assets', css: 'assets', font: 'assets', image: 'assets', svg: 'assets', media: 'assets', wasm: 'assets', assets: 'assets' }
const RUNTIME_LOCAL = new URL('./config/runtime.local.json', import.meta.url)

export default defineConfig({
  plugins: [pluginReact(), pluginPlatform({ role: 'shell' })],
  source: {
    entry: { index: './src/app/bootstrap/index.ts' },
    define: {
      __ENVIRONMENT__: JSON.stringify(process.env.ENVIRONMENT || 'local'),
      __BUILD_VERSION__: JSON.stringify(process.env.BUILD_VERSION || process.env.npm_package_version || ''),
    },
  },
  html: { template: './index.html' },
  output: {
    distPath: assets,
    cleanDistPath: false,
    assetPrefix: '/',
    sourceMap: { css: false },
    inlineScripts: false,
    inlineStyles: false,
  },
  tools: { cssLoader: { url: { filter: (url: string) => !url.startsWith('/') } } },
  server: {
    port: 5008,
    // `npm run dev:mock-bff` (port 5009) stands in for bff-signup; the page calls same-origin /api.
    proxy: { '/api': 'http://localhost:5009' },
    strictPort: true,
    host: 'localhost',
    setup: ({ server }) => {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' || req.url?.split('?')[0] !== '/config/runtime.json') return next()
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-cache')
        res.end(readFileSync(RUNTIME_LOCAL))
      })
    },
  },
  dev: { hmr: false, liveReload: true },
})
