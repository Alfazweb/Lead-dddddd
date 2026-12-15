import { pool } from '../../database/client';
import { swrCache } from '../../utils/swr-cache';

const JOURNEY_SWR_OPTIONS = { freshMs: 45_000, staleMs: 600_000 };

export interface WorkspaceTables {
  key: string;
  journeysTable: string;
  rzpTable: string;
  metaTable: string;
  defaultFailedTicketInr: number;
}

export function resolveWorkspaceTables(companyCode?: string | null, categoryCode?: string | null): WorkspaceTables {
  const comp = String(companyCode || 'GLOBALINCH').trim().toUpperCase();
  const catRaw = String(categoryCode || '').trim().toUpperCase();
  const cat = catRaw === 'VASTUWHEEL' ? 'VASTU_REPORT' : catRaw === 'VASTU-WEBINAR' ? 'ASTROSHI' : catRaw;

  if (comp === 'ALL') {
    return {
      key: 'demo_all',
      journeysTable: 'demo_cj_all',
      rzpTable: 'demo_rzp_all',
      metaTable: 'demo_meta_all',
      defaultFailedTicketInr: 1499,
    };
  }

  if (comp === 'GLOBALINCH') {
    if (cat === 'PALMISTRY') {
      return {
        key: 'demo_globalinch_palmistry',
        journeysTable: 'demo_cj_globalinch_palmistry',
        rzpTable: 'demo_rzp_globalinch_palmistry',
        metaTable: 'demo_meta_globalinch_palmistry',
        defaultFailedTicketInr: 999,
      };
    }
    if (cat === 'ALL') {
      return {
        key: 'demo_globalinch_all',
        journeysTable: 'demo_cj_globalinch_all',
        rzpTable: 'demo_rzp_globalinch_all',
        metaTable: 'demo_meta_globalinch_all',
        defaultFailedTicketInr: 1499,
      };
    }
    return {
      key: 'demo_globalinch_vastu_report',
      journeysTable: 'demo_cj_globalinch_vastu_report',
      rzpTable: 'demo_rzp_globalinch_vastu_report',
      metaTable: 'demo_meta_globalinch_vastu_report',
      defaultFailedTicketInr: 1499,
    };
  }

  if (comp === 'VASTU_SHIKHAR') {
    if (cat === 'ASTROLOGY') {
      return {
        key: 'demo_vastu_shikhar_astrology',
        journeysTable: 'demo_cj_vastu_shikhar_astrology',
        rzpTable: 'demo_rzp_vastu_shikhar_astrology',
        metaTable: 'demo_meta_vastu_shikhar_astrology',
        defaultFailedTicketInr: 1199,
      };
    }
    if (cat === 'CONSULTANCY') {
      return {
        key: 'demo_vastu_shikhar_consultancy',
        journeysTable: 'demo_cj_vastu_shikhar_consultancy',
        rzpTable: 'demo_rzp_vastu_shikhar_consultancy',
        metaTable: 'demo_meta_vastu_shikhar_consultancy',
        defaultFailedTicketInr: 4999,
      };
    }
    if (cat === 'ALL') {
      return {
        key: 'demo_vastu_shikhar_all',
        journeysTable: 'demo_cj_vastu_shikhar_all',
        rzpTable: 'demo_rzp_vastu_shikhar_all',
        metaTable: 'demo_meta_vastu_shikhar_all',
        defaultFailedTicketInr: 97,
      };
    }
    return {
      key: 'demo_vastu_shikhar_vastu',
      journeysTable: 'demo_cj_vastu_shikhar_vastu',
      rzpTable: 'demo_rzp_vastu_shikhar_vastu',
      metaTable: 'demo_meta_vastu_shikhar_vastu',
      defaultFailedTicketInr: 97,
    };
  }

  if (comp === 'MANGO_TREE') {
    return {
      key: 'demo_mango_tree_astroshi',
      journeysTable: 'demo_cj_mango_tree_astroshi',
      rzpTable: 'demo_rzp_mango_tree_astroshi',
      metaTable: 'demo_meta_mango_tree_astroshi',
      defaultFailedTicketInr: 499,
    };
  }

  return {
    key: 'demo_all',
    journeysTable: 'demo_cj_all',
    rzpTable: 'demo_rzp_all',
    metaTable: 'demo_meta_all',
    defaultFailedTicketInr: 1499,
  };
}

export function invalidateJourneysCache(prefix = 'journeys:') {
  swrCache.invalidatePrefix(prefix);
}

function normPhone(raw: any): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : null;
}

function parseNotesUtm(notes: any) {
  let n: any = {};
  if (notes && typeof notes === 'object' && !Array.isArray(notes)) {
    n = notes;
  } else if (typeof notes === 'string') {
    try {
      const parsed = JSON.parse(notes);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) n = parsed;
    } catch {
      n = {};
    }
  }

  let parsedDetails: any = {};
  if (n.utm_details) {
    if (typeof n.utm_details === 'string') {
      try {
        const p = JSON.parse(n.utm_details);
        if (p && typeof p === 'object') parsedDetails = p;
      } catch {
        parsedDetails = {};
      }
    } else if (typeof n.utm_details === 'object') {
      parsedDetails = n.utm_details;
    }
  }

  // Merge top-level legacy UTM keys (used in Feb–Sep pre-November rows) with utm_details (Sep–Nov+)
  const topLevelUtm: Record<string, any> = {};
  for (const key of [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
    'utm_id',
    'utm_platform',
    'ad_id',
  ]) {
    if (n[key] && String(n[key]).trim() && String(n[key]).trim().toLowerCase() !== 'organic / none') {
      topLevelUtm[key] = n[key];
    }
  }

  // Unpack packed UTM parameters embedded inside utm_source (e.g. "fb utm_medium=paid utm_campaign=... utm_term=...")
  const rawSrc = String(topLevelUtm.utm_source || '').trim();
  if (rawSrc.includes('utm_')) {
    const cleanSourceToken = rawSrc.split(/\s+/)[0];
    if (cleanSourceToken) {
      topLevelUtm.utm_source = cleanSourceToken.toUpperCase() === 'FB' || cleanSourceToken.toLowerCase() === 'fb'
        ? 'FB'
        : cleanSourceToken;
    }
    const kvRegex = /(utm_[a-z_]+)=([^\s]+)/g;
    let m: RegExpExecArray | null;
    while ((m = kvRegex.exec(rawSrc)) !== null) {
      const [, k, v] = m;
      if (v && !v.includes('{{') && !topLevelUtm[k]) {
        topLevelUtm[k] = v;
      }
    }
  }

  const mergedUtm: Record<string, any> = { ...topLevelUtm, ...parsedDetails };

  // Extract trailing 15–18 digit Meta IDs from composite strings like "<ad_name>_<ad_id>" or "<adset_name>_<adset_id>"
  const contentStr = String(mergedUtm.utm_content || '').trim();
  const contentIdMatch = contentStr.match(/_(\d{15,20})$/);
  if (contentIdMatch && !mergedUtm.ad_id) {
    mergedUtm.ad_id = contentIdMatch[1];
  }
  const termStr = String(mergedUtm.utm_term || '').trim();
  const termIdMatch = termStr.match(/_(\d{15,20})$/);
  if (termIdMatch) {
    mergedUtm.utm_term = termIdMatch[1];
  }

  return { n, utm: mergedUtm };
}

function resolveIdentityFromPaymentRow(r: any) {
  const { n, utm } = parseNotesUtm(r.notes);
  const ph = normPhone(n.phone_number || n.customer_phone || n.phone || r.contact);
  const rawEmail = String(n.email_id || n.customer_email || n.email || r.email || '').trim().toLowerCase();
  const email = rawEmail && rawEmail !== 'n/a' && rawEmail !== 'na' && rawEmail.includes('@') ? rawEmail : null;
  const custId = n.unique_customer_id ? String(n.unique_customer_id).trim() : null;
  const journeyKey = ph
    ? `ph:${ph}`
    : custId
      ? `cid:${custId}`
      : email
        ? `em:${email}`
        : `pay:${r.razorpay_payment_id}`;
  return { n, utm, ph, email, custId, journeyKey };
}

function isUpgradePaymentRow(r: any, n: any, hasWebinarBase = false): boolean {
  const prod = String(n.product || '').toLowerCase();
  const ptype = String(n.payment_type || n.paymentType || '').toLowerCase();
  const desc = String(r.description || '').toLowerCase();
  const amt = Number(r.amount_inr != null ? r.amount_inr : Number(r.amount || 0) / 100);
  if (
    prod === 'upgrade' ||
    ptype.includes('upgrade') ||
    Boolean(n.upgrade_type) ||
    Boolean(n.base_payment_id) ||
    Boolean(n.base_order_id) ||
    desc.includes('consultation upgrade')
  ) {
    return true;
  }
  if (
    hasWebinarBase &&
    (ptype.includes('seat booking') ||
      ptype.includes('installment') ||
      ptype.includes('elite_seat') ||
      String(n.course || '').toLowerCase().includes('advance booking') ||
      amt >= 3999)
  ) {
    return true;
  }
  return false;
}

function isInternalTestRow(r: any, n: any, ph: string | null, email: string | null): boolean {
  const amt = Number(r.amount_inr != null ? r.amount_inr : Number(r.amount || 0) / 100);
  if (amt <= 1) return true;
  if (email && (email.includes('@mangotreetech.com') || email === 'test@gmail.com' || email === 'imwork4u@gmail.com')) {
    return true;
  }
  if (ph && ['6666666666', '4656565757'].includes(ph)) return true;
  const nm = String(n.full_name || n.customer_name || n.name || '').trim().toLowerCase();
  if (nm === 'test') return true;
  return false;
}

interface MetaIndexMaps {
  metaByAdName: Map<string, any[]>;
  metaByAdsetId: Map<string, any[]>;
  metaByAdId: Map<string, any[]>;
  metaByCampaignName: Map<string, any[]>;
}

function indexMetaRows(rows: any[]): MetaIndexMaps {
  const metaByAdName = new Map<string, any[]>();
  const metaByAdsetId = new Map<string, any[]>();
  const metaByAdId = new Map<string, any[]>();
  const metaByCampaignName = new Map<string, any[]>();

  for (const m of rows) {
    if (m.ad_name) {
      const k = String(m.ad_name).trim().toLowerCase();
      if (!metaByAdName.has(k)) metaByAdName.set(k, []);
      metaByAdName.get(k)!.push(m);
    }
    if (m.adset_id) {
      const k = String(m.adset_id).trim();
      if (!metaByAdsetId.has(k)) metaByAdsetId.set(k, []);
      metaByAdsetId.get(k)!.push(m);
    }
    if (m.ad_id) {
      const k = String(m.ad_id).trim();
      if (!metaByAdId.has(k)) metaByAdId.set(k, []);
      metaByAdId.get(k)!.push(m);
    }
    if (m.campaign_name) {
      const k = String(m.campaign_name).trim().toLowerCase();
      if (!metaByCampaignName.has(k)) metaByCampaignName.set(k, []);
      metaByCampaignName.get(k)!.push(m);
    }
  }
  return { metaByAdName, metaByAdsetId, metaByAdId, metaByCampaignName };
}

