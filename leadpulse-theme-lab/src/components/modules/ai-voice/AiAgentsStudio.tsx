'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { themeLabApi } from '../../../lib/api';
import { WorkflowCanvasStudio } from './WorkflowCanvasStudio';
import {
  Bot,
  Plus,
  Edit3,
  Trash2,
  X,
  Sparkles,
  Volume2,
  PhoneIncoming,
  PhoneOutgoing,
  Loader2,
  ChevronDown,
  Check,
  Layers,
} from 'lucide-react';

interface DropdownOption {
  value: string;
  label: string;
}

function SleekDropdown({
  value,
  options,
  onChange,
  placeholder = 'Select...',
}: {
  value: string;
  options: DropdownOption[];
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const active = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-[13px] font-medium text-[#0f172a] transition-all ${
          open ? 'border-[#6d28d9] ring-2 ring-[#6d28d9]/15' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <span className="truncate">{active ? active.label : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-[140] rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 max-h-56 overflow-y-auto">
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2 text-[13px] text-left transition-colors ${
                  selected ? 'bg-slate-100/90 font-semibold text-[#0f172a]' : 'text-[#334155] hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 text-[#6d28d9] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const DEFAULT_VOICES = [
  { id: 'aayan_hi_conversational', label: 'Aayan' },
  { id: 'aditya_hi_conversational', label: 'Aditya' },
  { id: 'amelia_en_conversational', label: 'Amelia' },
  { id: 'amit_hi_conversational', label: 'Amit' },
  { id: 'anand_hi_conversational', label: 'Anand' },
  { id: 'arnab_bn_conversational', label: 'Arnab' },
  { id: 'ashutosh_hi_conversational', label: 'Ashutosh' },
  { id: 'bhavik_gu_conversational', label: 'Bhavik' },
  { id: 'chaitra_kn_conversational', label: 'Chaitra' },
  { id: 'chetan_hi_conversational', label: 'Chetan' },
  { id: 'dev_hi_conversational', label: 'Dev' },
  { id: 'deven_mr_conversational', label: 'Deven' },
  { id: 'ishita_mr_conversational', label: 'Ishita' },
  { id: 'kabir_hi_conversational', label: 'Kabir' },
  { id: 'kavitha_te_conversational', label: 'Kavitha' },
  { id: 'kavya_hi_conversational', label: 'Kavya' },
  { id: 'manan_hi_conversational', label: 'Manan' },
  { id: 'mani_te_conversational', label: 'Mani' },
  { id: 'mohit_hi_conversational', label: 'Mohit' },
  { id: 'nilesh_hi_conversational', label: 'Nilesh' },
  { id: 'pooja_hi_conversational', label: 'Pooja' },
  { id: 'rahul_hi_conversational', label: 'Rahul' },
  { id: 'ritu_hi_conversational', label: 'Ritu' },
  { id: 'roopa_hi_conversational', label: 'Roopa' },
  { id: 'sarika_hi_conversational', label: 'Sarika' },
  { id: 'shreya_hi_conversational', label: 'Shreya' },
  { id: 'simran_pa_conversational', label: 'Simran' },
  { id: 'sophia_en_conversational', label: 'Sophia' },
  { id: 'sumit_hi_conversational', label: 'Sumit' },
  { id: 'tarun_hi_conversational', label: 'Tarun' },
  { id: 'zarina_hi_conversational', label: 'Zarina' },
];

const DEFAULT_LANGUAGES = [
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'en-IN', label: 'English' },
  { code: 'pa-IN', label: 'Punjabi' },
  { code: 'bn-IN', label: 'Bangla' },
  { code: 'gu-IN', label: 'Gujarati' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'mr-IN', label: 'Marathi' },
  { code: 'te-IN', label: 'Telugu' },
];

interface AiAgentsStudioProps {
  agents: any[];
  selectedCompany: string;
  selectedVertical: string;
  onReload: () => void;
  onBanner: (b: { type: 'ok' | 'err'; text: string } | null) => void;
}

export const AiAgentsStudio: React.FC<AiAgentsStudioProps> = ({
  agents,
  selectedCompany,
  selectedVertical,
  onReload,
  onBanner,
}) => {
  const [options, setOptions] = useState<any>({
    tools: [],
    knowledgeDocs: [],
    phoneNumbers: [],
    voices: DEFAULT_VOICES,
    languages: DEFAULT_LANGUAGES,
  });

  // 2 Separate Lists: 'LEADPULSE' (Default workspace agents) vs 'AITELEMATE' (Remote synced account agents)
  const [listScope, setListScope] = useState<'LEADPULSE' | 'AITELEMATE'>('LEADPULSE');
  const [activeCanvasAgent, setActiveCanvasAgent] = useState<Record<string, any> | null>(null);

  const [showCreatePopup, setShowCreatePopup] = useState(false);
  const [creating, setCreating] = useState(false);
  const [savingCanvas, setSavingCanvas] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [createForm, setCreateForm] = useState({
    name: '',
    callType: 'inbound' as 'inbound' | 'outbound',
    useCase: '',
    ttsVoice: 'aditya_hi_conversational',
    ttsLanguage: 'hi-IN',
    prompt: '',
  });

  useEffect(() => {
    themeLabApi
      .getAiVoiceAgentOptions()
      .then((res) => {
        if (res?.data) setOptions((prev: any) => ({ ...prev, ...res.data }));
      })
      .catch(() => null);
  }, [selectedCompany, selectedVertical]);

  const openCreatePopup = () => {
    setCreateForm({
      name: '',
      callType: 'inbound',
      useCase: '',
      ttsVoice: 'aditya_hi_conversational',
      ttsLanguage: 'hi-IN',
      prompt: '',
    });
    setShowCreatePopup(true);
  };

  const handleConfirmCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim() || !createForm.useCase.trim() || !createForm.prompt.trim()) return;
    setCreating(true);
    try {
      const res = await themeLabApi.saveAiVoiceAgent({
        name: createForm.name.trim(),
        callType: createForm.callType,
        useCase: createForm.useCase.trim(),
        ttsVoice: createForm.ttsVoice,
        ttsLanguage: createForm.ttsLanguage,
        activityDescription: createForm.prompt.trim(),
        prompt: createForm.prompt.trim(),
        publishNow: true,
      });

      const createdId = res?.id || res?.agent?.id;
      let detail = res?.agent || null;
      if (createdId && (!detail?.nodes || detail.nodes.length === 0)) {
        const dRes = await themeLabApi.getAiVoiceAgentDetail(createdId).catch(() => null);
        if (dRes?.data) detail = dRes.data;
      }

      setShowCreatePopup(false);
      setListScope('LEADPULSE');
      setActiveCanvasAgent(
        detail || {
          id: createdId,
          name: createForm.name.trim(),
          callType: createForm.callType,
          useCase: createForm.useCase.trim(),
          ttsVoice: createForm.ttsVoice,
          ttsLanguage: createForm.ttsLanguage,
          prompt: createForm.prompt.trim(),
          nodes: [],
          edges: [],
        }
      );
      onBanner({
        type: 'ok',
        text: `Agent "${createForm.name}" created with live 5-node workflow canvas!`,
      });
      onReload();
    } catch (err: any) {
      onBanner({ type: 'err', text: err?.message || 'Failed to create Voice Agent' });
    } finally {
      setCreating(false);
    }
  };

  const openAgentCanvas = async (agent: any) => {
    setLoadingDetailId(agent.id);
    try {
      const res = await themeLabApi.getAiVoiceAgentDetail(agent.id);
      setActiveCanvasAgent(res?.data || agent);
    } catch {
      setActiveCanvasAgent(agent);
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleSaveCanvas = async (payload: Record<string, any>) => {
    setSavingCanvas(true);
    try {
      const res = await themeLabApi.saveAiVoiceAgent(payload);
      onBanner({
        type: 'ok',
        text: res?.syncedToProvider
          ? `Workflow for "${payload.name}" saved & published live to AiTeleMate!`
          : `Workflow for "${payload.name}" saved locally.`,
      });
      if (res?.agent) setActiveCanvasAgent(res.agent);
      onReload();
    } catch (err: any) {
      onBanner({ type: 'err', text: err?.message || 'Failed to save workflow' });
    } finally {
      setSavingCanvas(false);
    }
  };

  const handleDelete = async (agent: any) => {
    if (!window.confirm(`Delete voice agent "${agent.name}"?`)) return;
    setDeletingId(agent.id);
    try {
      await themeLabApi.deleteAiVoiceAgent(agent.id);
      onBanner({ type: 'ok', text: `Voice Agent "${agent.name}" deleted.` });
      onReload();
    } catch (err: any) {
      onBanner({ type: 'err', text: err?.message || 'Failed to delete agent' });
    } finally {
      setDeletingId(null);
    }
  };

  const leadpulseAgents = agents.filter((a) => a.origin === 'LEADPULSE' || a.source === 'LOCAL');
  const remoteAgents = agents.filter((a) => a.origin !== 'LEADPULSE' && a.source === 'AITELEMATE');
  const shownAgents = listScope === 'LEADPULSE' ? leadpulseAgents : remoteAgents;

  if (activeCanvasAgent) {
    return (
      <WorkflowCanvasStudio
        agent={activeCanvasAgent}
        options={options}
        saving={savingCanvas}
        onBack={() => setActiveCanvasAgent(null)}
        onSave={handleSaveCanvas}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* HEADER + 2 SEPARATE VIEW SWITCHER */}
      <div className="bg-white rounded-2xl p-5 border border-[#eef0f6] shadow-theme-card flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div>
            <h3 className="text-sm font-bold text-[#0f172a]">Voice Agents ({shownAgents.length})</h3>
            <p className="text-xs text-[#64748b]">
              Manage LeadPulse workflow agents separately from external AiTeleMate account agents ({selectedCompany} · {selectedVertical}).
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80 gap-1">
            <button
              type="button"
              onClick={() => setListScope('LEADPULSE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                listScope === 'LEADPULSE' ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              LeadPulse Agents ({leadpulseAgents.length})
            </button>
            <button
              type="button"
              onClick={() => setListScope('AITELEMATE')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                listScope === 'AITELEMATE' ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> AiTeleMate Account Agents ({remoteAgents.length})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreatePopup}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" /> Create Voice Agent
        </button>
      </div>

      {/* AGENT CARDS GRID */}
      {shownAgents.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-[#eef0f6] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#6d28d9] flex items-center justify-center mx-auto">
            <Bot className="w-5 h-5" />
          </div>
          <div className="text-sm font-bold text-[#0f172a]">
            {listScope === 'LEADPULSE' ? 'No LeadPulse Voice Agents created yet' : 'No external AiTeleMate agents found'}
          </div>
          <p className="text-xs text-[#64748b] max-w-md mx-auto">
            {listScope === 'LEADPULSE'
              ? 'Click Create Voice Agent to launch a custom visual 5-node AI calling workflow for this workspace.'
              : 'Your AiTeleMate account has no extra unlinked agents.'}
          </p>
          {listScope === 'LEADPULSE' && (
            <button
              type="button"
              onClick={openCreatePopup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6d28d9] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Create First Agent
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {shownAgents.map((a: any) => (
            <div
              key={a.id}
              className="bg-white rounded-2xl p-4 border border-[#eef0f6] shadow-theme-card flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="text-sm font-bold text-[#0f172a] truncate">{a.name}</h4>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                          a.origin === 'LEADPULSE'
                            ? 'bg-purple-50 text-[#6d28d9] border border-purple-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {a.origin === 'LEADPULSE' ? 'LeadPulse' : 'AiTeleMate'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#6d28d9]">
                        {a.callType === 'inbound' ? <PhoneIncoming className="w-3 h-3" /> : <PhoneOutgoing className="w-3 h-3" />}
                        {a.callType === 'inbound' ? 'Inbound' : 'Outbound'}
                      </span>
                      <span className="text-[11px] text-[#475569] font-medium truncate">· {a.useCase || 'Campaign Call'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAgentCanvas(a)}
                      disabled={loadingDetailId === a.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-purple-50 border border-slate-200 hover:border-purple-200 text-xs font-bold text-[#0f172a]"
                    >
                      {loadingDetailId === a.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Edit3 className="w-3 h-3" />}
                      Workflow
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(a)}
                      disabled={deletingId === a.id}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100"
                      title="Delete agent"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#475569] bg-slate-50 rounded-xl p-3 border border-slate-100 line-clamp-3">
                  {a.prompt || 'No opening prompt configured yet.'}
                </p>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-[#64748b] pt-1 border-t border-slate-100">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-[#6d28d9]" />
                  {a.ttsVoice || a.voiceLabel || 'Aditya'} · {a.ttsLanguage || 'hi-IN'}
                </span>
                <span className="font-semibold text-emerald-700">{String(a.status || 'active').toUpperCase()}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CENTERED FULL-VIEWPORT PORTAL MODAL (BLURS SIDEBAR + HEADER CLEANLY, NEVER CLIPPED) */}
      {showCreatePopup &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleConfirmCreate}
              className="bg-white rounded-2xl border border-slate-200/90 max-w-[520px] w-full max-h-[92vh] overflow-y-auto p-5 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 text-[#6d28d9] flex items-center justify-center shrink-0">
                    <Bot className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-bold text-[#0f172a] leading-snug">Create Voice Agent</h3>
                    <p className="text-[12px] text-[#64748b] mt-0.5">
                      Set your agent&apos;s name, direction, voice, language and instructions.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreatePopup(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                  Agent Name <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Enter agent name"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[13px] text-[#0f172a] placeholder:text-slate-400 focus:outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Call Direction <span className="text-rose-500">*</span>
                  </label>
                  <SleekDropdown
                    value={createForm.callType}
                    onChange={(val) => setCreateForm((p) => ({ ...p, callType: val as 'outbound' | 'inbound' }))}
                    options={[
                      { value: 'inbound', label: 'Inbound' },
                      { value: 'outbound', label: 'Outbound' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Use Case <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={createForm.useCase}
                    onChange={(e) => setCreateForm((p) => ({ ...p, useCase: e.target.value }))}
                    placeholder="e.g. Customer Support, Lead Qualific..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px] text-[#0f172a] placeholder:text-slate-400 focus:outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Voice <span className="text-rose-500">*</span>
                  </label>
                  <SleekDropdown
                    value={createForm.ttsVoice}
                    onChange={(val) => setCreateForm((p) => ({ ...p, ttsVoice: val }))}
                    options={(options.voices?.length ? options.voices : DEFAULT_VOICES).map((v: any) => ({
                      value: v.id,
                      label: v.label,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Language <span className="text-rose-500">*</span>
                  </label>
                  <SleekDropdown
                    value={createForm.ttsLanguage}
                    onChange={(val) => setCreateForm((p) => ({ ...p, ttsLanguage: val }))}
                    options={(options.languages?.length ? options.languages : DEFAULT_LANGUAGES).map((l: any) => ({
                      value: l.code,
                      label: l.label,
                    }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                  System Prompt <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={createForm.prompt}
                  onChange={(e) => setCreateForm((p) => ({ ...p, prompt: e.target.value }))}
                  placeholder="Describe how the agent should speak, its objective, and what tasks it performs..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px] text-[#0f172a] placeholder:text-slate-400 focus:outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowCreatePopup(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !createForm.name.trim() || !createForm.useCase.trim() || !createForm.prompt.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] disabled:bg-[#6d28d9]/45 disabled:cursor-not-allowed text-white text-[13px] font-semibold shadow-sm transition-colors"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Confirm &amp; Create Agent
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
