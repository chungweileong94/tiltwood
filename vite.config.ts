import lintConfig from '@chungwei/oxlint-config'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite-plus'

import { offline } from './scripts/offline.ts'

export default defineConfig(({ mode }) => ({
  base: './',
  cacheDir: mode === 'phone' ? 'node_modules/.vite-phone' : undefined,
  server: { port: mode === 'phone' ? 5188 : 5187 },
  preview: { port: 4187 },
  plugins: [mode === 'phone' && basicSsl({ name: 'Tiltwood' }), offline()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\.core\.js$/ },
            { name: 'three-webgl', test: /three\.module\.js$/ },
          ],
        },
      },
    },
  },
  fmt: { semi: false, singleQuote: true, sortImports: {} },
  lint: {
    extends: [lintConfig],
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      'vite-plus/prefer-vite-plus-imports': 'error',
      'vite-plus/vitest-matcher-types': 'error',
    },
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
  },
  test: { include: ['tests/**/*.test.ts'] },
}))
