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

  useEffect(() => {
    fetchData()
    try {
      const stored = sessionStorage.getItem('chatpage_prefill_url')
      if (stored) {
        setUrl(stored)
        sessionStorage.removeItem('chatpage_prefill_url')
      }
    } catch {
      // sessionStorage may be unavailable
    }
  }, [fetchData])

  // Fetch sources when selected agent changes
  useEffect(() => {
    if (selectedAgent) {
      setSourcesLoading(true)
      fetchSources(selectedAgent.id).finally(() => setSourcesLoading(false))
    } else {
      setSources([])
    }
  }, [selectedAgent, fetchSources])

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
    const trimmed = url.trim()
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
      const newAgent = data
      if (newAgent && newAgent.id) {
        setSelectedAgent(newAgent)
      }
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : '创建失败')
    } finally {
      setCreateLoading(false)
    }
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

  function getEmbedCodeForAgent(agent: Agent) {
    if (typeof window === 'undefined') return ''
    const origin = window.location.origin
    const colorHex = (agent.color || '#18181B').replace('#', '')
    return `<script src="${origin}/widget.js" data-agent-id="${agent.id}" data-color="#${colorHex}" data-base-url="${origin}"></script>`
  }

  const step = agents.length === 0 ? 1 : selectedAgent && sources.length > 0 ? 3 : 2

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">ChatPage</h1>
        <div className="flex items-center gap-4">
          {usage && (
            <span className="text-sm text-[var(--color-text-secondary)]">
              额度: {usage.current}/{usage.limit === Infinity ? '∞' : usage.limit}
            </span>
          )}
          <form action="/api/auth/logout" method="POST">
            <button type="submit" className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">
              退出
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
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
              return (
                <div key={s.label} className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full text-xs flex items-center justify-center font-medium ${
                      isActive
                        ? 'bg-[var(--color-text-primary)] text-white'
                        : isDone
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-150 text-gray-500 border border-gray-200'
                    }`}
                  >
                    {isDone ? '✓' : sNum}
                  </span>
                  <span className={`text-sm ${isActive || isDone ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
                    {s.label}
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
                className="px-5 py-2.5 bg-black hover:bg-zinc-800 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50"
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
                  <button onClick={fetchData} className="px-4 py-2 text-xs border border-gray-200 rounded hover:bg-gray-50">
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
                            className="text-xs text-red-500 hover:text-red-700 hover:underline"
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
                        className="px-4 py-1.5 bg-black hover:bg-zinc-800 text-white text-xs font-medium rounded transition-colors disabled:opacity-50 whitespace-nowrap"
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
                        className="px-3 py-1.5 border border-gray-200 hover:border-gray-300 text-xs font-medium rounded bg-white text-gray-700 transition-colors disabled:opacity-50"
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
                                className="text-red-500 hover:text-red-700 font-medium"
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
                      className="mt-2 px-3 py-1.5 bg-black hover:bg-zinc-800 text-white rounded text-xs transition-colors"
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
                        className="px-4 py-1.5 border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-medium rounded transition-colors whitespace-nowrap"
                      >
                        在新标签页打开聊天
                      </a>
                    </div>
                  </div>
                </section>

                {/* Chat Preview section */}
                <section className="bg-white border border-gray-200 rounded-lg p-6">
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

      <footer className="text-center py-8 text-xs text-[var(--color-text-secondary)]">
        Powered by ChatPage
      </footer>
    </div>
  )
}
