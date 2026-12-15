'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { themeLabApi } from '../../lib/api';
import { CompanyCategoryDropdown } from './CompanyCategoryDropdown';
import { TopBarAnnotationButton } from '../annotation/TopBarAnnotationButton';
import {
  Search,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Activity,
  X,
  Loader2,
  ArrowUpRight,
  User,
} from 'lucide-react';

const SEARCH_SHORTCUT_PAGES = [
  { id: 'dashboard', label: 'Dashboard', hint: 'Unified KPIs & Funnel' },
  { id: 'analytics', label: 'Analytics', hint: 'Daily Revenue & Demographics' },
  { id: 'leads', label: 'Lead Management', hint: 'All Customer Journeys' },
  { id: 'no-payment-leads', label: 'No Payment Lead Management', hint: 'Form-Filled · Never Clicked Pay' },
  { id: 'customers', label: 'Customer 360 CRM', hint: 'Customer Lifetime Profiles' },
  { id: 'automation', label: 'Automation Hub', hint: 'Schedules, Gmail & WhatsApp' },
  { id: 'razorpay', label: 'Razorpay Gateway', hint: 'Settlements & Refunds' },
  { id: 'meta-ads', label: 'Meta Video Ads', hint: 'Creatives & ROAS' },
  { id: 'ai-voice', label: 'AI Voice Dashboard', hint: 'Voice Telemetry & Recovery Queue' },
  { id: 'ai-campaigns', label: 'AI Campaigns', hint: 'Outbound & Sheet Campaigns' },
  { id: 'ai-agents', label: 'Voice Agents', hint: 'AI Prompts & Test Calling' },
  { id: 'ai-knowledge', label: 'Knowledge Base', hint: 'PDFs & Vector Chunks' },
  { id: 'ai-crm-calls', label: 'AI CRM & Call Logs', hint: 'Recordings, Transcripts & Journeys' },
  { id: 'testing-ai', label: 'Testing AI', hint: '3-Scenario AI Telemate & WhatsApp QR Sandbox' },
  { id: 'wati', label: 'WhatsApp QR & Groq', hint: 'Baileys QR & AI Assistant' },
];

