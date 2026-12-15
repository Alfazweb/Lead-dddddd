'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { themeLabApi } from '../../../lib/api';
import { useApp } from '../../../context/AppContext';
import { buildPathForModule, parseRouteUrl, syncBrowserUrl } from '../../../lib/routeSync';
import {
  Bot,
  CheckCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Key,
  Loader2,
  MessageSquare,
  Phone,
  Power,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';

function renderWhatsAppFormattedText(text: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, pIdx) =>
          part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
            <strong key={pIdx} className="font-semibold">
              {part.slice(1, -1)}
            </strong>
          ) : part.startsWith('_') && part.endsWith('_') && part.length > 2 ? (
            <em key={pIdx} className="italic opacity-90">
              {part.slice(1, -1)}
            </em>
          ) : (
            <React.Fragment key={pIdx}>{part}</React.Fragment>
          )
        )}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

type StudioTab = 'qr-link' | 'groq-setup' | 'inbox';

export const WatiView: React.FC = () => {
  const { setActiveModule } = useApp();
  const [activeTab, setActiveTab] = useState<StudioTab>(() => {
    if (typeof window === 'undefined') return 'qr-link';
    const seg = (parseRouteUrl(window.location.pathname).subSegment || '').toLowerCase();
    return seg === 'groq-setup' || seg === 'inbox' ? seg : 'qr-link';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qp = new URLSearchParams(window.location.search).get('phone');
    const sub = activeTab === 'qr-link' ? undefined : activeTab;
    syncBrowserUrl(buildPathForModule('wati', sub), {
      replace: true,
      title: `LeadPulse · WhatsApp QR & Groq${sub ? ` (${sub})` : ''}`,
      query: qp && activeTab === 'inbox' ? { phone: qp } : undefined,
    });
  }, [activeTab]);

  // Baileys QR state
  const [baileys, setBaileys] = useState<{
    status: string;
    isConnected: boolean;
    qrDataUrl: string | null;
    linkedPhone: string | null;
    pushName: string | null;
    lastConnectedAt: string | null;
    lastError: string | null;
  }>({
    status: 'DISCONNECTED',
    isConnected: false,
    qrDataUrl: null,
    linkedPhone: null,
    pushName: null,
    lastConnectedAt: null,
    lastError: null,
  });
  const [connectingQr, setConnectingQr] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  // Direct Test Send
  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState(
    'Namaste! Test message from LeadPulse GlobalInch · VastuWheel Baileys WhatsApp integration.'
  );
  const [sendingTest, setSendingTest] = useState(false);

  // Groq Agent state
  const [groqApiKeyInput, setGroqApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [groqModel, setGroqModel] = useState('openai/gpt-oss-120b');
  const [groqEnabled, setGroqEnabled] = useState(false);
  const [groqScope, setGroqScope] = useState<'AUTOMATION_RECIPIENTS_ONLY' | 'ALL_INBOUND'>(
    'AUTOMATION_RECIPIENTS_ONLY'
  );
  const [groqPrompt, setGroqPrompt] = useState(
    'You are the LeadPulse Executive & Customer Assistant for GlobalInch VastuWheel. Answer concisely, accurately, and professionally using live business telemetry when authorized or help customers complete their 16-Zone Vastu Report checkout.'
  );
  const [groqIncludeTelemetry, setGroqIncludeTelemetry] = useState(true);
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState('');
  const [automationPhonesCount, setAutomationPhonesCount] = useState(0);
  const [savingGroq, setSavingGroq] = useState(false);

  // Groq Live Test Simulator
  const [simPrompt, setSimPrompt] = useState(
    'Summarize today’s GlobalInch Revenue, Meta Spend, Blended ROAS, and Failed Checkouts in 3 crisp WhatsApp points.'
  );
  const [testingGroq, setTestingGroq] = useState(false);
  const [simResult, setSimResult] = useState<{
    reply: string;
    model: string;
    tokensUsed: number;
    latencyMs: number;
  } | null>(null);

  // Live Conversations Inbox
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedConvo, setSelectedConvo] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const filteredConversations = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        String(c.contactName || '').toLowerCase().includes(q) ||
        String(c.contactPhone || '').toLowerCase().includes(q)
    );
  }, [conversations, chatSearch]);

  // Global feedback banner
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchStatusAndGroq = useCallback(async () => {
    try {
      const [bRes, gRes] = await Promise.all([
        themeLabApi.getBaileysStatus().catch(() => null),
        themeLabApi.getGroqConfig().catch(() => null),
      ]);

      if (bRes?.data) {
        setBaileys(bRes.data);
      }
      if (gRes?.data) {
        setHasStoredKey(Boolean(gRes.data.hasApiKey));
        setMaskedKey(gRes.data.maskedApiKey || '');
        setGroqModel(gRes.data.model || 'llama-3.3-70b-versatile');
        setGroqEnabled(Boolean(gRes.data.isEnabled));
        setGroqScope(gRes.data.replyScope || 'AUTOMATION_RECIPIENTS_ONLY');
        setGroqPrompt(gRes.data.systemPrompt || '');
        setGroqIncludeTelemetry(gRes.data.includeLiveTelemetry !== false);
        setAutomationPhonesCount(Number(gRes.automationPhonesCount || 0));
      }
    } catch {
      // ignore transient poll errors
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await themeLabApi.getWhatsAppConversations().catch(() => ({ data: [] }));
      const list = Array.isArray(res?.data) ? res.data : [];
      setConversations(list);
      const qPhone =
        typeof window !== 'undefined'
          ? String(new URLSearchParams(window.location.search).get('phone') || '').replace(/\D/g, '').slice(-10)
          : '';
      if (qPhone.length >= 10) {
        const matched = list.find(
          (c: any) => String(c.contactPhone || '').replace(/\D/g, '').slice(-10) === qPhone
        );
        if (matched) {
          setSelectedConvo(matched);
          return;
        }
        setChatSearch(qPhone);
      }
      if (list.length > 0 && !selectedConvo) {
        setSelectedConvo(list[0]);
      }
    } catch {
      setConversations([]);
    }
  }, [selectedConvo]);

  useEffect(() => {
    fetchStatusAndGroq();
    fetchConversations();
  }, [fetchStatusAndGroq, fetchConversations]);

  // Auto-poll Baileys status every 2.5s while awaiting QR scan or connecting
  useEffect(() => {
    if (baileys.status === 'QR_READY' || baileys.status === 'CONNECTING') {
      const timer = setInterval(() => {
        fetchStatusAndGroq();
      }, 2500);
      return () => clearInterval(timer);
    }
  }, [baileys.status, fetchStatusAndGroq]);

  // Load selected conversation messages & auto-refresh live inbox every 3s
  const fetchSelectedMessages = useCallback(async (convoId: string) => {
    try {
      const res = await themeLabApi.getWhatsAppMessages(convoId);
      setMessages(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    if (!selectedConvo?.id) return;
    fetchSelectedMessages(selectedConvo.id);
  }, [selectedConvo?.id, fetchSelectedMessages]);

  useEffect(() => {
    if (activeTab !== 'inbox') return;
    const timer = setInterval(() => {
      fetchConversations();
      if (selectedConvo?.id) {
        fetchSelectedMessages(selectedConvo.id);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeTab, selectedConvo?.id, fetchConversations, fetchSelectedMessages]);

  useEffect(() => {
    if (activeTab === 'inbox') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  const handleGenerateQr = async () => {
    setConnectingQr(true);
    setBanner(null);
    try {
      const res = await themeLabApi.connectBaileysQr();
      if (res?.data) {
        setBaileys(res.data);
      }
      if (res?.data?.status === 'CONNECTED') {
        setBanner({ type: 'ok', text: `WhatsApp connected (${res.data.linkedPhone})` });
      }
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Unable to start Baileys QR session.' });
    } finally {
      setConnectingQr(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setBanner(null);
    try {
      const res = await themeLabApi.disconnectBaileys();
      if (res?.data) setBaileys(res.data);
      setBanner({ type: 'ok', text: 'WhatsApp device disconnected cleanly.' });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Disconnect failed.' });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim() || !testMsg.trim()) return;
    setSendingTest(true);
    setBanner(null);
    try {
      const res = await themeLabApi.sendBaileysTest({
        phone: testPhone.trim(),
        message: testMsg.trim(),
      });
      setBanner({
        type: 'ok',
        text: `WhatsApp message delivered to ${res.phone} (Msg ID: ${res.messageId || 'sent'})`,
      });
      await fetchConversations();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed to send test WhatsApp message.' });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSaveGroq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGroq(true);
    setBanner(null);
    try {
      const res = await themeLabApi.updateGroqConfig({
        apiKey: groqApiKeyInput.trim() || undefined,
        model: groqModel,
        isEnabled: groqEnabled,
        replyScope: groqScope,
        systemPrompt: groqPrompt.trim(),
        includeLiveTelemetry: groqIncludeTelemetry,
      });
      if (res?.data) {
        setHasStoredKey(Boolean(res.data.hasApiKey));
        setMaskedKey(res.data.maskedApiKey || '');
        setGroqApiKeyInput('');
      }
      setBanner({
        type: 'ok',
        text: 'Groq AI Agent settings saved to PostgreSQL.',
      });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed to save Groq configuration.' });
    } finally {
      setSavingGroq(false);
    }
  };

  const handleTestGroq = async () => {
    setTestingGroq(true);
    setBanner(null);
    setSimResult(null);
    try {
      const res = await themeLabApi.testGroqConnection({
        apiKey: groqApiKeyInput.trim() || undefined,
        model: groqModel,
        prompt: simPrompt.trim(),
      });
      setSimResult({
        reply: res.reply,
        model: res.model,
        tokensUsed: res.tokensUsed,
        latencyMs: res.latencyMs,
      });
      setBanner({
        type: 'ok',
        text: `Groq API Key verified cleanly (${res.model} · ${res.latencyMs}ms).`,
      });
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Groq API verification failed.' });
    } finally {
      setTestingGroq(false);
    }
  };

  const handleInboxReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvo?.contactPhone || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await themeLabApi.sendBaileysTest({
        phone: selectedConvo.contactPhone,
        message: replyText.trim(),
      });
      setReplyText('');
      const msgRes = await themeLabApi.getWhatsAppMessages(selectedConvo.id);
      setMessages(Array.isArray(msgRes?.data) ? msgRes.data : []);
      await fetchConversations();
    } catch (e: any) {
      setBanner({ type: 'err', text: e?.message || 'Failed to send reply.' });
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-5 w-full min-w-0 animate-in fade-in duration-200">
      {/* 1. TOP 3 STATUS CARDS (Baileys QR · Groq AI · Automation Recipients) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`rounded-2xl border border-slate-200 border-t-[3px] ${
            baileys.isConnected ? 'border-t-emerald-500' : 'border-t-amber-500'
          } bg-white p-4 shadow-theme-card`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Baileys WhatsApp Session
            </span>
            {baileys.isConnected ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold">
                <Wifi className="w-3 h-3" /> CONNECTED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold">
                <WifiOff className="w-3 h-3" /> {baileys.status}
              </span>
            )}
          </div>
          <div className="mt-2 text-lg font-bold text-[#0f172a] tabular-nums">
            {baileys.isConnected ? baileys.linkedPhone || 'Device Linked' : 'Not Linked Yet'}
          </div>
          <div className="text-xs text-[#64748b] mt-0.5 truncate">
            {baileys.isConnected
              ? `Device: ${baileys.pushName || 'WhatsApp Web'} · Ready for dispatch`
              : 'Click Generate QR Code below and scan with WhatsApp'}
          </div>
        </div>

        <div
          className={`rounded-2xl border border-slate-200 border-t-[3px] ${
            groqEnabled && hasStoredKey ? 'border-t-[#6d28d9]' : 'border-t-slate-300'
          } bg-white p-4 shadow-theme-card`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Groq AI Auto-Responder
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${
                groqEnabled && hasStoredKey
                  ? 'bg-violet-50 border-violet-200 text-[#6d28d9]'
                  : 'bg-slate-100 border-slate-200 text-[#64748b]'
              }`}
            >
              <Bot className="w-3 h-3" />
              {groqEnabled && hasStoredKey ? 'AUTO-REPLY ON' : 'DISABLED'}
            </span>
          </div>
          <div className="mt-2 text-lg font-bold text-[#0f172a] truncate">{groqModel}</div>
          <div className="text-xs text-[#64748b] mt-0.5">
            {hasStoredKey
              ? `Key Saved (${maskedKey}) · Scope: ${
                  groqScope === 'AUTOMATION_RECIPIENTS_ONLY' ? 'Automation Numbers' : 'All Inbound'
                }`
              : 'Add Groq API key in Groq AI Agent tab'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 border-t-[3px] border-t-indigo-500 bg-white p-4 shadow-theme-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                Automation Hub Targets
              </span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10.5px] font-bold">
                SYNCED
              </span>
            </div>
            <div className="mt-2 text-lg font-bold text-indigo-700 tabular-nums">
              {automationPhonesCount} WhatsApp Number(s)
            </div>
            <div className="text-xs text-[#64748b] mt-0.5">
              Configured inside Automation Hub workflows
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('automation-hub')}
            className="mt-2 text-left text-xs font-bold text-[#6d28d9] hover:underline"
          >
            Manage Numbers in Automation Hub →
          </button>
        </div>
      </div>

      {/* 2. NAVIGATION TABS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'qr-link' as StudioTab, label: 'WhatsApp QR Link (Baileys)', icon: QrCode },
            { id: 'groq-setup' as StudioTab, label: 'Groq AI Agent Setup', icon: Sparkles },
            {
              id: 'inbox' as StudioTab,
              label: `Live WhatsApp Chats (${conversations.length})`,
              icon: MessageSquare,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#6d28d9] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0f172a] hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            fetchStatusAndGroq();
            fetchConversations();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#334155] hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </button>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* TAB 1: BAILEYS QR SCANNER + QUICK SEND TEST */}
      {activeTab === 'qr-link' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 6 Cols: QR Code Pairing Card */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#0f172a]">
                Scan QR to Link Owner Executive WhatsApp (Full DB &amp; Advisory AI)
              </h3>
              <p className="text-xs text-[#64748b] mt-1">
                Link the Owner/Executive WhatsApp here. Message this number to ask about today&apos;s sales, revenue, ROAS, bleeder campaigns, or what to improve across all companies.
              </p>
            </div>

            {baileys.lastError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {baileys.lastError}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 flex flex-col items-center justify-center min-h-[300px] text-center">
              {baileys.isConnected ? (
                <div className="space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div>
                    <div className="text-lg font-bold text-[#0f172a] tabular-nums">
                      {baileys.linkedPhone || 'Connected'}
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 mt-0.5">
                      Baileys Session Active ({baileys.pushName || 'WhatsApp Linked'})
                    </div>
                  </div>
                  <p className="text-xs text-[#64748b] max-w-xs mx-auto">
                    Automation Hub templates will dispatch directly from this WhatsApp number, and Groq AI Agent will listen for replies.
                  </p>
                  <button
                    type="button"
                    disabled={disconnecting}
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Power className="w-3.5 h-3.5" />
                    {disconnecting ? 'Disconnecting...' : 'Disconnect Device'}
                  </button>
                </div>
              ) : baileys.qrDataUrl ? (
                <div className="space-y-3">
                  <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm inline-block">
                    <img
                      src={baileys.qrDataUrl}
                      alt="WhatsApp Baileys QR Code"
                      className="w-60 h-60 object-contain"
                    />
                  </div>
                  <div className="text-xs font-semibold text-[#6d28d9] flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Waiting for phone scan (auto-refreshing)...
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-violet-50 border border-violet-200 text-[#6d28d9] flex items-center justify-center mx-auto">
                    <QrCode className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0f172a]">No WhatsApp Session Active</div>
                    <p className="text-xs text-[#64748b] mt-1">
                      Generate a live QR code to link your WhatsApp number via Baileys.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={connectingQr}
                    onClick={handleGenerateQr}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    {connectingQr ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <QrCode className="w-4 h-4" />
                    )}
                    {connectingQr ? 'Initializing Socket...' : 'Generate QR Code'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right 6 Cols: Quick Send Test + Automation Link */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#0f172a]">Quick Send &amp; Verify WhatsApp</h3>
              <p className="text-xs text-[#64748b] mt-0.5">
                Send a test message directly from your linked Baileys number, or dispatch saved templates from Automation Hub.
              </p>
            </div>

            <form onSubmit={handleSendTestMessage} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#334155] block mb-1.5">
                  Target WhatsApp Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3.5 py-2 text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#6d28d9] focus:bg-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#334155] block mb-1.5">
                  Test Message Text
                </label>
                <textarea
                  rows={4}
                  value={testMsg}
                  onChange={(e) => setTestMsg(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#0f172a] focus:outline-none focus:border-[#6d28d9] focus:bg-white"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="submit"
                  disabled={!baileys.isConnected || sendingTest}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingTest ? 'Sending...' : 'Send via Linked WhatsApp'}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveModule('automation-hub')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-200 bg-violet-50 text-[#6d28d9] text-xs font-bold hover:bg-violet-100"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Dispatch Automation Templates →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: GROQ AI AGENT CONFIGURATION & TESTER */}
      {activeTab === 'groq-setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: API Key + Scope + Prompt Form */}
          <form
            onSubmit={handleSaveGroq}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-[#0f172a]">Groq AI Auto-Reply Configuration</h3>
                <p className="text-xs text-[#64748b] mt-0.5">
                  Uses Groq ultra-fast inference (`openai/gpt-oss-120b` / `qwen/qwen3.8-27b`) to answer incoming WhatsApp messages with full PostgreSQL telemetry.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={groqEnabled}
                  onChange={(e) => setGroqEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-[#6d28d9]"
                />
                <span>{groqEnabled ? 'Agent Enabled' : 'Enable Agent'}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-[#334155] block mb-1.5">
                  Groq API Key {hasStoredKey && <span className="text-emerald-700 font-semibold">({maskedKey} saved)</span>}
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={groqApiKeyInput}
                    onChange={(e) => setGroqApiKeyInput(e.target.value)}
                    placeholder={hasStoredKey ? 'Enter new gsk_... key to rotate' : 'Paste gsk_... Groq API Key'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 py-2 text-xs font-mono text-[#0f172a] focus:outline-none focus:border-[#6d28d9] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-[#0f172a]"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#334155] block mb-1.5">Groq Model</label>
                <select
                  value={groqModel}
                  onChange={(e) => setGroqModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0f172a]"
                >
                  <option value="openai/gpt-oss-120b">openai/gpt-oss-120b (Recommended · 120B)</option>
                  <option value="openai/gpt-oss-20b">openai/gpt-oss-20b (Ultra Fast · 20B)</option>
                  <option value="qwen/qwen3.8-27b">qwen/qwen3.8-27b (Reasoning · 27B)</option>
                  <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
                  <option value="llama-3.1-8b-instant">llama-3.1-8b-instant</option>
                </select>
              </div>
            </div>

            {/* Reply Scope Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#334155] block">
                Who Should Groq Respond To on WhatsApp?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'AUTOMATION_RECIPIENTS_ONLY' as const,
                    title: 'Automation Hub Numbers Only',
                    sub: `Responds only to the ${automationPhonesCount} WhatsApp number(s) configured in Automation Hub templates.`,
                  },
                  {
                    id: 'ALL_INBOUND' as const,
                    title: 'All Inbound WhatsApp Chats',
                    sub: 'Responds to both Automation Hub numbers and incoming customer checkout queries.',
                  },
                ].map((opt) => {
                  const selected = groqScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGroqScope(opt.id)}
                      className={`text-left rounded-xl border-2 p-3.5 transition-all ${
                        selected
                          ? 'border-[#6d28d9] bg-violet-50/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#0f172a]">{opt.title}</div>
                      <div className="text-[11px] text-[#64748b] mt-0.5">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={groqIncludeTelemetry}
                onChange={(e) => setGroqIncludeTelemetry(e.target.checked)}
                className="rounded border-slate-300 text-[#6d28d9]"
              />
              Inject FULL live database telemetry (All Companies Sales, Meta Spend, ROAS, Bleeder Campaigns &amp; Growth Advisory) into Owner Groq context
            </label>

            <div>
              <label className="text-xs font-bold text-[#334155] block mb-1.5">
                Agent Instructions / System Prompt
              </label>
              <textarea
                rows={4}
                value={groqPrompt}
                onChange={(e) => setGroqPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#0f172a] focus:outline-none focus:border-[#6d28d9] focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingGroq}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold shadow-xs disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {savingGroq ? 'Saving...' : 'Save Groq Agent Config'}
              </button>
            </div>
          </form>

          {/* Right 5 Cols: Live Groq API Key Tester & Simulator */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#0f172a]">Test Groq API Key &amp; Live Context</h3>
              <p className="text-xs text-[#64748b] mt-0.5">
                Verify your `gsk_...` key directly and preview how Groq responds using real GlobalInch numbers.
              </p>
            </div>

            <textarea
              rows={3}
              value={simPrompt}
              onChange={(e) => setSimPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#0f172a]"
            />

            <button
              type="button"
              disabled={testingGroq}
              onClick={handleTestGroq}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
            >
              {testingGroq ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-violet-300" />}
              {testingGroq ? 'Calling Groq API...' : 'Verify API Key & Simulate Reply'}
            </button>

            {simResult && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[10.5px] font-bold text-[#6d28d9]">
                  <span>{simResult.model}</span>
                  <span>
                    {simResult.tokensUsed} tokens · {simResult.latencyMs}ms
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[#0f172a] leading-relaxed">
                  {simResult.reply}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE WHATSAPP CONVERSATIONS & INBOX (WHATSAPP WEB GRADE UI) */}
      {activeTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm h-[620px]">
          {/* LEFT 4 COLS: CHATS SIDEBAR */}
          <div className="lg:col-span-4 border-r border-slate-200 flex flex-col bg-white min-h-0">
            <div className="bg-[#f0f2f5] px-4 py-3 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#00a884] text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                  WA
                </div>
                <div>
                  <div className="text-sm font-bold text-[#111b21] leading-tight">Chats</div>
                  <div className="text-[10.5px] text-[#667781] tabular-nums">
                    {conversations.length} active thread(s)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchConversations}
                className="p-2 rounded-full hover:bg-slate-200/70 text-[#54656f] transition-colors"
                title="Refresh conversations"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 border-b border-slate-100 bg-white shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#54656f] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search name or phone..."
                  className="w-full rounded-lg bg-[#f0f2f5] pl-9 pr-3 py-1.5 text-xs text-[#111b21] placeholder:text-[#667781] focus:outline-none focus:ring-1 focus:ring-[#00a884]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#667781]">
                  {conversations.length === 0
                    ? 'No WhatsApp chats logged yet. Message your linked number to start.'
                    : 'No chats match your search.'}
                </div>
              ) : (
                filteredConversations.map((c, idx) => {
                  const active = selectedConvo?.id === c.id;
                  const displayName = c.contactName || c.contactPhone || 'WhatsApp Contact';
                  const initials = String(displayName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'WA';
                  const avatarPalette = [
                    'bg-emerald-100 text-emerald-700',
                    'bg-violet-100 text-[#6d28d9]',
                    'bg-sky-100 text-sky-700',
                    'bg-amber-100 text-amber-800',
                  ][idx % 4];

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedConvo(c)}
                      className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors ${
                        active ? 'bg-[#f0f2f5]' : 'hover:bg-[#f5f6f6]'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${avatarPalette}`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#111b21] truncate">
                            {displayName}
                          </span>
                          <span
                            className={`text-[10.5px] tabular-nums shrink-0 ${
                              Number(c.unreadCount || 0) > 0
                                ? 'text-[#00a884] font-bold'
                                : 'text-[#667781]'
                            }`}
                          >
                            {c.lastMessageAt
                              ? new Date(c.lastMessageAt).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-[11px] font-mono text-[#667781] truncate">
                            {c.contactPhone}
                          </span>
                          {Number(c.unreadCount || 0) > 0 && (
                            <span className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-[#00a884] text-white text-[10px] font-bold inline-flex items-center justify-center">
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT 8 COLS: WHATSAPP THREAD CANVAS */}
          <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#efeae2]">
            {selectedConvo ? (
              <>
                {/* WhatsApp Chat Header */}
                <div className="bg-[#f0f2f5] border-b border-slate-200/90 px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#00a884]/15 text-[#008069] flex items-center justify-center font-bold text-xs shrink-0">
                      {(selectedConvo.contactName || selectedConvo.contactPhone || 'WA')
                        .replace(/[^a-zA-Z0-9]/g, '')
                        .slice(0, 2)
                        .toUpperCase() || 'WA'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#111b21] truncate">
                        {selectedConvo.contactName || selectedConvo.contactPhone}
                      </div>
                      <div className="text-[11px] text-[#667781] font-mono truncate">
                        {selectedConvo.contactPhone} · {baileys.isConnected ? 'Baileys Live' : 'Offline'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                        groqEnabled
                          ? 'bg-violet-50 border-violet-200 text-[#6d28d9]'
                          : 'bg-white border-slate-200 text-[#64748b]'
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      {groqEnabled ? 'Groq Assistant ON' : 'Groq OFF'}
                    </span>
                  </div>
                </div>

                {/* WhatsApp Doodle Wallpaper Scroll Thread */}
                <div
                  className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5"
                  style={{
                    backgroundColor: '#efeae2',
                    backgroundImage:
                      'radial-gradient(rgba(17, 27, 33, 0.05) 1px, transparent 0)',
                    backgroundSize: '20px 20px',
                  }}
                >
                  {messages.map((m) => {
                    const inbound = m.senderType === 'CUSTOMER';
                    const isAi = m.senderType === 'AI_AGENT';
                    const timeStr = m.sentAt
                      ? new Date(m.sentAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                    return (
                      <div key={m.id} className={`flex ${inbound ? 'justify-start' : 'justify-end'}`}>
                        <div
                          className={`relative max-w-[80%] sm:max-w-[72%] rounded-xl px-3.5 py-2 text-[12.5px] leading-relaxed shadow-[0_1px_1px_rgba(11,20,26,0.13)] ${
                            inbound
                              ? 'bg-white text-[#111b21] rounded-tl-xs'
                              : isAi
                              ? 'bg-[#ede9fe] border border-violet-200/80 text-[#1e1b4b] rounded-tr-xs'
                              : 'bg-[#d9fdd3] text-[#111b21] rounded-tr-xs'
                          }`}
                        >
                          {!inbound && (
                            <div
                              className={`flex items-center gap-1 text-[10px] font-bold mb-0.5 ${
                                isAi ? 'text-[#6d28d9]' : 'text-[#008069]'
                              }`}
                            >
                              {isAi ? (
                                <>
                                  <Sparkles className="w-2.5 h-2.5" />
                                  <span>Groq Assistant ({m.aiModel || groqModel})</span>
                                </>
                              ) : (
                                <span>You · Manual / Automation</span>
                              )}
                            </div>
                          )}

                          <div className="whitespace-pre-wrap break-words">
                            {renderWhatsAppFormattedText(m.content)}
                          </div>

                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781] tabular-nums">
                            <span>{timeStr}</span>
                            {!inbound && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* WhatsApp Composer Footer */}
                <form
                  onSubmit={handleInboxReply}
                  className="bg-[#f0f2f5] border-t border-slate-200/90 px-4 py-2.5 flex items-center gap-2.5 shrink-0"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type a WhatsApp message..."
                    className="flex-1 rounded-full border border-slate-200/80 bg-white px-4 py-2.5 text-xs text-[#111b21] placeholder:text-[#667781] focus:outline-none focus:border-[#00a884]"
                  />
                  <button
                    type="submit"
                    disabled={!baileys.isConnected || sendingReply || !replyText.trim()}
                    className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#008f70] text-white inline-flex items-center justify-center shadow-xs disabled:opacity-45 shrink-0 transition-colors"
                    title="Send WhatsApp Message"
                  >
                    {sendingReply ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </>
            ) : (
              <div
                className="flex-1 flex flex-col items-center justify-center text-center p-8"
                style={{
                  backgroundColor: '#efeae2',
                  backgroundImage:
                    'radial-gradient(rgba(17, 27, 33, 0.045) 1px, transparent 0)',
                  backgroundSize: '20px 20px',
                }}
              >
                <div className="w-14 h-14 rounded-2xl bg-white/90 border border-slate-200 flex items-center justify-center shadow-xs mb-3">
                  <MessageSquare className="w-6 h-6 text-[#00a884]" />
                </div>
                <div className="text-sm font-bold text-[#111b21]">LeadPulse WhatsApp Live Desk</div>
                <p className="text-xs text-[#54656f] mt-1 max-w-xs">
                  Select a contact on the left to inspect inbound messages, Groq Assistant responses, or send manual replies via Baileys.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
