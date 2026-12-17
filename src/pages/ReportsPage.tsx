import { useState, useEffect } from "react";
import { format } from "date-fns";
import {
  Download,
  AlertCircle,
  TrendingUp,
  Users,
  CheckCircle,
  XCircle,
  Phone,
  Eye,
  Target,
  BarChart2,
  Award,
  Flame,
  Clock,
  Sparkles,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { fetchAgentPerformance, fetchLeads } from "@/lib/api";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useDailyReport, useStats, useFollowups,useLeads} from "@/hooks/useLeads";
import ExportDropdown from '@/components/modals/ExportDropdown'
const STATUS_COLORS: Record<string, string> = {
  New: "#1277e3",
  Contacted: "#f59e0b",
  Interested: "#ec4899",
  Negotiation: "#8b5cf6",
  Visitor: "#06b6d4",
  Closed: "#10b981",
  Lost: "#ef4444",
};

const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "#3c3c3c",
        border: "1px solid #e2e8f0",
        borderRadius: 10,
        padding: "8px 14px",
        boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
      }}
    >
      {label && (
        <p style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
          {label}
        </p>
      )}
      {payload.map((p: any) => (
        <p
          key={p.name}
          style={{ fontSize: 13, fontWeight: 700, color: p.fill || "#0f172a" }}
        >
          {p.name ?? p.dataKey}:{" "}
          <span style={{ color: "#0f172a" }}>{p.value}</span>
        </p>
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────
// Responsive helper — breakpoints for mobile / tablet / desktop(mac)
// (mobile <640px, tablet 640–1023px, desktop/mac ≥1024px)
// ✅ Same lightweight pattern used across the dashboard/leads/login pages.
// ─────────────────────────────────────────────────────────────────
function useViewport() {
  const [width, setWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;   // ✅ FIX — debounce
    const onResize = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => setWidth(window.innerWidth), 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(timeout);
    };
  }, []);

  return {
    width,
    isMobile:  width < 640,
    isTablet:  width >= 640 && width < 1024,
    isDesktop: width >= 1024,
  };
}

export default function ReportsPage() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = useState(today);

  // ✅ Responsive flags — drives layout-only tweaks below (grid stacking,
  //    header wrap, paddings). No data/logic depends on this.
  const { isMobile, isTablet, isDesktop } = useViewport();

  const { data: report } = useDailyReport(date);
  const { data: stats } = useStats();
  const { data: todayFU = [] } = useFollowups("today");
  const { data: agentPerf = [] } = useQuery({
    queryKey: ["agent-performance"],
    queryFn: fetchAgentPerformance,
    staleTime: 30_000,
  });
  const { data: topScoreData } = useQuery({
    queryKey: ["top-score-leads"],
    queryFn: () =>
      fetchLeads(
        {
          search: "",
          status: "",
          source: "",
          dateFrom: "",
          dateTo: "",
          sortBy: "score",
        },
        1
      ),
    staleTime: 30_000,
  });
  const topScoredLeads = (topScoreData?.data ?? []).filter((l) => (l.leadScore ?? 0) > 0).slice(0, 8);

  const newLeads = report?.newLeads ?? [];
  const updatedLeads = report?.updatedLeads ?? [];
  const followups = report?.followups ?? [];
  const allReportLeads = [...newLeads, ...updatedLeads];

  const byStatus = stats?.byStatus ?? {};
  const bySource = stats?.bySource ?? {};
  const totalLeads = stats?.total ?? 0;

  const newCount = byStatus["New"] ?? byStatus["new"] ?? 0;
  const contactedCount = byStatus["Contacted"] ?? byStatus["contacted"] ?? 0;
  const interestedCount = byStatus["Interested"] ?? byStatus["interested"] ?? 0;
  const closedCount = byStatus["Closed"] ?? byStatus["closed"] ?? 0;
  const lostCount = byStatus["Lost"] ?? byStatus["lost"] ?? 0;
  const negotiationCount = byStatus["Negotiation"] ?? byStatus["negotiation"] ?? 0;
  const visitorCount = byStatus["Visitor"] ?? byStatus["visitor"] ?? 0;

  const winRate =
    totalLeads > 0 ? Math.round((closedCount / totalLeads) * 100) : 0;
  const todayFollowups = stats?.todayFollowups ?? todayFU.length;
  const overdueFollowups = stats?.overdueFollowups ?? 0;

  // Aggregate all source keys cleanly without losing variants or extra sources
  const normalizedSources = Object.entries(bySource).reduce<Record<string, number>>((acc, [rawKey, count]) => {
    const k = (rawKey || "").trim().toLowerCase();
    let label = (rawKey || "").trim() || "Other";
    if (k === "facebook" || k === "fb" || k === "facebook_lead_ads") label = "Facebook";
    else if (k === "whatsapp" || k === "wa" || k.startsWith("whatsapp")) label = "WhatsApp";
    else if (k === "meta ads" || k === "meta_ads" || k === "metaads" || k === "meta") label = "Meta Ads";
    else if (k === "manual" || k === "admin-manual" || k === "admin") label = "Manual";
    else if (k === "import" || k === "imported" || k === "csv" || k === "excel") label = "Imported";
    acc[label] = (acc[label] || 0) + (Number(count) || 0);
    return acc;
  }, {});

  const facebookCount = normalizedSources["Facebook"] ?? 0;
  const whatsappCount = normalizedSources["WhatsApp"] ?? 0;
  const metaAdsCount = normalizedSources["Meta Ads"] ?? 0;
  const manualCount = normalizedSources["Manual"] ?? 0;
  const importedCount = normalizedSources["Imported"] ?? 0;

  const SOURCE_COLORS: Record<string, string> = {
    Facebook: "#4f46e5",
    WhatsApp: "#10b981",
    "Meta Ads": "#6366f1",
    Manual: "#64748b",
    Imported: "#0891b2",
  };
  const baseSourceOrder = ["Facebook", "WhatsApp", "Meta Ads", "Manual", "Imported"];
  const extraSourceKeys = Object.keys(normalizedSources).filter(
    (k) => !baseSourceOrder.includes(k) && (normalizedSources[k] ?? 0) > 0
  );
  const sourceRows = [...baseSourceOrder, ...extraSourceKeys].map((label) => ({
    label,
    value: normalizedSources[label] ?? 0,
    color: SOURCE_COLORS[label] ?? "#f59e0b",
  }));

  const statusData = [
    { name: "New", value: newCount, fill: STATUS_COLORS.New },
    { name: "Contacted", value: contactedCount, fill: STATUS_COLORS.Contacted },
    { name: "Interested", value: interestedCount, fill: STATUS_COLORS.Interested },
    { name: "Negotiation", value: negotiationCount, fill: STATUS_COLORS.Negotiation },
    { name: "Visitor", value: visitorCount, fill: STATUS_COLORS.Visitor },
    { name: "Closed", value: closedCount, fill: STATUS_COLORS.Closed },
    { name: "Lost", value: lostCount, fill: STATUS_COLORS.Lost },
  ];

  const downloadReport = () => {
    const rows: string[][] = [
      ["Name", "Status", "Source", "Phone", "Email", "Follow-up Date"],
      ...allReportLeads.map((l) => [
        l.name ?? "",
        l.status ?? "",
        l.source ?? "",
        l.phone ?? "",
        l.email ?? "",
        l.followup_date ?? "",
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const {data: exportData,} = useLeads({
    search: "",
    status: "",
    source: "",
    dateFrom: date,
    dateTo: date,},1)
const leads =exportData?.data ??[]

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 14 : isTablet ? 16 : 20 }}>
      {/* HEADER */}
      {/* ✅ Outer header now wraps so the title block and the action row
          can stack on mobile/tablet instead of overflowing. The action
          row's "no wrap" stays true to the original intent on desktop/mac
          (where there's room), but relaxes to wrap below that so
          Export/Date/Download don't get clipped on a phone. */}
       <div className="page-header" style={{
  background: "#3C3C3C",
  border: "1px solid rgba(255,255,255,.08)",
  borderRadius: 16,
  padding: isMobile ? "16px 16px" : isTablet ? "17px 20px" : "18px 22px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: 14,
  flexWrap: "wrap",
  gap: 14,
  boxShadow: "0 10px 30px rgba(0,0,0,.18)",
}}>
  <div>
    <h1 className="page-title" style={{ color: "#ffffff", fontSize: 26, fontWeight: 800, marginBottom: 4 }}>
      Daily Report
    </h1>
    <p className="page-sub" style={{ color: "#94a3b8", fontSize: 13 }}>
      Track performance ·{" "}
      {format(new Date(date + "T00:00:00"), "MMM d, yyyy")}
    </p>
  </div>

  {/* ✅ Export + Date + Download — one line on desktop/mac; wraps on
      mobile/tablet instead of overflowing */}
  <div
    style={{
      display: "flex",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: 10,
      flexWrap: isDesktop ? "nowrap" : "wrap",
    }}
  >
    <ExportDropdown leads={leads} />

    <input
      type="date"
      className="input-base"
      value={date}
      max={today}
      onChange={(e) => setDate(e.target.value)}
      style={{
        height: 36,
        background: "rgba(255,255,255,.04)",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 10,
        padding: "0 12px",
        color: "#ffffff",
        outline: "none",
      }}
    />

    <button
      className="btn-primary"
      onClick={downloadReport}
      style={{
        height: 36,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "0 16px",
        background: "linear-gradient(135deg,#2563eb,#4f46e5)",
        border: "none",
        borderRadius: 10,
        color: "#ffffff",
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      <Download size={13} />
      {date === today
        ? "Download Today"
        : `Download ${format(new Date(date + "T00:00:00"), "MMM d")}`}
    </button>
  </div>
</div>

      {/* STAT CARDS */}
      {/* (unchanged — repeat(auto-fit,minmax(155px,1fr)) already reflows
          the column count on its own at any viewport width) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))",
          gap: 12,
        }}
      >
        <StatCard
          title="Total Leads"
          value={totalLeads}
          color="#4c6ef5"
          icon={<Users size={15} color="#4c6ef5" />}
          bg="#eff4ff"
        />
        <StatCard
          title="New Today"
          value={newLeads.length}
          color="#0284c7"
          icon={<TrendingUp size={15} color="#0284c7" />}
          bg="#f0f9ff"
        />
        <StatCard
          title="Closed Won"
          value={closedCount}
          color="#16a34a"
          icon={<CheckCircle size={15} color="#16a34a" />}
          bg="#f0fdf4"
          sub={`${winRate}% win rate`}
        />
        <StatCard
          title="Lost"
          value={lostCount}
          color="#dc2626"
          icon={<XCircle size={15} color="#dc2626" />}
          bg="#fef2f2"
        />
        <StatCard
          title="Today Follow-ups"
          value={todayFollowups}
          color="#d97706"
          icon={<Phone size={15} color="#d97706" />}
          bg="#fffbeb"
        />
        <StatCard
          title="Overdue"
          value={overdueFollowups}
          color="#ef4444"
          icon={<AlertCircle size={15} color="#ef4444" />}
          bg="#fef2f2"
          urgent={overdueFollowups > 0}
        />
      </div>

      {/* INTERESTED + NEGOTIATION + VISITOR */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 12 }}>
        <div
          className="card"
          style={{
            padding: isMobile ? "16px 16px" : "18px 20px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            borderLeft: "4px solid #ec4899",
            background: "#3C3C3C",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,.08)",
            boxShadow: "0 10px 30px rgba(0,0,0,.18)",
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "rgba(236,72,153,.14)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Sparkles size={20} color="#f472b6" />
          </div>
          <div style={{ flex: 1 }}>
            <p
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#94a3b8",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Interested
            </p>
            <p
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: "#ffffff",
                lineHeight: 1.1,
                letterSpacing: "-0.02em",
              }}
            >
              {interestedCount}
            </p>
            <p style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
              Leads marked as interested
            </p>
          </div>
          {interestedCount > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                background: "rgba(236,72,153,.14)",
                color: "#f9a8d4",
                borderRadius: 20,
                padding: "4px 10px",
                border: "1px solid rgba(236,72,153,.25)",
                whiteSpace: "nowrap",
              }}
            >
              ✨ {interestedCount} warm
            </span>
          )}
        </div>
        <div
          className="card"
          style={{
            padding: isMobile ? "16px 16px" : "18px 20px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            borderLeft: "4px solid #8b5cf6",
            background:"#3C3C3C",
            borderRadius:16,
            border:"1px solid rgba(255,255,255,.08)",
            boxShadow:"0 10px 30px rgba(0,0,0,.18)"
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "rgba(139,92,246,.14)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Target size={20} color="#a78bfa" />
          </div>
          <div style={{ flex: 1 }}>
            <p
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#94a3b8",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Negotiation
            </p>
            <p
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: "#ffffff",
                lineHeight: 1.1,
                letterSpacing: "-0.02em",
              }}
            >
              {negotiationCount}
            </p>
            <p style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
              Leads in active deal stage
            </p>
          </div>
          {negotiationCount > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                background: "rgba(139,92,246,.14)",
                color: "#c4b5fd",
                borderRadius: 20,
                padding: "4px 10px",
                border: "1px solid rgba(139,92,246,.25)",
                whiteSpace: "nowrap",
              }}
            >
              🔥 {negotiationCount} active
            </span>
          )}
        </div>

        <div
          className="card"
          style={{
            padding: isMobile ? "16px 16px" : "18px 20px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            borderLeft: "4px solid #06b6d4",
            background:"#3C3C3C",
            borderRadius:16,
            border:"1px solid rgba(255,255,255,.08)",
            boxShadow:"0 10px 30px rgba(0,0,0,.18)"
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "rgba(6,182,212,.14)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Eye size={20} color="#22d3ee" />
          </div>
          <div style={{ flex: 1 }}>
            <p
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#94a3b8",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Visitors
            </p>
            <p
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: "#ffffff",
                lineHeight: 1.1,
                letterSpacing: "-0.02em",
              }}
            >
              {visitorCount}
            </p>
            <p style={{ fontSize: 12, color: "#9ca3af", marginTop: 2 }}>
              Leads with visitor status
            </p>
          </div>
          {visitorCount > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                background: "rgba(6,182,212,.14)",
                color: "#67e8f9",
                borderRadius: 20,
                padding: "4px 10px",
                border: "1px solid rgba(6,182,212,.25)",
                whiteSpace: "nowrap",
              }}
            >
              👁 {visitorCount} new
            </span>
          )}
        </div>
      </div>

      {/* CHARTS */}
      {/* ✅ Stacks to a single column on mobile so neither chart gets
          squeezed into an unreadable sliver. Recharts' ResponsiveContainer
          already handles the internal scaling at any width — this just
          controls whether the two cards share a row or not. */}
      <div
        style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.5fr 1fr", gap: 14 }}
      >
        <div className="card" style={{ padding: isMobile ? 16 : 20,background:"#3C3C3C",borderRadius:16,
          border:"1px solid rgba(255,255,255,.08)",boxShadow:"0 10px 30px rgba(0,0,0,.18)"

 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              marginBottom: 18,
            }}
          >
            <BarChart2 size={14} color="#818cf8" />
            <h3 style={{ fontSize: 14, fontWeight: 700, color: "#ffffff" }}>
              Lead Status Overview
            </h3>
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={statusData} barSize={28} barCategoryGap="24%">
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(255,255,255,.08)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10.5, fill: "#94a3b8", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                content={<ChartTooltip />}
                cursor={{ fill: "rgba(255,255,255,.04)" }}
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {statusData.map((e, i) => (
                  <Cell key={i} fill={e.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ padding: isMobile ? 16 : 20, background:"#3C3C3C",
              borderRadius:16,
              border:"1px solid rgba(255,255,255,.08)",
              boxShadow:"0 10px 30px rgba(0,0,0,.18)"}}>
          <h3
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "#ffffff ",
              marginBottom: 14,
             
            }}
          >
            Status Distribution
          </h3>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
             <Pie
                data={statusData.filter((d) => d.value > 0)}
                cx="50%"
                cy="50%"
                outerRadius={68}
                innerRadius={36}
                dataKey="value"
                paddingAngle={3}
                isAnimationActive={false}
              >
                {statusData
                  .filter((d) => d.value > 0)
                  .map((e, i) => (
                    <Cell key={i} fill={e.fill} stroke="#3C3C3C" strokeWidth={2} />
                  ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "5px 10px",
              marginTop: 8,
            }}
          >
            {statusData
              .filter((d) => d.value > 0)
              .map((d) => (
                <div
                  key={d.name}
                  style={{ display: "flex", alignItems: "center", gap: 5 }}
                >
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: d.fill,
                    }}
                  />
                  <span style={{ fontSize: 11, color: "#94a3b8" }}>
                    {d.name}{" "}
                    <strong style={{ color: "#ffffff" }}>{d.value}</strong>
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* STATUS + SOURCE */}
      {/* ✅ Stacks to a single column on mobile — same reasoning as the
          Negotiation/Visitor row above. Tablet/desktop unchanged. */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
        <div className="card" style={{ padding: isMobile ? 14 : 18,background:"#3C3C3C",borderRadius:16,border:"1px solid rgba(255,255,255,.08)",boxShadow:"0 10px 30px rgba(0,0,0,.18)" }}>
          <h3
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "#ffffff",
              marginBottom: 14,
            }}
          >
            Lead Status Breakdown
          </h3>
          {[
            { label: "New", value: newCount, color: STATUS_COLORS.New },
            {
              label: "Contacted",
              value: contactedCount,
              color: STATUS_COLORS.Contacted,
            },
            {
              label: "Interested",
              value: interestedCount,
              color: STATUS_COLORS.Interested,
            },
            {
              label: "Negotiation",
              value: negotiationCount,
              color: STATUS_COLORS.Negotiation,
            },
            {
              label: "Visitor",
              value: visitorCount,
              color: STATUS_COLORS.Visitor,
            },
            {
              label: "Closed",
              value: closedCount,
              color: STATUS_COLORS.Closed,
            },
            { label: "Lost", value: lostCount, color: STATUS_COLORS.Lost },
          ].map(({ label, value, color }) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 0",
                borderBottom: "1px solid rgba(255,255,255,.05)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: color,
                  }}
                />
                <span style={{ fontSize: 13, color: "#cbd5e1" }}>{label}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    height: 5,
                    width:
                      totalLeads > 0
                        ? `${Math.max(6, (value / totalLeads) * 80)}px`
                        : "6px",
                    background: color,
                    borderRadius: 99,
                    opacity: 0.35,
                    maxWidth: 80,
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color:"#fff",
                    background: `${color}22`,
                    padding: "2px 10px",
                    borderRadius: 99,
                    minWidth: 32,
                    textAlign: "center",
                  }}
                >
                  {value}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="card" style={{ padding: isMobile ? 14 : 18,background:"#3C3C3C",borderRadius:16,border:"1px solid rgba(255,255,255,.08)",boxShadow:"0 10px 30px rgba(0,0,0,.18)" }}>
          <h3
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "#ffffff",
              marginBottom: 14,
            }}
          >
            Lead Sources
          </h3>
          {sourceRows.map(({ label, value, color }) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 0",
                borderBottom: "1px solid rgba(255,255,255,.05)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: color,
                  }}
                />
                <span style={{ fontSize: 13, color: "#cbd5e1" }}>{label}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    height: 5,
                    width:
                      totalLeads > 0
                        ? `${Math.max(6, (value / totalLeads) * 80)}px`
                        : "6px",
                    background: color,
                    borderRadius: 99,
                    opacity: 0.4,
                    maxWidth: 80,
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#fff",
                    background: `${color}22`,
                    padding: "2px 10px",
                    borderRadius: 99,
                    minWidth: 32,
                    textAlign: "center",
                  }}
                >
                  {value}
                </span>
              </div>
            </div>
          ))}
          <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 12 }}>
            Total:{" "}
            <strong style={{ color: "#ffffff" }}>
              {sourceRows.reduce((sum, r) => sum + r.value, 0)}
            </strong>
          </p>
        </div>
      </div>

      {/* ACTIVITY METRICS */}
      {/* (unchanged grid — repeat(auto-fit,minmax(180px,1fr)) already
          reflows the column count on its own; only the card's own
          padding scales down on mobile) */}
      <div className="card" style={{ padding: isMobile ? 14 : 18,background:"#3C3C3C",borderRadius:16,border:"1px solid rgba(255,255,255,.08)",boxShadow:"0 10px 30px rgba(0,0,0,.18)"}}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 14,
          }}
        >
          <AlertCircle size={14} color="#ef4444" />
          <h3 style={{ fontSize: 14, fontWeight: 700, color: "#ffffff" }}>
            Activity Metrics
          </h3>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
            gap: 10,
          }}
        >
          {[
            {
              label: "Today's Follow-ups",
              value: todayFollowups,
              color: "#d97706",
            },
            {
              label: "Overdue Follow-ups",
              value: overdueFollowups,
              color: "#ef4444",
              urgent: overdueFollowups > 0,
            },
            {
              label: "Interested",
              value: interestedCount,
              color: "#ec4899",
            },
            {
              label: "In Negotiation",
              value: negotiationCount,
              color: "#8b5cf6",
            },
            { label: "Visitors", value: visitorCount, color: "#06b6d4" },
            { label: "Win Rate", value: `${winRate}%`, color: "#16a34a" },
            {
              label: "New (selected day)",
              value: newLeads.length,
              color: "#0284c7",
            },
          ].map((m) => (
            <div
              key={m.label}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 14px",
                borderRadius: 10,
                background: m.urgent ? "rgba(239,68,68,.12)" : "rgba(255,255,255,.04)",
                border: `1px solid ${m.urgent ? "rgba(239,68,68,.25)" : "rgba(255,255,255,.06)"}`,
              }}
            >
              <span style={{ fontSize: 12, color: "#cbd5e1" }}>{m.label}</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: m.color }}>
                {m.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* AGENT PERFORMANCE + TOP SCORED LEADS */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1.35fr 1fr",
          gap: 14,
        }}
      >
        {/* Agent Performance Table */}
        <div
          className="card"
          style={{
            padding: isMobile ? 14 : 18,
            background: "#3C3C3C",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,.08)",
            boxShadow: "0 10px 30px rgba(0,0,0,.18)",
            overflowX: "auto",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Award size={15} color="#a855f7" />
              <h3 style={{ fontSize: 14, fontWeight: 700, color: "#ffffff", margin: 0 }}>
                Agent Performance &amp; Conversion
              </h3>
            </div>
            <span style={{ fontSize: 11, color: "#94a3b8" }}>Round-Robin Active Team</span>
          </div>

          {agentPerf.length === 0 ? (
            <p style={{ fontSize: 12.5, color: "#94a3b8", padding: "18px 0" }}>
              No assigned agents yet. Assign leads or let auto round-robin assign incoming leads.
            </p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(255,255,255,.08)", color: "#94a3b8" }}>
                  <th style={{ padding: "8px 6px" }}>Agent</th>
                  <th style={{ padding: "8px 6px" }}>Assigned</th>
                  <th style={{ padding: "8px 6px" }}>Visitors</th>
                  <th style={{ padding: "8px 6px" }}>Closed</th>
                  <th style={{ padding: "8px 6px" }}>Conv %</th>
                  <th style={{ padding: "8px 6px" }}>Avg Response</th>
                  <th style={{ padding: "8px 6px" }}>Avg Score</th>
                </tr>
              </thead>
              <tbody>
                {agentPerf.map((a) => {
                  const respLabel =
                    a.avgResponseMinutes == null
                      ? "—"
                      : a.avgResponseMinutes < 60
                      ? `${a.avgResponseMinutes}m`
                      : `${Math.floor(a.avgResponseMinutes / 60)}h ${a.avgResponseMinutes % 60}m`;
                  return (
                    <tr key={a.name} style={{ borderBottom: "1px solid rgba(255,255,255,.05)" }}>
                      <td style={{ padding: "9px 6px", fontWeight: 600, color: "#f8fafc" }}>
                        <span
                          style={{
                            display: "inline-block",
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            background: a.isActive ? "#22c55e" : "#64748b",
                            marginRight: 7,
                          }}
                          title={a.isActive ? "Active in Round-Robin" : "Paused"}
                        />
                        {a.name}
                      </td>
                      <td style={{ padding: "9px 6px", color: "#cbd5e1" }}>{a.totalAssigned}</td>
                      <td style={{ padding: "9px 6px", color: "#38bdf8" }}>{a.visitors}</td>
                      <td style={{ padding: "9px 6px", color: "#4ade80", fontWeight: 700 }}>{a.closed}</td>
                      <td style={{ padding: "9px 6px" }}>
                        <span
                          style={{
                            padding: "2px 7px",
                            borderRadius: 99,
                            fontSize: 11,
                            fontWeight: 700,
                            background: a.conversionRate >= 15 ? "rgba(34,197,94,.16)" : "rgba(148,163,184,.14)",
                            color: a.conversionRate >= 15 ? "#86efac" : "#cbd5e1",
                          }}
                        >
                          {a.conversionRate}%
                        </span>
                      </td>
                      <td style={{ padding: "9px 6px", color: "#cbd5e1" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Clock size={11} color="#94a3b8" /> {respLabel}
                        </span>
                      </td>
                      <td style={{ padding: "9px 6px", color: "#fcd34d", fontWeight: 700 }}>
                        {a.avgLeadScore}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* High-Score Leads Priority Card */}
        <div
          className="card"
          style={{
            padding: isMobile ? 14 : 18,
            background: "#3C3C3C",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,.08)",
            boxShadow: "0 10px 30px rgba(0,0,0,.18)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Flame size={15} color="#f97316" />
              <h3 style={{ fontSize: 14, fontWeight: 700, color: "#ffffff", margin: 0 }}>
                Smart Priority Leads (Score)
              </h3>
            </div>
            <span style={{ fontSize: 11, color: "#94a3b8" }}>0–100</span>
          </div>

          {topScoredLeads.length === 0 ? (
            <p style={{ fontSize: 12.5, color: "#94a3b8", padding: "18px 0" }}>
              Lead scores appear as leads interact or get updated.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {topScoredLeads.map((l) => {
                const sc = l.leadScore ?? 0;
                const isHigh = sc >= 70;
                return (
                  <div
                    key={l.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "8px 10px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,.04)",
                      border: "1px solid rgba(255,255,255,.06)",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#ffffff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {l.name}
                      </div>
                      <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {l.assigned_to ? `${l.assigned_to} · ` : ""}
                        {(l.scoreFactors && l.scoreFactors.slice(0, 2).join(", ")) || l.status}
                      </div>
                    </div>
                    <span
                      title={(l.scoreFactors ?? []).join(" · ")}
                      style={{
                        flexShrink: 0,
                        fontSize: 11.5,
                        fontWeight: 800,
                        padding: "3px 9px",
                        borderRadius: 99,
                        background: isHigh ? "rgba(239,68,68,.18)" : "rgba(245,158,11,.18)",
                        color: isHigh ? "#fca5a5" : "#fcd34d",
                        border: isHigh ? "1px solid rgba(239,68,68,.35)" : "1px solid rgba(245,158,11,.35)",
                      }}
                    >
                      {isHigh ? "🔥" : "⚡"} {sc}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* FOLLOW-UP LIST */}
      {/* (unchanged — rows have no fixed widths/forced single-line
          constraints, so they already adapt fine at any viewport width) */}
      {followups.length > 0 && (
        <div className="card" style={{ padding: isMobile ? 14 : 18,background:"#3C3C3C",borderRadius:16,border:"1px solid rgba(255,255,255,.08)",boxShadow:"0 10px 30px rgba(0,0,0,.18)" }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 ,color: "#ffffff",}}>
            Follow-ups · {format(new Date(date + "T00:00:00"), "MMM d, yyyy")}
            <span
              style={{
                marginLeft: 8,
                background: "rgba(255,255,255,.08)",
                color: "#cbd5e1",
                fontSize: 11,
                fontWeight: 700,
                borderRadius: 20,
                padding: "2px 8px",
              }}
            >
              {followups.length}
            </span>
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {followups.slice(0, 10).map((l) => (
              <div
                key={l.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "9px 12px",
                  background: "rgba(255,255,255,.04)",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,.06)",
                }}
              >
                <div>
                  <p
                    style={{ fontSize: 13, fontWeight: 600, color: "#ffffff" }}
                  >
                    {l.name}
                  </p>
                  <p style={{ fontSize: 12, color: "#94a3b8" }}>
                    {l.followup_note || "No note"}
                  </p>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "3px 10px",
                    borderRadius: 99,
                    background: STATUS_COLORS[l.status]
                      ? `${STATUS_COLORS[l.status]}22`
                      : "rgba(255,255,255,.08)",
                    color: STATUS_COLORS[l.status] ?? "#f8fafc",
                  }}
                >
                  {l.status}
                </span>
              </div>
            ))}
            {followups.length > 10 && (
              <p
                style={{ fontSize: 12, color: "#94a3b8", textAlign: "center" }}
              >
                +{followups.length - 10} more — download CSV to see all
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({title,value,color,icon,bg,sub,urgent,}:
   {title: string;value: number | string;color: string;icon: React.ReactNode;bg: string;sub?: string;urgent?: boolean;
}) {
  return (
    <div className="card"style={{ padding: 16,background: "#3C3C3C",border: urgent? "1px solid #ef4444": "1px solid rgba(255,255,255,.08)",borderRadius: 16,boxShadow: "0 10px 30px rgba(0,0,0,.18)",
      }}>
      <div style={{display: "flex",alignItems: "flex-start",justifyContent: "space-between",marginBottom: 10,
        }}>
        <p style={{fontSize: 10,fontWeight: 600,color: "#94a3b8",textTransform: "uppercase",letterSpacing: "0.05em",
          }}>
          {title}
        </p>

        <div
          style={{ width: 30,height: 30,borderRadius: 8, background: "rgba(255,255,255,.08)",display: "flex", alignItems: "center",justifyContent: "center",
          }}>
          {icon}
        </div>
      </div>

      <p style={{fontSize: 24,fontWeight: 800,color: urgent ? "#ef4444" : "#ffffff",lineHeight: 1,letterSpacing: "-0.02em",
        }}>
        {value}
      </p>

      {sub && (
        <p style={{fontSize: 11,color: "#9ca3af",marginTop: 4,
          }}>
          {sub}
        </p>
      )}
    </div>
  );
}