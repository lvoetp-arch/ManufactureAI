import type {
  RegisterRequest,
  LoginRequest,
  AuthResponse,
  QuoteRequest,
  QuoteResponse,
  OptionsResponse,
  RFQItem,
  APIError,
} from '@/types'

// ─── Config ──────────────────────────────────────────────────────────────────

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

// ─── Token helpers ───────────────────────────────────────────────────────────

export const TokenStorage = {
  get(): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem('manufacture_ai_token')
  },
  set(token: string): void {
    localStorage.setItem('manufacture_ai_token', token)
  },
  clear(): void {
    localStorage.removeItem('manufacture_ai_token')
    localStorage.removeItem('manufacture_ai_user')
  },
  setUser(user: AuthResponse['user']): void {
    localStorage.setItem('manufacture_ai_user', JSON.stringify(user))
  },
  getUser(): AuthResponse['user'] | null {
    if (typeof window === 'undefined') return null
    const raw = localStorage.getItem('manufacture_ai_user')
    try {
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  },
}

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  authenticated = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }

  if (authenticated) {
    const token = TokenStorage.get()
    if (!token) {
      throw new Error('UNAUTHENTICATED')
    }
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  })

  if (!res.ok) {
    let error: APIError
    try {
      error = await res.json()
    } catch {
      error = { detail: `HTTP ${res.status}: ${res.statusText}`, status: res.status }
    }
    throw error
  }

  return res.json() as Promise<T>
}

// ─── Auth endpoints ───────────────────────────────────────────────────────────

export const authAPI = {
  /**
   * POST /auth/register
   * Create a new user account.
   */
  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    TokenStorage.set(response.access_token)
    TokenStorage.setUser(response.user)
    return response
  },

  /**
   * POST /auth/login
   * Authenticate and receive a JWT token.
   */
  async login(data: LoginRequest): Promise<AuthResponse> {
    // FastAPI OAuth2 expects form data with username field
    const formData = new URLSearchParams()
    formData.append('username', data.email)
    formData.append('password', data.password)

    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    })

    if (!res.ok) {
      let error: APIError
      try {
        error = await res.json()
      } catch {
        error = { detail: `登入失敗 (${res.status})`, status: res.status }
      }
      throw error
    }

    const response: AuthResponse = await res.json()
    TokenStorage.set(response.access_token)
    TokenStorage.setUser(response.user)
    return response
  },

  /**
   * POST /auth/logout  (client-side only — clear token)
   */
  logout(): void {
    TokenStorage.clear()
  },

  /**
   * GET /auth/me
   * Verify token and fetch current user profile.
   */
  async me(): Promise<AuthResponse['user']> {
    return apiFetch<AuthResponse['user']>('/auth/me', {}, true)
  },
}

// ─── Options endpoint ─────────────────────────────────────────────────────────

export const optionsAPI = {
  /**
   * GET /api/options
   * Fetch all dropdown options (materials, processes, finishes).
   */
  async getAll(): Promise<OptionsResponse> {
    return apiFetch<OptionsResponse>('/api/options', {}, true)
  },
}

// ─── Quote endpoint ───────────────────────────────────────────────────────────

export const quoteAPI = {
  /**
   * POST /api/quote
   * Generate an AI-powered price quote.
   */
  async generate(data: QuoteRequest): Promise<QuoteResponse> {
    return apiFetch<QuoteResponse>(
      '/api/quote',
      {
        method: 'POST',
        body: JSON.stringify(data),
      },
      true
    )
  },
}

// ─── RFQ endpoints ────────────────────────────────────────────────────────────

export const rfqAPI = {
  /**
   * GET /api/rfq
   * List all RFQ items for the authenticated user.
   */
  async list(): Promise<RFQItem[]> {
    return apiFetch<RFQItem[]>('/api/rfq', {}, true)
  },
}
