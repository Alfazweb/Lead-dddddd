'use client';

import React, { useState, useEffect } from 'react';
import { CustomerJourneyItem } from '../../lib/types';
import { themeLabApi } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { buildPathForModule, syncBrowserUrl } from '../../lib/routeSync';
import { Drawer } from '../ui/Drawer';
import {
  X,
  Phone,
  Mail,
  Globe,
  CreditCard,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Layers,
  Film,
  Home,
  Compass,
  Code,
  Receipt,
  Copy,
  Check,
  Bot,
  PhoneCall,
  Clock,
  ArrowRight,
  AlertTriangle,
  IndianRupee,
  FileAudio,
  Link2,
  Sparkles,
  Wallet,
  ShieldCheck,
  Languages,
  MessageSquare,
  ExternalLink,
} from 'lucide-react';

interface JourneyDetailDrawerProps {
  journey: CustomerJourneyItem | null;
  initialTab?: DrawerTab;
  onClose: () => void;
}

type DrawerTab = 'overview' | 'meta' | 'telemate' | 'raw';

export const JourneyDetailDrawer: React.FC<JourneyDetailDrawerProps> = ({
  journey,
  initialTab = 'overview',
  onClose,
}) => {
  const { setActiveModule } = useApp();
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [outreachLoading, setOutreachLoading] = useState(false);
  const [outreachData, setOutreachData] = useState<{
    calls: any[];
    recordingsCount: number;
    whatsapp: { sentCount: number; failedCount: number; linkSentCount: number; lastSentAt?: string | null; lastMessage?: string | null; lastStatus?: string };
    email: { sentCount: number; failedCount: number; lastSentAt?: string | null; lastStatus?: string };
  }>({
    calls: [],
    recordingsCount: 0,
    whatsapp: { sentCount: 0, failedCount: 0, linkSentCount: 0, lastStatus: 'NOT_SENT' },
    email: { sentCount: 0, failedCount: 0, lastStatus: 'NOT_SENT' },
  });

  useEffect(() => {
    setActiveTab(initialTab || 'overview');
    setCopiedKey(null);
  }, [journey?.id, initialTab]);

  useEffect(() => {
    if (!journey?.id) return;
    let cancelled = false;
    setOutreachLoading(true);
    themeLabApi
      .getCustomerOutreachHistory({ phone: journey.phone_number, email: journey.email_id })
      .then((res) => {
        if (!cancelled && res?.data) {
          setOutreachData({
            calls: Array.isArray(res.data.calls) ? res.data.calls : [],
            recordingsCount: Number(res.data.recordingsCount || 0),
            whatsapp: res.data.whatsapp || { sentCount: 0, failedCount: 0, linkSentCount: 0, lastStatus: 'NOT_SENT' },
            email: res.data.email || { sentCount: 0, failedCount: 0, lastStatus: 'NOT_SENT' },
          });
        }
      })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) setOutreachLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [journey?.id, journey?.phone_number, journey?.email_id]);

  if (!journey) return null;

  const isCaptured = journey.final_status === 'CAPTURED';
  const hasUpgrade =
    journey.upgrade_status === 'CAPTURED' || journey.upgrade_status === 'BUMP_CAPTURED';
  const timeline = Array.isArray(journey.attempts_timeline) ? journey.attempts_timeline : [];

  const grossRev = Number(journey.total_captured_revenue_inr || 0);
  const attemptedBaseInr =
    Number(journey.base_report_amount_inr || 0) > 0
      ? Number(journey.base_report_amount_inr)
      : Number(
          (
            timeline.find((a) => String(a.product || '').toLowerCase() !== 'upgrade' && Number(a.amountInr || 0) > 0) ||
            timeline[timeline.length - 1]
          )?.amountInr || 0
        );
  const attemptedUpgradeInr =
    Number(journey.upgrade_amount_inr || 0) > 0
      ? Number(journey.upgrade_amount_inr)
      : Number(
          timeline.find((a) => String(a.product || '').toLowerCase() === 'upgrade' && Number(a.amountInr || 0) > 0)
            ?.amountInr || 0
        );
  const attemptedTotalInr =
    grossRev > 0 ? grossRev : Math.max(...timeline.map((a) => Number(a.amountInr || 0)), attemptedBaseInr, 0);
  const netRev = Number(journey.total_net_revenue_inr || 0);
  const feeInr = Number(journey.total_fee_inr || 0);
  const taxInr = Number(journey.total_tax_inr || 0);
  const adSpend = Number(journey.ad_day_spend_inr || 0);
  const impressions = Number(journey.ad_day_impressions || 0);
  const clicks = Number(journey.ad_day_clicks || 0);
  const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
  const cpc = clicks > 0 ? (adSpend / clicks).toFixed(2) : '0.00';

  const handleCopy = async (key: string, val?: string | null) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const formatIst = (iso?: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Drawer
      isOpen={!!journey}
      onClose={onClose}
      title={journey.customer_name}
      width="3xl"
      hideHeader
      resetScrollKey={journey.id}
    >
      <div className="min-h-full flex flex-col bg-[#f8fafc] text-[#0f172a]">
        {/* 1. CLEAN COLOR-ACCENTED LIGHT PROFILE HEADER */}
        <div className="bg-white border-b border-slate-200 px-6 pt-5 pb-5 space-y-4">
          {/* Identity Row */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#5b21b6] via-[#6d28d9] to-[#7c3aed] flex items-center justify-center text-lg font-bold text-white shadow-sm shadow-violet-500/20 shrink-0">
                {(journey.customer_name || 'C').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[20px] font-bold tracking-tight text-[#0f172a] truncate">
                    {journey.customer_name}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isCaptured
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isCaptured ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                      }`}
                    />
                    {isCaptured
                      ? journey.recovered_after_failure
                        ? 'Recovered Capture'
                        : 'Captured'
                      : 'Failed Only'}
                  </span>
                  {journey.is_internal_test && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-bold">
                      Internal Test
                    </span>
                  )}
                </div>

                {/* Metadata Chips */}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className="px-2 py-0.5 rounded-md bg-violet-50 text-[#6d28d9] font-mono font-semibold">
                    {journey.unique_customer_id || journey.journey_key}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold">
                    /{journey.landing_funnel || 'direct'}
                  </span>
                  {journey.report_language && (
                    <span className="text-[#334155] font-medium">{journey.report_language}</span>
                  )}
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 text-[#64748b] font-medium">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {formatIst(journey.last_attempt_at)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#475569] hover:text-[#0f172a] transition-colors shrink-0"
              aria-label="Close Journey 360"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tinted Contact & Gateway Copy Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {journey.phone_number && (
              <button
                type="button"
                onClick={() => handleCopy('phone', journey.phone_number)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 text-[11.5px] font-semibold text-emerald-800 transition-colors"
              >
                <Phone className="w-3 h-3 text-emerald-600" />
                <span className="tabular-nums">{journey.phone_number}</span>
                {copiedKey === 'phone' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 opacity-60" />}
              </button>
            )}
            {journey.email_id && (
              <button
                type="button"
                onClick={() => handleCopy('email', journey.email_id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/80 text-[11.5px] font-semibold text-sky-800 transition-colors"
              >
                <Mail className="w-3 h-3 text-sky-600" />
                <span>{journey.email_id}</span>
                {copiedKey === 'email' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 opacity-60" />}
              </button>
            )}
            {journey.latest_razorpay_order_id && (
              <button
                type="button"
                onClick={() => handleCopy('order', journey.latest_razorpay_order_id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 hover:bg-slate-200/70 border border-slate-200 text-[11px] font-mono font-medium text-[#334155] transition-colors"
              >
                <span>{journey.latest_razorpay_order_id}</span>
                {copiedKey === 'order' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 opacity-50" />}
              </button>
            )}
            {journey.latest_razorpay_payment_id && (
              <button
                type="button"
                onClick={() => handleCopy('payment', journey.latest_razorpay_payment_id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50/70 hover:bg-violet-100/70 border border-violet-200/80 text-[11px] font-mono font-medium text-[#5b21b6] transition-colors"
              >
                <span>{journey.latest_razorpay_payment_id}</span>
                {copiedKey === 'payment' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 opacity-60" />}
              </button>
            )}
          </div>

          {/* 4 Color-Coded KPI Cards (Clean overflow-hidden rounded top bar — NO corner clip bugs) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {/* 1. Gross Captured / Attempted (Emerald / Rose) */}
            <div className={`rounded-2xl border overflow-hidden ${isCaptured ? 'border-emerald-200/80 bg-emerald-50/35' : 'border-rose-200/80 bg-rose-50/35'}`}>
              <div className={`h-[3px] w-full ${isCaptured ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              <div className="p-3.5">
                <div className={`flex items-center justify-between text-[11px] font-semibold ${isCaptured ? 'text-emerald-800' : 'text-rose-800'}`}>
                  <span>{isCaptured ? 'Gross Captured' : 'Attempted (Failed)'}</span>
                  <IndianRupee className={`w-3.5 h-3.5 ${isCaptured ? 'text-emerald-600' : 'text-rose-600'}`} />
                </div>
                <div className={`mt-1.5 text-[20px] font-bold tabular-nums leading-none ${isCaptured ? 'text-emerald-700' : 'text-rose-700'}`}>
                  ₹{(isCaptured ? grossRev : attemptedTotalInr).toLocaleString('en-IN')}
                </div>
                <div className={`mt-1.5 text-[10.5px] font-medium truncate ${isCaptured ? 'text-emerald-800/75' : 'text-rose-800/75'}`}>
                  {isCaptured
                    ? hasUpgrade
                      ? 'Includes Upgrade'
                      : journey.product_plan || 'Base Report'
                    : `Captured ₹${grossRev.toLocaleString('en-IN')} · ${journey.product_plan || 'Checkout Failed'}`}
                </div>
              </div>
            </div>

            {/* 2. Net Settlement (Indigo) */}
            <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/35 overflow-hidden">
              <div className="h-[3px] w-full bg-indigo-500" />
              <div className="p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-800">
                  <span>Net Settlement</span>
                  <Wallet className="w-3.5 h-3.5 text-indigo-600" />
                </div>
                <div className="mt-1.5 text-[20px] font-bold tabular-nums text-indigo-700 leading-none">
                  ₹{netRev.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </div>
                <div className="mt-1.5 text-[10.5px] font-medium text-indigo-800/75 tabular-nums">
                  Fee ₹{feeInr.toFixed(0)} · GST ₹{taxInr.toFixed(0)}
                </div>
              </div>
            </div>

            {/* 3. Attempt Friction (Rose if failed attempts > 0, Amber/Slate otherwise) */}
            <div
              className={`rounded-2xl border overflow-hidden ${
                journey.failed_attempts_count > 0
                  ? 'border-rose-200/80 bg-rose-50/35'
                  : 'border-amber-200/80 bg-amber-50/35'
              }`}
            >
              <div
                className={`h-[3px] w-full ${
                  journey.failed_attempts_count > 0 ? 'bg-rose-500' : 'bg-amber-500'
                }`}
              />
              <div className="p-3.5">
                <div
                  className={`flex items-center justify-between text-[11px] font-semibold ${
                    journey.failed_attempts_count > 0 ? 'text-rose-800' : 'text-amber-800'
                  }`}
                >
                  <span>Attempt Friction</span>
                  <CreditCard
                    className={`w-3.5 h-3.5 ${
                      journey.failed_attempts_count > 0 ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  />
                </div>
                <div
                  className={`mt-1.5 text-[20px] font-bold tabular-nums leading-none ${
                    journey.failed_attempts_count > 0 ? 'text-rose-700' : 'text-amber-800'
                  }`}
                >
                  {journey.failed_attempts_count} Fails / {journey.total_attempts_count}
                </div>
                <div className="mt-1.5 text-[10.5px] font-medium text-[#475569]">
                  {journey.captured_attempts_count} captured checkout
                  {journey.captured_attempts_count === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            {/* 4. AI Telemate (Violet) */}
            <div className="rounded-2xl border border-violet-200/80 bg-violet-50/35 overflow-hidden">
              <div className="h-[3px] w-full bg-[#6d28d9]" />
              <div className="p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#5b21b6]">
                  <span>AI Telemate</span>
                  <Bot className="w-3.5 h-3.5 text-[#6d28d9]" />
                </div>
                <div className="mt-1.5 text-[16px] font-bold text-[#6d28d9] leading-tight truncate">
                  {journey.ai_call_status === 'NOT_REQUIRED'
                    ? 'Direct Paid'
                    : (journey.ai_call_status || 'Not Called').replace(/_/g, ' ')}
                </div>
                <div className="mt-1.5 text-[10.5px] font-medium text-[#5b21b6]/75">
                  {journey.ai_call_attempts || 0} calls placed
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. COLORFUL SEGMENTED TAB BAR */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview & Timeline', icon: Receipt, badge: timeline.length },
            { id: 'meta', label: 'Meta Ads Intelligence', icon: TrendingUp },
            {
              id: 'telemate',
              label: 'AI Telemate Recovery',
              icon: Bot,
              badge: Math.max(outreachData.calls.length, Number(journey.ai_recordings_count || 0), Number(journey.ai_call_attempts || 0)),
            },
            { id: 'raw', label: 'Raw Payload JSON', icon: Code },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DrawerTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#6d28d9] text-white shadow-xs'
                    : 'text-[#475569] hover:bg-violet-50/70 hover:text-[#6d28d9]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-[#334155]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3. DRAWER BODY */}
        <div className="p-6 space-y-5 flex-1">
          {activeTab === 'overview' && (
            <>
              {/* WhatsApp Payment Link + Email Outreach Status Layer */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* WhatsApp & Payment Link Status Card + Direct Redirect to AI WhatsApp Mate Inbox */}
                  <div
                    role={journey.phone_number ? 'button' : undefined}
                    tabIndex={journey.phone_number ? 0 : undefined}
                    onClick={() => {
                      if (!journey.phone_number) return;
                      const d10 = String(journey.phone_number || '').replace(/\D/g, '').slice(-10);
                      onClose();
                      setActiveModule('wa-crm');
                      syncBrowserUrl(buildPathForModule('wa-crm'), {
                        title: 'LeadPulse · WA CRM & Inbox',
                        query: d10 ? { phone: d10 } : undefined,
                      });
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }}
                    className={`rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 flex items-center justify-between gap-3 ${
                      journey.phone_number ? 'cursor-pointer hover:bg-emerald-50/80 hover:border-emerald-300 transition-colors' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        <span>WhatsApp &amp; Payment Link</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white border border-emerald-200 text-[10px] font-bold tabular-nums">
                          {outreachData.whatsapp.sentCount} Sent
                          {outreachData.whatsapp.failedCount > 0 ? ` · ${outreachData.whatsapp.failedCount} Failed` : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-[#334155] truncate">
                        {outreachLoading
                          ? 'Checking WhatsApp status...'
                          : outreachData.whatsapp.sentCount > 0 || journey.ai_recovery_link_sent
                            ? `Delivered (${Math.max(outreachData.whatsapp.linkSentCount, journey.ai_recovery_link_sent ? 1 : 0)} payment link${outreachData.whatsapp.linkSentCount > 1 ? 's' : ''})`
                            : outreachData.whatsapp.failedCount > 0
                              ? 'Delivery Failed'
                              : 'Open in WA CRM Inbox'}
                      </div>
                    </div>

                    {journey.phone_number && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const d10 = String(journey.phone_number || '').replace(/\D/g, '').slice(-10);
                          onClose();
                          setActiveModule('wa-crm');
                          syncBrowserUrl(buildPathForModule('wa-crm'), {
                            title: 'LeadPulse · WA CRM & Inbox',
                            query: d10 ? { phone: d10 } : undefined,
                          });
                          if (typeof window !== 'undefined') {
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }
                        }}
                        title="Open this customer chat inside AI WhatsApp Mate (CRM & Team Inbox)"
                        className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Email Outreach Status Card (Display Only — No Redirect) */}
                  <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-800">
                        <Mail className="w-3.5 h-3.5 text-sky-600" />
                        <span>Email Link / Updates</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white border border-sky-200 text-[10px] font-bold tabular-nums">
                          {outreachData.email.sentCount} Sent
                          {outreachData.email.failedCount > 0 ? ` · ${outreachData.email.failedCount} Failed` : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-[#334155] truncate">
                        {outreachLoading
                          ? 'Checking Email logs...'
                          : outreachData.email.sentCount > 0
                            ? `Sent ${outreachData.email.sentCount} email(s)`
                            : outreachData.email.failedCount > 0
                              ? 'Email Failed (SMTP)'
                              : 'Not Sent Yet'}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-sky-200 text-[10px] font-bold text-sky-700 shrink-0">
                      {outreachData.email.lastStatus === 'SENT'
                        ? 'SENT'
                        : outreachData.email.lastStatus === 'FAILED'
                          ? 'FAILED'
                          : 'PENDING'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Offer & Upgrade Conversion Flow */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6d28d9] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Offer &amp; Upgrade Conversion Flow</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[11px] font-semibold text-[#334155]">
                    {journey.product_plan}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-center">
                  <div
                    className={`sm:col-span-5 rounded-xl border p-3.5 flex items-center justify-between gap-2 ${
                      journey.base_report_status === 'CAPTURED'
                        ? 'border-emerald-200 bg-emerald-50/55'
                        : 'border-rose-200 bg-rose-50/55'
                    }`}
                  >
                    <div>
                      <div className="text-[11px] font-semibold text-[#475569]">
                        {journey.base_report_status === 'CAPTURED' ? 'Step 1 · Base Report Paid' : 'Step 1 · Attempted Base Amount'}
                      </div>
                      <div
                        className={`text-xl font-bold tabular-nums mt-0.5 ${
                          journey.base_report_status === 'CAPTURED' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        ₹{attemptedBaseInr.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold ${
                        journey.base_report_status === 'CAPTURED'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {journey.base_report_status || 'PENDING'}
                    </span>
                  </div>

                  <div className="sm:col-span-1 flex items-center justify-center">
                    <div className="w-7 h-7 rounded-full bg-violet-50 border border-violet-200 text-[#6d28d9] flex items-center justify-center">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  <div
                    className={`sm:col-span-5 rounded-xl border p-3.5 flex items-center justify-between gap-2 ${
                      hasUpgrade
                        ? 'border-violet-200 bg-violet-50/60'
                        : journey.upgrade_status === 'FAILED'
                        ? 'border-rose-200 bg-rose-50/55'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#475569] truncate">
                        {journey.addon_name || 'Step 2 · Post-Purchase Upgrade'}
                      </div>
                      <div
                        className={`text-xl font-bold tabular-nums mt-0.5 ${
                          hasUpgrade ? 'text-[#6d28d9]' : journey.upgrade_status === 'FAILED' ? 'text-rose-700' : 'text-[#0f172a]'
                        }`}
                      >
                        ₹{attemptedUpgradeInr.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 ${
                        hasUpgrade
                          ? 'bg-[#6d28d9] text-white'
                          : journey.upgrade_status === 'FAILED'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200/80 text-[#475569]'
                      }`}
                    >
                      {journey.upgrade_status || 'Not Taken'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer & Vastu Submission Details (Color Icon Medallions — Zero Box Clutter) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6d28d9] mb-4 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Customer &amp; Vastu Submission Details</span>
                </h3>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Phone className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Phone Number</dt>
                      <dd className="font-bold text-[#0f172a] tabular-nums mt-0.5">
                        {journey.phone_number || 'N/A'}
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Mail className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Email Address</dt>
                      <dd className="font-bold text-[#0f172a] truncate mt-0.5" title={journey.email_id || ''}>
                        {journey.email_id || 'N/A'}
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-violet-50 text-[#6d28d9] flex items-center justify-center shrink-0 mt-0.5">
                      <Globe className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Landing Funnel</dt>
                      <dd className="font-bold text-[#6d28d9] mt-0.5">
                        /{journey.landing_funnel || 'direct'}
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-4 border-t border-slate-100">
                    <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Languages className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Report Language</dt>
                      <dd className="font-bold text-[#0f172a] mt-0.5">{journey.report_language || 'N/A'}</dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-4 border-t border-slate-100">
                    <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Home className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Property Type</dt>
                      <dd className="font-bold text-[#0f172a] mt-0.5 truncate">{journey.property_type || 'N/A'}</dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-4 border-t border-slate-100">
                    <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Compass className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">Entrance Direction</dt>
                      <dd className="font-bold text-[#0f172a] mt-0.5 truncate">{journey.entrance_direction || 'N/A'}</dd>
                    </div>
                  </div>
                </dl>
              </div>

              {/* Razorpay Checkout Timeline */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6d28d9] flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Razorpay Checkout Timeline ({timeline.length})</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-700">
                    {(journey.payment_method || 'N/A').toUpperCase()}
                    {journey.payment_vpa_or_bank ? ` · ${journey.payment_vpa_or_bank}` : ''}
                  </span>
                </div>

                <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-[2px] before:bg-slate-200">
                  {timeline.map((att, idx) => {
                    const ok = att.status === 'captured';
                    return (
                      <div key={att.paymentId} className="relative">
                        <div
                          className={`absolute -left-6 top-2.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white ring-4 ring-white ${
                            ok ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        >
                          {idx + 1}
                        </div>

                        <div
                          className={`rounded-xl border px-4 py-3 text-xs space-y-2 ${
                            ok
                              ? 'border-emerald-200 bg-emerald-50/35'
                              : 'border-rose-200 bg-rose-50/35'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#0f172a]">
                              {(att.product || 'report').toUpperCase()}
                              {att.paymentType ? ` · ${att.paymentType}` : ''}
                            </span>

                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  ok ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                                }`}
                              >
                                {att.status}
                              </span>
                              <span
                                className={`tabular-nums font-bold text-sm ${
                                  ok ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                ₹{att.amountInr.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569] tabular-nums">
                            <span>
                              Pay ID: <strong className="font-mono text-[#6d28d9]">{att.paymentId}</strong>
                            </span>
                            <span>
                              Order: <strong className="font-mono text-[#0f172a]">{att.orderId || 'N/A'}</strong>
                            </span>
                            <span>{formatIst(att.createdAt)}</span>
                          </div>

                          {ok && (att.feeInr > 0 || att.taxInr > 0) && (
                            <div className="text-[11px] text-emerald-700 font-semibold">
                              Gateway Fee ₹{att.feeInr.toFixed(2)} + GST ₹{att.taxInr.toFixed(2)}
                            </div>
                          )}

                          {!ok && (att.errorDescription || att.errorCode) && (
                            <div className="flex items-start gap-2 rounded-lg bg-rose-100/70 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-800">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                              <span>
                                {att.errorCode ? `[${att.errorCode}] ` : ''}
                                {att.errorDescription}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'meta' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    <span>Meta Graph API Attribution Hierarchy</span>
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10.5px] font-bold">
                    {(journey.attribution_status || 'UNKNOWN').replace(/_/g, ' ')}
                  </span>
                </div>

                <dl className="space-y-4 divide-y divide-slate-100 text-xs">
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5 font-bold text-[11px]">
                      C
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-[#64748b]">1. Meta Campaign</dt>
                      <dd className="mt-0.5 text-sm font-bold text-[#0f172a]">
                        {journey.meta_campaign_name || journey.raw_utm_campaign || 'Direct / No Meta UTM'}
                      </dd>
                      {journey.meta_campaign_id && (
                        <dd className="mt-0.5 font-mono text-[11px] text-indigo-600">
                          ID: {journey.meta_campaign_id}
                        </dd>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg bg-violet-50 text-[#6d28d9] flex items-center justify-center shrink-0 mt-0.5">
                        <Layers className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <dt className="text-[11px] font-medium text-[#64748b]">2. Meta Ad Set</dt>
                        <dd className="mt-0.5 font-bold text-[#0f172a]">{journey.meta_adset_name || 'N/A'}</dd>
                        {journey.meta_adset_id && (
                          <dd className="mt-0.5 font-mono text-[11px] text-[#6d28d9]">
                            {journey.meta_adset_id}
                          </dd>
                        )}
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Globe className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <dt className="text-[11px] font-medium text-[#64748b]">Placement &amp; Source</dt>
                        <dd className="mt-0.5 font-bold text-[#0f172a]">{journey.placement || 'Direct'}</dd>
                        <dd className="mt-0.5 font-mono text-[11px] text-[#64748b]">
                          utm_source: {journey.utm_source || 'N/A'}
                        </dd>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 flex items-start gap-3">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Film className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <dt className="text-[11px] font-medium text-[#64748b]">3. Meta Ad &amp; Creative</dt>
                      <dd className="mt-0.5 font-bold text-[#0f172a]">{journey.meta_ad_name || 'N/A'}</dd>
                      {journey.meta_creative_name && (
                        <dd className="mt-0.5 text-[#475569]">{journey.meta_creative_name}</dd>
                      )}
                    </div>
                  </div>
                </dl>
              </div>

              {/* Color-Coded Ad-Day KPI Strip */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Ad-Day Performance Telemetry
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80">
                    <span className="text-[10.5px] font-semibold text-indigo-800 block">Ad Day Spend</span>
                    <span className="text-sm font-bold tabular-nums text-indigo-700">
                      ₹{adSpend.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10.5px] font-semibold text-[#64748b] block">Impressions</span>
                    <span className="text-sm font-bold tabular-nums text-[#0f172a]">
                      {impressions.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50/50 border border-sky-200/80">
                    <span className="text-[10.5px] font-semibold text-sky-800 block">Clicks</span>
                    <span className="text-sm font-bold tabular-nums text-sky-700">
                      {clicks.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-violet-50/50 border border-violet-200/80">
                    <span className="text-[10.5px] font-semibold text-[#5b21b6] block">CTR</span>
                    <span className="text-sm font-bold tabular-nums text-[#6d28d9]">{ctr}%</span>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80">
                    <span className="text-[10.5px] font-semibold text-emerald-800 block">Avg CPC</span>
                    <span className="text-sm font-bold tabular-nums text-emerald-700">₹{cpc}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'telemate' && (
            <div className="rounded-2xl border border-violet-200 bg-white overflow-hidden shadow-2xs">
              <div className="h-[3px] w-full bg-[#6d28d9]" />
              <div className="p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-200 text-[#6d28d9] flex items-center justify-center">
                      <Bot className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0f172a]">AI Telemate Voice Recovery</h3>
                      <p className="text-xs text-[#64748b]">
                        Automated outbound recovery workflow for payment declines.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                      journey.ai_call_status === 'RECOVERED_BY_AI'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-violet-50 text-[#6d28d9] border-violet-200'
                    }`}
                  >
                    {journey.ai_call_status === 'NOT_REQUIRED'
                      ? 'Direct Paid'
                      : (journey.ai_call_status || 'Not Called').replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-violet-50/45 border border-violet-200/70">
                    <span className="text-[11px] font-semibold text-[#5b21b6] flex items-center gap-1">
                      <PhoneCall className="w-3 h-3" /> Attempts
                    </span>
                    <span className="text-lg font-bold tabular-nums text-[#6d28d9] mt-1 block">
                      {journey.ai_call_attempts || 0}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/45 border border-indigo-200/70">
                    <span className="text-[11px] font-semibold text-indigo-800 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Duration
                    </span>
                    <span className="text-lg font-bold tabular-nums text-indigo-700 mt-1 block">
                      {(journey.ai_call_duration_sec || 0) > 0
                        ? `${Math.floor(journey.ai_call_duration_sec / 60)}m ${
                            journey.ai_call_duration_sec % 60
                          }s`
                        : '0s'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-50/45 border border-sky-200/70">
                    <span className="text-[11px] font-semibold text-sky-800 flex items-center gap-1">
                      <Link2 className="w-3 h-3" /> WA Recovery Link
                    </span>
                    <span className="text-sm font-bold text-sky-700 mt-1.5 block">
                      {journey.ai_recovery_link_sent || outreachData.whatsapp.linkSentCount > 0
                        ? `Sent (${Math.max(outreachData.whatsapp.linkSentCount, 1)})`
                        : 'Not Sent'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/45 border border-emerald-200/70">
                    <span className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                      <IndianRupee className="w-3 h-3" /> Recovered Rev
                    </span>
                    <span className="text-lg font-bold tabular-nums text-emerald-700 mt-1 block">
                      ₹{Number(journey.ai_recovered_revenue_inr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* All Historical Calls & Playable Recordings Timeline */}
                <div className="space-y-3 text-xs pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0f172a] flex items-center gap-1.5">
                      <FileAudio className="w-3.5 h-3.5 text-[#6d28d9]" />
                      Call History &amp; Recordings ({outreachData.calls.length})
                    </span>
                    <span className="text-[#64748b] font-semibold">
                      {outreachData.recordingsCount} Audio Recording{outreachData.recordingsCount === 1 ? '' : 's'} · Last: {formatIst(journey.ai_last_called_at)}
                    </span>
                  </div>

                  {outreachLoading ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-[#64748b]">
                      Syncing call history, summaries &amp; recordings from AiTeleMate...
                    </div>
                  ) : outreachData.calls.length > 0 ? (
                    <div className="space-y-3">
                      {outreachData.calls.map((c: any, idx: number) => (
                        <div key={c.id || idx} className="rounded-xl border border-violet-200/80 bg-violet-50/25 p-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md bg-[#6d28d9] text-white text-[10.5px] font-bold">
                                Call #{outreachData.calls.length - idx}
                              </span>
                              <span className="text-[11px] font-bold text-[#0f172a]">{formatIst(c.createdAt)}</span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#334155] text-[10px] font-bold uppercase">
                                {c.direction || 'outbound'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold tabular-nums">
                                {Math.floor(Number(c.durationSec || 0) / 60)}m {Number(c.durationSec || 0) % 60}s
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {c.disposition && (
                                <span className="px-2 py-0.5 rounded-full bg-violet-100 text-[#5b21b6] text-[10px] font-bold">
                                  {c.disposition}
                                </span>
                              )}
                              {c.sentiment && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold capitalize">
                                  {c.sentiment}
                                </span>
                              )}
                              {c.classification && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                  {c.classification}
                                </span>
                              )}
                            </div>
                          </div>

                          {c.aiSummary && (
                            <p className="text-[11.5px] text-[#334155] leading-relaxed bg-white rounded-lg p-2.5 border border-slate-100">
                              {c.aiSummary}
                            </p>
                          )}

                          {c.recordingUrl && (
                            <div className="space-y-1">
                              <audio controls preload="none" className="w-full h-9" src={c.recordingUrl} />
                            </div>
                          )}

                          {c.transcript && (
                            <details className="text-[11px]">
                              <summary className="cursor-pointer font-bold text-[#6d28d9] hover:underline">
                                View Full Call Transcript
                              </summary>
                              <pre className="mt-1.5 whitespace-pre-wrap font-sans bg-white border border-slate-200 rounded-lg p-2.5 text-[#334155] leading-relaxed max-h-48 overflow-y-auto">
                                {c.transcript}
                              </pre>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : journey.ai_call_summary || journey.ai_call_outcome || journey.ai_call_recording_url ? (
                    <div className="rounded-xl bg-violet-50/40 border border-violet-200 p-4 space-y-2 text-[#334155]">
                      {journey.ai_call_outcome && <div className="font-bold text-[#6d28d9]">Outcome: {journey.ai_call_outcome}</div>}
                      {journey.ai_call_summary && <p className="leading-relaxed">{journey.ai_call_summary}</p>}
                      {journey.ai_call_recording_url && (
                        <audio controls className="w-full h-9 mt-2" src={journey.ai_call_recording_url} />
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-[#64748b]">
                      {journey.failed_attempts_count > 0
                        ? 'AI Voice schema is linked. No completed voice call logs found yet.'
                        : 'Customer completed payment directly without failed attempts.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'raw' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#6d28d9] flex items-center gap-1.5">
                  <Code className="w-3.5 h-3.5" />
                  <span>Correlated Journey Payload (JSON)</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('rawJson', JSON.stringify(journey, null, 2))}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-violet-50 border border-violet-200 text-xs font-bold text-[#6d28d9] hover:bg-violet-100"
                >
                  {copiedKey === 'rawJson' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'rawJson' ? 'Copied JSON' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-[#0f172a] text-[11px] font-mono tabular-nums overflow-x-auto max-h-[520px] leading-relaxed">
                {JSON.stringify(journey, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
};
