import type {
  Lead,
  LeadInsert,
  LeadUpdate,
  LeadFilters,
  LeadStats,
  Activity,
  ActivityInsert,
  AuthCredentials,
  AuthResponse,
  FollowUpPayload,
  SendMessagePayload,
  DailyReport,
  ReminderLead,
  OverdueLead,
  Project,
  FbForm,
  ConversationMessage,
  AiHealthResponse,
  LearnedQuestion,
} from '@/types'

// ─── Base URL ────────────────────────────────────────────────────────────────
export const API_BASE = (import.meta.env.VITE_API_URL1 || '').replace(/\/+$/, '')

// ─── Auth Helpers ─────────────────────────────────────────────────────────────
export const SESSION_DURATION_MS = 24 * 60 * 60 * 1000 // 24 Hours

export function logout() {
  const token = localStorage.getItem('token')
  if (token) {
    fetch(`${API_BASE}/saas/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    }).catch(() => {})
  }
  localStorage.removeItem('token')
  localStorage.removeItem('refreshToken')
  localStorage.removeItem('user')
  localStorage.removeItem('tenant')
  localStorage.removeItem('adminName')
  localStorage.removeItem('login_time')
  localStorage.removeItem('google_connected')
  window.location.href = '/login'
}

export function isSessionExpired(): boolean {
  const token = localStorage.getItem('token')
  if (!token) return true
  const loginTimeStr = localStorage.getItem('login_time')
  if (!loginTimeStr) return true
  const loginTime = parseInt(loginTimeStr, 10)
  if (isNaN(loginTime)) return true
  return Date.now() - loginTime > SESSION_DURATION_MS
}

function getToken(): string {
  return localStorage.getItem('token') ?? ''
}

function authHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${getToken()}`,
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    logout()
    window.location.href = '/login'
    throw new Error('Unauthorized – redirecting to login')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Request failed: ${res.status}`)
  }
  return data as T
}

function mapStatus(s: string): Lead['status'] {
  const map: Record<string, Lead['status']> = {
    new:         'New',
    contacted:   'Contacted',
    interested:  'Interested',
    negotiation: 'Negotiation',
    visitor:     'Visitor',
    converted:   'Closed',
    closed:      'Closed',
    lost:        'Lost',
    New:         'New',
    Contacted:   'Contacted',
    Interested:  'Interested',
    Negotiation: 'Negotiation',
    Visitor:     'Visitor',
    Closed:      'Closed',
    Lost:        'Lost',
  }
  return map[s] ?? 'New'
}

function unmapStatus(s: string): string {
  const map: Record<string, string> = {
    New:         'new',
    Contacted:   'contacted',
    Interested:  'interested',
    Negotiation: 'negotiation',
    Visitor:     'visitor',
    Closed:      'closed',
    Lost:        'lost',
  }
  return map[s] ?? 'new'
}

export function mapLead(raw: any): Lead {
  const followUpRaw = raw.followUp

  let followup_date: string | null = null
  if (followUpRaw?.date) {
    try {
      const d = new Date(followUpRaw.date)
      if (!isNaN(d.getTime())) {
        followup_date = d.toISOString()
      }
    } catch {
      followup_date = null
    }
  }

  const followup_done =
    followUpRaw != null &&
    (followUpRaw.overdueStatus === 'resolved' ||
      (followUpRaw.active !== undefined && followUpRaw.active === false))

  return {
    id:       raw._id ?? raw.id ?? '',
    _id:      raw._id,

    name:     raw.fullName ?? raw.name ?? 'Unknown',
    fullName: raw.fullName,

    email:    raw.email  ?? null,
    phone:    raw.phone  ?? null,
    whatsapp: raw.phone  ?? null,

    source: raw.source ?? 'Manual',
    status: mapStatus(raw.status ?? 'new'),

    note:   raw.note ?? null,
    message: raw.message,

    assigned_to: raw.assignedTo ?? null,   // pehle wala
    assigned_by: raw.assignedBy ?? null, 
    assignedAt: raw.assignedAt ?? null,
    firstResponseAt: raw.firstResponseAt ?? null,
    interestLevel: raw.interestLevel ?? null,
    leadScore: typeof raw.leadScore === 'number' ? raw.leadScore : 0,
    scoreFactors: Array.isArray(raw.scoreFactors) ? raw.scoreFactors : [],

    followup_date,
    followup_note: followUpRaw?.message ?? null,
    followup_done,

    followUp: followUpRaw
      ? {
          date:          followUpRaw.date          ?? null,
          recurrence:    followUpRaw.recurrence    ?? null,
          message:       followUpRaw.message       ?? null,
          whatsappOptIn: followUpRaw.whatsappOptIn ?? false,
          active:        followUpRaw.active ?? Boolean(followUpRaw.date),
          overdueStatus: followUpRaw.overdueStatus ?? 'pending',
          resolvedAt:    followUpRaw.resolvedAt ?? null,
        }
      : undefined,

    extraFields: raw.extraFields,
    rawData:     raw.rawData,

    created_at: raw.createdAt ?? new Date().toISOString(),
    updated_at: raw.updatedAt ?? raw.createdAt ?? new Date().toISOString(),
    createdAt:  raw.createdAt,
    updatedAt:  raw.updatedAt,
  }
}

export async function adminLogin(creds: AuthCredentials): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/admin/login`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(creds),
  })
  const data = await handleResponse<any>(res)
  localStorage.setItem('token', data.token)
  localStorage.setItem('adminName', data.admin?.name ?? '')   // 🆕
  localStorage.setItem('login_time', Date.now().toString())
  return data
}

export async function adminSignup(
  payload: { name: string } & AuthCredentials
): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/admin/signup`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  })
  const data = await handleResponse<any>(res)
  if (data.token) localStorage.setItem('token', data.token)
  return data
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/admin/forgot-password`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ email }),
  })
  return handleResponse(res)
}

