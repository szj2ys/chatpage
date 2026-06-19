import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { canCreateAgent } from '@/lib/billing'
import { track } from '@/lib/analytics'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { name, color = '#18181B', llm_provider = 'openai', url } = await req.json()

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 })
    }

    // 1. Check current agent count for limits
    const { data: agents, error: countError } = await supabase
      .from('agents')
      .select('id')
      .eq('user_id', user.id)

    if (countError) {
      return NextResponse.json({ error: 'Database error counting agents' }, { status: 500 })
    }

    // 2. Fetch user plan
    const { data: profile } = await supabase
      .from('users')
      .select('plan')
      .eq('id', user.id)
      .single()

    const plan = profile?.plan || 'free'

    if (!canCreateAgent(plan, agents.length)) {
      return NextResponse.json({ error: 'Agent limit reached for your plan' }, { status: 429 })
    }

    // 3. Create agent
    const { data: newAgent, error: insertError } = await supabase
      .from('agents')
      .insert({
        user_id: user.id,
        name: name.trim(),
        color,
        llm_provider,
      })
      .select()
      .single()

    if (insertError || !newAgent) {
      return NextResponse.json({ error: insertError?.message || 'Failed to create agent' }, { status: 500 })
    }

    // 4. Create initial source if URL is provided (Fixes Bug 1)
    let sourceCount = 0
    if (url && typeof url === 'string' && url.trim()) {
      const trimmedUrl = url.trim()
      const { data: newSource, error: sourceError } = await supabase
        .from('sources')
        .insert({
          agent_id: newAgent.id,
          user_id: user.id,
          type: 'url',
          url: trimmedUrl,
          status: 'pending',
        })
        .select()
        .single()

      if (!sourceError && newSource) {
        sourceCount = 1
        // Kick off background processing asynchronously
        const { processSource } = await import('@/lib/rag/process')
        processSource(newSource.id).catch((err) => {
          console.error(`Background processing failed for initial source ${newSource.id}:`, err)
        })
      }
    }

    track('agent_created', { hasUrl: !!url, sourceCount })

    const origin = req.nextUrl.origin
    const colorHex = color.replace('#', '')
    const embedCode = `<script src="${origin}/widget.js" data-agent-id="${newAgent.id}" data-color="#${colorHex}" data-base-url="${origin}"></script>`
    const chatLink = `${origin}/chat/${newAgent.id}`

    return NextResponse.json({
      ...newAgent,
      embedCode,
      chatLink,
    })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}

export async function GET() {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: agents, error } = await supabase
      .from('agents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ agents })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}
