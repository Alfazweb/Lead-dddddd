'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { EChartBox } from '../../charts/EChartBox';
import { themeLabApi } from '../../../lib/api';
import { useApp, resolveActiveDateRange } from '../../../context/AppContext';
import { buildPathForModule, getPageTitleForModule, syncBrowserUrl } from '../../../lib/routeSync';
import { AnimatedNumber } from '../../ui/AnimatedNumber';
import { EnterpriseDateRangePicker } from '../../ui/EnterpriseDateRangePicker';
import { MiniBarChart, MiniBarDetail } from '../../dashboard/MiniBarChart';
import {
  Bot,
  MessageSquare,
  Send,
  Link2,
  IndianRupee,
  Plus,
  Edit3,
  Trash2,
  Play,
  Users,
  Search,
  X,
  ArrowLeft,
  ArrowRight,
  Megaphone,
  UserPlus,
  Loader2,
  Sparkles,
  RefreshCw,
  Shield,
  BookOpen,
  Zap,
  Calendar,
  QrCode,
  Cloud,
  CheckCheck,
  Phone,
} from 'lucide-react';

function getDisplayContact(name?: string | null, phone?: string | null) {
  const cleanPhone = String(phone || '').trim();
  const rawName = String(name || '').trim();
  const hasRealName = rawName.length >= 2 && /[a-zA-Z0-9\u0900-\u097F]/.test(rawName);
  return {
    phoneText: cleanPhone || rawName || 'Unknown',
    subName: hasRealName && rawName !== cleanPhone ? rawName : '',
    initials: hasRealName ? rawName.slice(0, 2).toUpperCase() : cleanPhone.slice(-2) || 'WA',
  };
}

function formatWaTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}

export type WaSuiteTab = 'overview' | 'accounts' | 'campaigns' | 'agents' | 'crm';

type WaChartSeriesKey = 'reached' | 'replied' | 'links' | 'converted';

