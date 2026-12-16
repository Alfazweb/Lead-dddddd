import crypto from 'crypto';
import { pool } from '../../database/client';
import { env } from '../../config/env';
import { swrCache } from '../../utils/swr-cache';
import { resolveWorkspaceTables } from '../journeys/journeys.service';
import { outreachGuardService, normalizePhone10 } from '../ai-whatsapp/outreach-guard.service';
import {
  AgentFullConfigInput,
  getAdapterForProvider,
  VoiceProviderCredentials,
  VoiceProviderId,
} from './ai-voice.adapter';

const AI_VOICE_SWR_OPTIONS = { freshMs: 25_000, staleMs: 300_000 };
const AI_VOICE_SLOW_SWR_OPTIONS = { freshMs: 60_000, staleMs: 600_000 };

// LIVE REST API ENABLED: Calls strictly ONLY trigger on explicit Campaign Create/Launch confirmation inside Campaigns.
const ENABLE_REAL_VOICE_API = true;
const ENABLE_REAL_JOURNEY_DB_MUTATION = true;

interface CampaignCallContext {
  customerName?: string;
  whatsappLink?: string;
  goalType?: string;
  companyCode?: string;
  categoryCode?: string;
}

const campaignCallContextByPhone = new Map<string, CampaignCallContext>();
const lastAutoSyncByWorkspace = new Map<string, number>();

export function getCampaignCallContext(rawPhone: string): CampaignCallContext | undefined {
  const d10 = String(rawPhone || '').replace(/\D/g, '').slice(-10);
  return d10.length >= 10 ? campaignCallContextByPhone.get(d10) : undefined;
}

export async function markCampaignWhatsAppSent(rawPhone: string, linkUrl?: string, companyCode?: string, categoryCode?: string) {
  const d10 = String(rawPhone || '').replace(/\D/g, '').slice(-10);
  if (d10.length < 10) return;
  const ctx = campaignCallContextByPhone.get(d10);
  const comp = String(companyCode || ctx?.companyCode || 'GLOBALINCH').trim().toUpperCase();
  const cat = String(categoryCode || ctx?.categoryCode || 'VASTU_REPORT').trim().toUpperCase();
  const ws = resolveWorkspaceTables(comp, cat);
  await pool.query(
    `UPDATE ${ws.journeysTable}
     SET ai_recovery_link_sent = TRUE,
         ai_call_outcome = coalesce(nullif(ai_call_outcome, ''), 'WA Link Sent During Call'),
         ai_next_action = coalesce(nullif(ai_next_action, ''), $2)
     WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1`,
    [d10, linkUrl ? `Check payment completion on WhatsApp (${linkUrl})` : 'WhatsApp payment link shared']
  ).catch(() => null);
  await pool.query(
    `UPDATE no_payment_leads
     SET ai_recovery_link_sent = TRUE,
         ai_call_outcome = coalesce(nullif(ai_call_outcome, ''), 'WA Link Sent During Call'),
         updated_at = NOW()
     WHERE phone_10 = $1 AND converted_to_razorpay = FALSE`,
    [d10]
  ).catch(() => null);
}

export class AiVoiceService {
  private schemaReady = false;

