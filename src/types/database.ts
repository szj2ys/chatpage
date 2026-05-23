export interface User {
  id: string
  email: string
  created_at: string
}

export interface Agent {
  id: string
  user_id: string
  name: string
  color: string
  llm_provider: string
  custom_api_key: string | null
  created_at: string
}

export type SourceStatus = 'pending' | 'processing' | 'success' | 'failed'
export type SourceType = 'url' | 'pdf' | 'txt' | 'markdown'

export interface Source {
  id: string
  agent_id: string
  user_id: string
  type: SourceType
  url: string | null
  file_name: string | null
  status: SourceStatus
  error_message: string | null
  created_at: string
}

export interface Conversation {
  id: string
  agent_id: string
  session_id: string
  created_at: string
}

export interface Message {
  id: string
  conversation_id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

export interface MessageCount {
  id: string
  user_id: string
  year_month: string // YYYY-MM
  count: number
  updated_at: string
}
