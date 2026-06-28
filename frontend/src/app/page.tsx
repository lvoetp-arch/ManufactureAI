'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { TokenStorage } from '@/lib/api'

export default function HomePage() {
  const router = useRouter()

  useEffect(() => {
    const token = TokenStorage.get()
    if (token) {
      router.replace('/dashboard')
    } else {
      router.replace('/landing')
    }
  }, [router])

  return (
    <div className="min-h-screen flex items-center justify-center bg-steel-50">
      <span className="spinner text-steel-400" />
    </div>
  )
}
