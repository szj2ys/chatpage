import { describe, it, expect, vi, beforeEach } from 'vitest'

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

const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
  storage: {
    from: vi.fn(),
  },
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(() => Promise.resolve(mockSupabase)),
}))

vi.mock('@/lib/billing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/billing')>()
  return { ...actual, canAddSource: vi.fn(actual.canAddSource) }
})

// Mock background source processing using a delegating closure to avoid hoisting/TDZ issues
const mockProcessSource = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/rag/process', () => ({
  processSource: (id: string) => mockProcessSource(id),
}))

function createRequest(body?: unknown, url = 'http://localhost/api/agents/agent-1/sources') {
  const headersMap = new Map<string, string>()
  headersMap.set('content-type', 'application/json')

  return {
    headers: {
      get: (name: string) => headersMap.get(name.toLowerCase()) || null,
    },
    json: () => Promise.resolve(body),
    formData: () => {
      const data = new FormData()
      if (body && typeof body === 'object') {
        Object.entries(body).forEach(([k, v]) => {
          if (v instanceof Blob) {
            data.append(k, v, 'test.pdf')
          } else {
            data.append(k, String(v))
          }
        })
      }
      return Promise.resolve(data)
    },
    nextUrl: new URL(url),
    url,
  } as unknown as import('next/server').NextRequest
}

async function loadRoutes() {
  const listSources = await import('@/app/api/agents/[id]/sources/route')
  const singleSource = await import('@/app/api/sources/[id]/route')
  return {
    POST: listSources.POST,
    GET: listSources.GET,
    DELETE: singleSource.DELETE,
  }
}

describe('Sources API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProcessSource.mockResolvedValue(undefined)
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'test@example.com' } },
    })
  })

  describe('POST /api/agents/[id]/sources', () => {
    it('returns 401 when unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ type: 'url', url: 'https://test.com' }), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(401)
    })

    it('returns 404 if agent is not found or not owned', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery(null, { message: 'Not found' })
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ type: 'url', url: 'https://test.com' }), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(404)
    })

    it('returns 429 when source page limit is reached', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery({ id: 'agent-1', user_id: 'user-1' })
        }
        if (table === 'users') {
          return createMockQuery({ plan: 'free' })
        }
        if (table === 'sources') {
          return createMockQuery(Array(20).fill({ id: 's' }))
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ type: 'url', url: 'https://test.com' }), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(429)
      const body = await res.json()
      expect(body.error).toContain('limit reached')
    })

    it('creates a URL source and starts background processing', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery({ id: 'agent-1', user_id: 'user-1' })
        }
        if (table === 'users') {
          return createMockQuery({ plan: 'free' })
        }
        if (table === 'sources') {
          const query = createMockQuery([])
          query.insert.mockImplementation(() => {
            return createMockQuery({
              id: 'new-source-id',
              agent_id: 'agent-1',
              user_id: 'user-1',
              type: 'url',
              url: 'https://test.com',
              status: 'pending',
            })
          })
          return query
        }
        return createMockQuery(null)
      })

      const { POST } = await loadRoutes()
      const res = await POST(createRequest({ type: 'url', url: 'https://test.com' }), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.id).toBe('new-source-id')
      expect(body.status).toBe('pending')
      expect(mockProcessSource).toHaveBeenCalledWith('new-source-id')
    })
  })

  describe('GET /api/agents/[id]/sources', () => {
    it('returns 401 when unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { GET } = await loadRoutes()
      const res = await GET(createRequest(), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(401)
    })

    it('returns sources list on success', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'agents') {
          return createMockQuery({ id: 'agent-1', user_id: 'user-1' })
        }
        if (table === 'sources') {
          return createMockQuery([
            { id: 's1', type: 'url', url: 'https://site1.com', status: 'success' },
            { id: 's2', type: 'pdf', file_name: 'doc.pdf', status: 'processing' },
          ])
        }
        return createMockQuery(null)
      })

      const { GET } = await loadRoutes()
      const res = await GET(createRequest(), { params: Promise.resolve({ id: 'agent-1' }) } as any)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.sources).toHaveLength(2)
      expect(body.sources[0].status).toBe('success')
    })
  })

  describe('DELETE /api/sources/[id]', () => {
    it('returns 401 when unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })
      const { DELETE } = await loadRoutes()
      const res = await DELETE(createRequest(), { params: Promise.resolve({ id: 's1' }) } as any)
      expect(res.status).toBe(401)
    })

    it('deletes source successfully', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'sources') {
          return createMockQuery(null)
        }
        return createMockQuery(null)
      })

      const { DELETE } = await loadRoutes()
      const res = await DELETE(createRequest(), { params: Promise.resolve({ id: 's1' }) } as any)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
    })
  })
})
