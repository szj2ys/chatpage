import { redirect } from 'next/navigation'

export default async function DashboardPage() {
  let user: { id: string; email: string } | null = null

  try {
    const { createServerClient } = await import('@/lib/supabase/server')
    const supabase = createServerClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      user = { id: data.user.id, email: data.user.email || '' }
    }
  } catch {
    // Supabase not configured, redirect to login
  }

  if (!user) {
    redirect('/login')
  }

  return <Dashboard user={user} />
}

function Dashboard({ user }: { user: { id: string; email: string } }) {
  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">ChatPage</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-[var(--color-text-secondary)]">额度: 0/500</span>
          <form action="/api/auth/logout" method="POST">
            <button type="submit" className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">
              退出
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-8">
        <section>
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">创建 Agent</h2>
          <AgentCreator />
        </section>

        <hr className="border-[var(--color-border)]" />

        <section>
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">对话预览</h2>
          <ChatPreview />
        </section>

        <hr className="border-[var(--color-border)]" />

        <section>
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">嵌入你的网站</h2>
          <p className="text-sm text-[var(--color-text-secondary)] mb-2">创建 Agent 后获取嵌入代码</p>
        </section>

        <hr className="border-[var(--color-border)]" />

        <section>
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">对话记录</h2>
          <EmptyState message="嵌入 Widget 后这里显示对话" />
        </section>
      </main>

      <footer className="text-center py-8 text-xs text-[var(--color-text-secondary)]">
        Powered by ChatPage
      </footer>
    </div>
  )
}

function AgentCreator() {
  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <div>
        <input
          type="url"
          placeholder="粘贴你的网站 URL"
          className="w-full px-4 py-3 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        />
      </div>
      <div className="flex gap-3">
        <button
          type="submit"
          className="px-6 py-2 bg-[var(--color-accent)] text-white rounded-lg text-sm hover:opacity-90 transition-opacity"
        >
          开始
        </button>
        <span className="text-sm text-[var(--color-text-secondary)] self-center">
          或 上传文档 (PDF / TXT / MD)
        </span>
      </div>
    </form>
  )
}

function ChatPreview() {
  return (
    <div className="border border-[var(--color-border)] rounded-2xl bg-[var(--color-surface)] overflow-hidden" style={{ width: 380, height: 520 }}>
      <div className="h-12 bg-[var(--color-accent)] flex items-center px-4">
        <span className="text-white text-sm font-medium">预览</span>
      </div>
      <div className="flex-1 flex items-center justify-center h-[calc(100%-48px)] text-sm text-[var(--color-text-secondary)]">
        发条消息测试你的 AI
      </div>
    </div>
  )
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-12">
      <p className="text-sm text-[var(--color-text-secondary)]">{message}</p>
    </div>
  )
}
