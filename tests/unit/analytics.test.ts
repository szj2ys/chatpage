import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { track } from '@/lib/analytics'

describe('Analytics', () => {
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    logSpy.mockRestore()
    delete process.env.NODE_ENV
  })

  it('logs to console in development with readable format', () => {
    process.env.NODE_ENV = 'development'
    track('user_registered')
    expect(logSpy).toHaveBeenCalledWith('[Analytics] user_registered', '')
  })

  it('includes properties in dev log', () => {
    process.env.NODE_ENV = 'development'
    track('agent_created', { hasUrl: true, sourceCount: 1 })
    expect(logSpy).toHaveBeenCalledWith('[Analytics] agent_created', { hasUrl: true, sourceCount: 1 })
  })

  it('outputs structured JSON in production', () => {
    process.env.NODE_ENV = 'production'
    track('source_processed', { status: 'success', type: 'url', durationMs: 3200 })
    const call = logSpy.mock.calls[0][0] as string
    const parsed = JSON.parse(call)
    expect(parsed.event).toBe('source_processed')
    expect(parsed.properties.status).toBe('success')
    expect(parsed.properties.durationMs).toBe(3200)
    expect(parsed.timestamp).toBeDefined()
  })

  it('works without properties', () => {
    process.env.NODE_ENV = 'production'
    track('chat_message_sent')
    const parsed = JSON.parse(logSpy.mock.calls[0][0] as string)
    expect(parsed.event).toBe('chat_message_sent')
    expect(parsed.properties).toBeUndefined()
  })

  it('works with embed_code_copied event', () => {
    process.env.NODE_ENV = 'development'
    track('embed_code_copied')
    expect(logSpy).toHaveBeenCalledWith('[Analytics] embed_code_copied', '')
  })
})
