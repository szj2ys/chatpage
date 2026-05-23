/**
 * RAG (Retrieval-Augmented Generation) module
 * Handles text extraction, chunking, and retrieval
 */

/**
 * Extract visible text from HTML, removing scripts, styles, and tags
 */
export function extractTextFromHtml(html: string): string {
  let text = html
  // Remove script tags and content
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '')
  // Remove style tags and content
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '')
  // Remove all HTML tags
  text = text.replace(/<[^>]+>/g, ' ')
  // Decode common HTML entities
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
  // Collapse whitespace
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
    // Try to break at a sentence boundary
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
 * Parse PDF buffer to text (placeholder — requires pdf-parse at runtime)
 */
export async function parsePdf(buffer: Buffer): Promise<string> {
  try {
    const { PDFParse } = await import('pdf-parse')
    const parser = new PDFParse({ data: new Uint8Array(buffer) })
    const data = await parser.getText()
    return data.text
  } catch {
    throw new Error('PDF parsing failed')
  }
}

/**
 * Build a system prompt with retrieved context
 */
export function buildPrompt(brandName: string, context: string, userMessage: string): string {
  return `你是 ${brandName} 的客服助手。根据以下参考资料回答用户问题。
如果资料中没有相关信息，回答"抱歉，这个问题我暂时无法回答，建议联系人工客服。"

参考资料:
${context}

用户问题: ${userMessage}`
}
