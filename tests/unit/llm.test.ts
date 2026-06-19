import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('LLM Module', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('OPENAI_API_KEY', 'sk-test-key')
  })

  describe('validateApiKey', () => {
    it('returns true for a valid OpenAI key', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [] }),
      })
      const { validateApiKey } = await import('@/lib/llm')
      const result = await validateApiKey('openai', 'sk-valid-key')
      expect(result).toBe(true)
    })

    it('returns false for an invalid key', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      })
      const { validateApiKey } = await import('@/lib/llm')
      const result = await validateApiKey('openai', 'sk-invalid-key')
      expect(result).toBe(false)
    })

    it('throws for unsupported provider', async () => {
      const { validateApiKey } = await import('@/lib/llm')
      await expect(validateApiKey('unknown', 'key')).rejects.toThrow('Unsupported provider')
    })
  })

  describe('streamChat', () => {
    it('yields chunks from OpenAI streaming response', async () => {
      const encoder = new TextEncoder()
      const chunks = [
        'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"世界"}}]}\n\n',
        'data: [DONE]\n\n',
      ]
      let index = 0
      const mockReader = {
        read: vi.fn().mockImplementation(() => {
          if (index < chunks.length) {
            return Promise.resolve({ value: encoder.encode(chunks[index++]), done: false })
          }
          return Promise.resolve({ done: true })
        }),
      }

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        body: { getReader: () => mockReader },
      })

      const { streamChat } = await import('@/lib/llm')
      const results: string[] = []
      for await (const chunk of streamChat('openai', 'sk-key', 'gpt-4o-mini', [{ role: 'user', content: 'test' }])) {
        results.push(chunk)
      }
      expect(results).toEqual(['你好', '世界'])
    })
  })

  describe('createEmbedding', () => {
    it('sends correct body and returns embedding vector', async () => {
      const mockEmbedding = Array(1536).fill(0.1)
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [{ embedding: mockEmbedding }]
        })
      })

      const { createEmbedding } = await import('@/lib/llm')
      const vector = await createEmbedding('text chunk content', 'sk-test-key')

      expect(global.fetch).toHaveBeenCalledWith('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer sk-test-key'
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: 'text chunk content'
        })
      })
      expect(vector).toEqual(mockEmbedding)
    })

    it('throws error when API fails', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request'
      })

      const { createEmbedding } = await import('@/lib/llm')
      await expect(createEmbedding('test', 'sk-key')).rejects.toThrow('Embedding API error: 400 Bad Request')
    })
  })
})
