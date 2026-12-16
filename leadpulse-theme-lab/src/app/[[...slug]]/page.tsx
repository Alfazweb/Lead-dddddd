'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp, resolveActiveDateRange } from '../../context/AppContext';
import { Sidebar } from '../../components/layout/Sidebar';
import { TopHeader } from '../../components/layout/TopHeader';
import { AnalyticsPerspectiveBar } from '../../components/dashboard/AnalyticsPerspectiveBar';
import { RevenuePerformanceCard } from '../../components/dashboard/RevenuePerformanceCard';
import { CheckoutConversionFunnelCard } from '../../components/dashboard/CheckoutConversionFunnelCard';
import { CheckoutCohortExplorerModal, CohortStageKey } from '../../components/dashboard/CheckoutCohortExplorerModal';
import { FunnelCard } from '../../components/dashboard/FunnelCard';
import { PaymentDistributionCard } from '../../components/dashboard/PaymentDistributionCard';
import { MiniBarChart, MiniBarDetail } from '../../components/dashboard/MiniBarChart';
import { TopMetaCampaignsCard } from '../../components/dashboard/TopMetaCampaignsCard';
import { LandingFunnelEfficiencyCard } from '../../components/dashboard/LandingFunnelEfficiencyCard';
import { JourneyDetailDrawer } from '../../components/journeys/JourneyDetailDrawer';
import { DedicatedModuleView } from '../../components/modules/DedicatedModuleView';
import { MarketingView } from '../../components/modules/marketing/MarketingView';
import { RazorpayPaymentsView } from '../../components/modules/razorpay/RazorpayPaymentsView';
import { CustomerDetailModal } from '../../components/modules/customers/CustomerDetailModal';
import { CampaignOverviewModal } from '../../components/modals/CampaignOverviewModal';
import { MetaVideoPlayerModal, PlayableAdSummary } from '../../components/modals/MetaVideoPlayerModal';
import { MasterGatewayPortal } from '../../components/modules/gateway/MasterGatewayPortal';
import { FloatingGroqCopilot } from '../../components/copilot/FloatingGroqCopilot';
import { EnterpriseDateRangePicker } from '../../components/ui/EnterpriseDateRangePicker';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { ScrollAnchoredCanvas } from '../../components/annotation/ScrollAnchoredCanvas';
import { FloatingKalamDock } from '../../components/annotation/FloatingKalamDock';
import { AvengersRadialHud } from '../../components/annotation/AvengersRadialHud';
import { useAnnotation } from '../../context/AnnotationContext';
import { apiClient, themeLabApi } from '../../lib/api';
import {
  buildPathForModule,
  buildPathForStage,
  getPageTitleForModule,
  getPageTitleForStage,
  parseRouteUrl,
  scrollMainCanvasToTop,
  syncBrowserUrl,
} from '../../lib/routeSync';
import {
  NavigationModule,
  FunnelData,
  PaymentDistributionData,
  RevenueDailyPoint,
  CustomerJourneyItem,
  JourneySummary,
} from '../../lib/types';
import {
  ArrowRight,
  TrendingUp,
  Globe,
  Users,
  Sparkles,
  CheckCircle2,
  XCircle,
  BarChart2,
  Bot,
  Eye,
  IndianRupee,
  Target,
} from 'lucide-react';