interface TopHeaderProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onSelectJourney?: (journey: any) => void;
  title?: string;
  isLiveMode?: boolean;
  onToggleLiveMode?: () => void;
  liveRecordsCount?: number;
  onBrandClick?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  searchQuery: propSearchQuery,
  onSearchChange: propOnSearchChange,
  onSelectJourney,
  title = 'Dashboard',
  isLiveMode = true,
  onToggleLiveMode,
  liveRecordsCount = 0,
  onBrandClick,
  isSidebarCollapsed = false,
  onToggleSidebar,
}) => {
  const {
    globalSearch,
    setGlobalSearch,
    setActiveModule,
    setAppStage,
    notifications,
    authUser,
    currentUser,
    isSuperAdmin,
    logout,
  } = useApp();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeSearch = propSearchQuery !== undefined ? propSearchQuery : globalSearch;
  const handleSearchChange = (q: string) => {
    if (propOnSearchChange) propOnSearchChange(q);
    setGlobalSearch(q);
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Debounced live PostgreSQL search as user types
  useEffect(() => {
    const q = activeSearch.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await themeLabApi.getJourneys({
          search: q,
          limit: 6,
          excludeTests: true,
        });
        if (!cancelled) {
          setSearchResults(Array.isArray(res?.data) ? res.data : []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeSearch]);

  const matchedPages = activeSearch.trim()
    ? SEARCH_SHORTCUT_PAGES.filter(
        (p) =>
          p.label.toLowerCase().includes(activeSearch.trim().toLowerCase()) ||
          p.hint.toLowerCase().includes(activeSearch.trim().toLowerCase())
      ).slice(0, 4)
    : [];

  const sampleNotifications: Array<{ id: number; title: string; time: string; desc: string; isNew: boolean }> = [];

  return (
    <header className="relative w-full h-[64px] shrink-0 z-[60] flex items-center bg-gradient-to-r from-[#0f172a] via-[#131b36] to-[#1e1b4b] border-b border-indigo-950/90 shadow-sm text-white select-none">
      {/* Left Merged Brand Zone + Minimalist Chevron Sidebar Collapse Toggle */}
      <div className="w-[244px] lg:w-[260px] h-full shrink-0 flex items-center justify-between px-4 gap-2 border-r border-white/10">
        <button
          type="button"
          onClick={onBrandClick}
          className="flex items-center gap-2.5 text-left min-w-0 hover:opacity-90 transition-opacity cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#6d28d9] via-[#7c3aed] to-[#6366f1] flex items-center justify-center shadow-md shadow-violet-900/40 text-white shrink-0 ring-1 ring-white/20">
            <Activity className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-[15.5px] tracking-[-0.03em] text-white block leading-none truncate">
              LeadPulse
            </span>
            <span className="text-[10px] font-medium text-violet-300 block mt-0.5 truncate">
              Revenue Intelligence
            </span>
          </div>
        </button>

        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={isSidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={isSidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            className="w-7 h-7 rounded-full hover:bg-white/[0.14] border border-transparent hover:border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-all shrink-0 cursor-pointer"
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 stroke-[2.2]" />
            ) : (
              <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
            )}
          </button>
        )}
      </div>

      {/* Main Header Workspace Bar — Company Left | Right Cluster (Search + Date + Bell + Avatar) */}
      <div className="flex-1 min-w-0 h-full flex items-center justify-between gap-4 px-4 lg:px-6">
        {/* Left: Compact Workspace Switcher */}
        <div className="flex items-center shrink-0">
          <CompanyCategoryDropdown dark />
        </div>

        {/* Right Cluster: Highlighted Wider Search Bar + Date + Notifications + Avatar */}
        <div className="flex items-center gap-2.5 shrink-0" ref={notifRef}>
          {/* Working Live Search Bar (Right-Aligned, Slightly Wider) */}
          <div className="relative hidden md:block" ref={searchBoxRef}>
            <div className="relative flex items-center w-[280px] lg:w-[360px] xl:w-[420px] h-[36px] bg-white/95 rounded-xl border border-white/90 px-3 shadow-sm focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-400/75 transition-all">
              <Search className="w-3.5 h-3.5 text-[#6d28d9] flex-shrink-0 mr-2 stroke-[2.3]" />
              <input
                ref={searchInputRef}
                type="text"
                value={activeSearch}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  handleSearchChange(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0 && onSelectJourney) {
                    onSelectJourney(searchResults[0]);
                    setSearchFocused(false);
                  } else if (e.key === 'Enter' && matchedPages.length > 0) {
                    setActiveModule(matchedPages[0].id as any);
                    setSearchFocused(false);
                  }
                }}
                placeholder="Search leads, phones, orders, campaigns..."
                className="w-full min-w-0 pr-2 text-[12px] text-[#0f172a] placeholder:text-slate-500 bg-transparent border-none outline-none font-medium"
              />
              {activeSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSearchChange('');
                    setSearchResults([]);
                    searchInputRef.current?.focus();
                  }}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden xl:inline-flex shrink-0 items-center text-[10px] font-mono font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                  ⌘K
                </kbd>
              )}
            </div>

            {/* Live Search Results Dropdown */}
            {searchFocused && activeSearch.trim().length >= 1 && (
              <div className="absolute right-0 top-11 z-50 w-[440px] max-w-[92vw] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-[#0f172a] animate-in fade-in zoom-in-95 duration-150">
                {matchedPages.length > 0 && (
                  <div className="p-2 border-b border-slate-100">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                      Quick Navigate
                    </div>
                    {matchedPages.map((pg) => (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(pg.id as any);
                          setSearchFocused(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-violet-50 text-left transition-colors"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#0f172a]">{pg.label}</div>
                          <div className="text-[10.5px] text-[#64748b]">{pg.hint}</div>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#6d28d9]" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="p-2 max-h-72 overflow-y-auto">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                    <span>Matching Customer Journeys</span>
                    {searchLoading && <Loader2 className="w-3 h-3 animate-spin text-[#6d28d9]" />}
                  </div>

                  {activeSearch.trim().length < 2 ? (
                    <div className="px-2.5 py-3 text-xs text-[#64748b]">
                      Type at least 2 characters to search customers, phones, orders, or campaigns...
                    </div>
                  ) : !searchLoading && searchResults.length === 0 ? (
                    <div className="px-2.5 py-4 text-xs text-[#64748b] text-center">
                      No matching leads/orders found for &ldquo;{activeSearch.trim()}&rdquo;
                    </div>
                  ) : (
                    searchResults.map((j) => {
                      const ok = j.final_status === 'CAPTURED';
                      return (
                        <button
                          key={j.id || j.journey_key}
                          type="button"
                          onClick={() => {
                            if (onSelectJourney) onSelectJourney(j);
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-slate-50 text-left transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-violet-50 border border-violet-100 text-[#6d28d9] flex items-center justify-center shrink-0">
                              <User className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0f172a] truncate">
                                {j.customer_name || 'Customer'}
                              </div>
                              <div className="text-[10.5px] font-mono text-[#64748b] truncate">
                                {j.phone_number || j.email_id || 'No Phone'} ·{' '}
                                {j.meta_campaign_name ? j.meta_campaign_name.slice(0, 26) : `/${j.landing_funnel || 'direct'}`}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-bold tabular-nums text-[#0f172a]">
                              ₹{Number(j.total_captured_revenue_inr || 0).toLocaleString('en-IN')}
                            </div>
                            <span
                              className={`inline-block text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${
                                ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {j.final_status}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <TopBarAnnotationButton />

          {/* Notification Bell */}
          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-slate-200 hover:text-white hover:bg-white/[0.12] hover:border-white/25 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4 text-slate-100" />
              {(notifications.length > 0 || sampleNotifications.length > 0) && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#131b36]" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-12 z-50 w-80 bg-white rounded-2xl shadow-2xl border border-[#e2e8f0] p-4 animate-in fade-in zoom-in-95 duration-150 text-[#0f172a]">
                <div className="flex items-center justify-between pb-3 border-b border-[#e2e8f0]">
                  <span className="text-xs font-semibold text-[#0f172a]">System Telemetry &amp; Alerts</span>
                  <span className="text-[10px] font-semibold text-[#7c3aed] bg-[#ede9fe] px-2.5 py-0.5 rounded-full border border-purple-200">
                    {notifications.length + sampleNotifications.length} Alerts
                  </span>
                </div>
                <div className="divide-y divide-[#f1f5f9] max-h-72 overflow-y-auto mt-1">
                  {sampleNotifications.length === 0 && notifications.length === 0 ? (
                    <div className="py-5 text-center text-xs font-medium text-[#64748b]">
                      All caught up · No unread telemetry alerts
                    </div>
                  ) : (
                    sampleNotifications.map((n) => (
                      <div key={n.id} className="py-2.5 hover:bg-[#f8fafc] px-2 rounded-xl transition-colors cursor-pointer">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#0f172a]">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
                            <span>{n.title}</span>
                          </span>
                          <span className="text-[10px] tabular-nums font-bold text-[#334155]">{n.time}</span>
                        </div>
                        <p className="text-[11.5px] font-medium text-[#334155] mt-1 pl-3.5">{n.desc}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Avatar-Only Profile Trigger (Real Authenticated User + Sign Out) */}
          <div className="relative">
            {(() => {
              const displayName = authUser?.fullName || currentUser.fullName || 'User';
              const displayEmail = authUser?.email || currentUser.email || '';
              const displayRole = authUser?.roles?.[0] || currentUser.role || 'MEMBER';
              const initials = displayName
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0].toUpperCase())
                .join('') || 'U';
              return (
                <>
                  <button
                    type="button"
                    onClick={() => setShowProfileMenu(!showProfileMenu)}
                    title={`${displayName} · ${displayRole.replace(/_/g, ' ')}`}
                    aria-label="User Profile Menu"
                    className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#6d28d9] to-[#8b5cf6] text-white font-bold text-xs flex items-center justify-center shadow-sm ring-2 ring-white/25 hover:ring-violet-300 transition-all shrink-0 cursor-pointer"
                  >
                    {initials}
                  </button>

                  {showProfileMenu && (
                    <div className="absolute right-0 top-12 z-50 w-64 bg-white rounded-2xl shadow-2xl border border-[#e2e8f0] p-2 text-xs font-bold text-[#0f172a] animate-in fade-in zoom-in-95 duration-150">
                      <div className="px-3 py-2 border-b border-[#e2e8f0]">
                        <div className="text-xs font-bold text-[#0f172a] truncate">{displayName}</div>
                        <div className="text-[11px] text-[#475569] font-medium truncate">{displayEmail}</div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#ede9fe] text-[#6d28d9] text-[9.5px] font-bold uppercase tracking-wider">
                          {isSuperAdmin ? 'PROTECTED OWNER · SUPER ADMIN' : displayRole.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="py-1 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false);
                            setAppStage('COMPANY_SELECT');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-slate-50 text-[#0f172a] font-semibold transition-colors"
                        >
                          <span>Switch Company / Category</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false);
                            void logout();
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-rose-50 text-rose-600 font-bold transition-colors"
                        >
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </header>
  );
};
