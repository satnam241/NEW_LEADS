import { useState, useMemo, useRef, useEffect } from 'react'
import { Search, ChevronDown, Download } from 'lucide-react'
import { useStats, useMonthlyReport, useLeads, useFollowups, useRealtime } from '@/hooks/useLeads'
import { useNavigate } from 'react-router-dom'
import type { Lead } from '@/types'
import { downloadMonthlyReport } from '@/lib/api'

const MONTH_FULL  = ['January','February','March','April','May','June','July','August','September','October','November','December']
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

const FORM_NAME_MAP: Record<string, string> = {}

function useViewport() {
  const [width, setWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280
  )

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return {
    width,
    isMobile:  width < 640,
    isTablet:  width >= 640 && width < 1024,
    isDesktop: width >= 1024,
  }
}

// ─────────────────────────────────────────────────────────────────
// Ring Chart
// ─────────────────────────────────────────────────────────────────
interface RingProps {
  value: number; max: number; color: string
  label: string; sublabel?: string; note?: string
  size?: number; strokeWidth?: number
  onClick?: () => void
}
function Ring({ value, max, color, label, sublabel, note, size = 115, strokeWidth = 14, onClick }: RingProps) {
  const stroke = strokeWidth
  const r      = (size - stroke) / 2
  const circ   = 2 * Math.PI * r
  const pct    = max > 0 ? Math.min(value / max, 1) : 0
  const dash   = pct * circ
  const valueFontSize = Math.round(size * 0.243)

  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform 0.15s ease',
      }}
      onMouseEnter={e => {
        if (onClick) (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'
      }}
      onMouseLeave={e => {
        if (onClick) (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'
      }}
    >
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', display: 'block' }}>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#ececec" strokeWidth={stroke}/>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ - dash}`} strokeLinecap="butt"/>
        </svg>
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -46%)',
          fontSize: valueFontSize, fontWeight: 700, color: '#fff', lineHeight: 1, whiteSpace: 'nowrap',
        }}>
          {value}
        </div>
      </div>
      <div style={{ textAlign: 'center' }}>
        <p style={{ fontSize: 12, color, fontWeight: 600, margin: 0 }}>{label}</p>
        {sublabel && <p style={{ fontSize: 10.5, color: '#9ca3b8', margin: '2px 0 0' }}>{sublabel}</p>}
        {note    && <p style={{ fontSize: 10,   color: '#A8CCFF',  margin: '1px 0 0' }}>{note}</p>}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────
// Bar Chart — full month days, horizontal scroll, today highlighted
// ─────────────────────────────────────────────────────────────────
interface BarItem { day: number; count: number }

function getYAxisConfig(maxVal: number) {
  if (maxVal <= 0) return { max: 4, ticks: [4, 3, 2, 1, 0] }
  if (maxVal <= 2) return { max: 2, ticks: [2, 1, 0] }
  if (maxVal <= 4) return { max: 4, ticks: [4, 3, 2, 1, 0] }
  if (maxVal <= 6) return { max: 6, ticks: [6, 4, 2, 0] }
  if (maxVal <= 8) return { max: 8, ticks: [8, 6, 4, 2, 0] }
  if (maxVal <= 10) return { max: 10, ticks: [10, 8, 6, 4, 2, 0] }
  if (maxVal <= 20) return { max: 20, ticks: [20, 15, 10, 5, 0] }
  if (maxVal <= 50) return { max: 50, ticks: [50, 40, 30, 20, 10, 0] }
  if (maxVal <= 100) return { max: 100, ticks: [100, 75, 50, 25, 0] }

  const power = Math.pow(10, Math.floor(Math.log10(maxVal)))
  const norm = maxVal / power
  let factor = 10
  if (norm <= 1) factor = 1
  else if (norm <= 2) factor = 2
  else if (norm <= 2.5) factor = 2.5
  else if (norm <= 5) factor = 5
  const max = Math.ceil(factor * power)
  return {
    max,
    ticks: [max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0]
  }
}

