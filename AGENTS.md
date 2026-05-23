# AGENTS.md — ChatPage

## 项目概述

ChatPage 是一个极简的 AI 客服机器人 SaaS 平台。用户粘贴网站 URL 或上传文档，系统自动训练 AI 客服 Agent，生成可嵌入网站的 JS Widget，全程 3 分钟内完成。

## 技术栈

- **前端**: Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- **后端**: Next.js API Routes + Supabase (PostgreSQL + Auth + Storage)
- **部署**: Vercel (前端) + Supabase Cloud (后端)
- **测试**: Vitest + Testing Library

## 目录结构

```
src/
  app/                    # Next.js App Router pages & API routes
    (auth)/login/         # 登录页
    (auth)/register/      # 注册页
    dashboard/            # 仪表盘（主页面）
    chat/[agentId]/       # 独立聊天页
    api/
      health/             # 健康检查
      auth/               # 认证回调
      agents/[id]/        # Agent CRUD
      chat/               # 对话 API
  components/
    auth/                 # 认证相关组件
    dashboard/            # 仪表盘区块组件
    chat/                 # 聊天 UI 组件
  lib/
    supabase/             # Supabase 客户端
    llm/                  # LLM 抽象层 (OpenAI/Anthropic/DeepSeek)
    rag/                  # RAG 检索逻辑 (PageIndex SDK + fallback)
    billing/              # 计费/额度逻辑
  types/                  # TypeScript 类型定义
tests/
  unit/                   # 单元测试
  integration/            # 集成测试
```

## 开发规范

1. **TDD**: 先写测试，后写实现。一个测试 → 一个实现 → 重复。
2. **每个模块必须伴随测试**：lib/ 下的每个模块必须有对应的 unit test。
3. **API Route 测试**：使用 Next.js 内置的测试模式或 mock request。
4. **数据库迁移**：使用 Supabase CLI migration，存放在 `supabase/migrations/`。
5. **环境变量**：所有环境变量必须在 `.env.local.example` 中记录。

## 设计系统

- **字体**: Geist Sans + Geist Mono（已配置）
- **颜色**: CSS Variables（`--color-bg: #FAFAFA`, `--color-surface: #FFFFFF`, `--color-text-primary: #18181B` 等）
- **间距**: 4px 基准（4/8/12/16/24/32/48/64）
- **圆角**: Widget 12px, 聊天窗口 16px, 消息气泡 12px, 按钮 8px
- **无卡片布局**：区块间 1px 分割线，section header 14px 大写

## 注意事项

- WebSocket 连接仅用于 Widget 的 SSE 流式响应
- 所有数据库查询必须通过 RLS 保护
- API Key 加密存储（不在日志中泄露）
