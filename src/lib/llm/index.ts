export type LLMProvider = 'openai' | 'anthropic' | 'deepseek'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const PROVIDER_ENDPOINTS: Record<LLMProvider, string> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  anthropic: 'https://api.anthropic.com/v1/messages',
  deepseek: 'https://api.deepseek.com/v1/chat/completions',
}

export async function validateApiKey(provider: string, apiKey: string): Promise<boolean> {
  if (!['openai', 'anthropic', 'deepseek'].includes(provider)) {
    throw new Error(`Unsupported provider: ${provider}`)
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    return res.ok
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/models', {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
    })
    return res.ok
  }

  // DeepSeek
  const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: 'hi' }],
      max_tokens: 1,
    }),
  })
  return res.ok
}

export async function* streamChat(
  provider: LLMProvider,
  apiKey: string,
  model: string,
  messages: ChatMessage[]
): AsyncGenerator<string> {
  const endpoint = PROVIDER_ENDPOINTS[provider]
  const isAnthropic = provider === 'anthropic'

  const body = isAnthropic
    ? {
        model,
        messages: messages.filter((m) => m.role !== 'system'),
        system: messages.find((m) => m.role === 'system')?.content || '',
        max_tokens: 1024,
        stream: true,
      }
    : {
        model,
        messages,
        stream: true,
      }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (isAnthropic) {
    headers['x-api-key'] = apiKey
    headers['anthropic-version'] = '2023-06-01'
  } else {
    headers['Authorization'] = `Bearer ${apiKey}`
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    throw new Error(`LLM API error: ${res.status}`)
  }

  if (!res.body) {
    throw new Error('No response body')
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed === 'data: [DONE]') continue
      if (!trimmed.startsWith('data: ')) continue

      try {
        const json = JSON.parse(trimmed.slice(6))
        let delta: string | undefined
        if (isAnthropic) {
          // Anthropic sends text in multiple event types:
          // - content_block_delta: { delta: { type: "text_delta", text: "..." } }
          // - message_delta: { delta: { text: "..." } }
          delta = json?.delta?.text || json?.delta?.content?.[0]?.text
        } else {
          delta = json?.choices?.[0]?.delta?.content
        }
        if (delta) yield delta
      } catch {
        // skip malformed JSON
      }
    }
  }
}

export async function createEmbedding(text: string, apiKey: string): Promise<number[]> {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'text-embedding-3-small',
      input: text,
    }),
  })

  if (!res.ok) {
    throw new Error(`Embedding API error: ${res.status} ${res.statusText || ''}`.trim())
  }

  const json = await res.json()
  const embedding = json?.data?.[0]?.embedding
  if (!embedding) {
    throw new Error('Malformed embedding response')
  }

  return embedding
}
