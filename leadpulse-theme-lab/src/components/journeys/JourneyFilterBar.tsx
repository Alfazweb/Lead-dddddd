'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  JourneyFilterState,
  JourneySummary,
  CustomerJourneyItem,
} from '../../lib/types';
import { exportToXLSX } from '../../utils/exportUtils';
import { EnterpriseDateRangePicker } from '../ui/EnterpriseDateRangePicker';
import {
  Search,
  Filter,
  X,
  ChevronRight,
  Check,
  Download,
  Columns,
  RotateCcw,
  RefreshCw,
  CreditCard,
  AlertOctagon,
  TrendingUp,
  Layers,
  Film,
  Globe,
  MessageSquare,
  MapPin,
  Sparkles,
  Home,
  ShieldCheck,
  Bot,
  PhoneCall,
} from 'lucide-react';

export interface JourneyColumnConfig {
  key: string;
  label: string;
  defaultVisible: boolean;
}

export const ALL_JOURNEY_COLUMNS: JourneyColumnConfig[] = [
  { key: 'customer', label: 'Customer Profile', defaultVisible: true },
  { key: 'phone', label: 'Phone Number', defaultVisible: true },
  { key: 'email', label: 'Email Address', defaultVisible: true },
  { key: 'funnel', label: 'Landing Funnel', defaultVisible: true },
  { key: 'language', label: 'Report Language', defaultVisible: true },
  { key: 'plan', label: 'Product Plan', defaultVisible: true },
  { key: 'upgrade', label: 'Upgrade Taken', defaultVisible: true },
  { key: 'failedCount', label: 'Failed Attempts', defaultVisible: true },
  { key: 'finalStatus', label: 'Final Status', defaultVisible: true },
  { key: 'revenue', label: 'Captured Revenue', defaultVisible: true },
  { key: 'netRevenue', label: 'Net Settlement', defaultVisible: true },
  { key: 'feeTax', label: 'Fee & Tax', defaultVisible: false },
  { key: 'method', label: 'Payment Method', defaultVisible: true },
  { key: 'orderId', label: 'Razorpay Order ID', defaultVisible: true },
  { key: 'paymentId', label: 'Razorpay Payment ID', defaultVisible: true },
  { key: 'failureReason', label: 'Last Failure Reason', defaultVisible: true },
  { key: 'aiTelemateStatus', label: 'AI Telemate Status', defaultVisible: true },
  { key: 'aiCallAttempts', label: 'AI Call Attempts', defaultVisible: true },
  { key: 'aiCallDuration', label: 'AI Call Duration', defaultVisible: true },
  { key: 'aiCallOutcome', label: 'AI Call Outcome', defaultVisible: true },
  { key: 'aiRecoveryLink', label: 'AI Recovery Link / Rev', defaultVisible: true },
  { key: 'aiSentiment', label: 'AI Sentiment', defaultVisible: true },
  { key: 'aiLeadCategory', label: 'AI Score & Bucket', defaultVisible: true },
  { key: 'aiSummaryRec', label: 'AI Summary & Audio', defaultVisible: true },
  { key: 'aiNextAction', label: 'AI Next Action', defaultVisible: true },
  { key: 'metaCampaign', label: 'Meta Campaign', defaultVisible: true },
  { key: 'metaAdset', label: 'Meta Ad Set', defaultVisible: true },
  { key: 'metaAd', label: 'Meta Ad & Creative', defaultVisible: true },
  { key: 'placement', label: 'Placement', defaultVisible: true },
  { key: 'attribution', label: 'Meta Attribution', defaultVisible: true },
  { key: 'adSpend', label: 'Ad Spend (Day)', defaultVisible: true },
  { key: 'property', label: 'Property & Direction', defaultVisible: true },
  { key: 'timestamp', label: 'Last Activity (IST)', defaultVisible: true },
];

export type AiCrmQuickTabId = 'FAILED_UNCALLED' | 'ALL' | 'AI_CALLED' | 'AI_LINK_SENT' | 'AI_RECOVERED' | 'CAPTURED';
export type NoPaymentQuickTabId = 'ALL' | 'SCHEDULED' | 'CALLED' | 'WA_SENT';

interface JourneyFilterBarProps {
  filters: JourneyFilterState;
  onChange: React.Dispatch<React.SetStateAction<JourneyFilterState>>;
  summary: JourneySummary;
  filterOptions: {
    funnels?: string[];
    languages?: string[];
    placements?: string[];
    methods?: string[];
    property_types?: string[];
    attribution_statuses?: string[];
    ai_call_statuses?: string[];
    ai_call_outcomes?: string[];
    campaigns?: Array<{ campaign_id: string; campaign_name: string }>;
    adsets?: Array<{ adset_id: string; adset_name: string }>;
    ads?: Array<{ ad_id: string; ad_name: string }>;
  };
  visibleColumns: Record<string, boolean>;
  onToggleColumn: (key: string) => void;
  onResetColumns: () => void;
  journeys: CustomerJourneyItem[];
  onRebuild?: () => Promise<void>;
  isRebuilding?: boolean;
  mode?: 'LEAD_MANAGEMENT' | 'AI_CRM' | 'NO_PAYMENT';
  hideDatePicker?: boolean;
  aiActiveTab?: AiCrmQuickTabId;
  onAiTabChange?: (tab: AiCrmQuickTabId) => void;
  aiCounts?: {
    failedUncalled?: number;
    all?: number;
    aiCalled?: number;
    waLinkSent?: number;
    aiRecovered?: number;
    directPaid?: number;
  };
  noPaymentActiveTab?: NoPaymentQuickTabId;
  onNoPaymentTabChange?: (tab: NoPaymentQuickTabId) => void;
  noPaymentCounts?: {
    all?: number;
    scheduled?: number;
    called?: number;
    waSent?: number;
  };
}

