import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    return supabaseResponse
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        )
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        )
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // Protected routes: require auth (except the public chat page which is /chat/[agentId] - wait, is /chat/[agentId] protected?)
  // Actually, let's check: can a visitor open /chat/[agentId] directly? 
  // Let's keep it protected or public as intended. Typically, the direct chat page can be public too, but let's check what the PM feedback said:
  // "Bug 2: Middleware 阻止 Widget 访问 /api/chat" - it specifies "/api/chat". Let's check isProtectedRoute in middleware.ts:
  // const isProtectedRoute = pathname.startsWith('/dashboard') || pathname.startsWith('/chat/')
  // Wait, is /chat/[agentId] protected? In most apps, the standalone chat page is public so anyone can chat with the agent! 
  // But wait! Is there any requirement about /chat/[agentId] being protected or public? Let's check:
  // PM says: "Middleware 阻止 Widget 访问 /api/chat... 影响：当 Widget 嵌入在外部网站时，访问者（非 ChatPage 登录用户）的请求会被中间件拦截，返回 401。Widget 在任何外部网站上都无法工作。"
  // And also: "As a website visitor using the chat page (not widget), I want the same streaming chat experience, so that I have a consistent experience." (User Story 33)
  // Yes! A website visitor using the chat page (not widget) should be able to chat. This means /chat/[agentId] should also NOT require a ChatPage login!
  // Let's verify if /chat/[agentId] was protected. Yes: `pathname.startsWith('/chat/')` was in `isProtectedRoute`.
  // Wait, let's look at `pathname.startsWith('/chat/')`. Since it starts with `/chat/` it would redirect to `/login`.
  // But a visitor doesn't have an account! So they should be able to access `/chat/[agentId]` without login.
  // Wait, let's see if we should make `/chat/` public.
  // Let's see: `isProtectedRoute = pathname.startsWith('/dashboard')`. This is simple and perfect! `/dashboard` requires login, but `/chat/[agentId]` and `/api/chat` are public.
  // Let's look at the original code:
  // const isProtectedRoute = pathname.startsWith('/dashboard') || pathname.startsWith('/chat/')
  // const isProtectedApi = pathname.startsWith('/api/agents') || pathname.startsWith('/api/chat')
  // Yes, if we make `isProtectedRoute = pathname.startsWith('/dashboard')` and `isProtectedApi = pathname.startsWith('/api/agents')`, then both standalone chat page AND chat api become fully accessible to public visitors as intended!
  // Let's do that!

  const isProtectedRoute = pathname.startsWith('/dashboard')
  const isProtectedApi = pathname.startsWith('/api/agents')

  if ((isProtectedRoute || isProtectedApi) && !user) {
    if (isProtectedApi) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    return NextResponse.redirect(loginUrl)
  }

  // Redirect logged-in users away from auth pages
  const isAuthPage = pathname === '/login' || pathname === '/register'
  if (isAuthPage && user) {
    const dashboardUrl = request.nextUrl.clone()
    dashboardUrl.pathname = '/dashboard'
    return NextResponse.redirect(dashboardUrl)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
