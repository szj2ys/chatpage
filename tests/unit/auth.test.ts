import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Supabase client
const mockSignUp = vi.fn()
const mockSignIn = vi.fn()
const mockSignOut = vi.fn()
const mockGetUser = vi.fn()

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignIn,
      signOut: mockSignOut,
      getUser: mockGetUser,
    },
  },
}))

describe('Auth Module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('signUp', () => {
    it('calls Supabase signUp with email and password', async () => {
      mockSignUp.mockResolvedValue({ data: { user: { id: '123' } }, error: null })
      const { signUp } = await import('@/lib/auth')
      const result = await signUp('test@example.com', 'password123')
      expect(mockSignUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      })
      expect(result.user?.id).toBe('123')
    })

    it('throws on signUp error', async () => {
      mockSignUp.mockResolvedValue({ data: null, error: { message: 'Email taken' } })
      const { signUp } = await import('@/lib/auth')
      await expect(signUp('test@example.com', 'password123')).rejects.toThrow('Email taken')
    })
  })

  describe('signIn', () => {
    it('calls Supabase signInWithPassword', async () => {
      mockSignIn.mockResolvedValue({ data: { user: { id: '456' } }, error: null })
      const { signIn } = await import('@/lib/auth')
      const result = await signIn('test@example.com', 'password123')
      expect(mockSignIn).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      })
      expect(result.user?.id).toBe('456')
    })

    it('throws on invalid credentials', async () => {
      mockSignIn.mockResolvedValue({ data: null, error: { message: 'Invalid login' } })
      const { signIn } = await import('@/lib/auth')
      await expect(signIn('test@example.com', 'wrong')).rejects.toThrow('Invalid login')
    })
  })

  describe('signOut', () => {
    it('calls Supabase signOut', async () => {
      mockSignOut.mockResolvedValue({ error: null })
      const { signOut } = await import('@/lib/auth')
      await signOut()
      expect(mockSignOut).toHaveBeenCalled()
    })
  })
})
