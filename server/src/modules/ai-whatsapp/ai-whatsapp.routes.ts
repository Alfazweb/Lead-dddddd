import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { aiWhatsappService } from './ai-whatsapp.service';
import { outreachGuardService } from './outreach-guard.service';

const agentSchema = z.object({
  id: z.string().optional(),
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  name: z.string().min(2),
  useCase: z.string().optional(),
  personaPrompt: z.string().min(5),
  openingTemplate: z.string().min(5),
  checkoutLink: z.string().optional(),
  thankYouTemplate: z.string().optional(),
  language: z.string().optional(),
  autoReplyEnabled: z.boolean().optional(),
});

const accountSchema = z.object({
  id: z.string().optional(),
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  label: z.string().min(2),
  channelType: z.enum(['QR', 'META_WABA']),
  phoneNumber: z.string().optional(),
  wabaPhoneNumberId: z.string().optional(),
  wabaBusinessAccountId: z.string().optional(),
  wabaAccessToken: z.string().optional(),
  defaultAgentId: z.string().optional(),
  liveAutoReplyEnabled: z.boolean().optional(),
  campaignAiReplyEnabled: z.boolean().optional(),
  thankYouEnabled: z.boolean().optional(),
  dailyLimit: z.number().optional(),
  isDefault: z.boolean().optional(),
});

const knowledgeSchema = z.object({
  id: z.string().optional(),
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  category: z.string().min(2),
  title: z.string().min(2),
  content: z.string().min(4),
  isActive: z.boolean().optional(),
});

const ruleSchema = z.object({
  id: z.string().optional(),
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  name: z.string().min(2),
  triggerType: z.string().min(2),
  triggerKeywords: z.string().optional(),
  actionType: z.string().min(2),
  actionTemplate: z.string().optional(),
  priority: z.number().optional(),
  isActive: z.boolean().optional(),
});

const campaignSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  name: z.string().min(2),
  goalType: z.string().optional(),
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  accountId: z.string().optional(),
  templateText: z.string().optional(),
  whatsappLink: z.string().optional(),
  sourceType: z.enum(['COHORT', 'UPLOAD']),
  targetFilters: z.record(z.any()).optional(),
  selectedPhones: z.array(z.string()).optional(),
  contacts: z
    .array(
      z.object({
        name: z.string().optional(),
        phone: z.string().min(6),
        amountInr: z.number().optional(),
      })
    )
    .optional(),
  mode: z.enum(['LAUNCH_NOW', 'DRAFT']).optional(),
  confirmedSend: z.boolean().optional(),
});

