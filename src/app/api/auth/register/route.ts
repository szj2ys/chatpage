import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { track } from '@/lib/analytics'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const { email, password } = await req.json()
    if (!email || !password) {
      return NextResponse.json({ error: '邮箱和密码必填' }, { status: 400 })
    }
    if (password.length < 6) {
      return NextResponse.json({ error: '密码至少6位' }, { status: 400 })
    }

    const supabase = await createServerClient()
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    track('user_registered')
    return NextResponse.json({ user: { id: data.user?.id, email: data.user?.email } })
  } catch {
    return NextResponse.json({ error: '注册失败' }, { status: 500 })
  }
}
