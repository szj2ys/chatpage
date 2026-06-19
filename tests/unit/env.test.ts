import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Environment Validation', () => {
  beforeEach(() => {
    vi.resetModules()
    // Clear env
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.OPENAI_API_KEY
    delete process.env.NEXT_PUBLIC_APP_URL
  })

  it('fails when NEXT_PUBLIC_SUPABASE_URL is missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
    const { validateEnv } = await import('@/lib/env')
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.missing).toContain('NEXT_PUBLIC_SUPABASE_URL')
  })

  it('fails when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    const { validateEnv } = await import('@/lib/env')
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.missing).toContain('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  })

  it('passes when both required vars are set', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
    const { validateEnv } = await import('@/lib/env')
    const result = validateEnv()
    expect(result.valid).toBe(true)
    expect(result.missing).toHaveLength(0)
  })

  it('warns when optional OPENAI_API_KEY is missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { validateEnv } = await import('@/lib/env')
    const result = validateEnv()
    expect(result.valid).toBe(true)
    expect(result.warnings).toContain('OPENAI_API_KEY')
    consoleSpy.mockRestore()
  })

  it('sets NEXT_PUBLIC_APP_URL default when missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
    const { validateEnv } = await import('@/lib/env')
    validateEnv()
    expect(process.env.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000')
  })

  it('throws in production when required vars are missing', async () => {
    process.env.NODE_ENV = 'production'
    const { validateEnv } = await import('@/lib/env')
    expect(() => validateEnv()).toThrow('Missing required environment variables')
    delete process.env.NODE_ENV
  })
})
