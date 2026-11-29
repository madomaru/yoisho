import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { spent } from './budget.ts'
import { config } from './env.ts'

const app = createApp()

// Loopback only: Vite (same Mac) proxies /api here, so nobody else on the Wi-Fi can spend the API budget.
serve({ fetch: app.fetch, port: config.port, hostname: process.env.HOST ?? '127.0.0.1' }, (info) => {
  // Never print the key or the .env contents (N-07).
  console.log(`[yoisho] server on http://${info.address}:${info.port}`)
  console.log(`[yoisho] .env: ${config.envPath ? 'found' : 'not found'}; key: ${config.apiKey ? 'present' : 'absent'}`)
  console.log(`[yoisho] mode: ${config.apiKey ? 'live (OpenRouter)' : 'MOCK (no OPENROUTER_API_KEY)'}; budget $${config.budgetUsd}`)
})

process.on('SIGINT', () => {
  console.log(`[yoisho] total spent this run: $${spent().toFixed(4)}`)
  process.exit(0)
})
