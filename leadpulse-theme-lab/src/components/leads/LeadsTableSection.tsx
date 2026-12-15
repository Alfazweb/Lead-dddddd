'use client';

import React, { useState, useMemo } from 'react';
import { CustomerJourneyItem } from '../../lib/types';
import { exportToXLSX } from '../../utils/exportUtils';
import { TableLoadingOverlay, ServerPaginationFooter } from '../ui/TableLoadingOverlay';
import {
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  ArrowUpDown,
  Phone,
  Mail,
  Globe,
  Building2,
  Video,
  Layers,
  Sparkles,
  AlertTriangle,
  Bot,
  PhoneCall,
  Trash2,
} from 'lucide-react';

interface LeadsTableSectionProps {
  journeys: CustomerJourneyItem[];
  visibleColumns: Record<string, boolean>;
  onSelectJourney: (journey: CustomerJourneyItem, initialTab?: 'overview' | 'meta' | 'telemate' | 'raw') => void;
  isLoading?: boolean;
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onToggleSort?: (field: string) => void;
  onFetchAllForExport?: () => Promise<CustomerJourneyItem[]>;
  isExporting?: boolean;
  headerTitle?: string;
  headerSubtitle?: string;
  onDeleteJourney?: (journey: CustomerJourneyItem) => Promise<void> | void;
}