  private async ensureTables() {
    if (this.schemaReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS workspace_ai_voice_configs (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        provider_id VARCHAR(40) NOT NULL DEFAULT 'MOCK_DUMMY',
        provider_label VARCHAR(120) NOT NULL DEFAULT 'Dummy Voice API (0 Real Calls)',
        base_url TEXT NOT NULL DEFAULT 'mock://dummy-voice-sandbox',
        api_key TEXT NOT NULL DEFAULT '',
        calling_gate_armed BOOLEAN NOT NULL DEFAULT FALSE,
        default_agent_id VARCHAR(120),
        default_phone_number_id VARCHAR(120),
        default_telephony_config_id VARCHAR(120),
        default_caller_number VARCHAR(40),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE workspace_ai_voice_configs ADD COLUMN IF NOT EXISTS calling_gate_armed BOOLEAN NOT NULL DEFAULT FALSE;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_wavc_comp_cat ON workspace_ai_voice_configs (company_code, category_code);

      CREATE TABLE IF NOT EXISTS ai_voice_local_campaigns (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        provider_id VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        source_type VARCHAR(40) NOT NULL DEFAULT 'COHORT',
        cohort_filter VARCHAR(80),
        agent_id VARCHAR(120),
        agent_name VARCHAR(160),
        total_contacts INT NOT NULL DEFAULT 0,
        dispatched_contacts INT NOT NULL DEFAULT 0,
        failed_contacts INT NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS goal_type VARCHAR(60) DEFAULT 'PROMO_OFFER';
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS target_filters_json JSONB;
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS contacts_json JSONB;
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS phone_number_id VARCHAR(120);
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS caller_number VARCHAR(40);
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS custom_prompt TEXT;
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS whatsapp_link TEXT;
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS call_ids_json JSONB;
      ALTER TABLE ai_voice_local_campaigns ADD COLUMN IF NOT EXISTS last_error TEXT;

      CREATE TABLE IF NOT EXISTS ai_voice_local_agents (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        name VARCHAR(160) NOT NULL,
        call_type VARCHAR(30) NOT NULL DEFAULT 'outbound',
        use_case VARCHAR(200) NOT NULL DEFAULT 'Failed Checkout Recovery',
        prompt TEXT NOT NULL,
        voice_label VARCHAR(100) DEFAULT 'Standard Hindi/English',
        status VARCHAR(30) NOT NULL DEFAULT 'READY',
        config_json JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_voice_local_agents ADD COLUMN IF NOT EXISTS config_json JSONB;

      CREATE TABLE IF NOT EXISTS ai_voice_local_kb (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        title VARCHAR(200) NOT NULL,
        source_url TEXT,
        content TEXT,
        chunks_count INT NOT NULL DEFAULT 1,
        status VARCHAR(30) NOT NULL DEFAULT 'INDEXED',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_sentiment VARCHAR(40);
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_lead_category VARCHAR(40);
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_lead_score INTEGER;
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_next_action TEXT;
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_transcript TEXT;
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_call_provider VARCHAR(40);
      ALTER TABLE IF EXISTS customer_journeys ADD COLUMN IF NOT EXISTS ai_recordings_count INTEGER NOT NULL DEFAULT 0;

      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_sentiment VARCHAR(40);
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_lead_category VARCHAR(40);
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_lead_score INTEGER;
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_next_action TEXT;
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_transcript TEXT;
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_call_provider VARCHAR(40);
      ALTER TABLE IF EXISTS vastushikhar_vastu_customer_journeys ADD COLUMN IF NOT EXISTS ai_recordings_count INTEGER NOT NULL DEFAULT 0;
    `);
    this.schemaReady = true;
  }

  private normalizeScope(companyCode?: string, categoryCode?: string) {
    const comp = String(companyCode || 'GLOBALINCH').trim().toUpperCase();
    const cat = String(categoryCode || (comp === 'VASTU_SHIKHAR' ? 'VASTU' : 'VASTU_REPORT')).trim().toUpperCase();
    return { comp, cat };
  }

  async resolveCredentials(companyCode?: string, categoryCode?: string): Promise<VoiceProviderCredentials & { gateArmed: boolean }> {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);

    return swrCache.getOrRevalidate(
      `aiVoice:creds:${comp}:${cat}`,
      async () => {
        const { rows } = await pool.query(
          `SELECT * FROM workspace_ai_voice_configs WHERE company_code = $1 AND category_code = $2 LIMIT 1`,
          [comp, cat]
        );
        const r = rows[0];
        const envKey = String(env.AITELEMATE_API_KEY || '').trim();
        const explicitDummy = r?.provider_id === 'MOCK_DUMMY' && r?.base_url === 'mock://explicit-dummy';
        if (!ENABLE_REAL_VOICE_API || explicitDummy) {
          return {
            providerId: 'MOCK_DUMMY' as VoiceProviderId,
            providerLabel: 'Dummy Voice API (Safe Mode · 0 Real Calls)',
            baseUrl: 'mock://explicit-dummy',
            apiKey: '',
            gateArmed: Boolean(r?.calling_gate_armed),
          };
        }

        const activeKey = String(r?.api_key || envKey).trim();
        const resolvedProvider = (r?.provider_id && r.provider_id !== 'MOCK_DUMMY' ? r.provider_id : activeKey ? 'AITELEMATE' : 'MOCK_DUMMY') as VoiceProviderId;
        return {
          providerId: resolvedProvider,
          providerLabel: resolvedProvider === 'AITELEMATE' ? 'AiTeleMate REST API (Live Campaigns-Gated)' : (r?.provider_label || 'Custom Voice API'),
          baseUrl: r?.base_url && !String(r.base_url).startsWith('mock://') ? r.base_url : 'https://api.aitelemate.com/api/v1',
          apiKey: activeKey,
          defaultAgentId: r?.default_agent_id || null,
          defaultPhoneNumberId: r?.default_phone_number_id || null,
          defaultTelephonyConfigId: r?.default_telephony_config_id || null,
          defaultCallerNumber: r?.default_caller_number || '+919429391615',
          gateArmed: Boolean(r?.calling_gate_armed ?? true),
        };
      },
      { freshMs: 120_000, staleMs: 600_000 }
    );
  }

  private toPublicConfig(creds: VoiceProviderCredentials & { gateArmed: boolean }) {
    const key = creds.apiKey || '';
    const maskedApiKey = key.length > 12 ? `${key.slice(0, 10)}...${key.slice(-5)}` : key ? '****' : 'NOT_SET';
    return {
      providerId: creds.providerId,
      providerLabel: creds.providerLabel,
      baseUrl: creds.baseUrl,
      hasApiKey: Boolean(key),
      maskedApiKey,
      liveApiBlocked: !ENABLE_REAL_VOICE_API || creds.providerId === 'MOCK_DUMMY',
      gateArmed: creds.gateArmed,
      defaultCallerNumber: creds.defaultCallerNumber || '+919429391615',
    };
  }

  async getPublicConfig(companyCode?: string, categoryCode?: string) {
    const creds = await this.resolveCredentials(companyCode, categoryCode);
    return this.toPublicConfig(creds);
  }

  async setCallingGate(companyCode: string | undefined, categoryCode: string | undefined, armed: boolean) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await pool.query(
      `INSERT INTO workspace_ai_voice_configs (id, company_code, category_code, calling_gate_armed, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (company_code, category_code) DO UPDATE SET calling_gate_armed = EXCLUDED.calling_gate_armed, updated_at = NOW()`,
      [`${comp}:${cat}`, comp, cat, armed]
    );
    swrCache.invalidatePrefix(`aiVoice:creds:${comp}:${cat}`);
    swrCache.invalidatePrefix('aiVoice:overview:');
    return this.getPublicConfig(comp, cat);
  }

  async saveConfig(input: {
    companyCode?: string;
    categoryCode?: string;
    providerId: VoiceProviderId;
    providerLabel?: string;
    baseUrl?: string;
    apiKey?: string;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const labelMap: Record<VoiceProviderId, string> = {
      MOCK_DUMMY: 'Dummy Voice API (Safe Mode · 0 Real Calls)',
      AITELEMATE: 'AiTeleMate REST API (Live Campaigns-Gated)',
      VAPI: 'Vapi Voice AI (Schema Ready)',
      RETELL: 'Retell AI Voice (Schema Ready)',
      BLAND: 'Bland AI Calling (Schema Ready)',
      CUSTOM_REST: input.providerLabel?.trim() || 'Custom Voice REST API',
    };
    const safeUrl =
      input.providerId === 'MOCK_DUMMY'
        ? 'mock://explicit-dummy'
        : (input.baseUrl?.trim() || 'https://api.aitelemate.com/api/v1');
    await pool.query(
      `INSERT INTO workspace_ai_voice_configs (id, company_code, category_code, provider_id, provider_label, base_url, api_key, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (company_code, category_code) DO UPDATE SET
         provider_id = EXCLUDED.provider_id,
         provider_label = EXCLUDED.provider_label,
         base_url = EXCLUDED.base_url,
         api_key = CASE WHEN EXCLUDED.api_key <> '' THEN EXCLUDED.api_key ELSE workspace_ai_voice_configs.api_key END,
         updated_at = NOW()`,
      [
        `${comp}:${cat}`,
        comp,
        cat,
        input.providerId,
        input.providerLabel?.trim() || labelMap[input.providerId],
        safeUrl,
        input.apiKey?.trim() || '',
      ]
    );
    swrCache.invalidatePrefix('aiVoice:');
    return this.getPublicConfig(comp, cat);
  }

  private buildDateFilter(startDate?: string, endDate?: string) {
    const conds = ['is_internal_test = FALSE'];
    const vals: any[] = [];
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      vals.push(new Date(`${startDate}T00:00:00+05:30`));
      conds.push(`last_attempt_at >= $${vals.length}`);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      vals.push(new Date(`${endDate}T23:59:59+05:30`));
      conds.push(`last_attempt_at <= $${vals.length}`);
    }
    return { whereSql: `WHERE ${conds.join(' AND ')}`, vals };
  }

  private async getCachedRemoteOverview(creds: VoiceProviderCredentials) {
    return swrCache.getOrRevalidate(
      `aiVoice:remoteOverview:${creds.providerId}`,
      () =>
        getAdapterForProvider(creds.providerId)
          .getOverview(creds)
          .catch(() => ({ connected: false, analytics: { credits: null } as any, phoneNumbers: [] })),
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  private async getCachedRemoteAgents(creds: VoiceProviderCredentials) {
    return swrCache.getOrRevalidate(
      `aiVoice:remoteAgents:${creds.providerId}`,
      () => getAdapterForProvider(creds.providerId).listAgents(creds).catch(() => []),
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  private async getCachedRemoteCampaigns(creds: VoiceProviderCredentials) {
    return swrCache.getOrRevalidate(
      `aiVoice:remoteCampaigns:${creds.providerId}`,
      () => getAdapterForProvider(creds.providerId).listCampaigns(creds).catch(() => []),
      AI_VOICE_SWR_OPTIONS
    );
  }

  private async getCachedRemoteKb(creds: VoiceProviderCredentials) {
    return swrCache.getOrRevalidate(
      `aiVoice:remoteKb:${creds.providerId}`,
      () => getAdapterForProvider(creds.providerId).listKnowledgeBase(creds).catch(() => []),
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  private async getCachedRemoteCalls(creds: VoiceProviderCredentials) {
    return swrCache.getOrRevalidate(
      `aiVoice:remoteCalls:${creds.providerId}`,
      () => getAdapterForProvider(creds.providerId).listCalls(creds, 100).catch(() => []),
      { freshMs: 12_000, staleMs: 120_000 }
    );
  }

  /**
   * Instant SWR-cached LeadPulse Overview (PostgreSQL + cached AiTeleMate credits/lines).
   * Call sync runs asynchronously in background without blocking UI render.
   */
  async getOverview(companyCode?: string, categoryCode?: string, startDate?: string, endDate?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    void this.syncCallsIfStale(comp, cat);
    const cacheKey = `aiVoice:overview:${comp}:${cat}:${startDate || ''}:${endDate || ''}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      async () => {
        const ws = resolveWorkspaceTables(comp, cat);
        const { whereSql, vals } = this.buildDateFilter(startDate, endDate);
        const creds = await this.resolveCredentials(comp, cat);

        // Fetch remote AiTeleMate cache & consolidated PG stats cleanly (max 2 concurrent DB queries to protect Supabase Session Pooler)
        const [aggRes, dailyRes, remoteOv] = await Promise.all([
          pool.query(
            `SELECT
              count(*)::int AS total_journeys,
              count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_queue,
              count(*) FILTER (WHERE final_status = 'FAILED' AND (ai_call_status IS NULL OR ai_call_status = 'NOT_CALLED'))::int AS uncalled_failed,
              coalesce(sum(failed_attempts_count) FILTER (WHERE final_status = 'FAILED'), 0)::int AS failed_attempts_sum,
              count(*) FILTER (WHERE ai_call_attempts > 0)::int AS ai_calls_placed,
              count(*) FILTER (WHERE ai_call_attempts > 0 AND NOT (ai_call_status = 'INBOUND' OR coalesce(ai_call_outcome,'') ILIKE '%Inbound%'))::int AS outbound_calls,
              count(*) FILTER (WHERE ai_call_attempts > 0 AND (ai_call_status = 'INBOUND' OR coalesce(ai_call_outcome,'') ILIKE '%Inbound%'))::int AS inbound_calls,
              coalesce(avg(ai_call_duration_sec) FILTER (WHERE ai_call_duration_sec > 0), 0)::int AS avg_duration_sec,
              count(*) FILTER (WHERE ai_call_status IN ('CONNECTED', 'RECOVERED_BY_AI', 'FOLLOW_UP', 'INBOUND'))::int AS ai_connected,
              count(*) FILTER (WHERE ai_call_status = 'RECOVERED_BY_AI')::int AS ai_recovered_count,
              coalesce(sum(ai_recovered_revenue_inr), 0)::numeric AS ai_recovered_inr,
              count(*) FILTER (WHERE ai_call_attempts > 0 AND ai_call_status IN ('CONNECTED', 'RECOVERED_BY_AI', 'FOLLOW_UP', 'INBOUND') AND ai_recovery_link_sent = TRUE)::int AS wa_links_sent,
              count(*) FILTER (WHERE lower(coalesce(ai_lead_category,'')) = 'hot')::int AS hot_leads,
              count(*) FILTER (WHERE lower(coalesce(ai_lead_category,'')) = 'warm')::int AS warm_leads,
              count(*) FILTER (WHERE lower(coalesce(ai_lead_category,'')) = 'cold')::int AS cold_leads,
              count(*) FILTER (WHERE lower(coalesce(ai_sentiment,'')) = 'positive')::int AS positive_sentiment,
              count(*) FILTER (WHERE lower(coalesce(ai_sentiment,'')) = 'neutral')::int AS neutral_sentiment,
              count(*) FILTER (WHERE lower(coalesce(ai_sentiment,'')) = 'negative')::int AS negative_sentiment,
              count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured_count,
              (SELECT count(*)::int FROM ai_voice_local_campaigns WHERE company_code = $${vals.length + 1} AND category_code = $${vals.length + 2}) AS campaigns_count,
              (SELECT count(*)::int FROM ai_voice_local_agents WHERE company_code = $${vals.length + 1} AND category_code = $${vals.length + 2}) AS agents_count,
              (SELECT count(*)::int FROM ai_voice_local_kb WHERE company_code = $${vals.length + 1} AND category_code = $${vals.length + 2}) AS kb_count
            FROM ${ws.journeysTable} ${whereSql}`,
            [...vals, comp, cat]
          ),
          pool.query(
            `SELECT
              to_char(last_attempt_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day_key,
              to_char(last_attempt_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon') AS day_label,
              count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_leads,
              (count(*) FILTER (WHERE final_status = 'FAILED') * ${ws.defaultFailedTicketInr})::numeric AS failed_pool_inr,
              count(*) FILTER (WHERE ai_call_attempts > 0)::int AS ai_calls,
              count(*) FILTER (WHERE ai_call_attempts > 0 AND NOT (ai_call_status = 'INBOUND' OR coalesce(ai_call_outcome,'') ILIKE '%Inbound%'))::int AS outbound_calls,
              count(*) FILTER (WHERE ai_call_attempts > 0 AND (ai_call_status = 'INBOUND' OR coalesce(ai_call_outcome,'') ILIKE '%Inbound%'))::int AS inbound_calls,
              coalesce(sum(ai_recovered_revenue_inr), 0)::numeric AS ai_recovered_inr
            FROM ${ws.journeysTable} ${whereSql} AND last_attempt_at IS NOT NULL
            GROUP BY 1, 2
            ORDER BY 1 ASC`,
            vals
          ),
          this.getCachedRemoteOverview(creds),
        ]);

        const [reasonsRes, queueRes] = await Promise.all([
          pool.query(
            `SELECT
              coalesce(NULLIF(trim(last_failure_reason), ''), 'Checkout Abandoned / Bank Timeout') AS reason,
              count(*)::int AS cnt
            FROM ${ws.journeysTable} ${whereSql} AND final_status = 'FAILED'
            GROUP BY 1
            ORDER BY cnt DESC
            LIMIT 6`,
            vals
          ),
          pool.query(
            `SELECT id, customer_name, phone_number, landing_funnel, final_status, last_failure_reason,
                    meta_campaign_name, ai_call_status, total_captured_revenue_inr, attempts_timeline
             FROM ${ws.journeysTable} ${whereSql} AND final_status = 'FAILED'
             ORDER BY last_attempt_at DESC NULLS LAST
             LIMIT 8`,
            vals
          ),
        ]);

        const a = aggRes.rows[0] || {};
        const failedQueue = Number(a.failed_queue || 0);
        const recoverablePoolInr = failedQueue * ws.defaultFailedTicketInr;

        return {
          provider: {
            ...this.toPublicConfig(creds),
            connected: Boolean(remoteOv.connected),
            credits: remoteOv.analytics?.credits ?? null,
            phoneNumbers: remoteOv.phoneNumbers || [],
          },
          workspace: { companyCode: comp, categoryCode: cat, table: ws.journeysTable, ticketInr: ws.defaultFailedTicketInr },
          kpis: {
            totalJourneys: Number(a.total_journeys || 0),
            failedQueueCount: failedQueue,
            uncalledFailedCount: Number(a.uncalled_failed || 0),
            failedAttemptsSum: Number(a.failed_attempts_sum || 0),
            recoverablePoolInr,
            aiCallsPlaced: Number(a.ai_calls_placed || 0),
            outboundCalls: Number(a.outbound_calls || 0),
            inboundCalls: Number(a.inbound_calls || 0),
            avgDurationSec: Number(a.avg_duration_sec || 0),
            aiConnected: Number(a.ai_connected || 0),
            aiRecoveredCount: Number(a.ai_recovered_count || 0),
            aiRecoveredInr: Math.round(Number(a.ai_recovered_inr || 0)),
            waLinksSent: Number(a.wa_links_sent || 0),
            hotLeads: Number(a.hot_leads || 0),
            warmLeads: Number(a.warm_leads || 0),
            coldLeads: Number(a.cold_leads || 0),
            positiveSentiment: Number(a.positive_sentiment || 0),
            neutralSentiment: Number(a.neutral_sentiment || 0),
            negativeSentiment: Number(a.negative_sentiment || 0),
            capturedCount: Number(a.captured_count || 0),
            campaignsCount: Number(a.campaigns_count || 0),
            agentsCount: Number(a.agents_count || 0),
            kbCount: Number(a.kb_count || 0),
          },
          dailySeries: dailyRes.rows.map((r: any) => ({
            date: r.day_key,
            dayLabel: r.day_label,
            failedLeads: Number(r.failed_leads || 0),
            failedPoolInr: Math.round(Number(r.failed_pool_inr || 0)),
            aiCalls: Number(r.ai_calls || 0),
            outboundCalls: Number(r.outbound_calls || 0),
            inboundCalls: Number(r.inbound_calls || 0),
            aiRecoveredInr: Math.round(Number(r.ai_recovered_inr || 0)),
          })),
          failureReasons: reasonsRes.rows.map((r: any) => ({
            reason: r.reason,
            count: Number(r.cnt || 0),
            poolInr: Number(r.cnt || 0) * ws.defaultFailedTicketInr,
          })),
          topFailedQueue: queueRes.rows,
        };
      },
      AI_VOICE_SWR_OPTIONS
    );
  }

  /**
   * Read-only Paginated Customer Journeys for AI CRM & 4-Step Customer Picker
   */
  async listWorkspaceCrmJourneys(opts: {
    companyCode?: string;
    categoryCode?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
    search?: string;
    filter?: 'ALL' | 'FAILED_UNCALLED' | 'AI_CALLED' | 'AI_LINK_SENT' | 'AI_RECOVERED' | 'CAPTURED';
    sentimentFilter?: string;
    metaOnly?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(opts.companyCode, opts.categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const page = Math.max(1, Number(opts.page || 1));
    const limit = Math.min(100, Math.max(5, Number(opts.limit || 10)));
    const offset = (page - 1) * limit;

    const { whereSql, vals } = this.buildDateFilter(opts.startDate, opts.endDate);
    const extraConds: string[] = [];

    if (opts.filter === 'FAILED_UNCALLED') {
      extraConds.push(`final_status = 'FAILED' AND (ai_call_status IS NULL OR ai_call_status = 'NOT_CALLED')`);
    } else if (opts.filter === 'AI_CALLED') {
      extraConds.push(`ai_call_attempts > 0`);
    } else if (opts.filter === 'AI_LINK_SENT') {
      extraConds.push(`ai_recovery_link_sent = TRUE`);
    } else if (opts.filter === 'AI_RECOVERED') {
      extraConds.push(`ai_call_status = 'RECOVERED_BY_AI'`);
    } else if (opts.filter === 'CAPTURED') {
      extraConds.push(`final_status = 'CAPTURED'`);
    }

    if (opts.sentimentFilter && opts.sentimentFilter !== 'ALL') {
      const sf = opts.sentimentFilter.toUpperCase();
      if (sf === 'HOT' || sf === 'WARM' || sf === 'COLD') {
        vals.push(sf.toLowerCase());
        extraConds.push(`lower(coalesce(ai_lead_category, '')) = $${vals.length}`);
      } else {
        vals.push(sf.toLowerCase());
        extraConds.push(`lower(coalesce(ai_sentiment, '')) = $${vals.length}`);
      }
    }

    if (opts.metaOnly) {
      extraConds.push(`meta_campaign_name IS NOT NULL AND trim(meta_campaign_name) <> ''`);
    }

    if (opts.search && opts.search.trim()) {
      vals.push(`%${opts.search.trim()}%`);
      const idx = vals.length;
      extraConds.push(
        `(coalesce(customer_name,'') ILIKE $${idx} OR coalesce(phone_number,'') ILIKE $${idx} OR coalesce(email_id,'') ILIKE $${idx} OR coalesce(meta_campaign_name,'') ILIKE $${idx} OR coalesce(ai_call_summary,'') ILIKE $${idx} OR coalesce(last_failure_reason,'') ILIKE $${idx})`
      );
    }

    const fullWhere = extraConds.length ? `${whereSql} AND ${extraConds.join(' AND ')}` : whereSql;

    const [countRes, rowsRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM ${ws.journeysTable} ${fullWhere}`, vals),
      pool.query(
        `SELECT * FROM ${ws.journeysTable} ${fullWhere}
         ORDER BY last_attempt_at DESC NULLS LAST
         LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
        [...vals, limit, offset]
      ),
    ]);

    const total = Number(countRes.rows[0]?.total || 0);
    return {
      data: rowsRes.rows,
      ticketInr: ws.defaultFailedTicketInr,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  // Merges SWR-cached AiTeleMate agents + local custom workspace agents seamlessly (<15ms after warm)
  async listAgents(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    return swrCache.getOrRevalidate(
      `aiVoice:agents:${comp}:${cat}`,
      async () => {
        const creds = await this.resolveCredentials(comp, cat);
        const [remoteAgents, localRes] = await Promise.all([
          this.getCachedRemoteAgents(creds),
          pool.query(
            `SELECT * FROM ai_voice_local_agents WHERE company_code = $1 AND category_code = $2 ORDER BY created_at DESC`,
            [comp, cat]
          ),
        ]);

        const localMap = new Map<string, any>();
        for (const row of localRes.rows) localMap.set(String(row.id), row);

        const seen = new Set<string>();
        const combined: any[] = [];
        for (const r of remoteAgents) {
          if (!r?.id || seen.has(r.id)) continue;
          seen.add(r.id);
          const localRow = localMap.get(String(r.id));
          combined.push({
            id: r.id,
            name: localRow?.name || r.name,
            callType: localRow?.call_type || r.callType || 'outbound',
            useCase: localRow?.use_case || r.useCase || 'AiTeleMate Agent',
            prompt: localRow?.prompt || r.prompt || '',
            voiceLabel: r.voiceLabel || localRow?.voice_label || 'AiTeleMate Live',
            ttsVoice: localRow?.config_json?.ttsVoice || r.ttsVoice || null,
            ttsLanguage: localRow?.config_json?.ttsLanguage || r.ttsLanguage || 'hi-IN',
            status: r.status || 'active',
            source: 'AITELEMATE',
            origin: localRow ? 'LEADPULSE' : 'AITELEMATE',
            createdAt: localRow?.created_at || r.createdAt,
          });
        }
        for (const r of localRes.rows) {
          if (seen.has(r.id)) continue;
          seen.add(r.id);
          combined.push({
            id: r.id,
            name: r.name,
            callType: r.call_type,
            useCase: r.use_case,
            prompt: r.prompt,
            voiceLabel: r.voice_label,
            ttsVoice: r.config_json?.ttsVoice || null,
            ttsLanguage: r.config_json?.ttsLanguage || 'hi-IN',
            configJson: r.config_json || null,
            status: r.status,
            source: 'LOCAL',
            origin: 'LEADPULSE',
            createdAt: r.created_at,
          });
        }
        return combined;
      },
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  async getAgentOptions(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    return swrCache.getOrRevalidate(
      `aiVoice:agentOptions:${comp}:${cat}`,
      async () => {
        const creds = await this.resolveCredentials(comp, cat);
        const adapter = getAdapterForProvider(creds.providerId);
        const [tools, knowledgeDocs, overview] = await Promise.all([
          adapter.listTools ? adapter.listTools(creds).catch(() => []) : Promise.resolve([]),
          this.listKnowledgeBase(comp, cat).catch(() => []),
          this.getCachedRemoteOverview(creds),
        ]);
        return {
          tools,
          knowledgeDocs,
          phoneNumbers: overview?.phoneNumbers || [],
          voices: [
            { id: 'aayan_hi_conversational', label: 'Aayan', lang: 'hi-IN' },
            { id: 'aditya_hi_conversational', label: 'Aditya', lang: 'hi-IN' },
            { id: 'amelia_en_conversational', label: 'Amelia', lang: 'en-IN' },
            { id: 'amit_hi_conversational', label: 'Amit', lang: 'hi-IN' },
            { id: 'anand_hi_conversational', label: 'Anand', lang: 'hi-IN' },
            { id: 'arnab_bn_conversational', label: 'Arnab', lang: 'bn-IN' },
            { id: 'ashutosh_hi_conversational', label: 'Ashutosh', lang: 'hi-IN' },
            { id: 'bhavik_gu_conversational', label: 'Bhavik', lang: 'gu-IN' },
            { id: 'chaitra_kn_conversational', label: 'Chaitra', lang: 'kn-IN' },
            { id: 'chetan_hi_conversational', label: 'Chetan', lang: 'hi-IN' },
            { id: 'dev_hi_conversational', label: 'Dev', lang: 'hi-IN' },
            { id: 'deven_mr_conversational', label: 'Deven', lang: 'mr-IN' },
            { id: 'ishita_mr_conversational', label: 'Ishita', lang: 'hi-IN' },
            { id: 'kabir_hi_conversational', label: 'Kabir', lang: 'hi-IN' },
            { id: 'kavitha_te_conversational', label: 'Kavitha', lang: 'te-IN' },
            { id: 'kavya_hi_conversational', label: 'Kavya', lang: 'hi-IN' },
            { id: 'manan_hi_conversational', label: 'Manan', lang: 'hi-IN' },
            { id: 'mani_te_conversational', label: 'Mani', lang: 'te-IN' },
            { id: 'mohit_hi_conversational', label: 'Mohit', lang: 'hi-IN' },
            { id: 'nilesh_hi_conversational', label: 'Nilesh', lang: 'hi-IN' },
            { id: 'pooja_hi_conversational', label: 'Pooja', lang: 'hi-IN' },
            { id: 'rahul_hi_conversational', label: 'Rahul', lang: 'hi-IN' },
            { id: 'ritu_hi_conversational', label: 'Ritu', lang: 'hi-IN' },
            { id: 'roopa_hi_conversational', label: 'Roopa', lang: 'hi-IN' },
            { id: 'sarika_hi_conversational', label: 'Sarika', lang: 'hi-IN' },
            { id: 'shreya_hi_conversational', label: 'Shreya', lang: 'hi-IN' },
            { id: 'simran_pa_conversational', label: 'Simran', lang: 'pa-IN' },
            { id: 'sophia_en_conversational', label: 'Sophia', lang: 'en-IN' },
            { id: 'sumit_hi_conversational', label: 'Sumit', lang: 'hi-IN' },
            { id: 'tarun_hi_conversational', label: 'Tarun', lang: 'hi-IN' },
            { id: 'zarina_hi_conversational', label: 'Zarina', lang: 'hi-IN' },
          ],
          languages: [
            { code: 'hi-IN', label: 'Hindi' },
            { code: 'en-IN', label: 'English' },
            { code: 'pa-IN', label: 'Punjabi' },
            { code: 'bn-IN', label: 'Bangla' },
            { code: 'gu-IN', label: 'Gujarati' },
            { code: 'kn-IN', label: 'Kannada' },
            { code: 'mr-IN', label: 'Marathi' },
            { code: 'te-IN', label: 'Telugu' },
          ],
          callTypes: [
            { value: 'outbound', label: 'Outbound Calling Agent' },
            { value: 'inbound', label: 'Inbound Support Agent' },
          ],
          useCases: [
            'Failed Checkout Recovery',
            'Promotional / Recovery Call',
            'Payment Recovery & Upsell',
            'Customer Support',
            'Lead Qualification',
            'Appointment Booking',
          ],
        };
      },
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  async getAgentDetail(companyCode: string | undefined, categoryCode: string | undefined, agentId: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    return swrCache.getOrRevalidate(
      `aiVoice:agentDetail:${comp}:${cat}:${agentId}`,
      async () => {
        const creds = await this.resolveCredentials(comp, cat);
        const adapter = getAdapterForProvider(creds.providerId);
        const [remote, localRes] = await Promise.all([
          adapter.getAgentDetail ? adapter.getAgentDetail(creds, agentId).catch(() => null) : Promise.resolve(null),
          pool.query(`SELECT * FROM ai_voice_local_agents WHERE id = $1 LIMIT 1`, [agentId]),
        ]);
        const local = localRes.rows[0] || null;
        const cfg = local?.config_json || {};
        if (remote) {
          return {
            ...remote,
            stages: remote.stages?.length ? remote.stages : cfg.stages || [],
            nodes: remote.nodes?.length ? remote.nodes : cfg.workflowNodes || [],
            edges: remote.edges?.length ? remote.edges : cfg.workflowEdges || [],
            toolUuids: remote.toolUuids?.length ? remote.toolUuids : cfg.toolUuids || [],
            documentUuids: remote.documentUuids?.length ? remote.documentUuids : cfg.documentUuids || [],
            source: 'AITELEMATE',
            origin: local ? 'LEADPULSE' : 'AITELEMATE',
          };
        }
        if (local) {
          return {
            id: local.id,
            name: local.name,
            callType: local.call_type || 'outbound',
            useCase: local.use_case || 'Customer Support',
            prompt: local.prompt || '',
            activityDescription: cfg.activityDescription || local.prompt || '',
            globalPrompt: cfg.globalPrompt || '',
            greetingType: cfg.greetingType || 'text',
            greeting: cfg.greeting || '',
            allowInterrupt: cfg.allowInterrupt !== false,
            delayedStart: Boolean(cfg.delayedStart),
            delayedStartDuration: Number(cfg.delayedStartDuration || 2),
            endCallPrompt: cfg.endCallPrompt || '',
            ttsVoice: cfg.ttsVoice || 'aditya_hi_conversational',
            ttsLanguage: cfg.ttsLanguage || 'hi-IN',
            ttsSpeed: cfg.ttsSpeed || '1',
            maxCallDuration: Number(cfg.maxCallDuration || 300),
            voicemailDetection: Boolean(cfg.voicemailDetection),
            ambientNoiseEnabled: Boolean(cfg.ambientNoiseEnabled),
            appointmentBooking: Boolean(cfg.appointmentBooking),
            transferPhoneNumber: cfg.transferPhoneNumber || '',
            businessPolicy: cfg.businessPolicy || '',
            toolUuids: Array.isArray(cfg.toolUuids) ? cfg.toolUuids : [],
            documentUuids: Array.isArray(cfg.documentUuids) ? cfg.documentUuids : [],
            stages: Array.isArray(cfg.stages) ? cfg.stages : [],
            nodes: Array.isArray(cfg.workflowNodes) ? cfg.workflowNodes : [],
            edges: Array.isArray(cfg.workflowEdges) ? cfg.workflowEdges : [],
            source: 'LOCAL',
            origin: 'LEADPULSE',
          };
        }
        return null;
      },
      AI_VOICE_SWR_OPTIONS
    );
  }

  async saveAgent(companyCode: string | undefined, categoryCode: string | undefined, input: AgentFullConfigInput) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const creds = await this.resolveCredentials(comp, cat);
    const remoteRes = await getAdapterForProvider(creds.providerId)
      .saveAgent(creds, input)
      .catch((e) => ({ ok: false, error: e?.message } as any));

    const resolvedId = remoteRes?.ok && remoteRes?.agent?.id ? String(remoteRes.agent.id) : input.id || `agent-${crypto.randomUUID().slice(0, 8)}`;
    const configJson = {
      activityDescription: input.activityDescription || input.prompt,
      globalPrompt: input.globalPrompt || '',
      ttsVoice: input.ttsVoice || 'ishita_mr_conversational',
      ttsLanguage: input.ttsLanguage || 'hi-IN',
      ttsSpeed: input.ttsSpeed || '1',
      maxCallDuration: Number(input.maxCallDuration || 300),
      voicemailDetection: Boolean(input.voicemailDetection),
      ambientNoiseEnabled: Boolean(input.ambientNoiseEnabled),
      greetingType: input.greetingType || 'text',
      greeting: input.greeting || '',
      allowInterrupt: input.allowInterrupt !== false,
      delayedStart: Boolean(input.delayedStart),
      delayedStartDuration: Number(input.delayedStartDuration || 2),
      endCallPrompt: input.endCallPrompt || '',
      businessPolicy: input.businessPolicy || '',
      appointmentBooking: Boolean(input.appointmentBooking),
      transferPhoneNumber: input.transferPhoneNumber || null,
      toolUuids: input.toolUuids || [],
      documentUuids: input.documentUuids || [],
      stages: input.stages || [],
      workflowNodes: input.workflowNodes || remoteRes?.agent?.nodes || [],
      workflowEdges: input.workflowEdges || remoteRes?.agent?.edges || [],
    };
    await pool.query(
      `INSERT INTO ai_voice_local_agents (id, company_code, category_code, name, call_type, use_case, prompt, voice_label, config_json, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         call_type = EXCLUDED.call_type,
         use_case = EXCLUDED.use_case,
         prompt = EXCLUDED.prompt,
         voice_label = EXCLUDED.voice_label,
         config_json = EXCLUDED.config_json,
         updated_at = NOW()`,
      [
        resolvedId,
        comp,
        cat,
        input.name,
        input.callType || 'outbound',
        input.useCase || 'Campaign Call Agent',
        input.prompt,
        input.ttsVoice || 'aditya_hi_conversational',
        JSON.stringify(configJson),
      ]
    );
    swrCache.invalidatePrefix('aiVoice:agents:');
    swrCache.invalidatePrefix('aiVoice:remoteAgents:');
    swrCache.invalidatePrefix('aiVoice:agentDetail:');
    swrCache.invalidatePrefix('aiVoice:overview:');
    return {
      ok: true,
      id: resolvedId,
      agent: remoteRes?.agent || { id: resolvedId, ...input, nodes: configJson.workflowNodes, edges: configJson.workflowEdges },
      syncedToProvider: Boolean(remoteRes?.ok),
      providerError: remoteRes?.error || null,
    };
  }

  async deleteAgent(companyCode: string | undefined, categoryCode: string | undefined, agentId: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const creds = await this.resolveCredentials(comp, cat);
    const adapter = getAdapterForProvider(creds.providerId);
    if (adapter.deleteAgent) {
      await adapter.deleteAgent(creds, agentId).catch(() => null);
    }
    await pool.query(`DELETE FROM ai_voice_local_agents WHERE id = $1`, [agentId]);
    swrCache.invalidatePrefix('aiVoice:agents:');
    swrCache.invalidatePrefix('aiVoice:remoteAgents:');
    swrCache.invalidatePrefix('aiVoice:agentDetail:');
    return { ok: true };
  }

  async previewCampaignAudience(opts: {
    companyCode?: string;
    categoryCode?: string;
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
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(opts.companyCode, opts.categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const { whereSql, vals } = this.buildDateFilter(opts.startDate, opts.endDate);
    const conds: string[] = [`phone_number IS NOT NULL`, `trim(phone_number) <> ''`];

    const pushVal = (v: any) => {
      vals.push(v);
      return `$${vals.length}`;
    };
    const splitCsv = (raw?: string) =>
      raw && raw !== 'ALL' ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];

    if (opts.finalStatus && opts.finalStatus !== 'ALL') {
      const fs = splitCsv(opts.finalStatus).map((s) => s.toUpperCase());
      if (fs.length) conds.push(`final_status = ANY(${pushVal(fs)}::text[])`);
    }

    const ups = splitCsv(opts.upgradeStatus);
    if (ups.length) {
      if (ups.includes('ANY_UPGRADE')) {
        conds.push(`upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED')`);
      } else {
        conds.push(`upgrade_status = ANY(${pushVal(ups)}::text[])`);
      }
    }

    const funnels = splitCsv(opts.landingFunnel);
    if (funnels.length) {
      conds.push(`landing_funnel = ANY(${pushVal(funnels)}::text[])`);
    }

    const langs = splitCsv(opts.reportLanguage);
    if (langs.length) {
      conds.push(`report_language = ANY(${pushVal(langs)}::text[])`);
    }

    if (opts.metaAttribution === 'META_ONLY') {
      conds.push(`(meta_campaign_name IS NOT NULL AND trim(meta_campaign_name) <> '')`);
    } else if (opts.metaAttribution === 'NON_META_ONLY') {
      conds.push(`(meta_campaign_name IS NULL OR trim(meta_campaign_name) = '')`);
    }

    const camps = splitCsv(opts.metaCampaignId);
    if (camps.length) {
      conds.push(`(meta_campaign_id = ANY(${pushVal(camps)}::text[]) OR meta_campaign_name = ANY(${pushVal(camps)}::text[]))`);
    }

    if (opts.aiCallStatus && opts.aiCallStatus !== 'ALL') {
      if (opts.aiCallStatus === 'NOT_CALLED') {
        conds.push(`(ai_call_status IS NULL OR ai_call_status = 'NOT_CALLED')`);
      } else if (opts.aiCallStatus === 'CALLED_ANY') {
        conds.push(`ai_call_attempts > 0`);
      } else {
        const st = splitCsv(opts.aiCallStatus).map((s) => s.toUpperCase());
        if (st.length) conds.push(`ai_call_status = ANY(${pushVal(st)}::text[])`);
      }
    }

    // Amount check uses either captured revenue or last attempted amount in attempts_timeline
    const effectiveAmtExpr = `CASE WHEN coalesce(total_captured_revenue_inr, 0) > 0 THEN total_captured_revenue_inr ELSE coalesce((attempts_timeline->0->>'amountInr')::numeric, ${ws.defaultFailedTicketInr}) END`;
    if (typeof opts.minAmountInr === 'number' && opts.minAmountInr > 0) {
      conds.push(`${effectiveAmtExpr} >= ${pushVal(opts.minAmountInr)}`);
    }
    if (typeof opts.maxAmountInr === 'number' && opts.maxAmountInr > 0) {
      conds.push(`${effectiveAmtExpr} <= ${pushVal(opts.maxAmountInr)}`);
    }

    if (opts.search && opts.search.trim()) {
      const q = pushVal(`%${opts.search.trim()}%`);
      conds.push(`(coalesce(customer_name,'') ILIKE ${q} OR coalesce(phone_number,'') ILIKE ${q} OR coalesce(email_id,'') ILIKE ${q} OR coalesce(meta_campaign_name,'') ILIKE ${q} OR coalesce(landing_funnel,'') ILIKE ${q})`);
    }

    const fullWhere = `${whereSql} AND ${conds.join(' AND ')}`;
    const [aggRes, rowsRes, optsRes] = await Promise.all([
      pool.query(
        `SELECT
           count(*)::int AS total_matching,
           coalesce(sum(${effectiveAmtExpr}), 0)::numeric AS pool_inr,
           count(*) FILTER (WHERE meta_campaign_name IS NOT NULL AND trim(meta_campaign_name) <> '')::int AS meta_count,
           count(*) FILTER (WHERE meta_campaign_name IS NULL OR trim(meta_campaign_name) = '')::int AS non_meta_count
         FROM ${ws.journeysTable} ${fullWhere}`,
        vals
      ),
      pool.query(
        `SELECT id, customer_name, phone_number, email_id, landing_funnel, report_language, product_plan,
                final_status, upgrade_status, total_captured_revenue_inr, last_failure_reason,
                meta_campaign_id, meta_campaign_name, ai_call_status, ai_call_attempts, attempts_timeline,
                (${effectiveAmtExpr})::numeric AS effective_amount_inr, last_attempt_at
         FROM ${ws.journeysTable} ${fullWhere}
         ORDER BY last_attempt_at DESC NULLS LAST
         LIMIT 200`,
        vals
      ),
      pool.query(
        `SELECT
           array_remove(array_agg(DISTINCT landing_funnel), NULL) AS funnels,
           array_remove(array_agg(DISTINCT report_language), NULL) AS languages,
           array_remove(array_agg(DISTINCT meta_campaign_name), NULL) AS meta_campaigns
         FROM ${ws.journeysTable} WHERE is_internal_test = FALSE`
      ),
    ]);

    const ag = aggRes.rows[0] || {};
    const optRow = optsRes.rows[0] || {};
    return {
      totalMatching: Number(ag.total_matching || 0),
      poolInr: Math.round(Number(ag.pool_inr || 0)),
      metaCount: Number(ag.meta_count || 0),
      nonMetaCount: Number(ag.non_meta_count || 0),
      rows: rowsRes.rows,
      filterOptions: {
        funnels: (optRow.funnels || []).filter(Boolean),
        languages: (optRow.languages || []).filter(Boolean),
        metaCampaigns: (optRow.meta_campaigns || []).filter(Boolean),
      },
    };
  }

  async listCampaigns(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    return swrCache.getOrRevalidate(
      `aiVoice:campaigns:${comp}:${cat}`,
      async () => {
        const creds = await this.resolveCredentials(comp, cat);
        const [remoteCampaigns, ovData, localRes] = await Promise.all([
          this.getCachedRemoteCampaigns(creds),
          this.getCachedRemoteOverview(creds),
          pool.query(
            `SELECT * FROM ai_voice_local_campaigns WHERE company_code = $1 AND category_code = $2 ORDER BY created_at DESC LIMIT 60`,
            [comp, cat]
          ),
        ]);
        return {
          remote: remoteCampaigns,
          local: localRes.rows,
          phoneNumbers: ovData.phoneNumbers || [],
          credits: ovData.analytics?.credits ?? null,
          connected: Boolean(ovData.connected),
        };
      },
      AI_VOICE_SWR_OPTIONS
    );
  }

  async launchCampaign(input: {
    companyCode?: string;
    categoryCode?: string;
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
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const creds = await this.resolveCredentials(comp, cat);

    // Deduplicate contacts cleanly by last 10 digits
    const dedupedContacts: Array<{ name?: string; phone: string; email?: string; metadata?: Record<string, any> }> = [];
    const seenPhones = new Set<string>();
    const rawContacts: Array<{ name?: string; phone: string; email?: string; amountInr?: number; funnel?: string; plan?: string }> =
      input.contacts && input.contacts.length > 0
        ? input.contacts
        : (input.selectedPhones || []).map((p, idx) => ({ name: `Lead ${idx + 1}`, phone: p }));

    for (const c of rawContacts) {
      const digits = String(c.phone || '').replace(/\D/g, '').slice(-10);
      if (digits.length < 10 || seenPhones.has(digits)) continue;
      seenPhones.add(digits);
      dedupedContacts.push({
        name: c.name || 'Customer',
        phone: c.phone,
        email: c.email || '',
        metadata: {
          amount_inr: c.amountInr || ws.defaultFailedTicketInr,
          funnel: c.funnel || '',
          plan: c.plan || '',
          goal_type: input.goalType || 'PROMO_OFFER',
          whatsapp_link: input.whatsappLink || '',
        },
      });
    }

    if (dedupedContacts.length === 0) {
      return { ok: false, error: 'Select at least 1 valid 10-digit customer phone number first.' };
    }

    const launchNow = input.launchMode === 'LAUNCH_NOW' && input.confirmDial === true;
    const localId = crypto.randomUUID();

    if (!launchNow) {
      // Save STRICTLY as DRAFT — 0 calls dialed until user clicks Launch & Confirms inside Campaigns!
      await pool.query(
        `INSERT INTO ai_voice_local_campaigns
          (id, company_code, category_code, provider_id, name, goal_type, source_type, cohort_filter, target_filters_json, contacts_json, agent_id, agent_name, phone_number_id, caller_number, custom_prompt, whatsapp_link, total_contacts, dispatched_contacts, failed_contacts, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,0,0,'DRAFT')`,
        [
          localId,
          comp,
          cat,
          creds.providerId,
          input.name,
          input.goalType || 'PROMO_OFFER',
          input.sourceType,
          input.cohortFilter || null,
          JSON.stringify(input.targetFilters || {}),
          JSON.stringify(dedupedContacts),
          input.agentId,
          input.agentName || 'Selected Voice Agent',
          input.phoneNumberId || null,
          input.callerNumber || creds.defaultCallerNumber || '+919429391615',
          input.customPrompt || null,
          input.whatsappLink || null,
          dedupedContacts.length,
        ]
      );
      swrCache.invalidatePrefix('aiVoice:campaigns:');
      swrCache.invalidatePrefix('aiVoice:overview:');
      return {
        ok: true,
        draft: true,
        localCampaignId: localId,
        totalContacts: dedupedContacts.length,
        dispatchedCount: 0,
      };
    }

    // Explicitly confirmed LAUNCH_NOW inside Campaigns -> Enforce Outreach Safety Wall first!
    const guardRes = await outreachGuardService.filterContacts(dedupedContacts, {
      companyCode: comp,
      categoryCode: cat,
      sourceType: input.sourceType,
    });
    if (guardRes.allowed.length === 0) {
      return {
        ok: false,
        error: `Blocked by Outreach Wall (${guardRes.blocked.length} protected showcase/historical numbers skipped). Add specific live/test number(s) to Allowed Live Numbers in AI WhatsApp Mate -> WA Accounts.`,
      };
    }
    const allowedContacts = guardRes.allowed;

    // Register WhatsApp tool context & dial ONLY allowed contacts via AiTeleMate REST API
    for (const c of allowedContacts) {
      const d10 = String(c.phone || '').replace(/\D/g, '').slice(-10);
      if (d10.length >= 10) {
        campaignCallContextByPhone.set(d10, {
          customerName: c.name,
          whatsappLink: input.whatsappLink || 'https://report.globalinch.com/fb4/checkout',
          goalType: input.goalType || 'PROMO_OFFER',
          companyCode: comp,
          categoryCode: cat,
        });
      }
    }

    const result = await getAdapterForProvider(creds.providerId).createCampaign(creds, {
      name: input.name,
      agentId: input.agentId,
      phoneNumberId: input.phoneNumberId,
      telephonyConfigId: input.telephonyConfigId,
      customPrompt: input.customPrompt,
      contacts: allowedContacts,
    });

    const callIds: string[] = Array.isArray(result?.campaign?.callIds) ? result.campaign.callIds : [];
    const finalStatus =
      result.dispatchedCount > 0 ? (result.failedCount > 0 ? 'PARTIAL_RUNNING' : 'DISPATCHED') : 'FAILED';
    const errText = result.errors?.join(' | ') || null;

    await pool.query(
      `INSERT INTO ai_voice_local_campaigns
        (id, company_code, category_code, provider_id, name, goal_type, source_type, cohort_filter, target_filters_json, contacts_json, agent_id, agent_name, phone_number_id, caller_number, custom_prompt, whatsapp_link, total_contacts, dispatched_contacts, failed_contacts, call_ids_json, last_error, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
      [
        localId,
        comp,
        cat,
        creds.providerId,
        input.name,
        input.goalType || 'PROMO_OFFER',
        input.sourceType,
        input.cohortFilter || null,
        JSON.stringify(input.targetFilters || {}),
        JSON.stringify(allowedContacts),
        input.agentId,
        input.agentName || 'Selected Voice Agent',
        input.phoneNumberId || null,
        input.callerNumber || creds.defaultCallerNumber || '+919429391615',
        input.customPrompt || null,
        input.whatsappLink || null,
        allowedContacts.length,
        result.dispatchedCount,
        result.failedCount,
        JSON.stringify(callIds),
        errText,
        finalStatus,
      ]
    );

    // Tag ONLY the dialed customer journeys in PostgreSQL so AI Dashboard & AI CRM stay in sync
    const allowedLast10 = allowedContacts
      .map((c) => String(c.phone || '').replace(/\D/g, '').slice(-10))
      .filter((d) => d.length >= 10);
    if (ENABLE_REAL_JOURNEY_DB_MUTATION && result.dispatchedCount > 0 && allowedLast10.length > 0) {
      await pool.query(
        `UPDATE ${ws.journeysTable}
         SET ai_call_status = CASE WHEN ai_call_status = 'RECOVERED_BY_AI' THEN ai_call_status ELSE 'QUEUED' END,
             ai_call_attempts = coalesce(ai_call_attempts, 0) + 1,
             ai_last_called_at = NOW(),
             ai_call_provider = $2
         WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = ANY($1::text[])`,
        [allowedLast10, creds.providerId]
      ).catch(() => null);
    }

    swrCache.invalidatePrefix('aiVoice:campaigns:');
    swrCache.invalidatePrefix('aiVoice:overview:');
    swrCache.invalidatePrefix('aiVoice:remoteCalls:');

    return {
      ok: result.dispatchedCount > 0,
      simulated: creds.providerId === 'MOCK_DUMMY',
      localCampaignId: localId,
      totalContacts: allowedContacts.length,
      blockedByWall: guardRes.blocked.length,
      dispatchedCount: result.dispatchedCount,
      failedCount: result.failedCount,
      callIds,
      error: errText || undefined,
    };
  }

  /**
   * One-shot auto-call for a newly created live row (or allowed test number).
   * Respects the Outreach Wall & never calls the same row twice.
   */
  async triggerSingleAutoCallForNewRow(input: {
    phone: string;
    customerName?: string;
    amountInr?: number;
    companyCode?: string;
    categoryCode?: string;
    rowTimestamp?: Date | string | null;
    allowRetry?: boolean;
    managedByNoPayment?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const d10 = normalizePhone10(input.phone);
    if (d10.length < 10) return { ok: false, reason: 'invalid_phone' };

    const verdict = await outreachGuardService.isPhoneAllowed({
      phone: d10,
      companyCode: comp,
      categoryCode: cat,
      rowTimestamp: input.rowTimestamp || new Date(),
      sourceType: 'AUTO',
    });
    if (!verdict.allowed) {
      return { ok: false, reason: verdict.reason, blocked: true };
    }

    const exec = await outreachGuardService.ensureExecutionRecord({
      phone: d10,
      companyCode: comp,
      categoryCode: cat,
      customerName: input.customerName || 'Customer',
      amountInr: input.amountInr || 0,
    });
    if (exec && (Number(exec.call_attempts || 0) >= 2 || exec.completed_at)) {
      return { ok: false, skipped: 'max_2_calls_reached' };
    }
    if (exec && exec.call_status === 'DISPATCHED' && !input.allowRetry) {
      return { ok: false, skipped: 'already_called_once' };
    }

    const guardCfg = await outreachGuardService.getConfig();
    if (!guardCfg.autoCallNewRows) {
      await outreachGuardService.markCallDispatched({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        status: 'SKIPPED',
        error: 'Auto-call disabled in Outreach Wall settings',
      });
      return { ok: false, skipped: 'auto_call_disabled' };
    }

    const creds = await this.resolveCredentials(comp, cat);
    if (!ENABLE_REAL_VOICE_API || creds.providerId === 'MOCK_DUMMY' || !creds.apiKey) {
      await outreachGuardService.markCallDispatched({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        status: 'SKIPPED',
        error: 'Live Voice API not configured — queued for AI WhatsApp Mate',
      });
      return { ok: false, skipped: 'voice_api_unconfigured' };
    }

    const [agents, ovData] = await Promise.all([
      this.listAgents(comp, cat),
      this.getCachedRemoteOverview(creds),
    ]);
    const catHint = cat === 'PALMISTRY' ? 'palm' : cat === 'ASTROLOGY' ? 'kundali' : cat === 'ASTROSHI' ? 'astroshi' : cat.toLowerCase();
    const remoteOutbound = agents.find((a: any) => a.source !== 'LOCAL' && String(a.callType || '').toLowerCase() === 'outbound')
      || agents.find((a: any) => String(a.callType || '').toLowerCase() === 'outbound')
      || agents[0];
    const catAgent = agents.find((a: any) => String(a.name || '').toLowerCase().includes(catHint) || String(a.prompt || '').toLowerCase().includes(catHint));
    const outboundAgent = (catAgent && catAgent.source !== 'LOCAL') ? catAgent : remoteOutbound;
    const catCustomPrompt =
      comp === 'GLOBALINCH' && cat === 'PALMISTRY'
        ? `You are calling on behalf of GlobalInch AI Palmistry regarding their ₹999 AI Palm Reading & Destiny Blueprint (22-page Hast-Rekha PDF report). Speak politely in Hinglish/English, ask if they faced any issue completing their Palmistry order, and NEVER mention Vastu or Vastu Wheel. Offer to send the Palmistry checkout link on WhatsApp if they agree.`
        : catAgent?.prompt || undefined;
    if (!outboundAgent?.id) {
      await outreachGuardService.markCallDispatched({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        status: 'FAILED',
        error: 'No AI Voice agent configured in this workspace',
      });
      return { ok: false, error: 'No AI Voice agent found' };
    }

    const phoneObj = Array.isArray(ovData.phoneNumbers) ? ovData.phoneNumbers[0] : null;
    const e164 = `+91${d10}`;
    const catCheckoutLink =
      comp === 'GLOBALINCH' && cat === 'PALMISTRY'
        ? `${(env.FRONTEND_PUBLIC_URL || 'https://lead-dddddd-r7ek.vercel.app').replace(/\/+$/, '')}/palmistry`
        : comp === 'VASTU_SHIKHAR'
          ? 'https://vastushikhar.com/checkout'
          : comp === 'MANGO_TREE'
            ? 'https://mangotreetech.com/astroshi'
            : 'https://report.globalinch.com/fb4/checkout';
    const catBrandName =
      comp === 'GLOBALINCH' && cat === 'PALMISTRY'
        ? 'GlobalInch AI Palmistry'
        : comp === 'VASTU_SHIKHAR'
          ? `Vastu Shikhar ${cat}`
          : comp === 'MANGO_TREE'
            ? 'Astroshi by Mango Tree'
            : 'GlobalInch Vastu Wheel';
    const catProductName =
      comp === 'GLOBALINCH' && cat === 'PALMISTRY'
        ? 'AI Palm Reading & Destiny Blueprint'
        : comp === 'VASTU_SHIKHAR'
          ? `${cat} Consultation / Report`
          : comp === 'MANGO_TREE'
            ? 'Astroshi Spiritual Guidance'
            : '16-Zone Vastu Wheel Report';
    campaignCallContextByPhone.set(d10, {
      customerName: input.customerName || 'Customer',
      whatsappLink: catCheckoutLink,
      goalType: 'PAYMENT_RECOVERY',
      companyCode: comp,
      categoryCode: cat,
    });

    try {
      const res = await getAdapterForProvider(creds.providerId).createCampaign(creds, {
        name: `Live Lead Auto-Call · ${comp} ${cat} · ${d10}`,
        agentId: outboundAgent.id,
        phoneNumberId: phoneObj?.id || undefined,
        telephonyConfigId: phoneObj?.phoneConfigId || undefined,
        customPrompt: catCustomPrompt,
        contacts: [
          {
            name: input.customerName || 'Customer',
            phone: e164,
            metadata: {
              amount_inr: input.amountInr || 999,
              company_code: comp,
              category_code: cat,
              brand_name: catBrandName,
              product_plan: catProductName,
              whatsapp_link: catCheckoutLink,
              is_no_payment: Boolean(input.managedByNoPayment),
              goal_type: 'PAYMENT_RECOVERY',
            },
          },
        ],
      });
      const callId = Array.isArray(res?.campaign?.callIds) ? res.campaign.callIds[0] || null : null;
      await outreachGuardService.markCallDispatched({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        callId,
        status: res.dispatchedCount > 0 ? 'DISPATCHED' : 'FAILED',
        error: res.errors?.join(' | ') || null,
      });
      if (input.managedByNoPayment) {
        await pool
          .query(
            `UPDATE ai_outreach_executions SET wa_status = 'MANAGED_BY_NO_PAYMENT', updated_at = NOW()
             WHERE phone_key = $1 AND company_code = $2 AND category_code = $3`,
            [d10, comp, cat]
          )
          .catch(() => null);
      }
      return { ok: res.dispatchedCount > 0, callId, dispatchedCount: res.dispatchedCount };
    } catch (err: any) {
      await outreachGuardService.markCallDispatched({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        status: 'FAILED',
        error: err?.message || 'Auto-call dispatch error',
      });
      return { ok: false, error: err?.message || 'Auto-call dispatch error' };
    }
  }

  async checkLatestRemoteCallState(opts: { phone: string; callId?: string | null; companyCode?: string; categoryCode?: string }): Promise<'CONNECTED' | 'NO_ANSWER' | 'PENDING'> {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(opts.companyCode, opts.categoryCode);
    const creds = await this.resolveCredentials(comp, cat);
    const d10 = normalizePhone10(opts.phone);
    if (!creds.apiKey || creds.providerId === 'MOCK_DUMMY' || d10.length < 10) return 'NO_ANSWER';

    try {
      const adapter = getAdapterForProvider(creds.providerId);
      if (opts.callId && adapter.getCallDetail) {
        const detail = await adapter.getCallDetail(creds, opts.callId).catch(() => null);
        if (detail) {
          const st = String(detail.status || '').toLowerCase();
          const dur = Number(detail.durationSec || 0);
          if (st === 'success' || st === 'completed' || dur > 8) return 'CONNECTED';
          if (['failed', 'no_answer', 'busy', 'cancelled', 'unanswered'].includes(st)) return 'NO_ANSWER';
        }
      }
      const calls = await adapter.listCalls(creds, 40).catch(() => []);
      const match = calls.find((c: any) => normalizePhone10(c.toNumber || c.fromNumber) === d10);
      if (match) {
        const st = String(match.status || '').toLowerCase();
        const dur = Number(match.durationSec || 0);
        if (st === 'success' || st === 'completed' || dur > 8) return 'CONNECTED';
        if (['failed', 'no_answer', 'busy', 'cancelled', 'unanswered'].includes(st)) return 'NO_ANSWER';
      }
    } catch {
      // treat network error as pending/retry-safe
    }
    return 'PENDING';
  }

  async launchDraftCampaign(campaignId: string, companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const { rows } = await pool.query(
      `SELECT * FROM ai_voice_local_campaigns WHERE id = $1 AND company_code = $2 AND category_code = $3 LIMIT 1`,
      [campaignId, comp, cat]
    );
    const draft = rows[0];
    if (!draft) return { ok: false, error: 'Campaign draft not found' };
    const contacts = Array.isArray(draft.contacts_json) ? draft.contacts_json : [];
    const launchRes = await this.launchCampaign({
      companyCode: comp,
      categoryCode: cat,
      name: draft.name,
      goalType: draft.goal_type,
      agentId: draft.agent_id,
      agentName: draft.agent_name,
      phoneNumberId: draft.phone_number_id || undefined,
      callerNumber: draft.caller_number || undefined,
      customPrompt: draft.custom_prompt || undefined,
      whatsappLink: draft.whatsapp_link || undefined,
      sourceType: draft.source_type || 'COHORT',
      cohortFilter: draft.cohort_filter || undefined,
      targetFilters: draft.target_filters_json || {},
      contacts,
      launchMode: 'LAUNCH_NOW',
      confirmDial: true,
    });
    if (launchRes.ok) {
      await pool.query(`DELETE FROM ai_voice_local_campaigns WHERE id = $1`, [campaignId]).catch(() => null);
    }
    return launchRes;
  }

  async deleteCampaign(campaignId: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_voice_local_campaigns WHERE id = $1`, [campaignId]);
    swrCache.invalidatePrefix('aiVoice:campaigns:');
    swrCache.invalidatePrefix('aiVoice:overview:');
    return { ok: true };
  }

  async listKnowledgeBase(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    return swrCache.getOrRevalidate(
      `aiVoice:kb:${comp}:${cat}`,
      async () => {
        const creds = await this.resolveCredentials(comp, cat);
        const [remoteDocs, localRes] = await Promise.all([
          this.getCachedRemoteKb(creds),
          pool.query(
            `SELECT * FROM ai_voice_local_kb WHERE company_code = $1 AND category_code = $2 ORDER BY created_at DESC`,
            [comp, cat]
          ),
        ]);
        const seen = new Set<string>();
        const combined: any[] = [];
        for (const d of remoteDocs) {
          if (!d?.id || seen.has(d.id)) continue;
          seen.add(d.id);
          combined.push({ ...d, source: 'AITELEMATE' });
        }
        for (const r of localRes.rows) {
          if (seen.has(r.id)) continue;
          seen.add(r.id);
          combined.push({
            id: r.id,
            name: r.title,
            sourceUrl: r.source_url,
            content: r.content,
            status: r.status,
            vectorChunks: Number(r.chunks_count || 1),
            source: 'LOCAL',
            createdAt: r.created_at,
          });
        }
        return combined;
      },
      AI_VOICE_SLOW_SWR_OPTIONS
    );
  }

  async addKnowledge(
    companyCode: string | undefined,
    categoryCode: string | undefined,
    input: { title: string; content?: string; url?: string }
  ) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const creds = await this.resolveCredentials(comp, cat);
    const remoteRes = await getAdapterForProvider(creds.providerId)
      .addKnowledgeText(creds, input)
      .catch(() => ({ ok: false } as any));
    const id = remoteRes?.ok && remoteRes?.doc?.id ? String(remoteRes.doc.id) : `kb-${crypto.randomUUID().slice(0, 8)}`;
    const chunks = Math.max(1, Math.ceil((input.content?.length || 120) / 300));
    await pool.query(
      `INSERT INTO ai_voice_local_kb (id, company_code, category_code, title, source_url, content, chunks_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [id, comp, cat, input.title, input.url || null, input.content || null, chunks]
    );
    swrCache.invalidatePrefix('aiVoice:kb:');
    swrCache.invalidatePrefix('aiVoice:remoteKb:');
    swrCache.invalidatePrefix('aiVoice:overview:');
    return { ok: true, id, syncedToProvider: Boolean(remoteRes?.ok) };
  }

  async triggerDirectCall(input: { companyCode?: string; categoryCode?: string; phone: string; agentId: string; customerName?: string }) {
    // Direct single-number dialing outside Campaigns stays intentionally blocked by policy
    return {
      ok: false,
      error: 'Direct ad-hoc calling is blocked. Create & confirm a Campaign inside AI Voice -> Campaigns to dial customers.',
    };
  }

  async syncCallsToWorkspaceJourneys(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const creds = await this.resolveCredentials(comp, cat);
    if (!ENABLE_REAL_JOURNEY_DB_MUTATION) {
      return {
        scannedCalls: 0,
        matchedJourneys: 0,
        updatedJourneys: 0,
        journeysTable: `${ws.journeysTable} (Protected — Safe Mode)`,
      };
    }

    const calls = await this.getCachedRemoteCalls(creds);
    const groupedByPhone = new Map<string, typeof calls>();
    for (const c of calls) {
      const targetPhone = c.direction === 'inbound' ? c.fromNumber : c.toNumber;
      const d10 = String(targetPhone || '').replace(/\D/g, '').slice(-10);
      if (d10.length < 10) continue;
      const arr = groupedByPhone.get(d10) || [];
      arr.push(c);
      groupedByPhone.set(d10, arr);
    }

    let matchedJourneys = 0;
    let updatedJourneys = 0;

    for (const [d10, phoneCalls] of groupedByPhone.entries()) {
      const sorted = [...phoneCalls].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      const latest = sorted[0];
      const recordingsCount = sorted.filter((x) => Boolean(x.recordingUrl)).length;
      const bestSummary = sorted.find((x) => x.aiSummary)?.aiSummary || null;
      const bestRec = sorted.find((x) => x.recordingUrl)?.recordingUrl || null;
      const bestSentiment = sorted.find((x) => x.sentiment)?.sentiment || null;
      const bestClass = sorted.find((x) => x.classification)?.classification || null;
      const bestDisp = sorted.find((x) => x.disposition)?.disposition || latest?.status || null;
      const maxDur = Math.max(0, ...sorted.map((x) => Math.round(Number(x.durationSec || 0))));

      const mappedStatus =
        latest?.direction === 'inbound'
          ? 'INBOUND'
          : latest?.status === 'success' || maxDur > 10
            ? 'CONNECTED'
            : latest?.status === 'failed' || latest?.status === 'no_answer'
              ? 'NO_ANSWER'
              : 'QUEUED';

      const upd = await pool.query(
        `UPDATE ${ws.journeysTable}
         SET ai_call_status = CASE WHEN ai_call_status = 'RECOVERED_BY_AI' THEN 'RECOVERED_BY_AI' ELSE $2 END,
             ai_call_attempts = GREATEST(coalesce(ai_call_attempts, 0), $3),
             ai_call_duration_sec = GREATEST(coalesce(ai_call_duration_sec, 0), $4),
             ai_call_outcome = coalesce($5, ai_call_outcome),
             ai_call_summary = coalesce($6, ai_call_summary),
             ai_call_recording_url = coalesce($7, ai_call_recording_url),
             ai_sentiment = coalesce($8, ai_sentiment),
             ai_lead_category = coalesce($9, ai_lead_category),
             ai_last_called_at = GREATEST(coalesce(ai_last_called_at, to_timestamp(0)), coalesce($10::timestamptz, NOW())),
             ai_call_provider = $11,
             ai_recordings_count = GREATEST(coalesce(ai_recordings_count, 0), $12)
         WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
         RETURNING id`,
        [
          d10,
          mappedStatus,
          sorted.length,
          maxDur,
          bestDisp,
          bestSummary,
          bestRec,
          bestSentiment,
          bestClass,
          latest?.createdAt || null,
          creds.providerId,
          recordingsCount,
        ]
      );
      if (upd.rowCount && upd.rowCount > 0) {
        matchedJourneys += upd.rowCount;
        updatedJourneys += upd.rowCount;
      }
      await pool.query(
        `UPDATE no_payment_leads
         SET ai_call_status = CASE WHEN ai_call_status IN ('DISPATCHED_FINAL','DIALING') THEN ai_call_status ELSE $2 END,
             ai_call_outcome = coalesce($3, ai_call_outcome),
             ai_call_summary = coalesce($4, ai_call_summary),
             updated_at = NOW()
         WHERE phone_10 = $1 AND converted_to_razorpay = FALSE`,
        [d10, mappedStatus, bestDisp, bestSummary]
      ).catch(() => null);
    }

    lastAutoSyncByWorkspace.set(ws.key, Date.now());
    return {
      scannedCalls: calls.length,
      matchedJourneys,
      updatedJourneys,
      journeysTable: ws.journeysTable,
    };
  }

  async syncCallsIfStale(companyCode?: string, categoryCode?: string) {
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const last = lastAutoSyncByWorkspace.get(ws.key) || 0;
    if (Date.now() - last < 20_000) return;
    lastAutoSyncByWorkspace.set(ws.key, Date.now());
    await this.syncCallsToWorkspaceJourneys(comp, cat).catch(() => null);
  }

  async getCustomerOutreachHistory(opts: { phone?: string; email?: string; companyCode?: string; categoryCode?: string }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(opts.companyCode, opts.categoryCode);
    const ws = resolveWorkspaceTables(comp, cat);
    const creds = await this.resolveCredentials(comp, cat);
    const d10 = String(opts.phone || '').replace(/\D/g, '').slice(-10);
    const cleanEmail = String(opts.email || '').trim().toLowerCase();

    // 1. Live AiTeleMate calls + transcripts matching this customer's phone
    let matchingCalls: any[] = [];
    if (d10.length >= 10) {
      const adapter = getAdapterForProvider(creds.providerId);
      const allCalls = await this.getCachedRemoteCalls(creds);
      matchingCalls = allCalls
        .filter((c) => {
          const to10 = String(c.toNumber || '').replace(/\D/g, '').slice(-10);
          const from10 = String(c.fromNumber || '').replace(/\D/g, '').slice(-10);
          return to10 === d10 || from10 === d10;
        })
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      // Fetch full transcript details for top 5 calls
      const hydrated = await Promise.all(
        matchingCalls.slice(0, 5).map(async (c) => {
          if (c.transcript) return c;
          const detail = await adapter.getCallDetail(creds, c.id).catch(() => null);
          return detail ? { ...c, ...detail } : c;
        })
      );
      matchingCalls = [...hydrated, ...matchingCalls.slice(5)];

      // Keep customer_journeys row synced with latest recording count & summary
      if (matchingCalls.length > 0 && ENABLE_REAL_JOURNEY_DB_MUTATION) {
        const latest = matchingCalls[0];
        const recsCount = matchingCalls.filter((x) => Boolean(x.recordingUrl)).length;
        const bestSummary = matchingCalls.find((x) => x.aiSummary)?.aiSummary || null;
        const bestRec = matchingCalls.find((x) => x.recordingUrl)?.recordingUrl || null;
        const bestSent = matchingCalls.find((x) => x.sentiment)?.sentiment || null;
        const bestCls = matchingCalls.find((x) => x.classification)?.classification || null;
        const maxDur = Math.max(0, ...matchingCalls.map((x) => Math.round(Number(x.durationSec || 0))));
        const mappedStatus =
          latest.direction === 'inbound'
            ? 'INBOUND'
            : latest.status === 'success' || maxDur > 10
              ? 'CONNECTED'
              : latest.status === 'failed' || latest.status === 'no_answer'
                ? 'NO_ANSWER'
                : 'QUEUED';
        await pool.query(
          `UPDATE ${ws.journeysTable}
           SET ai_call_status = CASE WHEN ai_call_status = 'RECOVERED_BY_AI' THEN 'RECOVERED_BY_AI' ELSE $2 END,
               ai_call_attempts = GREATEST(coalesce(ai_call_attempts, 0), $3),
               ai_call_duration_sec = GREATEST(coalesce(ai_call_duration_sec, 0), $4),
               ai_call_outcome = coalesce($5, ai_call_outcome),
               ai_call_summary = coalesce($6, ai_call_summary),
               ai_call_recording_url = coalesce($7, ai_call_recording_url),
               ai_sentiment = coalesce($8, ai_sentiment),
               ai_lead_category = coalesce($9, ai_lead_category),
               ai_recordings_count = GREATEST(coalesce(ai_recordings_count, 0), $10),
               ai_transcript = coalesce($11, ai_transcript)
           WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1`,
          [
            d10,
            mappedStatus,
            matchingCalls.length,
            maxDur,
            latest.disposition || latest.status || null,
            bestSummary,
            bestRec,
            bestSent,
            bestCls,
            recsCount,
            latest.transcript || null,
          ]
        ).catch(() => null);
      }
    }

    // 2. WhatsApp Outreach Logs (AI WhatsApp Mate + Baileys WhatsApp AI)
    let whatsapp = { sentCount: 0, failedCount: 0, linkSentCount: 0, lastSentAt: null as string | null, lastMessage: null as string | null, lastStatus: 'NOT_SENT' as string };
    if (d10.length >= 10) {
      const [mateRes, waRes] = await Promise.all([
        pool
          .query(
            `SELECT status, message_text AS content, link_shared, created_at AS ts
             FROM ai_whatsapp_messages
             WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
               AND direction = 'OUTBOUND'
             ORDER BY created_at DESC
             LIMIT 50`,
            [d10]
          )
          .catch(() => ({ rows: [] as any[] })),
        pool
          .query(
            `SELECT m.status, m.content, (m.content ~* 'https?://|checkout|palmistry|rzp\\.io') AS link_shared, coalesce(m.sent_at, m.created_at) AS ts
             FROM whatsapp_ai_messages m
             JOIN whatsapp_ai_conversations c ON c.id = m.conversation_id
             WHERE right(regexp_replace(coalesce(c.contact_phone,''), '\\D', '', 'g'), 10) = $1
               AND upper(coalesce(m.sender_type,'')) IN ('AGENT', 'AI_AGENT', 'OUTBOUND', 'SYSTEM')
             ORDER BY coalesce(m.sent_at, m.created_at) DESC
             LIMIT 50`,
            [d10]
          )
          .catch(() => ({ rows: [] as any[] })),
      ]);
      const rows = [...(mateRes.rows || []), ...(waRes.rows || [])].sort(
        (a, b) => new Date(b.ts || 0).getTime() - new Date(a.ts || 0).getTime()
      );
      const failed = rows.filter((r) => String(r.status || '').toLowerCase() === 'failed').length;
      const sent = rows.length - failed;
      const linkMsgs = rows.filter((r) => Boolean(r.link_shared) || /https?:\/\/|checkout|palmistry|rzp\.io/i.test(String(r.content || ''))).length;
      if (rows.length > 0) {
        whatsapp = {
          sentCount: sent,
          failedCount: failed,
          linkSentCount: linkMsgs,
          lastSentAt: rows[0]?.ts || null,
          lastMessage: rows[0]?.content || null,
          lastStatus: failed > 0 && sent === 0 ? 'FAILED' : 'SENT',
        };
      }
    }

    // 3. Email Delivery Logs from automation_executions (best-effort match by email or phone)
    let email = { sentCount: 0, failedCount: 0, lastSentAt: null as string | null, lastStatus: 'NOT_SENT' as string };
    if (cleanEmail || d10.length >= 10) {
      const emRes = await pool.query(
        `SELECT status, completed_at, started_at, execution_logs::text AS logs
         FROM automation_executions
         WHERE (${cleanEmail ? `lower(coalesce(input_payload::text,'')) LIKE $1 OR lower(coalesce(execution_logs::text,'')) LIKE $1` : 'FALSE'})
            OR (${d10.length >= 10 ? `coalesce(input_payload::text,'') LIKE $2` : 'FALSE'})
         ORDER BY started_at DESC NULLS LAST
         LIMIT 25`,
        [cleanEmail ? `%${cleanEmail}%` : '__none__', d10.length >= 10 ? `%${d10}%` : '__none__']
      ).catch(() => ({ rows: [] as any[] }));
      const rows = emRes.rows || [];
      if (rows.length > 0) {
        const failed = rows.filter((r) => String(r.status || '').toLowerCase() === 'failed').length;
        const sent = rows.length - failed;
        email = {
          sentCount: sent,
          failedCount: failed,
          lastSentAt: rows[0]?.completed_at || rows[0]?.started_at || null,
          lastStatus: failed > 0 && sent === 0 ? 'FAILED' : sent > 0 ? 'SENT' : 'NOT_SENT',
        };
      }
    }

    return {
      calls: matchingCalls,
      recordingsCount: matchingCalls.filter((x) => Boolean(x.recordingUrl)).length,
      whatsapp,
      email,
    };
  }
}

export const aiVoiceService = new AiVoiceService();

// Sequential non-blocking warm-up 3s after boot so all AiTeleMate SWR caches respond in <15ms without spiking Supabase pool
setTimeout(() => {
  void aiVoiceService
    .resolveCredentials('GLOBALINCH', 'VASTU_REPORT')
    .then(async (creds) => {
      if (!creds.apiKey) return;
      await aiVoiceService.getOverview('GLOBALINCH', 'VASTU_REPORT').catch(() => null);
      await aiVoiceService.listCampaigns('GLOBALINCH', 'VASTU_REPORT').catch(() => null);
      await aiVoiceService.listAgents('GLOBALINCH', 'VASTU_REPORT').catch(() => null);
      await aiVoiceService.listKnowledgeBase('GLOBALINCH', 'VASTU_REPORT').catch(() => null);
    })
    .catch(() => null);
}, 3000);
