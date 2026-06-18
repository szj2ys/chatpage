# PRD: ChatPage MVP — From Skeleton to Functional Product

## Problem Statement

ChatPage promises "paste a URL, get an AI customer service bot in 3 minutes." Today, the project has a clean architectural skeleton — landing page, dashboard, chat UI, widget, Supabase schema, LLM abstraction — but the core product loop is broken: agents cannot be created, the RAG pipeline doesn't retrieve anything, the dashboard is disconnected from the API, and server-side auth silently fails. A user who signs up today gets a login screen that redirects them back to login. The product needs to become genuinely functional before any marketing or sales effort makes sense.

## Solution

Close the gap between the architectural skeleton and a working end-to-end flow: user registers → creates agent with URL → system crawls, extracts, embeds, and stores content → user tests chat → user gets embed code → widget works on their site. This is the "3-minute promise" and everything else follows from it.

## User Stories

### Authentication & Onboarding
1. As a new visitor, I want to paste my website URL on the landing page and be redirected to register with that URL pre-filled, so that I can start the setup immediately.
2. As a new user, I want to register with email and password, so that I can create an account.
3. As a registered user, I want to log in and be taken directly to the dashboard, so that I can manage my agents.
4. As a logged-in user, I want to log out, so that my session is cleared.
5. As a returning user, I want to stay logged in across browser sessions, so that I don't have to re-authenticate every time.
6. As a logged-in user, I want unauthenticated API requests to be rejected, so that my data is secure.

### Agent Management
7. As a logged-in user, I want to create an agent by pasting a URL, so that the system can learn from my website content.
8. As a logged-in user, I want to give my agent a name, so that it displays correctly in the widget.
9. As a logged-in user, I want to choose a theme color for my agent, so that the widget matches my brand.
10. As a logged-in user, I want to see a list of my agents on the dashboard, so that I can manage them.
11. As a logged-in user, I want to edit my agent's name and color, so that I can update its appearance.
12. As a logged-in user, I want to delete an agent, so that I can remove bots I no longer need.
13. As a free user, I want to be limited to 1 agent, so that the free tier has a clear boundary.
14. As a pro user, I want to create up to 5 agents, so that I can serve multiple websites.

### Knowledge Base (Sources)
15. As a logged-in user, I want the system to automatically crawl my website URL and extract text content, so that my agent learns from my site.
16. As a logged-in user, I want to upload a PDF document as a knowledge source, so that my agent can answer questions from my documentation.
17. As a logged-in user, I want to upload a TXT or Markdown file as a knowledge source, so that I can provide custom content.
18. As a logged-in user, I want to see the processing status of each source (pending → processing → success / failed), so that I know when my agent is ready.
19. As a logged-in user, I want to see an error message if source processing fails, so that I can troubleshoot.
20. As a logged-in user, I want to delete sources from my agent's knowledge base, so that I can remove outdated content.
21. As a logged-in user, I want to add additional URLs or documents to an existing agent, so that I can expand its knowledge.
22. As a free user, I want to be limited to 20 pages per agent, so that the free tier has a clear boundary.

### RAG (Retrieval-Augmented Generation)
23. As a website visitor using the widget, I want the agent to answer questions based on the crawled content, so that I get relevant, accurate answers.
24. As a website visitor, I want the agent to say "I don't know" when the answer isn't in the knowledge base, so that I don't get hallucinated responses.
25. As a website visitor, I want the agent to respond in the same language as my question, so that the conversation feels natural.
26. As a website visitor, I want responses to stream in with a typewriter effect, so that the experience feels fast and interactive.

### Chat Experience
27. As a website visitor, I want to open the chat widget by clicking the floating bubble, so that I can start a conversation.
28. As a website visitor, I want to close the chat widget, so that I can return to browsing.
29. As a website visitor, I want to send a message by pressing Enter, so that the interaction is efficient.
30. As a website visitor, I want to see a typing indicator while the agent is generating a response, so that I know it's working.
31. As a website visitor, I want to see my conversation history within a session, so that I can reference earlier messages.
32. As a website visitor, I want the widget to work on mobile devices, so that I can chat from my phone.
33. As a website visitor using the chat page (not widget), I want the same streaming chat experience, so that I have a consistent experience.

### Embedding & Distribution
34. As a logged-in user, I want to get a one-line script tag to embed the widget on my website, so that I can deploy it quickly.
35. As a logged-in user, I want to copy the embed code with a single click, so that deployment is frictionless.
36. As a logged-in user, I want to get a direct chat link for my agent, so that I can share it without embedding.
37. As a logged-in user, I want to see the embed code displayed after agent creation, so that I can deploy immediately.

