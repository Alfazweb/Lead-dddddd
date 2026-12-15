import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../../middleware/auth.middleware';
import { aiVoiceService } from './ai-voice.service';

const configSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  providerId: z.enum(['MOCK_DUMMY', 'AITELEMATE', 'VAPI', 'RETELL', 'BLAND', 'CUSTOM_REST']),
  providerLabel: z.string().optional(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
});

const gateSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  armed: z.boolean(),
});

const agentStageSchema = z.object({
  id: z.string(),
  name: z.string(),
  prompt: z.string(),
  transitionLabel: z.string().optional(),
  transitionCondition: z.string().optional(),
  allowInterrupt: z.boolean().optional(),
  addGlobalPrompt: z.boolean().optional(),
  toolUuids: z.array(z.string()).optional(),
  documentUuids: z.array(z.string()).optional(),
});

const agentSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  id: z.string().optional(),
  name: z.string().min(2),
  callType: z.string().optional(),
  useCase: z.string().optional(),
  prompt: z.string().min(3),
  activityDescription: z.string().optional(),
  globalPrompt: z.string().optional(),
  ttsVoice: z.string().optional(),
  ttsLanguage: z.string().optional(),
  ttsSpeed: z.string().optional(),
  maxCallDuration: z.number().optional(),
  voicemailDetection: z.boolean().optional(),
  ambientNoiseEnabled: z.boolean().optional(),
  greetingType: z.string().optional(),
  greeting: z.string().optional(),
  allowInterrupt: z.boolean().optional(),
  delayedStart: z.boolean().optional(),
  delayedStartDuration: z.number().optional(),
  endCallPrompt: z.string().optional(),
  businessPolicy: z.string().optional(),
  appointmentBooking: z.boolean().optional(),
  transferPhoneNumber: z.string().nullable().optional(),
  toolUuids: z.array(z.string()).optional(),
  documentUuids: z.array(z.string()).optional(),
  stages: z.array(agentStageSchema).optional(),
  workflowNodes: z.array(z.any()).optional(),
  workflowEdges: z.array(z.any()).optional(),
  publishNow: z.boolean().optional(),
});

const campaignSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  name: z.string().min(2),
  goalType: z.string().optional(),
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  phoneNumberId: z.string().optional(),
  telephonyConfigId: z.string().optional(),
  callerNumber: z.string().optional(),
  customPrompt: z.string().optional(),
  whatsappLink: z.string().optional(),
  sourceType: z.enum(['COHORT', 'UPLOAD']),
  cohortFilter: z.string().optional(),
  targetFilters: z.record(z.any()).optional(),
  selectedPhones: z.array(z.string()).optional(),
  contacts: z
    .array(
      z.object({
        name: z.string().optional(),
        phone: z.string().min(6),
        email: z.string().optional(),
        amountInr: z.number().optional(),
        funnel: z.string().optional(),
        plan: z.string().optional(),
      })
    )
    .optional(),
  launchMode: z.enum(['DRAFT', 'LAUNCH_NOW']).optional(),
  confirmDial: z.boolean().optional(),
});

const previewSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  goalType: z.string().optional(),
  finalStatus: z.string().optional(),
  upgradeStatus: z.string().optional(),
  landingFunnel: z.string().optional(),
  metaAttribution: z.enum(['ALL', 'META_ONLY', 'NON_META_ONLY']).optional(),
  metaCampaignId: z.string().optional(),
  reportLanguage: z.string().optional(),
  aiCallStatus: z.string().optional(),
  minAmountInr: z.number().optional(),
  maxAmountInr: z.number().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  search: z.string().optional(),
});

const knowledgeSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  title: z.string().min(2),
  content: z.string().optional(),
  url: z.string().optional(),
});

