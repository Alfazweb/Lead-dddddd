'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { themeLabApi } from '../../../lib/api';
import { CustomerJourneyItem, JourneyFilterState, JourneySummary } from '../../../lib/types';
import { useApp, resolveActiveDateRange } from '../../../context/AppContext';
import {
  buildPathForModule,
  getPageTitleForModule,
  parseRouteUrl,
  scrollMainCanvasToTop,
  syncBrowserUrl,
} from '../../../lib/routeSync';
import {
  ALL_JOURNEY_COLUMNS,
  AiCrmQuickTabId,
  JourneyFilterBar,
} from '../../journeys/JourneyFilterBar';
import {
  Bot,
  PhoneCall,
  Plus,
  Sparkles,
  CheckCircle2,
  Trash2,
  Play,
  RefreshCw,
  Megaphone,
  Upload,
  Users,
  X,
  AlertTriangle,
  Link2,
  FileText,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  UserPlus,
} from 'lucide-react';

interface AiCampaignsStudioProps {
  agents: any[];
  campaignsData: {
    local: any[];
    remote: any[];
    phoneNumbers: any[];
    credits: number | null;
    connected: boolean;
  };
  dateRange: { startDate?: string; endDate?: string };
  onRefreshAll: () => Promise<void>;
  onRefreshCampaignsOnly?: () => Promise<void>;
  onBanner: (banner: { type: 'ok' | 'err'; text: string }) => void;
  onOpenAgentsTab: () => void;
}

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

const INITIAL_CAMPAIGN_FILTERS: JourneyFilterState = {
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
  aiSentiment: 'ALL',
  aiRecoveryLink: 'ALL',
  excludeTests: true,
  search: '',
};

const ALL_COLS_VISIBLE: Record<string, boolean> = ALL_JOURNEY_COLUMNS.reduce<Record<string, boolean>>(
  (acc, col) => {
    acc[col.key] = true;
    return acc;
  },
  {}
);

