'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../../context/AppContext';
import { themeLabApi } from '../../../lib/api';
import { CustomerJourneyItem, JourneyFilterState, JourneySummary } from '../../../lib/types';
import { JourneyFilterBar, ALL_JOURNEY_COLUMNS, NoPaymentQuickTabId } from '../../journeys/JourneyFilterBar';
import { JourneyDetailDrawer } from '../../journeys/JourneyDetailDrawer';
import { LeadsTableSection } from '../../leads/LeadsTableSection';
import {
  UserX,
  PhoneCall,
  MessageSquare,
  IndianRupee,
  ExternalLink,
  RefreshCw,
  Shield,
  Clock,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

const DEFAULT_VISIBLE_COLUMNS: Record<string, boolean> = ALL_JOURNEY_COLUMNS.reduce<Record<string, boolean>>(
  (acc, col) => {
    acc[col.key] = col.defaultVisible;
    return acc;
  },
  {}
);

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

export const NoPaymentLeadsView: React.FC = () => {
  const { selectedCompany, selectedVertical } = useApp();

  const [leads, setLeads] = useState<CustomerJourneyItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, scheduledCalls: 0, called: 0, waSent: 0, pipelineInr: 0 });
  const [filterOptions, setFilterOptions] = useState<any>({});
  const [filters, setFilters] = useState<JourneyFilterState>(INITIAL_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(DEFAULT_VISIBLE_COLUMNS);
  const [selectedJourney, setSelectedJourney] = useState<CustomerJourneyItem | null>(null);
  const [noPayTab, setNoPayTab] = useState<NoPaymentQuickTabId>('ALL');

  // Editable AI Calling timing (supports seconds down to 1s OR minutes; WhatsApp runs immediately post-call if no link sent)
  const [callDelayVal, setCallDelayVal] = useState<string>('4.5');
  const [callDelayUnit, setCallDelayUnit] = useState<'sec' | 'min'>('min');
  const [wallEnabled, setWallEnabled] = useState<boolean>(true);
  const [savingTiming, setSavingTiming] = useState(false);
  const [timingMsg, setTimingMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(filters.search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [filters.search]);

  const loadConfig = useCallback(async () => {
    const res = await themeLabApi.getOutreachWall().catch(() => null);
    const cfg = res?.data?.config;
    if (cfg) {
      const sec = Number(cfg.callDelaySeconds ?? Math.round((cfg.callDelayMinutes ?? 4.5) * 60));
      if (sec < 60 || sec % 60 !== 0) {
        if (sec < 60) {
          setCallDelayUnit('sec');
          setCallDelayVal(String(Math.max(1, Math.round(sec))));
        } else {
          setCallDelayUnit('min');
          setCallDelayVal(String(Number((sec / 60).toFixed(2))));
        }
      } else {
        setCallDelayUnit('min');
        setCallDelayVal(String(Math.round(sec / 60)));
      }
      setWallEnabled(cfg.wallEnabled !== false);
    }
  }, []);

  const loadLeads = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await themeLabApi.getNoPaymentLeads({
        page,
        limit: pageSize,
        search: debouncedSearch.trim() || undefined,
        aiCallStatus: filters.aiCallStatus !== 'ALL' ? filters.aiCallStatus : undefined,
        landingFunnel: filters.landingFunnel !== 'ALL' ? filters.landingFunnel : undefined,
        reportLanguage: filters.reportLanguage !== 'ALL' ? filters.reportLanguage : undefined,
        metaCampaignId: filters.metaCampaignId !== 'ALL' ? filters.metaCampaignId : undefined,
        placement: filters.placement !== 'ALL' ? filters.placement : undefined,
      });
      setLeads(Array.isArray(res?.data) ? res.data : []);
      if (res?.summary) setSummary(res.summary);
      if (res?.filterOptions) setFilterOptions(res.filterOptions);
      setTotalCount(Number(res?.pagination?.total || 0));
      setTotalPages(Number(res?.pagination?.totalPages || 1));
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [
    page,
    pageSize,
    debouncedSearch,
    filters.aiCallStatus,
    filters.landingFunnel,
    filters.reportLanguage,
    filters.metaCampaignId,
    filters.placement,
    selectedCompany,
    selectedVertical,
  ]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    void loadLeads();
    const timer = setInterval(() => {
      void loadLeads(true);
    }, 2500);
    return () => clearInterval(timer);
  }, [loadLeads]);

  const handleDeleteRow = async (j: CustomerJourneyItem) => {
    await themeLabApi.deleteNoPaymentLead(String(j.id)).catch(() => null);
    await loadLeads(true);
  };

  const handleSaveTiming = async (overrideSec?: number) => {
    setSavingTiming(true);
    setTimingMsg(null);
    try {
      const rawNum = Number(callDelayVal) || 1;
      const targetSec =
        overrideSec !== undefined
          ? Math.max(1, Math.round(overrideSec))
          : Math.max(1, Math.round(callDelayUnit === 'sec' ? rawNum : rawNum * 60));
      const res = await themeLabApi.saveOutreachWall({
        callDelaySeconds: targetSec,
        callDelayMinutes: Number((targetSec / 60).toFixed(3)),
      });
      const savedSec = Number(res?.data?.callDelaySeconds ?? targetSec);
      if (savedSec < 60) {
        setCallDelayUnit('sec');
        setCallDelayVal(String(savedSec));
      } else {
        setCallDelayUnit('min');
        setCallDelayVal(String(Number((savedSec / 60).toFixed(2))));
      }
      const label = savedSec < 60 ? `${savedSec}s` : `${Number((savedSec / 60).toFixed(1))}m`;
      setTimingMsg(`Saved (${label} Call -> Instant WA if no link)`);
      await loadLeads(true);
    } finally {
      setSavingTiming(false);
    }
  };

  const displayDelayLabel = callDelayUnit === 'sec' ? `${callDelayVal}s` : `${callDelayVal}m`;

  const journeySummaryCompat: JourneySummary = {
    totalJourneys: summary.total,
    capturedJourneys: 0,
    failedOnlyJourneys: summary.total,
    recoveredJourneys: 0,
    upgradedJourneys: 0,
    testJourneys: 0,
    grossRevenueInr: summary.pipelineInr,
    totalFeeInr: 0,
    totalTaxInr: 0,
    netRevenueInr: summary.pipelineInr,
    refundInr: 0,
    totalFailedAttempts: 0,
    aiCalledJourneys: summary.called,
    aiRecoveredJourneys: 0,
    totalMetaSpendInr: 0,
  };

  return (
    <div className="space-y-4">
      {/* Top Executive Header + Timing Controls */}
      <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 shrink-0">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15.5px] font-bold text-[#0f172a]">
                  No Payment Lead Management (Form Filled · Never Clicked Pay)
                </h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Shield className="w-3 h-3" /> {wallEnabled ? 'Safety Wall ACTIVE' : 'Wall Off'}
                </span>
              </div>
              <p className="text-xs text-[#64748b] mt-0.5">
                Real-time 1-row-per-visitor capture from landing forms. The moment a user clicks Pay (Paid or Failed), they move automatically to Lead Management &amp; Journey Explorer and never appear here.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/palmistry"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Palmistry Landing Page
            </a>
            <button
              type="button"
              onClick={() => void loadLeads()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#334155]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Editable AI Calling Delay Control (WhatsApp runs immediately post-call if no link sent) */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#1e1b4b]">
              <Clock className="w-4 h-4 text-[#6d28d9]" />
              AI Calling Timing:
            </span>
            <label className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="font-semibold text-[#475569]">AI Call Delay:</span>
              <input
                type="number"
                step={callDelayUnit === 'sec' ? '1' : '0.5'}
                min="1"
                max="86400"
                value={callDelayVal}
                onChange={(e) => setCallDelayVal(e.target.value)}
                className="w-16 px-2 py-0.5 rounded-lg border border-slate-200 bg-white font-mono font-bold text-[#0f172a]"
              />
              <select
                value={callDelayUnit}
                onChange={(e) => {
                  const nextU = e.target.value as 'sec' | 'min';
                  const curN = Number(callDelayVal) || 1;
                  if (nextU === 'sec' && callDelayUnit === 'min') setCallDelayVal(String(Math.max(1, Math.round(curN * 60))));
                  if (nextU === 'min' && callDelayUnit === 'sec') setCallDelayVal(String(Number(Math.max(0.1, curN / 60).toFixed(2))));
                  setCallDelayUnit(nextU);
                }}
                className="px-1.5 py-0.5 rounded-lg border border-slate-200 bg-white font-semibold text-[#334155] text-[11px]"
              >
                <option value="sec">Sec</option>
                <option value="min">Min</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setCallDelayUnit('sec');
                setCallDelayVal('1');
                void handleSaveTiming(1);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold border border-emerald-200/70"
            >
              1s Instant
            </button>
            <button
              type="button"
              onClick={() => {
                setCallDelayUnit('sec');
                setCallDelayVal('15');
                void handleSaveTiming(15);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-[#6d28d9] font-semibold border border-violet-200/70"
            >
              15s Fast
            </button>
            <button
              type="button"
              onClick={() => {
                setCallDelayUnit('min');
                setCallDelayVal('1');
                void handleSaveTiming(60);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#6d28d9] font-semibold border border-purple-200/70"
            >
              1m Quick
            </button>
            <button
              type="button"
              onClick={() => {
                setCallDelayUnit('min');
                setCallDelayVal('4.5');
                void handleSaveTiming(270);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-[#334155] font-semibold border border-slate-200"
            >
              4.5m Standard
            </button>
            <span className="text-[11px] font-medium text-[#64748b]">
              Post-Call WhatsApp: triggers immediately if Calling AI did not send link
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {timingMsg && (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> {timingMsg}
              </span>
            )}
            <button
              type="button"
              disabled={savingTiming}
              onClick={() => void handleSaveTiming()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white font-semibold"
            >
              {savingTiming && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Timing
            </button>
          </div>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>No-Payment Leads</span>
            <UserX className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-[#0f172a] mt-1.5 tabular-nums">{summary.total}</div>
          <div className="text-[11px] text-[#64748b] mt-0.5">Unique visitors · No Razorpay attempt</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>AI Calling Queue ({displayDelayLabel})</span>
            <PhoneCall className="w-4 h-4 text-[#6d28d9]" />
          </div>
          <div className="text-2xl font-bold text-[#0f172a] mt-1.5 tabular-nums">
            {summary.called}{' '}
            <span className="text-xs font-semibold text-[#64748b]">called · {summary.scheduledCalls} scheduled</span>
          </div>
          <div className="text-[11px] text-[#64748b] mt-0.5">Auto-calls {displayDelayLabel} after form fill</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>AI WhatsApp Mate (Auto)</span>
            <MessageSquare className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">{summary.waSent}</div>
          <div className="text-[11px] text-[#64748b] mt-0.5">Instant opener if no link sent on call</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748b]">
            <span>Recoverable Pipeline</span>
            <IndianRupee className="w-4 h-4 text-[#6d28d9]" />
          </div>
          <div className="text-2xl font-bold text-[#0f172a] mt-1.5 tabular-nums">
            ₹{Math.round(summary.pipelineInr || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-[#64748b] mt-0.5">Quoted checkout value</div>
        </div>
      </div>

      {/* Full Parameter Filter Bar (No-Payment mode: zero Razorpay tabs) */}
      <JourneyFilterBar
        mode="NO_PAYMENT"
        hideDatePicker
        noPaymentActiveTab={noPayTab}
        onNoPaymentTabChange={(tab) => {
          setNoPayTab(tab);
          setFilters((prev) => ({
            ...prev,
            aiCallStatus: tab === 'SCHEDULED' ? 'SCHEDULED' : tab === 'CALLED' ? 'DISPATCHED' : 'ALL',
          }));
          setPage(1);
        }}
        noPaymentCounts={{
          all: summary.total,
          scheduled: summary.scheduledCalls,
          called: summary.called,
          waSent: summary.waSent,
        }}
        filters={filters}
        onChange={(updater) => {
          setFilters(updater);
          setPage(1);
        }}
        summary={journeySummaryCompat}
        filterOptions={filterOptions}
        visibleColumns={visibleColumns}
        onToggleColumn={(key) =>
          setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }))
        }
        onResetColumns={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
        journeys={leads}
        onRebuild={() => loadLeads()}
      />

      {/* Identical 29+ Column Lead Management Table with Delete Row */}
      <LeadsTableSection
        journeys={leads}
        visibleColumns={visibleColumns}
        onSelectJourney={(j) => setSelectedJourney(j)}
        onDeleteJourney={handleDeleteRow}
        isLoading={isLoading}
        currentPage={page}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(1);
        }}
        headerTitle="No Payment Leads · Form Abandoned Queue"
        headerSubtitle="1 Row = 1 Unique Form Visitor (IP & Session Deduplicated). Moves out automatically on Pay click."
      />

      {selectedJourney && (
        <JourneyDetailDrawer
          journey={selectedJourney}
          onClose={() => setSelectedJourney(null)}
        />
      )}
    </div>
  );
};
