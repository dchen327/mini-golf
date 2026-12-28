import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { type Plugin, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** Adds sw.js, which saves every file of this build for playing offline. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      // Workers are built separately, and only show up here at the end with everything else.
      const files = Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `/${f}`), extra = readdirSync('public').map((f) => `/${f}`)
      const mark = createHash('sha256')
      for (const [name, f] of Object.entries(bundle).sort(([a], [b]) => (a < b ? -1 : 1))) mark.update(name).update(f.type === 'chunk' ? f.code : f.source)
      for (const f of extra) mark.update(f).update(readFileSync(`public${f}`))
      const text = readFileSync('src/sw.js', 'utf8')
      mark.update(text)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: text.replace('__VERSION__', mark.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify([...files, ...extra])) })
    },
  }
}

export default defineConfig({ plugins: [react(), offline()] })
