import { defineConfig } from 'e2e'

import { phone } from './tests/e2e/phone.ts'

export default defineConfig({
  workers: 1,
  targets: [
    {
      name: 'mobile-chrome',
      engine: phone(),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          executable: 'vp',
          log: '.e2e/preview.log',
          // The runner assigns its own port, even with a manual preview open.
          args: [
            'preview',
            '--bypass-lock',
            '--outDir',
            '.local/e2e-build',
            '--host',
            '127.0.0.1',
            '--port',
            '{port}',
            '--strictPort',
          ],
        },
      },
    },
  ],
})
