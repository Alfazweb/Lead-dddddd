import { FastifyInstance } from 'fastify';
import { journeysService } from './journeys.service';
import { requireAuth } from '../../middleware/auth.middleware';
import { hasWorkspaceDataAccess, isSuperAdminUser } from '../../utils/scope-access';
import { ForbiddenError } from '../../utils/errors';
import { pool } from '../../database/client';
import { swrCache } from '../../utils/swr-cache';
import { outreachGuardService, normalizePhone10 } from '../ai-whatsapp/outreach-guard.service';

const EMPTY_JOURNEYS_RESPONSE = {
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
  filterOptions: { funnels: [], languages: [], placements: [], methods: [], property_types: [], attribution_statuses: [], ai_call_statuses: [], ai_call_outcomes: [], campaigns: [], adsets: [], ads: [] },
  pagination: { page: 1, limit: 500, total: 0, totalPages: 1 },
};

const EMPTY_ANALYTICS_RESPONSE = {
  kpis: {
    totalJourneys: 0, capturedJourneys: 0, failedOnlyJourneys: 0, everFailedJourneys: 0,
    recoveredJourneys: 0, upgradedJourneys: 0, grossRevenueInr: 0, netRevenueInr: 0,
    totalFeeInr: 0, totalTaxInr: 0, upgradeRevenueInr: 0, recoveredRevenueInr: 0,
    attributedRevenueInr: 0, metaAttributedJourneys: 0, metaSpendInr: 0, blendedRoas: 0,
  },
  dailySeries: [], campaigns: [], adsets: [], topAds: [], placements: [], funnels: [],
  languages: [], propertyTypes: [], directions: [], methods: [], failureReasons: [],
  hourlyTrend: [], dowSummary: [], attributionMix: [], audienceCohorts: [],
};