export const LeadsTableSection: React.FC<LeadsTableSectionProps> = ({
  journeys,
  visibleColumns,
  onSelectJourney,
  isLoading = false,
  currentPage: serverPage,
  totalPages: serverTotalPages,
  totalCount: serverTotalCount,
  pageSize: serverPageSize,
  onPageChange,
  onPageSizeChange,
  sortBy: serverSortBy,
  sortDir: serverSortDir,
  onToggleSort: serverToggleSort,
  onFetchAllForExport,
  isExporting = false,
  headerTitle,
  headerSubtitle,
  onDeleteJourney,
}) => {
  const [localPage, setLocalPage] = useState<number>(1);
  const [localPageSize, setLocalPageSize] = useState<number>(10);
  const [localSortField, setLocalSortField] = useState<keyof CustomerJourneyItem>('last_attempt_at');
  const [localSortAsc, setLocalSortAsc] = useState<boolean>(false);
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<CustomerJourneyItem | null>(null);
  const [deletingRow, setDeletingRow] = useState(false);

  const isServerPaginated = typeof onPageChange === 'function';
  const pageSize = isServerPaginated ? (serverPageSize || 10) : localPageSize;
  const sortField = (isServerPaginated && serverSortBy ? serverSortBy : localSortField) as keyof CustomerJourneyItem;
  const sortAsc = isServerPaginated && serverSortDir ? serverSortDir === 'asc' : localSortAsc;

  const isVis = (key: string) => visibleColumns[key] !== false;

  const sortedJourneys = useMemo(() => {
    if (isServerPaginated) return journeys;
    return [...journeys].sort((a, b) => {
      let valA: any = a[sortField] ?? '';
      let valB: any = b[sortField] ?? '';
      if (
        sortField === 'total_captured_revenue_inr' ||
        sortField === 'failed_attempts_count' ||
        sortField === 'total_net_revenue_inr' ||
        sortField === 'ad_day_spend_inr'
      ) {
        valA = Number(valA || 0);
        valB = Number(valB || 0);
      }
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [journeys, sortField, sortAsc, isServerPaginated]);

  const totalCount = isServerPaginated ? (serverTotalCount ?? journeys.length) : sortedJourneys.length;
  const totalPages = isServerPaginated ? Math.max(1, serverTotalPages || 1) : Math.max(1, Math.ceil(sortedJourneys.length / pageSize));
  const safePage = isServerPaginated ? Math.min(serverPage || 1, totalPages) : Math.min(localPage, totalPages);
  const pageRows = useMemo(() => {
    if (isServerPaginated) return journeys;
    return sortedJourneys.slice((safePage - 1) * pageSize, safePage * pageSize);
  }, [isServerPaginated, journeys, sortedJourneys, safePage, pageSize]);

  const toggleSort = (field: keyof CustomerJourneyItem) => {
    if (serverToggleSort) {
      serverToggleSort(String(field));
      return;
    }
    if (localSortField === field) {
      setLocalSortAsc(!localSortAsc);
    } else {
      setLocalSortField(field);
      setLocalSortAsc(false);
    }
  };

  const handleExportXLSX = async () => {
    const sourceRows = onFetchAllForExport ? await onFetchAllForExport() : journeys;
    const rows = sourceRows.map((j) => ({
      'Customer ID': j.unique_customer_id || 'N/A',
      'Customer Name': j.customer_name,
      'Phone Number': j.phone_number || 'N/A',
      'Email Address': j.email_id || 'N/A',
      'Landing Funnel': j.landing_funnel ? `/${j.landing_funnel}` : 'N/A',
      'Report Language': j.report_language || 'N/A',
      'Product Plan': j.product_plan || 'N/A',
      'Upgrade Taken': j.upgrade_status,
      'Failed Attempts': j.failed_attempts_count,
      'Recovered After Fail': j.recovered_after_failure ? 'YES' : 'NO',
      'Final Status': j.final_status,
      'Captured Revenue (INR)': Number(j.total_captured_revenue_inr || 0),
      'Net Settlement (INR)': Number(j.total_net_revenue_inr || 0),
      'Payment Method': j.payment_method || 'N/A',
      'Order ID': j.latest_razorpay_order_id || '',
      'Payment ID': j.latest_razorpay_payment_id || '',
      'Failure Reason': j.last_failure_reason || '',
      'AI Telemate Status': j.ai_call_status || 'NOT_CALLED',
      'AI Call Attempts': j.ai_call_attempts || 0,
      'AI Call Duration (sec)': j.ai_call_duration_sec || 0,
      'AI Call Outcome': j.ai_call_outcome || '',
      'AI Recovery Link': j.ai_recovery_link_sent ? 'YES' : 'NO',
      'AI Recovered Rev (INR)': Number(j.ai_recovered_revenue_inr || 0),
      'Meta Campaign': j.meta_campaign_name || 'Direct / No UTM',
      'Meta Ad Set': j.meta_adset_name || '',
      'Meta Ad': j.meta_ad_name || '',
      'Placement': j.placement || 'Direct',
      'Attribution': j.attribution_status || '',
      'Ad Day Spend (INR)': Number(j.ad_day_spend_inr || 0),
      'Last Activity': j.last_attempt_at ? new Date(j.last_attempt_at).toLocaleString('en-IN') : '',
    }));
    exportToXLSX(rows, `LeadPulse_Customer_Journeys_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="w-full min-w-0 bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card overflow-hidden">
      {/* Table Header Controls */}
      <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-white">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-[17px] font-semibold text-[#0f172a] tracking-tight">
              {headerTitle || 'Customer Journeys & Captured Payment Flow'}
            </h3>
            <span className="text-xs font-semibold bg-[#ede9fe] text-[#7c3aed] px-3 py-1 rounded-full border border-purple-200 tabular-nums">
              {totalCount.toLocaleString('en-IN')} Unique Customers
            </span>
          </div>
          <p className="text-xs font-semibold text-[#475569] mt-1">
            {headerSubtitle || '1 Row = 1 Customer Journey combining Razorpay Orders/Notes, Retries/Failed Attempts, Upgrades & Meta Ads Attribution.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0f172a]">
            <span>Show:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const nextSz = Number(e.target.value);
                if (onPageSizeChange) onPageSizeChange(nextSz);
                else {
                  setLocalPageSize(nextSz);
                  setLocalPage(1);
                }
              }}
              className="bg-[#f8fafc] border border-[#cbd5e1] rounded-lg px-2 py-1 text-xs font-bold text-[#0f172a] focus:outline-none focus:border-purple-500"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <button
            onClick={handleExportXLSX}
            disabled={isExporting}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-xl text-xs font-bold text-[#0f172a] hover:bg-slate-100 hover:border-purple-300 transition-colors shadow-xs disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#7c3aed]" />
            <span>{isExporting ? 'Preparing Excel...' : 'Export Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Table Canvas with Blurred Page-Reload Overlay */}
      <div className="relative w-full overflow-x-auto scrollbar-thin">
        <TableLoadingOverlay
          isLoading={isLoading}
          hasRows={pageRows.length > 0}
          page={safePage}
          totalPages={totalPages}
          label={`Loading ${pageSize} customer journeys from PostgreSQL...`}
        />
        <table className={`w-max min-w-full text-left text-xs border-collapse transition-all duration-200 ${isLoading && pageRows.length > 0 ? 'blur-[2.5px] opacity-55 pointer-events-none select-none' : ''}`}>
          <thead className="bg-[#f8fafc] text-[#0f172a] uppercase text-[11px] font-semibold tracking-wider border-b border-[#e2e8f0]">
            <tr>
              {isVis('customer') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('customer_name')}>
                  <div className="flex items-center gap-1">
                    Customer Profile
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('phone') && <th className="py-2.5 px-3.5 whitespace-nowrap">Phone Number</th>}
              {isVis('email') && <th className="py-2.5 px-3.5 whitespace-nowrap">Email Address</th>}
              {isVis('funnel') && <th className="py-2.5 px-3.5 whitespace-nowrap">Landing Funnel</th>}
              {isVis('language') && <th className="py-2.5 px-3.5 whitespace-nowrap">Report Language</th>}
              {isVis('plan') && <th className="py-2.5 px-3.5 whitespace-nowrap">Product Plan</th>}
              {isVis('upgrade') && <th className="py-2.5 px-3.5 whitespace-nowrap">Upgrade Taken</th>}
              {isVis('failedCount') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('failed_attempts_count')}>
                  <div className="flex items-center gap-1">
                    Failed Attempts
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('finalStatus') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('final_status')}>
                  <div className="flex items-center gap-1">
                    Final Status
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('revenue') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('total_captured_revenue_inr')}>
                  <div className="flex items-center gap-1">
                    Captured Revenue
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('netRevenue') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('total_net_revenue_inr')}>
                  <div className="flex items-center gap-1">
                    Net Settlement
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('feeTax') && <th className="py-2.5 px-3.5 whitespace-nowrap">Fee &amp; Tax</th>}
              {isVis('method') && <th className="py-2.5 px-3.5 whitespace-nowrap">Payment Method</th>}
              {isVis('orderId') && <th className="py-2.5 px-3.5 whitespace-nowrap">Razorpay Order ID</th>}
              {isVis('paymentId') && <th className="py-2.5 px-3.5 whitespace-nowrap">Razorpay Payment ID</th>}
              {isVis('failureReason') && <th className="py-2.5 px-3.5 whitespace-nowrap">Failure Reason</th>}
              {isVis('aiTelemateStatus') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('ai_call_status')}>
                  <div className="flex items-center gap-1 text-[#7c3aed]">
                    <Bot className="w-3.5 h-3.5" />
                    <span>AI Telemate Status</span>
                    <ArrowUpDown className="w-3 h-3 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('aiCallAttempts') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('ai_call_attempts')}>
                  <div className="flex items-center gap-1">
                    <span>AI Calls</span>
                    <ArrowUpDown className="w-3 h-3 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('aiCallDuration') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Duration</th>}
              {isVis('aiCallOutcome') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Call Outcome</th>}
              {isVis('aiRecoveryLink') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Recovery</th>}
              {isVis('aiSentiment') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Sentiment</th>}
              {isVis('aiLeadCategory') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Score &amp; Bucket</th>}
              {isVis('aiSummaryRec') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Summary &amp; Audio</th>}
              {isVis('aiNextAction') && <th className="py-2.5 px-3.5 whitespace-nowrap">AI Next Action</th>}
              {isVis('metaCampaign') && <th className="py-2.5 px-3.5 whitespace-nowrap">Meta Campaign</th>}
              {isVis('metaAdset') && <th className="py-2.5 px-3.5 whitespace-nowrap">Meta Ad Set</th>}
              {isVis('metaAd') && <th className="py-2.5 px-3.5 whitespace-nowrap">Meta Ad &amp; Creative</th>}
              {isVis('placement') && <th className="py-2.5 px-3.5 whitespace-nowrap">Placement</th>}
              {isVis('attribution') && <th className="py-2.5 px-3.5 whitespace-nowrap">Attribution</th>}
              {isVis('adSpend') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('ad_day_spend_inr')}>
                  <div className="flex items-center gap-1">
                    Ad Spend (Day)
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              {isVis('property') && <th className="py-2.5 px-3.5 whitespace-nowrap">Property &amp; Direction</th>}
              {isVis('timestamp') && (
                <th className="py-2.5 px-3.5 cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('last_attempt_at')}>
                  <div className="flex items-center gap-1">
                    Last Activity (IST)
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#334155]" />
                  </div>
                </th>
              )}
              <th className="py-2.5 px-3.5 text-center border-l border-[#e2e8f0] whitespace-nowrap">Journey 360</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#e2e8f0] text-[#0f172a] bg-white font-sans">
            {isLoading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={30} className="py-12 text-center text-sm font-bold text-[#334155]">
                  Loading correlated Customer Journeys from PostgreSQL...
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={30} className="py-12 text-center text-sm font-bold text-[#334155]">
                  No customer journeys match the selected parameters.
                </td>
              </tr>
            ) : (
              pageRows.map((j) => {
                const isCaptured = j.final_status === 'CAPTURED';
                const revenue = Number(j.total_captured_revenue_inr || 0);
                const tl = Array.isArray(j.attempts_timeline) ? j.attempts_timeline : [];
                const attemptedInr = revenue > 0 ? revenue : Math.max(...tl.map((a) => Number(a.amountInr || 0)), 0);
                const netRev = Number(j.total_net_revenue_inr || 0);
                const feeTax = Number(j.total_fee_inr || 0) + Number(j.total_tax_inr || 0);
                const adSpend = Number(j.ad_day_spend_inr || 0);
                const hasUpgrade = j.upgrade_status === 'CAPTURED' || j.upgrade_status === 'BUMP_CAPTURED';

                return (
                  <tr
                    key={j.id}
                    onClick={() => onSelectJourney(j)}
                    className="hover:bg-[#f8faff] cursor-pointer transition-colors group h-10 border-b border-[#f1f5f9]"
                  >
                    {isVis('customer') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#6366f1] to-[#7c3aed] text-white font-extrabold text-[11px] flex items-center justify-center shrink-0">
                            {(j.customer_name || 'C').charAt(0).toUpperCase()}
                          </div>
                          <span className="font-extrabold text-[#0f172a] text-[13px] group-hover:text-[#7c3aed]">
                            {j.customer_name}
                          </span>
                          {j.unique_customer_id && (
                            <span className="text-[11px] font-mono font-bold text-[#334155]">
                              ({j.unique_customer_id})
                            </span>
                          )}
                          {j.is_internal_test && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#1e293b] text-[9.5px] font-semibold">
                              TEST
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {isVis('phone') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 tabular-nums font-bold text-[12px]">
                          <Phone className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                          <span>{j.phone_number || '—'}</span>
                        </div>
                      </td>
                    )}

                    {isVis('email') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-medium text-[12px] text-[#1e293b]">
                          <Mail className="w-3.5 h-3.5 text-[#334155] shrink-0" />
                          <span>{j.email_id || '—'}</span>
                        </div>
                      </td>
                    )}

                    {isVis('funnel') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ede9fe] text-[#7c3aed] font-extrabold text-[11px] border border-purple-200">
                          <Globe className="w-3 h-3" />
                          <span>/{j.landing_funnel || 'direct'}</span>
                        </span>
                      </td>
                    )}

                    {isVis('language') && (
                      <td className="py-2 px-3.5 whitespace-nowrap font-bold text-[12px]">
                        {j.report_language || '—'}
                      </td>
                    )}

                    {isVis('plan') && (
                      <td className="py-2 px-3.5 whitespace-nowrap font-bold text-[12px]">
                        {j.product_plan || '—'}
                      </td>
                    )}

                    {isVis('upgrade') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {hasUpgrade ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-[#7c3aed] font-semibold text-[10.5px] border border-purple-200">
                            <Sparkles className="w-3 h-3" />
                            <span>
                              {j.upgrade_status === 'BUMP_CAPTURED'
                                ? `BUMP (${j.addon_name || '₹1,799'})`
                                : `YES ₹${Number(j.upgrade_amount_inr || 1799).toLocaleString('en-IN')}`}
                            </span>
                          </span>
                        ) : j.upgrade_status === 'FAILED' ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold text-[10.5px] border border-rose-200">
                            UPGRADE FAILED
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#475569]">NO</span>
                        )}
                      </td>
                    )}

                    {isVis('failedCount') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded-full font-mono font-semibold text-[11px] ${
                              j.failed_attempts_count === 0
                                ? 'bg-slate-100 text-[#1e293b]'
                                : isCaptured
                                ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                : 'bg-rose-100 text-rose-800 border border-rose-300'
                            }`}
                          >
                            {j.failed_attempts_count}
                          </span>
                          {j.failed_attempts_count > 0 && (
                            <span className="text-[10px] font-bold text-[#334155]">
                              {isCaptured ? 'Failed → Recovered' : 'Failed'}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {isVis('finalStatus') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold text-[10.5px] uppercase tracking-wider ${
                            isCaptured
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                              : 'bg-rose-50 text-rose-800 border border-rose-300'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isCaptured ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                          {j.final_status}
                        </span>
                      </td>
                    )}

                    {isVis('revenue') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {isCaptured ? (
                          <span className="font-semibold tabular-nums text-[13px] text-emerald-700">
                            ₹{revenue.toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <div>
                            <span className="font-semibold tabular-nums text-[12.5px] text-rose-700">
                              {attemptedInr > 0 ? `Tried ₹${attemptedInr.toLocaleString('en-IN')}` : '₹0'}
                            </span>
                            {attemptedInr > 0 && (
                              <span className="block text-[10px] text-[#64748b]">Failed Checkout</span>
                            )}
                          </div>
                        )}
                      </td>
                    )}

                    {isVis('netRevenue') && (
                      <td className="py-2 px-3.5 whitespace-nowrap tabular-nums font-bold text-[12px] text-[#0f172a]">
                        ₹{netRev.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                    )}

                    {isVis('feeTax') && (
                      <td className="py-2 px-3.5 whitespace-nowrap tabular-nums text-[11.5px] text-[#334155]">
                        ₹{feeTax.toFixed(2)}
                      </td>
                    )}

                    {isVis('method') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span className="font-bold uppercase text-[11px] text-[#0f172a]">
                          {j.payment_method || '—'}
                        </span>
                        {j.payment_vpa_or_bank && (
                          <span className="ml-1.5 text-[11px] font-mono text-[#334155]">
                            ({j.payment_vpa_or_bank})
                          </span>
                        )}
                      </td>
                    )}

                    {isVis('orderId') && (
                      <td className="py-2 px-3.5 whitespace-nowrap font-mono text-[11.5px] font-semibold text-[#334155]">
                        {j.latest_razorpay_order_id || '—'}
                      </td>
                    )}

                    {isVis('paymentId') && (
                      <td className="py-2 px-3.5 whitespace-nowrap font-mono text-[11.5px] font-bold text-[#2563eb]">
                        {j.latest_razorpay_payment_id || '—'}
                      </td>
                    )}

                    {isVis('failureReason') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {j.last_failure_reason ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 max-w-[260px] truncate" title={j.last_failure_reason}>
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate">{j.last_failure_reason}</span>
                          </span>
                        ) : (
                          <span className="text-[#475569]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('aiTelemateStatus') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {j.ai_call_status === 'RECOVERED_BY_AI' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold text-[10.5px]">
                            <Bot className="w-3 h-3" />
                            RECOVERED BY AI
                          </span>
                        ) : j.ai_call_status === 'CONNECTED' || j.ai_call_status === 'PAYMENT_LINK_SENT' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[10.5px]">
                            <PhoneCall className="w-3 h-3" />
                            {j.ai_call_status.replace(/_/g, ' ')}
                          </span>
                        ) : j.ai_call_status === 'NOT_REQUIRED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[#1e293b] font-bold text-[10.5px]">
                            DIRECT PAID
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-[#7c3aed] border border-purple-200 font-bold text-[10.5px]"
                            title="AI Telemate voice calling pending integration — 0 calls triggered so far"
                          >
                            <Bot className="w-3 h-3" />
                            {j.ai_call_status && j.ai_call_status !== 'NOT_CALLED'
                              ? j.ai_call_status.replace(/_/g, ' ')
                              : 'NOT CALLED YET'}
                          </span>
                        )}
                      </td>
                    )}

                    {isVis('aiCallAttempts') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full font-mono font-semibold text-[11px] ${
                            (j.ai_call_attempts || 0) > 0
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-slate-100 text-[#334155]'
                          }`}
                        >
                          {j.ai_call_attempts || 0}
                        </span>
                      </td>
                    )}

                    {isVis('aiCallDuration') && (
                      <td className="py-2 px-3.5 whitespace-nowrap tabular-nums text-[11.5px] font-semibold text-[#475569]">
                        {(j.ai_call_duration_sec || 0) > 0
                          ? `${Math.floor(j.ai_call_duration_sec / 60)}m ${j.ai_call_duration_sec % 60}s`
                          : '—'}
                      </td>
                    )}

                    {isVis('aiCallOutcome') && (
                      <td className="py-2 px-3.5 whitespace-nowrap text-[11.5px] font-semibold text-[#334155]">
                        {j.ai_call_outcome || <span className="text-[#475569]">—</span>}
                      </td>
                    )}

                    {isVis('aiRecoveryLink') && (
                      <td className="py-2 px-3.5 whitespace-nowrap tabular-nums text-[11.5px]">
                        {Number(j.ai_recovered_revenue_inr || 0) > 0 ? (
                          <span className="font-semibold text-emerald-700">
                            ₹{Number(j.ai_recovered_revenue_inr).toLocaleString('en-IN')}
                          </span>
                        ) : j.ai_recovery_link_sent ? (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                            LINK SENT
                          </span>
                        ) : (
                          <span className="text-[#475569]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('aiSentiment') && (
                      <td className="py-2 px-3.5 whitespace-nowrap text-[11px] font-semibold">
                        {j.ai_sentiment ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                            {j.ai_sentiment}
                          </span>
                        ) : (
                          <span className="text-[#94a3b8]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('aiLeadCategory') && (
                      <td className="py-2 px-3.5 whitespace-nowrap text-[11px] font-bold">
                        {j.ai_lead_category || j.ai_lead_score ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 uppercase">
                            {j.ai_lead_category || 'Lead'} {j.ai_lead_score ? `(${j.ai_lead_score})` : ''}
                          </span>
                        ) : (
                          <span className="text-[#94a3b8]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('aiSummaryRec') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {(() => {
                          const recCount =
                            Number(j.ai_recordings_count || 0) || (j.ai_call_recording_url ? 1 : 0);
                          const callsCount = Number(j.ai_call_attempts || 0);
                          const dur = Number(j.ai_call_duration_sec || 0);
                          const durLabel =
                            dur > 0 ? `${Math.floor(dur / 60)}m ${dur % 60}s` : '';
                          if (recCount === 0 && callsCount === 0) {
                            return <span className="text-[#94a3b8]">—</span>;
                          }
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectJourney(j, 'telemate');
                              }}
                              title={j.ai_call_summary || 'Open AI Telemate Recordings & History'}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-[10.5px] font-bold text-[#6d28d9] hover:bg-violet-100 whitespace-nowrap"
                            >
                              <Bot className="w-3 h-3 shrink-0" />
                              <span>
                                {recCount > 0
                                  ? `${recCount} Recording${recCount > 1 ? 's' : ''}`
                                  : `${callsCount} Call${callsCount > 1 ? 's' : ''}`}
                                {durLabel ? ` · ${durLabel}` : ''}
                              </span>
                            </button>
                          );
                        })()}
                      </td>
                    )}

                    {isVis('aiNextAction') && (
                      <td className="py-2 px-3.5 max-w-[200px]">
                        <span className="text-[11px] text-[#475569] line-clamp-1">{j.ai_next_action || '—'}</span>
                      </td>
                    )}

                    {isVis('metaCampaign') && (
                      <td className="py-2 px-3.5 whitespace-nowrap font-semibold text-[12px]" title={j.meta_campaign_name || j.raw_utm_campaign || ''}>
                        {j.meta_campaign_name || (j.raw_utm_campaign ? `${j.raw_utm_campaign.slice(0, 40)}...` : '—')}
                      </td>
                    )}

                    {isVis('metaAdset') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {j.meta_adset_name ? (
                          <div className="flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                            <span className="font-semibold text-[12px]">{j.meta_adset_name}</span>
                            {j.meta_adset_id && <span className="text-[10.5px] font-mono text-[#2563eb]">({j.meta_adset_id})</span>}
                          </div>
                        ) : (
                          <span className="text-[#475569]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('metaAd') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {j.meta_ad_name ? (
                          <div className="flex items-center gap-1.5 font-bold text-[12px]">
                            <Video className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                            <span>{j.meta_ad_name}</span>
                          </div>
                        ) : (
                          <span className="text-[#475569]">—</span>
                        )}
                      </td>
                    )}

                    {isVis('placement') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-[#0f172a] font-mono font-bold text-[11px] border border-slate-200">
                          {j.placement || 'Direct'}
                        </span>
                      </td>
                    )}

                    {isVis('attribution') && (
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            j.attribution_status === 'DIRECT_META_MATCH'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : j.attribution_status === 'INHERITED_JOURNEY_MATCH'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-slate-100 text-[#1e293b]'
                          }`}
                        >
                          {(j.attribution_status || 'UNKNOWN').replace(/_/g, ' ')}
                        </span>
                      </td>
                    )}

                    {isVis('adSpend') && (
                      <td className="py-2 px-3.5 whitespace-nowrap tabular-nums font-bold text-[12px]">
                        {adSpend > 0 ? `₹${adSpend.toLocaleString('en-IN')}` : '—'}
                      </td>
                    )}

                    {isVis('property') && (
                      <td className="py-2 px-3.5 whitespace-nowrap text-[11.5px] font-semibold text-[#334155]">
                        {[j.property_type, j.entrance_direction].filter(Boolean).join(' · ') || '—'}
                      </td>
                    )}

                    {isVis('timestamp') && (
                      <td className="py-2 px-3.5 whitespace-nowrap text-[#0f172a] text-[11.5px] font-semibold">
                        {j.last_attempt_at
                          ? `${new Date(j.last_attempt_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}, ${new Date(j.last_attempt_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                          : '—'}
                      </td>
                    )}

                    <td className="py-2 px-3.5 text-center border-l border-[#e2e8f0] whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectJourney(j);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-white bg-[#7c3aed] hover:bg-[#6d28d9] transition-colors shadow-xs"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Timeline ({j.total_attempts_count})</span>
                        </button>
                        {onDeleteJourney && (
                          <button
                            type="button"
                            title="Delete row & reset testing logs"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteRow(j);
                            }}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ServerPaginationFooter
        page={safePage}
        totalPages={totalPages}
        total={totalCount}
        pageSize={pageSize}
        noun="customer journeys"
        isLoading={isLoading}
        onPageChange={(nextPage) => {
          if (onPageChange) onPageChange(nextPage);
          else setLocalPage(nextPage);
        }}
      />

      {/* Sleek In-App Delete Confirmation Modal */}
      {confirmDeleteRow && onDeleteJourney && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => !deletingRow && setConfirmDeleteRow(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-base font-bold text-[#0f172a]">Delete Lead Row?</h4>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  Remove <strong className="text-[#0f172a]">{confirmDeleteRow.customer_name || 'this lead'}</strong>
                  {confirmDeleteRow.phone_number ? (
                    <span className="font-mono text-[#6d28d9] font-semibold"> ({confirmDeleteRow.phone_number})</span>
                  ) : null}{' '}
                  and reset its AI Calling &amp; WhatsApp history so you can re-test cleanly?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingRow}
                onClick={() => setConfirmDeleteRow(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#334155] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingRow}
                onClick={async () => {
                  setDeletingRow(true);
                  try {
                    await onDeleteJourney(confirmDeleteRow);
                    setConfirmDeleteRow(null);
                  } finally {
                    setDeletingRow(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingRow ? 'Deleting...' : 'Delete & Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
