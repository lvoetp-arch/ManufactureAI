'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { TokenStorage } from '@/lib/api'
import type { AuthResponse } from '@/types'

/**
 * useAuth — checks localStorage for a valid token.
 * If none found, redirects to /login.
 * Returns the user object once resolved.
 */
export function useAuth() {
  const router = useRouter()
  const [user, setUser] = useState<AuthResponse['user'] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = TokenStorage.get()
    const userData = TokenStorage.getUser()

    if (!token || !userData) {
      router.replace('/login')
      return
    }

    setUser(userData)
    setLoading(false)
  }, [router])

  return { user, loading }
}
