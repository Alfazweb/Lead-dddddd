import { NavigationModule } from './types';

export type RouteStage = 'LOGIN' | 'COMPANY_SELECT' | 'CATEGORY_SELECT' | 'PORTAL';

export interface ParsedRoute {
  stage: RouteStage;
  companyCode?: string;
  module: NavigationModule;
  perspectiveTab?: 'ALL' | 'META' | 'RAZORPAY';
  subSegment?: string;
  campaignId?: string;
  videoAdId?: string;
  journeyId?: string;
}

const MODULE_TO_PATH: Record<NavigationModule, string> = {
  dashboard: '/dashboard',
  analytics: '/dashboard/analytics',
  leads: '/dashboard/lead-management',
  'no-payment-leads': '/dashboard/no-payment-leads',
  customers: '/dashboard/customer-360',
  accounts: '/dashboard/accounts',
  team: '/dashboard/team-roles',
  automation: '/dashboard/automation-hub',
  razorpay: '/dashboard/razorpay-gateway',
  'meta-ads': '/dashboard/meta-video-ads',
  reports: '/dashboard/revenue-reports',
  'landing-pages': '/dashboard/landing-pages',
  'ai-voice': '/dashboard/ai-telemate',
  'ai-campaigns': '/dashboard/ai-telemate/campaigns',
  'ai-agents': '/dashboard/ai-telemate/agents',
  'ai-knowledge': '/dashboard/ai-telemate/knowledge-base',
  'ai-crm-calls': '/dashboard/ai-telemate/crm',
  'wa-dashboard': '/dashboard/ai-whatsapp',
  'wa-accounts': '/dashboard/ai-whatsapp/accounts',
  'wa-campaigns': '/dashboard/ai-whatsapp/campaigns',
  'wa-agents': '/dashboard/ai-whatsapp/agents',
  'wa-crm': '/dashboard/ai-whatsapp/chats',
  'testing-ai': '/dashboard/testing-ai',
  wati: '/dashboard/whatsapp-qr',
  health: '/dashboard/integration-health',
  webhooks: '/dashboard/webhooks-apis',
  rbac: '/dashboard/team-access',
  audit: '/dashboard/audit-logs',
  settings: '/dashboard/settings',
};

const MODULE_LABELS: Record<NavigationModule, string> = {
  dashboard: 'Dashboard',
  analytics: 'Analytics',
  leads: 'Lead Management',
  'no-payment-leads': 'No Payment Lead Management',
  customers: 'Customer 360 CRM',
  accounts: 'Accounts',
  team: 'Team & Roles',
  automation: 'Automation Hub',
  razorpay: 'Razorpay Gateway',
  'meta-ads': 'Meta Video Ads',
  reports: 'Revenue & Reports',
  'landing-pages': 'Landing Pages',
  'ai-voice': 'AI Voice Dashboard',
  'ai-campaigns': 'Calling Campaigns',
  'ai-agents': 'Voice Agents',
  'ai-knowledge': 'Knowledge Base',
  'ai-crm-calls': 'AI CRM & Call Logs',
  'wa-dashboard': 'AI WhatsApp Mate',
  'wa-accounts': 'WA Accounts (QR & WABA)',
  'wa-campaigns': 'WhatsApp Campaigns',
  'wa-agents': 'WA Bots, KB & Rules',
  'wa-crm': 'WA CRM & Inbox',
  'testing-ai': 'Testing AI',
  wati: 'WhatsApp QR & Groq',
  health: 'Integration Health',
  webhooks: 'Webhooks & APIs',
  rbac: 'Team & Access',
  audit: 'Audit Logs',
  settings: 'Settings',
};

const PATH_TO_MODULE: Array<{ prefix: string; module: NavigationModule }> = Object.entries(MODULE_TO_PATH)
  .map(([mod, path]) => ({ prefix: path, module: mod as NavigationModule }))
  .sort((a, b) => b.prefix.length - a.prefix.length);

export function buildPathForModule(module: NavigationModule, subSegment?: string): string {
  const base = MODULE_TO_PATH[module] || '/dashboard';
  if (subSegment && subSegment.trim()) {
    const clean = subSegment.replace(/^\/+|\/+$/g, '').toLowerCase();
    return `${base}/${clean}`;
  }
  return base;
}

