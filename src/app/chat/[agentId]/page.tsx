import { createServerClient } from '@/lib/supabase/server'
import { ChatWindow } from '@/components/chat-window'

interface ChatPageProps {
  params: Promise<{ agentId: string }>
}

export default async function ChatPage({ params }: ChatPageProps) {
  const { agentId } = await params
  const supabase = await createServerClient()
  const { data: agent } = await supabase
    .from('agents')
    .select('name, color')
    .eq('id', agentId)
    .single()

  const agentName = agent?.name || 'AI 客服'
  const agentColor = agent?.color || '#18181B'

  return (
    <ChatWindow
      agentId={agentId}
      agentName={agentName}
      agentColor={agentColor}
    />
  )
}
