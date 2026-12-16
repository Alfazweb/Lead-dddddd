import { eq } from 'drizzle-orm';
import { db } from '../database/client';
import { backgroundJobs, automationWorkflows } from '../database/schema/index';
import { metaAdsService } from '../modules/meta-ads/meta-ads.service';
import { baileysService } from '../modules/whatsapp-baileys/baileys.service';
import { automationService } from '../modules/automation/automation.service';
import { aiWhatsappService } from '../modules/ai-whatsapp/ai-whatsapp.service';
import { noPaymentLeadsService } from '../modules/no-payment-leads/no-payment-leads.service';
import { env } from '../config/env';

const PRIMARY_TENANT_ID = 'd3b07384-d113-4e00-a548-e8fa89b33a59';

export class BackgroundScheduler {
  private timer: NodeJS.Timeout | null = null;
  private isProcessing: boolean = false;
  private lastRunTime: number = 0;
  private lastPostCallCheck: number = 0;
  private lastAutomationCheck: number = 0;
  private cronMinuteCache = new Map<string, string>();

  /**
   * Determine whether current time in Asia/Kolkata is active hours (8am - 11pm)
   */
  private isActiveHoursIST(): boolean {
    const kolkataTime = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const hour = kolkataTime.getHours();
    return hour >= 8 && hour < 23;
  }

  /**
   * Get sync interval in milliseconds
   * 15 minutes in active hours, 60 minutes overnight
   */
  private getRequiredIntervalMs(): number {
    return this.isActiveHoursIST() ? 15 * 60 * 1000 : 60 * 60 * 1000;
  }

