'use client'

import { useEffect } from 'react'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="w-full max-w-sm text-center">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
          出现了一些问题
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          页面加载时遇到了错误，请尝试刷新或返回首页。
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => reset()}
            className="px-4 py-2 bg-[var(--color-text-primary)] text-white rounded-lg text-sm hover:opacity-90 transition-opacity"
          >
            重试
          </button>
          <a
            href="/"
            className="px-4 py-2 border border-[var(--color-border)] rounded-lg text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            返回首页
          </a>
        </div>
      </div>
    </div>
  )
}
