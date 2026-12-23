import { DatabaseSync } from 'node:sqlite'
import { readdirSync, readFileSync } from 'node:fs'

// Match the D1 calls used by the Worker with an isolated development database.
export function localDatabase() {
  const db = new DatabaseSync(':memory:')
  for (const file of readdirSync('drizzle').filter(name => name.endsWith('.sql')).sort())
    db.exec(readFileSync('drizzle/' + file, 'utf8'))
  return {
    prepare(sql) {
      const query = db.prepare(sql)
      return {
        bind: (...args) => ({
          all: async () => ({ results: query.all(...args) }),
          first: async () => query.get(...args) ?? null,
          run: () => query.run(...args)
        })
      }
    },
    async batch(statements) {
      db.exec('BEGIN')
      try {
        statements.forEach(s => s.run())
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}

export function previewLeaderboard(server, handler) {
  const db = localDatabase()
  server.middlewares.use('/api/leaderboard', async (req, res, next) => {
    try {
      const request = new Request('http://' + req.headers.host + req.originalUrl, {
        method: req.method, headers: req.headers,
        ...(['POST', 'PATCH'].includes(req.method) && { body: req, duplex: 'half' })
      })
      const response = await handler(request, db)
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(await response.text())
    } catch (error) {
      next(error)
    }
  })
}
