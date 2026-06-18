'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function HeroUrlInput() {
  const router = useRouter()
  const [url, setUrl] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = url.trim()
    if (!trimmed) return
    try {
      sessionStorage.setItem('chatpage_prefill_url', trimmed)
    } catch {
      // sessionStorage may be unavailable
    }
    router.push('/register')
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-3 max-w-lg">
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://your-website.com"
        className="flex-1 px-4 py-3 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] text-sm"
        required
      />
      <button
        type="submit"
        className="px-6 py-3 bg-[var(--color-accent)] text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
      >
        开始使用
      </button>
    </form>
  )
}
