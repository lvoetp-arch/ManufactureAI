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
  product_name: string
  material_id: number
  process_ids: number[]
  finish_ids: number[]
  quantity: number
  length_mm?: number
  width_mm?: number
  height_mm?: number
  shape_factor?: number
}

export interface QuoteAIOutput {
  quote_range: string
  process_risk: string
  suggestions: string
  drawing_analysis: string
}

export interface QuoteResponse {
  product_name: string
  material: string
  processes: string
  finishes: string
  quantity: number
  weight_g: number
  mat_cost: number
  estimated_cost: number
  unit_cost: number
  tooling_low: number
  tooling_high: number
  has_tooling: boolean
  difficulty: number
  cap_note: string
  ai_output: QuoteAIOutput
}

// ─── Options ─────────────────────────────────────────────────────────────────

export interface OptionsResponse {
  materials: MaterialOption[]
  processes?: ProcessOption[]
  finishes?: FinishOption[]
}

export interface MaterialOption {
  id: number
  name: string
}

export interface ProcessOption {
  id: number
  name: string
  type: string
}

export interface FinishOption {
  id: number
  name: string
  unit_cost: number
  min_charge: number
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
  product_name?: string
  part_name?: string
  material: string
  process?: string
  processes?: string
  quantity: number
  status: string
  unit_price?: number
  total_price?: number
  created_at: string
}

// ─── Customer ────────────────────────────────────────────────────────────────

export interface Customer {
  id: string
  user_id: string
  name: string
  country?: string
  contact_email?: string
  phone?: string
  created_at: string
}

export interface CustomerCreate {
  name: string
  country?: string
  contact_email?: string
  phone?: string
}

// ─── Factory ─────────────────────────────────────────────────────────────────

export interface Factory {
  id: string
  user_id: string
  name: string
  process_types?: string[]
  rating?: number
  contact?: string
  created_at: string
}

export interface FactoryCreate {
  name: string
  process_types?: string[]
  rating?: number
  contact?: string
}

// ─── Product ─────────────────────────────────────────────────────────────────

export interface Product {
  id: string
  user_id: string
  name: string
  material?: string
  unit?: string
  price?: number
  stock_qty: number
  created_at: string
}

export interface ProductCreate {
  name: string
  material?: string
  unit?: string
  price?: number
  stock_qty?: number
}

export interface ProductUpdate {
  name?: string
  material?: string
  unit?: string
  price?: number
  stock_qty?: number
}

// ─── Sales Order ─────────────────────────────────────────────────────────────

export type OrderStatus = '草稿' | '確認' | '出貨' | '完成'

export interface SalesOrderItem {
  id: string
  order_id: string
  product_id: string
  qty: number
  unit_price: number
  product_name?: string
}

export interface SalesOrderItemCreate {
  product_id: string
  qty: number
  unit_price: number
}

export interface SalesOrder {
  id: string
  user_id: string
  customer_id?: string
  customer_name?: string
  status: OrderStatus
  total_amount: number
  notes?: string
  items?: SalesOrderItem[]
  created_at: string
}

export interface SalesOrderCreate {
  customer_id?: string
  notes?: string
  items: SalesOrderItemCreate[]
}

// ─── Purchase Order ───────────────────────────────────────────────────────────

export type PurchaseStatus = '草稿' | '已送出' | '已收貨'

export interface PurchaseOrderItem {
  id: string
  po_id: string
  product_id: string
  qty: number
  unit_price: number
  product_name?: string
}

export interface PurchaseOrderItemCreate {
  product_id: string
  qty: number
  unit_price: number
}

export interface PurchaseOrder {
  id: string
  user_id: string
  factory_id?: string
  factory_name?: string
  status: PurchaseStatus
  total_amount: number
  notes?: string
  items?: PurchaseOrderItem[]
  created_at: string
}

export interface PurchaseOrderCreate {
  factory_id?: string
  notes?: string
  items: PurchaseOrderItemCreate[]
}

// ─── API Error ───────────────────────────────────────────────────────────────

export interface APIError {
  detail: string   // always string in client code; backend may send object, normalised in apiFetch
  status?: number
}

// ─── Finance (帳款管理) ───────────────────────────────────────────────────────────────────

export type ReceivableStatus = '未收' | '已收' | '逾期'
export type PayableStatus = '未付' | '已付' | '逾期'