export const AiCampaignsStudio: React.FC<AiCampaignsStudioProps> = ({
  agents,
  campaignsData,
  onRefreshAll,
  onRefreshCampaignsOnly,
  onBanner,
  onOpenAgentsTab,
}) => {
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const { dateRange: ctxDateRange, customDateRange } = useApp();
  const [isCreatePage, setIsCreatePage] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return parseRouteUrl(window.location.pathname, window.location.search).subSegment === 'new';
  });
  const [listView, setListView] = useState<'LOCAL' | 'REMOTE'>('LOCAL');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [syncing, setSyncing] = useState(false);
  const [draftLaunchingId, setDraftLaunchingId] = useState<string | null>(null);
  const [viewContactsRow, setViewContactsRow] = useState<any | null>(null);

  // Audience mode: LeadPulse Database OR Test / Manual Numbers
  const [sourceType, setSourceType] = useState<'COHORT' | 'UPLOAD'>('COHORT');

  // LeadPulse Database Filter Bar state (reuses JourneyFilterBar cleanly!)
  const [filters, setFilters] = useState<JourneyFilterState>(INITIAL_CAMPAIGN_FILTERS);
  const [aiQuickTab, setAiQuickTab] = useState<AiCrmQuickTabId>('ALL');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(ALL_COLS_VISIBLE);
  const [dbRows, setDbRows] = useState<CustomerJourneyItem[]>([]);
  const [dbSummary, setDbSummary] = useState<JourneySummary>(ZERO_SUMMARY);
  const [dbFilterOptions, setDbFilterOptions] = useState<any>({});
  const [dbPage, setDbPage] = useState(1);
  const [dbTotal, setDbTotal] = useState(0);
  const [dbTotalPages, setDbTotalPages] = useState(1);
  const [dbLoading, setDbLoading] = useState(false);

  const [selectedMap, setSelectedMap] = useState<
    Record<string, { name: string; phone: string; email?: string; amountInr?: number; funnel?: string; plan?: string }>
  >({});

  // Manual Test / Custom Numbers state
  const [testNameInput, setTestNameInput] = useState('');
  const [testPhoneInput, setTestPhoneInput] = useState('');
  const [testEmailInput, setTestEmailInput] = useState('');
  const [manualContacts, setManualContacts] = useState<Array<{ id: string; name: string; phone: string; email?: string }>>([]);
  const [bulkCsvText, setBulkCsvText] = useState('');

  // Step 2: Campaign Setup, Agent & Script
  const [campaignName, setCampaignName] = useState('');
  const [campaignPurpose, setCampaignPurpose] = useState('PROMO_OFFER');
  const [agentId, setAgentId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('https://report.globalinch.com/fb4/checkout');
  const [customPrompt, setCustomPrompt] = useState('');

  // Step 3 Confirmation modal
  const [confirmLaunchOpen, setConfirmLaunchOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const localCampaigns = useMemo(
    () => (campaignsData.local || []).filter((c: any) => !deletedIds.has(c.id)),
    [campaignsData.local, deletedIds]
  );
  const remoteCampaigns = campaignsData.remote || [];
  const phoneNumbers = campaignsData.phoneNumbers || [];
  const primaryCaller =
    phoneNumbers.find((p: any) => String(p.number || '').includes('9429391615')) || phoneNumbers[0] || null;

  // Sync sub-route (/dashboard/ai-telemate/campaigns vs /dashboard/ai-telemate/campaigns/new)
  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === 'undefined') return;
      const parsed = parseRouteUrl(window.location.pathname, window.location.search);
      if (parsed.module === 'ai-campaigns') {
        setIsCreatePage(parsed.subSegment === 'new');
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const openCreatePage = () => {
    setStep(1);
    setIsCreatePage(true);
    syncBrowserUrl(buildPathForModule('ai-campaigns', 'new'), { title: 'LeadPulse · Create Calling Campaign' });
    scrollMainCanvasToTop();
  };

  const backToCampaignsList = () => {
    setIsCreatePage(false);
    setStep(1);
    syncBrowserUrl(buildPathForModule('ai-campaigns'), { title: getPageTitleForModule('ai-campaigns') });
    scrollMainCanvasToTop();
  };

  useEffect(() => {
    if (!agentId && agents.length > 0) {
      setAgentId(agents[0].id);
      if (agents[0].prompt && !customPrompt) setCustomPrompt(agents[0].prompt);
    }
  }, [agents, agentId, customPrompt]);

  useEffect(() => {
    if (!phoneNumberId && primaryCaller?.id) {
      setPhoneNumberId(primaryCaller.id);
    }
  }, [phoneNumberId, primaryCaller]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search || ''), 200);
    return () => clearTimeout(t);
  }, [filters.search]);

  useEffect(() => {
    setDbPage(1);
  }, [ctxDateRange, customDateRange, debouncedSearch, filters]);

  const handleQuickTabChange = useCallback((tab: AiCrmQuickTabId) => {
    setAiQuickTab(tab);
    setDbPage(1);
    setFilters((prev) => {
      if (tab === 'FAILED_UNCALLED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'FAILED', aiCallStatus: 'NOT_CALLED', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
      }
      if (tab === 'AI_CALLED') {
        return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', aiCallStatus: 'QUEUED,CONNECTED,PAYMENT_LINK_SENT,RECOVERED_BY_AI,NO_ANSWER', aiRecoveryLink: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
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

  const fetchDbAudience = useCallback(async () => {
    if (!isCreatePage || sourceType !== 'COHORT') return;
    setDbLoading(true);
    try {
      const { startDate, endDate } = resolveActiveDateRange(ctxDateRange, customDateRange);
      const res = await themeLabApi.getJourneys({
        page: dbPage,
        limit: 25,
        startDate,
        endDate,
        search: debouncedSearch.trim() || undefined,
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
        attributionStatus: filters.attributionStatus !== 'ALL' ? filters.attributionStatus : undefined,
        paymentMethod: filters.paymentMethod !== 'ALL' ? filters.paymentMethod : undefined,
        propertyType: filters.propertyType !== 'ALL' ? filters.propertyType : undefined,
        aiCallStatus: filters.aiCallStatus !== 'ALL' ? filters.aiCallStatus : undefined,
        aiCallOutcome: filters.aiCallOutcome !== 'ALL' ? filters.aiCallOutcome : undefined,
        aiSentiment: filters.aiSentiment && filters.aiSentiment !== 'ALL' ? filters.aiSentiment : undefined,
        aiRecoveryLink: filters.aiRecoveryLink && filters.aiRecoveryLink !== 'ALL' ? filters.aiRecoveryLink : undefined,
        excludeTests: filters.excludeTests,
      });
      setDbRows(Array.isArray(res?.data) ? res.data : []);
      setDbSummary(res?.summary || ZERO_SUMMARY);
      setDbFilterOptions(res?.filterOptions || {});
      setDbTotal(Number(res?.pagination?.total ?? res?.summary?.totalJourneys ?? 0));
      setDbTotalPages(Math.max(1, Number(res?.pagination?.totalPages || 1)));
    } finally {
      setDbLoading(false);
    }
  }, [isCreatePage, sourceType, ctxDateRange, customDateRange, dbPage, debouncedSearch, filters]);

  useEffect(() => {
    void fetchDbAudience();
  }, [fetchDbAudience]);

  const handleAddManualContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDigits = testPhoneInput.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      onBanner({ type: 'err', text: 'Enter a valid 10-digit phone number for testing.' });
      return;
    }
    const formattedPhone = testPhoneInput.trim().startsWith('+')
      ? testPhoneInput.trim()
      : `+91${cleanDigits.slice(-10)}`;
    setManualContacts((prev) => [
      ...prev,
      {
        id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: testNameInput.trim() || 'Test Customer',
        phone: formattedPhone,
        email: testEmailInput.trim() || undefined,
      },
    ]);
    setTestNameInput('');
    setTestPhoneInput('');
    setTestEmailInput('');
  };

  const selectedContacts = useMemo(() => {
    if (sourceType === 'UPLOAD') {
      const bulkParsed = bulkCsvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [a, b] = line.split(/[,\t;]+/).map((s) => s.trim());
          const aDig = (a || '').replace(/\D/g, '');
          return aDig.length >= 10
            ? { phone: a, name: b || 'Test Contact' }
            : { phone: b || '', name: a || 'Test Contact' };
        })
        .filter((x) => x.phone.replace(/\D/g, '').length >= 10);

      return [
        ...manualContacts.map((m) => ({ name: m.name, phone: m.phone, email: m.email })),
        ...bulkParsed,
      ];
    }
    return Object.values(selectedMap);
  }, [sourceType, manualContacts, bulkCsvText, selectedMap]);

  const getRowAmountInr = (r: CustomerJourneyItem) => {
    const cap = Number(r.total_captured_revenue_inr || 0);
    if (cap > 0) return cap;
    const tl = Array.isArray(r.attempts_timeline) ? r.attempts_timeline : [];
    const mx = Math.max(0, ...tl.map((a: any) => Number(a?.amountInr || 0)));
    return mx > 0 ? mx : 0;
  };

  const toggleRow = (r: CustomerJourneyItem) => {
    const phone = String(r.phone_number || '').trim();
    if (!phone || phone.replace(/\D/g, '').length < 10) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[phone]) delete next[phone];
      else {
        next[phone] = {
          name: r.customer_name || 'Customer',
          phone,
          email: r.email_id || '',
          amountInr: getRowAmountInr(r),
          funnel: r.landing_funnel || '',
          plan: r.product_plan || '',
        };
      }
      return next;
    });
  };

  const selectAllPage = () => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const r of dbRows) {
        const phone = String(r.phone_number || '').trim();
        if (!phone || phone.replace(/\D/g, '').length < 10) continue;
        next[phone] = {
          name: r.customer_name || 'Customer',
          phone,
          email: r.email_id || '',
          amountInr: getRowAmountInr(r),
          funnel: r.landing_funnel || '',
          plan: r.product_plan || '',
        };
      }
      return next;
    });
  };

  const submitCampaign = async (mode: 'DRAFT' | 'LAUNCH_NOW') => {
    setLaunchError(null);
    if (!campaignName.trim()) {
      const msg = 'Please enter a Campaign Name first.';
      setLaunchError(msg);
      onBanner({ type: 'err', text: msg });
      return;
    }
    if (!agentId) {
      const msg = 'Please select a Voice Agent.';
      setLaunchError(msg);
      onBanner({ type: 'err', text: msg });
      return;
    }
    if (selectedContacts.length === 0) {
      const msg = 'Select at least 1 customer or add a test number first.';
      setLaunchError(msg);
      onBanner({ type: 'err', text: msg });
      return;
    }

    setSubmitting(true);
    try {
      const chosenAgent = agents.find((a) => a.id === agentId);
      const chosenPhone = phoneNumbers.find((p: any) => p.id === phoneNumberId) || primaryCaller;
      const promptEdited = customPrompt.trim() && customPrompt.trim() !== String(chosenAgent?.prompt || '').trim();
      const res = await themeLabApi.launchAiVoiceCampaign({
        name: campaignName.trim(),
        goalType: campaignPurpose,
        agentId,
        agentName: chosenAgent?.name || 'AiTeleMate Agent',
        phoneNumberId: chosenPhone?.id,
        telephonyConfigId: chosenPhone?.phoneConfigId,
        callerNumber: chosenPhone?.number || '+919429391615',
        customPrompt: promptEdited ? customPrompt.trim() : undefined,
        whatsappLink: whatsappLink.trim() || undefined,
        sourceType,
        cohortFilter: sourceType === 'UPLOAD' ? 'MANUAL_TEST' : aiQuickTab,
        targetFilters: {
          finalStatus: filters.finalStatus,
          metaCampaignId: filters.metaCampaignId,
          landingFunnel: filters.landingFunnel,
          aiCallStatus: filters.aiCallStatus,
          search: filters.search,
        },
        contacts: selectedContacts,
        launchMode: mode,
        confirmDial: mode === 'LAUNCH_NOW',
      });

      if (!res?.ok) {
        const msg = res?.error || 'Campaign dispatch failed on AiTeleMate REST API.';
        setLaunchError(msg);
        onBanner({ type: 'err', text: msg });
        await onRefreshAll().catch(() => null);
        return;
      }

      setConfirmLaunchOpen(false);
      setLaunchError(null);
      setSelectedMap({});
      setManualContacts([]);
      setBulkCsvText('');
      setCampaignName('');
      onBanner({
        type: 'ok',
        text:
          mode === 'DRAFT'
            ? `Saved "${campaignName.trim()}" as Draft (${selectedContacts.length} leads · 0 calls dialed).`
            : `Live Campaign Launched (${res.dispatchedCount}/${res.totalContacts} calls initiated from ${chosenPhone?.number || '+919429391615'}).`,
      });
      await onRefreshAll();
      backToCampaignsList();
    } catch (err: any) {
      const msg = err?.message || 'Failed to dispatch calls via AiTeleMate REST API.';
      setLaunchError(msg);
      onBanner({ type: 'err', text: msg });
      await onRefreshAll().catch(() => null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchSavedDraft = async (camp: any) => {
    setDraftLaunchingId(camp.id);
    try {
      const res = await themeLabApi.launchAiVoiceDraft(camp.id);
      if (res?.ok) {
        onBanner({
          type: 'ok',
          text: `Launched draft "${camp.name}": ${res.dispatchedCount} live AiTeleMate calls initiated!`,
        });
      } else {
        onBanner({ type: 'err', text: res?.error || 'Failed to launch draft campaign.' });
      }
      await onRefreshAll();
    } catch (err: any) {
      onBanner({ type: 'err', text: err?.message || `Failed to launch "${camp.name}".` });
      await onRefreshAll().catch(() => null);
    } finally {
      setDraftLaunchingId(null);
    }
  };

  const handleSyncCalls = async () => {
    setSyncing(true);
    try {
      const res = await themeLabApi.syncAiVoiceToJourneys();
      const d = res?.data || {};
      onBanner({
        type: 'ok',
        text: `Synced ${d.scannedCalls || 0} live AiTeleMate calls -> updated ${d.updatedJourneys || 0} LeadPulse customer journeys.`,
      });
      await onRefreshAll();
    } catch (err: any) {
      onBanner({ type: 'err', text: err?.message || 'Failed to sync AiTeleMate calls.' });
    } finally {
      setSyncing(false);
    }
  };

  const totalDispatched = localCampaigns.reduce((s: number, c: any) => s + Number(c.dispatched_contacts || 0), 0);

  // ===================== DEDICATED NEXT PAGE: CREATE CALLING CAMPAIGN =====================
  if (isCreatePage) {
    return (
      <div className="space-y-5">
        {/* Top Navigation Header */}
        <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={backToCampaignsList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#0f172a]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Campaigns</span>
            </button>
            <div>
              <h2 className="text-base font-bold text-[#1e1b4b]">Create Calling Campaign</h2>
              <p className="text-[11.5px] text-[#64748b]">
                Filter Database Leads or add Test Numbers manually · Real calls dial ONLY on Step 3 confirmation.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            {[
              { n: 1, t: '1. Select Numbers / Leads' },
              { n: 2, t: '2. Agent & Script' },
              { n: 3, t: '3. Launch / Draft' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setStep(s.n as 1 | 2 | 3)}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  step === s.n
                    ? 'bg-[#6d28d9] text-white'
                    : step > s.n
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-[#475569]'
                }`}
              >
                {s.t}
              </button>
            ))}
          </div>
        </div>

        {/* STEP 1: AUDIENCE PICKER (CLEAN SEARCH + ADD PARAMETER OR TEST NUMBERS) */}
        {step === 1 && (
          <div className="space-y-4">
            {/* Source Toggle + Selected Counter */}
            <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSourceType('COHORT')}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    sourceType === 'COHORT' ? 'bg-white text-[#6d28d9] shadow-2xs' : 'text-[#64748b]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" /> LeadPulse Database
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('UPLOAD')}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    sourceType === 'UPLOAD' ? 'bg-white text-[#6d28d9] shadow-2xs' : 'text-[#64748b]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" /> Add Test / Custom Numbers
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-full bg-violet-50 border border-violet-200 text-xs font-bold text-[#6d28d9] tabular-nums">
                  {selectedContacts.length} Selected for Calling
                </span>
                {selectedContacts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold"
                  >
                    Continue with {selectedContacts.length} Selected →
                  </button>
                )}
              </div>
            </div>

            {sourceType === 'COHORT' ? (
              <>
                {/* Clean Familiar Search + Add Parameter Filter Bar */}
                <JourneyFilterBar
                  mode="AI_CRM"
                  aiActiveTab={aiQuickTab}
                  onAiTabChange={handleQuickTabChange}
                  aiCounts={{
                    all: dbSummary.totalJourneys,
                    aiCalled: dbSummary.aiCalledJourneys,
                    aiRecovered: dbSummary.aiRecoveredJourneys,
                    directPaid: dbSummary.capturedJourneys,
                  }}
                  filters={filters}
                  onChange={setFilters}
                  summary={dbSummary}
                  filterOptions={dbFilterOptions}
                  visibleColumns={visibleCols}
                  onToggleColumn={(k) => setVisibleCols((p) => ({ ...p, [k]: !p[k] }))}
                  onResetColumns={() => setVisibleCols(ALL_COLS_VISIBLE)}
                  journeys={dbRows}
                />

                {/* Selectable Database Leads Table */}
                <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                    <div className="text-xs font-semibold text-[#334155] tabular-nums">
                      Matching Customers: <strong className="text-[#6d28d9]">{dbTotal}</strong> · Showing page {dbPage} of {dbTotalPages}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllPage}
                        className="px-3 py-1.5 rounded-xl bg-violet-50 border border-violet-200 text-xs font-bold text-[#6d28d9] hover:bg-violet-100"
                      >
                        Select All {dbRows.length} on Page
                      </button>
                      {Object.keys(selectedMap).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedMap({})}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50"
                        >
                          Clear ({Object.keys(selectedMap).length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-[#64748b] font-bold uppercase text-[10.5px] border-b border-slate-100">
                          <th className="py-2.5 px-4 w-10">Pick</th>
                          <th className="py-2.5 px-4">Customer &amp; Phone</th>
                          <th className="py-2.5 px-4">Website / Lang</th>
                          <th className="py-2.5 px-4">Amount ₹</th>
                          <th className="py-2.5 px-4">Meta / Attribution</th>
                          <th className="py-2.5 px-4">Payment Status</th>
                          <th className="py-2.5 px-4">AI Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dbLoading ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-[#64748b]">
                              Loading matching leads...
                            </td>
                          </tr>
                        ) : dbRows.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-[#64748b]">
                              No customers match your active filters. Adjust Search or + Add Parameter above.
                            </td>
                          </tr>
                        ) : (
                          dbRows.map((r) => {
                            const hasPhone = Boolean(r.phone_number && r.phone_number.replace(/\D/g, '').length >= 10);
                            const checked = Boolean(r.phone_number && selectedMap[r.phone_number]);
                            const amt = getRowAmountInr(r);
                            return (
                              <tr
                                key={r.id}
                                onClick={() => hasPhone && toggleRow(r)}
                                className={`transition-colors ${hasPhone ? 'cursor-pointer' : 'opacity-50'} ${
                                  checked ? 'bg-violet-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-2.5 px-4">
                                  <input
                                    type="checkbox"
                                    disabled={!hasPhone}
                                    checked={checked}
                                    onChange={() => {}}
                                    className="accent-[#6d28d9]"
                                  />
                                </td>
                                <td className="py-2.5 px-4">
                                  <div className="font-bold text-[#0f172a]">{r.customer_name || 'Customer'}</div>
                                  <div className="font-mono text-[10.5px] text-[#64748b]">{r.phone_number || 'No Phone'}</div>
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="px-2 py-0.5 rounded bg-violet-50 text-[#6d28d9] font-semibold">
                                    /{r.landing_funnel || 'direct'}
                                  </span>
                                  <span className="block text-[10px] text-[#64748b] mt-0.5">{r.report_language || '—'}</span>
                                </td>
                                <td className="py-2.5 px-4 font-bold tabular-nums">
                                  {amt > 0 ? `₹${amt.toLocaleString('en-IN')}` : '—'}
                                </td>
                                <td className="py-2.5 px-4 max-w-[200px] truncate">
                                  {r.meta_campaign_name ? (
                                    <span className="font-semibold text-indigo-700">{r.meta_campaign_name}</span>
                                  ) : (
                                    <span className="text-slate-400">Direct / Non-Meta</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      r.final_status === 'CAPTURED'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {r.final_status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#475569] text-[10px] font-bold">
                                    {r.ai_call_status || 'NOT_CALLED'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/50 text-xs">
                    <button
                      type="button"
                      disabled={dbPage <= 1}
                      onClick={() => setDbPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <span className="font-semibold text-[#475569] tabular-nums">
                      Page {dbPage} of {dbTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={dbPage >= dbTotalPages}
                      onClick={() => setDbPage((p) => Math.min(dbTotalPages, p + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold disabled:opacity-40"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              /* Manual Test Contact Creator + Bulk Paste */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#1e1b4b]">Add Custom / Test Calling Number</h3>
                    <p className="text-[11.5px] text-[#64748b]">
                      Enter Name and Phone Number manually to test AI calling campaigns directly without touching real customers.
                    </p>
                  </div>

                  <form onSubmit={handleAddManualContact} className="space-y-3 text-xs">
                    <div>
                      <label className="font-bold text-[#334155] block mb-1">Customer / Test Name *</label>
                      <input
                        required
                        value={testNameInput}
                        onChange={(e) => setTestNameInput(e.target.value)}
                        placeholder="e.g., Alfaz Test"
                        className="w-full h-10 rounded-xl border border-slate-200 px-3 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-[#334155] block mb-1">Phone Number (10-digit or +91) *</label>
                      <input
                        required
                        value={testPhoneInput}
                        onChange={(e) => setTestPhoneInput(e.target.value)}
                        placeholder="e.g., 7217697876"
                        className="w-full h-10 rounded-xl border border-slate-200 px-3 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-[#334155] block mb-1">Email (Optional)</label>
                      <input
                        value={testEmailInput}
                        onChange={(e) => setTestEmailInput(e.target.value)}
                        placeholder="optional@example.com"
                        className="w-full h-10 rounded-xl border border-slate-200 px-3"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white font-bold"
                    >
                      <Plus className="w-4 h-4" /> Add Test Number to List
                    </button>
                  </form>

                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <label className="font-bold text-[#334155] block">Or Paste Bulk CSV / Numbers (Phone, Name):</label>
                    <textarea
                      rows={4}
                      value={bulkCsvText}
                      onChange={(e) => setBulkCsvText(e.target.value)}
                      placeholder={"+917217697876, Test Lead 1\n+919999000001, Test Lead 2"}
                      className="w-full rounded-xl border border-slate-200 p-3 font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-[#1e1b4b]">Added Test / Custom Recipients ({selectedContacts.length})</h3>
                      {manualContacts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setManualContacts([])}
                          className="text-xs font-bold text-rose-600 hover:underline"
                        >
                          Clear Manual List
                        </button>
                      )}
                    </div>

                    {selectedContacts.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[#64748b] border border-dashed border-slate-200 rounded-xl">
                        No numbers added yet. Add a Name &amp; Phone on the left to test calling.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-[320px] overflow-y-auto border border-slate-100 rounded-xl">
                        {manualContacts.map((m) => (
                          <div key={m.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-bold text-[#0f172a]">{m.name}</div>
                              <div className="font-mono text-[11px] text-[#6d28d9]">{m.phone}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setManualContacts((prev) => prev.filter((x) => x.id !== m.id))}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Step 1 Footer */}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={selectedContacts.length === 0}
                onClick={() => setStep(2)}
                className="px-6 py-2.5 rounded-xl bg-[#6d28d9] disabled:opacity-40 text-white text-xs font-bold shadow-sm"
              >
                Next: Select Agent &amp; Script ({selectedContacts.length} Selected) →
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: AGENT, CALLER ID & SCRIPT */}
        {step === 2 && (
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3.5">
                <div>
                  <label className="font-bold text-[#334155] block mb-1">Campaign Name *</label>
                  <input
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="e.g., Vastu Offer Campaign / Testing Batch"
                    className="w-full h-10 rounded-xl border border-slate-200 px-3 font-semibold"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#334155] block mb-1">Campaign Purpose</label>
                  <select
                    value={campaignPurpose}
                    onChange={(e) => setCampaignPurpose(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 px-3 font-semibold bg-white"
                  >
                    <option value="PROMO_OFFER">Promotional / Special Offer Call</option>
                    <option value="PAYMENT_RECOVERY">Payment Failed Recovery</option>
                    <option value="UPSELL_BUMP">Upsell / Top-Up Offer</option>
                    <option value="FOLLOW_UP">VIP Follow-Up / Thank You</option>
                    <option value="TESTING">Manual Test Call</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-[#334155]">Select Voice Agent ({agents.length} Available) *</label>
                    <button type="button" onClick={onOpenAgentsTab} className="text-[11px] font-bold text-[#6d28d9] hover:underline">
                      + Create New Agent →
                    </button>
                  </div>
                  <select
                    value={agentId}
                    onChange={(e) => {
                      setAgentId(e.target.value);
                      const found = agents.find((a) => a.id === e.target.value);
                      if (found?.prompt) setCustomPrompt(found.prompt);
                    }}
                    className="w-full h-10 rounded-xl border border-slate-200 px-3 font-semibold bg-white"
                  >
                    {agents.length === 0 && <option value="">No Voice Agents Found — Create One First</option>}
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.source === 'AITELEMATE' ? 'Live AiTeleMate' : 'Local'}) · {a.useCase || 'Outbound'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#334155] block mb-1">Outbound Caller Number</label>
                  <select
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 px-3 font-semibold bg-white"
                  >
                    {phoneNumbers.length === 0 ? (
                      <option value="">+919429391615 (Default Vastu Shikhar Line)</option>
                    ) : (
                      phoneNumbers.map((pn: any) => (
                        <option key={pn.id} value={pn.id}>
                          {pn.number} — {pn.label || 'Caller Line'}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#334155] block mb-1 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#6d28d9]" /> Offer / Checkout Link (Metadata Variable)
                  </label>
                  <input
                    value={whatsappLink}
                    onChange={(e) => setWhatsappLink(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 px-3 font-mono text-[11.5px]"
                  />
                </div>
              </div>

              <div className="flex flex-col">
                <label className="font-bold text-[#334155] block mb-1">Agent Script / System Prompt</label>
                <textarea
                  rows={12}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Write or refine what the Voice Agent should speak during this campaign..."
                  className="w-full flex-1 rounded-xl border border-slate-200 p-3 text-xs leading-relaxed"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-[#334155]"
              >
                ← Back to Audience
              </button>
              <button
                type="button"
                disabled={!campaignName.trim() || !agentId}
                onClick={() => setStep(3)}
                className="px-6 py-2.5 rounded-xl bg-[#6d28d9] disabled:opacity-40 text-white font-bold"
              >
                Next: Review &amp; Launch →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: REVIEW & SAFETY GATE */}
        {step === 3 && (
          <div className="bg-white rounded-2xl p-6 border border-[#eef0f6] shadow-theme-card space-y-5 text-xs">
            <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-emerald-50/50 border border-violet-200 p-5 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-[#1e1b4b]">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Final Campaign Review
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200/80">
                  <span className="text-[#64748b] block">Campaign Title &amp; Purpose</span>
                  <strong className="text-[#0f172a] text-sm">{campaignName}</strong>
                  <span className="block text-[10.5px] text-[#6d28d9] font-semibold mt-0.5">{campaignPurpose}</span>
                </div>
                <div className="bg-white rounded-xl p-3.5 border border-slate-200/80">
                  <span className="text-[#64748b] block">Total Recipients to Call</span>
                  <strong className="text-lg text-[#6d28d9] tabular-nums">{selectedContacts.length} Numbers</strong>
                  <span className="block text-[10.5px] text-[#64748b] truncate">
                    {selectedContacts.slice(0, 3).map((c) => c.phone).join(', ')}
                  </span>
                </div>
                <div className="bg-white rounded-xl p-3.5 border border-slate-200/80">
                  <span className="text-[#64748b] block">Voice Agent &amp; Caller Line</span>
                  <strong className="text-[#0f172a]">
                    {agents.find((a) => a.id === agentId)?.name || 'Selected Agent'}
                  </strong>
                  <span className="block text-[10.5px] font-mono text-emerald-700 mt-0.5">
                    From {phoneNumbers.find((p: any) => p.id === phoneNumberId)?.number || primaryCaller?.number || '+919429391615'}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <strong>Safe Dispatch Rule:</strong> Clicking <em>Save as Draft</em> stores this campaign with <strong>0 calls dialed</strong>. Real AiTeleMate phone calls ONLY initiate when you click <strong>Launch Real Calls Now</strong> and confirm.
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-[#334155]"
              >
                ← Back
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitCampaign('DRAFT')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#0f172a] font-bold"
                >
                  Save as Draft (0 Calls)
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmLaunchOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Launch Real Calls Now ({selectedContacts.length})</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Final Confirmation Popup */}
        {confirmLaunchOpen && (
          <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#0f172a]">Confirm Live AiTeleMate Campaign Dial</h4>
                <button type="button" onClick={() => setConfirmLaunchOpen(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <p className="text-[#475569]">
                This will immediately dial <strong>{selectedContacts.length} real phone calls</strong> via AiTeleMate from{' '}
                <strong>{phoneNumbers.find((p: any) => p.id === phoneNumberId)?.number || primaryCaller?.number || '+919429391615'}</strong>.
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                <div><strong>Campaign:</strong> {campaignName}</div>
                <div><strong>Agent:</strong> {agents.find((a) => a.id === agentId)?.name || 'Selected Agent'}</div>
                <div><strong>Sample Numbers:</strong> {selectedContacts.slice(0, 3).map((c) => c.phone).join(', ')}</div>
              </div>
              {launchError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700 font-semibold">
                  {launchError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmLaunchOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitCampaign('LAUNCH_NOW')}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {submitting ? 'Dispatching...' : `Confirm & Dial ${selectedContacts.length} Calls`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===================== MAIN CAMPAIGNS LIST PAGE (/dashboard/ai-telemate/campaigns) =====================
  return (
    <div className="space-y-5">
      {/* Top Status & Primary Actions */}
      <div className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold ${
              campaignsData.connected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${campaignsData.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            {campaignsData.connected ? 'AiTeleMate REST API Live' : 'AiTeleMate Offline / Check Key'}
          </span>

          <span className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#334155] tabular-nums">
            Caller Line: {primaryCaller?.number || '+919429391615'}
          </span>

          <span className="px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 text-xs font-bold text-[#6d28d9] tabular-nums">
            Credits: {campaignsData.credits !== null ? campaignsData.credits.toLocaleString('en-IN') : '—'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncCalls}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#0f172a]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#6d28d9] ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing Calls...' : 'Sync Call Outcomes'}</span>
          </button>

          <button
            type="button"
            onClick={openCreatePage}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-[#7c3aed] hover:from-[#4f46e5] hover:to-[#6d28d9] text-white text-xs font-bold shadow-sm shadow-purple-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Create Calling Campaign</span>
          </button>
        </div>
      </div>

      {/* 4 Campaign KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-violet-100 border-t-[3px] border-t-[#7c3aed] p-4 shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>LeadPulse Campaigns</span>
            <Megaphone className="w-4 h-4 text-[#7c3aed]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#0f172a] tabular-nums">{localCampaigns.length}</div>
          <div className="mt-1 text-[11px] text-[#64748b] tabular-nums">{remoteCampaigns.length} Remote on AiTeleMate</div>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-100 border-t-[3px] border-t-indigo-500 p-4 shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Campaign Calls Dialed</span>
            <PhoneCall className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-700 tabular-nums">{totalDispatched}</div>
          <div className="mt-1 text-[11px] text-[#64748b]">Strictly gated to Campaigns only</div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 border-t-[3px] border-t-emerald-500 p-4 shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Available Voice Agents</span>
            <Bot className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">{agents.length}</div>
          <div className="mt-1 text-[11px] text-[#64748b]">Synced with AiTeleMate + Local</div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-100 border-t-[3px] border-t-amber-500 p-4 shadow-theme-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>AiTeleMate Balance</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {campaignsData.credits !== null ? campaignsData.credits.toLocaleString('en-IN') : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">Auto-dial blocked outside Campaigns</div>
        </div>
      </div>

      {/* Campaigns History & Remote Tabs */}
      <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setListView('LOCAL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                listView === 'LOCAL' ? 'bg-[#6d28d9] text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              LeadPulse Campaigns ({localCampaigns.length})
            </button>
            <button
              type="button"
              onClick={() => setListView('REMOTE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                listView === 'REMOTE' ? 'bg-[#6d28d9] text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              AiTeleMate Account History ({remoteCampaigns.length})
            </button>
          </div>
          <span className="text-[11px] font-medium text-[#64748b]">
            Drafts stay paused with 0 calls until you click Launch Now
          </span>
        </div>

        <div className="overflow-x-auto">
          {listView === 'LOCAL' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[#64748b] font-bold uppercase text-[10.5px] border-b border-slate-100">
                  <th className="py-3 px-4">Campaign &amp; Purpose</th>
                  <th className="py-3 px-4">Voice Agent &amp; Caller</th>
                  <th className="py-3 px-4">Source / Filter</th>
                  <th className="py-3 px-4">Dispatched / Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {localCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#64748b]">
                      0 Campaigns created yet. Click <strong>Create Calling Campaign</strong> above to select customers or test numbers on the next page.
                    </td>
                  </tr>
                ) : (
                  localCampaigns.map((c: any) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#0f172a]">{c.name}</div>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-violet-50 text-[#6d28d9] text-[10px] font-bold">
                          {c.goal_type || c.cohort_filter || c.source_type}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#334155]">{c.agent_name}</div>
                        <div className="font-mono text-[10.5px] text-[#64748b]">{c.caller_number || '+919429391615'}</div>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#475569] max-w-[200px]">
                        <span>{c.cohort_filter === 'MANUAL_TEST' ? 'Manual Test Numbers' : (c.source_type || 'Database Filter')}</span>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-bold">
                        <span className="text-emerald-700">{c.dispatched_contacts || 0}</span> / {c.total_contacts || 0}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === 'DISPATCHED'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : c.status === 'DRAFT'
                                ? 'bg-slate-100 border-slate-300 text-slate-700'
                                : c.status === 'FAILED'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.last_error && (
                          <div className="text-[10px] text-rose-600 max-w-[160px] truncate mt-0.5" title={c.last_error}>
                            {c.last_error}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#64748b]">{new Date(c.created_at).toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {Array.isArray(c.contacts_json) && c.contacts_json.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewContactsRow(c)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-[#334155] font-bold hover:bg-slate-100"
                          >
                            <FileText className="w-3 h-3 inline mr-1" />Targets
                          </button>
                        )}
                        {c.status === 'DRAFT' && (
                          <button
                            type="button"
                            disabled={draftLaunchingId === c.id}
                            onClick={() => handleLaunchSavedDraft(c)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {draftLaunchingId === c.id ? 'Dialing...' : 'Launch Now'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const idToDelete = c.id;
                            setDeletedIds((prev) => new Set(prev).add(idToDelete));
                            try {
                              await themeLabApi.deleteAiVoiceCampaign(idToDelete);
                              void (onRefreshCampaignsOnly ? onRefreshCampaignsOnly() : onRefreshAll()).catch(() => null);
                            } catch (err: any) {
                              setDeletedIds((prev) => {
                                const next = new Set(prev);
                                next.delete(idToDelete);
                                return next;
                              });
                              onBanner({ type: 'err', text: err?.message || 'Failed to delete campaign.' });
                            }
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="Delete campaign record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[#64748b] font-bold uppercase text-[10.5px] border-b border-slate-100">
                  <th className="py-3 px-4">Remote Campaign</th>
                  <th className="py-3 px-4">Voice Agent</th>
                  <th className="py-3 px-4">Processed / Total</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-4">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {remoteCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#64748b]">
                      No remote AiTeleMate campaigns found.
                    </td>
                  </tr>
                ) : (
                  remoteCampaigns.map((rc: any) => (
                    <tr key={rc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-[#0f172a]">{rc.name}</td>
                      <td className="py-3 px-4">{rc.agentName || rc.agentId || '—'}</td>
                      <td className="py-3 px-4 tabular-nums font-bold">
                        {rc.processedContacts}/{rc.totalContacts} ({rc.progressPercentage || 0}%)
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          {rc.state}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#64748b]">
                        {rc.createdAt ? new Date(rc.createdAt).toLocaleString('en-IN') : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Inspect Targeted Contacts Modal */}
      {viewContactsRow && (
        <div className="fixed inset-0 z-[70] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <strong className="text-sm text-[#0f172a]">
                {viewContactsRow.name} — Target List ({viewContactsRow.contacts_json?.length || 0})
              </strong>
              <button type="button" onClick={() => setViewContactsRow(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-slate-100">
              {(viewContactsRow.contacts_json || []).map((c: any, idx: number) => (
                <div key={idx} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#0f172a]">{c.name || 'Customer'}</div>
                    <div className="text-[10.5px] text-[#64748b]">{c.email || c.metadata?.funnel || '—'}</div>
                  </div>
                  <span className="font-mono font-bold text-[#6d28d9]">{c.phone}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
