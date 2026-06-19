'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { ChatWindow } from '@/components/chat-window'
import { track } from '@/lib/analytics'

interface Agent {
  id: string
  name: string
  color: string
  llm_provider: string
  created_at: string
}

interface Source {
  id: string
  type: 'url' | 'pdf' | 'txt' | 'markdown'
  url?: string
  file_name?: string
  status: 'pending' | 'processing' | 'success' | 'failed'
  error_message?: string
  created_at: string
}

interface UsageData {
  current: number
  limit: number
  plan: string
}
interface ConversationWithPreview {
  id: string
  agent_id: string
  session_id: string
  created_at: string
  message_count?: number
  last_message_preview?: string
}

interface ConversationStats {
  weeklyConversations: number
  avgMessagesPerConversation: number
  topKeywords: string[]
}


export function DashboardContent({ userId }: { userId: string }) {
  const [agents, setAgents] = useState<Agent[]>([])
  const [usage, setUsage] = useState<UsageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [embedCode, setEmbedCode] = useState<string | null>(null)
  const [chatLink, setChatLink] = useState<string | null>(null)
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null)
  const [url, setUrl] = useState('')

  // Sources management states
  const [sources, setSources] = useState<Source[]>([])
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [sourcesError, setSourcesError] = useState<string | null>(null)
  const [newSourceUrl, setNewSourceUrl] = useState('')
  const [sourceAdding, setSourceAdding] = useState(false)
  const [sourceAddError, setSourceAddError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Upgrade Modal states
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [upgradingPlan, setUpgradingPlan] = useState(false)
  // Conversation dashboard states
  const [activeTab, setActiveTab] = useState<'knowledge' | 'conversations'>('knowledge')
  const [conversations, setConversations] = useState<ConversationWithPreview[]>([])
  const [conversationsLoading, setConversationsLoading] = useState(false)
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
  const [conversationMessages, setConversationMessages] = useState<Message[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [stats, setStats] = useState<ConversationStats>({ weeklyConversations: 0, avgMessagesPerConversation: 0, topKeywords: [] })
  const [searchQuery, setSearchQuery] = useState('')
  const [showUnansweredOnly, setShowUnansweredOnly] = useState(false)


  const fetchData = useCallback(async () => {
    try {
      setError(null)
      const [agentsRes, usageRes] = await Promise.all([
        fetch('/api/agents'),
        fetch('/api/usage'),
      ])

      if (agentsRes.ok) {
        const data = await agentsRes.json()
        setAgents(data.agents || [])
      }

      if (usageRes.ok) {
        const data = await usageRes.json()
        setUsage(data)
      }
    } catch {
      setError('加载失败，请重试')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchSources = useCallback(async (agentId: string) => {
    try {
      setSourcesError(null)
      const res = await fetch(`/api/agents/${agentId}/sources`)
      if (res.ok) {
        const data = await res.json()
        setSources(data.sources || [])
      } else {
        setSourcesError('获取数据源失败')
      }
    } catch {
      setSourcesError('加载数据源出错')
    }
  }, [])


  const fetchConversations = useCallback(async (agentId: string) => {
    try {
      setConversationsLoading(true)
      const res = await fetch(`/api/agents/${agentId}/conversations?page=1&limit=50`)
      if (res.ok) {
        const data = await res.json()
        // Fetch messages for each conversation to get count and preview
        const conversationsWithPreview = await Promise.all(
          (data.conversations || []).map(async (conv: ConversationWithPreview) => {
            try {
              const msgRes = await fetch(`/api/agents/${agentId}/conversations/${conv.id}/messages`)
              if (msgRes.ok) {
                const msgData = await msgRes.json()
                const msgs = msgData.messages || []
                const lastMsg = msgs[msgs.length - 1]
                return {
                  ...conv,
                  message_count: msgs.length,
                  last_message_preview: lastMsg?.content?.slice(0, 50) || '',
                }
              }
            } catch { /* ignore */ }
            return conv
          })
        )
        setConversations(conversationsWithPreview)
      }
    } catch {
      // ignore
    } finally {
      setConversationsLoading(false)
    }
  }, [])

  const fetchConversationMessages = useCallback(async (agentId: string, conversationId: string) => {
    try {
      setMessagesLoading(true)
      const res = await fetch(`/api/agents/${agentId}/conversations/${conversationId}/messages`)
      if (res.ok) {
        const data = await res.json()
        setConversationMessages(data.messages || [])
      }
    } catch {
      // ignore
    } finally {
      setMessagesLoading(false)
    }
  }, [])

  const fetchStats = useCallback(async (agentId: string) => {
    try {
      const res = await fetch(`/api/agents/${agentId}/conversations/stats`)
      if (res.ok) {
        const data = await res.json()
        setStats(data)
      }
    } catch {
      // ignore
    }
  }, [])
  const createAgent = useCallback(async (targetUrl: string) => {
    const trimmed = targetUrl.trim()
    if (!trimmed) return

    setCreateLoading(true)
    setCreateError(null)
    setEmbedCode(null)
    setChatLink(null)

    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: new URL(trimmed).hostname,
          url: trimmed,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '创建失败')
      }

      const data = await res.json()
      setEmbedCode(data.embedCode)
      setChatLink(data.chatLink)
      setUrl('')
      await fetchData()

      // Automatically select the newly created agent to show its details
      setSelectedAgent(data)
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : '创建失败')
    } finally {
      setCreateLoading(false)
    }
  }, [fetchData])

  // Combined effect to load dashboard content and trigger prefill auto-training
  useEffect(() => {
    fetchData().then(() => {
      try {
        const stored = sessionStorage.getItem('chatpage_prefill_url')
        if (stored) {
          sessionStorage.removeItem('chatpage_prefill_url')
          createAgent(stored)
        }
      } catch {
        // sessionStorage may be unavailable
      }
    })
  }, [fetchData, createAgent])

  // Fetch sources when selected agent changes
  useEffect(() => {
    if (selectedAgent) {
      setSourcesLoading(true)
      fetchSources(selectedAgent.id).finally(() => setSourcesLoading(false))
    } else {
      setSources([])
    }
  }, [selectedAgent, fetchSources])


  // Fetch conversations and stats when agent or tab changes
  useEffect(() => {
    if (selectedAgent && activeTab === 'conversations') {
      fetchConversations(selectedAgent.id)
      fetchStats(selectedAgent.id)
    }
  }, [selectedAgent, activeTab, fetchConversations, fetchStats])

  // Fetch messages when conversation is selected
  useEffect(() => {
    if (selectedAgent && selectedConversation) {
      fetchConversationMessages(selectedAgent.id, selectedConversation)
    }
  }, [selectedAgent, selectedConversation, fetchConversationMessages])
  // Auto-poll sources if any is in pending or processing status
  useEffect(() => {
    if (!selectedAgent || sources.length === 0) return

    const hasActiveProcessing = sources.some(
      (s) => s.status === 'pending' || s.status === 'processing'
    )

    if (!hasActiveProcessing) return

    const interval = setInterval(() => {
      fetchSources(selectedAgent.id)
    }, 3000)

    return () => clearInterval(interval)
  }, [selectedAgent, sources, fetchSources])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    await createAgent(url)
  }

  async function handleAddSourceUrl(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedAgent) return
    const trimmed = newSourceUrl.trim()
    if (!trimmed) return

    setSourceAdding(true)
    setSourceAddError(null)

    try {
      const res = await fetch(`/api/agents/${selectedAgent.id}/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'url', url: trimmed }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '添加数据源失败')
      }

      setNewSourceUrl('')
      await fetchSources(selectedAgent.id)
    } catch (err: unknown) {
      setSourceAddError(err instanceof Error ? err.message : '添加失败')
    } finally {
      setSourceAdding(false)
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!selectedAgent || !e.target.files || e.target.files.length === 0) return
    const file = e.target.files[0]

    setSourceAdding(true)
    setSourceAddError(null)

    const formData = new FormData()
    formData.append('file', file)

    try {
      const res = await fetch(`/api/agents/${selectedAgent.id}/sources`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '上传文件失败')
      }

      await fetchSources(selectedAgent.id)
    } catch (err: unknown) {
      setSourceAddError(err instanceof Error ? err.message : '上传失败')
    } finally {
      setSourceAdding(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDeleteSource(sourceId: string) {
    if (!selectedAgent) return
    if (!confirm('确定删除此数据源？其向量分块将被永久移除。')) return

    try {
      const res = await fetch(`/api/sources/${sourceId}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '删除失败')
      }
      await fetchSources(selectedAgent.id)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '删除数据源失败')
    }
  }

  async function handleUpgrade() {
    setUpgradingPlan(true)
    try {
      const res = await fetch('/api/upgrade', { method: 'POST' })
      if (!res.ok) {
        throw new Error('升级失败')
      }
      await fetchData()
      setShowUpgradeModal(false)
    } catch {
      alert('升级失败，请重试')
    } finally {
      setUpgradingPlan(false)
    }
  }

  function isUnansweredMessage(content: string): boolean {
    return content.includes('抱歉，这个问题我暂时无法回答')
  }

  const filteredConversations = conversations.filter(conv => {
    // Search filter
    if (searchQuery) {
      // We filter by preview content; messages are fetched on demand
      // For MVP, filter by session_id or preview
      if (conv.session_id && !conv.session_id.toLowerCase().includes(searchQuery.toLowerCase()) &&
          !(conv.last_message_preview || '').toLowerCase().includes(searchQuery.toLowerCase())) {
        return false
      }
    }
    return true
  })

  function getEmbedCodeForAgent(agent: Agent) {
    if (typeof window === 'undefined') return ''
    const origin = window.location.origin
    const colorHex = (agent.color || '#18181B').replace('#', '')
    return `<script src="${origin}/widget.js" data-agent-id="${agent.id}" data-color="#${colorHex}" data-base-url="${origin}"></script>`
  }

  // F3: Step indicator based on actual source statuses
  const allSourcesReady = sources.length > 0 && sources.every(s => s.status === 'success')
  const anySourceActive = sources.some(s => s.status === 'pending' || s.status === 'processing')
  const allSourcesFailed = sources.length > 0 && sources.every(s => s.status === 'failed')
  const step = agents.length === 0 ? 1 : selectedAgent && allSourcesReady ? 3 : 2

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      {/* Header */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">ChatPage</h1>
        <div className="flex items-center gap-4">
          {usage && (
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-mono tracking-wider font-semibold ${usage.plan === 'pro' ? 'bg-zinc-900 text-white' : 'bg-zinc-150 text-zinc-600'}`}>
                {usage.plan === 'pro' ? 'Pro 专业版' : '免费账户'}
              </span>
              <span className="text-sm text-[var(--color-text-secondary)]">
                额度: {usage.current}/{usage.limit === Infinity ? '∞' : usage.limit}
              </span>
            </div>
          )}
          <form action="/api/auth/logout" method="POST">
            <button type="submit" className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer">
              退出
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        {/* Pro Plan Banner */}
        {usage && usage.plan === 'free' && (
          <section className="bg-zinc-900 text-white rounded-lg p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="px-2 py-0.5 rounded text-[10px] uppercase font-mono tracking-wider bg-zinc-800 text-zinc-300 font-semibold">
                Free Tier
              </span>
              <h3 className="text-sm font-semibold text-zinc-100">
                升级至 Pro 专业版，解锁无限对话与文档上传
              </h3>
              <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
                免费版仅限 1 个 AI 客服、500次月度对话。升级 Pro 可获得 5 个客服、无限消息流、支持 PDF/TXT 训练，以及完整自定义小工具外观的主题色设置。
              </p>
            </div>
            <button
              onClick={() => setShowUpgradeModal(true)}
              className="px-4 py-2.5 bg-white text-zinc-950 rounded-md text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
            >
              立即开通 Pro (¥199/月)
            </button>
          </section>
        )}

        {/* Step indicator */}
        <section className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
            创建你的 AI 客服
          </h2>
          <div className="flex items-center gap-6 mb-6">
            {[
              { num: '1', label: '粘贴 URL' },
              { num: '2', label: '配置知识库' },
              { num: '3', label: '测试 & 嵌入网站' },
            ].map((s, idx) => {
              const sNum = idx + 1
              const isActive = sNum === step
              const isDone = sNum < step
              const isError = isActive && sNum === 2 && allSourcesFailed
              return (
                <div key={s.label} className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full text-xs flex items-center justify-center font-medium ${
                      isError
                        ? 'bg-red-500 text-white ring-2 ring-red-300'
                        : isActive
                          ? 'bg-[var(--color-text-primary)] text-white'
                          : isDone
                            ? 'bg-green-500 text-white'
                            : 'bg-gray-150 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {isDone ? '✓' : isError ? '!' : sNum}
                  </span>
                  <span className={`text-sm ${isError ? 'text-red-600 font-medium' : isActive || isDone ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
                    {isError ? '配置知识库（处理失败）' : s.label}
                  </span>
                  {idx < 2 && <span className="text-gray-300">→</span>}
                </div>
              )
            })}
          </div>

          {/* Agent Creator Form */}
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="flex gap-3 max-w-xl">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-website.com"
                className="flex-1 px-4 py-2.5 border border-gray-200 rounded-md bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-black text-sm"
              />
              <button
                type="submit"
                disabled={createLoading || !url.trim()}
                className="px-5 py-2.5 bg-black hover:bg-zinc-800 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                {createLoading ? '训练中...' : '开始训练'}
              </button>
            </div>
            {createError && (
              <p className="text-sm text-red-600">{createError}</p>
            )}
          </form>
        </section>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          {/* Agent Selection List */}
          <div className="md:col-span-1 space-y-4">
            <section className="bg-white border border-gray-200 rounded-lg p-5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">我的 Agent</h2>
              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-14 bg-gray-150 rounded-md animate-pulse" />
                  ))}
                </div>
              ) : error ? (
                <div className="text-center py-6">
                  <p className="text-sm text-red-600 mb-3">{error}</p>
                  <button onClick={fetchData} className="px-4 py-2 text-xs border border-gray-200 rounded hover:bg-gray-50 cursor-pointer">
                    重试
                  </button>
                </div>
              ) : agents.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-[var(--color-text-secondary)] mb-2">还没有 Agent</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">在上方输入 URL 开始创建你的专属客服</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {agents.map((agent) => {
                    const isSelected = selectedAgent?.id === agent.id
                    return (
                      <div
                        key={agent.id}
                        className={`p-3 border rounded-md cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-black bg-gray-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => setSelectedAgent(agent)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: agent.color }} />
                            <span className="text-sm font-medium text-gray-900 truncate max-w-[120px]">{agent.name}</span>
                          </div>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation()
                              if (confirm('确定删除此 Agent？与之关联的数据源、向量分块及对话都将永久删除。')) {
                                await fetch(`/api/agents/${agent.id}`, { method: 'DELETE' })
                                if (selectedAgent?.id === agent.id) {
                                  setSelectedAgent(null)
                                }
                                fetchData()
                              }
                            }}
                            className="text-xs text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                          >
                            删除
                          </button>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-1">创建于 {new Date(agent.created_at).toLocaleDateString('zh-CN')}</p>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Selected Agent Details & Chat Preview */}
          <div className="md:col-span-2 space-y-8">
            {selectedAgent ? (
              <div className="space-y-8">
                {/* Tab Navigation */}
                <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
                  <button
                    onClick={() => { setActiveTab('knowledge'); setSelectedConversation(null) }}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      activeTab === 'knowledge'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    知识库
                  </button>
                  <button
                    onClick={() => setActiveTab('conversations')}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      activeTab === 'conversations'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    对话记录
                  </button>
                </div>

                {activeTab === 'knowledge' ? (
                <div className="space-y-8">

                {/* F2: Agent Ready Banner */}
                {sources.length > 0 && sources.every(s => s.status === 'success') && (
                  <section className="bg-emerald-50 border border-emerald-200 rounded-lg p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-emerald-900">Agent 训练完成，可以测试了！</h3>
                      <p className="text-xs text-emerald-700 mt-0.5">你的 AI 客服已完成知识库训练，点击下方立即测试。</p>
                    </div>
                    <button
                      onClick={() => {
                        document.getElementById('chat-preview')?.scrollIntoView({ behavior: 'smooth' })
                        document.getElementById('chat-input')?.focus()
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-md transition-colors shrink-0 cursor-pointer"
                    >
                      立即测试
                    </button>
                  </section>
                )}


                {/* F1: Training Progress Indicator */}
                {sources.some(s => s.status === 'pending' || s.status === 'processing') && (
                  <section className="bg-white border border-orange-200 rounded-lg p-6">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
                      <h3 className="text-sm font-semibold text-gray-900">训练进度</h3>
                    </div>
                    <div className="space-y-3">
                      {sources.filter(s => s.status === 'pending' || s.status === 'processing').map(source => (
                        <div key={source.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs min-w-0">
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-150 text-gray-600 uppercase font-mono shrink-0">
                              {source.type}
                            </span>
                            <span className="font-medium text-gray-800 truncate">
                              {source.type === 'url' ? source.url : source.file_name}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-orange-500 animate-pulse shrink-0 ml-3">
                            {source.status === 'pending' ? '排队中...' : '处理中...'}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-3">页面会自动刷新进度，无需手动操作。</p>
                  </section>
                )}

                {/* Knowledge Base (Sources) Management Section */}
                <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">
                      {selectedAgent.name} — 知识库管理
                    </h3>
                    <p className="text-xs text-gray-500">
                      支持添加 URL 或直接上传文档（PDF、TXT、Markdown）作为客服知识来源。
                    </p>
                  </div>

                  {/* Add Source interface */}
                  <div className="border border-gray-200 rounded-md p-4 bg-gray-50 space-y-4">
                    <form onSubmit={handleAddSourceUrl} className="flex gap-2">
                      <input
                        type="url"
                        value={newSourceUrl}
                        onChange={(e) => setNewSourceUrl(e.target.value)}
                        placeholder="添加其他抓取 URL (例如 https://your-website.com/about)"
                        className="flex-1 px-3 py-1.5 border border-gray-200 rounded bg-white text-xs focus:outline-none focus:ring-1 focus:ring-black"
                      />
                      <button
                        type="submit"
                        disabled={sourceAdding || !newSourceUrl.trim()}
                        className="px-4 py-1.5 bg-black hover:bg-zinc-800 text-white text-xs font-medium rounded transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {sourceAdding ? '添加中...' : '添加 URL'}
                      </button>
                    </form>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400">或者：</span>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        accept=".pdf,.txt,.md,.markdown"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={sourceAdding}
                        className="px-3 py-1.5 border border-gray-200 hover:border-gray-300 text-xs font-medium rounded bg-white text-gray-700 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        上传文件 (.pdf, .txt, .md)
                      </button>
                    </div>

                    {sourceAddError && (
                      <p className="text-xs text-red-600">{sourceAddError}</p>
                    )}
                  </div>

                  {/* Sources List */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">数据源</h4>
                    {sourcesLoading ? (
                      <p className="text-xs text-gray-400">正在加载数据源列表...</p>
                    ) : sourcesError ? (
                      <p className="text-xs text-red-600">{sourcesError}</p>
                    ) : sources.length === 0 ? (
                      <p className="text-xs text-gray-400 py-2">暂无知识库数据源，请添加 URL 或上传文件训练 AI。</p>
                    ) : (
                      <div className="border border-gray-200 rounded divide-y divide-gray-200 max-h-56 overflow-y-auto">
                        {sources.map((source) => (
                          <div key={source.id} className="p-3 flex items-center justify-between text-xs hover:bg-gray-50">
                            <div className="flex-1 min-w-0 pr-4">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-150 text-gray-600 uppercase font-mono">
                                  {source.type}
                                </span>
                                <span className="font-medium text-gray-800 truncate block">
                                  {source.type === 'url' ? source.url : source.file_name}
                                </span>
                              </div>
                              {source.error_message && (
                                <p className="text-[10px] text-red-600 mt-1 font-mono">{source.error_message}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                  source.status === 'success'
                                    ? 'text-green-600'
                                    : source.status === 'failed'
                                      ? 'text-red-600'
                                      : 'text-orange-500 animate-pulse'
                                }`}
                              >
                                {source.status === 'success' && '✓ 就绪'}
                                {source.status === 'failed' && '× 失败'}
                                {source.status === 'pending' && '排队中...'}
                                {source.status === 'processing' && '处理中...'}
                              </span>
                              <button
                                onClick={() => handleDeleteSource(source.id)}
                                className="text-red-500 hover:text-red-700 font-medium cursor-pointer"
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Embed Widget Section */}
                <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">
                      嵌入网站 & 独立聊天链接
                    </h3>
                    <p className="text-xs text-gray-500">
                      复制以下 HTML 代码，粘贴到你网站 HTML 文件的 <code>&lt;head&gt;</code> 或 <code>&lt;/body&gt;</code> 闭合标签前，AI 浮动客服泡泡即可立即上线。
                    </p>
                  </div>
                  <div className="relative">
                    <pre className="block text-[11px] font-mono bg-gray-50 border border-gray-200 p-3 rounded break-all overflow-x-auto text-gray-800">
                      {getEmbedCodeForAgent(selectedAgent)}
                    </pre>
                    <button
                      onClick={() => {
                        track('embed_code_copied')
                        navigator.clipboard.writeText(getEmbedCodeForAgent(selectedAgent))
                        alert('已复制嵌入代码')
                      }}
                      className="mt-2 px-3 py-1.5 bg-black hover:bg-zinc-800 text-white rounded text-xs transition-colors cursor-pointer"
                    >
                      复制嵌入代码
                    </button>
                  </div>

                  <div className="pt-2 border-t border-gray-150">
                    <p className="text-xs text-gray-500 mb-2">或者直接分享此专属聊天网页给你的客户：</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={typeof window !== 'undefined' ? `${window.location.origin}/chat/${selectedAgent.id}` : ''}
                        className="flex-1 px-3 py-1.5 border border-gray-200 rounded bg-gray-50 text-xs text-gray-600 focus:outline-none"
                      />
                      <a
                        href={`/chat/${selectedAgent.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-1.5 border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
                      >
                        在新标签页打开聊天
                      </a>
                    </div>
                  </div>
                </section>

                {/* Chat Preview section */}
                <section id="chat-preview" className="bg-white border border-gray-200 rounded-lg p-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4">在线客服预览 & 测试</h3>
                  <div className="border border-gray-200 rounded-2xl overflow-hidden max-w-sm mx-auto" style={{ height: 480 }}>
                    <ChatWindow
                      agentId={selectedAgent.id}
                      agentName={selectedAgent.name}
                      agentColor={selectedAgent.color}
                    />
                  </div>
                </section>
                </div>
                ) : (
                /* Conversations Tab */
                <div className="space-y-6">
                  {/* Stats Cards */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-white border border-gray-200 rounded-lg p-4">
                      <p className="text-[11px] text-gray-400 uppercase tracking-wider mb-1">本周对话数</p>
                      <p className="text-2xl font-semibold text-gray-900">{stats.weeklyConversations}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-lg p-4">
                      <p className="text-[11px] text-gray-400 uppercase tracking-wider mb-1">平均每对话消息数</p>
                      <p className="text-2xl font-semibold text-gray-900">{stats.avgMessagesPerConversation}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-lg p-4">
                      <p className="text-[11px] text-gray-400 uppercase tracking-wider mb-1">最常见关键词</p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {stats.topKeywords.length > 0 ? stats.topKeywords.map((kw, i) => (
                          <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded-full">{kw}</span>
                        )) : <span className="text-sm text-gray-400">本周暂无数据</span>}
                      </div>
                    </div>
                  </div>

                  {/* Search & Filter Bar */}
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索对话..."
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-md bg-white text-sm focus:outline-none focus:ring-1 focus:ring-black"
                    />
                    <button
                      onClick={() => setShowUnansweredOnly(!showUnansweredOnly)}
                      className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        showUnansweredOnly
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                      }`}
                    >
                      {showUnansweredOnly ? '✓ ' : ''}仅显示未解答
                    </button>
                  </div>

                  {selectedConversation ? (
                    /* Conversation Detail View */
                    <div className="bg-white border border-gray-200 rounded-lg">
                      <div className="p-4 border-b border-gray-200 flex items-center gap-3">
                        <button
                          onClick={() => { setSelectedConversation(null); setConversationMessages([]) }}
                          className="text-xs text-gray-500 hover:text-gray-700 cursor-pointer"
                        >
                          ← 返回列表
                        </button>
                        <span className="text-xs font-mono text-gray-400">会话 {selectedConversation.slice(0, 8)}</span>
                      </div>
                      <div className="p-4 space-y-3 max-h-[480px] overflow-y-auto">
                        {messagesLoading ? (
                          <p className="text-xs text-gray-400 text-center py-8">加载消息中...</p>
                        ) : conversationMessages.length === 0 ? (
                          <p className="text-xs text-gray-400 text-center py-8">暂无消息</p>
                        ) : (
                          conversationMessages
                            .filter(msg => !showUnansweredOnly || (msg.role === 'assistant' && isUnansweredMessage(msg.content)) || msg.role === 'user')
                            .map((msg) => (
                            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[70%] ${msg.role === 'user' ? 'order-2' : ''}`}>
                                <div className={`px-3 py-2 rounded-lg text-sm ${
                                  msg.role === 'user'
                                    ? 'bg-gray-100 text-gray-900 rounded-br-none'
                                    : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none'
                                }`}>
                                  {msg.content}
                                </div>
                                {msg.role === 'assistant' && isUnansweredMessage(msg.content) && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 bg-red-100 text-red-600 text-[10px] font-medium rounded">未解答</span>
                                )}
                                <p className="text-[10px] text-gray-300 mt-1">{new Date(msg.created_at).toLocaleString('zh-CN')}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ) : conversationsLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-16 bg-gray-100 rounded-md animate-pulse" />
                      ))}
                    </div>
                  ) : filteredConversations.length === 0 ? (
                    /* Empty State */
                    <div className="bg-white border border-gray-200 border-dashed rounded-lg p-12 text-center">
                      <svg className="w-10 h-10 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                      <p className="text-sm text-gray-500 mb-1">暂无对话记录</p>
                      <p className="text-xs text-gray-400">嵌入 Widget 后客户的对话将显示在这里</p>
                    </div>
                  ) : (
                    /* Conversation List */
                    <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
                      {filteredConversations.map((conv) => (
                        <div
                          key={conv.id}
                          onClick={() => setSelectedConversation(conv.id)}
                          className="p-4 hover:bg-gray-50 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-mono text-gray-500">{conv.id.slice(0, 8)}</span>
                            <span className="text-[11px] text-gray-400">{new Date(conv.created_at).toLocaleString('zh-CN')}</span>
                          </div>
                          <p className="text-sm text-gray-700 truncate">{conv.last_message_preview || '暂无消息预览'}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}
              </div>
            ) : (
              <div className="bg-white border border-gray-200 border-dashed rounded-lg p-12 text-center text-gray-400">
                <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <p className="text-sm font-medium text-gray-600 mb-1">未选择 Agent</p>
                <p className="text-xs">点击左侧的 Agent 查看知识库管理、复制嵌入代码或在线测试聊天。</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Upgrade Modal */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-200 max-w-md w-full p-6 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">
                确认升级至 Pro 专业版
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                获得无限流式对话，添加多达 5 个 AI 客服，并完美支持 PDF、TXT 及 Markdown 文件知识库，打造您官网的超级 AI 助手。
              </p>
            </div>

            <div className="border-t border-b border-gray-100 py-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-[var(--color-text-secondary)]">Pro 方案套餐</span>
                <span className="font-semibold text-[var(--color-text-primary)]">¥199 / 月</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[var(--color-text-secondary)]">扣款周期</span>
                <span className="text-[var(--color-text-primary)]">按月度计费，可随时取消</span>
              </div>
              <div className="flex justify-between text-xs text-green-600 font-medium">
                <span>✓ 实时开通</span>
                <span>✓ 极速部署</span>
              </div>
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="px-4 py-2 border border-gray-200 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleUpgrade}
                disabled={upgradingPlan}
                className="px-5 py-2 bg-black hover:bg-zinc-800 text-white text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer font-semibold"
              >
                {upgradingPlan ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    正在开通...
                  </>
                ) : (
                  '立即确认升级'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="text-center py-8 text-xs text-[var(--color-text-secondary)]">
        Powered by ChatPage
      </footer>
    </div>
  )
}
