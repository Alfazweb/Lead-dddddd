'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useApp, resolveActiveDateRange } from '../../../context/AppContext';
import { themeLabApi } from '../../../lib/api';
import { buildPathForModule, parseRouteUrl, syncBrowserUrl } from '../../../lib/routeSync';
import {
  CustomerJourneyItem,
  JourneySummary,
  JourneyFilterState,
} from '../../../lib/types';
import {
  JourneyFilterBar,
  ALL_JOURNEY_COLUMNS,
} from '../../journeys/JourneyFilterBar';
import { JourneyDetailDrawer } from '../../journeys/JourneyDetailDrawer';
import { LeadsTableSection } from '../../leads/LeadsTableSection';
import { Users, CheckCircle2, Sparkles, Bot } from 'lucide-react';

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

const INITIAL_FILTERS: JourneyFilterState = {
  quickTab: 'ALL',
  finalStatus: 'ALL',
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
  aiCallStatus: 'ALL',
  aiCallOutcome: 'ALL',
  excludeTests: true,
  search: '',
};

const DEFAULT_VISIBLE_COLUMNS: Record<string, boolean> = ALL_JOURNEY_COLUMNS.reduce<
  Record<string, boolean>
>((acc, col) => {
  acc[col.key] = col.defaultVisible;
  return acc;
}, {});

