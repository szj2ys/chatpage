import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'

interface Params {
  params: Promise<{ id: string }>
}

function extractKeywords(contents: string[], topN = 3): string[] {
  const freq = new Map<string, number>()
  for (const content of contents) {
    const tokens = content
      .split(/[，。？！、；：""''（）《》【】\s\?\!\.\,\;\:\(\)\[\]\"\'\-]+/)
      .filter(t => t.length >= 2)
    for (const token of tokens) {
      freq.set(token, (freq.get(token) || 0) + 1)
    }
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([word]) => word)
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (agentError || !agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    // Fetch all conversations for this agent
    const { data: allConversations } = await supabase
      .from('conversations')
      .select('id, created_at')
      .eq('agent_id', id)

    // Filter to this week (in app code to avoid .gte() dependency)
    const now = new Date()
    const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const weekConversations = (allConversations || []).filter(
      c => new Date(c.created_at) >= weekStart
    )

    if (weekConversations.length === 0) {
      return NextResponse.json({
        weeklyConversations: 0,
        avgMessagesPerConversation: 0,
        topKeywords: [],
      })
    }

    const weekConvIds = new Set(weekConversations.map(c => c.id))

    // Fetch all messages and filter to this week's conversations
    const { data: allMessages } = await supabase
      .from('messages')
      .select('conversation_id, role, content')

    const weekMessages = (allMessages || []).filter(
      m => weekConvIds.has(m.conversation_id)
    )

    const userMessages = weekMessages.filter(m => m.role === 'user')
    const topKeywords = extractKeywords(userMessages.map(m => m.content))

    return NextResponse.json({
      weeklyConversations: weekConversations.length,
      avgMessagesPerConversation: weekConversations.length > 0
        ? Math.round((weekMessages.length / weekConversations.length) * 10) / 10
        : 0,
      topKeywords,
    })
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal Server Error' },
      { status: 500 }
    )
  }
}
