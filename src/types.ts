
export type LeadStatus = 'New' | 'Contacted' | 'Interested' | 'Negotiation' | 'Visitor' | 'Closed' | 'Lost'

export type LeadSource = 'facebook' | 'whatsapp' | 'Manual' | 'Imported' | 'Meta Ads'

export type InterestLevel = 'hot' | 'warm' | 'cold' | null

export type FollowUpRecurrence = 'once' | 'tomorrow' | '3days' | 'weekly'

export type MessageType = 'email' | 'whatsapp' | 'both'

// ── Follow-up (nested in Lead — mirrors backend followUp sub-document) ────────

export type FollowUpOverdueStatus = 'pending' | 'acknowledged' | 'rescheduled' | 'resolved'

export type FollowUpFilter = '' | 'active' | 'today' | 'overdue' | 'upcoming' | 'done' | 'none'

export interface FollowUp {
  date: string | null           // ISO string
  recurrence: FollowUpRecurrence | null
  message: string | null
  whatsappOptIn: boolean
  active: boolean
  overdueStatus?: FollowUpOverdueStatus
  resolvedAt?: string | null
}

// ── Main Lead Interface ───────────────────────────────────────────────────────

export interface Lead {
  id: string            // mapped from _id
  _id?: string          // raw from backend

  name: string          // mapped from fullName
  fullName?: string     // raw from backend

  email: string | null
  phone: string | null
  whatsapp: string | null   // same as phone (backend has no separate field)

  source: LeadSource
  status: LeadStatus
  interestLevel?: InterestLevel
  leadScore?: number
  scoreFactors?: string[]

  note: string | null   // mapped from message
  message?: string      // raw from backend

  assigned_to: string | null  // not in backend yet, kept for UI compatibility
  assigned_by: string | null   
  assignedAt?: string | null
  firstResponseAt?: string | null
  // Follow-up (flattened for UI convenience)
  followup_date: string | null    // mapped from followUp.date
  followup_note: string | null    // mapped from followUp.message
  followup_done: boolean          // true when followUp.active === false

  // Raw follow-up object (for schedule modal etc.)
  followUp?: FollowUp

  extraFields?: Record<string, any>
  rawData?: any

  assignedTo?: string | null   // 🆕 raw backend field
  created_at: string    // mapped from createdAt
  updated_at: string    // mapped from updatedAt
  createdAt?: string    // raw from backend
  updatedAt?: string    // raw from backend
}

// ── Lead Insert / Update ──────────────────────────────────────────────────────

export type LeadInsert = {
  name: string
  email?: string | null
  phone?: string | null
  whatsapp?: string | null
  source: LeadSource
  status: LeadStatus
  interestLevel?: InterestLevel
  note?: string | null
  assigned_to?: string | null
  assigned_by?: string | null
  followup_date?: string | null
  followup_note?: string | null
  followup_done?: boolean
  followup_recurrence?: FollowUpRecurrence
  followup_whatsappOptIn?: boolean
}

export type LeadUpdate = Partial<LeadInsert>

// ── Filters ───────────────────────────────────────────────────────────────────

