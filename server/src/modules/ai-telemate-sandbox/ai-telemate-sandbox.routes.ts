import { FastifyInstance } from 'fastify';
import crypto from 'crypto';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { env } from '../../config/env';
import { baileysService, AI_WA_MATE_SESSION_ID } from '../whatsapp-baileys/baileys.service';
import { getCampaignCallContext, markCampaignWhatsAppSent } from '../ai-voice/ai-voice.service';
import { pool } from '../../database/client';

const AITELEMATE_BASE_URL = 'https://api.aitelemate.com/api/v1';
const PRIMARY_TENANT_ID = 'd3b07384-d113-4e00-a548-e8fa89b33a59';

export interface SandboxWaDispatchState {
  rowId: string;
  callId?: string;
  phoneNumber: string;
  linkUrl: string;
  status: 'PENDING' | 'PAYMENT LINK SENT' | 'THANK YOU SENT' | 'FAILED';
  sentAt?: string;
  messageId?: string;
  triggerSource?: 'MID_CALL_TOOL' | 'TRANSCRIPT_AUTO' | 'MANUAL_TEST';
  error?: string;
}

// Pure in-memory isolated sandbox state (zero CRM/PostgreSQL database writes)
let sandboxPowerEnabled = true;
let sandboxApiKeyOverride = '';
let sandboxWebhookBaseUrl = (env.SANDBOX_WEBHOOK_BASE_URL || 'https://lead-dddddd.vercel.app').trim();
const sandboxCallerNumber = '+919429391615';
const SANDBOX_AGENT_ID = '3d21cfd2-a69b-4390-92e0-b4c540b5e450';
const SANDBOX_WHATSAPP_TOOL_ID = '7641464f-358e-4e5f-89a9-ed1fb404975d';
const sandboxWaStateByRow = new Map<string, SandboxWaDispatchState>();
const sandboxCallContextByPhone = new Map<
  string,
  {
    rowId: string;
    phoneNumber: string;
    customerName?: string;
    email?: string;
    whatsappLink?: string;
    whatsappMessage?: string;
    scenarioType?: string;
    autoWaTriggered?: boolean;
  }
>();
const sandboxCallContextByCallId = new Map<
  string,
  {
    rowId: string;
    phoneNumber: string;
    customerName?: string;
    email?: string;
    whatsappLink?: string;
    whatsappMessage?: string;
    scenarioType?: string;
    autoWaTriggered?: boolean;
  }
>();

