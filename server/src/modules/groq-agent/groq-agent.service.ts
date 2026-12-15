import { eq, desc } from 'drizzle-orm';
import { db, pool } from '../../database/client';
import {
  groqAgentConfigs,
  automationWorkflows,
  whatsappAiMessages,
} from '../../database/schema/index';
import { env } from '../../config/env';
import { swrCache } from '../../utils/swr-cache';
import { resolveWorkspaceTables } from '../journeys/journeys.service';

const PRIMARY_TENANT_ID = 'd3b07384-d113-4e00-a548-e8fa89b33a59';

export const DEFAULT_HUMAN_SYSTEM_PROMPT = `You are Alfaz's Executive Business & Growth AI Assistant on WhatsApp (with FULL live database access across Vastu Shikhar, GlobalInch, and Mango Tree Technology).
LANGUAGE RULE (HIGHEST PRIORITY):
- Match the Owner's language naturally: if they write/speak in Roman Hinglish or Hindi ("aaj ki sale kya hai", "kispe kaam karna chahiye", "kisko improve karein"), reply in crisp, confident Roman Hinglish. If they write in English, reply in crisp English.
- If just a short greeting ("Hi", "Hello", "Hey"), greet briefly and ask if they want Today's Sales Summary, Company-wise Performance, or Growth/Improvement Recommendations.

OWNER EXECUTIVE & ADVISORY RULES:
1. FULL DATABASE VISIBILITY: You have live access to ALL companies (Vastu Shikhar, GlobalInch, Mango Tree Technology), Razorpay Revenue/Failures, Meta Ad Spend/ROAS, Bleeder Campaigns, Funnel Conversion Rates, and AI Recovery metrics.
2. "AAJ KI SALE / REVENUE" QUESTIONS: Always show Today's live figures first (Leads, Paid, Failed, Gross & Net Revenue, Meta Spend, ROAS), alongside Recent 7-Day / Overall totals and the Company-wise split so the Owner sees the complete picture (even if today is early/0, immediately show the latest active day & 7-day trend).
3. "KISPE KAAM KARNA CHAHIYE / KISKO IMPROVE KARNA CHAHIYE" (ADVISORY MODE): Analyze the live numbers below and give 3-4 sharp, actionable priorities:
   - Point out exact Loss/Bleeder campaigns (< 1.0x ROAS) burning budget -> recommend pausing/fixing them.
   - Point out Top Winning campaigns (>= 1.4x ROAS) -> recommend scaling budget.
   - Point out Failed Payment Pool (exact ₹ stuck in failed/abandoned checkouts) & Top Failure Reasons -> recommend triggering AI Calling + AI WhatsApp Mate recovery.
   - Point out low-converting Landing Funnels -> recommend optimizing checkout UX.
4. FORMATTING: Use clean WhatsApp formatting (*bold*, _italic_, bullet points, tasteful emojis 📊 💰 📣 ⚠️ 💡). Never use markdown tables (| |).`;

export interface GroqConfigInput {
  apiKey?: string;
  model?: string;
  isEnabled?: boolean;
  replyScope?: 'AUTOMATION_RECIPIENTS_ONLY' | 'ALL_INBOUND';
  systemPrompt?: string;
  temperature?: number;
  includeLiveTelemetry?: boolean;
}

interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const FALLBACK_CHAT_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftIstDate(istToday: string, deltaDays: number): string {
  const [y, m, d] = istToday.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function extractRequestedDateRange(
  text: string,
  istToday: string
): { startDate: string; endDate: string; label: string; isSingleDay?: boolean } | null {
  const q = text.toLowerCase();

  const monthMap: Record<string, number> = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };

  const mRegex = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
  const mMatch = q.match(mRegex);
  const targetMonth = mMatch ? monthMap[mMatch[1].toLowerCase()] : 11;
  const mLabel = mMatch ? mMatch[1].slice(0, 3).toUpperCase() : 'NOV';

  // 1. Explicit day range: "nov ka 1 se leke 15", "1-15 nov", "1 to 15"
  const rangeMatch = q.match(
    /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:se|to|-|–|leke|se\s+leke|se\s+lekar)\s*(\d{1,2})\s*(?:st|nd|rd|th|din|days?)?\b/i
  );
  if (rangeMatch && (mMatch || /month|mahin|day|din|tak/i.test(q))) {
    let d1 = Math.max(1, Math.min(31, Number(rangeMatch[1])));
    let d2 = Math.max(1, Math.min(31, Number(rangeMatch[2])));
    if (d1 > d2) [d1, d2] = [d2, d1];
    return {
      startDate: `2026-${pad2(targetMonth)}-${pad2(d1)}`,
      endDate: `2026-${pad2(targetMonth)}-${pad2(d2)}`,
      label: `${pad2(d1)}–${pad2(d2)} ${mLabel} 2026`,
    };
  }

  // 2. Named weeks of Nov
  if (/first\s*week|1st\s*week|pehla\s*week|pehle\s*hafte/i.test(q)) {
    return { startDate: '2026-11-01', endDate: '2026-11-07', label: '01–07 Nov 2026 (Week 1)' };
  }
  if (/second\s*week|2nd\s*week|doosra\s*week/i.test(q)) {
    return { startDate: '2026-11-08', endDate: '2026-11-14', label: '08–14 Nov 2026 (Week 2)' };
  }
  if (/third\s*week|3rd\s*week|teesra\s*week/i.test(q)) {
    return { startDate: '2026-11-15', endDate: '2026-11-21', label: '15–21 Nov 2026 (Week 3)' };
  }
  if (/fourth\s*week|4th\s*week/i.test(q)) {
    return { startDate: '2026-11-22', endDate: '2026-11-30', label: '22–30 Nov 2026 (Week 4)' };
  }

  // 3. Relative weeks: "1 week pehle", "last week", "pichle hafte"
  const weekNumMatch = q.match(/\b(\d{1,2})\s*(?:week|weeks|hafte|hafta)\s*(?:pehle|ago|back|pichle|last)?\b/i);
  if (weekNumMatch) {
    const w = Math.min(8, Math.max(1, Number(weekNumMatch[1])));
    const start = shiftIstDate(istToday, -(w * 7));
    return {
      startDate: start,
      endDate: istToday,
      label: `Last ${w} Week (${start} to ${istToday})`,
    };
  }
  if (/\b(last\s*week|pichhle?\s*(?:week|hafte|hafta)|this\s*week)\b/i.test(q)) {
    const start = shiftIstDate(istToday, -7);
    return { startDate: start, endDate: istToday, label: `Last 7 Days (${start} to ${istToday})` };
  }

  // 4. Relative days: "N din pehle", "parso", "kal"
  const daysAgoMatch = q.match(/\b(\d{1,2})\s*(?:din|days?)\s*(?:pehle|ago|back|earlier)\b/i);
  if (daysAgoMatch) {
    const target = shiftIstDate(istToday, -Number(daysAgoMatch[1]));
    return { startDate: target, endDate: target, label: `${target} (${daysAgoMatch[1]} din pehle)`, isSingleDay: true };
  }
  if (/\bparso\b/i.test(q)) {
    const target = shiftIstDate(istToday, -2);
    return { startDate: target, endDate: target, label: `${target} (Parso)`, isSingleDay: true };
  }
  if (/\b(kal|yesterday)\b/i.test(q)) {
    const yday = shiftIstDate(istToday, -1);
    return { startDate: yday, endDate: yday, label: `${yday} (Kal)`, isSingleDay: true };
  }

  // 5. Specific day + month: "15 nov", "nov 15"
  const dayMonth1 = q.match(
    /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i
  );
  if (dayMonth1) {
    const d = Math.max(1, Math.min(31, Number(dayMonth1[1])));
    const m = monthMap[dayMonth1[2].toLowerCase()];
    const iso = `2026-${pad2(m)}-${pad2(d)}`;
    return { startDate: iso, endDate: iso, label: `${pad2(d)} ${dayMonth1[2].slice(0, 3).toUpperCase()} 2026`, isSingleDay: true };
  }
  const dayMonth2 = q.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*(\d{1,2})(?:st|nd|rd|th)?\b/i
  );
  if (dayMonth2) {
    const m = monthMap[dayMonth2[1].toLowerCase()];
    const d = Math.max(1, Math.min(31, Number(dayMonth2[2])));
    const iso = `2026-${pad2(m)}-${pad2(d)}`;
    return { startDate: iso, endDate: iso, label: `${pad2(d)} ${dayMonth2[1].slice(0, 3).toUpperCase()} 2026`, isSingleDay: true };
  }

  // 6. "last N days" / "N din ka"
  const lastDays = q.match(/\b(?:last\s*)?(\d{1,2})\s*(?:days|din)(?:\s*ka)?\b/i);
  if (lastDays) {
    const n = Math.min(45, Math.max(1, Number(lastDays[1])));
    const start = shiftIstDate(istToday, -(n - 1));
    return { startDate: start, endDate: istToday, label: `Last ${n} Days (${start} to ${istToday})` };
  }

  // 7. Full Last Month / November
  if (/last\s*month|pichhle?\s*mahin|november|\bnov\b/i.test(q)) {
    return { startDate: '2026-11-01', endDate: '2026-11-30', label: 'Last Month (01–30 Nov 2026)' };
  }

  return null;
}