### Billing & Usage
38. As a logged-in user, I want to see my current message usage on the dashboard, so that I know how much quota remains.
39. As a free user, I want to be limited to 500 messages per month across all my agents, so that the free tier has a clear boundary.
40. As a free user, I want to see a clear message when my monthly quota is exhausted, so that I understand why the bot stopped responding.
41. As a pro user, I want unlimited messages, so that high-traffic sites work without interruption.
42. As a logged-in user, I want message counts to update accurately, so that billing is correct.

### Conversation History
43. As a logged-in user, I want to see all conversations my agents have had, so that I can review customer interactions.
44. As a logged-in user, I want to see the full message thread of a specific conversation, so that I can understand the context.
45. As a logged-in user, I want conversations to be grouped by session, so that multi-turn exchanges are easy to follow.

### Dashboard Experience
46. As a logged-in user, I want to see a step indicator showing my progress (create agent → training → embed), so that I know what to do next.
47. As a logged-in user, I want a loading skeleton while the dashboard fetches data, so that the page feels responsive.
48. As a logged-in user, I want error states with retry options if API calls fail, so that I can recover without refreshing.
49. As a logged-in user, I want empty states with clear CTAs when I have no agents or conversations, so that I know what to do next.

### Widget Quality
50. As a website owner, I want the widget to not conflict with my site's CSS or JavaScript, so that embedding is safe.
51. As a website owner, I want the widget to support CSP-protected sites, so that security-conscious deployments work.
52. As a website visitor on mobile, I want the widget to be full-width on small screens, so that it's usable.
53. As a website owner, I want the widget to support a custom greeting message, so that the first message matches my brand voice.

## Implementation Decisions

### Module 1: Auth Middleware (cookie-based Supabase SSR)
- Replace `createServerClient()` in `lib/supabase/server.ts` to use `@supabase/ssr` with `cookies()` from `next/headers`
- Create `middleware.ts` at the project root to protect `/dashboard/*` and `/api/*` routes (except `/api/health` and `/api/auth/*`)
- The auth module (`lib/auth/index.ts`) remains client-side for login/register pages; server routes use the new server client
- Login page sets session cookie via Supabase SSR, redirect to `/dashboard`
- Register page creates user via Supabase Auth, trigger creates `public.users` profile row

### Module 2: Agent CRUD API
- `POST /api/agents` — create agent (name, color, llm_provider, initial URL)
- `GET /api/agents` — list user's agents
- `GET /api/agents/[id]` — get single agent with source count and embed code
- `PATCH /api/agents/[id]` — update agent fields
- `DELETE /api/agents/[id]` — delete agent and cascade sources/conversations
- All routes validate auth via `supabase.auth.getUser()` on the server client
- Enforce `canCreateAgent` billing check on POST
- Return embed code and chat link inline on GET single agent

### Module 3: Source Processing Pipeline
- `POST /api/agents/[id]/sources` — add source (URL or file upload)
- `GET /api/agents/[id]/sources` — list sources with status
- `DELETE /api/sources/[id]` — delete source and its embeddings
- URL source: async fetch → extractTextFromHtml → chunkText → embed → store in `source_chunks` table
- PDF source: upload to Supabase Storage → download buffer → parsePdf → chunk → embed → store
- TXT/MD source: upload to Supabase Storage → read text → chunk → embed → store
- Processing is async: source row starts as `pending`, moves to `processing`, then `success` or `failed`
- Use Supabase Edge Function or Next.js async route handler for processing (avoid blocking the request)

### Module 4: Vector Storage & RAG Retrieval
- New migration: enable `vector` extension in Supabase, create `source_chunks` table with `embedding vector(1536)` column
- New migration: create `match_chunks` PostgreSQL function for cosine similarity search
- Embedding model: OpenAI `text-embedding-3-small` (1536 dimensions)
- Retrieval: top-k (k=5) similarity search filtered by agent_id
- Inject retrieved chunks into `buildPrompt` as actual context text, not a placeholder string
- Store `source_id` reference on each chunk for traceability

### Module 5: Chat Service Fixes
- Fix `buildPrompt` to accept an array of retrieved chunk texts instead of a single context string
- Remove user message duplication (currently in both system prompt and user message)
- Fix `message_counts` upsert race condition: use SQL `UPDATE ... SET count = count + 1 WHERE ...` or RPC
- Create conversation only when needed (reuse existing open conversation for same session_id)
- Fix Anthropic SSE parsing to handle `content_block_delta` event structure

### Module 6: Dashboard Integration
- AgentCreator component calls `POST /api/agents` on submit, shows loading state
- Dashboard fetches agents from `GET /api/agents`, renders agent list
- After agent creation, redirect to agent detail page showing sources, embed code, and chat preview
- ChatPreview component wires to `POST /api/chat` for live testing
- Usage display reads from `GET /api/usage` (new endpoint returning message count for current month)
- Add skeleton loading, error boundary, and empty state components

