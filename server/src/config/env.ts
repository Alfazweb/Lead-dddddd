import { z } from 'zod';
import * as dotenv from 'dotenv';
import crypto from 'crypto';

// Load .env from current working directory
dotenv.config();

// Helper to generate an ephemeral/derived runtime secret safely in development or serverless previews
const generateSecret = (name: string) => {
  if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
    console.warn(`[Env Warning]: ${name} not set in production; using derived fallback secret.`);
  }
  const seed = process.env.DATABASE_URL || process.env.VERCEL_URL || 'leadpulse_fallback_seed';
  return crypto.createHash('sha256').update(`${seed}:${name}`).digest('hex');
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4001),
  HOST: z.string().default('127.0.0.1'),
  LOG_LEVEL: z.string().default('info'),

  // PostgreSQL Connection (empty fallback prevents boot crash before Vercel env setup)
  DATABASE_URL: z.string().default(''),
  DATABASE_TEST_URL: z.string().optional(),
  DB_POOL_MIN: z.coerce.number().default(2),
  DB_POOL_MAX: z.coerce.number().default(10),

  // Security & Sessions
  COOKIE_SECRET: z.string().min(16).default(() => generateSecret('COOKIE_SECRET')),
  SESSION_TTL_HOURS: z.coerce.number().default(72),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3005,https://lead-dddddd-r7ek.vercel.app'),
  FRONTEND_PUBLIC_URL: z.string().default('https://lead-dddddd-r7ek.vercel.app'),

  // Meta Marketing API (v21.0)
  META_GRAPH_API_VERSION: z.string().default('v21.0'),
  META_AD_ACCOUNT_ID: z.string().default('act_845822215217013'),
  META_SYSTEM_USER_ACCESS_TOKEN: z.string().default(''),
  META_APP_SECRET: z.string().default(''),

  // Razorpay Accounts (3 sources)
  // 1. GlobalInch (VastuWheel Reports & Palmistry)
  RAZORPAY_ACCOUNT_ID_VASTUWHEEL: z.string().default('acc_globalinch_vastuwheel'),
  RAZORPAY_KEY_ID_VASTUWHEEL: z.string().default(''),
  RAZORPAY_KEY_SECRET_VASTUWHEEL: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET_VASTUWHEEL: z.string().min(8).default(() => generateSecret('RAZORPAY_WEBHOOK_SECRET_VASTUWHEEL')),

  // 2. Mango Tree Technology (Vastu Webinar)
  RAZORPAY_ACCOUNT_ID_WEBINAR: z.string().default('acc_mangotree_webinar'),
  RAZORPAY_KEY_ID_WEBINAR: z.string().default(''),
  RAZORPAY_KEY_SECRET_WEBINAR: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET_WEBINAR: z.string().min(8).default(() => generateSecret('RAZORPAY_WEBHOOK_SECRET_WEBINAR')),

  // 3. Vastu Shikhar (Consultancy)
  RAZORPAY_ACCOUNT_ID_CONSULTANCY: z.string().default('acc_vastushikhar_consultancy'),
  RAZORPAY_KEY_ID_CONSULTANCY: z.string().default(''),
  RAZORPAY_KEY_SECRET_CONSULTANCY: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET_CONSULTANCY: z.string().min(8).default(() => generateSecret('RAZORPAY_WEBHOOK_SECRET_CONSULTANCY')),

  // In-House WhatsApp AI Portal
  WHATSAPP_AI_PORTAL_WEBHOOK_SECRET: z.string().min(8).default(() => generateSecret('WHATSAPP_AI_PORTAL_WEBHOOK_SECRET')),

  // Baileys QR & Groq Agent Defaults
  BAILEYS_AUTH_DIR: z.string().default('./data/baileys_auth'),
  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),

  // SMTP Executive Email Dispatch
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_USER: z.string().default('Alfaz@mangotreetech.com'),
  SMTP_PASS: z.string().default('Alfaz@2026'),

  // Isolated AI Telemate Testing Sandbox (never writes to CRM DB)
  AITELEMATE_API_KEY: z.string().default('agl_sk_BTq1NeYDQUaVcKQNjqWsXb0dx6FFoes6dGbuSa7i-cs'),
  SANDBOX_WEBHOOK_BASE_URL: z.string().default('https://lead-dddddd.vercel.app'),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse(process.env);
