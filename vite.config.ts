import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** While developing, collect likes and dislikes from every device in ratings.json. */
function ratings(): Plugin {
  const file = new URL('./ratings.json', import.meta.url)
  return {
    name: 'ratings',
    configureServer(server) {
      server.middlewares.use('/__ratings', (req, res) => {
        let body = ''
        req.on('data', (d) => { if (body.length < 1e5) body += d })
        req.on('end', () => {
          try {
            const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
            for (const [name, r] of Object.entries(JSON.parse(body))) {
              if (r === 'like' || r === 'dislike') all[name] = r
              else delete all[name]
            }
            writeFileSync(file, JSON.stringify(all, null, 2) + '\n')
            res.statusCode = 204
          } catch { res.statusCode = 400 }
          res.end()
        })
      })
    },
  }
}

export default defineConfig({ 
  plugins: [react(), ratings()],
  // Rating a hole shouldn't reload the game.
  server: { watch: { ignored: ['**/ratings.json'] } },
})
