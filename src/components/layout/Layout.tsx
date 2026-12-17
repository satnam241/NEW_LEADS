// src/layouts/AppLayout.tsx
import {
  LayoutDashboard, FileText, Bell, BellRing, BarChart2,
  LogOut, X, Menu, CalendarCheck, CalendarPlus,
  AlertCircle, Clock, Calendar, ChevronRight,MessageSquare,LayoutTemplate,Flame,Send,Kanban,QrCode,Building2,Settings,Crown
} from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { API_BASE } from '@/lib/api'
import {
  createRealtimeSocket,
  isWebPushSupported,
  subscribeDeviceToWebPush,
  syncExistingPushSubscription,
  triggerTestRealtimeNotification,
  type RealtimeAlertPayload,
} from '@/lib/realtime'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'

const NAV = [
  { to: '/dashboard',           icon: LayoutDashboard, label: 'Dashboard'  },
  { to: '/leads',               icon: FileText,        label: 'Leads'      },
  { to: '/followups',           icon: Bell,            label: 'Follow Ups' },
  { to: '/pipeline',            icon: Kanban,          label: 'Pipeline'   },
  { to: '/reports',             icon: BarChart2,       label: 'Report'     },
  { to: '/template',            icon: MessageSquare,   label: 'Templates'  },
  { to: '/campaigns',           icon: Send,            label: 'Campaigns'  },
  { to: '/projects',            icon: Building2,       label: 'Projects & AI' },
  { to: '/LeadInterestdetails', icon: Flame,           label: 'LeadInterestdetails'  },
  { to: '/whatsapp-connect',    icon: QrCode,          label: 'WhatsApp Connect' },
  // { to: '/settings',            icon: Settings,        label: 'Settings & Integrations' },
  // { to: '/saas-admin',          icon: Crown,           label: 'Plans & Users' },
]

// ─── Types ─────────────────────────────────────────────────────
interface Notification {
  id: string
  leadId: string
  leadName: string
  phone: string | null
  message: string
  type: 'overdue' | 'due_today' | 'upcoming_30min' | 'upcoming_1day' | 'upcoming_2days'
  priority: 'critical' | 'high' | 'medium' | 'low'
  followUpDate: string
  overdueLabel?: string
}

// ─── Notification Hook ─────────────────────────────────────────
function useNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading]             = useState(false)
  const queryClient                       = useQueryClient()

  const fetch_ = async () => {
    try {
      setLoading(true)
      const token = localStorage.getItem('token') ?? ''
      if (!token) return
      let res = await fetch(`${API_BASE}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        res = await fetch(`${API_BASE}/admin/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      }
      if (!res.ok) return
      const data = await res.json()
      setNotifications(data.notifications ?? data.data ?? [])
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  useEffect(() => {
    fetch_()
    syncExistingPushSubscription()
    const interval = setInterval(fetch_, 60_000)

    const token = localStorage.getItem('token') ?? ''
    if (!token) return () => clearInterval(interval)

    const socket = createRealtimeSocket(token)

    socket.on('notification:new', (alert: RealtimeAlertPayload) => {
      toast(`${alert.title}\n${alert.body}`, {
        duration: 6000,
        icon: alert.priority === 'critical' ? '🚨' : '🔔',
      })
      fetch_()
      queryClient.invalidateQueries({ queryKey: ['leads'] })
      queryClient.invalidateQueries({ queryKey: ['followups'] })
    })

    socket.on('campaign:progress', () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns'] })
    })

    socket.on('wa:status', () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-status'] })
    })

    return () => {
      clearInterval(interval)
      socket.disconnect()
    }
  }, [])

  return { notifications, loading, refetch: fetch_ }
}

