import crypto from 'crypto';
import { pool } from '../../database/client';
import { resolveWorkspaceTables } from '../journeys/journeys.service';

export function normalizePhone10(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '';
}

export function normalizePhoneE164(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length >= 11) return `+${digits}`;
  return digits ? `+${digits}` : '';
}

export interface OutreachGuardConfig {
  wallEnabled: boolean;
  strictAllowlistOnly: boolean;
  autoCallNewRows: boolean;
  autoWaAfterCall: boolean;
  callDelayMinutes: number;
  callDelaySeconds: number;
  waDelayMinutes: number;
  cutoffCreatedAt: string;
  allowedPhones: string[];
}

export class OutreachGuardService {
  private schemaReady = false;

  async ensureTables() {
    if (this.schemaReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_outreach_guard (
        id VARCHAR(40) PRIMARY KEY,
        wall_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        strict_allowlist_only BOOLEAN NOT NULL DEFAULT FALSE,
        auto_call_new_rows BOOLEAN NOT NULL DEFAULT TRUE,
        auto_wa_after_call BOOLEAN NOT NULL DEFAULT TRUE,
        call_delay_minutes NUMERIC(6,2) NOT NULL DEFAULT 4.5,
        wa_delay_minutes NUMERIC(6,2) NOT NULL DEFAULT 10,
        cutoff_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        allowed_phones JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_outreach_guard ADD COLUMN IF NOT EXISTS call_delay_minutes NUMERIC(8,3) NOT NULL DEFAULT 4.5;
      ALTER TABLE ai_outreach_guard ADD COLUMN IF NOT EXISTS call_delay_seconds NUMERIC(8,2);
      ALTER TABLE ai_outreach_guard ADD COLUMN IF NOT EXISTS wa_delay_minutes NUMERIC(6,2) NOT NULL DEFAULT 10;

      INSERT INTO ai_outreach_guard (id, wall_enabled, strict_allowlist_only, auto_call_new_rows, auto_wa_after_call, cutoff_created_at, allowed_phones)
      VALUES ('GLOBAL', TRUE, FALSE, TRUE, TRUE, NOW(), '[]'::jsonb)
      ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS ai_outreach_executions (
        id VARCHAR(120) PRIMARY KEY,
        phone_key VARCHAR(20) NOT NULL,
        company_code VARCHAR(80) NOT NULL,
        category_code VARCHAR(80) NOT NULL,
        journey_id VARCHAR(120),
        customer_name VARCHAR(200),
        amount_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
        call_id VARCHAR(120),
        call_attempts INT NOT NULL DEFAULT 0,
        call_status VARCHAR(60) NOT NULL DEFAULT 'PENDING',
        wa_status VARCHAR(60) NOT NULL DEFAULT 'PENDING',
        wa_message_id VARCHAR(160),
        last_error TEXT,
        call_dispatched_at TIMESTAMPTZ,
        wa_dispatched_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (phone_key, company_code, category_code)
      );
      ALTER TABLE ai_outreach_executions ADD COLUMN IF NOT EXISTS call_attempts INT NOT NULL DEFAULT 0;
    `);
    this.schemaReady = true;
  }

  private parsePhoneList(raw: string[] | string | undefined): string[] {
    const items = Array.isArray(raw)
      ? raw
      : String(raw || '')
          .split(/[\s,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
    const out = new Set<string>();
    for (const item of items) {
      const d10 = normalizePhone10(item);
      if (d10.length === 10) out.add(d10);
    }
    return Array.from(out);
  }

  async getConfig(): Promise<OutreachGuardConfig> {
    await this.ensureTables();
    const res = await pool.query(`SELECT * FROM ai_outreach_guard WHERE id = 'GLOBAL' LIMIT 1`);
    const row = res.rows[0] || {};
    const phones = Array.isArray(row.allowed_phones) ? row.allowed_phones : [];
    const delaySec =
      row.call_delay_seconds != null
        ? Math.max(1, Number(row.call_delay_seconds))
        : Math.max(1, Math.round(Number(row.call_delay_minutes ?? 4.5) * 60));
    return {
      wallEnabled: row.wall_enabled !== false,
      strictAllowlistOnly: Boolean(row.strict_allowlist_only),
      autoCallNewRows: row.auto_call_new_rows !== false,
      autoWaAfterCall: row.auto_wa_after_call !== false,
      callDelayMinutes: Number((delaySec / 60).toFixed(3)),
      callDelaySeconds: delaySec,
      waDelayMinutes: Math.max(0.01, Number(row.wa_delay_minutes ?? 10)),
      cutoffCreatedAt: row.cutoff_created_at ? new Date(row.cutoff_created_at).toISOString() : new Date().toISOString(),
      allowedPhones: phones.map((p: any) => normalizePhone10(String(p))).filter((p: string) => p.length === 10),
    };
  }

  async getStatusWithExecutions() {
    const config = await this.getConfig();
    const execRes = await pool.query(
      `SELECT * FROM ai_outreach_executions ORDER BY updated_at DESC LIMIT 30`
    );
    return {
      config,
      executions: execRes.rows.map((r: any) => ({
        id: r.id,
        phoneKey: r.phone_key,
        companyCode: r.company_code,
        categoryCode: r.category_code,
        customerName: r.customer_name,
        amountInr: Number(r.amount_inr || 0),
        callId: r.call_id,
        callStatus: r.call_status,
        waStatus: r.wa_status,
        lastError: r.last_error,
        callDispatchedAt: r.call_dispatched_at,
        waDispatchedAt: r.wa_dispatched_at,
        completedAt: r.completed_at,
        updatedAt: r.updated_at,
      })),
    };
  }

  async updateConfig(input: {
    wallEnabled?: boolean;
    strictAllowlistOnly?: boolean;
    autoCallNewRows?: boolean;
    autoWaAfterCall?: boolean;
    callDelayMinutes?: number;
    callDelaySeconds?: number;
    waDelayMinutes?: number;
    allowedPhones?: string[] | string;
    lockCurrentDataNow?: boolean;
  }): Promise<OutreachGuardConfig> {
    await this.ensureTables();
    const cur = await this.getConfig();
    const nextWall = input.wallEnabled !== undefined ? input.wallEnabled : cur.wallEnabled;
    const nextStrict = input.strictAllowlistOnly !== undefined ? input.strictAllowlistOnly : cur.strictAllowlistOnly;
    const nextAutoCall = input.autoCallNewRows !== undefined ? input.autoCallNewRows : cur.autoCallNewRows;
    const nextAutoWa = input.autoWaAfterCall !== undefined ? input.autoWaAfterCall : cur.autoWaAfterCall;
    const nextCallDelaySec =
      input.callDelaySeconds !== undefined && !Number.isNaN(Number(input.callDelaySeconds))
        ? Math.max(1, Math.min(86400, Math.round(Number(input.callDelaySeconds))))
        : input.callDelayMinutes !== undefined && !Number.isNaN(Number(input.callDelayMinutes))
          ? Math.max(1, Math.min(86400, Math.round(Number(input.callDelayMinutes) * 60)))
          : cur.callDelaySeconds;
    const nextCallDelay = Number((nextCallDelaySec / 60).toFixed(3));
    const nextWaDelay =
      input.waDelayMinutes !== undefined && !Number.isNaN(Number(input.waDelayMinutes))
        ? Math.max(0.01, Math.min(1440, Number(input.waDelayMinutes)))
        : cur.waDelayMinutes;
    const nextPhones =
      input.allowedPhones !== undefined ? this.parsePhoneList(input.allowedPhones) : cur.allowedPhones;

    await pool.query(
      `UPDATE ai_outreach_guard
       SET wall_enabled = $1,
           strict_allowlist_only = $2,
           auto_call_new_rows = $3,
           auto_wa_after_call = $4,
           call_delay_minutes = $5,
           call_delay_seconds = $9,
           wa_delay_minutes = $6,
           allowed_phones = $7::jsonb,
           cutoff_created_at = CASE WHEN $8 THEN NOW() ELSE cutoff_created_at END,
           updated_at = NOW()
       WHERE id = 'GLOBAL'`,
      [nextWall, nextStrict, nextAutoCall, nextAutoWa, nextCallDelay, nextWaDelay, JSON.stringify(nextPhones), Boolean(input.lockCurrentDataNow), nextCallDelaySec]
    );

    // Reschedule pending No-Payment leads dynamically when testing timing is adjusted
    if (input.callDelayMinutes !== undefined || input.callDelaySeconds !== undefined) {
      await pool
        .query(
          `UPDATE no_payment_leads
           SET call_scheduled_at = form_filled_at + ($1 * INTERVAL '1 second'), updated_at = NOW()
           WHERE converted_to_razorpay = FALSE AND ai_call_status = 'SCHEDULED'`,
          [nextCallDelaySec]
        )
        .catch(() => null);
    }
    if (input.waDelayMinutes !== undefined) {
      await pool
        .query(
          `UPDATE no_payment_leads
           SET wa_followup_scheduled_at = COALESCE(ai_last_called_at, NOW()) + ($1 * INTERVAL '1 second'), updated_at = NOW()
           WHERE converted_to_razorpay = FALSE AND ai_wa_status = 'PENDING' AND wa_followup_scheduled_at IS NOT NULL`,
          [Math.round(nextWaDelay * 60)]
        )
        .catch(() => null);
    }

    return this.getConfig();
  }

  async isPhoneAllowed(opts: {
    phone: string;
    companyCode?: string;
    categoryCode?: string;
    rowTimestamp?: Date | string | null;
    sourceType?: 'COHORT' | 'UPLOAD' | 'AUTO';
  }): Promise<{ allowed: boolean; reason: string; d10: string }> {
    const d10 = normalizePhone10(opts.phone);
    if (d10.length < 10) {
      return { allowed: false, reason: 'Invalid 10-digit phone number', d10 };
    }

    const cfg = await this.getConfig();
    if (!cfg.wallEnabled) {
      return { allowed: true, reason: 'wall_disabled', d10 };
    }

    if (cfg.allowedPhones.includes(d10)) {
      return { allowed: true, reason: 'whitelisted_number', d10 };
    }

    if (cfg.strictAllowlistOnly) {
      return {
        allowed: false,
        reason: 'Blocked by Outreach Wall (Whitelist Only — add number to Allowed Live Numbers)',
        d10,
      };
    }

    if (opts.sourceType === 'UPLOAD') {
      return {
        allowed: false,
        reason: 'Blocked by Outreach Wall — uploaded/manual numbers must be added to Allowed Live Numbers',
        d10,
      };
    }

    const cutoffMs = new Date(cfg.cutoffCreatedAt).getTime();
    if (opts.rowTimestamp) {
      const rowMs = new Date(opts.rowTimestamp).getTime();
      if (!Number.isNaN(rowMs) && rowMs > cutoffMs) {
        return { allowed: true, reason: 'new_row_after_cutoff', d10 };
      }
    }

    // Check workspace journeys table for a newly created live row after cutoff
    const comp = String(opts.companyCode || 'GLOBALINCH').trim().toUpperCase();
    const cat = String(opts.categoryCode || 'VASTU_REPORT').trim().toUpperCase();
    const ws = resolveWorkspaceTables(comp, cat);
    const res = await pool
      .query(
        `SELECT greatest(
                  coalesce(first_attempt_at, to_timestamp(0)),
                  coalesce(last_attempt_at, to_timestamp(0)),
                  coalesce(updated_at, to_timestamp(0))
                ) AS latest_ts
         FROM ${ws.journeysTable}
         WHERE right(regexp_replace(coalesce(phone_number,''), '\\D', '', 'g'), 10) = $1
         LIMIT 1`,
        [d10]
      )
      .catch(() => ({ rows: [] as any[] }));

    const rowTs = res.rows[0]?.latest_ts ? new Date(res.rows[0].latest_ts).getTime() : 0;
    if (rowTs > cutoffMs) {
      return { allowed: true, reason: 'new_row_after_cutoff', d10 };
    }

    return {
      allowed: false,
      reason: 'Blocked by Outreach Wall (Protected showcase/historical row)',
      d10,
    };
  }

  async filterContacts<T extends { phone: string; rowTimestamp?: Date | string | null }>(
    contacts: T[],
    opts: { companyCode?: string; categoryCode?: string; sourceType?: 'COHORT' | 'UPLOAD' | 'AUTO' }
  ): Promise<{ allowed: T[]; blocked: Array<T & { reason: string }> }> {
    const allowed: T[] = [];
    const blocked: Array<T & { reason: string }> = [];
    for (const c of contacts) {
      const verdict = await this.isPhoneAllowed({
        phone: c.phone,
        companyCode: opts.companyCode,
        categoryCode: opts.categoryCode,
        rowTimestamp: c.rowTimestamp,
        sourceType: opts.sourceType,
      });
      if (verdict.allowed) {
        allowed.push(c);
      } else {
        blocked.push({ ...c, reason: verdict.reason });
      }
    }
    return { allowed, blocked };
  }

  async getExecution(phone: string, companyCode: string, categoryCode: string) {
    await this.ensureTables();
    const d10 = normalizePhone10(phone);
    if (d10.length < 10) return null;
    const res = await pool.query(
      `SELECT * FROM ai_outreach_executions WHERE phone_key = $1 AND company_code = $2 AND category_code = $3 LIMIT 1`,
      [d10, companyCode, categoryCode]
    );
    return res.rows[0] || null;
  }

  async ensureExecutionRecord(input: {
    phone: string;
    companyCode: string;
    categoryCode: string;
    journeyId?: string | null;
    customerName?: string | null;
    amountInr?: number;
  }) {
    await this.ensureTables();
    const d10 = normalizePhone10(input.phone);
    if (d10.length < 10) return null;
    const id = `oex-${crypto.randomUUID().slice(0, 10)}`;
    const res = await pool.query(
      `INSERT INTO ai_outreach_executions (id, phone_key, company_code, category_code, journey_id, customer_name, amount_inr)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET
         customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), ai_outreach_executions.customer_name),
         amount_inr = GREATEST(ai_outreach_executions.amount_inr, EXCLUDED.amount_inr),
         updated_at = NOW()
       RETURNING *`,
      [id, d10, input.companyCode, input.categoryCode, input.journeyId || null, input.customerName || 'Customer', Number(input.amountInr || 0)]
    );
    return res.rows[0] || null;
  }

  async markCallDispatched(params: {
    phone: string;
    companyCode: string;
    categoryCode: string;
    callId?: string | null;
    status: 'DISPATCHED' | 'FAILED' | 'SKIPPED';
    error?: string | null;
  }) {
    await this.ensureTables();
    const d10 = normalizePhone10(params.phone);
    await pool.query(
      `UPDATE ai_outreach_executions
       SET call_id = COALESCE($4::varchar, call_id),
           call_status = $5::varchar,
           call_attempts = CASE WHEN $5::text = 'DISPATCHED' THEN ai_outreach_executions.call_attempts + 1 ELSE ai_outreach_executions.call_attempts END,
           last_error = COALESCE($6::text, last_error),
           call_dispatched_at = CASE WHEN $5::text = 'DISPATCHED' THEN NOW() ELSE call_dispatched_at END,
           updated_at = NOW()
       WHERE phone_key = $1 AND company_code = $2 AND category_code = $3`,
      [d10, params.companyCode, params.categoryCode, params.callId || null, params.status, params.error || null]
    );
  }

  async clearPhoneTestingHistory(phone: string) {
    await this.ensureTables();
    const d10 = normalizePhone10(phone);
    if (d10.length < 10) return;
    await Promise.all([
      pool.query(`DELETE FROM ai_outreach_executions WHERE phone_key = $1`, [d10]).catch(() => null),
      pool.query(`DELETE FROM ai_whatsapp_messages WHERE right(regexp_replace(phone_number, '\\D', '', 'g'), 10) = $1`, [d10]).catch(() => null),
      pool.query(`DELETE FROM ai_whatsapp_thread_states WHERE phone_key = $1`, [d10]).catch(() => null),
    ]);
  }

  async markWaCompleted(params: {
    phone: string;
    companyCode: string;
    categoryCode: string;
    waStatus: 'SENT' | 'SKIPPED_CONVERTED' | 'FAILED';
    waMessageId?: string | null;
    error?: string | null;
  }) {
    await this.ensureTables();
    const d10 = normalizePhone10(params.phone);
    await pool.query(
      `UPDATE ai_outreach_executions
       SET wa_status = $4::varchar,
           wa_message_id = COALESCE($5::varchar, wa_message_id),
           last_error = COALESCE($6::text, last_error),
           wa_dispatched_at = CASE WHEN $4::text = 'SENT' THEN NOW() ELSE wa_dispatched_at END,
           completed_at = NOW(),
           updated_at = NOW()
       WHERE phone_key = $1 AND company_code = $2 AND category_code = $3`,
      [d10, params.companyCode, params.categoryCode, params.waStatus, params.waMessageId || null, params.error || null]
    );
  }

  async listPendingWaFollowups() {
    await this.ensureTables();
    const res = await pool.query(
      `SELECT * FROM ai_outreach_executions
       WHERE wa_status = 'PENDING'
         AND completed_at IS NULL
         AND call_status IN ('DISPATCHED', 'FAILED', 'SKIPPED')
       ORDER BY created_at ASC
       LIMIT 20`
    );
    return res.rows;
  }
}

export const outreachGuardService = new OutreachGuardService();
