import { createServerClient } from '@/lib/supabase/server'
import { createEmbedding } from '@/lib/llm'
import { fetchUrlContent, extractTextFromHtml, chunkText, parsePdf } from '@/lib/rag'
import { track } from '@/lib/analytics'

const RETRY_DELAY_MS = 2000
const MAX_ATTEMPTS = 2

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Background processing pipeline for a source.
 * Fetches content → extracts text → chunks → embeds → stores in source_chunks.
 * Retries once on failure with a 2s delay.
 */
export async function processSource(sourceId: string): Promise<void> {
  let lastError: unknown = null
  const startTime = Date.now()

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await processSourceAttempt(sourceId)
      // Success — track and return
      const durationMs = Date.now() - startTime
      track('source_processed', { status: 'success', type: 'url', attempt, durationMs })
      return
    } catch (err) {
      lastError = err
      if (attempt < MAX_ATTEMPTS) {
        console.warn(`Source ${sourceId} attempt ${attempt} failed, retrying in ${RETRY_DELAY_MS}ms...`)
        await sleep(RETRY_DELAY_MS)
      }
    }
  }

  // All attempts exhausted — mark as failed
  const errorMessage = lastError instanceof Error ? lastError.message : 'Unknown processing error'
  const durationMs = Date.now() - startTime
  const supabase = await createServerClient()
  await supabase
    .from('sources')
    .update({
      status: 'failed',
      error_message: errorMessage,
    })
    .eq('id', sourceId)

  track('source_processed', { status: 'failed', type: 'url', durationMs })
  console.error(`Source processing failed for ${sourceId} after ${MAX_ATTEMPTS} attempts:`, errorMessage)
}

async function processSourceAttempt(sourceId: string): Promise<void> {
  const supabase = await createServerClient()

  // 1. Mark source as processing
  await supabase
    .from('sources')
    .update({ status: 'processing' })
    .eq('id', sourceId)

  // 2. Fetch the source record
  const { data: source, error: sourceError } = await supabase
    .from('sources')
    .select('*')
    .eq('id', sourceId)
    .single()

  if (sourceError || !source) {
    throw new Error('Source not found')
  }

  // 3. Fetch the agent to get user_id for API key resolution
  const { data: agent, error: agentError } = await supabase
    .from('agents')
    .select('id, user_id, custom_api_key')
    .eq('id', source.agent_id)
    .single()

  if (agentError || !agent) {
    throw new Error('Agent not found')
  }

  // 4. Resolve API key
  const apiKey = agent.custom_api_key || process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('No embedding API key configured')
  }

  // 5. Extract text based on source type
  let rawText: string

  if (source.type === 'url') {
    if (!source.url) throw new Error('URL source has no url field')
    rawText = await fetchUrlContent(source.url)
  } else if (source.type === 'pdf') {
    const filePath = source.url
    if (!filePath) throw new Error('PDF source has no file path')

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('documents')
      .download(filePath)

    if (downloadError || !fileData) {
      throw new Error('Failed to download PDF from storage')
    }

    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    rawText = await parsePdf(buffer)
  } else if (source.type === 'txt' || source.type === 'markdown') {
    const filePath = source.url
    if (!filePath) throw new Error('Text source has no file path')

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('documents')
      .download(filePath)

    if (downloadError || !fileData) {
      throw new Error('Failed to download text file from storage')
    }

    rawText = await fileData.text()
  } else {
    throw new Error(`Unsupported source type: ${source.type}`)
  }

  if (!rawText || !rawText.trim()) {
    throw new Error('Extracted text is empty')
  }

  // 6. Chunk the text
  const chunks = chunkText(rawText, 500, 50)
  if (chunks.length === 0) {
    throw new Error('No chunks produced from extracted text')
  }

  // 7. Embed and store each chunk
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]
    const embedding = await createEmbedding(chunk, apiKey)

    const { error: insertError } = await supabase
      .from('source_chunks')
      .insert({
        source_id: sourceId,
        agent_id: source.agent_id,
        content: chunk,
        embedding: JSON.stringify(embedding),
        chunk_index: i,
      })

    if (insertError) {
      console.error(`Failed to insert chunk ${i} for source ${sourceId}:`, insertError)
    }
  }

  // 8. Mark source as success
  await supabase
    .from('sources')
    .update({ status: 'success' })
    .eq('id', sourceId)
}
