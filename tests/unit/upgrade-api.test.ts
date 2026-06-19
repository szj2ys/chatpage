import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock server supabase client
const mockUpdate = vi.fn().mockReturnThis()
const mockEq = vi.fn().mockResolvedValue({ error: null })
const mockSupabase = {
  auth: {
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u123' } } })
  },
  from: vi.fn().mockReturnValue({
    update: mockUpdate,
    eq: mockEq,
  })
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn().mockResolvedValue(mockSupabase)
}))

describe('Upgrade API Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('successfully upgrades user to pro', async () => {
    const { POST } = await import('@/app/api/upgrade/route')
    const response = await POST()
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ success: true, plan: 'pro' })
    expect(mockSupabase.from).toHaveBeenCalledWith('users')
    expect(mockUpdate).toHaveBeenCalledWith({ plan: 'pro' })
    expect(mockEq).toHaveBeenCalledWith('id', 'u123')
  })
})
