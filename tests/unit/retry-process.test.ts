import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))
vi.mock('@/lib/llm', () => ({
  createEmbedding: vi.fn(),
}))
vi.mock('@/lib/rag', () => ({
  fetchUrlContent: vi.fn(),
  extractTextFromHtml: vi.fn(),
  chunkText: vi.fn(),
  parsePdf: vi.fn(),
}))
vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
}))

import { processSource } from '@/lib/rag/process'
import { createServerClient } from '@/lib/supabase/server'
import { fetchUrlContent, chunkText } from '@/lib/rag'
import { createEmbedding } from '@/lib/llm'
import { track } from '@/lib/analytics'

function makeMockSupabase() {
  const updateEq = vi.fn().mockResolvedValue({ error: null })
  const update = vi.fn().mockReturnValue({ eq: updateEq })
  const selectSingle = vi.fn().mockResolvedValue({ data: null, error: new Error('not found') })
  const selectEq = vi.fn().mockReturnValue({ single: selectSingle })
  const select = vi.fn().mockReturnValue({ eq: selectEq })
  const insert = vi.fn().mockResolvedValue({ error: null })

  return {
    from: vi.fn().mockReturnValue({ update, select, insert }),
    storage: { from: vi.fn().mockReturnValue({ download: vi.fn() }) },
    _updateEq: updateEq,
    _update: update,
    _selectSingle: selectSingle,
    _selectEq: selectEq,
    _select: select,
    _insert: insert,
  }
}

describe('processSource retry logic', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('retries once on failure and marks as failed if both attempts fail', async () => {
    const supabase = makeMockSupabase()
    ;(createServerClient as ReturnType<typeof vi.fn>).mockResolvedValue(supabase)

    // Every selectSingle call fails (both attempts)
    supabase._selectSingle.mockResolvedValue({
      data: null,
      error: new Error('DB connection lost'),
    })

    const promise = processSource('source-1')
    await vi.advanceTimersByTimeAsync(2000)
    await promise

    // Should have updated to processing, then to failed
    expect(supabase._update).toHaveBeenCalledWith({ status: 'processing' })
    const failedUpdateCall = supabase._update.mock.calls.find(
      (call: Record<string, unknown>[]) => call[0]?.status === 'failed'
    )
    expect(failedUpdateCall).toBeTruthy()
    expect(failedUpdateCall![0].error_message).toBe('Source not found')

    expect(track).toHaveBeenCalledWith('source_processed', expect.objectContaining({ status: 'failed', type: 'url' }))
  })

  it('succeeds on first attempt without retry', async () => {
    const supabase = makeMockSupabase()
    ;(createServerClient as ReturnType<typeof vi.fn>).mockResolvedValue(supabase)

    supabase._selectSingle
      .mockResolvedValueOnce({
        data: { id: 'source-1', type: 'url', url: 'https://test.com', agent_id: 'agent-1' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { id: 'agent-1', user_id: 'user-1', custom_api_key: 'test-key' },
        error: null,
      })

    const { fetchUrlContent: mockFetch, chunkText: mockChunk } = await import('@/lib/rag')
    const { createEmbedding: mockEmbed } = await import('@/lib/llm')
    ;(mockFetch as ReturnType<typeof vi.fn>).mockResolvedValue('some content about testing')
    ;(mockChunk as ReturnType<typeof vi.fn>).mockReturnValue(['chunk1'])
    ;(mockEmbed as ReturnType<typeof vi.fn>).mockResolvedValue([0.1, 0.2])

    await processSource('source-1')

    expect(track).toHaveBeenCalledWith('source_processed', expect.objectContaining({ status: 'success' }))
  })

  it('records final error message after both attempts fail', async () => {
    const supabase = makeMockSupabase()
    ;(createServerClient as ReturnType<typeof vi.fn>).mockResolvedValue(supabase)

    // Both attempts: source found, agent not found.
    // Need to set up 4 responses (2 per attempt: source lookup, agent lookup).
    supabase._selectSingle
      // Attempt 1
      .mockResolvedValueOnce({
        data: { id: 'source-1', type: 'url', url: 'https://test.com', agent_id: 'agent-1' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: new Error('Agent not found'),
      })
      // Attempt 2 (retry)
      .mockResolvedValueOnce({
        data: { id: 'source-1', type: 'url', url: 'https://test.com', agent_id: 'agent-1' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: new Error('Agent not found'),
      })

    const promise = processSource('source-2')
    await vi.advanceTimersByTimeAsync(2000)
    await promise

    const failedUpdate = supabase._update.mock.calls.find(
      (call: Record<string, unknown>[]) => call[0]?.status === 'failed'
    )
    expect(failedUpdate).toBeTruthy()
    expect(failedUpdate![0].error_message).toBe('Agent not found')
  })
})
