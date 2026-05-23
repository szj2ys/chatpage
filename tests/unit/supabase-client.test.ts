import { describe, it, expect, vi } from 'vitest'

// Test that the client module validates env vars
describe('Supabase Client', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv }
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('throws when NEXT_PUBLIC_SUPABASE_URL is missing', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
    await expect(import('@/lib/supabase/client')).rejects.toThrow(
      'Missing Supabase environment variables'
    )
  })

  it('throws when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    await expect(import('@/lib/supabase/client')).rejects.toThrow(
      'Missing Supabase environment variables'
    )
  })
})
