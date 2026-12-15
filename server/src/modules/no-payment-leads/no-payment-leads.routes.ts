import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { noPaymentLeadsService } from './no-payment-leads.service';

const captureLeadSchema = z.object({
  companyCode: z.string().optional(),
  categoryCode: z.string().optional(),
  visitorId: z.string().optional(),
  customerName: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  landingFunnel: z.string().optional(),
  reportLanguage: z.string().optional(),
  palmHand: z.string().optional(),
  dob: z.string().optional(),
  primaryConcern: z.string().optional(),
  productPlan: z.string().optional(),
  quotedAmountInr: z.number().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  metaCampaignName: z.string().optional(),
});

const createOrderSchema = z.object({
  visitorId: z.string().optional(),
  customerName: z.string().min(2),
  phone: z.string().min(10),
  email: z.string().optional(),
  reportLanguage: z.string().optional(),
  palmHand: z.string().optional(),
  dob: z.string().optional(),
  primaryConcern: z.string().optional(),
  amountInr: z.number().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  metaCampaignName: z.string().optional(),
});

const paymentOutcomeSchema = z.object({
  status: z.enum(['CAPTURED', 'FAILED']),
  razorpayOrderId: z.string().min(4),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
  customerName: z.string().min(2),
  phone: z.string().min(10),
  email: z.string().optional(),
  amountInr: z.number().optional(),
  reportLanguage: z.string().optional(),
  palmHand: z.string().optional(),
  primaryConcern: z.string().optional(),
  failureReason: z.string().optional(),
  paymentMethod: z.string().optional(),
  utmSource: z.string().optional(),
  metaCampaignName: z.string().optional(),
});

export async function noPaymentLeadsRoutes(app: FastifyInstance) {
  // Public Landing Page Config & Checkout APIs (for customer-facing /palmistry page)
  app.get('/api/v1/public/palmistry/config', async (_req, reply) => {
    return reply.send({ data: noPaymentLeadsService.getPublicPalmistryConfig() });
  });

  app.post('/api/v1/public/palmistry/capture-lead', async (req, reply) => {
    const parsed = captureLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Valid phone or email required' });
    }
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ipAddress = fwd || req.ip || '';
    const res = await noPaymentLeadsService.capturePublicLead({ ...parsed.data, ipAddress });
    return reply.send(res);
  });

  app.post('/api/v1/public/palmistry/create-order', async (req, reply) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Valid name and 10-digit phone number required' });
    }
    const res = await noPaymentLeadsService.createPalmistryRazorpayOrder(parsed.data);
    return reply.send(res);
  });

  app.post('/api/v1/public/palmistry/payment-result', async (req, reply) => {
    const parsed = paymentOutcomeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid payment outcome payload' });
    }
    const res = await noPaymentLeadsService.recordPalmistryPaymentOutcome(parsed.data);
    return reply.send(res);
  });

  // Authenticated Dashboard APIs for No Payment Lead Management
  app.get('/api/v1/no-payment-leads', { preHandler: [requireAuth] }, async (req, reply) => {
    const q = (req.query || {}) as {
      companyCode?: string;
      categoryCode?: string;
      page?: string;
      limit?: string;
      search?: string;
      aiCallStatus?: string;
      landingFunnel?: string;
      reportLanguage?: string;
      metaCampaignId?: string;
      placement?: string;
    };
    const res = await noPaymentLeadsService.listNoPaymentLeads({
      companyCode: q.companyCode,
      categoryCode: q.categoryCode,
      page: q.page ? parseInt(q.page, 10) : 1,
      limit: q.limit ? parseInt(q.limit, 10) : 25,
      search: q.search,
      aiCallStatus: q.aiCallStatus,
      landingFunnel: q.landingFunnel,
      reportLanguage: q.reportLanguage,
      metaCampaignId: q.metaCampaignId,
      placement: q.placement,
    });
    return reply.send(res);
  });

  app.post('/api/v1/no-payment-leads/:id/trigger-now', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const res = await noPaymentLeadsService.triggerPipelineNowForLead(id);
    return reply.status(res.ok ? 200 : 403).send(res);
  });

  app.delete('/api/v1/no-payment-leads/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const res = await noPaymentLeadsService.deleteNoPaymentLead(id);
    return reply.send(res);
  });
}