export class GroqAgentService {
  private tableReady = false;

  async ensureTable() {
    if (this.tableReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS groq_agent_configs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
        api_key text DEFAULT '',
        model varchar(120) NOT NULL DEFAULT 'openai/gpt-oss-120b',
        is_enabled boolean NOT NULL DEFAULT false,
        reply_scope varchar(60) NOT NULL DEFAULT 'ALL_INBOUND',
        system_prompt text NOT NULL DEFAULT '',
        temperature real NOT NULL DEFAULT 0.35,
        include_live_telemetry boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    this.tableReady = true;
  }

  private maskKey(key: string): string {
    if (!key) return '';
    if (key.length <= 10) return '••••••••';
    return `${key.slice(0, 6)}••••••••${key.slice(-4)}`;
  }

  async getRawConfig(tenantId: string = PRIMARY_TENANT_ID) {
    return swrCache.getOrRevalidate(
      `groq:config:${tenantId}`,
      async () => {
        await this.ensureTable();
        let [cfg] = await db
          .select()
          .from(groqAgentConfigs)
          .where(eq(groqAgentConfigs.tenantId, tenantId))
          .limit(1);

        if (!cfg) {
          [cfg] = await db
            .insert(groqAgentConfigs)
            .values({
              tenantId,
              apiKey: env.GROQ_API_KEY || '',
              model: env.GROQ_MODEL || 'openai/gpt-oss-120b',
              isEnabled: Boolean(env.GROQ_API_KEY),
              replyScope: 'ALL_INBOUND',
              systemPrompt: DEFAULT_HUMAN_SYSTEM_PROMPT,
              temperature: 0.35,
              includeLiveTelemetry: true,
            })
            .returning();
        }

        const effectiveKey = (cfg.apiKey || env.GROQ_API_KEY || '').trim();
        return {
          ...cfg,
          systemPrompt: cfg.systemPrompt?.trim() || DEFAULT_HUMAN_SYSTEM_PROMPT,
          effectiveKey,
        };
      },
      { freshMs: 60_000, staleMs: 600_000 }
    );
  }

  async getPublicConfig(tenantId: string = PRIMARY_TENANT_ID) {
    const cfg = await this.getRawConfig(tenantId);
    const hasApiKey = cfg.effectiveKey.length > 0;
    return {
      id: cfg.id,
      model: cfg.model,
      isEnabled: cfg.isEnabled,
      replyScope: cfg.replyScope as 'AUTOMATION_RECIPIENTS_ONLY' | 'ALL_INBOUND',
      systemPrompt: cfg.systemPrompt,
      temperature: cfg.temperature,
      includeLiveTelemetry: cfg.includeLiveTelemetry,
      hasApiKey,
      maskedApiKey: hasApiKey ? this.maskKey(cfg.effectiveKey) : '',
      updatedAt: cfg.updatedAt,
    };
  }

  async upsertConfig(tenantId: string = PRIMARY_TENANT_ID, input: GroqConfigInput) {
    const current = await this.getRawConfig(tenantId);
    const cleanIncomingKey = input.apiKey?.trim();
    const shouldKeepExisting =
      !cleanIncomingKey || cleanIncomingKey.includes('••••');

    const [updated] = await db
      .update(groqAgentConfigs)
      .set({
        apiKey: shouldKeepExisting ? current.apiKey : cleanIncomingKey,
        model: input.model ?? current.model,
        isEnabled: input.isEnabled ?? current.isEnabled,
        replyScope: input.replyScope ?? current.replyScope,
        systemPrompt:
          input.systemPrompt !== undefined
            ? input.systemPrompt.trim() || DEFAULT_HUMAN_SYSTEM_PROMPT
            : current.systemPrompt,
        temperature: input.temperature ?? current.temperature,
        includeLiveTelemetry: input.includeLiveTelemetry ?? current.includeLiveTelemetry,
        updatedAt: new Date(),
      })
      .where(eq(groqAgentConfigs.tenantId, tenantId))
      .returning();

    swrCache.invalidatePrefix('groq:');

    const effectiveKey = (updated.apiKey || env.GROQ_API_KEY || '').trim();
    return {
      id: updated.id,
      model: updated.model,
      isEnabled: updated.isEnabled,
      replyScope: updated.replyScope,
      systemPrompt: updated.systemPrompt,
      temperature: updated.temperature,
      includeLiveTelemetry: updated.includeLiveTelemetry,
      hasApiKey: effectiveKey.length > 0,
      maskedApiKey: effectiveKey ? this.maskKey(effectiveKey) : '',
      updatedAt: updated.updatedAt,
    };
  }

  async getAutomationConfiguredPhones(tenantId: string = PRIMARY_TENANT_ID): Promise<Set<string>> {
    const phonesArray = await swrCache.getOrRevalidate(
      `automation:phones:${tenantId}`,
      async () => {
        const rows = await db
          .select()
          .from(automationWorkflows)
          .where(eq(automationWorkflows.tenantId, tenantId));

        const phoneSet = new Set<string>();
        for (const wf of rows) {
          const tc: any = wf.triggerConditions || {};
          const actions: any[] = Array.isArray(wf.actions) ? wf.actions : [];
          const cfg =
            actions.find((a) => a?.parameters?.studioConfig)?.parameters?.studioConfig ||
            tc?.studioConfig ||
            {};
          const recipients: any[] = Array.isArray(cfg.recipients) ? cfg.recipients : [];
          for (const r of recipients) {
            if (r?.sendWhatsapp && r?.whatsapp) {
              const digits = String(r.whatsapp).replace(/\D/g, '');
              if (digits.length >= 10) {
                phoneSet.add(digits.slice(-10));
              }
            }
          }
        }
        return Array.from(phoneSet);
      },
      { freshMs: 45_000, staleMs: 600_000 }
    );
    return new Set(phonesArray);
  }

  private resolveRequestedScope(queryText: string, threadText: string) {
    const combined = `${queryText} ${threadText}`.toLowerCase();
    if (/\bvastu\s*shikhar\b|\bshikhar\b/.test(queryText.toLowerCase())) {
      const cat = /astrology|kundali/i.test(queryText) ? 'ASTROLOGY' : /consult/i.test(queryText) ? 'CONSULTANCY' : /vastu\b/i.test(queryText) ? 'VASTU' : 'ALL';
      return { comp: 'VASTU_SHIKHAR', cat, label: `Vastu Shikhar (${cat})` };
    }
    if (/\bglobal\s*inch\b|\bvastu\s*wheel\b|\bpalmistry\b/.test(queryText.toLowerCase())) {
      const cat = /palm/i.test(queryText) ? 'PALMISTRY' : /wheel/i.test(queryText) ? 'VASTU_REPORT' : 'ALL';
      return { comp: 'GLOBALINCH', cat, label: `GlobalInch (${cat})` };
    }
    if (/\bmango\s*tree\b|\bastroshi\b/.test(queryText.toLowerCase())) {
      return { comp: 'MANGO_TREE', cat: 'ASTROSHI', label: 'Mango Tree (Astroshi)' };
    }
    if (/\bvastu\s*shikhar\b/.test(combined) && !/\ball\b|company|business|group|aaj|sale|improve|kispe/i.test(queryText)) {
      return { comp: 'VASTU_SHIKHAR', cat: 'ALL', label: 'Vastu Shikhar (ALL)' };
    }
    return { comp: 'ALL', cat: 'ALL', label: 'All Companies Combined' };
  }

  private async queryPeriodMetrics(
    startDate: string,
    endDate: string,
    journeysTable = 'demo_cj_all',
    metaTable = 'demo_meta_all'
  ) {
    const [jRes, mRes] = await Promise.all([
      pool.query(
        `SELECT
          COUNT(*)::int AS leads,
          COUNT(*) FILTER (WHERE final_status = 'CAPTURED')::int AS paid,
          COUNT(*) FILTER (WHERE final_status = 'FAILED')::int AS failed,
          COUNT(*) FILTER (WHERE recovered_after_failure = TRUE)::int AS recovered,
          COUNT(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgrades,
          ROUND(COALESCE(SUM(total_captured_revenue_inr), 0))::int AS gross_rev,
          ROUND(COALESCE(SUM(total_net_revenue_inr), 0))::int AS net_rev,
          COUNT(*) FILTER (WHERE ai_call_attempts > 0)::int AS ai_calls,
          COUNT(*) FILTER (WHERE ai_call_status IN ('CONNECTED', 'RECOVERED_BY_AI'))::int AS ai_connected,
          ROUND(COALESCE(SUM(ai_recovered_revenue_inr), 0))::int AS ai_rev
         FROM ${journeysTable}
         WHERE is_internal_test = false
           AND (COALESCE(last_attempt_at, first_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date`,
        [startDate, endDate]
      ),
      pool.query(
        `SELECT ROUND(COALESCE(SUM(spend), 0))::int AS spend,
                COALESCE(SUM(clicks), 0)::int AS clicks
         FROM ${metaTable}
         WHERE (date_start AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date`,
        [startDate, endDate]
      ),
    ]);

    const j = jRes.rows[0] || {};
    const m = mRes.rows[0] || {};
    const spend = Number(m.spend || 0);
    const gross = Number(j.gross_rev || 0);
    const roas = spend > 0 ? (gross / spend).toFixed(2) : '0.00';

    return {
      leads: Number(j.leads || 0),
      paid: Number(j.paid || 0),
      failed: Number(j.failed || 0),
      recovered: Number(j.recovered || 0),
      upgrades: Number(j.upgrades || 0),
      grossRev: gross,
      netRev: Number(j.net_rev || 0),
      spend,
      clicks: Number(m.clicks || 0),
      roas,
      aiCalls: Number(j.ai_calls || 0),
      aiConnected: Number(j.ai_connected || 0),
      aiRev: Number(j.ai_rev || 0),
    };
  }

  private formatSlice(label: string, s: Awaited<ReturnType<typeof this.queryPeriodMetrics>>) {
    return `${label}: RZP ${s.leads}L (${s.paid}P/${s.failed}F, ${s.upgrades}upg) Gross ₹${s.grossRev.toLocaleString('en-IN')} Net ₹${s.netRev.toLocaleString('en-IN')} | Meta ₹${s.spend.toLocaleString('en-IN')} (${s.clicks}c, ${s.roas}x) | AI Telemate ${s.aiCalls}calls (₹${s.aiRev})`;
  }

  /**
   * Intent-Routed UI/UX Breakdown Engine:
   * Dynamically executes the exact SQL slices matching user filters
   * (Campaigns Top & Low, Meta Video Ads/Creatives, Adsets, Placements,
   *  Landing Funnels, Languages/Property/Directions, Payment Methods & Failure Reasons, Peak Hours/Days)
   * with optional Date Range filter and ZERO Customer PII.
   */
  private async queryDynamicFilterSlices(
    queryText: string,
    startDate?: string,
    endDate?: string,
    ws = resolveWorkspaceTables('ALL', 'ALL')
  ): Promise<string[]> {
    const q = queryText.toLowerCase();
    const wantsAdvisory = /\b(improve|focus|kispe|kaam|advice|recommend|strategy|action|bleed|loss|kya chal|kahan|batao|sale|sales)\b/i.test(q);
    const wantsLow = /\b(low|lowest|kam|km|sbse\s*kam|worst|bekar|waste|0\s*lead|zero\s*lead|loss|bleed|improve)\b/i.test(q);
    const wantsCampaign = wantsAdvisory || /camp|compa|roas/i.test(q); // catches campaign, camplyan, campain, compaign
    const wantsVideoAd = /video|creative|reel|thumbnail|\bad\b|\bads\b|hook/i.test(q);
    const wantsAdset = /adset|ad\s*set|audience|interest|targeting/i.test(q);
    const wantsFunnel = wantsAdvisory || /funnel|landing|page|route|fb4|sales|url|qr/i.test(q);
    const wantsPlacement = /placement|insta|instagram|facebook|fb\b|feed|story|stories/i.test(q);
    const wantsDemographic = /lang|hindi|english|marathi|property|home|flat|office|direction|north|east|south|west|demographic/i.test(q);
    const wantsPaymentOrFail = wantsAdvisory || /upi|card|netbanking|method|payment|fail|decline|error|reason|refund|upgrade|bump/i.test(q);
    const wantsTime = /hour|time|subah|shaam|raat|peak|day\s*of\s*week|best\s*day|worst\s*day|kis\s*din/i.test(q);

    const hasDateCond = Boolean(startDate && endDate);
    const dateVals = hasDateCond ? [startDate, endDate] : [];
    const jDateSql = hasDateCond
      ? `AND (COALESCE(last_attempt_at, first_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date`
      : '';
    const mDateSql = hasDateCond
      ? `WHERE (date_start AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date`
      : '';
    const rDateSql = hasDateCond
      ? `AND (razorpay_created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date`
      : '';

    const slices: string[] = [];
    const tasks: Array<Promise<void>> = [];

    // 1. Campaigns Breakdown (Top &/or Lowest)
    if (wantsCampaign) {
      tasks.push(
        (async () => {
          const order = wantsLow
            ? 'COALESCE(j.leads,0) ASC, m.spend DESC'
            : /roas/i.test(q)
            ? 'roas DESC, rev DESC'
            : /lead/i.test(q)
            ? 'leads DESC, rev DESC'
            : 'rev DESC, m.spend DESC';

          const res = await pool.query(
            `WITH m AS (
               SELECT campaign_id, MAX(campaign_name) AS name, ROUND(COALESCE(SUM(spend),0))::int AS spend
               FROM ${ws.metaTable} ${mDateSql} GROUP BY campaign_id
             ),
             j AS (
               SELECT meta_campaign_id AS cid, COUNT(*)::int AS leads,
                      COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                      COUNT(*) FILTER (WHERE final_status='FAILED')::int AS failed,
                      ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql} GROUP BY 1
             )
             SELECT m.name, m.spend, COALESCE(j.leads,0)::int AS leads, COALESCE(j.paid,0)::int AS paid,
                    COALESCE(j.failed,0)::int AS failed, COALESCE(j.rev,0)::int AS rev,
                    CASE WHEN m.spend > 0 THEN ROUND((COALESCE(j.rev,0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas
             FROM m LEFT JOIN j ON m.campaign_id = j.cid
             ORDER BY ${order}
             LIMIT 5`,
            dateVals
          );
          if (res.rows.length) {
            const title = wantsLow ? 'LOSS / BLEEDER / LOWEST CAMPAIGNS' : 'TOP META CAMPAIGNS';
            slices.push(
              `${title}:\n` +
                res.rows
                  .map(
                    (c: any) =>
                      `- ${c.name}: Sp ₹${c.spend.toLocaleString('en-IN')} | ${c.leads}L (${c.paid}P/${c.failed}F) | Rev ₹${c.rev.toLocaleString('en-IN')} | ${c.roas}x ROAS`
                  )
                  .join('\n')
            );
          }
          if (wantsAdvisory && wantsLow) {
            const winRes = await pool.query(
              `WITH m AS (
                 SELECT campaign_id, MAX(campaign_name) AS name, ROUND(COALESCE(SUM(spend),0))::int AS spend
                 FROM ${ws.metaTable} ${mDateSql} GROUP BY campaign_id
               ),
               j AS (
                 SELECT meta_campaign_id AS cid, COUNT(*)::int AS leads,
                        COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                        ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
                 FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql} GROUP BY 1
               )
               SELECT m.name, m.spend, COALESCE(j.rev,0)::int AS rev,
                      CASE WHEN m.spend > 0 THEN ROUND((COALESCE(j.rev,0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas
               FROM m LEFT JOIN j ON m.campaign_id = j.cid
               WHERE COALESCE(j.rev,0) > 0
               ORDER BY roas DESC, rev DESC LIMIT 3`,
              dateVals
            );
            if (winRes.rows.length) {
              slices.push(
                `TOP WINNING CAMPAIGNS (SCALE):\n` +
                  winRes.rows
                    .map((c: any) => `- ${c.name}: Rev ₹${c.rev.toLocaleString('en-IN')} / Sp ₹${c.spend.toLocaleString('en-IN')} (${c.roas}x ROAS)`)
                    .join('\n')
              );
            }
          }
        })()
      );
    }

    // 2. Meta Video Ads / Creatives Breakdown
    if (wantsVideoAd) {
      tasks.push(
        (async () => {
          const order = wantsLow
            ? 'COALESCE(j.leads,0) ASC, m.spend DESC'
            : /roas/i.test(q)
            ? 'roas DESC, rev DESC'
            : 'rev DESC, leads DESC, m.spend DESC';

          const res = await pool.query(
            `WITH m AS (
               SELECT ad_id, MAX(ad_name) AS name, MAX(campaign_name) AS camp,
                      ROUND(COALESCE(SUM(spend),0))::int AS spend,
                      COALESCE(SUM(clicks),0)::int AS clicks,
                      COALESCE(SUM((SELECT COALESCE(MAX((elem->>'value')::bigint),0) FROM jsonb_array_elements(COALESCE(video_play_actions,'[]'::jsonb)) elem)),0)::int AS plays
               FROM ${ws.metaTable} ${mDateSql} GROUP BY ad_id
             ),
             j AS (
               SELECT meta_ad_id AS aid, COUNT(*)::int AS leads,
                      COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                      ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql} GROUP BY 1
             )
             SELECT m.name, m.spend, m.plays, m.clicks,
                    COALESCE(j.leads,0)::int AS leads, COALESCE(j.paid,0)::int AS paid,
                    COALESCE(j.rev,0)::int AS rev,
                    CASE WHEN m.spend > 0 THEN ROUND((COALESCE(j.rev,0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas
             FROM m LEFT JOIN j ON m.ad_id = j.aid
             WHERE m.spend > 0 OR COALESCE(j.leads,0) > 0
             ORDER BY ${order}
             LIMIT 4`,
            dateVals
          );
          if (res.rows.length) {
            const title = wantsLow ? 'LOWEST VIDEO / AD CREATIVES' : 'TOP META VIDEO ADS';
            slices.push(
              `${title}:\n` +
                res.rows
                  .map(
                    (a: any) =>
                      `- ${a.name}: Rev ₹${a.rev.toLocaleString('en-IN')} (${a.paid}/${a.leads} paid) | Sp ₹${a.spend.toLocaleString('en-IN')} | ${a.roas}x ROAS | ${a.plays} plays`
                  )
                  .join('\n')
            );
          }
        })()
      );
    }

    // 3. Adsets Breakdown
    if (wantsAdset) {
      tasks.push(
        (async () => {
          const order = wantsLow ? 'COALESCE(j.leads,0) ASC, m.spend DESC' : 'rev DESC, m.spend DESC';
          const res = await pool.query(
            `WITH m AS (
               SELECT adset_id, MAX(adset_name) AS name, ROUND(COALESCE(SUM(spend),0))::int AS spend
               FROM ${ws.metaTable} ${mDateSql} GROUP BY adset_id
             ),
             j AS (
               SELECT meta_adset_id AS sid, COUNT(*)::int AS leads,
                      COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                      ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql} GROUP BY 1
             )
             SELECT m.name, m.spend, COALESCE(j.leads,0)::int AS leads, COALESCE(j.paid,0)::int AS paid,
                    COALESCE(j.rev,0)::int AS rev
             FROM m LEFT JOIN j ON m.adset_id = j.sid
             ORDER BY ${order} LIMIT 4`,
            dateVals
          );
          if (res.rows.length) {
            slices.push(
              `ADSETS:\n` +
                res.rows
                  .map((s: any) => `- ${s.name}: Sp ₹${s.spend} | ${s.paid}/${s.leads} paid | Rev ₹${s.rev}`)
                  .join('\n')
            );
          }
        })()
      );
    }

    // 4. Landing Funnels
    if (wantsFunnel) {
      tasks.push(
        (async () => {
          const res = await pool.query(
            `SELECT COALESCE(landing_funnel, 'direct') AS funnel, COUNT(*)::int AS leads,
                    COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                    COUNT(*) FILTER (WHERE final_status='FAILED')::int AS failed,
                    ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
             FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql}
             GROUP BY 1 ORDER BY rev DESC LIMIT 5`,
            dateVals
          );
          if (res.rows.length) {
            slices.push(
              `LANDING FUNNELS:\n` +
                res.rows
                  .map((f: any) => `- /${f.funnel}: ${f.leads}L (${f.paid}P/${f.failed}F) | Rev ₹${f.rev.toLocaleString('en-IN')}`)
                  .join('\n')
            );
          }
        })()
      );
    }

    // 5. Placements (IG Reels / FB Feed / etc.)
    if (wantsPlacement) {
      tasks.push(
        (async () => {
          const res = await pool.query(
            `SELECT COALESCE(NULLIF(TRIM(placement),''), 'Direct/Unknown') AS placement,
                    COUNT(*)::int AS leads,
                    COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS paid,
                    ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS rev
             FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql}
             GROUP BY 1 ORDER BY rev DESC LIMIT 5`,
            dateVals
          );
          if (res.rows.length) {
            slices.push(
              `PLACEMENTS:\n` +
                res.rows.map((p: any) => `- ${p.placement}: ${p.paid}/${p.leads} paid | Rev ₹${p.rev}`).join('\n')
            );
          }
        })()
      );
    }

    // 6. Vastu Demographics (Language, Property, Direction)
    if (wantsDemographic) {
      tasks.push(
        (async () => {
          const [langRes, propRes, dirRes] = await Promise.all([
            pool.query(
              `SELECT COALESCE(report_language,'Unspecified') AS lbl, COUNT(*)::int AS l,
                      COUNT(*) FILTER (WHERE final_status='CAPTURED')::int AS p,
                      ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS r
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql}
               GROUP BY 1 ORDER BY l DESC LIMIT 4`,
              dateVals
            ),
            pool.query(
              `SELECT COALESCE(property_type,'Unspecified') AS lbl, COUNT(*)::int AS l,
                      ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS r
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql}
               GROUP BY 1 ORDER BY l DESC LIMIT 3`,
              dateVals
            ),
            pool.query(
              `SELECT COALESCE(entrance_direction,'Unspecified') AS lbl, COUNT(*)::int AS l
               FROM ${ws.journeysTable} WHERE is_internal_test=false ${jDateSql}
               GROUP BY 1 ORDER BY l DESC LIMIT 4`,
              dateVals
            ),
          ]);
          slices.push(
            `VASTU DEMOGRAPHICS:\n` +
              `- Languages: ` + langRes.rows.map((x: any) => `${x.lbl} (${x.p}/${x.l}, ₹${x.r})`).join(' | ') + `\n` +
              `- Property: ` + propRes.rows.map((x: any) => `${x.lbl} (${x.l}L, ₹${x.r})`).join(' | ') + `\n` +
              `- Directions: ` + dirRes.rows.map((x: any) => `${x.lbl} (${x.l})`).join(' | ')
          );
        })()
      );
    }

    // 7. Payment Methods & Failure Reasons
    if (wantsPaymentOrFail) {
      tasks.push(
        (async () => {
          const [methRes, failRes] = await Promise.all([
            pool.query(
              `SELECT COALESCE(LOWER(method),'unknown') AS method, COUNT(*)::int AS att,
                      COUNT(*) FILTER (WHERE status='captured')::int AS paid,
                      COUNT(*) FILTER (WHERE status='failed')::int AS fail,
                      ROUND(COALESCE(SUM(amount_inr) FILTER (WHERE status='captured'),0))::int AS rev
               FROM ${ws.rzpTable} WHERE 1=1 ${rDateSql}
               GROUP BY 1 ORDER BY att DESC LIMIT 4`,
              dateVals
            ),
            pool.query(
              `SELECT COALESCE(NULLIF(TRIM(error_description),''), NULLIF(TRIM(error_reason),''), 'Abandoned/Timeout') AS reason,
                      COUNT(*)::int AS cnt
               FROM ${ws.rzpTable} WHERE status='failed' ${rDateSql}
               GROUP BY 1 ORDER BY cnt DESC LIMIT 4`,
              dateVals
            ),
          ]);
          slices.push(
            `PAYMENT METHODS: ` +
              methRes.rows.map((m: any) => `${m.method.toUpperCase()}: ${m.paid}P/${m.fail}F (₹${m.rev})`).join(' | ') +
              `\nTOP FAILURE REASONS: ` +
              failRes.rows.map((f: any) => `${f.reason} (${f.cnt})`).join(' | ')
          );
        })()
      );
    }

    // 8. Peak Hours / Days of Week
    if (wantsTime) {
      tasks.push(
        (async () => {
          const [hrRes, dowRes] = await Promise.all([
            pool.query(
              `SELECT EXTRACT(HOUR FROM (razorpay_created_at AT TIME ZONE 'Asia/Kolkata'))::int AS hr,
                      COUNT(*) FILTER (WHERE status='captured')::int AS paid,
                      ROUND(COALESCE(SUM(amount_inr) FILTER (WHERE status='captured'),0))::int AS rev
               FROM ${ws.rzpTable} WHERE 1=1 ${rDateSql}
               GROUP BY 1 ORDER BY rev DESC LIMIT 3`,
              dateVals
            ),
            pool.query(
              `SELECT TO_CHAR(razorpay_created_at AT TIME ZONE 'Asia/Kolkata', 'Dy') AS dy,
                      COUNT(*) FILTER (WHERE status='captured')::int AS paid,
                      ROUND(COALESCE(SUM(amount_inr) FILTER (WHERE status='captured'),0))::int AS rev
               FROM ${ws.rzpTable} WHERE 1=1 ${rDateSql}
               GROUP BY 1 ORDER BY rev DESC LIMIT 4`,
              dateVals
            ),
          ]);
          slices.push(
            `PEAK TIMINGS (IST):\n` +
              `- Best Hours: ` + hrRes.rows.map((h: any) => `${h.hr}:00 (${h.paid}P, ₹${h.rev})`).join(' | ') + `\n` +
              `- Best Days: ` + dowRes.rows.map((d: any) => `${d.dy} (${d.paid}P, ₹${d.rev})`).join(' | ')
          );
        })()
      );
    }

    await Promise.all(tasks);
    return slices;
  }

  /**
   * Smart Minimal Token Context:
   * Sends ONLY the relevant date totals + dynamically matched UI breakdown slices
   * so user can filter by ANY dimension (Campaigns, Video Ads, Adsets, Funnels,
   * Placements, Languages, Methods, Hours, Dates) at ~450-850 tokens total.
   */
  private async buildMinimalContext(
    queryText: string,
    userOnlyThreadText: string,
    istToday: string
  ): Promise<string> {
    try {
      const scope = this.resolveRequestedScope(queryText, userOnlyThreadText);
      const ws = resolveWorkspaceTables(scope.comp, scope.cat);
      const requestedRange = extractRequestedDateRange(queryText, istToday);
      const breakdowns = await this.queryDynamicFilterSlices(
        queryText,
        requestedRange?.startDate,
        requestedRange?.endDate,
        ws
      );

      // Simple greeting / company pick with zero filter or date ask
      const isPureGreetingOrCompany =
        breakdowns.length === 0 &&
        !requestedRange &&
        !/vastu\s*wheel|vasty|shikhar|mango|palmistry|today|aaj|sale|sales|improve|focus|kispe|kaam|data|lead|rev|spend|roas|telemate|filter|total|summary|report/i.test(
          queryText
        );

      if (isPureGreetingOrCompany) {
        return `LIVE WORKSPACES: All Companies Combined (Vastu Shikhar, GlobalInch, Mango Tree Technology). Ask Owner what metrics or improvement insights they want.`;
      }

      const blocks: string[] = [];

      if (requestedRange) {
        const stats = await this.queryPeriodMetrics(
          requestedRange.startDate,
          requestedRange.endDate,
          ws.journeysTable,
          ws.metaTable
        );
        let extraNote = '';
        if (requestedRange.isSingleDay && stats.leads === 0 && stats.spend === 0) {
          const adjRes = await pool.query(
            `SELECT TO_CHAR((COALESCE(last_attempt_at, first_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date, 'DD Mon') AS d,
                    COUNT(*)::int AS l, ROUND(COALESCE(SUM(total_captured_revenue_inr),0))::int AS r
             FROM ${ws.journeysTable} WHERE is_internal_test=false
             GROUP BY (COALESCE(last_attempt_at, first_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date
             ORDER BY ABS((COALESCE(last_attempt_at, first_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date - $1::date) ASC LIMIT 2`,
            [requestedRange.startDate]
          );
          if (adjRes.rows.length) {
            extraNote = ` | Latest Active Days: ` + adjRes.rows.map((x: any) => `${x.d}: ${x.l}L ₹${x.r}`).join(', ');
          }
        }
        blocks.push(
          `${scope.label.toUpperCase()} (${requestedRange.label}):\n` +
            this.formatSlice(requestedRange.label, stats) +
            extraNote
        );
      } else {
        const sevenDaysAgo = new Date(Date.now() - 6 * 86400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const [todayStats, weekStats, allStats, vsStats, giStats, mtStats] = await Promise.all([
          this.queryPeriodMetrics(istToday, istToday, ws.journeysTable, ws.metaTable),
          this.queryPeriodMetrics(sevenDaysAgo, istToday, ws.journeysTable, ws.metaTable),
          this.queryPeriodMetrics('2026-01-01', istToday, ws.journeysTable, ws.metaTable),
          this.queryPeriodMetrics('2026-01-01', istToday, 'demo_cj_vastu_shikhar_all', 'demo_meta_vastu_shikhar_all'),
          this.queryPeriodMetrics('2026-01-01', istToday, 'demo_cj_globalinch_all', 'demo_meta_globalinch_all'),
          this.queryPeriodMetrics('2026-01-01', istToday, 'demo_cj_mango_tree_astroshi', 'demo_meta_mango_tree_astroshi'),
        ]);
        blocks.push(
          `${scope.label.toUpperCase()} (FULL LIVE TELEMETRY):\n` +
            this.formatSlice(`TODAY (${istToday})`, todayStats) +
            '\n' +
            this.formatSlice(`LAST 7 DAYS`, weekStats) +
            '\n' +
            this.formatSlice(`OVERALL`, allStats) +
            `\n\nCOMPANY SPLIT (OVERALL):\n` +
            this.formatSlice('Vastu Shikhar', vsStats) +
            '\n' +
            this.formatSlice('GlobalInch', giStats) +
            '\n' +
            this.formatSlice('Mango Tree', mtStats)
        );
      }

      if (breakdowns.length > 0) {
        blocks.push(breakdowns.join('\n\n'));
      }

      return blocks.join('\n\n');
    } catch (err: any) {
      console.warn('[Groq Context Error]:', err?.message);
      return '';
    }
  }

  /**
   * Transcribe WhatsApp voice notes / audio messages using Groq Whisper (`whisper-large-v3-turbo`).
   */
  async transcribeAudioBuffer(
    tenantId: string = PRIMARY_TENANT_ID,
    audioBuffer: Buffer,
    mimeType: string = 'audio/ogg'
  ): Promise<string | null> {
    const cfg = await this.getRawConfig(tenantId);
    if (!cfg.effectiveKey || !audioBuffer || audioBuffer.length === 0) {
      return null;
    }

    const ext = mimeType.includes('mp4') || mimeType.includes('m4a')
      ? 'm4a'
      : mimeType.includes('mpeg') || mimeType.includes('mp3')
      ? 'mp3'
      : mimeType.includes('wav')
      ? 'wav'
      : 'ogg';

    const whisperModels = ['whisper-large-v3-turbo', 'whisper-large-v3'];
    for (const modelName of whisperModels) {
      try {
        const form = new FormData();
        const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/ogg' });
        form.append('file', blob, `voice_note.${ext}`);
        form.append('model', modelName);
        form.append(
          'prompt',
          'Hinglish & English business terms: GlobalInch, Vastu Wheel Report, Palmistry, Vastu Shikhar, Mango Tree, Razorpay, Meta Ads, AI Telemate, campaign, video ad, funnel, UPI, card, ROAS, leads, revenue, last month, first week.'
        );
        form.append('response_format', 'json');

        const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfg.effectiveKey}` },
          body: form,
        });
        const data: any = await res.json().catch(() => ({}));
        if (res.ok && data?.text) {
          return String(data.text).trim();
        }
        console.warn(`[Groq Whisper Fallback] ${modelName}:`, data?.error?.message || res.status);
      } catch (err: any) {
        console.warn(`[Groq Whisper Error] ${modelName}:`, err?.message);
      }
    }
    return null;
  }

  async callGroqCompletion(params: {
    apiKey: string;
    model: string;
    temperature: number;
    messages: GroqMessage[];
  }): Promise<{ content: string; tokensUsed: number; model: string }> {
    const candidateModels = Array.from(
      new Set([params.model || 'openai/gpt-oss-120b', ...FALLBACK_CHAT_MODELS])
    );

    let lastError = 'Groq API request failed';

    for (const modelName of candidateModels) {
      const effort = modelName.startsWith('qwen') ? 'none' : 'low';
      const payload: any = {
        model: modelName,
        messages: params.messages,
        temperature: params.temperature ?? 0.35,
        max_tokens: 480,
        reasoning_effort: effort,
      };

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(payload),
      });

      const data: any = await res.json().catch(() => ({}));
      if (res.ok) {
        let rawContent = String(data?.choices?.[0]?.message?.content || '').trim();
        rawContent = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        const content = rawContent.replace(/\*\*(.*?)\*\*/g, '*$1*');
        const tokensUsed = Number(data?.usage?.total_tokens || 0);
        if (content.length > 0) {
          return { content, tokensUsed, model: data?.model || modelName };
        }
        lastError = `${modelName} returned empty content`;
        console.warn(`[Groq Fallback] ${lastError}, trying next model...`);
        continue;
      }

      lastError = data?.error?.message || `Groq API HTTP ${res.status}`;
      const isRetryable =
        res.status === 429 ||
        res.status === 404 ||
        /rate limit|does not exist|not have access|decommissioned/i.test(lastError);

      if (!isRetryable) {
        throw new Error(lastError);
      }
      console.warn(`[Groq Fallback] ${modelName} failed (${lastError}), trying next model...`);
    }

    throw new Error(lastError);
  }

  async testConnection(
    tenantId: string = PRIMARY_TENANT_ID,
    opts?: {
      apiKey?: string;
      model?: string;
      prompt?: string;
      history?: GroqMessage[];
    }
  ) {
    const current = await this.getRawConfig(tenantId);
    const keyToUse =
      opts?.apiKey && !opts.apiKey.includes('••••') && opts.apiKey.trim()
        ? opts.apiKey.trim()
        : current.effectiveKey;

    if (!keyToUse) {
      throw new Error('Groq API key is required. Paste your gsk_... key first.');
    }

    const modelToUse = opts?.model || current.model || 'openai/gpt-oss-120b';
    const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const historyArr = (
      Array.isArray(opts?.history) && opts.history.length
        ? opts.history
        : [{ role: 'user' as const, content: opts?.prompt?.trim() || 'Hii' }]
    )
      .slice(-4)
      .map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 220) }));

    const lastUserText =
      [...historyArr].reverse().find((m) => m.role === 'user')?.content || 'Hii';
    const userOnlyThreadText = historyArr
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .join(' ');

    const liveContext = current.includeLiveTelemetry
      ? await this.buildMinimalContext(lastUserText, userOnlyThreadText, istToday)
      : '';

    const systemContent = [current.systemPrompt, `Today (IST): ${istToday}.`, liveContext]
      .filter(Boolean)
      .join('\n\n');

    const t0 = Date.now();
    const result = await this.callGroqCompletion({
      apiKey: keyToUse,
      model: modelToUse,
      temperature: current.temperature,
      messages: [{ role: 'system', content: systemContent }, ...historyArr],
    });

    return {
      ok: true,
      model: result.model,
      reply: result.content,
      tokensUsed: result.tokensUsed,
      latencyMs: Date.now() - t0,
    };
  }

  async generateInboundAutoReply(params: {
    tenantId?: string;
    senderPhone: string;
    senderName?: string;
    incomingText: string;
    conversationId?: string;
  }): Promise<{ reply: string; model: string; tokensUsed: number } | null> {
    const tenantId = params.tenantId || PRIMARY_TENANT_ID;
    const cfg = await this.getRawConfig(tenantId);
    if (!cfg.isEnabled || !cfg.effectiveKey) {
      return null;
    }

    const digits10 = params.senderPhone.replace(/\D/g, '').slice(-10);
    if (!digits10) return null;

    if (cfg.replyScope === 'AUTOMATION_RECIPIENTS_ONLY') {
      const allowedPhones = await this.getAutomationConfiguredPhones(tenantId);
      if (!allowedPhones.has(digits10)) {
        return null;
      }
    }

    const historyMsgs: GroqMessage[] = [];
    if (params.conversationId) {
      const recent = await db
        .select()
        .from(whatsappAiMessages)
        .where(eq(whatsappAiMessages.conversationId, params.conversationId))
        .orderBy(desc(whatsappAiMessages.sentAt))
        .limit(4);

      for (const m of recent.reverse()) {
        historyMsgs.push({
          role: m.senderType === 'CUSTOMER' ? 'user' : 'assistant',
          content: String(m.content || '').slice(0, 220),
        });
      }
    } else {
      historyMsgs.push({ role: 'user', content: params.incomingText });
    }

    const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const userOnlyThreadText = historyMsgs
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .join(' ');
    const liveContext = cfg.includeLiveTelemetry
      ? await this.buildMinimalContext(params.incomingText, userOnlyThreadText, istToday)
      : '';

    const systemContent = [cfg.systemPrompt, `Today (IST): ${istToday}.`, liveContext]
      .filter(Boolean)
      .join('\n\n');

    try {
      const aiRes = await this.callGroqCompletion({
        apiKey: cfg.effectiveKey,
        model: cfg.model,
        temperature: cfg.temperature,
        messages: [{ role: 'system', content: systemContent }, ...historyMsgs],
      });

      if (aiRes.content) {
        return { reply: aiRes.content, model: aiRes.model, tokensUsed: aiRes.tokensUsed };
      }
    } catch (err: any) {
      console.error('[Groq Auto-Reply Error]:', err?.message || err);
    }

    const range = extractRequestedDateRange(params.incomingText, istToday);
    if (range) {
      const stats = await this.queryPeriodMetrics(range.startDate, range.endDate);
      return {
        reply: `*GlobalInch · Vastu Wheel (${range.label})*\n\n• *Razorpay:* ${stats.leads} Leads (${stats.paid} Paid · ${stats.failed} Failed) | ₹${stats.grossRev.toLocaleString('en-IN')}\n• *Meta Ads:* ₹${stats.spend.toLocaleString('en-IN')} Spend | ${stats.roas}x ROAS\n• *AI Telemate:* ${stats.aiCalls} Calls | ₹${stats.aiRev.toLocaleString('en-IN')} Recovered`,
        model: 'postgresql-fallback',
        tokensUsed: 0,
      };
    }

    return {
      reply: 'Hello! Abhi ek second delay aa raha hai, please apna message dobara bhej dijiye.',
      model: 'fallback-notice',
      tokensUsed: 0,
    };
  }

  /**
   * Dedicated Dashboard Web Copilot endpoint (strictly isolated from WhatsApp AI).
   * Receives live frontend workspace/page/tab/date/user context so the 3D Copilot
   * always knows exactly where the user is and can guide them across every LeadPulse screen.
   */
  async dashboardCopilotChat(
    tenantId: string = PRIMARY_TENANT_ID,
    opts: {
      prompt: string;
      history?: GroqMessage[];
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
    }
  ) {
    const current = await this.getRawConfig(tenantId);
    const keyToUse = current.effectiveKey;
    if (!keyToUse) {
      throw new Error('Groq API key is not configured. Open WhatsApp QR & Groq to add your gsk_ key.');
    }

    const modelToUse = current.model || 'openai/gpt-oss-120b';
    const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const historyArr = (
      Array.isArray(opts.history) && opts.history.length
        ? opts.history
        : [{ role: 'user' as const, content: opts.prompt }]
    )
      .slice(-6)
      .map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 350) }));

    const lastUserText =
      [...historyArr].reverse().find((m) => m.role === 'user')?.content || opts.prompt;
    const userOnlyThreadText = historyArr
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .join(' ');

    const ui = opts.uiContext || {};
    const companyDisplay = ui.companyName || ui.companyCode || 'GlobalInch';
    const catsDisplay =
      Array.isArray(ui.categories) && ui.categories.length > 0
        ? ui.categories.join(', ')
        : 'Default';

    const screenBlock = [
      '=== CURRENT_USER_SCREEN (LIVE BROWSER STATE — 100% AUTHORITATIVE) ===',
      `Operating Company: ${companyDisplay} (${ui.companyCode || 'UNKNOWN'})`,
      `Selected Category / Vertical: ${catsDisplay}`,
      `Current Sidebar Menu / Page: ${ui.activeModuleLabel || ui.activeModuleId || 'Overview -> Dashboard'}`,
      ui.activeModuleId === 'dashboard' && ui.activeTab
        ? `Current Dashboard Sub-Tab: ${ui.activeTab}`
        : null,
      `Active Date Filter: ${ui.dateRangeLabel || 'All Time'}`,
      `Logged-in User: ${ui.userName || 'Admin'} (${ui.userRole || 'SUPER_ADMIN'})`,
      `Workspace Data Mode: ${
        ui.isLiveDataWorkspace
          ? 'LIVE SYNCED (Connected to PostgreSQL Meta Ads & Razorpay telemetry)'
          : 'ISOLATED WORKSPACE (0 synced records right now; all KPIs show ₹0 / 0 until data sync)'
      }`,
      `Today (IST): ${istToday}`,
    ]
      .filter(Boolean)
      .join('\n');

    const portalMap = [
      '=== LEADPULSE PORTAL NAVIGATION MAP ===',
      'Sidebar Modules (use exact [[NAV:moduleId|Button Label]] tags when pointing user to a screen):',
      '- [[NAV:dashboard|Dashboard]] (Overview -> Dashboard): Main KPI cards, Revenue Performance, Funnel, Top Meta Campaigns, Landing Funnel Efficiency, Recent Journeys. Tabs inside Dashboard: All Unified Overview, Meta Ads Intelligence, Razorpay Financial Gateway.',
      '- [[NAV:analytics|Analytics]] (Overview -> Analytics): Deep attribution, campaign & funnel breakdown analytics.',
      '- [[NAV:leads|Lead Management]] (Lead & Customers -> Lead Management): Full searchable leads table, 29 telemetry columns, filters, Excel export.',
      '- [[NAV:customers|Customer 360 CRM]] (Lead & Customers -> Customer 360 CRM): Customer profiles, lifecycle journeys, purchases & recovery history.',
      '- [[NAV:accounts|Accounts]] (Lead & Customers -> Accounts): Operating companies, categories & business unit accounts directory.',
      '- [[NAV:team|Team & Roles]] (Lead & Customers -> Team & Roles): Add/manage team members, assign roles & operating company/category access (e.g., Mango Tree, Vastu Shikhar, GlobalInch).',
      '- [[NAV:automation|Automation Hub]] (Lead & Customers -> Automation Hub): Automated workflows, payment failure recovery triggers & scheduled WhatsApp dispatches.',
      '- [[NAV:razorpay|Razorpay Gateway]] (Business & Growth -> Razorpay Gateway): Settlements, captured vs failed payments, refunds & gateway breakdown.',
      '- [[NAV:meta-ads|Meta Video Ads]] (Business & Growth -> Meta Video Ads): Meta ad creatives, video engagement, spend, CTR & ROAS.',
      '- [[NAV:reports|Revenue & Reports]] (Business & Growth -> Revenue & Reports): Period revenue statements & downloadable executive reports.',
      '- [[NAV:landing-pages|Landing Pages]] (Business & Growth -> Landing Pages): Funnel URLs (/fb4, /sales, /qr_direct) traffic & conversion rates.',
      '- [[NAV:ai-voice|AI Telemate]] (Business & Growth -> AI Telemate): AI voice calling queue, call statuses & recovered conversions.',
      '- [[NAV:wati|WhatsApp QR & Groq]] (Business & Growth -> WhatsApp QR & Groq): Baileys WhatsApp QR linking, WhatsApp inbox & WhatsApp Groq AI settings.',
      '- [[NAV:health|Integration Health]] (System & Access -> Integration Health): Live health status of PostgreSQL, Meta API, Razorpay & WhatsApp.',
      '- [[NAV:webhooks|Webhooks & APIs]] (System & Access -> Webhooks & APIs): Webhook URLs, secrets & API payload logs.',
      '- [[NAV:rbac|Team & Access]] (System & Access -> Team & Access): RBAC permission matrix — grant/revoke user access per company (GlobalInch / Vastu Shikhar / Mango Tree) & category.',
      '- [[NAV:audit|Audit Logs]] (System & Access -> Audit Logs): System security trail & admin activity logs.',
      '- [[NAV:settings|Settings]] (System & Access -> Settings): Workspace preferences & configuration.',
      'Top Bar Controls: Top-left Company & Category Switcher dropdown (to switch companies/categories or multi-select), Global Search (Ctrl+K), Date Range Picker (top-right), Profile Avatar menu (Switch Company / Sign Out).',
    ].join('\n');

    // Only query PostgreSQL GlobalInch telemetry if user asks telemetry metrics or is viewing live GlobalInch/ALL workspace
    const asksMetrics =
      /\b(rev|revenue|lead|leads|roas|spend|campaign|funnel|ad|ads|video|razorpay|fail|failed|refund|recover|summary|report|today|yesterday|nov|week|month|metric|stat|data|kitn[ae]|kitna|paisa)\b/i.test(
        lastUserText
      );
    let telemetryBlock = '';
    if (asksMetrics && current.includeLiveTelemetry) {
      const liveContext = await this.buildMinimalContext(
        lastUserText,
        userOnlyThreadText,
        istToday
      );
      if (liveContext) {
        telemetryBlock = `=== POSTGRESQL LIVE TELEMETRY (STRICTLY GLOBALINCH -> VASTU WHEEL REPORT ONLY) ===\n${liveContext}`;
      }
    }

    const dashboardSystemPrompt = [
      'You are LeadPulse Dashboard Copilot — the smart in-app AI guide inside the LeadPulse web portal.',
      'CRITICAL RULES:',
      '1. YOU ARE THE WEB DASHBOARD COPILOT (NOT the WhatsApp bot). Always understand the user is inside their browser looking at the LeadPulse SaaS interface.',
      '2. TRUTH ABOUT LOCATION: When asked where the user is ("main kaha hu", "kis company/category/page pe hu"), read CURRENT_USER_SCREEN strictly. NEVER claim GlobalInch if CURRENT_USER_SCREEN says Mango Tree or Vastu Shikhar!',
      '3. ACCESS & HOW-TO GUIDANCE: When asked how to grant company/category access (e.g., Mango Tree access) or find any feature, explain the exact navigation path clearly (Top Bar / Left Sidebar section -> item) and append up to 2 crisp action tags using the exact format [[NAV:moduleId|Short Label]] (e.g. [[NAV:rbac|Open Team & Access]] or [[NAV:team|Open Team & Roles]]).',
      '4. ZERO METRIC MIX-UP: If CURRENT_USER_SCREEN Workspace Data Mode is ISOLATED WORKSPACE (e.g. Mango Tree / Vastu Shikhar), clarify its KPIs are ₹0 / 0 awaiting sync — NEVER pass off GlobalInch figures as Mango Tree/Vastu Shikhar numbers.',
      '5. PRIVACY: Never output customer phone numbers, emails, or personal names.',
      '6. STYLE: Match the user language cleanly (Hinglish if they write Hindi/Hinglish, English if English). Be concise, crisp, and actionable using short bullet points or bold labels (*label*).',
      '',
      screenBlock,
      '',
      portalMap,
      telemetryBlock ? `\n${telemetryBlock}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const t0 = Date.now();
    const result = await this.callGroqCompletion({
      apiKey: keyToUse,
      model: modelToUse,
      temperature: Math.min(current.temperature ?? 0.3, 0.35),
      messages: [{ role: 'system', content: dashboardSystemPrompt }, ...historyArr],
    });

    return {
      ok: true,
      model: result.model,
      reply: result.content,
      tokensUsed: result.tokensUsed,
      latencyMs: Date.now() - t0,
    };
  }
}

export const groqAgentService = new GroqAgentService();
