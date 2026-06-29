import type {
  RegisterRequest,
  LoginRequest,
  AuthResponse,
  QuoteRequest,
  QuoteResponse,
  OptionsResponse,
  RFQItem,
  APIError,
  QuotaErrorDetail,
  Customer,
  CustomerCreate,
  Factory,
  FactoryCreate,
  Product,
  ProductCreate,
  ProductUpdate,
  SalesOrder,
  SalesOrderCreate,
  PurchaseOrder,
  PurchaseOrderCreate,
  Receivable,
  ReceivableCreate,
  Payable,
  PayableCreate,
  FinanceSummary,
  EmailSettings,
  EmailLog,
  RFQConfirm,
  StripeStatus,
  InquiryOrder,
  InquiryCreate,
  InquiryReply,
  QuoteRecord,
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
    if (!token) throw new Error('UNAUTHENTICATED')
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers })

  if (!res.ok) {
    let raw: unknown
    try { raw = await res.json() } catch { raw = null }

    const rawDetail = (raw as Record<string, unknown>)?.detail
    const detail = typeof rawDetail === 'string'
      ? rawDetail
      : rawDetail != null
        ? JSON.stringify(rawDetail)
        : `HTTP ${res.status}: ${res.statusText}`

    const error: APIError = { detail, status: res.status }
    throw error
  }

  return res.json() as Promise<T>
}

// ─── Auth endpoints ───────────────────────────────────────────────────────────

export const authAPI = {
  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    TokenStorage.set(response.access_token)
    TokenStorage.setUser(response.user)
    return response
  },

  async login(data: LoginRequest): Promise<AuthResponse> {
    const response = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: data.email, password: data.password }),
    })
    TokenStorage.set(response.access_token)
    TokenStorage.setUser(response.user)
    return response
  },

  logout(): void {
    TokenStorage.clear()
  },

  async me(): Promise<AuthResponse['user']> {
    return apiFetch<AuthResponse['user']>('/auth/me', {}, true)
  },
}

// ─── Options endpoint ─────────────────────────────────────────────────────────

export const optionsAPI = {
  async getMaterials(): Promise<OptionsResponse> {
    return apiFetch<OptionsResponse>('/api/options', {}, true)
  },
  async getByMaterial(materialId: number): Promise<OptionsResponse> {
    return apiFetch<OptionsResponse>(`/api/options?material_id=${materialId}`, {}, true)
  },
}

// ─── Quote endpoint ───────────────────────────────────────────────────────────

export interface QuotaExceededError {
  isQuotaExceeded: true
  used: number
  limit: number
}