export async function journeysRoutes(app: FastifyInstance) {
  app.get('/api/v1/journeys/gateway-stats', { preHandler: [requireAuth] }, async (request, reply) => {
    const empty = { journeys: 0, captured: 0, revenue: 0, spend: 0, roas: 0 };
    const scopes: Array<[string, string]> = [
      ['GLOBALINCH', 'VASTU_REPORT'],
      ['GLOBALINCH', 'PALMISTRY'],
      ['VASTU_SHIKHAR', 'VASTU'],
      ['VASTU_SHIKHAR', 'ASTROLOGY'],
      ['VASTU_SHIKHAR', 'CONSULTANCY'],
      ['MANGO_TREE', 'ASTROSHI'],
    ];
    const results = await Promise.all(
      scopes.map(([comp, cat]) =>
        hasWorkspaceDataAccess(request.user, comp, cat)
          ? journeysService.getGatewayWorkspaceSummary(comp, cat)
          : Promise.resolve(empty)
      )
    );
    return reply.status(200).send({
      GLOBALINCH: { VASTU_REPORT: results[0], PALMISTRY: results[1] },
      VASTU_SHIKHAR: { VASTU: results[2], ASTROLOGY: results[3], CONSULTANCY: results[4] },
      MANGO_TREE: { ASTROSHI: results[5] },
    });
  });

  app.get('/api/v1/journeys/before-after', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send({ before: null, after: null, deltas: null, monthlyTrend: [], campaignsComparison: [], categoryBreakdown: [] });
    }
    const data = await journeysService.getBeforeAfterComparison({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      beforeStart: q.beforeStart,
      beforeEnd: q.beforeEnd,
      afterStart: q.afterStart,
      afterEnd: q.afterEnd,
    });
    return reply.status(200).send(data);
  });

  app.get('/api/v1/workspaces/account-config', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = (request.query as any) || {};
    const cfg = await journeysService.getWorkspaceAccountConfig(q.companyCode, q.categoryCode);
    return reply.status(200).send(cfg);
  });

  app.post('/api/v1/workspaces/account-config', { preHandler: [requireAuth] }, async (request, reply) => {
    if (!isSuperAdminUser(request.user)) {
      throw new ForbiddenError('Only administrators can configure workspace Razorpay & Meta accounts.');
    }
    const body = (request.body as any) || {};
    if (!body.companyCode || !body.categoryCode) {
      return reply.status(400).send({ error: 'companyCode and categoryCode are required' });
    }
    const saved = await journeysService.saveWorkspaceAccountConfig(body);
    return reply.status(200).send({ success: true, data: saved });
  });

  /**
   * GET /api/v1/journeys
   * Unified Customer Journeys combining Razorpay Notes/Payments + Meta Ads Insights
   */
  app.get('/api/v1/journeys', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send(EMPTY_JOURNEYS_RESPONSE);
    }
    const result = await journeysService.listJourneys({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      page: q.page ? parseInt(q.page, 10) : 1,
      limit: q.limit ? parseInt(q.limit, 10) : 10,
      finalStatus: q.finalStatus,
      recoveredOnly: q.recoveredOnly === 'true',
      upgradeStatus: q.upgradeStatus,
      minFailedCount: q.minFailedCount ? parseInt(q.minFailedCount, 10) : undefined,
      landingFunnel: q.landingFunnel,
      reportLanguage: q.reportLanguage,
      metaCampaignId: q.metaCampaignId,
      metaAdsetId: q.metaAdsetId,
      metaAdId: q.metaAdId,
      placement: q.placement,
      attributionStatus: q.attributionStatus,
      paymentMethod: q.paymentMethod,
      propertyType: q.propertyType,
      aiCallStatus: q.aiCallStatus,
      aiCallOutcome: q.aiCallOutcome,
      aiSentiment: q.aiSentiment,
      aiRecoveryLink: q.aiRecoveryLink,
      excludeTests: q.excludeTests === 'true',
      search: q.search,
      startDate: q.startDate,
      endDate: q.endDate,
      sortBy: q.sortBy,
      sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
    });
    return reply.status(200).send(result);
  });

  /**
   * POST /api/v1/journeys/rebuild
   * Re-correlate raw Razorpay & Meta tables into customer_journeys
   */
  app.post('/api/v1/journeys/rebuild', { preHandler: [requireAuth] }, async (request, reply) => {
    if (!isSuperAdminUser(request.user)) {
      throw new ForbiddenError('Only the Super Admin can trigger full journey rebuilds.');
    }
    const q = (request.query as any) || {};
    const summary = await journeysService.rebuildJourneys(q.companyCode, q.categoryCode);
    return reply.status(200).send({ success: true, ...summary });
  });

  /**
   * GET /api/v1/journeys/analytics
   * Multi-angle ROAS, Campaign, Ad, Funnel, Method, Language, Failure & Hourly analytics
   */
  app.get('/api/v1/journeys/analytics', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send(EMPTY_ANALYTICS_RESPONSE);
    }
    const analytics = await journeysService.getAnalytics({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      excludeTests: q.excludeTests !== 'false',
      startDate: q.startDate,
      endDate: q.endDate,
    });
    return reply.status(200).send(analytics);
  });

  /**
   * GET /api/v1/journeys/raw-razorpay
   * All raw Razorpay payments for Gateway Reconciliation module
   */
  app.get('/api/v1/journeys/raw-razorpay', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send({
        data: [],
        summary: { total_payments: 0, captured_count: 0, failed_count: 0, distinct_orders: 0, gross_captured_inr: 0, total_fee_inr: 0, total_tax_inr: 0, refunded_inr: 0 },
      });
    }
    const data = await journeysService.getRawRazorpay({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      status: q.status,
      method: q.method,
      search: q.search,
      excludeTests: q.excludeTests === 'true',
      startDate: q.startDate,
      endDate: q.endDate,
      page: q.page ? parseInt(q.page, 10) : 1,
      limit: q.limit ? parseInt(q.limit, 10) : 10,
    });
    return reply.status(200).send(data);
  });

  /**
   * GET /api/v1/journeys/campaign-overview/:campaignId
   * Full drilldown for a single Meta campaign (KPIs, daily series, adsets, ads, placements, customer journeys)
   */
  app.get('/api/v1/journeys/campaign-overview/:campaignId', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send({ campaign: null, dailySeries: [], adsets: [], ads: [], placements: [], funnels: [], recentJourneys: [] });
    }
    const { campaignId } = request.params as { campaignId: string };
    const overview = await journeysService.getCampaignOverview(campaignId, {
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      excludeTests: q.excludeTests !== 'false',
      startDate: q.startDate,
      endDate: q.endDate,
    });
    return reply.status(200).send(overview);
  });

  /**
   * GET /api/v1/journeys/raw-meta
   * All raw Meta Ads insights rows for Meta Ads module
   */
  app.get('/api/v1/journeys/raw-meta', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as any;
    if (!hasWorkspaceDataAccess(request.user, q.companyCode, q.categoryCode)) {
      return reply.status(200).send({
        data: [],
        summary: { total_rows: 0, distinct_campaigns: 0, distinct_adsets: 0, distinct_ads: 0, total_spend: 0, total_impressions: 0, total_clicks: 0, total_link_clicks: 0 },
      });
    }
    const data = await journeysService.getRawMeta({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      search: q.search,
      startDate: q.startDate,
      endDate: q.endDate,
      page: q.page ? parseInt(q.page, 10) : 1,
      limit: q.limit ? parseInt(q.limit, 10) : 10,
    });
    return reply.status(200).send(data);
  });

  /**
   * DELETE /api/v1/journeys/by-phone/:phone
   * Cleanly deletes a test/live customer row across Lead Management + No-Payment + AI Call/WA test logs so it can be re-tested fresh
   */
  app.delete('/api/v1/journeys/by-phone/:phone', { preHandler: [requireAuth] }, async (request, reply) => {
    const { phone } = request.params as { phone: string };
    const d10 = normalizePhone10(phone);
    if (d10.length < 10) return reply.status(400).send({ ok: false, error: 'Valid 10-digit phone required' });

    const tables = [
      'customer_journeys',
      'demo_cj_all',
      'demo_cj_globalinch_all',
      'demo_cj_globalinch_palmistry',
      'demo_cj_globalinch_vastu_report',
      'demo_cj_vastu_shikhar_all',
      'demo_cj_vastu_shikhar_vastu',
      'demo_cj_vastu_shikhar_astrology',
      'demo_cj_vastu_shikhar_consultancy',
      'demo_cj_mango_tree_astroshi',
    ];
    await Promise.all([
      ...tables.map((t) =>
        pool
          .query(`DELETE FROM ${t} WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1`, [d10])
          .catch(() => null)
      ),
      pool.query(`DELETE FROM no_payment_leads WHERE phone_10 = $1`, [d10]).catch(() => null),
      outreachGuardService.clearPhoneTestingHistory(d10),
    ]);
    swrCache.invalidatePrefix('journeys:');
    return reply.status(200).send({ ok: true, phone: d10 });
  });
}
