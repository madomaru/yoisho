import { defineConfig, type Plugin } from 'vite'
import { apiAllowed, parseAllowList } from './src/shared/apiGuard'

/**
 * The dev server listens on the LAN (the phone loads the app from it), and it
 * forwards /api to the server that holds the paid key. Only private-network
 * clients may use /api; set YOISHO_ALLOW_IPS=<phone IP>[,<ip>…] to allow only
 * those (plus this Mac).
 */
function apiGuard(): Plugin {
  const allow = parseAllowList(process.env.YOISHO_ALLOW_IPS)
  return {
    name: 'yoisho-api-guard',
    configureServer(server) {
      server.middlewares.use('/api', (req, res, next) => {
        if (apiAllowed(req.socket.remoteAddress, allow)) return next()
        res.statusCode = 403
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify({ error: 'forbidden' }))
      })
    },
  }
}

export default defineConfig({
  plugins: [apiGuard()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
  build: { target: 'esnext' },
})
