import { leaderboard, type Database } from './leaderboardApi.ts'

declare const GAME_HTML: string

export default {
  fetch(request: Request, env: { DB: Database, ASSETS: { fetch(request: Request): Promise<Response> } }) {
    const path = new URL(request.url).pathname
    if (path === '/api/leaderboard') return leaderboard(request, env.DB)
    if (path === '/' || path === '/index.html')
      return new Response(GAME_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    return env.ASSETS.fetch(request)
  }
}
