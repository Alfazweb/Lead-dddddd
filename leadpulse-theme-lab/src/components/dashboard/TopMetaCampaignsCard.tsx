'use client';

import React, { useState, useMemo } from 'react';
import { TrendingUp, BarChart2, ArrowRight } from 'lucide-react';

interface CampaignItem {
  campaign_id: string;
  campaign_name: string;
  spend: number;
  revenue: number;
  roas: number;
  captured: number;
  failed_only: number;
  ctr?: number;
  cpa?: number;
  clicks?: number;
}

interface TopMetaCampaignsCardProps {
  campaigns: CampaignItem[];
  onNavigateAnalytics?: () => void;
  onSelectCampaign?: (campaign: CampaignItem) => void;
}

export const TopMetaCampaignsCard: React.FC<TopMetaCampaignsCardProps> = ({
  campaigns,
  onNavigateAnalytics,
  onSelectCampaign,
}) => {
  const [sortBy, setSortBy] = useState<'spend' | 'roas'>('spend');
  const [showLoss, setShowLoss] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { displayed, lossCount, hasWinners } = useMemo(() => {
    const active = [...(campaigns || [])].filter((c) => Number(c.spend || 0) > 0);
    const getRoas = (c: CampaignItem) => {
      const spend = Number(c.spend || 0);
      return spend > 0 ? Number(c.revenue || 0) / spend : Number(c.roas || 0);
    };
    const winners = active.filter((c) => getRoas(c) >= 1);
    const losses = active.length - winners.length;
    const list = !showLoss && winners.length > 0 ? [...winners] : [...active];

    if (sortBy === 'roas') {
      list.sort((a, b) => getRoas(b) - getRoas(a) || Number(b.revenue || 0) - Number(a.revenue || 0));
    } else {
      list.sort((a, b) => Number(b.spend || 0) - Number(a.spend || 0));
    }
    return {
      displayed: list.slice(0, showLoss ? 8 : 5),
      lossCount: losses,
      hasWinners: winners.length > 0,
    };
  }, [campaigns, sortBy, showLoss]);

  const maxScale = Math.max(
    1,
    ...displayed.map((c) => Math.max(Number(c.spend || 0), Number(c.revenue || 0))),
  );

  // Mini SVG Ring constants (44x44 crisp gauge)
  const r = 17.5;
  const circ = 2 * Math.PI * r;

  return (
    <div className="bg-white rounded-2xl border border-[#eef0f6] shadow-theme-card hover:shadow-theme-card-hover transition-shadow duration-200 p-6 flex flex-col lg:h-[520px] overflow-hidden">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2 shrink-0">
        <div>
          <h3 className="text-[17px] font-bold text-[#1e1b4b] tracking-tight flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#7c3aed]" />
            <span>Top Meta Campaigns (Spend vs ROAS)</span>
          </h3>
          <p className="text-[12.5px] font-medium text-[#334155] mt-0.5">
            Radial ROAS Gauge &amp; Spend-vs-Revenue Bullet Comparison
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateAnalytics}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7c3aed] hover:text-[#5b21b6] shrink-0"
        >
          <BarChart2 className="w-3.5 h-3.5" />
          <span>Full Analytics</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Legend + Sort Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-3 shrink-0">
        <div className="flex items-center gap-3.5 text-[11.5px] font-semibold text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-sm bg-blue-200 border border-blue-400" />
            Meta Spend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-sm bg-gradient-to-r from-[#7c3aed] to-[#10b981]" />
            Revenue Fill
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {lossCount > 0 && hasWinners && (
            <button
              type="button"
              onClick={() => setShowLoss((prev) => !prev)}
              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition-all ${
                showLoss
                  ? 'bg-rose-50 text-rose-700 border-rose-200 shadow-xs'
                  : 'bg-[#f8fafc] text-[#475569] border-[#e2e8f0] hover:text-[#1e1b4b]'
              }`}
              title="Toggle loss-making campaigns (< 1.00x ROAS)"
            >
              {showLoss ? `Hide Loss (${lossCount})` : `+ Loss (${lossCount})`}
            </button>
          )}
          <div className="flex items-center gap-0.5 bg-[#f8fafc] border border-[#e2e8f0] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setSortBy('spend')}
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-all ${
                sortBy === 'spend'
                  ? 'bg-[#7c3aed] text-white shadow-sm'
                  : 'text-[#334155] hover:text-[#1e1b4b]'
              }`}
            >
              Top Spend
            </button>
            <button
              type="button"
              onClick={() => setSortBy('roas')}
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-all ${
                sortBy === 'roas'
                  ? 'bg-[#7c3aed] text-white shadow-sm'
                  : 'text-[#334155] hover:text-[#1e1b4b]'
              }`}
            >
              Best ROAS
            </button>
          </div>
        </div>
      </div>

      {/* Bullet + Radial ROAS Rows (Scroll-contained so rows/hover strips never overflow card) */}
      <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col justify-start">
        {displayed.length === 0 ? (
          <div className="py-12 text-center text-xs font-medium text-[#475569]">
            Loading campaign telemetry...
          </div>
        ) : (
          displayed.map((c) => {
            const spend = Number(c.spend || 0);
            const rev = Number(c.revenue || 0);
            const roas = spend > 0 ? rev / spend : Number(c.roas || 0);
            const roasText = `${roas.toFixed(2)}x`;
            const spendPct = Math.max(4, Math.min(100, (spend / maxScale) * 100));
            const revPct = Math.max(3, Math.min(100, (rev / maxScale) * 100));
            const roasFill = Math.min(1, roas / 2); // 2.0x = 100% ring
            const dash = roasFill * circ;
            const isProfitable = roas >= 1;
            const isNearBreakeven = roas >= 0.9 && roas < 1;
            const isHovered = hoveredId === c.campaign_id;
            const ringStroke =
              roas >= 1.4
                ? '#10b981'
                : roas >= 1
                  ? '#7c3aed'
                  : isNearBreakeven
                    ? '#f59e0b'
                    : '#e11d48';
            const ringTextClass =
              roas >= 1.4
                ? 'text-emerald-800'
                : roas >= 1
                  ? 'text-[#5b21b6]'
                  : isNearBreakeven
                    ? 'text-amber-800'
                    : 'text-rose-800';
            const badgeClass =
              roas >= 1.4
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : roas >= 1
                  ? 'bg-violet-50 text-[#6d28d9] border-violet-200'
                  : isNearBreakeven
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';

            return (
              <div
                key={c.campaign_id}
                onMouseEnter={() => setHoveredId(c.campaign_id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectCampaign?.(c)}
                role={onSelectCampaign ? 'button' : undefined}
                tabIndex={onSelectCampaign ? 0 : undefined}
                onKeyDown={(e) => {
                  if (onSelectCampaign && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectCampaign(c);
                  }
                }}
                className={`relative p-2.5 rounded-xl border transition-colors duration-300 cursor-pointer ${
                  isHovered
                    ? 'bg-[#f5f3ff]/70 border-violet-200 shadow-sm'
                    : 'bg-[#f8fafc]/75 border-slate-200/70'
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Left: High-Contrast Radial ROAS Gauge Ring */}
                  <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                    <svg className="w-11 h-11 -rotate-90" viewBox="0 0 48 48">
                      <circle
                        cx="24"
                        cy="24"
                        r={r}
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="4.5"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r={r}
                        fill="none"
                        stroke={ringStroke}
                        strokeWidth="4.5"
                        strokeDasharray={`${dash} ${circ}`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span
                      className={`absolute text-[11px] font-bold tabular-nums tracking-tight ${ringTextClass}`}
                    >
                      {roasText}
                    </span>
                  </div>

                  {/* Center & Right: Full Name + Explicit ROAS Pill + Overlapping Bullet Bar */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[12.5px] font-semibold text-[#1e1b4b] truncate"
                        title={c.campaign_name}
                      >
                        {c.campaign_name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10.5px] font-bold tabular-nums ${badgeClass}`}
                        >
                          {roasText} ROAS
                        </span>
                        <span className="text-[12px] font-bold tabular-nums text-[#1e1b4b]">
                          <span className={isProfitable ? 'text-emerald-700' : 'text-[#5b21b6]'}>
                            ₹{Math.round(rev).toLocaleString('en-IN')}
                          </span>
                          <span className="text-[#475569] font-medium">
                            {' '}
                            / ₹{Math.round(spend).toLocaleString('en-IN')}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Overlapping Spend vs Revenue Bullet Track */}
                    <div className="relative h-3.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      {/* Outer Track: Meta Spend (Translucent Blue) */}
                      <div
                        key={`sp-${c.campaign_id}-${Math.round(spendPct)}`}
                        className="absolute inset-y-0 left-0 rounded-full bg-blue-200/80 border-r-2 border-blue-600 animate-bar-fill-x"
                        style={{ width: `${spendPct}%` }}
                      />
                      {/* Inner Overlay Bar: Attributed Revenue */}
                      <div
                        key={`rv-${c.campaign_id}-${Math.round(revPct)}`}
                        className={`relative h-2 top-[3px] ml-[2px] rounded-full animate-bar-fill-x ${
                          isProfitable
                            ? 'bg-gradient-to-r from-[#059669] to-[#10b981]'
                            : isNearBreakeven
                              ? 'bg-gradient-to-r from-[#d97706] to-[#f59e0b]'
                              : 'bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6]'
                        }`}
                        style={{ width: `calc(${revPct}% - 2px)`, animationDelay: '120ms' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Smooth CSS Grid Accordion Micro-Telemetry Strip */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isHovered ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-2 pt-1.5 border-t border-violet-200/60 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#334155] tabular-nums whitespace-nowrap">
                      <span>{c.captured} Paid Buyers · {c.failed_only} Failed</span>
                      <span>CTR: {c.ctr ?? 0}% · CPA: {c.cpa ? `₹${Math.round(c.cpa).toLocaleString('en-IN')}` : '—'}</span>
                      <span className={rev >= spend ? 'text-emerald-700' : 'text-rose-600'}>
                        Net: {rev >= spend ? '+' : '-'}₹{Math.abs(Math.round(rev - spend)).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
