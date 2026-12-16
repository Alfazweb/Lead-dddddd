import crypto from 'crypto';
import dns from 'dns';

dns.setDefaultResultOrder('ipv4first');

export type VoiceProviderId = 'MOCK_DUMMY' | 'AITELEMATE' | 'VAPI' | 'RETELL' | 'BLAND' | 'CUSTOM_REST';

export interface VoiceProviderCredentials {
  providerId: VoiceProviderId;
  providerLabel: string;
  baseUrl: string;
  apiKey: string;
  defaultAgentId?: string | null;
  defaultPhoneNumberId?: string | null;
  defaultTelephonyConfigId?: string | null;
  defaultCallerNumber?: string | null;
}

export interface NormalizedVoiceAnalytics {
  stats: {
    totalCalls: { value: number; subtitle: string; deltaPercent?: number };
    incomingCalls: { value: number; subtitle: string; successRate: string; avgDuration: string };
    outgoingCalls: { value: number; subtitle: string; successRate: string; avgDuration: string };
    contacts: { value: number; subtitle: string };
    campaigns: { value: number; subtitle: string; active: number; completed: number };
    appointmentsBooked: { value: number; subtitle: string };
    knowledgeBases: { value: number; subtitle: string };
    agents: { value: number; subtitle: string };
  };
  callActivity: {
    allSeries: Array<{ date: string; incoming: number; outgoing: number }>;
  };
  leadDistribution: Array<{ key: string; name: string; value: number }>;
  sentimentDistribution: Array<{ key: string; name: string; value: number }>;
  callTypeBreakdown: Array<{ key: string; name: string; value: number; subtitle?: string }>;
  credits?: number | null;
}

export interface NormalizedVoiceCall {
  id: string;
  providerId: VoiceProviderId;
  contactId?: string | null;
  campaignId?: string | null;
  campaignName?: string | null;
  agentName?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  fromNumber?: string | null;
  toNumber?: string | null;
  direction: 'inbound' | 'outbound';
  status: string;
  disposition?: string | null;
  durationSec: number;
  recordingUrl?: string | null;
  transcript?: string | null;
  messages?: any[] | null;
  aiSummary?: string | null;
  sentiment?: string | null;
  classification?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt?: string | null;
  errorMessage?: string | null;
}

export interface AgentWorkflowStageInput {
  id: string;
  name: string;
  prompt: string;
  transitionLabel?: string;
  transitionCondition?: string;
  allowInterrupt?: boolean;
  addGlobalPrompt?: boolean;
  toolUuids?: string[];
  documentUuids?: string[];
}

export interface AgentFullConfigInput {
  id?: string;
  name: string;
  callType?: string;
  useCase?: string;
  prompt: string;
  activityDescription?: string;
  globalPrompt?: string;
  ttsVoice?: string;
  ttsLanguage?: string;
  ttsSpeed?: string;
  maxCallDuration?: number;
  voicemailDetection?: boolean;
  ambientNoiseEnabled?: boolean;
  greetingType?: string;
  greeting?: string;
  allowInterrupt?: boolean;
  delayedStart?: boolean;
  delayedStartDuration?: number;
  endCallPrompt?: string;
  businessPolicy?: string;
  appointmentBooking?: boolean;
  transferPhoneNumber?: string | null;
  toolUuids?: string[];
  documentUuids?: string[];
  stages?: AgentWorkflowStageInput[];
  workflowNodes?: any[];
  workflowEdges?: any[];
  publishNow?: boolean;
}

export interface NormalizedVoiceTool {
  id: string;
  name: string;
  type: string;
  description: string;
  url?: string | null;
  method?: string | null;
  mttToolUuid?: string | null;
}

export interface NormalizedVoiceAgent {
  id: string;
  name: string;
  status: string;
  callType: string;
  useCase?: string | null;
  prompt?: string | null;
  voiceLabel?: string | null;
  ttsVoice?: string | null;
  ttsLanguage?: string | null;
  callerNumber?: string | null;
  createdAt?: string | null;
  raw?: any;
}