function WaPerformanceMultiChart({
  data,
  dateBadge,
}: {
  data: Array<{
    date: string;
    dayLabel: string;
    reached: number;
    replied: number;
    links: number;
    converted: number;
  }>;
  dateBadge: string;
}) {
  const [hoverIdx, setHoverIdx] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const [visible, setVisible] = useState<Record<WaChartSeriesKey, boolean>>({
    reached: true,
    replied: true,
    links: true,
    converted: true,
  });

  const toggle = (k: WaChartSeriesKey) => setVisible((p) => ({ ...p, [k]: !p[k] }));

  const points =
    data.length > 0
      ? data
      : [
        { date: 'd1', dayLabel: 'Day 1', reached: 0, replied: 0, links: 0, converted: 0 },
        { date: 'd2', dayLabel: 'Today', reached: 0, replied: 0, links: 0, converted: 0 },
      ];

  const rawPeak = points.reduce(
    (m, p) => Math.max(m, visible.reached ? p.reached : 0, visible.replied ? p.replied : 0, visible.links ? p.links : 0),
    0
  );
  const maxVal = Math.max(10, Math.ceil((rawPeak * 1.2) / 5) * 5);
  const tickStep = Math.round(maxVal / 4);
  const yTicks = [maxVal, tickStep * 3, tickStep * 2, tickStep, 0];

  const width = 760;
  const height = 244;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const safeIdx = Math.min(points.length - 1, Math.max(0, hoverIdx));
  const getX = (i: number) => (points.length === 1 ? padLeft + chartW / 2 : padLeft + (i / Math.max(1, points.length - 1)) * chartW);
  const getY = (v: number) => padTop + chartH - (Math.max(0, v) / maxVal) * chartH;

  const makeSmoothPath = (vals: number[]) => {
    if (!vals.length) return '';
    if (vals.length === 1) {
      const y = getY(vals[0]);
      return `M ${padLeft} ${y} L ${width - padRight} ${y}`;
    }
    const pts = vals.map((v, i) => ({ x: getX(i), y: getY(v) }));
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

  const reachedPath = makeSmoothPath(points.map((p) => p.reached));
  const reachedArea = `${reachedPath} L ${points.length === 1 ? width - padRight : getX(points.length - 1)} ${padTop + chartH} L ${points.length === 1 ? padLeft : getX(0)} ${padTop + chartH} Z`;
  const repPath = makeSmoothPath(points.map((p) => p.replied));
  const repArea = `${repPath} L ${points.length === 1 ? width - padRight : getX(points.length - 1)} ${padTop + chartH} L ${points.length === 1 ? padLeft : getX(0)} ${padTop + chartH} Z`;
  const linkPath = makeSmoothPath(points.map((p) => p.links));
  const convPath = makeSmoothPath(points.map((p) => p.converted));

  const labelStep = points.length <= 7 ? 1 : Math.max(1, Math.ceil(points.length / 7));
  const hoverPt = points[safeIdx] || points[0];
  const hoverX = getX(safeIdx);

  const pills: Array<{ key: WaChartSeriesKey; label: string; dot: string; activeBg: string }> = [
    { key: 'reached', label: 'Customers Reached', dot: 'bg-[#7c3aed]', activeBg: 'bg-violet-50 border-violet-200 text-[#6d28d9]' },
    { key: 'replied', label: 'Customers Replied (2-Way)', dot: 'bg-emerald-500', activeBg: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
    { key: 'links', label: 'Payment Link Customers', dot: 'bg-sky-500', activeBg: 'bg-sky-50 border-sky-200 text-sky-700' },
    { key: 'converted', label: 'Paid & Auto-Thanked', dot: 'bg-amber-500', activeBg: 'bg-amber-50 border-amber-200 text-amber-800' },
  ];

  return (
    <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] font-bold text-[#1e1b4b] tracking-tight">Daily Customer Conversations &amp; Conversions</h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-violet-50 border border-violet-200/70 text-[11px] font-semibold text-[#6d28d9]">
              <Calendar className="w-3 h-3" /> {dateBadge}
            </span>
          </div>
          <p className="text-[12px] text-[#64748b] mt-0.5">
            Unique customers reached, replied in 2-way WhatsApp chat, received payment link &amp; paid
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-3 mb-2">
        {pills.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => toggle(p.key)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${visible[p.key] ? p.activeBg : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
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
            <span className="text-[#6d28d9]">• Reached: {hoverPt.reached} Customers</span>
            <span className="text-emerald-700">• Replied: {hoverPt.replied} Customers</span>
            <span className="text-sky-700">• Got Link: {hoverPt.links}</span>
            <span className="text-amber-700">• Paid: {hoverPt.converted}</span>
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
            <linearGradient id="waReachedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="waReplyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((val, i) => {
            const y = getY(val);
            return (
              <g key={i}>
                <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#64748b">
                  {val}
                </text>
              </g>
            );
          })}

          {visible.reached && (
            <>
              <path d={reachedArea} fill="url(#waReachedGrad)" />
              <path d={reachedPath} fill="none" stroke="#7c3aed" strokeWidth="2.2" strokeLinecap="round" />
            </>
          )}
          {visible.replied && (
            <>
              <path d={repArea} fill="url(#waReplyGrad)" />
              <path d={repPath} fill="none" stroke="#10b981" strokeWidth="2.3" strokeLinecap="round" />
            </>
          )}
          {visible.links && <path d={linkPath} fill="none" stroke="#0ea5e9" strokeWidth="1.9" strokeDasharray="4 3" />}
          {visible.converted && <path d={convPath} fill="none" stroke="#f59e0b" strokeWidth="2.1" strokeLinecap="round" />}

          {isHovering && (
            <g>
              <line x1={hoverX} x2={hoverX} y1={padTop} y2={padTop + chartH} stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1" />
              {visible.reached && <circle cx={hoverX} cy={getY(hoverPt.reached)} r="4" fill="#7c3aed" stroke="#fff" strokeWidth="2" />}
              {visible.replied && <circle cx={hoverX} cy={getY(hoverPt.replied)} r="4.5" fill="#10b981" stroke="#fff" strokeWidth="2" />}
              {visible.converted && <circle cx={hoverX} cy={getY(hoverPt.converted)} r="4" fill="#f59e0b" stroke="#fff" strokeWidth="2" />}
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

interface AiWhatsappMateViewProps {
  initialTab?: WaSuiteTab;
}

export const AiWhatsappMateView: React.FC<AiWhatsappMateViewProps> = ({ initialTab = 'overview' }) => {
  const { selectedCompany, selectedVertical, dateRange, setDateRange, customDateRange } = useApp();
  const resolvedDates = resolveActiveDateRange(dateRange, customDateRange);

  const [activeTab, setActiveTab] = useState<WaSuiteTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [agents, setAgents] = useState<any[]>([]);
  const [accountsData, setAccountsData] = useState<{ qrLive: any; accounts: any[] }>({ qrLive: {}, accounts: [] });
  const [knowledgeList, setKnowledgeList] = useState<any[]>([]);
  const [rulesList, setRulesList] = useState<any[]>([]);
  const [campaignsData, setCampaignsData] = useState<{ campaigns: any[]; whatsappQr: any }>({
    campaigns: [],
    whatsappQr: { connected: false, status: 'DISCONNECTED', phoneNumber: null, channelType: 'QR' },
  });

  // Account edit/connect state
  const [accForm, setAccForm] = useState({
    id: '',
    label: '',
    channelType: 'QR' as 'QR' | 'META_WABA',
    phoneNumber: '',
    wabaPhoneNumberId: '',
    wabaBusinessAccountId: '',
    wabaAccessToken: '',
    liveAutoReplyEnabled: false,
    campaignAiReplyEnabled: true,
    thankYouEnabled: true,
    dailyLimit: 500,
    isDefault: true,
  });
  const [savingAcc, setSavingAcc] = useState(false);

  // Dedicated Customer WhatsApp QR & Outreach Safety Wall
  const [qrLiveState, setQrLiveState] = useState<any>({ status: 'DISCONNECTED', isConnected: false, qrDataUrl: null, linkedPhone: null });
  const [qrBusy, setQrBusy] = useState(false);
  const [wallConfig, setWallConfig] = useState<any>({
    wallEnabled: true,
    strictAllowlistOnly: false,
    autoCallNewRows: true,
    autoWaAfterCall: true,
    callDelayMinutes: 4.5,
    waDelayMinutes: 10,
    cutoffCreatedAt: '',
    allowedPhones: [],
  });
  const [allowedPhonesText, setAllowedPhonesText] = useState('');
  const [wallExecutions, setWallExecutions] = useState<any[]>([]);
  const [savingWall, setSavingWall] = useState(false);
  const [testRowForm, setTestRowForm] = useState({ customerName: '', phone: '', amountInr: '1499' });
  const [testingRow, setTestingRow] = useState(false);

  // Bots / KB / Rules sub-tab inside `agents`
  const [botSubTab, setBotSubTab] = useState<'personas' | 'knowledge' | 'rules'>('personas');

  // Agent modal
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [agentForm, setAgentForm] = useState({
    id: '',
    name: '',
    useCase: 'Failed Checkout Recovery',
    language: 'Hinglish',
    checkoutLink: 'https://report.globalinch.com/fb4/checkout',
    openingTemplate: '',
    personaPrompt: '',
    thankYouTemplate: '',
    autoReplyEnabled: true,
  });

  // KB modal
  const [showKbModal, setShowKbModal] = useState(false);
  const [kbForm, setKbForm] = useState({ id: '', category: 'Pricing', title: '', content: '', isActive: true });

  // Rule modal
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    id: '',
    name: '',
    triggerType: 'KEYWORD',
    triggerKeywords: 'link,pay,payment,bhejo',
    actionType: 'SEND_LINK',
    actionTemplate: '',
    priority: 10,
    isActive: true,
  });

  // Campaigns view & 3-Step Builder
  const [campViewMode, setCampViewMode] = useState<'cards' | 'calendar'>('cards');
  const [campStatusFilter, setCampStatusFilter] = useState<'ALL' | 'DISPATCHED' | 'DRAFT' | 'FAILED'>('ALL');
  const [creatingCamp, setCreatingCamp] = useState(false);
  const [campStep, setCampStep] = useState<1 | 2 | 3>(1);
  const [sourceType, setSourceType] = useState<'COHORT' | 'UPLOAD'>('COHORT');
  const [leadPreset, setLeadPreset] = useState<'FAILED' | 'NO_PAYMENT' | 'VOICE_UNCONVERTED' | 'CAPTURED'>('FAILED');
  const [campFilters, setCampFilters] = useState({ metaAttribution: 'ALL', search: '' });
  const [previewSample, setPreviewSample] = useState<any[]>([]);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedPhones, setSelectedPhones] = useState<string[]>([]);
  const [manualText, setManualText] = useState('');

  const [campName, setCampName] = useState('');
  const [campGoal, setCampGoal] = useState('PAYMENT_RECOVERY');
  const [campAccountId, setCampAccountId] = useState('');
  const [campAgentId, setCampAgentId] = useState('');
  const [campLink, setCampLink] = useState('https://report.globalinch.com/fb4/checkout');
  const [campTemplate, setCampTemplate] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [dispatching, setDispatching] = useState(false);

  // WA CRM & Inbox state
  const [convos, setConvos] = useState<any[]>([]);
  const [convoFilter, setConvoFilter] = useState<'ALL' | 'AI_ACTIVE' | 'LINK_SENT' | 'HUMAN_HANDOFF' | 'CONVERTED'>('ALL');
  const [convoSearch, setConvoSearch] = useState('');
  const [activePhone, setActivePhone] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
    setCreatingCamp(false);
    if (initialTab === 'crm' && typeof window !== 'undefined') {
      const targetPhone = new URLSearchParams(window.location.search).get('phone');
      if (!targetPhone) setActivePhone(null);
    }
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, agRes, accRes, campRes, kbRes, ruleRes, qrRes, wallRes] = await Promise.all([
        themeLabApi.getAiWaOverview({ startDate: resolvedDates.startDate, endDate: resolvedDates.endDate }).catch(() => ({ data: null })),
        themeLabApi.getAiWaAgents().catch(() => ({ data: [] })),
        themeLabApi.getAiWaAccounts().catch(() => ({ data: { qrLive: {}, accounts: [] } })),
        themeLabApi.getAiWaCampaigns().catch(() => ({ data: { campaigns: [], whatsappQr: {} } })),
        themeLabApi.getAiWaKnowledge().catch(() => ({ data: [] })),
        themeLabApi.getAiWaRules().catch(() => ({ data: [] })),
        themeLabApi.getAiWaQrStatus().catch(() => ({ data: null })),
        themeLabApi.getOutreachWall().catch(() => ({ data: null })),
      ]);
      setOverview(ovRes?.data || null);
      const agList = Array.isArray(agRes?.data) ? agRes.data : [];
      setAgents(agList);
      if (agList.length > 0 && !campAgentId) {
        setCampAgentId(agList[0].id);
        setCampTemplate(agList[0].openingTemplate || '');
        if (agList[0].checkoutLink) setCampLink(agList[0].checkoutLink);
      }
      const accs = Array.isArray(accRes?.data?.accounts) ? accRes.data.accounts : [];
      const liveQr = qrRes?.data || accRes?.data?.qrLive || {};
      setQrLiveState(liveQr);
      setAccountsData({ qrLive: liveQr, accounts: accs });
      if (wallRes?.data?.config) {
        const wc = wallRes.data.config;
        setWallConfig(wc);
        setAllowedPhonesText((wc.allowedPhones || []).join(', '));
        setWallExecutions(Array.isArray(wallRes.data.executions) ? wallRes.data.executions : []);
      }
      if (accs.length > 0) {
        const def = accs.find((a: any) => a.isDefault) || accs[0];
        setCampAccountId((prev) => prev || def.id);
        setAccForm((prev) =>
          prev.id
            ? prev
            : {
              id: def.id,
              label: def.label,
              channelType: def.channelType || 'QR',
              phoneNumber: def.phoneNumber || '',
              wabaPhoneNumberId: def.wabaPhoneNumberId || '',
              wabaBusinessAccountId: def.wabaBusinessAccountId || '',
              wabaAccessToken: '',
              liveAutoReplyEnabled: Boolean(def.liveAutoReplyEnabled),
              campaignAiReplyEnabled: def.campaignAiReplyEnabled !== false,
              thankYouEnabled: def.thankYouEnabled !== false,
              dailyLimit: Number(def.dailyLimit || 500),
              isDefault: true,
            }
        );
      }
      setCampaignsData({
        campaigns: Array.isArray(campRes?.data?.campaigns) ? campRes.data.campaigns : [],
        whatsappQr: campRes?.data?.whatsappQr || ovRes?.data?.whatsappQr || { connected: false },
      });
      setKnowledgeList(Array.isArray(kbRes?.data) ? kbRes.data : []);
      setRulesList(Array.isArray(ruleRes?.data) ? ruleRes.data : []);
    } finally {
      setLoading(false);
    }
  }, [resolvedDates.startDate, resolvedDates.endDate, campAgentId]);

  useEffect(() => {
    void loadAll();
  }, [selectedCompany, selectedVertical, loadAll]);

  // Poll Customer QR status while scanning
  useEffect(() => {
    if (activeTab !== 'accounts') return;
    if (qrLiveState?.status !== 'CONNECTING' && qrLiveState?.status !== 'QR_READY') return;
    const t = setInterval(() => {
      themeLabApi
        .getAiWaQrStatus()
        .then((res) => {
          if (res?.data) {
            setQrLiveState(res.data);
            setAccountsData((prev) => ({ ...prev, qrLive: res.data }));
          }
        })
        .catch(() => null);
    }, 2500);
    return () => clearInterval(t);
  }, [activeTab, qrLiveState?.status]);

  const handleGenerateQr = async () => {
    setQrBusy(true);
    try {
      const res = await themeLabApi.connectAiWaQr();
      if (res?.data) {
        setQrLiveState(res.data);
        setAccountsData((prev) => ({ ...prev, qrLive: res.data }));
      }
      setBanner({ type: 'ok', text: 'Customer WhatsApp QR generated. Scan with WhatsApp Linked Devices.' });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed to generate WhatsApp QR' });
    } finally {
      setQrBusy(false);
    }
  };

  const handleDisconnectQr = async () => {
    setQrBusy(true);
    try {
      const res = await themeLabApi.disconnectAiWaQr();
      if (res?.data) {
        setQrLiveState(res.data);
        setAccountsData((prev) => ({ ...prev, qrLive: res.data }));
      }
      setBanner({ type: 'ok', text: 'Customer WhatsApp QR disconnected.' });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Disconnect failed' });
    } finally {
      setQrBusy(false);
    }
  };

  const handleSaveWall = async (override?: Record<string, any>) => {
    setSavingWall(true);
    try {
      const payload = {
        wallEnabled: wallConfig.wallEnabled,
        strictAllowlistOnly: wallConfig.strictAllowlistOnly,
        autoCallNewRows: wallConfig.autoCallNewRows,
        autoWaAfterCall: wallConfig.autoWaAfterCall,
        callDelayMinutes: Number(wallConfig.callDelayMinutes ?? 4.5),
        waDelayMinutes: Number(wallConfig.waDelayMinutes ?? 10),
        allowedPhones: allowedPhonesText,
        ...(override || {}),
      };
      const res = await themeLabApi.saveOutreachWall(payload);
      if (res?.data) {
        setWallConfig(res.data);
        setAllowedPhonesText((res.data.allowedPhones || []).join(', '));
      }
      const fresh = await themeLabApi.getOutreachWall().catch(() => null);
      if (fresh?.data?.executions) setWallExecutions(fresh.data.executions);
      setBanner({ type: 'ok', text: 'Outreach Safety Wall & Allowed Numbers saved.' });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed to save Outreach Wall' });
    } finally {
      setSavingWall(false);
    }
  };

  const handleTriggerLiveRowTest = async () => {
    const cleanDigits = testRowForm.phone.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      setBanner({ type: 'err', text: 'Enter a valid 10-digit live/test phone number.' });
      return;
    }
    setTestingRow(true);
    try {
      const res = await themeLabApi.triggerLiveRowTest({
        phone: cleanDigits,
        customerName: testRowForm.customerName.trim() || 'Live Test Lead',
        amountInr: Number(testRowForm.amountInr || 1499),
      });
      const fresh = await themeLabApi.getOutreachWall().catch(() => null);
      if (fresh?.data?.executions) setWallExecutions(fresh.data.executions);
      setBanner({
        type: res?.ok ? 'ok' : 'err',
        text: res?.ok
          ? `Live row triggered for ${cleanDigits}. Call/WhatsApp pipeline executed cleanly (1-shot).`
          : res?.reason || res?.error || 'Blocked by Outreach Wall',
      });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Live row trigger failed' });
    } finally {
      setTestingRow(false);
    }
  };

  const loadConversations = useCallback(async () => {
    const res = await themeLabApi.getAiWaConversations(convoSearch).catch(() => ({ data: [] }));
    const rows = Array.isArray(res?.data) ? res.data : [];
    setConvos(rows);
    if (typeof window !== 'undefined') {
      const targetQ = new URLSearchParams(window.location.search).get('phone');
      const d10 = String(targetQ || '').replace(/\D/g, '').slice(-10);
      if (d10.length >= 10) {
        const match = rows.find((c: any) => String(c.phone_number || '').replace(/\D/g, '').slice(-10) === d10);
        if (match) {
          setActivePhone(match.phone_number);
        }
      }
    }
  }, [convoSearch]);

  useEffect(() => {
    if (activeTab === 'crm' || activeTab === 'overview') {
      void loadConversations();
    }
    if (activeTab !== 'crm') return;
    const t = setInterval(() => {
      void loadConversations();
    }, 3500);
    return () => clearInterval(t);
  }, [activeTab, loadConversations]);

  useEffect(() => {
    if (!activePhone || activeTab !== 'crm') return;
    const fetchMsgs = () => {
      themeLabApi
        .getAiWaMessages(activePhone)
        .then((res) => setThreadMessages(Array.isArray(res?.data) ? res.data : []))
        .catch(() => setThreadMessages([]));
    };
    fetchMsgs();
    const t = setInterval(fetchMsgs, 3000);
    return () => clearInterval(t);
  }, [activePhone, activeTab]);

  const runPreview = useCallback(async () => {
    setPreviewLoading(true);
    try {
      const finalStatusMap: Record<string, string> = {
        FAILED: 'FAILED',
        NO_PAYMENT: 'ATTEMPTED',
        VOICE_UNCONVERTED: 'FAILED,ATTEMPTED',
        CAPTURED: 'CAPTURED',
      };
      const res = await themeLabApi.previewAiWaAudience({
        leadPreset,
        finalStatus: finalStatusMap[leadPreset] || 'FAILED',
        metaAttribution: campFilters.metaAttribution,
        search: campFilters.search,
        startDate: resolvedDates.startDate,
        endDate: resolvedDates.endDate,
      });
      const sample = Array.isArray(res?.data?.sample) ? res.data.sample : [];
      setPreviewSample(sample);
      setPreviewTotal(Number(res?.data?.totalMatched || 0));
      setSelectedPhones(sample.slice(0, 10).map((s: any) => s.phone));
    } finally {
      setPreviewLoading(false);
    }
  }, [leadPreset, campFilters, resolvedDates.startDate, resolvedDates.endDate]);

  useEffect(() => {
    if (creatingCamp && sourceType === 'COHORT') {
      void runPreview();
    }
  }, [creatingCamp, sourceType, runPreview]);

  const parseManualContacts = () =>
    manualText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[,\t]+/).map((p) => p.trim());
        if (parts.length >= 2) {
          const digits = parts.find((p) => p.replace(/\D/g, '').length >= 10) || parts[1];
          const nm = parts.find((p) => p !== digits) || 'Test Lead';
          return { name: nm, phone: digits, amountInr: 1499 };
        }
        return { name: 'Customer', phone: parts[0], amountInr: 1499 };
      })
      .filter((c) => c.phone.replace(/\D/g, '').length >= 10);

  const handleSaveAccount = async () => {
    if (!accForm.label.trim()) return;
    setSavingAcc(true);
    setBanner(null);
    try {
      await themeLabApi.saveAiWaAccount(accForm);
      setBanner({ type: 'ok', text: `WhatsApp account "${accForm.label}" & safety gates saved.` });
      await loadAll();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed saving account' });
    } finally {
      setSavingAcc(false);
    }
  };

  const toggleSafetyFlag = async (field: 'liveAutoReplyEnabled' | 'campaignAiReplyEnabled' | 'thankYouEnabled', nextVal: boolean) => {
    const next = { ...accForm, [field]: nextVal };
    setAccForm(next);
    if (!next.label) next.label = `${selectedCompany} Primary WhatsApp`;
    try {
      await themeLabApi.saveAiWaAccount(next);
      setBanner({
        type: 'ok',
        text:
          field === 'liveAutoReplyEnabled'
            ? `Live Global Auto-Reply is now ${nextVal ? 'ON' : 'OFF (Safe Mode — Campaigns Only)'}.`
            : `Updated workspace setting successfully.`,
      });
      await loadAll();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Update failed' });
    }
  };

  const handleDispatchCampaign = async (mode: 'DRAFT' | 'LAUNCH_NOW') => {
    if (!campName.trim() || !campAgentId) {
      setBanner({ type: 'err', text: 'Enter campaign name and select a WhatsApp Bot Persona.' });
      return;
    }
    if (mode === 'LAUNCH_NOW' && !confirmChecked) {
      setBanner({ type: 'err', text: 'Tick the confirmation checkbox before sending live WhatsApp messages.' });
      return;
    }
    setDispatching(true);
    setBanner(null);
    try {
      const manualList = sourceType === 'UPLOAD' ? parseManualContacts() : [];
      const res = await themeLabApi.launchAiWaCampaign({
        name: campName.trim(),
        goalType: campGoal,
        agentId: campAgentId,
        agentName: agents.find((a) => a.id === campAgentId)?.name,
        accountId: campAccountId || undefined,
        templateText: campTemplate,
        whatsappLink: campLink,
        sourceType,
        targetFilters: { leadPreset, ...campFilters, startDate: resolvedDates.startDate, endDate: resolvedDates.endDate },
        selectedPhones: sourceType === 'COHORT' ? selectedPhones : undefined,
        contacts: sourceType === 'UPLOAD' ? manualList : undefined,
        mode,
        confirmedSend: mode === 'LAUNCH_NOW',
      });
      if (!res?.ok) {
        setBanner({ type: 'err', text: res?.error || 'Campaign failed' });
      } else {
        setBanner({
          type: 'ok',
          text:
            mode === 'DRAFT'
              ? `Saved "${campName}" as Draft (0 messages sent).`
              : `Dispatched ${res.sentCount} WhatsApp messages! Active 2-way Groq AI chat & auto Thank-You ready.`,
        });
        setCreatingCamp(false);
        setConfirmChecked(false);
        setCampName('');
        setCampStep(1);
        await loadAll();
      }
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Dispatch error' });
    } finally {
      setDispatching(false);
    }
  };

  const handleSaveAgent = async () => {
    if (!agentForm.name.trim() || !agentForm.personaPrompt.trim() || !agentForm.openingTemplate.trim()) {
      setBanner({ type: 'err', text: 'Fill Agent Name, System Prompt, and Opening Message.' });
      return;
    }
    setSavingAgent(true);
    try {
      await themeLabApi.saveAiWaAgent(agentForm);
      setShowAgentModal(false);
      setBanner({ type: 'ok', text: `Saved Bot Persona "${agentForm.name}".` });
      await loadAll();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed saving bot' });
    } finally {
      setSavingAgent(false);
    }
  };

  const handleSaveKb = async () => {
    if (!kbForm.title.trim() || !kbForm.content.trim()) return;
    try {
      await themeLabApi.saveAiWaKnowledge(kbForm);
      setShowKbModal(false);
      setBanner({ type: 'ok', text: `Saved Knowledge Base entry "${kbForm.title}".` });
      await loadAll();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'KB save failed' });
    }
  };

  const handleSaveRule = async () => {
    if (!ruleForm.name.trim()) return;
    try {
      await themeLabApi.saveAiWaRule(ruleForm);
      setShowRuleModal(false);
      setBanner({ type: 'ok', text: `Saved Rule "${ruleForm.name}".` });
      await loadAll();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Rule save failed' });
    }
  };

  const handleSendManualReply = async () => {
    if (!activePhone || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await themeLabApi.replyAiWaConversation(activePhone, replyText.trim());
      setReplyText('');
      const msgs = await themeLabApi.getAiWaMessages(activePhone);
      setThreadMessages(Array.isArray(msgs?.data) ? msgs.data : []);
      await loadConversations();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed sending reply' });
    } finally {
      setSendingReply(false);
    }
  };

  const qr = campaignsData.whatsappQr || overview?.whatsappQr || {};
  const kpis = overview?.kpis || {};
  const ticketInr = overview?.workspace?.ticketInr || (selectedCompany === 'VASTU_SHIKHAR' ? 97 : 1499);
  const series = Array.isArray(overview?.dailySeries) ? overview.dailySeries : [];
  const hourlyReplies = Array.isArray(overview?.hourlyReplies) ? overview.hourlyReplies : [];
  const goalBreakdown = Array.isArray(overview?.goalBreakdown) ? overview.goalBreakdown : [];
  const activeThreadObj = convos.find((c) => c.phone_number === activePhone);
  const [funnelMode, setFunnelMode] = useState<'USERS' | 'VALUE'>('USERS');

  const dateBadgeLabel = useMemo(() => {
    if (resolvedDates.startDate && resolvedDates.endDate) return `${resolvedDates.startDate} to ${resolvedDates.endDate}`;
    return dateRange === 'ALL_TIME' ? 'All Time' : String(dateRange || 'All Time').replace(/_/g, ' ');
  }, [resolvedDates, dateRange]);

  const miniBarsReached = useMemo(() => {
    const slice = series.slice(-4);
    const maxR = Math.max(1, ...slice.map((d: any) => d.reached || 0));
    const bars = slice.length ? slice.map((d: any) => Math.max(20, Math.round(((d.reached || 0) / maxR) * 100))) : [20, 20, 20, 20];
    const details: MiniBarDetail[] = slice.map((d: any) => ({
      period: d.dayLabel,
      value: `${d.reached} Reached`,
      previousValue: `${d.replied} Replied`,
      height: Math.max(20, Math.round(((d.reached || 0) / maxR) * 100)),
    }));
    return { bars, details };
  }, [series]);

  // 1. Chat Resolution & Handoff Mix Donut (Customer-Centric, NOT message count!)
  const waResolutionDonutOption: echarts.EChartsOption = useMemo(() => {
    const conv = Number(kpis.convertedThreads || 0);
    const aiChat = Number(kpis.aiSolvedCustomers || 0);
    const handoff = Number(kpis.humanHandoffs || 0);
    const noRep = Number(kpis.customersNoReply || 0);
    const hasAny = conv + aiChat + handoff + noRep > 0;

    const slices = [
      { name: 'Paid & Thanked', raw: conv, value: hasAny ? conv : 1, c1: '#10b981', c2: '#047857', shadow: 'rgba(4,120,87,0.22)' },
      { name: 'AI Bot Handled', raw: aiChat, value: hasAny ? aiChat : 1, c1: '#7c3aed', c2: '#5b21b6', shadow: 'rgba(91,33,182,0.22)' },
      { name: 'Human Handoff', raw: handoff, value: hasAny ? handoff : 1, c1: '#f59e0b', c2: '#d97706', shadow: 'rgba(217,119,6,0.22)' },
      { name: 'Awaiting Reply', raw: noRep, value: hasAny ? noRep : 1, c1: '#6366f1', c2: '#4338ca', shadow: 'rgba(67,56,202,0.22)' },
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
          return hasAny ? `<b>${item.name}</b>: ${item.raw} Customers (${params.percent}%)` : `<b>${item.name}</b>: 0 Customers`;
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
          emphasis: { scale: true, scaleSize: 7 },
          blur: { itemStyle: { opacity: 0.55 } },
          data: slices.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 1, 1, [{ offset: 0, color: s.c1 }, { offset: 1, color: s.c2 }]) },
            emphasis: { itemStyle: { shadowBlur: 14, shadowOffsetY: 3, shadowColor: s.shadow } },
          })),
        },
      ],
    };
  }, [kpis]);

  // 2. Peak Customer Reply Hours (IST Time Windows — Unique to WhatsApp Timing!)
  const waPeakHoursChartOption: echarts.EChartsOption = useMemo(() => {
    const palette = [
      { c1: 'rgba(14, 165, 233, 0.9)', c2: 'rgba(14, 165, 233, 0.25)', solid: '#0284c7' },
      { c1: 'rgba(124, 58, 237, 0.9)', c2: 'rgba(124, 58, 237, 0.25)', solid: '#6d28d9' },
      { c1: 'rgba(16, 185, 129, 0.9)', c2: 'rgba(16, 185, 129, 0.25)', solid: '#059669' },
      { c1: 'rgba(245, 158, 11, 0.9)', c2: 'rgba(245, 158, 11, 0.25)', solid: '#d97706' },
      { c1: 'rgba(100, 116, 139, 0.9)', c2: 'rgba(100, 116, 139, 0.25)', solid: '#475569' },
    ];
    const items = (hourlyReplies.length ? hourlyReplies : [
      { label: '9AM–12PM', count: 0 },
      { label: '12PM–4PM', count: 0 },
      { label: '4PM–8PM', count: 0 },
      { label: '8PM–12AM', count: 0 },
      { label: '12AM–9AM', count: 0 },
    ]).map((h: any, idx: number) => ({ ...h, ...palette[idx % palette.length] }));
    const peak = Math.max(4, ...items.map((v: any) => Number(v.count || 0)));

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
          const item = items[p?.dataIndex ?? 0];
          return item ? `<b>${item.label} IST</b>: ${item.count} Customer Replies` : '';
        },
      },
      xAxis: {
        type: 'category',
        data: items.map((v: any) => v.label),
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { interval: 0, color: '#475569', fontSize: 10, fontWeight: 600, margin: 10 },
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
          data: items.map((v: any) => ({
            value: v.count > 0 ? v.count : Number((peak * 0.06).toFixed(2)),
            itemStyle: {
              borderRadius: [5, 5, 0, 0],
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: v.c1 }, { offset: 1, color: v.c2 }]),
            },
            emphasis: { itemStyle: { color: v.solid, shadowBlur: 10, shadowColor: v.c2 } },
          })),
        },
      ],
    };
  }, [hourlyReplies]);

  // 3. WhatsApp Broadcast & Campaign Goal Performance (Which Campaign Type Gets Replies!)
  const waGoalChartOption: echarts.EChartsOption = useMemo(() => {
    const fallback = [
      { goalType: 'PAYMENT_RECOVERY', reached: 0, replied: 0, replyRatePct: 0, recoveredInr: 0 },
      { goalType: 'NO_PAYMENT', reached: 0, replied: 0, replyRatePct: 0, recoveredInr: 0 },
      { goalType: 'VOICE_UNCONVERTED', reached: 0, replied: 0, replyRatePct: 0, recoveredInr: 0 },
    ];
    const items = (goalBreakdown.length ? goalBreakdown : fallback)
      .map((g: any) => ({
        label: String(g.goalType || 'RECOVERY').replace(/_/g, ' '),
        reached: Number(g.reached || 0),
        replied: Number(g.replied || 0),
        replyRatePct: Number(g.replyRatePct || 0),
        recoveredInr: Number(g.recoveredInr || 0),
      }))
      .reverse();
    const maxVal = Math.max(10, ...items.map((i: any) => i.reached));

    return {
      grid: { top: 8, right: 62, bottom: 16, left: 128 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params: any) => {
          const p = Array.isArray(params) ? params[0] : params;
          const item = items[p?.dataIndex || 0];
          if (!item) return '';
          return `<b>${item.label}</b><br/>Reached: <b>${item.reached}</b> · Replied: <b>${item.replied}</b> (${item.replyRatePct}%)<br/>Recovered: <b>₹${item.recoveredInr.toLocaleString('en-IN')}</b>`;
        },
      },
      xAxis: { type: 'value', show: false, max: maxVal },
      yAxis: {
        type: 'category',
        data: items.map((i: any) => (i.label.length > 18 ? `${i.label.slice(0, 17)}…` : i.label)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 10.5, fontWeight: 600 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          showBackground: true,
          backgroundStyle: { color: '#f3e8ff', borderRadius: [0, 8, 8, 0] },
          label: {
            show: true,
            position: 'right',
            color: '#6d28d9',
            fontSize: 10.5,
            fontWeight: 700,
            formatter: (params: any) => {
              const item = items[params.dataIndex];
              return item ? `${item.replied}/${item.reached} (${item.replyRatePct}%)` : '';
            },
          },
          data: items.map((i: any, idx: number) => ({
            value: i.reached > 0 ? i.reached : Number((maxVal * 0.04).toFixed(2)),
            itemStyle: {
              borderRadius: [0, 8, 8, 0],
              color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                { offset: 0, color: idx % 2 === 0 ? '#10b981' : '#8b5cf6' },
                { offset: 1, color: idx % 2 === 0 ? '#059669' : '#6d28d9' },
              ]),
            },
          })),
        },
      ],
    };
  }, [goalBreakdown]);

  const filteredCampaigns = campaignsData.campaigns.filter(
    (c) => campStatusFilter === 'ALL' || String(c.status).toUpperCase() === campStatusFilter
  );
  const filteredConvos = convos.filter((c) => {
    if (convoFilter === 'ALL') return true;
    if (convoFilter === 'AI_ACTIVE') return c.handoff_mode === 'AI_ACTIVE';
    if (convoFilter === 'LINK_SENT') return c.stage === 'LINK_SENT' || c.link_shared;
    if (convoFilter === 'HUMAN_HANDOFF') return c.handoff_mode === 'HUMAN_HANDOFF';
    if (convoFilter === 'CONVERTED') return c.stage === 'CONVERTED' || c.handoff_mode === 'PAID_THANKED';
    return true;
  });

  return (
    <div className="space-y-5 min-w-0 w-full">
      {banner && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-xl text-xs font-medium border ${banner.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== 1. WA DASHBOARD (AUTHENTIC CUSTOMER-CENTRIC WHATSAPP ANALYTICS) ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Row 1: 4 Unique-Customer WhatsApp KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              onClick={() => setActiveTab('campaigns')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-violet-300 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#6d28d9]" />
                  <span>Customers Reached</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#6d28d9] transition-all" />
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-[#0f172a] tabular-nums leading-none">
                    <AnimatedNumber value={Number(kpis.customersReached || 0)} suffix=" Leads" suffixClassName="text-[0.58em] font-semibold" isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-[#6d28d9] border border-violet-200/60 tabular-nums">
                    {kpis.totalCampaigns || 0} Campaigns · {kpis.customersNoReply || 0} Pending Reply
                  </div>
                </div>
                <MiniBarChart bars={miniBarsReached.bars} details={miniBarsReached.details} variant="purple" />
              </div>
            </div>

            <div
              onClick={() => setActiveTab('crm')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-emerald-300 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  <span>Engaged Conversations</span>
                </span>
                <span className="text-[11px] font-bold text-emerald-700">{kpis.responseRatePct || 0}% Replied</span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-[#0f172a] tabular-nums leading-none">
                    <AnimatedNumber value={Number(kpis.customersReplied || 0)} suffix=" Customers" suffixClassName="text-[0.55em] font-semibold" isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 tabular-nums">
                    Avg {kpis.avgMsgsPerCustomer || 0} Turns/Chat
                  </div>
                </div>
                <MiniBarChart bars={[22, 34, 28, 42]} variant="green" />
              </div>
            </div>

            <div
              onClick={() => setActiveTab('crm')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-amber-300 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-amber-500" />
                  <span>AI Bot vs Human Handoff</span>
                </span>
                <span className="text-[11px] font-bold text-amber-700">{kpis.aiResolutionPct ?? 100}% AI Solved</span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[24px] font-bold tracking-tight text-[#0f172a] tabular-nums leading-none">
                    {kpis.aiSolvedCustomers || 0} AI / {kpis.humanHandoffs || 0} Human
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/60 tabular-nums">
                    {qr.liveAutoReplyEnabled ? 'Live Gate: ON' : 'Live Gate: OFF'} · {qr.phoneNumber || 'QR Ready'}
                  </div>
                </div>
                <MiniBarChart bars={[28, 22, 30, 20]} variant="orange" />
              </div>
            </div>

            <div
              onClick={() => setActiveTab('crm')}
              className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-emerald-300 shadow-theme-card hover:shadow-theme-card-hover transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                  <IndianRupee className="w-4 h-4 text-emerald-600" />
                  <span>WhatsApp Conversions</span>
                </span>
                <span className="text-[10.5px] font-bold text-[#6d28d9]">{kpis.linkToPayPct || 0}% Link→Pay</span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[26px] font-bold tracking-tight text-emerald-700 tabular-nums leading-none">
                    <AnimatedNumber prefix="₹" value={Number(kpis.recoveredInr || 0)} isLoading={loading} />
                  </div>
                  <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 tabular-nums">
                    {kpis.convertedThreads || 0} Paid · {kpis.customersWithLink || 0} Got Link · {kpis.customersThanked || 0} Thanked
                  </div>
                </div>
                <MiniBarChart bars={[18, 26, 30, 38]} variant="green" />
              </div>
            </div>
          </div>

          {/* Row 2: Daily Unique-Customer WhatsApp Trend + Customer Chat Funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <WaPerformanceMultiChart data={series} dateBadge={dateBadgeLabel} />
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-[15.5px] font-bold text-[#1e1b4b]">Chat-to-Payment Funnel</h3>
                  <p className="text-[11.5px] text-[#64748b]">Reached → Replied → Link → Paid</p>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 border border-slate-200 p-0.5">
                  {(['USERS', 'VALUE'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFunnelMode(m)}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-bold ${funnelMode === m ? 'bg-[#6d28d9] text-white' : 'text-[#64748b]'}`}
                    >
                      {m === 'USERS' ? 'Customers' : 'Value ₹'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5 my-4">
                {[
                  {
                    label: 'Customers Reached',
                    count: Number(kpis.customersReached || 0),
                    val: Number(kpis.customersReached || 0) * ticketInr,
                    pct: kpis.customersReached > 0 ? 100 : 0,
                    bar: 'from-violet-600 to-indigo-500',
                  },
                  {
                    label: 'Delivered Successfully',
                    count: Number(kpis.customersDelivered || 0),
                    val: Number(kpis.customersDelivered || 0) * ticketInr,
                    pct: kpis.customersReached > 0 ? Math.min(100, Math.round(((kpis.customersDelivered || 0) / kpis.customersReached) * 100)) : 0,
                    bar: 'from-indigo-500 to-blue-400',
                  },
                  {
                    label: 'Customers Replied (2-Way)',
                    count: Number(kpis.customersReplied || 0),
                    val: Number(kpis.customersReplied || 0) * ticketInr,
                    pct: kpis.customersReached > 0 ? Math.min(100, Math.round(((kpis.customersReplied || 0) / kpis.customersReached) * 100)) : 0,
                    bar: 'from-sky-500 to-cyan-400',
                  },
                  {
                    label: 'Received Payment Link',
                    count: Number(kpis.customersWithLink || 0),
                    val: Number(kpis.customersWithLink || 0) * ticketInr,
                    pct: kpis.customersReached > 0 ? Math.min(100, Math.round(((kpis.customersWithLink || 0) / kpis.customersReached) * 100)) : 0,
                    bar: 'from-amber-500 to-yellow-400',
                  },
                  {
                    label: 'Paid & Auto-Thanked',
                    count: Number(kpis.convertedThreads || 0),
                    val: Number(kpis.recoveredInr || 0),
                    pct: kpis.customersReached > 0 ? Math.min(100, Math.round(((kpis.convertedThreads || 0) / kpis.customersReached) * 100)) : 0,
                    bar: 'from-emerald-500 to-teal-400',
                  },
                ].map((stage) => (
                  <div key={stage.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#1e1b4b]">{stage.label}</span>
                      <span className="tabular-nums text-[#0f172a]">
                        {funnelMode === 'USERS' ? stage.count.toLocaleString('en-IN') : `₹${stage.val.toLocaleString('en-IN')}`}
                        <span className="ml-1.5 text-[10.5px] text-[#6d28d9]">{stage.pct}%</span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${stage.bar} transition-all duration-700`} style={{ width: `${Math.max(stage.count > 0 ? 5 : 0, stage.pct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-[#64748b]">{kpis.failedQueueCount || 0} Failed · {kpis.unpaidLeadCount || 0} Unpaid Ready</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('campaigns');
                    setCreatingCamp(true);
                  }}
                  className="text-[#6d28d9] hover:underline font-bold"
                >
                  Launch Campaign →
                </button>
              </div>
            </div>
          </div>

          {/* Row 3: 3 Authentic WhatsApp Analytics Cards (Resolution Donut, Peak Reply Hours IST, Campaign Goal Performance) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Card 1: Chat Resolution & Handoff Mix */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">Chat Resolution &amp; Handoff Mix</h3>
                  <p className="text-[11px] text-[#64748b]">Customer outcomes across WhatsApp threads</p>
                </div>
                <Users className="w-4 h-4 text-[#6d28d9]" />
              </div>

              <div className="relative h-[196px] flex items-center justify-center">
                <EChartBox option={waResolutionDonutOption} height={196} />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-bold text-[#0f172a] tabular-nums">{kpis.customersReached || 0}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748b]">Customers</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50/70 text-emerald-800 font-semibold">
                  <span>• Paid/Thank</span>
                  <span className="tabular-nums font-bold">{kpis.convertedThreads || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-violet-50/70 text-[#5b21b6] font-semibold">
                  <span>• AI Handled</span>
                  <span className="tabular-nums font-bold">{kpis.aiSolvedCustomers || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-amber-50/70 text-amber-800 font-semibold">
                  <span>• Handoff</span>
                  <span className="tabular-nums font-bold">{kpis.humanHandoffs || 0}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-indigo-50/70 text-indigo-800 font-semibold">
                  <span>• No Reply</span>
                  <span className="tabular-nums font-bold">{kpis.customersNoReply || 0}</span>
                </div>
              </div>
            </div>

            {/* Card 2: Peak Customer Reply Hours (IST) */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">Peak Customer Reply Hours (IST)</h3>
                  <p className="text-[11px] text-[#64748b]">Best windows when customers reply on WhatsApp</p>
                </div>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>

              <div className="h-[205px]">
                <EChartBox option={waPeakHoursChartOption} height={205} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] font-semibold text-[#64748b]">
                <span>Helps schedule WA blasts for highest read rate</span>
                <span className="text-[#6d28d9] font-bold">{kpis.customersReplied || 0} Active</span>
              </div>
            </div>

            {/* Card 3: Broadcast & Campaign Goal Performance */}
            <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="text-sm font-bold text-[#1e1b4b]">Campaign Goal Performance</h3>
                  <p className="text-[11px] text-[#64748b]">Reply rate across WhatsApp recovery segments</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-[#6d28d9] text-[10px] font-bold">
                  {goalBreakdown.length} Segments
                </span>
              </div>

              <div className="h-[205px]">
                <EChartBox option={waGoalChartOption} height={205} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] font-semibold text-[#64748b]">
                <span>Compares Failed vs No-Pay vs Voice Follow-up</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('campaigns');
                    setCreatingCamp(true);
                  }}
                  className="text-[#6d28d9] font-bold hover:underline"
                >
                  New Blast →
                </button>
              </div>
            </div>
          </div>

          {/* Row 4: Live Customer WhatsApp Pipeline (Needs Attention vs Link Sent vs Converted) */}
          <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1e1b4b]">Customer WhatsApp Conversation Pipeline</h3>
                <p className="text-[11.5px] text-[#64748b]">
                  {convos.length} active customer threads · {qr.channelType === 'META_WABA' ? 'Meta Business API' : 'WhatsApp QR'} ({qr.phoneNumber || 'Ready'})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={loadAll} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#475569]">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('crm')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-[#6d28d9] text-xs font-semibold"
                >
                  Open Team Inbox →
                </button>
              </div>
            </div>

            {convos.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-2">
                <p className="text-xs font-semibold text-[#0f172a]">
                  Live Organic Auto-Reply is OFF — Zero unrequested messages sent
                </p>
                <p className="text-[11px] text-[#64748b] max-w-xl">
                  Ready Audience in {selectedCompany}: {kpis.failedQueueCount || 0} Failed Checkouts, {kpis.unpaidLeadCount || 0} Unpaid Leads, {kpis.voiceUnconvertedCount || 0} Voice-Uncoverted Leads. Launch a targeted WA Campaign to start 2-way conversations.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {convos.slice(0, 6).map((c) => {
                  const info = getDisplayContact(c.customer_name, c.phone_number);
                  return (
                    <button
                      key={c.phone_number}
                      type="button"
                      onClick={() => {
                        setActivePhone(c.phone_number);
                        setActiveTab('crm');
                      }}
                      className="w-full px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#0f172a]">
                          {info.phoneText} {info.subName && <span className="text-[#64748b] font-normal">· {info.subName}</span>}
                          {c.campaign_name && <span className="ml-2 text-[10px] font-semibold text-[#6d28d9]">({c.campaign_name})</span>}
                        </div>
                        <div className="text-[11px] text-[#64748b] truncate mt-0.5">{c.last_message}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.link_shared && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700">Link Sent</span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${c.stage === 'CONVERTED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.handoff_mode === 'HUMAN_HANDOFF'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-purple-50 text-[#6d28d9]'
                            }`}
                        >
                          {c.stage === 'CONVERTED' ? 'PAID & THANKED' : c.handoff_mode === 'HUMAN_HANDOFF' ? 'HUMAN HANDOFF' : 'AI ACTIVE'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 2. WA ACCOUNTS (QR & META BUSINESS API) ==================== */}
      {activeTab === 'accounts' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setAccForm((f) => ({ ...f, channelType: 'QR' }))}
              className={`p-5 rounded-2xl border-2 text-left transition ${accForm.channelType === 'QR' ? 'border-emerald-500 bg-emerald-50/40' : 'border-[#eef0f6] bg-white hover:border-slate-300'
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-sm text-[#0f172a]">
                  <QrCode className="w-5 h-5 text-emerald-600" /> WhatsApp QR Linked Device
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Free · Active</span>
              </div>
              <p className="text-xs text-[#64748b] mt-2">
                Dedicated Customer WhatsApp ({qrLiveState?.linkedPhone || accountsData.qrLive?.linkedPhone || 'Scan QR below'}). Zero per-message Meta fees.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAccForm((f) => ({ ...f, channelType: 'META_WABA' }))}
              className={`p-5 rounded-2xl border-2 text-left transition ${accForm.channelType === 'META_WABA' ? 'border-[#6d28d9] bg-purple-50/40' : 'border-[#eef0f6] bg-white hover:border-slate-300'
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-sm text-[#0f172a]">
                  <Cloud className="w-5 h-5 text-[#6d28d9]" /> Official Meta Business API (WABA)
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-[#6d28d9]">Multi-Client API</span>
              </div>
              <p className="text-xs text-[#64748b] mt-2">
                Connect any client’s official Meta Cloud API Phone Number ID + Permanent Token for high-volume verified delivery.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-4">
              <h3 className="text-sm font-bold text-[#0f172a]">
                Workspace Connection ({selectedCompany} · {selectedVertical})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-[#475569]">Account Label</label>
                  <input
                    value={accForm.label}
                    onChange={(e) => setAccForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="e.g., GlobalInch Official WABA"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#475569]">Display Phone Number</label>
                  <input
                    value={accForm.phoneNumber}
                    onChange={(e) => setAccForm((f) => ({ ...f, phoneNumber: e.target.value }))}
                    placeholder="+918810400259"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              {accForm.channelType === 'QR' && (
                <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        Customer WhatsApp QR (AI WhatsApp Mate Dedicated Session)
                      </div>
                      <p className="text-[11px] text-emerald-800/80 mt-0.5">
                        Customer-only WhatsApp number (isolated from internal business database) — solves checkout/payment failures &amp; shares payment links.
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold ${qrLiveState?.isConnected || qrLiveState?.status === 'CONNECTED'
                          ? 'bg-emerald-600 text-white'
                          : qrLiveState?.status === 'QR_READY' || qrLiveState?.status === 'CONNECTING'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                    >
                      {qrLiveState?.isConnected || qrLiveState?.status === 'CONNECTED'
                        ? `CONNECTED · ${qrLiveState?.linkedPhone || 'Active'}`
                        : qrLiveState?.status || 'DISCONNECTED'}
                    </span>
                  </div>

                  {qrLiveState?.qrDataUrl && !(qrLiveState?.isConnected || qrLiveState?.status === 'CONNECTED') && (
                    <div className="flex flex-col sm:flex-row items-center gap-4 p-3 rounded-xl bg-white border border-emerald-200">
                      <img
                        src={qrLiveState.qrDataUrl}
                        alt="AI WhatsApp Mate QR Code"
                        className="w-44 h-44 rounded-lg border border-slate-200 bg-white p-1"
                      />
                      <div className="space-y-1.5 text-[11.5px] text-[#334155]">
                        <div className="font-bold text-[#0f172a]">Scan with WhatsApp</div>
                        <div>1. Open WhatsApp on the customer support phone.</div>
                        <div>2. Tap Menu (⋮) → <strong>Linked Devices</strong> → <strong>Link a Device</strong>.</div>
                        <div>3. Point camera at this QR code (auto-updates once linked).</div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={qrBusy}
                      onClick={handleGenerateQr}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {qrBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
                      {qrLiveState?.isConnected ? 'Linked · Refresh Status' : qrLiveState?.qrDataUrl ? 'Refresh QR Code' : 'Generate QR Code'}
                    </button>
                    {(qrLiveState?.isConnected || qrLiveState?.qrDataUrl) && (
                      <button
                        type="button"
                        disabled={qrBusy}
                        onClick={handleDisconnectQr}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              )}

              {accForm.channelType === 'META_WABA' && (
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-100 space-y-3 text-xs">
                  <div className="font-bold text-[#6d28d9]">Meta Cloud API v20.0 Credentials</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-[#475569]">Phone Number ID</label>
                      <input
                        value={accForm.wabaPhoneNumberId}
                        onChange={(e) => setAccForm((f) => ({ ...f, wabaPhoneNumberId: e.target.value }))}
                        placeholder="e.g., 38910294810294"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#475569]">WABA Business Account ID</label>
                      <input
                        value={accForm.wabaBusinessAccountId}
                        onChange={(e) => setAccForm((f) => ({ ...f, wabaBusinessAccountId: e.target.value }))}
                        placeholder="e.g., 10293847561029"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-[#475569]">Permanent System User Access Token</label>
                    <input
                      type="password"
                      value={accForm.wabaAccessToken}
                      onChange={(e) => setAccForm((f) => ({ ...f, wabaAccessToken: e.target.value }))}
                      placeholder="EAAG..."
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingAcc}
                  onClick={handleSaveAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold"
                >
                  {savingAcc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Workspace Connection
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-4">
              <h3 className="text-sm font-bold text-[#0f172a]">AI Execution &amp; Safety Gates</h3>
              <div className="space-y-3 text-xs">
                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <div>
                    <div className="font-bold text-[#0f172a]">Live Organic Auto-Reply (Global Inbound)</div>
                    <div className="text-[11px] text-[#64748b] mt-0.5">
                      Keep OFF so random personal or uncampaigned messages NEVER get bot replies.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={accForm.liveAutoReplyEnabled}
                    onChange={(e) => void toggleSafetyFlag('liveAutoReplyEnabled', e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#6d28d9]"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 cursor-pointer">
                  <div>
                    <div className="font-bold text-[#0f172a]">Campaign 2-Way AI Chat (Scoped)</div>
                    <div className="text-[11px] text-[#64748b] mt-0.5">
                      Automatically answers questions &amp; shares payment links ONLY for contacts inside launched campaigns.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={accForm.campaignAiReplyEnabled}
                    onChange={(e) => void toggleSafetyFlag('campaignAiReplyEnabled', e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#6d28d9]"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 cursor-pointer">
                  <div>
                    <div className="font-bold text-[#0f172a]">Auto Thank-You on Razorpay Capture</div>
                    <div className="text-[11px] text-[#64748b] mt-0.5">
                      As soon as payment succeeds, automatically sends Thank-You confirmation &amp; logs ROI.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={accForm.thankYouEnabled}
                    onChange={(e) => void toggleSafetyFlag('thankYouEnabled', e.target.checked)}
                    className="mt-1 h-4 w-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* OUTREACH SAFETY FIREWALL / BORDER (Protects all existing showcase data) */}
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl ${wallConfig.wallEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0f172a]">
                      Outreach Safety Wall (Historical Data Protection)
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${wallConfig.wallEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                    >
                      {wallConfig.wallEnabled ? 'WALL ACTIVE · EXISTING DATA BLOCKED' : 'WALL OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-0.5">
                    Hard-blocks AI Voice Calling &amp; AI WhatsApp Mate from touching any existing showcase data. Only newly generated live rows (or numbers explicitly listed below) can be called/messaged once, then the pipeline stops cleanly.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingWall}
                onClick={() => handleSaveWall({ lockCurrentDataNow: true, wallEnabled: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                Lock Current Data Now
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3 text-xs">
                <div>
                  <label className="font-bold text-[#0f172a]">
                    Allowed Live / Test Phone Numbers (Comma or new-line separated)
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">
                    Enter the 10-digit numbers you want AI Calling &amp; AI WhatsApp Mate to work on. All other existing DB rows stay strictly blocked.
                  </p>
                  <textarea
                    rows={3}
                    value={allowedPhonesText}
                    onChange={(e) => setAllowedPhonesText(e.target.value)}
                    placeholder="e.g., 7217697876, 9810012345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.wallEnabled}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, wallEnabled: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Block Existing Data</div>
                      <div className="text-[10.5px] text-[#64748b]">Protects all rows before cutoff</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.strictAllowlistOnly}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, strictAllowlistOnly: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Whitelist Numbers Only</div>
                      <div className="text-[10.5px] text-[#64748b]">Only listed numbers allowed</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoCallNewRows}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoCallNewRows: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto Call New Row</div>
                      <div className="text-[10.5px] text-[#64748b]">1-shot AI Voice call on arrival</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoWaAfterCall}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoWaAfterCall: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto WA After Call</div>
                      <div className="text-[10.5px] text-[#64748b]">Send WA if unconverted post-call</div>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-purple-200/70 bg-purple-50/40">
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI Calling Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.callDelayMinutes ?? 4.5}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, callDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI WhatsApp Follow-Up Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.waDelayMinutes ?? 10}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, waDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingWall}
                    onClick={() => handleSaveWall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold"
                  >
                    {savingWall && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Wall &amp; Allowed Numbers
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-3">
                  <div className="font-bold text-[#1e1b4b]">
                    Trigger Live Row Pipeline (1-Shot Call → Unconverted → AI WhatsApp → Idle)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={testRowForm.customerName}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, customerName: e.target.value }))}
                      placeholder="Customer Name"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      value={testRowForm.phone}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="10-digit Phone"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                    <input
                      value={testRowForm.amountInr}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, amountInr: e.target.value }))}
                      placeholder="Amount ₹"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={testingRow}
                      onClick={handleTriggerLiveRowTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {testingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Run Live Row (Call + WA)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-[#0f172a] flex items-center justify-between">
                    <span>Recent 1-Shot Live Executions</span>
                    <span className="text-[10.5px] font-medium text-[#64748b]">{wallExecutions.length} logged</span>
                  </div>
                  {wallExecutions.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#64748b]">
                      Idle — waiting for a new live row or an allowed test number.
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                      {wallExecutions.slice(0, 8).map((ex: any) => (
                        <div key={ex.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div>
                            <div className="font-bold text-[#0f172a]">{ex.customerName || 'Lead'} · {ex.phoneKey}</div>
                            {ex.lastError && <div className="text-[10px] text-rose-600 truncate max-w-[220px]">{ex.lastError}</div>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#6d28d9] font-semibold">
                              Call: {ex.callStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              WA: {ex.waStatus}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. WA CAMPAIGNS ==================== */}
      {activeTab === 'campaigns' && (
        <div className="space-y-4">
          {!creatingCamp ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#eef0f6] shadow-theme-card">
                <div className="flex flex-wrap items-center gap-2">
                  {(['ALL', 'DISPATCHED', 'DRAFT', 'FAILED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCampStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${campStatusFilter === st ? 'bg-[#6d28d9] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                    >
                      {st}
                    </button>
                  ))}
                  <div className="h-5 w-[1px] bg-slate-200 mx-1" />
                  <button
                    type="button"
                    onClick={() => setCampViewMode('cards')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${campViewMode === 'cards' ? 'bg-purple-50 text-[#6d28d9]' : 'text-slate-600'}`}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setCampViewMode('calendar')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold ${campViewMode === 'calendar' ? 'bg-purple-50 text-[#6d28d9]' : 'text-slate-600'
                      }`}
                  >
                    <Calendar className="w-3.5 h-3.5" /> Calendar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatingCamp(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Create WA Campaign
                </button>
              </div>

              {campViewMode === 'calendar' ? (
                <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-[#0f172a]">Campaign Dispatch Schedule (IST)</h4>
                    <span className="text-xs text-[#64748b]">{filteredCampaigns.length} Campaigns</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 text-xs">
                    {Array.from({ length: 14 }, (_, idx) => {
                      const dt = new Date(Date.now() - (13 - idx) * 86400_000);
                      const key = dt.toISOString().slice(0, 10);
                      const dayCamps = filteredCampaigns.filter((c) => String(c.createdAt || '').slice(0, 10) === key);
                      return (
                        <div key={key} className="min-h-[82px] rounded-xl border border-slate-100 p-2 bg-slate-50/40">
                          <div className="text-[10px] font-bold text-slate-500">{dt.getDate()} {dt.toLocaleDateString('en-IN', { month: 'short' })}</div>
                          <div className="mt-1 space-y-1">
                            {dayCamps.map((c) => (
                              <div key={c.id} className="truncate px-1.5 py-0.5 rounded bg-purple-100 text-[#6d28d9] text-[10px] font-bold">
                                {c.name} ({c.sentContacts})
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : filteredCampaigns.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 border border-[#eef0f6] text-center">
                  <Megaphone className="w-9 h-9 text-[#6d28d9]/40 mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#0f172a]">No WhatsApp campaigns created yet</p>
                  <p className="text-xs text-[#64748b] mt-1">Select Failed Checkouts, No-Payment Leads, Voice-Uncoverted, or Manual Test Numbers.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredCampaigns.map((c) => (
                    <div key={c.id} className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${c.status === 'DISPATCHED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : c.status === 'FAILED'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                          >
                            {c.status}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await themeLabApi.deleteAiWaCampaign(c.id);
                              await loadAll();
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <h4 className="text-sm font-bold text-[#0f172a] mt-2">{c.name}</h4>
                        <p className="text-xs text-[#64748b] mt-0.5">Bot: {c.agentName}</p>
                        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                          <div className="bg-slate-50 rounded-xl p-2">
                            <div className="text-sm font-bold text-[#0f172a]">{c.sentContacts}/{c.totalContacts}</div>
                            <div className="text-[10px] text-[#64748b]">Sent</div>
                          </div>
                          <div className="bg-purple-50 rounded-xl p-2">
                            <div className="text-sm font-bold text-[#6d28d9]">{c.repliedContacts}</div>
                            <div className="text-[10px] text-[#64748b]">Replied</div>
                          </div>
                          <div className="bg-emerald-50 rounded-xl p-2">
                            <div className="text-sm font-bold text-emerald-700">₹{c.recoveredInr}</div>
                            <div className="text-[10px] text-[#64748b]">Recovered</div>
                          </div>
                        </div>
                      </div>
                      {c.status === 'DRAFT' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await themeLabApi.launchDraftAiWaCampaign(c.id);
                            setBanner({ type: r?.ok ? 'ok' : 'err', text: r?.ok ? `Sent ${r.sentCount} messages!` : r?.error || 'Dispatch failed' });
                            await loadAll();
                          }}
                          className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" /> Launch Draft Now
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab('crm')}
                          className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0f172a] hover:bg-slate-50"
                        >
                          View 2-Way Chats →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCreatingCamp(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                  </button>
                  <h3 className="text-sm font-bold text-[#0f172a]">Step {campStep} of 3 · Launch AI WhatsApp Recovery Campaign</h3>
                </div>
                <div className="flex gap-2">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCampStep(n as 1 | 2 | 3)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${campStep === n ? 'bg-[#6d28d9] text-white' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {n}. {n === 1 ? 'Target Audience' : n === 2 ? 'Bot & Message' : 'Confirm & Launch'}
                    </button>
                  ))}
                </div>
              </div>

              {campStep === 1 && (
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setSourceType('COHORT')}
                      className={`flex-1 p-3.5 rounded-xl border text-left text-xs ${sourceType === 'COHORT' ? 'border-[#6d28d9] bg-purple-50/50' : 'border-slate-200'}`}
                    >
                      <div className="font-bold text-[#0f172a] flex items-center gap-1.5"><Users className="w-4 h-4 text-[#6d28d9]" /> Target LeadPulse CRM Cohort</div>
                      <div className="text-[#64748b] mt-0.5">Failed Payments, No-Payment Leads, or Voice-AI Unconverted Leads</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceType('UPLOAD')}
                      className={`flex-1 p-3.5 rounded-xl border text-left text-xs ${sourceType === 'UPLOAD' ? 'border-[#6d28d9] bg-purple-50/50' : 'border-slate-200'}`}
                    >
                      <div className="font-bold text-[#0f172a] flex items-center gap-1.5"><UserPlus className="w-4 h-4 text-emerald-600" /> Custom / Test Numbers</div>
                      <div className="text-[#64748b] mt-0.5">Paste exact phone numbers for instant 2-way test without touching CRM</div>
                    </button>
                  </div>

                  {sourceType === 'COHORT' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { id: 'FAILED', label: 'Failed Checkouts' },
                          { id: 'NO_PAYMENT', label: 'No-Payment / Dropped' },
                          { id: 'VOICE_UNCONVERTED', label: 'Voice Called · Unconverted' },
                          { id: 'CAPTURED', label: 'Paid (Upsell / Thank-You)' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setLeadPreset(p.id as any)}
                            className={`px-3 py-2 rounded-xl border text-xs font-bold ${leadPreset === p.id ? 'border-[#6d28d9] bg-purple-50 text-[#6d28d9]' : 'border-slate-200 text-slate-600'
                              }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={campFilters.metaAttribution}
                          onChange={(e) => setCampFilters((f) => ({ ...f, metaAttribution: e.target.value }))}
                          className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                        >
                          <option value="ALL">All Traffic (Meta + Direct)</option>
                          <option value="META_ONLY">Meta Ad Leads Only</option>
                          <option value="NON_META_ONLY">Non-Meta / Direct Only</option>
                        </select>
                        <input
                          value={campFilters.search}
                          onChange={(e) => setCampFilters((f) => ({ ...f, search: e.target.value }))}
                          placeholder="Search name or 10-digit phone..."
                          className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:col-span-2"
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#64748b]">
                        <span>{previewLoading ? 'Loading cohort...' : `${previewTotal} matched · ${selectedPhones.length} selected`}</span>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setSelectedPhones(previewSample.map((s) => s.phone))} className="font-semibold text-[#6d28d9]">Select All ({previewSample.length})</button>
                          <button type="button" onClick={() => setSelectedPhones([])} className="font-semibold text-slate-500">Clear</button>
                        </div>
                      </div>

                      <div className="max-h-[240px] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                        {previewSample.map((row) => {
                          const checked = selectedPhones.includes(row.phone);
                          return (
                            <label key={row.phone} className="flex items-center justify-between px-3.5 py-2 hover:bg-slate-50 cursor-pointer">
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedPhones((prev) =>
                                      prev.includes(row.phone) ? prev.filter((p) => p !== row.phone) : [...prev, row.phone]
                                    )
                                  }
                                />
                                <span className="font-semibold text-[#0f172a]">{row.name}</span>
                                <span className="text-[#64748b] tabular-nums">{row.phone}</span>
                                {row.aiCallAttempts > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-bold">
                                    Voice Called ({row.aiCallAttempts}x)
                                  </span>
                                )}
                              </div>
                              <span className="font-bold text-[#0f172a]">₹{row.amountInr}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <textarea
                      rows={5}
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      placeholder={'Alfaj, 7217697876\nRahul, 9876543210'}
                      className="w-full p-3.5 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  )}
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setCampStep(2)} className="px-5 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold">
                      Next: Bot &amp; Opening Message →
                    </button>
                  </div>
                </div>
              )}

              {campStep === 2 && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-[#475569]">Campaign Name *</label>
                      <input
                        value={campName}
                        onChange={(e) => setCampName(e.target.value)}
                        placeholder="e.g., Dec Failed + Voice Followup"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#475569]">AI Bot Persona *</label>
                      <select
                        value={campAgentId}
                        onChange={(e) => {
                          setCampAgentId(e.target.value);
                          const found = agents.find((a) => a.id === e.target.value);
                          if (found) {
                            setCampTemplate(found.openingTemplate || '');
                            if (found.checkoutLink) setCampLink(found.checkoutLink);
                          }
                        }}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                      >
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-[#475569]">Send Via Account</label>
                      <select
                        value={campAccountId}
                        onChange={(e) => setCampAccountId(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                      >
                        {accountsData.accounts.map((a) => (
                          <option key={a.id} value={a.id}>{a.label} ({a.channelType})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-[#475569]">Checkout / Offer Link (shared 2-way by AI)</label>
                    <input value={campLink} onChange={(e) => setCampLink(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200" />
                  </div>
                  <div>
                    <label className="font-semibold text-[#475569]">Opening Message Template</label>
                    <textarea rows={5} value={campTemplate} onChange={(e) => setCampTemplate(e.target.value)} className="mt-1 w-full p-3 rounded-xl border border-slate-200" />
                  </div>
                  <div className="flex justify-between">
                    <button type="button" onClick={() => setCampStep(1)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold">← Back</button>
                    <button type="button" onClick={() => setCampStep(3)} className="px-5 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">Next: Confirm &amp; Launch →</button>
                  </div>
                </div>
              )}

              {campStep === 3 && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-xs space-y-1.5">
                    <div className="font-bold text-[#6d28d9] text-sm">Ready to Dispatch WhatsApp Recovery Campaign</div>
                    <p>Recipients: <b>{sourceType === 'UPLOAD' ? parseManualContacts().length : selectedPhones.length}</b> contacts</p>
                    <p>2-Way AI Chat: Groq LLM + Knowledge Base + Rules active ONLY for these contacts (Live Global Gate stays OFF).</p>
                    <p>Post-Payment Hook: Razorpay capture will automatically thank customer &amp; log recovered revenue.</p>
                  </div>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 cursor-pointer">
                    <input type="checkbox" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} />
                    I confirm dispatching live WhatsApp messages to these {sourceType === 'UPLOAD' ? parseManualContacts().length : selectedPhones.length} recipients now.
                  </label>
                  <div className="flex justify-between">
                    <button type="button" onClick={() => setCampStep(2)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">← Back</button>
                    <div className="flex gap-2">
                      <button type="button" disabled={dispatching} onClick={() => void handleDispatchCampaign('DRAFT')} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">
                        Save as Draft (0 Sent)
                      </button>
                      <button
                        type="button"
                        disabled={dispatching || !confirmChecked}
                        onClick={() => void handleDispatchCampaign('LAUNCH_NOW')}
                        className="px-5 py-2 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        {dispatching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Confirm &amp; Send WhatsApp Now
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== 4. WA BOTS, KB & RULES ==================== */}
      {activeTab === 'agents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#eef0f6] shadow-theme-card">
            <div className="flex gap-2">
              {[
                { id: 'personas', label: `AI Bot Personas (${agents.length})`, icon: Bot },
                { id: 'knowledge', label: `Knowledge Base (${knowledgeList.length})`, icon: BookOpen },
                { id: 'rules', label: `Automation Rules (${rulesList.length})`, icon: Zap },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBotSubTab(t.id as any)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold ${botSubTab === t.id ? 'bg-[#6d28d9] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>
            {botSubTab === 'personas' && (
              <button
                type="button"
                onClick={() => {
                  setAgentForm({
                    id: '',
                    name: '',
                    useCase: 'Failed Checkout Recovery',
                    language: 'Hinglish',
                    checkoutLink: 'https://report.globalinch.com/fb4/checkout',
                    openingTemplate: 'Namaste {{customer_name}} ji 🙏 Main Rahul baat kar raha hu. Aapki {{amount}} order pending thi: {{link}}',
                    personaPrompt: 'Be concise, polite, answer product queries honestly, and share payment link on confirmation.',
                    thankYouTemplate: 'Namaste {{customer_name}} ji 🙏 Aapka {{amount}} payment confirm ho gaya hai! Bahut-bahut dhanyavaad. ✨',
                    autoReplyEnabled: true,
                  });
                  setShowAgentModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> New Bot Persona
              </button>
            )}
            {botSubTab === 'knowledge' && (
              <button
                type="button"
                onClick={() => {
                  setKbForm({ id: '', category: 'Pricing', title: '', content: '', isActive: true });
                  setShowKbModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Add Knowledge Entry
              </button>
            )}
            {botSubTab === 'rules' && (
              <button
                type="button"
                onClick={() => {
                  setRuleForm({ id: '', name: '', triggerType: 'KEYWORD', triggerKeywords: '', actionType: 'SEND_LINK', actionTemplate: '', priority: 10, isActive: true });
                  setShowRuleModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Add Rule
              </button>
            )}
          </div>

          {botSubTab === 'personas' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {agents.map((a) => (
                <div key={a.id} className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-[#0f172a]">{a.name}</h4>
                      <span className="text-[11px] font-semibold text-[#6d28d9]">{a.useCase} · {a.language}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAgentForm({
                            id: a.id,
                            name: a.name,
                            useCase: a.useCase,
                            language: a.language,
                            checkoutLink: a.checkoutLink,
                            openingTemplate: a.openingTemplate,
                            personaPrompt: a.personaPrompt,
                            thankYouTemplate: a.thankYouTemplate || '',
                            autoReplyEnabled: a.autoReplyEnabled,
                          });
                          setShowAgentModal(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await themeLabApi.deleteAiWaAgent(a.id);
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748b] line-clamp-2">{a.personaPrompt}</p>
                  <div className="text-[11px] bg-slate-50 p-2.5 rounded-xl text-[#0f172a] font-mono truncate">{a.checkoutLink}</div>
                </div>
              ))}
            </div>
          )}

          {botSubTab === 'knowledge' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {knowledgeList.map((k) => (
                <div key={k.id} className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-[#6d28d9]">{k.category}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await themeLabApi.deleteAiWaKnowledge(k.id);
                        await loadAll();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h4 className="text-sm font-bold text-[#0f172a]">{k.title}</h4>
                  <p className="text-xs text-[#64748b]">{k.content}</p>
                </div>
              ))}
            </div>
          )}

          {botSubTab === 'rules' && (
            <div className="space-y-3">
              {rulesList.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-[#0f172a]">{r.name}</div>
                    <div className="text-[#64748b] mt-0.5">
                      Trigger: <b>{r.triggerType}</b> {r.triggerKeywords ? `(${r.triggerKeywords})` : ''} → Action: <b className="text-[#6d28d9]">{r.actionType}</b>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await themeLabApi.deleteAiWaRule(r.id);
                      await loadAll();
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== 5. WA CRM & TEAM INBOX (FULLSCREEN WHATSAPP WEB UI) ==================== */}
      {activeTab === 'crm' && (
        <div className="rounded-2xl overflow-hidden border border-[#d1d7db] shadow-theme-card bg-white grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-116px)] min-h-[610px]">
          {/* Left WhatsApp Chats Sidebar */}
          <div className="lg:col-span-4 border-r border-[#d1d7db] bg-white flex flex-col min-h-0">
            {/* Authentic WhatsApp Deep Emerald Top Header with Back Button */}
            <div className="px-3.5 py-2.5 bg-[#008069] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('overview');
                    syncBrowserUrl(buildPathForModule('wa-dashboard'), { title: getPageTitleForModule('wa-dashboard') });
                    if (typeof window !== 'undefined') window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  title="Back to WA Dashboard"
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold tracking-tight leading-tight">WhatsApp Chats</div>
                  <div className="text-[10.5px] text-emerald-100 truncate">
                    {qr.phoneNumber || 'QR Ready'} · {filteredConvos.length} numbers
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadConversations()}
                title="Refresh Chats"
                className="p-1.5 rounded-full hover:bg-white/15 text-white transition shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Search + Date Period Filter + WhatsApp Status Chips */}
            <div className="p-2.5 space-y-2 border-b border-[#e9edef] bg-white">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#54656f] absolute left-3 top-2.5" />
                  <input
                    value={convoSearch}
                    onChange={(e) => setConvoSearch(e.target.value)}
                    placeholder="Search number or chat..."
                    className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#f0f2f5] text-xs text-[#111b21] placeholder:text-[#667781] focus:outline-none focus:ring-1 focus:ring-[#00a884]"
                  />
                </div>
                <div className="shrink-0 relative z-40">
                  <EnterpriseDateRangePicker align="left" compact />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: `All (${filteredConvos.length})` },
                  { id: 'AI_ACTIVE', label: 'AI Active' },
                  { id: 'LINK_SENT', label: 'Link Sent' },
                  { id: 'HUMAN_HANDOFF', label: 'Human' },
                  { id: 'CONVERTED', label: 'Paid' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setConvoFilter(f.id as any)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${convoFilter === f.id
                        ? 'bg-[#e7fce3] text-[#008069] border border-[#00a884]/40'
                        : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]'
                      }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Contact Number List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5]">
              {filteredConvos.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#667781] space-y-2">
                  <div>{convos.length > 0 ? `0 chats in ${dateBadgeLabel} (${convos.length} total).` : 'No matching phone numbers yet.'}</div>
                  {convos.length > 0 && dateRange !== 'ALL_TIME' && (
                    <button
                      type="button"
                      onClick={() => setDateRange('ALL_TIME')}
                      className="px-3 py-1.5 rounded-lg bg-[#e7fce3] text-[#008069] font-semibold text-[11px] hover:bg-[#d9fdd3]"
                    >
                      Show All Dates ({convos.length})
                    </button>
                  )}
                </div>
              ) : (
                filteredConvos.map((c) => {
                  const info = getDisplayContact(c.customer_name, c.phone_number);
                  const isSelected = activePhone === c.phone_number;
                  return (
                    <button
                      key={c.phone_number}
                      type="button"
                      onClick={() => setActivePhone(c.phone_number)}
                      className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition ${isSelected ? 'bg-[#f0f2f5]' : 'bg-white hover:bg-[#f5f6f6]'
                        }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-[#dfe5e7] text-[#54656f] font-bold text-xs flex items-center justify-center shrink-0">
                        {info.initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#111b21] truncate tabular-nums">
                            {info.phoneText}
                            {info.subName && <span className="ml-1.5 text-[11px] font-normal text-[#667781]">({info.subName})</span>}
                          </span>
                          <span className="text-[10.5px] text-[#667781] shrink-0">{formatWaTime(c.last_at)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-[11.5px] text-[#667781] truncate flex items-center gap-1">
                            {c.direction === 'OUTBOUND' && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb] shrink-0" />}
                            <span className="truncate">{c.last_message}</span>
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${c.stage === 'CONVERTED'
                                ? 'bg-[#e7fce3] text-[#008069]'
                                : c.handoff_mode === 'HUMAN_HANDOFF'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-[#f0f2f5] text-[#54656f]'
                              }`}
                          >
                            {c.stage === 'CONVERTED' ? 'PAID' : c.handoff_mode === 'HUMAN_HANDOFF' ? 'HUMAN' : 'AI'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right WhatsApp Chat Area */}
          <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#efeae2]">
            {!activePhone ? (
              <div className="flex-1 bg-[#f0f2f5] border-b-[5px] border-[#00a884] flex flex-col items-center justify-center p-10 text-center">
                <div className="w-16 h-16 rounded-full bg-[#e7fce3] text-[#00a884] flex items-center justify-center mb-4 shadow-xs">
                  <Phone className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-semibold text-[#111b21]">WhatsApp CRM &amp; Team Inbox</h3>
                <p className="text-xs text-[#667781] mt-2 max-w-md leading-relaxed">
                  Click any phone number on the left panel to open the full WhatsApp chat history, view 2-way Groq AI replies, send checkout links, or switch to Human Takeover.
                </p>
              </div>
            ) : (
              (() => {
                const activeInfo = getDisplayContact(activeThreadObj?.customer_name, activePhone);
                return (
                  <>
                    {/* Top WhatsApp Contact Header */}
                    <div className="px-4 py-2.5 bg-[#f0f2f5] border-b border-[#d1d7db] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#00a884] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {activeInfo.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#111b21] truncate tabular-nums">
                            {activeInfo.phoneText}
                            {activeInfo.subName && <span className="ml-2 text-xs font-normal text-[#54656f]">· {activeInfo.subName}</span>}
                          </div>
                          <div className="text-[11px] text-[#54656f] truncate">
                            {activeThreadObj?.campaign_name || 'AI WhatsApp Mate'} ·{' '}
                            {activeThreadObj?.handoff_mode === 'HUMAN_HANDOFF' ? 'Human Takeover' : 'AI Auto-Reply Active'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {activeThreadObj?.whatsapp_link && (
                          <button
                            type="button"
                            onClick={() => setReplyText((t) => `${t ? `${t} ` : ''}Payment Link: ${activeThreadObj.whatsapp_link}`)}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d1d7db] text-[#008069] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#e7fce3]"
                          >
                            <Link2 className="w-3.5 h-3.5" /> Insert Link
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const nextMode = activeThreadObj?.handoff_mode === 'HUMAN_HANDOFF' ? 'AI_ACTIVE' : 'HUMAN_HANDOFF';
                            await themeLabApi.setAiWaThreadHandoff(activePhone, nextMode);
                            await loadConversations();
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${activeThreadObj?.handoff_mode === 'HUMAN_HANDOFF'
                              ? 'bg-[#00a884] text-white'
                              : 'bg-white border border-[#d1d7db] text-[#111b21] hover:bg-slate-50'
                            }`}
                        >
                          {activeThreadObj?.handoff_mode === 'HUMAN_HANDOFF' ? 'Resume AI Reply' : 'Take Over (Human)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActivePhone(null)}
                          title="Close chat"
                          className="p-1.5 rounded-full text-[#54656f] hover:bg-black/5"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* WhatsApp Wallpaper Chat History */}
                    <div
                      className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5"
                      style={{
                        backgroundColor: '#efeae2',
                        backgroundImage: 'radial-gradient(rgba(17, 27, 33, 0.06) 1px, transparent 1px)',
                        backgroundSize: '18px 18px',
                      }}
                    >
                      {threadMessages.map((m) => {
                        const isInbound = m.direction === 'INBOUND';
                        return (
                          <div key={m.id} className={`flex ${isInbound ? 'justify-start' : 'justify-end'}`}>
                            <div
                              className={`max-w-[78%] px-3.5 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap shadow-sm ${isInbound
                                  ? 'bg-white text-[#111b21] rounded-xl rounded-tl-none'
                                  : 'bg-[#d9fdd3] text-[#111b21] rounded-xl rounded-tr-none'
                                }`}
                            >
                              {!isInbound && (
                                <div className="text-[10px] font-bold text-[#008069] mb-0.5">
                                  {m.sender === 'AUTO_THANKYOU'
                                    ? '✨ Auto Thank-You'
                                    : m.sender === 'HUMAN'
                                      ? '👤 Team Reply'
                                      : '🤖 AI Bot'}
                                </div>
                              )}
                              <div>{m.message_text}</div>
                              <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781]">
                                <span>{formatWaTime(m.created_at)}</span>
                                {!isInbound && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bottom WhatsApp Composer Bar */}
                    <div className="px-4 py-2.5 pr-20 lg:pr-24 bg-[#f0f2f5] border-t border-[#d1d7db] flex items-center gap-2.5">
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleSendManualReply()}
                        placeholder="Type a message on WhatsApp..."
                        className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-transparent text-xs text-[#111b21] placeholder:text-[#667781] focus:outline-none focus:border-[#00a884]"
                      />
                      <button
                        type="button"
                        disabled={sendingReply || !replyText.trim()}
                        onClick={handleSendManualReply}
                        className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#008069] disabled:opacity-50 text-white flex items-center justify-center shrink-0 shadow-xs"
                        title="Send WhatsApp Message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Agent Modal */}
      {showAgentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0f172a]">{agentForm.id ? 'Edit Bot Persona' : 'Create AI WhatsApp Bot'}</h3>
              <button type="button" onClick={() => setShowAgentModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <input value={agentForm.name} onChange={(e) => setAgentForm((f) => ({ ...f, name: e.target.value }))} placeholder="Bot Name" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
              <input value={agentForm.checkoutLink} onChange={(e) => setAgentForm((f) => ({ ...f, checkoutLink: e.target.value }))} placeholder="Checkout Link" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
              <textarea rows={3} value={agentForm.personaPrompt} onChange={(e) => setAgentForm((f) => ({ ...f, personaPrompt: e.target.value }))} placeholder="System Prompt (product answers & tone)" className="w-full p-3 rounded-xl border border-slate-200" />
              <textarea rows={3} value={agentForm.openingTemplate} onChange={(e) => setAgentForm((f) => ({ ...f, openingTemplate: e.target.value }))} placeholder="Opening Message ({{customer_name}}, {{link}})" className="w-full p-3 rounded-xl border border-slate-200" />
              <textarea rows={2} value={agentForm.thankYouTemplate} onChange={(e) => setAgentForm((f) => ({ ...f, thankYouTemplate: e.target.value }))} placeholder="Auto Thank-You Message after payment capture" className="w-full p-3 rounded-xl border border-slate-200" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAgentModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancel</button>
              <button type="button" disabled={savingAgent} onClick={handleSaveAgent} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold">Save Bot</button>
            </div>
          </div>

          {/* OUTREACH SAFETY FIREWALL / BORDER (Protects all existing showcase data) */}
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl ${wallConfig.wallEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0f172a]">
                      Outreach Safety Wall (Historical Data Protection)
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${wallConfig.wallEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                    >
                      {wallConfig.wallEnabled ? 'WALL ACTIVE · EXISTING DATA BLOCKED' : 'WALL OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-0.5">
                    Hard-blocks AI Voice Calling &amp; AI WhatsApp Mate from touching any existing showcase data. Only newly generated live rows (or numbers explicitly listed below) can be called/messaged once, then the pipeline stops cleanly.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingWall}
                onClick={() => handleSaveWall({ lockCurrentDataNow: true, wallEnabled: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                Lock Current Data Now
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3 text-xs">
                <div>
                  <label className="font-bold text-[#0f172a]">
                    Allowed Live / Test Phone Numbers (Comma or new-line separated)
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">
                    Enter the 10-digit numbers you want AI Calling &amp; AI WhatsApp Mate to work on. All other existing DB rows stay strictly blocked.
                  </p>
                  <textarea
                    rows={3}
                    value={allowedPhonesText}
                    onChange={(e) => setAllowedPhonesText(e.target.value)}
                    placeholder="e.g., 7217697876, 9810012345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.wallEnabled}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, wallEnabled: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Block Existing Data</div>
                      <div className="text-[10.5px] text-[#64748b]">Protects all rows before cutoff</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.strictAllowlistOnly}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, strictAllowlistOnly: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Whitelist Numbers Only</div>
                      <div className="text-[10.5px] text-[#64748b]">Only listed numbers allowed</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoCallNewRows}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoCallNewRows: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto Call New Row</div>
                      <div className="text-[10.5px] text-[#64748b]">1-shot AI Voice call on arrival</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoWaAfterCall}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoWaAfterCall: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto WA After Call</div>
                      <div className="text-[10.5px] text-[#64748b]">Send WA if unconverted post-call</div>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-purple-200/70 bg-purple-50/40">
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI Calling Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.callDelayMinutes ?? 4.5}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, callDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI WhatsApp Follow-Up Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.waDelayMinutes ?? 10}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, waDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingWall}
                    onClick={() => handleSaveWall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold"
                  >
                    {savingWall && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Wall &amp; Allowed Numbers
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-3">
                  <div className="font-bold text-[#1e1b4b]">
                    Trigger Live Row Pipeline (1-Shot Call → Unconverted → AI WhatsApp → Idle)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={testRowForm.customerName}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, customerName: e.target.value }))}
                      placeholder="Customer Name"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      value={testRowForm.phone}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="10-digit Phone"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                    <input
                      value={testRowForm.amountInr}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, amountInr: e.target.value }))}
                      placeholder="Amount ₹"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={testingRow}
                      onClick={handleTriggerLiveRowTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {testingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Run Live Row (Call + WA)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-[#0f172a] flex items-center justify-between">
                    <span>Recent 1-Shot Live Executions</span>
                    <span className="text-[10.5px] font-medium text-[#64748b]">{wallExecutions.length} logged</span>
                  </div>
                  {wallExecutions.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#64748b]">
                      Idle — waiting for a new live row or an allowed test number.
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                      {wallExecutions.slice(0, 8).map((ex: any) => (
                        <div key={ex.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div>
                            <div className="font-bold text-[#0f172a]">{ex.customerName || 'Lead'} · {ex.phoneKey}</div>
                            {ex.lastError && <div className="text-[10px] text-rose-600 truncate max-w-[220px]">{ex.lastError}</div>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#6d28d9] font-semibold">
                              Call: {ex.callStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              WA: {ex.waStatus}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KB Modal */}
      {showKbModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0f172a]">Add Product / Objection Knowledge</h3>
              <button type="button" onClick={() => setShowKbModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <select value={kbForm.category} onChange={(e) => setKbForm((f) => ({ ...f, category: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-200">
              {['General', 'Pricing', 'Services', 'Objections', 'FAQ'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input value={kbForm.title} onChange={(e) => setKbForm((f) => ({ ...f, title: e.target.value }))} placeholder="Question or Topic Title" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <textarea rows={4} value={kbForm.content} onChange={(e) => setKbForm((f) => ({ ...f, content: e.target.value }))} placeholder="Exact factual answer AI will cite in WhatsApp chat..." className="w-full p-3 rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowKbModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button type="button" onClick={handleSaveKb} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">Save Knowledge</button>
            </div>
          </div>

          {/* OUTREACH SAFETY FIREWALL / BORDER (Protects all existing showcase data) */}
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl ${wallConfig.wallEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0f172a]">
                      Outreach Safety Wall (Historical Data Protection)
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${wallConfig.wallEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                    >
                      {wallConfig.wallEnabled ? 'WALL ACTIVE · EXISTING DATA BLOCKED' : 'WALL OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-0.5">
                    Hard-blocks AI Voice Calling &amp; AI WhatsApp Mate from touching any existing showcase data. Only newly generated live rows (or numbers explicitly listed below) can be called/messaged once, then the pipeline stops cleanly.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingWall}
                onClick={() => handleSaveWall({ lockCurrentDataNow: true, wallEnabled: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                Lock Current Data Now
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3 text-xs">
                <div>
                  <label className="font-bold text-[#0f172a]">
                    Allowed Live / Test Phone Numbers (Comma or new-line separated)
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">
                    Enter the 10-digit numbers you want AI Calling &amp; AI WhatsApp Mate to work on. All other existing DB rows stay strictly blocked.
                  </p>
                  <textarea
                    rows={3}
                    value={allowedPhonesText}
                    onChange={(e) => setAllowedPhonesText(e.target.value)}
                    placeholder="e.g., 7217697876, 9810012345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.wallEnabled}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, wallEnabled: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Block Existing Data</div>
                      <div className="text-[10.5px] text-[#64748b]">Protects all rows before cutoff</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.strictAllowlistOnly}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, strictAllowlistOnly: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Whitelist Numbers Only</div>
                      <div className="text-[10.5px] text-[#64748b]">Only listed numbers allowed</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoCallNewRows}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoCallNewRows: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto Call New Row</div>
                      <div className="text-[10.5px] text-[#64748b]">1-shot AI Voice call on arrival</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoWaAfterCall}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoWaAfterCall: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto WA After Call</div>
                      <div className="text-[10.5px] text-[#64748b]">Send WA if unconverted post-call</div>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-purple-200/70 bg-purple-50/40">
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI Calling Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.callDelayMinutes ?? 4.5}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, callDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI WhatsApp Follow-Up Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.waDelayMinutes ?? 10}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, waDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingWall}
                    onClick={() => handleSaveWall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold"
                  >
                    {savingWall && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Wall &amp; Allowed Numbers
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-3">
                  <div className="font-bold text-[#1e1b4b]">
                    Trigger Live Row Pipeline (1-Shot Call → Unconverted → AI WhatsApp → Idle)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={testRowForm.customerName}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, customerName: e.target.value }))}
                      placeholder="Customer Name"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      value={testRowForm.phone}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="10-digit Phone"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                    <input
                      value={testRowForm.amountInr}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, amountInr: e.target.value }))}
                      placeholder="Amount ₹"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={testingRow}
                      onClick={handleTriggerLiveRowTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {testingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Run Live Row (Call + WA)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-[#0f172a] flex items-center justify-between">
                    <span>Recent 1-Shot Live Executions</span>
                    <span className="text-[10.5px] font-medium text-[#64748b]">{wallExecutions.length} logged</span>
                  </div>
                  {wallExecutions.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#64748b]">
                      Idle — waiting for a new live row or an allowed test number.
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                      {wallExecutions.slice(0, 8).map((ex: any) => (
                        <div key={ex.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div>
                            <div className="font-bold text-[#0f172a]">{ex.customerName || 'Lead'} · {ex.phoneKey}</div>
                            {ex.lastError && <div className="text-[10px] text-rose-600 truncate max-w-[220px]">{ex.lastError}</div>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#6d28d9] font-semibold">
                              Call: {ex.callStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              WA: {ex.waStatus}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rule Modal */}
      {showRuleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0f172a]">Create WhatsApp Automation Rule</h3>
              <button type="button" onClick={() => setShowRuleModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <input value={ruleForm.name} onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))} placeholder="Rule Name" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <div className="grid grid-cols-2 gap-3">
              <select value={ruleForm.triggerType} onChange={(e) => setRuleForm((f) => ({ ...f, triggerType: e.target.value }))} className="px-3 py-2 rounded-xl border border-slate-200">
                <option value="KEYWORD">Customer Keyword Match</option>
                <option value="PAYMENT_CAPTURED">Razorpay Payment Captured</option>
              </select>
              <select value={ruleForm.actionType} onChange={(e) => setRuleForm((f) => ({ ...f, actionType: e.target.value }))} className="px-3 py-2 rounded-xl border border-slate-200">
                <option value="SEND_LINK">Send Checkout Link</option>
                <option value="HUMAN_HANDOFF">Pause AI · Human Handoff</option>
                <option value="SEND_THANKYOU">Send Thank-You Message</option>
              </select>
            </div>
            <input value={ruleForm.triggerKeywords} onChange={(e) => setRuleForm((f) => ({ ...f, triggerKeywords: e.target.value }))} placeholder="Comma-separated keywords (e.g., link,pay,bhejo)" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <textarea rows={3} value={ruleForm.actionTemplate} onChange={(e) => setRuleForm((f) => ({ ...f, actionTemplate: e.target.value }))} placeholder="Reply message when triggered" className="w-full p-3 rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowRuleModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button type="button" onClick={handleSaveRule} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">Save Rule</button>
            </div>
          </div>

          {/* OUTREACH SAFETY FIREWALL / BORDER (Protects all existing showcase data) */}
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl ${wallConfig.wallEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0f172a]">
                      Outreach Safety Wall (Historical Data Protection)
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${wallConfig.wallEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                    >
                      {wallConfig.wallEnabled ? 'WALL ACTIVE · EXISTING DATA BLOCKED' : 'WALL OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-0.5">
                    Hard-blocks AI Voice Calling &amp; AI WhatsApp Mate from touching any existing showcase data. Only newly generated live rows (or numbers explicitly listed below) can be called/messaged once, then the pipeline stops cleanly.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingWall}
                onClick={() => handleSaveWall({ lockCurrentDataNow: true, wallEnabled: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                Lock Current Data Now
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3 text-xs">
                <div>
                  <label className="font-bold text-[#0f172a]">
                    Allowed Live / Test Phone Numbers (Comma or new-line separated)
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">
                    Enter the 10-digit numbers you want AI Calling &amp; AI WhatsApp Mate to work on. All other existing DB rows stay strictly blocked.
                  </p>
                  <textarea
                    rows={3}
                    value={allowedPhonesText}
                    onChange={(e) => setAllowedPhonesText(e.target.value)}
                    placeholder="e.g., 7217697876, 9810012345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.wallEnabled}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, wallEnabled: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Block Existing Data</div>
                      <div className="text-[10.5px] text-[#64748b]">Protects all rows before cutoff</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.strictAllowlistOnly}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, strictAllowlistOnly: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Whitelist Numbers Only</div>
                      <div className="text-[10.5px] text-[#64748b]">Only listed numbers allowed</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoCallNewRows}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoCallNewRows: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#6d28d9]"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto Call New Row</div>
                      <div className="text-[10.5px] text-[#64748b]">1-shot AI Voice call on arrival</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wallConfig.autoWaAfterCall}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, autoWaAfterCall: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-[#0f172a]">Auto WA After Call</div>
                      <div className="text-[10.5px] text-[#64748b]">Send WA if unconverted post-call</div>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-purple-200/70 bg-purple-50/40">
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI Calling Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.callDelayMinutes ?? 4.5}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, callDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#0f172a] block mb-1">
                      AI WhatsApp Follow-Up Delay (Minutes)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="1440"
                      value={wallConfig.waDelayMinutes ?? 10}
                      onChange={(e) => setWallConfig((w: any) => ({ ...w, waDelayMinutes: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingWall}
                    onClick={() => handleSaveWall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold"
                  >
                    {savingWall && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Wall &amp; Allowed Numbers
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-3">
                  <div className="font-bold text-[#1e1b4b]">
                    Trigger Live Row Pipeline (1-Shot Call → Unconverted → AI WhatsApp → Idle)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={testRowForm.customerName}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, customerName: e.target.value }))}
                      placeholder="Customer Name"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      value={testRowForm.phone}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="10-digit Phone"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                    <input
                      value={testRowForm.amountInr}
                      onChange={(e) => setTestRowForm((f) => ({ ...f, amountInr: e.target.value }))}
                      placeholder="Amount ₹"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={testingRow}
                      onClick={handleTriggerLiveRowTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {testingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Run Live Row (Call + WA)
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-[#0f172a] flex items-center justify-between">
                    <span>Recent 1-Shot Live Executions</span>
                    <span className="text-[10.5px] font-medium text-[#64748b]">{wallExecutions.length} logged</span>
                  </div>
                  {wallExecutions.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#64748b]">
                      Idle — waiting for a new live row or an allowed test number.
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                      {wallExecutions.slice(0, 8).map((ex: any) => (
                        <div key={ex.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div>
                            <div className="font-bold text-[#0f172a]">{ex.customerName || 'Lead'} · {ex.phoneKey}</div>
                            {ex.lastError && <div className="text-[10px] text-rose-600 truncate max-w-[220px]">{ex.lastError}</div>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#6d28d9] font-semibold">
                              Call: {ex.callStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              WA: {ex.waStatus}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