export interface Receivable {
  id: string
  user_id: string
  order_id?: string
  customer_name?: string
  amount: number
  due_date?: string
  status: ReceivableStatus
  notes?: string
  created_at: string
}

export interface ReceivableCreate {
  order_id?: string
  amount: number
  due_date?: string
  notes?: string
}

export interface Payable {
  id: string
  user_id: string
  purchase_id?: string
  factory_name?: string
  amount: number
  due_date?: string
  status: PayableStatus
  notes?: string
  created_at: string
}

export interface PayableCreate {
  purchase_id?: string
  amount: number
  due_date?: string
  notes?: string
}

export interface FinanceSummary {
  receivable_total: number
  payable_total: number
  net_cashflow: number
  next30_income: number
  next30_expense: number
  overdue_receivable_count: number
  overdue_payable_count: number
  overdue_receivable_amount: number
  overdue_payable_amount: number
}

// ─── Email Settings ──────────────────────────────────────────────────────────────────────

export interface EmailSettings {
  id: string
  user_id: string
  email_address: string
  provider: string
  is_active: boolean
  created_at: string
}

export type EmailLogStatus = '收到' | '已清洗' | '已建RFQ' | '已忽略'

export interface ParsedRFQ {
  product_name?: string
  material?: string
  processes?: string
  quantity?: number
  surface_finish?: string
  dimensions?: string
  notes?: string
  length_mm?: number
  width_mm?: number
  height_mm?: number
  diameter_mm?: number
  volume_mm3?: number
  hole_count?: number
  tolerance_class?: string
  surface_roughness?: string
  complexity?: string
  drawing_analysis?: Record<string, unknown>
}

export interface AttachmentAnalysis {
  // STEP 分析
  dimensions_mm?: { length?: number; width?: number; height?: number; diameter?: number }
  volume_mm3?: number
  hole_count?: number
  parsed_by?: string
  // 圖紙分析
  part_type?: string
  material_hint?: string
  key_features?: string[]
  tolerance_class?: string
  surface_roughness?: string
  estimated_processes?: string[]
  complexity?: string
  notes?: string
  error?: string
  raw_analysis?: string
}

export interface EmailAttachment {
  filename: string
  type: 'image' | 'pdf' | 'step' | 'unknown'
  size: number
  url: string | null
  analysis: AttachmentAnalysis
}

export interface EmailLog {
  id: string
  user_id: string
  email_subject?: string
  email_from?: string
  email_date?: string
  raw_content?: string
  parsed_rfq?: ParsedRFQ
  gmail_msg_id?: string
  status: EmailLogStatus
  rfq_id?: string
  attachments?: EmailAttachment[]
  created_at: string
}

export interface RFQConfirm {
  product_name?: string
  material?: string
  processes?: string
  quantity?: number
  notes?: string
}

// ─── Stripe / Plan ───────────────────────────────────────────────────────────

export interface StripeStatus {
  plan: 'free' | 'pro'
  used: number
  limit: number | null
  remaining: number | null
  is_pro: boolean
}

// ─── Quota Error（後端 402 回傳的 detail object）───────────────────────────────

export interface QuotaErrorDetail {
  code: string
  message: string
  used: number
  limit: number
  plan: string
}

// ─── Inquiry Order（詢價單）─────────────────────────────────────────────────

export type InquiryStatus = '草稿' | '已送出' | '已簽回' | '已拒絕'

export interface InquiryOrder {
  id: string
  user_id: string
  rfq_id?: string
  factory_id?: string
  factory_name?: string
  product_name?: string
  status: InquiryStatus
  sent_at?: string
  replied_at?: string
  factory_price?: number
  notes?: string
  quote_id?: string
  created_at: string
}

export interface InquiryCreate {
  rfq_id: string
  factory_id?: string
  notes?: string
}

export interface InquiryReply {
  factory_price: number
  notes?: string
}

// ─── Quote Record（報價單記錄，含 locked 欄位）────────────────────────────────

export interface QuoteRecord {
  id: string
  user_id: string
  rfq_id?: string
  inquiry_order_id?: string
  locked: boolean
  unit_price: number
  total_price: number
  ai_output?: string
  final_unit_price?: number
  final_total_price?: number
  notes?: string
  created_at: string
}
