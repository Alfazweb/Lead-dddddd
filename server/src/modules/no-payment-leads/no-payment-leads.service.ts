import crypto from 'crypto';
import { pool } from '../../database/client';
import { env } from '../../config/env';
import { swrCache } from '../../utils/swr-cache';
import { resolveWorkspaceTables } from '../journeys/journeys.service';
import { outreachGuardService, normalizePhone10, normalizePhoneE164 } from '../ai-whatsapp/outreach-guard.service';
import { aiVoiceService } from '../ai-voice/ai-voice.service';
import { aiWhatsappService } from '../ai-whatsapp/ai-whatsapp.service';

export class NoPaymentLeadsService {
  private schemaReady = false;

  async ensureTable() {
    if (this.schemaReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS no_payment_leads (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_key VARCHAR(255) NOT NULL UNIQUE,
        visitor_id VARCHAR(120),
        ip_address VARCHAR(80),
        company_code VARCHAR(80) NOT NULL DEFAULT 'GLOBALINCH',
        category_code VARCHAR(80) NOT NULL DEFAULT 'PALMISTRY',
        customer_name VARCHAR(255) NOT NULL,
        phone_number VARCHAR(50) NOT NULL DEFAULT '',
        phone_10 VARCHAR(20) NOT NULL DEFAULT '',
        email_id VARCHAR(255),
        landing_funnel VARCHAR(120) DEFAULT 'palmistry',
        report_language VARCHAR(80) DEFAULT 'English',
        palm_hand VARCHAR(40),
        dob VARCHAR(60),
        primary_concern VARCHAR(255),
        product_plan VARCHAR(150) DEFAULT 'AI Palm Reading & Destiny Blueprint',
        quoted_amount_inr NUMERIC(12,2) NOT NULL DEFAULT 999,
        utm_source VARCHAR(100),
        utm_medium VARCHAR(100),
        meta_campaign_name VARCHAR(255),
        meta_adset_name VARCHAR(255),
        meta_ad_name VARCHAR(255),
        lead_status VARCHAR(50) NOT NULL DEFAULT 'FORM_ABANDONED',
        form_filled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        call_scheduled_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '4 minutes 30 seconds'),
        ai_call_status VARCHAR(60) NOT NULL DEFAULT 'SCHEDULED',
        ai_call_id VARCHAR(120),
        ai_call_attempts INT NOT NULL DEFAULT 0,
        ai_call_outcome VARCHAR(120),
        ai_call_summary TEXT,
        ai_last_called_at TIMESTAMPTZ,
        ai_recovery_link_sent BOOLEAN NOT NULL DEFAULT FALSE,
        wa_followup_scheduled_at TIMESTAMPTZ,
        ai_wa_status VARCHAR(60) NOT NULL DEFAULT 'PENDING',
        ai_wa_message_id VARCHAR(160),
        ai_wa_sent_at TIMESTAMPTZ,
        converted_to_razorpay BOOLEAN NOT NULL DEFAULT FALSE,
        razorpay_order_id VARCHAR(120),
        razorpay_payment_id VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE no_payment_leads ADD COLUMN IF NOT EXISTS visitor_id VARCHAR(120);
      ALTER TABLE no_payment_leads ADD COLUMN IF NOT EXISTS ip_address VARCHAR(80);
      UPDATE no_payment_leads SET landing_funnel = 'palmistry' WHERE landing_funnel = '/palmistry';
      CREATE INDEX IF NOT EXISTS idx_no_payment_leads_active
        ON no_payment_leads (converted_to_razorpay, company_code, category_code, form_filled_at DESC);
    `);
    this.schemaReady = true;
  }

  getPublicPalmistryConfig() {
    const keyId = env.RAZORPAY_KEY_ID_VASTUWHEEL || '';
    const isLive = Boolean(keyId && !keyId.includes('placeholder'));
    return {
      companyCode: 'GLOBALINCH',
      categoryCode: 'PALMISTRY',
      brandName: 'GlobalInch AI Palmistry',
      productPlan: 'AI Palm Reading & Destiny Blueprint',
      amountInr: 999,
      currency: 'INR',
      razorpayKeyId: isLive ? keyId : '',
      razorpayReady: isLive,
      languages: ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati'],
      concerns: ['Career & Wealth Growth', 'Marriage & Relationship', 'Health & Longevity', 'Full Life Destiny Map'],
    };
  }

  private async hasRecentRazorpayJourney(comp: string, cat: string, d10: string): Promise<boolean> {
    const ws = resolveWorkspaceTables(comp, cat);
    const res = await pool
      .query(
        `SELECT 1 FROM ${ws.journeysTable}
         WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
           AND coalesce(last_attempt_at, first_attempt_at, updated_at) > NOW() - INTERVAL '30 minutes'
         LIMIT 1`,
        [d10]
      )
      .catch(() => ({ rows: [] as any[] }));
    return res.rows.length > 0;
  }

  async capturePublicLead(input: {
    companyCode?: string;
    categoryCode?: string;
    visitorId?: string;
    ipAddress?: string;
    customerName?: string;
    phone?: string;
    email?: string;
    landingFunnel?: string;
    reportLanguage?: string;
    palmHand?: string;
    dob?: string;
    primaryConcern?: string;
    productPlan?: string;
    quotedAmountInr?: number;
    utmSource?: string;
    utmMedium?: string;
    metaCampaignName?: string;
    metaAdsetName?: string;
    metaAdName?: string;
  }) {
    await this.ensureTable();
    const comp = String(input.companyCode || 'GLOBALINCH').trim().toUpperCase();
    const cat = String(input.categoryCode || 'PALMISTRY').trim().toUpperCase();
    const d10 = normalizePhone10(input.phone || '');
    const cleanEmail = String(input.email || '').trim().toLowerCase();
    const cleanVisitor = String(input.visitorId || '').trim();
    const cleanIp = String(input.ipAddress || '').trim();

    if (d10.length < 10 && !cleanEmail.includes('@')) {
      throw new Error('Phone number or email address is required');
    }
    const e164 = d10.length >= 10 ? normalizePhoneE164(d10) : '';

    // If user already clicked Pay / exists in Razorpay recently, keep out of No-Payment Leads
    if (d10.length >= 10) {
      const alreadyInRzp = await this.hasRecentRazorpayJourney(comp, cat, d10);
      if (alreadyInRzp) {
        return { ok: true, excluded: true, reason: 'Already exists in Lead Management (Razorpay)' };
      }
    }

    // Find ONE existing active row by visitorId, phone_10, or email so all edits stay in 1 unified row!
    const existingRes = await pool.query(
      `SELECT id, lead_key FROM no_payment_leads
       WHERE company_code = $1 AND category_code = $2 AND converted_to_razorpay = FALSE
         AND (
           ($3 <> '' AND visitor_id = $3)
           OR ($4 <> '' AND phone_10 = $4)
           OR ($5 <> '' AND lower(coalesce(email_id,'')) = $5)
         )
       ORDER BY updated_at DESC LIMIT 1`,
      [comp, cat, cleanVisitor, d10, cleanEmail]
    );

    const guardCfg = await outreachGuardService.getConfig();
    const callDelaySec = Math.max(1, Math.round(guardCfg.callDelaySeconds ?? (guardCfg.callDelayMinutes || 4.5) * 60));
    const cleanFunnel = String(input.landingFunnel || 'palmistry').replace(/^\/+/, '');
    const custName = (input.customerName || '').trim() || 'Website Visitor';

    if (existingRes.rows[0]) {
      const exId = existingRes.rows[0].id;
      const upd = await pool.query(
        `UPDATE no_payment_leads
         SET customer_name = CASE WHEN $2 <> 'Website Visitor' THEN $2 ELSE customer_name END,
             phone_number = CASE WHEN $3 <> '' THEN $3 ELSE phone_number END,
             phone_10 = CASE WHEN $4 <> '' THEN $4 ELSE phone_10 END,
             email_id = COALESCE(NULLIF($5, ''), email_id),
             visitor_id = COALESCE(NULLIF($6, ''), visitor_id),
             ip_address = COALESCE(NULLIF($7, ''), ip_address),
             report_language = COALESCE(NULLIF($8, ''), report_language),
             palm_hand = COALESCE(NULLIF($9, ''), palm_hand),
             dob = COALESCE(NULLIF($10, ''), dob),
             primary_concern = COALESCE(NULLIF($11, ''), primary_concern),
             quoted_amount_inr = $12,
             utm_source = COALESCE(NULLIF($13, ''), utm_source),
             meta_campaign_name = COALESCE(NULLIF($14, ''), meta_campaign_name),
             lead_status = 'FORM_ABANDONED',
             converted_to_razorpay = FALSE,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          exId,
          custName,
          e164,
          d10,
          cleanEmail,
          cleanVisitor,
          cleanIp,
          input.reportLanguage || '',
          input.palmHand || '',
          input.dob || '',
          input.primaryConcern || '',
          Number(input.quotedAmountInr || 999),
          input.utmSource || '',
          input.metaCampaignName || '',
        ]
      );
      return { ok: true, lead: upd.rows[0] };
    }

    const leadKey = cleanVisitor
      ? `${comp}:${cat}:v_${cleanVisitor}`
      : d10
        ? `${comp}:${cat}:${d10}`
        : `${comp}:${cat}:em_${cleanEmail}`;
    const res = await pool.query(
      `INSERT INTO no_payment_leads (
         lead_key, visitor_id, ip_address, company_code, category_code, customer_name, phone_number, phone_10, email_id,
         landing_funnel, report_language, palm_hand, dob, primary_concern, product_plan, quoted_amount_inr,
         utm_source, utm_medium, meta_campaign_name, meta_adset_name, meta_ad_name,
         lead_status, form_filled_at, call_scheduled_at, converted_to_razorpay
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
         'FORM_ABANDONED', NOW(), NOW() + ($22 * INTERVAL '1 second'), FALSE
       )
       ON CONFLICT (lead_key) DO UPDATE SET
         customer_name = CASE WHEN EXCLUDED.customer_name <> 'Website Visitor' THEN EXCLUDED.customer_name ELSE no_payment_leads.customer_name END,
         phone_number = COALESCE(NULLIF(EXCLUDED.phone_number, ''), no_payment_leads.phone_number),
         phone_10 = COALESCE(NULLIF(EXCLUDED.phone_10, ''), no_payment_leads.phone_10),
         email_id = COALESCE(NULLIF(EXCLUDED.email_id, ''), no_payment_leads.email_id),
         ip_address = COALESCE(NULLIF(EXCLUDED.ip_address, ''), no_payment_leads.ip_address),
         report_language = COALESCE(NULLIF(EXCLUDED.report_language, ''), no_payment_leads.report_language),
         palm_hand = COALESCE(NULLIF(EXCLUDED.palm_hand, ''), no_payment_leads.palm_hand),
         dob = COALESCE(NULLIF(EXCLUDED.dob, ''), no_payment_leads.dob),
         primary_concern = COALESCE(NULLIF(EXCLUDED.primary_concern, ''), no_payment_leads.primary_concern),
         lead_status = 'FORM_ABANDONED',
         converted_to_razorpay = FALSE,
         updated_at = NOW()
       RETURNING *`,
      [
        leadKey,
        cleanVisitor || null,
        cleanIp || null,
        comp,
        cat,
        custName,
        e164,
        d10,
        cleanEmail || null,
        cleanFunnel,
        input.reportLanguage || 'English',
        input.palmHand || 'Right Hand',
        input.dob || null,
        input.primaryConcern || 'Full Life Destiny Map',
        input.productPlan || 'AI Palm Reading & Destiny Blueprint',
        Number(input.quotedAmountInr || 999),
        input.utmSource || 'direct',
        input.utmMedium || 'landing_page',
        input.metaCampaignName || 'GlobalInch Palmistry Direct',
        input.metaAdsetName || 'Palmistry Landing Funnel',
        input.metaAdName || 'AI Palm Reading Blueprint',
        callDelaySec,
      ]
    );
    const leadRow = res.rows[0];
    if (callDelaySec <= 120 && d10.length >= 10) {
      setTimeout(() => {
        void this.processDueNoPaymentPipeline().catch(() => null);
      }, Math.max(300, callDelaySec * 1000 + 80));
    }
    return { ok: true, lead: leadRow };
  }

  async markMovedToRazorpay(
    phone: string,
    comp = 'GLOBALINCH',
    cat = 'PALMISTRY',
    orderId?: string,
    paymentId?: string,
    visitorId?: string,
    email?: string
  ) {
    await this.ensureTable();
    const d10 = normalizePhone10(phone);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanVisitor = String(visitorId || '').trim();
    if (d10.length < 10 && !cleanVisitor && !cleanEmail) return;
    await pool.query(
      `UPDATE no_payment_leads
       SET converted_to_razorpay = TRUE,
           lead_status = 'MOVED_TO_RAZORPAY',
           razorpay_order_id = COALESCE($4, razorpay_order_id),
           razorpay_payment_id = COALESCE($5, razorpay_payment_id),
           updated_at = NOW()
       WHERE company_code = $2 AND category_code = $3
         AND (
           ($1 <> '' AND phone_10 = $1)
           OR ($6 <> '' AND visitor_id = $6)
           OR ($7 <> '' AND lower(coalesce(email_id,'')) = $7)
         )`,
      [d10, comp, cat, orderId || null, paymentId || null, cleanVisitor, cleanEmail]
    );
  }

  async createPalmistryRazorpayOrder(input: {
    customerName: string;
    phone: string;
    email?: string;
    visitorId?: string;
    reportLanguage?: string;
    palmHand?: string;
    dob?: string;
    primaryConcern?: string;
    amountInr?: number;
    utmSource?: string;
    utmMedium?: string;
    metaCampaignName?: string;
  }) {
    await this.ensureTable();
    const keyId = env.RAZORPAY_KEY_ID_VASTUWHEEL;
    const keySecret = env.RAZORPAY_KEY_SECRET_VASTUWHEEL;
    if (!keyId || !keySecret || keyId.includes('placeholder')) {
      throw new Error('GlobalInch Razorpay API keys are not configured in server/.env');
    }

    const d10 = normalizePhone10(input.phone);
    if (d10.length < 10) throw new Error('Valid 10-digit phone number is required');
    const e164 = normalizePhoneE164(d10);
    const amountInr = Math.max(1, Number(input.amountInr || 999));
    const amountPaise = Math.round(amountInr * 100);

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `palm_${d10}_${Date.now().toString().slice(-6)}`,
        notes: {
          company_code: 'GLOBALINCH',
          category_code: 'PALMISTRY',
          customer_name: input.customerName.trim(),
          phone_number: e164,
          email: input.email || '',
          landing_funnel: '/palmistry',
          report_language: input.reportLanguage || 'English',
          palm_hand: input.palmHand || 'Right Hand',
          dob: input.dob || '',
          primary_concern: input.primaryConcern || 'Full Life Destiny Map',
          product_plan: 'AI Palm Reading & Destiny Blueprint',
          utm_source: input.utmSource || 'direct',
          utm_medium: input.utmMedium || 'landing_page',
          utm_campaign: input.metaCampaignName || 'GlobalInch Palmistry Direct',
        },
      }),
    });

    const orderJson: any = await resp.json().catch(() => ({}));
    if (!resp.ok || !orderJson?.id) {
      throw new Error(orderJson?.error?.description || `Razorpay order creation failed (${resp.status})`);
    }

    // User clicked Pay -> immediately move out of No-Payment Lead Management!
    await this.markMovedToRazorpay(d10, 'GLOBALINCH', 'PALMISTRY', orderJson.id, undefined, input.visitorId, input.email);

    return {
      ok: true,
      orderId: orderJson.id,
      amountPaise,
      amountInr,
      currency: 'INR',
      keyId,
      customer: {
        name: input.customerName.trim(),
        email: input.email || `${d10}@palmistry.globalinch.in`,
        contact: e164,
      },
    };
  }

  async recordPalmistryPaymentOutcome(input: {
    status: 'CAPTURED' | 'FAILED';
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    customerName: string;
    phone: string;
    email?: string;
    amountInr?: number;
    reportLanguage?: string;
    palmHand?: string;
    primaryConcern?: string;
    failureReason?: string;
    paymentMethod?: string;
    utmSource?: string;
    metaCampaignName?: string;
  }) {
    await this.ensureTable();
    const d10 = normalizePhone10(input.phone);
    if (d10.length < 10) throw new Error('Valid 10-digit phone number is required');
    const e164 = normalizePhoneE164(d10);
    const amountInr = Number(input.amountInr || 999);
    const payId = input.razorpayPaymentId || `pay_palm_${input.status.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;

    if (input.status === 'CAPTURED' && input.razorpaySignature && input.razorpayPaymentId) {
      const expected = crypto
        .createHmac('sha256', env.RAZORPAY_KEY_SECRET_VASTUWHEEL)
        .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
        .digest('hex');
      if (expected !== input.razorpaySignature) {
        throw new Error('Invalid Razorpay payment signature');
      }
    }

    // Strictly remove/exclude from No Payment Leads once any Razorpay attempt happens
    await this.markMovedToRazorpay(d10, 'GLOBALINCH', 'PALMISTRY', input.razorpayOrderId, payId);

    const isCaptured = input.status === 'CAPTURED';
    const feeInr = isCaptured ? Number((amountInr * 0.0236).toFixed(2)) : 0;
    const taxInr = isCaptured ? Number((feeInr * 0.18).toFixed(2)) : 0;
    const netInr = isCaptured ? Number((amountInr - feeInr).toFixed(2)) : 0;
    const journeyKey = `ph:${d10}`;
    const now = new Date();
    const targetTables = ['demo_cj_globalinch_palmistry', 'demo_cj_globalinch_all', 'demo_cj_all'];

    for (const tbl of targetTables) {
      await pool
        .query(
          `INSERT INTO ${tbl} (
             journey_key, unique_customer_id, customer_name, phone_number, email_id, is_internal_test,
             landing_funnel, report_language, property_type, entrance_direction, product_plan,
             base_report_status, base_report_amount_inr, total_attempts_count, captured_attempts_count, failed_attempts_count,
             final_status, last_attempt_status, recovered_after_failure, last_failure_reason,
             total_captured_revenue_inr, total_fee_inr, total_tax_inr, total_net_revenue_inr,
             payment_method, latest_razorpay_order_id, latest_razorpay_payment_id, all_payment_ids,
             attribution_status, utm_source, meta_campaign_name, raw_utm_campaign,
             first_attempt_at, last_attempt_at, captured_at, updated_at
           ) VALUES (
             $1,$2,$3,$4,$5,FALSE,
             '/palmistry',$6,$7,'Palmistry',$8,
             $9,$10,1,$11,$12,
             $13,$14,FALSE,$15,
             $16,$17,$18,$19,
             $20,$21,$22,$23::jsonb,
             'DIRECT_FUNNEL',$24,$25,$25,
             $26,$26,$27,$26
           )
           ON CONFLICT (journey_key) DO UPDATE SET
             customer_name = EXCLUDED.customer_name,
             email_id = COALESCE(NULLIF(EXCLUDED.email_id,''), ${tbl}.email_id),
             total_attempts_count = ${tbl}.total_attempts_count + 1,
             captured_attempts_count = ${tbl}.captured_attempts_count + $11,
             failed_attempts_count = ${tbl}.failed_attempts_count + $12,
             final_status = CASE WHEN ${tbl}.final_status = 'CAPTURED' OR $13 = 'CAPTURED' THEN 'CAPTURED' ELSE $13 END,
             last_attempt_status = $14,
             recovered_after_failure = CASE WHEN ${tbl}.failed_attempts_count > 0 AND $13 = 'CAPTURED' THEN TRUE ELSE ${tbl}.recovered_after_failure END,
             last_failure_reason = CASE WHEN $13 = 'CAPTURED' THEN ${tbl}.last_failure_reason ELSE $15 END,
             total_captured_revenue_inr = ${tbl}.total_captured_revenue_inr + $16,
             total_fee_inr = ${tbl}.total_fee_inr + $17,
             total_tax_inr = ${tbl}.total_tax_inr + $18,
             total_net_revenue_inr = ${tbl}.total_net_revenue_inr + $19,
             latest_razorpay_order_id = $21,
             latest_razorpay_payment_id = $22,
             last_attempt_at = $26,
             captured_at = COALESCE(${tbl}.captured_at, $27),
             updated_at = $26`,
          [
            journeyKey,
            `palm_${d10}`,
            input.customerName.trim(),
            e164,
            input.email || null,
            input.reportLanguage || 'English',
            input.palmHand || 'Right Hand',
            'AI Palm Reading & Destiny Blueprint',
            isCaptured ? 'CAPTURED' : 'FAILED',
            amountInr,
            isCaptured ? 1 : 0,
            isCaptured ? 0 : 1,
            isCaptured ? 'CAPTURED' : 'FAILED',
            isCaptured ? 'captured' : 'failed',
            isCaptured ? null : input.failureReason || 'Payment cancelled or failed in Razorpay checkout',
            isCaptured ? amountInr : 0,
            feeInr,
            taxInr,
            netInr,
            input.paymentMethod || 'upi',
            input.razorpayOrderId,
            payId,
            JSON.stringify([payId]),
            input.utmSource || 'direct',
            input.metaCampaignName || 'GlobalInch Palmistry Direct',
            now,
            isCaptured ? now : null,
          ]
        )
        .catch(() => null);
    }

    swrCache.invalidatePrefix('journeys:');

    if (isCaptured) {
      await aiWhatsappService
        .handlePaymentCapturedNotification({
          phone: e164,
          customerName: input.customerName,
          amountInr,
          paymentId: payId,
        })
        .catch(() => null);
    } else {
      // Failed checkout -> enters guarded Lead Management AI workflow (Wall-protected!)
      aiWhatsappService
        .triggerNewLiveRowWorkflow({
          phone: e164,
          customerName: input.customerName,
          amountInr,
          companyCode: 'GLOBALINCH',
          categoryCode: 'PALMISTRY',
          rowTimestamp: now,
        })
        .catch(() => null);
    }

    return { ok: true, status: input.status, paymentId: payId, orderId: input.razorpayOrderId };
  }

  async listNoPaymentLeads(params: {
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
  }) {
    await this.ensureTable();
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(200, Math.max(1, Number(params.limit || 25)));
    const offset = (page - 1) * limit;

    const conds: string[] = [`converted_to_razorpay = FALSE`];
    const vals: any[] = [];
    const push = (v: any) => {
      vals.push(v);
      return `$${vals.length}`;
    };

    const comp = String(params.companyCode || 'ALL').trim().toUpperCase();
    const cat = String(params.categoryCode || 'ALL').trim().toUpperCase();
    if (comp !== 'ALL') {
      conds.push(`company_code = ${push(comp)}`);
    }
    if (cat !== 'ALL') {
      conds.push(`category_code = ${push(cat)}`);
    }
    if (params.aiCallStatus && params.aiCallStatus !== 'ALL') {
      conds.push(`ai_call_status = ${push(params.aiCallStatus)}`);
    }
    if (params.landingFunnel && params.landingFunnel !== 'ALL') {
      const f = params.landingFunnel.split(',').map((s) => s.trim().replace(/^\/+/, '')).filter(Boolean);
      if (f.length) conds.push(`replace(landing_funnel, '/', '') = ANY(${push(f)}::text[])`);
    }
    if (params.reportLanguage && params.reportLanguage !== 'ALL') {
      const l = params.reportLanguage.split(',').map((s) => s.trim()).filter(Boolean);
      if (l.length) conds.push(`report_language = ANY(${push(l)}::text[])`);
    }
    if (params.metaCampaignId && params.metaCampaignId !== 'ALL') {
      const mc = params.metaCampaignId.split(',').map((s) => s.trim()).filter(Boolean);
      if (mc.length) conds.push(`meta_campaign_name = ANY(${push(mc)}::text[])`);
    }
    if (params.placement && params.placement !== 'ALL') {
      const pl = params.placement.split(',').map((s) => s.trim()).filter(Boolean);
      if (pl.length) conds.push(`utm_medium = ANY(${push(pl)}::text[])`);
    }
    if (params.search?.trim()) {
      const s = push(`%${params.search.trim()}%`);
      conds.push(`(customer_name ILIKE ${s} OR phone_number ILIKE ${s} OR coalesce(email_id,'') ILIKE ${s} OR coalesce(landing_funnel,'') ILIKE ${s} OR coalesce(ip_address,'') ILIKE ${s})`);
    }

    const whereSql = `WHERE ${conds.join(' AND ')}`;
    const [rowsRes, aggRes, optsRes] = await Promise.all([
      pool.query(
        `SELECT * FROM no_payment_leads ${whereSql} ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${offset}`,
        vals
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE ai_call_status = 'SCHEDULED')::int AS scheduled_calls,
           COUNT(*) FILTER (WHERE ai_call_status IN ('DISPATCHED','QUEUED','CONNECTED','NO_ANSWER'))::int AS called,
           COUNT(*) FILTER (WHERE ai_wa_status IN ('LINK_CHECK_SENT','HI_OPENER_SENT'))::int AS wa_sent,
           ROUND(COALESCE(SUM(quoted_amount_inr), 0))::float AS pipeline_inr
         FROM no_payment_leads ${whereSql}`,
        vals
      ),
      pool.query(
        `SELECT
           array_remove(array_agg(DISTINCT landing_funnel), NULL) AS funnels,
           array_remove(array_agg(DISTINCT report_language), NULL) AS languages,
           array_remove(array_agg(DISTINCT utm_medium), NULL) AS placements,
           array_remove(array_agg(DISTINCT meta_campaign_name), NULL) AS campaigns,
           array_remove(array_agg(DISTINCT ai_call_status), NULL) AS ai_statuses
         FROM no_payment_leads WHERE converted_to_razorpay = FALSE`
      ),
    ]);

    const ag = aggRes.rows[0] || {};
    const opt = optsRes.rows[0] || {};
    const total = Number(ag.total || 0);

    // Map cleanly to CustomerJourneyItem shape so LeadsTableSection renders all 29+ columns identically
    const data = rowsRes.rows.map((r: any) => ({
      id: r.id,
      journey_key: r.lead_key,
      unique_customer_id: r.lead_key,
      customer_name: r.customer_name,
      phone_number: r.phone_number,
      email_id: r.email_id || '',
      is_internal_test: false,
      landing_funnel: (r.landing_funnel || 'palmistry').replace(/^\/+/, ''),
      report_language: r.report_language || 'English',
      property_type: r.palm_hand || 'Right Hand',
      entrance_direction: r.primary_concern || 'Palmistry',
      product_plan: r.product_plan || 'AI Palm Reading & Destiny Blueprint',
      base_report_status: 'NO_PAYMENT',
      base_report_amount_inr: Number(r.quoted_amount_inr || 999),
      upgrade_status: 'NONE',
      upgrade_amount_inr: 0,
      addon_name: null,
      total_attempts_count: 0,
      captured_attempts_count: 0,
      failed_attempts_count: 0,
      final_status: 'NO_PAYMENT',
      last_attempt_status: r.ai_wa_status !== 'PENDING' ? r.ai_wa_status : r.ai_call_status,
      recovered_after_failure: false,
      last_failure_reason: r.dob ? `DOB: ${r.dob} · Form filled (Did not click Pay)` : 'Form filled · Never clicked Pay button',
      total_captured_revenue_inr: 0,
      total_fee_inr: 0,
      total_tax_inr: 0,
      total_net_revenue_inr: 0,
      refund_amount_inr: 0,
      refund_status: null,
      payment_method: 'Not Initiated',
      payment_vpa_or_bank: null,
      latest_razorpay_order_id: null,
      latest_razorpay_payment_id: null,
      all_payment_ids: [],
      attribution_status: 'FORM_ONLY_NO_RAZORPAY',
      utm_source: r.utm_source || 'direct',
      placement: r.utm_medium || 'landing_page',
      meta_campaign_id: null,
      meta_campaign_name: r.meta_campaign_name || 'GlobalInch Palmistry Direct',
      meta_adset_id: null,
      meta_adset_name: r.meta_adset_name || '',
      meta_ad_id: null,
      meta_ad_name: r.meta_ad_name || '',
      meta_creative_id: null,
      meta_creative_name: null,
      meta_thumbnail_url: null,
      ad_day_spend_inr: 0,
      ad_day_impressions: 0,
      ad_day_clicks: 0,
      raw_utm_campaign: null,
      first_attempt_at: r.form_filled_at,
      last_attempt_at: r.updated_at,
      captured_at: null,
      attempts_timeline: [],
      ai_call_status: r.ai_call_status,
      ai_call_attempts: Number(r.ai_call_attempts || 0),
      ai_call_duration_sec: 0,
      ai_call_outcome: r.ai_call_outcome || (r.ai_wa_status !== 'PENDING' ? `WA: ${r.ai_wa_status}` : 'Scheduled (4.5m)'),
      ai_call_summary: r.ai_call_summary || null,
      ai_call_recording_url: null,
      ai_last_called_at: r.ai_last_called_at,
      ai_recovery_link_sent: Boolean(r.ai_recovery_link_sent),
      ai_recovered_revenue_inr: 0,
      updated_at: r.updated_at,
      // Extra fields for No-Payment pipeline UI
      company_code: r.company_code,
      category_code: r.category_code,
      call_scheduled_at: r.call_scheduled_at,
      wa_followup_scheduled_at: r.wa_followup_scheduled_at,
      ai_wa_status: r.ai_wa_status,
      ai_wa_sent_at: r.ai_wa_sent_at,
    }));

    return {
      data,
      summary: {
        total,
        scheduledCalls: Number(ag.scheduled_calls || 0),
        called: Number(ag.called || 0),
        waSent: Number(ag.wa_sent || 0),
        pipelineInr: Number(ag.pipeline_inr || 0),
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filterOptions: {
        funnels: (opt.funnels || []).filter(Boolean),
        languages: (opt.languages || []).filter(Boolean),
        placements: (opt.placements || []).filter(Boolean),
        campaigns: (opt.campaigns || []).filter(Boolean).map((c: string) => ({ campaign_id: c, campaign_name: c })),
        ai_call_statuses: (opt.ai_statuses || []).filter(Boolean),
      },
    };
  }

  async markLinkSentByPhone(d10: string) {
    await this.ensureTable();
    await pool
      .query(
        `UPDATE no_payment_leads SET ai_recovery_link_sent = TRUE, updated_at = NOW() WHERE phone_10 = $1 AND converted_to_razorpay = FALSE`,
        [d10]
      )
      .catch(() => null);
  }

  async triggerPipelineNowForLead(id: string) {
    await this.ensureTable();
    const res = await pool.query(`SELECT * FROM no_payment_leads WHERE id = $1 AND converted_to_razorpay = FALSE LIMIT 1`, [id]);
    const row = res.rows[0];
    if (!row) return { ok: false, error: 'Lead not found or already moved to Razorpay' };

    const verdict = await outreachGuardService.isPhoneAllowed({
      phone: row.phone_number,
      companyCode: row.company_code,
      categoryCode: row.category_code,
      rowTimestamp: row.form_filled_at,
      sourceType: 'AUTO',
    });
    if (!verdict.allowed) {
      return { ok: false, blocked: true, error: verdict.reason };
    }

    const callRes: any = await aiVoiceService.triggerSingleAutoCallForNewRow({
      phone: row.phone_number,
      customerName: row.customer_name,
      amountInr: Number(row.quoted_amount_inr || 999),
      companyCode: row.company_code,
      categoryCode: row.category_code,
      rowTimestamp: row.form_filled_at,
    });

    await pool.query(
      `UPDATE no_payment_leads
       SET ai_call_status = $2::varchar,
           ai_call_id = COALESCE($3::varchar, ai_call_id),
           ai_call_attempts = ai_call_attempts + 1,
           ai_last_called_at = NOW(),
           wa_followup_scheduled_at = CASE WHEN $4::boolean THEN NULL ELSE NOW() END,
           updated_at = NOW()
       WHERE id = $1`,
      [row.id, callRes?.ok ? 'DISPATCHED' : 'QUEUED', callRes?.callId || null, Boolean(callRes?.ok)]
    );
    return { ok: true, callResult: callRes };
  }

  async deleteNoPaymentLead(id: string) {
    await this.ensureTable();
    const res = await pool.query(`DELETE FROM no_payment_leads WHERE id = $1 RETURNING phone_10`, [id]);
    const row = res.rows[0];
    if (row?.phone_10) {
      await outreachGuardService.clearPhoneTestingHistory(row.phone_10);
    }
    return { ok: true, deleted: Boolean(row) };
  }

  /**
   * Background AI Call (max 2 attempts on no-answer) + Post-Call WhatsApp pipeline for No-Payment Leads.
   * Strictly gated by Outreach Safety Wall so historical/protected rows are NEVER touched!
   */
  private pipelineRunning = false;

  async processDueNoPaymentPipeline() {
    if (this.pipelineRunning) return;
    this.pipelineRunning = true;
    try {
      await this.runDueNoPaymentPipelineInternal();
    } finally {
      this.pipelineRunning = false;
    }
  }

  private async runDueNoPaymentPipelineInternal() {
    await this.ensureTable();
    const guardCfg = await outreachGuardService.getConfig();
    const callDelaySec = Math.max(1, Math.round(guardCfg.callDelaySeconds ?? (guardCfg.callDelayMinutes || 4.5) * 60));

    // 1) Process Call #1 (scheduled) & Call #2 (retry_scheduled, hard cap max 2 calls)
    const dueCalls = await pool.query(
      `SELECT * FROM no_payment_leads
       WHERE converted_to_razorpay = FALSE
         AND ai_call_status IN ('SCHEDULED', 'RETRY_SCHEDULED')
         AND ai_call_attempts < 2
         AND call_scheduled_at <= NOW()
       ORDER BY call_scheduled_at ASC
       LIMIT 10`
    );

    for (const row of dueCalls.rows) {
      // Atomic claim so concurrent 30s ticks NEVER double-dial
      const claim = await pool.query(
        `UPDATE no_payment_leads SET ai_call_status = 'DIALING', updated_at = NOW()
         WHERE id = $1 AND ai_call_status IN ('SCHEDULED', 'RETRY_SCHEDULED') AND ai_call_attempts < 2
         RETURNING id`,
        [row.id]
      );
      if (claim.rowCount === 0) continue;

      const moved = await this.hasRecentRazorpayJourney(row.company_code, row.category_code, row.phone_10);
      if (moved) {
        await this.markMovedToRazorpay(row.phone_10, row.company_code, row.category_code);
        continue;
      }

      const verdict = await outreachGuardService.isPhoneAllowed({
        phone: row.phone_number,
        companyCode: row.company_code,
        categoryCode: row.category_code,
        rowTimestamp: row.form_filled_at,
        sourceType: 'AUTO',
      });

      if (!verdict.allowed) {
        await pool.query(
          `UPDATE no_payment_leads SET ai_call_status = 'SKIPPED_WALL', ai_wa_status = 'SKIPPED_WALL', updated_at = NOW() WHERE id = $1`,
          [row.id]
        );
        continue;
      }

      const isRetry = Number(row.ai_call_attempts || 0) >= 1;
      const callRes: any = await aiVoiceService.triggerSingleAutoCallForNewRow({
        phone: row.phone_number,
        customerName: row.customer_name,
        amountInr: Number(row.quoted_amount_inr || 999),
        companyCode: row.company_code,
        categoryCode: row.category_code,
        rowTimestamp: row.form_filled_at,
        allowRetry: isRetry,
        managedByNoPayment: true,
      });

      const nextAttempts = Number(row.ai_call_attempts || 0) + 1;
      // If Calling AI did not place a call at all, immediately evaluate post-call WhatsApp.
      // Otherwise wait for remote call completion check below so ai_recovery_link_sent is accurate.
      const scheduleWaNow = !callRes?.ok;
      await pool.query(
        `UPDATE no_payment_leads
         SET ai_call_status = $2::varchar,
             ai_call_id = COALESCE($3::varchar, ai_call_id),
             ai_call_attempts = $4,
             ai_last_called_at = NOW(),
             wa_followup_scheduled_at = CASE WHEN $5::boolean THEN NOW() ELSE NULL END,
             updated_at = NOW()
         WHERE id = $1`,
        [
          row.id,
          callRes?.ok ? (nextAttempts >= 2 ? 'DISPATCHED_FINAL' : 'DISPATCHED') : 'SKIPPED',
          callRes?.callId || null,
          nextAttempts,
          scheduleWaNow,
        ]
      );
    }

    // 2) Check Call #1 & Call #2 outcomes (>=25s after dial for fast transitions):
    // - Call #1 NO_ANSWER -> schedule Retry #2 (max 2 calls)
    // - Call #1 CONNECTED or Call #2 finished -> immediately trigger WA check (NOW)
    const checkActiveCalls = await pool.query(
      `SELECT * FROM no_payment_leads
       WHERE converted_to_razorpay = FALSE
         AND ai_call_status IN ('DISPATCHED', 'DISPATCHED_FINAL')
         AND wa_followup_scheduled_at IS NULL
         AND ai_last_called_at <= NOW() - INTERVAL '25 seconds'
       LIMIT 10`
    );

    for (const row of checkActiveCalls.rows) {
      const outcome = await aiVoiceService.checkLatestRemoteCallState({
        phone: row.phone_number,
        callId: row.ai_call_id,
        companyCode: row.company_code,
        categoryCode: row.category_code,
      });
      const attempts = Number(row.ai_call_attempts || 1);
      const elapsedMs = row.ai_last_called_at ? Date.now() - new Date(row.ai_last_called_at).getTime() : 0;

      if (outcome === 'CONNECTED') {
        await pool.query(
          `UPDATE no_payment_leads
           SET ai_call_status = 'CONNECTED',
               wa_followup_scheduled_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [row.id]
        );
      } else if (attempts < 2 && (outcome === 'NO_ANSWER' || elapsedMs > 90_000)) {
        // Customer didn't answer Call #1 -> schedule ONE final retry (Call #2)
        await pool.query(
          `UPDATE no_payment_leads
           SET ai_call_status = 'RETRY_SCHEDULED',
               ai_call_outcome = 'No Answer (Retry #2 Scheduled)',
               call_scheduled_at = NOW() + ($2 * INTERVAL '1 second'),
               updated_at = NOW()
           WHERE id = $1`,
          [row.id, Math.max(15, Math.min(callDelaySec, 30))]
        );
      } else if (attempts >= 2 && (outcome === 'NO_ANSWER' || elapsedMs > 90_000)) {
        // Call #2 finished without answer -> immediately hand off to WhatsApp
        await pool.query(
          `UPDATE no_payment_leads
           SET ai_call_status = 'NO_ANSWER',
               ai_call_outcome = 'No Answer (2 Attempts Done)',
               wa_followup_scheduled_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [row.id]
        );
      }
    }

    // 3) Process immediate event-driven post-call WhatsApp actions
    const dueWa = await pool.query(
      `SELECT * FROM no_payment_leads
       WHERE converted_to_razorpay = FALSE
         AND ai_wa_status = 'PENDING'
         AND wa_followup_scheduled_at IS NOT NULL
         AND wa_followup_scheduled_at <= NOW()
       ORDER BY wa_followup_scheduled_at ASC
       LIMIT 10`
    );

    for (const row of dueWa.rows) {
      const verdict = await outreachGuardService.isPhoneAllowed({
        phone: row.phone_number,
        companyCode: row.company_code,
        categoryCode: row.category_code,
        rowTimestamp: row.form_filled_at,
        sourceType: 'AUTO',
      });
      if (!verdict.allowed) {
        await pool.query(`UPDATE no_payment_leads SET ai_wa_status = 'SKIPPED_WALL', updated_at = NOW() WHERE id = $1`, [row.id]);
        continue;
      }

      // Check if customer completed payment in Razorpay in the meantime
      const ws = resolveWorkspaceTables(row.company_code, row.category_code);
      const jRes = await pool
        .query(
          `SELECT final_status, ai_recovery_link_sent FROM ${ws.journeysTable}
           WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
           LIMIT 1`,
          [row.phone_10]
        )
        .catch(() => ({ rows: [] as any[] }));
      const jRow = jRes.rows[0];
      if (jRow && String(jRow.final_status || '').toUpperCase() === 'CAPTURED') {
        await this.markMovedToRazorpay(row.phone_10, row.company_code, row.category_code);
        await pool.query(`UPDATE no_payment_leads SET ai_wa_status = 'SKIPPED_CONVERTED', updated_at = NOW() WHERE id = $1`, [row.id]);
        continue;
      }

      // Prevent duplicate WhatsApp messages if mid-call WhatsApp or AI Bot already messaged this phone recently!
      const alreadyMessagedRes = await pool
        .query(
          `SELECT 1 FROM ai_whatsapp_messages
           WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1
             AND direction = 'OUTBOUND'
             AND created_at > NOW() - INTERVAL '12 hours'
           LIMIT 1`,
          [row.phone_10]
        )
        .catch(() => ({ rows: [] as any[] }));
      const linkSentOnCall = Boolean(row.ai_recovery_link_sent || jRow?.ai_recovery_link_sent);
      if (linkSentOnCall) {
        // Calling AI already sent payment link on WhatsApp — do NOT send any proactive message.
        // AI WhatsApp Mate will ONLY reply if the customer messages back on WhatsApp!
        await pool.query(`UPDATE no_payment_leads SET ai_wa_status = 'LINK_SENT_ON_CALL', updated_at = NOW() WHERE id = $1`, [row.id]);
        continue;
      }
      if (alreadyMessagedRes.rows.length > 0) {
        await pool.query(`UPDATE no_payment_leads SET ai_wa_status = 'ALREADY_MESSAGED', updated_at = NOW() WHERE id = $1`, [row.id]);
        continue;
      }
      const linkAlreadySent = false;
      // If a link was already sent < 5 min ago or customer already acknowledged, skip re-sending
      const ackRes = await pool
        .query(
          `SELECT handoff_mode FROM ai_whatsapp_thread_states WHERE phone_key = $1 AND company_code = $2 AND category_code = $3 LIMIT 1`,
          [row.phone_10, row.company_code, row.category_code]
        )
        .catch(() => ({ rows: [] as any[] }));
      if (ackRes.rows[0]?.handoff_mode === 'PAUSED_AFTER_ACK') {
        await pool.query(`UPDATE no_payment_leads SET ai_wa_status = 'ACKNOWLEDGED', updated_at = NOW() WHERE id = $1`, [row.id]);
        continue;
      }
      const waRes = await aiWhatsappService
        .sendNoPaymentFollowup({
          phone: row.phone_number,
          customerName: row.customer_name,
          amountInr: Number(row.quoted_amount_inr || 999),
          companyCode: row.company_code,
          categoryCode: row.category_code,
          linkAlreadySent,
        })
        .catch((err: any) => ({ ok: false, error: err?.message }));

      await pool.query(
        `UPDATE no_payment_leads
         SET ai_wa_status = $2::varchar,
             ai_wa_message_id = COALESCE($3::varchar, ai_wa_message_id),
             ai_wa_sent_at = CASE WHEN $4::boolean THEN NOW() ELSE ai_wa_sent_at END,
             updated_at = NOW()
         WHERE id = $1`,
        [
          row.id,
          (waRes as any)?.ok ? (linkAlreadySent ? 'LINK_CHECK_SENT' : 'HI_OPENER_SENT') : 'FAILED',
          (waRes as any)?.messageId || null,
          Boolean((waRes as any)?.ok),
        ]
      );
    }
  }
}

export const noPaymentLeadsService = new NoPaymentLeadsService();