export interface JourneyFilterParams {
  companyCode?: string;
  categoryCode?: string;
  page?: number;
  limit?: number;
  finalStatus?: string; // ALL | CAPTURED | FAILED
  recoveredOnly?: boolean;
  upgradeStatus?: string; // ALL | CAPTURED | BUMP_CAPTURED | FAILED | NOT_TAKEN | ANY_UPGRADE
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
  aiCallStatus?: string; // ALL | NOT_CALLED | NOT_REQUIRED | QUEUED | CONNECTED | RECOVERED_BY_AI | etc.
  aiCallOutcome?: string;
  aiSentiment?: string;
  aiRecoveryLink?: string;
  excludeTests?: boolean;
  search?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export class JourneysService {
  /**
   * Ensure journeys table exists for target workspace
   */
  async ensureSchema(tableName = 'customer_journeys') {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        journey_key VARCHAR(255) NOT NULL UNIQUE,
        unique_customer_id VARCHAR(120),
        customer_name VARCHAR(255) NOT NULL,
        phone_number VARCHAR(50),
        email_id VARCHAR(255),
        is_internal_test BOOLEAN NOT NULL DEFAULT FALSE,
        landing_funnel VARCHAR(100),
        report_language VARCHAR(150),
        property_type VARCHAR(100),
        entrance_direction VARCHAR(150),
        product_plan VARCHAR(150),
        base_report_status VARCHAR(50),
        base_report_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        upgrade_status VARCHAR(50),
        upgrade_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        addon_name VARCHAR(150),
        total_attempts_count INTEGER NOT NULL DEFAULT 1,
        captured_attempts_count INTEGER NOT NULL DEFAULT 0,
        failed_attempts_count INTEGER NOT NULL DEFAULT 0,
        final_status VARCHAR(50) NOT NULL,
        last_attempt_status VARCHAR(50) NOT NULL,
        recovered_after_failure BOOLEAN NOT NULL DEFAULT FALSE,
        last_failure_reason TEXT,
        total_captured_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        total_fee_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        total_tax_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        total_net_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        refund_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        refund_status VARCHAR(50),
        payment_method VARCHAR(50),
        payment_vpa_or_bank VARCHAR(255),
        latest_razorpay_order_id VARCHAR(120),
        latest_razorpay_payment_id VARCHAR(120),
        all_payment_ids JSONB NOT NULL DEFAULT '[]',
        attribution_status VARCHAR(80),
        utm_source VARCHAR(100),
        placement VARCHAR(150),
        meta_campaign_id VARCHAR(100),
        meta_campaign_name VARCHAR(255),
        meta_adset_id VARCHAR(100),
        meta_adset_name VARCHAR(255),
        meta_ad_id VARCHAR(100),
        meta_ad_name VARCHAR(255),
        meta_creative_id VARCHAR(100),
        meta_creative_name TEXT,
        meta_thumbnail_url TEXT,
        ad_day_spend_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        ad_day_impressions BIGINT NOT NULL DEFAULT 0,
        ad_day_clicks BIGINT NOT NULL DEFAULT 0,
        raw_utm_campaign TEXT,
        first_attempt_at TIMESTAMPTZ,
        last_attempt_at TIMESTAMPTZ,
        captured_at TIMESTAMPTZ,
        attempts_timeline JSONB NOT NULL DEFAULT '[]',
        ai_call_status VARCHAR(60) NOT NULL DEFAULT 'NOT_CALLED',
        ai_call_attempts INTEGER NOT NULL DEFAULT 0,
        ai_call_duration_sec INTEGER NOT NULL DEFAULT 0,
        ai_call_outcome VARCHAR(120),
        ai_call_summary TEXT,
        ai_call_recording_url TEXT,
        ai_last_called_at TIMESTAMPTZ,
        ai_recovery_link_sent BOOLEAN NOT NULL DEFAULT FALSE,
        ai_recovered_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_status VARCHAR(60) NOT NULL DEFAULT 'NOT_CALLED';
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_duration_sec INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_outcome VARCHAR(120);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_summary TEXT;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_recording_url TEXT;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_last_called_at TIMESTAMPTZ;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_recovery_link_sent BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_recovered_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_sentiment VARCHAR(40);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_lead_category VARCHAR(40);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_lead_score INTEGER;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_next_action TEXT;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_transcript TEXT;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ai_call_provider VARCHAR(40);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS coupon_applied VARCHAR(120);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS customer_location VARCHAR(150);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS primary_challenge TEXT;
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS date_of_birth VARCHAR(60);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS gender VARCHAR(40);
      ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS base_reference_id VARCHAR(120);
      CREATE INDEX IF NOT EXISTS ${tableName}_final_status_idx ON ${tableName} (final_status);
      CREATE INDEX IF NOT EXISTS ${tableName}_last_attempt_idx ON ${tableName} (last_attempt_at DESC);
      CREATE INDEX IF NOT EXISTS ${tableName}_captured_at_idx ON ${tableName} (captured_at DESC);
      CREATE INDEX IF NOT EXISTS ${tableName}_funnel_idx ON ${tableName} (landing_funnel);
      CREATE INDEX IF NOT EXISTS ${tableName}_campaign_idx ON ${tableName} (meta_campaign_id);
      CREATE INDEX IF NOT EXISTS ${tableName}_adset_idx ON ${tableName} (meta_adset_id);
      CREATE INDEX IF NOT EXISTS ${tableName}_ai_status_idx ON ${tableName} (ai_call_status);
      CREATE INDEX IF NOT EXISTS ${tableName}_ad_idx ON ${tableName} (meta_ad_id);
      CREATE INDEX IF NOT EXISTS ${tableName}_phone_idx ON ${tableName} (phone_number);
    `);
  }

  private buildJourneyRecord(
    journeyKey: string,
    attempts: any[],
    metaMaps: MetaIndexMaps,
    existingAi?: any
  ) {
    attempts.sort((a, b) => new Date(a.razorpay_created_at).getTime() - new Date(b.razorpay_created_at).getTime());
    const first = attempts[0];
    const latest = attempts[attempts.length - 1];

    const capturedRows = attempts.filter((a) => a.status === 'captured');
    const refundedRows = attempts.filter((a) => a.status === 'refunded');
    const failedRows = attempts.filter((a) => a.status === 'failed');

    let uniqueCustomerId: string | null = null;
    let customerName = 'Direct QR / Unknown';
    let phoneNumber: string | null = null;
    let emailId: string | null = null;
    let landingFunnel: string | null = null;
    let reportLanguage: string | null = null;
    let propertyType: string | null = null;
    let entranceDirection: string | null = null;
    let addonName: string | null = null;
    let couponApplied: string | null = null;
    let customerLocation: string | null = null;
    let primaryChallenge: string | null = null;
    let dateOfBirth: string | null = null;
    let gender: string | null = null;
    let baseReferenceId: string | null = null;
    let isInternalTest = false;

    let bestUtm: any = null;
    let utmFromLatest = false;

    for (let i = 0; i < attempts.length; i++) {
      const row = attempts[i];
      const { n, utm, ph, email, custId } = resolveIdentityFromPaymentRow(row);
      if (custId) uniqueCustomerId = custId;
      if (n.full_name || n.customer_name || n.name) {
        customerName = String(n.full_name || n.customer_name || n.name).trim();
      }
      if (ph) phoneNumber = `+91${ph}`;
      if (email) emailId = email;

      const rawPtype = String(n.payment_type || n.paymentType || '').trim();
      const rawWeb = String(n.webinar_name || '').trim();
      const rawSrc = String(n.source || '').trim();
      const normalizedWeb = rawWeb ? rawWeb.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') : null;
      const normalizedPtype = rawPtype.toLowerCase().includes('seat booking')
        ? 'seat_booking_4k'
        : rawPtype.toLowerCase().includes('installment')
          ? 'installment_8k'
          : rawPtype.toLowerCase().includes('elite_seat')
            ? 'elite_seat'
            : rawPtype.toLowerCase().includes('sales_team')
              ? 'sales_team'
              : rawPtype.toLowerCase().includes('form_checkout')
                ? 'form_checkout'
                : null;
      const normalizedSrc =
        rawSrc && rawSrc.toLowerCase() !== 'landing page'
          ? rawSrc.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
          : null;
      const rowFunnel =
        n.route ||
        n.campaign ||
        n.origin_funnel ||
        n.url_code ||
        normalizedWeb ||
        normalizedPtype ||
        normalizedSrc;
      if (rowFunnel) landingFunnel = String(rowFunnel).trim().toLowerCase();

      if (n.report_language) reportLanguage = String(n.report_language).trim();
      else if (n.webinar_name && !reportLanguage) reportLanguage = String(n.webinar_name).trim();
      else if (n.course && !reportLanguage) reportLanguage = String(n.course).trim();

      if (n.property_type) propertyType = String(n.property_type).trim();
      else if (n.choose_your_profession && !propertyType) propertyType = String(n.choose_your_profession).trim();

      if (n.entrance_direction) entranceDirection = String(n.entrance_direction).trim();
      if (n.addon && n.addon !== 'None') addonName = String(n.addon).trim();
      if (n.upgrade_type && !addonName) addonName = String(n.upgrade_type).trim();
      if (rawPtype && !addonName && (rawPtype.toLowerCase().includes('seat') || rawPtype.toLowerCase().includes('installment'))) {
        addonName = rawPtype;
      }
      if (n.coupon_applied && String(n.coupon_applied).trim() !== 'None') {
        couponApplied = String(n.coupon_applied).trim();
      }
      if (n.current_location) customerLocation = String(n.current_location).trim();
      else if (n.state && !customerLocation) customerLocation = String(n.state).trim();
      if (n.primary_challenge) primaryChallenge = String(n.primary_challenge).trim();
      if (n.date_of_birth) dateOfBirth = String(n.date_of_birth).trim();
      if (n.gender && n.gender !== 'N/A') gender = String(n.gender).trim();
      if (n.original_payment_id || n.base_payment_id || n.base_order_id) {
        baseReferenceId = String(n.original_payment_id || n.base_payment_id || n.base_order_id).trim();
      }

      if (isInternalTestRow(row, n, ph, email)) {
        isInternalTest = true;
      }

      if (utm && (utm.utm_content || utm.utm_term || utm.utm_campaign || utm.utm_medium || utm.utm_source)) {
        bestUtm = { ...utm, _attemptDate: row.razorpay_created_at };
        utmFromLatest = i === attempts.length - 1;
      }
    }

    if (!landingFunnel && first.description === 'QRv2 Payment') landingFunnel = 'qr_direct';
    else if (!landingFunnel && first.description === 'Wallet Top-up') landingFunnel = 'wallet_topup';

    const hasWebinarBase = attempts.some((a) => {
      const { n: an } = parseNotesUtm(a.notes);
      const amt = Number(a.amount_inr || 0);
      return (
        String(an.plan || '') === '97' ||
        String(an.webinar_name || '').toLowerCase().includes('webinar') ||
        String(a.description || '').toLowerCase().includes('webinar') ||
        (amt > 1 && amt <= 199 && !an.reportType)
      );
    });

    const baseCaptured = capturedRows.filter((r) => !isUpgradePaymentRow(r, parseNotesUtm(r.notes).n, hasWebinarBase));
    const baseFailed = failedRows.filter((r) => !isUpgradePaymentRow(r, parseNotesUtm(r.notes).n, hasWebinarBase));
    const upgCaptured = capturedRows.filter((r) => isUpgradePaymentRow(r, parseNotesUtm(r.notes).n, hasWebinarBase));
    const upgFailed = failedRows.filter((r) => isUpgradePaymentRow(r, parseNotesUtm(r.notes).n, hasWebinarBase));
    const bumpCaptured = capturedRows.some((r) => {
      const { n } = parseNotesUtm(r.notes);
      return n.bump === 'true' || (n.addon && n.addon !== 'None');
    });

    const baseReportAmount = baseCaptured.reduce((s, r) => s + Number(r.amount_inr || 0), 0);
    const upgradeAmount = upgCaptured.reduce((s, r) => s + Number(r.amount_inr || 0), 0);

    const baseReportStatus = baseCaptured.length > 0 ? 'CAPTURED' : baseFailed.length > 0 ? 'FAILED' : 'SKIPPED';
    const upgradeStatus =
      upgCaptured.length > 0
        ? 'CAPTURED'
        : bumpCaptured
          ? 'BUMP_CAPTURED'
          : upgFailed.length > 0
            ? 'FAILED'
            : 'NOT_TAKEN';

    const firstNotes = parseNotesUtm(first.notes).n;
    const primaryPtype = String(firstNotes.payment_type || firstNotes.paymentType || '');
    let productPlan = hasWebinarBase ? 'Vastu Webinar (₹97)' : 'Vastu Report (₹1,499)';
    if (isInternalTest) productPlan = 'Internal Test (₹1)';
    else if (first.description === 'QRv2 Payment') productPlan = 'QRv2 Direct Payment';
    else if (first.description === 'Wallet Top-up') productPlan = 'Wallet Top-up';
    else if (hasWebinarBase && upgCaptured.length > 0) productPlan = 'Webinar (₹97) + High-Ticket Seat/Course';
    else if (hasWebinarBase && upgFailed.length > 0 && baseCaptured.length > 0) productPlan = 'Webinar (₹97) · Upgrade Pending';
    else if (baseCaptured.length > 0 && upgCaptured.length > 0) productPlan = 'Report + Upgrade';
    else if (baseCaptured.length > 0 && bumpCaptured) productPlan = 'Report + Consultation Bump';
    else if (upgCaptured.length > 0 && baseCaptured.length === 0) productPlan = 'Direct Upgrade Only';
    else if (baseCaptured.length === 0 && upgFailed.length > 0) productPlan = 'Upgrade Attempt (Failed)';
    else if (!hasWebinarBase && primaryPtype) {
      const amtLabel = Math.round(Number((capturedRows[0] || latest).amount_inr || 0));
      productPlan = `${primaryPtype}${amtLabel > 0 ? ` (₹${amtLabel.toLocaleString('en-IN')})` : ''}`;
    } else if (capturedRows.length > 0 && capturedRows[0].amount_inr) {
      const firstAmt = Math.round(Number(capturedRows[0].amount_inr));
      if (hasWebinarBase) {
        productPlan = firstAmt !== 97 ? `${firstNotes.webinar_name || 'Vastu Webinar'} (₹${firstAmt})` : 'Vastu Webinar (₹97)';
      } else if (firstAmt !== 1499) {
        productPlan = `${capturedRows[0].description || 'Vastu Report'} (₹${firstAmt})`;
      }
    }

    const finalStatus =
      capturedRows.length > 0 ? 'CAPTURED' : refundedRows.length > 0 ? 'REFUNDED' : 'FAILED';
    const lastAttemptStatus =
      latest.status === 'captured' ? 'CAPTURED' : latest.status === 'refunded' ? 'REFUNDED' : 'FAILED';
    const recoveredAfterFailure = finalStatus === 'CAPTURED' && failedRows.length > 0;

    const totalCapturedRevenue = capturedRows.reduce((s, r) => s + Number(r.amount_inr || 0), 0);
    const totalFee = capturedRows.reduce((s, r) => s + Number(r.fee || 0) / 100, 0);
    const totalTax = capturedRows.reduce((s, r) => s + Number(r.tax || 0) / 100, 0);
    const totalNet = Math.max(0, totalCapturedRevenue - totalFee - totalTax);
    const refundAmt = attempts.reduce((s, r) => s + Number(r.amount_refunded || 0) / 100, 0);
    const refundStatus = attempts.find((r) => r.refund_status)?.refund_status || null;

    const primaryPayRow = capturedRows.length > 0 ? capturedRows[capturedRows.length - 1] : latest;
    const lastFailRow = failedRows.length > 0 ? failedRows[failedRows.length - 1] : null;
    const lastFailureReason = lastFailRow
      ? [lastFailRow.error_code, lastFailRow.error_reason, lastFailRow.error_description].filter(Boolean).join(' — ') ||
        'Payment Failed'
      : null;

    let attributionStatus = isInternalTest ? 'INTERNAL_TEST' : 'NO_UTM';
    let utmSource: string | null = null;
    let placement: string | null = null;
    let metaCampaignId: string | null = null;
    let metaCampaignName: string | null = null;
    let metaAdsetId: string | null = null;
    let metaAdsetName: string | null = null;
    let metaAdId: string | null = null;
    let metaAdName: string | null = null;
    let metaCreativeId: string | null = null;
    let metaCreativeName: string | null = null;
    let metaThumbnailUrl: string | null = null;
    let adDaySpend = 0;
    let adDayImpressions = 0;
    let adDayClicks = 0;
    let rawUtmCampaign: string | null = null;

    if (bestUtm) {
      utmSource = bestUtm.utm_source || 'FB';
      placement = bestUtm.utm_medium || null;
      rawUtmCampaign = bestUtm.utm_campaign || null;

      const utmContent = String(bestUtm.utm_content || '').trim();
      const utmTerm = String(bestUtm.utm_term || '').trim();
      const utmAdId = String(bestUtm.ad_id || '').trim();
      const utmCamp = String(rawUtmCampaign || '').trim();

      if (utmContent.includes('{{') || (utmCamp && utmCamp.includes('{{'))) {
        if (!isInternalTest) attributionStatus = 'MACRO_UNEXPANDED';
      } else {
        const matchedByAdName = utmContent ? metaMaps.metaByAdName.get(utmContent.toLowerCase()) : undefined;
        const matchedByAdId = utmAdId ? metaMaps.metaByAdId.get(utmAdId) : undefined;
        const matchedByAdsetId = utmTerm ? metaMaps.metaByAdsetId.get(utmTerm) : undefined;
        let matchedByCampaignName = utmCamp ? metaMaps.metaByCampaignName.get(utmCamp.toLowerCase()) : undefined;
        if (!matchedByCampaignName && utmCamp) {
          const lowCamp = utmCamp.toLowerCase();
          let bestPrefixLen = 0;
          for (const [knownCamp, rows] of metaMaps.metaByCampaignName.entries()) {
            if (lowCamp.startsWith(knownCamp) && knownCamp.length > bestPrefixLen) {
              bestPrefixLen = knownCamp.length;
              matchedByCampaignName = rows;
            }
          }
        }
        const candidates = matchedByAdName || matchedByAdId || matchedByAdsetId || matchedByCampaignName || null;

        if (candidates && candidates.length > 0) {
          const targetDate = new Date(bestUtm._attemptDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          const sameDay = candidates.find((m) => new Date(m.date_start).toISOString().slice(0, 10) === targetDate);
          const ref = sameDay || candidates[candidates.length - 1];

          metaCampaignId = ref.campaign_id;
          metaCampaignName = ref.campaign_name;
          metaAdsetId = ref.adset_id;
          metaAdsetName = ref.adset_name;
          if (matchedByAdName || matchedByAdId) {
            metaAdId = ref.ad_id;
            metaAdName = ref.ad_name;
            metaCreativeId = ref.creative_id;
            metaCreativeName = ref.creative_name;
            metaThumbnailUrl = ref.thumbnail_url;
          }
          adDaySpend = Number(ref.spend || 0);
          adDayImpressions = Number(ref.impressions || 0);
          adDayClicks = Number(ref.clicks || 0);

          if (!isInternalTest) {
            attributionStatus = utmFromLatest || attempts.length === 1 ? 'DIRECT_META_MATCH' : 'INHERITED_JOURNEY_MATCH';
          }
        } else if (!isInternalTest) {
          attributionStatus = 'LEGACY_CAMPAIGN';
        }
      }
    }

    const timeline = attempts.map((a) => {
      const parsed = parseNotesUtm(a.notes).n;
      return {
        paymentId: a.razorpay_payment_id,
        orderId: a.order_id,
        status: a.status,
        amountInr: Number(a.amount_inr || 0),
        product: isUpgradePaymentRow(a, parsed, hasWebinarBase) ? 'upgrade' : parsed.product || (hasWebinarBase ? 'webinar' : 'report'),
        paymentType: parsed.payment_type || null,
        method: a.method,
        vpaOrBank: a.vpa || a.bank || a.wallet || null,
        feeInr: Number(a.fee || 0) / 100,
        taxInr: Number(a.tax || 0) / 100,
        errorCode: a.error_code,
        errorDescription: a.error_description || a.error_reason,
        createdAt: a.razorpay_created_at,
        notes: parsed,
      };
    });

    const defaultAiStatus = failedRows.length > 0 && finalStatus === 'FAILED' ? 'NOT_CALLED' : 'NOT_REQUIRED';

    return {
      finalStatus,
      values: [
        journeyKey,
        uniqueCustomerId,
        customerName,
        phoneNumber,
        emailId,
        isInternalTest,
        landingFunnel,
        reportLanguage,
        propertyType,
        entranceDirection,
        productPlan,
        baseReportStatus,
        baseReportAmount.toFixed(2),
        upgradeStatus,
        upgradeAmount.toFixed(2),
        addonName,
        attempts.length,
        capturedRows.length,
        failedRows.length,
        finalStatus,
        lastAttemptStatus,
        recoveredAfterFailure,
        lastFailureReason,
        totalCapturedRevenue.toFixed(2),
        totalFee.toFixed(2),
        totalTax.toFixed(2),
        totalNet.toFixed(2),
        refundAmt.toFixed(2),
        refundStatus,
        primaryPayRow.method || null,
        primaryPayRow.vpa || primaryPayRow.bank || primaryPayRow.wallet || null,
        primaryPayRow.order_id || latest.order_id || null,
        primaryPayRow.razorpay_payment_id || latest.razorpay_payment_id,
        JSON.stringify(attempts.map((a) => a.razorpay_payment_id)),
        attributionStatus,
        utmSource,
        placement,
        metaCampaignId,
        metaCampaignName,
        metaAdsetId,
        metaAdsetName,
        metaAdId,
        metaAdName,
        metaCreativeId,
        metaCreativeName,
        metaThumbnailUrl,
        adDaySpend.toFixed(2),
        adDayImpressions,
        adDayClicks,
        rawUtmCampaign,
        first.razorpay_created_at,
        latest.razorpay_created_at,
        capturedRows.length > 0 ? capturedRows[0].razorpay_created_at : null,
        JSON.stringify(timeline),
        existingAi?.ai_call_status || defaultAiStatus,
        existingAi?.ai_call_attempts ?? 0,
        existingAi?.ai_call_duration_sec ?? 0,
        existingAi?.ai_call_outcome || null,
        existingAi?.ai_call_summary || null,
        existingAi?.ai_call_recording_url || null,
        existingAi?.ai_last_called_at || null,
        existingAi?.ai_recovery_link_sent ?? false,
        existingAi?.ai_recovered_revenue_inr ?? 0,
        couponApplied,
        customerLocation,
        primaryChallenge,
        dateOfBirth,
        gender,
        baseReferenceId,
      ],
    };
  }

  private async upsertCustomerJourneyRecord(client: any, values: any[], tableName = 'customer_journeys') {
    await client.query(
      `INSERT INTO ${tableName} (
        journey_key, unique_customer_id, customer_name, phone_number, email_id, is_internal_test,
        landing_funnel, report_language, property_type, entrance_direction,
        product_plan, base_report_status, base_report_amount_inr, upgrade_status, upgrade_amount_inr, addon_name,
        total_attempts_count, captured_attempts_count, failed_attempts_count, final_status, last_attempt_status, recovered_after_failure, last_failure_reason,
        total_captured_revenue_inr, total_fee_inr, total_tax_inr, total_net_revenue_inr, refund_amount_inr, refund_status,
        payment_method, payment_vpa_or_bank, latest_razorpay_order_id, latest_razorpay_payment_id, all_payment_ids,
        attribution_status, utm_source, placement, meta_campaign_id, meta_campaign_name, meta_adset_id, meta_adset_name,
        meta_ad_id, meta_ad_name, meta_creative_id, meta_creative_name, meta_thumbnail_url,
        ad_day_spend_inr, ad_day_impressions, ad_day_clicks, raw_utm_campaign,
        first_attempt_at, last_attempt_at, captured_at, attempts_timeline,
        ai_call_status, ai_call_attempts, ai_call_duration_sec, ai_call_outcome,
        ai_call_summary, ai_call_recording_url, ai_last_called_at,
        ai_recovery_link_sent, ai_recovered_revenue_inr,
        coupon_applied, customer_location, primary_challenge, date_of_birth, gender, base_reference_id
      ) VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,
        $17,$18,$19,$20,$21,$22,$23,
        $24,$25,$26,$27,$28,$29,
        $30,$31,$32,$33,$34,
        $35,$36,$37,$38,$39,$40,$41,
        $42,$43,$44,$45,$46,
        $47,$48,$49,$50,
        $51,$52,$53,$54,
        $55,$56,$57,$58,$59,$60,$61,$62,$63,
        $64,$65,$66,$67,$68,$69
      )
      ON CONFLICT (journey_key) DO UPDATE SET
        unique_customer_id = EXCLUDED.unique_customer_id,
        customer_name = EXCLUDED.customer_name,
        phone_number = EXCLUDED.phone_number,
        email_id = EXCLUDED.email_id,
        is_internal_test = EXCLUDED.is_internal_test,
        landing_funnel = EXCLUDED.landing_funnel,
        report_language = EXCLUDED.report_language,
        property_type = EXCLUDED.property_type,
        entrance_direction = EXCLUDED.entrance_direction,
        product_plan = EXCLUDED.product_plan,
        base_report_status = EXCLUDED.base_report_status,
        base_report_amount_inr = EXCLUDED.base_report_amount_inr,
        upgrade_status = EXCLUDED.upgrade_status,
        upgrade_amount_inr = EXCLUDED.upgrade_amount_inr,
        addon_name = EXCLUDED.addon_name,
        total_attempts_count = EXCLUDED.total_attempts_count,
        captured_attempts_count = EXCLUDED.captured_attempts_count,
        failed_attempts_count = EXCLUDED.failed_attempts_count,
        final_status = EXCLUDED.final_status,
        last_attempt_status = EXCLUDED.last_attempt_status,
        recovered_after_failure = EXCLUDED.recovered_after_failure,
        last_failure_reason = EXCLUDED.last_failure_reason,
        total_captured_revenue_inr = EXCLUDED.total_captured_revenue_inr,
        total_fee_inr = EXCLUDED.total_fee_inr,
        total_tax_inr = EXCLUDED.total_tax_inr,
        total_net_revenue_inr = EXCLUDED.total_net_revenue_inr,
        refund_amount_inr = EXCLUDED.refund_amount_inr,
        refund_status = EXCLUDED.refund_status,
        payment_method = EXCLUDED.payment_method,
        payment_vpa_or_bank = EXCLUDED.payment_vpa_or_bank,
        latest_razorpay_order_id = EXCLUDED.latest_razorpay_order_id,
        latest_razorpay_payment_id = EXCLUDED.latest_razorpay_payment_id,
        all_payment_ids = EXCLUDED.all_payment_ids,
        attribution_status = EXCLUDED.attribution_status,
        utm_source = EXCLUDED.utm_source,
        placement = EXCLUDED.placement,
        meta_campaign_id = EXCLUDED.meta_campaign_id,
        meta_campaign_name = EXCLUDED.meta_campaign_name,
        meta_adset_id = EXCLUDED.meta_adset_id,
        meta_adset_name = EXCLUDED.meta_adset_name,
        meta_ad_id = EXCLUDED.meta_ad_id,
        meta_ad_name = EXCLUDED.meta_ad_name,
        meta_creative_id = EXCLUDED.meta_creative_id,
        meta_creative_name = EXCLUDED.meta_creative_name,
        meta_thumbnail_url = EXCLUDED.meta_thumbnail_url,
        ad_day_spend_inr = EXCLUDED.ad_day_spend_inr,
        ad_day_impressions = EXCLUDED.ad_day_impressions,
        ad_day_clicks = EXCLUDED.ad_day_clicks,
        raw_utm_campaign = EXCLUDED.raw_utm_campaign,
        first_attempt_at = EXCLUDED.first_attempt_at,
        last_attempt_at = EXCLUDED.last_attempt_at,
        captured_at = EXCLUDED.captured_at,
        attempts_timeline = EXCLUDED.attempts_timeline,
        ai_call_status = EXCLUDED.ai_call_status,
        ai_call_attempts = EXCLUDED.ai_call_attempts,
        ai_call_duration_sec = EXCLUDED.ai_call_duration_sec,
        ai_call_outcome = EXCLUDED.ai_call_outcome,
        ai_call_summary = EXCLUDED.ai_call_summary,
        ai_call_recording_url = EXCLUDED.ai_call_recording_url,
        ai_last_called_at = EXCLUDED.ai_last_called_at,
        ai_recovery_link_sent = EXCLUDED.ai_recovery_link_sent,
        ai_recovered_revenue_inr = EXCLUDED.ai_recovered_revenue_inr,
        coupon_applied = EXCLUDED.coupon_applied,
        customer_location = EXCLUDED.customer_location,
        primary_challenge = EXCLUDED.primary_challenge,
        date_of_birth = EXCLUDED.date_of_birth,
        gender = EXCLUDED.gender,
        base_reference_id = EXCLUDED.base_reference_id,
        updated_at = NOW()`,
      values
    );
  }

  private async upsertCustomerJourneyBatch(client: any, allValues: any[][], tableName = 'customer_journeys') {
    const CHUNK = 25;
    for (let i = 0; i < allValues.length; i += CHUNK) {
      const slice = allValues.slice(i, i + CHUNK);
      const valuesSql: string[] = [];
      const flatParams: any[] = [];
      let pIdx = 1;
      for (const rowVals of slice) {
        const phs: string[] = [];
        for (const v of rowVals) {
          flatParams.push(v);
          phs.push(`$${pIdx++}`);
        }
        valuesSql.push(`(${phs.join(',')})`);
      }
      await client.query(
        `INSERT INTO ${tableName} (
          journey_key, unique_customer_id, customer_name, phone_number, email_id, is_internal_test,
          landing_funnel, report_language, property_type, entrance_direction,
          product_plan, base_report_status, base_report_amount_inr, upgrade_status, upgrade_amount_inr, addon_name,
          total_attempts_count, captured_attempts_count, failed_attempts_count, final_status, last_attempt_status, recovered_after_failure, last_failure_reason,
          total_captured_revenue_inr, total_fee_inr, total_tax_inr, total_net_revenue_inr, refund_amount_inr, refund_status,
          payment_method, payment_vpa_or_bank, latest_razorpay_order_id, latest_razorpay_payment_id, all_payment_ids,
          attribution_status, utm_source, placement, meta_campaign_id, meta_campaign_name, meta_adset_id, meta_adset_name,
          meta_ad_id, meta_ad_name, meta_creative_id, meta_creative_name, meta_thumbnail_url,
          ad_day_spend_inr, ad_day_impressions, ad_day_clicks, raw_utm_campaign,
          first_attempt_at, last_attempt_at, captured_at, attempts_timeline,
          ai_call_status, ai_call_attempts, ai_call_duration_sec, ai_call_outcome,
          ai_call_summary, ai_call_recording_url, ai_last_called_at,
          ai_recovery_link_sent, ai_recovered_revenue_inr,
          coupon_applied, customer_location, primary_challenge, date_of_birth, gender, base_reference_id
        ) VALUES ${valuesSql.join(',')}
        ON CONFLICT (journey_key) DO UPDATE SET
          unique_customer_id = EXCLUDED.unique_customer_id,
          customer_name = EXCLUDED.customer_name,
          phone_number = EXCLUDED.phone_number,
          email_id = EXCLUDED.email_id,
          is_internal_test = EXCLUDED.is_internal_test,
          landing_funnel = EXCLUDED.landing_funnel,
          report_language = EXCLUDED.report_language,
          property_type = EXCLUDED.property_type,
          entrance_direction = EXCLUDED.entrance_direction,
          product_plan = EXCLUDED.product_plan,
          base_report_status = EXCLUDED.base_report_status,
          base_report_amount_inr = EXCLUDED.base_report_amount_inr,
          upgrade_status = EXCLUDED.upgrade_status,
          upgrade_amount_inr = EXCLUDED.upgrade_amount_inr,
          addon_name = EXCLUDED.addon_name,
          total_attempts_count = EXCLUDED.total_attempts_count,
          captured_attempts_count = EXCLUDED.captured_attempts_count,
          failed_attempts_count = EXCLUDED.failed_attempts_count,
          final_status = EXCLUDED.final_status,
          last_attempt_status = EXCLUDED.last_attempt_status,
          recovered_after_failure = EXCLUDED.recovered_after_failure,
          last_failure_reason = EXCLUDED.last_failure_reason,
          total_captured_revenue_inr = EXCLUDED.total_captured_revenue_inr,
          total_fee_inr = EXCLUDED.total_fee_inr,
          total_tax_inr = EXCLUDED.total_tax_inr,
          total_net_revenue_inr = EXCLUDED.total_net_revenue_inr,
          refund_amount_inr = EXCLUDED.refund_amount_inr,
          refund_status = EXCLUDED.refund_status,
          payment_method = EXCLUDED.payment_method,
          payment_vpa_or_bank = EXCLUDED.payment_vpa_or_bank,
          latest_razorpay_order_id = EXCLUDED.latest_razorpay_order_id,
          latest_razorpay_payment_id = EXCLUDED.latest_razorpay_payment_id,
          all_payment_ids = EXCLUDED.all_payment_ids,
          attribution_status = EXCLUDED.attribution_status,
          utm_source = EXCLUDED.utm_source,
          placement = EXCLUDED.placement,
          meta_campaign_id = EXCLUDED.meta_campaign_id,
          meta_campaign_name = EXCLUDED.meta_campaign_name,
          meta_adset_id = EXCLUDED.meta_adset_id,
          meta_adset_name = EXCLUDED.meta_adset_name,
          meta_ad_id = EXCLUDED.meta_ad_id,
          meta_ad_name = EXCLUDED.meta_ad_name,
          meta_creative_id = EXCLUDED.meta_creative_id,
          meta_creative_name = EXCLUDED.meta_creative_name,
          meta_thumbnail_url = EXCLUDED.meta_thumbnail_url,
          ad_day_spend_inr = EXCLUDED.ad_day_spend_inr,
          ad_day_impressions = EXCLUDED.ad_day_impressions,
          ad_day_clicks = EXCLUDED.ad_day_clicks,
          raw_utm_campaign = EXCLUDED.raw_utm_campaign,
          first_attempt_at = EXCLUDED.first_attempt_at,
          last_attempt_at = EXCLUDED.last_attempt_at,
          captured_at = EXCLUDED.captured_at,
          attempts_timeline = EXCLUDED.attempts_timeline,
          ai_call_status = EXCLUDED.ai_call_status,
          ai_call_attempts = EXCLUDED.ai_call_attempts,
          ai_call_duration_sec = EXCLUDED.ai_call_duration_sec,
          ai_call_outcome = EXCLUDED.ai_call_outcome,
          ai_call_summary = EXCLUDED.ai_call_summary,
          ai_call_recording_url = EXCLUDED.ai_call_recording_url,
          ai_last_called_at = EXCLUDED.ai_last_called_at,
          ai_recovery_link_sent = EXCLUDED.ai_recovery_link_sent,
          ai_recovered_revenue_inr = EXCLUDED.ai_recovered_revenue_inr,
          coupon_applied = EXCLUDED.coupon_applied,
          customer_location = EXCLUDED.customer_location,
          primary_challenge = EXCLUDED.primary_challenge,
          date_of_birth = EXCLUDED.date_of_birth,
          gender = EXCLUDED.gender,
          base_reference_id = EXCLUDED.base_reference_id,
          updated_at = NOW()`,
        flatParams
      );
    }
  }

  /**
   * Upsert a raw Razorpay payment entity (from webhook or live API) into razorpay_november_raw_payments
   * and immediately auto-merge that customer's row in customer_journeys so failed/captured retries stay 1 unified row.
   */
  async upsertRawRazorpayPayment(p: any): Promise<any> {
    const createdUnix = Number(p.created_at || Math.floor(Date.now() / 1000));
    const amountPaise = Number(p.amount || 0);
    const res = await pool.query(
      `INSERT INTO razorpay_november_raw_payments (
        razorpay_payment_id, entity, amount, amount_inr, currency, status,
        order_id, invoice_id, international, method, amount_refunded, refund_status,
        captured, description, card_id, card_details, bank, wallet, vpa,
        email, contact, fee, tax, error_code, error_description, error_source,
        error_step, error_reason, acquirer_data, upi, notes,
        razorpay_created_at_unix, razorpay_created_at, raw_payload
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
        $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,
        $27,$28,$29,$30,$31,$32,$33,$34
      )
      ON CONFLICT (razorpay_payment_id) DO UPDATE SET
        status = EXCLUDED.status,
        amount_refunded = EXCLUDED.amount_refunded,
        refund_status = EXCLUDED.refund_status,
        captured = EXCLUDED.captured,
        fee = COALESCE(EXCLUDED.fee, razorpay_november_raw_payments.fee),
        tax = COALESCE(EXCLUDED.tax, razorpay_november_raw_payments.tax),
        error_code = COALESCE(EXCLUDED.error_code, razorpay_november_raw_payments.error_code),
        error_description = COALESCE(EXCLUDED.error_description, razorpay_november_raw_payments.error_description),
        error_reason = COALESCE(EXCLUDED.error_reason, razorpay_november_raw_payments.error_reason),
        card_details = COALESCE(EXCLUDED.card_details, razorpay_november_raw_payments.card_details),
        acquirer_data = COALESCE(EXCLUDED.acquirer_data, razorpay_november_raw_payments.acquirer_data),
        upi = COALESCE(EXCLUDED.upi, razorpay_november_raw_payments.upi),
        notes = CASE WHEN EXCLUDED.notes::text <> '{}' THEN EXCLUDED.notes ELSE razorpay_november_raw_payments.notes END,
        raw_payload = EXCLUDED.raw_payload,
        fetched_at = NOW()
      RETURNING *`,
      [
        p.id,
        p.entity || 'payment',
        amountPaise,
        amountPaise / 100,
        p.currency || 'INR',
        p.status,
        p.order_id || null,
        p.invoice_id || null,
        Boolean(p.international),
        p.method || null,
        Number(p.amount_refunded || 0),
        p.refund_status || null,
        Boolean(p.captured),
        p.description || null,
        p.card_id || null,
        p.card ? JSON.stringify(p.card) : null,
        p.bank || null,
        p.wallet || null,
        p.vpa || null,
        p.email || null,
        p.contact || null,
        p.fee != null ? Number(p.fee) : null,
        p.tax != null ? Number(p.tax) : null,
        p.error_code || null,
        p.error_description || null,
        p.error_source || null,
        p.error_step || null,
        p.error_reason || null,
        p.acquirer_data ? JSON.stringify(p.acquirer_data) : null,
        p.upi ? JSON.stringify(p.upi) : null,
        p.notes ? JSON.stringify(p.notes) : '{}',
        createdUnix,
        new Date(createdUnix * 1000),
        JSON.stringify(p),
      ]
    );
    return res.rows[0];
  }

  async ingestRazorpayPaymentAndSync(paymentEntity: any): Promise<void> {
    if (!paymentEntity?.id) return;
    await this.ensureSchema();
    const savedRow = await this.upsertRawRazorpayPayment(paymentEntity);
    await this.syncJourneyForPaymentRow(savedRow);
  }

  async ingestRazorpayRefundAndSync(refundEntity: any): Promise<void> {
    const rzpPaymentId = refundEntity?.payment_id;
    if (!rzpPaymentId) return;
    await this.ensureSchema();
    const res = await pool.query(
      `UPDATE razorpay_november_raw_payments
       SET amount_refunded = GREATEST(coalesce(amount_refunded, 0), $2),
           refund_status = CASE
             WHEN GREATEST(coalesce(amount_refunded, 0), $2) >= amount THEN 'full'
             ELSE coalesce($3, refund_status, 'partial')
           END,
           status = CASE
             WHEN GREATEST(coalesce(amount_refunded, 0), $2) >= amount THEN 'refunded'
             ELSE status
           END,
           fetched_at = NOW()
       WHERE razorpay_payment_id = $1
       RETURNING *`,
      [rzpPaymentId, Number(refundEntity.amount || 0), refundEntity.status || null]
    );
    if (res.rows[0]) {
      await this.syncJourneyForPaymentRow(res.rows[0]);
    }
  }

  private async syncJourneyForPaymentRow(savedRow: any): Promise<void> {
    const { ph, email, custId, journeyKey } = resolveIdentityFromPaymentRow(savedRow);
    const conds: string[] = [`razorpay_payment_id = $1`];
    const vals: any[] = [savedRow.razorpay_payment_id];
    const pushV = (v: any) => {
      vals.push(v);
      return `$${vals.length}`;
    };
    if (ph) {
      const p = pushV(`%${ph}%`);
      conds.push(`contact ILIKE ${p}`, `notes->>'phone_number' ILIKE ${p}`, `notes->>'customer_phone' ILIKE ${p}`, `notes->>'phone' ILIKE ${p}`);
    }
    if (custId) {
      conds.push(`notes->>'unique_customer_id' = ${pushV(custId)}`);
    }
    if (email) {
      const em = pushV(email);
      conds.push(`lower(email) = ${em}`, `lower(notes->>'email_id') = ${em}`, `lower(notes->>'customer_email') = ${em}`, `lower(notes->>'email') = ${em}`);
    }

    const [attemptsRes, metaRes, existingAiRes] = await Promise.all([
      pool.query(`SELECT * FROM razorpay_november_raw_payments WHERE ${conds.join(' OR ')} ORDER BY razorpay_created_at ASC`, vals),
      pool.query(`SELECT * FROM meta_november_raw_insights`),
      pool.query(
        `SELECT journey_key, ai_call_status, ai_call_attempts, ai_call_duration_sec, ai_call_outcome,
                ai_call_summary, ai_call_recording_url, ai_last_called_at,
                ai_recovery_link_sent, ai_recovered_revenue_inr
         FROM customer_journeys
         WHERE journey_key = ANY($1::text[])`,
        [[journeyKey, ...(custId ? [`cid:${custId}`] : []), ...(email ? [`em:${email}`] : [])]]
      ),
    ]);

    const attempts = attemptsRes.rows;
    if (attempts.length === 0) return;

    const metaMaps = indexMetaRows(metaRes.rows);
    const aiRow = existingAiRes.rows.find((r) => r.journey_key === journeyKey) || existingAiRes.rows[0] || undefined;
    const record = this.buildJourneyRecord(journeyKey, attempts, metaMaps, aiRow);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await this.upsertCustomerJourneyRecord(client, record.values);
      // Merge away older weaker keys (e.g. email-only or cid-only) once unified into primary key
      const staleKeys = [
        ...(custId ? [`cid:${custId}`] : []),
        ...(email ? [`em:${email}`] : []),
        ...attempts.map((a) => `pay:${a.razorpay_payment_id}`),
      ].filter((k) => k !== journeyKey);
      if (staleKeys.length > 0) {
        await client.query(`DELETE FROM customer_journeys WHERE journey_key = ANY($1::text[]) AND journey_key <> $2`, [staleKeys, journeyKey]);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    invalidateJourneysCache();
  }

  /**
   * Upsert Meta ad-level insight rows (from Meta Graph API sync) into meta_november_raw_insights
   */
  async upsertMetaRawInsights(rows: any[], accInfo?: { accountId?: string; name?: string; currency?: string; adMetaMap?: Map<string, any> }, triggerRebuild = false): Promise<number> {
    if (!rows || rows.length === 0) return 0;
    const accountId = accInfo?.accountId || process.env.META_AD_ACCOUNT_ID || 'act_845822215217013';
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const row of rows) {
        if (!row.ad_id || !row.date_start || !row.date_stop) continue;
        const adMeta = accInfo?.adMetaMap?.get(row.ad_id) || {};
        await client.query(
          `INSERT INTO meta_november_raw_insights (
            ad_account_id, account_name, account_currency,
            campaign_id, campaign_name, objective, buying_type,
            adset_id, adset_name, optimization_goal,
            ad_id, ad_name, effective_status, creative_id, creative_name, thumbnail_url,
            date_start, date_stop, spend, impressions, reach, frequency,
            clicks, unique_clicks, ctr, unique_ctr, cpc, cpm, cpp, cost_per_unique_click,
            inline_link_clicks, inline_link_click_ctr, cost_per_inline_link_click,
            inline_post_engagement, cost_per_inline_post_engagement, social_spend,
            outbound_clicks, outbound_clicks_ctr, cost_per_outbound_click,
            actions, unique_actions, action_values, cost_per_action_type, cost_per_unique_action_type,
            conversions, conversion_values, cost_per_conversion,
            purchase_roas, website_purchase_roas, website_ctr,
            video_play_actions, video_p25_watched_actions, video_p50_watched_actions,
            video_p75_watched_actions, video_p95_watched_actions, video_p100_watched_actions,
            video_thruplay_watched_actions, video_30_sec_watched_actions, video_avg_time_watched_actions,
            quality_ranking, engagement_rate_ranking, conversion_rate_ranking, raw_payload
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
            $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
            $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,
            $31,$32,$33,$34,$35,$36,$37,$38,$39,$40,
            $41,$42,$43,$44,$45,$46,$47,$48,$49,$50,
            $51,$52,$53,$54,$55,$56,$57,$58,$59,$60,
            $61,$62,$63
          )
          ON CONFLICT (ad_account_id, ad_id, date_start, date_stop) DO UPDATE SET
            spend = EXCLUDED.spend,
            impressions = EXCLUDED.impressions,
            reach = EXCLUDED.reach,
            clicks = EXCLUDED.clicks,
            actions = EXCLUDED.actions,
            action_values = EXCLUDED.action_values,
            purchase_roas = EXCLUDED.purchase_roas,
            thumbnail_url = COALESCE(EXCLUDED.thumbnail_url, meta_november_raw_insights.thumbnail_url),
            raw_payload = EXCLUDED.raw_payload,
            fetched_at = NOW()`,
          [
            accountId,
            row.account_name || accInfo?.name || null,
            row.account_currency || accInfo?.currency || 'INR',
            row.campaign_id,
            row.campaign_name,
            row.objective || null,
            row.buying_type || null,
            row.adset_id,
            row.adset_name,
            row.optimization_goal || null,
            row.ad_id,
            row.ad_name,
            adMeta.effective_status || row.effective_status || null,
            adMeta.creative_id || null,
            adMeta.creative_name || null,
            adMeta.thumbnail_url || null,
            row.date_start,
            row.date_stop,
            row.spend ? Number(row.spend) : 0,
            row.impressions ? parseInt(row.impressions, 10) : 0,
            row.reach ? parseInt(row.reach, 10) : 0,
            row.frequency ? Number(row.frequency) : 0,
            row.clicks ? parseInt(row.clicks, 10) : 0,
            row.unique_clicks ? parseInt(row.unique_clicks, 10) : 0,
            row.ctr ? Number(row.ctr) : 0,
            row.unique_ctr ? Number(row.unique_ctr) : 0,
            row.cpc ? Number(row.cpc) : 0,
            row.cpm ? Number(row.cpm) : 0,
            row.cpp ? Number(row.cpp) : 0,
            row.cost_per_unique_click ? Number(row.cost_per_unique_click) : 0,
            row.inline_link_clicks ? parseInt(row.inline_link_clicks, 10) : 0,
            row.inline_link_click_ctr ? Number(row.inline_link_click_ctr) : 0,
            row.cost_per_inline_link_click ? Number(row.cost_per_inline_link_click) : 0,
            row.inline_post_engagement ? parseInt(row.inline_post_engagement, 10) : 0,
            row.cost_per_inline_post_engagement ? Number(row.cost_per_inline_post_engagement) : 0,
            row.social_spend ? Number(row.social_spend) : 0,
            row.outbound_clicks ? JSON.stringify(row.outbound_clicks) : null,
            row.outbound_clicks_ctr ? JSON.stringify(row.outbound_clicks_ctr) : null,
            row.cost_per_outbound_click ? JSON.stringify(row.cost_per_outbound_click) : null,
            row.actions ? JSON.stringify(row.actions) : null,
            row.unique_actions ? JSON.stringify(row.unique_actions) : null,
            row.action_values ? JSON.stringify(row.action_values) : null,
            row.cost_per_action_type ? JSON.stringify(row.cost_per_action_type) : null,
            row.cost_per_unique_action_type ? JSON.stringify(row.cost_per_unique_action_type) : null,
            row.conversions ? JSON.stringify(row.conversions) : null,
            row.conversion_values ? JSON.stringify(row.conversion_values) : null,
            row.cost_per_conversion ? JSON.stringify(row.cost_per_conversion) : null,
            row.purchase_roas ? JSON.stringify(row.purchase_roas) : null,
            row.website_purchase_roas ? JSON.stringify(row.website_purchase_roas) : null,
            row.website_ctr ? JSON.stringify(row.website_ctr) : null,
            row.video_play_actions ? JSON.stringify(row.video_play_actions) : null,
            row.video_p25_watched_actions ? JSON.stringify(row.video_p25_watched_actions) : null,
            row.video_p50_watched_actions ? JSON.stringify(row.video_p50_watched_actions) : null,
            row.video_p75_watched_actions ? JSON.stringify(row.video_p75_watched_actions) : null,
            row.video_p95_watched_actions ? JSON.stringify(row.video_p95_watched_actions) : null,
            row.video_p100_watched_actions ? JSON.stringify(row.video_p100_watched_actions) : null,
            row.video_thruplay_watched_actions ? JSON.stringify(row.video_thruplay_watched_actions) : null,
            row.video_30_sec_watched_actions ? JSON.stringify(row.video_30_sec_watched_actions) : null,
            row.video_avg_time_watched_actions ? JSON.stringify(row.video_avg_time_watched_actions) : null,
            row.quality_ranking || null,
            row.engagement_rate_ranking || null,
            row.conversion_rate_ranking || null,
            JSON.stringify(row),
          ]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    invalidateJourneysCache();
    if (triggerRebuild) {
      await this.rebuildJourneys();
    }
    return rows.length;
  }

  /**
   * Rebuild all unified customer journeys by correlating razorpay_november_raw_payments + meta_november_raw_insights
   */
  async rebuildJourneys(companyCode?: string, categoryCode?: string): Promise<{ totalRawPayments: number; totalJourneys: number; capturedJourneys: number; failedOnlyJourneys: number }> {
    const ws = resolveWorkspaceTables(companyCode, categoryCode);
    invalidateJourneysCache(`journeys:${ws.key}:`);
    await this.ensureSchema(ws.journeysTable);

    const [rzpRes, metaRes, existingAiRes] = await Promise.all([
      pool.query(`SELECT * FROM ${ws.rzpTable} ORDER BY razorpay_created_at ASC`),
      pool.query(`SELECT * FROM ${ws.metaTable}`),
      pool.query(
        `SELECT journey_key, ai_call_status, ai_call_attempts, ai_call_duration_sec, ai_call_outcome,
                ai_call_summary, ai_call_recording_url, ai_last_called_at,
                ai_recovery_link_sent, ai_recovered_revenue_inr
         FROM ${ws.journeysTable}
         WHERE ai_call_attempts > 0 OR ai_call_status NOT IN ('NOT_CALLED', 'NOT_REQUIRED')`
      ),
    ]);

    const existingAiMap = new Map<string, any>();
    for (const row of existingAiRes.rows) existingAiMap.set(row.journey_key, row);

    const metaMaps = indexMetaRows(metaRes.rows);

    const groups = new Map<string, any[]>();
    for (const r of rzpRes.rows) {
      const { journeyKey } = resolveIdentityFromPaymentRow(r);
      if (!groups.has(journeyKey)) groups.set(journeyKey, []);
      groups.get(journeyKey)!.push(r);
    }

    const client = await pool.connect();
    let capturedJourneys = 0;
    let failedOnlyJourneys = 0;
    const allValues: any[][] = [];

    for (const [journeyKey, attempts] of groups.entries()) {
      const record = this.buildJourneyRecord(journeyKey, attempts, metaMaps, existingAiMap.get(journeyKey));
      if (record.finalStatus === 'CAPTURED') capturedJourneys++;
      else if (record.finalStatus === 'FAILED') failedOnlyJourneys++;
      allValues.push(record.values);
    }

    try {
      await client.query('BEGIN');
      await client.query(`TRUNCATE TABLE ${ws.journeysTable}`);
      await this.upsertCustomerJourneyBatch(client, allValues, ws.journeysTable);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return {
      totalRawPayments: rzpRes.rows.length,
      totalJourneys: groups.size,
      capturedJourneys,
      failedOnlyJourneys,
    };
  }

  async getGatewayWorkspaceSummary(companyCode?: string, categoryCode?: string) {
    const ws = resolveWorkspaceTables(companyCode, categoryCode);
    const cacheKey = `journeys:${ws.key}:gatewaySummary`;
    return swrCache.getOrRevalidate(
      cacheKey,
      async () => {
        const [jRes, mRes] = await Promise.all([
          pool.query(
            `SELECT
              count(*)::int AS journeys,
              count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
              coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
            FROM ${ws.journeysTable}
            WHERE is_internal_test = FALSE`
          ),
          pool.query(`SELECT coalesce(sum(spend), 0)::float AS spend FROM ${ws.metaTable}`),
        ]);
        const j = jRes.rows[0] || {};
        const spend = Number(mRes.rows[0]?.spend || 0);
        const revenue = Math.round(Number(j.revenue || 0));
        return {
          journeys: Number(j.journeys || 0),
          captured: Number(j.captured || 0),
          revenue,
          spend: Math.round(spend),
          roas: spend > 0 ? Number((revenue / spend).toFixed(2)) : 0,
        };
      },
      JOURNEY_SWR_OPTIONS
    );
  }

  private async ensureWorkspaceConfigTable() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS workspace_account_configs (
        workspace_key VARCHAR(120) PRIMARY KEY,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        display_name VARCHAR(200) NOT NULL,
        razorpay_label VARCHAR(120),
        razorpay_key_id VARCHAR(120),
        razorpay_key_secret VARCHAR(200),
        razorpay_webhook_url TEXT,
        meta_ad_account_id VARCHAR(120),
        meta_access_token TEXT,
        analytics_store_name VARCHAR(150),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  private getWorkspaceMetaPreset(companyCode?: string | null, categoryCode?: string | null) {
    const comp = String(companyCode || 'GLOBALINCH').trim().toUpperCase();
    const cat = String(categoryCode || '').trim().toUpperCase() || (comp === 'GLOBALINCH' ? 'VASTU_REPORT' : 'ALL');
    const workspaceKey = `${comp}:${cat}`;

    const TITLE_MAP: Record<string, { displayName: string; store: string; webhook: string }> = {
      'GLOBALINCH:VASTU_REPORT': {
        displayName: 'GlobalInch Technologies · VastuWheel Report',
        store: 'customer_journeys',
        webhook: 'https://lead-management-4d3h.vercel.app/api/v1/webhooks/razorpay/vastuwheel-report',
      },
      'GLOBALINCH:ALL': {
        displayName: 'GlobalInch Technologies · All Categories',
        store: 'customer_journeys',
        webhook: 'https://lead-management-4d3h.vercel.app/api/v1/webhooks/razorpay/vastuwheel-report',
      },
      'VASTU_SHIKHAR:VASTU': {
        displayName: 'Vastu Shikhar · Vastu Architecture',
        store: 'vastushikhar_vastu_customer_journeys',
        webhook: '',
      },
      'VASTU_SHIKHAR:ALL': {
        displayName: 'Vastu Shikhar · All Categories (Vastu Live)',
        store: 'vastushikhar_vastu_customer_journeys',
        webhook: '',
      },
    };
    const preset = TITLE_MAP[workspaceKey] || {
      displayName: `${comp.replace(/_/g, ' ')} · ${cat.replace(/_/g, ' ')}`,
      store: 'isolated_pending_sync',
      webhook: '',
    };

    const envDefaults =
      workspaceKey === 'GLOBALINCH:VASTU_REPORT' || workspaceKey === 'GLOBALINCH:ALL'
        ? {
            razorpayLabel: 'RZP_GLOBALINCH',
            razorpayKeyId: process.env.RAZORPAY_KEY_ID_VASTUWHEEL || null,
            metaAdAccountId: process.env.META_AD_ACCOUNT_ID || 'act_845822215217013',
            hasMetaToken: Boolean(process.env.META_SYSTEM_USER_ACCESS_TOKEN),
          }
        : workspaceKey === 'VASTU_SHIKHAR:VASTU' || workspaceKey === 'VASTU_SHIKHAR:ALL'
          ? {
              razorpayLabel: 'RZP_VASTUSHIKHAR_VASTU',
              razorpayKeyId: process.env.RAZORPAY_KEY_ID_VASTUSHIKHAR_VASTU || null,
              metaAdAccountId: process.env.META_AD_ACCOUNT_ID_VASTUSHIKHAR_VASTU || 'act_1562212263863701',
              hasMetaToken: Boolean(process.env.META_ACCESS_TOKEN_VASTUSHIKHAR_VASTU || process.env.META_SYSTEM_USER_ACCESS_TOKEN),
            }
          : {
              razorpayLabel: null,
              razorpayKeyId: null,
              metaAdAccountId: null,
              hasMetaToken: false,
            };

    return { comp, cat, workspaceKey, preset, envDefaults };
  }

  async getWorkspaceAccountConfig(companyCode?: string, categoryCode?: string) {
    await this.ensureWorkspaceConfigTable();
    const { comp, cat, workspaceKey, preset, envDefaults } = this.getWorkspaceMetaPreset(companyCode, categoryCode);

    const res = await pool.query(
      `SELECT workspace_key, display_name, razorpay_label, razorpay_key_id,
              (razorpay_key_secret IS NOT NULL AND razorpay_key_secret <> '') AS has_rzp_secret,
              razorpay_webhook_url, meta_ad_account_id,
              (meta_access_token IS NOT NULL AND meta_access_token <> '') AS has_meta_token,
              analytics_store_name, updated_at
       FROM workspace_account_configs
       WHERE workspace_key = $1`,
      [workspaceKey]
    );
    const saved = res.rows[0] || null;
    const hasLiveStore =
      workspaceKey.startsWith('GLOBALINCH:VASTU_REPORT') ||
      workspaceKey === 'GLOBALINCH:ALL' ||
      workspaceKey === 'VASTU_SHIKHAR:VASTU' ||
      workspaceKey === 'VASTU_SHIKHAR:ALL';

    const rzpKey = saved?.razorpay_key_id || envDefaults.razorpayKeyId || null;
    const metaAcc = saved?.meta_ad_account_id || envDefaults.metaAdAccountId || null;
    const maskKey = (k?: string | null) =>
      k && k.length > 10 ? `${k.slice(0, 10)}••••${k.slice(-4)}` : k || null;

    const kpis = hasLiveStore
      ? await this.getGatewayWorkspaceSummary(comp, cat)
      : { journeys: 0, captured: 0, revenue: 0, spend: 0, roas: 0 };

    return {
      workspaceKey,
      companyCode: comp,
      categoryCode: cat,
      displayName: saved?.display_name || preset.displayName,
      razorpayConnected: Boolean(rzpKey),
      razorpayLabel: saved?.razorpay_label || envDefaults.razorpayLabel,
      razorpayKeyIdMasked: maskKey(rzpKey),
      razorpayWebhookUrl: saved?.razorpay_webhook_url || preset.webhook || null,
      metaConnected: Boolean(metaAcc && (saved?.has_meta_token || envDefaults.hasMetaToken)),
      metaAdAccountId: metaAcc,
      analyticsStoreName: saved?.analytics_store_name || preset.store,
      hasLiveStore,
      kpis,
      updatedAt: saved?.updated_at || null,
    };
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
  }) {
    await this.ensureWorkspaceConfigTable();
    const { comp, cat, workspaceKey, preset } = this.getWorkspaceMetaPreset(body.companyCode, body.categoryCode);
    await pool.query(
      `INSERT INTO workspace_account_configs (
        workspace_key, company_code, category_code, display_name,
        razorpay_label, razorpay_key_id, razorpay_key_secret, razorpay_webhook_url,
        meta_ad_account_id, meta_access_token, analytics_store_name, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
      ON CONFLICT (workspace_key) DO UPDATE SET
        display_name = COALESCE(NULLIF($4, ''), workspace_account_configs.display_name),
        razorpay_label = COALESCE(NULLIF($5, ''), workspace_account_configs.razorpay_label),
        razorpay_key_id = COALESCE(NULLIF($6, ''), workspace_account_configs.razorpay_key_id),
        razorpay_key_secret = COALESCE(NULLIF($7, ''), workspace_account_configs.razorpay_key_secret),
        razorpay_webhook_url = COALESCE(NULLIF($8, ''), workspace_account_configs.razorpay_webhook_url),
        meta_ad_account_id = COALESCE(NULLIF($9, ''), workspace_account_configs.meta_ad_account_id),
        meta_access_token = COALESCE(NULLIF($10, ''), workspace_account_configs.meta_access_token),
        updated_at = NOW()`,
      [
        workspaceKey,
        comp,
        cat,
        body.displayName?.trim() || preset.displayName,
        body.razorpayLabel?.trim() || `RZP_${comp}_${cat}`,
        body.razorpayKeyId?.trim() || null,
        body.razorpayKeySecret?.trim() || null,
        body.razorpayWebhookUrl?.trim() || null,
        body.metaAdAccountId?.trim() || null,
        body.metaAccessToken?.trim() || null,
        preset.store,
      ]
    );
    return this.getWorkspaceAccountConfig(comp, cat);
  }

  /**
   * Build SQL WHERE clause cleanly from filters
   */
  private buildWhereClause(filters: JourneyFilterParams) {
    const conditions: string[] = [];
    const values: any[] = [];
    const pushVal = (v: any) => {
      values.push(v);
      return `$${values.length}`;
    };

    if (filters.excludeTests) {
      conditions.push(`is_internal_test = FALSE`);
    }
    const splitVals = (raw?: string, mapFn?: (s: string) => string): string[] =>
      String(raw || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'ALL')
        .map((s) => (mapFn ? mapFn(s) : s));

    const finalStatuses = splitVals(filters.finalStatus, (s) => s.toUpperCase());
    if (finalStatuses.length > 0) {
      conditions.push(`final_status = ANY(${pushVal(finalStatuses)}::text[])`);
    }
    if (filters.recoveredOnly) {
      conditions.push(`recovered_after_failure = TRUE`);
    }
    const upgradeStatuses = splitVals(filters.upgradeStatus, (s) => s.toUpperCase());
    if (upgradeStatuses.length > 0) {
      if (upgradeStatuses.includes('ANY_UPGRADE')) {
        const rest = upgradeStatuses.filter((u) => u !== 'ANY_UPGRADE');
        const combined = Array.from(new Set(['CAPTURED', 'BUMP_CAPTURED', ...rest]));
        conditions.push(`upgrade_status = ANY(${pushVal(combined)}::text[])`);
      } else {
        conditions.push(`upgrade_status = ANY(${pushVal(upgradeStatuses)}::text[])`);
      }
    }
    if (filters.minFailedCount && filters.minFailedCount > 0) {
      conditions.push(`failed_attempts_count >= ${pushVal(filters.minFailedCount)}`);
    }
    const funnels = splitVals(filters.landingFunnel, (s) => s.toLowerCase());
    if (funnels.length > 0) {
      conditions.push(`landing_funnel = ANY(${pushVal(funnels)}::text[])`);
    }
    const languages = splitVals(filters.reportLanguage);
    if (languages.length > 0) {
      conditions.push(`report_language = ANY(${pushVal(languages)}::text[])`);
    }
    const campaignIds = splitVals(filters.metaCampaignId);
    if (campaignIds.length > 0) {
      const p = pushVal(campaignIds);
      conditions.push(`(meta_campaign_id = ANY(${p}::text[]) OR meta_campaign_name = ANY(${p}::text[]))`);
    }
    const adsetIds = splitVals(filters.metaAdsetId);
    if (adsetIds.length > 0) {
      const p = pushVal(adsetIds);
      conditions.push(`(meta_adset_id = ANY(${p}::text[]) OR meta_adset_name = ANY(${p}::text[]))`);
    }
    const adIds = splitVals(filters.metaAdId);
    if (adIds.length > 0) {
      const p = pushVal(adIds);
      conditions.push(`(meta_ad_id = ANY(${p}::text[]) OR meta_ad_name = ANY(${p}::text[]))`);
    }
    const placements = splitVals(filters.placement);
    if (placements.length > 0) {
      conditions.push(`placement = ANY(${pushVal(placements)}::text[])`);
    }
    const attrStatuses = splitVals(filters.attributionStatus);
    if (attrStatuses.length > 0) {
      conditions.push(`attribution_status = ANY(${pushVal(attrStatuses)}::text[])`);
    }
    const methods = splitVals(filters.paymentMethod, (s) => s.toLowerCase());
    if (methods.length > 0) {
      conditions.push(`payment_method = ANY(${pushVal(methods)}::text[])`);
    }
    const properties = splitVals(filters.propertyType);
    if (properties.length > 0) {
      conditions.push(`property_type = ANY(${pushVal(properties)}::text[])`);
    }
    const aiStatuses = splitVals(filters.aiCallStatus, (s) => s.toUpperCase());
    if (aiStatuses.length > 0) {
      conditions.push(`ai_call_status = ANY(${pushVal(aiStatuses)}::text[])`);
    }
    const aiOutcomes = splitVals(filters.aiCallOutcome);
    if (aiOutcomes.length > 0) {
      conditions.push(`ai_call_outcome = ANY(${pushVal(aiOutcomes)}::text[])`);
    }
    const aiSentiments = splitVals(filters.aiSentiment, (s) => s.toUpperCase());
    if (aiSentiments.length > 0) {
      const p = pushVal(aiSentiments);
      conditions.push(`(upper(coalesce(ai_lead_category, '')) = ANY(${p}::text[]) OR upper(coalesce(ai_sentiment, '')) = ANY(${p}::text[]))`);
    }
    const aiLinks = splitVals(filters.aiRecoveryLink, (s) => s.toUpperCase());
    if (aiLinks.length === 1) {
      if (aiLinks[0] === 'SENT') conditions.push(`ai_recovery_link_sent = TRUE`);
      else if (aiLinks[0] === 'NOT_SENT') conditions.push(`ai_recovery_link_sent = FALSE`);
    }
    if (filters.startDate) {
      conditions.push(`last_attempt_at >= ${pushVal(new Date(`${filters.startDate}T00:00:00+05:30`))}`);
    }
    if (filters.endDate) {
      const endStr = filters.endDate.length === 10 ? `${filters.endDate}T23:59:59+05:30` : filters.endDate;
      conditions.push(`last_attempt_at <= ${pushVal(new Date(endStr))}`);
    }
    if (filters.search && filters.search.trim().length > 0) {
      const q = pushVal(`%${filters.search.trim()}%`);
      conditions.push(`(
        customer_name ILIKE ${q}
        OR phone_number ILIKE ${q}
        OR email_id ILIKE ${q}
        OR unique_customer_id ILIKE ${q}
        OR latest_razorpay_order_id ILIKE ${q}
        OR latest_razorpay_payment_id ILIKE ${q}
        OR meta_campaign_name ILIKE ${q}
        OR meta_adset_name ILIKE ${q}
        OR meta_ad_name ILIKE ${q}
        OR meta_adset_id ILIKE ${q}
        OR meta_ad_id ILIKE ${q}
      )`);
    }

    return {
      whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
      values,
    };
  }

  /**
   * List paginated unified customer journeys + real filter metadata + KPI aggregates
   */
  async listJourneys(filters: JourneyFilterParams) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const normalized = {
      companyCode: ws.key,
      page: Math.max(1, filters.page || 1),
      limit: Math.min(10000, Math.max(1, filters.limit || 10)),
      sortBy: filters.sortBy || 'last_attempt_at',
      sortDir: (filters.sortDir === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
      finalStatus: filters.finalStatus || undefined,
      recoveredOnly: Boolean(filters.recoveredOnly),
      upgradeStatus: filters.upgradeStatus || undefined,
      minFailedCount: filters.minFailedCount || undefined,
      landingFunnel: filters.landingFunnel || undefined,
      reportLanguage: filters.reportLanguage || undefined,
      metaCampaignId: filters.metaCampaignId || undefined,
      metaAdsetId: filters.metaAdsetId || undefined,
      metaAdId: filters.metaAdId || undefined,
      placement: filters.placement || undefined,
      attributionStatus: filters.attributionStatus || undefined,
      paymentMethod: filters.paymentMethod || undefined,
      propertyType: filters.propertyType || undefined,
      aiCallStatus: filters.aiCallStatus || undefined,
      aiCallOutcome: filters.aiCallOutcome || undefined,
      aiSentiment: filters.aiSentiment || undefined,
      aiRecoveryLink: filters.aiRecoveryLink || undefined,
      excludeTests: Boolean(filters.excludeTests),
      search: filters.search || undefined,
      startDate: filters.startDate || undefined,
      endDate: filters.endDate || undefined,
    };
    const cacheKey = `journeys:${ws.key}:list:${JSON.stringify(normalized)}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      () => this.computeListJourneys({ ...normalized, companyCode: filters.companyCode, categoryCode: filters.categoryCode }),
      JOURNEY_SWR_OPTIONS
    );
  }

