import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { getCurrentMonth, FREE_TIER_LIMITS } from '@/lib/billing'

export async function GET() {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const month = getCurrentMonth()

    const [{ data: profile }, { data: msgCount }] = await Promise.all([
      supabase.from('users').select('plan').eq('id', user.id).single(),
      supabase.from('message_counts').select('count').eq('user_id', user.id).eq('year_month', month).single(),
    ])

    const plan = profile?.plan || 'free'
    const current = msgCount?.count || 0
    const limit = plan === 'pro' ? Infinity : FREE_TIER_LIMITS.messagesPerMonth

    return NextResponse.json({ current, limit, plan })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}