export const LeadManagementView: React.FC = () => {
  const { dateRange, customDateRange, globalSearch } = useApp();

  const [filters, setFilters] = useState<JourneyFilterState>(INITIAL_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [journeys, setJourneys] = useState<CustomerJourneyItem[]>([]);
  const [summary, setSummary] = useState<JourneySummary>(ZERO_SUMMARY);
  const [filterOptions, setFilterOptions] = useState<any>({});
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(DEFAULT_VISIBLE_COLUMNS);
  const [selectedJourney, setSelectedJourney] = useState<CustomerJourneyItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [sortBy, setSortBy] = useState<string>('last_attempt_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isLoading, setIsLoading] = useState(true);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const initialUrlSyncDoneRef = useRef(false);

  // Restore ?journey= query parameter ONLY once when journeys first load (never after user closes drawer)
  useEffect(() => {
    if (typeof window === 'undefined' || initialUrlSyncDoneRef.current || journeys.length === 0) return;
    initialUrlSyncDoneRef.current = true;
    const jid = parseRouteUrl(window.location.pathname, window.location.search).journeyId;
    if (jid) {
      const match = journeys.find((j) => j.unique_customer_id === jid || j.journey_key === jid);
      if (match) setSelectedJourney(match);
    }
  }, [journeys]);

  const handleSelectJourney = useCallback((j: CustomerJourneyItem) => {
    initialUrlSyncDoneRef.current = true;
    setSelectedJourney(j);
    if (typeof window !== 'undefined') {
      syncBrowserUrl(buildPathForModule('leads'), {
        replace: true,
        title: `LeadPulse · Lead (${j.customer_name || j.unique_customer_id || j.journey_key})`,
        query: { journey: j.unique_customer_id || j.journey_key || null },
      });
    }
  }, []);

  const handleCloseJourney = useCallback(() => {
    initialUrlSyncDoneRef.current = true;
    setSelectedJourney(null);
    if (typeof window !== 'undefined') {
      syncBrowserUrl(buildPathForModule('leads'), {
        replace: true,
        title: 'LeadPulse · Lead Management',
        query: { journey: null },
      });
    }
  }, []);

  const effectiveSearch = filters.search || globalSearch || '';

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(effectiveSearch), 220);
    return () => clearTimeout(t);
  }, [effectiveSearch]);

  // Reset to page 1 whenever filters, search, or date range changes
  useEffect(() => {
    setCurrentPage(1);
  }, [dateRange, customDateRange, debouncedSearch, filters]);

  const buildApiParams = useCallback(
    (pageOverride?: number, limitOverride?: number) => {
      const { startDate, endDate } = resolveActiveDateRange(dateRange, customDateRange);
      return {
        page: pageOverride ?? currentPage,
        limit: limitOverride ?? pageSize,
        sortBy,
        sortDir,
        search: debouncedSearch || undefined,
        finalStatus: filters.finalStatus !== 'ALL' ? filters.finalStatus : undefined,
        recoveredOnly: filters.recoveredOnly || undefined,
        upgradeStatus: filters.upgradeStatus !== 'ALL' ? filters.upgradeStatus : undefined,
        minFailedCount: filters.minFailedCount > 0 ? filters.minFailedCount : undefined,
        landingFunnel: filters.landingFunnel !== 'ALL' ? filters.landingFunnel : undefined,
        reportLanguage: filters.reportLanguage !== 'ALL' ? filters.reportLanguage : undefined,
        metaCampaignId: filters.metaCampaignId !== 'ALL' ? filters.metaCampaignId : undefined,
        metaAdsetId: filters.metaAdsetId !== 'ALL' ? filters.metaAdsetId : undefined,
        metaAdId: filters.metaAdId !== 'ALL' ? filters.metaAdId : undefined,
        placement: filters.placement !== 'ALL' ? filters.placement : undefined,
        attributionStatus:
          filters.attributionStatus !== 'ALL' ? filters.attributionStatus : undefined,
        paymentMethod: filters.paymentMethod !== 'ALL' ? filters.paymentMethod : undefined,
        propertyType: filters.propertyType !== 'ALL' ? filters.propertyType : undefined,
        aiCallStatus: filters.aiCallStatus !== 'ALL' ? filters.aiCallStatus : undefined,
        aiCallOutcome: filters.aiCallOutcome !== 'ALL' ? filters.aiCallOutcome : undefined,
        excludeTests: filters.excludeTests,
        startDate,
        endDate,
      };
    },
    [dateRange, customDateRange, currentPage, pageSize, sortBy, sortDir, debouncedSearch, filters]
  );

  const fetchJourneys = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await themeLabApi.getJourneys(buildApiParams());

      setJourneys(Array.isArray(res?.data) ? res.data : []);
      setSummary(res?.summary || ZERO_SUMMARY);
      setFilterOptions(res?.filterOptions || {});
      setTotalCount(Number(res?.pagination?.total ?? res?.summary?.totalJourneys ?? 0));
      setTotalPages(Math.max(1, Number(res?.pagination?.totalPages || 1)));
    } catch {
      setJourneys([]);
      setSummary(ZERO_SUMMARY);
      setTotalCount(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [buildApiParams]);

  const fetchAllFilteredForExport = useCallback(async () => {
    setIsExporting(true);
    try {
      const res = await themeLabApi.getJourneys(buildApiParams(1, 10000));
      return Array.isArray(res?.data) ? res.data : journeys;
    } finally {
      setIsExporting(false);
    }
  }, [buildApiParams, journeys]);

  useEffect(() => {
    fetchJourneys();
  }, [fetchJourneys]);

  const handleRebuild = async () => {
    setIsRebuilding(true);
    try {
      await themeLabApi.rebuildJourneys();
      await fetchJourneys();
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleToggleColumn = (key: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: prev[key] === false ? true : !prev[key],
    }));
  };

  const totalJ = Number(summary.totalJourneys || 0);
  const capturedJ = Number(summary.capturedJourneys || 0);
  const failedJ = Number(summary.failedOnlyJourneys || 0);
  const recoveredJ = Number(summary.recoveredJourneys || 0);
  const upgradedJ = Number(summary.upgradedJourneys || 0);
  const convPct = totalJ > 0 ? ((capturedJ / totalJ) * 100).toFixed(1) : '0.0';
  const aiPoolInr = failedJ * 1499;

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Executive 4-Card Interactive Lead Pipeline Strip (Never clips, click to filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Card 1: Total Cohort & Revenue */}
        <button
          type="button"
          onClick={() =>
            setFilters((p) => ({
              ...p,
              quickTab: 'ALL',
              finalStatus: 'ALL',
              recoveredOnly: false,
              upgradeStatus: 'ALL',
            }))
          }
          className={`text-left bg-white rounded-2xl border border-indigo-100/90 border-t-[3px] border-t-[#4f46e5] p-5 shadow-theme-card hover:shadow-md transition-all ${
            filters.quickTab === 'ALL' ? 'ring-2 ring-indigo-500/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-[#4f46e5] flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </span>
              Total Lead Journeys
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4338ca] text-[11px] font-semibold tabular-nums">
              1 Row = 1 Lead
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <div className="text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-[#3730a3]">
              {totalJ.toLocaleString('en-IN')}
            </div>
            <div className="text-sm font-bold text-[#0f172a] tabular-nums">
              ₹{Math.round(summary.grossRevenueInr || 0).toLocaleString('en-IN')}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
            <span>Net ₹{Math.round(summary.netRevenueInr || 0).toLocaleString('en-IN')}</span>
            <span className="font-medium text-[#4338ca]">Reset to All →</span>
          </div>
        </button>

        {/* Card 2: Captured Buyers */}
        <button
          type="button"
          onClick={() =>
            setFilters((p) => ({
              ...p,
              quickTab: 'CAPTURED',
              finalStatus: 'CAPTURED',
              recoveredOnly: false,
              upgradeStatus: 'ALL',
            }))
          }
          className={`text-left bg-white rounded-2xl border border-emerald-100/90 border-t-[3px] border-t-[#10b981] p-5 shadow-theme-card hover:shadow-md transition-all ${
            filters.quickTab === 'CAPTURED' ? 'ring-2 ring-emerald-500/25' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
              Captured Paid Buyers
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
              {convPct}% Conv
            </span>
          </div>
          <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-emerald-700">
            {capturedJ.toLocaleString('en-IN')}
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
            <span>{Math.max(0, capturedJ - recoveredJ)} Direct · {recoveredJ} Recovered</span>
            <span className="font-medium text-emerald-700">Filter Paid →</span>
          </div>
        </button>

        {/* Card 3: Failed AI Telemate Recovery Queue */}
        <button
          type="button"
          onClick={() =>
            setFilters((p) => ({
              ...p,
              quickTab: 'FAILED_ONLY',
              finalStatus: 'FAILED',
              recoveredOnly: false,
              upgradeStatus: 'ALL',
            }))
          }
          className={`text-left bg-white rounded-2xl border border-rose-100/90 border-t-[3px] border-t-[#f43f5e] p-5 shadow-theme-card hover:shadow-md transition-all ${
            filters.quickTab === 'FAILED_ONLY' ? 'ring-2 ring-rose-500/25' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
              <span className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                <Bot className="w-3.5 h-3.5" />
              </span>
              Failed Recovery Queue
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold tabular-nums">
              ₹{aiPoolInr.toLocaleString('en-IN')} Pool
            </span>
          </div>
          <div className="mt-3 text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-rose-600">
            {failedJ.toLocaleString('en-IN')} <span className="text-sm font-semibold text-[#475569]">Leads</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
            <span>{summary.aiCalledJourneys || 0} Called by AI</span>
            <span className="font-medium text-rose-600">Filter Queue →</span>
          </div>
        </button>

        {/* Card 4: Recovered & Upgraded Expansion */}
        <button
          type="button"
          onClick={() =>
            setFilters((p) => ({
              ...p,
              quickTab: 'UPGRADED',
              finalStatus: 'ALL',
              recoveredOnly: false,
              upgradeStatus: 'ANY_UPGRADE',
            }))
          }
          className={`text-left bg-white rounded-2xl border border-violet-100/90 border-t-[3px] border-t-[#7c3aed] p-5 shadow-theme-card hover:shadow-md transition-all ${
            filters.quickTab === 'UPGRADED' ? 'ring-2 ring-violet-500/25' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#334155]">
              <span className="w-6 h-6 rounded-lg bg-violet-50 text-[#7c3aed] flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              Rescued &amp; Upgraded
            </span>
            <span className="px-2 py-0.5 rounded-full bg-violet-50 text-[#6d28d9] text-[11px] font-semibold tabular-nums">
              {capturedJ > 0 ? ((upgradedJ / capturedJ) * 100).toFixed(1) : '0.0'}% Attach
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-[28px] leading-none font-bold tabular-nums tracking-[-0.02em] text-[#6d28d9]">
              {recoveredJ}
            </span>
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full tabular-nums">
              +{upgradedJ} Upgrades
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
            <span>Self-Rescued + Add-on Lift</span>
            <span className="font-medium text-[#6d28d9]">Filter Upgrades →</span>
          </div>
        </button>
      </div>

      {/* Dynamic Parameter Filter Bar + Column Manager + Excel Export */}
      <JourneyFilterBar
        filters={filters}
        onChange={setFilters}
        summary={summary}
        filterOptions={filterOptions}
        visibleColumns={visibleColumns}
        onToggleColumn={handleToggleColumn}
        onResetColumns={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
        journeys={journeys}
        onRebuild={handleRebuild}
        isRebuilding={isRebuilding}
      />

      {/* Full 29-Column Correlated Customer Journey Table (10-Row Server-Side Pagination) */}
      <LeadsTableSection
        journeys={journeys}
        visibleColumns={visibleColumns}
        onSelectJourney={handleSelectJourney}
        onDeleteJourney={async (j) => {
          if (!j.phone_number) return;
          await themeLabApi.deleteJourneyByPhone(j.phone_number).catch(() => null);
          await fetchJourneys();
        }}
        isLoading={isLoading}
        currentPage={currentPage}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={(sz) => {
          setPageSize(sz);
          setCurrentPage(1);
        }}
        sortBy={sortBy}
        sortDir={sortDir}
        onToggleSort={(field) => {
          if (sortBy === field) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
          } else {
            setSortBy(field);
            setSortDir('desc');
          }
          setCurrentPage(1);
        }}
        onFetchAllForExport={fetchAllFilteredForExport}
        isExporting={isExporting}
      />

      {/* Pro Enterprise Journey 360 Drawer */}
      <JourneyDetailDrawer journey={selectedJourney} onClose={handleCloseJourney} />
    </div>
  );
};
