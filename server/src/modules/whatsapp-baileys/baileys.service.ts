import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import pino from 'pino';
import { eq } from 'drizzle-orm';
import type { WASocket } from '@whiskeysockets/baileys';
import { db, pool } from '../../database/client';
import { whatsappBaileysSessions } from '../../database/schema/index';
import { env } from '../../config/env';
import { whatsappAiService } from '../whatsapp-ai/whatsapp-ai.service';
import { groqAgentService } from '../groq-agent/groq-agent.service';
import { aiWhatsappService } from '../ai-whatsapp/ai-whatsapp.service';

const PRIMARY_TENANT_ID = 'd3b07384-d113-4e00-a548-e8fa89b33a59';
export const AI_WA_MATE_SESSION_ID = 'ai-whatsapp-mate';

const isUuidKey = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

type BaileysStatus = 'DISCONNECTED' | 'CONNECTING' | 'QR_READY' | 'CONNECTED';

interface RuntimeSession {
  socket: WASocket | null;
  status: BaileysStatus;
  qrDataUrl: string | null;
  linkedPhone: string | null;
  linkedJid: string | null;
  pushName: string | null;
  lastError: string | null;
  lastConnectedAt: Date | null;
  reconnectAttempts: number;
  manualDisconnect: boolean;
}

const loadBaileys = () =>
  Function('return import("@whiskeysockets/baileys")')() as Promise<
    typeof import('@whiskeysockets/baileys')
  >;

export class BaileysService {
  private sessions = new Map<string, RuntimeSession>();
  private botSentIds = new Set<string>();
  private tableReady = false;

