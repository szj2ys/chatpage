import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="w-full max-w-sm text-center">
        <p className="text-4xl font-semibold text-[var(--color-text-primary)] mb-2">404</p>
        <h2 className="text-lg font-medium text-[var(--color-text-primary)] mb-2">
          页面未找到
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          您访问的页面不存在或已被移除。
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 bg-[var(--color-text-primary)] text-white rounded-lg text-sm hover:opacity-90 transition-opacity"
        >
          返回首页
        </Link>
      </div>
    </div>
  )
}