export async function aiWhatsappRoutes(app: FastifyInstance) {
  app.get('/api/v1/ai-whatsapp/overview', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string; startDate?: string; endDate?: string };
    return reply.send({
      data: await aiWhatsappService.getOverview(q.companyCode, q.categoryCode, q.startDate, q.endDate),
    });
  });

  // Dedicated Customer WhatsApp QR (AI WhatsApp Mate)
  app.get('/api/v1/ai-whatsapp/qr/status', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ success: true, data: await aiWhatsappService.getLiveQrStatus() });
  });

  app.post('/api/v1/ai-whatsapp/qr/connect', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ success: true, data: await aiWhatsappService.connectQrSession() });
  });

  app.post('/api/v1/ai-whatsapp/qr/disconnect', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ success: true, data: await aiWhatsappService.disconnectQrSession() });
  });

  // Outreach Safety Wall & Allowed Numbers
  app.get('/api/v1/ai-whatsapp/outreach-wall', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ data: await outreachGuardService.getStatusWithExecutions() });
  });

  app.post('/api/v1/ai-whatsapp/outreach-wall', { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body || {}) as {
      wallEnabled?: boolean;
      strictAllowlistOnly?: boolean;
      autoCallNewRows?: boolean;
      autoWaAfterCall?: boolean;
      callDelayMinutes?: number;
      callDelaySeconds?: number;
      waDelayMinutes?: number;
      allowedPhones?: string[] | string;
      lockCurrentDataNow?: boolean;
    };
    const config = await outreachGuardService.updateConfig(body);
    return reply.send({ ok: true, data: config });
  });

  app.post('/api/v1/ai-whatsapp/outreach-wall/lock-now', { preHandler: [requireAuth] }, async (_req, reply) => {
    const config = await outreachGuardService.updateConfig({ wallEnabled: true, lockCurrentDataNow: true });
    return reply.send({ ok: true, data: config });
  });

  app.post('/api/v1/ai-whatsapp/outreach-wall/trigger-live-row', { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body || {}) as {
      phone?: string;
      customerName?: string;
      amountInr?: number;
      companyCode?: string;
      categoryCode?: string;
    };
    if (!body.phone || String(body.phone).replace(/\D/g, '').length < 10) {
      return reply.status(400).send({ ok: false, error: 'Valid 10-digit phone number is required' });
    }
    const res = await aiWhatsappService.triggerNewLiveRowWorkflow({
      phone: body.phone,
      customerName: body.customerName,
      amountInr: body.amountInr,
      companyCode: body.companyCode,
      categoryCode: body.categoryCode,
      rowTimestamp: new Date(),
    });
    return reply.status(res.ok ? 200 : 403).send(res);
  });

  // WhatsApp Accounts (QR + Meta Business API)
  app.get('/api/v1/ai-whatsapp/accounts', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.listAccounts(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/accounts', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = accountSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid WhatsApp account payload' });
    return reply.send(await aiWhatsappService.saveAccount(parsed.data));
  });

  app.delete('/api/v1/ai-whatsapp/accounts/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiWhatsappService.deleteAccount(id));
  });

  // Agents
  app.get('/api/v1/ai-whatsapp/agents', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.listAgents(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/agents', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = agentSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid WhatsApp agent payload' });
    return reply.send(await aiWhatsappService.saveAgent(parsed.data));
  });

  app.delete('/api/v1/ai-whatsapp/agents/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiWhatsappService.deleteAgent(id));
  });

  // Knowledge Base
  app.get('/api/v1/ai-whatsapp/knowledge', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.listKnowledge(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/knowledge', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = knowledgeSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid knowledge entry payload' });
    return reply.send(await aiWhatsappService.saveKnowledge(parsed.data));
  });

  app.delete('/api/v1/ai-whatsapp/knowledge/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiWhatsappService.deleteKnowledge(id));
  });

  // Automation Rules
  app.get('/api/v1/ai-whatsapp/rules', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.listRules(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/rules', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = ruleSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid rule payload' });
    return reply.send(await aiWhatsappService.saveRule(parsed.data));
  });

  app.delete('/api/v1/ai-whatsapp/rules/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiWhatsappService.deleteRule(id));
  });

  // Campaigns
  app.post('/api/v1/ai-whatsapp/campaigns/preview', { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body || {}) as Record<string, any>;
    return reply.send({ data: await aiWhatsappService.previewAudience(body) });
  });

  app.get('/api/v1/ai-whatsapp/campaigns', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.listCampaigns(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/campaigns', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = campaignSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid WhatsApp campaign payload' });
    const res = await aiWhatsappService.launchCampaign(parsed.data);
    return reply.status(res.ok ? 200 : 400).send(res);
  });

  app.post('/api/v1/ai-whatsapp/campaigns/:id/launch', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const res = await aiWhatsappService.launchDraftCampaign(id);
    return reply.status(res.ok ? 200 : 400).send(res);
  });

  app.delete('/api/v1/ai-whatsapp/campaigns/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiWhatsappService.deleteCampaign(id));
  });

  // Conversations & Handoff
  app.get('/api/v1/ai-whatsapp/conversations', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string; search?: string };
    return reply.send({ data: await aiWhatsappService.listConversations(q.companyCode, q.categoryCode, q.search) });
  });

  app.get('/api/v1/ai-whatsapp/conversations/:phone/messages', { preHandler: [requireAuth] }, async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiWhatsappService.getConversationMessages(phone, q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-whatsapp/conversations/:phone/handoff', { preHandler: [requireAuth] }, async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const body = (req.body || {}) as { handoffMode?: 'AI_ACTIVE' | 'HUMAN_HANDOFF' | 'RESOLVED'; companyCode?: string; categoryCode?: string };
    return reply.send(
      await aiWhatsappService.setThreadHandoff({
        phone,
        handoffMode: body.handoffMode || 'HUMAN_HANDOFF',
        companyCode: body.companyCode,
        categoryCode: body.categoryCode,
      })
    );
  });

  app.post('/api/v1/ai-whatsapp/conversations/:phone/reply', { preHandler: [requireAuth] }, async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const body = (req.body || {}) as { message?: string; companyCode?: string; categoryCode?: string };
    if (!body.message?.trim()) return reply.status(400).send({ error: 'Message text required' });
    return reply.send(await aiWhatsappService.sendManualReply({ phone, message: body.message, companyCode: body.companyCode, categoryCode: body.categoryCode }));
  });
}