function MiniBarChart({ data, highlightDay }: { data: BarItem[]; highlightDay: number | null }) {
  const chartH = 120
  const peak = Math.max(...data.map(d => d.count), 0)
  const { max: maxCount, ticks: yLabels } = useMemo(() => getYAxisConfig(peak), [peak])

  const barBoxW = 22
  const scrollRef = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<{ day: number; count: number } | null>(null)

  useEffect(() => {
    if (highlightDay == null || !scrollRef.current) return
    const target = scrollRef.current.querySelector<HTMLElement>(`[data-day="${highlightDay}"]`)
    target?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [highlightDay, data.length])

  return (
    <div style={{ position: 'relative', height: chartH + 26, paddingLeft: 28 }}>
      {/* Y-axis labels + grid lines */}
      {yLabels.map((v, i) => {
        const topPx = Math.round(((maxCount - v) / maxCount) * chartH)
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: `${topPx}px`,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          >
            <span
              style={{
                fontSize: 9,
                color: v === 0 ? '#9ca3af' : '#6b7280',
                width: 22,
                textAlign: 'right',
                flexShrink: 0,
                fontWeight: 500,
                lineHeight: 1,
                transform: 'translateY(-50%)',
              }}
            >
              {v}
            </span>
            <div
              style={{
                flex: 1,
                borderTop: v === 0 ? '1px solid rgba(255,255,255,0.22)' : '1px solid rgba(255,255,255,0.06)',
              }}
            />
          </div>
        )
      })}

      {/* Scrollable bars + day labels */}
      <div
        ref={scrollRef}
        style={{
          position: 'absolute',
          left: 28,
          right: 0,
          top: 0,
          bottom: 0,
          overflowX: 'auto',
          overflowY: 'hidden',
          WebkitOverflowScrolling: 'touch',
          zIndex: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: 4,
            width: data.length * barBoxW,
            minWidth: '100%',
            height: chartH + 24,
          }}
        >
          {data.map(({ day, count }) => {
            const isToday = day === highlightDay
            const isHigh  = count > maxCount * 0.55
            const barHeight = count > 0 ? Math.max(3, Math.round((count / maxCount) * chartH)) : 0

            return (
              <div
                key={day}
                data-day={day}
                onMouseEnter={() => setHovered({ day, count })}
                onMouseLeave={() => setHovered(null)}
                title={`Day ${day}: ${count} ${count === 1 ? 'lead' : 'leads'}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  width: barBoxW,
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                {/* 1. Bar Plotting Area (strictly chartH tall, aligned to bottom 0-line) */}
                <div
                  style={{
                    height: chartH,
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    position: 'relative',
                  }}
                >
                  {/* Tooltip badge on hover */}
                  {hovered?.day === day && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: `${barHeight + 6}px`,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: '#1e293b',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: 4,
                        whiteSpace: 'nowrap',
                        boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                        border: '1px solid rgba(255,255,255,0.18)',
                        zIndex: 20,
                        pointerEvents: 'none',
                      }}
                    >
                      {count} {count === 1 ? 'lead' : 'leads'}
                    </div>
                  )}

                  {/* The bar — starts strictly from 0 line, reaches exact grid height */}
                  {count > 0 ? (
                    <div
                      style={{
                        width: 14,
                        height: `${barHeight}px`,
                        background: isToday
                          ? 'linear-gradient(180deg, #60a5fa 0%, #2563eb 100%)'
                          : isHigh
                          ? 'linear-gradient(180deg, #93c5fd 0%, #3b82f6 100%)'
                          : 'linear-gradient(180deg, #e2e8f0 0%, #cbd5e1 100%)',
                        boxShadow: isToday ? '0 0 8px rgba(96,165,250,0.55)' : 'none',
                        borderRadius: '3px 3px 0 0',
                        transition: 'height 0.25s ease',
                      }}
                    />
                  ) : null}
                </div>

                {/* 2. Day Number below the 0 baseline */}
                <div
                  style={{
                    height: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <span
                    style={{
                      fontSize: 8.5,
                      color: isToday ? '#60a5fa' : '#9ca3af',
                      fontWeight: isToday ? 700 : 400,
                      background: isToday ? 'rgba(59,130,246,0.16)' : 'transparent',
                      padding: isToday ? '1px 4px' : '0',
                      borderRadius: isToday ? 3 : 0,
                    }}
                  >
                    {day}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────
// Dashboard
// ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  useRealtime()

  const { isMobile, isTablet, isDesktop } = useViewport()

  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const now      = new Date()

  const [selMonth, setSelMonth] = useState(now.getMonth() + 1)
  const [selYear]               = useState(now.getFullYear())
  const isCurrentMonth = selMonth === now.getMonth() + 1 && selYear === now.getFullYear()

  const { data: s } = useMonthlyReport(selMonth, selYear)

  // Follow-ups
  const { data: overdueLeads  = [] } = useFollowups('overdue')
  const { data: dueTodayLeads = [] } = useFollowups('today')
  const { data: upcomingLeads = [] } = useFollowups('upcoming')

  // Recent Leads
  const { data: recentData, isLoading: loadingLeads } = useLeads(
    { search, status: '', source: '', dateFrom: '', dateTo: '' }, 1
  )
  const recentLeads: Lead[] = recentData?.data ?? []

  const st = s ?? {
    total: 0, byStatus: {}, thisMonth: 0,
    todayFollowups: 0, overdueFollowups: 0,
    growthPercentage: 0, dailyGrowth: [],
  }

  const presentCount        = st.total
  const contactedCount      = (st as any).contactedInMonth ?? st.byStatus['Contacted'] ?? st.byStatus['contacted'] ?? 0

  // Overdue follow-ups (strictly by day: before today, not due today)
  const overdueCount    = overdueLeads.length
  const overdueSublabel = overdueCount > 0 ? `${overdueCount} leads overdue` : 'All clear'

  const allTimeClosedCount  = (st as any).allTimeClosed ?? ((st.byStatus['Closed'] ?? 0) + (st.byStatus['closed'] ?? 0))
  const allTimeTotalLeads   = (st as any).allTimeTotalLeads ?? Math.max(presentCount, 30)

  const ringMax = Math.max(presentCount, 30)

  const growthNote =
    st.growthPercentage > 0 ? `↑ ${Math.abs(st.growthPercentage).toFixed(1)}% vs last month` :
    st.growthPercentage < 0 ? `↓ ${Math.abs(st.growthPercentage).toFixed(1)}% vs last month` :
    'Same as last month'

  const daysInSelectedMonth = new Date(selYear, selMonth, 0).getDate()

  const barData: BarItem[] = useMemo(() => {
    const map = new Map<number, number>(
      (st.dailyGrowth ?? []).map(({ day, count }: BarItem) => [day, count])
    )
    return Array.from({ length: daysInSelectedMonth }, (_, i) => ({
      day:   i + 1,
      count: map.get(i + 1) ?? 0,
    }))
  }, [st.dailyGrowth, daysInSelectedMonth])

  const highlightDay = isCurrentMonth ? now.getDate() : null

  const cardStyle: React.CSSProperties = { background: '#565656', borderRadius: 14 }

  const ringSize   = isMobile ? 80 : 115
  const ringStroke = isMobile ? 10 : 14

  const trunc = (s?: string | null, n = 20) =>
    s && s.length > n ? s.slice(0, n) + '…' : (s ?? '—')

  const fmtBudget = (v?: string | null) => {
    if (!v) return '—'
    const map: Record<string, string> = {
      '0-35_lakhs_':     '₹0-35L',
      '35-50_lakhs':     '₹35-50L',
      '50-75_lakhs':     '₹50-75L',
      '75_lakhs_above':  '₹75L+',
      '75_lakhs_above_': '₹75L+',
    }
    return map[v] ?? v.replace(/_/g,' ').replace(/\b\w/g, l => l.toUpperCase())
  }

  const timeAgo = (iso?: string | null) => {
    if (!iso) return '—'
    const diff = Date.now() - new Date(iso).getTime()
    const m = Math.floor(diff / 60000)
    if (m < 1)    return 'Just now'
    if (m < 60)   return `${m}m ago`
    if (m < 1440) return `${Math.floor(m/60)}h ago`
    return `${Math.floor(m/1440)}d ago`
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      gap: isMobile ? 12 : isTablet ? 14 : 16,
      margin: isMobile ? '16px 0 0 0' : isTablet ? '20px 0 0 0' : '25px 0 0 0',
    }}>

      {/* ── ROW 1: Analytics + Bar Chart ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isDesktop ? '1.25fr 1fr' : '1fr',
        gap: 10, background: '#565656', borderRadius: '8px',
        padding: isMobile ? '14px 0' : '20px 0',
      }}>

        {/* Analytics */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : isTablet ? '18px 20px' : '20px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ fontSize: 19, fontWeight: 700, color: '#fff', margin: 0 }}>Analytics</h2>
            <button
              onClick={() => downloadMonthlyReport(selMonth, selYear)}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '6px 12px', borderRadius: 8,
                background: '#2a2a2a', border: '1px solid #2a2a2a',
                color: 'white', fontSize: 12, fontWeight: 600, cursor: 'pointer',
              }}
            >
              <Download size={13} /> Download Report
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <Ring value={presentCount}  max={ringMax} color="#A8CCFF" size={ringSize} strokeWidth={ringStroke}
              label={`Present | ${MONTH_SHORT[selMonth-1]}`}
              sublabel={`${st.total} leads in ${MONTH_SHORT[selMonth-1]}`}
              note={growthNote}
              onClick={() => navigate('/leads')}
            />
            <Ring value={contactedCount} max={ringMax} color="#A8CCFF" size={ringSize} strokeWidth={ringStroke}
              label={`Contact | ${MONTH_SHORT[selMonth-1]}`}
              sublabel={`Contacted in ${MONTH_SHORT[selMonth-1]}`}
              onClick={() => navigate('/leads?status=Contacted')}
            />
            <Ring value={overdueCount} max={Math.max(allTimeTotalLeads, overdueCount, 30)} color="#A8CCFF" size={ringSize} strokeWidth={ringStroke}
              label="Overdue"
              sublabel={overdueSublabel}
              onClick={() => navigate('/followups?tab=overdue')}
            />
            <Ring value={allTimeClosedCount} max={Math.max(allTimeTotalLeads, allTimeClosedCount, 30)} color="#A8CCFF" size={ringSize} strokeWidth={ringStroke}
              label="Closed"
              sublabel="All months / all leads"
              onClick={() => navigate('/leads?status=Closed')}
            />
          </div>
        </div>

        {/* Bar Chart — with working month dropdown */}
        <div style={{
          ...cardStyle, padding: isMobile ? '14px 14px' : '18px 20px',
          background: '#3C3C3C', margin: isDesktop ? '0 10px 0 0' : 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ fontSize: 10.5, fontWeight: 700, color: '#9ca3b8', letterSpacing: '0.06em', textTransform: 'uppercase', margin: 0 }}>
              {MONTH_FULL[selMonth-1]} Working Progress
            </h3>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <select
                value={selMonth}
                onChange={e => setSelMonth(Number(e.target.value))}
                style={{
                  appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: 10,
                  outline: 'none',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 500,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                  padding: '7px 32px 7px 12px',
                }}
              >
                {MONTH_SHORT.map((m, i) => (
                  <option key={m} value={i+1} style={{ background: '#2a2a2a', color: '#fff' }}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} style={{ position: 'absolute', right: 10, color: '#9ca3b8', pointerEvents: 'none' }}/>
            </div>
          </div>
          <MiniBarChart data={barData} highlightDay={highlightDay}/>
        </div>
      </div>

      {/* ── ROW 2: Recent Leads + Follow-ups ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isDesktop ? 'minmax(0,2fr) 518px' : '1fr',
        gap: isMobile ? 14 : isTablet ? 16 : 18,
        width: isDesktop ? 'calc(100% + 300px)' : '100%',
        marginLeft: isDesktop ? -300 : 0,
      }}>

        {/* Recent Leads */}
        <div style={{ ...cardStyle, overflow: 'hidden', width: '100%' }}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: isMobile ? '14px 14px 10px' : '18px 20px 12px',
            flexWrap: 'wrap', gap: 8,
          }}>
            <h2 style={{ fontSize: 19, fontWeight: 700, color: '#fff', margin: 0 }}>Recent Leads</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, background: '#1e2130', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 50, padding: '6px 14px' }}>
              <Search size={13} color="#6b7280"/>
              <input
                value={search} onChange={e => setSearch(e.target.value)} placeholder="Search"
                style={{ background: 'none', border: 'none', outline: 'none', color: '#9ca3b8', fontSize: 12.5, fontFamily: 'inherit', width: isMobile ? 70 : 90 }}
              />
            </div>
          </div>

          <div style={{ overflowX: isDesktop ? 'visible' : 'auto', WebkitOverflowScrolling: 'touch' }}>
            <div style={{ minWidth: isDesktop ? 'auto' : 640 }}>

              {/* Table headers */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.45fr 1.05fr 0.95fr 0.7fr 1.05fr 0.6fr',
                padding: '7px 20px',
                borderTop: '1px solid rgba(255,255,255,0.06)',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
              }}>
                {['Lead Name', 'Email', 'Source', 'Budget', 'Message', 'Time'].map(h => (
                  <span key={h} style={{ fontSize: 10.5, color: '#9ca3b8', fontWeight: 600 }}>{h}</span>
                ))}
              </div>

              {/* Rows */}
              {loadingLeads ? (
                <div style={{ padding: '14px 20px' }}>
                  {[...Array(3)].map((_,i) => (
                    <div key={i} style={{ height: 42, background: 'rgba(255,255,255,0.04)', borderRadius: 8, marginBottom: 8 }}/>
                  ))}
                </div>
              ) : recentLeads.length === 0 ? (
                <div style={{ padding: '30px 20px', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                  No leads found
                </div>
              ) : (
                recentLeads.slice(0, 6).map((lead: Lead) => {
                  const raw = lead as any

                  const name  = raw.fullName ?? lead.name ?? '—'
                  const phone = lead.phone   ?? raw.phone  ?? '—'
                  const email = lead.email   ?? raw.email  ?? '—'

                  const source   = (lead.source ?? raw.source ?? 'direct') as string
                  const formId   = raw.formId ? String(raw.formId) : null
                  const formName = (formId && FORM_NAME_MAP[formId])
                    ?? (source.charAt(0).toUpperCase() + source.slice(1))

                  const budget = fmtBudget(
                    raw.whatIsYourBudget ??
                    raw.extraFields?.what_is_your_budget_ ??
                    raw.rawData?.extraFields?.what_is_your_budget_
                  )

                  const rawMsg = raw.message && raw.message !== 'No message provided' ? raw.message : null
                  const message = lead.note ?? rawMsg ?? '—'
                  const arrived = timeAgo(raw.receivedAt ?? raw.createdAt ?? lead.created_at)

                  return (
                    <div
                      key={lead._id ?? lead.id ?? raw._id}
                      onClick={() => navigate('/leads')}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1.45fr 1.05fr 0.95fr 0.7fr 1.05fr 0.6fr',
                        padding: '8px 20px',
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        alignItems: 'center',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={e => ((e.currentTarget as HTMLDivElement).style.background = 'rgba(255,255,255,0.035)')}
                      onMouseLeave={e => ((e.currentTarget as HTMLDivElement).style.background = 'transparent')}
                    >
                      {/* Name + Phone */}
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 12.5, color: '#fff', fontWeight: 500, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {name}
                        </p>
                        <p style={{ fontSize: 10.5, color: '#9ca3b8', margin: '1px 0 0' }}>
                          {phone}
                        </p>
                      </div>

                      {/* Email */}
                      <p style={{ fontSize: 11, color: '#9ca3b8', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {trunc(email, 22)}
                      </p>

                      {/* Source / Form */}
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 11.5, color: '#A8CCFF', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {formName}
                        </p>
                        {formId && (
                          <p style={{ fontSize: 9.5, color: '#4b5563', margin: '1px 0 0' }}>
                            #{formId.slice(-6)}
                          </p>
                        )}
                      </div>

                      {/* Budget */}
                      <p style={{ fontSize: 11.5, color: '#22c55e', fontWeight: 500, margin: 0 }}>
                        {budget}
                      </p>

                      {/* Message */}
                      {raw.message && raw.message !== 'No message provided' ? (
                        <p style={{ fontSize: 11, color: '#77a8ff', margin: '1px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {trunc(raw.message, 26)}
                        </p>
                      ) : (
                        <p style={{ fontSize: 11, color: '#64748b', margin: 0 }}>—</p>
                      )}

                      {/* Time ago */}
                      <p style={{ fontSize: 11, color: '#9ca3b8', margin: 0 }}>
                        {arrived}
                      </p>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>

        {/* ── Follow Ups — Overdue / Due Today / Upcoming ── */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px' : isTablet ? '18px' : '20px' }}>
          <h2 style={{ fontSize: 19, fontWeight: 700, color: '#fff', marginBottom: 14 }}>Follow Ups</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>

            {/* Overdue */}
            <div
              onClick={() => navigate('/followups?tab=overdue')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', borderRadius: 11, cursor: 'pointer', background: overdueLeads.length > 0 ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.04)', border: `1px solid ${overdueLeads.length > 0 ? 'rgba(239,68,68,0.28)' : 'rgba(255,255,255,0.07)'}`, transition: 'opacity 0.15s' }}
              onMouseEnter={e => ((e.currentTarget as HTMLDivElement).style.opacity = '0.8')}
              onMouseLeave={e => ((e.currentTarget as HTMLDivElement).style.opacity = '1')}
            >
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, margin: 0, color: overdueLeads.length > 0 ? '#ef4444' : '#9ca3b8' }}>Overdue</p>
                <p style={{ fontSize: 11, color: '#9ca3b8', margin: '2px 0 0' }}>Need immediate attention</p>
              </div>
              <span style={{ background: overdueLeads.length > 0 ? '#ef4444' : '#4b5563', color: '#fff', fontSize: 13, fontWeight: 700, borderRadius: '50%', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {overdueLeads.length}
              </span>
            </div>

            {/* Due Today */}
            <div
              onClick={() => navigate('/followups?tab=today')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', borderRadius: 11, cursor: 'pointer', background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.25)', transition: 'opacity 0.15s' }}
              onMouseEnter={e => ((e.currentTarget as HTMLDivElement).style.opacity = '0.8')}
              onMouseLeave={e => ((e.currentTarget as HTMLDivElement).style.opacity = '1')}
            >
              <div>
                <p style={{ fontSize: 13, color: '#fbbf24', fontWeight: 600, margin: 0 }}>Due Today</p>
                <p style={{ fontSize: 11, color: '#9ca3b8', margin: '2px 0 0' }}>Scheduled for today</p>
              </div>
              <span style={{ background: '#fbbf24', color: '#fff', fontSize: 13, fontWeight: 700, borderRadius: '50%', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {dueTodayLeads.length}
              </span>
            </div>

            {/* Upcoming */}
            <div
              onClick={() => navigate('/followups?tab=upcoming')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', borderRadius: 11, cursor: 'pointer', background: 'rgba(76,111,245,0.1)', border: '1px solid rgba(76,111,245,0.22)', transition: 'opacity 0.15s' }}
              onMouseEnter={e => ((e.currentTarget as HTMLDivElement).style.opacity = '0.8')}
              onMouseLeave={e => ((e.currentTarget as HTMLDivElement).style.opacity = '1')}
            >
              <div>
                <p style={{ fontSize: 13, color: '#77a8ff', fontWeight: 600, margin: 0 }}>Upcoming</p>
                <p style={{ fontSize: 11, color: '#9ca3b8', margin: '2px 0 0' }}>Scheduled ahead</p>
              </div>
              <span style={{ background: '#4c6ef5', color: '#fff', fontSize: 13, fontWeight: 700, borderRadius: '50%', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {upcomingLeads.length}
              </span>
            </div>
          </div>

          <button
            onClick={() => navigate('/followups')}
            style={{ marginTop: 14, width: '100%', padding: '10px', background: 'transparent', border: '1.5px solid rgba(76,111,245,0.4)', color: '#77a8ff', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s, background 0.15s' }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#4c6ef5'; (e.currentTarget as HTMLButtonElement).style.background = 'rgba(76,111,245,0.1)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(76,111,245,0.4)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
          >
            View All Follow-ups →
          </button>
        </div>
      </div>
    </div>
  )
}