export const FREE_TIER_LIMITS = {
  messagesPerMonth: 500,
  maxAgents: 1,
  maxPages: 20,
} as const

export function getCurrentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function canCreateAgent(plan: string, currentAgentCount: number): boolean {
  if (plan === 'pro') return true
  return currentAgentCount < FREE_TIER_LIMITS.maxAgents
}

export function canAddSource(plan: string, currentSourceCount: number): boolean {
  if (plan === 'pro') return true
  return currentSourceCount < FREE_TIER_LIMITS.maxPages
}

export function canSendMessage(plan: string, currentMessageCount: number): boolean {
  if (plan === 'pro') return true
  return currentMessageCount < FREE_TIER_LIMITS.messagesPerMonth
}
