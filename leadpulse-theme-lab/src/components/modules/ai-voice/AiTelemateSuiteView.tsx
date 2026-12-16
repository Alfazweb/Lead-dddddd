'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import * as echarts from 'echarts';
import { EChartBox } from '../../charts/EChartBox';
import { themeLabApi } from '../../../lib/api';
import { useApp, resolveActiveDateRange } from '../../../context/AppContext';
import { CustomerJourneyItem, JourneyFilterState, JourneySummary } from '../../../lib/types';
import { buildPathForModule, getPageTitleForModule, syncBrowserUrl } from '../../../lib/routeSync';
import { AnimatedNumber } from '../../ui/AnimatedNumber';
import { MiniBarChart, MiniBarDetail } from '../../dashboard/MiniBarChart';
import { LeadsTableSection } from '../../leads/LeadsTableSection';
import { ALL_JOURNEY_COLUMNS, AiCrmQuickTabId, JourneyFilterBar } from '../../journeys/JourneyFilterBar';
import { JourneyDetailDrawer } from '../../journeys/JourneyDetailDrawer';
import { AiCampaignsStudio } from './AiCampaignsStudio';
import { AiAgentsStudio } from './AiAgentsStudio';
import {
  Bot,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  IndianRupee,
  Sparkles,
  Plus,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Eye,
  Upload,
  Settings,
  X,
  Calendar as CalendarIcon,
} from 'lucide-react';

export type AiSuiteTab = 'overview' | 'campaigns' | 'agents' | 'knowledge' | 'crm';

interface AiTelemateSuiteViewProps {
  initialTab?: AiSuiteTab;
}

const PROVIDER_OPTIONS = [
  { id: 'MOCK_DUMMY', label: 'Dummy Voice API (Safe Mode · 0 Real Calls)', defaultUrl: 'mock://dummy-voice-sandbox' },
  { id: 'AITELEMATE', label: 'AiTeleMate Voice API (Commented / Disconnected)', defaultUrl: 'https://api.aitelemate.com/api/v1' },
  { id: 'VAPI', label: 'Vapi Voice AI (Schema Ready)', defaultUrl: 'https://api.vapi.ai' },
  { id: 'RETELL', label: 'Retell AI Voice (Schema Ready)', defaultUrl: 'https://api.retellai.com' },
  { id: 'BLAND', label: 'Bland AI Calling (Schema Ready)', defaultUrl: 'https://api.bland.ai/v1' },
  { id: 'CUSTOM_REST', label: 'Custom Voice REST API', defaultUrl: '' },
] as const;

const suiteMemoryCache = new Map<
  string,
  { overview: any; agents: any[]; campaignsData: any; kbDocs: any[]; crmRows?: CustomerJourneyItem[]; crmSummary?: JourneySummary; crmTotal?: number; crmTotalPages?: number; ts: number }
>();

// Enable EVERY Lead Management column + EVERY new AI Calling telemetry column inside AI CRM
const ALL_CRM_COLUMNS_VISIBLE: Record<string, boolean> = ALL_JOURNEY_COLUMNS.reduce<Record<string, boolean>>(
  (acc, col) => {
    acc[col.key] = true;
    return acc;
  },
  {}
);

const ZERO_AI_SUMMARY: JourneySummary = {
  totalJourneys: 0,
  capturedJourneys: 0,
  failedOnlyJourneys: 0,
  recoveredJourneys: 0,
  upgradedJourneys: 0,
  testJourneys: 0,
  grossRevenueInr: 0,
  totalFeeInr: 0,
  totalTaxInr: 0,
  netRevenueInr: 0,
  refundInr: 0,
  totalFailedAttempts: 0,
  aiCalledJourneys: 0,
  aiRecoveredJourneys: 0,
  totalMetaSpendInr: 0,
};

const INITIAL_AI_CRM_FILTERS: JourneyFilterState = {
  quickTab: 'ALL',
  finalStatus: 'FAILED',
  recoveredOnly: false,
  upgradeStatus: 'ALL',
  minFailedCount: 0,
  landingFunnel: 'ALL',
  reportLanguage: 'ALL',
  metaCampaignId: 'ALL',
  metaAdsetId: 'ALL',
  metaAdId: 'ALL',
  placement: 'ALL',
  attributionStatus: 'ALL',
  paymentMethod: 'ALL',
  propertyType: 'ALL',
  aiCallStatus: 'NOT_CALLED',
  aiCallOutcome: 'ALL',
  aiSentiment: 'ALL',
  aiRecoveryLink: 'ALL',
  excludeTests: true,
  search: '',
};

function getAttemptedAmountInr(row: any, fallbackTicket = 1499): number {
  const cap = Number(row?.total_captured_revenue_inr || 0);
  if (cap > 0) return cap;
  const tl: any[] = Array.isArray(row?.attempts_timeline) ? row.attempts_timeline : [];
  const maxTry = Math.max(0, ...tl.map((a) => Number(a?.amountInr || 0)));
  return maxTry > 0 ? maxTry : fallbackTicket;
}

type ChartSeriesKey = 'failedPoolInr' | 'aiCalls' | 'outboundCalls' | 'inboundCalls' | 'aiRecoveredInr';

