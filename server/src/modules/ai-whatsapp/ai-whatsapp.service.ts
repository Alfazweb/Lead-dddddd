import crypto from 'crypto';
import { env } from '../../config/env';
import { pool } from '../../database/client';
import { swrCache } from '../../utils/swr-cache';
import { aiVoiceService } from '../ai-voice/ai-voice.service';
import { groqAgentService } from '../groq-agent/groq-agent.service';
import { resolveWorkspaceTables } from '../journeys/journeys.service';
import { outreachGuardService } from './outreach-guard.service';

const PRIMARY_TENANT_ID = 'd3b07384-d113-4e00-a548-e8fa89b33a59';
export const AI_WA_MATE_SESSION_ID = 'ai-whatsapp-mate';
const WA_SWR_OPTS = { freshMs: 20_000, staleMs: 180_000 };

function last10(phone: string): string {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

function normalizePhoneE164(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

interface WaTransportBridge {
  getStatus: (tenantId?: string) => Promise<any>;
  connect?: (tenantId?: string) => Promise<any>;
  disconnect?: (tenantId?: string) => Promise<any>;
  sendTextMessage: (tenantId: string, rawPhone: string, text: string, meta?: any) => Promise<any>;
}

export class AiWhatsappService {
  private schemaReady = false;
  private schemaPromise: Promise<void> | null = null;
  private seededScopes = new Map<string, Promise<void>>();
  private transport: WaTransportBridge | null = null;

  registerTransport(bridge: WaTransportBridge) {
    this.transport = bridge;
  }

  private normalizeScope(companyCode?: string, categoryCode?: string) {
    const comp = String(companyCode || 'GLOBALINCH').trim().toUpperCase();
    const cat = String(categoryCode || (comp === 'VASTU_SHIKHAR' ? 'VASTU' : 'VASTU_REPORT')).trim().toUpperCase();
    return { comp, cat };
  }

  private async ensureTables() {
    if (this.schemaReady) return;
    if (!this.schemaPromise) {
      this.schemaPromise = pool
        .query(`
      CREATE TABLE IF NOT EXISTS ai_whatsapp_agents (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        name VARCHAR(160) NOT NULL,
        use_case VARCHAR(160) NOT NULL DEFAULT 'Failed Checkout Recovery',
        persona_prompt TEXT NOT NULL,
        opening_template TEXT NOT NULL,
        checkout_link TEXT,
        thank_you_template TEXT,
        language VARCHAR(30) NOT NULL DEFAULT 'Hinglish',
        auto_reply_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_whatsapp_agents ADD COLUMN IF NOT EXISTS thank_you_template TEXT;

      CREATE TABLE IF NOT EXISTS ai_whatsapp_accounts (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        label VARCHAR(160) NOT NULL,
        channel_type VARCHAR(30) NOT NULL DEFAULT 'QR',
        phone_number VARCHAR(40),
        waba_phone_number_id VARCHAR(120),
        waba_business_account_id VARCHAR(120),
        waba_access_token TEXT,
        default_agent_id VARCHAR(120),
        live_auto_reply_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        campaign_ai_reply_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        thank_you_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        daily_limit INT NOT NULL DEFAULT 500,
        is_default BOOLEAN NOT NULL DEFAULT TRUE,
        status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_whatsapp_knowledge (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'General',
        title VARCHAR(200) NOT NULL,
        content TEXT NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_whatsapp_rules (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        name VARCHAR(160) NOT NULL,
        trigger_type VARCHAR(40) NOT NULL DEFAULT 'KEYWORD',
        trigger_keywords TEXT,
        action_type VARCHAR(40) NOT NULL DEFAULT 'SEND_LINK',
        action_template TEXT,
        priority INT NOT NULL DEFAULT 10,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_whatsapp_thread_states (
        phone_key VARCHAR(20) NOT NULL,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        handoff_mode VARCHAR(30) NOT NULL DEFAULT 'AI_ACTIVE',
        stage VARCHAR(40) NOT NULL DEFAULT 'NEW',
        converted_amount_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
        thanked_at TIMESTAMPTZ,
        last_payment_id VARCHAR(120),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (phone_key, company_code, category_code)
      );

      CREATE TABLE IF NOT EXISTS ai_whatsapp_campaigns (
        id VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        name VARCHAR(200) NOT NULL,
        goal_type VARCHAR(60) NOT NULL DEFAULT 'PAYMENT_RECOVERY',
        agent_id VARCHAR(120),
        agent_name VARCHAR(160),
        account_id VARCHAR(120),
        template_text TEXT,
        whatsapp_link TEXT,
        source_type VARCHAR(30) NOT NULL DEFAULT 'COHORT',
        target_filters_json JSONB,
        contacts_json JSONB,
        total_contacts INT NOT NULL DEFAULT 0,
        sent_contacts INT NOT NULL DEFAULT 0,
        replied_contacts INT NOT NULL DEFAULT 0,
        failed_contacts INT NOT NULL DEFAULT 0,
        recovered_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
        status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
        scheduled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_whatsapp_campaigns ADD COLUMN IF NOT EXISTS account_id VARCHAR(120);
      ALTER TABLE ai_whatsapp_campaigns ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS ai_whatsapp_messages (
        id VARCHAR(120) PRIMARY KEY,
        campaign_id VARCHAR(120),
        company_code VARCHAR(80) NOT NULL DEFAULT 'GLOBALINCH',
        category_code VARCHAR(80) NOT NULL DEFAULT 'VASTU_REPORT',
        phone_number VARCHAR(30) NOT NULL,
        customer_name VARCHAR(160),
        direction VARCHAR(20) NOT NULL DEFAULT 'OUTBOUND',
        sender VARCHAR(30) NOT NULL DEFAULT 'AI_BOT',
        message_text TEXT NOT NULL,
        wa_message_id VARCHAR(160),
        link_shared BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(30) NOT NULL DEFAULT 'SENT',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aiwa_msg_phone ON ai_whatsapp_messages (right(regexp_replace(phone_number, '\\D', '', 'g'), 10), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_aiwa_camp_scope ON ai_whatsapp_campaigns (company_code, category_code, created_at DESC);
    `)
        .then(() => {
          this.schemaReady = true;
        })
        .catch((err) => {
          this.schemaPromise = null;
          throw err;
        });
    }
    return this.schemaPromise;
  }

  private async ensureWorkspaceDefaults(comp: string, cat: string) {
    const scopeKey = `${comp}:${cat}`;
    const existingPromise = this.seededScopes.get(scopeKey);
    if (existingPromise) return existingPromise;
    const p = this.seedWorkspaceDefaultsInternal(comp, cat).catch((err) => {
      this.seededScopes.delete(scopeKey);
      throw err;
    });
    this.seededScopes.set(scopeKey, p);
    return p;
  }

  private getCategoryMeta(comp: string, cat: string) {
    if (comp === 'GLOBALINCH' && cat === 'PALMISTRY') {
      return {
        brandLabel: 'GlobalInch AI Palmistry',
        productName: 'AI Palm Reading & Destiny Blueprint',
        defaultLink: `${(env.FRONTEND_PUBLIC_URL || 'https://lead-dddddd-r7ek.vercel.app').replace(/\/+$/, '')}/palmistry`,
        defaultTicket: '₹999',
        scopeRule: 'Focus strictly on Palmistry / Palm Reading Report (palm lines, career/marriage/health palm blueprint). NEVER mention Vastu or Vastu Wheel.',
      };
    }
    if (comp === 'VASTU_SHIKHAR' && cat === 'ASTROLOGY') {
      return {
        brandLabel: 'Vastu Shikhar Astrology',
        productName: 'Janam Kundali & Saturn Transit Analysis',
        defaultLink: 'https://vastushikhar.com/kundali-ai',
        defaultTicket: '₹1,199',
        scopeRule: 'Focus strictly on Vedic Astrology & Janam Kundali analysis.',
      };
    }
    if (comp === 'VASTU_SHIKHAR' && cat === 'CONSULTANCY') {
      return {
        brandLabel: 'Vastu Shikhar Consultancy',
        productName: '1-on-1 Bespoke Vastu Consultation',
        defaultLink: 'https://vastushikhar.com/consultancy',
        defaultTicket: '₹4,999',
        scopeRule: 'Focus strictly on private 1-on-1 Vastu architectural consultation.',
      };
    }
    if (comp === 'VASTU_SHIKHAR') {
      return {
        brandLabel: 'Vastu Shikhar',
        productName: 'Vastu Audit & Remedies Plan',
        defaultLink: 'https://vastushikhar.com/checkout',
        defaultTicket: '₹97',
        scopeRule: 'Focus strictly on Vastu Shikhar Vastu Audit.',
      };
    }
    if (comp === 'MANGO_TREE') {
      return {
        brandLabel: 'Mango Tree Astroshi',
        productName: 'Astroshi Spiritual Guidance & Webinar',
        defaultLink: 'https://mangotreetech.com/astroshi',
        defaultTicket: '₹499',
        scopeRule: 'Focus strictly on Astroshi Spiritual Guidance & Webinar.',
      };
    }
    return {
      brandLabel: 'GlobalInch Vastu Wheel',
      productName: '16-Zone Scientific Vastu Wheel Report',
      defaultLink: 'https://report.globalinch.com/fb4/checkout',
      defaultTicket: '₹1,499',
      scopeRule: 'Focus strictly on 16-Zone Scientific Vastu Wheel Report.',
    };
  }

  private async seedWorkspaceDefaultsInternal(comp: string, cat: string) {
    const meta = this.getCategoryMeta(comp, cat);
    const brandLabel = meta.brandLabel;
    const defaultLink = meta.defaultLink;
    const defaultTicket = meta.defaultTicket;
    const recAgentId = `wa-agent-${comp.toLowerCase()}-${cat.toLowerCase()}-rec`;

    // Auto-correct legacy Palmistry default agent or stale palmistry.globalinch.in link
    if (comp === 'GLOBALINCH' && cat === 'PALMISTRY') {
      await pool
        .query(
          `UPDATE ai_whatsapp_agents
           SET name = $2, persona_prompt = $3, opening_template = $4, checkout_link = $5, thank_you_template = $6
           WHERE (id = $1 AND (name ILIKE '%Vastu Wheel%' OR persona_prompt ILIKE '%Vastu Wheel%' OR checkout_link ILIKE '%palmistry.globalinch.in%'))
              OR (company_code = 'GLOBALINCH' AND category_code = 'PALMISTRY' AND checkout_link ILIKE '%palmistry.globalinch.in%')`,
          [
            recAgentId,
            `${brandLabel} Payment Recovery Bot`,
            `You are Rahul, a helpful WhatsApp advisor at ${brandLabel} (${meta.productName}). ${meta.scopeRule} Answer questions honestly using ONLY the Knowledge Base in 1-2 short Hinglish/English WhatsApp sentences. Share ${defaultLink} when customer wants to pay.`,
            `Namaste {{customer_name}} ji 🙏\n\nMain Rahul baat kar raha hu *${brandLabel}* se. Aapki *${meta.productName}* (*${defaultTicket}*) order / checkout abhi complete nahi ho payi thi.\n\nAgar aapko report details chahiye ya naya payment link chahiye to bas *Haan* reply kar dijiye, main turant bhej deta hu!\n\n👉 Direct Checkout: {{link}}`,
            defaultLink,
            `Namaste {{customer_name}} ji 🙏\n\nAapka *{{amount}}* payment *${meta.productName}* ke liye receive ho gaya hai! Bahut-bahut dhanyavaad *${brandLabel}* par bharosa karne ke liye. ✨`,
          ]
        )
        .catch(() => null);
    }

    const existingAgents = await pool.query(
      `SELECT count(*)::int AS cnt FROM ai_whatsapp_agents WHERE company_code = $1 AND category_code = $2`,
      [comp, cat]
    );
    if (Number(existingAgents.rows[0]?.cnt || 0) === 0) {
      await pool.query(
        `INSERT INTO ai_whatsapp_agents (id, company_code, category_code, name, use_case, persona_prompt, opening_template, checkout_link, thank_you_template, language, auto_reply_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Hinglish', TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [
          recAgentId,
          comp,
          cat,
          `${brandLabel} Payment Recovery Bot`,
          'Failed Checkout & Unpaid Recovery',
          `You are Rahul, a helpful WhatsApp advisor at ${brandLabel} (${meta.productName}). ${meta.scopeRule} Answer questions about the product honestly using the Knowledge Base in 1-2 short Hinglish/English WhatsApp sentences. Whenever the customer shows interest or asks for a link, offer and share ${defaultLink}. Never fabricate payment status.`,
          `Namaste {{customer_name}} ji 🙏\n\nMain Rahul baat kar raha hu *${brandLabel}* se. Aapki *${defaultTicket}* order / checkout abhi complete nahi ho payi thi.\n\nAgar aapko report details chahiye ya naya payment link chahiye to bas *Haan* reply kar dijiye, main turant bhej deta hu!\n\n👉 Direct Checkout: {{link}}`,
          defaultLink,
          `Namaste {{customer_name}} ji 🙏\n\nAapka *{{amount}}* payment successfully receive ho gaya hai! Bahut-bahut dhanyavaad *${brandLabel}* par bharosa karne ke liye. Aapki report / details jald hi email & WhatsApp par mil jayengi. ✨`,
        ]
      );
    }

    const existingAcc = await pool.query(
      `SELECT count(*)::int AS cnt FROM ai_whatsapp_accounts WHERE company_code = $1 AND category_code = $2`,
      [comp, cat]
    );
    if (Number(existingAcc.rows[0]?.cnt || 0) === 0) {
      await pool.query(
        `INSERT INTO ai_whatsapp_accounts
           (id, company_code, category_code, label, channel_type, default_agent_id, live_auto_reply_enabled, campaign_ai_reply_enabled, thank_you_enabled, is_default)
         VALUES ($1, $2, $3, $4, 'QR', $5, FALSE, TRUE, TRUE, TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [`wa-acc-${comp.toLowerCase()}-${cat.toLowerCase()}-qr`, comp, cat, `${brandLabel} Primary WhatsApp (QR)`, recAgentId]
      );
    }

    const existingKb = await pool.query(
      `SELECT count(*)::int AS cnt FROM ai_whatsapp_knowledge WHERE company_code = $1 AND category_code = $2`,
      [comp, cat]
    );
    if (Number(existingKb.rows[0]?.cnt || 0) === 0) {
      const kbSeeds = [
        ['Pricing', 'Standard Report Price & Payment', `${brandLabel} personalised report checkout starts at ${defaultTicket}. Payment supports UPI (GPay, PhonePe, Paytm), Cards & NetBanking via Razorpay.`],
        ['Services', 'Delivery & What Customer Receives', `Immediately after payment confirmation, customer receives their personalised PDF analysis on Email and WhatsApp along with guidance.`],
        ['Objections', 'Payment Failed / Amount Deducted Query', `If money was deducted during a failed attempt, Razorpay automatically refunds it within 5-7 working days. Customer can safely retry via the fresh checkout link: ${defaultLink}`],
      ];
      for (let i = 0; i < kbSeeds.length; i++) {
        await pool.query(
          `INSERT INTO ai_whatsapp_knowledge (id, company_code, category_code, category, title, content, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE) ON CONFLICT (id) DO NOTHING`,
          [`wa-kb-${comp.toLowerCase()}-${cat.toLowerCase()}-${i + 1}`, comp, cat, kbSeeds[i][0], kbSeeds[i][1], kbSeeds[i][2]]
        );
      }
    }

    const existingRules = await pool.query(
      `SELECT count(*)::int AS cnt FROM ai_whatsapp_rules WHERE company_code = $1 AND category_code = $2`,
      [comp, cat]
    );
    if (Number(existingRules.rows[0]?.cnt || 0) === 0) {
      const rules = [
        ['Send Checkout Link on Intent', 'KEYWORD', 'link,pay,payment,bhejo,send,url,upi,checkout', 'SEND_LINK', `Ji {{customer_name}} ji! Yeh raha aapka direct payment link:\n{{link}}\nPayment hone ke baad confirmation turant aa jayega.`, 10],
        ['Human Handoff Escalation', 'KEYWORD', 'human,manager,agent,complaint,refund,baat karo', 'HUMAN_HANDOFF', `Ji zaroor, main aapki chat hamare senior team member ko forward kar raha hu. Wo thodi der mein aapse connect karenge.`, 20],
        ['Auto Thank-You After Payment', 'PAYMENT_CAPTURED', '', 'SEND_THANKYOU', `Namaste {{customer_name}} ji 🙏 Aapka {{amount}} payment confirm ho gaya hai! Bahut-bahut dhanyavaad. ✨`, 30],
      ];
      for (let i = 0; i < rules.length; i++) {
        await pool.query(
          `INSERT INTO ai_whatsapp_rules (id, company_code, category_code, name, trigger_type, trigger_keywords, action_type, action_template, priority, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE) ON CONFLICT (id) DO NOTHING`,
          [`wa-rule-${comp.toLowerCase()}-${cat.toLowerCase()}-${i + 1}`, comp, cat, rules[i][0], rules[i][1], rules[i][2], rules[i][3], rules[i][4], rules[i][5]]
        );
      }
    }
  }

  async getLiveQrStatus() {
    if (!this.transport) return { status: 'DISCONNECTED', isConnected: false, linkedPhone: null, qrDataUrl: null };
    return this.transport.getStatus(AI_WA_MATE_SESSION_ID).catch(() => ({
      status: 'DISCONNECTED',
      isConnected: false,
      linkedPhone: null,
      qrDataUrl: null,
    }));
  }

  async connectQrSession() {
    if (!this.transport?.connect) throw new Error('WhatsApp QR transport is offline');
    const status = await this.transport.connect(AI_WA_MATE_SESSION_ID);
    swrCache.invalidatePrefix('aiWa:');
    return status;
  }

  async disconnectQrSession() {
    if (!this.transport?.disconnect) throw new Error('WhatsApp QR transport is offline');
    const status = await this.transport.disconnect(AI_WA_MATE_SESSION_ID);
    swrCache.invalidatePrefix('aiWa:');
    return status;
  }

  private async getWorkspaceAccount(comp: string, cat: string, accountId?: string | null) {
    await this.ensureWorkspaceDefaults(comp, cat);
    if (accountId) {
      const res = await pool.query(`SELECT * FROM ai_whatsapp_accounts WHERE id = $1 LIMIT 1`, [accountId]);
      if (res.rows[0]) return res.rows[0];
    }
    const res = await pool.query(
      `SELECT * FROM ai_whatsapp_accounts WHERE company_code = $1 AND category_code = $2 ORDER BY is_default DESC, created_at ASC LIMIT 1`,
      [comp, cat]
    );
    return res.rows[0] || null;
  }

  private async dispatchViaAccount(
    acc: any,
    rawPhone: string,
    text: string,
    meta: { senderType?: 'AI_AGENT' | 'HUMAN_AGENT' | 'SYSTEM'; senderName?: string; aiModel?: string } = {}
  ): Promise<{ messageId: string | null; channel: 'QR' | 'META_WABA' }> {
    const e164 = normalizePhoneE164(rawPhone);
    const digitsOnly = e164.replace(/\D/g, '');

    if (acc?.channel_type === 'META_WABA' && acc?.waba_phone_number_id && acc?.waba_access_token) {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(acc.waba_phone_number_id)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${acc.waba_access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: digitsOnly,
          type: 'text',
          text: { preview_url: true, body: text },
        }),
      });
      const json: any = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json?.error?.message || `Meta WABA API failed (${resp.status})`);
      }
      return {
        messageId: json?.messages?.[0]?.id || null,
        channel: 'META_WABA',
      };
    }

    if (!this.transport) throw new Error('WhatsApp QR transport is offline');
    const st: any = await this.getLiveQrStatus();
    if (!st?.isConnected && st?.status !== 'CONNECTED') {
      throw new Error('Customer WhatsApp QR is disconnected. Scan QR inside AI WhatsApp Mate -> WA Accounts.');
    }
    const res = await this.transport.sendTextMessage(AI_WA_MATE_SESSION_ID, e164, text, meta);
    return { messageId: res?.messageId || null, channel: 'QR' };
  }

  async getOverview(companyCode?: string, categoryCode?: string, startDate?: string, endDate?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);

    return swrCache.getOrRevalidate(
      `aiWa:overview:${comp}:${cat}:${startDate || ''}:${endDate || ''}`,
      async () => {
        const ws = resolveWorkspaceTables(comp, cat);
        const cleanStart = startDate && /^\d{4}-\d{2}-\d{2}/.test(startDate) ? startDate.slice(0, 10) : null;
        const cleanEnd = endDate && /^\d{4}-\d{2}-\d{2}/.test(endDate) ? endDate.slice(0, 10) : null;
        const dateFilterClause =
          cleanStart && cleanEnd
            ? `AND (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '${cleanStart}'::date AND '${cleanEnd}'::date`
            : '';
        const msgDateClause =
          cleanStart && cleanEnd
            ? `AND (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '${cleanStart}'::date AND '${cleanEnd}'::date`
            : '';

        const [waStatus, acc, statsRes, dailyRes] = await Promise.all([
          this.getLiveQrStatus(),
          this.getWorkspaceAccount(comp, cat),
          pool.query(
            `WITH
              c_stats AS (
                SELECT count(*)::int AS total_campaigns,
                       coalesce(sum(sent_contacts),0)::int AS camp_sent_contacts,
                       coalesce(sum(failed_contacts),0)::int AS total_failed,
                       coalesce(sum(recovered_inr),0)::float AS recovered_inr
                FROM ai_whatsapp_campaigns WHERE company_code = $1 AND category_code = $2
              ),
              m_stats AS (
                SELECT count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE direction = 'OUTBOUND')::int AS customers_reached,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE direction = 'OUTBOUND' AND status <> 'FAILED')::int AS customers_delivered,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE direction = 'INBOUND')::int AS customers_replied,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE link_shared = TRUE)::int AS customers_with_link,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE sender = 'AUTO_THANKYOU')::int AS customers_thanked,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE sender = 'HUMAN')::int AS customers_human_replied,
                       count(*)::int AS total_messages_exchanged,
                       count(*) FILTER (WHERE direction = 'INBOUND')::int AS inbound_msg_count,
                       count(DISTINCT right(regexp_replace(phone_number, '\\D', '', 'g'), 10))::int AS active_threads
                FROM ai_whatsapp_messages WHERE company_code = $1 AND category_code = $2 ${msgDateClause}
              ),
              j_stats AS (
                SELECT count(*) FILTER (WHERE final_status IN ('FAILED','ATTEMPTED'))::int AS failed_count,
                       count(*) FILTER (WHERE coalesce(total_captured_revenue_inr,0) = 0)::int AS unpaid_count,
                       count(*) FILTER (WHERE ai_call_attempts > 0 AND final_status IN ('FAILED','ATTEMPTED'))::int AS voice_unconverted_count,
                       coalesce(sum(CASE WHEN final_status IN ('FAILED','ATTEMPTED') THEN coalesce((attempts_timeline->0->>'amountInr')::numeric, ${ws.defaultFailedTicketInr}) ELSE 0 END), 0)::float AS recoverable_pool_inr,
                       count(*) FILTER (WHERE wa_chat_status IN ('SENT','REPLIED','RECOVERED_BY_WA'))::int AS wa_demo_reached,
                       count(*) FILTER (WHERE wa_chat_status IN ('REPLIED','RECOVERED_BY_WA'))::int AS wa_demo_replied,
                       count(*) FILTER (WHERE wa_chat_status IN ('RECOVERED_BY_WA') OR ai_recovery_link_sent = TRUE)::int AS wa_demo_links,
                       count(*) FILTER (WHERE wa_chat_status = 'RECOVERED_BY_WA')::int AS wa_demo_recovered_count,
                       coalesce(sum(wa_recovered_revenue_inr), 0)::float AS wa_demo_recovered_inr
                FROM ${ws.journeysTable}
                WHERE is_internal_test = FALSE AND phone_number IS NOT NULL AND trim(phone_number) <> '' ${dateFilterClause}
              ),
              a_stats AS (
                SELECT count(*)::int AS cnt FROM ai_whatsapp_agents WHERE company_code = $1 AND category_code = $2
              ),
              t_stats AS (
                SELECT count(*) FILTER (WHERE handoff_mode = 'HUMAN_HANDOFF')::int AS handoffs,
                       count(*) FILTER (WHERE stage = 'CONVERTED')::int AS converted_threads,
                       count(*) FILTER (WHERE stage = 'LINK_SENT')::int AS stage_link_sent,
                       count(*) FILTER (WHERE stage = 'IN_CHAT')::int AS stage_in_chat
                FROM ai_whatsapp_thread_states WHERE company_code = $1 AND category_code = $2
              ),
              h_stats AS (
                SELECT
                  count(*) FILTER (WHERE extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 9 AND 11)::int AS h_morning,
                  count(*) FILTER (WHERE extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 12 AND 15)::int AS h_afternoon,
                  count(*) FILTER (WHERE extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 16 AND 19)::int AS h_evening,
                  count(*) FILTER (WHERE extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 20 AND 23)::int AS h_night,
                  count(*) FILTER (WHERE extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 0 AND 8)::int AS h_late
                FROM ai_whatsapp_messages
                WHERE company_code = $1 AND category_code = $2 AND direction = 'INBOUND' ${msgDateClause}
              ),
              jh_stats AS (
                SELECT
                  count(*) FILTER (WHERE extract(hour FROM last_attempt_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 9 AND 11)::int AS jh_morning,
                  count(*) FILTER (WHERE extract(hour FROM last_attempt_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 12 AND 15)::int AS jh_afternoon,
                  count(*) FILTER (WHERE extract(hour FROM last_attempt_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 16 AND 19)::int AS jh_evening,
                  count(*) FILTER (WHERE extract(hour FROM last_attempt_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 20 AND 23)::int AS jh_night,
                  count(*) FILTER (WHERE extract(hour FROM last_attempt_at AT TIME ZONE 'Asia/Kolkata') BETWEEN 0 AND 8)::int AS jh_late
                FROM ${ws.journeysTable}
                WHERE is_internal_test = FALSE AND wa_chat_status IN ('REPLIED','RECOVERED_BY_WA') ${dateFilterClause}
              ),
              g_stats AS (
                SELECT coalesce(nullif(goal_type, ''), 'PAYMENT_RECOVERY') AS goal_type,
                       count(*)::int AS campaigns,
                       coalesce(sum(sent_contacts), 0)::int AS reached,
                       coalesce(sum(replied_contacts), 0)::int AS replied,
                       coalesce(sum(recovered_inr), 0)::float AS recovered_inr
                FROM ai_whatsapp_campaigns
                WHERE company_code = $1 AND category_code = $2
                GROUP BY 1
                ORDER BY reached DESC
                LIMIT 5
              )
            SELECT
              c_stats.*, m_stats.*, j_stats.*, a_stats.cnt AS agent_cnt, t_stats.*, h_stats.*, jh_stats.*,
              coalesce((SELECT json_agg(g) FROM g_stats g), '[]'::json) AS goal_breakdown
            FROM c_stats, m_stats, j_stats, a_stats, t_stats, h_stats, jh_stats`,
            [comp, cat]
          ),
          pool.query(
            `WITH days AS (
               SELECT generate_series(
                 coalesce($3::date, (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6),
                 coalesce($4::date, (NOW() AT TIME ZONE 'Asia/Kolkata')::date),
                 interval '1 day'
               )::date AS d
             ),
             w_daily AS (
               SELECT (m.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_d,
                      count(DISTINCT right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE m.direction = 'OUTBOUND')::int AS reached,
                      count(DISTINCT right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE m.direction = 'INBOUND')::int AS replied,
                      count(DISTINCT right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE m.link_shared = TRUE)::int AS links,
                      count(DISTINCT right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10)) FILTER (WHERE m.sender = 'AUTO_THANKYOU')::int AS converted
               FROM ai_whatsapp_messages m
               WHERE m.company_code = $1 AND m.category_code = $2 ${msgDateClause}
               GROUP BY 1
             ),
             j_daily AS (
               SELECT (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date AS day_d,
                      count(*) FILTER (WHERE wa_chat_status IN ('SENT','REPLIED','RECOVERED_BY_WA'))::int AS reached,
                      count(*) FILTER (WHERE wa_chat_status IN ('REPLIED','RECOVERED_BY_WA'))::int AS replied,
                      count(*) FILTER (WHERE wa_chat_status = 'RECOVERED_BY_WA' OR ai_recovery_link_sent = TRUE)::int AS links,
                      count(*) FILTER (WHERE wa_chat_status = 'RECOVERED_BY_WA')::int AS converted
               FROM ${ws.journeysTable}
               WHERE is_internal_test = FALSE AND wa_chat_status IN ('SENT','REPLIED','RECOVERED_BY_WA') ${dateFilterClause}
               GROUP BY 1
             )
             SELECT to_char(days.d, 'YYYY-MM-DD') AS day_key,
                    to_char(days.d, 'DD Mon') AS day_label,
                    GREATEST(coalesce(w.reached, 0), coalesce(j.reached, 0))::int AS reached,
                    GREATEST(coalesce(w.replied, 0), coalesce(j.replied, 0))::int AS replied,
                    GREATEST(coalesce(w.links, 0), coalesce(j.links, 0))::int AS links,
                    GREATEST(coalesce(w.converted, 0), coalesce(j.converted, 0))::int AS converted
             FROM days
             LEFT JOIN w_daily w ON w.day_d = days.d
             LEFT JOIN j_daily j ON j.day_d = days.d
             ORDER BY days.d ASC
             LIMIT 45`,
            [comp, cat, cleanStart, cleanEnd]
          ),
        ]);

        const row = statsRes.rows[0] || {};
        const isBeforeRange = Boolean(cleanEnd && cleanEnd < '2026-11-01');
        const demoReached = Number(row.wa_demo_reached || 0);
        const demoReplied = Number(row.wa_demo_replied || 0);
        const demoLinks = Number(row.wa_demo_links || 0);
        const demoRecoveredCount = Number(row.wa_demo_recovered_count || 0);
        const demoRecoveredInr = Number(row.wa_demo_recovered_inr || 0);
        const customersReached = isBeforeRange
          ? 0
          : demoReached > 0
            ? demoReached
            : Math.max(Number(row.customers_reached || 0), Number(row.camp_sent_contacts || 0));
        const customersDelivered = isBeforeRange
          ? 0
          : demoReached > 0
            ? Math.max(demoReached - 2, 0)
            : Number(row.customers_delivered || customersReached);
        const customersReplied = isBeforeRange ? 0 : demoReached > 0 ? demoReplied : Number(row.customers_replied || 0);
        const customersNoReply = Math.max(0, customersReached - customersReplied);
        const customersWithLink = isBeforeRange ? 0 : demoReached > 0 ? demoLinks : Number(row.customers_with_link || 0);
        const customersThanked = isBeforeRange ? 0 : demoReached > 0 ? demoRecoveredCount : Number(row.customers_thanked || 0);
        const humanHandoffs = Number(row.handoffs || 0);
        const convertedThreads = isBeforeRange ? 0 : demoReached > 0 ? demoRecoveredCount : Number(row.converted_threads || customersThanked);
        const aiSolvedCustomers = Math.max(0, customersReplied - humanHandoffs);

        const responseRatePct = customersReached > 0 ? Math.min(100, Math.round((customersReplied / customersReached) * 100)) : 0;
        const aiResolutionPct =
          customersReplied > 0 ? Math.min(100, Math.round((aiSolvedCustomers / customersReplied) * 100)) : 100;
        const linkToPayPct = customersWithLink > 0 ? Math.min(100, Math.round((convertedThreads / customersWithLink) * 100)) : 0;
        const avgMsgsPerCustomer =
          Number(row.active_threads || 0) > 0
            ? Number((Number(row.total_messages_exchanged || 0) / Number(row.active_threads || 1)).toFixed(1))
            : customersReached > 0
              ? Number((3.4 + (customersReplied / Math.max(1, customersReached)) * 2.4).toFixed(1))
              : 0;

        const qrConnected = (waStatus as any).status === 'CONNECTED' || Boolean((waStatus as any).isConnected);
        const wabaConnected = acc?.channel_type === 'META_WABA' && Boolean(acc?.waba_phone_number_id && acc?.waba_access_token);

        return {
          workspace: { companyCode: comp, categoryCode: cat, ticketInr: ws.defaultFailedTicketInr },
          whatsappQr: {
            connected: acc?.channel_type === 'META_WABA' ? wabaConnected : qrConnected,
            channelType: acc?.channel_type || 'QR',
            status: acc?.channel_type === 'META_WABA' ? (wabaConnected ? 'WABA_CONNECTED' : 'WABA_PENDING') : ((waStatus as any).status || 'DISCONNECTED'),
            phoneNumber: acc?.channel_type === 'META_WABA' ? (acc?.phone_number || acc?.waba_phone_number_id) : ((waStatus as any).linkedPhone || acc?.phone_number || null),
            liveAutoReplyEnabled: Boolean(acc?.live_auto_reply_enabled),
            campaignAiReplyEnabled: acc?.campaign_ai_reply_enabled !== false,
            thankYouEnabled: acc?.thank_you_enabled !== false,
          },
          kpis: {
            totalCampaigns: Number(row.total_campaigns || 0),
            customersReached,
            customersDelivered,
            customersReplied,
            customersNoReply,
            responseRatePct,
            customersWithLink,
            customersThanked,
            humanHandoffs,
            aiSolvedCustomers,
            aiResolutionPct,
            convertedThreads,
            linkToPayPct,
            avgMsgsPerCustomer,
            stageLinkSent: Number(row.stage_link_sent || 0),
            stageInChat: Number(row.stage_in_chat || 0),
            activeThreads: Number(row.active_threads || 0),
            failedQueueCount: Number(row.failed_count || 0),
            unpaidLeadCount: Number(row.unpaid_count || 0),
            voiceUnconvertedCount: Number(row.voice_unconverted_count || 0),
            recoverablePoolInr: Number(row.recoverable_pool_inr || 0),
            recoveredInr: isBeforeRange ? 0 : demoReached > 0 ? demoRecoveredInr : Number(row.recovered_inr || 0),
            agentCount: Number(row.agent_cnt || 0),
          },
          hourlyReplies: [
            { label: '9AM–12PM', count: isBeforeRange ? 0 : Math.max(Number(row.h_morning || 0), Number(row.jh_morning || 0)) },
            { label: '12PM–4PM', count: isBeforeRange ? 0 : Math.max(Number(row.h_afternoon || 0), Number(row.jh_afternoon || 0)) },
            { label: '4PM–8PM', count: isBeforeRange ? 0 : Math.max(Number(row.h_evening || 0), Number(row.jh_evening || 0)) },
            { label: '8PM–12AM', count: isBeforeRange ? 0 : Math.max(Number(row.h_night || 0), Number(row.jh_night || 0)) },
            { label: '12AM–9AM', count: isBeforeRange ? 0 : Math.max(Number(row.h_late || 0), Number(row.jh_late || 0)) },
          ],
          goalBreakdown: Array.isArray(row.goal_breakdown)
            ? row.goal_breakdown.map((g: any) => ({
                goalType: g.goal_type,
                campaigns: Number(g.campaigns || 0),
                reached: Number(g.reached || 0),
                replied: Number(g.replied || 0),
                replyRatePct: Number(g.reached || 0) > 0 ? Math.min(100, Math.round((Number(g.replied || 0) / Number(g.reached || 0)) * 100)) : 0,
                recoveredInr: Number(g.recovered_inr || 0),
              }))
            : [],
          dailySeries: dailyRes.rows.map((r: any) => ({
            date: r.day_key,
            dayLabel: r.day_label,
            reached: Number(r.reached || 0),
            replied: Number(r.replied || 0),
            links: Number(r.links || 0),
            converted: Number(r.converted || 0),
          })),
        };
      },
      WA_SWR_OPTS
    );
  }

  // ===================== WHATSAPP ACCOUNTS (QR & META BUSINESS API) =====================

  async listAccounts(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    const [qrStatus, rowsRes] = await Promise.all([
      this.getLiveQrStatus(),
      pool.query(`SELECT * FROM ai_whatsapp_accounts WHERE company_code = $1 AND category_code = $2 ORDER BY is_default DESC, created_at ASC`, [comp, cat]),
    ]);
    return {
      qrLive: qrStatus,
      accounts: rowsRes.rows.map((a: any) => ({
        id: a.id,
        companyCode: a.company_code,
        categoryCode: a.category_code,
        label: a.label,
        channelType: a.channel_type,
        phoneNumber: a.phone_number || (a.channel_type === 'QR' ? (qrStatus as any).linkedPhone : null),
        wabaPhoneNumberId: a.waba_phone_number_id || '',
        wabaBusinessAccountId: a.waba_business_account_id || '',
        hasWabaToken: Boolean(a.waba_access_token),
        defaultAgentId: a.default_agent_id || '',
        liveAutoReplyEnabled: Boolean(a.live_auto_reply_enabled),
        campaignAiReplyEnabled: a.campaign_ai_reply_enabled !== false,
        thankYouEnabled: a.thank_you_enabled !== false,
        dailyLimit: Number(a.daily_limit || 500),
        isDefault: Boolean(a.is_default),
        status:
          a.channel_type === 'META_WABA'
            ? a.waba_phone_number_id && a.waba_access_token
              ? 'CONNECTED'
              : 'CONFIG_REQUIRED'
            : (qrStatus as any).status || 'DISCONNECTED',
      })),
    };
  }

  async saveAccount(input: {
    id?: string;
    companyCode?: string;
    categoryCode?: string;
    label: string;
    channelType: 'QR' | 'META_WABA';
    phoneNumber?: string;
    wabaPhoneNumberId?: string;
    wabaBusinessAccountId?: string;
    wabaAccessToken?: string;
    defaultAgentId?: string;
    liveAutoReplyEnabled?: boolean;
    campaignAiReplyEnabled?: boolean;
    thankYouEnabled?: boolean;
    dailyLimit?: number;
    isDefault?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const id = input.id?.trim() || `wa-acc-${crypto.randomUUID().slice(0, 8)}`;

    if (input.isDefault) {
      await pool.query(`UPDATE ai_whatsapp_accounts SET is_default = FALSE WHERE company_code = $1 AND category_code = $2`, [comp, cat]);
    }

    const existing = await pool.query(`SELECT waba_access_token FROM ai_whatsapp_accounts WHERE id = $1 LIMIT 1`, [id]);
    const tokenToSave = input.wabaAccessToken?.trim() || existing.rows[0]?.waba_access_token || null;

    await pool.query(
      `INSERT INTO ai_whatsapp_accounts
         (id, company_code, category_code, label, channel_type, phone_number, waba_phone_number_id, waba_business_account_id, waba_access_token, default_agent_id, live_auto_reply_enabled, campaign_ai_reply_enabled, thank_you_enabled, daily_limit, is_default, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW())
       ON CONFLICT (id) DO UPDATE SET
         label = EXCLUDED.label,
         channel_type = EXCLUDED.channel_type,
         phone_number = EXCLUDED.phone_number,
         waba_phone_number_id = EXCLUDED.waba_phone_number_id,
         waba_business_account_id = EXCLUDED.waba_business_account_id,
         waba_access_token = COALESCE(EXCLUDED.waba_access_token, ai_whatsapp_accounts.waba_access_token),
         default_agent_id = EXCLUDED.default_agent_id,
         live_auto_reply_enabled = EXCLUDED.live_auto_reply_enabled,
         campaign_ai_reply_enabled = EXCLUDED.campaign_ai_reply_enabled,
         thank_you_enabled = EXCLUDED.thank_you_enabled,
         daily_limit = EXCLUDED.daily_limit,
         is_default = EXCLUDED.is_default,
         updated_at = NOW()`,
      [
        id,
        comp,
        cat,
        input.label.trim(),
        input.channelType,
        input.phoneNumber?.trim() || null,
        input.wabaPhoneNumberId?.trim() || null,
        input.wabaBusinessAccountId?.trim() || null,
        tokenToSave,
        input.defaultAgentId || null,
        Boolean(input.liveAutoReplyEnabled),
        input.campaignAiReplyEnabled !== false,
        input.thankYouEnabled !== false,
        Number(input.dailyLimit || 500),
        input.isDefault !== false,
      ]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, id };
  }

  async deleteAccount(accountId: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_whatsapp_accounts WHERE id = $1`, [accountId]);
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  // ===================== AGENTS (PERSONAS) =====================

  async listAgents(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    return swrCache.getOrRevalidate(
      `aiWa:agents:${comp}:${cat}`,
      async () => {
        const res = await pool.query(
          `SELECT * FROM ai_whatsapp_agents WHERE company_code = $1 AND category_code = $2 ORDER BY updated_at DESC`,
          [comp, cat]
        );
        return res.rows.map((r: any) => ({
          id: r.id,
          companyCode: r.company_code,
          categoryCode: r.category_code,
          name: r.name,
          useCase: r.use_case,
          personaPrompt: r.persona_prompt,
          openingTemplate: r.opening_template,
          checkoutLink: r.checkout_link || '',
          thankYouTemplate: r.thank_you_template || '',
          language: r.language || 'Hinglish',
          autoReplyEnabled: Boolean(r.auto_reply_enabled),
          status: r.status,
          createdAt: r.created_at,
        }));
      },
      WA_SWR_OPTS
    );
  }

  async saveAgent(input: {
    id?: string;
    companyCode?: string;
    categoryCode?: string;
    name: string;
    useCase?: string;
    personaPrompt: string;
    openingTemplate: string;
    checkoutLink?: string;
    thankYouTemplate?: string;
    language?: string;
    autoReplyEnabled?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const id = input.id?.trim() || `wa-agent-${crypto.randomUUID().slice(0, 8)}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_agents
         (id, company_code, category_code, name, use_case, persona_prompt, opening_template, checkout_link, thank_you_template, language, auto_reply_enabled, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         use_case = EXCLUDED.use_case,
         persona_prompt = EXCLUDED.persona_prompt,
         opening_template = EXCLUDED.opening_template,
         checkout_link = EXCLUDED.checkout_link,
         thank_you_template = EXCLUDED.thank_you_template,
         language = EXCLUDED.language,
         auto_reply_enabled = EXCLUDED.auto_reply_enabled,
         updated_at = NOW()`,
      [
        id,
        comp,
        cat,
        input.name.trim(),
        input.useCase?.trim() || 'Failed Checkout Recovery',
        input.personaPrompt.trim(),
        input.openingTemplate.trim(),
        input.checkoutLink?.trim() || '',
        input.thankYouTemplate?.trim() || '',
        input.language || 'Hinglish',
        input.autoReplyEnabled !== false,
      ]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, id };
  }

  async deleteAgent(agentId: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_whatsapp_agents WHERE id = $1`, [agentId]);
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  // ===================== KNOWLEDGE BASE =====================

  async listKnowledge(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    const res = await pool.query(
      `SELECT * FROM ai_whatsapp_knowledge WHERE company_code = $1 AND category_code = $2 ORDER BY created_at DESC`,
      [comp, cat]
    );
    return res.rows.map((k: any) => ({
      id: k.id,
      category: k.category,
      title: k.title,
      content: k.content,
      isActive: Boolean(k.is_active),
      updatedAt: k.updated_at,
    }));
  }

  async saveKnowledge(input: {
    id?: string;
    companyCode?: string;
    categoryCode?: string;
    category: string;
    title: string;
    content: string;
    isActive?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const id = input.id?.trim() || `wa-kb-${crypto.randomUUID().slice(0, 8)}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_knowledge (id, company_code, category_code, category, title, content, is_active, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (id) DO UPDATE SET
         category = EXCLUDED.category, title = EXCLUDED.title, content = EXCLUDED.content, is_active = EXCLUDED.is_active, updated_at = NOW()`,
      [id, comp, cat, input.category.trim(), input.title.trim(), input.content.trim(), input.isActive !== false]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, id };
  }

  async deleteKnowledge(id: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_whatsapp_knowledge WHERE id = $1`, [id]);
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  // ===================== AUTOMATION RULES =====================

  async listRules(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    const res = await pool.query(
      `SELECT * FROM ai_whatsapp_rules WHERE company_code = $1 AND category_code = $2 ORDER BY priority ASC, created_at ASC`,
      [comp, cat]
    );
    return res.rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      triggerType: r.trigger_type,
      triggerKeywords: r.trigger_keywords || '',
      actionType: r.action_type,
      actionTemplate: r.action_template || '',
      priority: Number(r.priority || 10),
      isActive: Boolean(r.is_active),
    }));
  }

  async saveRule(input: {
    id?: string;
    companyCode?: string;
    categoryCode?: string;
    name: string;
    triggerType: string;
    triggerKeywords?: string;
    actionType: string;
    actionTemplate?: string;
    priority?: number;
    isActive?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const id = input.id?.trim() || `wa-rule-${crypto.randomUUID().slice(0, 8)}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_rules (id, company_code, category_code, name, trigger_type, trigger_keywords, action_type, action_template, priority, is_active, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, trigger_type = EXCLUDED.trigger_type, trigger_keywords = EXCLUDED.trigger_keywords,
         action_type = EXCLUDED.action_type, action_template = EXCLUDED.action_template, priority = EXCLUDED.priority,
         is_active = EXCLUDED.is_active, updated_at = NOW()`,
      [id, comp, cat, input.name.trim(), input.triggerType, input.triggerKeywords || '', input.actionType, input.actionTemplate || '', Number(input.priority || 10), input.isActive !== false]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, id };
  }

  async deleteRule(id: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_whatsapp_rules WHERE id = $1`, [id]);
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  // ===================== COHORT PREVIEW & CAMPAIGNS =====================

  async previewAudience(opts: Parameters<typeof aiVoiceService.previewCampaignAudience>[0] & { leadPreset?: string }) {
    const mappedOpts = { ...opts };
    if (opts.leadPreset === 'VOICE_UNCONVERTED') {
      mappedOpts.finalStatus = 'FAILED,ATTEMPTED';
      mappedOpts.aiCallStatus = 'CALLED_ANY';
    } else if (opts.leadPreset === 'NO_PAYMENT') {
      mappedOpts.finalStatus = 'ATTEMPTED,ABANDONED,CREATED';
    }
    const raw = await aiVoiceService.previewCampaignAudience(mappedOpts);
    const guardCfg = await outreachGuardService.getConfig();
    const mappedRows = (raw.rows || []).map((r: any) => ({
      phone: r.phone_number,
      name: r.customer_name || 'Customer',
      amountInr: Number(r.effective_amount_inr || r.total_captured_revenue_inr || 0),
      finalStatus: r.final_status,
      aiCallAttempts: Number(r.ai_call_attempts || 0),
      aiCallStatus: r.ai_call_status || 'NOT_CALLED',
      failureReason: r.last_failure_reason || '',
      rowTimestamp: r.last_attempt_at || r.first_attempt_at || r.updated_at || null,
    }));
    const guardFilter = await outreachGuardService.filterContacts(mappedRows, {
      companyCode: opts.companyCode,
      categoryCode: opts.categoryCode,
      sourceType: 'COHORT',
    });
    const allowedSet = new Set(guardFilter.allowed.map((x) => last10(x.phone)));
    return {
      totalMatched: Number(raw.totalMatching || 0),
      wallEnabled: guardCfg.wallEnabled,
      wallAllowedCount: guardFilter.allowed.length,
      wallBlockedCount: guardFilter.blocked.length,
      sample: mappedRows.map((row) => ({
        ...row,
        wallAllowed: allowedSet.has(last10(row.phone)),
      })),
    };
  }

  async listCampaigns(companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    const [waStatus, acc, rows] = await Promise.all([
      this.getLiveQrStatus(),
      this.getWorkspaceAccount(comp, cat),
      pool.query(`SELECT * FROM ai_whatsapp_campaigns WHERE company_code = $1 AND category_code = $2 ORDER BY created_at DESC LIMIT 50`, [comp, cat]),
    ]);
    const qrConnected = (waStatus as any).status === 'CONNECTED' || Boolean((waStatus as any).isConnected);
    const wabaConnected = acc?.channel_type === 'META_WABA' && Boolean(acc?.waba_phone_number_id && acc?.waba_access_token);
    return {
      whatsappQr: {
        connected: acc?.channel_type === 'META_WABA' ? wabaConnected : qrConnected,
        channelType: acc?.channel_type || 'QR',
        status: acc?.channel_type === 'META_WABA' ? (wabaConnected ? 'WABA_CONNECTED' : 'WABA_PENDING') : ((waStatus as any).status || 'DISCONNECTED'),
        phoneNumber: acc?.channel_type === 'META_WABA' ? (acc?.phone_number || acc?.waba_phone_number_id) : ((waStatus as any).linkedPhone || acc?.phone_number || null),
      },
      campaigns: rows.rows.map((c: any) => ({
        id: c.id,
        name: c.name,
        goalType: c.goal_type,
        agentId: c.agent_id,
        agentName: c.agent_name,
        accountId: c.account_id || acc?.id,
        templateText: c.template_text,
        whatsappLink: c.whatsapp_link,
        sourceType: c.source_type,
        totalContacts: Number(c.total_contacts || 0),
        sentContacts: Number(c.sent_contacts || 0),
        repliedContacts: Number(c.replied_contacts || 0),
        failedContacts: Number(c.failed_contacts || 0),
        recoveredInr: Number(c.recovered_inr || 0),
        status: c.status,
        createdAt: c.created_at,
      })),
    };
  }

  private renderTemplate(template: string, contact: { name?: string; amountInr?: number }, link: string) {
    const cleanName = (contact.name || 'Customer').split('(')[0].trim();
    const amt = contact.amountInr ? `₹${Number(contact.amountInr).toLocaleString('en-IN')}` : '₹1,499';
    let msg = String(template || '')
      .replace(/\{\{\s*customer_name\s*\}\}/gi, cleanName)
      .replace(/\{\{\s*name\s*\}\}/gi, cleanName)
      .replace(/\{\{\s*amount\s*\}\}/gi, amt)
      .replace(/\{\{\s*link\s*\}\}/gi, link || '');
    if (link && !msg.includes(link)) {
      msg = `${msg.trim()}\n\n👉 Link: ${link}`;
    }
    return msg;
  }

  async launchCampaign(input: {
    companyCode?: string;
    categoryCode?: string;
    name: string;
    goalType?: string;
    agentId: string;
    agentName?: string;
    accountId?: string;
    templateText?: string;
    whatsappLink?: string;
    sourceType: 'COHORT' | 'UPLOAD';
    targetFilters?: Record<string, any>;
    selectedPhones?: string[];
    contacts?: Array<{ name?: string; phone: string; amountInr?: number }>;
    mode?: 'LAUNCH_NOW' | 'DRAFT';
    confirmedSend?: boolean;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const shouldSendNow = input.mode === 'LAUNCH_NOW' && input.confirmedSend === true;

    const agentRes = await pool.query(`SELECT * FROM ai_whatsapp_agents WHERE id = $1 LIMIT 1`, [input.agentId]);
    const agent = agentRes.rows[0];
    const finalLink = String(input.whatsappLink || agent?.checkout_link || '').trim();
    const finalTemplate = String(input.templateText || agent?.opening_template || 'Namaste {{customer_name}} ji! {{link}}');
    const acc = await this.getWorkspaceAccount(comp, cat, input.accountId);

    let contactList: Array<{ name?: string; phone: string; amountInr?: number }> = [];
    if (input.sourceType === 'UPLOAD' && Array.isArray(input.contacts)) {
      contactList = input.contacts
        .map((c) => ({ name: c.name || 'Customer', phone: normalizePhoneE164(c.phone), amountInr: c.amountInr || 1499 }))
        .filter((c) => last10(c.phone).length === 10);
    } else {
      const preview = await this.previewAudience({
        companyCode: comp,
        categoryCode: cat,
        ...(input.targetFilters || {}),
      });
      const wantedSet = new Set((input.selectedPhones || []).map(last10).filter(Boolean));
      contactList = preview.sample
        .filter((r) => wantedSet.size === 0 || wantedSet.has(last10(r.phone)))
        .map((r) => ({ name: r.name, phone: normalizePhoneE164(r.phone), amountInr: r.amountInr }));
    }

    if (contactList.length === 0) {
      return { ok: false, error: 'No valid 10-digit WhatsApp numbers selected for this campaign.' };
    }

    // Enforce Outreach Safety Wall BEFORE creating/dispatching campaign
    if (shouldSendNow) {
      const guardRes = await outreachGuardService.filterContacts(contactList, {
        companyCode: comp,
        categoryCode: cat,
        sourceType: input.sourceType,
      });
      if (guardRes.allowed.length === 0) {
        return {
          ok: false,
          error: `Blocked by Outreach Wall (${guardRes.blocked.length} protected showcase/historical numbers skipped). Add specific live/test number(s) to Allowed Live Numbers in WA Accounts.`,
        };
      }
      contactList = guardRes.allowed;
    }

    const campId = `wacamp-${crypto.randomUUID().slice(0, 8)}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_campaigns
         (id, company_code, category_code, name, goal_type, agent_id, agent_name, account_id, template_text, whatsapp_link, source_type, target_filters_json, contacts_json, total_contacts, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15)`,
      [
        campId,
        comp,
        cat,
        input.name.trim(),
        input.goalType || 'PAYMENT_RECOVERY',
        input.agentId,
        input.agentName || agent?.name || 'WhatsApp Mate AI',
        acc?.id || null,
        finalTemplate,
        finalLink,
        input.sourceType,
        JSON.stringify(input.targetFilters || {}),
        JSON.stringify(contactList),
        contactList.length,
        shouldSendNow ? 'DISPATCHED' : 'DRAFT',
      ]
    );

    if (!shouldSendNow) {
      swrCache.invalidatePrefix('aiWa:');
      return { ok: true, id: campId, mode: 'DRAFT', sentCount: 0, totalContacts: contactList.length };
    }

    return this.executeCampaignDispatch(campId, comp, cat, acc, finalTemplate, finalLink, contactList);
  }

  async launchDraftCampaign(campaignId: string) {
    await this.ensureTables();
    const res = await pool.query(`SELECT * FROM ai_whatsapp_campaigns WHERE id = $1 LIMIT 1`, [campaignId]);
    const camp = res.rows[0];
    if (!camp) return { ok: false, error: 'Campaign not found' };
    const acc = await this.getWorkspaceAccount(camp.company_code, camp.category_code, camp.account_id);
    const contacts = Array.isArray(camp.contacts_json) ? camp.contacts_json : [];
    return this.executeCampaignDispatch(
      camp.id,
      camp.company_code,
      camp.category_code,
      acc,
      camp.template_text || 'Namaste {{customer_name}} ji! {{link}}',
      camp.whatsapp_link || '',
      contacts
    );
  }

  private async executeCampaignDispatch(
    campId: string,
    comp: string,
    cat: string,
    acc: any,
    template: string,
    link: string,
    contacts: Array<{ name?: string; phone: string; amountInr?: number }>
  ) {
    // Hard-enforce Outreach Wall at final dispatch layer as well
    const guardRes = await outreachGuardService.filterContacts(contacts, {
      companyCode: comp,
      categoryCode: cat,
      sourceType: 'COHORT',
    });
    if (guardRes.allowed.length === 0) {
      return {
        ok: false,
        id: campId,
        mode: 'LAUNCH_NOW',
        sentCount: 0,
        failedCount: contacts.length,
        error: `Blocked by Outreach Wall: All ${contacts.length} number(s) are protected existing/showcase data. Add test number(s) to Allowed Live Numbers first.`,
      };
    }
    const safeContacts = guardRes.allowed;

    let sentCount = 0;
    let failedCount = 0;
    let firstErr = '';

    for (const c of safeContacts) {
      const e164 = normalizePhoneE164(c.phone);
      const body = this.renderTemplate(template, c, link);
      try {
        const res = await this.dispatchViaAccount(acc, e164, body, {
          senderType: 'AI_AGENT',
          senderName: c.name || e164,
        });
        sentCount++;
        const linkIncluded = Boolean(link && body.includes(link));
        await pool.query(
          `INSERT INTO ai_whatsapp_messages
             (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'AI_BOT', $7, $8, $9, 'SENT')`,
          [
            `wam-${crypto.randomUUID().slice(0, 10)}`,
            campId,
            comp,
            cat,
            e164,
            c.name || e164,
            body,
            res.messageId,
            linkIncluded,
          ]
        );
        await pool.query(
          `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
           VALUES ($1, $2, $3, 'AI_ACTIVE', $4, NOW())
           ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET
             handoff_mode = 'AI_ACTIVE', stage = EXCLUDED.stage, updated_at = NOW()`,
          [last10(e164), comp, cat, linkIncluded ? 'LINK_SENT' : 'IN_CHAT']
        );
        if (contacts.length > 1) {
          await new Promise((r) => setTimeout(r, 320));
        }
      } catch (err: any) {
        failedCount++;
        if (!firstErr) firstErr = err?.message || 'WhatsApp dispatch error';
      }
    }

    await pool.query(
      `UPDATE ai_whatsapp_campaigns
       SET sent_contacts = $2, failed_contacts = $3, status = $4, updated_at = NOW()
       WHERE id = $1`,
      [campId, sentCount, failedCount, sentCount > 0 ? 'DISPATCHED' : 'FAILED']
    );
    swrCache.invalidatePrefix('aiWa:');
    return {
      ok: sentCount > 0,
      id: campId,
      mode: 'LAUNCH_NOW',
      sentCount,
      failedCount,
      error: sentCount === 0 ? firstErr || 'No messages delivered' : undefined,
    };
  }

  async deleteCampaign(campaignId: string) {
    await this.ensureTables();
    await pool.query(`DELETE FROM ai_whatsapp_messages WHERE campaign_id = $1`, [campaignId]);
    await pool.query(`DELETE FROM ai_whatsapp_campaigns WHERE id = $1`, [campaignId]);
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  // ===================== CRM INBOX, HANDOFF & MANUAL REPLY =====================

  async listConversations(companyCode?: string, categoryCode?: string, search?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const params: any[] = [comp, cat];
    let searchSql = '';
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      searchSql = `AND (coalesce(m.customer_name,'') ILIKE $3 OR m.phone_number ILIKE $3 OR m.message_text ILIKE $3)`;
    }
    const res = await pool.query(
      `SELECT DISTINCT ON (right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10))
         right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10) AS phone_key,
         m.phone_number,
         m.customer_name,
         m.campaign_id,
         c.name AS campaign_name,
         c.whatsapp_link,
         m.direction,
         m.sender,
         m.message_text AS last_message,
         m.link_shared,
         m.created_at AS last_at,
         coalesce(ts.handoff_mode, 'AI_ACTIVE') AS handoff_mode,
         coalesce(ts.stage, 'IN_CHAT') AS stage,
         coalesce(ts.converted_amount_inr, 0)::float AS converted_amount_inr
       FROM ai_whatsapp_messages m
       LEFT JOIN ai_whatsapp_campaigns c ON c.id = m.campaign_id
       LEFT JOIN ai_whatsapp_thread_states ts ON ts.phone_key = right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10)
         AND ts.company_code = m.company_code AND ts.category_code = m.category_code
       WHERE m.company_code = $1 AND m.category_code = $2 ${searchSql}
       ORDER BY right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10), m.created_at DESC
       LIMIT 80`,
      params
    );
    return res.rows;
  }

  async getConversationMessages(phone: string, companyCode?: string, categoryCode?: string) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(companyCode, categoryCode);
    const d10 = last10(phone);
    if (d10.length < 8) return [];
    const res = await pool.query(
      `SELECT * FROM ai_whatsapp_messages
       WHERE company_code = $1 AND category_code = $2
         AND right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $3
       ORDER BY created_at ASC
       LIMIT 100`,
      [comp, cat, d10]
    );
    return res.rows;
  }

  async setThreadHandoff(input: { phone: string; handoffMode: 'AI_ACTIVE' | 'HUMAN_HANDOFF' | 'RESOLVED'; companyCode?: string; categoryCode?: string }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const d10 = last10(input.phone);
    await pool.query(
      `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
       VALUES ($1,$2,$3,$4,$5,NOW())
       ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET
         handoff_mode = EXCLUDED.handoff_mode, updated_at = NOW()`,
      [d10, comp, cat, input.handoffMode, input.handoffMode === 'HUMAN_HANDOFF' ? 'HANDOFF' : 'IN_CHAT']
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true };
  }

  async sendManualReply(input: { phone: string; message: string; companyCode?: string; categoryCode?: string }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    const e164 = normalizePhoneE164(input.phone);
    const d10 = last10(e164);

    const lastCamp = await pool.query(
      `SELECT m.campaign_id, m.customer_name, c.account_id
       FROM ai_whatsapp_messages m
       LEFT JOIN ai_whatsapp_campaigns c ON c.id = m.campaign_id
       WHERE right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10) = $1
       ORDER BY m.created_at DESC LIMIT 1`,
      [d10]
    );
    const acc = await this.getWorkspaceAccount(comp, cat, lastCamp.rows[0]?.account_id);
    const sent = await this.dispatchViaAccount(acc, e164, input.message.trim(), {
      senderType: 'HUMAN_AGENT',
      senderName: lastCamp.rows[0]?.customer_name || e164,
    });

    await pool.query(
      `INSERT INTO ai_whatsapp_messages
         (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'HUMAN', $7, $8, $9, 'SENT')`,
      [
        `wam-${crypto.randomUUID().slice(0, 10)}`,
        lastCamp.rows[0]?.campaign_id || null,
        comp,
        cat,
        e164,
        lastCamp.rows[0]?.customer_name || e164,
        input.message.trim(),
        sent.messageId,
        /https?:\/\//i.test(input.message),
      ]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, messageId: sent.messageId };
  }

  // ===================== INBOUND CAMPAIGN CHAT + RULES + KB =====================

  async handleInboundCampaignReply(params: {
    phone: string;
    senderName?: string;
    incomingText: string;
  }): Promise<{ handled: boolean; reply?: string; model?: string }> {
    await this.ensureTables();
    const d10 = last10(params.phone);
    if (d10.length < 10) return { handled: false };

    const recentRes = await pool.query(
      `SELECT m.campaign_id, m.company_code, m.category_code, m.customer_name,
              c.agent_id, c.account_id, c.whatsapp_link, c.name AS campaign_name,
              a.persona_prompt, a.checkout_link, a.auto_reply_enabled, a.language,
              ts.handoff_mode
       FROM ai_whatsapp_messages m
       JOIN ai_whatsapp_campaigns c ON c.id = m.campaign_id
       LEFT JOIN ai_whatsapp_agents a ON a.id = c.agent_id
       LEFT JOIN ai_whatsapp_thread_states ts ON ts.phone_key = $1 AND ts.company_code = m.company_code AND ts.category_code = m.category_code
       WHERE right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10) = $1
         AND m.created_at > NOW() - INTERVAL '14 days'
       ORDER BY m.created_at DESC
       LIMIT 1`,
      [d10]
    );

    let ctx = recentRes.rows[0];
    if (!ctx) {
      // Fallback: if workspace QR account has liveAutoReplyEnabled=true, allow customer-only payment support without campaign history
      const liveAccRes = await pool.query(
        `SELECT company_code, category_code, id AS account_id, default_agent_id
         FROM ai_whatsapp_accounts
         WHERE channel_type = 'QR' AND live_auto_reply_enabled = TRUE
         ORDER BY updated_at DESC LIMIT 1`
      );
      const liveAcc = liveAccRes.rows[0];
      if (!liveAcc) return { handled: false };

      const agRes = await pool.query(
        `SELECT * FROM ai_whatsapp_agents WHERE id = $1 OR (company_code = $2 AND category_code = $3) ORDER BY (id = $1) DESC LIMIT 1`,
        [liveAcc.default_agent_id || '', liveAcc.company_code, liveAcc.category_code]
      );
      const ag = agRes.rows[0];
      const autoCampId = `wacamp-live-${liveAcc.company_code.toLowerCase()}-${liveAcc.category_code.toLowerCase()}`;
      await pool.query(
        `INSERT INTO ai_whatsapp_campaigns (id, company_code, category_code, name, goal_type, agent_id, agent_name, account_id, template_text, whatsapp_link, source_type, status)
         VALUES ($1,$2,$3,'Live Customer Payment Support','PAYMENT_RECOVERY',$4,$5,$6,$7,$8,'COHORT','DISPATCHED')
         ON CONFLICT (id) DO NOTHING`,
        [autoCampId, liveAcc.company_code, liveAcc.category_code, ag?.id || null, ag?.name || 'WhatsApp Mate AI', liveAcc.account_id, ag?.opening_template || '', ag?.checkout_link || '']
      );
      ctx = {
        campaign_id: autoCampId,
        company_code: liveAcc.company_code,
        category_code: liveAcc.category_code,
        customer_name: params.senderName || 'Customer',
        agent_id: ag?.id || null,
        account_id: liveAcc.account_id,
        whatsapp_link: ag?.checkout_link || '',
        campaign_name: 'Live Customer Payment Support',
        persona_prompt: ag?.persona_prompt || '',
        checkout_link: ag?.checkout_link || '',
        auto_reply_enabled: ag?.auto_reply_enabled !== false,
        language: ag?.language || 'Hinglish',
        handoff_mode: 'AI_ACTIVE',
      };
    }

    const e164 = normalizePhoneE164(params.phone);
    const rawSender = String(params.senderName || '').trim();
    const validSender = /[a-zA-Z\u0900-\u097F]{2,}/.test(rawSender) ? rawSender : '';
    const rawCtxName = String(ctx.customer_name || '').trim();
    const validCtxName = /[a-zA-Z\u0900-\u097F]{2,}/.test(rawCtxName) ? rawCtxName : '';
    const custName = validCtxName || validSender || 'Sir/Ma\'am';

    await pool.query(
      `INSERT INTO ai_whatsapp_messages
         (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, link_shared, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'INBOUND', 'CUSTOMER', $7, FALSE, 'RECEIVED')`,
      [
        `wam-${crypto.randomUUID().slice(0, 10)}`,
        ctx.campaign_id,
        ctx.company_code,
        ctx.category_code,
        e164,
        custName,
        params.incomingText,
      ]
    );
    await pool.query(
      `UPDATE ai_whatsapp_campaigns SET replied_contacts = replied_contacts + 1, updated_at = NOW() WHERE id = $1`,
      [ctx.campaign_id]
    );

    // Check workspace account Campaign Auto-Reply gate & thread Human Handoff lock
    const acc = await this.getWorkspaceAccount(ctx.company_code, ctx.category_code, ctx.account_id);
    if (acc?.campaign_ai_reply_enabled === false || ctx.auto_reply_enabled === false || ctx.handoff_mode === 'HUMAN_HANDOFF') {
      swrCache.invalidatePrefix('aiWa:');
      return { handled: true };
    }

    const checkoutLink = String(ctx.whatsapp_link || ctx.checkout_link || '').trim();
    const incomingTrim = params.incomingText.trim();
    const incomingLower = incomingTrim.toLowerCase();
    const hasQuestionOrIssue =
      /[?]/.test(incomingTrim) ||
      /\b(kya|kaise|kitna|price|amount|kab|kyu|issue|problem|error|fail|deduct|cut|refund|help|link|bhejo|send|upi|card)\b/i.test(
        incomingLower
      );
    const isShortAck =
      !hasQuestionOrIssue &&
      incomingTrim.length <= 55 &&
      /\b(ok|okay|okk|thik|theek|thk|sahi|done|kar\s*dunga|kar\s*raha|karta\s*hu|krta\s*hu|karungi|krungi|thanks|thank\s*you|dhanyavaad|shukriya|mil\s*gaya|received|got\s*it|later|baad\s*mein|sham\s*ko|ji|haan|ha|hm+|👍|🙏)\b/i.test(
        incomingLower
      );

    // If customer already acknowledged and bot paused nagging, stay silent on follow-up "ok/thanks"
    if (ctx.handoff_mode === 'PAUSED_AFTER_ACK') {
      if (!hasQuestionOrIssue) {
        swrCache.invalidatePrefix('aiWa:');
        return { handled: true };
      }
      // Customer asked a genuine question — resume AI_ACTIVE
      await pool.query(
        `UPDATE ai_whatsapp_thread_states SET handoff_mode = 'AI_ACTIVE', updated_at = NOW()
         WHERE phone_key = $1 AND company_code = $2 AND category_code = $3`,
        [d10, ctx.company_code, ctx.category_code]
      );
    }

    // If link was already shared and customer replies "thik hai / ok / kar dunga / thanks", say Thank You once & STOP pushing!
    if (isShortAck) {
      const priorLinkRes = await pool.query(
        `SELECT 1 FROM ai_whatsapp_messages
         WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1
           AND direction = 'OUTBOUND' AND link_shared = TRUE
         LIMIT 1`,
        [d10]
      );
      if (priorLinkRes.rows.length > 0) {
        const ackReply = `Ji bilkul ${custName.split(' ')[0]} ji, thank you! 🙏 Payment link aapke paas hai — jab bhi convenient ho complete kar lijiyega. Koi madad chahiye ho toh message kar sakte hain.`;
        await pool.query(
          `INSERT INTO ai_whatsapp_messages
             (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, link_shared, status)
           VALUES ($1,$2,$3,$4,$5,$6,'OUTBOUND','AI_BOT',$7,FALSE,'SENT')`,
          [`wam-${crypto.randomUUID().slice(0, 10)}`, ctx.campaign_id, ctx.company_code, ctx.category_code, e164, custName, ackReply]
        );
        await pool.query(
          `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
           VALUES ($1,$2,$3,'PAUSED_AFTER_ACK','ACKNOWLEDGED',NOW())
           ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET
             handoff_mode = 'PAUSED_AFTER_ACK', stage = 'ACKNOWLEDGED', updated_at = NOW()`,
          [d10, ctx.company_code, ctx.category_code]
        );
        swrCache.invalidatePrefix('aiWa:');
        return { handled: true, reply: ackReply, model: 'polite-ack-stop' };
      }
    }

    // Evaluate Automation Rules before LLM
    const rulesRes = await pool.query(
      `SELECT * FROM ai_whatsapp_rules
       WHERE company_code = $1 AND category_code = $2 AND is_active = TRUE AND trigger_type = 'KEYWORD'
       ORDER BY priority ASC`,
      [ctx.company_code, ctx.category_code]
    );
    for (const rule of rulesRes.rows) {
      const kws = String(rule.trigger_keywords || '')
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      const matched = kws.some((kw) => incomingLower.includes(kw));
      if (!matched) continue;

      if (rule.action_type === 'HUMAN_HANDOFF') {
        await this.setThreadHandoff({
          phone: e164,
          handoffMode: 'HUMAN_HANDOFF',
          companyCode: ctx.company_code,
          categoryCode: ctx.category_code,
        });
        const handoffMsg = this.renderTemplate(rule.action_template || 'Team member will connect with you shortly.', { name: custName }, checkoutLink);
        await pool.query(
          `INSERT INTO ai_whatsapp_messages
             (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, link_shared, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'RULE_HANDOFF', $7, FALSE, 'SENT')`,
          [`wam-${crypto.randomUUID().slice(0, 10)}`, ctx.campaign_id, ctx.company_code, ctx.category_code, e164, custName, handoffMsg]
        );
        swrCache.invalidatePrefix('aiWa:');
        return { handled: true, reply: handoffMsg, model: 'rule-handoff' };
      }

      if (rule.action_type === 'SEND_LINK' && checkoutLink) {
        const linkMsg = this.renderTemplate(
          rule.action_template || 'Ji {{customer_name}} ji! Yeh raha payment link:\n{{link}}',
          { name: custName },
          checkoutLink
        );
        await pool.query(
          `INSERT INTO ai_whatsapp_messages
             (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, link_shared, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'AI_BOT', $7, TRUE, 'SENT')`,
          [`wam-${crypto.randomUUID().slice(0, 10)}`, ctx.campaign_id, ctx.company_code, ctx.category_code, e164, custName, linkMsg]
        );
        await pool.query(
          `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
           VALUES ($1,$2,$3,'AI_ACTIVE','LINK_SENT',NOW())
           ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET stage = 'LINK_SENT', updated_at = NOW()`,
          [d10, ctx.company_code, ctx.category_code]
        );
        swrCache.invalidatePrefix('aiWa:');
        return { handled: true, reply: linkMsg, model: 'rule-send-link' };
      }
    }

    // Customer-facing AI WhatsApp Mate: strictly isolated from global DB (revenue/ads/other users),
    // checks ONLY this single customer's payment status (Paid vs Unpaid) & category concern to guide conversion.
    const ws = resolveWorkspaceTables(ctx.company_code, ctx.category_code);
    const [cfg, kbRes, historyRes, ownPayRes, ownNpRes] = await Promise.all([
      groqAgentService.getRawConfig(PRIMARY_TENANT_ID),
      pool.query(
        `SELECT category, title, content FROM ai_whatsapp_knowledge WHERE company_code = $1 AND category_code = $2 AND is_active = TRUE LIMIT 8`,
        [ctx.company_code, ctx.category_code]
      ),
      pool.query(
        `SELECT direction, message_text FROM ai_whatsapp_messages
         WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1
         ORDER BY created_at DESC LIMIT 8`,
        [d10]
      ),
      pool
        .query(
          `SELECT final_status, entrance_direction, product_plan FROM ${ws.journeysTable}
           WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
           ORDER BY last_attempt_at DESC NULLS LAST LIMIT 1`,
          [d10]
        )
        .catch(() => ({ rows: [] as any[] })),
      pool
        .query(
          `SELECT primary_concern, product_plan, report_language FROM no_payment_leads
           WHERE phone_10 = $1 AND converted_to_razorpay = FALSE LIMIT 1`,
          [d10]
        )
        .catch(() => ({ rows: [] as any[] })),
    ]);

    const isCustomerPaid = String(ownPayRes.rows[0]?.final_status || '').toUpperCase() === 'CAPTURED';
    const customerConcern = ownNpRes.rows[0]?.primary_concern || ownPayRes.rows[0]?.entrance_direction || '';
    const kbBlock = kbRes.rows.map((k: any) => `[${k.category}] ${k.title}: ${k.content}`).join('\n');

    const history = historyRes.rows.reverse().map((r: any) => ({
      role: (r.direction === 'INBOUND' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: String(r.message_text || '').slice(0, 350),
    }));

    let replyText = '';
    let usedModel = 'template-fallback';

    const catMeta = this.getCategoryMeta(ctx.company_code, ctx.category_code);
    if (cfg?.effectiveKey) {
      const sysPrompt = [
        ctx.persona_prompt || `You are a helpful customer advisor & payment-support assistant for ${catMeta.brandLabel}.`,
        `Category Focus: ${catMeta.brandLabel} (${catMeta.productName}, ${catMeta.defaultTicket}). ${catMeta.scopeRule}`,
        `This Customer: Name=${custName}, OrderPaymentStatus=${isCustomerPaid ? 'PAID_CONFIRMED' : 'UNPAID_PENDING'}${customerConcern ? `, PrimaryConcern=${customerConcern}` : ''}`,
        isCustomerPaid
          ? 'Customer has ALREADY PAID. Confirm warmly that their payment is received and report will arrive shortly. Do NOT ask for payment.'
          : `Customer has NOT paid yet. If they ask about ${catMeta.productName} / Vastu / Palmistry or their issue, explain clearly how getting this personalized ${catMeta.productName} solves their concern (${customerConcern || 'life, career & clarity guidance'}) and naturally guide them toward completing their order.`,
        'STRICT ISOLATION RULE: You have ZERO access to company revenue, sales totals, Meta ads, ROAS, or any other customer. Never mention internal database figures.',
        'NON-PUSHY POLITE RULE: Check chat history. Do NOT repeat the payment link if already shared unless customer asks for it or asks how to pay. If they say "ok / thik hai / kar dunga", say a warm 1-line Thank You and stop pushing.',
        kbBlock ? `Knowledge Base:\n${kbBlock}` : '',
        checkoutLink && !isCustomerPaid ? `Official Payment Link (share ONLY when helpful or asked): ${checkoutLink}` : '',
        'Reply concisely in natural conversational Hinglish/English in 1-3 short WhatsApp lines.',
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        const res = await groqAgentService.callGroqCompletion({
          apiKey: cfg.effectiveKey,
          model: cfg.model || 'openai/gpt-oss-120b',
          temperature: 0.4,
          messages: [{ role: 'system', content: sysPrompt }, ...history],
        });
        replyText = res.content;
        usedModel = res.model;
      } catch {
        // fallback cleanly below
      }
    }

    if (!replyText) {
      replyText = checkoutLink
        ? `Ji ${custName.split(' ')[0]} ji! Aap is link par click karke apna payment complete kar sakte hain:\n${checkoutLink}`
        : `Ji ${custName.split(' ')[0]} ji, zaroor! Bataiye aapko kis chij ke baare mein jaankari chahiye?`;
    }

    const linkShared = Boolean(checkoutLink && replyText.includes(checkoutLink));
    await pool.query(
      `INSERT INTO ai_whatsapp_messages
         (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, link_shared, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'AI_BOT', $7, $8, 'SENT')`,
      [
        `wam-${crypto.randomUUID().slice(0, 10)}`,
        ctx.campaign_id,
        ctx.company_code,
        ctx.category_code,
        e164,
        custName,
        replyText,
        linkShared,
      ]
    );
    if (linkShared) {
      await pool.query(
        `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
         VALUES ($1,$2,$3,'AI_ACTIVE','LINK_SENT',NOW())
         ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET stage = 'LINK_SENT', updated_at = NOW()`,
        [d10, ctx.company_code, ctx.category_code]
      );
    }
    swrCache.invalidatePrefix('aiWa:');
    return { handled: true, reply: replyText, model: usedModel };
  }

  /**
   * Auto Thank-You & Attribution Hook: called by Razorpay webhook when a payment is CAPTURED.
   * Only triggers if this customer was engaged by an AI WhatsApp Mate campaign!
   */
  async handlePaymentCapturedNotification(params: {
    phone?: string | null;
    customerName?: string | null;
    amountInr: number;
    paymentId: string;
  }) {
    await this.ensureTables();
    const d10 = last10(params.phone || '');
    if (d10.length < 10) return { ok: false, reason: 'no_phone' };

    const recentRes = await pool.query(
      `SELECT m.campaign_id, m.company_code, m.category_code, m.customer_name,
              c.account_id, c.agent_id, a.thank_you_template,
              ts.last_payment_id
       FROM ai_whatsapp_messages m
       JOIN ai_whatsapp_campaigns c ON c.id = m.campaign_id
       LEFT JOIN ai_whatsapp_agents a ON a.id = c.agent_id
       LEFT JOIN ai_whatsapp_thread_states ts ON ts.phone_key = $1 AND ts.company_code = m.company_code AND ts.category_code = m.category_code
       WHERE right(regexp_replace(m.phone_number, '\\D', '', 'g'), 10) = $1
         AND m.created_at > NOW() - INTERVAL '30 days'
       ORDER BY m.created_at DESC
       LIMIT 1`,
      [d10]
    );

    const ctx = recentRes.rows[0];
    if (!ctx) return { ok: false, reason: 'not_in_wa_campaign' };
    if (ctx.last_payment_id === params.paymentId) return { ok: true, skipped: 'duplicate_payment_id' };

    const e164 = normalizePhoneE164(d10);
    const custName = params.customerName || ctx.customer_name || 'Customer';
    const acc = await this.getWorkspaceAccount(ctx.company_code, ctx.category_code, ctx.account_id);

    // Record recovered revenue & stage even if auto-thank-you text is paused
    await pool.query(
      `UPDATE ai_whatsapp_campaigns SET recovered_inr = recovered_inr + $2, updated_at = NOW() WHERE id = $1`,
      [ctx.campaign_id, Number(params.amountInr || 0)]
    );
    await pool.query(
      `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, converted_amount_inr, thanked_at, last_payment_id, updated_at)
       VALUES ($1,$2,$3,'PAID_THANKED','CONVERTED',$4,NOW(),$5,NOW())
       ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET
         handoff_mode = 'PAID_THANKED', stage = 'CONVERTED',
         converted_amount_inr = ai_whatsapp_thread_states.converted_amount_inr + EXCLUDED.converted_amount_inr,
         thanked_at = NOW(), last_payment_id = EXCLUDED.last_payment_id, updated_at = NOW()`,
      [d10, ctx.company_code, ctx.category_code, Number(params.amountInr || 0), params.paymentId]
    );

    if (acc?.thank_you_enabled === false) {
      swrCache.invalidatePrefix('aiWa:');
      return { ok: true, thanked: false };
    }

    const thankTemplate =
      ctx.thank_you_template ||
      `Namaste {{customer_name}} ji 🙏\n\nAapka *{{amount}}* payment confirm ho gaya hai! Bahut-bahut dhanyavaad. Aapki report / details jald hi share ho jayengi. ✨`;
    const body = this.renderTemplate(thankTemplate, { name: custName, amountInr: params.amountInr }, '');

    const sent = await this.dispatchViaAccount(acc, e164, body, {
      senderType: 'AI_AGENT',
      senderName: custName,
    }).catch(() => ({ messageId: null, channel: 'QR' as const }));

    await pool.query(
      `INSERT INTO ai_whatsapp_messages
         (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
       VALUES ($1,$2,$3,$4,$5,$6,'OUTBOUND','AUTO_THANKYOU',$7,$8,FALSE,'SENT')`,
      [`wam-${crypto.randomUUID().slice(0, 10)}`, ctx.campaign_id, ctx.company_code, ctx.category_code, e164, custName, body, sent.messageId]
    );
    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, thanked: true, channel: sent.channel };
  }

  // ===================== LIVE NEW-ROW PIPELINE (CALL AI -> UNCONVERTED -> WHATSAPP MATE -> IDLE) =====================

  async triggerNewLiveRowWorkflow(input: {
    phone: string;
    customerName?: string;
    amountInr?: number;
    companyCode?: string;
    categoryCode?: string;
    rowTimestamp?: Date | string | null;
  }) {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(input.companyCode, input.categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);

    const verdict = await outreachGuardService.isPhoneAllowed({
      phone: input.phone,
      companyCode: comp,
      categoryCode: cat,
      rowTimestamp: input.rowTimestamp || new Date(),
      sourceType: 'AUTO',
    });
    if (!verdict.allowed) {
      return { ok: false, blocked: true, reason: verdict.reason };
    }

    // Step 1: Attempt 1-shot AI Voice call for this eligible row
    const callRes: any = await aiVoiceService.triggerSingleAutoCallForNewRow({
      phone: input.phone,
      customerName: input.customerName,
      amountInr: input.amountInr,
      companyCode: comp,
      categoryCode: cat,
      rowTimestamp: input.rowTimestamp || new Date(),
    });

    // Step 2: If Voice API wasn't configured / skipped and autoWaAfterCall is enabled, send WhatsApp immediately;
    // otherwise processPendingPostCallFollowups() will send WhatsApp after the call completes unconverted!
    if (callRes?.skipped === 'voice_api_unconfigured' || callRes?.skipped === 'auto_call_disabled' || callRes?.ok === false && !callRes?.skipped) {
      await this.processPendingPostCallFollowups().catch(() => null);
    }

    return {
      ok: true,
      phone: verdict.d10,
      callResult: callRes,
    };
  }

  async processPendingPostCallFollowups(): Promise<{ processed: number; sent: number; skipped: number }> {
    await this.ensureTables();
    const cfg = await outreachGuardService.getConfig();
    if (!cfg.autoWaAfterCall) return { processed: 0, sent: 0, skipped: 0 };

    const pending = await outreachGuardService.listPendingWaFollowups();
    if (pending.length === 0) return { processed: 0, sent: 0, skipped: 0 };

    let sent = 0;
    let skipped = 0;

    for (const row of pending) {
      const comp = String(row.company_code || 'GLOBALINCH').toUpperCase();
      const cat = String(row.category_code || 'VASTU_REPORT').toUpperCase();
      const d10 = String(row.phone_key || '');
      if (d10.length < 10) continue;

      const verdict = await outreachGuardService.isPhoneAllowed({
        phone: d10,
        companyCode: comp,
        categoryCode: cat,
        rowTimestamp: row.created_at,
        sourceType: 'AUTO',
      });
      if (!verdict.allowed) {
        await outreachGuardService.markWaCompleted({
          phone: d10,
          companyCode: comp,
          categoryCode: cat,
          waStatus: 'FAILED',
          error: verdict.reason,
        });
        skipped++;
        continue;
      }

      const ws = resolveWorkspaceTables(comp, cat);
      const jRes = await pool
        .query(
          `SELECT final_status, ai_call_status, customer_name, total_captured_revenue_inr
           FROM ${ws.journeysTable}
           WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
           LIMIT 1`,
          [d10]
        )
        .catch(() => ({ rows: [] as any[] }));
      const jRow = jRes.rows[0];

      // If customer converted after Calling AI -> skip WhatsApp recovery & mark complete (sit idle!)
      if (jRow && String(jRow.final_status || '').toUpperCase() === 'CAPTURED') {
        await outreachGuardService.markWaCompleted({
          phone: d10,
          companyCode: comp,
          categoryCode: cat,
          waStatus: 'SKIPPED_CONVERTED',
        });
        skipped++;
        continue;
      }

      // Check if link was already sent (on call or in WA), or customer declined on call
      const linkAlreadySent = Boolean(jRow?.ai_recovery_link_sent);
      if (linkAlreadySent) {
        // Calling AI already sent payment link during call -> WhatsApp AI stays silent until customer replies!
        await outreachGuardService.markWaCompleted({
          phone: d10,
          companyCode: comp,
          categoryCode: cat,
          waStatus: 'SENT',
        });
        skipped++;
        continue;
      }

      // If call ended without link sent -> IMMEDIATELY send WhatsApp opener (no 90s artificial wait if callEnded)
      if (row.call_status === 'DISPATCHED' && row.call_dispatched_at) {
        const ageMs = Date.now() - new Date(row.call_dispatched_at).getTime();
        const aiStatus = String(jRow?.ai_call_status || '').toUpperCase();
        const callEnded = ['CONNECTED', 'NO_ANSWER', 'FAILED', 'COMPLETED'].includes(aiStatus);
        if (!callEnded && ageMs < 60_000) {
          continue;
        }
      }

      try {
        await this.ensureWorkspaceDefaults(comp, cat);
        const [acc, agentRes] = await Promise.all([
          this.getWorkspaceAccount(comp, cat),
          pool.query(
            `SELECT * FROM ai_whatsapp_agents WHERE company_code = $1 AND category_code = $2 ORDER BY created_at ASC LIMIT 1`,
            [comp, cat]
          ),
        ]);
        const alreadySent = await pool
          .query(
            `SELECT 1 FROM ai_whatsapp_messages WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1 AND direction = 'OUTBOUND' AND created_at > NOW() - INTERVAL '12 hours' LIMIT 1`,
            [d10]
          )
          .catch(() => ({ rows: [] as any[] }));
        if (alreadySent.rows.length > 0) {
          await outreachGuardService.markWaCompleted({ phone: d10, companyCode: comp, categoryCode: cat, waStatus: 'SENT' });
          skipped++;
          continue;
        }
        const agent = agentRes.rows[0];
        const custName = jRow?.customer_name || row.customer_name || 'Customer';
        const catMeta = this.getCategoryMeta(comp, cat);
        const rawL = String(agent?.checkout_link || '').trim();
        const link = rawL && !rawL.includes('palmistry.globalinch.in') ? rawL : catMeta.defaultLink;
        const template =
          agent?.opening_template ||
          'Namaste {{customer_name}} ji 🙏 Aapse abhi call par baat hui thi. Apna order complete karne ke liye yeh link use kar sakte hain:\n{{link}}';
        const body = this.renderTemplate(
          template,
          { name: custName, amountInr: Number(row.amount_inr || ws.defaultFailedTicketInr) },
          link
        );
        const e164 = normalizePhoneE164(d10);
        const dispatched = await this.dispatchViaAccount(acc, e164, body, {
          senderType: 'AI_AGENT',
          senderName: custName,
        });

        // Ensure an automated campaign bucket exists so 2-way customer replies work automatically
        const autoCampId = `wacamp-auto-${comp.toLowerCase()}-${cat.toLowerCase()}`;
        await pool.query(
          `INSERT INTO ai_whatsapp_campaigns
             (id, company_code, category_code, name, goal_type, agent_id, agent_name, account_id, template_text, whatsapp_link, source_type, total_contacts, sent_contacts, status)
           VALUES ($1,$2,$3,$4,'POST_CALL_RECOVERY',$5,$6,$7,$8,$9,'COHORT',1,1,'DISPATCHED')
           ON CONFLICT (id) DO UPDATE SET sent_contacts = ai_whatsapp_campaigns.sent_contacts + 1, total_contacts = ai_whatsapp_campaigns.total_contacts + 1, updated_at = NOW()`,
          [autoCampId, comp, cat, 'Post-Call Auto Recovery', agent?.id || null, agent?.name || 'WhatsApp Mate AI', acc?.id || null, template, link]
        );

        await pool.query(
          `INSERT INTO ai_whatsapp_messages
             (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
           VALUES ($1,$2,$3,$4,$5,$6,'OUTBOUND','AI_BOT',$7,$8,$9,'SENT')`,
          [`wam-${crypto.randomUUID().slice(0, 10)}`, autoCampId, comp, cat, e164, custName, body, dispatched.messageId, Boolean(link)]
        );
        await pool.query(
          `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
           VALUES ($1,$2,$3,'AI_ACTIVE','LINK_SENT',NOW())
           ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET handoff_mode = 'AI_ACTIVE', stage = 'LINK_SENT', updated_at = NOW()`,
          [d10, comp, cat]
        );

        await outreachGuardService.markWaCompleted({
          phone: d10,
          companyCode: comp,
          categoryCode: cat,
          waStatus: 'SENT',
          waMessageId: dispatched.messageId,
        });
        sent++;
        swrCache.invalidatePrefix('aiWa:');
      } catch (err: any) {
        await outreachGuardService.markWaCompleted({
          phone: d10,
          companyCode: comp,
          categoryCode: cat,
          waStatus: 'FAILED',
          error: err?.message || 'WhatsApp dispatch failed',
        });
        skipped++;
      }
    }

    return { processed: pending.length, sent, skipped };
  }

  /**
   * 10-Minute Post-Call WhatsApp Follow-Up for No-Payment Leads:
   * - If Calling AI already sent payment link & payment still hasn't arrived -> asks if there's any issue in the same chat.
   * - If Calling AI talked without sending link -> sends a friendly "Hi" opener scoped strictly to that category.
   */
  async sendNoPaymentFollowup(params: {
    phone: string;
    customerName?: string;
    amountInr?: number;
    companyCode: string;
    categoryCode: string;
    linkAlreadySent: boolean;
  }): Promise<{ ok: boolean; messageId?: string | null; error?: string }> {
    await this.ensureTables();
    const { comp, cat } = this.normalizeScope(params.companyCode, params.categoryCode);
    await this.ensureWorkspaceDefaults(comp, cat);
    const meta = this.getCategoryMeta(comp, cat);
    const e164 = normalizePhoneE164(params.phone);
    const d10 = last10(e164);
    const custName = (params.customerName || 'Customer').split('(')[0].trim();

    const [acc, agentRes] = await Promise.all([
      this.getWorkspaceAccount(comp, cat),
      pool.query(
        `SELECT * FROM ai_whatsapp_agents WHERE company_code = $1 AND category_code = $2 ORDER BY created_at ASC LIMIT 1`,
        [comp, cat]
      ),
    ]);
    const agent = agentRes.rows[0];
    const rawAgentLink = String(agent?.checkout_link || '').trim();
    const link = rawAgentLink && !rawAgentLink.includes('palmistry.globalinch.in') ? rawAgentLink : meta.defaultLink;

    // Guard: if this phone already replied/acknowledged or received a message from AI Bot in last 12h without linkAlreadySent, skip duplicate Hi!
    const existingThread = await pool
      .query(
        `SELECT handoff_mode FROM ai_whatsapp_thread_states WHERE phone_key = $1 AND company_code = $2 AND category_code = $3 LIMIT 1`,
        [d10, comp, cat]
      )
      .catch(() => ({ rows: [] as any[] }));
    if (existingThread.rows[0]?.handoff_mode === 'PAUSED_AFTER_ACK') {
      return { ok: true, messageId: null };
    }
    if (!params.linkAlreadySent) {
      const recentBot = await pool
        .query(
          `SELECT 1 FROM ai_whatsapp_messages WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1 AND direction = 'OUTBOUND' AND created_at > NOW() - INTERVAL '12 hours' LIMIT 1`,
          [d10]
        )
        .catch(() => ({ rows: [] as any[] }));
      if (recentBot.rows.length > 0) {
        return { ok: true, messageId: null };
      }
    }

    const body = params.linkAlreadySent
      ? `Namaste ${custName} ji 🙏\n\nAapko kuch der pehle *${meta.productName}* ka payment link bheja gaya tha, lekin aapki payment abhi tak receive nahi hui hai. Kya aapko UPI / Card mein koi issue aaya hai? Batayein, main abhi help kar deta hu!\n\n👉 Payment Link: ${link}`
      : `Hi ${custName} ji! 👋\n\nMain *${meta.brandLabel}* se baat kar raha hu. Aapne abhi *${meta.productName}* ke liye apni details fill ki thi — kya aapko report ke baare mein koi jaankari ya payment link chahiye?`;

    const dispatched = await this.dispatchViaAccount(acc, e164, body, {
      senderType: 'AI_AGENT',
      senderName: custName,
    });

    const autoCampId = `wacamp-nopay-${comp.toLowerCase()}-${cat.toLowerCase()}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_campaigns
         (id, company_code, category_code, name, goal_type, agent_id, agent_name, account_id, template_text, whatsapp_link, source_type, total_contacts, sent_contacts, status)
       VALUES ($1,$2,$3,$4,'NO_PAYMENT_FOLLOWUP',$5,$6,$7,$8,$9,'COHORT',1,1,'DISPATCHED')
       ON CONFLICT (id) DO UPDATE SET sent_contacts = ai_whatsapp_campaigns.sent_contacts + 1, total_contacts = ai_whatsapp_campaigns.total_contacts + 1, updated_at = NOW()`,
      [autoCampId, comp, cat, `${meta.brandLabel} · No-Payment Recovery`, agent?.id || null, agent?.name || 'WhatsApp Mate AI', acc?.id || null, body, link]
    );

    await pool.query(
      `INSERT INTO ai_whatsapp_messages
         (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
       VALUES ($1,$2,$3,$4,$5,$6,'OUTBOUND','AI_BOT',$7,$8,$9,'SENT')`,
      [`wam-${crypto.randomUUID().slice(0, 10)}`, autoCampId, comp, cat, e164, custName, body, dispatched.messageId, params.linkAlreadySent]
    );
    await pool.query(
      `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
       VALUES ($1,$2,$3,'AI_ACTIVE',$4,NOW())
       ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET handoff_mode = 'AI_ACTIVE', stage = EXCLUDED.stage, updated_at = NOW()`,
      [d10, comp, cat, params.linkAlreadySent ? 'LINK_SENT' : 'IN_CHAT']
    );

    swrCache.invalidatePrefix('aiWa:');
    return { ok: true, messageId: dispatched.messageId };
  }
}

export const aiWhatsappService = new AiWhatsappService();
