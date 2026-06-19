# ChatPage 生产部署指南

## 前置条件

- Vercel 账号（免费版即可）
- Supabase 项目（免费版即可）
- OpenAI API Key（用于 embedding 和默认 LLM）

## 第 1 步：创建 Supabase 项目

1. 登录 [supabase.com](https://supabase.com)，创建新项目
2. 记录项目的 **Project URL** 和 **anon public key**（Settings → API）
3. 进入 SQL Editor，按顺序执行迁移文件：
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_vector_support.sql`
4. 进入 Storage，创建名为 `documents` 的 Bucket（设为 Private）

## 第 2 步：配置环境变量

在 Vercel 项目设置 → Environment Variables 中添加：

| 变量名 | 必需 | 说明 |
|--------|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | 是 | Supabase 项目 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 是 | Supabase anon public key |
| `OPENAI_API_KEY` | 否 | 默认平台 LLM Key（用户可在 Agent 中覆盖） |
| `NEXT_PUBLIC_APP_URL` | 否 | 生产域名，默认 `http://localhost:3000` |

## 第 3 步：部署到 Vercel

```bash
# 安装 Vercel CLI（如未安装）
npm i -g vercel

# 在项目根目录执行
vercel

# 首次会引导关联项目，后续部署：
vercel --prod
```

或直接在 Vercel Dashboard 中 Import Git 仓库，自动部署。

## 第 4 步：验证部署

1. 访问 `https://your-domain.vercel.app/api/health`，确认返回 `{"status":"ok"}`
2. 注册新账号，创建 Agent（粘贴 URL），确认 Source 处理成功
3. 在聊天页面发送消息，确认 AI 回复正常
4. 复制嵌入代码，在测试 HTML 页面中验证 Widget 加载

## 第 5 步：配置自定义域名（可选）

在 Vercel 项目 → Settings → Domains 中添加自定义域名，按提示配置 DNS。

添加域名后，更新 `NEXT_PUBLIC_APP_URL` 环境变量为新域名。

## 常见问题

**Q: Source 处理一直 pending？**
A: 检查 `OPENAI_API_KEY` 是否有效，Embedding API 需要 OpenAI 账户有额度。

**Q: Widget 在 CSP 严格的网站上不工作？**
A: 用户需在 CSP 中允许 `script-src` 包含 ChatPage 域名。

**Q: 健康检查返回 500？**
A: 检查 Supabase 环境变量是否正确配置。