// ─── Admin Profile Hook ────────────────────────────────────────
function useAdminProfile() {
  const [admin, setAdmin] = useState<{ name: string; email: string; role?: string } | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem('token') ?? ''
        const res   = await fetch(`${API_BASE}/admin/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const data = await res.json()
        setAdmin({ name: data.name ?? 'Admin', email: data.email ?? '', role: data.role })

        // Synchronize user session state in localStorage
        const storedStr = localStorage.getItem('user')
        const stored = storedStr ? JSON.parse(storedStr) : {}
        localStorage.setItem('user', JSON.stringify({ ...stored, ...data }))
        localStorage.setItem('adminName', data.name ?? 'Admin')
      } catch { /* ignore */ }
    }
    load()
  }, [])

  return admin
}

// ─── Notification Panel ────────────────────────────────────────
function NotificationPanel({
  notifications,
  onClose,
}: {
  notifications: Notification[]
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    isWebPushSupported() ? Notification.permission : 'unsupported'
  )
  const [subscribing, setSubscribing] = useState(false)

  const handleEnablePush = async () => {
    setSubscribing(true)
    try {
      const result = await subscribeDeviceToWebPush()
      if (result.ok) {
        setPushPerm('granted')
        toast.success('Device Push Alerts enabled! You will get alerts even when the site is closed.')
      } else {
        setPushPerm(isWebPushSupported() ? Notification.permission : 'unsupported')
        toast.error(result.reason || 'Could not enable push alerts')
      }
    } finally {
      setSubscribing(false)
    }
  }

  const priorityConfig = {
    critical: { color: '#ef4444', bg: 'rgba(239,68,68,0.10)',  icon: AlertCircle, label: 'Overdue'   },
    high:     { color: '#f97316', bg: 'rgba(249,115,22,0.10)', icon: Clock,       label: 'Urgent'    },
    medium:   { color: '#fbbf24', bg: 'rgba(251,191,36,0.10)', icon: Clock,       label: 'Today'     },
    low:      { color: '#60a5fa', bg: 'rgba(96,165,250,0.10)', icon: Calendar,    label: 'Upcoming'  },
  }

  const grouped = {
    critical: notifications.filter(n => n.priority === 'critical'),
    high:     notifications.filter(n => n.priority === 'high'),
    medium:   notifications.filter(n => n.priority === 'medium'),
    low:      notifications.filter(n => n.priority === 'low'),
  }

  const groupLabels: Record<string, string> = {
    critical: '🔴 Overdue',
    high:     '🟠 In 30 Minutes',
    medium:   '🟡 Due Today',
    low:      '🔵 Tomorrow',
  }

  return (
    <div style={{
      position: 'absolute', top: '110%', right: 0, zIndex: 9999,
      // Mobile mein full-width, desktop mein fixed 360px
      width: 'min(360px, calc(100vw - 32px))',
      maxHeight: '80vh',
      background: '#2a2d3e',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: 14,
      boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
    }}>

      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 16px',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        flexShrink: 0,
      }}>
        <div>
          <p style={{ fontSize: 14, fontWeight: 700, color: '#fff', margin: 0 }}>Notifications</p>
          <p style={{ fontSize: 11, color: '#9ca3b8', margin: '2px 0 0' }}>
            {notifications.length} follow-up alert{notifications.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {pushPerm !== 'unsupported' && (
            pushPerm === 'granted' ? (
              <button
                onClick={async () => {
                  const ok = await triggerTestRealtimeNotification()
                  if (ok) toast.success('Test alert sent to this device!')
                }}
                title="Device Push Alerts Active — Click to test"
                style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.35)',
                  borderRadius: 7, padding: '4px 8px', cursor: 'pointer',
                  color: '#4ade80', fontSize: 10.5, fontWeight: 600, fontFamily: 'inherit',
                }}
              >
                <BellRing size={11} />
                Push On
              </button>
            ) : (
              <button
                onClick={handleEnablePush}
                disabled={subscribing}
                title="Enable real-time notifications even when site is closed"
                style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  background: 'rgba(76,111,245,0.2)', border: '1px solid rgba(76,111,245,0.45)',
                  borderRadius: 7, padding: '4px 8px', cursor: 'pointer',
                  color: '#93c5fd', fontSize: 10.5, fontWeight: 600, fontFamily: 'inherit',
                }}
              >
                <BellRing size={11} />
                {subscribing ? 'Enabling...' : 'Enable Push'}
              </button>
            )
          )}
          <button
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#9ca3b8', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ overflowY: 'auto', flex: 1 }}>
        {notifications.length === 0 ? (
          <div style={{ padding: '40px 20px', textAlign: 'center' }}>
            <p style={{ fontSize: 28, margin: '0 0 8px' }}>✅</p>
            <p style={{ fontSize: 13, color: '#9ca3b8', margin: 0 }}>All Clear</p>
          </div>
        ) : (
          (Object.keys(grouped) as (keyof typeof grouped)[]).map(priority => {
            const group = grouped[priority]
            if (group.length === 0) return null
            const cfg   = priorityConfig[priority]
            const Icon  = cfg.icon

            return (
              <div key={priority}>
                <div style={{
                  padding: '8px 16px 4px',
                  fontSize: 10.5, fontWeight: 700,
                  color: cfg.color,
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                  background: 'rgba(0,0,0,0.15)',
                }}>
                  {groupLabels[priority]} ({group.length})
                </div>

                {group.map(notif => (
                  <div
                    key={notif.id}
                    onClick={() => {
                      navigate('/followups?tab=' + (priority === 'critical' ? 'overdue' : priority === 'low' ? 'upcoming' : 'today'))
                      onClose()
                    }}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: 10,
                      padding: '10px 16px',
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      cursor: 'pointer',
                      background: 'transparent',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => ((e.currentTarget as HTMLDivElement).style.background = cfg.bg)}
                    onMouseLeave={e => ((e.currentTarget as HTMLDivElement).style.background = 'transparent')}
                  >
                    <div style={{
                      width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                      background: cfg.bg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Icon size={15} color={cfg.color} />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{
                        fontSize: 12.5, fontWeight: 600, color: '#fff',
                        margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}>
                        {notif.leadName}
                      </p>
                      <p style={{ fontSize: 11.5, color: cfg.color, margin: '2px 0 0', fontWeight: 500 }}>
                        {notif.message}
                      </p>
                      {notif.phone && (
                        <p style={{ fontSize: 10.5, color: '#6b7280', margin: '1px 0 0' }}>
                          {notif.phone}
                        </p>
                      )}
                    </div>

                    <ChevronRight size={13} color="#4b5563" style={{ flexShrink: 0, marginTop: 4 }} />
                  </div>
                ))}
              </div>
            )
          })
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div style={{
          padding: '10px 16px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          flexShrink: 0,
        }}>
          <button
            onClick={() => { navigate('/followups'); onClose() }}
            style={{
              width: '100%', padding: '8px', background: 'transparent',
              border: '1px solid rgba(76,111,245,0.4)', color: '#77a8ff',
              borderRadius: 8, fontSize: 12, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            View All Follow-ups →
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Sidebar ───────────────────────────────────────────────────
function SidebarContent({ onClose }: { onClose?: () => void }) {
  const loc = useLocation()
  const nav = useNavigate()
  let isTeamMember = false;
  try {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const u = JSON.parse(userStr);
      if (u.role === 'team_member') isTeamMember = true;
    }
  } catch {}

  const navItems = isTeamMember
    ? NAV.filter(item => item.to !== '/saas-admin')
    : NAV;

  return (
    <div
      className="sidebar-scroll"
      style={{
        background: '#3C3C3C',
        width: 282,
        height: 300,
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: '14px 10px',
        position: 'relative',
        borderRight: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', flexDirection: 'column',
        borderBottomRightRadius: '24px',
        boxShadow: '10px 25px 35px rgba(0,0,0,0.35)',
        letterSpacing: '0.5px',
      }}
    >
      {onClose && (
        <button onClick={onClose} style={{
          position: 'absolute', top: 12, right: 12,
          background: 'none', border: 'none', color: '#9ca3b8',
          fontSize: 17, cursor: 'pointer', lineHeight: 1,
        }}>
          <X size={16} />
        </button>
      )}

      <nav style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        padding: '12px 6px', overflowY: 'auto', overflowX: 'hidden',
        margin: '20px 0 0 0', gap: '8px',
      }}>
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = loc.pathname === to || loc.pathname.startsWith(to)
          return (
            <NavLink
              key={to} to={to} onClick={onClose}
              style={{
                display: 'flex', alignItems: 'center', gap: 20,
                padding: '10px 13px', borderRadius: 10,
                fontSize: 16.5, fontWeight: 500, textDecoration: 'none',
                color: active ? '#1a3a6e' : '#77a8ff',
                background: active ? '#E8F0FF' : 'transparent',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = '#E8F0FF' }}
              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
            >
              <Icon size={21} />
              {label}
            </NavLink>
          )
        })}

        <button
          onClick={() => {
            localStorage.removeItem('token')
            localStorage.removeItem('user')
            localStorage.removeItem('tenant')
            localStorage.removeItem('adminName')
            localStorage.removeItem('login_time')
            localStorage.removeItem('google_connected')
            nav('/login', { replace: true })
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 20,
            padding: '10px 13px', borderRadius: 10,
            fontSize: 14.5, fontWeight: 500,
            color: '#77a8ff', background: 'transparent', border: 'none',
            cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
            transition: 'background 0.10s',
          }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = '#E8F0FF')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
        >
          <LogOut size={21} />
          Logout
        </button>
      </nav>
    </div>
  )
}

// ─── Google Calendar Hook ──────────────────────────────────────
function useGoogleCalendarStatus() {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [checking,  setChecking]  = useState(true)

  const check = async () => {
    try {
      const token = localStorage.getItem('token') ?? ''
      const res   = await fetch(`${API_BASE}/admin/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      const isConnected = !!(data.googleCalendar?.isConnected || data.googleCalendar?.refreshToken)
      setConnected(isConnected)
      localStorage.setItem('google_connected', String(isConnected))
    } catch {
      const cached = localStorage.getItem('google_connected')
      setConnected(cached === 'true')
    } finally { setChecking(false) }
  }

  useEffect(() => { check() }, [])
  useEffect(() => {
    const onFocus = () => check()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  return { connected, checking, refetch: check }
}

// ─── Navbar ────────────────────────────────────────────────────
function Navbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { connected, checking } = useGoogleCalendarStatus()
  const { notifications }       = useNotifications()
  const admin                   = useAdminProfile()

  const [tooltip,   setTooltip]   = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)

  const urgentCount = notifications.filter(
    n => n.priority === 'critical' || n.priority === 'high'
  ).length
  const totalCount  = notifications.length

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleConnect = () => {
    window.location.href = `${API_BASE}/google/auth`
  }

  const adminName    = admin?.name ?? 'Admin'
  const adminInitial = adminName.trim()[0]?.toUpperCase() ?? 'A'

  return (
    <header style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      background: '#565656',
      // Responsive padding: mobile mein thoda kam
      padding: '10px 16px',
      height: 60,
      flexShrink: 0,
      borderBottom: '1px solid rgba(255,255,255,0.07)',
      // Overflow prevent karo taaki notif panel bahar na jaaye
      position: 'relative',
    }}>

      {/* Left — Menu + Admin Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
        {/* Hamburger — always visible, desktop pe bhi (sidebar toggle) */}
     <button
  className="menu-btn"
  onClick={onMenuClick}
  style={{
    background: 'none', border: 'none', cursor: 'pointer',
    color: '#9ca3b8', display: 'flex', flexShrink: 0,
    padding: 4, borderRadius: 6,
  }}
  aria-label="Open menu"
