import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { track } from '@/lib/analytics'

export async function POST() {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Toggle the plan to 'pro'
    const { error } = await supabase
      .from('users')
      .update({ plan: 'pro' })
      .eq('id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    track('user_upgraded', { userId: user.id, plan: 'pro' })

    return NextResponse.json({ success: true, plan: 'pro' })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}