function AiPerformanceMultiChart({
  data,
  dateBadge,
}: {
  data: Array<{
    date: string;
    dayLabel: string;
    failedLeads: number;
    failedPoolInr: number;
    aiCalls: number;
    outboundCalls: number;
    inboundCalls: number;
    aiRecoveredInr: number;
  }>;
  dateBadge: string;
}) {
  const [hoverIdx, setHoverIdx] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const [visible, setVisible] = useState<Record<ChartSeriesKey, boolean>>({
    failedPoolInr: true,
    aiCalls: true,
    outboundCalls: true,
    inboundCalls: true,
    aiRecoveredInr: true,
  });

  const toggle = (k: ChartSeriesKey) => setVisible((p) => ({ ...p, [k]: !p[k] }));

  const points =
    data.length > 0
      ? data
      : [
          { date: 'start', dayLabel: 'Start', failedLeads: 0, failedPoolInr: 0, aiCalls: 0, outboundCalls: 0, inboundCalls: 0, aiRecoveredInr: 0 },
          { date: 'mid', dayLabel: 'Mid', failedLeads: 0, failedPoolInr: 0, aiCalls: 0, outboundCalls: 0, inboundCalls: 0, aiRecoveredInr: 0 },
          { date: 'end', dayLabel: 'End', failedLeads: 0, failedPoolInr: 0, aiCalls: 0, outboundCalls: 0, inboundCalls: 0, aiRecoveredInr: 0 },
        ];

  const rawPeak = points.reduce(
    (m, p) => Math.max(m, visible.failedPoolInr ? p.failedPoolInr : 0, visible.aiRecoveredInr ? p.aiRecoveredInr : 0),
    0
  );
  const stepUnit = rawPeak > 50000 ? 10000 : rawPeak > 15000 ? 5000 : 1000;
  const maxVal = rawPeak > 0 ? Math.max(4000, Math.ceil((rawPeak * 1.15) / stepUnit) * stepUnit) : 10000;
  const tickStep = Math.round(maxVal / 4);
  const yTicks = [maxVal, tickStep * 3, tickStep * 2, tickStep, 0];

  const maxCallPeak = Math.max(10, ...points.map((p) => Math.max(p.aiCalls, p.outboundCalls, p.inboundCalls)));

  const width = 760;
  const height = 244;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const safeIdx = Math.min(points.length - 1, Math.max(0, hoverIdx));
  const getX = (i: number) => (points.length === 1 ? padLeft + chartW / 2 : padLeft + (i / Math.max(1, points.length - 1)) * chartW);
  const getY = (v: number) => padTop + chartH - (Math.max(0, v) / maxVal) * chartH;
  const getCallY = (v: number) => padTop + chartH - (Math.max(0, v) / maxCallPeak) * chartH;

  const makeSmoothPath = (vals: number[], yFn: (v: number) => number) => {
    if (!vals.length) return '';
    if (vals.length === 1) {
      const y = yFn(vals[0]);
      return `M ${padLeft} ${y} L ${width - padRight} ${y}`;
    }
    const pts = vals.map((v, i) => ({ x: getX(i), y: yFn(v) }));
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(i + 2, pts.length - 1)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(padTop + chartH, Math.max(padTop, p1.y + (p2.y - p0.y) / 6));
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(padTop + chartH, Math.max(padTop, p2.y - (p3.y - p1.y) / 6));
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return d;
  };

  const failPath = makeSmoothPath(points.map((p) => p.failedPoolInr), getY);
  const failArea = `${failPath} L ${points.length === 1 ? width - padRight : getX(points.length - 1)} ${padTop + chartH} L ${points.length === 1 ? padLeft : getX(0)} ${padTop + chartH} Z`;
  const recPath = makeSmoothPath(points.map((p) => p.aiRecoveredInr), getY);
  const totalCallPath = makeSmoothPath(points.map((p) => p.aiCalls), getCallY);
  const outPath = makeSmoothPath(points.map((p) => p.outboundCalls), getCallY);
  const inPath = makeSmoothPath(points.map((p) => p.inboundCalls), getCallY);

  const labelStep = points.length <= 7 ? 1 : Math.max(1, Math.ceil(points.length / 7));
  const hoverPt = points[safeIdx] || points[0];
  const hoverX = getX(safeIdx);

  const pills: Array<{ key: ChartSeriesKey; label: string; dot: string; activeBg: string }> = [
    { key: 'failedPoolInr', label: 'Failed Pool ₹', dot: 'bg-rose-500', activeBg: 'bg-rose-50 border-rose-200 text-rose-700' },
    { key: 'aiCalls', label: 'Total Calls', dot: 'bg-[#7c3aed]', activeBg: 'bg-violet-50 border-violet-200 text-[#6d28d9]' },
    { key: 'outboundCalls', label: 'Outbound Calls', dot: 'bg-indigo-500', activeBg: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
    { key: 'inboundCalls', label: 'Inbound Calls', dot: 'bg-sky-500', activeBg: 'bg-sky-50 border-sky-200 text-sky-700' },
    { key: 'aiRecoveredInr', label: 'AI Recovered ₹', dot: 'bg-emerald-500', activeBg: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  ];

  return (
    <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] font-bold text-[#1e1b4b] tracking-tight">AI Calling &amp; Recovery Performance</h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-violet-50 border border-violet-200/70 text-[11px] font-semibold text-[#6d28d9]">
              <CalendarIcon className="w-3 h-3" /> {dateBadge}
            </span>
          </div>
          <p className="text-[12px] text-[#64748b] mt-0.5">
            Total Calls, Inbound vs Outbound, Failed Pool &amp; AI Recovered Revenue · Daily Trend
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-3 mb-2">
        {pills.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => toggle(p.key)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
              visible[p.key] ? p.activeBg : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${p.dot}`} />
            {p.label}
          </button>
        ))}
      </div>

      <div className="relative w-full mt-1" onMouseLeave={() => setIsHovering(false)}>
        {isHovering && hoverPt && (
          <div className="mb-2 inline-flex flex-wrap items-center gap-3 px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 shadow-sm text-[11.5px] font-semibold tabular-nums">
            <span className="text-[#0f172a] font-bold">{hoverPt.dayLabel}</span>
            <span className="text-rose-700">• Pool: ₹{hoverPt.failedPoolInr.toLocaleString('en-IN')} ({hoverPt.failedLeads})</span>
            <span className="text-[#6d28d9]">• Total: {hoverPt.aiCalls}</span>
            <span className="text-indigo-700">• Out: {hoverPt.outboundCalls}</span>
            <span className="text-sky-700">• In: {hoverPt.inboundCalls}</span>
            <span className="text-emerald-700">• Rec: ₹{hoverPt.aiRecoveredInr.toLocaleString('en-IN')}</span>
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[230px] overflow-visible cursor-crosshair"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const norm = Math.max(0, Math.min(1, (relX - padLeft) / chartW));
            setHoverIdx(Math.round(norm * Math.max(0, points.length - 1)));
            setIsHovering(true);
          }}
        >
          <defs>
            <linearGradient id="aiFailAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((val, i) => {
            const y = getY(val);
            return (
              <g key={i}>
                <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#64748b">
                  {val >= 1000 ? `₹${Math.round(val / 1000)}k` : `₹${val}`}
                </text>
              </g>
            );
          })}

          {visible.failedPoolInr && (
            <>
              <path d={failArea} fill="url(#aiFailAreaGrad)" />
              <path d={failPath} fill="none" stroke="#f43f5e" strokeWidth="2.3" strokeLinecap="round" />
            </>
          )}
          {visible.aiCalls && <path d={totalCallPath} fill="none" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" />}
          {visible.outboundCalls && <path d={outPath} fill="none" stroke="#4f46e5" strokeWidth="1.8" strokeDasharray="4 3" />}
          {visible.inboundCalls && <path d={inPath} fill="none" stroke="#0ea5e9" strokeWidth="1.8" strokeDasharray="3 3" />}
          {visible.aiRecoveredInr && <path d={recPath} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />}

          {isHovering && (
            <g>
              <line x1={hoverX} x2={hoverX} y1={padTop} y2={padTop + chartH} stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1" />
              {visible.failedPoolInr && <circle cx={hoverX} cy={getY(hoverPt.failedPoolInr)} r="4.5" fill="#f43f5e" stroke="#fff" strokeWidth="2" />}
              {visible.aiCalls && <circle cx={hoverX} cy={getCallY(hoverPt.aiCalls)} r="4" fill="#7c3aed" stroke="#fff" strokeWidth="2" />}
              {visible.aiRecoveredInr && <circle cx={hoverX} cy={getY(hoverPt.aiRecoveredInr)} r="4" fill="#10b981" stroke="#fff" strokeWidth="2" />}
            </g>
          )}

          {points.map((p, i) =>
            i % labelStep === 0 || i === points.length - 1 ? (
              <text key={p.date + i} x={getX(i)} y={height - 4} textAnchor="middle" fontSize="10.5" fill="#64748b">
                {p.dayLabel}
              </text>
            ) : null
          )}
        </svg>
      </div>
    </div>
  );
}

export const AiTelemateSuiteView: React.FC<AiTelemateSuiteViewProps> = ({ initialTab = 'overview' }) => {
  const { selectedCompany, selectedVertical, dateRange, customDateRange } = useApp();
  const wsCacheKey = `${selectedCompany}:${selectedVertical}`;
  const cachedInit = suiteMemoryCache.get(wsCacheKey);
  const [activeTab, setActiveTab] = useState<AiSuiteTab>(initialTab);
  const [funnelMode, setFunnelMode] = useState<'USERS' | 'VALUE'>('USERS');
  const [loading, setLoading] = useState(!cachedInit?.overview);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [overview, setOverview] = useState<any>(cachedInit?.overview || null);
  const [agents, setAgents] = useState<any[]>(cachedInit?.agents || []);
  const [campaignsData, setCampaignsData] = useState<{
    local: any[];
    remote: any[];
    phoneNumbers: any[];
    credits: number | null;
    connected: boolean;
  }>(
    cachedInit?.campaignsData || { local: [], remote: [], phoneNumbers: [], credits: null, connected: false }
  );
  const [kbDocs, setKbDocs] = useState<any[]>(cachedInit?.kbDocs || []);

  // CRM State (Full 34 Lead Management + AI columns with Cascade Filter)
  const [crmRows, setCrmRows] = useState<CustomerJourneyItem[]>([]);
  const [crmSummary, setCrmSummary] = useState<JourneySummary>(ZERO_AI_SUMMARY);
  const [crmFilterOptions, setCrmFilterOptions] = useState<any>({});
  const [crmVisibleColumns, setCrmVisibleColumns] = useState<Record<string, boolean>>(ALL_CRM_COLUMNS_VISIBLE);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmPage, setCrmPage] = useState(1);
  const [crmPageSize, setCrmPageSize] = useState(10);
  const [crmTotal, setCrmTotal] = useState(0);
  const [crmTotalPages, setCrmTotalPages] = useState(1);
  const [aiQuickTab, setAiQuickTab] = useState<AiCrmQuickTabId>('FAILED_UNCALLED');
  const [crmFilters, setCrmFilters] = useState<JourneyFilterState>(INITIAL_AI_CRM_FILTERS);
  const [debouncedCrmSearch, setDebouncedCrmSearch] = useState('');
  const [selectedJourney, setSelectedJourney] = useState<CustomerJourneyItem | null>(null);
  const [selectedJourneyTab, setSelectedJourneyTab] = useState<'overview' | 'meta' | 'telemate' | 'raw'>('overview');

  // Provider / Local Agent / KB Modals
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [cfgProviderId, setCfgProviderId] = useState('AITELEMATE');
  const [cfgBaseUrl, setCfgBaseUrl] = useState('https://api.aitelemate.com/api/v1');
  const [savingCfg, setSavingCfg] = useState(false);

  const [showKbModal, setShowKbModal] = useState(false);
  const [kbTitle, setKbTitle] = useState('');
  const [kbUrl, setKbUrl] = useState('');
  const [kbContent, setKbContent] = useState('');
  const [savingKb, setSavingKb] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const resolvedDates = useMemo(() => resolveActiveDateRange(dateRange, customDateRange), [dateRange, customDateRange]);
  const dateBadgeLabel = useMemo(() => {
    if (resolvedDates.startDate && resolvedDates.endDate) return `${resolvedDates.startDate} to ${resolvedDates.endDate}`;
    return dateRange === 'ALL_TIME' ? 'All Time' : String(dateRange || 'All Time').replace(/_/g, ' ');
  }, [resolvedDates, dateRange]);

  const navigateSuite = (tab: AiSuiteTab) => {
    const mod =
      tab === 'campaigns'
        ? 'ai-campaigns'
        : tab === 'agents'
          ? 'ai-agents'
          : tab === 'knowledge'
            ? 'ai-knowledge'
            : tab === 'crm'
              ? 'ai-crm-calls'
              : 'ai-voice';
    setActiveTab(tab);
    syncBrowserUrl(buildPathForModule(mod), { title: getPageTitleForModule(mod) });
    if (typeof window !== 'undefined') window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const refreshCampaignsOnly = useCallback(async () => {
    const campRes = await themeLabApi.getAiVoiceCampaigns().catch(() => ({ data: { remote: [], local: [] } }));
    const nextCamp = {
      local: Array.isArray(campRes?.data?.local) ? campRes.data.local : [],
      remote: Array.isArray(campRes?.data?.remote) ? campRes.data.remote : [],
      phoneNumbers: Array.isArray(campRes?.data?.phoneNumbers) ? campRes.data.phoneNumbers : (overview?.provider?.phoneNumbers || []),
      credits: campRes?.data?.credits ?? overview?.provider?.credits ?? null,
      connected: Boolean(campRes?.data?.connected ?? overview?.provider?.connected),
    };
    setCampaignsData(nextCamp);
    const prev = suiteMemoryCache.get(wsCacheKey) || ({ overview: null, agents: [], kbDocs: [], ts: 0 } as any);
    suiteMemoryCache.set(wsCacheKey, { ...prev, campaignsData: nextCamp, ts: Date.now() });
  }, [overview?.provider?.credits, overview?.provider?.connected, overview?.provider?.phoneNumbers, wsCacheKey]);

  const loadSuite = useCallback(async () => {
    const cached = suiteMemoryCache.get(wsCacheKey);
    if (cached?.overview) {
      setOverview(cached.overview);
      setAgents(cached.agents || []);
      if (cached.campaignsData) setCampaignsData(cached.campaignsData);
      setKbDocs(cached.kbDocs || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      // Prioritize ONLY the currently open sub-tab first so UI paints fast; warm secondary tabs cleanly
      if (activeTab === 'agents') {
        const agRes = await themeLabApi.getAiVoiceAgents().catch(() => ({ data: [] }));
        const agList = Array.isArray(agRes?.data) ? agRes.data : [];
        setAgents(agList);
        const prev = suiteMemoryCache.get(wsCacheKey) || ({ overview: null, kbDocs: [] } as any);
        suiteMemoryCache.set(wsCacheKey, { ...prev, agents: agList, ts: Date.now() });
        setLoading(false);
        return;
      }

      if (activeTab === 'campaigns') {
        const [campRes, agRes] = await Promise.all([
          themeLabApi.getAiVoiceCampaigns().catch(() => ({ data: { remote: [], local: [] } })),
          themeLabApi.getAiVoiceAgents().catch(() => ({ data: [] })),
        ]);
        const agList = Array.isArray(agRes?.data) ? agRes.data : [];
        const campObj = {
          local: Array.isArray(campRes?.data?.local) ? campRes.data.local : [],
          remote: Array.isArray(campRes?.data?.remote) ? campRes.data.remote : [],
          phoneNumbers: Array.isArray(campRes?.data?.phoneNumbers) ? campRes.data.phoneNumbers : [],
          credits: campRes?.data?.credits ?? null,
          connected: Boolean(campRes?.data?.connected),
        };
        setAgents(agList);
        setCampaignsData(campObj);
        const prev = suiteMemoryCache.get(wsCacheKey) || ({ overview: null, kbDocs: [] } as any);
        suiteMemoryCache.set(wsCacheKey, { ...prev, agents: agList, campaignsData: campObj, ts: Date.now() });
        setLoading(false);
        return;
      }

      if (activeTab === 'crm') {
        const ovRes = await themeLabApi
          .getAiVoiceOverview({ startDate: resolvedDates.startDate, endDate: resolvedDates.endDate })
          .catch(() => ({ data: null }));
        const ov = ovRes?.data || null;
        if (ov) {
          setOverview(ov);
          const prev = suiteMemoryCache.get(wsCacheKey) || ({ agents: [], kbDocs: [] } as any);
          suiteMemoryCache.set(wsCacheKey, { ...prev, overview: ov, ts: Date.now() });
        }
        setLoading(false);
        return;
      }

      const [ovRes, agRes, campRes, kbRes] = await Promise.all([
        themeLabApi.getAiVoiceOverview({ startDate: resolvedDates.startDate, endDate: resolvedDates.endDate }).catch(() => ({ data: null })),
        themeLabApi.getAiVoiceAgents().catch(() => ({ data: [] })),
        themeLabApi.getAiVoiceCampaigns().catch(() => ({ data: { remote: [], local: [] } })),
        themeLabApi.getAiVoiceKnowledgeBase().catch(() => ({ data: [] })),
      ]);
      const ov = ovRes?.data || null;
      const agList = Array.isArray(agRes?.data) ? agRes.data : [];
      const campObj = {
        local: Array.isArray(campRes?.data?.local) ? campRes.data.local : [],
        remote: Array.isArray(campRes?.data?.remote) ? campRes.data.remote : [],
        phoneNumbers: Array.isArray(campRes?.data?.phoneNumbers) ? campRes.data.phoneNumbers : (ov?.provider?.phoneNumbers || []),
        credits: campRes?.data?.credits ?? ov?.provider?.credits ?? null,
        connected: Boolean(campRes?.data?.connected ?? ov?.provider?.connected),
      };
      const kbList = Array.isArray(kbRes?.data) ? kbRes.data : [];
      setOverview(ov);
      setAgents(agList);
      setCampaignsData(campObj);
      setKbDocs(kbList);
      suiteMemoryCache.set(wsCacheKey, { overview: ov, agents: agList, campaignsData: campObj, kbDocs: kbList, ts: Date.now() });
      if (ov?.provider) {
        setCfgProviderId(ov.provider.providerId || 'AITELEMATE');
        setCfgBaseUrl(ov.provider.baseUrl || 'https://api.aitelemate.com/api/v1');
      }
    } finally {
      setLoading(false);
    }
  }, [wsCacheKey, activeTab, selectedCompany, selectedVertical, resolvedDates.startDate, resolvedDates.endDate]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedCrmSearch(crmFilters.search || ''), 200);
    return () => clearTimeout(t);
  }, [crmFilters.search]);

  useEffect(() => {
    setCrmPage(1);
  }, [resolvedDates.startDate, resolvedDates.endDate, debouncedCrmSearch, crmFilters]);

  const handleAiQuickTabChange = useCallback((tab: AiCrmQuickTabId) => {
    setAiQuickTab(tab);
    setCrmPage(1);
    setCrmFilters((prev) => {
      if (tab === 'FAILED_UNCALLED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'FAILED', aiCallStatus: 'ALL', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      if (tab === 'AI_CALLED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', aiCallStatus: 'QUEUED,CONNECTED,PAYMENT_LINK_SENT,RECOVERED_BY_AI,NO_ANSWER,FOLLOW_UP,INBOUND', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      if (tab === 'AI_LINK_SENT') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', aiCallStatus: 'ALL', aiRecoveryLink: 'SENT', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      if (tab === 'AI_RECOVERED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', aiCallStatus: 'RECOVERED_BY_AI', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      if (tab === 'CAPTURED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'CAPTURED', aiCallStatus: 'ALL', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', aiCallStatus: 'ALL', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
    });
  }, []);

  const loadCrmJourneys = useCallback(async () => {
    setCrmLoading(true);
    try {
      const res = await themeLabApi.getJourneys({
        page: crmPage,
        limit: crmPageSize,
        startDate: resolvedDates.startDate,
        endDate: resolvedDates.endDate,
        search: debouncedCrmSearch.trim() || undefined,
        finalStatus: crmFilters.finalStatus !== 'ALL' ? crmFilters.finalStatus : undefined,
        recoveredOnly: crmFilters.recoveredOnly || undefined,
        upgradeStatus: crmFilters.upgradeStatus !== 'ALL' ? crmFilters.upgradeStatus : undefined,
        minFailedCount: crmFilters.minFailedCount > 0 ? crmFilters.minFailedCount : undefined,
        landingFunnel: crmFilters.landingFunnel !== 'ALL' ? crmFilters.landingFunnel : undefined,
        reportLanguage: crmFilters.reportLanguage !== 'ALL' ? crmFilters.reportLanguage : undefined,
        metaCampaignId: crmFilters.metaCampaignId !== 'ALL' ? crmFilters.metaCampaignId : undefined,
        metaAdsetId: crmFilters.metaAdsetId !== 'ALL' ? crmFilters.metaAdsetId : undefined,
        metaAdId: crmFilters.metaAdId !== 'ALL' ? crmFilters.metaAdId : undefined,
        placement: crmFilters.placement !== 'ALL' ? crmFilters.placement : undefined,
        attributionStatus: crmFilters.attributionStatus !== 'ALL' ? crmFilters.attributionStatus : undefined,
        paymentMethod: crmFilters.paymentMethod !== 'ALL' ? crmFilters.paymentMethod : undefined,
        propertyType: crmFilters.propertyType !== 'ALL' ? crmFilters.propertyType : undefined,
        aiCallStatus: crmFilters.aiCallStatus !== 'ALL' ? crmFilters.aiCallStatus : undefined,
        aiCallOutcome: crmFilters.aiCallOutcome !== 'ALL' ? crmFilters.aiCallOutcome : undefined,
        aiSentiment: crmFilters.aiSentiment && crmFilters.aiSentiment !== 'ALL' ? crmFilters.aiSentiment : undefined,
        aiRecoveryLink: crmFilters.aiRecoveryLink && crmFilters.aiRecoveryLink !== 'ALL' ? crmFilters.aiRecoveryLink : undefined,
        excludeTests: crmFilters.excludeTests,
      });
      setCrmRows(Array.isArray(res?.data) ? res.data : []);
      setCrmSummary(res?.summary || ZERO_AI_SUMMARY);
      setCrmFilterOptions(res?.filterOptions || {});
      setCrmTotal(Number(res?.pagination?.total ?? res?.summary?.totalJourneys ?? 0));
      setCrmTotalPages(Math.max(1, Number(res?.pagination?.totalPages || 1)));
    } finally {
      setCrmLoading(false);
    }
  }, [selectedCompany, selectedVertical, resolvedDates.startDate, resolvedDates.endDate, crmPage, crmPageSize, debouncedCrmSearch, crmFilters]);

  useEffect(() => {
    loadSuite();
  }, [loadSuite]);

  useEffect(() => {
    if (activeTab === 'crm') {
      void loadCrmJourneys();
    }
  }, [activeTab, loadCrmJourneys]);

  // Run background call sync ONLY once on entering AI CRM tab (never blocking table load or filters!)
  const crmSyncRunRef = React.useRef<number>(0);
  useEffect(() => {
    if (activeTab !== 'crm') return;
    if (Date.now() - crmSyncRunRef.current < 30_000) return;
    crmSyncRunRef.current = Date.now();
    void themeLabApi
      .syncAiVoiceToJourneys()
      .then((res) => {
        if (Number(res?.data?.updatedJourneys || 0) > 0) {
          void loadCrmJourneys();
        }
      })
      .catch(() => null);
  }, [activeTab, loadCrmJourneys]);

  const handleSaveKb = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKb(true);
    await themeLabApi.addAiVoiceKnowledge({ title: kbTitle, url: kbUrl, content: kbContent });
    setSavingKb(false);
    setShowKbModal(false);
    setKbTitle('');
    setKbUrl('');
    setKbContent('');
    loadSuite();
  };

  const kpis = overview?.kpis || {};
  const ticketInr = overview?.workspace?.ticketInr || (selectedCompany === 'VASTU_SHIKHAR' ? 97 : 1499);
  const dailySeries = overview?.dailySeries || [];
  const failureReasons = overview?.failureReasons || [];
  const topFailedQueue = overview?.topFailedQueue || [];

  const miniBarsFailed = useMemo(() => {
    const slice = dailySeries.slice(-4);
    const maxF = Math.max(1, ...slice.map((d: any) => d.failedLeads || 0));
    const bars = slice.length ? slice.map((d: any) => Math.max(20, Math.round(((d.failedLeads || 0) / maxF) * 100))) : [20, 20, 20, 20];
    const details: MiniBarDetail[] = slice.map((d: any) => ({
      period: d.dayLabel,
      value: `${d.failedLeads} Leads`,
      previousValue: `₹${Number(d.failedPoolInr || 0).toLocaleString('en-IN')}`,
      height: Math.max(20, Math.round(((d.failedLeads || 0) / maxF) * 100)),
    }));
    return { bars, details };
  }, [dailySeries]);

  const maxReasonCnt = Math.max(1, ...failureReasons.map((r: any) => r.count || 0));

  // 1. Sleek Executive Ring Donut Chart for Call Outcomes (Mutually Exclusive Slices = Total Calls)
  const outcomesChartOption: echarts.EChartsOption = useMemo(() => {
    const totalCalls = Number(kpis.aiCallsPlaced || 0);
    const conn = Number(kpis.aiConnected || 0);
    const rec = Math.min(conn, Number(kpis.aiRecoveredCount || 0));
    const connPending = Math.max(0, conn - rec);
    const noAnswer = Math.max(0, totalCalls - conn);
    const hasAny = totalCalls > 0;

    const slices = [
      {
        name: 'AI Recovered Paid',
        raw: rec,
        value: hasAny ? rec : 1,
        c1: '#10b981',
        c2: '#047857',
        shadow: 'rgba(4, 120, 87, 0.22)',
      },
      {
        name: 'Connected · Pending',
        raw: connPending,
        value: hasAny ? connPending : 1,
        c1: '#3b82f6',
        c2: '#1d4ed8',
        shadow: 'rgba(29, 78, 216, 0.22)',
      },
      {
        name: 'No Answer → WA Handoff',
        raw: noAnswer,
        value: hasAny ? noAnswer : 1,
        c1: '#7c3aed',
        c2: '#5b21b6',
        shadow: 'rgba(91, 33, 182, 0.22)',
      },
    ];

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        padding: [8, 12],
        textStyle: { color: '#fff', fontSize: 11.5 },
        formatter: (params: any) => {
          const item = slices[params?.dataIndex || 0];
          if (!item) return '';
          return hasAny
            ? `<b>${item.name}</b>: ${item.raw} (${params.percent}%)`
            : `<b>${item.name}</b>: 0 Calls (Ready)`;
        },
      },
      series: [
        {
          type: 'pie',
          radius: ['60%', '92%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 4, borderColor: '#ffffff', borderWidth: 2 },
          label: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 7,
          },
          blur: {
            itemStyle: { opacity: 0.55 },
          },
          data: slices.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 1, 1, [
                { offset: 0, color: s.c1 },
                { offset: 1, color: s.c2 },
              ]),
            },
            emphasis: {
              itemStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 1, 1, [
                  { offset: 0, color: s.c1 },
                  { offset: 1, color: s.c2 },
                ]),
                shadowBlur: 14,
                shadowOffsetY: 3,
                shadowColor: s.shadow,
              },
            },
          })),
        },
      ],
    };
  }, [kpis]);

  // 2. Executive Translucent-Fade Vertical Bar Chart (Matches MiniBarChart Aesthetic — Flat Base, Crisp Top Cap)
  const sentimentChartOption: echarts.EChartsOption = useMemo(() => {
    const vals = [
      { name: 'Hot', value: Number(kpis.hotLeads || 0), c1: 'rgba(244, 63, 94, 0.9)', c2: 'rgba(244, 63, 94, 0.25)', solid: '#e11d48' },
      { name: 'Warm', value: Number(kpis.warmLeads || 0), c1: 'rgba(245, 158, 11, 0.9)', c2: 'rgba(245, 158, 11, 0.25)', solid: '#d97706' },
      { name: 'Cold', value: Number(kpis.coldLeads || 0), c1: 'rgba(59, 130, 246, 0.9)', c2: 'rgba(59, 130, 246, 0.25)', solid: '#2563eb' },
      { name: 'Positive', value: Number(kpis.positiveSentiment || 0), c1: 'rgba(16, 185, 129, 0.9)', c2: 'rgba(16, 185, 129, 0.25)', solid: '#059669' },
      { name: 'Neu/Neg', value: Number(kpis.neutralSentiment || 0) + Number(kpis.negativeSentiment || 0), c1: 'rgba(124, 58, 237, 0.9)', c2: 'rgba(124, 58, 237, 0.25)', solid: '#6d28d9' },
    ];
    const peak = Math.max(4, ...vals.map((v) => v.value));

    return {
      grid: { top: 14, right: 10, bottom: 26, left: 26 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'none' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        padding: [8, 12],
        textStyle: { color: '#fff', fontSize: 11.5 },
        formatter: (params: any) => {
          const p = Array.isArray(params) ? params[0] : params;
          const idx = p?.dataIndex ?? 0;
          const item = vals[idx];
          return item ? `<b>${item.name}</b>: ${item.value} Leads` : '';
        },
      },
      xAxis: {
        type: 'category',
        data: vals.map((v) => v.name),
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { interval: 0, color: '#475569', fontSize: 10.5, fontWeight: 600, margin: 10 },
      },
      yAxis: {
        type: 'value',
        max: peak,
        minInterval: 1,
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 24,
          showBackground: true,
          backgroundStyle: { color: '#f8fafc', borderRadius: [5, 5, 0, 0] },
          data: vals.map((v) => ({
            value: v.value > 0 ? v.value : Number((peak * 0.06).toFixed(2)),
            itemStyle: {
              borderRadius: [5, 5, 0, 0],
              borderWidth: 0,
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: v.c1 },
                { offset: 1, color: v.c2 },
              ]),
            },
            emphasis: {
              itemStyle: {
                color: v.solid,
                shadowBlur: 10,
                shadowColor: v.c2,
              },
            },
          })),
        },
      ],
    };
  }, [kpis]);

  // 3. ECharts Horizontal Gradient Bar Chart for Top Checkout Failure Drivers
  const failureDriversChartOption: echarts.EChartsOption = useMemo(() => {
    const items = failureReasons.slice(0, 5).map((r: any) => {
      const cleanLabel = String(r.reason || '')
        .replace(/^(BAD_REQUEST_ERROR|GATEWAY_ERROR|SERVER_ERROR)\s*—\s*/i, '')
        .split('—')[0]
        .trim()
        .replace(/_/g, ' ');
      return {
        short: cleanLabel.length > 22 ? `${cleanLabel.slice(0, 21)}…` : cleanLabel,
        full: String(r.reason || 'Checkout Declined'),
        count: Number(r.count || 0),
        poolInr: Number(r.poolInr || 0),
      };
    }).reverse();

    return {
      grid: { top: 8, right: 54, bottom: 16, left: 134 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params: any) => {
          const p = Array.isArray(params) ? params[0] : params;
          const item = items[p?.dataIndex || 0];
          if (!item) return '';
          return `<b>${item.full}</b><br/>Leads: <b>${item.count}</b> · Pool: <b>₹${item.poolInr.toLocaleString('en-IN')}</b>`;
        },
      },
      xAxis: {
        type: 'value',
        show: false,
        max: Math.max(1, maxReasonCnt),
      },
      yAxis: {
        type: 'category',
        data: items.map((i: any) => i.short),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 10.5, fontWeight: 600 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          showBackground: true,
          backgroundStyle: { color: '#fff1f2', borderRadius: [0, 8, 8, 0] },
          label: {
            show: true,
            position: 'right',
            color: '#be123c',
            fontSize: 10.5,
            fontWeight: 700,
            formatter: (params: any) => {
              const item = items[params.dataIndex];
              return item ? `${item.count} (₹${Math.round(item.poolInr / 1000)}k)` : '';
            },
          },
          data: items.map((i: any, idx: number) => ({
            value: i.count,
            itemStyle: {
              borderRadius: [0, 8, 8, 0],
              color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                { offset: 0, color: idx % 2 === 0 ? '#fb7185' : '#f43f5e' },
                { offset: 1, color: idx % 2 === 0 ? '#e11d48' : '#be123c' },
              ]),
            },
          })),
        },
      ],
    };
  }, [failureReasons, maxReasonCnt]);

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold border flex items-center justify-between gap-2 ${
            banner.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ===================== 1. AI DASHBOARD (STARTS DIRECTLY WITH 4 KPI CARDS) ===================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Row 1: 4 Signature LeadPulse KPI Cards — Total Calls, Inbound & Outbound, Recovery Queue, AI Recovered Revenue */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              onClick={() => navigateSuite('crm')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-violet-300 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 text-[#6d28d9]" />
                  <span>Total AI Calls</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#6d28d9] transition-all" />
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-[#0f172a] tabular-nums leading-none">
                    <AnimatedNumber value={Number(kpis.aiCallsPlaced || 0)} suffix=" Calls" suffixClassName="text-[0.58em] font-semibold" isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-[#6d28d9] border border-violet-200/60 tabular-nums">
                    {kpis.outboundCalls || 0} Out · {kpis.inboundCalls || 0} In
                  </div>
                </div>
                <MiniBarChart bars={[18, 18, 18, 18]} variant="purple" />
              </div>
            </div>

            <div className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-amber-300 shadow-theme-card hover:shadow-theme-card-hover transition-all flex flex-col justify-between min-h-[146px]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <PhoneOutgoing className="w-4 h-4 text-amber-500" />
                  <span>Outbound / Inbound Split</span>
                </span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[24px] font-bold tracking-tight text-[#0f172a] tabular-nums leading-none">
                    {kpis.outboundCalls || 0} Out / {kpis.inboundCalls || 0} In
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/60 tabular-nums">
                    {kpis.aiConnected || 0} Connected · {kpis.avgDurationSec || 0}s Avg
                  </div>
                </div>
                <MiniBarChart bars={[22, 30, 18, 25]} variant="orange" />
              </div>
            </div>

            <div
              onClick={() => navigateSuite('crm')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-rose-300 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-rose-500" />
                  <span>Recovery Leads Queue</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-rose-500 transition-all" />
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-rose-600 tabular-nums leading-none">
                    <AnimatedNumber value={Number(kpis.failedQueueCount || 0)} suffix=" Leads" suffixClassName="text-[0.58em] font-semibold" isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60 tabular-nums">
                    ₹{Number(kpis.recoverablePoolInr || 0).toLocaleString('en-IN')} Pool
                  </div>
                </div>
                <MiniBarChart bars={miniBarsFailed.bars} details={miniBarsFailed.details} variant="rose" />
              </div>
            </div>

            <div className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-emerald-300 shadow-theme-card hover:shadow-theme-card-hover transition-all flex flex-col justify-between min-h-[146px]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <IndianRupee className="w-4 h-4 text-emerald-600" />
                  <span>AI Recovered Revenue</span>
                </span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-emerald-700 tabular-nums leading-none">
                    <AnimatedNumber prefix="₹" value={Number(kpis.aiRecoveredInr || 0)} isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 tabular-nums">
                    {kpis.aiRecoveredCount || 0} Paid · {kpis.waLinksSent || 0} WA Links
                  </div>
                </div>
                <MiniBarChart bars={[18, 18, 18, 18]} variant="green" />
              </div>
            </div>
          </div>

          {/* Row 2: Main Interactive Performance Chart (Total, Outbound, Inbound, Failed Pool, Recovered) + Funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <AiPerformanceMultiChart data={dailySeries} dateBadge={dateBadgeLabel} />
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-[15.5px] font-bold text-[#1e1b4b]">AI Calling Funnel</h3>
                  <p className="text-[11.5px] text-[#64748b]">Failed Queue → Dialed → Recovered</p>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 border border-slate-200 p-0.5">
                  {(['USERS', 'VALUE'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFunnelMode(m)}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-bold ${funnelMode === m ? 'bg-[#6d28d9] text-white' : 'text-[#64748b]'}`}
                    >
                      {m === 'USERS' ? 'Leads' : 'Value ₹'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 my-4">
                {(() => {
                  const baseCount = Math.max(
                    1,
                    Number(kpis.aiCallsPlaced || 0) + Number(kpis.uncalledFailedCount || 0),
                    Number(kpis.failedQueueCount || 0)
                  );
                  const stages = [
                    { label: 'Total AI Calls (Out + In)', count: Number(kpis.aiCallsPlaced || 0), val: Number(kpis.aiCallsPlaced || 0) * ticketInr, pct: kpis.aiCallsPlaced > 0 ? Math.min(100, Math.round(((kpis.aiCallsPlaced || 0) / baseCount) * 100)) : 0, bar: 'from-violet-600 to-indigo-500' },
                    { label: 'Connected Calls', count: Number(kpis.aiConnected || 0), val: Number(kpis.aiConnected || 0) * ticketInr, pct: Math.min(100, Math.round(((kpis.aiConnected || 0) / baseCount) * 100)), bar: 'from-sky-500 to-cyan-400' },
                    { label: 'Voice WA Payment Links', count: Number(kpis.waLinksSent || 0), val: Number(kpis.waLinksSent || 0) * ticketInr, pct: Math.min(100, Math.round(((kpis.waLinksSent || 0) / baseCount) * 100)), bar: 'from-amber-500 to-yellow-400' },
                    { label: 'AI Recovered Buyers', count: Number(kpis.aiRecoveredCount || 0), val: Number(kpis.aiRecoveredInr || 0), pct: Math.min(100, Math.round(((kpis.aiRecoveredCount || 0) / baseCount) * 100)), bar: 'from-emerald-500 to-teal-400' },
                    { label: 'Remaining Failed Queue', count: Number(kpis.failedQueueCount || 0), val: Number(kpis.recoverablePoolInr || 0), pct: Math.min(100, Math.round(((kpis.failedQueueCount || 0) / baseCount) * 100)), bar: 'from-rose-500 to-rose-400' },
                  ];
                  return stages.map((stage) => (
                  <div key={stage.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#1e1b4b]">{stage.label}</span>
                      <span className="tabular-nums text-[#0f172a]">
                        {funnelMode === 'USERS' ? stage.count.toLocaleString('en-IN') : `₹${stage.val.toLocaleString('en-IN')}`}
                        <span className="ml-1.5 text-[10.5px] text-[#6d28d9]">{stage.pct}%</span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${stage.bar} transition-all duration-700`} style={{ width: `${Math.max(stage.count > 0 ? 4 : 0, stage.pct)}%` }} />
                    </div>
                  </div>
                ));
                })()}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-emerald-700">Avg Ticket ₹{ticketInr}</span>
                <span className="text-[#6d28d9]">Inbound {kpis.inboundCalls || 0} · Outbound {kpis.outboundCalls || 0}</span>
              </div>
            </div>
          </div>

          {/* Row 3: 3 Visually Distinct ECharts Analytics Cards (Donut Ring, Gradient Columns, Horizontal Failure Bars) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Card 1: Glossy Ring Donut */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">Inbound vs Outbound Outcomes</h3>
                  <p className="text-[11px] text-[#64748b]">Directional calls &amp; recovery links</p>
                </div>
                <PhoneIncoming className="w-4 h-4 text-[#6d28d9]" />
              </div>

              <div className="relative h-[196px] flex items-center justify-center">
                <EChartBox option={outcomesChartOption} height={196} />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-bold text-[#0f172a] tabular-nums">{kpis.aiCallsPlaced || 0}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748b]">Total Calls</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-violet-50/70 text-[#5b21b6] font-semibold">
                  <span>• Outbound</span>
                  <span className="tabular-nums font-bold">{kpis.outboundCalls || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-sky-50/70 text-sky-800 font-semibold">
                  <span>• Inbound</span>
                  <span className="tabular-nums font-bold">{kpis.inboundCalls || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50/70 text-emerald-800 font-semibold">
                  <span>• Connected</span>
                  <span className="tabular-nums font-bold">{kpis.aiConnected || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-amber-50/70 text-amber-800 font-semibold">
                  <span>• WA Links</span>
                  <span className="tabular-nums font-bold">{kpis.waLinksSent || 0}</span>
                </div>
              </div>
            </div>

            {/* Card 2: Vertical Rounded Gradient Column Bar Chart */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">AI Intent &amp; Sentiment Analysis</h3>
                  <p className="text-[11px] text-[#64748b]">Lead temperature &amp; conversation tone</p>
                </div>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>

              <div className="h-[205px]">
                <EChartBox option={sentimentChartOption} height={205} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] font-semibold text-[#64748b]">
                <span>Hot: <strong className="text-rose-600">{kpis.hotLeads || 0}</strong></span>
                <span>Warm: <strong className="text-amber-600">{kpis.warmLeads || 0}</strong></span>
                <span>Positive: <strong className="text-emerald-600">{kpis.positiveSentiment || 0}</strong></span>
              </div>
            </div>

            {/* Card 3: ECharts Horizontal Gradient Failure Drivers Chart */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">Top Checkout Failure Drivers</h3>
                  <p className="text-[11px] text-[#64748b]">Razorpay declines ready for AI scripts</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                  {failureReasons.length} Types
                </span>
              </div>

              {failureReasons.length === 0 ? (
                <div className="h-[205px] flex items-center justify-center text-xs text-[#64748b]">
                  No checkout failures in selected period.
                </div>
              ) : (
                <div className="h-[205px]">
                  <EChartBox option={failureDriversChartOption} height={205} />
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] font-semibold text-[#64748b]">
                <span>Hover bar for exact error &amp; ₹ pool</span>
                <span className="text-rose-700 font-bold tabular-nums">{kpis.failedQueueCount || 0} Failed</span>
              </div>
            </div>
          </div>

          {/* Row 4: Failed Checkouts Queue with Attempted ₹ Amount + Conditional Meta Attribution + Full Journey Drawer */}
          <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1e1b4b]">Unrecovered Failed Checkouts Queue</h3>
                <p className="text-[11.5px] text-[#64748b]">Shows exact attempted checkout amount, failure reason &amp; full Meta + Razorpay + AI Journey.</p>
              </div>
              <button
                type="button"
                onClick={() => navigateSuite('crm')}
                className="text-xs font-bold text-[#6d28d9] hover:underline shrink-0"
              >
                Open Full 35-Column AI CRM →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[#64748b] font-bold uppercase text-[10.5px] border-b border-slate-100">
                    <th className="py-2.5 px-4">Customer &amp; Phone</th>
                    <th className="py-2.5 px-4">Attempted Amount</th>
                    <th className="py-2.5 px-4">Landing &amp; Meta Ad</th>
                    <th className="py-2.5 px-4">Failure Reason</th>
                    <th className="py-2.5 px-4">AI Telemate Status</th>
                    <th className="py-2.5 px-4 text-right">Journey 360</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topFailedQueue.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#64748b]">No unrecovered checkouts in selected date window.</td>
                    </tr>
                  ) : (
                    topFailedQueue.map((row: any) => {
                      const triedInr = getAttemptedAmountInr(row, ticketInr);
                      return (
                        <tr key={row.id} onClick={() => setSelectedJourney(row)} className="hover:bg-violet-50/40 cursor-pointer">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#0f172a]">{row.customer_name || 'Customer'}</div>
                            <div className="font-mono text-[10.5px] text-[#64748b]">{row.phone_number || '—'}</div>
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            <span className="font-bold text-rose-700">₹{triedInr.toLocaleString('en-IN')}</span>
                            <span className="block text-[10px] text-[#64748b]">
                              {row.failed_attempts_count || 1} attempt{(row.failed_attempts_count || 1) > 1 ? 's' : ''}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {row.meta_campaign_name ? (
                              <div className="truncate max-w-[180px] font-semibold text-[#334155]">{row.meta_campaign_name}</div>
                            ) : null}
                            {row.landing_funnel && (
                              <div className="text-[10.5px] text-[#6d28d9] font-medium">/{row.landing_funnel}</div>
                            )}
                            {!row.meta_campaign_name && !row.landing_funnel && <span className="text-[#94a3b8]">—</span>}
                          </td>
                          <td className="py-3 px-4 text-rose-700 truncate max-w-[180px]">{row.last_failure_reason || 'Checkout abandoned'}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-[#7c3aed] border border-purple-200">
                              {row.ai_call_status || 'NOT_CALLED'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedJourney(row);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-[#6d28d9] hover:bg-violet-100 font-bold"
                            >
                              <Eye className="w-3 h-3" /> Full Journey
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 2. CAMPAIGNS & MULTI-AUDIENCE STUDIO ===================== */}
      {activeTab === 'campaigns' && (
        <AiCampaignsStudio
          agents={agents}
          campaignsData={campaignsData}
          dateRange={resolvedDates}
          onRefreshAll={loadSuite}
          onRefreshCampaignsOnly={refreshCampaignsOnly}
          onBanner={setBanner}
          onOpenAgentsTab={() => navigateSuite('agents')}
        />
      )}

      {/* ===================== 3. VOICE AGENTS ===================== */}
      {activeTab === 'agents' && (
        <AiAgentsStudio
          agents={agents}
          selectedCompany={selectedCompany}
          selectedVertical={selectedVertical}
          onReload={loadSuite}
          onBanner={setBanner}
        />
      )}

      {/* ===================== 4. KNOWLEDGE BASE ===================== */}
      {activeTab === 'knowledge' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0f172a]">Knowledge Base ({kbDocs.length})</h3>
              <p className="text-xs text-[#64748b]">Product FAQs &amp; objection notes for AI Voice agents.</p>
            </div>
            <button type="button" onClick={() => setShowKbModal(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-bold">
              <Upload className="w-3.5 h-3.5" /> Add Knowledge Doc
            </button>
          </div>
          <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[#64748b] font-bold uppercase text-[10.5px] border-b border-slate-100">
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">URL / Source</th>
                  <th className="py-3 px-4">Chunks</th>
                  <th className="py-3 px-4">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kbDocs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#64748b]">0 Knowledge documents created yet.</td>
                  </tr>
                ) : (
                  kbDocs.map((d: any) => (
                    <tr key={d.id}>
                      <td className="py-3 px-4 font-bold text-[#0f172a]">{d.name}</td>
                      <td className="py-3 px-4 text-[#64748b]">{d.sourceUrl || 'Text Snippet'}</td>
                      <td className="py-3 px-4 font-bold text-[#6d28d9]">{d.vectorChunks}</td>
                      <td className="py-3 px-4 text-[#64748b]">{new Date(d.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 5. AI CRM & CUSTOMER JOURNEYS (4 AI KPI BOXES + AI FILTER BAR + 34-COL TABLE) ===================== */}
      {activeTab === 'crm' && (
        <div className="space-y-5">
          {/* 4 AI-Specific Clickable KPI Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => handleAiQuickTabChange('FAILED_UNCALLED')}
              className={`text-left bg-white rounded-2xl border border-rose-100/90 border-t-[3px] border-t-rose-500 p-5 shadow-theme-card hover:shadow-md transition-all ${
                aiQuickTab === 'FAILED_UNCALLED' ? 'ring-2 ring-rose-500/20' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
                  <span className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                    <Bot className="w-3.5 h-3.5" />
                  </span>
                  Recovery Leads Queue
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold tabular-nums">
                  ₹{Number(kpis.recoverablePoolInr || 0).toLocaleString('en-IN')} Pool
                </span>
              </div>
              <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-rose-600">
                {Number(kpis.failedQueueCount ?? 0).toLocaleString('en-IN')}{' '}
                <span className="text-sm font-semibold text-[#475569]">Leads</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
                <span>{Number(kpis.uncalledFailedCount || 0) > 0 ? `${kpis.uncalledFailedCount} Uncalled Ready` : 'Failed Recovery Queue'}</span>
                <span className="font-medium text-rose-600">Filter Queue →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleAiQuickTabChange('AI_CALLED')}
              className={`text-left bg-white rounded-2xl border border-indigo-100/90 border-t-[3px] border-t-[#4f46e5] p-5 shadow-theme-card hover:shadow-md transition-all ${
                aiQuickTab === 'AI_CALLED' ? 'ring-2 ring-indigo-500/20' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
                  <span className="w-6 h-6 rounded-lg bg-indigo-50 text-[#4f46e5] flex items-center justify-center">
                    <PhoneCall className="w-3.5 h-3.5" />
                  </span>
                  AI Calls Dialed
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4338ca] text-[11px] font-semibold tabular-nums">
                  {kpis.outboundCalls || 0} Out · {kpis.inboundCalls || 0} In
                </span>
              </div>
              <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-[#3730a3]">
                {Number(kpis.aiCallsPlaced || 0).toLocaleString('en-IN')}{' '}
                <span className="text-sm font-semibold text-[#475569]">Calls</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
                <span>{kpis.aiConnected || 0} Connected · {kpis.avgDurationSec || 0}s Avg</span>
                <span className="font-medium text-[#4338ca]">Filter Called →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleAiQuickTabChange('AI_LINK_SENT')}
              className={`text-left bg-white rounded-2xl border border-amber-100/90 border-t-[3px] border-t-amber-500 p-5 shadow-theme-card hover:shadow-md transition-all ${
                aiQuickTab === 'AI_LINK_SENT' ? 'ring-2 ring-amber-500/20' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
                  <span className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5" />
                  </span>
                  AI Intent &amp; WA Links
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold tabular-nums">
                  {kpis.waLinksSent || 0} Links Sent
                </span>
              </div>
              <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-amber-700">
                {(Number(kpis.hotLeads || 0) + Number(kpis.warmLeads || 0)).toLocaleString('en-IN')}{' '}
                <span className="text-sm font-semibold text-[#475569]">Hot/Warm</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
                <span>{kpis.positiveSentiment || 0} Positive Sentiment</span>
                <span className="font-medium text-amber-700">Filter Links →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleAiQuickTabChange('AI_RECOVERED')}
              className={`text-left bg-white rounded-2xl border border-emerald-100/90 border-t-[3px] border-t-emerald-500 p-5 shadow-theme-card hover:shadow-md transition-all ${
                aiQuickTab === 'AI_RECOVERED' ? 'ring-2 ring-emerald-500/20' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
                  <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <IndianRupee className="w-3.5 h-3.5" />
                  </span>
                  AI Recovered Buyers
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
                  {kpis.aiRecoveredCount || 0} Paid
                </span>
              </div>
              <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-emerald-700">
                ₹{Number(kpis.aiRecoveredInr || 0).toLocaleString('en-IN')}
              </div>
              <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
                <span>Razorpay Captured After AI Call</span>
                <span className="font-medium text-emerald-700">Filter Recovered →</span>
              </div>
            </button>
          </div>

          {/* Full-Width AI CRM Filter Bar + Multi-Select + Add Parameter Popover */}
          <JourneyFilterBar
            mode="AI_CRM"
            hideDatePicker
            aiActiveTab={aiQuickTab}
            onAiTabChange={handleAiQuickTabChange}
            aiCounts={{
              failedUncalled: Number(kpis.failedQueueCount ?? 0),
              all: Number(kpis.totalJourneys || crmSummary.totalJourneys || 0),
              aiCalled: Number(kpis.aiCallsPlaced || 0),
              waLinkSent: Number(kpis.waLinksSent || 0),
              aiRecovered: Number(kpis.aiRecoveredCount || 0),
              directPaid: Number(kpis.capturedCount || crmSummary.capturedJourneys || 0),
            }}
            filters={crmFilters}
            onChange={setCrmFilters}
            summary={crmSummary}
            filterOptions={crmFilterOptions}
            visibleColumns={crmVisibleColumns}
            onToggleColumn={(key) => setCrmVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }))}
            onResetColumns={() => setCrmVisibleColumns(ALL_CRM_COLUMNS_VISIBLE)}
            journeys={crmRows}
          />

          <LeadsTableSection
            journeys={crmRows}
            visibleColumns={crmVisibleColumns}
            onSelectJourney={(j, tab) => {
              setSelectedJourneyTab(tab || 'overview');
              setSelectedJourney(j);
            }}
            isLoading={crmLoading}
            currentPage={crmPage}
            totalPages={crmTotalPages}
            totalCount={crmTotal}
            pageSize={crmPageSize}
            onPageChange={setCrmPage}
            onPageSizeChange={(sz) => {
              setCrmPageSize(sz);
              setCrmPage(1);
            }}
          />
        </div>
      )}

      {showProviderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={async (e) => { e.preventDefault(); setSavingCfg(true); await themeLabApi.saveAiVoiceConfig({ providerId: cfgProviderId, baseUrl: cfgBaseUrl }); setSavingCfg(false); setShowProviderModal(false); loadSuite(); }} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-bold text-[#0f172a]">Swap AI Voice Provider Schema</h3>
            <select value={cfgProviderId} onChange={(e) => setCfgProviderId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
              {PROVIDER_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <input value={cfgBaseUrl} onChange={(e) => setCfgBaseUrl(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowProviderModal(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold">Cancel</button>
              <button type="submit" disabled={savingCfg} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}

      {showKbModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveKb} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-bold text-[#0f172a]">Add Knowledge Document</h3>
            <input required value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder="Title" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            <input value={kbUrl} onChange={(e) => setKbUrl(e.target.value)} placeholder="URL (optional)" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            <textarea rows={4} value={kbContent} onChange={(e) => setKbContent(e.target.value)} placeholder="FAQ / Content..." className="w-full rounded-xl border border-slate-200 p-2.5" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowKbModal(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold">Cancel</button>
              <button type="submit" disabled={savingKb} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}

      <JourneyDetailDrawer
        journey={selectedJourney}
        initialTab={selectedJourneyTab}
        onClose={() => setSelectedJourney(null)}
      />
    </div>
  );
};
