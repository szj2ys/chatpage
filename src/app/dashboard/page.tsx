import { redirect } from 'next/navigation'
import { DashboardContent } from '@/components/dashboard-content'

export default async function DashboardPage() {
  let user: { id: string; email: string } | null = null

  try {
    const { createServerClient } = await import('@/lib/supabase/server')
    const supabase = await createServerClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      user = { id: data.user.id, email: data.user.email || '' }
    }
  } catch {
    // Supabase not configured, redirect to login
  }

  if (!user) {
    redirect('/login')
  }

  return <DashboardContent userId={user.id} />
}
