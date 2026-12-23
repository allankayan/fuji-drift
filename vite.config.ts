import { readFileSync } from 'node:fs'
import { build, defineConfig } from 'vite'
import { leaderboard } from './src/leaderboardApi.ts'

// Development and preview share one local port. Never fall back to a second one.
const localServer = { host: '127.0.0.1', port: 5173, strictPort: true }

async function localScores(server) {
  const { previewLeaderboard } = await import('./scripts/local-leaderboard.mjs')
  previewLeaderboard(server, leaderboard)
}

export default defineConfig({
  server: localServer,
  preview: localServer,
  build: { outDir: 'dist/client' },
  plugins: [
    { name: 'local-scores', configureServer: localScores, configurePreviewServer: localScores },
    {
      name: 'sites-worker',
      apply: 'build',
      async closeBundle() {
        await build({
          configFile: false,
          publicDir: false,
          define: { GAME_HTML: JSON.stringify(readFileSync('dist/client/index.html', 'utf8')) },
          ssr: { target: 'webworker', noExternal: true },
          build: {
            ssr: 'src/worker.ts',
            outDir: 'dist/server',
            rolldownOptions: { output: { entryFileNames: 'index.js' } }
          }
        })
      }
    }
  ]
})
