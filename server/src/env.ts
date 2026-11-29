// Finds `.env` by walking up from a start directory and reads it WITHOUT printing it.
// Security (N-07): never log the key or the file contents. Only "key: present/absent".
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function findEnvFile(startDir: string, name = '.env'): string | null {
  let dir = resolve(startDir)
  for (;;) {
    const p = join(dir, name)
    if (existsSync(p)) return p
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** Minimal KEY=VALUE parser (supports quotes and comments). */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    else v = v.replace(/\s+#.*$/, '')
    out[m[1]] = v
  }
  return out
}

const here = dirname(fileURLToPath(import.meta.url))

export interface Config {
  apiKey: string
  envPath: string | null
  port: number
  budgetUsd: number
  firstTimeoutMs: number
  restTimeoutMs: number
}

/** Loads config. process.env wins over the file. */
export function loadConfig(startDir = join(here, '..')): Config {
  const envPath = findEnvFile(startDir)
  const fileVars = envPath ? parseEnv(readFileSync(envPath, 'utf8')) : {}
  const get = (k: string) => process.env[k] ?? fileVars[k] ?? ''
  return {
    apiKey: get('OPENROUTER_API_KEY').trim(),
    envPath,
    port: Number(get('PORT')) || 8787,
    budgetUsd: Number(get('YOISHO_BUDGET_USD')) || 8,
    // Slightly under the app's 4 s / 12 s so the server's fallback arrives before the app gives up.
    firstTimeoutMs: Number(get('YOISHO_FIRST_TIMEOUT_MS')) || 3600,
    restTimeoutMs: Number(get('YOISHO_REST_TIMEOUT_MS')) || 11500,
  }
}

/** The single mutable config used by the server (tests may overwrite fields). */
export const config: Config = loadConfig()
