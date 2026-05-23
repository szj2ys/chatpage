import { describe, it, expect, beforeEach } from 'vitest'

describe('Billing Module', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  describe('getCurrentMonth', () => {
    it('returns YYYY-MM format', async () => {
      const { getCurrentMonth } = await import('@/lib/billing')
      const month = getCurrentMonth()
      expect(month).toMatch(/^\d{4}-\d{2}$/)
    })

    it('returns current month', async () => {
      const { getCurrentMonth } = await import('@/lib/billing')
      const now = new Date()
      const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      expect(getCurrentMonth()).toBe(expected)
    })
  })

  describe('FREE_TIER_LIMITS', () => {
    it('has correct free tier limits', async () => {
      const { FREE_TIER_LIMITS } = await import('@/lib/billing')
      expect(FREE_TIER_LIMITS.messagesPerMonth).toBe(500)
      expect(FREE_TIER_LIMITS.maxAgents).toBe(1)
      expect(FREE_TIER_LIMITS.maxPages).toBe(20)
    })
  })

  describe('canCreateAgent', () => {
    it('allows agent creation under limit', async () => {
      const { canCreateAgent } = await import('@/lib/billing')
      expect(canCreateAgent('free', 0)).toBe(true)
    })

    it('blocks agent creation at limit for free users', async () => {
      const { canCreateAgent } = await import('@/lib/billing')
      expect(canCreateAgent('free', 1)).toBe(false)
    })

    it('always allows for pro users', async () => {
      const { canCreateAgent } = await import('@/lib/billing')
      expect(canCreateAgent('pro', 100)).toBe(true)
    })
  })

  describe('canAddSource', () => {
    it('allows source under limit', async () => {
      const { canAddSource } = await import('@/lib/billing')
      expect(canAddSource('free', 0)).toBe(true)
      expect(canAddSource('free', 19)).toBe(true)
    })

    it('blocks source at limit for free users', async () => {
      const { canAddSource } = await import('@/lib/billing')
      expect(canAddSource('free', 20)).toBe(false)
    })
  })
})