export async function resetPassword(payload: {
  currentPassword: string
  newPassword: string
}): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/admin/reset-password`, {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function getAdminProfile(): Promise<{
  _id: string
  name: string
  email: string
}> {
  const res = await fetch(`${API_BASE}/admin/me`, { headers: authHeaders() })
  return handleResponse(res)
}

export function adminLogout(): void {
  localStorage.removeItem('token')
  localStorage.removeItem('adminName')   // 🆕
}
export function getAdminName(): string {
  return localStorage.getItem('adminName') ?? ''
}
const PAGE_SIZE = 20

export async function createLead(lead: LeadInsert): Promise<Lead> {
  const body: any = {
    fullName: lead.name,
    email:    lead.email  ?? null,
    phone:    lead.phone  ?? null,
    source:   lead.source ?? 'Manual',
    status:   unmapStatus(lead.status),
    note:     lead.note   ?? null,
    assignedTo: lead.assigned_to ?? null,   // 🆕 kisko assign kiya
    assignedBy: lead.assigned_by ?? null,   // 🆕 kisne assign kiya
  }

  if (lead.interestLevel !== undefined) {
    body.interestLevel = lead.interestLevel
  }

  if (lead.followup_date) {
    body.followUp = {
      date:          lead.followup_date,
      message:       lead.followup_note        ?? null,
      recurrence:    lead.followup_recurrence  ?? 'once',
      whatsappOptIn: lead.followup_whatsappOptIn ?? false,
      active:        true,
    }
  }

  const res = await fetch(`${API_BASE}/leads/leads`, {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify(body),
  })
  if (!res.ok) {
    const errData = await res.json().catch(() => null)
    throw new Error(errData?.error || errData?.message || 'Failed to create lead')
  }

  const data = await res.json()

  return mapLead(data.data ?? data.lead ?? data)
}

export async function updateLead(id: string, updates: LeadUpdate): Promise<Lead> {
  const body: any = {}
  if (updates.name          !== undefined) body.fullName      = updates.name
  if (updates.email         !== undefined) body.email         = updates.email
  if (updates.phone         !== undefined) body.phone         = updates.phone
  if (updates.source        !== undefined) body.source        = updates.source
  if (updates.status        !== undefined) body.status        = unmapStatus(updates.status as Lead['status'])
  if (updates.interestLevel !== undefined) body.interestLevel = updates.interestLevel
  if (updates.note          !== undefined) body.note          = updates.note   // ✅ FIX — 'message' ki jagah 'note'
  if (updates.assigned_to   !== undefined) body.assignedTo    = updates.assigned_to
  if (updates.assigned_by   !== undefined) body.assignedBy    = updates.assigned_by

  const res = await fetch(`${API_BASE}/leads/leads/${id}`, {
    method:  'PUT',
    headers: authHeaders(),
    body:    JSON.stringify(body),
  })
  if (!res.ok) throw new Error('Failed to update lead')
  const data = await res.json()
  return mapLead(data.lead ?? data.data ?? data)
}

export async function updateLeadInterest(
  leadId: string,
  interestLevel: 'hot' | 'warm' | 'cold' | null
): Promise<any> {
  const res = await fetch(`${API_BASE}/lead-interest/${leadId}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ interestLevel }),
  })
  return handleResponse(res)
}

export async function deleteLead(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/leads/${id}`, {
    method:  'DELETE',
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to delete lead')
}

export async function restoreLead(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/leads/leads/${id}/restore`, {
    method:  'PATCH',
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to restore lead')
}

export async function bulkDeleteLeads(ids: string[]): Promise<void> {
  const res = await fetch(`${API_BASE}/leads/leads/bulk-delete`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify({ ids }),
  })
  if (!res.ok) throw new Error('Failed to bulk delete leads')
}

export async function bulkRestoreLeads(ids: string[]): Promise<void> {
  const res = await fetch(`${API_BASE}/leads/leads/bulk-restore`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify({ ids }),
  })
  if (!res.ok) throw new Error('Failed to bulk restore leads')
}

export async function fetchStats(): Promise<LeadStats> {
  try {
    const token = localStorage.getItem('token')
    if (!token) { window.location.href = '/login'; throw new Error('No auth token') }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }

    const res = await fetch(`${API_BASE}/admin/leads?page=1&limit=10`, { headers })
    if (res.status === 401) {
      logout()
      window.location.href = '/login'
      throw new Error('Unauthorized')
    }
    if (!res.ok) throw new Error('Failed to fetch stats')

    const raw = await res.json()

    const totalLeads = raw.totalLeads ?? 0

   let byStatus: Record<string, number> = {
  New:         raw.newLeadsCount   ?? 0,
  Contacted:   raw.contactedCount  ?? 0,
  Interested:  raw.interestedCount ?? 0,   
  Negotiation: raw.negotiationCount ?? 0,  
  Visitor:     raw.visitorCount     ?? 0,  
  Closed:      raw.convertedCount  ?? 0,
  Lost:        raw.lostCount       ?? 0,
}

    let finalTotal = totalLeads
    let bySource: Record<string, number> = {}
    try {
      const summaryRes = await fetch(`${API_BASE}/admin/stats/summary`, { headers })
      if (summaryRes.ok) {
        const summary = await summaryRes.json()
        if (typeof summary.total === 'number') finalTotal = summary.total
        if (summary.byStatus) byStatus = summary.byStatus
        if (summary.bySource) bySource = summary.bySource
      }
    } catch { /* fallback to old byStatus above */ }

    if (Object.keys(bySource).length === 0) {
      try {
        const srcRes = await fetch(`${API_BASE}/admin/leads?page=1&limit=100`, { headers })
        if (srcRes.ok) {
          const srcData = await srcRes.json()
          const allLeads: any[] = srcData.leads ?? []
          for (const lead of allLeads) {
            const src = lead.source ?? 'Manual'
            bySource[src] = (bySource[src] ?? 0) + 1
          }
        }
      } catch { }
    }

    let todayFollowups   = 0
    let overdueFollowups = 0
    try {
      const [dueRes, overdueRes] = await Promise.all([
        fetch(`${API_BASE}/followup/due`,     { headers }),
        fetch(`${API_BASE}/followup/overdue`, { headers }),
      ])
      if (dueRes.ok)     todayFollowups   = ((await dueRes.json()).data    ?? []).length
      if (overdueRes.ok) overdueFollowups = ((await overdueRes.json()).data ?? []).length
    } catch { }

    return {
      total:            finalTotal,
      byStatus,
      bySource,
      thisMonth:        finalTotal,
      todayFollowups,
      overdueFollowups,
    }
  } catch (error) {
    console.error('fetchStats error:', error)
    return { total: 0, byStatus: {}, bySource: {}, thisMonth: 0, todayFollowups: 0, overdueFollowups: 0 }
  }
}

