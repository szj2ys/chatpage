import { describe, it, expect, vi, beforeEach } from 'vitest'

function createMockQuery(resolvedData: any, error: any = null) {
  const query: any = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    ilike: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    range: vi.fn(),
    single: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
  }

  const result = { data: resolvedData, error }
  const thenFn = (onfulfilled?: any) => Promise.resolve(result).then(onfulfilled)
  query.then = thenFn

  query.select.mockReturnValue(query)
  query.insert.mockReturnValue(query)
  query.update.mockReturnValue(query)
  query.delete.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.in.mockReturnValue(query)
  query.ilike.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.limit.mockReturnValue(query)
  query.range.mockReturnValue(query)
  query.gte.mockReturnValue(query)
  query.lte.mockReturnValue(query)
  query.single.mockImplementation(() => ({ then: thenFn }))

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

// -- Conversations endpoint tests --

describe('GET /api/agents/[id]/conversations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  async function loadRoute() {
    return await import('@/app/api/agents/[id]/conversations/route')
  }

  function createReq(url: string) {
    return new Request(url) as unknown as import('next/server').NextRequest
  }

  it('returns 401 when user is not authenticated', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

    const { GET } = await loadRoute()
    const res = await GET(createReq('http://localhost/api/agents/a1/conversations'), { params: Promise.resolve({ id: 'a1' }) })
    expect(res.status).toBe(401)
  })

  it('returns 404 when agent not found or not owned', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery(null, { message: 'Not found' })
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(createReq('http://localhost/api/agents/bad-id/conversations'), { params: Promise.resolve({ id: 'bad-id' }) })
    expect(res.status).toBe(404)
  })

  it('returns paginated conversations with message count and preview', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })

    const conversations = [
      { id: 'c1', agent_id: 'a1', session_id: 's1', created_at: '2026-06-19T10:00:00Z' },
      { id: 'c2', agent_id: 'a1', session_id: 's2', created_at: '2026-06-19T09:00:00Z' },
    ]

    let callCount = 0
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot' })
      }
      if (table === 'conversations') {
        callCount++
        if (callCount === 1) {
          // Count query
          return createMockQuery(conversations)
        }
        // Paginated query
        return createMockQuery(conversations)
      }
      if (table === 'messages') {
        return createMockQuery([
          { content: 'Hello there', created_at: '2026-06-19T10:01:00Z' },
          { content: 'Hi! How can I help?', created_at: '2026-06-19T10:01:05Z' },
        ])
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(createReq('http://localhost/api/agents/a1/conversations?page=1&limit=20'), { params: Promise.resolve({ id: 'a1' }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.conversations).toBeDefined()
    expect(Array.isArray(body.conversations)).toBe(true)
  })
})

// -- Messages endpoint tests --

describe('GET /api/agents/[id]/conversations/[conversationId]/messages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  async function loadRoute() {
    return await import('@/app/api/agents/[id]/conversations/[conversationId]/messages/route')
  }

  function createReq(url: string) {
    return new Request(url) as unknown as import('next/server').NextRequest
  }

  it('returns 401 when user is not authenticated', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/c1/messages'),
      { params: Promise.resolve({ id: 'a1', conversationId: 'c1' }) }
    )
    expect(res.status).toBe(401)
  })

  it('returns 404 when conversation not found or not owned', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1' })
      }
      if (table === 'conversations') {
        return createMockQuery(null, { message: 'Not found' })
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/bad-id/messages'),
      { params: Promise.resolve({ id: 'a1', conversationId: 'bad-id' }) }
    )
    expect(res.status).toBe(404)
  })

  it('returns messages for a valid conversation', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })

    const messages = [
      { id: 'm1', conversation_id: 'c1', role: 'user', content: 'Hello', created_at: '2026-06-19T10:00:00Z' },
      { id: 'm2', conversation_id: 'c1', role: 'assistant', content: 'Hi there!', created_at: '2026-06-19T10:00:01Z' },
    ]

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1' })
      }
      if (table === 'conversations') {
        return createMockQuery({ id: 'c1', agent_id: 'a1', session_id: 's1' })
      }
      if (table === 'messages') {
        return createMockQuery(messages)
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/c1/messages'),
      { params: Promise.resolve({ id: 'a1', conversationId: 'c1' }) }
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.messages).toHaveLength(2)
    expect(body.messages[0].role).toBe('user')
    expect(body.messages[1].role).toBe('assistant')
  })
})

// -- Stats endpoint tests --

describe('GET /api/agents/[id]/conversations/stats', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  async function loadRoute() {
    return await import('@/app/api/agents/[id]/conversations/stats/route')
  }

  function createReq(url: string) {
    return new Request(url) as unknown as import('next/server').NextRequest
  }

  it('returns 401 when user is not authenticated', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/stats'),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(401)
  })

  it('returns stats with zero values when no conversations exist', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1' })
      }
      if (table === 'conversations') {
        return createMockQuery([])
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/stats'),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.weeklyConversations).toBe(0)
    expect(body.avgMessagesPerConversation).toBe(0)
    expect(body.topKeywords).toEqual([])
  })

  it('returns aggregated stats for this week', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })

    const now = new Date()
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    const conversations = [
      { id: 'c1', agent_id: 'a1', session_id: 's1', created_at: new Date(now.getTime() - 86400000).toISOString() },
      { id: 'c2', agent_id: 'a1', session_id: 's2', created_at: new Date(now.getTime() - 172800000).toISOString() },
    ]

    const messages = [
      { conversation_id: 'c1', role: 'user', content: '你好，请问怎么退款？', created_at: new Date(now.getTime() - 86400000).toISOString() },
      { conversation_id: 'c1', role: 'assistant', content: '您可以在订单页面申请退款', created_at: new Date(now.getTime() - 86400000).toISOString() },
      { conversation_id: 'c2', role: 'user', content: '退款需要多久？', created_at: new Date(now.getTime() - 172800000).toISOString() },
      { conversation_id: 'c2', role: 'assistant', content: '退款一般3-5个工作日', created_at: new Date(now.getTime() - 172800000).toISOString() },
    ]

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1' })
      }
      if (table === 'conversations') {
        return createMockQuery(conversations)
      }
      if (table === 'messages') {
        return createMockQuery(messages)
      }
      return createMockQuery(null)
    })

    const { GET } = await loadRoute()
    const res = await GET(
      createReq('http://localhost/api/agents/a1/conversations/stats'),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.weeklyConversations).toBe(2)
    expect(body.avgMessagesPerConversation).toBe(2)
    expect(Array.isArray(body.topKeywords)).toBe(true)
  })
})
