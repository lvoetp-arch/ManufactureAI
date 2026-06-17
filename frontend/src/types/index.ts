// ─── Auth ────────────────────────────────────────────────────────────────────

export interface RegisterRequest {
  email: string
  password: string
  full_name: string
  company_name?: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: {
    id: string
    email: string
    full_name: string
    company_name?: string
    role: string
  }
}

// ─── Quote ───────────────────────────────────────────────────────────────────

export interface QuoteRequest {
  part_name: string
  material: string
  process: string
  finish: string
  quantity: number
  description?: string
}

export interface QuoteBreakdown {
  material_cost: number
  process_cost: number
  finish_cost: number
  overhead: number
  profit_margin: number
}

export interface QuoteResponse {
  unit_price: number
  total_price: number
  currency: string
  breakdown: QuoteBreakdown
  lead_time_days: number
  ai_notes: string
  confidence_score: number
  alternatives?: QuoteAlternative[]
}

export interface QuoteAlternative {
  description: string
  unit_price: number
  savings_percent: number
}

// ─── Options ─────────────────────────────────────────────────────────────────

export interface OptionsResponse {
  materials: Option[]
  processes: Option[]
  finishes: Option[]
}

export interface Option {
  id: string
  name: string
  description?: string
  base_cost?: number
}

// ─── RFQ ─────────────────────────────────────────────────────────────────────

export interface RFQItem {
  id: string
  part_name: string
  material: string
  process: string
  quantity: number
  status: 'pending' | 'quoted' | 'accepted' | 'rejected'
  created_at: string
}

// ─── API Error ───────────────────────────────────────────────────────────────

export interface APIError {
  detail: string
  status?: number
}