  private async getStaticFilterOptions(ws: WorkspaceTables) {
    return swrCache.getOrRevalidate(
      `journeys:${ws.key}:staticFilterOpts`,
      async () => {
        const [optsRes, campaignsRes, adsetsRes, adsRes] = await Promise.all([
          pool.query(`
            SELECT
              array_remove(array_agg(DISTINCT landing_funnel), NULL) AS funnels,
              array_remove(array_agg(DISTINCT report_language), NULL) AS languages,
              array_remove(array_agg(DISTINCT placement), NULL) AS placements,
              array_remove(array_agg(DISTINCT payment_method), NULL) AS methods,
              array_remove(array_agg(DISTINCT property_type), NULL) AS property_types,
              array_remove(array_agg(DISTINCT attribution_status), NULL) AS attribution_statuses,
              array_remove(array_agg(DISTINCT ai_call_status), NULL) AS ai_call_statuses,
              array_remove(array_agg(DISTINCT ai_call_outcome), NULL) AS ai_call_outcomes
            FROM ${ws.journeysTable}
          `),
          pool.query(`
            SELECT DISTINCT campaign_id, campaign_name, coalesce(sum(spend), 0)::numeric(12,2) AS spend, coalesce(sum(impressions), 0)::bigint AS impressions, coalesce(sum(clicks), 0)::bigint AS clicks
            FROM ${ws.metaTable}
            GROUP BY campaign_id, campaign_name
            ORDER BY spend DESC
          `),
          pool.query(`
            SELECT DISTINCT adset_id, adset_name, campaign_id
            FROM ${ws.metaTable}
            ORDER BY adset_name ASC
          `),
          pool.query(`
            SELECT DISTINCT ad_id, ad_name, creative_name, adset_id, campaign_id
            FROM ${ws.metaTable}
            ORDER BY ad_name ASC
          `),
        ]);
        return {
          ...(optsRes.rows[0] || {}),
          campaigns: campaignsRes.rows,
          adsets: adsetsRes.rows,
          ads: adsRes.rows,
        };
      },
      { freshMs: 300_000, staleMs: 1_800_000 }
    );
  }

