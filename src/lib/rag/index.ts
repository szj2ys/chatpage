/**
 * RAG (Retrieval-Augmented Generation) module
 * Handles text extraction, chunking, and retrieval
 */

/**
 * Extract visible text from HTML, removing scripts, styles, and tags
 */
export function extractTextFromHtml(html: string): string {
  let text = html
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '')
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '')
  text = text.replace(/<[^>]+>/g, ' ')
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
  text = text.replace(/\s+/g, ' ').trim()
  return text
}

/**
 * Split text into overlapping chunks for indexing
 */
export function chunkText(text: string, maxChunkSize: number = 500, overlap: number = 50): string[] {
  if (text.length <= maxChunkSize) return [text]

  const chunks: string[] = []
  let start = 0

  while (start < text.length) {
    let end = start + maxChunkSize
    if (end >= text.length) {
      chunks.push(text.slice(start))
      break
    }
    const slice = text.slice(start, end)
    const lastPeriod = slice.lastIndexOf('. ')
    const lastNewline = slice.lastIndexOf('\n')
    const breakPoint = Math.max(lastPeriod, lastNewline)
    if (breakPoint > maxChunkSize * 0.5) {
      end = start + breakPoint + 1
    }
    chunks.push(text.slice(start, end).trim())
    start = end - overlap
  }

  return chunks.filter((c) => c.length > 0)
}

/**
 * Fetch and extract text from a URL
 */
export async function fetchUrlContent(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'ChatPage-Bot/1.0',
    },
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) {
    throw new Error(`Failed to fetch URL: ${res.status} ${res.statusText}`)
  }
  const html = await res.text()
  return extractTextFromHtml(html)
}

/**
 * Parse PDF buffer to text using pdf-parse default export
 */
export async function parsePdf(buffer: Buffer): Promise<string> {
  try {
    const pdfModule = await import('pdf-parse') as any
    const pdf = pdfModule.default || pdfModule
    const data = await pdf(buffer)
    return data.text || ''
  } catch (err: unknown) {
    throw new Error(`PDF parsing failed: ${err instanceof Error ? err.message : 'Unknown error'}`)
  }
}

/**
 * Build a system prompt with retrieved context chunks.
 * Accepts an array of chunk texts instead of embedding the user message.
 */
export function buildPrompt(brandName: string, chunks: string[]): string {
  const contextText = chunks.length > 0
    ? chunks.map((chunk, index) => `[${index + 1}] ${chunk}`).join('\n\n')
    : '暂无知识库参考资料。'

  return `你是 ${brandName} 的智能客服助手。根据以下参考资料回答用户问题。
如果资料中没有相关信息，或者无法从中推导出来，请回答"抱歉，这个问题我暂时无法回答，建议联系人工客服。"
请用与用户提问相同的语言进行友好专业的解答。

参考资料:
${contextText}`
}
