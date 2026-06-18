import { describe, it, expect } from 'vitest'

// Test the widget configuration parsing logic including new greeting and lang parameters
function parseWidgetConfig(scriptEl: { dataset: Record<string, string> }) {
  const agentId = scriptEl.dataset.agentId
  const color = scriptEl.dataset.color || '#18181B'
  const baseUrl = scriptEl.dataset.baseUrl || ''
  const greeting = scriptEl.dataset.greeting || ''
  const lang = scriptEl.dataset.lang || 'zh'

  if (!agentId) {
    throw new Error('Missing data-agent-id attribute')
  }

  // Validate hex color
  if (!/^#[0-9a-fA-F]{3,8}$/.test(color)) {
    throw new Error('Invalid color hex value')
  }

  return { agentId, color, baseUrl, greeting, lang }
}

// Test SSE stream parsing
function parseSSEChunk(chunk: string): { chunk?: string; error?: string; done?: boolean }[] {
  const events: { chunk?: string; error?: string; done?: boolean }[] = []
  const lines = chunk.split('\n')

  for (const line of lines) {
    if (!line.startsWith('data: ')) continue
    const data = line.slice(6)
    if (data === '[DONE]') {
      events.push({ done: true })
      continue
    }
    try {
      const parsed = JSON.parse(data)
      events.push(parsed)
    } catch {
      // skip malformed lines
    }
  }

  return events
}

describe('Widget config parsing', () => {
  it('extracts agentId from data attribute', () => {
    const config = parseWidgetConfig({ dataset: { agentId: 'abc-123' } })
    expect(config.agentId).toBe('abc-123')
  })

  it('throws when agentId is missing', () => {
    expect(() => parseWidgetConfig({ dataset: {} as any })).toThrow('Missing data-agent-id')
  })

  it('defaults color to #18181B', () => {
    const config = parseWidgetConfig({ dataset: { agentId: 'x' } })
    expect(config.color).toBe('#18181B')
  })

  it('accepts custom hex color', () => {
    const config = parseWidgetConfig({ dataset: { agentId: 'x', color: '#FF5500' } })
    expect(config.color).toBe('#FF5500')
  })

  it('rejects invalid hex color', () => {
    expect(() =>
      parseWidgetConfig({ dataset: { agentId: 'x', color: 'red' } })
    ).toThrow('Invalid color')
  })

  it('correctly reads greeting and lang configurations', () => {
    const config = parseWidgetConfig({
      dataset: {
        agentId: 'agent-1',
        greeting: 'Hello, welcome to ChatPage!',
        lang: 'en'
      }
    })
    expect(config.greeting).toBe('Hello, welcome to ChatPage!')
    expect(config.lang).toBe('en')
  })

  it('defaults greeting to empty string and lang to zh', () => {
    const config = parseWidgetConfig({ dataset: { agentId: 'agent-1' } })
    expect(config.greeting).toBe('')
    expect(config.lang).toBe('zh')
  })
})

describe('SSE chunk parsing', () => {
  it('parses a text chunk', () => {
    const events = parseSSEChunk('data: {"chunk":"hello"}\n\n')
    expect(events).toEqual([{ chunk: 'hello' }])
  })

  it('parses DONE signal', () => {
    const events = parseSSEChunk('data: [DONE]\n\n')
    expect(events).toEqual([{ done: true }])
  })

  it('parses error event', () => {
    const events = parseSSEChunk('data: {"error":"Stream failed"}\n\n')
    expect(events).toEqual([{ error: 'Stream failed' }])
  })

  it('handles multiple chunks in one block', () => {
    const events = parseSSEChunk(
      'data: {"chunk":"he"}\n\ndata: {"chunk":"llo"}\n\ndata: [DONE]\n\n'
    )
    expect(events).toEqual([
      { chunk: 'he' },
      { chunk: 'llo' },
      { done: true },
    ])
  })

  it('skips malformed JSON lines', () => {
    const events = parseSSEChunk('data: {bad json}\n\ndata: {"chunk":"ok"}\n\n')
    expect(events).toEqual([{ chunk: 'ok' }])
  })
})