  /**
   * Execute scheduled background jobs
   */
  async runScheduledTasks(): Promise<void> {
    if (this.isProcessing) {
      console.log('[Scheduler] Task execution already in progress, skipping tick.');
      return;
    }

    const now = Date.now();
    const intervalMs = this.getRequiredIntervalMs();

    // Evaluate Automation Hub WhatsApp schedules every 30s
    if (now - this.lastAutomationCheck >= 30_000) {
      this.lastAutomationCheck = now;
      await this.runScheduledAutomationsIST().catch((e) =>
        console.warn('[Scheduler Automation Tick]:', e?.message || e)
      );
    }

    // Check post-call unconverted live rows & No-Payment pipeline every 5s for instant 1s+ responsiveness
    if (now - this.lastPostCallCheck >= 5_000) {
      this.lastPostCallCheck = now;
      await aiWhatsappService.processPendingPostCallFollowups().catch((e) =>
        console.warn('[Scheduler Post-Call WA Followup]:', e?.message || e)
      );
      await noPaymentLeadsService.processDueNoPaymentPipeline().catch((e) =>
        console.warn('[Scheduler No-Payment Pipeline]:', e?.message || e)
      );
    }

    if (!env.META_SYSTEM_USER_ACCESS_TOKEN) {
      return;
    }

    if (now - this.lastRunTime < intervalMs) {
      // Not yet time for next periodic run
      return;
    }

    this.isProcessing = true;
    this.lastRunTime = now;

    // Distributed lock attempt
    const [job] = await db
      .insert(backgroundJobs)
      .values({
        jobType: 'META_REALTIME_SYNC',
        status: 'PROCESSING',
        lockedAt: new Date(),
        attempts: 1,
      })
      .returning();

    try {
      console.log(`[Scheduler] Starting scheduled Meta Realtime sync (Active Hours: ${this.isActiveHoursIST()})...`);
      const result = await metaAdsService.syncRealtimeIntraday();
      console.log(`[Scheduler] Meta Realtime sync succeeded: ${result.fetched} fetched, ${result.updated} updated.`);

      if (job) {
        await db
          .update(backgroundJobs)
          .set({
            status: 'COMPLETED',
            completedAt: new Date(),
            payload: result as any,
          })
          .where(eq(backgroundJobs.id, job.id));
      }
    } catch (err: any) {
      console.error('[Scheduler] Error during scheduled Meta sync:', err.message);
      if (job) {
        await db
          .update(backgroundJobs)
          .set({
            status: 'FAILED',
            errorDetails: err.message,
            completedAt: new Date(),
          })
          .where(eq(backgroundJobs.id, job.id));
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private parseTimeTo24h(timeLabel: string): { hour: number; minute: number } {
    const m = String(timeLabel || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!m) return { hour: 9, minute: 0 };
    let hour = parseInt(m[1], 10);
    const minute = parseInt(m[2], 10);
    const ampm = (m[3] || '').toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return { hour, minute };
  }

  async runScheduledAutomationsIST(): Promise<void> {
      const istDate = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const curHour = istDate.getHours();
      const curMinute = istDate.getMinutes();
      const todayStr = `${istDate.getFullYear()}-${String(istDate.getMonth() + 1).padStart(2, '0')}-${String(istDate.getDate()).padStart(2, '0')}`;
      const minuteStamp = `${todayStr} ${String(curHour).padStart(2, '0')}:${String(curMinute).padStart(2, '0')}`;
      const weekdayName = istDate.toLocaleDateString('en-US', { weekday: 'long' });

    const wfs = await db
      .select()
      .from(automationWorkflows)
      .where(eq(automationWorkflows.tenantId, PRIMARY_TENANT_ID));

    for (const wf of wfs) {
      if (wf.status !== 'ACTIVE' || wf.triggerType !== 'SCHEDULED') continue;

      const tc: any = wf.triggerConditions || {};
      const actions: any[] = Array.isArray(wf.actions) ? wf.actions : [];
      const cfg: any =
        actions.find((a) => a?.parameters?.studioConfig)?.parameters?.studioConfig ||
        tc?.studioConfig ||
        {};

      if (cfg.expiryMode === 'UNTIL_DATE' && cfg.expiryDate && todayStr > String(cfg.expiryDate)) {
        await db.update(automationWorkflows).set({ status: 'PAUSED', updatedAt: new Date() }).where(eq(automationWorkflows.id, wf.id));
        continue;
      }

      if (this.cronMinuteCache.get(wf.id) === minuteStamp) continue;

      if (!cfg?.channels?.whatsappDigest && !cfg?.channels?.emailHtml) continue;

      const customRules: any[] = Array.isArray(cfg.customSchedules) ? cfg.customSchedules : [];
      const cadenceMode = String(cfg.cadenceMode || 'RECURRING');
      if (cadenceMode === 'CUSTOM_DATE') {
        if (cfg.exactDate !== todayStr) continue;
        const { hour, minute } = this.parseTimeTo24h(cfg.exactTime || '09:00 AM IST');
        if (curHour === hour && curMinute === minute) {
          this.cronMinuteCache.set(wf.id, minuteStamp);
          try {
            console.log(`[Scheduler] Triggering custom date dispatch for "${wf.name}" at ${minuteStamp} IST`);
            await automationService.dispatchWorkflowChannels(PRIMARY_TENANT_ID, wf.id, 'scheduler@cron');
          } catch (err: any) {
            console.warn(`[Scheduler] Automation "${wf.name}" skipped: ${err?.message}`);
          }
        }
      } else if (customRules.length > 0 && (Array.isArray(cfg.frequencies) && cfg.frequencies.includes('CUSTOM'))) {
        const matchedRule = customRules.find((r) => {
          const dNum = Number(r?.days || 1);
          const dayMatch = dNum <= 1 || !Array.isArray(r?.weekdays) || r.weekdays.length === 0 || r.weekdays.includes(weekdayName);
          if (!dayMatch) return false;
          const { hour, minute } = this.parseTimeTo24h(r?.timeIst || cfg.dailyTime || '09:00 AM IST');
          return curHour === hour && curMinute === minute;
        });
        if (matchedRule) {
          this.cronMinuteCache.set(wf.id, minuteStamp);
          try {
            console.log(`[Scheduler] Triggering custom schedule (${matchedRule.days}d @ ${matchedRule.timeIst}) for "${wf.name}"`);
            await automationService.dispatchWorkflowChannels(PRIMARY_TENANT_ID, wf.id, 'scheduler@cron');
          } catch (err: any) {
            console.warn(`[Scheduler] Automation "${wf.name}" skipped: ${err?.message}`);
          }
        }
      } else {
        const freqs: string[] = Array.isArray(cfg.frequencies) ? cfg.frequencies : ['DAILY'];
        const dayOfMonth = istDate.getDate();
        const matchesDay =
          freqs.includes('DAILY') ||
          (freqs.includes('WEEKLY') && Array.isArray(cfg.weeklyDays) && cfg.weeklyDays.includes(weekdayName)) ||
          (freqs.includes('MONTHLY') && dayOfMonth === (Number(cfg.monthlyDay) || 1)) ||
          (freqs.includes('BI_MONTHLY') && dayOfMonth === 1 && (istDate.getMonth() + 1) % 2 === 1);
        if (!matchesDay) continue;

        const { hour, minute } = this.parseTimeTo24h(cfg.dailyTime || '09:00 AM IST');
        if (curHour === hour && curMinute === minute) {
          this.cronMinuteCache.set(wf.id, minuteStamp);
          try {
            console.log(`[Scheduler] Triggering scheduled dispatch for "${wf.name}" at ${minuteStamp} IST`);
            await automationService.dispatchWorkflowChannels(PRIMARY_TENANT_ID, wf.id, 'scheduler@cron');
          } catch (err: any) {
            console.warn(`[Scheduler] Automation "${wf.name}" skipped: ${err?.message}`);
          }
        }
      }
    }
  }

  /**
   * Start scheduler loop (5s tick for low-latency AI calls & post-call WhatsApp triggers)
   */
  start(): void {
    if (this.timer) return;
    console.log('[Scheduler] Background job scheduler initialized.');
    this.timer = setInterval(() => {
      this.runScheduledTasks().catch((err) => console.error('[Scheduler Uncaught]', err));
    }, 5000);
  }

  /**
   * Stop scheduler loop
   */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const backgroundScheduler = new BackgroundScheduler();
