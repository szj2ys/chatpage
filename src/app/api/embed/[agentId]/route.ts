import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await params
  const supabase = await createServerClient()
  const { data: agent } = await supabase
    .from('agents')
    .select('name, color')
    .eq('id', agentId)
    .single()

  if (!agent) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  const origin = req.nextUrl.origin
  const color = (agent.color || '#18181B').replace('#', '')
  const embedCode = `<script src="${origin}/widget.js" data-agent-id="${agentId}" data-color="#${color}" data-base-url="${origin}"></script>`
  const chatLink = `${origin}/chat/${agentId}`

  return NextResponse.json({ embedCode, chatLink })
}
