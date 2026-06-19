import { describe, it, expect, vi, beforeEach } from 'vitest'

// Helper to create a chainable, Thenable mock for Supabase queries
function createMockQuery(resolvedData: any, error: any = null) {
  const query: any = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn(),
  }

  const result = { data: resolvedData, error }
  const thenFn = (onfulfilled?: any) => Promise.resolve(result).then(onfulfilled)
  query.then = thenFn

  query.select.mockReturnValue(query)
  query.insert.mockReturnValue(query)
  query.update.mockReturnValue(query)
  query.delete.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.single.mockImplementation(() => {
    return { then: thenFn }
  })

  return query
}

// Mock Supabase server client
const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(() => Promise.resolve(mockSupabase)),
}))

vi.mock('@/lib/billing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/billing')>()
  return { ...actual, canCreateAgent: vi.fn(actual.canCreateAgent) }
})

vi.mock('@/lib/rag/process', () => ({
  processSource: vi.fn().mockResolvedValue(undefined),
}))

// Helper to create mock NextRequest
function createRequest(body?: unknown, url = 'http://localhost/api/agents') {
  return {
    json: () => Promise.resolve(body),
    nextUrl: new URL(url),
    url,
  } as unknown as import('next/server').NextRequest
}

// Dynamic import to get fresh modules after mocks
async function loadRoutes() {
  const list = await import('@/app/api/agents/route')
  const single = await import('@/app/api/agents/[id]/route')
  return { POST: list.POST, GET_LIST: list.GET, GET: single.GET, PATCH: single.PATCH, DELETE: single.DELETE }
}

describe('Agent CRUD API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'test@example.com' } },
    })
  })

  describe('POST /api/agents', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ name: 'Test Agent' }))
      expect(res.status).toBe(401)
    })

    it('returns 400 when name is missing', async () => {
      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ color: '#FF0000' }))
      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.error).toContain('name')
    })

    it('returns 429 when free tier agent limit is reached', async () => {
      // Mock has 1 existing agent, limit is 1, so creation should fail
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery([{ id: 'existing-agent-1' }])
        }
        if (table === 'users') {
          return createMockQuery({ plan: 'free' })
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ name: 'Too Many' }))
      expect(res.status).toBe(429)
      const body = await res.json()
      expect(body.error).toContain('limit reached')
    })

    it('creates agent and returns embed code on success', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          const query = createMockQuery([])
          query.insert.mockImplementation(() => {
            return createMockQuery({
              id: 'new-agent-id',
              name: 'My Agent',
              color: '#FF0000',
              user_id: 'user-1',
              created_at: '2025-01-01T00:00:00Z',
            })
          })
          return query
        }
        if (table === 'users') {
          return createMockQuery({ plan: 'free' })
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const req = createRequest({ name: 'My Agent', color: '#FF0000' }, 'http://localhost:3000/api/agents')
      const res = await POST(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.id).toBe('new-agent-id')
      expect(body.name).toBe('My Agent')
      expect(body.embedCode).toContain('new-agent-id')
      expect(body.chatLink).toContain('new-agent-id')
    })

    it('creates initial source automatically when url parameter is supplied', async () => {
      let sourceInserted = false
      let sourcePayload: any = null

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          const query = createMockQuery([])
          query.insert.mockImplementation(() => {
            return createMockQuery({
              id: 'new-agent-id',
              name: 'My Agent',
              color: '#FF0000',
              user_id: 'user-1',
              created_at: '2025-01-01T00:00:00Z',
            })
          })
          return query
        }
        if (table === 'users') {
          return createMockQuery({ plan: 'free' })
        }
        if (table === 'sources') {
          sourceInserted = true
          const query = createMockQuery([])
          query.insert.mockImplementation((payload) => {
            sourcePayload = payload
            return createMockQuery({
              id: 'new-source-id',
              agent_id: 'new-agent-id',
              user_id: 'user-1',
              type: 'url',
              url: payload.url,
              status: 'pending',
            })
          })
          return query
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const req = createRequest({ name: 'My Agent', color: '#FF0000', url: 'https://google.com' }, 'http://localhost:3000/api/agents')
      const res = await POST(req)
      expect(res.status).toBe(200)

      expect(sourceInserted).toBe(true)
      expect(sourcePayload).toMatchObject({
        agent_id: 'new-agent-id',
        user_id: 'user-1',
        type: 'url',
        url: 'https://google.com',
        status: 'pending',
      })
    })
  })

  describe('GET /api/agents', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { GET_LIST } = await loadRoutes()
      const res = await GET_LIST()
      expect(res.status).toBe(401)
    })

    it('returns list of agents for authenticated user', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery([
            { id: 'a1', name: 'Agent 1', color: '#000', created_at: '2025-01-01' },
            { id: 'a2', name: 'Agent 2', color: '#FFF', created_at: '2025-01-02' },
          ])
        }
        return createMockQuery(null)
      })

      const { GET_LIST } = await loadRoutes()
      const res = await GET_LIST()
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.agents).toHaveLength(2)
    })
  })

  describe('GET /api/agents/[id]', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { GET } = await loadRoutes()
      const res = await GET(createRequest(), { params: Promise.resolve({ id: 'agent-1' }) } as never)
      expect(res.status).toBe(401)
    })

    it('returns agent with embed code', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery({ id: 'agent-1', name: 'Bot', color: '#FF0000', user_id: 'user-1' })
        }
        return createMockQuery(null)
      })

      const { GET } = await loadRoutes()
      const req = createRequest(undefined, 'http://localhost:3000/api/agents/agent-1')
      const res = await GET(req, { params: Promise.resolve({ id: 'agent-1' }) } as never)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.agent.name).toBe('Bot')
      expect(body.embedCode).toContain('agent-1')
    })
  })

  describe('PATCH /api/agents/[id]', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { PATCH } = await loadRoutes()
      const res = await PATCH(createRequest({ name: 'New Name' }), { params: Promise.resolve({ id: 'a1' }) } as never)
      expect(res.status).toBe(401)
    })

    it('updates agent and returns updated data', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery({ id: 'a1', name: 'Updated', color: '#00FF00', user_id: 'user-1' })
        }
        return createMockQuery(null)
      })

      const { PATCH } = await loadRoutes()
      const res = await PATCH(
        createRequest({ name: 'Updated', color: '#00FF00' }),
        { params: Promise.resolve({ id: 'a1' }) } as never
      )
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.agent.name).toBe('Updated')
    })
  })

  describe('DELETE /api/agents/[id]', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { DELETE } = await loadRoutes()
      const res = await DELETE(createRequest(), { params: Promise.resolve({ id: 'a1' }) } as never)
      expect(res.status).toBe(401)
    })

    it('deletes agent and returns success', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery(null)
        }
        return createMockQuery(null)
      })

      const { DELETE } = await loadRoutes()
      const res = await DELETE(createRequest(), { params: Promise.resolve({ id: 'a1' }) } as never)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
    })
  })
})
