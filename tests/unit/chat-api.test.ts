import { describe, it, expect, vi, beforeEach } from 'vitest'

function createMockQuery(resolvedData: any, error: any = null) {
  const query: any = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    single: vi.fn(),
    rpc: vi.fn(),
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
  query.limit.mockReturnValue(query)
  query.single.mockImplementation(() => ({ then: thenFn }))

  return query
}

const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
  rpc: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(() => Promise.resolve(mockSupabase)),
}))

vi.mock('@/lib/llm', () => ({
  streamChat: vi.fn(),
  createEmbedding: vi.fn(),
}))

vi.mock('@/lib/rag', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rag')>()
  return { ...actual, buildPrompt: vi.fn(actual.buildPrompt) }
})

function createRequest(body: unknown) {
  return {
    json: () => Promise.resolve(body),
  } as unknown as import('next/server').NextRequest
}

async function loadRoute() {
  return await import('@/app/api/chat/route')
}

describe('Chat API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null })
  })

  it('returns 400 when agentId is missing', async () => {
    const { POST } = await loadRoute()
    const res = await POST(createRequest({ message: 'hello' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('agentId')
  })

  it('returns 400 when message is missing', async () => {
    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('message')
  })

  it('returns 404 when agent is not found', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery(null, { message: 'Not found' })
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'bad-id', message: 'hello' }))
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toContain('Agent not found')
  })

  it('returns 429 when message quota is exceeded', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot', llm_provider: 'openai' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 500 })
      }
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      if (table === 'conversations') {
        return createMockQuery(null)
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1', message: 'hello' }))
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toContain('额度')
  })

  it('returns 500 when no API key is configured', async () => {
    const originalEnv = process.env.OPENAI_API_KEY
    delete process.env.OPENAI_API_KEY

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot', llm_provider: 'openai', custom_api_key: null })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 0 })
      }
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1', message: 'hello' }))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toContain('API key')

    process.env.OPENAI_API_KEY = originalEnv
  })

  it('returns SSE stream on successful chat', async () => {
    const { streamChat } = await import('@/lib/llm')
    vi.mocked(streamChat).mockImplementation(async function* () {
      yield 'Hello '
      yield 'world'
    })

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot', llm_provider: 'openai', custom_api_key: 'sk-test' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 0 })
      }
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      if (table === 'conversations') {
        const q = createMockQuery(null)
        q.single.mockImplementation(() => ({ then: (f: any) => Promise.resolve({ data: null, error: null }).then(f) }))
        q.limit.mockReturnValue(q)
        q.order.mockReturnValue(q)
        // select for existing conv returns null
        // insert for new conv returns id
        q.insert.mockImplementation(() => {
          const iq = createMockQuery({ id: 'conv-1' })
          iq.select.mockReturnValue(iq)
          iq.single.mockImplementation(() => ({ then: (f: any) => Promise.resolve({ data: { id: 'conv-1' }, error: null }).then(f) }))
          return iq
        })
        return q
      }
      if (table === 'messages') {
        return createMockQuery(null)
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1', message: 'hi' }))

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/event-stream')

    // Read the stream
    const reader = res.body!.getReader()
    const decoder = new TextDecoder()
    let output = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      output += decoder.decode(value, { stream: true })
    }

    expect(output).toContain('data: {"chunk":"Hello "}')
    expect(output).toContain('data: {"chunk":"world"}')
    expect(output).toContain('data: [DONE]')
  })

  it('sends error event when streaming fails', async () => {
    const { streamChat } = await import('@/lib/llm')
    vi.mocked(streamChat).mockImplementation(async function* () {
      throw new Error('LLM error')
    })

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot', llm_provider: 'openai', custom_api_key: 'sk-test' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 0 })
      }
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      if (table === 'conversations') {
        return createMockQuery(null)
      }
      if (table === 'messages') {
        return createMockQuery(null)
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1', message: 'hi' }))

    const reader = res.body!.getReader()
    const decoder = new TextDecoder()
    let output = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      output += decoder.decode(value, { stream: true })
    }

    expect(output).toContain('error')
  })

  it('uses custom_api_key from agent when available', async () => {
    const { streamChat } = await import('@/lib/llm')
    vi.mocked(streamChat).mockImplementation(async function* () {
      yield 'ok'
    })

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'agents') {
        return createMockQuery({ id: 'a1', user_id: 'u1', name: 'Bot', llm_provider: 'deepseek', custom_api_key: 'sk-custom' })
      }
      if (table === 'message_counts') {
        return createMockQuery({ count: 0 })
      }
      if (table === 'users') {
        return createMockQuery({ plan: 'free' })
      }
      if (table === 'conversations') {
        return createMockQuery(null)
      }
      if (table === 'messages') {
        return createMockQuery(null)
      }
      return createMockQuery(null)
    })

    const { POST } = await loadRoute()
    const res = await POST(createRequest({ agentId: 'a1', message: 'test' }))

    // Drain the stream
    const reader = res.body!.getReader()
    while (true) {
      const { done } = await reader.read()
      if (done) break
    }

    expect(streamChat).toHaveBeenCalledWith(
      'deepseek',
      'sk-custom',
      'deepseek-chat',
      expect.any(Array)
    )
  })
})
