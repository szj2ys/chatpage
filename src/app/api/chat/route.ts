import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { streamChat, type LLMProvider } from '@/lib/llm'
import { buildPrompt } from '@/lib/rag'
import { getCurrentMonth, canSendMessage } from '@/lib/billing'

export async function POST(req: NextRequest) {
  try {
    const { agentId, message, sessionId, history } = await req.json()

    if (!agentId || !message) {
      return new Response(JSON.stringify({ error: 'agentId and message are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const supabase = createServerClient()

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

    const { data: sources } = await supabase
      .from('sources')
      .select('id')
      .eq('agent_id', agentId)
      .eq('status', 'success')

    const context = sources?.length
      ? `已索引 ${sources.length} 个数据源。知识库已就绪。`
      : '暂无知识库数据。'

    const systemPrompt = buildPrompt(agent.name, context, message)
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...(history || []).slice(-10).map((m: { role: string; content: string }) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user' as const, content: message },
    ]

    const { data: conv } = await supabase
      .from('conversations')
      .insert({ agent_id: agentId, session_id: sessionId || crypto.randomUUID() })
      .select('id')
      .single()

    if (conv) {
      await supabase.from('messages').insert({
        conversation_id: conv.id,
        role: 'user',
        content: message,
      })
    }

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

          if (conv && fullResponse) {
            await supabase.from('messages').insert({
              conversation_id: conv.id,
              role: 'assistant',
              content: fullResponse,
            })
          }

          // Upsert message count
          await supabase
            .from('message_counts')
            .upsert(
              { user_id: agent.user_id, year_month: month, count: currentCount + 1 },
              { onConflict: 'user_id,year_month' }
            )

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