>
  <Menu size={20} />
</button>

        <span style={{
          fontSize: 'clamp(15px, 3vw, 21px)',
          fontWeight: 700, color: '#fff',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          Welcome, <span style={{ color: '#A8CCFF' }}>{adminName}</span>
        </span>
      </div>

      {/* Right */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>

        {/* Plans & Users Quick Access (temporarily commented out)
        <button
          onClick={() => { window.location.href = '/saas-admin' }}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '7px 11px',
            background: 'rgba(234, 179, 8, 0.15)',
            border: '1px solid rgba(234, 179, 8, 0.4)',
            borderRadius: 10, color: '#facc15',
            fontWeight: 600, fontSize: 12, cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          title="Manage Plans, Real-time Limits & Platform Users"
        >
          <Crown size={14} color="#facc15" />
          <span className="cal-label">Plans & Users</span>
        </button>
        */}

        {/* Google Calendar — mobile pe sirf icon show karo */}
        {!checking && (
          connected ? (
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setTooltip(true)}
              onMouseLeave={() => setTooltip(false)}
            >
              {/* Desktop: full button */}
              <div className="cal-btn-full" style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '7px 13px',
                background: 'rgba(22,163,74,0.15)',
                border: '1px solid rgba(22,163,74,0.4)',
                borderRadius: 10, color: '#4ade80',
                fontWeight: 600, fontSize: 12, cursor: 'default',
              }}>
                <CalendarCheck size={14} />
                <span className="cal-label">Connected</span>
              </div>
              {tooltip && (
                <div style={{
                  position: 'absolute', top: '110%', right: 0, zIndex: 999,
                  background: '#2a2d3e', border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10, padding: '10px 14px',
                  fontSize: 12, color: '#9ca3b8', whiteSpace: 'nowrap',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                }}>
                  <p style={{ margin: 0, color: '#4ade80', fontWeight: 600, marginBottom: 4 }}>Google Calendar Synced</p>
                  <p style={{ margin: 0 }}>Follow-ups auto-synced</p>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={handleConnect}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '7px 10px',
                background: 'rgba(76,111,245,0.15)',
                border: '1px solid rgba(76,111,245,0.4)',
                borderRadius: 10, color: '#77a8ff',
                fontWeight: 600, fontSize: 12, cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(76,111,245,0.3)')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(76,111,245,0.15)')}
            >
              <CalendarPlus size={14} />
              <span className="cal-label">Connect Calendar</span>
            </button>
          )
        )}

        {/* Notification Bell */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setNotifOpen(o => !o)}
            style={{
              position: 'relative', background: notifOpen ? '#4c6ef5' : '#3b82f6',
              border: 'none', borderRadius: '50%',
              width: 36, height: 36,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#fff',
              transition: 'background 0.15s',
              boxShadow: urgentCount > 0 ? '0 0 0 3px rgba(239,68,68,0.3)' : 'none',
              flexShrink: 0,
            }}
            aria-label="Notifications"
          >
            <Bell size={16} />
            {totalCount > 0 && (
              <span style={{
                position: 'absolute', top: -4, right: -4,
                minWidth: 18, height: 18,
                background: urgentCount > 0 ? '#ef4444' : '#f97316',
                borderRadius: 9, border: '2px solid #565656',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 9, fontWeight: 700, color: '#fff',
                padding: '0 3px',
              }}>
                {totalCount > 99 ? '99+' : totalCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <NotificationPanel
              notifications={notifications}
              onClose={() => setNotifOpen(false)}
            />
          )}
        </div>

        {/* Admin Avatar */}
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: 'linear-gradient(135deg, #4c6ef5, #77a8ff)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, fontSize: 14,
          border: '2px solid rgba(255,255,255,0.2)',
          cursor: 'pointer', color: '#fff',
          flexShrink: 0,
        }}
          title={adminName}
        >
          {adminInitial}
        </div>
      </div>
    </header>
  )
}