  async ensureTable() {
    if (this.tableReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS whatsapp_baileys_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
        status varchar(50) NOT NULL DEFAULT 'DISCONNECTED',
        linked_phone varchar(50),
        linked_jid varchar(150),
        push_name varchar(150),
        auth_dir varchar(500) NOT NULL DEFAULT './data/baileys_auth',
        last_connected_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS whatsapp_baileys_channel_sessions (
        channel_key varchar(120) PRIMARY KEY,
        status varchar(50) NOT NULL DEFAULT 'DISCONNECTED',
        linked_phone varchar(50),
        linked_jid varchar(150),
        push_name varchar(150),
        auth_dir varchar(500) NOT NULL DEFAULT './data/baileys_auth',
        last_connected_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    this.tableReady = true;
  }

  private getAuthDir(tenantId: string): string {
    const base = process.env.VERCEL
      ? path.resolve('/tmp', 'baileys_auth')
      : path.resolve(process.cwd(), env.BAILEYS_AUTH_DIR || './data/baileys_auth');
    const dir = path.join(base, tenantId);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  private getOrCreateRuntime(tenantId: string): RuntimeSession {
    let rt = this.sessions.get(tenantId);
    if (!rt) {
      rt = {
        socket: null,
        status: 'DISCONNECTED',
        qrDataUrl: null,
        linkedPhone: null,
        linkedJid: null,
        pushName: null,
        lastError: null,
        lastConnectedAt: null,
        reconnectAttempts: 0,
        manualDisconnect: false,
      };
      this.sessions.set(tenantId, rt);
    }
    return rt;
  }

  normalizePhoneDigits(rawPhone: string): string {
    let digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      digits = `91${digits}`;
    }
    return digits;
  }

  private extractPhoneFromJid(jid?: string | null): string {
    if (!jid) return '';
    return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
  }

  private async persistSessionRow(
    tenantId: string,
    patch: {
      status: BaileysStatus;
      linkedPhone?: string | null;
      linkedJid?: string | null;
      pushName?: string | null;
      lastConnectedAt?: Date | null;
    }
  ) {
    await this.ensureTable();
    const authDir = this.getAuthDir(tenantId);
    if (!isUuidKey(tenantId)) {
      const existingRes = await pool.query(
        `SELECT * FROM whatsapp_baileys_channel_sessions WHERE channel_key = $1 LIMIT 1`,
        [tenantId]
      );
      const ex = existingRes.rows[0];
      if (!ex) {
        await pool.query(
          `INSERT INTO whatsapp_baileys_channel_sessions (channel_key, status, linked_phone, linked_jid, push_name, auth_dir, last_connected_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [tenantId, patch.status, patch.linkedPhone ?? null, patch.linkedJid ?? null, patch.pushName ?? null, authDir, patch.lastConnectedAt ?? null]
        );
      } else {
        await pool.query(
          `UPDATE whatsapp_baileys_channel_sessions
           SET status = $2, linked_phone = $3, linked_jid = $4, push_name = $5, last_connected_at = $6, updated_at = NOW()
           WHERE channel_key = $1`,
          [
            tenantId,
            patch.status,
            patch.linkedPhone !== undefined ? patch.linkedPhone : ex.linked_phone,
            patch.linkedJid !== undefined ? patch.linkedJid : ex.linked_jid,
            patch.pushName !== undefined ? patch.pushName : ex.push_name,
            patch.lastConnectedAt !== undefined ? patch.lastConnectedAt : ex.last_connected_at,
          ]
        );
      }
      return;
    }
    const [existing] = await db
      .select()
      .from(whatsappBaileysSessions)
      .where(eq(whatsappBaileysSessions.tenantId, tenantId))
      .limit(1);

    if (!existing) {
      await db.insert(whatsappBaileysSessions).values({
        tenantId,
        status: patch.status,
        linkedPhone: patch.linkedPhone ?? null,
        linkedJid: patch.linkedJid ?? null,
        pushName: patch.pushName ?? null,
        authDir,
        lastConnectedAt: patch.lastConnectedAt ?? null,
      });
    } else {
      await db
        .update(whatsappBaileysSessions)
        .set({
          status: patch.status,
          linkedPhone: patch.linkedPhone !== undefined ? patch.linkedPhone : existing.linkedPhone,
          linkedJid: patch.linkedJid !== undefined ? patch.linkedJid : existing.linkedJid,
          pushName: patch.pushName !== undefined ? patch.pushName : existing.pushName,
          lastConnectedAt:
            patch.lastConnectedAt !== undefined ? patch.lastConnectedAt : existing.lastConnectedAt,
          updatedAt: new Date(),
        })
        .where(eq(whatsappBaileysSessions.tenantId, tenantId));
    }
  }

  async getStatus(tenantId: string = PRIMARY_TENANT_ID) {
    await this.ensureTable();
    const rt = this.getOrCreateRuntime(tenantId);
    let dbRow: { linkedPhone?: string | null; linkedJid?: string | null; pushName?: string | null; lastConnectedAt?: Date | null } | undefined;
    if (!isUuidKey(tenantId)) {
      const chRes = await pool.query(
        `SELECT linked_phone, linked_jid, push_name, last_connected_at FROM whatsapp_baileys_channel_sessions WHERE channel_key = $1 LIMIT 1`,
        [tenantId]
      );
      if (chRes.rows[0]) {
        dbRow = {
          linkedPhone: chRes.rows[0].linked_phone,
          linkedJid: chRes.rows[0].linked_jid,
          pushName: chRes.rows[0].push_name,
          lastConnectedAt: chRes.rows[0].last_connected_at,
        };
      }
    } else {
      const [row] = await db
        .select()
        .from(whatsappBaileysSessions)
        .where(eq(whatsappBaileysSessions.tenantId, tenantId))
        .limit(1);
      dbRow = row;
    }

    return {
      status: rt.status,
      isConnected: rt.status === 'CONNECTED' && Boolean(rt.socket),
      qrDataUrl: rt.qrDataUrl,
      linkedPhone: rt.linkedPhone || dbRow?.linkedPhone || null,
      linkedJid: rt.linkedJid || dbRow?.linkedJid || null,
      pushName: rt.pushName || dbRow?.pushName || null,
      lastConnectedAt: rt.lastConnectedAt || dbRow?.lastConnectedAt || null,
      lastError: rt.lastError,
    };
  }

  async connect(tenantId: string = PRIMARY_TENANT_ID) {
    await this.ensureTable();
    const rt = this.getOrCreateRuntime(tenantId);

    if (rt.socket && rt.status === 'CONNECTED') {
      return this.getStatus(tenantId);
    }

    if (rt.socket && (rt.status === 'CONNECTING' || rt.status === 'QR_READY')) {
      return this.getStatus(tenantId);
    }

    rt.manualDisconnect = false;
    rt.lastError = null;
    rt.status = 'CONNECTING';
    rt.qrDataUrl = null;

    const authDir = this.getAuthDir(tenantId);
    const baileys = await loadBaileys();
    const {
      makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
      makeCacheableSignalKeyStore,
    } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let waVersion: [number, number, number] | undefined;
    try {
      const vInfo = await fetchLatestBaileysVersion();
      waVersion = vInfo.version;
    } catch {
      waVersion = undefined;
    }

    const silentLogger = pino({ level: 'silent' });
    const sock = makeWASocket({
      version: waVersion,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, silentLogger as any),
      },
      logger: silentLogger as any,
      printQRInTerminal: false,
      browser: ['LeadPulse CRM', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: true,
    });

    rt.socket = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          rt.qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          rt.status = 'QR_READY';
          await this.persistSessionRow(tenantId, { status: 'QR_READY' });
        } catch (err: any) {
          rt.lastError = err?.message || 'Failed to render QR code';
        }
      }

      if (connection === 'open') {
        const jid = sock.user?.id || '';
        const phoneDigits = this.extractPhoneFromJid(jid);
        rt.status = 'CONNECTED';
        rt.qrDataUrl = null;
        rt.linkedJid = jid;
        rt.linkedPhone = phoneDigits ? `+${phoneDigits}` : null;
        rt.pushName = sock.user?.name || 'WhatsApp Linked Device';
        rt.lastError = null;
        rt.lastConnectedAt = new Date();
        rt.reconnectAttempts = 0;

        await this.persistSessionRow(tenantId, {
          status: 'CONNECTED',
          linkedPhone: rt.linkedPhone,
          linkedJid: rt.linkedJid,
          pushName: rt.pushName,
          lastConnectedAt: rt.lastConnectedAt,
        });
        console.log(`[Baileys] WhatsApp Connected cleanly (${rt.linkedPhone})`);
      }

      if (connection === 'close') {
        rt.socket = null;
        rt.qrDataUrl = null;
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        if (rt.manualDisconnect || loggedOut) {
          rt.status = 'DISCONNECTED';
          rt.linkedJid = null;
          rt.linkedPhone = null;
          rt.pushName = null;
          if (loggedOut) {
            rt.lastError = 'Device logged out from WhatsApp mobile app. Scan QR again to relink.';
            this.clearAuthFolder(authDir);
          }
          await this.persistSessionRow(tenantId, {
            status: 'DISCONNECTED',
            linkedPhone: null,
            linkedJid: null,
            pushName: null,
          });
          return;
        }

        rt.reconnectAttempts += 1;
        if (rt.reconnectAttempts <= 5) {
          rt.status = 'CONNECTING';
          setTimeout(() => {
            if (!rt.manualDisconnect) {
              this.connect(tenantId).catch((e) => {
                rt.lastError = e?.message || 'Reconnect failed';
              });
            }
          }, 2500);
        } else {
          rt.status = 'DISCONNECTED';
          rt.lastError =
            (lastDisconnect?.error as any)?.message ||
            'Connection closed after multiple attempts. Click Generate QR to reconnect.';
          await this.persistSessionRow(tenantId, { status: 'DISCONNECTED' });
        }
      }
    });

    sock.ev.on('messages.upsert', async (event) => {
      if (event.type !== 'notify') return;
      for (const msg of event.messages) {
        try {
          await this.handleInboundSocketMessage(tenantId, msg);
        } catch (err: any) {
          console.error('[Baileys Inbound Error]:', err?.message || err);
        }
      }
    });

    // Wait briefly (up to 3.5s) so initial QR or connection opens cleanly before returning to HTTP client
    const deadline = Date.now() + 3500;
    while (Date.now() < deadline && rt.status === 'CONNECTING' && !rt.qrDataUrl) {
      await new Promise((r) => setTimeout(r, 200));
    }

    return this.getStatus(tenantId);
  }

  private async handleInboundSocketMessage(tenantId: string, msg: any) {
    if (!msg?.key) return;
    if (msg.key.id && this.botSentIds.has(msg.key.id)) return;

    const remoteJid: string = msg.key.remoteJidAlt || msg.key.remoteJid || '';
    if (!remoteJid || remoteJid === 'status@broadcast' || remoteJid.endsWith('@g.us')) {
      return;
    }

    const rt = this.getOrCreateRuntime(tenantId);
    const myPhoneDigits = this.extractPhoneFromJid(rt.socket?.user?.id || rt.linkedJid);
    const myLidUser = String((rt.socket?.user as any)?.lid || '')
      .split('@')[0]
      .split(':')[0];
    const remoteUser = String(remoteJid).split('@')[0].split(':')[0];
    const isSelfChat =
      Boolean(myPhoneDigits && remoteUser === myPhoneDigits) ||
      Boolean(myLidUser && remoteUser === myLidUser);

    // Ignore manual messages sent by user to OTHER contacts, but allow self-chat ("Message Yourself") testing
    if (msg.key.fromMe && !isSelfChat) return;

    let phoneDigits = this.extractPhoneFromJid(remoteJid);
    if (isSelfChat && myPhoneDigits) {
      phoneDigits = myPhoneDigits;
    }
    if (!phoneDigits || phoneDigits.length < 8) return;

    const rawMsg = msg.message || {};
    const m =
      rawMsg.ephemeralMessage?.message ||
      rawMsg.viewOnceMessage?.message ||
      rawMsg.viewOnceMessageV2?.message ||
      rawMsg;

    let text = String(
      m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        m.buttonsResponseMessage?.selectedDisplayText ||
        m.listResponseMessage?.title ||
        ''
    ).trim();

    let messageType: 'text' | 'audio' = 'text';
    let displayContent = text;

    // Voice Note / Audio transcription via Groq Whisper
    if (!text && m.audioMessage && rt.socket) {
      try {
        const baileys = await loadBaileys();
        const audioBuffer = await baileys.downloadMediaMessage(
          msg,
          'buffer',
          {},
          {
            logger: pino({ level: 'silent' }) as any,
            reuploadRequest: rt.socket.updateMediaMessage,
          }
        );
        const mimeType = String(m.audioMessage.mimetype || 'audio/ogg; codecs=opus');
        const transcript = await groqAgentService.transcribeAudioBuffer(
          tenantId,
          Buffer.from(audioBuffer),
          mimeType
        );
        if (transcript) {
          text = transcript;
          messageType = 'audio';
          displayContent = `🎤 Voice Note: "${transcript}"`;
        } else {
          // Notify cleanly if transcription failed (e.g. blank audio or missing Groq key)
          const cfg = await groqAgentService.getPublicConfig(tenantId);
          if (cfg.isEnabled && cfg.hasApiKey) {
            await this.sendTextMessage(
              tenantId,
              `+${phoneDigits}`,
              '🎤 Voice note clear samajh nahi aaya — please ek baar dobara bol kar ya likh kar bhej dijiye! 🙏',
              { senderType: 'AI_AGENT', aiModel: 'whisper-large-v3-turbo', senderName: msg.pushName || `+${phoneDigits}` }
            );
          }
          return;
        }
      } catch (audioErr: any) {
        console.error('[Baileys Voice Download/Whisper Error]:', audioErr?.message || audioErr);
        return;
      }
    }

    if (!text) return;

    const e164Phone = `+${phoneDigits}`;
    const externalConvoId = `wa_baileys_${phoneDigits}`;
    const ingested = await whatsappAiService.ingestMessage({
      externalConvoId,
      senderPhone: e164Phone,
      senderName: msg.pushName || e164Phone,
      senderType: 'CUSTOMER',
      messageType,
      content: displayContent,
    });

    const rawPush = String(msg.pushName || '').trim();
    const validPushName = /[a-zA-Z\u0900-\u097F]{2,}/.test(rawPush) ? rawPush : undefined;

    // First check if sender belongs to an active AI WhatsApp Mate outreach campaign (2-way customer recovery chat)
    const waCampReply = await aiWhatsappService
      .handleInboundCampaignReply({
        phone: e164Phone,
        senderName: validPushName,
        incomingText: text,
      })
      .catch(() => ({ handled: false } as any));

    if (waCampReply?.handled) {
      if (waCampReply.reply) {
        await this.sendTextMessage(tenantId, e164Phone, waCampReply.reply, {
          senderType: 'AI_AGENT',
          aiModel: waCampReply.model || 'wa-mate-groq',
          senderName: msg.pushName || e164Phone,
        });
      }
      return;
    }

    // Dedicated customer-facing AI WhatsApp Mate QR session must NEVER fall back to internal executive Groq assistant
    if (tenantId === AI_WA_MATE_SESSION_ID) {
      return;
    }

    // Check Groq Auto-Responder
    const aiResponse = await groqAgentService.generateInboundAutoReply({
      tenantId,
      senderPhone: e164Phone,
      senderName: msg.pushName || undefined,
      incomingText: text,
      conversationId: ingested.conversationId,
    });

    if (aiResponse?.reply) {
      await this.sendTextMessage(tenantId, e164Phone, aiResponse.reply, {
        senderType: 'AI_AGENT',
        aiModel: aiResponse.model,
        senderName: msg.pushName || e164Phone,
      });
    }
  }

  private clearAuthFolder(authDir: string) {
    try {
      if (fs.existsSync(authDir)) {
        fs.rmSync(authDir, { recursive: true, force: true });
        fs.mkdirSync(authDir, { recursive: true });
      }
    } catch {
      // ignore cleanup error
    }
  }

  async disconnect(tenantId: string = PRIMARY_TENANT_ID) {
    await this.ensureTable();
    const rt = this.getOrCreateRuntime(tenantId);
    rt.manualDisconnect = true;
    rt.qrDataUrl = null;
    try {
      if (rt.socket) {
        await rt.socket.logout().catch(() => {});
        rt.socket.end(undefined);
      }
    } catch {
      // ignore socket shutdown error
    }
    rt.socket = null;
    rt.status = 'DISCONNECTED';
    rt.linkedJid = null;
    rt.linkedPhone = null;
    rt.pushName = null;
    rt.lastError = null;
    this.clearAuthFolder(this.getAuthDir(tenantId));
    await this.persistSessionRow(tenantId, {
      status: 'DISCONNECTED',
      linkedPhone: null,
      linkedJid: null,
      pushName: null,
    });
    return this.getStatus(tenantId);
  }

  async sendTextMessage(
    tenantId: string = PRIMARY_TENANT_ID,
    rawPhone: string,
    text: string,
    meta?: {
      senderType?: 'AI_AGENT' | 'HUMAN_AGENT' | 'SYSTEM';
      aiModel?: string;
      senderName?: string;
      rawOnly?: boolean;
    }
  ) {
    const rt = this.getOrCreateRuntime(tenantId);
    if (!rt.socket || rt.status !== 'CONNECTED') {
      const credsPath = path.join(this.getAuthDir(tenantId), 'creds.json');
      if (fs.existsSync(credsPath)) {
        await this.connect(tenantId).catch(() => null);
        const waitUntil = Date.now() + 5000;
        while (Date.now() < waitUntil && rt.status !== 'CONNECTED') {
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      if (!rt.socket || rt.status !== 'CONNECTED') {
        throw new Error('WhatsApp Baileys is not connected. Please scan the QR code first.');
      }
    }

    const digits = this.normalizePhoneDigits(rawPhone);
    if (digits.length < 10) {
      throw new Error(`Invalid phone number: ${rawPhone}`);
    }

    let targetJid = `${digits}@s.whatsapp.net`;
    try {
      const checkRes: any = await Promise.race([
        rt.socket.onWhatsApp(digits),
        new Promise((resolve) => setTimeout(() => resolve(null), 900)),
      ]);
      if (Array.isArray(checkRes) && checkRes[0]?.jid) {
        targetJid = checkRes[0].jid;
      }
    } catch {
      // fallback to standard JID if onWhatsApp lookup fails or slows down
    }

    const sent = await rt.socket.sendMessage(targetJid, { text });
    if (sent?.key?.id) {
      const msgId = sent.key.id;
      this.botSentIds.add(msgId);
      setTimeout(() => this.botSentIds.delete(msgId), 60_000);
    }
    const e164Phone = `+${digits}`;

    if (!meta?.rawOnly) {
      void whatsappAiService
        .ingestMessage({
          externalConvoId: `wa_baileys_${digits}`,
          senderPhone: e164Phone,
          senderName: meta?.senderName || e164Phone,
          senderType: meta?.senderType || 'SYSTEM',
          messageType: 'text',
          content: text,
          aiModel: meta?.aiModel,
        })
        .catch(() => null);
    }

    return {
      success: true,
      phone: e164Phone,
      jid: targetJid,
      messageId: sent?.key?.id || null,
    };
  }

  /**
   * Send a PDF / binary document through the linked WhatsApp QR session
   */
  async sendDocumentMessage(
    tenantId: string = PRIMARY_TENANT_ID,
    rawPhone: string,
    documentBuffer: Buffer,
    fileName: string,
    caption?: string,
    meta?: {
      senderType?: 'AI_AGENT' | 'HUMAN_AGENT' | 'SYSTEM';
      senderName?: string;
    }
  ) {
    const rt = this.getOrCreateRuntime(tenantId);
    if (!rt.socket || rt.status !== 'CONNECTED') {
      throw new Error('WhatsApp QR device is not connected. Scan QR in WhatsApp & Groq setup first.');
    }

    const digits = this.normalizePhoneDigits(rawPhone);
    if (digits.length < 10) {
      throw new Error(`Invalid phone number: ${rawPhone}`);
    }

    let targetJid = `${digits}@s.whatsapp.net`;
    try {
      const checkRes = await rt.socket.onWhatsApp(digits);
      if (Array.isArray(checkRes) && checkRes[0]?.jid) {
        targetJid = checkRes[0].jid;
      }
    } catch {
      // fallback cleanly
    }

    const sent = await rt.socket.sendMessage(targetJid, {
      document: documentBuffer,
      mimetype: 'application/pdf',
      fileName,
      caption: caption || fileName,
    });
    if (sent?.key?.id) {
      const msgId = sent.key.id;
      this.botSentIds.add(msgId);
      setTimeout(() => this.botSentIds.delete(msgId), 60_000);
    }
    const e164Phone = `+${digits}`;

    await whatsappAiService.ingestMessage({
      externalConvoId: `wa_baileys_${digits}`,
      senderPhone: e164Phone,
      senderName: meta?.senderName || e164Phone,
      senderType: meta?.senderType || 'SYSTEM',
      messageType: 'document',
      content: `[PDF: ${fileName}] ${caption || ''}`.trim(),
    });

    return {
      success: true,
      phone: e164Phone,
      jid: targetJid,
      messageId: sent?.key?.id || null,
    };
  }

  async autoRestoreOnBoot() {
    try {
      await this.ensureTable();
      const rows = await db.select().from(whatsappBaileysSessions);
      const seen = new Set<string>();
      for (const row of rows) {
        seen.add(row.tenantId);
        const credsPath = path.join(this.getAuthDir(row.tenantId), 'creds.json');
        if (fs.existsSync(credsPath)) {
          console.log(`[Baileys] Restoring WhatsApp session for tenant ${row.tenantId}...`);
          this.connect(row.tenantId).catch((err) =>
            console.warn('[Baileys Boot Restore Failed]:', err?.message)
          );
        }
      }
      const chRows = await pool
        .query(`SELECT channel_key FROM whatsapp_baileys_channel_sessions`)
        .then((r) => r.rows)
        .catch(() => []);
      for (const ch of chRows) {
        const key = String(ch.channel_key || '');
        if (!key) continue;
        const credsPath = path.join(this.getAuthDir(key), 'creds.json');
        if (fs.existsSync(credsPath)) {
          console.log(`[Baileys] Restoring channel WhatsApp session (${key})...`);
          this.connect(key).catch((err) => console.warn('[Baileys Channel Boot Restore Failed]:', err?.message));
        }
      }
      if (!seen.has(PRIMARY_TENANT_ID)) {
        const fallbackCreds = path.join(this.getAuthDir(PRIMARY_TENANT_ID), 'creds.json');
        if (fs.existsSync(fallbackCreds)) {
          console.log(`[Baileys] Restoring primary WhatsApp session from disk...`);
          this.connect(PRIMARY_TENANT_ID).catch(() => null);
        }
      }
    } catch (e: any) {
      console.warn('[Baileys Boot Check Skipped]:', e?.message);
    }
  }
}

export const baileysService = new BaileysService();
aiWhatsappService.registerTransport({
  getStatus: (tenantId) => baileysService.getStatus(tenantId),
  connect: (tenantId) => baileysService.connect(tenantId),
  disconnect: (tenantId) => baileysService.disconnect(tenantId),
  sendTextMessage: (tenantId, rawPhone, text, meta) => baileysService.sendTextMessage(tenantId, rawPhone, text, meta),
});
