/**
 * LeadPulse Enterprise API Client
 * Connects frontend Next.js to Fastify Backend (http://localhost:4001/api/v1)
 */

function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      if (configured && !/localhost|127\.0\.0\.1/i.test(configured)) {
        return configured.replace(/\/+$/, '');
      }
      return 'https://lead-dddddd.vercel.app/api/v1';
    }
  }
  if (configured) return configured.replace(/\/+$/, '');
  return 'http://localhost:4001/api/v1';
}

export const API_BASE_URL = resolveApiBaseUrl();

const SWR_STORAGE_PREFIX = 'lp_swr:';
const SWR_FRESH_TTL_MS = 30_000;
const SWR_STALE_TTL_MS = 300_000; // 5 minutes
const SWR_MAX_STORAGE_BYTES = 420_000;

export interface AuthenticatedScopeClient {
  companyId?: string | null;
  companyCode?: string | null;
  companyName?: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  uiCategoryCode?: string | null;
  accessLevel?: string;
}

export interface AuthenticatedUserClient {
  id: string;
  tenantId?: string | null;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  scopes: AuthenticatedScopeClient[];
}

export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private authUser: AuthenticatedUserClient | null = null;
  private getCache = new Map<string, { data: any; ts: number }>();
  private inFlightGets = new Map<string, Promise<any>>();
  private lastCorePrefetchAt = 0;
  private workspaceCompany: string = 'GLOBALINCH';
  private workspaceCategory: string = 'VASTU_REPORT';
  private workspaceCategories: string[] = ['VASTU_REPORT'];

  setAuthenticatedUser(user: AuthenticatedUserClient | null) {
    this.authUser = user;
    if (typeof window !== 'undefined') {
      try {
        if (user) {
          localStorage.setItem('leadpulse_user', JSON.stringify(user));
        } else {
          localStorage.removeItem('leadpulse_user');
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  getAuthenticatedUser(): AuthenticatedUserClient | null {
    return this.authUser;
  }

  isSuperAdmin(): boolean {
    if (!this.authUser) return false;
    if (this.authUser.roles?.includes('SUPER_ADMIN') || this.authUser.permissions?.includes('*')) {
      return true;
    }
    return Boolean(this.authUser.scopes?.some((s) => !s.companyId && !s.companyCode));
  }

  isAdminOrOwner(): boolean {
    if (this.isSuperAdmin()) return true;
    return Boolean(this.authUser?.roles?.includes('ADMIN'));
  }

  hasGlobalInchVastuAccess(): boolean {
    return this.hasWorkspaceDataAccess();
  }

  hasWorkspaceDataAccess(): boolean {
    if (!this.authUser) return false;
    if (this.isSuperAdmin()) return true;
    return (this.authUser.scopes || []).some((s) => {
      const comp = String(s.companyCode || '').toUpperCase();
      if (this.workspaceCompany !== 'ALL' && comp !== this.workspaceCompany) return false;
      const cat = String(s.uiCategoryCode || s.categoryCode || '').toUpperCase();
      if (!cat) return true;
      if (comp === 'GLOBALINCH') return cat === 'VASTU_REPORT' || cat === 'VASTUWHEEL';
      if (comp === 'VASTU_SHIKHAR') return cat === 'VASTU';
      return false;
    });
  }

  setWorkspaceScope(company: string, category: string, categories?: string[]) {
    this.workspaceCompany = company || 'GLOBALINCH';
    this.workspaceCategory = category || 'VASTU_REPORT';
    if (Array.isArray(categories) && categories.length > 0) {
      this.workspaceCategories = categories;
    } else {
      this.workspaceCategories =
        this.workspaceCategory === 'ALL' ? ['ALL'] : [this.workspaceCategory];
    }
  }

  getWorkspaceScope(): { company: string; category: string; categories: string[] } {
    return {
      company: this.workspaceCompany,
      category: this.workspaceCategory,
      categories: this.workspaceCategories,
    };
  }

  private appendWorkspaceParams(searchParams: URLSearchParams) {
    if (this.workspaceCompany && this.workspaceCompany !== 'ALL') {
      searchParams.set('companyCode', this.workspaceCompany);
    }
    if (this.workspaceCategory && this.workspaceCategory !== 'ALL') {
      searchParams.set('categoryCode', this.workspaceCategory);
    }
  }

  /**
   * All companies & categories are now backed by isolated 4-month Before/After demo telemetry.
   */
  isWorkspaceActiveWithData(): boolean {
    return this.hasWorkspaceDataAccess();
  }

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
    if (typeof window !== 'undefined') {
      try {
        this.token = localStorage.getItem('leadpulse_token');
        const savedUser = localStorage.getItem('leadpulse_user');
        if (savedUser) {
          this.authUser = JSON.parse(savedUser);
        }
        const now = Date.now();
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (!k || !k.startsWith(SWR_STORAGE_PREFIX)) continue;
          const raw = sessionStorage.getItem(k);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.ts === 'number' && now - parsed.ts < SWR_STALE_TTL_MS) {
            this.getCache.set(k.slice(SWR_STORAGE_PREFIX.length), parsed);
          }
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  setToken(token: string | null) {
    this.token = token;
    if (typeof window !== 'undefined') {
      try {
        if (token) {
          localStorage.setItem('leadpulse_token', token);
        } else {
          localStorage.removeItem('leadpulse_token');
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  private getEffectiveBaseUrl(): string {
    if (this.baseUrl && !/localhost|127\.0\.0\.1/i.test(this.baseUrl)) {
      return this.baseUrl;
    }
    return resolveApiBaseUrl();
  }

  private setCacheEntry(cacheKey: string, data: any) {
    const entry = { data, ts: Date.now() };
    this.getCache.set(cacheKey, entry);
    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(entry);
        if (serialized.length <= SWR_MAX_STORAGE_BYTES) {
          sessionStorage.setItem(`${SWR_STORAGE_PREFIX}${cacheKey}`, serialized);
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  clearCache() {
    this.getCache.clear();
    if (typeof window !== 'undefined') {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(SWR_STORAGE_PREFIX)) keysToRemove.push(k);
        }
        keysToRemove.forEach((k) => sessionStorage.removeItem(k));
      } catch {
        // ignore storage errors
      }
    }
  }

  /**
   * Prefetch data needed for a specific sidebar module or card on hover so clicks resolve in 0ms
   */
  prefetchModule(moduleId: string) {
    if (!this.isWorkspaceActiveWithData() || typeof window === 'undefined') return;
    switch (moduleId) {
      case 'dashboard':
        void this.getJourneys({ limit: 10, excludeTests: true }).catch(() => {});
        void this.getJourneyAnalytics({ excludeTests: true }).catch(() => {});
        break;
      case 'analytics':
      case 'landing-pages':
      case 'accounts':
        void this.getJourneyAnalytics({ excludeTests: true }).catch(() => {});
        break;
      case 'razorpay':
      case 'meta-ads':
      case 'reports':
        void this.getJourneyAnalytics({ excludeTests: true }).catch(() => {});
        break;
      case 'leads':
      case 'customers':
      case 'ai-voice':
      case 'ai-campaigns':
      case 'ai-agents':
      case 'ai-knowledge':
      case 'ai-crm-calls':
        void this.getAiVoiceOverview().catch(() => {});
        void this.getAiVoiceJourneys({ limit: 10 }).catch(() => {});
        break;
      case 'automation':
        void this.getAutomations().catch(() => {});
        void this.getAutomationExecutions().catch(() => {});
        void this.getTeamUsers().catch(() => {});
        void this.getJourneyAnalytics({ excludeTests: true }).catch(() => {});
        break;
      case 'wati':
        void this.getGroqConfig().catch(() => {});
        break;
      case 'team':
      case 'rbac':
        void this.getTeamUsers().catch(() => {});
        break;
      case 'audit':
        void this.getAuditLogs().catch(() => {});
        break;
      case 'health':
      case 'settings':
      case 'webhooks':
        void this.getIntegrationsStatus().catch(() => {});
        break;
      default:
        break;
    }
  }

  /**
   * Silently pre-warm core dashboard, analytics, meta ads, razorpay, automation & team payloads
   * in staggered parallel waves so every sidebar switch feels instant (0ms) even on remote Vercel/Supabase.
   */
  prefetchCoreModules() {
    const scope = this.isWorkspaceActiveWithData();
    if (!scope || typeof window === 'undefined') return;
    const now = Date.now();
    if (now - this.lastCorePrefetchAt < SWR_FRESH_TTL_MS) return;
    this.lastCorePrefetchAt = now;

    const warmWave1 = () => {
      void Promise.allSettled([
        this.getJourneyAnalytics({ excludeTests: true }),
        this.getAutomations(),
        this.getGroqConfig(),
      ]);
      setTimeout(() => {
        const tasks: Promise<any>[] = [
          this.getAutomationExecutions(),
          this.getIntegrationsStatus(),
        ];
        if (this.isAdminOrOwner()) {
          tasks.push(this.getTeamUsers(), this.getAuditLogs());
        }
        void Promise.allSettled(tasks);
      }, 250);
    };
    const ric = (window as any).requestIdleCallback;
    if (typeof ric === 'function') {
      ric(warmWave1, { timeout: 600 });
    } else {
      setTimeout(warmWave1, 120);
    }
  }

  private async fetchRaw<T>(endpoint: string, options: RequestInit = {}, _isRetry = false): Promise<T> {
    if (!this.token && !endpoint.includes('/auth/login') && !endpoint.includes('/health')) {
      throw new Error('Authentication required. Please sign in.');
    }

    const url = `${this.getEffectiveBaseUrl()}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (response.status === 401 && !endpoint.includes('/auth/login')) {
      this.setToken(null);
      this.setAuthenticatedUser(null);
      this.clearCache();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('leadpulse:unauthorized'));
      }
      throw new Error('Session expired. Please sign in again.');
    }

    if (!response.ok) {
      let errorBody: any;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = { message: response.statusText };
      }
      throw new Error(errorBody.detail || errorBody.message || `API Error: ${response.status}`);
    }

    return response.json();
  }

  private async request<T>(endpoint: string, options: RequestInit = {}, isRetry = false): Promise<T> {
    const method = (options.method || 'GET').toUpperCase();
    const isPaginatedTableEndpoint =
      endpoint.includes('page=') &&
      (endpoint.startsWith('/journeys?') ||
        endpoint.startsWith('/journeys/raw-razorpay') ||
        endpoint.startsWith('/journeys/raw-meta'));
    const isLivePollingEndpoint =
      isPaginatedTableEndpoint ||
      endpoint.includes('/whatsapp-ai/') ||
      endpoint.includes('/whatsapp-baileys/') ||
      endpoint.includes('/ai-whatsapp/qr/') ||
      endpoint.includes('/ai-whatsapp/outreach-wall') ||
      endpoint.includes('/no-payment-leads') ||
      endpoint.includes('/health');

    // Mutation clears SWR cache immediately so fresh updates show everywhere
    if (method !== 'GET') {
      this.clearCache();
      return this.fetchRaw<T>(endpoint, options, isRetry);
    }

    // Read-only GET requests benefit from in-flight deduplication + instant SWR memory & session cache
    if (!isLivePollingEndpoint) {
      const cacheKey = `${this.workspaceCompany}:${this.workspaceCategory}:${endpoint}`;
      const cached = this.getCache.get(cacheKey);
      const now = Date.now();

      if (cached && now - cached.ts < SWR_STALE_TTL_MS) {
        if (now - cached.ts > SWR_FRESH_TTL_MS && !this.inFlightGets.has(cacheKey)) {
          const revalidate = this.fetchRaw<T>(endpoint, options, isRetry)
            .then((fresh) => {
              this.setCacheEntry(cacheKey, fresh);
              return fresh;
            })
            .catch(() => cached.data)
            .finally(() => {
              this.inFlightGets.delete(cacheKey);
            });
          this.inFlightGets.set(cacheKey, revalidate);
        }
        return cached.data as T;
      }

      const existingInFlight = this.inFlightGets.get(cacheKey);
      if (existingInFlight) {
        return existingInFlight as Promise<T>;
      }

      const promise = this.fetchRaw<T>(endpoint, options, isRetry)
        .then((fresh) => {
          this.setCacheEntry(cacheKey, fresh);
          return fresh;
        })
        .finally(() => {
          this.inFlightGets.delete(cacheKey);
        });
      this.inFlightGets.set(cacheKey, promise);
      return promise;
    }

    return this.fetchRaw<T>(endpoint, options, isRetry);
  }

  // Health check
  async checkHealth(): Promise<{ status: string; uptimeSeconds: number; database: { ok: boolean } }> {
    const rootUrl = this.getEffectiveBaseUrl().replace(/\/api\/v1\/?$/, '');
    const res = await fetch(`${rootUrl}/health`);
    return res.json();
  }

  // Gateway Portal Live Snapshot (Fetches live stats across active corporate workspaces)
  async getGatewayPreviewStats(): Promise<any> {
    return this.request('/journeys/gateway-stats');
  }

  // Overview
  async getOverviewStats(params: { companyCode?: string; categoryCode?: string; startDate?: string; endDate?: string } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { totalLeads: 0, convertedLeads: 0, grossRevenueInr: 0, netRevenueInr: 0, metaSpendInr: 0, blendedRoas: 0 };
    }
    const searchParams = new URLSearchParams();
    if (params.companyCode && params.companyCode !== 'ALL') searchParams.set('companyCode', params.companyCode);
    if (params.categoryCode && params.categoryCode !== 'ALL') searchParams.set('categoryCode', params.categoryCode);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    const query = searchParams.toString();
    return this.request(`/overview/stats${query ? `?${query}` : ''}`);
  }

  // Leads
  async getLeads(params: {
    page?: number;
    limit?: number;
    status?: string;
    category?: string;
    companyCode?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    creative?: string;
    landingPage?: string;
    reportLanguage?: string;
    metaCampaign?: string;
    utmTerm?: string;
    utmSource?: string;
    utmMedium?: string;
  } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { data: [], total: 0, page: 1, limit: 50 };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.status && params.status !== 'ALL') searchParams.set('status', params.status);
    if (params.category && params.category !== 'ALL') searchParams.set('category', params.category);
    if (params.companyCode && params.companyCode !== 'ALL') searchParams.set('companyCode', params.companyCode);
    if (params.search) searchParams.set('search', params.search);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    if (params.creative && params.creative !== 'ALL') searchParams.set('creative', params.creative);
    if (params.landingPage && params.landingPage !== 'ALL') searchParams.set('landingPage', params.landingPage);
    if (params.reportLanguage && params.reportLanguage !== 'ALL') searchParams.set('reportLanguage', params.reportLanguage);
    if (params.metaCampaign && params.metaCampaign !== 'ALL') searchParams.set('metaCampaign', params.metaCampaign);
    if (params.utmTerm && params.utmTerm !== 'ALL') searchParams.set('utmTerm', params.utmTerm);
    if (params.utmSource && params.utmSource !== 'ALL') searchParams.set('utmSource', params.utmSource);
    if (params.utmMedium && params.utmMedium !== 'ALL') searchParams.set('utmMedium', params.utmMedium);

    const query = searchParams.toString();
    return this.request(`/leads${query ? `?${query}` : ''}`);
  }

  async getLeadById(id: string): Promise<any> {
    return this.request(`/leads/${id}`);
  }

  async updateLeadStatus(id: string, status: string, reason?: string): Promise<any> {
    return this.request(`/leads/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  }

  // Customers
  async getCustomers(params: { page?: number; limit?: number; search?: string } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { data: [], total: 0, page: 1, limit: 50 };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.search) searchParams.set('search', params.search);

    const query = searchParams.toString();
    return this.request(`/customers${query ? `?${query}` : ''}`);
  }

  async getCustomerById(id: string): Promise<any> {
    return this.request(`/customers/${id}`);
  }

  // Razorpay Payments
  async getPayments(params: {
    page?: number;
    limit?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
    landingPage?: string;
    reportLanguage?: string;
    companyCode?: string;
  } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { data: [], total: 0, page: 1, limit: 50 };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.status && params.status !== 'ALL') searchParams.set('status', params.status);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    if (params.landingPage && params.landingPage !== 'ALL') searchParams.set('landingPage', params.landingPage);
    if (params.reportLanguage && params.reportLanguage !== 'ALL') searchParams.set('reportLanguage', params.reportLanguage);
    if (params.companyCode && params.companyCode !== 'ALL') searchParams.set('companyCode', params.companyCode);

    const query = searchParams.toString();
    return this.request(`/payments${query ? `?${query}` : ''}`);
  }

  // Attribution & Landing Page Registry
  async getLandingPages(): Promise<any> {
    return this.request('/attribution/landing-pages');
  }

  async registerLandingPage(body: { routeSlug: string; fullUrl?: string; title?: string; categoryCode?: string }): Promise<any> {
    return this.request('/attribution/landing-pages', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async getReportLanguages(params: { landingPage?: string; startDate?: string; endDate?: string } = {}): Promise<any> {
    const searchParams = new URLSearchParams();
    if (params.landingPage && params.landingPage !== 'ALL') searchParams.set('landingPage', params.landingPage);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    const query = searchParams.toString();
    return this.request(`/attribution/report-languages${query ? `?${query}` : ''}`);
  }

  async getFb4Summary(): Promise<any> {
    return this.request('/attribution/fb4-summary');
  }

  async getAttributionFilterOptions(params: { companyCode?: string; categoryCode?: string; landingPage?: string } = {}): Promise<any> {
    const searchParams = new URLSearchParams();
    if (params.companyCode && params.companyCode !== 'ALL') searchParams.set('companyCode', params.companyCode);
    if (params.categoryCode && params.categoryCode !== 'ALL') searchParams.set('categoryCode', params.categoryCode);
    if (params.landingPage && params.landingPage !== 'ALL') searchParams.set('landingPage', params.landingPage);
    const query = searchParams.toString();
    return this.request(`/attribution/filter-options${query ? `?${query}` : ''}`);
  }

  // Meta Marketing API
  async getMetaStatus(): Promise<any> {
    return this.request('/meta-ads/status');
  }

  async syncMetaAds(): Promise<any> {
    return this.request('/meta-ads/sync', { method: 'POST' });
  }

  async syncMetaRealtime(): Promise<any> {
    return this.request('/meta-ads/sync/realtime', { method: 'POST' });
  }

  async syncMetaHistorical30d(): Promise<any> {
    return this.request('/meta-ads/sync/historical-30d', { method: 'POST' });
  }

  async getMetaInsightsSummary(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { totalSpend: 0, totalImpressions: 0, totalClicks: 0, avgCtr: 0, avgCpc: 0, blendedRoas: 0 };
    }
    return this.request('/meta-ads/insights/summary');
  }

  async getMetaRealtimeInsights(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/meta-ads/insights/realtime');
  }

  async getMetaDailyInsights(days: number = 30): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request(`/meta-ads/insights/daily?days=${days}`);
  }

  async getMetaCampaigns(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/meta-ads/campaigns');
  }

  async getMetaCampaignPerformance(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/meta-ads/campaign-performance');
  }

  async getVideoCreatives(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/meta-ads/creatives');
  }

  // Razorpay
  async getPaymentsStatus(): Promise<any> {
    return this.request('/payments/status');
  }

  async getPaymentsSummary(categoryId?: string): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { grossRevenueInr: 0, netSettlementInr: 0, feeInr: 0, taxInr: 0, capturedCount: 0, failedCount: 0 };
    }
    return this.request(`/payments/summary${categoryId ? `?categoryId=${categoryId}` : ''}`);
  }

  async importRazorpay30d(account: string = 'vastuwheel-report'): Promise<any> {
    return this.request(`/payments/import/historical-30d?account=${account}`, { method: 'POST' });
  }

  async getRefunds(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/payments/refunds');
  }

  // WhatsApp AI Portal
  async getWhatsAppConversations(): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) return { data: [] };
    return this.request('/whatsapp-ai/conversations');
  }

  async getWhatsAppMessages(convoId: string): Promise<any> {
    return this.request(`/whatsapp-ai/conversations/${convoId}/messages`);
  }

  // Integrations status
  async getIntegrationsStatus(): Promise<any> {
    return this.request('/integrations/status');
  }

  // Authentication
  async login(body: { email: string; password: string }): Promise<any> {
    this.clearCache();
    const res = await this.request<any>('/auth/login', { method: 'POST', body: JSON.stringify(body) });
    if (res.token) {
      this.setToken(res.token);
    }
    if (res.user) {
      this.setAuthenticatedUser(res.user);
    }
    return res;
  }

  async logout(): Promise<void> {
    try {
      if (this.token) {
        await this.request('/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout network errors
    } finally {
      this.setToken(null);
      this.setAuthenticatedUser(null);
      this.clearCache();
    }
  }

  async getMe(): Promise<any> {
    return this.request('/auth/me');
  }

  // Customer Journeys (Correlated Razorpay + Meta Ads)
  async getJourneys(params: {
    page?: number;
    limit?: number;
    finalStatus?: string;
    recoveredOnly?: boolean;
    upgradeStatus?: string;
    minFailedCount?: number;
    landingFunnel?: string;
    reportLanguage?: string;
    metaCampaignId?: string;
    metaAdsetId?: string;
    metaAdId?: string;
    placement?: string;
    attributionStatus?: string;
    paymentMethod?: string;
    propertyType?: string;
    aiCallStatus?: string;
    aiCallOutcome?: string;
    aiSentiment?: string;
    aiRecoveryLink?: string;
    excludeTests?: boolean;
    search?: string;
    startDate?: string;
    endDate?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
  } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return { data: [], total: 0, page: 1, limit: 10 };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.finalStatus && params.finalStatus !== 'ALL') searchParams.set('finalStatus', params.finalStatus);
    if (params.recoveredOnly) searchParams.set('recoveredOnly', 'true');
    if (params.upgradeStatus && params.upgradeStatus !== 'ALL') searchParams.set('upgradeStatus', params.upgradeStatus);
    if (params.minFailedCount && params.minFailedCount > 0) searchParams.set('minFailedCount', params.minFailedCount.toString());
    if (params.landingFunnel && params.landingFunnel !== 'ALL') searchParams.set('landingFunnel', params.landingFunnel);
    if (params.reportLanguage && params.reportLanguage !== 'ALL') searchParams.set('reportLanguage', params.reportLanguage);
    if (params.metaCampaignId && params.metaCampaignId !== 'ALL') searchParams.set('metaCampaignId', params.metaCampaignId);
    if (params.metaAdsetId && params.metaAdsetId !== 'ALL') searchParams.set('metaAdsetId', params.metaAdsetId);
    if (params.metaAdId && params.metaAdId !== 'ALL') searchParams.set('metaAdId', params.metaAdId);
    if (params.placement && params.placement !== 'ALL') searchParams.set('placement', params.placement);
    if (params.attributionStatus && params.attributionStatus !== 'ALL') searchParams.set('attributionStatus', params.attributionStatus);
    if (params.paymentMethod && params.paymentMethod !== 'ALL') searchParams.set('paymentMethod', params.paymentMethod);
    if (params.propertyType && params.propertyType !== 'ALL') searchParams.set('propertyType', params.propertyType);
    if (params.aiCallStatus && params.aiCallStatus !== 'ALL') searchParams.set('aiCallStatus', params.aiCallStatus);
    if (params.aiCallOutcome && params.aiCallOutcome !== 'ALL') searchParams.set('aiCallOutcome', params.aiCallOutcome);
    if (params.aiSentiment && params.aiSentiment !== 'ALL') searchParams.set('aiSentiment', params.aiSentiment);
    if (params.aiRecoveryLink && params.aiRecoveryLink !== 'ALL') searchParams.set('aiRecoveryLink', params.aiRecoveryLink);
    if (params.excludeTests) searchParams.set('excludeTests', 'true');
    if (params.search) searchParams.set('search', params.search);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    if (params.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params.sortDir) searchParams.set('sortDir', params.sortDir);

    if (!this.isWorkspaceActiveWithData()) {
      return {
        data: [],
        summary: {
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
        },
        dailyTrend: [],
        pagination: { total: 0, page: 1, limit: 50, totalPages: 1 },
      };
    }

    const query = searchParams.toString();
    return this.request(`/journeys${query ? `?${query}` : ''}`);
  }

  async rebuildJourneys(): Promise<any> {
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    const q = sp.toString();
    return this.request(`/journeys/rebuild${q ? `?${q}` : ''}`, { method: 'POST' });
  }

  async getBeforeAfterComparison(params: {
    beforeStart?: string;
    beforeEnd?: string;
    afterStart?: string;
    afterEnd?: string;
  } = {}): Promise<any> {
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    if (params.beforeStart) sp.set('beforeStart', params.beforeStart);
    if (params.beforeEnd) sp.set('beforeEnd', params.beforeEnd);
    if (params.afterStart) sp.set('afterStart', params.afterStart);
    if (params.afterEnd) sp.set('afterEnd', params.afterEnd);
    const q = sp.toString();
    return this.request(`/journeys/before-after${q ? `?${q}` : ''}`);
  }

  async getJourneyAnalytics(params: { excludeTests?: boolean; startDate?: string; endDate?: string } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return {
        kpis: {
          totalJourneys: 0,
          capturedJourneys: 0,
          failedOnlyJourneys: 0,
          recoveredJourneys: 0,
          upgradedJourneys: 0,
          grossRevenueInr: 0,
          netRevenueInr: 0,
          metaSpendInr: 0,
          netProfitAfterAdSpendInr: 0,
          blendedRoas: 0,
          directRoas: 0,
          conversionRate: 0,
          aovInr: 0,
          cpaInr: 0,
          failedRevenueInr: 0,
          recoveredRevenueInr: 0,
          upgradeRevenueInr: 0,
          metaImpressions: 0,
          metaClicks: 0,
        },
        dailySeries: [],
        campaigns: [],
        adsets: [],
        topAds: [],
        funnels: [],
        languages: [],
        propertyTypes: [],
        directions: [],
        methods: [],
        failureReasons: [],
        hourlyTrend: [],
        dowSummary: [],
        attributionMix: [],
        audienceCohorts: [],
      };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.excludeTests === false) searchParams.set('excludeTests', 'false');
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    const q = searchParams.toString();
    return this.request(`/journeys/analytics${q ? `?${q}` : ''}`);
  }

  async getRawRazorpayPayments(params: {
    status?: string;
    method?: string;
    search?: string;
    excludeTests?: boolean;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return {
        data: [],
        summary: {
          total: 0,
          captured: 0,
          failed: 0,
          grossInr: 0,
          feeInr: 0,
          taxInr: 0,
          netInr: 0,
        },
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.status && params.status !== 'ALL') searchParams.set('status', params.status);
    if (params.method && params.method !== 'ALL') searchParams.set('method', params.method);
    if (params.search) searchParams.set('search', params.search);
    if (params.excludeTests) searchParams.set('excludeTests', 'true');
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));
    const q = searchParams.toString();
    return this.request(`/journeys/raw-razorpay${q ? `?${q}` : ''}`);
  }

  async getRawMetaInsights(params: {
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<any> {
    if (!this.isWorkspaceActiveWithData()) {
      return {
        data: [],
        summary: {
          totalSpend: 0,
          totalImpressions: 0,
          totalClicks: 0,
        },
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      };
    }
    const searchParams = new URLSearchParams();
    this.appendWorkspaceParams(searchParams);
    if (params.search) searchParams.set('search', params.search);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));
    const q = searchParams.toString();
    return this.request(`/journeys/raw-meta${q ? `?${q}` : ''}`);
  }

  async getCampaignOverview(
    campaignId: string,
    params: { excludeTests?: boolean; startDate?: string; endDate?: string } = {}
  ): Promise<any> {
    if (!this.isWorkspaceActiveWithData() || !campaignId) {
      return { campaign: null, dailySeries: [], adsets: [], ads: [], placements: [], funnels: [], recentJourneys: [] };
    }
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    if (params.excludeTests !== undefined) sp.set('excludeTests', String(params.excludeTests));
    if (params.startDate) sp.set('startDate', params.startDate);
    if (params.endDate) sp.set('endDate', params.endDate);
    const q = sp.toString();
    return this.request(`/journeys/campaign-overview/${encodeURIComponent(campaignId)}${q ? `?${q}` : ''}`);
  }

  async getMetaAdMedia(adId: string): Promise<any> {
    if (!adId) return null;
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    const q = sp.toString();
    return this.request(`/meta-ads/ad-media/${encodeURIComponent(adId)}${q ? `?${q}` : ''}`);
  }

  // Workspace Accounts & Integration Configs
  async getWorkspaceAccountConfig(companyCode?: string, categoryCode?: string): Promise<any> {
    const sp = new URLSearchParams();
    sp.set('companyCode', companyCode || this.workspaceCompany);
    sp.set('categoryCode', categoryCode || this.workspaceCategory);
    return this.request(`/workspaces/account-config?${sp.toString()}`);
  }

  async saveWorkspaceAccountConfig(body: {
    companyCode: string;
    categoryCode: string;
    displayName?: string;
    razorpayLabel?: string;
    razorpayKeyId?: string;
    razorpayKeySecret?: string;
    razorpayWebhookUrl?: string;
    metaAdAccountId?: string;
    metaAccessToken?: string;
  }): Promise<any> {
    return this.request('/workspaces/account-config', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  // Automation Hub (Strictly scoped per workspace Company + Category)
  async getAutomations(): Promise<any> {
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    const q = sp.toString();
    return this.request(`/automations${q ? `?${q}` : ''}`);
  }

  async createAutomation(body: any): Promise<any> {
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    const q = sp.toString();
    return this.request(`/automations${q ? `?${q}` : ''}`, {
      method: 'POST',
      body: JSON.stringify({
        ...body,
        companyCode: body.companyCode || this.workspaceCompany,
        categoryCode: body.categoryCode || this.workspaceCategory,
      }),
    });
  }

  async getAutomationExecutions(workflowId?: string): Promise<any> {
    const sp = new URLSearchParams();
    this.appendWorkspaceParams(sp);
    if (workflowId) sp.set('workflowId', workflowId);
    const q = sp.toString();
    return this.request(`/automations/executions${q ? `?${q}` : ''}`);
  }

  async testRunAutomation(id: string): Promise<any> {
    return this.request(`/automations/${id}/test-run`, { method: 'POST' });
  }

  async dispatchAutomationWhatsApp(
    id: string,
    body?: { customerPhone?: string; customerName?: string; paymentLink?: string }
  ): Promise<any> {
    return this.request(`/automations/${id}/send-whatsapp`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    });
  }

  async dispatchAutomationAll(
    id: string,
    body?: { customerPhone?: string; customerName?: string; paymentLink?: string }
  ): Promise<any> {
    return this.request(`/automations/${id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    });
  }

  async getSmtpConfig(): Promise<any> {
    return this.request('/automations/smtp-config');
  }

  async saveSmtpConfig(body: { host?: string; port?: number; user?: string; pass?: string }): Promise<any> {
    return this.request('/automations/smtp-config', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  // Baileys QR WhatsApp
  async getBaileysStatus(): Promise<any> {
    return this.request('/whatsapp-baileys/status');
  }

  async connectBaileysQr(): Promise<any> {
    return this.request('/whatsapp-baileys/connect', { method: 'POST' });
  }

  async disconnectBaileys(): Promise<any> {
    return this.request('/whatsapp-baileys/disconnect', { method: 'POST' });
  }

  async sendBaileysTest(body: { phone: string; message: string }): Promise<any> {
    return this.request('/whatsapp-baileys/send-test', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  // Groq AI Agent Config
  async getGroqConfig(): Promise<any> {
    return this.request('/groq-agent/config');
  }

  async updateGroqConfig(body: {
    apiKey?: string;
    model?: string;
    isEnabled?: boolean;
    replyScope?: 'AUTOMATION_RECIPIENTS_ONLY' | 'ALL_INBOUND';
    systemPrompt?: string;
    temperature?: number;
    includeLiveTelemetry?: boolean;
  }): Promise<any> {
    return this.request('/groq-agent/config', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  async testGroqConnection(body?: {
    apiKey?: string;
    model?: string;
    prompt?: string;
    history?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  }): Promise<any> {
    return this.request('/groq-agent/test', {
      method: 'POST',
      body: JSON.stringify(body || {}),
    });
  }

  async dashboardCopilotChat(body: {
    prompt: string;
    history?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    uiContext?: {
      companyCode?: string;
      companyName?: string;
      categories?: string[];
      activeModuleId?: string;
      activeModuleLabel?: string;
      activeTab?: string;
      dateRangeLabel?: string;
      userName?: string;
      userRole?: string;
      isLiveDataWorkspace?: boolean;
    };
  }): Promise<any> {
    return this.request('/groq-agent/dashboard-chat', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async updateAutomation(id: string, body: any): Promise<any> {
    return this.request(`/automations/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  }

  async deleteAutomation(id: string): Promise<any> {
    return this.request(`/automations/${id}`, { method: 'DELETE' });
  }

  async getAuditLogs(): Promise<any> {
    return this.request('/audit-logs');
  }

  // Team & RBAC Users Management
  async getTeamUsers(): Promise<any> {
    return this.request('/users');
  }

  async createTeamUser(body: {
    fullName: string;
    email: string;
    password: string;
    roleCode: string;
    scopes?: Array<{ companyCode: string; categoryCodes?: string[] }>;
  }): Promise<any> {
    return this.request('/users', { method: 'POST', body: JSON.stringify(body) });
  }

  async updateTeamUser(
    id: string,
    body: {
      fullName?: string;
      password?: string;
      roleCode?: string;
      isActive?: boolean;
      scopes?: Array<{ companyCode: string; categoryCodes?: string[] }>;
    },
  ): Promise<any> {
    return this.request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  }

  async deleteTeamUser(id: string): Promise<any> {
    return this.request(`/users/${id}`, { method: 'DELETE' });
  }

  // Isolated AI Telemate Testing Sandbox (Zero CRM DB Writes)
  async getAiTelemateSandboxStatus(): Promise<any> {
    return this.request('/ai-telemate-sandbox/status');
  }

  async toggleAiTelematePower(enabled: boolean): Promise<any> {
    return this.request('/ai-telemate-sandbox/power', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  }

  async updateAiTelemateSandboxKey(apiKey: string): Promise<any> {
    return this.request('/ai-telemate-sandbox/api-key', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    });
  }

  async getAiTelemateCallDetail(callId: string): Promise<any> {
    return this.request(`/ai-telemate-sandbox/calls/${encodeURIComponent(callId)}`);
  }

  async triggerAiTelemateTestCall(body: {
    rowId: string;
    allowCall: boolean;
    agentId: string;
    phoneNumber: string;
    customerName?: string;
    email?: string;
    prompt?: string;
    scenarioType?: string;
    whatsappLink?: string;
    whatsappMessage?: string;
    midCallWebhookUrl?: string;
    apiKeyOverride?: string;
    fromPhoneNumberId?: string;
    telephonyConfigId?: string;
    recordOnly?: boolean;
    customFields?: Record<string, any>;
  }): Promise<any> {
    return this.request('/ai-telemate-sandbox/trigger-call', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async publishAiTelematePrompt(body: {
    agentId: string;
    prompt: string;
    whatsappLink?: string;
  }): Promise<any> {
    return this.request('/ai-telemate-sandbox/publish-prompt', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async sendAiTelemateSandboxWhatsApp(body: {
    rowId: string;
    phoneNumber: string;
    customerName?: string;
    scenarioType?: string;
    linkUrl?: string;
    customMessage?: string;
    callId?: string;
  }): Promise<any> {
    return this.request('/ai-telemate-sandbox/send-whatsapp-link', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  // Provider-Agnostic AI Voice & Telemate Suite
  private aiVoiceQs(extra?: Record<string, any>): string {
    const p = new URLSearchParams();
    p.set('companyCode', this.workspaceCompany);
    const cat = this.workspaceCategories[0] || this.workspaceCategory;
    if (cat && cat !== 'ALL') p.set('categoryCode', cat);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined && v !== null) p.set(k, String(v));
      }
    }
    return `?${p.toString()}`;
  }

  async getAiVoiceOverview(params?: { startDate?: string; endDate?: string }): Promise<any> {
    return this.request(`/ai-voice/overview${this.aiVoiceQs(params)}`);
  }

  async setAiVoiceGate(armed: boolean): Promise<any> {
    return this.request('/ai-voice/gate', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        armed,
      }),
    });
  }

  async saveAiVoiceConfig(body: {
    providerId: string;
    providerLabel?: string;
    baseUrl?: string;
    apiKey?: string;
  }): Promise<any> {
    return this.request('/ai-voice/config', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async getAiVoiceJourneys(params?: {
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
    search?: string;
    filter?: string;
    sentimentFilter?: string;
    metaOnly?: boolean;
  }): Promise<any> {
    return this.request(`/ai-voice/journeys${this.aiVoiceQs(params)}`);
  }

  async syncAiVoiceToJourneys(): Promise<any> {
    return this.request('/ai-voice/sync-journeys', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
      }),
    });
  }

  async getCustomerOutreachHistory(params: { phone?: string | null; email?: string | null }): Promise<any> {
    return this.request(
      `/ai-voice/customer-history${this.aiVoiceQs({
        phone: params.phone || undefined,
        email: params.email || undefined,
      })}`
    );
  }

  async getAiVoiceAgents(): Promise<any> {
    return this.request(`/ai-voice/agents${this.aiVoiceQs()}`);
  }

  async getAiVoiceAgentOptions(): Promise<any> {
    return this.request(`/ai-voice/agent-options${this.aiVoiceQs()}`);
  }

  async getAiVoiceAgentDetail(agentId: string): Promise<any> {
    return this.request(`/ai-voice/agents/${encodeURIComponent(agentId)}${this.aiVoiceQs()}`);
  }

  async saveAiVoiceAgent(body: Record<string, any>): Promise<any> {
    return this.request('/ai-voice/agents', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async deleteAiVoiceAgent(agentId: string): Promise<any> {
    return this.request(`/ai-voice/agents/${encodeURIComponent(agentId)}${this.aiVoiceQs()}`, {
      method: 'DELETE',
    });
  }

  async getAiVoiceCampaigns(): Promise<any> {
    return this.request(`/ai-voice/campaigns${this.aiVoiceQs()}`);
  }

  async previewAiVoiceAudience(body: {
    goalType?: string;
    finalStatus?: string;
    upgradeStatus?: string;
    landingFunnel?: string;
    metaAttribution?: 'ALL' | 'META_ONLY' | 'NON_META_ONLY';
    metaCampaignId?: string;
    reportLanguage?: string;
    aiCallStatus?: string;
    minAmountInr?: number;
    maxAmountInr?: number;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<any> {
    return this.request('/ai-voice/campaigns/preview', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async launchAiVoiceCampaign(body: {
    name: string;
    goalType?: string;
    agentId: string;
    agentName?: string;
    phoneNumberId?: string;
    telephonyConfigId?: string;
    callerNumber?: string;
    customPrompt?: string;
    whatsappLink?: string;
    sourceType: 'COHORT' | 'UPLOAD';
    cohortFilter?: string;
    targetFilters?: Record<string, any>;
    selectedPhones?: string[];
    contacts?: Array<{ name?: string; phone: string; email?: string; amountInr?: number; funnel?: string; plan?: string }>;
    launchMode?: 'DRAFT' | 'LAUNCH_NOW';
    confirmDial?: boolean;
  }): Promise<any> {
    return this.request('/ai-voice/campaigns', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async launchAiVoiceDraft(campaignId: string): Promise<any> {
    return this.request(`/ai-voice/campaigns/${encodeURIComponent(campaignId)}/launch`, {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
      }),
    });
  }

  async deleteAiVoiceCampaign(campaignId: string): Promise<any> {
    return this.request(`/ai-voice/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'DELETE',
    });
  }

  async getAiVoiceKnowledgeBase(): Promise<any> {
    return this.request(`/ai-voice/knowledge-base${this.aiVoiceQs()}`);
  }

  async addAiVoiceKnowledge(body: { title: string; url?: string; content?: string }): Promise<any> {
    return this.request('/ai-voice/knowledge-base', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  // ==================== AI WHATSAPP MATE SUITE ====================
  async getAiWaOverview(params?: { startDate?: string; endDate?: string }): Promise<any> {
    return this.request(`/ai-whatsapp/overview${this.aiVoiceQs(params)}`);
  }

  async getAiWaAgents(): Promise<any> {
    return this.request(`/ai-whatsapp/agents${this.aiVoiceQs()}`);
  }

  async saveAiWaAgent(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/agents', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async deleteAiWaAgent(agentId: string): Promise<any> {
    return this.request(`/ai-whatsapp/agents/${encodeURIComponent(agentId)}`, { method: 'DELETE' });
  }

  async previewAiWaAudience(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/campaigns/preview', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async getAiWaCampaigns(): Promise<any> {
    return this.request(`/ai-whatsapp/campaigns${this.aiVoiceQs()}`);
  }

  async launchAiWaCampaign(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/campaigns', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async launchDraftAiWaCampaign(campaignId: string): Promise<any> {
    return this.request(`/ai-whatsapp/campaigns/${encodeURIComponent(campaignId)}/launch`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async deleteAiWaCampaign(campaignId: string): Promise<any> {
    return this.request(`/ai-whatsapp/campaigns/${encodeURIComponent(campaignId)}`, { method: 'DELETE' });
  }

  async getAiWaConversations(search?: string): Promise<any> {
    return this.request(`/ai-whatsapp/conversations${this.aiVoiceQs({ search })}`);
  }

  async getAiWaMessages(phone: string): Promise<any> {
    return this.request(`/ai-whatsapp/conversations/${encodeURIComponent(phone)}/messages${this.aiVoiceQs()}`);
  }

  async replyAiWaConversation(phone: string, message: string): Promise<any> {
    return this.request(`/ai-whatsapp/conversations/${encodeURIComponent(phone)}/reply`, {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        message,
      }),
    });
  }

  async setAiWaThreadHandoff(phone: string, handoffMode: 'AI_ACTIVE' | 'HUMAN_HANDOFF' | 'RESOLVED'): Promise<any> {
    return this.request(`/ai-whatsapp/conversations/${encodeURIComponent(phone)}/handoff`, {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        handoffMode,
      }),
    });
  }

  async getAiWaQrStatus(): Promise<any> {
    return this.request('/ai-whatsapp/qr/status');
  }

  async connectAiWaQr(): Promise<any> {
    return this.request('/ai-whatsapp/qr/connect', { method: 'POST' });
  }

  async disconnectAiWaQr(): Promise<any> {
    return this.request('/ai-whatsapp/qr/disconnect', { method: 'POST' });
  }

  async getOutreachWall(): Promise<any> {
    return this.request('/ai-whatsapp/outreach-wall');
  }

  async saveOutreachWall(body: {
    wallEnabled?: boolean;
    strictAllowlistOnly?: boolean;
    autoCallNewRows?: boolean;
    autoWaAfterCall?: boolean;
    callDelayMinutes?: number;
    callDelaySeconds?: number;
    waDelayMinutes?: number;
    allowedPhones?: string[] | string;
    lockCurrentDataNow?: boolean;
  }): Promise<any> {
    return this.request('/ai-whatsapp/outreach-wall', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async lockOutreachWallNow(): Promise<any> {
    return this.request('/ai-whatsapp/outreach-wall/lock-now', { method: 'POST' });
  }

  async triggerLiveRowTest(body: {
    phone: string;
    customerName?: string;
    amountInr?: number;
  }): Promise<any> {
    return this.request('/ai-whatsapp/outreach-wall/trigger-live-row', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async getNoPaymentLeads(params?: {
    companyCode?: string;
    categoryCode?: string;
    page?: number;
    limit?: number;
    search?: string;
    aiCallStatus?: string;
    landingFunnel?: string;
    reportLanguage?: string;
    metaCampaignId?: string;
    placement?: string;
  }): Promise<any> {
    const p = new URLSearchParams();
    p.set('companyCode', params?.companyCode || 'ALL');
    p.set('categoryCode', params?.categoryCode || 'ALL');
    if (params?.page) p.set('page', String(params.page));
    if (params?.limit) p.set('limit', String(params.limit));
    if (params?.search) p.set('search', params.search);
    if (params?.aiCallStatus) p.set('aiCallStatus', params.aiCallStatus);
    if (params?.landingFunnel) p.set('landingFunnel', params.landingFunnel);
    if (params?.reportLanguage) p.set('reportLanguage', params.reportLanguage);
    if (params?.metaCampaignId) p.set('metaCampaignId', params.metaCampaignId);
    if (params?.placement) p.set('placement', params.placement);
    return this.request(`/no-payment-leads?${p.toString()}`);
  }

  async deleteNoPaymentLead(id: string): Promise<any> {
    return this.request(`/no-payment-leads/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async deleteJourneyByPhone(phone: string): Promise<any> {
    return this.request(`/journeys/by-phone/${encodeURIComponent(phone)}`, { method: 'DELETE' });
  }

  async getAiWaAccounts(): Promise<any> {
    return this.request(`/ai-whatsapp/accounts${this.aiVoiceQs()}`);
  }

  async saveAiWaAccount(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/accounts', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async deleteAiWaAccount(accountId: string): Promise<any> {
    return this.request(`/ai-whatsapp/accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' });
  }

  async getAiWaKnowledge(): Promise<any> {
    return this.request(`/ai-whatsapp/knowledge${this.aiVoiceQs()}`);
  }

  async saveAiWaKnowledge(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/knowledge', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async deleteAiWaKnowledge(id: string): Promise<any> {
    return this.request(`/ai-whatsapp/knowledge/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async getAiWaRules(): Promise<any> {
    return this.request(`/ai-whatsapp/rules${this.aiVoiceQs()}`);
  }

  async saveAiWaRule(body: Record<string, any>): Promise<any> {
    return this.request('/ai-whatsapp/rules', {
      method: 'POST',
      body: JSON.stringify({
        companyCode: this.workspaceCompany,
        categoryCode: this.workspaceCategories[0] || this.workspaceCategory,
        ...body,
      }),
    });
  }

  async deleteAiWaRule(id: string): Promise<any> {
    return this.request(`/ai-whatsapp/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();

export const themeLabApi = apiClient;