// ─── App Layout ────────────────────────────────────────────────
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: '#3C3C3C' }}>
      <Navbar onMenuClick={() => setSidebarOpen(true)} />

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>

        {/* Desktop sidebar — md+ pe fixed left mein rehta hai */}
        <aside className="desktop-sidebar" style={{ alignSelf: 'flex-start', flexShrink: 0 }}>
          <SidebarContent />
        </aside>

        {/* Mobile/Tablet drawer — overlay style */}
        {sidebarOpen && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex' }}>
            {/* Backdrop */}
            <div
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)' }}
              onClick={() => setSidebarOpen(false)}
            />
            {/* Drawer */}
            <div style={{ position: 'relative', zIndex: 1, animation: 'slideRight 200ms ease both' }}>
              <SidebarContent onClose={() => setSidebarOpen(false)} />
            </div>
          </div>
        )}

        {/* Page content */}
        <main className="main-content" style={{ flex: 1, overflowY: 'auto' }}>
          <Outlet />
        </main>
      </div>

      <style>{`
        @keyframes slideRight {
          from { opacity: 0; transform: translateX(-100%); }
          to   { opacity: 1; transform: translateX(0); }
        }

        /* ── Mobile (<768px) ─────────────────────────── */
        .desktop-sidebar { display: none !important; }

        .main-content {
          padding: 16px 12px;
          width: 100%;
        }

        /* Calendar label chhupa do mobile pe */
        .cal-label { display: none; }

        /* ── Tablet (768px – 1023px) ─────────────────── */
        @media (min-width: 768px) {
          .desktop-sidebar { display: block !important; }

          .main-content {
            padding: 20px 20px 20px 0;
            /* sidebar width offset */
            margin-left: -282px;
            width: calc(100% + 282px);
            padding-left: 302px;
          }

          header { padding: 10px 20px !important; }
        }

        /* ── Desktop (1024px+) ───────────────────────── */
        @media (min-width: 1024px) {
          .cal-label { display: inline !important; }

          .main-content {
            padding: 24px 24px 24px 0;
            margin-left: -282px;
            width: calc(100% + 282px);
            padding-left: 306px;
          }

          header { padding: 10px 24px !important; }
        }

        /* ── Large Desktop (1280px+) ─────────────────── */
        @media (min-width: 1280px) {
          .main-content {
            padding-left: 320px;
          }
        }

        /* Prevent notif panel overflow on small screens */
        @media (max-width: 400px) {
          .notif-panel {
            right: -8px !important;
          }
        }

        /* Touch devices pe hover effects off */
        @media (hover: none) {
          button:hover, a:hover { opacity: 0.85; }
        }

        /* Safe area padding for notched phones */
        @supports (padding-bottom: env(safe-area-inset-bottom)) {
          .main-content {
            padding-bottom: max(16px, env(safe-area-inset-bottom));
          }
        }

        /* ── Sidebar Custom Scrollbar ── */
        .sidebar-scroll::-webkit-scrollbar {
          width: 5px;
        }
        .sidebar-scroll::-webkit-scrollbar-track {
          background: rgba(0, 0, 0, 0.12);
          border-radius: 8px;
        }
        .sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.22);
          border-radius: 8px;
        }
        .sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.4);
        }
      `}</style>
    </div>
  )
}