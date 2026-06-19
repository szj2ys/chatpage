import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'

// Mock fetch globally
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

// Mock ChatWindow
vi.mock('@/components/chat-window', () => ({
  ChatWindow: ({ agentName }: { agentName: string }) => (
    <div data-testid="chat-window">Chat: {agentName}</div>
  ),
}))

async function loadComponent() {
  const mod = await import('@/components/dashboard-content')
  return mod.DashboardContent
}

const mockAgents = [
  { id: 'a1', name: 'Test Bot', color: '#000000', llm_provider: 'openai', created_at: '2026-01-01T00:00:00Z' },
]

const mockConversations = [
  { id: 'conv-1234-abcd', agent_id: 'a1', session_id: 'sess-1', created_at: '2026-06-19T10:00:00Z' },
  { id: 'conv-5678-efgh', agent_id: 'a1', session_id: 'sess-2', created_at: '2026-06-19T09:00:00Z' },
]

const mockMessages = [
  { id: 'm1', conversation_id: 'conv-1234-abcd', role: 'user', content: '你好，请问怎么退款？', created_at: '2026-06-19T10:00:00Z' },
  { id: 'm2', conversation_id: 'conv-1234-abcd', role: 'assistant', content: '您可以在订单页面申请退款', created_at: '2026-06-19T10:00:01Z' },
  { id: 'm3', conversation_id: 'conv-1234-abcd', role: 'user', content: '退款需要多久？', created_at: '2026-06-19T10:00:02Z' },
  { id: 'm4', conversation_id: 'conv-1234-abcd', role: 'assistant', content: '抱歉，这个问题我暂时无法回答', created_at: '2026-06-19T10:00:03Z' },
]

describe('Dashboard Conversations UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/agents') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ agents: mockAgents }) })
      }
      if (url === '/api/usage') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: 10, limit: 500, plan: 'free' }) })
      }
      if (url.startsWith('/api/agents/a1/sources')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ sources: [{ id: 's1', type: 'url', url: 'https://example.com', status: 'success', created_at: '2026-01-01T00:00:00Z' }] }) })
      }
      if (url.startsWith('/api/agents/a1/conversations/stats')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ weeklyConversations: 5, avgMessagesPerConversation: 3.2, topKeywords: ['退款', '发货', '优惠券'] }),
        })
      }
      if (url.startsWith('/api/agents/a1/conversations/conv-1234-abcd/messages')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ messages: mockMessages }) })
      }
      if (url.startsWith('/api/agents/a1/conversations')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            conversations: mockConversations,
            pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
          }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('renders conversation tab when an agent is selected', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    // Select the agent
    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    // Should show the conversation tab
    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
  })

  it('shows conversation list with session ID, time, and preview', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    // Click conversation tab
    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('对话记录'))

    // Should show conversation list items with session ID prefix
    await waitFor(() => {
      expect(screen.getByText(/conv-123/)).toBeTruthy()
    })
  })

  it('shows empty state when no conversations exist', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/agents') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ agents: mockAgents }) })
      }
      if (url === '/api/usage') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: 10, limit: 500, plan: 'free' }) })
      }
      if (url.startsWith('/api/agents/a1/sources')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ sources: [{ id: 's1', type: 'url', url: 'https://example.com', status: 'success', created_at: '2026-01-01T00:00:00Z' }] }) })
      }
      if (url.startsWith('/api/agents/a1/conversations/stats')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ weeklyConversations: 0, avgMessagesPerConversation: 0, topKeywords: [] }) })
      }
      if (url.startsWith('/api/agents/a1/conversations')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ conversations: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })

    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('对话记录'))

    await waitFor(() => {
      expect(screen.getByText(/暂无对话记录/)).toBeTruthy()
    })
  })

  it('shows conversation detail when a conversation is clicked', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('对话记录'))

    // Click a conversation
    await waitFor(() => {
      expect(screen.getByText(/conv-123/)).toBeTruthy()
    })
    fireEvent.click(screen.getByText(/conv-123/))

    // Should show messages
    await waitFor(() => {
      expect(screen.getByText('你好，请问怎么退款？')).toBeTruthy()
      expect(screen.getByText('您可以在订单页面申请退款')).toBeTruthy()
    })
  })

  it('shows stats cards at top of conversations tab', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('对话记录'))

    // Should show stats
    await waitFor(() => {
      expect(screen.getByText(/本周对话数/)).toBeTruthy()
      expect(screen.getByText(/平均每对话消息数/)).toBeTruthy()
      expect(screen.getByText(/最常见关键词/)).toBeTruthy()
    })
  })

  it('renders search input for filtering conversations', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('Test Bot')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Test Bot'))

    await waitFor(() => {
      expect(screen.getByText('对话记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('对话记录'))

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/搜索/)).toBeTruthy()
    })
  })
})
