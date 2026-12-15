import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { gzipSync } from 'zlib';
import { env } from './config/env';
import { handleFastifyError } from './utils/errors';
import { checkDatabaseHealth } from './database/client';

// Route modules
import { authRoutes } from './modules/auth/auth.routes';
import { razorpayRoutes } from './modules/razorpay/razorpay.routes';
import { metaAdsRoutes } from './modules/meta-ads/meta-ads.routes';
import { whatsappAiRoutes } from './modules/whatsapp-ai/whatsapp-ai.routes';
import { leadsRoutes } from './modules/leads/leads.routes';
import { customersRoutes } from './modules/customers/customers.routes';
import { overviewRoutes } from './modules/overview/overview.routes';
import { integrationsRoutes } from './modules/integrations/integrations.routes';
import { attributionRoutes } from './modules/attribution/attribution.routes';
import { automationRoutes } from './modules/automation/automation.routes';
import { journeysRoutes } from './modules/journeys/journeys.routes';
import { usersRoutes } from './modules/users/users.routes';
import { baileysRoutes } from './modules/whatsapp-baileys/baileys.routes';
import { groqAgentRoutes } from './modules/groq-agent/groq-agent.routes';
import { aiTelemateSandboxRoutes } from './modules/ai-telemate-sandbox/ai-telemate-sandbox.routes';
import { aiVoiceRoutes } from './modules/ai-voice/ai-voice.routes';
import { aiWhatsappRoutes } from './modules/ai-whatsapp/ai-whatsapp.routes';
import { noPaymentLeadsRoutes } from './modules/no-payment-leads/no-payment-leads.routes';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      transport:
        env.NODE_ENV === 'development' && !process.env.VERCEL
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
  });

  // 1. Content type parser for raw body preservation on webhook routes
  app.addContentTypeParser(
    ['application/json', 'text/plain'],
    { parseAs: 'buffer' },
    (req, body, done) => {
      try {
        const rawString = body.toString('utf-8');
        (req as any).rawBody = rawString;
        const parsed = JSON.parse(rawString);
        done(null, parsed);
      } catch (err: any) {
        // If parsing fails, preserve raw body string
        (req as any).rawBody = body.toString('utf-8');
        done(null, {});
      }
    }
  );

  // 2. Security Plugins
  app.register(helmet, {
    contentSecurityPolicy: false, // Managed by Next.js frontend
  });

  const origins = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.register(cors, {
    origin: (origin, cb) => {
      if (
        !origin ||
        origins.includes(origin) ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        origin.endsWith('.vercel.app')
      ) {
        cb(null, true);
        return;
      }
      cb(new Error('CORS Not Allowed'), false);
    },
    credentials: true,
  });

  // High-speed native Gzip compression for JSON payloads > 1KB (dramatically speeds up cloud/Supabase responses)
  app.addHook('onSend', async (request, reply, payload) => {
    const acceptEncoding = String(request.headers['accept-encoding'] || '');
    if (!acceptEncoding.includes('gzip') || reply.getHeader('content-encoding')) {
      return payload;
    }
    const contentType = String(reply.getHeader('content-type') || '');
    if (!contentType.includes('application/json') && !contentType.includes('text/')) {
      return payload;
    }
    const rawBuf = Buffer.isBuffer(payload)
      ? payload
      : typeof payload === 'string'
        ? Buffer.from(payload, 'utf8')
        : null;
    if (!rawBuf || rawBuf.length < 1024) {
      return payload;
    }
    const compressed = gzipSync(rawBuf, { level: 6 });
    reply.header('Content-Encoding', 'gzip');
    reply.header('Vary', 'Accept-Encoding');
    reply.removeHeader('content-length');
    return compressed;
  });

  app.register(cookie, {
    secret: env.COOKIE_SECRET,
    parseOptions: {},
  });

  app.register(rateLimit, {
    max: 200,
    timeWindow: '1 minute',
  });

  // 3. RFC 7807 Centralized Error Handler
  app.setErrorHandler(handleFastifyError);

  // 4. Root & System Health Endpoints
  const getRootHandler = async () => ({
    service: 'LeadPulse Enterprise Backend',
    status: 'ONLINE',
    version: '1.0.0',
    health: '/health',
    apiPrefix: '/api/v1',
  });

  app.get('/', getRootHandler);
  app.get('/api', getRootHandler);

  const getHealthHandler = async () => {
    const dbHealth = await checkDatabaseHealth();
    return {
      status: dbHealth.ok ? 'HEALTHY' : 'DEGRADED',
      uptimeSeconds: Math.floor(process.uptime()),
      database: dbHealth,
      timestamp: new Date().toISOString(),
    };
  };

  app.get('/health', getHealthHandler);
  app.get('/api/v1/health', getHealthHandler);

  app.get('/api/v1/system/info', async () => {
    return {
      name: 'LeadPulse Enterprise Backend',
      version: '1.0.0',
      nodeVersion: process.version,
      environment: env.NODE_ENV,
      metaApiVersion: env.META_GRAPH_API_VERSION,
    };
  });

  // 5. Register Feature Routes
  app.register(authRoutes);
  app.register(razorpayRoutes);
  app.register(metaAdsRoutes);
  app.register(whatsappAiRoutes);
  app.register(leadsRoutes);
  app.register(customersRoutes);
  app.register(overviewRoutes);
  app.register(integrationsRoutes);
  app.register(attributionRoutes);
  app.register(automationRoutes);
  app.register(journeysRoutes);
  app.register(usersRoutes);
  app.register(baileysRoutes);
  app.register(groqAgentRoutes);
  app.register(aiTelemateSandboxRoutes);
  app.register(aiVoiceRoutes);
  app.register(aiWhatsappRoutes);
  app.register(noPaymentLeadsRoutes);

  return app;
}
