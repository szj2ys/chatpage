import Link from 'next/link'
import { HeroUrlInput } from '@/components/hero-url-input'

export default function Home() {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--color-bg)]">
      {/* Nav */}
      <nav className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="text-base font-semibold text-[var(--color-text-primary)]">
            ChatPage
          </span>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              登录
            </Link>
            <Link
              href="/register"
              className="text-sm px-4 py-2 bg-[var(--color-accent)] text-white rounded-lg hover:opacity-90 transition-opacity"
            >
              免费试用
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero - left-aligned per design-taste-frontend anti-center bias */}
      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-6 pt-24 pb-16">
          <p className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
            AI 客服机器人
          </p>
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1] text-[var(--color-text-primary)] max-w-xl">
            你的网站，<br />3 分钟后就有 AI 客服
          </h1>
          <p className="mt-4 text-base text-[var(--color-text-secondary)] leading-relaxed max-w-md">
            粘贴你的网站 URL，ChatPage 自动抓取内容、训练 AI Agent，生成一行代码嵌入网站。
          </p>

          <div className="mt-8">
            <HeroUrlInput />
          </div>
          <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
            免费试用，无需信用卡
          </p>
        </section>

        <hr className="border-[var(--color-border)]" />

        {/* How it works - 3 steps */}
        <section className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-8">
            工作流程
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="text-sm font-mono text-[var(--color-text-secondary)] mb-2">01</div>
              <h3 className="text-base font-medium text-[var(--color-text-primary)] mb-1">
                粘贴 URL
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                输入你的网站地址，系统自动抓取全部页面内容
              </p>
            </div>
            <div>
              <div className="text-sm font-mono text-[var(--color-text-secondary)] mb-2">02</div>
              <h3 className="text-base font-medium text-[var(--color-text-primary)] mb-1">
                AI 自动训练
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                基于你的内容生成专属 AI 客服，理解你的产品和业务
              </p>
            </div>
            <div>
              <div className="text-sm font-mono text-[var(--color-text-secondary)] mb-2">03</div>
              <h3 className="text-base font-medium text-[var(--color-text-primary)] mb-1">
                嵌入网站
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                复制一行 JS 代码到你的网站，AI 客服立即上线
              </p>
            </div>
          </div>
        </section>

        <hr className="border-[var(--color-border)]" />

        {/* Widget preview - the "sizzle" feature per launch-marketing */}
        <section className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-8">
            效果预览
          </h2>
          <div className="flex flex-col md:flex-row items-start gap-12">
            <div className="flex-1">
              <h3 className="text-xl font-semibold text-[var(--color-text-primary)] mb-3">
                一个会说你品牌语言的 AI 客服
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mb-4 max-w-md">
                不是通用聊天机器人。ChatPage 学习你网站的真实内容，用你的产品知识回答客户问题。
              </p>
              <ul className="space-y-2">
                {[
                  '自动学习网站全部内容',
                  '支持中文 / 英文对话',
                  '流式响应，打字机效果',
                  '自定义主题色',
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]"
                  >
                    <span className="w-1 h-1 rounded-full bg-[var(--color-text-secondary)]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Widget mockup */}
            <div
              className="w-full max-w-sm border border-[var(--color-border)] rounded-2xl overflow-hidden bg-[var(--color-surface)] shrink-0 relative"
              style={{ height: 480 }}
            >
              <div
                className="h-12 flex items-center px-4"
                style={{ backgroundColor: '#18181B' }}
              >
                <span className="text-white text-sm font-medium">AI 客服</span>
              </div>
              <div className="p-4 space-y-3">
                <div className="max-w-[75%] px-3 py-2 rounded-xl text-sm bg-gray-100 text-gray-900 rounded-bl-sm">
                  你好！有什么可以帮你的？
                </div>
                <div className="max-w-[75%] ml-auto px-3 py-2 rounded-xl text-sm bg-gray-900 text-white rounded-br-sm">
                  你们的定价方案是什么？
                </div>
                <div className="max-w-[75%] px-3 py-2 rounded-xl text-sm bg-gray-100 text-gray-900 rounded-bl-sm">
                  我们提供三种方案：免费版支持 500 条消息/月，Pro 版 ¥199/月无限制，企业版按需定制。所有方案都支持自定义主题色和多语言。
                </div>
              </div>
              <div className="absolute bottom-0 left-0 right-0 border-t border-[var(--color-border)] p-3 flex gap-2 bg-[var(--color-surface)]">
                <div className="flex-1 border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm text-[var(--color-text-secondary)]">
                  输入消息...
                </div>
                <div
                  className="px-4 py-2 text-white rounded-lg text-sm"
                  style={{ backgroundColor: '#18181B' }}
                >
                  发送
                </div>
              </div>
            </div>
          </div>
        </section>

        <hr className="border-[var(--color-border)]" />

        {/* Pricing */}
        <section className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-xs uppercase tracking-wider text-[var(--color-text-secondary)] mb-8">
            定价
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { name: '免费版', price: '¥0', desc: '500 条消息/月，1 个 Agent' },
              { name: 'Pro', price: '¥199', desc: '无限制消息，5 个 Agent，自定义主题' },
              { name: '企业', price: '联系销售', desc: '无限 Agent，API 接入，专属支持' },
            ].map((plan) => (
              <div
                key={plan.name}
                className="border border-[var(--color-border)] rounded-lg p-6"
              >
                <h3 className="text-base font-medium text-[var(--color-text-primary)]">
                  {plan.name}
                </h3>
                <p className="text-2xl font-semibold text-[var(--color-text-primary)] mt-2">
                  {plan.price}
                </p>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2">
                  {plan.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="max-w-5xl mx-auto px-6 py-8 flex items-center justify-between">
          <span className="text-xs text-[var(--color-text-secondary)]">
            ChatPage
          </span>
          <span className="text-xs text-[var(--color-text-secondary)]">
            &copy; 2026
          </span>
        </div>
      </footer>
    </div>
  )
}