export interface NormalizedVoiceCampaign {
  id: string;
  name: string;
  state: string;
  agentId?: string | null;
  agentName?: string | null;
  sourceType?: string | null;
  totalContacts: number;
  processedContacts: number;
  failedContacts: number;
  progressPercentage: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface NormalizedKnowledgeDoc {
  id: string;
  name: string;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  status: string;
  vectorChunks?: number | null;
  fileUrl?: string | null;
  usedBy?: string[];
  createdAt?: string | null;
}

export interface NormalizedVoiceLead {
  id: string;
  callId?: string | null;
  contactId?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  stage: string;
  aiCategory: string;
  leadScore: number;
  sentiment?: string | null;
  aiSummary?: string | null;
  aiNextAction?: string | null;
  createdAt?: string | null;
}

export interface NormalizedPhoneNumber {
  id: string;
  phoneConfigId?: string | null;
  label?: string | null;
  number: string;
  agentId?: string | null;
  agentName?: string | null;
  provider?: string | null;
}

export interface AiVoiceProviderAdapter {
  readonly providerId: VoiceProviderId;
  getOverview(creds: VoiceProviderCredentials): Promise<{
    connected: boolean;
    analytics: NormalizedVoiceAnalytics;
    phoneNumbers: NormalizedPhoneNumber[];
    error?: string;
  }>;
  listCalls(creds: VoiceProviderCredentials, limit?: number): Promise<NormalizedVoiceCall[]>;
  getCallDetail(creds: VoiceProviderCredentials, callId: string): Promise<NormalizedVoiceCall | null>;
  listAgents(creds: VoiceProviderCredentials): Promise<NormalizedVoiceAgent[]>;
  getAgentDetail?(creds: VoiceProviderCredentials, agentId: string): Promise<any | null>;
  saveAgent(
    creds: VoiceProviderCredentials,
    input: AgentFullConfigInput
  ): Promise<{ ok: boolean; agent?: any; error?: string }>;
  deleteAgent?(creds: VoiceProviderCredentials, agentId: string): Promise<{ ok: boolean; error?: string }>;
  listTools?(creds: VoiceProviderCredentials): Promise<NormalizedVoiceTool[]>;
  listCampaigns(creds: VoiceProviderCredentials): Promise<NormalizedVoiceCampaign[]>;
  createCampaign(
    creds: VoiceProviderCredentials,
    input: {
      name: string;
      agentId: string;
      phoneNumberId?: string;
      telephonyConfigId?: string;
      customPrompt?: string;
      contacts: Array<{ name?: string; phone: string; email?: string; metadata?: Record<string, any> }>;
    }
  ): Promise<{ ok: boolean; campaign?: any; dispatchedCount: number; failedCount: number; errors?: string[] }>;
  listKnowledgeBase(creds: VoiceProviderCredentials): Promise<NormalizedKnowledgeDoc[]>;
  addKnowledgeText(
    creds: VoiceProviderCredentials,
    input: { title: string; content?: string; url?: string }
  ): Promise<{ ok: boolean; doc?: any; error?: string }>;
  listLeads(creds: VoiceProviderCredentials, limit?: number): Promise<NormalizedVoiceLead[]>;
  triggerSingleCall(
    creds: VoiceProviderCredentials,
    input: {
      phone: string;
      agentId: string;
      customerName?: string;
      phoneNumberId?: string;
      telephonyConfigId?: string;
      metadata?: Record<string, any>;
    }
  ): Promise<{ ok: boolean; call?: any; error?: string }>;
}

async function fetchJson(url: string, init: RequestInit = {}, timeoutMs = 6_500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const raw = await res.text();
    let data: any = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { raw };
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 502, data: { message: err?.message || 'Upstream network error' } };
  } finally {
    clearTimeout(timer);
  }
}

function emptyAnalytics(): NormalizedVoiceAnalytics {
  return {
    stats: {
      totalCalls: { value: 0, subtitle: 'No calls yet', deltaPercent: 0 },
      incomingCalls: { value: 0, subtitle: '0% Success · Avg 0s', successRate: '0%', avgDuration: '0s' },
      outgoingCalls: { value: 0, subtitle: '0% Success · Avg 0s', successRate: '0%', avgDuration: '0s' },
      contacts: { value: 0, subtitle: '0 Campaigns' },
      campaigns: { value: 0, subtitle: '0 Active', active: 0, completed: 0 },
      appointmentsBooked: { value: 0, subtitle: '0 Scheduled' },
      knowledgeBases: { value: 0, subtitle: '0 Chunks' },
      agents: { value: 0, subtitle: '0 Voice Agents' },
    },
    callActivity: { allSeries: [] },
    leadDistribution: [
      { key: 'hot', name: 'Hot Leads', value: 0 },
      { key: 'warm', name: 'Warm Leads', value: 0 },
      { key: 'cold', name: 'Cold Leads', value: 0 },
      { key: 'lost', name: 'Lost / DNC', value: 0 },
    ],
    sentimentDistribution: [
      { key: 'positive', name: 'Positive', value: 0 },
      { key: 'neutral', name: 'Neutral', value: 0 },
      { key: 'negative', name: 'Negative', value: 0 },
      { key: 'not_analysed', name: 'Not analysed', value: 0 },
    ],
    callTypeBreakdown: [
      { key: 'incoming', name: 'Inbound Direct', value: 0 },
      { key: 'outgoing', name: 'Campaign Outbound', value: 0 },
      { key: 'campaigns', name: 'Direct Dial', value: 0 },
    ],
    credits: null,
  };
}

function extractPromptFromAgent(a: any): string {
  const wfPrompt = a?.workflowDefinition?.nodes?.[0]?.data?.prompt || a?.workflow_definition?.nodes?.[0]?.data?.prompt;
  return String(wfPrompt || a?.activityDescription || a?.activity_description || a?.prompt || '').trim();
}

function normalizePhoneE164(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return `+${digits}`;
}

export class AiTelemateProviderAdapter implements AiVoiceProviderAdapter {
  readonly providerId: VoiceProviderId = 'AITELEMATE';

  private headers(creds: VoiceProviderCredentials) {
    return {
      Authorization: `Bearer ${creds.apiKey}`,
      'X-API-Key': creds.apiKey,
      'Content-Type': 'application/json',
    };
  }

  private base(creds: VoiceProviderCredentials) {
    return (creds.baseUrl || 'https://api.aitelemate.com/api/v1').replace(/\/+$/, '');
  }

