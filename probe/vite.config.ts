import { defineConfig, type Plugin } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

// POST /log  body: { session: string, records: object[] }
// Appends each record as one JSON line to logs/<session>.jsonl.
// The phone WebView loads the app from this dev server, so the request is same-origin.
function logSink(): Plugin {
  const dir = path.resolve(__dirname, 'logs')
  return {
    name: 'probe-log-sink',
    configureServer(server) {
      fs.mkdirSync(dir, { recursive: true })
      server.middlewares.use('/log', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let body = ''
        req.on('data', c => (body += c))
        req.on('end', () => {
          try {
            const { session, records } = JSON.parse(body) as { session: string; records: unknown[] }
            const safe = String(session).replace(/[^a-zA-Z0-9_-]/g, '')
            const lines = records.map(r => JSON.stringify(r)).join('\n') + '\n'
            fs.appendFileSync(path.join(dir, `${safe}.jsonl`), lines)
            res.statusCode = 204
          } catch (e) {
            res.statusCode = 400
          }
          res.end()
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [logSink()],
  server: { host: true, port: 5174, watch: { ignored: ['**/logs/**'] } },
  build: { target: 'esnext' },
})
