import { describe, it, expect, vi, beforeEach } from 'vitest'

function createMockQuery(resolvedData: any, error: any = null) {
  const query: any = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
  }

  const result = { data: resolvedData, error }
  const thenFn = (onfulfilled?: any) => Promise.resolve(result).then(onfulfilled)
  query.then = thenFn

  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.single.mockImplementation(() => {
    return { then: thenFn }
  })

  return query
}

const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(() => Promise.resolve(mockSupabase)),
}))

async function loadRoute() {
  const usageModule = await import('@/app/api/usage/route')
  return usageModule.GET
}

describe('Usage API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'test@example.com' } },
    })
  })

  it('returns 401 when user is not authenticated', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
    const GET = await loadRoute()
    const res = await GET()
    expect(res.status).toBe(401)
  })

  it('returns correct usage data for free tier user', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 125 })
      }
      return createMockQuery(null)
    })

    const GET = await loadRoute()
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.plan).toBe('free')
    expect(body.current).toBe(125)
    expect(body.limit).toBe(500)
  })

  it('returns correct usage data for pro tier user', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return createMockQuery({ plan: 'pro' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 1250 })
      }
      return createMockQuery(null)
    })

    const GET = await loadRoute()
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.plan).toBe('pro')
    expect(body.current).toBe(1250)
    expect(body.limit).toBe(null) // Infinity gets serialized to null in JSON, let's check
  })
})