  async getOverview(creds: VoiceProviderCredentials) {
    if (!creds.apiKey) {
      return { connected: false, analytics: emptyAnalytics(), phoneNumbers: [], error: 'Missing AITELEMATE_API_KEY' };
    }
    const headers = this.headers(creds);
    const base = this.base(creds);
    // Only fetch /credits and /phone-numbers (avoids slow 4.5s+ redundant /analytics & /phone-configs calls)
    const [crRes, phRes] = await Promise.all([
      fetchJson(`${base}/credits`, { headers }, 7_000),
      fetchJson(`${base}/phone-numbers`, { headers }, 7_000),
    ]);

    const creditsRaw = crRes.ok ? Number(crRes.data?.data?.credits ?? crRes.data?.credits) : NaN;
    const phoneNumbers: NormalizedPhoneNumber[] = [];
    const flatPhones: any[] = phRes.ok && Array.isArray(phRes.data?.data) ? phRes.data.data : [];
    for (const pn of flatPhones) {
      if (!pn?.id) continue;
      phoneNumbers.push({
        id: pn.id,
        phoneConfigId: pn.phoneConfigId || null,
        label: pn.label || pn.configName || 'Caller ID',
        number: pn.number || pn.phoneNumber || '',
        agentId: pn.agentId || null,
        agentName: pn.agentName || null,
        provider: pn.provider || 'voicelink',
      });
    }

    const connected = crRes.ok || phRes.ok;
    const baseAnalytics = emptyAnalytics();
    return {
      connected,
      analytics: {
        ...baseAnalytics,
        credits: Number.isFinite(creditsRaw) ? Math.round(creditsRaw) : null,
      },
      phoneNumbers,
      error: connected ? undefined : crRes.data?.message || `HTTP ${crRes.status}`,
    };
  }

