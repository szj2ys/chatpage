'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function RegisterPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [prefillUrl, setPrefillUrl] = useState<string | null>(null)

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('chatpage_prefill_url')
      if (stored) setPrefillUrl(stored)
    } catch {
      // sessionStorage may be unavailable
    }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '注册失败')
      }
      // Keep prefill URL in sessionStorage for dashboard to consume
      router.push('/dashboard')
      router.refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '注册失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)] text-center mb-2">
          注册 ChatPage
        </h1>
        {prefillUrl && (
          <p className="text-sm text-center text-[var(--color-text-secondary)] mb-6">
            为 <span className="font-medium text-[var(--color-text-primary)]">{prefillUrl}</span> 创建 AI 客服
          </p>
        )}
        {!prefillUrl && (
          <p className="text-sm text-center text-[var(--color-text-secondary)] mb-6">
            3 分钟上线你的 AI 客服
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-[var(--color-text-secondary)] mb-1">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>
          <div>
            <label className="block text-sm text-[var(--color-text-secondary)] mb-1">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>
          {error && (
            <p className="text-sm text-[var(--color-error)]">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-[var(--color-accent)] text-white rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loading ? '注册中...' : '注册并开始'}
          </button>
        </form>
        <p className="text-sm text-center text-[var(--color-text-secondary)] mt-4">
          已有账号？{' '}
          <Link href="/login" className="text-[var(--color-text-primary)] underline">
            登录
          </Link>
        </p>
      </div>
    </div>
  )
}
