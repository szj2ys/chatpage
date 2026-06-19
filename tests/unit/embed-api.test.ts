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
  query.single.mockImplementation(() => ({ then: thenFn }))

  return query
}

const mockSupabase = {
  from: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(() => Promise.resolve(mockSupabase)),
}))

async function loadRoute() {
  return await import('@/app/api/embed/[agentId]/route')
}

describe('Embed API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 404 when agent is not found', async () => {
    mockSupabase.from.mockImplementation(() => {
      return createMockQuery(null, { message: 'Not found' })
    })

    const { GET } = await loadRoute()
    const req = { nextUrl: new URL('http://localhost/api/embed/agent-1') } as any
    const res = await GET(req, { params: Promise.resolve({ agentId: 'bad-id' }) })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toContain('Agent not found')
  })

  it('returns embed code and chat link on success', async () => {
    mockSupabase.from.mockImplementation(() => {
      return createMockQuery({ id: 'agent-1', name: 'Bot', color: '#FF5500' })
    })

    const { GET } = await loadRoute()
    const req = { nextUrl: new URL('http://localhost:3000/api/embed/agent-1') } as any
    const res = await GET(req, { params: Promise.resolve({ agentId: 'agent-1' }) })
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(body.embedCode).toContain('widget.js')
    expect(body.embedCode).toContain('agent-1')
    expect(body.embedCode).toContain('FF5500')
    expect(body.embedCode).toContain('localhost:3000')
    expect(body.chatLink).toContain('/chat/agent-1')
    expect(body.chatLink).toContain('localhost:3000')
  })

  it('uses default color #18181B when agent has no color', async () => {
    mockSupabase.from.mockImplementation(() => {
      return createMockQuery({ id: 'agent-2', name: 'Bot', color: null })
    })

    const { GET } = await loadRoute()
    const req = { nextUrl: new URL('http://localhost/api/embed/agent-2') } as any
    const res = await GET(req, { params: Promise.resolve({ agentId: 'agent-2' }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.embedCode).toContain('18181B')
  })

  it('embed code is valid HTML script tag', async () => {
    mockSupabase.from.mockImplementation(() => {
      return createMockQuery({ id: 'a1', name: 'Bot', color: '#000' })
    })

    const { GET } = await loadRoute()
    const req = { nextUrl: new URL('http://localhost/api/embed/a1') } as any
    const res = await GET(req, { params: Promise.resolve({ agentId: 'a1' }) })
    const body = await res.json()

    expect(body.embedCode).toMatch(/^<script src=".*" data-agent-id=".*" data-color=".*" data-base-url=".*"><\/script>$/)
  })
})
