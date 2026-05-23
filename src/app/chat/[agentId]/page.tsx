import { createServerClient } from '@/lib/supabase/server'

interface ChatPageProps {
  params: Promise<{ agentId: string }>
}

export default async function ChatPage({ params }: ChatPageProps) {
  const { agentId } = await params
  const supabase = createServerClient()
  const { data: agent } = await supabase
    .from('agents')
    .select('name, color')
    .eq('id', agentId)
    .single()

  const agentName = agent?.name || 'AI 客服'
  const agentColor = agent?.color || '#18181B'

  return (
    <div className="h-screen flex flex-col bg-[var(--color-bg)]">
      <header
        className="px-6 py-4 text-white flex items-center justify-between"
        style={{ backgroundColor: agentColor }}
      >
        <h1 className="font-medium">{agentName}</h1>
      </header>
      <main className="flex-1 flex items-center justify-center text-sm text-[var(--color-text-secondary)]">
        <p>独立聊天页面 — 功能开发中</p>
      </main>
      <footer className="text-center py-3 text-xs text-[var(--color-text-secondary)]">
        Powered by ChatPage
      </footer>
    </div>
  )
}
