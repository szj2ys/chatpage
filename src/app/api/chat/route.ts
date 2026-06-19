import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { streamChat, createEmbedding, type LLMProvider } from '@/lib/llm'
import { buildPrompt } from '@/lib/rag'
import { getCurrentMonth, canSendMessage } from '@/lib/billing'
import { track } from '@/lib/analytics'

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const { agentId, message, sessionId, history } = await req.json()

    if (!agentId || !message) {
      return new Response(JSON.stringify({ error: 'agentId and message are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const supabase = await createServerClient()

    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agentId)
      .single()

    if (agentError || !agent) {
      return new Response(JSON.stringify({ error: 'Agent not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const month = getCurrentMonth()
    const { data: msgCount } = await supabase
      .from('message_counts')
      .select('count')
      .eq('user_id', agent.user_id)
      .eq('year_month', month)
      .single()

    const currentCount = msgCount?.count || 0

    const { data: user } = await supabase
      .from('users')
      .select('plan')
      .eq('id', agent.user_id)
      .single()

    if (!canSendMessage(user?.plan || 'free', currentCount)) {
      return new Response(JSON.stringify({ error: '本月额度已用完' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const apiKey = agent.custom_api_key || process.env.OPENAI_API_KEY
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'No API key configured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // RAG retrieval: embed user message and search for relevant chunks
    let chunks: string[] = []
    try {
      const embedding = await createEmbedding(message, apiKey)
      const { data: matchedChunks } = await supabase
        .rpc('match_chunks', {
          query_embedding: JSON.stringify(embedding),
          match_agent_id: agentId,
          match_count: 5,
        })

      if (matchedChunks && matchedChunks.length > 0) {
        chunks = matchedChunks.map((c: { content: string }) => c.content)
      }
    } catch (ragError) {
      // RAG retrieval is best-effort; log but don't block chat
      console.error('RAG retrieval failed:', ragError)
    }

    const systemPrompt = buildPrompt(agent.name, chunks)
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...(history || []).slice(-10).map((m: { role: string; content: string }) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user' as const, content: message },
    ]

    // Reuse existing conversation for the same session, or create new one
    const effectiveSessionId = sessionId || crypto.randomUUID()
    let convId: string | null = null

    if (sessionId) {
      const { data: existingConv } = await supabase
        .from('conversations')
        .select('id')
        .eq('agent_id', agentId)
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (existingConv) {
        convId = existingConv.id
      }
    }

    if (!convId) {
      const { data: newConv } = await supabase
        .from('conversations')
        .insert({ agent_id: agentId, session_id: effectiveSessionId })
        .select('id')
        .single()
      convId = newConv?.id || null
    }

    if (convId) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        role: 'user',
        content: message,
      })
    }

    track('chat_message_sent')

    const encoder = new TextEncoder()
    let fullResponse = ''

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const provider = (agent.llm_provider || 'openai') as LLMProvider
          const model = provider === 'anthropic' ? 'claude-sonnet-4-20250514'
            : provider === 'deepseek' ? 'deepseek-chat'
            : 'gpt-4o-mini'

          for await (const chunk of streamChat(provider, apiKey, model, messages)) {
            fullResponse += chunk
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`))
          }

          if (convId && fullResponse) {
            await supabase.from('messages').insert({
              conversation_id: convId,
              role: 'assistant',
              content: fullResponse,
            })
          }

          // Atomic message count increment via RPC to prevent race conditions
          await supabase.rpc('increment_message_count', {
            p_user_id: agent.user_id,
            p_year_month: month,
          })

          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
          controller.close()
        } catch {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: 'Stream failed' })}\n\n`)
          )
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch {
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