export async function aiVoiceRoutes(app: FastifyInstance) {
  app.get('/api/v1/ai-voice/config', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.getPublicConfig(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-voice/config', { preHandler: [requireAuth, requirePermission('ai_voice:manage')] }, async (req, reply) => {
    const parsed = configSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid provider config' });
    return reply.send({ data: await aiVoiceService.saveConfig(parsed.data) });
  });

  app.post('/api/v1/ai-voice/gate', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = gateSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid gate payload' });
    return reply.send({
      data: await aiVoiceService.setCallingGate(parsed.data.companyCode, parsed.data.categoryCode, parsed.data.armed),
    });
  });

  app.get('/api/v1/ai-voice/overview', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string; startDate?: string; endDate?: string };
    return reply.send({
      data: await aiVoiceService.getOverview(q.companyCode, q.categoryCode, q.startDate, q.endDate),
    });
  });

  app.get('/api/v1/ai-voice/journeys', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as any;
    const result = await aiVoiceService.listWorkspaceCrmJourneys({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      startDate: q.startDate,
      endDate: q.endDate,
      page: q.page ? Number(q.page) : 1,
      limit: q.limit ? Number(q.limit) : 10,
      search: q.search,
      filter: q.filter,
      sentimentFilter: q.sentimentFilter,
      metaOnly: q.metaOnly === 'true',
    });
    return reply.send(result);
  });

  app.post('/api/v1/ai-voice/sync-journeys', { preHandler: [requireAuth] }, async (req, reply) => {
    const b = (req.body || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.syncCallsToWorkspaceJourneys(b.companyCode, b.categoryCode) });
  });

  app.get('/api/v1/ai-voice/customer-history', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { phone?: string; email?: string; companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.getCustomerOutreachHistory(q) });
  });

  app.get('/api/v1/ai-voice/agent-options', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.getAgentOptions(q.companyCode, q.categoryCode) });
  });

  app.get('/api/v1/ai-voice/agents', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.listAgents(q.companyCode, q.categoryCode) });
  });

  app.get('/api/v1/ai-voice/agents/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    const detail = await aiVoiceService.getAgentDetail(q.companyCode, q.categoryCode, id);
    if (!detail) return reply.status(404).send({ error: 'Agent not found' });
    return reply.send({ data: detail });
  });

  app.post('/api/v1/ai-voice/agents', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = agentSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid agent payload' });
    return reply.send(await aiVoiceService.saveAgent(parsed.data.companyCode, parsed.data.categoryCode, parsed.data));
  });

  app.delete('/api/v1/ai-voice/agents/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send(await aiVoiceService.deleteAgent(q.companyCode, q.categoryCode, id));
  });

  app.get('/api/v1/ai-voice/campaigns', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.listCampaigns(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-voice/campaigns/preview', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = previewSchema.safeParse(req.body || {});
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid preview filter payload' });
    return reply.send({ data: await aiVoiceService.previewCampaignAudience(parsed.data) });
  });

  app.post('/api/v1/ai-voice/campaigns', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = campaignSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid campaign payload' });
    const res = await aiVoiceService.launchCampaign(parsed.data);
    return reply.status(res.ok ? 200 : 400).send(res);
  });

  app.post('/api/v1/ai-voice/campaigns/:id/launch', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const b = (req.body || {}) as { companyCode?: string; categoryCode?: string };
    const res = await aiVoiceService.launchDraftCampaign(id, b.companyCode, b.categoryCode);
    return reply.status(res.ok ? 200 : 400).send(res);
  });

  app.delete('/api/v1/ai-voice/campaigns/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await aiVoiceService.deleteCampaign(id));
  });

  app.get('/api/v1/ai-voice/knowledge-base', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as { companyCode?: string; categoryCode?: string };
    return reply.send({ data: await aiVoiceService.listKnowledgeBase(q.companyCode, q.categoryCode) });
  });

  app.post('/api/v1/ai-voice/knowledge-base', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = knowledgeSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid knowledge payload' });
    return reply.send(await aiVoiceService.addKnowledge(parsed.data.companyCode, parsed.data.categoryCode, parsed.data));
  });
}
