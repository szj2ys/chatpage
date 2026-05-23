import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('RAG Module', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  describe('extractTextFromHtml', () => {
    it('strips script and style tags', async () => {
      const { extractTextFromHtml } = await import('@/lib/rag')
      const html = '<html><head><style>body{color:red}</style></head><body><script>alert(1)</script><p>Hello World</p></body></html>'
      const text = extractTextFromHtml(html)
      expect(text).toBe('Hello World')
      expect(text).not.toContain('alert')
      expect(text).not.toContain('color:red')
    })

    it('returns empty string for empty body', async () => {
      const { extractTextFromHtml } = await import('@/lib/rag')
      const text = extractTextFromHtml('<html><body></body></html>')
      expect(text).toBe('')
    })
  })

  describe('chunkText', () => {
    it('splits text into chunks of specified size', async () => {
      const { chunkText } = await import('@/lib/rag')
      const text = 'a '.repeat(200) // 400 chars
      const chunks = chunkText(text, 100, 20)
      expect(chunks.length).toBeGreaterThan(1)
      // Each chunk should be <= max size + overlap
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(120) // 100 + 20 overlap
      }
    })

    it('returns single chunk for short text', async () => {
      const { chunkText } = await import('@/lib/rag')
      const chunks = chunkText('short text', 500, 50)
      expect(chunks).toEqual(['short text'])
    })
  })
})