  private async computeListJourneys(filters: JourneyFilterParams) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(10000, Math.max(1, filters.limit || 10));
    const offset = (page - 1) * limit;

    const SORT_ALLOWLIST: Record<string, string> = {
      customer_name: 'customer_name',
      total_captured_revenue_inr: 'total_captured_revenue_inr',
      total_net_revenue_inr: 'total_net_revenue_inr',
      failed_attempts_count: 'failed_attempts_count',
      ad_day_spend_inr: 'ad_day_spend_inr',
      total_attempts_count: 'total_attempts_count',
      last_attempt_at: 'last_attempt_at',
    };
    const sortCol = SORT_ALLOWLIST[String(filters.sortBy || '')] || 'last_attempt_at';
    const sortDir = String(filters.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const { whereSql, values } = this.buildWhereClause(filters);

    const dateParams: string[] = [];
    const dailyWhereParts: string[] = [];
    const metaWhereParts: string[] = [];
    if (filters.startDate) {
      dateParams.push(filters.startDate.slice(0, 10));
      const pIdx = dateParams.length;
      dailyWhereParts.push(`COALESCE(r.dt, m.dt) >= $${pIdx}::date`);
      metaWhereParts.push(`date_start::date >= $${pIdx}::date`);
    }
    if (filters.endDate) {
      dateParams.push(filters.endDate.slice(0, 10));
      const pIdx = dateParams.length;
      dailyWhereParts.push(`COALESCE(r.dt, m.dt) <= $${pIdx}::date`);
      metaWhereParts.push(`date_start::date <= $${pIdx}::date`);
    }
    const dailyWhereSql = dailyWhereParts.length > 0 ? `WHERE ${dailyWhereParts.join(' AND ')}` : '';
    const metaWhereSql = metaWhereParts.length > 0 ? `WHERE ${metaWhereParts.join(' AND ')}` : '';
    const singleDayIso =
      filters.startDate &&
      filters.endDate &&
      filters.startDate.slice(0, 10) === filters.endDate.slice(0, 10)
        ? filters.startDate.slice(0, 10)
        : null;

    // Execute filtered queries + cached static filter options concurrently to slash latency
    const [
      rowsRes,
      aggRes,
      dailyRes,
      totalMetaSpendRes,
      staticFilterOptions,
      hourlyRes,
    ] = await Promise.all([
      pool.query(
        `SELECT * FROM ${ws.journeysTable} ${whereSql} ORDER BY ${sortCol} ${sortDir} NULLS LAST LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, offset]
      ),
      pool.query(
        `SELECT
          count(*)::int AS total_journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured_journeys,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only_journeys,
          count(*) FILTER (WHERE recovered_after_failure = TRUE)::int AS recovered_journeys,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded_journeys,
          count(*) FILTER (WHERE is_internal_test = TRUE)::int AS test_journeys,
          coalesce(sum(total_captured_revenue_inr), 0)::numeric(12,2) AS gross_revenue_inr,
          coalesce(sum(total_fee_inr), 0)::numeric(12,2) AS total_fee_inr,
          coalesce(sum(total_tax_inr), 0)::numeric(12,2) AS total_tax_inr,
          coalesce(sum(total_net_revenue_inr), 0)::numeric(12,2) AS net_revenue_inr,
          coalesce(sum(refund_amount_inr), 0)::numeric(12,2) AS refund_inr,
          coalesce(sum(failed_attempts_count), 0)::int AS total_failed_attempts,
          count(*) FILTER (WHERE ai_call_attempts > 0)::int AS ai_called_journeys,
          count(*) FILTER (WHERE ai_call_status = 'RECOVERED_BY_AI')::int AS ai_recovered_journeys,
          count(*) FILTER (WHERE refund_amount_inr > 0)::int AS refunded_journeys
        FROM ${ws.journeysTable} ${whereSql}`,
        values
      ),
      pool.query(
        `
        WITH rzp_daily AS (
          SELECT
            (razorpay_created_at AT TIME ZONE 'Asia/Kolkata')::date AS dt,
            coalesce(sum(amount_inr) FILTER (WHERE status = 'captured' AND amount_inr > 1), 0)::numeric(12,2) AS captured_inr,
            coalesce(sum(amount_inr - (coalesce(fee, 0) + coalesce(tax, 0)) / 100.0) FILTER (WHERE status = 'captured' AND amount_inr > 1), 0)::numeric(12,2) AS net_inr,
            coalesce(sum(amount_inr) FILTER (WHERE status = 'failed' AND amount_inr > 1), 0)::numeric(12,2) AS failed_inr,
            coalesce(sum(amount_refunded) / 100.0, 0)::numeric(12,2) AS refund_inr
          FROM ${ws.rzpTable}
          GROUP BY 1
        ),
        meta_daily AS (
          SELECT
            date_start::date AS dt,
            coalesce(sum(spend), 0)::numeric(12,2) AS spend_inr,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(clicks), 0)::bigint AS clicks
          FROM ${ws.metaTable}
          GROUP BY 1
        )
        SELECT
          COALESCE(r.dt, m.dt)::text AS date,
          coalesce(r.captured_inr, 0)::float AS captured_revenue,
          coalesce(r.net_inr, 0)::float AS net_revenue,
          coalesce(r.failed_inr, 0)::float AS failed_amount,
          coalesce(r.refund_inr, 0)::float AS refund_amount,
          coalesce(m.spend_inr, 0)::float AS meta_spend,
          coalesce(m.impressions, 0)::int AS impressions,
          coalesce(m.clicks, 0)::int AS clicks
        FROM rzp_daily r
        FULL OUTER JOIN meta_daily m ON r.dt = m.dt
        ${dailyWhereSql}
        ORDER BY 1 ASC
      `,
        dateParams
      ),
      pool.query(
        `SELECT coalesce(sum(spend), 0)::numeric(12,2) AS spend FROM ${ws.metaTable} ${metaWhereSql}`,
        dateParams
      ),
      this.getStaticFilterOptions(ws),
      singleDayIso
        ? pool.query(
            `WITH hrs AS (
              SELECT generate_series(0, 23) AS hr
            ),
            rzp_hourly AS (
              SELECT
                EXTRACT(HOUR FROM (razorpay_created_at AT TIME ZONE 'Asia/Kolkata'))::int AS hr,
                coalesce(sum(amount_inr) FILTER (WHERE status = 'captured' AND amount_inr > 1), 0)::float AS captured_revenue,
                coalesce(sum(amount_inr - (coalesce(fee, 0) + coalesce(tax, 0)) / 100.0) FILTER (WHERE status = 'captured' AND amount_inr > 1), 0)::float AS net_revenue,
                coalesce(sum(amount_inr) FILTER (WHERE status = 'failed' AND amount_inr > 1), 0)::float AS failed_amount,
                coalesce(sum(amount_refunded) / 100.0, 0)::float AS refund_amount
              FROM ${ws.rzpTable}
              WHERE (razorpay_created_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
              GROUP BY 1
            )
            SELECT
              hrs.hr AS hour,
              coalesce(r.captured_revenue, 0)::float AS captured_revenue,
              coalesce(r.net_revenue, 0)::float AS net_revenue,
              coalesce(r.failed_amount, 0)::float AS failed_amount,
              coalesce(r.refund_amount, 0)::float AS refund_amount
            FROM hrs
            LEFT JOIN rzp_hourly r ON r.hr = hrs.hr
            ORDER BY hrs.hr ASC`,
            [singleDayIso]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const agg = aggRes.rows[0];
    const hasOnlyDateScope =
      !filters.search?.trim() &&
      !filters.recoveredOnly &&
      !(filters.minFailedCount && filters.minFailedCount > 0) &&
      ![
        filters.finalStatus,
        filters.upgradeStatus,
        filters.landingFunnel,
        filters.reportLanguage,
        filters.metaCampaignId,
        filters.metaAdsetId,
        filters.metaAdId,
        filters.placement,
        filters.attributionStatus,
        filters.paymentMethod,
        filters.propertyType,
        filters.aiCallStatus,
        filters.aiCallOutcome,
        filters.aiSentiment,
        filters.aiRecoveryLink,
      ].some((v) => v && v !== 'ALL');

    // Align date-only revenue totals with actual Razorpay payment creation dates (matches Automation Hub & settlements)
    const usePaymentDateCash = hasOnlyDateScope && Boolean(filters.startDate || filters.endDate);
    const rzpDateGross = dailyRes.rows.reduce((s: number, d: any) => s + Number(d.captured_revenue || 0), 0);
    const rzpDateNet = dailyRes.rows.reduce((s: number, d: any) => s + Number(d.net_revenue || 0), 0);

    const dayMetaSpend = Number(totalMetaSpendRes.rows[0]?.spend || 0);
    const hourlyMetaRate = dayMetaSpend > 0 ? Math.round((dayMetaSpend / 24) * 100) / 100 : 0;
    const hourlyTrend = singleDayIso
      ? hourlyRes.rows.map((h: any) => ({
          date: singleDayIso,
          hour: Number(h.hour),
          captured_revenue: Number(h.captured_revenue || 0),
          net_revenue: Number(h.net_revenue || 0),
          failed_amount: Number(h.failed_amount || 0),
          refund_amount: Number(h.refund_amount || 0),
          meta_spend: hourlyMetaRate,
        }))
      : [];

    const responsePayload = {
      data: rowsRes.rows,
      summary: {
        totalJourneys: agg.total_journeys,
        capturedJourneys: agg.captured_journeys,
        failedOnlyJourneys: agg.failed_only_journeys,
        recoveredJourneys: agg.recovered_journeys,
        upgradedJourneys: agg.upgraded_journeys,
        testJourneys: agg.test_journeys,
        grossRevenueInr: usePaymentDateCash ? Math.round(rzpDateGross * 100) / 100 : Number(agg.gross_revenue_inr || 0),
        totalFeeInr: Number(agg.total_fee_inr || 0),
        totalTaxInr: Number(agg.total_tax_inr || 0),
        netRevenueInr: usePaymentDateCash ? Math.round(rzpDateNet * 100) / 100 : Number(agg.net_revenue_inr || 0),
        refundInr: Number(agg.refund_inr || 0),
        totalFailedAttempts: agg.total_failed_attempts,
        aiCalledJourneys: agg.ai_called_journeys || 0,
        aiRecoveredJourneys: agg.ai_recovered_journeys || 0,
        refundedJourneys: agg.refunded_journeys || 0,
        totalMetaSpendInr: Number(totalMetaSpendRes.rows[0]?.spend || 0),
      },
      dailyTrend: dailyRes.rows,
      hourlyTrend,
      filterOptions: staticFilterOptions,
      pagination: {
        page,
        limit,
        total: agg.total_journeys,
        totalPages: Math.ceil(agg.total_journeys / limit) || 1,
      },
    };
    return responsePayload;
  }

  /**
   * Deep Growth, ROAS, Funnel, Failure & Demographic Analytics
   */
  async getAnalytics(filters: { companyCode?: string; categoryCode?: string; excludeTests?: boolean; startDate?: string; endDate?: string }) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const cacheKey = `journeys:${ws.key}:analytics:${JSON.stringify(filters)}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      () => this.computeAnalytics(filters),
      JOURNEY_SWR_OPTIONS
    );
  }

  private async computeAnalytics(filters: { companyCode?: string; categoryCode?: string; excludeTests?: boolean; startDate?: string; endDate?: string }) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const conds: string[] = [];
    const vals: any[] = [];
    const pushV = (v: any) => {
      vals.push(v);
      return `$${vals.length}`;
    };
    if (filters.excludeTests !== false) {
      conds.push(`is_internal_test = FALSE`);
    }
    if (filters.startDate) {
      conds.push(`last_attempt_at >= ${pushV(new Date(`${filters.startDate}T00:00:00+05:30`))}`);
    }
    if (filters.endDate) {
      const endStr = filters.endDate.length === 10 ? `${filters.endDate}T23:59:59+05:30` : filters.endDate;
      conds.push(`last_attempt_at <= ${pushV(new Date(endStr))}`);
    }
    const jWhere = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    // Meta date filter
    const mConds: string[] = [];
    const mVals: any[] = [];
    const pushM = (v: any) => {
      mVals.push(v);
      return `$${mVals.length}`;
    };
    if (filters.startDate) mConds.push(`date_start >= ${pushM(filters.startDate)}`);
    if (filters.endDate) mConds.push(`date_start <= ${pushM(filters.endDate)}`);
    const mWhere = mConds.length ? `WHERE ${mConds.join(' AND ')}` : '';

    // Razorpay date filter
    const rConds: string[] = [];
    const rVals: any[] = [];
    const pushR = (v: any) => {
      rVals.push(v);
      return `$${rVals.length}`;
    };
    if (filters.excludeTests !== false) rConds.push(`amount_inr > 1`);
    if (filters.startDate) {
      rConds.push(`razorpay_created_at >= ${pushR(new Date(`${filters.startDate}T00:00:00+05:30`))}`);
    }
    if (filters.endDate) {
      const endStr = filters.endDate.length === 10 ? `${filters.endDate}T23:59:59+05:30` : filters.endDate;
      rConds.push(`razorpay_created_at <= ${pushR(new Date(endStr))}`);
    }
    const rWhere = rConds.length ? `WHERE ${rConds.join(' AND ')}` : '';

    const [
      kpiRes,
      metaTotalsRes,
      dailyRes,
      campaignRes,
      adRes,
      funnelRes,
      languageRes,
      propertyRes,
      directionRes,
      methodRes,
      failureReasonRes,
      hourlyRes,
      placementRes,
      attrDailyRes,
      adsetRes,
      dowRes,
      attrMixRes,
      cohortRes,
    ] = await Promise.all([
      pool.query(
        `SELECT
          count(*)::int AS total_journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured_journeys,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only_journeys,
          count(*) FILTER (WHERE recovered_after_failure = TRUE)::int AS recovered_journeys,
          count(*) FILTER (WHERE failed_attempts_count > 0)::int AS ever_failed_journeys,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded_journeys,
          count(*) FILTER (WHERE attribution_status IN ('DIRECT_META_MATCH', 'INHERITED_JOURNEY_MATCH'))::int AS meta_attributed_journeys,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS gross_revenue,
          coalesce(sum(total_fee_inr), 0)::float AS total_fee,
          coalesce(sum(total_tax_inr), 0)::float AS total_tax,
          coalesce(sum(total_net_revenue_inr), 0)::float AS net_revenue,
          coalesce(sum(upgrade_amount_inr) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED')), 0)::float AS upgrade_revenue,
          coalesce(sum(total_captured_revenue_inr) FILTER (WHERE recovered_after_failure = TRUE), 0)::float AS recovered_revenue,
          coalesce(sum(total_captured_revenue_inr) FILTER (WHERE attribution_status IN ('DIRECT_META_MATCH', 'INHERITED_JOURNEY_MATCH')), 0)::float AS attributed_revenue
        FROM ${ws.journeysTable} ${jWhere}`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(sum(spend), 0)::float AS spend,
          coalesce(sum(impressions), 0)::bigint AS impressions,
          coalesce(sum(reach), 0)::bigint AS reach,
          coalesce(sum(clicks), 0)::bigint AS clicks,
          coalesce(sum(inline_link_clicks), 0)::bigint AS inline_link_clicks,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(actions, '[]'::jsonb)) elem WHERE elem->>'action_type' = 'landing_page_view')), 0)::bigint AS landing_page_views,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(actions, '[]'::jsonb)) elem WHERE elem->>'action_type' = 'add_to_cart')), 0)::bigint AS add_to_carts,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(actions, '[]'::jsonb)) elem WHERE elem->>'action_type' = 'purchase')), 0)::bigint AS pixel_purchases,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_play_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_plays,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p25_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p25,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p50_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p50,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p75_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p75,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p100_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p100,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_thruplay_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_thruplays
        FROM ${ws.metaTable} ${mWhere}`,
        mVals
      ),
      pool.query(
        `WITH rzp_d AS (
          SELECT
            (razorpay_created_at AT TIME ZONE 'Asia/Kolkata')::date AS dt,
            coalesce(sum(amount_inr) FILTER (WHERE status = 'captured'), 0)::float AS revenue,
            coalesce(sum((coalesce(fee,0) + coalesce(tax,0)) / 100.0) FILTER (WHERE status = 'captured'), 0)::float AS gateway_cost,
            count(*) FILTER (WHERE status = 'captured')::int AS captured_txns,
            count(*) FILTER (WHERE status = 'failed')::int AS failed_txns
          FROM ${ws.rzpTable} ${rWhere}
          GROUP BY 1
        ),
        meta_d AS (
          SELECT
            date_start::date AS dt,
            coalesce(sum(spend), 0)::float AS spend,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(clicks), 0)::bigint AS clicks
          FROM ${ws.metaTable} ${mWhere}
          GROUP BY 1
        )
        SELECT
          COALESCE(r.dt, m.dt)::text AS date,
          coalesce(r.revenue, 0)::float AS revenue,
          coalesce(r.gateway_cost, 0)::float AS gateway_cost,
          coalesce(m.spend, 0)::float AS spend,
          (coalesce(r.revenue, 0) - coalesce(r.gateway_cost, 0) - coalesce(m.spend, 0))::float AS net_profit,
          CASE WHEN coalesce(m.spend, 0) > 0 THEN round((coalesce(r.revenue, 0) / m.spend)::numeric, 2)::float ELSE 0 END AS roas,
          coalesce(r.captured_txns, 0)::int AS captured_txns,
          coalesce(r.failed_txns, 0)::int AS failed_txns,
          coalesce(m.impressions, 0)::int AS impressions,
          coalesce(m.clicks, 0)::int AS clicks
        FROM rzp_d r
        FULL OUTER JOIN meta_d m ON r.dt = m.dt
        ORDER BY 1 ASC`,
        rVals.length ? rVals : mVals
      ),
      pool.query(
        `WITH m_camp AS (
          SELECT
            campaign_id,
            max(campaign_name) AS campaign_name,
            coalesce(sum(spend), 0)::float AS spend,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(clicks), 0)::bigint AS clicks
          FROM ${ws.metaTable} ${mWhere}
          GROUP BY campaign_id
        ),
        j_camp AS (
          SELECT
            meta_campaign_id AS campaign_id,
            count(*)::int AS journeys,
            count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
            count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
            count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded,
            coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
          FROM ${ws.journeysTable} ${jWhere}
          GROUP BY meta_campaign_id
        )
        SELECT
          m.campaign_id,
          m.campaign_name,
          m.spend,
          m.impressions::int AS impressions,
          m.clicks::int AS clicks,
          CASE WHEN m.impressions > 0 THEN round((m.clicks::numeric / m.impressions * 100), 2)::float ELSE 0 END AS ctr,
          CASE WHEN m.clicks > 0 THEN round((m.spend::numeric / m.clicks), 2)::float ELSE 0 END AS cpc,
          coalesce(j.journeys, 0)::int AS journeys,
          coalesce(j.captured, 0)::int AS captured,
          coalesce(j.failed_only, 0)::int AS failed_only,
          coalesce(j.upgraded, 0)::int AS upgraded,
          coalesce(j.revenue, 0)::float AS revenue,
          CASE WHEN m.spend > 0 THEN round((coalesce(j.revenue, 0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas,
          CASE WHEN coalesce(j.captured, 0) > 0 THEN round((m.spend::numeric / j.captured), 2)::float ELSE 0 END AS cpa
        FROM m_camp m
        LEFT JOIN j_camp j ON m.campaign_id = j.campaign_id
        ORDER BY m.spend DESC`,
        mVals.length ? mVals : vals
      ),
      pool.query(
        `WITH m_ad AS (
          SELECT
            ad_id,
            max(ad_name) AS ad_name,
            max(campaign_id) AS campaign_id,
            max(campaign_name) AS campaign_name,
            max(adset_name) AS adset_name,
            max(creative_id) AS creative_id,
            max(thumbnail_url) AS thumbnail_url,
            max(effective_status) AS effective_status,
            max(quality_ranking) AS quality_ranking,
            max(conversion_rate_ranking) AS conversion_rate_ranking,
            coalesce(sum(spend), 0)::float AS spend,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(reach), 0)::bigint AS reach,
            coalesce(sum(clicks), 0)::bigint AS clicks,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_play_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_plays,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p25_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p25,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p50_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p50,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p75_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p75,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p100_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p100,
            coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_thruplay_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS thruplays
          FROM ${ws.metaTable} ${mWhere}
          GROUP BY ad_id
        ),
        j_ad AS (
          SELECT
            meta_ad_id AS ad_id,
            count(*)::int AS journeys,
            count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
            count(*) FILTER (WHERE failed_attempts_count > 0 AND final_status = 'FAILED')::int AS failed_only,
            coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
          FROM ${ws.journeysTable} ${jWhere}
          GROUP BY meta_ad_id
        )
        SELECT
          m.ad_id,
          m.ad_name,
          m.campaign_id,
          m.campaign_name,
          m.adset_name,
          m.creative_id,
          m.thumbnail_url,
          m.effective_status,
          m.quality_ranking,
          m.conversion_rate_ranking,
          m.spend,
          m.impressions::int AS impressions,
          m.reach::int AS reach,
          m.clicks::int AS clicks,
          m.video_plays::int AS video_plays,
          m.video_p25::int AS video_p25,
          m.video_p50::int AS video_p50,
          m.video_p75::int AS video_p75,
          m.video_p100::int AS video_p100,
          m.thruplays::int AS thruplays,
          CASE WHEN m.impressions > 0 THEN round((m.clicks::numeric / m.impressions * 100), 2)::float ELSE 0 END AS ctr,
          CASE WHEN m.clicks > 0 THEN round((m.spend::numeric / m.clicks), 2)::float ELSE 0 END AS cpc,
          coalesce(j.journeys, 0)::int AS journeys,
          coalesce(j.captured, 0)::int AS captured,
          coalesce(j.failed_only, 0)::int AS failed_only,
          coalesce(j.revenue, 0)::float AS revenue,
          CASE WHEN m.spend > 0 THEN round((coalesce(j.revenue, 0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas
        FROM m_ad m
        LEFT JOIN j_ad j ON m.ad_id = j.ad_id
        WHERE m.spend > 0 OR coalesce(j.journeys, 0) > 0
        ORDER BY coalesce(j.revenue, 0) DESC, m.spend DESC
        LIMIT 30`,
        mVals.length ? mVals : vals
      ),
      pool.query(
        `SELECT
          coalesce(landing_funnel, 'direct') AS funnel,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY revenue DESC, journeys DESC`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(report_language, 'Unspecified') AS language,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY journeys DESC`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(property_type, 'Unspecified') AS property_type,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY journeys DESC`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(entrance_direction, 'Unspecified') AS direction,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY journeys DESC
        LIMIT 12`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(lower(method), 'unknown') AS method,
          count(*)::int AS attempts,
          count(*) FILTER (WHERE status = 'captured')::int AS captured,
          count(*) FILTER (WHERE status = 'failed')::int AS failed,
          coalesce(sum(amount_inr) FILTER (WHERE status = 'captured'), 0)::float AS revenue
        FROM ${ws.rzpTable} ${rWhere}
        GROUP BY 1
        ORDER BY attempts DESC`,
        rVals
      ),
      pool.query(
        `SELECT
          coalesce(NULLIF(trim(error_description), ''), NULLIF(trim(error_reason), ''), 'Unknown / Abandoned') AS reason,
          count(*)::int AS count
        FROM ${ws.rzpTable}
        WHERE status = 'failed'
        GROUP BY 1
        ORDER BY count DESC
        LIMIT 8`
      ),
      pool.query(
        `SELECT
          EXTRACT(HOUR FROM (razorpay_created_at AT TIME ZONE 'Asia/Kolkata'))::int AS hour,
          count(*) FILTER (WHERE status = 'captured')::int AS captured,
          count(*) FILTER (WHERE status = 'failed')::int AS failed,
          coalesce(sum(amount_inr) FILTER (WHERE status = 'captured'), 0)::float AS revenue
        FROM ${ws.rzpTable} ${rWhere}
        GROUP BY 1
        ORDER BY 1 ASC`,
        rVals
      ),
      pool.query(
        `SELECT
          coalesce(NULLIF(trim(placement), ''), 'Unknown') AS placement,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY revenue DESC, journeys DESC`,
        vals
      ),
      pool.query(
        `SELECT
          (coalesce(captured_at, last_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date::text AS dt,
          count(*) FILTER (WHERE final_status = 'CAPTURED' AND attribution_status IN ('DIRECT_META_MATCH', 'INHERITED_JOURNEY_MATCH'))::int AS meta_buyers,
          coalesce(sum(total_captured_revenue_inr) FILTER (WHERE attribution_status IN ('DIRECT_META_MATCH', 'INHERITED_JOURNEY_MATCH')), 0)::float AS attributed_revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1`,
        vals
      ),
      pool.query(
        `WITH m_as AS (
          SELECT
            adset_id,
            max(adset_name) AS adset_name,
            max(campaign_name) AS campaign_name,
            max(campaign_id) AS campaign_id,
            coalesce(sum(spend), 0)::float AS spend,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(clicks), 0)::bigint AS clicks
          FROM ${ws.metaTable} ${mWhere}
          GROUP BY adset_id
        ),
        j_as AS (
          SELECT
            meta_adset_id AS adset_id,
            count(*)::int AS journeys,
            count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
            count(*) FILTER (WHERE failed_attempts_count > 0 AND final_status = 'FAILED')::int AS failed_only,
            coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
          FROM ${ws.journeysTable} ${jWhere}
          GROUP BY meta_adset_id
        )
        SELECT
          m.adset_id,
          m.adset_name,
          m.campaign_name,
          m.campaign_id,
          m.spend,
          m.impressions::int AS impressions,
          m.clicks::int AS clicks,
          CASE WHEN m.impressions > 0 THEN round((m.clicks::numeric / m.impressions * 100), 2)::float ELSE 0 END AS ctr,
          CASE WHEN m.clicks > 0 THEN round((m.spend::numeric / m.clicks), 2)::float ELSE 0 END AS cpc,
          coalesce(j.journeys, 0)::int AS journeys,
          coalesce(j.captured, 0)::int AS captured,
          coalesce(j.failed_only, 0)::int AS failed_only,
          coalesce(j.revenue, 0)::float AS revenue,
          CASE WHEN m.spend > 0 THEN round((coalesce(j.revenue, 0)::numeric / m.spend::numeric), 2)::float ELSE 0 END AS roas,
          CASE WHEN coalesce(j.captured, 0) > 0 THEN round((m.spend::numeric / j.captured), 2)::float ELSE 0 END AS cpa
        FROM m_as m
        LEFT JOIN j_as j ON m.adset_id = j.adset_id
        WHERE m.spend > 0 OR coalesce(j.journeys, 0) > 0
        ORDER BY m.spend DESC
        LIMIT 40`,
        mVals.length ? mVals : vals
      ),
      pool.query(
        `SELECT
          EXTRACT(DOW FROM (razorpay_created_at AT TIME ZONE 'Asia/Kolkata'))::int AS dow,
          count(*) FILTER (WHERE status = 'captured')::int AS captured,
          count(*) FILTER (WHERE status = 'failed')::int AS failed,
          coalesce(sum(amount_inr) FILTER (WHERE status = 'captured'), 0)::float AS revenue
        FROM ${ws.rzpTable} ${rWhere}
        GROUP BY 1
        ORDER BY 1 ASC`,
        rVals
      ),
      pool.query(
        `SELECT
          coalesce(attribution_status, 'NO_UTM') AS status,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY revenue DESC`,
        vals
      ),
      pool.query(
        `SELECT
          coalesce(report_language, 'Unspecified') AS language,
          coalesce(property_type, 'Unspecified') AS property_type,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1, 2
        ORDER BY revenue DESC, journeys DESC
        LIMIT 12`,
        vals
      ),
    ]);

    const kpi = kpiRes.rows[0] || {};
    const mTot = metaTotalsRes.rows[0] || {};
    const attrByDate = new Map<string, { meta_buyers: number; attributed_revenue: number }>();
    for (const row of attrDailyRes.rows) {
      attrByDate.set(String(row.dt).slice(0, 10), {
        meta_buyers: Number(row.meta_buyers || 0),
        attributed_revenue: Number(row.attributed_revenue || 0),
      });
    }
    const enrichedDailySeries = dailyRes.rows.map((d: any) => {
      const a = attrByDate.get(String(d.date).slice(0, 10));
      return {
        ...d,
        meta_buyers: a?.meta_buyers ?? 0,
        attributed_revenue: a?.attributed_revenue ?? 0,
      };
    });
    const spend = Number(mTot.spend || 0);
    const isDateFiltered = Boolean(filters.startDate || filters.endDate);
    const rzpDailyGross = dailyRes.rows.reduce((s: number, d: any) => s + Number(d.revenue || 0), 0);
    const rzpDailyGatewayCost = dailyRes.rows.reduce((s: number, d: any) => s + Number(d.gateway_cost || 0), 0);
    const gross = isDateFiltered ? Math.round(rzpDailyGross * 100) / 100 : Number(kpi.gross_revenue || 0);
    const exactNetRev = isDateFiltered
      ? Math.round((rzpDailyGross - rzpDailyGatewayCost) * 100) / 100
      : Number(kpi.net_revenue || 0);
    const captured = Number(kpi.captured_journeys || 0);
    const totalJ = Number(kpi.total_journeys || 0);
    const everFailed = Number(kpi.ever_failed_journeys || 0);
    const recovered = Number(kpi.recovered_journeys || 0);
    const failedOnly = Number(kpi.failed_only_journeys || 0);
    const upgraded = Number(kpi.upgraded_journeys || 0);

    const analyticsPayload = {
      kpis: {
        totalJourneys: totalJ,
        capturedJourneys: captured,
        failedOnlyJourneys: failedOnly,
        everFailedJourneys: everFailed,
        recoveredJourneys: recovered,
        upgradedJourneys: upgraded,
        grossRevenueInr: gross,
        netRevenueInr: exactNetRev,
        totalFeeInr: Number(kpi.total_fee || 0),
        totalTaxInr: Number(kpi.total_tax || 0),
        upgradeRevenueInr: Number(kpi.upgrade_revenue || 0),
        recoveredRevenueInr: Number(kpi.recovered_revenue || 0),
        attributedRevenueInr: Number(kpi.attributed_revenue || 0),
        metaAttributedJourneys: Number(kpi.meta_attributed_journeys || 0),
        metaSpendInr: spend,
        metaImpressions: Number(mTot.impressions || 0),
        metaReach: Number(mTot.reach || 0),
        metaClicks: Number(mTot.clicks || 0),
        metaInlineLinkClicks: Number(mTot.inline_link_clicks || 0),
        metaLandingPageViews: Number(mTot.landing_page_views || 0),
        metaAddToCarts: Number(mTot.add_to_carts || 0),
        metaPixelPurchases: Number(mTot.pixel_purchases || 0),
        metaVideoPlays: Number(mTot.video_plays || 0),
        metaVideoP25: Number(mTot.video_p25 || 0),
        metaVideoP50: Number(mTot.video_p50 || 0),
        metaVideoP75: Number(mTot.video_p75 || 0),
        metaVideoP100: Number(mTot.video_p100 || 0),
        metaVideoThruplays: Number(mTot.video_thruplays || 0),
        directMetaRoas: spend > 0 ? Number((Number(kpi.attributed_revenue || 0) / spend).toFixed(2)) : 0,
        blendedRoas: spend > 0 ? Number((gross / spend).toFixed(2)) : 0,
        netProfitAfterAdSpendInr: Number((Number(kpi.net_revenue || 0) - spend).toFixed(2)),
        aovInr: captured > 0 ? Math.round(gross / captured) : 0,
        cpaInr: captured > 0 && spend > 0 ? Math.round(spend / captured) : 0,
        conversionRate: totalJ > 0 ? Number(((captured / totalJ) * 100).toFixed(1)) : 0,
        upgradeAttachRate: captured > 0 ? Number(((upgraded / captured) * 100).toFixed(1)) : 0,
        recoveryRate: everFailed > 0 ? Number(((recovered / everFailed) * 100).toFixed(1)) : 0,
        aiTelematePipelineInr: failedOnly * ws.defaultFailedTicketInr,
      },
      dailySeries: enrichedDailySeries,
      campaigns: campaignRes.rows,
      adsets: adsetRes.rows,
      topAds: adRes.rows,
      placements: placementRes.rows,
      funnels: funnelRes.rows,
      languages: languageRes.rows,
      propertyTypes: propertyRes.rows,
      directions: directionRes.rows,
      methods: methodRes.rows,
      failureReasons: failureReasonRes.rows,
      hourlyTrend: hourlyRes.rows,
      dowSummary: dowRes.rows,
      attributionMix: attrMixRes.rows,
      audienceCohorts: cohortRes.rows,
    };
    return analyticsPayload;
  }

  /**
   * Raw Razorpay Payments from razorpay_november_raw_payments (paginated server-side)
   */
  async getRawRazorpay(params: {
    companyCode?: string;
    categoryCode?: string;
    status?: string;
    method?: string;
    search?: string;
    excludeTests?: boolean;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const ws = resolveWorkspaceTables(params.companyCode, params.categoryCode);
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(10000, Math.max(1, params.limit || 10));
    const offset = (page - 1) * limit;
    const cacheKey = `journeys:${ws.key}:raw-razorpay:${JSON.stringify({ ...params, page, limit })}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      async () => {
        const conds: string[] = [];
        const vals: any[] = [];
        const pushV = (v: any) => {
          vals.push(v);
          return `$${vals.length}`;
        };
        if (params.excludeTests) {
          conds.push(`amount_inr > 1`);
        }
        if (params.status && params.status !== 'ALL') {
          conds.push(`lower(status) = ${pushV(params.status.toLowerCase())}`);
        }
        if (params.method && params.method !== 'ALL') {
          conds.push(`lower(method) = ${pushV(params.method.toLowerCase())}`);
        }
        if (params.startDate) {
          conds.push(`razorpay_created_at >= ${pushV(new Date(`${params.startDate}T00:00:00+05:30`))}`);
        }
        if (params.endDate) {
          const endStr = params.endDate.length === 10 ? `${params.endDate}T23:59:59+05:30` : params.endDate;
          conds.push(`razorpay_created_at <= ${pushV(new Date(endStr))}`);
        }
        if (params.search && params.search.trim()) {
          const q = pushV(`%${params.search.trim()}%`);
          conds.push(`(
            razorpay_payment_id ILIKE ${q}
            OR order_id ILIKE ${q}
            OR contact ILIKE ${q}
            OR email ILIKE ${q}
            OR coalesce(notes->>'name', notes->>'full_name', '') ILIKE ${q}
            OR coalesce(vpa, '') ILIKE ${q}
          )`);
        }
        const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const [rowsRes, sumRes] = await Promise.all([
          pool.query(
            `SELECT id, razorpay_payment_id, entity, amount, amount_inr, currency, status, order_id, invoice_id,
                    international, method, amount_refunded, refund_status, captured, description, card_id,
                    card_details, bank, wallet, vpa, email, contact, fee, tax, error_code, error_description,
                    error_source, error_step, error_reason, acquirer_data, upi, notes,
                    razorpay_created_at_unix, razorpay_created_at, fetched_at
             FROM ${ws.rzpTable} ${whereSql}
             ORDER BY razorpay_created_at DESC
             LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
            [...vals, limit, offset]
          ),
          pool.query(
            `SELECT
              count(*)::int AS total_payments,
              count(*) FILTER (WHERE status = 'captured')::int AS captured_count,
              count(*) FILTER (WHERE status = 'failed')::int AS failed_count,
              count(DISTINCT order_id)::int AS distinct_orders,
              coalesce(sum(amount_inr) FILTER (WHERE status = 'captured'), 0)::float AS gross_captured_inr,
              coalesce(sum(fee) FILTER (WHERE status = 'captured') / 100.0, 0)::float AS total_fee_inr,
              coalesce(sum(tax) FILTER (WHERE status = 'captured') / 100.0, 0)::float AS total_tax_inr,
              coalesce(sum(amount_refunded) / 100.0, 0)::float AS refunded_inr
            FROM ${ws.rzpTable} ${whereSql}`,
            vals
          ),
        ]);
        const total = Number(sumRes.rows[0]?.total_payments || 0);
        return {
          data: rowsRes.rows,
          summary: sumRes.rows[0],
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        };
      },
      JOURNEY_SWR_OPTIONS
    );
  }

  /**
   * Raw Meta Insights from meta_november_raw_insights (paginated server-side)
   */
  async getRawMeta(params: { companyCode?: string; categoryCode?: string; search?: string; startDate?: string; endDate?: string; page?: number; limit?: number }) {
    const ws = resolveWorkspaceTables(params.companyCode, params.categoryCode);
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(10000, Math.max(1, params.limit || 10));
    const offset = (page - 1) * limit;
    const cacheKey = `journeys:${ws.key}:raw-meta:${JSON.stringify({ ...params, page, limit })}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      async () => {
        const conds: string[] = [];
        const vals: any[] = [];
        const pushV = (v: any) => {
          vals.push(v);
          return `$${vals.length}`;
        };
        if (params.startDate) conds.push(`date_start >= ${pushV(params.startDate)}`);
        if (params.endDate) conds.push(`date_start <= ${pushV(params.endDate)}`);
        if (params.search && params.search.trim()) {
          const q = pushV(`%${params.search.trim()}%`);
          conds.push(`(campaign_name ILIKE ${q} OR adset_name ILIKE ${q} OR ad_name ILIKE ${q} OR campaign_id ILIKE ${q} OR adset_id ILIKE ${q} OR ad_id ILIKE ${q})`);
        }
        const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

        const [rowsRes, sumRes] = await Promise.all([
          pool.query(
            `SELECT id, ad_account_id, account_name, account_currency, campaign_id, campaign_name, objective,
                    buying_type, adset_id, adset_name, optimization_goal, ad_id, ad_name, effective_status,
                    creative_id, creative_name, thumbnail_url, date_start, date_stop, spend, impressions,
                    reach, frequency, clicks, unique_clicks, ctr, unique_ctr, cpc, cpm, cpp,
                    cost_per_unique_click, inline_link_clicks, inline_link_click_ctr,
                    cost_per_inline_link_click, inline_post_engagement, cost_per_inline_post_engagement,
                    social_spend, outbound_clicks, outbound_clicks_ctr, cost_per_outbound_click,
                    actions, unique_actions, action_values, cost_per_action_type,
                    cost_per_unique_action_type, conversions, conversion_values, cost_per_conversion,
                    purchase_roas, website_purchase_roas, website_ctr, video_play_actions,
                    video_p25_watched_actions, video_p50_watched_actions, video_p75_watched_actions,
                    video_p95_watched_actions, video_p100_watched_actions,
                    video_thruplay_watched_actions, video_30_sec_watched_actions,
                    video_avg_time_watched_actions, quality_ranking, engagement_rate_ranking,
                    conversion_rate_ranking, fetched_at
             FROM ${ws.metaTable} ${whereSql}
             ORDER BY date_start DESC, spend DESC
             LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
            [...vals, limit, offset]
          ),
          pool.query(
            `SELECT
              count(*)::int AS total_rows,
              count(DISTINCT campaign_id)::int AS distinct_campaigns,
              count(DISTINCT adset_id)::int AS distinct_adsets,
              count(DISTINCT ad_id)::int AS distinct_ads,
              coalesce(sum(spend), 0)::float AS total_spend,
              coalesce(sum(impressions), 0)::bigint AS total_impressions,
              coalesce(sum(clicks), 0)::bigint AS total_clicks,
              coalesce(sum(inline_link_clicks), 0)::bigint AS total_link_clicks
            FROM ${ws.metaTable} ${whereSql}`,
            vals
          ),
        ]);
        const total = Number(sumRes.rows[0]?.total_rows || 0);
        return {
          data: rowsRes.rows,
          summary: sumRes.rows[0],
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        };
      },
      JOURNEY_SWR_OPTIONS
    );
  }

  /**
   * Complete single-campaign deep-dive (KPIs, daily trend, adsets, ads with video stats, placements, recent journeys)
   */
  async getCampaignOverview(
    campaignId: string,
    filters: { companyCode?: string; categoryCode?: string; excludeTests?: boolean; startDate?: string; endDate?: string } = {}
  ) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const cleanId = String(campaignId || '').trim();
    const cacheKey = `journeys:${ws.key}:campaign-overview:${cleanId}:${JSON.stringify(filters)}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      () => this.computeCampaignOverview(cleanId, filters),
      JOURNEY_SWR_OPTIONS
    );
  }

  private async computeCampaignOverview(
    campaignId: string,
    filters: { companyCode?: string; categoryCode?: string; excludeTests?: boolean; startDate?: string; endDate?: string }
  ) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const mConds: string[] = ['campaign_id = $1'];
    const mVals: any[] = [campaignId];
    const pushM = (v: any) => {
      mVals.push(v);
      return `$${mVals.length}`;
    };
    if (filters.startDate) mConds.push(`date_start >= ${pushM(filters.startDate)}`);
    if (filters.endDate) mConds.push(`date_start <= ${pushM(filters.endDate)}`);
    const mWhere = `WHERE ${mConds.join(' AND ')}`;

    const jConds: string[] = ['(meta_campaign_id = $1 OR meta_campaign_name = $1)'];
    const jVals: any[] = [campaignId];
    const pushJ = (v: any) => {
      jVals.push(v);
      return `$${jVals.length}`;
    };
    if (filters.excludeTests !== false) jConds.push(`is_internal_test = FALSE`);
    if (filters.startDate) jConds.push(`last_attempt_at >= ${pushJ(new Date(`${filters.startDate}T00:00:00+05:30`))}`);
    if (filters.endDate) {
      const endStr = filters.endDate.length === 10 ? `${filters.endDate}T23:59:59+05:30` : filters.endDate;
      jConds.push(`last_attempt_at <= ${pushJ(new Date(endStr))}`);
    }
    const jWhere = `WHERE ${jConds.join(' AND ')}`;

    const [summaryRes, jSummaryRes, dailyMetaRes] = await Promise.all([
      pool.query(
        `SELECT
          max(campaign_id) AS campaign_id,
          max(campaign_name) AS campaign_name,
          max(objective) AS objective,
          max(buying_type) AS buying_type,
          count(DISTINCT adset_id)::int AS adset_count,
          count(DISTINCT ad_id)::int AS ad_count,
          min(date_start)::text AS first_date,
          max(date_stop)::text AS last_date,
          coalesce(sum(spend), 0)::float AS spend,
          coalesce(sum(impressions), 0)::bigint AS impressions,
          coalesce(sum(reach), 0)::bigint AS reach,
          coalesce(sum(clicks), 0)::bigint AS clicks,
          coalesce(sum(inline_link_clicks), 0)::bigint AS inline_link_clicks,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_play_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_plays,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p25_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p25,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p50_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p50,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p75_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p75,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p100_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p100,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_thruplay_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS thruplays
        FROM ${ws.metaTable} ${mWhere}`,
        mVals
      ),
      pool.query(
        `SELECT
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
          count(*) FILTER (WHERE recovered_after_failure = TRUE)::int AS recovered,
          count(*) FILTER (WHERE upgrade_status IN ('CAPTURED', 'BUMP_CAPTURED'))::int AS upgraded,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue,
          coalesce(sum(total_net_revenue_inr), 0)::float AS net_revenue
        FROM ${ws.journeysTable} ${jWhere}`,
        jVals
      ),
      pool.query(
        `SELECT
          date_start::text AS date,
          coalesce(sum(spend), 0)::float AS spend,
          coalesce(sum(impressions), 0)::int AS impressions,
          coalesce(sum(clicks), 0)::int AS clicks
        FROM ${ws.metaTable} ${mWhere}
        GROUP BY date_start
        ORDER BY date_start ASC`,
        mVals
      ),
    ]);

    const [dailyJourneyRes, adsetsRes, adsRes] = await Promise.all([
      pool.query(
        `SELECT
          (coalesce(captured_at, last_attempt_at) AT TIME ZONE 'Asia/Kolkata')::date::text AS date,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY 1 ASC`,
        jVals
      ),
      pool.query(
        `WITH m_as AS (
          SELECT
            adset_id,
            max(adset_name) AS adset_name,
            max(optimization_goal) AS optimization_goal,
            coalesce(sum(spend), 0)::float AS spend,
            coalesce(sum(impressions), 0)::bigint AS impressions,
            coalesce(sum(clicks), 0)::bigint AS clicks
          FROM ${ws.metaTable} ${mWhere}
          GROUP BY adset_id
        )
        SELECT m.* FROM m_as m ORDER BY m.spend DESC`,
        mVals
      ),
      pool.query(
        `SELECT
          ad_id,
          max(ad_name) AS ad_name,
          max(adset_id) AS adset_id,
          max(adset_name) AS adset_name,
          max(creative_id) AS creative_id,
          max(thumbnail_url) AS thumbnail_url,
          max(effective_status) AS effective_status,
          max(quality_ranking) AS quality_ranking,
          max(conversion_rate_ranking) AS conversion_rate_ranking,
          coalesce(sum(spend), 0)::float AS spend,
          coalesce(sum(impressions), 0)::bigint AS impressions,
          coalesce(sum(reach), 0)::bigint AS reach,
          coalesce(sum(clicks), 0)::bigint AS clicks,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_play_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_plays,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p25_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p25,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p50_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p50,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p75_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p75,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_p100_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS video_p100,
          coalesce(sum((SELECT coalesce(max((elem->>'value')::bigint), 0) FROM jsonb_array_elements(coalesce(video_thruplay_watched_actions, '[]'::jsonb)) elem)), 0)::bigint AS thruplays
        FROM ${ws.metaTable} ${mWhere}
        GROUP BY ad_id
        ORDER BY sum(spend) DESC`,
        mVals
      ),
    ]);

    const [placementsRes, funnelsRes, journeysRes] = await Promise.all([
      pool.query(
        `SELECT
          coalesce(NULLIF(trim(placement), ''), 'Unknown') AS placement,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          count(*) FILTER (WHERE final_status = 'FAILED')::int AS failed_only,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY revenue DESC, journeys DESC`,
        jVals
      ),
      pool.query(
        `SELECT
          coalesce(landing_funnel, 'direct') AS funnel,
          count(*)::int AS journeys,
          count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
          coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue
        FROM ${ws.journeysTable} ${jWhere}
        GROUP BY 1
        ORDER BY revenue DESC, journeys DESC`,
        jVals
      ),
      pool.query(
        `SELECT
          id, journey_key, customer_name, phone_number, email_id,
          landing_funnel, report_language, property_type,
          final_status, upgrade_status, recovered_after_failure,
          total_captured_revenue_inr::float AS revenue_inr,
          placement, meta_adset_id, meta_adset_name, meta_ad_id, meta_ad_name,
          captured_at, last_attempt_at
        FROM ${ws.journeysTable} ${jWhere}
        ORDER BY coalesce(captured_at, last_attempt_at) DESC
        LIMIT 60`,
        jVals
      ),
    ]);

    const m = summaryRes.rows[0] || {};
    const j = jSummaryRes.rows[0] || {};
    const spend = Number(m.spend || 0);
    const impressions = Number(m.impressions || 0);
    const clicks = Number(m.clicks || 0);
    const captured = Number(j.captured || 0);
    const revenue = Number(j.revenue || 0);

    // Aggregate per-adset & per-ad journey metrics from customer_journeys in Node using mVals+jVals isolation
    const jAdsetStatsRes = await pool.query(
      `SELECT meta_adset_id AS id, count(*)::int AS journeys, count(*) FILTER (WHERE final_status='CAPTURED')::int AS captured,
              count(*) FILTER (WHERE final_status='FAILED')::int AS failed_only, coalesce(sum(total_captured_revenue_inr),0)::float AS revenue
       FROM ${ws.journeysTable} ${jWhere} GROUP BY meta_adset_id`,
      jVals
    );
    const jAdStatsRes = await pool.query(
      `SELECT meta_ad_id AS id, count(*)::int AS journeys, count(*) FILTER (WHERE final_status='CAPTURED')::int AS captured,
              count(*) FILTER (WHERE final_status='FAILED')::int AS failed_only, coalesce(sum(total_captured_revenue_inr),0)::float AS revenue
       FROM ${ws.journeysTable} ${jWhere} GROUP BY meta_ad_id`,
      jVals
    );

    const adsetMap = new Map(jAdsetStatsRes.rows.map((r: any) => [String(r.id), r]));
    const adMap = new Map(jAdStatsRes.rows.map((r: any) => [String(r.id), r]));

    const dailyMap = new Map<string, any>();
    for (const d of dailyMetaRes.rows) {
      dailyMap.set(d.date, {
        date: d.date,
        spend: Number(d.spend || 0),
        impressions: Number(d.impressions || 0),
        clicks: Number(d.clicks || 0),
        captured: 0,
        failed_only: 0,
        revenue: 0,
      });
    }
    for (const d of dailyJourneyRes.rows) {
      const existing = dailyMap.get(d.date) || {
        date: d.date,
        spend: 0,
        impressions: 0,
        clicks: 0,
        captured: 0,
        failed_only: 0,
        revenue: 0,
      };
      existing.captured = Number(d.captured || 0);
      existing.failed_only = Number(d.failed_only || 0);
      existing.revenue = Number(d.revenue || 0);
      dailyMap.set(d.date, existing);
    }

    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        roas: d.spend > 0 ? Number((d.revenue / d.spend).toFixed(2)) : 0,
      }));

    return {
      campaign: {
        campaign_id: m.campaign_id || campaignId,
        campaign_name: m.campaign_name || campaignId,
        objective: m.objective || null,
        buying_type: m.buying_type || null,
        adset_count: Number(m.adset_count || 0),
        ad_count: Number(m.ad_count || 0),
        first_date: m.first_date || null,
        last_date: m.last_date || null,
        spend,
        impressions,
        reach: Number(m.reach || 0),
        clicks,
        inline_link_clicks: Number(m.inline_link_clicks || 0),
        ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
        cpc: clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0,
        cpm: impressions > 0 ? Number(((spend / impressions) * 1000).toFixed(2)) : 0,
        video_plays: Number(m.video_plays || 0),
        video_p25: Number(m.video_p25 || 0),
        video_p50: Number(m.video_p50 || 0),
        video_p75: Number(m.video_p75 || 0),
        video_p100: Number(m.video_p100 || 0),
        thruplays: Number(m.thruplays || 0),
        journeys: Number(j.journeys || 0),
        captured,
        failed_only: Number(j.failed_only || 0),
        recovered: Number(j.recovered || 0),
        upgraded: Number(j.upgraded || 0),
        revenue,
        net_revenue: Number(j.net_revenue || 0),
        net_profit: Number((revenue - spend).toFixed(2)),
        roas: spend > 0 ? Number((revenue / spend).toFixed(2)) : 0,
        cpa: captured > 0 ? Number((spend / captured).toFixed(2)) : 0,
        aov: captured > 0 ? Number((revenue / captured).toFixed(2)) : 0,
      },
      dailySeries,
      adsets: adsetsRes.rows.map((a: any) => {
        const st = adsetMap.get(String(a.adset_id)) || {};
        const aSpend = Number(a.spend || 0);
        const aImp = Number(a.impressions || 0);
        const aClk = Number(a.clicks || 0);
        const aCap = Number(st.captured || 0);
        const aRev = Number(st.revenue || 0);
        return {
          ...a,
          spend: aSpend,
          impressions: aImp,
          clicks: aClk,
          ctr: aImp > 0 ? Number(((aClk / aImp) * 100).toFixed(2)) : 0,
          cpc: aClk > 0 ? Number((aSpend / aClk).toFixed(2)) : 0,
          journeys: Number(st.journeys || 0),
          captured: aCap,
          failed_only: Number(st.failed_only || 0),
          revenue: aRev,
          roas: aSpend > 0 ? Number((aRev / aSpend).toFixed(2)) : 0,
          cpa: aCap > 0 ? Number((aSpend / aCap).toFixed(2)) : 0,
        };
      }),
      ads: adsRes.rows.map((ad: any) => {
        const st = adMap.get(String(ad.ad_id)) || {};
        const adSpend = Number(ad.spend || 0);
        const adImp = Number(ad.impressions || 0);
        const adClk = Number(ad.clicks || 0);
        const adRev = Number(st.revenue || 0);
        const adCap = Number(st.captured || 0);
        return {
          ...ad,
          campaign_id: m.campaign_id || campaignId,
          campaign_name: m.campaign_name || campaignId,
          spend: adSpend,
          impressions: adImp,
          reach: Number(ad.reach || 0),
          clicks: adClk,
          video_plays: Number(ad.video_plays || 0),
          video_p25: Number(ad.video_p25 || 0),
          video_p50: Number(ad.video_p50 || 0),
          video_p75: Number(ad.video_p75 || 0),
          video_p100: Number(ad.video_p100 || 0),
          thruplays: Number(ad.thruplays || 0),
          ctr: adImp > 0 ? Number(((adClk / adImp) * 100).toFixed(2)) : 0,
          cpc: adClk > 0 ? Number((adSpend / adClk).toFixed(2)) : 0,
          journeys: Number(st.journeys || 0),
          captured: adCap,
          failed_only: Number(st.failed_only || 0),
          revenue: adRev,
          roas: adSpend > 0 ? Number((adRev / adSpend).toFixed(2)) : 0,
        };
      }),
      placements: placementsRes.rows,
      funnels: funnelsRes.rows,
      recentJourneys: journeysRes.rows,
    };
  }

  /**
   * 4-Month Before vs After LeadPulse ROI Comparison (supports date ranges + per-company/category scope)
   */
  async getBeforeAfterComparison(filters: {
    companyCode?: string;
    categoryCode?: string;
    beforeStart?: string;
    beforeEnd?: string;
    afterStart?: string;
    afterEnd?: string;
  }) {
    const ws = resolveWorkspaceTables(filters.companyCode, filters.categoryCode);
    const comp = String(filters.companyCode || 'ALL').trim().toUpperCase();
    const catRaw = String(filters.categoryCode || 'ALL').trim().toUpperCase();
    const cat = catRaw === 'VASTUWHEEL' ? 'VASTU_REPORT' : catRaw === 'VASTU-WEBINAR' ? 'ASTROSHI' : catRaw;
    const bStart = filters.beforeStart || '2026-09-01';
    const bEnd = filters.beforeEnd || '2026-10-31';
    const aStart = filters.afterStart || '2026-11-01';
    const aEnd = filters.afterEnd || '2026-12-15';

    const cacheKey = `journeys:${ws.key}:beforeAfter:${comp}:${cat}:${bStart}:${bEnd}:${aStart}:${aEnd}`;
    return swrCache.getOrRevalidate(
      cacheKey,
      async () => {
        const scopeConds: string[] = [];
        const scopeVals: any[] = [];
        if (comp && comp !== 'ALL') {
          scopeVals.push(comp);
          scopeConds.push(`company_code = $${scopeVals.length}`);
        }
        if (cat && cat !== 'ALL') {
          scopeVals.push(cat);
          scopeConds.push(`category_code = $${scopeVals.length}`);
        }
        const scopeWhere = scopeConds.length ? scopeConds.join(' AND ') : 'TRUE';

        const pIdx = scopeVals.length;
        const rangeParams = [...scopeVals, bStart, bEnd, aStart, aEnd];
        const bStartP = `$${pIdx + 1}`;
        const bEndP = `$${pIdx + 2}`;
        const aStartP = `$${pIdx + 3}`;
        const aEndP = `$${pIdx + 4}`;

        const [jRes, mRes, monthRes, campRes, catRes] = await Promise.all([
          pool.query(
            `SELECT
              CASE
                WHEN (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${bStartP}::date AND ${bEndP}::date THEN 'BEFORE'
                WHEN (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${aStartP}::date AND ${aEndP}::date THEN 'AFTER'
              END AS period,
              count(*)::int AS journeys,
              count(*) FILTER (WHERE tracking_status = 'FULL_TRACKED')::int AS tracked_count,
              count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured_count,
              count(*) FILTER (WHERE failed_attempts_count > 0)::int AS failed_checkouts,
              count(*) FILTER (WHERE recovered_after_failure = TRUE)::int AS recovered_checkouts,
              count(*) FILTER (WHERE ai_call_attempts > 0)::int AS ai_calls,
              count(*) FILTER (WHERE wa_chat_status IN ('SENT','REPLIED','RECOVERED_BY_WA'))::int AS wa_chats,
              coalesce(sum(total_captured_revenue_inr), 0)::float AS gross_revenue_inr,
              coalesce(sum(total_net_revenue_inr), 0)::float AS net_revenue_inr,
              coalesce(sum(ai_recovered_revenue_inr), 0)::float AS ai_calling_profit_inr,
              coalesce(sum(wa_recovered_revenue_inr), 0)::float AS wa_profit_inr,
              coalesce(sum(CASE WHEN recovered_after_failure = FALSE AND final_status = 'CAPTURED' THEN total_captured_revenue_inr ELSE 0 END), 0)::float AS direct_meta_rev_inr
            FROM demo_customer_journeys
            WHERE (${scopeWhere})
              AND (
                (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${bStartP}::date AND ${bEndP}::date
                OR (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${aStartP}::date AND ${aEndP}::date
              )
            GROUP BY 1`,
            rangeParams
          ),
          pool.query(
            `SELECT
              CASE
                WHEN date_start BETWEEN ${bStartP}::date AND ${bEndP}::date THEN 'BEFORE'
                WHEN date_start BETWEEN ${aStartP}::date AND ${aEndP}::date THEN 'AFTER'
              END AS period,
              coalesce(sum(spend), 0)::float AS spend_inr,
              coalesce(sum(wasted_spend_inr), 0)::float AS wasted_spend_inr,
              coalesce(sum(leads_count), 0)::int AS leads,
              coalesce(sum(impressions), 0)::bigint AS impressions,
              coalesce(sum(clicks), 0)::bigint AS clicks
            FROM demo_meta_insights
            WHERE (${scopeWhere})
              AND (
                date_start BETWEEN ${bStartP}::date AND ${bEndP}::date
                OR date_start BETWEEN ${aStartP}::date AND ${aEndP}::date
              )
            GROUP BY 1`,
            rangeParams
          ),
          pool.query(
            `WITH jm AS (
              SELECT
                demo_month AS month,
                min(demo_phase) AS phase,
                count(*) FILTER (WHERE tracking_status = 'FULL_TRACKED')::int AS tracked,
                count(*)::int AS journeys,
                coalesce(sum(total_captured_revenue_inr), 0)::float AS revenue_inr,
                coalesce(sum(ai_recovered_revenue_inr), 0)::float AS ai_calling_profit_inr,
                coalesce(sum(wa_recovered_revenue_inr), 0)::float AS wa_profit_inr
              FROM demo_customer_journeys
              WHERE ${scopeWhere}
              GROUP BY 1
            ),
            mm AS (
              SELECT
                to_char(date_start, 'YYYY-MM') AS month,
                coalesce(sum(spend), 0)::float AS spend_inr,
                coalesce(sum(wasted_spend_inr), 0)::float AS wasted_spend_inr,
                coalesce(sum(leads_count), 0)::int AS leads
              FROM demo_meta_insights
              WHERE ${scopeWhere}
              GROUP BY 1
            )
            SELECT
              coalesce(jm.month, mm.month) AS month,
              coalesce(jm.phase, CASE WHEN coalesce(jm.month, mm.month) >= '2026-11' THEN 'AFTER' ELSE 'BEFORE' END) AS phase,
              coalesce(mm.leads, 0)::int AS leads,
              coalesce(jm.journeys, 0)::int AS journeys,
              coalesce(jm.tracked, 0)::int AS tracked,
              coalesce(mm.spend_inr, 0)::float AS spend_inr,
              coalesce(mm.wasted_spend_inr, 0)::float AS wasted_spend_inr,
              coalesce(jm.revenue_inr, 0)::float AS revenue_inr,
              coalesce(jm.ai_calling_profit_inr, 0)::float AS ai_calling_profit_inr,
              coalesce(jm.wa_profit_inr, 0)::float AS wa_profit_inr
            FROM jm FULL OUTER JOIN mm ON jm.month = mm.month
            ORDER BY 1 ASC`,
            scopeVals
          ),
          pool.query(
            `WITH mc AS (
              SELECT
                campaign_id,
                max(campaign_name) AS campaign_name,
                max(effective_status) AS effective_status,
                coalesce(sum(spend) FILTER (WHERE date_start BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::float AS before_spend,
                coalesce(sum(leads_count) FILTER (WHERE date_start BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::int AS before_leads,
                coalesce(sum(impressions) FILTER (WHERE date_start BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::bigint AS before_imp,
                coalesce(sum(clicks) FILTER (WHERE date_start BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::bigint AS before_clicks,
                coalesce(sum(spend) FILTER (WHERE date_start BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::float AS after_spend,
                coalesce(sum(leads_count) FILTER (WHERE date_start BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::int AS after_leads,
                coalesce(sum(impressions) FILTER (WHERE date_start BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::bigint AS after_imp,
                coalesce(sum(clicks) FILTER (WHERE date_start BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::bigint AS after_clicks,
                coalesce(avg(video_hold_rate) FILTER (WHERE date_start BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::float AS before_hold,
                coalesce(avg(video_hold_rate) FILTER (WHERE date_start BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::float AS after_hold
              FROM demo_meta_insights
              WHERE ${scopeWhere}
              GROUP BY campaign_id
            ),
            jc AS (
              SELECT
                meta_campaign_id AS campaign_id,
                coalesce(sum(total_captured_revenue_inr) FILTER (WHERE (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${bStartP}::date AND ${bEndP}::date), 0)::float AS before_rev,
                coalesce(sum(total_captured_revenue_inr) FILTER (WHERE (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::float AS after_rev,
                coalesce(sum(ai_recovered_revenue_inr) FILTER (WHERE (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::float AS after_ai_rev,
                coalesce(sum(wa_recovered_revenue_inr) FILTER (WHERE (last_attempt_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${aStartP}::date AND ${aEndP}::date), 0)::float AS after_wa_rev
              FROM demo_customer_journeys
              WHERE ${scopeWhere} AND meta_campaign_id IS NOT NULL
              GROUP BY meta_campaign_id
            )
            SELECT mc.*, coalesce(jc.before_rev, 0)::float AS before_rev, coalesce(jc.after_rev, 0)::float AS after_rev,
                   coalesce(jc.after_ai_rev, 0)::float AS after_ai_rev, coalesce(jc.after_wa_rev, 0)::float AS after_wa_rev
            FROM mc LEFT JOIN jc ON mc.campaign_id = jc.campaign_id
            ORDER BY (coalesce(jc.after_rev, 0) - mc.after_spend) DESC`,
            rangeParams
          ),
          pool.query(
            `WITH cj AS (
              SELECT company_code, category_code,
                coalesce(sum(total_captured_revenue_inr) FILTER (WHERE demo_phase = 'BEFORE'), 0)::float AS before_rev,
                coalesce(sum(total_captured_revenue_inr) FILTER (WHERE demo_phase = 'AFTER'), 0)::float AS after_rev,
                coalesce(sum(ai_recovered_revenue_inr) FILTER (WHERE demo_phase = 'AFTER'), 0)::float AS ai_calling_profit,
                coalesce(sum(wa_recovered_revenue_inr) FILTER (WHERE demo_phase = 'AFTER'), 0)::float AS wa_profit,
                coalesce(sum(CASE WHEN demo_phase = 'AFTER' AND recovered_after_failure = FALSE AND final_status = 'CAPTURED' THEN total_captured_revenue_inr ELSE 0 END), 0)::float AS direct_after_rev
              FROM demo_customer_journeys
              GROUP BY 1, 2
            ),
            cm AS (
              SELECT company_code, category_code,
                coalesce(sum(spend) FILTER (WHERE demo_phase = 'BEFORE'), 0)::float AS before_spend,
                coalesce(sum(spend) FILTER (WHERE demo_phase = 'AFTER'), 0)::float AS after_spend,
                coalesce(sum(leads_count) FILTER (WHERE demo_phase = 'BEFORE'), 0)::int AS before_leads,
                coalesce(sum(leads_count) FILTER (WHERE demo_phase = 'AFTER'), 0)::int AS after_leads
              FROM demo_meta_insights
              GROUP BY 1, 2
            )
            SELECT cj.*, cm.before_spend, cm.after_spend, cm.before_leads, cm.after_leads
            FROM cj JOIN cm ON cj.company_code = cm.company_code AND cj.category_code = cm.category_code
            ORDER BY (cj.after_rev - cm.after_spend) DESC`
          ),
        ]);

        const jMap = new Map(jRes.rows.map((r: any) => [r.period, r]));
        const mMap = new Map(mRes.rows.map((r: any) => [r.period, r]));

        const buildSide = (key: 'BEFORE' | 'AFTER') => {
          const j = jMap.get(key) || {};
          const m = mMap.get(key) || {};
          const journeys = Number(j.journeys || 0);
          const tracked = Number(j.tracked_count || 0);
          const spend = Math.round(Number(m.spend_inr || 0));
          const grossRev = Math.round(Number(j.gross_revenue_inr || 0));
          const aiCallProfit = Math.round(Number(j.ai_calling_profit_inr || 0));
          const waProfit = Math.round(Number(j.wa_profit_inr || 0));
          const directRev = Math.round(Number(j.direct_meta_rev_inr || 0));
          const netProfit = grossRev - spend;
          const metaOptProfit = key === 'AFTER' ? Math.max(0, netProfit - aiCallProfit - waProfit) : Math.min(0, netProfit);
          const imp = Number(m.impressions || 0);
          const clk = Number(m.clicks || 0);
          const leads = Number(m.leads || 0);
          return {
            journeys,
            leads,
            trackedPct: journeys > 0 ? Math.round((tracked / journeys) * 100) : 0,
            failedCheckouts: Number(j.failed_checkouts || 0),
            recoveredCheckouts: Number(j.recovered_checkouts || 0),
            aiCalls: Number(j.ai_calls || 0),
            aiCallingProfitInr: aiCallProfit,
            waChats: Number(j.wa_chats || 0),
            waProfitInr: waProfit,
            metaOptimizationProfitInr: metaOptProfit,
            directMetaRevInr: directRev,
            grossRevenueInr: grossRev,
            metaSpendInr: spend,
            wastedSpendInr: Math.round(Number(m.wasted_spend_inr || 0)),
            netProfitInr: netProfit,
            roas: spend > 0 ? Number((grossRev / spend).toFixed(2)) : 0,
            ctr: imp > 0 ? Number(((clk / imp) * 100).toFixed(2)) : 0,
            cplInr: leads > 0 ? Math.round(spend / leads) : 0,
          };
        };

        const before = buildSide('BEFORE');
        const after = buildSide('AFTER');

        return {
          scope: { companyCode: comp, categoryCode: cat, beforeStart: bStart, beforeEnd: bEnd, afterStart: aStart, afterEnd: aEnd },
          before,
          after,
          deltas: {
            profitLiftInr: after.netProfitInr - before.netProfitInr,
            revenueGrowthPct: before.grossRevenueInr > 0 ? Math.round(((after.grossRevenueInr - before.grossRevenueInr) / before.grossRevenueInr) * 100) : 0,
            roasLift: Number((after.roas - before.roas).toFixed(2)),
            cplDropPct: before.cplInr > 0 ? Math.round(((before.cplInr - after.cplInr) / before.cplInr) * 100) : 0,
            leadsGrowthPct: before.leads > 0 ? Math.round(((after.leads - before.leads) / before.leads) * 100) : 0,
            wastedSpendSavedInr: Math.max(0, before.wastedSpendInr - after.wastedSpendInr),
            recoveryRateAfterPct: after.failedCheckouts > 0 ? Math.round((after.recoveredCheckouts / after.failedCheckouts) * 100) : 0,
          },
          monthlyTrend: monthRes.rows.map((r: any) => {
            const spend = Math.round(Number(r.spend_inr || 0));
            const rev = Math.round(Number(r.revenue_inr || 0));
            const net = rev - spend;
            const aiP = Math.round(Number(r.ai_calling_profit_inr || 0));
            const waP = Math.round(Number(r.wa_profit_inr || 0));
            return {
              month: r.month,
              phase: r.phase,
              leads: Number(r.leads || 0),
              trackedPct: Number(r.journeys || 0) > 0 ? Math.round((Number(r.tracked || 0) / Number(r.journeys || 1)) * 100) : 0,
              spendInr: spend,
              wastedSpendInr: Math.round(Number(r.wasted_spend_inr || 0)),
              revenueInr: rev,
              netProfitInr: net,
              aiCallingProfitInr: aiP,
              waProfitInr: waP,
              metaProfitInr: r.phase === 'AFTER' ? Math.max(0, net - aiP - waP) : Math.min(0, net),
              roas: spend > 0 ? Number((rev / spend).toFixed(2)) : 0,
            };
          }),
          campaignsComparison: campRes.rows.map((c: any) => {
            const bSpend = Math.round(Number(c.before_spend || 0));
            const aSpend = Math.round(Number(c.after_spend || 0));
            const bRev = Math.round(Number(c.before_rev || 0));
            const aRev = Math.round(Number(c.after_rev || 0));
            const bProfit = bRev - bSpend;
            const aProfit = aRev - aSpend;
            const bLeads = Number(c.before_leads || 0);
            const aLeads = Number(c.after_leads || 0);
            const bImp = Number(c.before_imp || 0);
            const aImp = Number(c.after_imp || 0);
            const bClk = Number(c.before_clicks || 0);
            const aClk = Number(c.after_clicks || 0);
            return {
              campaignId: c.campaign_id,
              campaignName: c.campaign_name,
              effectiveStatus: c.effective_status,
              beforeSpendInr: bSpend,
              afterSpendInr: aSpend,
              beforeLeads: bLeads,
              afterLeads: aLeads,
              leadsLift: aLeads - bLeads,
              beforeCtr: bImp > 0 ? Number(((bClk / bImp) * 100).toFixed(2)) : 0,
              afterCtr: aImp > 0 ? Number(((aClk / aImp) * 100).toFixed(2)) : 0,
              beforeCplInr: bLeads > 0 ? Math.round(bSpend / bLeads) : 0,
              afterCplInr: aLeads > 0 ? Math.round(aSpend / aLeads) : 0,
              beforeHoldRate: Number(Number(c.before_hold || 0).toFixed(1)),
              afterHoldRate: Number(Number(c.after_hold || 0).toFixed(1)),
              beforeRevenueInr: bRev,
              afterRevenueInr: aRev,
              beforeProfitInr: bProfit,
              afterProfitInr: aProfit,
              profitLiftInr: aProfit - bProfit,
              afterAiCallRevInr: Math.round(Number(c.after_ai_rev || 0)),
              afterWaRevInr: Math.round(Number(c.after_wa_rev || 0)),
              beforeRoas: bSpend > 0 ? Number((bRev / bSpend).toFixed(2)) : 0,
              afterRoas: aSpend > 0 ? Number((aRev / aSpend).toFixed(2)) : 0,
            };
          }),
          categoryBreakdown: catRes.rows.map((r: any) => {
            const bProfit = Math.round(Number(r.before_rev || 0) - Number(r.before_spend || 0));
            const aRev = Math.round(Number(r.after_rev || 0));
            const aSpend = Math.round(Number(r.after_spend || 0));
            const aProfit = aRev - aSpend;
            const aiP = Math.round(Number(r.ai_calling_profit || 0));
            const waP = Math.round(Number(r.wa_profit || 0));
            const metaP = Math.max(0, aProfit - aiP - waP);
            const dominantEngine =
              aiP >= waP && aiP >= metaP ? 'AI Calling' : waP >= aiP && waP >= metaP ? 'WhatsApp AI Mate' : 'Meta Video & Funnel';
            return {
              companyCode: r.company_code,
              categoryCode: r.category_code,
              dominantEngine,
              beforeLeads: Number(r.before_leads || 0),
              afterLeads: Number(r.after_leads || 0),
              beforeProfitInr: bProfit,
              afterProfitInr: aProfit,
              profitLiftInr: aProfit - bProfit,
              aiCallingProfitInr: aiP,
              waProfitInr: waP,
              metaProfitInr: metaP,
              afterRoas: aSpend > 0 ? Number((aRev / aSpend).toFixed(2)) : 0,
            };
          }),
        };
      },
      JOURNEY_SWR_OPTIONS
    );
  }

  /**
   * Pre-warm hot journey, analytics, Razorpay, and Meta datasets on boot so first UI click is 0ms DB wait
   */
  async prewarm(): Promise<void> {
    await Promise.allSettled([
      this.getAnalytics({ excludeTests: true }),
      this.listJourneys({ limit: 500, excludeTests: true }),
      this.getRawRazorpay({ excludeTests: true }),
      this.getRawMeta({}),
    ]);
  }
}

export const journeysService = new JourneysService();