const ZERO_SUMMARY: JourneySummary = {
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

export default function ThemeLabDashboardPage() {
  const {
    appStage,
    setAppStage,
    authUser,
    isSessionRestoring,
    selectedCompany,
    selectedVertical,
    selectedCategories,
    enterCategoryWorkflow,
    perspectiveTab,
    setPerspectiveTab,
    dateRange,
    setDateRange,
    customDateRange,
    setCustomDateRange,
    globalSearch,
    setGlobalSearch,
    activeModule: contextActiveModule,
    setActiveModule: contextSetActiveModule,
  } = useApp();
  const { isAnnotating, interactionMode, isScreenFrozen } = useAnnotation();

  const [activeModule, setActiveModuleState] = useState<NavigationModule>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isLiveMode, setIsLiveMode] = useState<boolean>(true);
  const [statusQuickFilter, setStatusQuickFilter] = useState<'ALL' | 'CAPTURED' | 'FAILED'>('ALL');
  const [journeys, setJourneys] = useState<CustomerJourneyItem[]>([]);
  const [summary, setSummary] = useState<JourneySummary>(ZERO_SUMMARY);
  const [dailyTrend, setDailyTrend] = useState<
    Array<{
      date: string;
      captured_revenue: number;
      net_revenue?: number;
      failed_amount?: number;
      refund_amount: number;
      meta_spend: number;
      impressions: number;
      clicks: number;
    }>
  >([]);
  const [hourlyTrend, setHourlyTrend] = useState<
    Array<{
      date: string;
      hour: number;
      captured_revenue: number;
      net_revenue?: number;
      failed_amount?: number;
      refund_amount?: number;
      meta_spend?: number;
    }>
  >([]);
  const [analyticsSnapshot, setAnalyticsSnapshot] = useState<any>(null);
  const [selectedJourney, setSelectedJourney] = useState<CustomerJourneyItem | null>(null);
  const [cohortModalStage, setCohortModalStage] = useState<CohortStageKey | null>(null);
  const [selectedMetaCampaign, setSelectedMetaCampaign] = useState<{ campaign_id: string; campaign_name?: string } | null>(null);
  const [selectedVideoAd, setSelectedVideoAd] = useState<PlayableAdSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasBackendError, setHasBackendError] = useState<boolean>(false);

  const computeDashboardPath = useCallback((mod: NavigationModule, tab: 'ALL' | 'META' | 'RAZORPAY') => {
    if (mod === 'dashboard') {
      if (tab === 'META') return '/dashboard/meta-intelligence';
      if (tab === 'RAZORPAY') return '/dashboard/razorpay-settlements';
      return '/dashboard';
    }
    return buildPathForModule(mod);
  }, []);

  // Restore exact module & stage from browser URL on mount + support Browser Back/Forward (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyFromLocation = (isPopState = false) => {
      const parsed = parseRouteUrl(window.location.pathname, window.location.search);
      if (isPopState && authUser) {
        if (parsed.stage === 'COMPANY_SELECT') {
          setAppStage('COMPANY_SELECT');
          document.title = getPageTitleForStage('COMPANY_SELECT');
          return;
        }
        if (parsed.stage === 'CATEGORY_SELECT') {
          setAppStage('CATEGORY_SELECT');
          document.title = getPageTitleForStage('CATEGORY_SELECT');
          return;
        }
        if (parsed.stage === 'PORTAL') {
          setAppStage('PORTAL');
        }
      }
      setActiveModuleState(parsed.module);
      if (contextSetActiveModule) {
        contextSetActiveModule(parsed.module as any);
      }
      if (parsed.perspectiveTab) {
        setPerspectiveTab(parsed.perspectiveTab);
      } else if (parsed.module === 'dashboard') {
        setPerspectiveTab('ALL');
      }
      if (parsed.stage === 'PORTAL') {
        document.title = getPageTitleForModule(parsed.module, parsed.subSegment);
      }
    };

    applyFromLocation(false);
    const onPop = () => {
      applyFromLocation(true);
      scrollMainCanvasToTop();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [authUser, setAppStage]);

  // Sync browser URL cleanly across LOGIN (/login), COMPANY_SELECT (/select-company), CATEGORY_SELECT (/select-category), and PORTAL (/dashboard/...)
  useEffect(() => {
    if (typeof window === 'undefined' || isSessionRestoring) return;

    if (appStage === 'LOGIN') {
      syncBrowserUrl(buildPathForStage('LOGIN'), {
        replace: true,
        title: getPageTitleForStage('LOGIN'),
      });
      return;
    }

    if (appStage === 'COMPANY_SELECT') {
      syncBrowserUrl(buildPathForStage('COMPANY_SELECT'), {
        replace: window.location.pathname === '/login' || window.location.pathname === '/',
        title: getPageTitleForStage('COMPANY_SELECT'),
      });
      return;
    }

    if (appStage === 'CATEGORY_SELECT') {
      syncBrowserUrl(buildPathForStage('CATEGORY_SELECT'), {
        title: getPageTitleForStage('CATEGORY_SELECT'),
        query: {
          company: selectedCompany && selectedCompany !== 'ALL' ? selectedCompany.toLowerCase() : null,
        },
      });
      return;
    }

    const currentParsed = parseRouteUrl(window.location.pathname, window.location.search);
    const keepSub =
      currentParsed.stage === 'PORTAL' && currentParsed.module === activeModule && currentParsed.subSegment
        ? currentParsed.subSegment
        : undefined;
    const targetPath =
      activeModule === 'dashboard'
        ? computeDashboardPath('dashboard', perspectiveTab)
        : buildPathForModule(activeModule, keepSub);

    const query: Record<string, string | null> | undefined =
      activeModule === 'dashboard'
        ? {
            campaign: selectedMetaCampaign?.campaign_id || null,
            video: selectedVideoAd?.ad_id || null,
            journey: selectedJourney?.unique_customer_id || null,
          }
        : undefined;

    if (currentParsed.stage === 'PORTAL' && activeModule !== 'dashboard' && currentParsed.module === activeModule) {
      document.title = getPageTitleForModule(activeModule, keepSub);
      return;
    }

    const shouldReplace = window.location.pathname === '/' || currentParsed.stage === 'LOGIN';
    syncBrowserUrl(targetPath, {
      replace: shouldReplace,
      title: getPageTitleForModule(activeModule, keepSub),
      query,
    });
  }, [
    isSessionRestoring,
    appStage,
    selectedCompany,
    activeModule,
    perspectiveTab,
    selectedMetaCampaign,
    selectedVideoAd,
    selectedJourney,
    computeDashboardPath,
  ]);

  useEffect(() => {
    if (contextActiveModule) {
      const normalized: NavigationModule =
        (contextActiveModule as any) === 'overview' ? 'dashboard' : (contextActiveModule as NavigationModule);
      setActiveModuleState((prev) => (prev === normalized ? prev : normalized));
    }
  }, [contextActiveModule]);

  const setActiveModule = (mod: NavigationModule) => {
    setActiveModuleState(mod);
    if (contextSetActiveModule) {
      contextSetActiveModule(mod as any);
    }
    scrollMainCanvasToTop();
    if (typeof window !== 'undefined' && appStage === 'PORTAL') {
      const targetPath = computeDashboardPath(mod, mod === 'dashboard' ? perspectiveTab : 'ALL');
      syncBrowserUrl(targetPath, { title: getPageTitleForModule(mod) });
    }
  };

  const loadExecutiveDashboard = useCallback(async () => {
    apiClient.setWorkspaceScope(selectedCompany, selectedVertical, selectedCategories);
    setHasBackendError(false);
    if (journeys.length === 0) {
      setIsLoading(true);
    }
    try {
      const { startDate, endDate } = resolveActiveDateRange(dateRange, customDateRange);
      const [jRes, aRes] = await Promise.all([
        themeLabApi.getJourneys({
          limit: 10,
          finalStatus: statusQuickFilter !== 'ALL' ? statusQuickFilter : undefined,
          search: globalSearch || undefined,
          excludeTests: true,
          startDate,
          endDate,
        }),
        themeLabApi
          .getJourneyAnalytics({
            excludeTests: true,
            startDate,
            endDate,
          })
          .catch(() => null),
      ]);

      setJourneys(Array.isArray(jRes?.data) ? jRes.data : []);
      setSummary(jRes?.summary || ZERO_SUMMARY);
      setDailyTrend(Array.isArray(jRes?.dailyTrend) ? jRes.dailyTrend : []);
      setHourlyTrend(Array.isArray(jRes?.hourlyTrend) ? jRes.hourlyTrend : []);
      setAnalyticsSnapshot(aRes || null);
      themeLabApi.prefetchCoreModules();
    } catch {
      setHasBackendError(true);
      setJourneys([]);
      setSummary(ZERO_SUMMARY);
      setDailyTrend([]);
      setHourlyTrend([]);
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, customDateRange, statusQuickFilter, globalSearch, selectedCompany, selectedVertical, selectedCategories]);

  useEffect(() => {
    if (appStage === 'PORTAL' && activeModule === 'dashboard') {
      loadExecutiveDashboard();
    }
  }, [appStage, activeModule, loadExecutiveDashboard]);

  const liveFunnel: FunnelData = useMemo(() => {
    const total = Number(summary.totalJourneys || 0);
    const captured = Number(summary.capturedJourneys || 0);
    const rate = total > 0 ? Number(((captured / total) * 100).toFixed(1)) : 0;
    return {
      totalLeads: total,
      ordersCreated: total,
      paymentsCaptured: captured,
      leadToOrderRate: total > 0 ? 100 : 0,
      orderToPaymentRate: rate,
      leadToPaymentRate: rate,
    };
  }, [summary]);

  const liveDistribution: PaymentDistributionData = useMemo(() => {
    const total = Number(summary.totalJourneys || 0);
    const captured = Number(summary.capturedJourneys || 0);
    const failedOnly = Number(summary.failedOnlyJourneys || 0);
    const refunded = Number(summary.refundedJourneys || 0);
    return {
      totalPayments: total,
      capturedCount: captured,
      capturedRate: total > 0 ? Number(((captured / total) * 100).toFixed(1)) : 0,
      failedCount: failedOnly,
      failedRate: total > 0 ? Number(((failedOnly / total) * 100).toFixed(1)) : 0,
      refundedCount: refunded,
      refundedRate: total > 0 ? Number(((refunded / total) * 100).toFixed(1)) : 0,
    };
  }, [summary, journeys]);

  const revenuePoints: RevenueDailyPoint[] = useMemo(() => {
    const { startDate, endDate } = resolveActiveDateRange(dateRange, customDateRange);
    const isSingleDay = Boolean(startDate && endDate && startDate === endDate);
    if (isSingleDay && hourlyTrend.length > 1) {
      const fmtHr = (hr: number) => {
        if (hr === 0) return '12 AM';
        if (hr < 12) return `${hr} AM`;
        if (hr === 12) return '12 PM';
        return `${hr - 12} PM`;
      };
      const baseDateLabel = new Date(`${startDate}T00:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      return hourlyTrend.map((h) => {
        const hr = Number(h.hour || 0);
        const startSlot = fmtHr(hr);
        const endSlot = fmtHr((hr + 1) % 24);
        return {
          date: h.date || startDate || '',
          dayLabel: startSlot,
          tooltipLabel: `${baseDateLabel} • ${startSlot} – ${endSlot}`,
          isHourly: true,
          capturedRevenue: Number(h.captured_revenue || 0),
          refundAmount: Number(h.refund_amount || 0),
          netRevenue: Number(h.net_revenue || 0),
          failedAmount: Number(h.failed_amount || 0),
          metaSpend: Number(h.meta_spend || 0),
        };
      });
    }
    return dailyTrend.map((d) => ({
      date: d.date,
      dayLabel: new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      }),
      capturedRevenue: Number(d.captured_revenue || 0),
      refundAmount: Number(d.refund_amount || 0),
      netRevenue:
        d.net_revenue !== undefined
          ? Number(d.net_revenue || 0)
          : Math.max(0, Number(d.captured_revenue || 0) - Number(d.refund_amount || 0)),
      failedAmount: Number(d.failed_amount || 0),
      metaSpend: Number(d.meta_spend || 0),
    }));
  }, [dailyTrend, hourlyTrend, dateRange, customDateRange]);

  const buildMiniSeries = (
    rawVals: Array<{ label: string; value: number }>,
    unit: 'inr' | 'count',
  ): { bars: number[]; details: MiniBarDetail[] } => {
    const padded = rawVals.length > 0 ? rawVals.slice(-4) : [
      { label: 'P1', value: 0 },
      { label: 'P2', value: 0 },
      { label: 'P3', value: 0 },
      { label: 'P4', value: 0 },
    ];
    const maxV = Math.max(1, ...padded.map((x) => x.value));
    const bars = padded.map((x) => Math.max(16, Math.round((x.value / maxV) * 92)));
    const details: MiniBarDetail[] = padded.map((x, idx) => ({
      period: x.label,
      value: unit === 'inr' ? `₹${Math.round(x.value).toLocaleString('en-IN')}` : x.value.toLocaleString('en-IN'),
      height: bars[idx],
    }));
    return { bars, details };
  };

  const weeklyBuckets = useMemo(() => {
    const chunks = [
      { label: 'Nov 01–07', rev: 0, spend: 0, fail: 0 },
      { label: 'Nov 08–15', rev: 0, spend: 0, fail: 0 },
      { label: 'Nov 16–23', rev: 0, spend: 0, fail: 0 },
      { label: 'Nov 24–30', rev: 0, spend: 0, fail: 0 },
    ];
    for (const d of dailyTrend) {
      const day = parseInt(String(d.date).slice(8, 10), 10) || 1;
      const idx = day <= 7 ? 0 : day <= 15 ? 1 : day <= 23 ? 2 : 3;
      chunks[idx].rev += Number(d.captured_revenue || 0);
      chunks[idx].spend += Number(d.meta_spend || 0);
      chunks[idx].fail += Number(d.failed_amount || 0);
    }
    return chunks;
  }, [dailyTrend]);

  const revMini = useMemo(
    () => buildMiniSeries(weeklyBuckets.map((c) => ({ label: c.label, value: c.rev })), 'inr'),
    [weeklyBuckets],
  );
  const spendMini = useMemo(
    () => buildMiniSeries(weeklyBuckets.map((c) => ({ label: c.label, value: c.spend })), 'inr'),
    [weeklyBuckets],
  );
  const convMini = useMemo(
    () =>
      buildMiniSeries(
        [
          { label: 'Total Checkouts', value: Number(summary.totalJourneys || 0) },
          { label: 'Paid Buyers', value: Number(summary.capturedJourneys || 0) },
          { label: 'Recovered', value: Number(summary.recoveredJourneys || 0) },
          { label: 'Upgraded', value: Number(summary.upgradedJourneys || 0) },
        ],
        'count',
      ),
    [summary],
  );
  const failMini = useMemo(
    () => buildMiniSeries(weeklyBuckets.map((c) => ({ label: c.label, value: c.fail })), 'inr'),
    [weeklyBuckets],
  );

  const derivedChartPreset: 'MTD' | 'YTD' | '6M' | 'Custom' = useMemo(() => {
    if (dateRange === 'THIS_MONTH' || customDateRange?.label === 'Nov 2026') return 'MTD';
    if (dateRange === 'ALL_TIME' || (dateRange === 'CUSTOM' && customDateRange?.label === 'YTD 2026')) return 'YTD';
    if (dateRange === 'CUSTOM' && customDateRange?.label === 'Last 6M') return '6M';
    return 'Custom';
  }, [dateRange, customDateRange]);

  const activeDateBadgeLabel = useMemo(() => {
    if (dateRange === 'ALL_TIME') return 'All Time';
    if (dateRange === 'TODAY') return 'Today';
    if (dateRange === 'YESTERDAY') return 'Yesterday';
    if (dateRange === 'THIS_MONTH') return 'Nov 2026';
    if (customDateRange?.label) return customDateRange.label;
    return String(dateRange || 'All Time').replace(/_/g, ' ');
  }, [dateRange, customDateRange]);

  const handleRevenuePresetChange = (preset: 'MTD' | 'YTD' | '6M' | 'Custom') => {
    if (preset === 'MTD') {
      setDateRange('THIS_MONTH');
      setCustomDateRange({ startDate: '2026-11-01', endDate: '2026-11-30', label: 'Nov 2026' });
    } else if (preset === 'YTD') {
      setDateRange('CUSTOM');
      setCustomDateRange({ startDate: '2026-01-01', endDate: '2026-12-31', label: 'YTD 2026' });
    } else if (preset === '6M') {
      setDateRange('CUSTOM');
      setCustomDateRange({ startDate: '2026-06-01', endDate: '2026-11-30', label: 'Last 6M' });
    }
  };

  const handleSelectDate = (dateStr: string) => {
    const cleanDate = dateStr.slice(0, 10);
    if (
      dateRange === 'CUSTOM' &&
      customDateRange?.startDate === cleanDate &&
      customDateRange?.endDate === cleanDate
    ) {
      setCustomDateRange(null);
      setDateRange('ALL_TIME');
    } else {
      const pretty = new Date(`${cleanDate}T00:00:00`).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      });
      setCustomDateRange({ startDate: cleanDate, endDate: cleanDate, label: pretty });
      setDateRange('CUSTOM');
    }
  };

  const kpis = analyticsSnapshot?.kpis;
  const topCampaigns: any[] = Array.isArray(analyticsSnapshot?.campaigns)
    ? analyticsSnapshot.campaigns
    : [];
  const topFunnels: any[] = Array.isArray(analyticsSnapshot?.funnels)
    ? analyticsSnapshot.funnels.slice(0, 5)
    : [];
  const recentJourneys = journeys.slice(0, 8);

  const grossRev = Number(summary.grossRevenueInr || 0);
  const totalJ = Number(summary.totalJourneys || 0);
  const capturedJ = Number(summary.capturedJourneys || 0);
  const convRate = totalJ > 0 ? ((capturedJ / totalJ) * 100).toFixed(1) : '0.0';

  if (appStage !== 'PORTAL') {
    return <MasterGatewayPortal />;
  }

  apiClient.setWorkspaceScope(selectedCompany, selectedVertical, selectedCategories);
  const isWorkspaceWithLiveData = apiClient.isWorkspaceActiveWithData();

  return (
    <div className="flex flex-col h-screen bg-[#f8fafc] overflow-hidden animate-page-slide">
      {/* Row 1: Locked Full-Width Unified Top Bar (Merged Brand + Workspace Controls) */}
      <TopHeader
        searchQuery={globalSearch}
        onSearchChange={setGlobalSearch}
        onSelectJourney={(j) => setSelectedJourney(j)}
        isLiveMode={isLiveMode}
        onToggleLiveMode={() => setIsLiveMode(!isLiveMode)}
        liveRecordsCount={journeys.length}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
        onBrandClick={() => {
          setActiveModule('dashboard');
          setPerspectiveTab('ALL');
        }}
        title={
          activeModule === 'dashboard'
            ? 'Dashboard'
            : activeModule.charAt(0).toUpperCase() + activeModule.slice(1).replace('-', ' ')
        }
      />

      {/* Row 2: Independent Scrollable Sidebar & Main Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Fixed-Slot Sidebar (Independent Vertical Scroll) */}
        <Sidebar
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          collapsed={isSidebarCollapsed}
        />

        {/* Right Content Canvas (Independent Vertical Scroll — Header & Sidebar Stay Locked) */}
        <div
          id="leadpulse-main-scroll"
          className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden relative sidebar-scrollbar"
        >
          <main
            className={`relative min-h-full p-5 sm:p-6 w-full min-w-0 mx-auto transition-all duration-200 ${
              isSidebarCollapsed ? 'max-w-[1680px]' : 'max-w-[1440px]'
            }`}
          >
          <div
            className={`space-y-5 ${
              isAnnotating && (interactionMode === 'DRAW' || isScreenFrozen)
                ? 'pointer-events-none select-none'
                : ''
            }`}
          >
          {!isWorkspaceWithLiveData && (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400 shrink-0" />
                <span className="text-[#334155] font-medium">
                  Isolated Workspace: <strong className="text-[#0f172a]">{selectedCompany} · {selectedVertical}</strong> — Currently awaiting live Meta Ads &amp; Razorpay data sync (all KPIs set to <strong className="text-[#0f172a]">0</strong>).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAppStage('CATEGORY_SELECT')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0f172a] hover:bg-slate-100"
                >
                  Choose Category
                </button>
                <button
                  type="button"
                  onClick={() => enterCategoryWorkflow('GLOBALINCH', 'VASTU_REPORT')}
                  className="px-3.5 py-1.5 rounded-xl bg-[#6d28d9] text-white text-xs font-semibold hover:bg-[#5b21b6]"
                >
                  Switch to GlobalInch · Vastu Wheel Report (Live)
                </button>
              </div>
            </div>
          )}

          {activeModule === 'dashboard' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 relative z-40">
                <AnalyticsPerspectiveBar />
                <div className="bg-white rounded-2xl p-2 border border-[#eef0f6] shadow-theme-card flex items-center gap-2.5 shrink-0">
                  <span className="hidden sm:inline-block pl-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#64748b]">
                    Period
                  </span>
                  <EnterpriseDateRangePicker align="right" />
                </div>
              </div>

              {perspectiveTab === 'ALL' && (
                <>
                  {/* Single Crisp 4-Card Executive KPI Strip with Original MiniBarCharts */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 relative z-20">
                    <div
                      onMouseEnter={() => themeLabApi.prefetchModule('razorpay')}
                      onClick={() => setActiveModule('razorpay')}
                      title="Open Razorpay Financial Gateway Ledger"
                      className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-emerald-300/80 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                          <IndianRupee className="w-4 h-4 text-emerald-600" />
                          <span>Gross Captured Revenue</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-3.5">
                        <div className="min-w-0">
                          <div className="text-[26px] xl:text-[29px] font-bold tracking-tight text-[#1e1b4b] tabular-nums leading-none whitespace-nowrap">
                            <AnimatedNumber
                              prefix="₹"
                              value={Math.round(grossRev)}
                              shrinkLastDigitsThreshold={1000000}
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={320000}
                            />
                          </div>
                          <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 tabular-nums whitespace-nowrap">
                            <AnimatedNumber
                              prefix="Net ₹"
                              value={Math.round(summary.netRevenueInr || 0)}
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={300000}
                            />
                          </div>
                        </div>
                        <MiniBarChart bars={revMini.bars} details={revMini.details} variant="green" />
                      </div>
                    </div>

                    <div
                      onMouseEnter={() => themeLabApi.prefetchModule('meta-ads')}
                      onClick={() => setActiveModule('meta-ads')}
                      title="Open Meta Video Ads & ROAS Intelligence"
                      className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-violet-300/80 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                          <Target className="w-4 h-4 text-violet-600" />
                          <span>Meta Ad Spend &amp; ROAS</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-3.5">
                        <div className="min-w-0">
                          <div className="text-[26px] xl:text-[29px] font-bold tracking-tight text-[#1e1b4b] tabular-nums leading-none whitespace-nowrap">
                            <AnimatedNumber
                              prefix="₹"
                              value={Math.round(kpis?.metaSpendInr || summary.totalMetaSpendInr || 0)}
                              shrinkLastDigitsThreshold={1000000}
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={210000}
                            />
                          </div>
                          <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-violet-50 text-violet-700 border border-violet-200/60 tabular-nums whitespace-nowrap">
                            <AnimatedNumber
                              value={Number(kpis?.blendedRoas || 0)}
                              decimals={2}
                              suffix="x ROAS"
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={1.5}
                            />
                          </div>
                        </div>
                        <MiniBarChart bars={spendMini.bars} details={spendMini.details} variant="purple" />
                      </div>
                    </div>

                    <div
                      onMouseEnter={() => themeLabApi.prefetchModule('leads')}
                      onClick={() => setActiveModule('leads')}
                      title="Open Lead Management & Customer Journeys"
                      className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-amber-300/80 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-amber-500" />
                          <span>Customer Conversion</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-3.5">
                        <div className="min-w-0">
                          <div className="text-[26px] xl:text-[29px] font-bold tracking-tight text-[#1e1b4b] tabular-nums leading-none whitespace-nowrap">
                            <AnimatedNumber
                              value={Number(convRate)}
                              decimals={1}
                              suffix="%"
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={82}
                            />
                          </div>
                          <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60 tabular-nums whitespace-nowrap">
                            <AnimatedNumber
                              value={capturedJ}
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={190}
                            />
                            <span className="mx-1">/</span>
                            <AnimatedNumber
                              value={totalJ}
                              suffix=" Paid"
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={240}
                            />
                          </div>
                        </div>
                        <MiniBarChart bars={convMini.bars} details={convMini.details} variant="orange" />
                      </div>
                    </div>

                    <div
                      onMouseEnter={() => themeLabApi.prefetchModule('ai-voice')}
                      onClick={() => setActiveModule('ai-voice')}
                      title="Open AI Telemate Recovery Queue"
                      className="group relative hover:z-30 bg-white rounded-2xl px-4 py-5 xl:px-5 border border-[#eef0f6] hover:border-rose-300/80 shadow-theme-card hover:shadow-theme-card-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer min-h-[146px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#1e1b4b] flex items-center gap-1.5">
                          <Bot className="w-4 h-4 text-rose-500" />
                          <span>AI Telemate Queue</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-rose-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-3.5">
                        <div className="min-w-0">
                          <div className="text-[26px] xl:text-[29px] font-bold tracking-tight text-rose-600 tabular-nums leading-none whitespace-nowrap">
                            <AnimatedNumber
                              value={Number(summary.failedOnlyJourneys || 0)}
                              suffix=" Leads"
                              suffixClassName="text-[0.58em] font-semibold tracking-normal opacity-90"
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={32}
                            />
                          </div>
                          <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60 tabular-nums whitespace-nowrap">
                            <AnimatedNumber
                              prefix="₹"
                              value={Number(
                                summary.aiTelematePipelineInr ||
                                  Number(summary.failedOnlyJourneys || 0) *
                                    (selectedVertical === 'PALMISTRY' ? 999 : selectedCompany === 'VASTU_SHIKHAR' ? 97 : 1499)
                              )}
                              suffix=" Pool"
                              isLoading={isLoading && isWorkspaceWithLiveData}
                              hasError={hasBackendError}
                              pendingMaxHint={48000}
                            />
                          </div>
                        </div>
                        <MiniBarChart bars={failMini.bars} details={failMini.details} variant="rose" />
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Revenue Performance (65%) & Checkout Conversion Funnel (35%) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 relative z-10">
                    <div className="lg:col-span-8">
                      <RevenuePerformanceCard
                        data={revenuePoints}
                        activePreset={derivedChartPreset}
                        activeDateLabel={activeDateBadgeLabel}
                        onPresetChange={handleRevenuePresetChange}
                        onSelectDate={handleSelectDate}
                      />
                    </div>
                    <div className="lg:col-span-4">
                      <CheckoutConversionFunnelCard
                        summary={summary}
                        analyticsKpis={kpis}
                        onSelectStage={(stage) => {
                          const normalized: CohortStageKey =
                            stage === 'CAPTURED' ||
                            stage === 'DIRECT' ||
                            stage === 'RECOVERED' ||
                            stage === 'UPGRADED'
                              ? stage
                              : 'ALL';
                          setCohortModalStage(normalized);
                        }}
                      />
                    </div>
                  </div>

                  {/* Row 3: Funnel & Payment Outcome Distribution */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <FunnelCard
                      data={liveFunnel}
                      activeStage={statusQuickFilter === 'CAPTURED' ? 'CONVERTED' : 'ALL'}
                      onSelectStage={(s) =>
                        setStatusQuickFilter(s === 'CONVERTED' ? 'CAPTURED' : 'ALL')
                      }
                    />
                    <PaymentDistributionCard
                      data={liveDistribution}
                      activeStatus={statusQuickFilter}
                      onSelectStatus={(s) =>
                        setStatusQuickFilter(
                          s === 'CAPTURED' ? 'CAPTURED' : s === 'FAILED' ? 'FAILED' : 'ALL',
                        )
                      }
                    />
                  </div>

                  {/* Row 4: Visual Charts for Top Meta Campaigns & Landing Funnel Efficiency */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <TopMetaCampaignsCard
                      campaigns={topCampaigns}
                      onNavigateAnalytics={() => setActiveModule('analytics')}
                      onSelectCampaign={(c) =>
                        setSelectedMetaCampaign({ campaign_id: c.campaign_id, campaign_name: c.campaign_name })
                      }
                    />
                    <LandingFunnelEfficiencyCard
                      funnels={topFunnels}
                      onNavigateFunnels={() => setActiveModule('landing-pages')}
                    />
                  </div>

                  {/* Row 5: Recent Customer Journeys Snapshot */}
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-theme-card overflow-hidden">
                    <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[15.5px] font-semibold text-[#0f172a]">
                          Recent Customer Journeys
                        </h3>
                        <p className="text-xs font-medium text-[#334155] mt-0.5">
                          Latest 8 customer checkouts. Use Lead Management for full parameter filters, all 29 columns, and Excel exports.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveModule('leads')}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-xs transition-colors shrink-0"
                      >
                        <span>Open Lead Management ({summary.totalJourneys})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/80 text-[#334155] uppercase text-[10.5px] font-semibold border-b border-slate-200/80">
                          <tr>
                            <th className="py-2.5 px-4">Customer</th>
                            <th className="py-2.5 px-4">Funnel / Lang</th>
                            <th className="py-2.5 px-4">Upgrade</th>
                            <th className="py-2.5 px-4">Fails</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-4">Revenue</th>
                            <th className="py-2.5 px-4">Meta Campaign</th>
                            <th className="py-2.5 px-4 text-right">Journey 360</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {isLoading ? (
                            <tr>
                              <td colSpan={8} className="py-8 text-center text-[#475569] font-medium">
                                Loading latest customer journeys...
                              </td>
                            </tr>
                          ) : (
                            recentJourneys.map((j) => {
                              const ok = j.final_status === 'CAPTURED';
                              const hasUpg =
                                j.upgrade_status === 'CAPTURED' ||
                                j.upgrade_status === 'BUMP_CAPTURED';
                              return (
                                <tr
                                  key={j.id}
                                  onClick={() => setSelectedJourney(j)}
                                  className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                                >
                                  <td className="py-2.5 px-4 whitespace-nowrap">
                                    <div className="font-semibold text-[#0f172a]">{j.customer_name}</div>
                                    <div className="text-[11px] font-mono text-[#475569]">
                                      {j.phone_number || '—'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap">
                                    <span className="font-semibold text-violet-700">
                                      /{j.landing_funnel || 'direct'}
                                    </span>
                                    <span className="text-[#334155] ml-1.5">
                                      {j.report_language || ''}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap">
                                    {hasUpg ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 font-semibold text-[10.5px]">
                                        <Sparkles className="w-3 h-3" />
                                        YES
                                      </span>
                                    ) : (
                                      <span className="text-[#475569] font-medium">NO</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap tabular-nums font-semibold">
                                    {j.failed_attempts_count}
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold text-[10.5px] ${
                                        ok
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-rose-50 text-rose-700'
                                      }`}
                                    >
                                      {ok ? (
                                        <CheckCircle2 className="w-3 h-3" />
                                      ) : (
                                        <XCircle className="w-3 h-3" />
                                      )}
                                      {j.final_status}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-[#0f172a] tabular-nums">
                                    ₹{Number(j.total_captured_revenue_inr || 0).toLocaleString('en-IN')}
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap text-[#334155] max-w-[240px] truncate">
                                    {j.meta_campaign_name || 'Direct / No UTM'}
                                  </td>
                                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedJourney(j);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-600 text-violet-700 hover:text-white font-semibold text-[11px] transition-colors"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>360 View</span>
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
                </>
              )}

              {perspectiveTab === 'META' && <MarketingView />}

              {perspectiveTab === 'RAZORPAY' && <RazorpayPaymentsView />}
            </>
          ) : (
            <DedicatedModuleView
              module={activeModule}
              onBackToDashboard={() => setActiveModule('dashboard')}
            />
          )}
          </div>

          <ScrollAnchoredCanvas />
        </main>
        </div>
      </div>

      <CheckoutCohortExplorerModal
        isOpen={cohortModalStage !== null}
        initialStage={cohortModalStage || 'CAPTURED'}
        initialStartDate={resolveActiveDateRange(dateRange, customDateRange).startDate}
        initialEndDate={resolveActiveDateRange(dateRange, customDateRange).endDate}
        onClose={() => setCohortModalStage(null)}
        onInspectJourney={(j) => setSelectedJourney(j)}
      />
      <JourneyDetailDrawer journey={selectedJourney} onClose={() => setSelectedJourney(null)} />
      <CampaignOverviewModal
        campaignId={selectedMetaCampaign?.campaign_id || null}
        campaignName={selectedMetaCampaign?.campaign_name}
        startDate={resolveActiveDateRange(dateRange, customDateRange).startDate}
        endDate={resolveActiveDateRange(dateRange, customDateRange).endDate}
        onClose={() => setSelectedMetaCampaign(null)}
        onPlayAd={(ad) => setSelectedVideoAd(ad)}
      />
      <MetaVideoPlayerModal ad={selectedVideoAd} onClose={() => setSelectedVideoAd(null)} />
      <CustomerDetailModal />
      <FloatingGroqCopilot />
      <FloatingKalamDock />
      <AvengersRadialHud />
    </div>
  );
}
