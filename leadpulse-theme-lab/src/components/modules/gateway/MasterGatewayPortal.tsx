'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { themeLabApi } from '../../../lib/api';
import { BusinessUnitCode, CompanyCode } from '../../../data/types';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Gem,
  Globe,
  Hand,
  Layers,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

export const MasterGatewayPortal: React.FC = () => {
  const {
    appStage,
    setAppStage,
    selectedCompany,
    enterCompanyWorkflow,
    enterCategoryWorkflow,
    authUser,
    isSessionRestoring,
    isSuperAdmin,
    canAccessCompany,
    canAccessCategory,
    applyAuthSession,
    logout,
    setDateRange,
    setCustomDateRange,
  } = useApp();

  // Page 1 Login State (Strictly empty until authenticated)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLifting, setIsLifting] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [activeCompanyHover, setActiveCompanyHover] = useState<CompanyCode>('GLOBALINCH');
  const [activeCategoryHover, setActiveCategoryHover] = useState<string>('VASTU_REPORT');

  // Live PostgreSQL Stats for Gateway Cards (strictly hydrated from backend DB)
  const [gatewayStatsMap, setGatewayStatsMap] = useState<Record<string, { journeys: number; captured: number; revenue: number; spend: number; roas: number }>>({});
  const getStat = (comp: string, cat: string) =>
    gatewayStatsMap[`${comp}.${cat}`] || { journeys: 0, captured: 0, revenue: 0, spend: 0, roas: 0 };
  const globalInchStats = getStat('GLOBALINCH', 'VASTU_REPORT');
  const palmistryStats = getStat('GLOBALINCH', 'PALMISTRY');
  const vastuShikharStats = getStat('VASTU_SHIKHAR', 'VASTU');
  const astrologyStats = getStat('VASTU_SHIKHAR', 'ASTROLOGY');
  const consultancyStats = getStat('VASTU_SHIKHAR', 'CONSULTANCY');
  const astroshiStats = getStat('MANGO_TREE', 'ASTROSHI');

  useEffect(() => {
    if (authUser && (appStage === 'COMPANY_SELECT' || appStage === 'CATEGORY_SELECT')) {
      themeLabApi
        .getGatewayPreviewStats()
        .then((res) => {
          const next: Record<string, { journeys: number; captured: number; revenue: number; spend: number; roas: number }> = {};
          const keys: Array<[string, string]> = [
            ['GLOBALINCH', 'VASTU_REPORT'],
            ['GLOBALINCH', 'PALMISTRY'],
            ['VASTU_SHIKHAR', 'VASTU'],
            ['VASTU_SHIKHAR', 'ASTROLOGY'],
            ['VASTU_SHIKHAR', 'CONSULTANCY'],
            ['MANGO_TREE', 'ASTROSHI'],
          ];
          for (const [comp, cat] of keys) {
            const d = res?.[comp]?.[cat];
            if (d) {
              next[`${comp}.${cat}`] = {
                journeys: Number(d.journeys || 0),
                captured: Number(d.captured || 0),
                revenue: Math.round(Number(d.revenue || 0)),
                spend: Math.round(Number(d.spend || 0)),
                roas: Number(d.roas || 0),
              };
            }
          }
          setGatewayStatsMap(next);
        })
        .catch(() => setGatewayStatsMap({}));
    } else {
      setGatewayStatsMap({});
    }
  }, [appStage, authUser]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setLoginError('Please enter both email and password.');
      return;
    }
    setLoginError('');
    setIsAuthenticating(true);
    try {
      const res = await themeLabApi.login({ email: email.trim(), password: password });
      if (!res?.token || !res?.user) {
        setLoginError('Invalid email or password.');
        setIsAuthenticating(false);
        return;
      }
      applyAuthSession(res.user);
      setDateRange('TODAY');
      setCustomDateRange(null);
      setIsLifting(true);
      setTimeout(() => {
        setAppStage('COMPANY_SELECT');
        setIsLifting(false);
        setIsAuthenticating(false);
      }, 450);
    } catch (err: any) {
      setLoginError(err?.message || 'Invalid email or password. Access denied.');
      setIsAuthenticating(false);
    }
  };

  if (isSessionRestoring) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#f4f6fb] text-[#0f172a]">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <Activity className="w-5 h-5 text-[#6d28d9] animate-pulse" />
          <span className="text-sm font-semibold text-[#1e1b4b]">Verifying LeadPulse session...</span>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAGE 1: LOGIN SCREEN (Zero-Leak Public Showcase + Full-Height Sign-In Studio)
  // =========================================================================
  if (appStage === 'LOGIN') {
    return (
      <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white text-[#0f172a] overflow-x-hidden">
        {/* LEFT 6 COLS: MIDNIGHT OBSIDIAN-INDIGO ENTERPRISE SHOWCASE (NO PRIVATE TELEMETRY) */}
        <div className="hidden lg:flex lg:col-span-6 relative flex-col justify-between bg-gradient-to-br from-[#0f172a] via-[#131b36] to-[#1e1b4b] p-12 xl:p-16 text-white overflow-hidden">
          {/* Subtle Ambient Glows */}
          <div className="pointer-events-none absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-violet-600/20 blur-[140px]" />
          <div className="pointer-events-none absolute -bottom-28 right-0 h-[420px] w-[420px] rounded-full bg-indigo-500/15 blur-[140px]" />

          {/* Top Brand Row */}
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6d28d9] via-[#7c3aed] to-[#6366f1] flex items-center justify-center shadow-lg shadow-violet-900/40 ring-1 ring-white/25">
                <Activity className="w-5 h-5 stroke-[2.4]" />
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight leading-none">LeadPulse</div>
                <div className="text-[11px] font-semibold text-violet-300 mt-0.5">
                  Revenue Intelligence · Enterprise
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1 text-[11px] font-semibold tracking-wide text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              RBAC SECURED PORTAL
            </span>
          </div>

          {/* Center Capability Highlights (Zero Customer/Company Numbers Pre-Auth) */}
          <div className="relative z-10 max-w-xl space-y-8 my-auto py-8">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-violet-200 mb-4">
                <Sparkles className="w-3 h-3" />
                Enterprise Revenue OS
              </span>
              <h1 className="text-3xl xl:text-[40px] font-bold tracking-tight leading-[1.16] text-white">
                Unified Attribution, Settlements &amp; AI Operations
              </h1>
              <p className="mt-3.5 text-sm xl:text-[15px] text-slate-300 leading-relaxed">
                Sign in to access your isolated corporate workspaces, real-time ad &amp; payment reconciliation, and automated WhatsApp &amp; voice workflows.
              </p>
            </div>

            <div className="space-y-3.5">
              {[
                {
                  icon: BarChart3,
                  accent: 'text-violet-300 bg-violet-500/15 border-violet-400/25',
                  title: 'Cross-Channel Revenue Attribution',
                  desc: 'End-to-end funnel visibility connecting ad spend, landing routes, and gateway settlements.',
                },
                {
                  icon: Zap,
                  accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25',
                  title: 'Automated Reporting & Recovery',
                  desc: 'Scheduled executive briefings, PDF dossiers, and failed-checkout recovery pipelines.',
                },
                {
                  icon: MessageSquare,
                  accent: 'text-sky-300 bg-sky-500/15 border-sky-400/25',
                  title: 'WhatsApp QR & Groq AI Assistant',
                  desc: 'Authenticated device link with role-scoped AI insights and live customer inbox.',
                },
              ].map((feat) => {
                const FIcon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.05] backdrop-blur-sm p-4 transition-colors hover:bg-white/[0.08]"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${feat.accent}`}
                    >
                      <FIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white leading-snug">{feat.title}</div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">{feat.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Security Footer */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-white/10 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Multi-Tenant Workspace Isolation · Encrypted Session</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">Platform v2.8</span>
          </div>
        </div>

        {/* RIGHT 6 COLS: FULL-HEIGHT EXECUTIVE SIGN-IN STUDIO */}
        <div className="lg:col-span-6 relative flex flex-col justify-between bg-[#f8fafc] px-6 py-7 sm:px-10 lg:px-12 xl:px-16 overflow-hidden">
          {/* Subtle Ambient Backdrop on Right Surface */}
          <div className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-violet-200/35 blur-[110px]" />
          <div className="pointer-events-none absolute bottom-0 -left-16 h-72 w-72 rounded-full bg-indigo-200/25 blur-[100px]" />

          {/* Top Subtle Row */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="lg:hidden flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6d28d9] to-[#7c3aed] flex items-center justify-center text-white shadow-sm">
                <Activity className="w-4 h-4 stroke-[2.4]" />
              </div>
              <span className="text-base font-bold text-[#0f172a]">LeadPulse</span>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs font-semibold text-[#475569]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Authentication Gateway Ready</span>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6d28d9] bg-white border border-violet-200/80 px-3.5 py-1.5 rounded-full shadow-xs">
              Tier-1 RBAC
            </span>
          </div>

          {/* Spacious, Production-Scale Sign-In Card */}
          <div
            className={`relative z-10 w-full max-w-[580px] mx-auto my-auto py-6 transition-all duration-700 ${
              isLifting ? 'animate-card-lift' : 'animate-fade-scale'
            }`}
          >
            <div className="overflow-hidden rounded-[26px] border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.12)]">
              {/* Top Gradient Accent Bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-[#5b21b6] via-[#7c3aed] to-[#6366f1]" />

              <div className="p-8 sm:p-11 xl:p-12">
                <div className="mb-8 flex items-start justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50/80 px-3 py-1 text-[11px] font-bold tracking-wide text-[#6d28d9] mb-3.5">
                      <Lock className="w-3 h-3" />
                      WORKSTATION SIGN IN
                    </div>
                    <h2 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#0f172a] leading-tight">
                      Welcome back
                    </h2>
                    <p className="mt-2 text-sm font-medium text-[#64748b] leading-relaxed">
                      Enter your administrator credentials to unlock workspace selection.
                    </p>
                  </div>
                  <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-50 to-indigo-50 border border-violet-100 items-center justify-center shrink-0 text-[#6d28d9]">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                </div>

                {loginError && (
                  <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-[13px] font-semibold text-rose-700">
                    {loginError}
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-6">
                  <div>
                    <label className="block text-[13px] font-bold text-[#1e293b] mb-2">
                      Workstation Email
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-4 py-3.5 text-[14px] font-semibold text-[#0f172a] placeholder-slate-400 focus:border-[#6d28d9] focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10 transition-all"
                        placeholder="you@company.com"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-[13px] font-bold text-[#1e293b]">Password</label>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                        Encrypted Auth
                      </span>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-12 py-3.5 text-[14px] font-semibold text-[#0f172a] placeholder-slate-400 focus:border-[#6d28d9] focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10 transition-all"
                        placeholder="••••••••••••"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-4 top-3.5 p-0.5 text-slate-400 hover:text-[#0f172a] transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[13px]">
                    <span className="flex items-center gap-2 text-[#475569] font-medium select-none">
                      <ShieldCheck className="h-4 w-4 text-[#6d28d9]" />
                      Persistent RBAC session enabled
                    </span>
                    <span className="text-[11px] font-semibold text-[#64748b]">
                      Strict Scope Isolation
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isAuthenticating}
                    className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#5b21b6] via-[#6d28d9] to-[#7c3aed] py-4 text-[15px] font-bold text-white shadow-lg shadow-violet-600/25 hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {isAuthenticating ? 'Authenticating Workspace...' : 'Sign In to LeadPulse'}
                    <ArrowRight className="h-[18px] w-[18px]" />
                  </button>
                </form>

                {/* Integrated Security Guarantees Strip */}
                <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-3 gap-2 text-[11px] font-semibold text-[#64748b]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>TLS 1.3 Session</span>
                  </div>
                  <div className="flex items-center gap-1.5 justify-center">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>RBAC Verified</span>
                  </div>
                  <div className="flex items-center gap-1.5 justify-end">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Zero Data Leak</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Legal / RBAC Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#64748b] pt-4 border-t border-slate-200/70">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6d28d9]" />
              Enterprise Role-Based Access Control
            </span>
            <span>All telemetry remains hidden until authenticated</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAGE 2: SELECT OPERATING COMPANY (POST-LOGIN — STEP 1 OF 2)
  // =========================================================================
  if (appStage === 'COMPANY_SELECT') {
    const sumField = (items: Array<{ journeys: number; revenue: number; spend: number }>, field: 'journeys' | 'revenue' | 'spend') =>
      items.reduce((acc, s) => acc + s[field], 0);
    const vsAll = {
      journeys:
        (canAccessCategory('VASTU_SHIKHAR', 'VASTU') ? vastuShikharStats.journeys : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'ASTROLOGY') ? astrologyStats.journeys : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'CONSULTANCY') ? consultancyStats.journeys : 0),
      revenue:
        (canAccessCategory('VASTU_SHIKHAR', 'VASTU') ? vastuShikharStats.revenue : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'ASTROLOGY') ? astrologyStats.revenue : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'CONSULTANCY') ? consultancyStats.revenue : 0),
      spend:
        (canAccessCategory('VASTU_SHIKHAR', 'VASTU') ? vastuShikharStats.spend : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'ASTROLOGY') ? astrologyStats.spend : 0) +
        (canAccessCategory('VASTU_SHIKHAR', 'CONSULTANCY') ? consultancyStats.spend : 0),
    };
    const giAll = {
      journeys:
        (canAccessCategory('GLOBALINCH', 'VASTU_REPORT') ? globalInchStats.journeys : 0) +
        (canAccessCategory('GLOBALINCH', 'PALMISTRY') ? palmistryStats.journeys : 0),
      revenue:
        (canAccessCategory('GLOBALINCH', 'VASTU_REPORT') ? globalInchStats.revenue : 0) +
        (canAccessCategory('GLOBALINCH', 'PALMISTRY') ? palmistryStats.revenue : 0),
      spend:
        (canAccessCategory('GLOBALINCH', 'VASTU_REPORT') ? globalInchStats.spend : 0) +
        (canAccessCategory('GLOBALINCH', 'PALMISTRY') ? palmistryStats.spend : 0),
    };
    const mtAll = canAccessCategory('MANGO_TREE', 'ASTROSHI')
      ? astroshiStats
      : { journeys: 0, revenue: 0, spend: 0, roas: 0 };
    const combinedJourneys = sumField([vsAll, giAll, mtAll], 'journeys');
    const combinedRevenue = sumField([vsAll, giAll, mtAll], 'revenue');
    const combinedSpend = sumField([vsAll, giAll, mtAll], 'spend');
    const combinedRoas = combinedSpend > 0 ? Number((combinedRevenue / combinedSpend).toFixed(2)) : 0;

    const companies: Array<{
      code: CompanyCode;
      name: string;
      tagline: string;
      categoriesContained: string[];
      icon: any;
      isMasterHub?: boolean;
      hasLiveTelemetry: boolean;
      leadsCount: number;
      revAmount: number;
      roas: number;
      statusLabel: string;
      accentTop: string;
    }> = [
      {
        code: 'VASTU_SHIKHAR',
        name: 'Vastu Shikhar',
        tagline: 'Vedic Astrology, Vastu Architecture & Private Bespoke Consultations',
        categoriesContained: [
          canAccessCategory('VASTU_SHIKHAR', 'ASTROLOGY') ? `Astrology (${astrologyStats.journeys} Live)` : '',
          canAccessCategory('VASTU_SHIKHAR', 'VASTU') ? `Vastu (${vastuShikharStats.journeys} Live)` : '',
          canAccessCategory('VASTU_SHIKHAR', 'CONSULTANCY') ? `Consultancy (${consultancyStats.journeys} Live)` : '',
        ].filter(Boolean),
        icon: Building2,
        hasLiveTelemetry: vsAll.journeys > 0,
        leadsCount: vsAll.journeys,
        revAmount: vsAll.revenue,
        roas: vsAll.spend > 0 ? Number((vsAll.revenue / vsAll.spend).toFixed(2)) : 0,
        statusLabel: vsAll.journeys > 0 ? 'LIVE TELEMETRY' : 'AUTHORIZED WORKSPACE',
        accentTop: 'border-t-emerald-500',
      },
      {
        code: 'GLOBALINCH',
        name: 'GlobalInch',
        tagline: 'Automated 16-Zone Floorplan Reports, AI Voice Recovery & Direct Checkout Funnels',
        categoriesContained: [
          canAccessCategory('GLOBALINCH', 'VASTU_REPORT') ? `Vastu Wheel (${globalInchStats.journeys} Live)` : '',
          canAccessCategory('GLOBALINCH', 'PALMISTRY') ? `Palmistry (${palmistryStats.journeys} Live)` : '',
        ].filter(Boolean),
        icon: Globe,
        hasLiveTelemetry: giAll.journeys > 0,
        leadsCount: giAll.journeys,
        revAmount: giAll.revenue,
        roas: giAll.spend > 0 ? Number((giAll.revenue / giAll.spend).toFixed(2)) : 0,
        statusLabel: giAll.journeys > 0 ? 'LIVE TELEMETRY' : 'AUTHORIZED WORKSPACE',
        accentTop: 'border-t-emerald-500',
      },
      {
        code: 'MANGO_TREE',
        name: 'Mango Tree Technology',
        tagline: 'Spiritual Life Guidance, Live Webinars & WhatsApp AI Recovery',
        categoriesContained: [`Astroshi Spiritual (${mtAll.journeys} Live)`],
        icon: Gem,
        hasLiveTelemetry: mtAll.journeys > 0,
        leadsCount: mtAll.journeys,
        revAmount: mtAll.revenue,
        roas: mtAll.spend > 0 ? Number((mtAll.revenue / mtAll.spend).toFixed(2)) : 0,
        statusLabel: mtAll.journeys > 0 ? 'LIVE TELEMETRY' : 'AUTHORIZED WORKSPACE',
        accentTop: 'border-t-emerald-500',
      },
      {
        code: 'ALL',
        name: 'All Companies Combined',
        tagline: 'Unified Master Intelligence Hub consolidating all connected corporate workspaces',
        categoriesContained: ['All 6 Categories', 'Unified Live Telemetry'],
        icon: Layers,
        isMasterHub: true,
        hasLiveTelemetry: combinedJourneys > 0,
        leadsCount: combinedJourneys,
        revAmount: combinedRevenue,
        roas: combinedRoas,
        statusLabel: 'MASTER HUB',
        accentTop: 'border-t-[#6d28d9]',
      },
    ];

    const visibleCompanies = companies.filter((c) => canAccessCompany(c.code));
    const resolvedExpandedCompany = visibleCompanies.some((c) => c.code === activeCompanyHover)
      ? activeCompanyHover
      : visibleCompanies[0]?.code;

    return (
      <div className="relative min-h-screen w-full flex flex-col justify-between bg-[#f4f6fb] text-[#0f172a] overflow-x-hidden">
        {/* Top Midnight Obsidian Gateway Bar (Matches Main Portal Header) */}
        <header className="w-full h-[64px] shrink-0 bg-gradient-to-r from-[#0f172a] via-[#131b36] to-[#1e1b4b] border-b border-indigo-950/90 px-6 lg:px-10 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6d28d9] via-[#7c3aed] to-[#6366f1] flex items-center justify-center text-white shadow-md ring-1 ring-white/20">
              <Activity className="w-4 h-4 stroke-[2.4]" />
            </div>
            <div>
              <span className="font-bold text-[15px] tracking-tight text-white block leading-none">
                LeadPulse Workspace Gateway
              </span>
              <span className="text-[10.5px] font-medium text-violet-300 block mt-0.5">
                {authUser?.fullName || 'Workspace Member'} · {isSuperAdmin ? 'Owner Full Access' : 'Scoped Access'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Full-Width Center Stage */}
        <main className="flex-1 w-full max-w-[1540px] mx-auto px-6 lg:px-10 py-6 lg:py-8 flex flex-col justify-center animate-fade-scale">
          {/* Split Executive Header + Live Aggregate Strip */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3.5 py-1 text-[11px] font-bold text-[#6d28d9] mb-2.5">
                <Zap className="h-3.5 w-3.5" />
                AUTHENTICATED · STEP 1 OF 2
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0f172a]">
                Select Operating Company
              </h1>
              <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
                {visibleCompanies.length === 1
                  ? 'Your account has scoped access to this operating company. Click to select its authorized category.'
                  : 'Hover over any company card to inspect its live telemetry and category tracks, then click to enter.'}
              </p>
            </div>

            {/* Global Workspace Telemetry Strip */}
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs shrink-0">
              <div className="pr-3 border-r border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Authorized Companies
                </div>
                <div className="text-sm font-bold text-[#0f172a] tabular-nums mt-0.5">
                  {visibleCompanies.filter((c) => !c.isMasterHub).length} Workspace{visibleCompanies.filter((c) => !c.isMasterHub).length === 1 ? '' : 's'}
                </div>
              </div>
              <div className="pr-3 border-r border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Synced Revenue
                </div>
                <div className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                  ₹{combinedRevenue.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Journeys &amp; ROAS
                </div>
                <div className="text-sm font-bold text-[#6d28d9] tabular-nums mt-0.5">
                  {combinedJourneys} Leads · {combinedRoas.toFixed(2)}x
                </div>
              </div>
            </div>
          </div>

          {visibleCompanies.length === 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center shadow-sm">
              <ShieldCheck className="w-10 h-10 text-rose-500 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-[#0f172a]">No Company Workspaces Assigned</h2>
              <p className="text-xs text-[#64748b] mt-1 max-w-md mx-auto">
                Your administrator has not assigned any company or category access to {authUser?.email} yet.
              </p>
            </div>
          ) : (
          /* Edge-to-Edge Authorized Company Cards */
          <div className="flex flex-col lg:flex-row items-stretch gap-4 w-full lg:h-[465px]">
            {visibleCompanies.map((comp) => {
              const Icon = comp.icon;
              const isExpanded = resolvedExpandedCompany === comp.code;
              const isDarkMaster = Boolean(comp.isMasterHub);

              return (
                <div
                  key={comp.code}
                  onMouseEnter={() => {
                    if (activeCompanyHover !== comp.code) {
                      setActiveCompanyHover(comp.code);
                    }
                  }}
                  onFocus={() => setActiveCompanyHover(comp.code)}
                  onClick={() => enterCompanyWorkflow(comp.code)}
                  style={{
                    transition:
                      'flex-grow 460ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 350ms ease, border-color 300ms ease',
                  }}
                  className={`group relative rounded-2xl border cursor-pointer overflow-hidden will-change-[flex-grow] min-w-0 ${
                    isDarkMaster
                      ? 'bg-gradient-to-br from-[#0f172a] via-[#131b36] to-[#1e1b4b] text-white border-indigo-900/90'
                      : 'bg-white text-[#0f172a]'
                  } ${
                    isExpanded
                      ? `w-full lg:flex-[2.9] ${
                          isDarkMaster
                            ? 'border-violet-500/60 shadow-[0_24px_55px_-14px_rgba(30,27,75,0.45)]'
                            : comp.hasLiveTelemetry
                            ? 'border-emerald-300 shadow-[0_24px_55px_-14px_rgba(16,185,129,0.2)]'
                            : 'border-violet-300 shadow-[0_24px_55px_-14px_rgba(109,40,217,0.16)]'
                        }`
                      : `w-full lg:flex-[1] ${
                          isDarkMaster
                            ? 'border-indigo-900/80 shadow-md'
                            : 'border-slate-200/90 hover:border-slate-300 shadow-theme-card'
                        }`
                  }`}
                >
                  {/* Top Accent Strip */}
                  <div
                    className={`h-[4px] w-full ${
                      isDarkMaster
                        ? 'bg-gradient-to-r from-[#7c3aed] to-[#6366f1]'
                        : comp.hasLiveTelemetry
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : 'bg-slate-200'
                    }`}
                  />

                  {/* COLLAPSED RAIL LAYER (Desktop Only — Fades Out Smoothly) */}
                  <div
                    className={`hidden lg:flex absolute inset-x-0 top-[4px] bottom-0 p-6 flex-col justify-between transition-opacity duration-200 ${
                      isExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100 delay-100'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-6">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
                            isDarkMaster
                              ? 'border-white/15 bg-white/10 text-violet-300'
                              : comp.hasLiveTelemetry
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-[#475569]'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isDarkMaster
                              ? 'bg-violet-400'
                              : comp.hasLiveTelemetry
                              ? 'bg-emerald-500 animate-pulse'
                              : 'bg-slate-300'
                          }`}
                        />
                      </div>

                      <h2
                        className={`text-[17px] font-bold leading-snug ${
                          isDarkMaster ? 'text-white' : 'text-[#0f172a]'
                        }`}
                      >
                        {comp.name}
                      </h2>

                      <p
                        className={`mt-2 text-xs leading-relaxed line-clamp-3 ${
                          isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                        }`}
                      >
                        {comp.tagline}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                            isDarkMaster
                              ? 'bg-white/10 text-violet-200'
                              : comp.hasLiveTelemetry
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                              : 'bg-slate-100 text-[#64748b]'
                          }`}
                        >
                          {comp.leadsCount.toLocaleString('en-IN')} leads
                        </span>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                            isDarkMaster
                              ? 'bg-white/10 text-slate-200'
                              : 'bg-violet-50 text-[#6d28d9]'
                          }`}
                        >
                          {comp.categoriesContained.length} Track{comp.categoriesContained.length > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`pt-4 border-t flex items-center justify-between text-xs font-bold ${
                        isDarkMaster
                          ? 'border-white/10 text-violet-200'
                          : 'border-slate-100 text-[#334155]'
                      }`}
                    >
                      <span className="tabular-nums text-sm">
                        {comp.revAmount > 0
                          ? `₹${comp.revAmount.toLocaleString('en-IN')}`
                          : 'Standby'}
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 ${
                          isDarkMaster ? 'text-violet-300' : 'text-[#6d28d9]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* EXPANDED SHOWCASE LAYER (Fixed Wide Inner Width — Zero Text Reflow/Jitter!) */}
                  <div
                    className={`relative lg:absolute lg:top-[4px] lg:left-0 lg:w-[560px] xl:w-[630px] lg:h-[calc(100%-4px)] p-7 flex flex-col justify-between transition-all duration-300 ease-out ${
                      isExpanded
                        ? 'opacity-100 translate-x-0 delay-75'
                        : 'hidden lg:flex lg:opacity-0 lg:-translate-x-2 lg:pointer-events-none'
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3 mb-5">
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border ${
                              isDarkMaster
                                ? 'border-white/20 bg-white/10 text-violet-300'
                                : comp.hasLiveTelemetry
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-50 text-[#475569]'
                            }`}
                          >
                            <Icon className="h-6 w-6" />
                          </div>
                          <div>
                            <h2
                              className={`text-xl font-bold leading-tight ${
                                isDarkMaster ? 'text-white' : 'text-[#0f172a]'
                              }`}
                            >
                              {comp.name}
                            </h2>
                            <p
                              className={`text-xs mt-1 leading-relaxed ${
                                isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                              }`}
                            >
                              {comp.tagline}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-bold tracking-wide border whitespace-nowrap shrink-0 ${
                            isDarkMaster
                              ? 'border-violet-400/40 bg-violet-500/20 text-violet-200'
                              : comp.hasLiveTelemetry
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-[#64748b]'
                          }`}
                        >
                          {comp.statusLabel}
                        </span>
                      </div>

                      {/* 3 Embedded Executive KPI Tiles */}
                      <div className="grid grid-cols-3 gap-3 mb-5">
                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkMaster
                              ? 'bg-white/[0.07] border-white/10'
                              : comp.hasLiveTelemetry
                              ? 'bg-emerald-50/55 border-emerald-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Captured Revenue
                          </div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${
                              isDarkMaster
                                ? 'text-white'
                                : comp.revAmount > 0
                                ? 'text-emerald-700'
                                : 'text-[#475569]'
                            }`}
                          >
                            ₹{comp.revAmount.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkMaster
                              ? 'bg-white/[0.07] border-white/10'
                              : comp.hasLiveTelemetry
                              ? 'bg-violet-50/55 border-violet-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Customer Leads
                          </div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${
                              isDarkMaster ? 'text-violet-200' : 'text-[#0f172a]'
                            }`}
                          >
                            {comp.leadsCount.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkMaster
                              ? 'bg-white/[0.07] border-white/10'
                              : comp.hasLiveTelemetry
                              ? 'bg-indigo-50/55 border-indigo-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Meta Spend / ROAS
                          </div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${
                              isDarkMaster ? 'text-emerald-300' : 'text-[#4338ca]'
                            }`}
                          >
                            {comp.hasLiveTelemetry
                              ? `${comp.roas.toFixed(2)}x`
                              : 'Standby'}
                          </div>
                        </div>
                      </div>

                      {/* Category Track Cards */}
                      <div>
                        <div
                          className={`text-[10.5px] uppercase tracking-wider mb-2.5 font-bold ${
                            isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                          }`}
                        >
                          Available Categories &amp; Funnels ({comp.categoriesContained.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {comp.categoriesContained.map((cat, i) => (
                            <span
                              key={i}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                                isDarkMaster
                                  ? 'border-white/15 bg-white/10 text-slate-100'
                                  : cat.includes('Live')
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-[#334155]'
                              }`}
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Bottom CTA */}
                    <div
                      className={`mt-5 pt-4 border-t flex items-center justify-between gap-3 ${
                        isDarkMaster ? 'border-white/10' : 'border-slate-100'
                      }`}
                    >
                      <span
                        className={`text-xs font-medium ${
                          isDarkMaster ? 'text-slate-300' : 'text-[#64748b]'
                        }`}
                      >
                        {comp.hasLiveTelemetry
                          ? 'Real-time Razorpay & Meta Ads telemetry connected'
                          : 'Click to inspect isolated company categories'}
                      </span>

                      <div
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-colors shrink-0 ${
                          isDarkMaster
                            ? 'bg-white text-[#0f172a] hover:bg-violet-100'
                            : 'bg-[#6d28d9] text-white hover:bg-[#5b21b6]'
                        }`}
                      >
                        <span>{comp.isMasterHub ? 'Enter Master Hub' : 'Choose Category'}</span>
                        <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </main>

        {/* Bottom Workspace Telemetry Footer */}
        <footer className="w-full px-6 lg:px-10 py-3 border-t border-slate-200/80 bg-white/80 text-[11.5px] text-[#64748b] flex flex-wrap items-center justify-between gap-2">
          <span>LeadPulse Revenue Intelligence · Multi-Tenant Workspace Isolation Active</span>
          <span className="font-semibold text-[#334155]">
            Live Telemetry: GlobalInch ({globalInchStats.journeys}) · Vastu Shikhar Vastu ({vastuShikharStats.journeys})
          </span>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // PAGE 3: CHOOSE CATEGORY INSIDE SELECTED COMPANY (STEP 2 OF 2)
  // =========================================================================
  if (appStage === 'CATEGORY_SELECT') {
    let categoryList: Array<{
      id: BusinessUnitCode;
      title: string;
      subtitle: string;
      description: string;
      icon: any;
      subTracks: string[];
      hasLiveData: boolean;
      leadsCount: number;
      revAmount: number;
    }> = [];

    let companyTitle = 'GlobalInch';
    let companySubtitle = 'Select a category workspace inside GlobalInch';

    if (selectedCompany === 'VASTU_SHIKHAR') {
      companyTitle = 'Vastu Shikhar';
      companySubtitle = 'Vedic Architecture, Astrology & Bespoke Consultations';
      const vsTotalLeads = vastuShikharStats.journeys + astrologyStats.journeys + consultancyStats.journeys;
      const vsTotalRev = vastuShikharStats.revenue + astrologyStats.revenue + consultancyStats.revenue;
      categoryList = [
        {
          id: 'ALL',
          title: 'All Vastu Shikhar Categories',
          subtitle: 'Combined View (Astrology + Vastu + Consultancy)',
          description: 'Consolidated live workspace across all Vastu Shikhar verticals.',
          icon: Layers,
          subTracks: [
            `Vastu (${vastuShikharStats.journeys})`,
            `Astrology (${astrologyStats.journeys})`,
            `Consultancy (${consultancyStats.journeys})`,
          ],
          hasLiveData: vsTotalLeads > 0,
          leadsCount: vsTotalLeads,
          revAmount: vsTotalRev,
        },
        {
          id: 'ASTROLOGY',
          title: 'Astrology',
          subtitle: 'Meta Video & Funnel Optimization Dominant',
          description: 'Live Janam Kundali & Saturn Transit video campaign performance.',
          icon: Sparkles,
          subTracks: ['Meta Video Winners', 'Kundali Reels', 'AI + WA Recovery'],
          hasLiveData: astrologyStats.journeys > 0,
          leadsCount: astrologyStats.journeys,
          revAmount: astrologyStats.revenue,
        },
        {
          id: 'VASTU',
          title: 'Vastu',
          subtitle: 'Dual AI (Calling + WhatsApp) Recovery Strong',
          description: 'Live ₹97 audit + ₹1,499 upgrade funnel with AI Calling + WhatsApp AI.',
          icon: Compass,
          subTracks: ['₹97 Audit Funnel', 'AI Voice + WA Dual', 'High-Ticket Upgrades'],
          hasLiveData: vastuShikharStats.journeys > 0,
          leadsCount: vastuShikharStats.journeys,
          revAmount: vastuShikharStats.revenue,
        },
        {
          id: 'CONSULTANCY',
          title: 'Consultancy',
          subtitle: 'AI Calling High-Ticket Dominant (₹4,999+)',
          description: 'High-ticket private villa & factory consultations closed via AI Voice Calling.',
          icon: Building2,
          subTracks: ['AI Voice Closing', 'Bespoke Audits', 'VIP Consultations'],
          hasLiveData: consultancyStats.journeys > 0,
          leadsCount: consultancyStats.journeys,
          revAmount: consultancyStats.revenue,
        },
      ];
    } else if (selectedCompany === 'GLOBALINCH') {
      companyTitle = 'GlobalInch';
      companySubtitle = 'Automated 16-Zone Digital Floorplans & AI Palm Analysis';
      const giTotalLeads = globalInchStats.journeys + palmistryStats.journeys;
      const giTotalRev = globalInchStats.revenue + palmistryStats.revenue;
      categoryList = [
        {
          id: 'VASTU_REPORT',
          title: 'Vastu Wheel Report',
          subtitle: 'AI Calling Dominant Recovery (₹1,499)',
          description: 'Live checkout telemetry with AiTeleMate instant callback recovery & Meta Video Reels.',
          icon: Compass,
          subTracks: ['AI Calling Dominant', 'Hindi & English Reports', 'Video Hook Attribution'],
          hasLiveData: globalInchStats.journeys > 0,
          leadsCount: globalInchStats.journeys,
          revAmount: globalInchStats.revenue,
        },
        {
          id: 'PALMISTRY',
          title: 'Palmistry',
          subtitle: 'WhatsApp AI Mate Dominant Recovery (₹999)',
          description: 'Live digital palm reading driven by 2-way WhatsApp AI Mate chat recovery.',
          icon: Hand,
          subTracks: ['WhatsApp AI Mate', 'Palm Photo Scan', '1-Tap Link Recovery'],
          hasLiveData: palmistryStats.journeys > 0,
          leadsCount: palmistryStats.journeys,
          revAmount: palmistryStats.revenue,
        },
        {
          id: 'ALL',
          title: 'All GlobalInch Categories',
          subtitle: 'Consolidated GlobalInch Telemetry (Vastu Wheel + Palmistry)',
          description: 'Combined live reporting across GlobalInch verticals.',
          icon: Layers,
          subTracks: [`Vastu Wheel (${globalInchStats.journeys})`, `Palmistry (${palmistryStats.journeys})`],
          hasLiveData: giTotalLeads > 0,
          leadsCount: giTotalLeads,
          revAmount: giTotalRev,
        },
      ];
    } else {
      companyTitle = 'Mango Tree Technology';
      companySubtitle = 'Spiritual E-Commerce, Webinars & WhatsApp AI Mate';
      categoryList = [
        {
          id: 'ASTROSHI',
          title: 'Astroshi',
          subtitle: 'WhatsApp AI Mate + Webinar Video Funnel (₹499)',
          description: 'Live webinar registration & missed-checkout recovery via WhatsApp AI.',
          icon: Gem,
          subTracks: ['WhatsApp AI Mate', 'Webinar Video Funnel', 'Auto Follow-up'],
          hasLiveData: astroshiStats.journeys > 0,
          leadsCount: astroshiStats.journeys,
          revAmount: astroshiStats.revenue,
        },
        {
          id: 'ALL',
          title: 'All Mango Tree Technology Data',
          subtitle: 'Full Company Telemetry',
          description: 'Unified live workspace view for Mango Tree Technology.',
          icon: Layers,
          subTracks: ['All Astroshi Funnels', 'Settlements'],
          hasLiveData: astroshiStats.journeys > 0,
          leadsCount: astroshiStats.journeys,
          revAmount: astroshiStats.revenue,
        },
      ];
    }

    const visibleCategoryList = categoryList.filter((c) => canAccessCategory(selectedCompany, c.id));
    const resolvedExpandedCategory = visibleCategoryList.some((c) => c.id === activeCategoryHover)
      ? activeCategoryHover
      : visibleCategoryList.find((c) => c.hasLiveData && c.id !== 'ALL')?.id || visibleCategoryList[0]?.id;

    const totalCatLeads = visibleCategoryList
      .filter((c) => c.id !== 'ALL')
      .reduce((acc, c) => acc + c.leadsCount, 0);
    const totalCatRev = visibleCategoryList
      .filter((c) => c.id !== 'ALL')
      .reduce((acc, c) => acc + c.revAmount, 0);

    return (
      <div className="relative min-h-screen w-full flex flex-col justify-between bg-[#f4f6fb] text-[#0f172a] overflow-x-hidden animate-slide-in-left">
        {/* Top Midnight Obsidian Gateway Bar (Matches Step 1 & Main Portal Header) */}
        <header className="w-full h-[64px] shrink-0 bg-gradient-to-r from-[#0f172a] via-[#131b36] to-[#1e1b4b] border-b border-indigo-950/90 px-6 lg:px-10 flex items-center justify-between text-white">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6d28d9] via-[#7c3aed] to-[#6366f1] flex items-center justify-center text-white shadow-md ring-1 ring-white/20">
                <Activity className="w-4 h-4 stroke-[2.4]" />
              </div>
              <div>
                <span className="font-bold text-[15px] tracking-tight text-white block leading-none">
                  LeadPulse Workspace Gateway
                </span>
                <span className="text-[10.5px] font-medium text-violet-300 block mt-0.5">
                  {companyTitle} · Category Workspace Selector
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAppStage('COMPANY_SELECT')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] px-3 py-1.5 text-xs font-semibold text-white transition-colors ml-2"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-violet-300" />
              All Companies
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/20 px-3 py-1 text-[11px] font-bold text-violet-200">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-300 animate-pulse" />
              STEP 2 OF 2 · {companyTitle.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Full-Width Center Stage */}
        <main className="flex-1 w-full max-w-[1540px] mx-auto px-6 lg:px-10 py-6 lg:py-8 flex flex-col justify-center">
          {/* Split Executive Header + Company Telemetry Strip */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <button
                  type="button"
                  onClick={() => setAppStage('COMPANY_SELECT')}
                  className="sm:hidden inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-[#0f172a]"
                >
                  <ArrowLeft className="h-3 w-3 text-[#6d28d9]" />
                  Back
                </button>
                <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3.5 py-1 text-[11px] font-bold text-[#6d28d9]">
                  <Zap className="h-3.5 w-3.5" />
                  STEP 2 OF 2 · CHOOSE CATEGORY
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0f172a]">
                Choose Category inside {companyTitle}
              </h1>
              <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
                {companySubtitle}. Hover any track to inspect isolated parameters, then click to open its Dashboard.
              </p>
            </div>

            {/* Company Scope Summary Strip */}
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs shrink-0">
              <div className="pr-3 border-r border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Company Scope
                </div>
                <div className="text-sm font-bold text-[#0f172a] mt-0.5">{companyTitle}</div>
              </div>
              <div className="pr-3 border-r border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Synced Revenue
                </div>
                <div
                  className={`text-sm font-bold tabular-nums mt-0.5 ${
                    totalCatRev > 0 ? 'text-emerald-700' : 'text-[#64748b]'
                  }`}
                >
                  ₹{totalCatRev.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  Category Tracks
                </div>
                <div className="text-sm font-bold text-[#6d28d9] tabular-nums mt-0.5">
                  {visibleCategoryList.length} View{visibleCategoryList.length === 1 ? '' : 's'} · {totalCatLeads} Leads
                </div>
              </div>
            </div>
          </div>

          {/* Edge-to-Edge Authorized Category Cards */}
          <div className="flex flex-col lg:flex-row items-stretch gap-4 w-full lg:h-[465px]">
            {visibleCategoryList.map((cat) => {
              const Icon = cat.icon;
              const isExpanded = resolvedExpandedCategory === cat.id;
              const isDarkCombined = cat.id === 'ALL';

              return (
                <div
                  key={cat.id}
                  onMouseEnter={() => {
                    if (activeCategoryHover !== cat.id) {
                      setActiveCategoryHover(cat.id);
                    }
                  }}
                  onFocus={() => setActiveCategoryHover(cat.id)}
                  onClick={() => enterCategoryWorkflow(selectedCompany, cat.id)}
                  style={{
                    transition:
                      'flex-grow 460ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 350ms ease, border-color 300ms ease',
                  }}
                  className={`group relative rounded-2xl border cursor-pointer overflow-hidden will-change-[flex-grow] min-w-0 ${
                    isDarkCombined
                      ? 'bg-gradient-to-br from-[#0f172a] via-[#131b36] to-[#1e1b4b] text-white border-indigo-900/90'
                      : 'bg-white text-[#0f172a]'
                  } ${
                    isExpanded
                      ? `w-full lg:flex-[2.6] ${
                          isDarkCombined
                            ? 'border-violet-500/60 shadow-[0_24px_55px_-14px_rgba(30,27,75,0.45)]'
                            : cat.hasLiveData
                            ? 'border-emerald-300 shadow-[0_24px_55px_-14px_rgba(16,185,129,0.2)]'
                            : 'border-violet-300 shadow-[0_24px_55px_-14px_rgba(109,40,217,0.16)]'
                        }`
                      : `w-full lg:flex-[1] ${
                          isDarkCombined
                            ? 'border-indigo-900/80 shadow-md'
                            : 'border-slate-200/90 hover:border-slate-300 shadow-theme-card'
                        }`
                  }`}
                >
                  {/* Top Accent Strip */}
                  <div
                    className={`h-[4px] w-full ${
                      isDarkCombined
                        ? 'bg-gradient-to-r from-[#7c3aed] to-[#6366f1]'
                        : cat.hasLiveData
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : 'bg-slate-200'
                    }`}
                  />

                  {/* COLLAPSED RAIL LAYER (Desktop Only — Zero Text Reflow) */}
                  <div
                    className={`hidden lg:flex absolute inset-x-0 top-[4px] bottom-0 p-6 flex-col justify-between transition-opacity duration-200 ${
                      isExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100 delay-100'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-6">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
                            isDarkCombined
                              ? 'border-white/15 bg-white/10 text-violet-300'
                              : cat.hasLiveData
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-[#475569]'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isDarkCombined
                              ? 'bg-violet-400'
                              : cat.hasLiveData
                              ? 'bg-emerald-500 animate-pulse'
                              : 'bg-slate-300'
                          }`}
                        />
                      </div>

                      <h3
                        className={`text-[17px] font-bold leading-snug ${
                          isDarkCombined ? 'text-white' : 'text-[#0f172a]'
                        }`}
                      >
                        {cat.title}
                      </h3>

                      <p
                        className={`mt-2 text-xs leading-relaxed line-clamp-3 ${
                          isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                        }`}
                      >
                        {cat.description}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                            isDarkCombined
                              ? 'bg-white/10 text-violet-200'
                              : cat.hasLiveData
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                              : 'bg-slate-100 text-[#64748b]'
                          }`}
                        >
                          {cat.leadsCount.toLocaleString('en-IN')} leads
                        </span>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                            isDarkCombined
                              ? 'bg-white/10 text-slate-200'
                              : 'bg-violet-50 text-[#6d28d9]'
                          }`}
                        >
                          {cat.subTracks.length} Funnels
                        </span>
                      </div>
                    </div>

                    <div
                      className={`pt-4 border-t flex items-center justify-between text-xs font-bold ${
                        isDarkCombined
                          ? 'border-white/10 text-violet-200'
                          : 'border-slate-100 text-[#334155]'
                      }`}
                    >
                      <span className="tabular-nums text-sm">
                        {cat.revAmount > 0
                          ? `₹${cat.revAmount.toLocaleString('en-IN')}`
                          : '0 Records'}
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 ${
                          isDarkCombined ? 'text-violet-300' : 'text-[#6d28d9]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* EXPANDED SHOWCASE LAYER (Fixed Wide Inner Width — Zero Jitter) */}
                  <div
                    className={`relative lg:absolute lg:top-[4px] lg:left-0 lg:w-[620px] xl:w-[700px] lg:h-[calc(100%-4px)] p-7 flex flex-col justify-between transition-all duration-300 ease-out ${
                      isExpanded
                        ? 'opacity-100 translate-x-0 delay-75'
                        : 'hidden lg:flex lg:opacity-0 lg:-translate-x-2 lg:pointer-events-none'
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border ${
                              isDarkCombined
                                ? 'border-white/20 bg-white/10 text-violet-300'
                                : cat.hasLiveData
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-50 text-[#475569]'
                            }`}
                          >
                            <Icon className="h-6 w-6" />
                          </div>
                          <div>
                            <h3
                              className={`text-xl font-bold leading-tight ${
                                isDarkCombined ? 'text-white' : 'text-[#0f172a]'
                              }`}
                            >
                              {cat.title}
                            </h3>
                            <p
                              className={`text-xs font-semibold mt-0.5 ${
                                isDarkCombined ? 'text-violet-300' : 'text-[#6d28d9]'
                              }`}
                            >
                              {cat.subtitle}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-bold tracking-wide border whitespace-nowrap shrink-0 ${
                            isDarkCombined
                              ? 'border-violet-400/40 bg-violet-500/20 text-violet-200'
                              : cat.hasLiveData
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-[#64748b]'
                          }`}
                        >
                          {isDarkCombined
                            ? 'CONSOLIDATED VIEW'
                            : cat.hasLiveData
                            ? 'LIVE TELEMETRY'
                            : '0 RECORDS · STANDBY'}
                        </span>
                      </div>

                      <p
                        className={`text-xs leading-relaxed mb-5 ${
                          isDarkCombined ? 'text-slate-300' : 'text-[#475569]'
                        }`}
                      >
                        {cat.description}
                      </p>

                      {/* 3 Embedded KPI Tiles */}
                      <div className="grid grid-cols-3 gap-3 mb-5">
                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkCombined
                              ? 'bg-white/[0.07] border-white/10'
                              : cat.hasLiveData
                              ? 'bg-emerald-50/55 border-emerald-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Captured Revenue
                          </div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${
                              isDarkCombined
                                ? 'text-white'
                                : cat.revAmount > 0
                                ? 'text-emerald-700'
                                : 'text-[#475569]'
                            }`}
                          >
                            ₹{cat.revAmount.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkCombined
                              ? 'bg-white/[0.07] border-white/10'
                              : cat.hasLiveData
                              ? 'bg-violet-50/55 border-violet-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Customer Journeys
                          </div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${
                              isDarkCombined ? 'text-violet-200' : 'text-[#0f172a]'
                            }`}
                          >
                            {cat.leadsCount.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border px-3.5 py-3 ${
                            isDarkCombined
                              ? 'bg-white/[0.07] border-white/10'
                              : cat.hasLiveData
                              ? 'bg-indigo-50/55 border-indigo-200/70'
                              : 'bg-slate-50 border-slate-200/70'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                            }`}
                          >
                            Workspace Mode
                          </div>
                          <div
                            className={`text-lg font-bold mt-1 ${
                              isDarkCombined
                                ? 'text-emerald-300'
                                : cat.hasLiveData
                                ? 'text-[#4338ca]'
                                : 'text-[#64748b]'
                            }`}
                          >
                            {cat.hasLiveData ? 'Live Synced' : 'Isolated 0'}
                          </div>
                        </div>
                      </div>

                      {/* Sub-Tracks Strip */}
                      <div>
                        <div
                          className={`text-[10.5px] uppercase tracking-wider mb-2.5 font-bold ${
                            isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                          }`}
                        >
                          Included Funnels &amp; Parameters ({cat.subTracks.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {cat.subTracks.map((st, i) => (
                            <span
                              key={i}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                                isDarkCombined
                                  ? 'border-white/15 bg-white/10 text-slate-100'
                                  : st.includes('Live')
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-[#334155]'
                              }`}
                            >
                              {st}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Bottom CTA */}
                    <div
                      className={`mt-5 pt-4 border-t flex items-center justify-between gap-3 ${
                        isDarkCombined ? 'border-white/10' : 'border-slate-100'
                      }`}
                    >
                      <span
                        className={`text-xs font-medium ${
                          isDarkCombined ? 'text-slate-300' : 'text-[#64748b]'
                        }`}
                      >
                        {cat.hasLiveData
                          ? 'Strict category telemetry isolation ready'
                          : 'Opens empty isolated dashboard (0 records)'}
                      </span>

                      <div
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-colors shrink-0 ${
                          isDarkCombined
                            ? 'bg-white text-[#0f172a] hover:bg-violet-100'
                            : 'bg-[#6d28d9] text-white hover:bg-[#5b21b6]'
                        }`}
                      >
                        <span>Enter Dashboard</span>
                        <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </main>

        {/* Bottom Workspace Telemetry Footer */}
        <footer className="w-full px-6 lg:px-10 py-3 border-t border-slate-200/80 bg-white/80 text-[11.5px] text-[#64748b] flex flex-wrap items-center justify-between gap-2">
          <span>LeadPulse Revenue Intelligence · Category Isolation Active ({companyTitle})</span>
          <span className="font-semibold text-[#334155]">
            Step 2 of 2 · Click any category card to launch main Dashboard
          </span>
        </footer>
      </div>
    );
  }

  return null;
};
