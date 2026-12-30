import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Plugin } from 'vite-plus'

// Include the actual bundle and public artwork in one release. No asset list
// needs to be maintained by hand as the bundler's filenames change.
export function offline(): Plugin {
  return {
    name: 'tiltwood-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const source = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(source)
      const files = Object.keys(bundle)
      for (const file of files) {
        const output = bundle[file]
        hash.update(output.type === 'asset' ? output.source : output.code)
      }
      for (const file of readdirSync('public')) {
        hash.update(readFileSync(join('public', file)))
        files.push(file)
      }
      const build = {
        files,
        version: hash.update(JSON.stringify(files)).digest('hex').slice(0, 16),
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: 'self.build = ' + JSON.stringify(build) + '\n' + source,
      })
    },
  }
}