export async function fetchFollowups(
  filter: 'today' | 'overdue' | 'upcoming' | 'all'
): Promise<Lead[]> {
  const endpointMap: Record<typeof filter, string> = {
    today:    '/followup/due',
    overdue:  '/followup/overdue',
    upcoming: '/followup/upcoming',
    all:      '/followup/',
  }

  const res = await fetch(`${API_BASE}${endpointMap[filter]}`, {
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to fetch followups')

  const raw = await res.json()
  const list: any[] = raw.data ?? raw ?? []
  return list.map(mapLead)
}

// ✅ FIX — pehle DELETE /follow-up (cancelFollowUp) hit ho raha tha, jo follow-up
// ko cancel/clear karta hai, resolve nahi. Ab PATCH /resolve (resolveFollowUp) hit
// hoga — jo active:false + overdueStatus:"resolved" set karta hai aur FollowUpLog banata hai.
export async function markFollowupDone(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/followup/leads/${id}/resolve`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify({}),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? err.error ?? `Failed to mark follow-up done (${res.status})`)
  }
}

export async function acknowledgeFollowUp(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/followup/leads/${id}/acknowledge`, {
    method:  'PATCH',
    headers: authHeaders(),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `Acknowledge failed (${res.status})`)
  }
}

/** PATCH /followup/leads/:id/resolve — done, log bhi banega */
export async function resolveFollowUp(
  id: string,
  payload: { note?: string; type?: 'whatsapp' | 'email' | 'both' }
): Promise<void> {
  const res = await fetch(`${API_BASE}/followup/leads/${id}/resolve`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify({ note: payload.note, type: payload.type ?? 'whatsapp' }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `Resolve failed (${res.status})`)
  }
}

/** PATCH /followup/leads/:id/reschedule — kal ke liye */
export async function rescheduleFollowUp(
  id: string,
  newDate?: string
): Promise<void> {
  const res = await fetch(`${API_BASE}/followup/leads/${id}/reschedule`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify(newDate ? { newDate } : {}),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `Reschedule failed (${res.status})`)
  }
}