export interface LeadFilters {
  search: string
  status: LeadStatus | ''
  source: LeadSource | ''
  interest?: 'hot' | 'warm' | 'cold' | ''
  followup?: FollowUpFilter
  sortBy?: 'recent' | 'score'
  dateFrom: string
  dateTo: string
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export interface LeadStats {
  total: number
  byStatus: Record<string, number>
  bySource: Record<string, number>
  thisMonth: number
  todayFollowups: number
  overdueFollowups: number
}

// ── Activity Log ──────────────────────────────────────────────────────────────

export interface Activity {
  _id: string
  userId: string
  adminId?: string
  text: string
  createdAt: string
  updatedAt: string
}

export type ActivityInsert = {
  userId: string
  adminId?: string
  text: string
}

// ── Admin / Auth ──────────────────────────────────────────────────────────────

export interface AuthCredentials {
  email: string
  password: string
}

export interface AuthResponse {
  token: string
  admin: {
    _id: string
    name: string
    email: string
  }
}

// ── Follow-up Schedule Payload (for POST /followup/leads/:id/follow-up) ───────

export interface FollowUpPayload {
  recurrence?: FollowUpRecurrence
  date?: string           // ISO string or yyyy-MM-dd
  message?: string
  whatsappOptIn?: boolean
}

// ── Send Message Payload ──────────────────────────────────────────────────────

export interface SendMessagePayload {
  messageType: MessageType
  message?: string
  adminEmail?: string
}

// ── Daily Report ──────────────────────────────────────────────────────────────

export interface DailyReport {
  date: string
  newLeads: Lead[]
  updatedLeads: Lead[]
  followups: Lead[]
}

// ── Reminder (from /admin/reminders) ─────────────────────────────────────────

export interface ReminderLead {
  _id: string
  fullName: string
  email: string | null
  phone: string | null
  status: string
  reminderCount: number
  lastReminderSent: string | null
  createdAt: string
}
export interface OverdueLead {
  _id: string
  fullName?: string
  phone?: string
  email?: string
  status?: string
  overdueLabel: string   // e.g. "2d overdue", "3h overdue"
  overdueMs: number      // milliseconds overdue (sorting ke liye)
  followUp?: {
    date?: string
    message?: string
    whatsappOptIn?: boolean
    overdueStatus?: 'pending' | 'acknowledged' | 'rescheduled' | 'resolved'
    acknowledgedAt?: string
    rescheduledAt?: string
    resolvedAt?: string
  }
}
export interface Assignee {
  _id: string
  name: string
}

// ── Project Knowledge Base Types ─────────────────────────────────────────────
export interface UnitType {
  type: string
  sizeSqft: string
  priceFrom: string
}

export interface ProjectFAQ {
  question: string
  answer: string
  keywords: string[]
}

export interface Project {
  _id: string
  name: string
  slug: string
  keywords: string[]
  summary: string
  location: string
  developer: string
  priceRange: string
  unitTypes: UnitType[]
  amenities: string[]
  possession: string
  reraNumber: string
  paymentPlan: string
  siteVisitInfo: string
  currentOffers: string
  doNotSay: string[]
  faqs: ProjectFAQ[]
  welcomeMessage?: string
  images?: string[]
  videos?: string[]
  map?: string
  brochure?: string
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

// ── Facebook Form Types ───────────────────────────────────────────────────────
export interface FbForm {
  _id: string
  formId: string
  name: string
  locale: string
  status: string
  projectId: Project | { _id: string; name: string; slug: string } | string | null
  suggestedProject: string | null
  lastSyncedAt?: string
  leadCount: number
  createdAt?: string
  updatedAt?: string
}

// ── Conversation Transcript Types ────────────────────────────────────────────
export interface ConversationMessage {
  _id?: string
  leadId: string
  phone: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export interface AiHealthResponse {
  success: boolean
  online: boolean
  queueLength: number
  message: string
  model?: string
  baseUrl?: string
  provider?: string
}

// ── AI Auto-Learning & Discovered Questions Types ────────────────────────────
export interface LearnedQuestion {
  _id: string
  projectId: { _id: string; name: string; slug: string; location?: string } | string
  question: string
  normalizedQuestion: string
  occurrences: number
  leadIds?: string[]
  exampleUserQueries: string[]
  suggestedAnswer?: string
  status: 'pending' | 'approved' | 'rejected'
  approvedAnswer?: string
  approvedAt?: string
  createdAt?: string
  updatedAt?: string
}


// ── SaaS Multi-Tenancy & Subscription Types ─────────────────────────────────
export interface PlanLimits {
  maxLeads: number;
  maxProjects: number;
  maxCampaigns: number;
  aiBotEnabled: boolean;
  fbIntegrationEnabled: boolean;
  customGoogleCalendar: boolean;
}

export interface Plan {
  _id: string;
  name: string;
  slug: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  features: string[];
  limits: PlanLimits;
  badge?: string | null;
  isPopular?: boolean;
  isActive: boolean;
  sortOrder: number;
  subscriberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TenantNotificationEmails {
  primaryEmail: string;
  secondaryEmail1?: string | null;
  secondaryEmail2?: string | null;
}

export interface TenantFacebookConfig {
  isConnected: boolean;
  pageId?: string | null;
  pageAccessTokenMasked?: string | null;
  hasAccessToken?: boolean;
  formIds?: string[];
  lastSyncAt?: string | null;
}

export interface TenantGoogleConfig {
  isConnected: boolean;
  connectedEmail?: string | null;
  lastSyncAt?: string | null;
}

export interface TenantSubscription {
  planId?: string | Plan | null;
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  startDate: string;
  expiresAt: string;
  status: 'active' | 'expired' | 'grace_period' | 'cancelled' | 'pending_payment';
  autoRenew: boolean;
  limits: PlanLimits;
  usage?: {
    leadsCount: number;
    projectsCount: number;
  };
}

export interface Tenant {
  _id: string;
  id?: string;
  name: string;
  ownerName: string;
  email: string;
  phone: string;
  status: 'active' | 'suspended' | 'pending_payment' | 'cancelled';
  isMaster: boolean;
  subscription: TenantSubscription;
  notificationEmails: TenantNotificationEmails;
  facebookConfig?: TenantFacebookConfig;
  googleConfig?: TenantGoogleConfig;
  leadCount?: number;
  userCount?: number;
  users?: { _id?: string; name: string; email: string; phone?: string; role: string; status: string; createdAt?: string }[];
  daysRemaining?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlatformUser {
  _id: string;
  id?: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'super_admin' | 'tenant_admin' | 'team_member' | 'admin';
  companyName?: string | null;
  tenantId?: {
    _id: string;
    name: string;
    status: string;
    email?: string;
    phone?: string;
    subscription?: TenantSubscription;
  } | string | null;
  status: 'active' | 'suspended' | 'pending_payment';
  createdAt?: string;
  updatedAt?: string;
}

export interface SubscriptionTransaction {
  _id: string;
  tenantId: any;
  userId: any;
  planId: any;
  planName?: string;
  gateway: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  amount: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly';
  status: 'pending' | 'success' | 'paid' | 'failed' | 'refunded';
  invoiceNumber: string;
  paidAt?: string;
  createdAt: string;
}

export interface UserSession {
  id: string;
  _id?: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'super_admin' | 'tenant_admin' | 'team_member' | 'admin';
  companyName?: string | null;
  tenantId?: string | null;
}