export const quoteAPI = {
  async generate(
    data: QuoteRequest,
    drawing?: File,
    stepFile?: File,
    emailLogId?: string,
  ): Promise<QuoteResponse> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')

    const form = new FormData()
    form.append('product_name', data.product_name)
    form.append('material_id', String(data.material_id))
    form.append('process_ids', JSON.stringify(data.process_ids))
    form.append('finish_ids', JSON.stringify(data.finish_ids))
    form.append('quantity', String(data.quantity))
    if (data.length_mm)    form.append('length_mm',    String(data.length_mm))
    if (data.width_mm)     form.append('width_mm',     String(data.width_mm))
    if (data.height_mm)    form.append('height_mm',    String(data.height_mm))
    if (data.shape_factor) form.append('shape_factor', String(data.shape_factor))
    if (emailLogId)        form.append('email_log_id', emailLogId)
    if (drawing)           form.append('drawing',      drawing)
    if (stepFile)          form.append('step_file',    stepFile)

    const res = await fetch(`${BASE_URL}/api/quote`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })

    if (!res.ok) {
      let raw: unknown
      try { raw = await res.json() } catch { raw = null }

      if (res.status === 402) {
        const detail = (raw as Record<string, unknown>)?.detail as QuotaErrorDetail | undefined
        const quotaErr: QuotaExceededError = {
          isQuotaExceeded: true,
          used:  detail?.used  ?? 5,
          limit: detail?.limit ?? 5,
        }
        throw quotaErr
      }

      const rawDetail = (raw as Record<string, unknown>)?.detail
      const detail = typeof rawDetail === 'string'
        ? rawDetail
        : `報價失敗 (${res.status})`
      const error: APIError = { detail, status: res.status }
      throw error
    }
    return res.json()
  },

  async downloadPDF(quoteId: string): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    const res = await fetch(`${BASE_URL}/api/quotes/${quoteId}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('下載失敗')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Quote-${quoteId.slice(0, 8).toUpperCase()}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  },
}

// ─── RFQ endpoints ────────────────────────────────────────────────────────────

export const rfqAPI = {
  async list(): Promise<RFQItem[]> {
    return apiFetch<RFQItem[]>('/api/rfq', {}, true)
  },
  async getQuote(rfqId: string): Promise<{ id?: string; ai_output: string; unit_price: number; total_price: number } | null> {
    try {
      return apiFetch(`/api/rfq/${rfqId}/quote`, {}, true)
    } catch {
      return null
    }
  },
}

// ─── Customer endpoints ───────────────────────────────────────────────────────

export const customerAPI = {
  async list(): Promise<Customer[]> {
    return apiFetch<Customer[]>('/api/customers', {}, true)
  },
  async create(data: CustomerCreate): Promise<Customer> {
    return apiFetch<Customer>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async get(id: string): Promise<Customer> {
    return apiFetch<Customer>(`/api/customers/${id}`, {}, true)
  },
  async getRFQs(id: string): Promise<RFQItem[]> {
    return apiFetch<RFQItem[]>(`/api/customers/${id}/rfqs`, {}, true)
  },
  async delete(id: string): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    await fetch(`${BASE_URL}/api/customers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// ─── Factory endpoints ────────────────────────────────────────────────────────

export const factoryAPI = {
  async list(): Promise<Factory[]> {
    return apiFetch<Factory[]>('/api/factories', {}, true)
  },
  async create(data: FactoryCreate): Promise<Factory> {
    return apiFetch<Factory>('/api/factories', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async get(id: string): Promise<Factory> {
    return apiFetch<Factory>(`/api/factories/${id}`, {}, true)
  },
  async update(id: string, data: FactoryCreate): Promise<Factory> {
    return apiFetch<Factory>(`/api/factories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }, true)
  },
  async delete(id: string): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    await fetch(`${BASE_URL}/api/factories/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// ─── Product endpoints ────────────────────────────────────────────────────────

export const productAPI = {
  async list(): Promise<Product[]> {
    return apiFetch<Product[]>('/api/products', {}, true)
  },
  async create(data: ProductCreate): Promise<Product> {
    return apiFetch<Product>('/api/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async get(id: string): Promise<Product> {
    return apiFetch<Product>(`/api/products/${id}`, {}, true)
  },
  async update(id: string, data: ProductUpdate): Promise<Product> {
    return apiFetch<Product>(`/api/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }, true)
  },
  async delete(id: string): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    await fetch(`${BASE_URL}/api/products/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },
}

// ─── Order endpoints ──────────────────────────────────────────────────────────

export const orderAPI = {
  async list(): Promise<SalesOrder[]> {
    return apiFetch<SalesOrder[]>('/api/orders', {}, true)
  },
  async create(data: SalesOrderCreate): Promise<SalesOrder> {
    return apiFetch<SalesOrder>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async get(id: string): Promise<SalesOrder> {
    return apiFetch<SalesOrder>(`/api/orders/${id}`, {}, true)
  },
  async updateStatus(id: string, status: string): Promise<SalesOrder> {
    return apiFetch<SalesOrder>(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, true)
  },
}

// ─── Purchase endpoints ───────────────────────────────────────────────────────

export const purchaseAPI = {
  async list(): Promise<PurchaseOrder[]> {
    return apiFetch<PurchaseOrder[]>('/api/purchases', {}, true)
  },
  async create(data: PurchaseOrderCreate): Promise<PurchaseOrder> {
    return apiFetch<PurchaseOrder>('/api/purchases', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async get(id: string): Promise<PurchaseOrder> {
    return apiFetch<PurchaseOrder>(`/api/purchases/${id}`, {}, true)
  },
  async updateStatus(id: string, status: string): Promise<PurchaseOrder> {
    return apiFetch<PurchaseOrder>(`/api/purchases/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, true)
  },
  async downloadPDF(id: string): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    const res = await fetch(`${BASE_URL}/api/purchases/${id}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) throw new Error('下載失敗')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `PO-${id.slice(0, 8).toUpperCase()}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  },
}

// ─── Finance endpoints ────────────────────────────────────────────────────────

export const financeAPI = {
  async listReceivables(): Promise<Receivable[]> {
    return apiFetch<Receivable[]>('/api/finance/receivables', {}, true)
  },
  async createReceivable(data: ReceivableCreate): Promise<Receivable> {
    return apiFetch<Receivable>('/api/finance/receivables', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async updateReceivableStatus(id: string, status: string): Promise<Receivable> {
    return apiFetch<Receivable>(`/api/finance/receivables/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, true)
  },
  async listPayables(): Promise<Payable[]> {
    return apiFetch<Payable[]>('/api/finance/payables', {}, true)
  },
  async createPayable(data: PayableCreate): Promise<Payable> {
    return apiFetch<Payable>('/api/finance/payables', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },
  async updatePayableStatus(id: string, status: string): Promise<Payable> {
    return apiFetch<Payable>(`/api/finance/payables/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, true)
  },
  async getSummary(): Promise<FinanceSummary> {
    return apiFetch<FinanceSummary>('/api/finance/summary', {}, true)
  },
}

// ─── Email endpoints ──────────────────────────────────────────────────────────

// confirm 後端回傳的完整結構
export interface ConfirmLogResponse {
  message: string
  rfq_id: string
  email_log_id: string
  has_attachments: boolean
  parsed: {
    product_name?: string
    material?: string
    quantity?: number
    processes?: string
    length_mm?: number
    width_mm?: number
    height_mm?: number
    surface_finish?: string
  }
}

export const emailAPI = {
  async getSettings(): Promise<EmailSettings | null> {
    try {
      return await apiFetch<EmailSettings>('/api/email/settings', {}, true)
    } catch {
      return null
    }
  },

  async deleteSettings(): Promise<void> {
    const token = TokenStorage.get()
    if (!token) throw new Error('UNAUTHENTICATED')
    await fetch(`${BASE_URL}/api/email/settings`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  },

  getOAuthUrl(): string {
    const token = TokenStorage.get() || ''
    return `${BASE_URL}/auth/gmail?token=${token}`
  },

  async syncEmails(): Promise<{ new_emails: number; parsed: number; attachments: number; message: string }> {
    return apiFetch('/api/email/sync', { method: 'POST' }, true)
  },

  async getLogs(): Promise<EmailLog[]> {
    return apiFetch<EmailLog[]>('/api/email/logs', {}, true)
  },

  async confirmLog(logId: string, data: RFQConfirm): Promise<ConfirmLogResponse> {
    return apiFetch<ConfirmLogResponse>(`/api/email/logs/${logId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },

  async ignoreLog(logId: string): Promise<{ message: string }> {
    return apiFetch(`/api/email/logs/${logId}/ignore`, { method: 'POST' }, true)
  },
}

// ─── Stripe endpoints ─────────────────────────────────────────────────────────

export const stripeAPI = {
  async createCheckout(): Promise<{ url: string; session_id: string }> {
    return apiFetch<{ url: string; session_id: string }>(
      '/api/stripe/checkout',
      { method: 'POST' },
      true,
    )
  },

  async getStatus(): Promise<StripeStatus> {
    return apiFetch<StripeStatus>('/api/stripe/status', {}, true)
  },
}

// ─── NewebPay 藍新金流 endpoints ──────────────────────────────────────────────

export interface NewebpayCheckoutResponse {
  gateway_url: string
  merchant_id: string
  trade_info:  string
  trade_sha:   string
  version:     string
}

export const newebpayAPI = {
  async createCheckout(plan: 'monthly' | 'annual'): Promise<NewebpayCheckoutResponse> {
    return apiFetch<NewebpayCheckoutResponse>(
      '/api/payment/newebpay/checkout',
      { method: 'POST', body: JSON.stringify({ plan }) },
      true,
    )
  },

  async getStatus(): Promise<StripeStatus> {
    return apiFetch<StripeStatus>('/api/payment/newebpay/status', {}, true)
  },
}

// ─── Inquiry endpoints ────────────────────────────────────────────────────────

export const inquiryAPI = {
  async list(): Promise<InquiryOrder[]> {
    return apiFetch<InquiryOrder[]>('/api/inquiry', {}, true)
  },

  async get(id: string): Promise<InquiryOrder> {
    return apiFetch<InquiryOrder>(`/api/inquiry/${id}`, {}, true)
  },

  async create(data: InquiryCreate): Promise<InquiryOrder> {
    return apiFetch<InquiryOrder>('/api/inquiry', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true)
  },

  async send(id: string): Promise<InquiryOrder> {
    return apiFetch<InquiryOrder>(`/api/inquiry/${id}/send`, {
      method: 'PATCH',
    }, true)
  },

  async reply(id: string, data: InquiryReply): Promise<{ message: string; inquiry: InquiryOrder; quote_id: string }> {
    return apiFetch(`/api/inquiry/${id}/reply`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }, true)
  },

  async reject(id: string): Promise<InquiryOrder> {
    return apiFetch<InquiryOrder>(`/api/inquiry/${id}/reject`, {
      method: 'PATCH',
    }, true)
  },
}

// ─── Quotes endpoints ─────────────────────────────────────────────────────────

export const quotesAPI = {
  async get(id: string): Promise<QuoteRecord> {
    return apiFetch<QuoteRecord>(`/api/quotes/${id}`, {}, true)
  },

  async update(id: string, data: Partial<Pick<QuoteRecord, 'final_unit_price' | 'final_total_price' | 'notes'>>): Promise<QuoteRecord> {
    return apiFetch<QuoteRecord>(`/api/quotes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }, true)
  },
}
