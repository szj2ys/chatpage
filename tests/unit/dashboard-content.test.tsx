import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'

// Mock fetch globally
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

// Mock ChatWindow to avoid scrollIntoView jsdom issues
vi.mock('@/components/chat-window', () => ({
  ChatWindow: ({ agentName }: { agentName: string }) => (
    <div data-testid="chat-window">Chat: {agentName}</div>
  ),
}))

async function loadComponent() {
  const mod = await import('@/components/dashboard-content')
  return mod.DashboardContent
}

describe('DashboardContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/agents') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ agents: [] }),
        })
      }
      if (url === '/api/usage') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ current: 10, limit: 500, plan: 'free' }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('renders loading skeleton initially', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    const skeletonElements = document.querySelectorAll('.animate-pulse')
    expect(skeletonElements.length).toBeGreaterThan(0)
  })

  it('renders empty state when no agents exist', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText(/还没有 Agent/)).toBeTruthy()
    })
  })

  it('renders agent list when agents are loaded', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/agents') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            agents: [
              { id: 'a1', name: 'My Bot', color: '#FF0000', llm_provider: 'openai', created_at: '2026-01-01T00:00:00Z' },
              { id: 'a2', name: 'Support Bot', color: '#00FF00', llm_provider: 'deepseek', created_at: '2026-01-02T00:00:00Z' },
            ],
          }),
        })
      }
      if (url === '/api/usage') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ current: 42, limit: 500, plan: 'free' }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })

    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('My Bot')).toBeTruthy()
      expect(screen.getByText('Support Bot')).toBeTruthy()
    })
  })

  it('displays usage information in header', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/agents') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ agents: [] }) })
      }
      if (url === '/api/usage') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ current: 125, limit: 500, plan: 'free' }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })

    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText(/额度.*125.*500/)).toBeTruthy()
    })
  })

  it('shows error state with retry button on fetch failure', async () => {
    mockFetch.mockImplementation(() => {
      return Promise.reject(new Error('Network error'))
    })

    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText(/加载失败/)).toBeTruthy()
      expect(screen.getByText('重试')).toBeTruthy()
    })
  })

  it('submits agent creation via POST with correct payload', async () => {
    const postCalls: Array<{ url: string; body?: unknown }> = []

    mockFetch.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/agents' && options?.method === 'POST') {
        const body = options.body ? JSON.parse(options.body as string) : undefined
        postCalls.push({ url, body })
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            id: 'new-agent',
            name: 'example.com',
            color: '#18181B',
            llm_provider: 'openai',
            created_at: '2026-06-18T00:00:00Z',
            embedCode: '<script src="http://localhost/widget.js" data-agent-id="new-agent"></script>',
            chatLink: '/chat/new-agent',
          }),
        })
      }
      if (url === '/api/agents') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ agents: [] }) })
      }
      if (url === '/api/usage') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: 0, limit: 500, plan: 'free' }) })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    })

    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    // Wait for initial empty state
    await waitFor(() => {
      expect(screen.getByText(/还没有 Agent/)).toBeTruthy()
    })

    // Use fireEvent to set URL value (jsdom blocks userEvent on type="url" inputs)
    const urlInput = screen.getByPlaceholderText('https://your-website.com')
    fireEvent.change(urlInput, { target: { value: 'https://example.com' } })

    const submitButton = screen.getByText('开始训练')
    fireEvent.click(submitButton)

    // Verify POST was called with correct payload
    await waitFor(() => {
      expect(postCalls).toHaveLength(1)
      expect(postCalls[0].body).toMatchObject({ name: 'example.com' })
    })
  })

  it('displays step indicator showing progress', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('粘贴 URL')).toBeTruthy()
      expect(screen.getByText('配置知识库')).toBeTruthy()
      expect(screen.getByText('测试 & 嵌入网站')).toBeTruthy()
    })
  })

  it('displays logout button', async () => {
    const DashboardContent = await loadComponent()
    render(<DashboardContent userId="u1" />)

    await waitFor(() => {
      expect(screen.getByText('退出')).toBeTruthy()
    })
  })
})