export function buildPathForStage(stage: 'LOGIN' | 'COMPANY_SELECT' | 'CATEGORY_SELECT'): string {
  if (stage === 'LOGIN') return '/login';
  if (stage === 'COMPANY_SELECT') return '/select-company';
  return '/select-category';
}

export function getPageTitleForStage(stage: 'LOGIN' | 'COMPANY_SELECT' | 'CATEGORY_SELECT'): string {
  if (stage === 'LOGIN') return 'LeadPulse · Sign In';
  if (stage === 'COMPANY_SELECT') return 'LeadPulse · Select Company';
  return 'LeadPulse · Select Category';
}

export function getPageTitleForModule(module: NavigationModule, subSegment?: string): string {
  const label = MODULE_LABELS[module] || 'Dashboard';
  return subSegment ? `LeadPulse · ${label} (${subSegment})` : `LeadPulse · ${label}`;
}

export function parseRouteUrl(pathname: string, search: string = ''): ParsedRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  const params = new URLSearchParams(search || '');
  const campaignId = params.get('campaign') || undefined;
  const videoAdId = params.get('video') || undefined;
  const journeyId = params.get('journey') || undefined;
  const companyCode = params.get('company')?.toUpperCase() || undefined;

  if (cleanPath === '/login') {
    return { stage: 'LOGIN', module: 'dashboard' };
  }

  if (cleanPath === '/select-company') {
    return { stage: 'COMPANY_SELECT', module: 'dashboard' };
  }

  if (cleanPath === '/select-category') {
    return { stage: 'CATEGORY_SELECT', companyCode, module: 'dashboard' };
  }

  if (cleanPath === '/' || cleanPath === '/dashboard') {
    return { stage: 'PORTAL', module: 'dashboard', campaignId, videoAdId, journeyId };
  }

  if (cleanPath === '/dashboard/meta-intelligence') {
    return { stage: 'PORTAL', module: 'dashboard', perspectiveTab: 'META', campaignId, videoAdId, journeyId };
  }

  if (cleanPath === '/dashboard/razorpay-settlements') {
    return { stage: 'PORTAL', module: 'dashboard', perspectiveTab: 'RAZORPAY', campaignId, videoAdId, journeyId };
  }

  for (const item of PATH_TO_MODULE) {
    if (item.module === 'dashboard') continue;
    if (cleanPath === item.prefix || cleanPath.startsWith(`${item.prefix}/`)) {
      const remainder = cleanPath.slice(item.prefix.length).replace(/^\/+/, '');
      return {
        stage: 'PORTAL',
        module: item.module,
        subSegment: remainder || undefined,
        campaignId,
        videoAdId,
        journeyId,
      };
    }
  }

  return { stage: 'PORTAL', module: 'dashboard', campaignId, videoAdId, journeyId };
}

export function scrollMainCanvasToTop() {
  if (typeof window === 'undefined') return;
  const reset = () => {
    const scroller = document.getElementById('leadpulse-main-scroll');
    if (scroller) scroller.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  reset();
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(reset);
  }
}

export function syncBrowserUrl(
  nextPath: string,
  opts?: { replace?: boolean; title?: string; query?: Record<string, string | null | undefined>; skipScrollTop?: boolean }
) {
  if (typeof window === 'undefined') return;
  const prevPathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const url = new URL(window.location.href);
  url.pathname = nextPath;

  if (opts?.query) {
    Object.entries(opts.query).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    });
  } else {
    url.search = '';
  }

  const nextCleanPath = url.pathname.replace(/\/+$/, '') || '/';
  const pathnameChanged = nextCleanPath !== prevPathname;

  const target = `${url.pathname}${url.search}`;
  const current = `${window.location.pathname}${window.location.search}`;

  if (target !== current) {
    if (opts?.replace) {
      window.history.replaceState({ path: target }, '', target);
    } else {
      window.history.pushState({ path: target }, '', target);
    }
  }

  if (pathnameChanged && !opts?.skipScrollTop) {
    scrollMainCanvasToTop();
  }

  if (opts?.title) {
    document.title = opts.title;
  }
}
