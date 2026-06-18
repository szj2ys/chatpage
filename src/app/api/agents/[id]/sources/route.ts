import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { canAddSource } from '@/lib/billing'
import { processSource } from '@/lib/rag/process'

interface Params {
  params: Promise<{ id: string }>
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { id: agentId } = await params
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 1. Verify agent ownership
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agentId)
      .eq('user_id', user.id)
      .single()

    if (agentError || !agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    // 2. Count existing sources
    const { data: sources, error: countError } = await supabase
      .from('sources')
      .select('id')
      .eq('agent_id', agentId)

    if (countError) {
      return NextResponse.json({ error: 'Database error counting sources' }, { status: 500 })
    }

    // 3. Fetch user plan
    const { data: profile } = await supabase
      .from('users')
      .select('plan')
      .eq('id', user.id)
      .single()

    const plan = profile?.plan || 'free'

    if (!canAddSource(plan, sources.length)) {
      return NextResponse.json({ error: 'Source limit reached for your plan' }, { status: 429 })
    }

    // 4. Parse request content based on Content-Type
    const contentType = req.headers.get('content-type') || ''
    let type: 'url' | 'pdf' | 'txt' | 'markdown' = 'url'
    let url: string | undefined
    let fileName: string | undefined
    let fileBuffer: Buffer | undefined

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      const file = formData.get('file') as File | null
      const typeParam = formData.get('type') as string | null

      if (!file) {
        return NextResponse.json({ error: 'File is required' }, { status: 400 })
      }

      const ext = file.name.split('.').pop()?.toLowerCase()
      if (ext === 'pdf') {
        type = 'pdf'
      } else if (ext === 'txt') {
        type = 'txt'
      } else if (ext === 'md' || ext === 'markdown') {
        type = 'markdown'
      } else {
        return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 })
      }

      fileName = file.name
      const arrayBuffer = await file.arrayBuffer()
      fileBuffer = Buffer.from(arrayBuffer)
    } else {
      const body = await req.json()
      type = body.type || 'url'
      url = body.url

      if (type === 'url' && (!url || !url.trim())) {
        return NextResponse.json({ error: 'url is required' }, { status: 400 })
      }
    }

    // 5. Upload to Supabase Storage if file
    let filePath: string | undefined
    if (fileBuffer && fileName) {
      filePath = `${user.id}/${agentId}/${crypto.randomUUID()}-${fileName}`
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, fileBuffer, {
          contentType: type === 'pdf' ? 'application/pdf' : 'text/plain',
          upsert: true,
        })

      if (uploadError) {
        return NextResponse.json({ error: 'Failed to upload document to storage' }, { status: 500 })
      }
    }

    // 6. Insert source record
    const insertPayload: any = {
      agent_id: agentId,
      user_id: user.id,
      type,
      status: 'pending',
    }

    if (type === 'url') {
      insertPayload.url = url
    } else {
      insertPayload.file_name = fileName
      insertPayload.url = filePath // store storage path in url field for processing download
    }

    const { data: newSource, error: insertError } = await supabase
      .from('sources')
      .insert(insertPayload)
      .select()
      .single()

    if (insertError || !newSource) {
      return NextResponse.json({ error: insertError?.message || 'Failed to create source' }, { status: 500 })
    }

    // 7. Kick off background processing
    processSource(newSource.id).catch((err) => {
      console.error(`Background processing failed for source ${newSource.id}:`, err)
    })

    return NextResponse.json(newSource)
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { id: agentId } = await params
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 1. Verify agent ownership
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agentId)
      .eq('user_id', user.id)
      .single()

    if (agentError || !agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    // 2. Fetch sources list
    const { data: sources, error } = await supabase
      .from('sources')
      .select('*')
      .eq('agent_id', agentId)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ sources })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal Server Error' }, { status: 500 })
  }
}
