/**
 * Environment variable validation — fail-fast on missing critical variables.
 * Called at module load time from next.config.ts.
 */

interface EnvVar {
  name: string
  required: boolean
  defaultValue?: string
}

const ENV_VARS: EnvVar[] = [
  { name: 'NEXT_PUBLIC_SUPABASE_URL', required: true },
  { name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', required: true },
  { name: 'OPENAI_API_KEY', required: false },
  { name: 'NEXT_PUBLIC_APP_URL', required: false, defaultValue: 'http://localhost:3000' },
]

export function validateEnv(): { valid: boolean; missing: string[]; warnings: string[] } {
  const missing: string[] = []
  const warnings: string[] = []

  for (const v of ENV_VARS) {
    const value = process.env[v.name]
    if (!value || !value.trim()) {
      if (v.required) {
        missing.push(v.name)
      } else if (!v.defaultValue) {
        warnings.push(v.name)
      } else {
        process.env[v.name] = v.defaultValue
      }
    }
  }

  const isProd = process.env.NODE_ENV === 'production'

  if (missing.length > 0) {
    const msg = `[ChatPage] Missing required environment variables: ${missing.join(', ')}`
    if (isProd) {
      throw new Error(msg)
    }
    console.error(`❌ ${msg}`)
  }

  if (warnings.length > 0) {
    console.warn(`⚠️ [ChatPage] Optional env vars not set: ${warnings.join(', ')}`)
  }

  return { valid: missing.length === 0, missing, warnings }
}
