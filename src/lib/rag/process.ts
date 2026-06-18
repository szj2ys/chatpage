import { createServerClient } from '@/lib/supabase/server'
import { createEmbedding } from '@/lib/llm'
import { fetchUrlContent, extractTextFromHtml, chunkText, parsePdf } from '@/lib/rag'

/**
 * Background processing pipeline for a source.
 * Fetches content → extracts text → chunks → embeds → stores in source_chunks.
 */
export async function processSource(sourceId: string): Promise<void> {
  const supabase = await createServerClient()

  // 1. Mark source as processing
  await supabase
    .from('sources')
    .update({ status: 'processing' })
    .eq('id', sourceId)

  try {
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
      // Download file from Supabase Storage
      const filePath = source.url // stored as storage path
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
      // Download file from Supabase Storage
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
        // Continue with remaining chunks rather than failing entirely
      }
    }

    // 8. Mark source as success
    await supabase
      .from('sources')
      .update({ status: 'success' })
      .eq('id', sourceId)

  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown processing error'

    // Mark source as failed with error message
    await supabase
      .from('sources')
      .update({
        status: 'failed',
        error_message: errorMessage,
      })
      .eq('id', sourceId)

    console.error(`Source processing failed for ${sourceId}:`, errorMessage)
  }
}