export async function fetchOverdueFollowUps(): Promise<OverdueLead[]> {
  const res = await fetch(`${API_BASE}/followup/overdue`, {
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to fetch overdue follow-ups')
  const data = await res.json()
  return data.data ?? []
}

/** GET /followup/stats — overdue/upcoming/resolved counts */
export async function fetchFollowUpStats(): Promise<{
  overdue: number
  upcoming: number
  resolved: number
}> {
  const res = await fetch(`${API_BASE}/followup/stats`, {
    headers: authHeaders(),
  })
  if (!res.ok) return { overdue: 0, upcoming: 0, resolved: 0 }
  const data = await res.json()
  return data.data ?? { overdue: 0, upcoming: 0, resolved: 0 }
}

export async function fetchActivities(
  userId: string,
  opts?: { startDate?: string; endDate?: string }
): Promise<Activity[]> {
  const q = new URLSearchParams()
  if (opts?.startDate) q.set('startDate', opts.startDate)
  if (opts?.endDate)   q.set('endDate',   opts.endDate)

  const res = await fetch(`${API_BASE}/activities/${userId}?${q}`, {
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to fetch activities')
  return res.json()
}

export async function addActivity(payload: ActivityInsert): Promise<Activity> {
  const res = await fetch(`${API_BASE}/activities`, {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify(payload),
  })
  if (!res.ok) throw new Error('Failed to add activity')
  return res.json()
}

export async function updateActivity(id: string, text: string): Promise<Activity> {
  const res = await fetch(`${API_BASE}/activities/${id}`, {
    method:  'PUT',
    headers: authHeaders(),
    body:    JSON.stringify({ text }),
  })
  if (!res.ok) throw new Error('Failed to update activity')
  return res.json()
}

export async function deleteActivity(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/activities/${id}`, {
    method:  'DELETE',
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to delete activity')
}

export async function sendMessage(
  leadId: string,
  payload: SendMessagePayload
): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`${API_BASE}/messages/${leadId}/send-message`, {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function fetchReminderLeads(): Promise<ReminderLead[]> {
  const res = await fetch(`${API_BASE}/admin/reminders`, { headers: authHeaders() })
  if (!res.ok) throw new Error('Failed to fetch reminders')
  const data = await res.json()
  return data.leads ?? data ?? []
}

export async function fetchReminderCount(): Promise<number> {
  const res = await fetch(`${API_BASE}/admin/reminders/count`, {
    headers: authHeaders(),
  })
  if (!res.ok) return 0
  const data = await res.json()

  return data.pendingReminders ?? data.count ?? 0
}

export async function markAsContacted(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/reminders/contacted/${id}`, {
    method:  'PUT',
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error('Failed to mark as contacted')
}

export async function fetchPipeline(): Promise<Lead[]> {
  try {
    const firstRes = await fetch(`${API_BASE}/admin/leads?page=1&limit=10`, {
      headers: authHeaders(),
    })
    if (!firstRes.ok) throw new Error('admin leads failed')

    const firstData = await firstRes.json()
    const total: number = firstData.totalLeads ?? 0
    const totalPages = Math.ceil(total / 10)

    if (totalPages <= 1) {
      const leads = firstData.leads ?? []
      return leads.map(mapLead)
    }

    const pageNums = Array.from({ length: totalPages - 1 }, (_, i) => i + 2)
    const responses = await Promise.all(
      pageNums.map(p =>
        fetch(`${API_BASE}/admin/leads?page=${p}&limit=10`, {
          headers: authHeaders(),
        }).then(r => r.json())
      )
    )

    const allLeads = [
      ...(firstData.leads ?? []),
      ...responses.flatMap(r => r.leads ?? []),
    ]

    return allLeads.map(mapLead)
  } catch {
    const res = await fetch(`${API_BASE}/leads/leads?page=1&limit=100`, {
      headers: authHeaders(),
    })
    if (!res.ok) throw new Error('Failed to fetch pipeline')
    const raw = await res.json()
    const leads: any[] = Array.isArray(raw) ? raw : raw.data ?? []
    return leads.map(mapLead)
  }
}

export async function fetchDailyReport(date: string): Promise<DailyReport> {
  const allLeads = await fetchPipeline()

  const dateLeads = allLeads.filter(
    l => l.created_at?.startsWith(date)
  )

  return {
    date,
    newLeads:     dateLeads.filter(l => l.status === 'New'),
    updatedLeads: dateLeads.filter(l => l.status !== 'New'),
    followups:    dateLeads.filter(l => l.followup_date?.startsWith(date)),
  }
}

export async function importLeadsFile(
  file: File
): Promise<{ success: boolean; message?: string; error?: string }> {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_BASE}/admin/import-leads`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body:    formData,
  })

  const data = await res.json().catch(() => null)

  if (res.ok) {
    return {
      success: true,
      message: data?.message ?? `Imported ${data?.total ?? 0} leads successfully`,
    }
  }
  return {
    success: false,
    error: data?.error ?? 'Upload failed',
  }
}

export async function downloadLeads(filter: string, format: string) {
  const token = localStorage.getItem('token') ?? ''

  const status = filter !== 'all'
    ? `&status=${filter.toLowerCase()}`
    : ''

  const url = `${API_BASE}/admin/leads/export?format=${format}${status}`

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error('Download failed')
  }

  const blob = await res.blob()

  const link = document.createElement('a')
  link.href = window.URL.createObjectURL(blob)
  link.download = `leads-${filter}-${Date.now()}.${format}`

  document.body.appendChild(link)
  link.click()
  link.remove()
}

export async function exportLeads(params: {
  format: 'xlsx' | 'csv'
  status: string
}) {
  const token = localStorage.getItem('token')
  if (!token) { window.location.href = '/login'; return }

  const query = new URLSearchParams({
    format: params.format,
    status: params.status || 'all',
  })

  const res = await fetch(`${API_BASE}/admin/leads/export?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (!res.ok) throw new Error('Export failed')

  const blob = await res.blob()
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `leads-${params.status || 'all'}.${params.format}`
  a.click()
  URL.revokeObjectURL(url)
}

export async function fetchLeads(
  filters: LeadFilters,
  page: number
): Promise<{ data: Lead[]; count: number }> {
  const params = new URLSearchParams()

  params.set('page',  String(page))
  params.set('limit', '20')

  if (filters.search?.trim())   params.set('search',   filters.search.trim())
  if (filters.status?.trim())   params.set('status',   filters.status.trim().toLowerCase())
  if (filters.source?.trim())   params.set('source',   filters.source.trim())
  if (filters.dateFrom?.trim()) params.set('dateFrom', filters.dateFrom.trim())
  if (filters.dateTo?.trim())   params.set('dateTo',   filters.dateTo.trim())
  if (filters.interest?.trim()) params.set('interest', filters.interest.trim().toLowerCase())
  if (filters.followup?.trim()) params.set('followupFilter', filters.followup.trim().toLowerCase())
  if (filters.sortBy === 'score') params.set('sortBy', 'score')

  const res = await fetch(`${API_BASE}/admin/leads?${params.toString()}`, {
    headers: authHeaders(),
  })

  if (res.status === 401) {
    logout()
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.message ?? `Failed to fetch leads (${res.status})`)
  }

  const raw = await res.json()

  const list: any[]  = raw.leads ?? []
  const count: number = raw.totalLeads ?? list.length

  return {
    data:  list.map(mapLead),
    count,
  }
}

/**
 * Correct endpoint: POST /followup/leads/:id/follow-up
 * whatsappOptIn hardcoded false rakha gaya hai — UI se ye option hata diya gaya hai.
 */
export async function scheduleFollowUp(
  id: string,
  payload: FollowUpPayload
): Promise<void> {
  const body: Record<string, unknown> = {
    active: true,
    whatsappOptIn: false,
  }
  if (payload.date)       body.date       = payload.date
  if (payload.message)    body.message    = payload.message
  if (payload.recurrence) body.recurrence = payload.recurrence

  const res = await fetch(`${API_BASE}/followup/leads/${id}/follow-up`, {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify(body),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `Follow-up scheduling failed (${res.status})`)
  }
}

export async function downloadMonthlyReport(month: number, year: number) {
  const token = localStorage.getItem('token') ?? ''
  const res = await fetch(`${API_BASE}/admin/leads/monthly-report?month=${month}&year=${year}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to download monthly report')

  const blob = await res.blob()
  const url  = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href  = url
  link.download = `monthly-report-${month}-${year}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export async function forgotPasswordRequest(email: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/admin/forgot-password`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ email }),
  })
  return handleResponse(res)
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/admin/reset-password-token`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ token, newPassword }),
  })
  return handleResponse(res)
}


export interface Assignee {
  _id: string
  name: string
  isActive?: boolean
  projectIds?: string[]
  minBudgetLakhs?: number | null
  maxBudgetLakhs?: number | null
}

export interface AgentPerformanceRow {
  name: string
  isActive: boolean
  totalAssigned: number
  contacted: number
  interested: number
  visitors: number
  closed: number
  lost: number
  hotLeads: number
  conversionRate: number
  avgResponseMinutes: number | null
  avgLeadScore: number
}

export async function fetchAssignees(): Promise<Assignee[]> {
  const res = await fetch(`${API_BASE}/assignees`, { headers: authHeaders() })
  if (!res.ok) return []
  const data = await res.json()
  return data.data ?? []
}

export async function createAssignee(name: string): Promise<Assignee> {
  const res = await fetch(`${API_BASE}/assignees`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw new Error('Failed to save name')
  const data = await res.json()
  return data.data
}

export async function updateAssigneeRules(
  id: string,
  payload: Partial<Pick<Assignee, 'isActive' | 'projectIds' | 'minBudgetLakhs' | 'maxBudgetLakhs'>>
): Promise<Assignee> {
  const res = await fetch(`${API_BASE}/assignees/${id}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  const data = await handleResponse<{ success: boolean; data: Assignee }>(res)
  return data.data
}

export async function fetchAgentPerformance(): Promise<AgentPerformanceRow[]> {
  const res = await fetch(`${API_BASE}/assignees/performance`, { headers: authHeaders() })
  const data = await handleResponse<{ success: boolean; data: AgentPerformanceRow[] }>(res)
  return data.data ?? []
}


// Paste into your real api.ts, alongside your other additions.

export interface BaileysStatus {
  status: 'connecting' | 'open' | 'close'
  qr: string | null // data URL, present only while status is 'connecting' and unscanned
}

export async function fetchBaileysStatus(): Promise<BaileysStatus> {
  const res = await fetch(`${API_BASE}/baileys/status`, { headers: authHeaders() })
  return handleResponse<BaileysStatus>(res)
}

export async function resetBaileysSession(): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/baileys/reset`, { method: 'POST', headers: authHeaders() })
  return handleResponse<{ success: boolean; message: string }>(res)
}

export async function uploadTemplateImage(file: File): Promise<{ url: string; relativeUrl: string; filename: string }> {
  const formData = new FormData()
  formData.append('image', file)
  const token = localStorage.getItem('token') ?? ''
  const headers: HeadersInit = {}
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(`${API_BASE}/templates/upload`, {
    method: 'POST',
    headers,
    body: formData,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => null)
    throw new Error(err?.message || 'Failed to upload image')
  }
  return res.json()
}

export interface SimpleTemplate {
  _id: string
  name: string
  label: string
  bodyText: string
  variables: string[]
  header?: string | null
  imageUrl?: string | null
  footer?: string | null
  type?: 'text' | 'advertise'
  options?: string[]
  createdAt: string
}

export async function fetchTemplates(): Promise<SimpleTemplate[]> {
  const res = await fetch(`${API_BASE}/templates`, { headers: authHeaders() })
  return handleResponse<SimpleTemplate[]>(res)
}

export async function createTemplate(payload: {
  name: string
  label: string
  bodyText: string
  variables?: string[]
  header?: string | null
  imageUrl?: string | null
  footer?: string | null
  type?: 'text' | 'advertise'
  options?: string[]
}): Promise<SimpleTemplate> {
  const res = await fetch(`${API_BASE}/templates`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<SimpleTemplate>(res)
}

export async function updateTemplate(
  id: string,
  payload: {
    label?: string
    bodyText?: string
    variables?: string[]
    header?: string | null
    imageUrl?: string | null
    footer?: string | null
    type?: 'text' | 'advertise'
    options?: string[]
  }
): Promise<SimpleTemplate> {
  const res = await fetch(`${API_BASE}/templates/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<SimpleTemplate>(res)
}

export async function deleteTemplate(id: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/templates/${id}`, { method: 'DELETE', headers: authHeaders() })
  return handleResponse<{ message: string }>(res)
}

export type CampaignStatus = 'Draft' | 'Running' | 'Paused' | 'Completed' | 'Failed'

export interface Campaign {
  _id: string
  name: string
  audience: string
  template: string
  recipients: number
  sent: number
  failed: number
  status: CampaignStatus
  pausedReason?: string | null
  recipientStatuses: { leadId: string; name: string; phone: string; status: string; error?: string }[]
  createdAt: string
}

export interface CampaignPacingConfig {
  dailyCap: number
  minDelayMs: number
  maxDelayMs: number
  warmUpMode: boolean
}

export interface CampaignPacingStatus {
  config: CampaignPacingConfig
  sentToday: number
  effectiveDailyCap: number
  effectiveMinDelayMs: number
  effectiveMaxDelayMs: number
  remainingToday: number
}

export interface CampaignFunnel {
  totalRecipients: number
  sent: number
  delivered: number
  read: number
  replied: number
  visitBooked: number
  failed: number
}

export interface CampaignAnalytics {
  campaignId: string
  name: string
  status: CampaignStatus
  pausedReason: string | null
  funnel: CampaignFunnel
}

export async function fetchCampaigns(params: { search?: string; status?: string; audience?: string } = {}): Promise<Campaign[]> {
  const q = new URLSearchParams()
  if (params.search) q.set('search', params.search)
  if (params.status && params.status !== 'All') q.set('status', params.status)
  if (params.audience && params.audience !== 'All') q.set('audience', params.audience)
  const res = await fetch(`${API_BASE}/campaigns?${q}`, { headers: authHeaders() })
  return handleResponse<Campaign[]>(res)
}

export async function fetchCampaignStats(): Promise<{ total: number; active: number; sent: number; failed: number }> {
  const res = await fetch(`${API_BASE}/campaigns/stats`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function fetchAudienceCounts(): Promise<Record<string, number>> {
  const res = await fetch(`${API_BASE}/campaigns/audiences`, { headers: authHeaders() })
  return handleResponse<Record<string, number>>(res)
}

export async function createCampaign(payload: {
  name: string
  audience: string
  template: string
  action: 'draft' | 'send'
}): Promise<Campaign> {
  const res = await fetch(`${API_BASE}/campaigns`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<Campaign>(res)
}

export async function fetchCampaignPacing(): Promise<CampaignPacingStatus> {
  const res = await fetch(`${API_BASE}/campaigns/pacing`, { headers: authHeaders() })
  return handleResponse<CampaignPacingStatus>(res)
}

export async function updateCampaignPacing(
  payload: Partial<CampaignPacingConfig>
): Promise<CampaignPacingStatus> {
  const res = await fetch(`${API_BASE}/campaigns/pacing`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<CampaignPacingStatus>(res)
}

export async function fetchCampaignAnalytics(id: string): Promise<CampaignAnalytics> {
  const res = await fetch(`${API_BASE}/campaigns/${id}/analytics`, { headers: authHeaders() })
  return handleResponse<CampaignAnalytics>(res)
}

export async function resumeCampaign(id: string): Promise<{ success: boolean; campaign: Campaign }> {
  const res = await fetch(`${API_BASE}/campaigns/${id}/resume`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; campaign: Campaign }>(res)
}

// ─── Lead Interest (Hot / Warm / Cold) ─────────────────────────────────────

export type InterestLevel = 'hot' | 'warm' | 'cold'

export interface LeadRef {
  _id: string
  fullName?: string
  phone?: string
}

export interface LeadInterestRow {
  leadId: LeadRef | string
  phone: string
  formName?: string | null
  source?: string | null
  projectName?: string | null
  isFollowUpDue?: boolean
  currentStep: string
  totalSteps: number
  stepsCompleted: number
  interest: InterestLevel
  attemptCount: number
  deliveryStatus?: 'sent' | 'delivered' | 'read' | 'replied' | 'call' | 'manual'
  lastMessageFromUser?: string | null
  lastMessageAt?: string | null
  conversationDurationSec: number
  startedAt: string
  completedAt?: string
  lastActiveAt: string
}

export interface ConversationAnswerRow {
  step: string
  optionId: string
  optionTitle: string
  answeredAt: string
}

export interface LeadInterestDetail {
  leadId: LeadRef | any
  phone: string
  formName?: string | null
  source?: string | null
  projectName?: string | null
  isFollowUpDue?: boolean
  currentStep: string
  answers: ConversationAnswerRow[]
  attemptCount: number
  totalSteps: number
  interest: InterestLevel
  activeProjectId?: any
  needsAgent?: boolean
  aiPaused?: boolean
  startedAt: string
  completedAt?: string
  lastActiveAt: string
}

export async function fetchLeadInterestList(sortBy: 'interest' | 'recent' = 'interest'): Promise<LeadInterestRow[]> {
  const res = await fetch(`${API_BASE}/lead-interest?sortBy=${sortBy}`, { headers: authHeaders() })
  return handleResponse<LeadInterestRow[]>(res)
}

export async function fetchLeadInterestDetail(leadId: string): Promise<LeadInterestDetail> {
  const res = await fetch(`${API_BASE}/lead-interest/${leadId}`, { headers: authHeaders() })
  return handleResponse<LeadInterestDetail>(res)
}

// ─── WhatsApp Bot Flow (Questions & Options) ─────────────────────────────

export interface FlowOption {
  id: string
  title: string
  detailText?: string
}

export interface BotFlowStep {
  _id: string
  stepOrder: number
  stepKey: string
  question: string
  options: FlowOption[]
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

export async function fetchBotFlow(): Promise<BotFlowStep[]> {
  const res = await fetch(`${API_BASE}/bot-flow`, { headers: authHeaders() })
  return handleResponse<BotFlowStep[]>(res)
}

export async function createBotFlowStep(payload: {
  question: string
  options: FlowOption[]
  stepOrder?: number
  isActive?: boolean
}): Promise<BotFlowStep> {
  const res = await fetch(`${API_BASE}/bot-flow`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<BotFlowStep>(res)
}

export async function updateBotFlowStep(
  id: string,
  payload: Partial<{
    question: string
    options: FlowOption[]
    stepOrder: number
    isActive: boolean
  }>
): Promise<BotFlowStep> {
  const res = await fetch(`${API_BASE}/bot-flow/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<BotFlowStep>(res)
}

export async function deleteBotFlowStep(id: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/bot-flow/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handleResponse<{ message: string }>(res)
}

export async function reorderBotFlowSteps(stepIds: string[]): Promise<BotFlowStep[]> {
  const res = await fetch(`${API_BASE}/bot-flow/reorder`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ stepIds }),
  })
  return handleResponse<BotFlowStep[]>(res)
}

// ─── Project Knowledge Base APIs ─────────────────────────────────────────────

export async function fetchProjects(): Promise<Project[]> {
  const res = await fetch(`${API_BASE}/projects`, { headers: authHeaders() })
  const data = await handleResponse<{ success: boolean; projects: Project[] }>(res)
  return data.projects || []
}

export async function createProject(payload: Partial<Project>): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  const data = await handleResponse<{ success: boolean; project: Project }>(res)
  return data.project
}

export async function updateProject(id: string, payload: Partial<Project>): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  const data = await handleResponse<{ success: boolean; project: Project }>(res)
  return data.project
}

export async function deleteProject(id: string): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects/${id}/deactivate`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; project: Project }>(res)
  return data.project
}

// ─── Facebook Forms Mapping APIs ─────────────────────────────────────────────

export async function fetchFbForms(): Promise<FbForm[]> {
  const res = await fetch(`${API_BASE}/fb-forms`, { headers: authHeaders() })
  const data = await handleResponse<{ success: boolean; forms: FbForm[] }>(res)
  return data.forms || []
}

export async function syncFbForms(): Promise<{ success: boolean; message: string; totalSynced: number }> {
  const res = await fetch(`${API_BASE}/fb-forms/sync`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string; totalSynced: number }>(res)
}

export async function mapFbForm(formId: string, projectId: string | null): Promise<FbForm> {
  const res = await fetch(`${API_BASE}/fb-forms/${formId}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ projectId }),
  })
  const data = await handleResponse<{ success: boolean; form: FbForm }>(res)
  return data.form
}

// ─── AI Chat & Lead Transcript APIs ──────────────────────────────────────────

export async function fetchLeadMessages(leadId: string): Promise<ConversationMessage[]> {
  const res = await fetch(`${API_BASE}/lead-interest/${leadId}/messages`, {
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; messages: ConversationMessage[] }>(res)
  return data.messages || []
}

export async function resumeLeadAi(leadId: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/lead-interest/${leadId}/resume-ai`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string }>(res)
}

export async function fetchAiHealth(): Promise<AiHealthResponse> {
  const res = await fetch(`${API_BASE}/ai-chat/health`, {
    headers: authHeaders(),
  })
  return handleResponse<AiHealthResponse>(res)
}

// ─── AI Continuous Learning APIs ─────────────────────────────────────────────

export async function fetchLearnedQuestions(status: string = 'pending', projectId?: string): Promise<LearnedQuestion[]> {
  const params = new URLSearchParams()
  if (status) params.append('status', status)
  if (projectId) params.append('projectId', projectId)
  const qs = params.toString() ? `?${params.toString()}` : ''
  const res = await fetch(`${API_BASE}/ai-chat/learned-questions${qs}`, {
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; questions: LearnedQuestion[] }>(res)
  return data.questions || []
}

export async function approveLearnedQuestion(
  id: string,
  answer: string,
  question?: string,
  keywords?: string[]
): Promise<{ success: boolean; message: string; faq?: any; learnedQuestion?: LearnedQuestion }> {
  const res = await fetch(`${API_BASE}/ai-chat/learned-questions/${id}/approve`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ answer, question, keywords }),
  })
  return handleResponse(res)
}

export async function rejectLearnedQuestion(id: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/ai-chat/learned-questions/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handleResponse(res)
}

// ─── AI Model Training & First Message APIs ─────────────────────────────────

export async function fetchTrainingData(projectId?: string): Promise<Project[]> {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
  const res = await fetch(`${API_BASE}/ai-chat/training-data${qs}`, {
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; projects: Project[] }>(res)
  return data.projects || []
}

export async function insertTrainingData(payload: {
  projectId?: string
  question: string
  answer: string
  keywords?: string[]
}): Promise<{ success: boolean; message: string; faq: any; project: Project }> {
  const res = await fetch(`${API_BASE}/ai-chat/train`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function updateTrainingFaq(
  projectId: string,
  faqIndex: number,
  payload: { question?: string; answer?: string; keywords?: string[] }
): Promise<{ success: boolean; message: string; faqs: any[] }> {
  const res = await fetch(`${API_BASE}/ai-chat/training-data/${projectId}/${faqIndex}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function deleteTrainingFaq(
  projectId: string,
  faqIndex: number
): Promise<{ success: boolean; message: string; faqs: any[] }> {
  const res = await fetch(`${API_BASE}/ai-chat/training-data/${projectId}/${faqIndex}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handleResponse(res)
}

export async function fetchFirstMessage(projectId?: string): Promise<{
  success: boolean
  projectName: string
  welcomeMessage: string
  step1Question: string
  step1Options: FlowOption[]
}> {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
  const res = await fetch(`${API_BASE}/ai-chat/first-message${qs}`, {
    headers: authHeaders(),
  })
  return handleResponse(res)
}

export async function saveFirstMessage(payload: {
  projectId?: string
  welcomeMessage?: string
  step1Question?: string
  step1Options?: FlowOption[]
}): Promise<{ success: boolean; message: string; welcomeMessage: string }> {
  const res = await fetch(`${API_BASE}/ai-chat/first-message`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function deleteFirstMessage(projectId?: string): Promise<{ success: boolean; message: string }> {
  const endpoint = projectId ? `${API_BASE}/ai-chat/first-message/${projectId}` : `${API_BASE}/ai-chat/first-message`
  const res = await fetch(endpoint, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string }>(res)
}

// ─── Project Media Upload & Management APIs ─────────────────────────────────

export async function uploadProjectMedia(
  projectId: string,
  formData: FormData
): Promise<{ success: boolean; message: string; project: Project }> {
  const token = getToken()
  const res = await fetch(`${API_BASE}/projects/${projectId}/media`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  })
  return handleResponse<{ success: boolean; message: string; project: Project }>(res)
}

export async function deleteProjectMedia(
  projectId: string,
  payload: { type: 'image' | 'video' | 'map' | 'brochure'; url?: string }
): Promise<{ success: boolean; message: string; project: Project }> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/media`, {
    method: 'DELETE',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<{ success: boolean; message: string; project: Project }>(res)
}

// ─── Automated Training & Direct DB Sync for llm.sharesampatti.com ──────────

export interface SharesampattiSyncStats {
  serverUrl: string
  isOnline: boolean
  totalInDb: number
  syncedToSharesampatti: number
  pendingSync: number
  lastSyncedAt: string | null
  activeModel: string
}

export async function fetchSharesampattiSyncStats(): Promise<SharesampattiSyncStats> {
  const res = await fetch(`${API_BASE}/ai-chat/sharesampatti-sync/stats`, {
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; stats: SharesampattiSyncStats }>(res)
  return data.stats
}

export async function triggerSharesampattiSync(): Promise<{ success: boolean; syncedCount: number; message: string }> {
  const res = await fetch(`${API_BASE}/ai-chat/sharesampatti-sync/trigger`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; syncedCount: number; message: string }>(res)
}





// ─── SaaS Multi-Tenancy API Functions ────────────────────────────────────────

import type {
  Plan,
  Tenant,
  TenantNotificationEmails,
  SubscriptionTransaction,
  UserSession,
  PlatformUser,
} from '@/types'

// 1. Public Plans (Landing Page)
export async function fetchPublicPlans(): Promise<Plan[]> {
  const res = await fetch(`${API_BASE}/plans/public`)
  const data = await handleResponse<{ success: boolean; plans: Plan[] }>(res)
  return data.plans
}

// 2. SaaS User Signup
export interface SaasSignupPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  companyName?: string;
  planId: string;
  billingCycle?: 'monthly' | 'yearly';
}

export interface SaasSignupResponse {
  success: boolean;
  message: string;
  order: {
    orderId: string;
    transactionId: string;
    amount: number;
    currency: string;
    planName: string;
    billingCycle: string;
    tenantId: string;
    user: {
      id: string;
      name: string;
      email: string;
      phone: string;
    };
  };
}

export async function saasSignup(payload: SaasSignupPayload): Promise<SaasSignupResponse> {
  const res = await fetch(`${API_BASE}/saas/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<SaasSignupResponse>(res)
}

// 3. SaaS Payment Verification & Activation
export interface SaasVerifyPaymentPayload {
  orderId: string;
  paymentId?: string;
  tenantId?: string;
}

export interface SaasVerifyPaymentResponse {
  success: boolean;
  message: string;
  token: string;
  user: UserSession;
  tenant: Tenant;
}

export async function saasVerifyPayment(payload: SaasVerifyPaymentPayload): Promise<SaasVerifyPaymentResponse> {
  const res = await fetch(`${API_BASE}/saas/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await handleResponse<SaasVerifyPaymentResponse>(res)
  if (data.token) {
    localStorage.setItem('token', data.token)
    localStorage.setItem('login_time', Date.now().toString())
    localStorage.setItem('user', JSON.stringify(data.user))
    if (data.tenant) {
      localStorage.setItem('tenant', JSON.stringify(data.tenant))
    }
  }
  return data
}

// 4. SaaS Login
export async function saasLogin(credentials: { email: string; password: string }): Promise<{
  success: boolean;
  token: string;
  accessToken?: string;
  refreshToken?: string;
  user: UserSession;
  tenant: Tenant | null;
}> {
  const res = await fetch(`${API_BASE}/saas/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
  const data = await handleResponse<{
    success: boolean;
    token: string;
    accessToken?: string;
    refreshToken?: string;
    user: UserSession;
    tenant: Tenant | null;
  }>(res)
  if (data.token) {
    localStorage.setItem('token', data.token)
    localStorage.setItem('login_time', Date.now().toString())
    localStorage.setItem('user', JSON.stringify(data.user))
    if (data.refreshToken) {
      localStorage.setItem('refreshToken', data.refreshToken)
    }
    if (data.tenant) {
      localStorage.setItem('tenant', JSON.stringify(data.tenant))
    }
  }
  return data
}

// 4b. Refresh Expired Access Token
export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('refreshToken')
  if (!refreshToken) return null

  try {
    const res = await fetch(`${API_BASE}/saas/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    const data = await res.json()
    if (data.success && data.token) {
      localStorage.setItem('token', data.token)
      localStorage.setItem('login_time', Date.now().toString())
      if (data.refreshToken) {
        localStorage.setItem('refreshToken', data.refreshToken)
      }
      return data.token
    }
  } catch (err) {
    console.error('Failed to refresh access token:', err)
  }
  return null
}

// 5. Current User / Tenant Session
export async function fetchMe(): Promise<{ success: boolean; user: UserSession; tenant: Tenant | null }> {
  const res = await fetch(`${API_BASE}/saas/me`, {
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; user: UserSession; tenant: Tenant | null }>(res)
}

// 6. Tenant Self-Service Settings
export async function fetchTenantSettings(): Promise<{ success: boolean; settings: any }> {
  const res = await fetch(`${API_BASE}/tenant/settings`, {
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; settings: any }>(res)
}

export async function updateTenantNotificationEmails(
  emails: TenantNotificationEmails
): Promise<{ success: boolean; message: string; notificationEmails: TenantNotificationEmails }> {
  const res = await fetch(`${API_BASE}/tenant/notification-emails`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(emails),
  })
  return handleResponse<{ success: boolean; message: string; notificationEmails: TenantNotificationEmails }>(res)
}

export async function updateTenantFacebookConfig(
  config: { pageAccessToken?: string; pageId?: string; appSecret?: string; formIds?: string[] }
): Promise<{ success: boolean; message: string; facebookConfig: any }> {
  const res = await fetch(`${API_BASE}/tenant/facebook-config`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(config),
  })
  return handleResponse<{ success: boolean; message: string; facebookConfig: any }>(res)
}

export async function fetchGoogleCalendarAuthUrl(): Promise<{ success: boolean; url: string }> {
  const res = await fetch(`${API_BASE}/tenant/google/auth-url`, {
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; url: string }>(res)
}

export async function disconnectTenantGoogleCalendar(): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/tenant/google/disconnect`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string }>(res)
}

// 7. Super Admin Management APIs
export async function fetchSuperAdminOverview(): Promise<{ success: boolean; stats: any; recentTransactions: any[] }> {
  const res = await fetch(`${API_BASE}/super-admin/overview`, {
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; stats: any; recentTransactions: any[] }>(res)
}

export async function fetchSuperAdminTenants(params?: { search?: string; status?: string; page?: number }): Promise<{
  success: boolean;
  tenants: Tenant[];
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const q = new URLSearchParams()
  if (params?.search) q.append('search', params.search)
  if (params?.status) q.append('status', params.status)
  if (params?.page) q.append('page', String(params.page))

  const res = await fetch(`${API_BASE}/super-admin/tenants?${q.toString()}`, {
    headers: authHeaders(),
  })
  return handleResponse<{
    success: boolean;
    tenants: Tenant[];
    totalCount: number;
    page: number;
    totalPages: number;
  }>(res)
}

export async function extendTenantSubscription(
  tenantId: string,
  days: number,
  planId?: string
): Promise<{ success: boolean; message: string; subscription: any }> {
  const res = await fetch(`${API_BASE}/super-admin/tenants/${tenantId}/extend`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ days, planId }),
  })
  return handleResponse<{ success: boolean; message: string; subscription: any }>(res)
}

export async function toggleTenantStatus(
  tenantId: string,
  status: 'active' | 'suspended'
): Promise<{ success: boolean; message: string; tenant: Tenant }> {
  const res = await fetch(`${API_BASE}/super-admin/tenants/${tenantId}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ status }),
  })
  return handleResponse<{ success: boolean; message: string; tenant: Tenant }>(res)
}

export async function fetchSuperAdminTransactions(params?: { page?: number; status?: string }): Promise<{
  success: boolean;
  transactions: SubscriptionTransaction[];
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const q = new URLSearchParams()
  if (params?.page) q.append('page', String(params.page))
  if (params?.status) q.append('status', params.status)

  const res = await fetch(`${API_BASE}/super-admin/transactions?${q.toString()}`, {
    headers: authHeaders(),
  })
  return handleResponse<{
    success: boolean;
    transactions: SubscriptionTransaction[];
    totalCount: number;
    page: number;
    totalPages: number;
  }>(res)
}

// 8. Super Admin Plan Builder APIs
export async function fetchAdminPlans(): Promise<Plan[]> {
  const res = await fetch(`${API_BASE}/plans`, {
    headers: authHeaders(),
  })
  const data = await handleResponse<{ success: boolean; plans: Plan[] }>(res)
  return data.plans
}

export async function createAdminPlan(plan: Partial<Plan>): Promise<{ success: boolean; message: string; plan: Plan }> {
  const res = await fetch(`${API_BASE}/plans`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(plan),
  })
  return handleResponse<{ success: boolean; message: string; plan: Plan }>(res)
}

export async function updateAdminPlan(
  id: string,
  plan: Partial<Plan>
): Promise<{ success: boolean; message: string; plan: Plan }> {
  const res = await fetch(`${API_BASE}/plans/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(plan),
  })
  return handleResponse<{ success: boolean; message: string; plan: Plan }>(res)
}

export async function toggleAdminPlanStatus(id: string): Promise<{ success: boolean; message: string; plan: Plan }> {
  const res = await fetch(`${API_BASE}/plans/${id}/toggle`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string; plan: Plan }>(res)
}

export async function deleteAdminPlan(id: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/plans/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; message: string }>(res)
}

// 9. Super Admin Users & Tenant Team Members APIs
export async function fetchSuperAdminUsers(params?: {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
}): Promise<{
  success: boolean;
  users: PlatformUser[];
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const q = new URLSearchParams()
  if (params?.search) q.append('search', params.search)
  if (params?.role) q.append('role', params.role)
  if (params?.status) q.append('status', params.status)
  if (params?.page) q.append('page', String(params.page))

  const res = await fetch(`${API_BASE}/super-admin/users?${q.toString()}`, {
    headers: authHeaders(),
  })
  return handleResponse<{
    success: boolean;
    users: PlatformUser[];
    totalCount: number;
    page: number;
    totalPages: number;
  }>(res)
}

export async function togglePlatformUserStatus(
  userId: string,
  status: 'active' | 'suspended'
): Promise<{ success: boolean; message: string; user: any }> {
  const res = await fetch(`${API_BASE}/super-admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ status }),
  })
  return handleResponse<{ success: boolean; message: string; user: any }>(res)
}

export async function fetchTenantTeamMembers(): Promise<{
  success: boolean;
  members: any[];
  totalCount: number;
}> {
  const res = await fetch(`${API_BASE}/tenant/team`, {
    headers: authHeaders(),
  })
  return handleResponse<{ success: boolean; members: any[]; totalCount: number }>(res)
}