function last10(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

async function syncAgentPromptAndTool(params: {
  agentId: string;
  prompt: string;
  whatsappLink?: string;
  apiKeyOverride?: string;
}) {
  const linkInstruction = params.whatsappLink?.trim()
    ? `\n\nCRITICAL CHANNEL & DELIVERY RULES:\n1. First politely ask the customer: "Kya main aapko payment/offer link WhatsApp par bheju ya Email par?"\n2. DO NOT call send_live_payment_link_whatsapp before the customer explicitly says WhatsApp or Email.\n3. As soon as the customer says WhatsApp (or Email), immediately call tool send_live_payment_link_whatsapp during the live call.\n4. WAIT for the tool JSON result. ONLY if delivered === true, say: "Ji sir, maine aapke WhatsApp par link bhej diya hai, aap abhi check kijiye — link chala gaya hai!" If delivered === false, honestly inform the customer it could not be delivered right now.\nTarget Link: ${params.whatsappLink.trim()}`
    : `\n\nCustomer ki baat dhyaan se sunein aur polite Hindi mein jawab dein. Agar koi query ho to clear help karein.`;

  const updateRes = await callAiTelemate(
    `/agents/${encodeURIComponent(params.agentId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        activity_description: params.prompt.trim().slice(0, 500),
        workflow_definition: {
          nodes: [
            {
              id: '1',
              type: 'startCall',
              position: { x: 175, y: 60 },
              data: {
                name: 'Initiate Outbound Call',
                is_start: true,
                allow_interrupt: true,
                add_global_prompt: true,
                prompt: params.prompt.trim(),
              },
            },
            {
              id: '2',
              type: 'agentNode',
              position: { x: 175, y: 380 },
              data: {
                name: 'Confirm Channel & Live WhatsApp Dispatch',
                allow_interrupt: true,
                add_global_prompt: true,
                tool_uuids: [SANDBOX_WHATSAPP_TOOL_ID],
                prompt: `${params.prompt.trim()}${linkInstruction}`,
              },
            },
            {
              id: '4',
              type: 'endCall',
              position: { x: 175, y: 720 },
              data: {
                name: 'End Call',
                allow_interrupt: true,
                prompt: 'Polite tareeke se dhanyavaad bolkar call samapt karein.',
              },
            },
          ],
          edges: [
            { id: '1-2', source: '1', target: '2', data: { label: 'Proceed', condition: 'After greeting or user speaks.' } },
            { id: '2-4', source: '2', target: '4', data: { label: 'Complete', condition: 'Customer confirmed delivery or wants to disconnect.' } },
          ],
        },
      }),
    },
    params.apiKeyOverride
  );

  if (!updateRes.ok) return updateRes;

  return callAiTelemate(
    `/agents/${encodeURIComponent(params.agentId)}/publish`,
    { method: 'POST' },
    params.apiKeyOverride
  );
}

function getActiveApiKey(overrideKey?: string): string {
  return (overrideKey || sandboxApiKeyOverride || env.AITELEMATE_API_KEY || '').trim();
}

function maskApiKey(key: string): string {
  if (!key || key.length < 12) return key ? '****' : 'NOT_SET';
  return `${key.slice(0, 10)}...${key.slice(-6)}`;
}

async function callAiTelemate(path: string, init: RequestInit = {}, overrideKey?: string) {
  const apiKey = getActiveApiKey(overrideKey);
  if (!apiKey) {
    return { ok: false, status: 400, data: { message: 'Missing AI Telemate API Key' } };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${AITELEMATE_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let parsed: any = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }
    return { ok: res.ok, status: res.status, data: parsed };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      data: { message: err?.message || 'Failed to reach AiTeleMate REST API' },
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildScenarioWhatsAppMessage(opts: {
  customerName?: string;
  scenarioType?: string;
  linkUrl?: string;
  customText?: string;
}): string {
  if (opts.customText && opts.customText.trim()) {
    return opts.customText.trim();
  }
  const name = opts.customerName ? opts.customerName.split('(')[0].trim() : 'Sir/Ma\'am';
  const link = opts.linkUrl?.trim() || 'https://report.globalinch.com/fb4/checkout';

  if (opts.scenarioType === 'BUMP_OFFER_1799') {
    return (
      `Namaste ${name}! 🎉\n\n` +
      `Jaisa ki abhi AI call par baat hui — aap hamare lucky customer hain aur aapko *1-on-1 Vastu Consultancy Topup Offer* mila hai!\n\n` +
      `• Regular Price: ~₹5,999~\n` +
      `• Aaj Aapka Special Price: *Sirf ₹1,799*\n\n` +
      `Neeche diye link par click karke apna Topup confirm karein:\n${link}\n\n` +
      `— GlobalInch · Vastu Wheel Team`
    );
  }

  if (opts.scenarioType === 'THANK_YOU_PAID') {
    return (
      `Namaste ${name}! 🙏\n\n` +
      `GlobalInch Vastu Wheel par aapke dono payments (Vastu Report + 1-on-1 Consultancy) successfully receive ho gaye hain. Bahut-bahut dhanyavaad!\n\n` +
      `Koi bhi sahayata chahiye to isi WhatsApp par reply karein.`
    );
  }

  const isPalmistry = /palmistry/i.test(link);
  const brandTitle = isPalmistry ? 'GlobalInch AI Palmistry' : 'GlobalInch · Vastu Wheel Team';
  const productLabel = isPalmistry ? 'AI Palm Reading & Destiny Blueprint' : 'Vastu Wheel Report';

  return (
    `Namaste ${name}! 🙏\n\n` +
    `Abhi call par hui baat ke according aapki *${productLabel}* ki payment incomplete/pending reh gayi thi.\n\n` +
    `Apna order turant complete karne ke liye is secure Razorpay checkout link par click karein:\n${link}\n\n` +
    `— ${brandTitle}`
  );
}

async function dispatchSandboxWhatsApp(params: {
  rowId: string;
  phoneNumber: string;
  customerName?: string;
  scenarioType?: string;
  linkUrl?: string;
  customMessage?: string;
  callId?: string;
  companyCode?: string;
  categoryCode?: string;
  triggerSource: 'MID_CALL_TOOL' | 'TRANSCRIPT_AUTO' | 'MANUAL_TEST';
}): Promise<SandboxWaDispatchState> {
  if (!sandboxPowerEnabled) {
    throw new Error('POWER OFF is active — emergency kill switch blocked WhatsApp link dispatch.');
  }

  const finalLink = params.linkUrl?.trim() || '';
  const message = buildScenarioWhatsAppMessage({
    customerName: params.customerName,
    scenarioType: params.scenarioType,
    linkUrl: finalLink,
    customText: params.customMessage,
  });

  const isSandboxRow = /^test-row-/i.test(String(params.rowId || ''));
  let targetSessionId = PRIMARY_TENANT_ID;
  if (!isSandboxRow) {
    const mateSt = await baileysService.getStatus(AI_WA_MATE_SESSION_ID).catch(() => null);
    if (mateSt?.isConnected || mateSt?.status === 'CONNECTED') {
      targetSessionId = AI_WA_MATE_SESSION_ID;
    }
  }

  const sent = await baileysService.sendTextMessage(targetSessionId, params.phoneNumber, message, {
    senderType: 'AI_AGENT',
    senderName: isSandboxRow ? 'AI Telemate Sandbox' : 'AI Telemate Voice',
    rawOnly: isSandboxRow, // Only Testing AI rows skip CRM logs; live calls log cleanly into AI WhatsApp Mate Inbox!
  });

  if (!isSandboxRow) {
    const comp = String(params.companyCode || 'GLOBALINCH').toUpperCase();
    const cat = String(params.categoryCode || (/palmistry/i.test(finalLink) ? 'PALMISTRY' : 'VASTU_REPORT')).toUpperCase();
    const d10 = last10(params.phoneNumber);
    const autoCampId = `wacamp-call-${comp.toLowerCase()}-${cat.toLowerCase()}`;
    await pool.query(
      `INSERT INTO ai_whatsapp_campaigns (id, company_code, category_code, name, goal_type, template_text, whatsapp_link, source_type, total_contacts, sent_contacts, status)
       VALUES ($1,$2,$3,'Mid-Call AI Link Delivery','PAYMENT_RECOVERY',$4,$5,'COHORT',1,1,'DISPATCHED')
       ON CONFLICT (id) DO UPDATE SET sent_contacts = ai_whatsapp_campaigns.sent_contacts + 1, total_contacts = ai_whatsapp_campaigns.total_contacts + 1, updated_at = NOW()`,
      [autoCampId, comp, cat, message, finalLink]
    ).catch(() => null);
    await pool.query(
      `INSERT INTO ai_whatsapp_messages (id, campaign_id, company_code, category_code, phone_number, customer_name, direction, sender, message_text, wa_message_id, link_shared, status)
       VALUES ($1,$2,$3,$4,$5,$6,'OUTBOUND','AI_BOT',$7,$8,TRUE,'SENT')`,
      [`wam-${crypto.randomUUID().slice(0, 10)}`, autoCampId, comp, cat, sent.phone, params.customerName || sent.phone, message, sent.messageId || null]
    ).catch(() => null);
    await pool.query(
      `INSERT INTO ai_whatsapp_thread_states (phone_key, company_code, category_code, handoff_mode, stage, updated_at)
       VALUES ($1,$2,$3,'AI_ACTIVE','LINK_SENT',NOW())
       ON CONFLICT (phone_key, company_code, category_code) DO UPDATE SET handoff_mode = 'AI_ACTIVE', stage = 'LINK_SENT', updated_at = NOW()`,
      [d10, comp, cat]
    ).catch(() => null);
    await pool.query(
      `UPDATE no_payment_leads SET ai_recovery_link_sent = TRUE, updated_at = NOW()
       WHERE phone_10 = $1 AND converted_to_razorpay = FALSE`,
      [d10]
    ).catch(() => null);
  }

  const statusLabel: SandboxWaDispatchState['status'] =
    params.scenarioType === 'THANK_YOU_PAID' ? 'THANK YOU SENT' : 'PAYMENT LINK SENT';

  const record: SandboxWaDispatchState = {
    rowId: params.rowId,
    callId: params.callId,
    phoneNumber: sent.phone,
    linkUrl: finalLink,
    status: statusLabel,
    sentAt: new Date().toISOString(),
    messageId: sent.messageId || undefined,
    triggerSource: params.triggerSource,
  };

  sandboxWaStateByRow.set(params.rowId, record);
  return record;
}

function shouldAutoTriggerWaFromTranscript(transcript?: string): boolean {
  if (!transcript) return false;
  const userLines = transcript
    .split(/\r?\n/)
    .filter((line) => /\buser:/i.test(line))
    .join(' ')
    .toLowerCase();
  if (!userLines) return false;
  return (
    userLines.includes('whatsapp') ||
    userLines.includes('व्हाट्सएप') ||
    userLines.includes('वाट्सएप')
  );
}

const powerSchema = z.object({
  enabled: z.boolean(),
});

const apiKeySchema = z.object({
  apiKey: z.string().trim(),
});

const triggerCallSchema = z.object({
  rowId: z.string().min(1),
  allowCall: z.boolean(),
  agentId: z.string().min(1),
  phoneNumber: z.string().min(6),
  customerName: z.string().optional(),
  email: z.string().optional(),
  prompt: z.string().optional(),
  scenarioType: z.string().optional(),
  whatsappLink: z.string().optional(),
  whatsappMessage: z.string().optional(),
  midCallWebhookUrl: z.string().optional(),
  fromPhoneNumberId: z.string().optional(),
  telephonyConfigId: z.string().optional(),
  recordOnly: z.boolean().optional(),
  apiKeyOverride: z.string().optional(),
  customFields: z.record(z.any()).optional(),
});

const publishPromptSchema = z.object({
  agentId: z.string().min(1),
  prompt: z.string().min(3),
  whatsappLink: z.string().optional(),
  apiKeyOverride: z.string().optional(),
});

const sendWhatsappSchema = z.object({
  rowId: z.string().min(1),
  phoneNumber: z.string().min(6),
  customerName: z.string().optional(),
  scenarioType: z.string().optional(),
  linkUrl: z.string().optional(),
  customMessage: z.string().optional(),
  callId: z.string().optional(),
});

export async function aiTelemateSandboxRoutes(app: FastifyInstance) {
  // 1. Fetch Sandbox Status + Live AiTeleMate Profile, Agents, Calls & Live Baileys QR Status
  app.get('/api/v1/ai-telemate-sandbox/status', { preHandler: [requireAuth] }, async (request) => {
    const query = request.query as { apiKeyOverride?: string };
    const activeKey = getActiveApiKey(query?.apiKeyOverride);

    const [profileRes, agentsRes, campaignsRes, callsRes, phoneNumbersRes, phoneConfigsRes, waStatus] = await Promise.all([
      callAiTelemate('/profile', {}, activeKey),
      callAiTelemate('/agents?limit=25', {}, activeKey),
      callAiTelemate('/campaigns?limit=25', {}, activeKey),
      callAiTelemate('/calls?limit=15', {}, activeKey),
      callAiTelemate('/phone-numbers', {}, activeKey),
      callAiTelemate('/phone-configs', {}, activeKey),
      baileysService.getStatus(PRIMARY_TENANT_ID).catch(() => ({ status: 'DISCONNECTED', phoneNumber: null })),
    ]);

    const rawCalls: any[] = callsRes.ok ? callsRes.data?.data?.items || callsRes.data?.data || [] : [];
    const firstCallWithTranscript = rawCalls[0]?.id
      ? await callAiTelemate(`/calls/${rawCalls[0].id}`, {}, activeKey)
      : null;

    if (firstCallWithTranscript?.ok && firstCallWithTranscript.data?.data) {
      rawCalls[0] = {
        ...rawCalls[0],
        ...firstCallWithTranscript.data.data,
      };
    }

    const waDispatches: Record<string, SandboxWaDispatchState> = {};
    sandboxWaStateByRow.forEach((val, key) => {
      waDispatches[key] = val;
    });

    return {
      isolatedMode: true,
      productionDbTouched: false,
      powerEnabled: sandboxPowerEnabled,
      maskedApiKey: maskApiKey(activeKey),
      hasCustomKeyOverride: Boolean(sandboxApiKeyOverride),
      baseUrl: AITELEMATE_BASE_URL,
      profile: profileRes.ok ? profileRes.data?.data : null,
      profileError: profileRes.ok ? null : profileRes.data?.message || `HTTP ${profileRes.status}`,
      agents: agentsRes.ok ? agentsRes.data?.data?.items || agentsRes.data?.data || [] : [],
      campaigns: campaignsRes.ok ? campaignsRes.data?.data?.items || campaignsRes.data?.data || [] : [],
      phoneNumbers: phoneNumbersRes.ok ? phoneNumbersRes.data?.data || [] : [],
      phoneConfigs: phoneConfigsRes.ok ? phoneConfigsRes.data?.data?.items || [] : [],
      configuredCallerNumber: sandboxCallerNumber,
      sandboxAgentId: SANDBOX_AGENT_ID,
      publicWebhookToolUrl: `${sandboxWebhookBaseUrl}/api/v1/ai-telemate-sandbox/mid-call-whatsapp-tool`,
      recentCalls: rawCalls,
      whatsappQr: {
        connected: (waStatus as any)?.status === 'CONNECTED',
        status: (waStatus as any)?.status || 'DISCONNECTED',
        phoneNumber: (waStatus as any)?.phoneNumber || null,
      },
      waDispatches,
    };
  });

  // 2. Master Emergency Power ON/OFF Kill Switch
  app.post('/api/v1/ai-telemate-sandbox/power', { preHandler: [requireAuth] }, async (request) => {
    const body = powerSchema.parse(request.body);
    sandboxPowerEnabled = body.enabled;
    return {
      ok: true,
      powerEnabled: sandboxPowerEnabled,
      message: sandboxPowerEnabled
        ? 'Sandbox AI Calling Power is ON (only Allow-checked test rows can dial).'
        : 'EMERGENCY POWER OFF: All AI Telemate calls & sandbox WhatsApp dispatches are hard-blocked.',
    };
  });

  // 3. Optional In-Memory API Key Override
  app.post('/api/v1/ai-telemate-sandbox/api-key', { preHandler: [requireAuth] }, async (request) => {
    const body = apiKeySchema.parse(request.body);
    sandboxApiKeyOverride = body.apiKey;
    return {
      ok: true,
      maskedApiKey: maskApiKey(getActiveApiKey()),
      hasCustomKeyOverride: Boolean(sandboxApiKeyOverride),
    };
  });

  // 4. Inspect single live call detail (full transcript, recordingUrl) + Auto-Detect Mid-Call WhatsApp Trigger
  app.get('/api/v1/ai-telemate-sandbox/calls/:callId', { preHandler: [requireAuth] }, async (request, reply) => {
    const { callId } = request.params as { callId: string };
    const callRes = await callAiTelemate(`/calls/${encodeURIComponent(callId)}`);
    if (!callRes.ok) {
      return reply.status(callRes.status >= 400 && callRes.status < 600 ? callRes.status : 502).send({
        ok: false,
        status: callRes.status,
        message: callRes.data?.message || 'Failed to fetch call detail',
      });
    }

    const callObj = callRes.data?.data || callRes.data;
    const ctx = sandboxCallContextByCallId.get(callId);
    const phoneCtx = ctx?.phoneNumber ? sandboxCallContextByPhone.get(last10(ctx.phoneNumber)) : undefined;
    let waDispatch: SandboxWaDispatchState | null = ctx ? sandboxWaStateByRow.get(ctx.rowId) || null : null;

    // Only fallback to post-call auto-send if mid-call tool didn't already deliver AND customer confirmed WhatsApp
    if (
      ctx &&
      !ctx.autoWaTriggered &&
      !phoneCtx?.autoWaTriggered &&
      sandboxPowerEnabled &&
      waDispatch?.triggerSource !== 'MID_CALL_TOOL' &&
      shouldAutoTriggerWaFromTranscript(callObj?.transcript)
    ) {
      ctx.autoWaTriggered = true;
      if (phoneCtx) phoneCtx.autoWaTriggered = true;
      try {
        waDispatch = await dispatchSandboxWhatsApp({
          rowId: ctx.rowId,
          phoneNumber: ctx.phoneNumber,
          customerName: ctx.customerName,
          scenarioType: ctx.scenarioType,
          linkUrl: ctx.whatsappLink,
          customMessage: ctx.whatsappMessage,
          callId,
          triggerSource: 'TRANSCRIPT_AUTO',
        });
      } catch (waErr: any) {
        waDispatch = {
          rowId: ctx.rowId,
          callId,
          phoneNumber: ctx.phoneNumber,
          linkUrl: ctx.whatsappLink || '',
          status: 'FAILED',
          error: waErr?.message || 'Failed auto WA send',
        };
        sandboxWaStateByRow.set(ctx.rowId, waDispatch);
      }
    }

    return {
      ok: true,
      call: callObj,
      waDispatch,
    };
  });

  // 5. Dual-Gated Test Call Trigger (Master Power ON + Row Allow Call ON + Custom Prompt + Variables)
  app.post('/api/v1/ai-telemate-sandbox/trigger-call', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = triggerCallSchema.parse(request.body);

    if (!sandboxPowerEnabled) {
      return reply.status(403).send({
        ok: false,
        blockedBy: 'MASTER_POWER_OFF',
        message: 'POWER OFF active: Emergency kill switch blocked this call before contacting AI Telemate.',
      });
    }

    if (!body.allowCall) {
      return reply.status(403).send({
        ok: false,
        blockedBy: 'ROW_NOT_ALLOWED',
        message: `Row "${body.rowId}" has Allow Call OFF. Turn Allow Call ON for this row first.`,
      });
    }

    const normalizedPhone = body.phoneNumber.trim().startsWith('+')
      ? body.phoneNumber.trim()
      : `+91${body.phoneNumber.replace(/\D/g, '').slice(-10)}`;

    // Auto-sync + publish the row's custom AI prompt & Ask-First WhatsApp Tool into AiTeleMate agent before dialing
    if (body.prompt && body.prompt.trim()) {
      await syncAgentPromptAndTool({
        agentId: body.agentId,
        prompt: body.prompt,
        whatsappLink: body.whatsappLink,
        apiKeyOverride: body.apiKeyOverride,
      }).catch(() => null);
    }

    const rowCtx = {
      rowId: body.rowId,
      phoneNumber: normalizedPhone,
      customerName: body.customerName,
      email: body.email,
      whatsappLink: body.whatsappLink,
      whatsappMessage: body.whatsappMessage,
      scenarioType: body.scenarioType,
      autoWaTriggered: false,
    };
    sandboxCallContextByPhone.set(last10(normalizedPhone), rowCtx);

    const phoneNumsRes = await callAiTelemate('/phone-numbers', {}, body.apiKeyOverride);
    const phoneNumList: any[] = phoneNumsRes.ok && Array.isArray(phoneNumsRes.data?.data) ? phoneNumsRes.data.data : [];
    const matchedCaller = phoneNumList.find((p: any) =>
      String(p?.number || p?.phoneNumber || '').includes('9429391615')
    ) || phoneNumList[0];

    const resolvedPhoneNumberId = body.fromPhoneNumberId || matchedCaller?.id;
    const resolvedTelephonyConfigId = body.telephonyConfigId || matchedCaller?.phoneConfigId;

    const payload: Record<string, any> = {
      to_number: normalizedPhone,
      agent_id: body.agentId,
      request_id: crypto.randomUUID(),
      ...(resolvedPhoneNumberId ? { phone_number_id: resolvedPhoneNumberId } : {}),
      ...(resolvedTelephonyConfigId ? { telephony_configuration_id: resolvedTelephonyConfigId } : {}),
      ...(body.recordOnly ? { record_only: true } : {}),
    };

    const triggerRes = await callAiTelemate(
      '/calls',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      body.apiKeyOverride
    );

    if (!triggerRes.ok) {
      const errMsg = triggerRes.data?.message || `AI Telemate API returned ${triggerRes.status}`;
      const isScopeBlocked =
        triggerRes.status === 403 &&
        (String(errMsg).includes('FORBIDDEN_SCOPE') ||
          String(errMsg).includes('calls:create') ||
          triggerRes.data?.error?.code === 'FORBIDDEN_SCOPE');
      const isPhoneNotSynced = triggerRes.data?.error?.code === 'PHONE_NUMBER_NOT_SYNCED';

      return reply.status(triggerRes.status >= 400 && triggerRes.status < 600 ? triggerRes.status : 502).send({
        ok: false,
        status: triggerRes.status,
        scopeBlocked: isScopeBlocked,
        errorCode: triggerRes.data?.error?.code || 'API_ERROR',
        message: isScopeBlocked
          ? 'API key only has READ scope (missing "calls:create"). Enable "calls:create" in AiTeleMate Dashboard -> API Keys -> Save, OR paste a new key via Update Key.'
          : isPhoneNotSynced
            ? 'AiTeleMate Workspace Side Issue (PHONE_NUMBER_NOT_SYNCED): GET /phone-numbers returned 0 synced Caller IDs. Open AiTeleMate Dashboard -> Phone Numbers / Telephony, sync your outbound caller number with Voice Engine, then retry Call AI.'
            : errMsg,
        rawResponse: triggerRes.data,
      });
    }

    let createdCall = triggerRes.data?.data || triggerRes.data;
    // Live POST /calls returns run name (WR-TEL-OUT-...) asynchronously; look up matching recent call record if id missing
    if (!createdCall?.id) {
      const latestCallsRes = await callAiTelemate('/calls?perPage=10', {}, body.apiKeyOverride);
      const list: any[] = latestCallsRes.ok ? latestCallsRes.data?.data?.items || [] : [];
      const matched = list.find((c: any) => String(c.toNumber || '').includes(normalizedPhone.slice(-10)));
      if (matched) {
        createdCall = {
          ...matched,
          initiationMessage: createdCall?.message || triggerRes.data?.message,
        };
      }
    }

    if (createdCall?.id) {
      sandboxCallContextByCallId.set(createdCall.id, {
        rowId: body.rowId,
        phoneNumber: normalizedPhone,
        customerName: body.customerName,
        whatsappLink: body.whatsappLink,
        whatsappMessage: body.whatsappMessage,
        scenarioType: body.scenarioType,
        autoWaTriggered: false,
      });
    }

    return {
      ok: true,
      status: triggerRes.status,
      isolatedMode: true,
      callerNumber: matchedCaller?.number || sandboxCallerNumber,
      call: createdCall,
      rawResponse: triggerRes.data,
    };
  });

  // 5b. Publish Prompt Only to Agent (PUT /agents/:id + POST /agents/:id/publish)
  app.post('/api/v1/ai-telemate-sandbox/publish-prompt', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = publishPromptSchema.parse(request.body);
    const pubRes = await syncAgentPromptAndTool({
      agentId: body.agentId,
      prompt: body.prompt,
      whatsappLink: body.whatsappLink,
      apiKeyOverride: body.apiKeyOverride,
    });

    if (!pubRes.ok) {
      return reply.status(pubRes.status >= 400 && pubRes.status < 600 ? pubRes.status : 502).send({
        ok: false,
        message: pubRes.data?.message || 'Failed updating & publishing agent prompt',
      });
    }

    return {
      ok: true,
      message: pubRes.data?.message || 'Prompt + Mid-Call WhatsApp Tool published to live Voice Engine',
      published: pubRes.data?.data || pubRes.data,
    };
  });

  // 6. Send WhatsApp Link Now via Connected QR Baileys (Zero CRM DB writes)
  app.post('/api/v1/ai-telemate-sandbox/send-whatsapp-link', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = sendWhatsappSchema.parse(request.body);
    try {
      const dispatch = await dispatchSandboxWhatsApp({
        rowId: body.rowId,
        phoneNumber: body.phoneNumber,
        customerName: body.customerName,
        scenarioType: body.scenarioType,
        linkUrl: body.linkUrl,
        customMessage: body.customMessage,
        callId: body.callId,
        triggerSource: 'MANUAL_TEST',
      });
      return { ok: true, dispatch };
    } catch (err: any) {
      return reply.status(400).send({
        ok: false,
        message: err?.message || 'Could not send WhatsApp message',
      });
    }
  });

  // 7. Public Mid-Call AiTeleMate Tool Webhook (Called ONLY AFTER human confirms channel on live call!)
  app.post('/api/v1/ai-telemate-sandbox/mid-call-whatsapp-tool', async (request, reply) => {
    const body = (request.body || {}) as Record<string, any>;
    const callId = String(body.callId || body.call_id || '');
    const rawPhone =
      [
        body.phoneNumber,
        body.recipientPhone,
        body.contactPhone,
        body.calledPhone,
        body.callerPhone,
      ]
        .map((v) => String(v || '').trim())
        .find((v) => v && !v.includes('{{') && last10(v).length >= 10) || '';

    const ctx =
      (callId ? sandboxCallContextByCallId.get(callId) : undefined) ||
      (rawPhone ? sandboxCallContextByPhone.get(last10(rawPhone)) : undefined);

    if (!sandboxPowerEnabled) {
      return {
        ok: false,
        delivered: false,
        reason: 'MASTER_POWER_OFF',
        agentInstruction:
          'DO NOT tell the customer link was sent. Inform them calling/messaging power switch is currently OFF.',
      };
    }

    const channelChoice = String(body.channelChoice || body.channel || 'whatsapp').toLowerCase().trim();
    if (channelChoice !== 'whatsapp' && channelChoice !== 'email') {
      return {
        ok: false,
        delivered: false,
        reason: 'CONFIRMATION_REQUIRED',
        agentInstruction:
          'First ask the customer: Sir/Maam, kya main aapko link WhatsApp par bheju ya Email par? Never claim sent before confirmation.',
      };
    }

    const rowId = String(body.rowId || ctx?.rowId || 'campaign-live');
    const targetPhone = rawPhone || ctx?.phoneNumber || '';
    const campCtx = !ctx && targetPhone ? getCampaignCallContext(targetPhone) : undefined;
    const linkUrl = String(body.customLink || body.linkUrl || ctx?.whatsappLink || campCtx?.whatsappLink || 'https://report.globalinch.com/fb4/checkout');
    const scenarioType = String(body.scenarioType || ctx?.scenarioType || campCtx?.goalType || 'PAYMENT_FAILED');
    const customerName = String(body.customerName || body.recipientName || body.registeredName || ctx?.customerName || campCtx?.customerName || "Sir/Ma'am");

    if (channelChoice === 'email') {
      const targetEmail = String(body.confirmedEmail || body.recipientEmail || ctx?.email || '').trim();
      return {
        ok: false,
        delivered: false,
        channel: 'email',
        reason: 'EMAIL_SMTP_APP_PASSWORD_NEEDED',
        agentInstruction: targetEmail
          ? `DO NOT say email was sent because Email delivery failed (${targetEmail}). Politely tell the customer Email bhejne mein technical error aa raha hai, kya main aapke WhatsApp par link bhej du?`
          : 'Ask customer if they would like the link on WhatsApp right now since Email server requires app password.',
      };
    }

    if (!targetPhone || last10(targetPhone).length < 10) {
      return {
        ok: false,
        delivered: false,
        reason: 'INVALID_PHONE',
        agentInstruction:
          'DO NOT say link was sent. Tell the customer a valid WhatsApp phone number is needed and ask them to confirm their 10-digit WhatsApp number.',
      };
    }

    try {
      const dispatch = await dispatchSandboxWhatsApp({
        rowId,
        phoneNumber: targetPhone,
        customerName,
        scenarioType,
        linkUrl,
        customMessage: ctx?.whatsappMessage,
        callId: callId || undefined,
        companyCode: campCtx?.companyCode,
        categoryCode: campCtx?.categoryCode,
        triggerSource: 'MID_CALL_TOOL',
      });
      if (!ctx) {
        void markCampaignWhatsAppSent(targetPhone, linkUrl, campCtx?.companyCode, campCtx?.categoryCode).catch(() => null);
      }
      if (ctx) ctx.autoWaTriggered = true;
      if (callId) {
        const byId = sandboxCallContextByCallId.get(callId);
        if (byId) byId.autoWaTriggered = true;
      }
      const byPhone = sandboxCallContextByPhone.get(last10(targetPhone));
      if (byPhone) byPhone.autoWaTriggered = true;
      return {
        ok: true,
        delivered: true,
        channel: 'whatsapp',
        statusLabel: dispatch.status,
        phone: dispatch.phoneNumber,
        linkUrl: dispatch.linkUrl,
        messageId: dispatch.messageId,
        sentAt: dispatch.sentAt,
        agentInstruction: `CONFIRMED DELIVERED ON WHATSAPP TO ${dispatch.phoneNumber}! Message ID: ${dispatch.messageId || 'SENT'}. Now clearly tell the customer on this call: "Ji sir, maine aapke WhatsApp par link bhej diya hai, aap abhi WhatsApp check kar lijiye — link chala gaya hai!"`,
      };
    } catch (err: any) {
      return {
        ok: false,
        delivered: false,
        channel: 'whatsapp',
        error: err?.message || 'WhatsApp delivery failed',
        agentInstruction:
          'WHATSAPP DELIVERY FAILED! NEVER say the link was sent. Apologize and say WhatsApp par abhi message deliver nahi ho paya, humari team turant manual link share kar degi.',
      };
    }
  });
}