  async listCalls(creds: VoiceProviderCredentials, limit = 50): Promise<NormalizedVoiceCall[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/calls?perPage=${Math.min(100, Math.max(10, limit))}`, {
      headers: this.headers(creds),
    });
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items.map((c) => ({
      id: c.id,
      providerId: 'AITELEMATE',
      contactId: c.contactId || null,
      campaignId: c.campaignId || null,
      campaignName: c.campaignName || null,
      agentName: c.agentName || null,
      contactName: c.contactName || null,
      contactEmail: c.requestedEmail || c.contactEmail || null,
      fromNumber: c.fromNumber || null,
      toNumber: c.toNumber || null,
      direction: c.callDirection === 'inbound' ? 'inbound' : 'outbound',
      status: String(c.status || 'unknown'),
      disposition: c.callDisposition || null,
      durationSec: Number(c.callDuration || 0),
      recordingUrl: c.recordingUrl || null,
      transcript: c.transcript || null,
      messages: Array.isArray(c.messages) ? c.messages : null,
      aiSummary: c.aiSummary || null,
      sentiment: c.sentiments || c.sentiment || null,
      classification: c.classification || null,
      startedAt: c.startedAt || c.createdAt || null,
      endedAt: c.endedAt || null,
      createdAt: c.createdAt || null,
      errorMessage: c.errorMessage || null,
    }));
  }

  async getCallDetail(creds: VoiceProviderCredentials, callId: string): Promise<NormalizedVoiceCall | null> {
    if (!creds.apiKey || !callId) return null;
    const res = await fetchJson(`${this.base(creds)}/calls/${encodeURIComponent(callId)}`, {
      headers: this.headers(creds),
    });
    const c = res.ok ? res.data?.data || res.data : null;
    if (!c?.id) return null;
    return {
      id: c.id,
      providerId: 'AITELEMATE',
      contactId: c.contactId || null,
      campaignId: c.campaignId || null,
      agentName: c.agentName || null,
      contactName: c.contactName || null,
      fromNumber: c.fromNumber || null,
      toNumber: c.toNumber || null,
      direction: c.callDirection === 'inbound' ? 'inbound' : 'outbound',
      status: String(c.status || 'unknown'),
      disposition: c.callDisposition || null,
      durationSec: Number(c.callDuration || 0),
      recordingUrl: c.recordingUrl || null,
      transcript: c.transcript || null,
      messages: Array.isArray(c.messages) ? c.messages : null,
      aiSummary: c.aiSummary || null,
      sentiment: c.sentiments || c.sentiment || null,
      classification: c.classification || null,
      createdAt: c.createdAt || null,
      errorMessage: c.errorMessage || null,
    };
  }

  async listAgents(creds: VoiceProviderCredentials): Promise<NormalizedVoiceAgent[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/agents?limit=50`, { headers: this.headers(creds) });
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items.map((a) => ({
      id: a.id,
      name: a.name || 'Unnamed Agent',
      status: a.status || 'active',
      callType: a.callType || 'outbound',
      useCase: a.useCase || null,
      prompt: extractPromptFromAgent(a),
      voiceLabel: a.ttsVoice || a.voiceName || a.voice || 'Sarvam Hindi',
      ttsVoice: a.ttsVoice || null,
      ttsLanguage: a.ttsLanguage || 'hi-IN',
      callerNumber: a.phoneNumber || null,
      createdAt: a.createdAt || null,
      raw: a,
    }));
  }

  async listTools(creds: VoiceProviderCredentials): Promise<NormalizedVoiceTool[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/tools`, { headers: this.headers(creds) }, 7_000);
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items
      .filter((t) => !t?.isDeleted)
      .map((t) => ({
        id: String(t.id),
        name: String(t.name || 'Tool'),
        type: String(t.type || 'http_api'),
        description: String(t.description || ''),
        url: t.url || t.definition?.config?.url || null,
        method: t.method || t.definition?.config?.method || null,
        mttToolUuid: t.mttToolUuid || null,
      }));
  }

  async getAgentDetail(creds: VoiceProviderCredentials, agentId: string): Promise<any | null> {
    if (!creds.apiKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(agentId)) return null;
    const res = await fetchJson(`${this.base(creds)}/agents/${encodeURIComponent(agentId)}`, { headers: this.headers(creds) }, 7_000);
    if (!res.ok) return null;
    const a = res.data?.data || res.data;
    if (!a?.id) return null;

    const nodes: any[] = Array.isArray(a.nodes) ? a.nodes : Array.isArray(a.workflowDefinition?.nodes) ? a.workflowDefinition.nodes : [];
    const edges: any[] = Array.isArray(a.edges) ? a.edges : Array.isArray(a.workflowDefinition?.edges) ? a.workflowDefinition.edges : [];
    const startNode = nodes.find((n) => n.type === 'startCall' || n.id === 'startCall' || n.data?.is_start);
    const globalNode = nodes.find((n) => n.type === 'globalNode' || n.id === 'globalNode');
    const endNode = nodes.find((n) => n.type === 'endCall' || n.id === 'endCall' || n.data?.is_end);
    const agentNodes = nodes.filter((n) => n.type === 'agentNode');

    const stages: AgentWorkflowStageInput[] = agentNodes.map((n) => {
      const edgeOut = edges.find((e) => e.source === n.id);
      return {
        id: String(n.id),
        name: String(n.data?.name || 'Conversation Stage'),
        prompt: String(n.data?.prompt || ''),
        transitionLabel: String(edgeOut?.data?.label || 'Continue'),
        transitionCondition: String(edgeOut?.data?.condition || ''),
        allowInterrupt: n.data?.allow_interrupt !== false,
        addGlobalPrompt: n.data?.add_global_prompt !== false,
        toolUuids: Array.isArray(n.data?.tool_uuids) ? n.data.tool_uuids : [],
        documentUuids: Array.isArray(n.data?.document_uuids) ? n.data.document_uuids : [],
      };
    });

    const caps = a.extraConfigurations?.capabilities || {};
    const nodeToolSet = new Set<string>(Array.isArray(caps.tool_ids) ? caps.tool_ids : []);
    const nodeDocSet = new Set<string>(Array.isArray(caps.document_ids) ? caps.document_ids : []);
    for (const n of nodes) {
      for (const u of n.data?.tool_uuids || []) nodeToolSet.add(String(u));
      for (const d of n.data?.document_uuids || []) nodeDocSet.add(String(d));
    }

    return {
      id: String(a.id),
      name: String(a.name || ''),
      status: String(a.status || 'active'),
      voicePublicationStatus: a.voicePublicationStatus || 'published',
      callType: String(a.callType || 'outbound'),
      useCase: String(a.useCase || 'Customer Support'),
      activityDescription: String(a.activityDescription || ''),
      prompt: String(startNode?.data?.prompt || a.activityDescription || ''),
      globalPrompt: String(globalNode?.data?.prompt || ''),
      greetingType: String(startNode?.data?.greeting_type || 'text'),
      greeting: String(startNode?.data?.greeting || ''),
      allowInterrupt: startNode?.data?.allow_interrupt !== false,
      delayedStart: Boolean(startNode?.data?.delayed_start),
      delayedStartDuration: Number(startNode?.data?.delayed_start_duration || 2),
      endCallPrompt: String(endNode?.data?.prompt || 'Say a polite farewell in the caller language and end the call.'),
      ttsProvider: a.ttsProvider || 'sarvam',
      ttsModel: a.ttsModel || 'bulbul:v4-flash',
      ttsVoice: a.ttsVoice || 'ishita_mr_conversational',
      ttsLanguage: a.ttsLanguage || 'hi-IN',
      ttsSpeed: String(a.ttsSpeed || '1'),
      maxCallDuration: Number(a.maxCallDuration || 300),
      voicemailDetection: Boolean(a.voicemailDetection),
      ambientNoiseEnabled: Boolean(a.ambientNoiseEnabled),
      appointmentBooking: Boolean(caps.appointment_booking),
      transferPhoneNumber: caps.transfer_phone_number || '',
      businessPolicy: String(a.workflow_configurations?.business_policy || ''),
      toolUuids: Array.from(nodeToolSet),
      documentUuids: Array.from(nodeDocSet),
      stages,
      nodes: nodes.map((n, idx) => ({
        id: String(n.id),
        type: String(n.type || 'agentNode'),
        position: n.position && typeof n.position.x === 'number' ? n.position : { x: 180, y: idx * 180 },
        data: n.data || {},
      })),
      edges: edges.map((e, idx) => ({
        id: String(e.id || `edge-${idx + 1}`),
        source: String(e.source),
        target: String(e.target),
        data: e.data || { label: 'Next', condition: '' },
      })),
      tools: Array.isArray(a.tools) ? a.tools.map((t: any) => ({ id: t.id, name: t.name, type: t.type, mttToolUuid: t.mttToolUuid })) : [],
    };
  }

  private buildWorkflowDefinition(input: AgentFullConfigInput) {
    if (Array.isArray(input.workflowNodes) && input.workflowNodes.length > 0) {
      return {
        nodes: input.workflowNodes.map((n, idx) => ({
          id: String(n.id || `node_${idx + 1}`),
          type: String(n.type || 'agentNode'),
          position: n.position && typeof n.position.x === 'number' ? n.position : { x: 120 + idx * 40, y: 80 + idx * 140 },
          data: {
            ...(n.data || {}),
            name: String(n.data?.name || n.type || `Node ${idx + 1}`),
            prompt: String(n.data?.prompt ?? ''),
            allow_interrupt: n.data?.allow_interrupt !== false,
            add_global_prompt: n.data?.add_global_prompt !== false,
          },
        })),
        edges: (Array.isArray(input.workflowEdges) ? input.workflowEdges : []).map((e, idx) => ({
          id: String(e.id || `edge_${idx + 1}`),
          source: String(e.source),
          target: String(e.target),
          data: {
            label: String(e.data?.label || 'Continue'),
            condition: String(e.data?.condition || ''),
          },
        })),
      };
    }

    const sharedTools = Array.isArray(input.toolUuids) ? input.toolUuids : [];
    const sharedDocs = Array.isArray(input.documentUuids) ? input.documentUuids : [];
    const nodes: any[] = [];
    const edges: any[] = [];

    if (input.globalPrompt && input.globalPrompt.trim()) {
      nodes.push({
        id: 'globalNode',
        type: 'globalNode',
        position: { x: -160, y: 80 },
        data: { name: 'Shared Persona and Rules', prompt: input.globalPrompt.trim() },
      });
    }

    nodes.push({
      id: 'startCall',
      type: 'startCall',
      position: { x: 180, y: 80 },
      data: {
        name: input.callType === 'inbound' ? 'Start Inbound Call' : 'Start Outbound Call',
        is_start: true,
        auto_advance: false,
        greeting_type: input.greetingType || 'text',
        greeting: input.greeting || '',
        allow_interrupt: input.allowInterrupt !== false,
        add_global_prompt: Boolean(input.globalPrompt && input.globalPrompt.trim()),
        delayed_start: Boolean(input.delayedStart),
        delayed_start_duration: Number(input.delayedStartDuration || 2),
        extraction_enabled: false,
        tool_uuids: sharedTools,
        document_uuids: sharedDocs,
        prompt: input.prompt,
      },
    });

    const stages = Array.isArray(input.stages) ? input.stages.filter((s) => s.name?.trim() || s.prompt?.trim()) : [];
    let prevId = 'startCall';
    stages.forEach((st, idx) => {
      const nodeId = st.id && st.id !== 'startCall' && st.id !== 'endCall' ? st.id : `agentNode${idx + 1}`;
      nodes.push({
        id: nodeId,
        type: 'agentNode',
        position: { x: 180, y: 240 + idx * 170 },
        data: {
          name: st.name || `Stage ${idx + 1}`,
          prompt: st.prompt || input.prompt,
          allow_interrupt: st.allowInterrupt !== false,
          add_global_prompt: st.addGlobalPrompt !== false,
          extraction_enabled: false,
          tool_uuids: st.toolUuids?.length ? st.toolUuids : sharedTools,
          document_uuids: st.documentUuids?.length ? st.documentUuids : sharedDocs,
        },
      });
      edges.push({
        id: `e_${prevId}_${nodeId}`,
        source: prevId,
        target: nodeId,
        data: {
          label: idx === 0 ? 'Move to Main Agenda' : st.transitionLabel || `Step ${idx + 1}`,
          condition: st.transitionCondition || 'Continue naturally once the caller responds or this step completes.',
        },
      });
      prevId = nodeId;
    });

    const endY = 240 + Math.max(1, stages.length) * 170;
    nodes.push({
      id: 'endCall',
      type: 'endCall',
      position: { x: 180, y: endY },
      data: {
        name: 'End Call',
        is_end: true,
        allow_interrupt: false,
        add_global_prompt: Boolean(input.globalPrompt && input.globalPrompt.trim()),
        extraction_enabled: false,
        prompt: input.endCallPrompt?.trim() || 'Say a polite dhanyavaad farewell in the caller language and close the call.',
      },
    });
    edges.push({
      id: `e_${prevId}_endCall`,
      source: prevId,
      target: 'endCall',
      data: { label: 'Finish', condition: 'Conversation completed, user declines, or link confirmed.' },
    });

    return { nodes, edges };
  }

  async saveAgent(creds: VoiceProviderCredentials, input: AgentFullConfigInput) {
    if (!creds.apiKey) {
      return { ok: false, error: 'Missing AITELEMATE_API_KEY' };
    }
    const headers = this.headers(creds);
    const base = this.base(creds);
    const isUuid = Boolean(input.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(input.id));
    let targetId = isUuid ? input.id : undefined;

    const hasExplicitWorkflow = Boolean(
      (Array.isArray(input.workflowNodes) && input.workflowNodes.length > 0) ||
        (Array.isArray(input.stages) && input.stages.length > 0)
    );
    const workflowDef = this.buildWorkflowDefinition(input);

    if (!targetId) {
      const create = await fetchJson(`${base}/agents`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: input.name,
          call_type: input.callType || 'outbound',
          use_case: input.useCase || 'LeadPulse AI Campaign Agent',
          activity_description: (input.activityDescription || input.prompt).slice(0, 1000),
          workflow_definition: workflowDef,
        }),
      });
      if (!create.ok) return { ok: false, error: create.data?.message || `AiTeleMate create agent HTTP ${create.status}` };
      const created = create.data?.data || create.data;
      targetId = created?.id ? String(created.id) : undefined;
      if (!targetId) return { ok: true, agent: created };
    } else if (hasExplicitWorkflow) {
      const corePutBody: Record<string, any> = {
        activity_description: (input.activityDescription || input.prompt).slice(0, 1000),
        workflow_definition: workflowDef,
      };
      if (input.name && input.name !== '__KEEP_NAME__') corePutBody.name = input.name;
      if (input.callType) corePutBody.call_type = input.callType;
      if (input.useCase) corePutBody.use_case = input.useCase;

      const upd = await fetchJson(`${base}/agents/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(corePutBody),
      });
      if (!upd.ok) return { ok: false, error: upd.data?.message || `AiTeleMate agent update HTTP ${upd.status}` };
    }

    if (input.publishNow !== false) {
      await fetchJson(`${base}/agents/${encodeURIComponent(targetId)}/publish`, { method: 'POST', headers }).catch(() => null);
    }
    const detail = await this.getAgentDetail(creds, targetId).catch(() => null);
    return { ok: true, agent: detail || { id: targetId, name: input.name } };
  }

  async deleteAgent(creds: VoiceProviderCredentials, agentId: string) {
    if (!creds.apiKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(agentId)) return { ok: true };
    const res = await fetchJson(`${this.base(creds)}/agents/${encodeURIComponent(agentId)}`, {
      method: 'DELETE',
      headers: this.headers(creds),
    });
    if (!res.ok && res.status !== 404) return { ok: false, error: res.data?.message || `HTTP ${res.status}` };
    return { ok: true };
  }

  async listCampaigns(creds: VoiceProviderCredentials): Promise<NormalizedVoiceCampaign[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/campaigns?limit=50`, { headers: this.headers(creds) });
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items.map((c) => ({
      id: c.id,
      name: c.name || 'AiTeleMate Campaign',
      state: c.state || c.remoteState || 'unknown',
      agentId: c.agentId || null,
      agentName: c.agentName || null,
      sourceType: c.sourceType || 'manual',
      totalContacts: Number(c.totalContacts || 0),
      processedContacts: Number(c.processedContacts || 0),
      failedContacts: Number(c.failedContacts || 0),
      progressPercentage: Number(c.progressPercentage || 0),
      createdAt: c.createdAt || null,
      updatedAt: c.updatedAt || null,
    }));
  }

  async createCampaign(
    creds: VoiceProviderCredentials,
    input: {
      name: string;
      agentId: string;
      phoneNumberId?: string;
      telephonyConfigId?: string;
      customPrompt?: string;
      contacts: Array<{ name?: string; phone: string; email?: string; metadata?: Record<string, any> }>;
    }
  ) {
    if (!creds.apiKey) {
      return { ok: false, dispatchedCount: 0, failedCount: input.contacts.length, errors: ['Missing AITELEMATE_API_KEY'] };
    }
    const headers = this.headers(creds);
    const base = this.base(creds);

const lastSyncedScriptSigByAgent = new Map<string, string>();
const cachedPhonePoolByKey = new Map<string, { phoneNumberId: string; telephonyConfigId?: string; ts: number }>();

    // Resolve live caller ID (prioritize +919429391615 or requested phoneNumberId, cached 5m for sub-second launch)
    let phoneNumberId = input.phoneNumberId || creds.defaultPhoneNumberId || undefined;
    let telephonyConfigId = input.telephonyConfigId || creds.defaultTelephonyConfigId || undefined;
    const poolCacheKey = `${base}:${creds.apiKey.slice(-6)}`;
    if (!phoneNumberId || !telephonyConfigId) {
      const cachedPool = cachedPhonePoolByKey.get(poolCacheKey);
      if (cachedPool && Date.now() - cachedPool.ts < 300_000) {
        phoneNumberId = phoneNumberId || cachedPool.phoneNumberId;
        telephonyConfigId = telephonyConfigId || cachedPool.telephonyConfigId;
      }
    }
    if (!phoneNumberId || !telephonyConfigId) {
      const phRes = await fetchJson(`${base}/phone-numbers`, { headers });
      const list: any[] = phRes.ok && Array.isArray(phRes.data?.data) ? phRes.data.data : [];
      const chosen =
        (phoneNumberId ? list.find((p) => p.id === phoneNumberId) : null) ||
        list.find((p) => String(p?.number || '').includes('9429391615')) ||
        list[0];
      if (chosen) {
        phoneNumberId = chosen.id;
        telephonyConfigId = telephonyConfigId || chosen.phoneConfigId;
        cachedPhonePoolByKey.set(poolCacheKey, { phoneNumberId: chosen.id, telephonyConfigId, ts: Date.now() });
      }
    }

    // Dynamically sync AiTeleMate agent startCall/globalNode script (exact brand, product, ₹ price, No-Payment vs Failed-Payment) before dialing
    const meta = (input.contacts?.[0]?.metadata || {}) as Record<string, any>;
    const hasMetaScript = Boolean(meta.product_plan || meta.amount_inr || input.customPrompt?.trim());
    if (hasMetaScript && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(input.agentId)) {
      const custName = String(input.contacts?.[0]?.name || '{{customer_name}}').trim() || '{{customer_name}}';
      const brand = String(meta.brand_name || 'GlobalInch AI Palmistry');
      const product = String(meta.product_plan || 'AI Palm Reading & Destiny Blueprint');
      const price = Number(meta.amount_inr || 999);
      const isNoPay = Boolean(meta.is_no_payment);
      const scriptSig = `${custName}|${brand}|${product}|${price}|${isNoPay}|${input.customPrompt || ''}`;
      if (lastSyncedScriptSigByAgent.get(input.agentId) !== scriptSig) {
        const detail = await this.getAgentDetail(creds, input.agentId).catch(() => null);
        if (detail && Array.isArray(detail.nodes) && detail.nodes.length > 0) {
          const greetingLine = isNoPay
            ? `Namaste ${custName} ji, main Rahul bol raha hu ${brand} se. Aapne abhi ₹${price} ki ${product} report ke liye details fill ki thi — kya main aapko report complete karne ke liye WhatsApp par payment link bhej du?`
            : `Namaste ${custName} ji, main Rahul bol raha hu ${brand} se. Aapki ₹${price} ki ${product} ki payment fail ho gayi hai — kya aap payment dobara complete karna chahte hain?`;
          const startPrompt = `Greet politely in concise male Hindi/Hinglish: "${greetingLine}" Wait for reply.`;
          const globalRulePrompt = `Tum Rahul ho — ${brand} ke male support advisor (Product: ${product}, Price: ₹${price}). Voice male hai, isliye hamesha male grammar use karo ("bol raha hu", "bhej raha hu"). Sirf ${product} aur exact price ₹${price} ki hi baat karo (kabhi ₹1,499 ya kisi aur product ka naam mat lo jab tak price ₹${price} na ho). Overfriendly ya lambi baatein mat karo — bilkul seedhi, respectful aur kaam ki baat 1-2 short sentences mein bolo. NEVER claim "link bhej diya hai" BEFORE calling send_live_payment_link_whatsapp_v3 and receiving delivered: true.${input.customPrompt?.trim() ? `\n\nContext Note: ${input.customPrompt.trim()}` : ''}`;

          const patchedNodes = detail.nodes.map((n: any) => {
            if (n.type === 'startCall' || n.id === 'startCall' || n.data?.is_start) {
              return {
                ...n,
                data: {
                  ...(n.data || {}),
                  greeting_type: 'custom',
                  greeting: greetingLine,
                  prompt: startPrompt,
                },
              };
            }
            if (n.type === 'globalNode' || n.id === 'globalNode') {
              return {
                ...n,
                data: {
                  ...(n.data || {}),
                  prompt: globalRulePrompt,
                },
              };
            }
            return n;
          });

          const saved = await this.saveAgent(creds, {
            id: input.agentId,
            name: '__KEEP_NAME__',
            prompt: startPrompt,
            activityDescription: startPrompt,
            globalPrompt: globalRulePrompt,
            greeting: greetingLine,
            greetingType: 'custom',
            workflowNodes: patchedNodes,
            workflowEdges: detail.edges || [],
            publishNow: true,
          }).catch(() => null);
          if (saved?.ok) lastSyncedScriptSigByAgent.set(input.agentId, scriptSig);
        }
      }
    }

    let dispatchedCount = 0;
    let failedCount = 0;
    const callIds: string[] = [];
    const errors: string[] = [];

    // Dispatch contacts cleanly in micro-batches of 3 via AiTeleMate POST /calls
    for (let i = 0; i < input.contacts.length; i += 3) {
      const chunk = input.contacts.slice(i, i + 3);
      const results = await Promise.all(
        chunk.map(async (c) => {
          const toNumber = normalizePhoneE164(c.phone);
          if (!toNumber || toNumber.length < 10) {
            return { ok: false, error: `Invalid phone: ${c.phone}` };
          }
          const payload: Record<string, any> = {
            to_number: toNumber,
            agent_id: input.agentId,
            request_id: crypto.randomUUID(),
            ...(phoneNumberId ? { phone_number_id: phoneNumberId } : {}),
            ...(telephonyConfigId ? { telephony_configuration_id: telephonyConfigId } : {}),
          };
          const res = await fetchJson(`${base}/calls`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            return { ok: false, error: `${toNumber}: ${res.data?.message || `HTTP ${res.status}`}` };
          }
          const callObj = res.data?.data || res.data;
          return { ok: true, callId: callObj?.id || callObj?.callId || callObj?.requestId || payload.request_id };
        })
      );

      for (const r of results) {
        if (r.ok) {
          dispatchedCount++;
          if (r.callId) callIds.push(String(r.callId));
        } else {
          failedCount++;
          if (r.error && errors.length < 5) errors.push(r.error);
        }
      }
    }

    return {
      ok: dispatchedCount > 0,
      campaign: {
        id: `camp-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name,
        phoneNumberId,
        telephonyConfigId,
        callIds,
      },
      dispatchedCount,
      failedCount,
      errors: errors.length ? errors : undefined,
    };
  }

  async listKnowledgeBase(creds: VoiceProviderCredentials): Promise<NormalizedKnowledgeDoc[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/knowledge-base`, { headers: this.headers(creds) });
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items.map((d) => ({
      id: d.id,
      name: d.name || d.title || 'Knowledge Doc',
      mimeType: d.mimeType || null,
      fileSizeBytes: d.fileSizeBytes ? Number(d.fileSizeBytes) : null,
      status: d.status || 'indexed',
      vectorChunks: Number(d.vectorChunks || d.chunksCount || 1),
      fileUrl: d.fileUrl || d.url || null,
      usedBy: Array.isArray(d.usedBy) ? d.usedBy : [],
      createdAt: d.createdAt || null,
    }));
  }

  async addKnowledgeText(creds: VoiceProviderCredentials, input: { title: string; content?: string; url?: string }) {
    if (!creds.apiKey) return { ok: false, error: 'Missing AITELEMATE_API_KEY' };
    const res = await fetchJson(`${this.base(creds)}/knowledge-base`, {
      method: 'POST',
      headers: this.headers(creds),
      body: JSON.stringify({
        name: input.title,
        title: input.title,
        content: input.content || '',
        url: input.url || undefined,
      }),
    });
    if (!res.ok) return { ok: false, error: res.data?.message || `HTTP ${res.status}` };
    return { ok: true, doc: res.data?.data || res.data };
  }

  async listLeads(creds: VoiceProviderCredentials, limit = 50): Promise<NormalizedVoiceLead[]> {
    if (!creds.apiKey) return [];
    const res = await fetchJson(`${this.base(creds)}/leads?perPage=${limit}`, { headers: this.headers(creds) });
    const items: any[] = res.ok ? res.data?.data?.items || res.data?.data || [] : [];
    return items.map((l) => ({
      id: l.id,
      callId: l.callId || null,
      contactId: l.contactId || null,
      name: l.name || null,
      phone: l.phone || null,
      email: l.email || null,
      stage: l.stage || 'new',
      aiCategory: l.aiCategory || 'warm',
      leadScore: Number(l.leadScore || 0),
      sentiment: l.sentiment || null,
      aiSummary: l.aiSummary || null,
      aiNextAction: l.aiNextAction || null,
      createdAt: l.createdAt || null,
    }));
  }

  async triggerSingleCall(
    creds: VoiceProviderCredentials,
    input: { phone: string; agentId: string; customerName?: string; phoneNumberId?: string; telephonyConfigId?: string; metadata?: Record<string, any> }
  ) {
    const res = await this.createCampaign(creds, {
      name: `Single Call (${input.customerName || input.phone})`,
      agentId: input.agentId,
      phoneNumberId: input.phoneNumberId,
      telephonyConfigId: input.telephonyConfigId,
      contacts: [{ name: input.customerName, phone: input.phone, metadata: input.metadata }],
    });
    return { ok: res.ok, call: res.campaign, error: res.errors?.[0] };
  }
}

export class DummyVoiceProviderAdapter implements AiVoiceProviderAdapter {
  readonly providerId: VoiceProviderId = 'MOCK_DUMMY';

  async getOverview(creds: VoiceProviderCredentials) {
    return {
      connected: true,
      phoneNumbers: [
        {
          id: 'dummy-caller-01',
          phoneConfigId: 'dummy-cfg-01',
          label: `${creds.providerLabel} (+910000000000)`,
          number: '+910000000000',
          provider: 'dummy_sandbox',
        },
      ],
      analytics: emptyAnalytics(),
    };
  }

  async listCalls(): Promise<NormalizedVoiceCall[]> {
    return [];
  }

  async getCallDetail(): Promise<NormalizedVoiceCall | null> {
    return null;
  }

  async listAgents(): Promise<NormalizedVoiceAgent[]> {
    return [];
  }

  async saveAgent(_creds: VoiceProviderCredentials, input: AgentFullConfigInput) {
    return {
      ok: true,
      agent: {
        id: input.id || `lp-agent-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name,
        callType: input.callType || 'outbound',
        useCase: input.useCase || 'Failed Checkout Recovery',
        prompt: input.prompt,
      },
    };
  }

  async listCampaigns(): Promise<NormalizedVoiceCampaign[]> {
    return [];
  }

  async createCampaign(
    _creds: VoiceProviderCredentials,
    input: {
      name: string;
      agentId: string;
      contacts: Array<{ name?: string; phone: string; email?: string; metadata?: Record<string, any> }>;
    }
  ) {
    return {
      ok: true,
      campaign: { id: `sim-camp-${crypto.randomUUID().slice(0, 8)}`, name: input.name, simulated: true },
      dispatchedCount: input.contacts.length,
      failedCount: 0,
    };
  }

  async listKnowledgeBase(): Promise<NormalizedKnowledgeDoc[]> {
    return [];
  }

  async addKnowledgeText(_creds: VoiceProviderCredentials, input: { title: string; content?: string; url?: string }) {
    return { ok: true, doc: { id: `lp-kb-${Date.now()}`, name: input.title } };
  }

  async listLeads(): Promise<NormalizedVoiceLead[]> {
    return [];
  }

  async triggerSingleCall(_creds: VoiceProviderCredentials, input: { phone: string; agentId: string; customerName?: string }) {
    return {
      ok: true,
      call: {
        id: `sim-call-${Date.now()}`,
        toNumber: input.phone,
        status: 'simulated_safe_no_call',
        message: 'DUMMY MODE: Call simulated locally — 0 real calls dialed.',
      },
    };
  }
}

export function getAdapterForProvider(providerId: VoiceProviderId): AiVoiceProviderAdapter {
  if (providerId === 'AITELEMATE') return new AiTelemateProviderAdapter();
  if (providerId === 'MOCK_DUMMY') return new DummyVoiceProviderAdapter();
  return new DummyVoiceProviderAdapter(); // All external live REST calls forced through safe dummy adapter until live mode is enabled
}