### Module 7: Widget Improvements
- Add mobile responsiveness: on viewports < 400px, widget window goes full-width with margin
- Add `data-greeting` attribute support for custom first message
- Add `data-lang` attribute (default: `zh`) for UI text localization
- Reduce z-index from `2147483647` to `999999` to avoid overlay conflicts

### Schema Changes
- New table: `source_chunks` — `id`, `source_id` (FK), `agent_id` (FK), `content` (text), `embedding` (vector(1536)), `chunk_index` (int), `created_at`
- New function: `match_chunks(query_embedding vector(1536), match_agent_id uuid, match_count int)` — returns top-k chunks by cosine similarity
- New migration: `CREATE EXTENSION IF NOT EXISTS vector;`
- New table: `message_counts` — fix the upsert to use `count = EXCLUDED.count + message_counts.count` in the ON CONFLICT clause

### API Contracts
- `POST /api/agents` body: `{ name: string, color?: string, llm_provider?: string, url?: string }` → `{ id, name, color, embedCode, chatLink }`
- `GET /api/agents` → `{ agents: Array<{ id, name, color, sourceCount, createdAt }> }`
- `POST /api/agents/[id]/sources` body: `{ type: 'url', url: string }` or `FormData` with file → `{ id, status }`
- `GET /api/agents/[id]/sources` → `{ sources: Array<{ id, type, url, fileName, status, errorMessage }> }`
- `GET /api/usage` → `{ current: number, limit: number, plan: string }`

## Testing Decisions

### What makes a good test
- Tests encode business intent, not implementation details
- A test that doesn't fail when business logic changes is wrong
- Mock external boundaries (Supabase, LLM APIs, fetch), test internal logic
- API route tests mock Supabase client and verify request/response contracts

### Modules to test
1. **RAG Pipeline** (existing tests + new): `fetchUrlContent`, `parsePdf`, `buildPrompt` with real context, chunk embedding mock
2. **Agent CRUD API** (new): create, list, update, delete with auth validation
3. **Source Processing API** (new): add URL source, file upload, status transitions
4. **Chat API** (new): message handling, billing check, RAG retrieval integration
5. **Auth Middleware** (new): cookie-based auth flow, redirect behavior
6. **Billing Service** (existing + fix): message count atomic increment, plan limit enforcement
7. **Widget** (existing + new): mobile responsive behavior, greeting attribute
8. **Dashboard Components** (new): AgentCreator form submission, agent list rendering

### Prior art
- `tests/unit/llm.test.ts` — mock `fetch` and `ReadableStream` for LLM streaming
- `tests/unit/auth.test.ts` — mock Supabase client for auth operations
- `tests/unit/billing.test.ts` — pure function tests for billing logic
- `tests/unit/widget.test.ts` — extracted config parsing and SSE parsing logic
- `tests/unit/rag.test.ts` — HTML extraction and text chunking tests

## Out of Scope

- **Stripe/payment integration**: Pricing page remains static; billing is enforced at the message-count level only
- **User feedback collection** (thumbs up/down on responses): future iteration
- **Analytics/telemetry**: no event tracking in this MVP
- **Multi-language widget UI**: English/Chinese only via `data-lang`
- **Custom domain for chat links**: all links use the ChatPage domain
- **Rate limiting / abuse prevention**: basic message count limit only
- **Email notifications**: no email service integration
- **Admin panel**: no admin interface
- **Webhook/API integrations**: no third-party integrations
- **Pro plan Stripe checkout**: pro upgrade flow is manual or future scope
- **Agent customization beyond name/color**: no personality prompts, no custom greetings per agent (beyond widget `data-greeting`)
- **Sitemap crawling**: only single-page URL fetch, no recursive crawl

## Further Notes

### Critical path
The RAG pipeline is the highest-risk, highest-leverage module. Everything downstream (chat quality, user retention, marketing claims) depends on it working well. The recommended order is:
1. Auth middleware (unblocks all API work)
2. pgvector migration + source_chunks schema
3. Agent CRUD API
4. Source processing pipeline
5. RAG retrieval integration in Chat API
6. Dashboard UI wiring
7. Widget improvements
8. Test coverage

### Known bugs to fix during implementation
- `parsePdf` uses wrong import (`{ PDFParse }` should be `pdfParse` default export)
- `buildPrompt` embeds user message in system prompt AND as user message (doubles token cost)
- `message_counts` upsert has race condition (concurrent requests can both pass the limit check)
- Anthropic SSE parsing doesn't handle `content_block_delta` event type
- Widget `width: 360px` overflows on mobile viewports
- Dashboard `AgentCreator.onSubmit` does nothing (just `preventDefault`)

### Estimated effort
- Modules 1-5 (core backend): 2-3 weeks
- Modules 6-7 (frontend + widget): 1 week
- Module 8 (tests): 3-5 days
- Total to functional MVP: 4-5 weeks (single developer)