export const JourneyFilterBar: React.FC<JourneyFilterBarProps> = ({
  filters,
  onChange,
  summary,
  filterOptions,
  visibleColumns,
  onToggleColumn,
  onResetColumns,
  journeys,
  onRebuild,
  isRebuilding = false,
  mode = 'LEAD_MANAGEMENT',
  hideDatePicker = false,
  aiActiveTab = 'FAILED_UNCALLED',
  onAiTabChange,
  aiCounts,
  noPaymentActiveTab = 'ALL',
  onNoPaymentTabChange,
  noPaymentCounts,
}) => {
  type FilterCategoryId = 'COMBINED' | 'RAZORPAY' | 'META' | 'LANDING' | 'AI';
  type SourceBucketId = 'RAZORPAY' | 'META' | 'LANDING' | 'AI';

  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [filterScope, setFilterScope] = useState<FilterCategoryId>('COMBINED');
  const [hoveredSource, setHoveredSource] = useState<SourceBucketId>('RAZORPAY');
  const [hoveredParam, setHoveredParam] = useState<string>(mode === 'NO_PAYMENT' ? 'landingFunnel' : 'finalStatus');
  const [optionSearch, setOptionSearch] = useState('');
  const [isColumnsOpen, setIsColumnsOpen] = useState(false);

  const filterRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setIsFilterMenuOpen(false);
      if (colsRef.current && !colsRef.current.contains(e.target as Node)) setIsColumnsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const quickTabs: Array<{ id: JourneyFilterState['quickTab']; label: string; count: number; alert?: boolean }> = [
    { id: 'ALL', label: 'All Customer Journeys', count: summary.totalJourneys },
    { id: 'CAPTURED', label: 'Captured Customers', count: summary.capturedJourneys },
    { id: 'FAILED_ONLY', label: 'Failed Only (Last End Failed)', count: summary.failedOnlyJourneys, alert: true },
    { id: 'RECOVERED', label: 'Recovered After Fails', count: summary.recoveredJourneys },
    { id: 'UPGRADED', label: 'Upgraded / Bump', count: summary.upgradedJourneys },
  ];

  const handleQuickTab = (tabId: JourneyFilterState['quickTab']) => {
    onChange((prev) => {
      if (tabId === 'CAPTURED') return { ...prev, quickTab: tabId, finalStatus: 'CAPTURED', recoveredOnly: false, upgradeStatus: 'ALL' };
      if (tabId === 'FAILED_ONLY') return { ...prev, quickTab: tabId, finalStatus: 'FAILED', recoveredOnly: false, upgradeStatus: 'ALL' };
      if (tabId === 'RECOVERED') return { ...prev, quickTab: tabId, finalStatus: 'CAPTURED', recoveredOnly: true, upgradeStatus: 'ALL' };
      if (tabId === 'UPGRADED') return { ...prev, quickTab: tabId, finalStatus: 'ALL', recoveredOnly: false, upgradeStatus: 'ANY_UPGRADE' };
      return { ...prev, quickTab: 'ALL', finalStatus: 'ALL', recoveredOnly: false, upgradeStatus: 'ALL' };
    });
  };

  const parameterDefinitions: Array<{
    key: string;
    category: SourceBucketId;
    label: string;
    icon: any;
    multi?: boolean;
    options: Array<{ value: string; label: string }>;
  }> = [
    {
      key: 'finalStatus',
      category: 'RAZORPAY',
      label: 'Final Outcome (Last End)',
      icon: CreditCard,
      multi: true,
      options: [
        { value: 'CAPTURED', label: 'CAPTURED (Paid / Recovered)' },
        { value: 'FAILED', label: 'FAILED ONLY (Never Paid)' },
      ],
    },
    {
      key: 'paymentMethod',
      category: 'RAZORPAY',
      label: 'Payment Method',
      icon: CreditCard,
      multi: true,
      options: (filterOptions.methods || ['upi', 'card', 'netbanking', 'wallet']).map((m) => ({ value: m, label: m.toUpperCase() })),
    },
    {
      key: 'minFailedCount',
      category: 'RAZORPAY',
      label: 'Failed Attempts Count',
      icon: AlertOctagon,
      multi: false,
      options: [
        { value: '1', label: '1+ Failed Attempts' },
        { value: '2', label: '2+ Failed Attempts' },
        { value: '3', label: '3+ Failed Attempts' },
        { value: '5', label: '5+ Failed Attempts' },
      ],
    },
    {
      key: 'upgradeStatus',
      category: 'RAZORPAY',
      label: 'Upgrade / Bump Status',
      icon: Sparkles,
      multi: true,
      options: [
        { value: 'ANY_UPGRADE', label: 'Any Upgrade / Bump Taken' },
        { value: 'CAPTURED', label: 'Upgrade Taken (₹1,799)' },
        { value: 'BUMP_CAPTURED', label: 'Consultation Bump Taken' },
        { value: 'FAILED', label: 'Upgrade Failed' },
        { value: 'NOT_TAKEN', label: 'No Upgrade Taken' },
      ],
    },
    {
      key: 'metaCampaignId',
      category: 'META',
      label: 'Meta Campaign',
      icon: TrendingUp,
      multi: true,
      options: (filterOptions.campaigns || []).map((c) => ({ value: c.campaign_id, label: c.campaign_name })),
    },
    {
      key: 'metaAdsetId',
      category: 'META',
      label: 'Meta Ad Set',
      icon: Layers,
      multi: true,
      options: (filterOptions.adsets || []).map((a) => ({ value: a.adset_id, label: `${a.adset_name} (${a.adset_id})` })),
    },
    {
      key: 'metaAdId',
      category: 'META',
      label: 'Meta Ad / Video',
      icon: Film,
      multi: true,
      options: (filterOptions.ads || []).map((a) => ({ value: a.ad_id, label: a.ad_name })),
    },
    {
      key: 'placement',
      category: 'META',
      label: 'Placement / Medium',
      icon: MapPin,
      multi: true,
      options: (filterOptions.placements || []).map((p) => ({ value: p, label: p.replace(/_/g, ' ') })),
    },
    {
      key: 'attributionStatus',
      category: 'META',
      label: 'Meta Attribution Match',
      icon: ShieldCheck,
      multi: true,
      options: (filterOptions.attribution_statuses || []).map((s) => ({ value: s, label: s.replace(/_/g, ' ') })),
    },
    {
      key: 'landingFunnel',
      category: 'LANDING',
      label: 'Landing Funnel (Route)',
      icon: Globe,
      multi: true,
      options: (filterOptions.funnels || ['fb4', 'sales', 'fb1', 'main', 'qr_direct']).map((f) => ({ value: f, label: `/${f}` })),
    },
    {
      key: 'reportLanguage',
      category: 'LANDING',
      label: 'Report Language',
      icon: MessageSquare,
      multi: true,
      options: (filterOptions.languages || []).map((l) => ({ value: l, label: l })),
    },
    {
      key: 'propertyType',
      category: 'LANDING',
      label: 'Property Type',
      icon: Home,
      multi: true,
      options: (filterOptions.property_types || ['Own Property', 'Rental Property']).map((p) => ({ value: p, label: p })),
    },
    {
      key: 'aiCallStatus',
      category: 'AI',
      label: 'AI Telemate Call Status',
      icon: Bot,
      multi: true,
      options: [
        { value: 'NOT_CALLED', label: 'Awaiting AI Call (Not Called)' },
        { value: 'NOT_REQUIRED', label: 'Direct Paid (No AI Call Needed)' },
        { value: 'QUEUED', label: 'Queued for AI Call' },
        { value: 'CONNECTED', label: 'AI Call Connected' },
        { value: 'PAYMENT_LINK_SENT', label: 'Payment Link Sent by AI' },
        { value: 'RECOVERED_BY_AI', label: 'Recovered by AI Telemate' },
        { value: 'NO_ANSWER', label: 'No Answer / Voicemail' },
      ],
    },
    {
      key: 'aiCallOutcome',
      category: 'AI',
      label: 'AI Telemate Outcome',
      icon: PhoneCall,
      multi: true,
      options: (filterOptions.ai_call_outcomes && filterOptions.ai_call_outcomes.length > 0
        ? filterOptions.ai_call_outcomes
        : ['Pending Integration']
      ).map((o) => ({ value: o, label: o })),
    },
    {
      key: 'aiSentiment',
      category: 'AI',
      label: 'AI Intent & Sentiment',
      icon: Sparkles,
      multi: true,
      options: [
        { value: 'HOT', label: 'Hot Lead (High Intent)' },
        { value: 'WARM', label: 'Warm Lead (Interested)' },
        { value: 'COLD', label: 'Cold Lead' },
        { value: 'POSITIVE', label: 'Positive Call Sentiment' },
        { value: 'NEUTRAL', label: 'Neutral Call Sentiment' },
        { value: 'NEGATIVE', label: 'Negative / Declined Sentiment' },
      ],
    },
    {
      key: 'aiRecoveryLink',
      category: 'AI',
      label: 'WA Recovery Link',
      icon: MessageSquare,
      multi: false,
      options: [
        { value: 'SENT', label: 'WhatsApp Payment Link Sent' },
        { value: 'NOT_SENT', label: 'No WA Link Sent Yet' },
      ],
    },
  ];

  const sourceBuckets: Array<{ id: SourceBucketId; label: string; desc: string; icon: any }> = [
    ...(mode !== 'NO_PAYMENT'
      ? [{ id: 'RAZORPAY' as SourceBucketId, label: 'Razorpay Gateway', desc: 'Outcome, method, retries, bump', icon: CreditCard }]
      : []),
    { id: 'META', label: 'Meta Ads Engine', desc: 'Campaign, ad set, creative, Reels', icon: TrendingUp },
    { id: 'LANDING', label: 'Landing Pages & CRM', desc: 'Routes /palmistry /fb4, language', icon: Globe },
    { id: 'AI', label: 'AI Telemate', desc: 'Recovery calls & outcomes', icon: Bot },
  ];

  const getSelectedValues = (key: string): string[] => {
    if (key === 'minFailedCount') return filters.minFailedCount > 0 ? [String(filters.minFailedCount)] : [];
    const raw = String((filters as any)[key] || 'ALL');
    if (!raw || raw === 'ALL') return [];
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  };

  const toggleFilterParam = (key: string, val: string, multi = true) => {
    onChange((prev) => {
      if (key === 'minFailedCount') {
        const num = val === 'ALL' ? 0 : parseInt(val, 10);
        return { ...prev, minFailedCount: prev.minFailedCount === num ? 0 : num };
      }
      if (val === 'ALL') {
        return { ...prev, quickTab: 'ALL', [key]: 'ALL' };
      }
      const raw = String((prev as any)[key] || 'ALL');
      const existing = raw && raw !== 'ALL' ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (!multi) {
        return { ...prev, quickTab: 'ALL', [key]: existing.includes(val) ? 'ALL' : val };
      }
      const next = existing.includes(val) ? existing.filter((v) => v !== val) : [...existing, val];
      return { ...prev, quickTab: 'ALL', [key]: next.length > 0 ? next.join(',') : 'ALL' };
    });
  };

  const getCategorySelectedCount = (bucket: SourceBucketId) =>
    parameterDefinitions
      .filter((p) => p.category === bucket)
      .reduce((acc, p) => acc + getSelectedValues(p.key).length, 0);

  const visibleParameters =
    filterScope === 'COMBINED'
      ? parameterDefinitions.filter((p) => p.category === hoveredSource)
      : parameterDefinitions.filter((p) => p.category === filterScope);

  const activeParamDef =
    visibleParameters.find((p) => p.key === hoveredParam) ||
    visibleParameters[0] ||
    parameterDefinitions[0];

  const filteredParamOptions = activeParamDef.options.filter((opt) =>
    !optionSearch.trim()
      ? true
      : opt.label.toLowerCase().includes(optionSearch.trim().toLowerCase()),
  );

  const clearAllFilters = () => {
    onChange((prev) => ({
      ...prev,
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
      search: '',
    }));
    if (mode === 'AI_CRM' && onAiTabChange) {
      onAiTabChange('ALL');
    }
  };

  const activeChips: Array<{ key: string; label: string; value: string; onRemove: () => void }> = [];
  if (filters.finalStatus !== 'ALL') activeChips.push({ key: 'finalStatus', label: 'Final Status', value: filters.finalStatus, onRemove: () => onChange((p) => ({ ...p, quickTab: 'ALL', finalStatus: 'ALL' })) });
  if (filters.recoveredOnly) activeChips.push({ key: 'recoveredOnly', label: 'Journey', value: 'Recovered After Fails', onRemove: () => onChange((p) => ({ ...p, quickTab: 'ALL', recoveredOnly: false })) });
  if (filters.minFailedCount > 0) activeChips.push({ key: 'minFailedCount', label: 'Min Failed', value: `${filters.minFailedCount}+`, onRemove: () => onChange((p) => ({ ...p, minFailedCount: 0 })) });
  if (filters.upgradeStatus !== 'ALL') activeChips.push({ key: 'upgradeStatus', label: 'Upgrade', value: filters.upgradeStatus, onRemove: () => onChange((p) => ({ ...p, quickTab: 'ALL', upgradeStatus: 'ALL' })) });
  if (filters.landingFunnel !== 'ALL') activeChips.push({ key: 'landingFunnel', label: 'Funnel', value: `/${filters.landingFunnel}`, onRemove: () => onChange((p) => ({ ...p, landingFunnel: 'ALL' })) });
  if (filters.reportLanguage !== 'ALL') activeChips.push({ key: 'reportLanguage', label: 'Language', value: filters.reportLanguage, onRemove: () => onChange((p) => ({ ...p, reportLanguage: 'ALL' })) });
  if (filters.metaCampaignId !== 'ALL') {
    const names = filters.metaCampaignId
      .split(',')
      .map((id) => filterOptions.campaigns?.find((c) => c.campaign_id === id.trim())?.campaign_name || id.trim());
    activeChips.push({ key: 'metaCampaignId', label: 'Campaign', value: names.join(', '), onRemove: () => onChange((p) => ({ ...p, metaCampaignId: 'ALL' })) });
  }
  if (filters.metaAdsetId !== 'ALL') {
    const names = filters.metaAdsetId
      .split(',')
      .map((id) => filterOptions.adsets?.find((a) => a.adset_id === id.trim())?.adset_name || id.trim());
    activeChips.push({ key: 'metaAdsetId', label: 'Ad Set', value: names.join(', '), onRemove: () => onChange((p) => ({ ...p, metaAdsetId: 'ALL' })) });
  }
  if (filters.metaAdId !== 'ALL') {
    const names = filters.metaAdId
      .split(',')
      .map((id) => filterOptions.ads?.find((a) => a.ad_id === id.trim())?.ad_name || id.trim());
    activeChips.push({ key: 'metaAdId', label: 'Ad', value: names.join(', '), onRemove: () => onChange((p) => ({ ...p, metaAdId: 'ALL' })) });
  }
  if (filters.placement !== 'ALL') activeChips.push({ key: 'placement', label: 'Placement', value: filters.placement, onRemove: () => onChange((p) => ({ ...p, placement: 'ALL' })) });
  if (filters.attributionStatus !== 'ALL') activeChips.push({ key: 'attributionStatus', label: 'Attribution', value: filters.attributionStatus, onRemove: () => onChange((p) => ({ ...p, attributionStatus: 'ALL' })) });
  if (filters.paymentMethod !== 'ALL') activeChips.push({ key: 'paymentMethod', label: 'Method', value: filters.paymentMethod.toUpperCase(), onRemove: () => onChange((p) => ({ ...p, paymentMethod: 'ALL' })) });
  if (filters.propertyType !== 'ALL') activeChips.push({ key: 'propertyType', label: 'Property', value: filters.propertyType, onRemove: () => onChange((p) => ({ ...p, propertyType: 'ALL' })) });
  if (filters.aiCallStatus !== 'ALL') activeChips.push({ key: 'aiCallStatus', label: 'AI Telemate', value: filters.aiCallStatus.replace(/_/g, ' '), onRemove: () => onChange((p) => ({ ...p, aiCallStatus: 'ALL' })) });
  if (filters.aiCallOutcome !== 'ALL') activeChips.push({ key: 'aiCallOutcome', label: 'AI Outcome', value: filters.aiCallOutcome, onRemove: () => onChange((p) => ({ ...p, aiCallOutcome: 'ALL' })) });
  if (filters.aiSentiment && filters.aiSentiment !== 'ALL') activeChips.push({ key: 'aiSentiment', label: 'AI Intent', value: filters.aiSentiment, onRemove: () => onChange((p) => ({ ...p, aiSentiment: 'ALL' })) });
  if (filters.aiRecoveryLink && filters.aiRecoveryLink !== 'ALL') activeChips.push({ key: 'aiRecoveryLink', label: 'WA Link', value: filters.aiRecoveryLink === 'SENT' ? 'Sent' : 'Not Sent', onRemove: () => onChange((p) => ({ ...p, aiRecoveryLink: 'ALL' })) });

  const handleExport = () => {
    const rows = journeys.map((j) => ({
      'Customer ID': j.unique_customer_id || 'N/A',
      'Customer Name': j.customer_name,
      'Phone Number': j.phone_number || 'N/A',
      'Email Address': j.email_id || 'N/A',
      'Landing Funnel': j.landing_funnel ? `/${j.landing_funnel}` : 'N/A',
      'Report Language': j.report_language || 'N/A',
      'Product Plan': j.product_plan || 'N/A',
      'Upgrade Taken': j.upgrade_status,
      'Upgrade Amount (INR)': Number(j.upgrade_amount_inr || 0),
      'Total Attempts': j.total_attempts_count,
      'Failed Attempts': j.failed_attempts_count,
      'Recovered After Failure': j.recovered_after_failure ? 'YES' : 'NO',
      'Final Status': j.final_status,
      'Captured Revenue (INR)': Number(j.total_captured_revenue_inr || 0),
      'Fee (INR)': Number(j.total_fee_inr || 0),
      'Tax (INR)': Number(j.total_tax_inr || 0),
      'Net Settlement (INR)': Number(j.total_net_revenue_inr || 0),
      'Payment Method': j.payment_method || 'N/A',
      'VPA / Bank': j.payment_vpa_or_bank || 'N/A',
      'Latest Order ID': j.latest_razorpay_order_id || 'N/A',
      'Latest Payment ID': j.latest_razorpay_payment_id || 'N/A',
      'Failure Reason': j.last_failure_reason || '',
      'AI Telemate Status': j.ai_call_status || 'NOT_CALLED',
      'AI Call Attempts': j.ai_call_attempts || 0,
      'AI Call Duration (sec)': j.ai_call_duration_sec || 0,
      'AI Call Outcome': j.ai_call_outcome || '',
      'AI Recovery Link Sent': j.ai_recovery_link_sent ? 'YES' : 'NO',
      'AI Recovered Revenue (INR)': Number(j.ai_recovered_revenue_inr || 0),
      'Meta Campaign': j.meta_campaign_name || 'Direct / No UTM',
      'Meta Campaign ID': j.meta_campaign_id || '',
      'Meta Ad Set': j.meta_adset_name || '',
      'Meta Ad Set ID': j.meta_adset_id || '',
      'Meta Ad': j.meta_ad_name || '',
      'Meta Ad ID': j.meta_ad_id || '',
      'Meta Creative': j.meta_creative_name || '',
      'Placement': j.placement || 'Direct',
      'Attribution Status': j.attribution_status || '',
      'Ad Day Spend (INR)': Number(j.ad_day_spend_inr || 0),
      'Property Type': j.property_type || '',
      'Entrance Direction': j.entrance_direction || '',
      'Last Activity (IST)': j.last_attempt_at ? new Date(j.last_attempt_at).toLocaleString('en-IN') : '',
    }));
    exportToXLSX(rows, `LeadPulse_Customer_Journeys_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="w-full min-w-0 bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card p-4 space-y-3.5">
      {/* Row 1: Smart Quick Tabs + Exclude Test Toggle + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#f1f5f9]">
        <div className="flex flex-wrap items-center gap-1.5">
          {mode === 'NO_PAYMENT' ? (
            [
              { id: 'ALL' as NoPaymentQuickTabId, label: 'All No-Payment Leads', count: noPaymentCounts?.all ?? summary.totalJourneys },
              { id: 'SCHEDULED' as NoPaymentQuickTabId, label: 'AI Call Scheduled', count: noPaymentCounts?.scheduled ?? 0 },
              { id: 'CALLED' as NoPaymentQuickTabId, label: 'AI Called', count: noPaymentCounts?.called ?? 0 },
              { id: 'WA_SENT' as NoPaymentQuickTabId, label: 'WhatsApp Follow-Up Sent', count: noPaymentCounts?.waSent ?? 0 },
            ].map((tab) => {
              const isActive = noPaymentActiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNoPaymentTabChange?.(tab.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#6366f1] to-[#7c3aed] text-white shadow-sm shadow-purple-500/20'
                      : 'bg-[#f8fafc] text-[#0f172a] border border-[#e2e8f0] hover:border-purple-300 hover:bg-purple-50/40'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#ede9fe] text-[#7c3aed]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })
          ) : mode === 'AI_CRM' && onAiTabChange ? (
            (
              [
                { id: 'FAILED_UNCALLED', label: 'Uncalled Failed Queue', count: aiCounts?.failedUncalled, alert: true },
                { id: 'ALL', label: 'All Journeys', count: aiCounts?.all ?? summary.totalJourneys },
                { id: 'AI_CALLED', label: 'AI Called', count: aiCounts?.aiCalled ?? summary.aiCalledJourneys },
                { id: 'AI_LINK_SENT', label: 'WA Link Sent', count: aiCounts?.waLinkSent },
                { id: 'AI_RECOVERED', label: 'AI Recovered', count: aiCounts?.aiRecovered ?? summary.aiRecoveredJourneys },
                { id: 'CAPTURED', label: 'Direct Paid', count: aiCounts?.directPaid ?? summary.capturedJourneys },
              ] as Array<{ id: AiCrmQuickTabId; label: string; count?: number; alert?: boolean }>
            ).map((tab) => {
              const isActive = aiActiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onAiTabChange(tab.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#6366f1] to-[#7c3aed] text-white shadow-sm shadow-purple-500/20'
                      : 'bg-[#f8fafc] text-[#0f172a] border border-[#e2e8f0] hover:border-purple-300 hover:bg-purple-50/40'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : tab.alert
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-[#ede9fe] text-[#7c3aed]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })
          ) : (
            quickTabs.map((tab) => {
              const isActive = filters.quickTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleQuickTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#6366f1] to-[#7c3aed] text-white shadow-sm shadow-purple-500/20'
                      : 'bg-[#f8fafc] text-[#0f172a] border border-[#e2e8f0] hover:border-purple-300 hover:bg-purple-50/40'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : tab.alert
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-[#ede9fe] text-[#7c3aed]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Exclude ₹1 Test Payments Toggle (only for Razorpay Journeys, not No-Payment) */}
          {mode !== 'NO_PAYMENT' && (
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, excludeTests: !prev.excludeTests }))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                filters.excludeTests
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-white text-[#475569] border-[#cbd5e1] hover:bg-slate-50'
              }`}
              title="Filter out internal ₹1.00 test transactions"
            >
              {filters.excludeTests ? '✓ ₹1 Tests Hidden' : 'Show ₹1 Tests'}
            </button>
          )}

          {onRebuild && (
            <button
              type="button"
              onClick={onRebuild}
              disabled={isRebuilding}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold text-[#0f172a] hover:bg-slate-50 hover:border-purple-300 transition-colors disabled:opacity-50"
              title="Re-correlate Razorpay + Meta tables into Customer Journeys"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#7c3aed] ${isRebuilding ? 'animate-spin' : ''}`} />
              <span>{isRebuilding ? 'Syncing...' : 'Sync Journeys'}</span>
            </button>
          )}

          {/* Column Chooser */}
          <div className="relative" ref={colsRef}>
            <button
              type="button"
              onClick={() => setIsColumnsOpen(!isColumnsOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold text-[#0f172a] hover:bg-slate-50 hover:border-purple-300 transition-colors"
            >
              <Columns className="w-3.5 h-3.5 text-[#7c3aed]" />
              <span>Columns</span>
            </button>

            {isColumnsOpen && (
              <div className="absolute right-0 top-10 z-50 w-64 bg-white rounded-2xl shadow-2xl border border-[#e2e8f0] p-3 text-xs animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#f1f5f9]">
                  <span className="font-semibold text-[#0f172a]">Visible Columns</span>
                  <button
                    type="button"
                    onClick={onResetColumns}
                    className="text-[11px] font-bold text-[#7c3aed] hover:underline"
                  >
                    Reset Default
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-1 pr-1">
                  {ALL_JOURNEY_COLUMNS.map((col) => {
                    const checked = visibleColumns[col.key] ?? col.defaultVisible;
                    return (
                      <label
                        key={col.key}
                        className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="font-semibold text-[#0f172a]">{col.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleColumn(col.key)}
                          className="accent-[#7c3aed] w-3.5 h-3.5"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] text-xs font-bold text-[#0f172a] hover:bg-slate-100 hover:border-purple-300 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>Export Sheet</span>
          </button>
        </div>
      </div>

      {/* Row 2: Search Omnibar + Add Parameter Hover Popover + Date Picker */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        <div className="flex-1 flex items-center bg-[#f8fafc] border border-[#cbd5e1] rounded-xl px-3.5 h-[40px] focus-within:border-[#7c3aed] focus-within:ring-2 focus-within:ring-purple-100 transition-all">
          <Search className="w-4 h-4 text-[#334155] mr-2.5 shrink-0" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChange((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Search customer, phone, email, Razorpay Order ID, Payment ID, Meta Campaign, Ad Set, Ad..."
            className="w-full bg-transparent text-xs font-semibold text-[#0f172a] placeholder:text-[#334155] outline-none"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, search: '' }))}
              className="text-[#475569] hover:text-slate-700 ml-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {mode === 'AI_CRM' && (
          <select
            value={filters.aiSentiment || 'ALL'}
            onChange={(e) => onChange((prev) => ({ ...prev, aiSentiment: e.target.value }))}
            className="h-[40px] rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#7c3aed] shrink-0"
          >
            <option value="ALL">AI Intent / Sentiment: All</option>
            <option value="HOT">Hot Leads Only</option>
            <option value="WARM">Warm Leads Only</option>
            <option value="COLD">Cold Leads Only</option>
            <option value="POSITIVE">Positive Sentiment</option>
            <option value="NEUTRAL">Neutral Sentiment</option>
            <option value="NEGATIVE">Negative Sentiment</option>
          </select>
        )}

        {/* + Add Parameter Multi-Select Staircase Dropdown */}
        <div className="relative" ref={filterRef}>
          <button
            type="button"
            onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
            className={`h-[40px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all whitespace-nowrap ${
              activeChips.length > 0
                ? 'bg-[#7c3aed] text-white border-[#6d28d9] shadow-sm hover:bg-[#6d28d9]'
                : 'bg-[#ede9fe] text-[#7c3aed] border-purple-200 hover:bg-purple-100'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>+ Add Parameter</span>
            {activeChips.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-white text-[10.5px] font-bold tabular-nums">
                {activeChips.length}
              </span>
            )}
          </button>

          {isFilterMenuOpen && (
            <div className="absolute right-0 top-11 z-50 w-[760px] max-w-[95vw] bg-white rounded-2xl shadow-2xl border border-[#e2e8f0] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
              {/* Top Mode Switcher Bar: Combined / Razorpay / Meta Ads / Landing Pages */}
              <div className="px-3 py-2.5 bg-gradient-to-r from-[#f8f7ff] via-white to-[#f0fdf4] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'COMBINED', label: 'Combined (All)', count: activeChips.length },
                    ...(mode !== 'NO_PAYMENT'
                      ? [{ id: 'RAZORPAY', label: 'Razorpay', count: getCategorySelectedCount('RAZORPAY') }]
                      : []),
                    { id: 'META', label: 'Meta Ads', count: getCategorySelectedCount('META') },
                    { id: 'LANDING', label: 'Landing Pages', count: getCategorySelectedCount('LANDING') },
                    { id: 'AI', label: 'AI Calling', count: getCategorySelectedCount('AI') },
                  ].map((tab) => {
                    const isActive = filterScope === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setFilterScope(tab.id as FilterCategoryId);
                          setOptionSearch('');
                          if (tab.id === 'RAZORPAY') {
                            setHoveredSource('RAZORPAY');
                            setHoveredParam('finalStatus');
                          } else if (tab.id === 'META') {
                            setHoveredSource('META');
                            setHoveredParam('metaCampaignId');
                          } else if (tab.id === 'LANDING') {
                            setHoveredSource('LANDING');
                            setHoveredParam('landingFunnel');
                          } else if (tab.id === 'AI') {
                            setHoveredSource('AI');
                            setHoveredParam('aiCallStatus');
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold transition-all ${
                          isActive
                            ? 'bg-[#7c3aed] text-white shadow-xs'
                            : 'bg-white text-[#334155] border border-slate-200 hover:border-violet-300 hover:text-[#1e1b4b]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                              isActive ? 'bg-white/25 text-white' : 'bg-[#ede9fe] text-[#6d28d9]'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-semibold text-[#475569] tabular-nums">
                  Multi-Select Checkbox Mode
                </span>
              </div>

              {/* Body: 3-Step Staircase (in Combined) or 2-Step (in Category) */}
              <div className="flex divide-x divide-[#eef0f6] h-[360px]">
                {/* Step 1: Channel / Source Staircase (Visible in Combined Mode) */}
                {filterScope === 'COMBINED' && (
                  <div className="w-48 bg-[#f8fafc] p-2 space-y-1 overflow-y-auto shrink-0">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                      1. Source
                    </div>
                    {sourceBuckets.map((src) => {
                      const SIcon = src.icon;
                      const active = hoveredSource === src.id;
                      const cnt = getCategorySelectedCount(src.id);
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onMouseEnter={() => {
                            setHoveredSource(src.id);
                            setOptionSearch('');
                            const firstP = parameterDefinitions.find((p) => p.category === src.id);
                            if (firstP) setHoveredParam(firstP.key);
                          }}
                          onClick={() => {
                            setHoveredSource(src.id);
                            setOptionSearch('');
                            const firstP = parameterDefinitions.find((p) => p.category === src.id);
                            if (firstP) setHoveredParam(firstP.key);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-xl text-left transition-all ${
                            active
                              ? 'bg-[#ede9fe] text-[#6d28d9] shadow-2xs'
                              : 'text-[#0f172a] hover:bg-white'
                          }`}
                        >
                          <div className="min-w-0 pr-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold truncate">
                              <SIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{src.label}</span>
                            </div>
                            <div className="text-[10px] text-[#64748b] truncate mt-0.5">{src.desc}</div>
                          </div>
                          <span className="flex items-center gap-1 shrink-0">
                            {cnt > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-[#7c3aed] text-white text-[10px] font-bold">
                                {cnt}
                              </span>
                            )}
                            <ChevronRight className="w-3.5 h-3.5 text-[#64748b]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Step 2: Parameters inside Source / Scope */}
                <div className="w-56 bg-[#f8fafc]/70 p-2 space-y-0.5 overflow-y-auto shrink-0">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                    {filterScope === 'COMBINED' ? '2. Parameter' : '1. Select Parameter'}
                  </div>
                  {visibleParameters.map((p) => {
                    const Icon = p.icon;
                    const active = activeParamDef.key === p.key;
                    const selectedCount = getSelectedValues(p.key).length;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onMouseEnter={() => {
                          setHoveredParam(p.key);
                          setOptionSearch('');
                        }}
                        onClick={() => {
                          setHoveredParam(p.key);
                          setOptionSearch('');
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold text-left transition-colors ${
                          active ? 'bg-[#ede9fe] text-[#6d28d9]' : 'text-[#0f172a] hover:bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{p.label}</span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {selectedCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-[#7c3aed] text-white text-[10px] font-bold">
                              {selectedCount}
                            </span>
                          )}
                          <ChevronRight className="w-3.5 h-3.5 text-[#475569]" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Step 3: Checkbox Options with Live Search */}
                <div className="flex-1 p-3 flex flex-col overflow-hidden bg-white">
                  <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#f1f5f9]">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#0f172a] truncate block">{activeParamDef.label}</span>
                      <span className="text-[10.5px] text-[#64748b]">
                        Tick one or multiple boxes to combine filters live
                      </span>
                    </div>
                    {getSelectedValues(activeParamDef.key).length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleFilterParam(activeParamDef.key, 'ALL')}
                        className="text-[11px] font-bold text-rose-600 hover:underline shrink-0"
                      >
                        Clear ({getSelectedValues(activeParamDef.key).length})
                      </button>
                    )}
                  </div>

                  {activeParamDef.options.length > 6 && (
                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={optionSearch}
                        onChange={(e) => setOptionSearch(e.target.value)}
                        placeholder={`Search ${activeParamDef.label.toLowerCase()}...`}
                        className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs text-[#0f172a] focus:outline-none focus:border-[#7c3aed]"
                      />
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                    {filteredParamOptions.length === 0 ? (
                      <div className="text-xs text-[#64748b] py-8 text-center font-medium">
                        No matching options found.
                      </div>
                    ) : (
                      filteredParamOptions.map((opt) => {
                        const selected = getSelectedValues(activeParamDef.key).includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleFilterParam(activeParamDef.key, opt.value, activeParamDef.multi !== false)}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition-all ${
                              selected
                                ? 'bg-[#f5f3ff] text-[#5b21b6] font-semibold border border-violet-200'
                                : 'hover:bg-[#f8fafc] text-[#0f172a] font-medium border border-transparent'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                selected
                                  ? 'bg-[#7c3aed] border-[#7c3aed] text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {selected && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="truncate flex-1">{opt.label}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Footer: Live Count & Actions */}
              <div className="px-4 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-between gap-3">
                <div className="text-xs font-semibold text-[#334155] tabular-nums">
                  Live Result: <span className="text-[#6d28d9] font-bold">{summary.totalJourneys}</span> Journeys ·{' '}
                  <span className="text-emerald-700 font-bold">₹{Math.round(summary.grossRevenueInr || 0).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center gap-2">
                  {activeChips.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      Reset All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsFilterMenuOpen(false)}
                    className="px-4 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Date Picker */}
        {!hideDatePicker && (
          <div className="shrink-0">
            <EnterpriseDateRangePicker />
          </div>
        )}
      </div>

      {/* Row 3: Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ede9fe] text-[#7c3aed] border border-purple-200 text-[11px] font-semibold"
            >
              <span className="text-[#475569] font-bold">{chip.label}:</span>
              <span className="max-w-[220px] truncate">{chip.value}</span>
              <button type="button" onClick={chip.onRemove} className="hover:text-rose-600">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#334155] hover:text-rose-600 px-2 py-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset All</span>
          </button>
        </div>
      )}
    </div>
  );
};
