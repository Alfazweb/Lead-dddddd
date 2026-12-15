'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Plus,
  Wrench,
  SlidersHorizontal,
  Save,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Lock,
  Unlock,
  Play,
  Globe2,
  Cpu,
  PhoneOff,
  Trash2,
  CheckCircle2,
  Loader2,
  BookOpen,
  Link2,
  FileText,
} from 'lucide-react';

export interface CanvasNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  data: { label: string; condition?: string };
}

interface WorkflowCanvasStudioProps {
  agent: Record<string, any>;
  options: {
    tools: any[];
    knowledgeDocs: any[];
    voices: any[];
    languages: any[];
  };
  onBack: () => void;
  onSave: (updatedPayload: Record<string, any>) => Promise<void>;
  saving: boolean;
}

const NODE_W = 264;
const NODE_H = 154;

export function buildDefaultFiveNodeGraph(agentName: string, callType: string, prompt: string): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const opener =
    prompt ||
    (callType === 'inbound'
      ? 'Greet caller warmly, state company name if available, ask their name and how you can assist today.'
      : 'Greet the user warmly, state company name and purpose of the call concisely, then move to Main Agenda.');
  return {
    nodes: [
      {
        id: 'startCall',
        type: 'startCall',
        position: { x: 460, y: 36 },
        data: {
          name: 'Start Call',
          is_start: true,
          allow_interrupt: true,
          add_global_prompt: true,
          greeting_type: 'text',
          greeting: '',
          prompt: opener,
        },
      },
      {
        id: 'globalNode',
        type: 'globalNode',
        position: { x: 80, y: 245 },
        data: {
          name: 'Global Rules',
          prompt: `Agent "${agentName || 'AI Assistant'}": Speak naturally in short, polite sentences. Never invent facts or confirm WhatsApp links before tool success.`,
        },
      },
      {
        id: 'agentNode1',
        type: 'agentNode',
        position: { x: 460, y: 245 },
        data: {
          name: 'Primary Agent',
          prompt: opener,
          allow_interrupt: true,
          add_global_prompt: true,
          tool_uuids: [],
          document_uuids: [],
        },
      },
      {
        id: 'agentNode2',
        type: 'agentNode',
        position: { x: 810, y: 335 },
        data: {
          name: 'Secondary Agent',
          prompt: 'Handle pricing questions, objections, or follow-up WhatsApp link delivery cleanly, then guide caller to completion.',
          allow_interrupt: true,
          add_global_prompt: true,
          tool_uuids: [],
          document_uuids: [],
        },
      },
      {
        id: 'endCall',
        type: 'endCall',
        position: { x: 460, y: 505 },
        data: {
          name: 'End Call',
          is_end: true,
          allow_interrupt: false,
          add_global_prompt: true,
          prompt: 'Say a brief polite dhanyavaad farewell in the caller language and close the call.',
        },
      },
    ],
    edges: [
      {
        id: 'auto-start-agentNode1',
        source: 'startCall',
        target: 'agentNode1',
        data: { label: 'Move to Main Agenda', condition: 'Move forward right after greeting or initial caller response.' },
      },
      {
        id: 'e3',
        source: 'agentNode1',
        target: 'agentNode2',
        data: { label: 'Escalate Secondary Flow', condition: 'Use when additional steps, objections, or link sharing are needed.' },
      },
      {
        id: 'e4',
        source: 'agentNode1',
        target: 'endCall',
        data: { label: 'Complete or Decline', condition: 'Caller issue resolved or caller declines further help.' },
      },
      {
        id: 'e5',
        source: 'agentNode2',
        target: 'endCall',
        data: { label: 'Complete or Decline', condition: 'Secondary flow finished or caller wants to end the call.' },
      },
    ],
  };
}

function layoutTreeNodes(rawNodes: any[], rawEdges: any[], agentName: string, callType: string, prompt: string): CanvasNode[] {
  if (!Array.isArray(rawNodes) || rawNodes.length === 0) {
    return buildDefaultFiveNodeGraph(agentName, callType, prompt).nodes;
  }

  const xs = rawNodes.map((n) => Number(n.position?.x || 0));
  const ys = rawNodes.map((n) => Number(n.position?.y || 0));
  const minDist = rawNodes.reduce((best, a, i) => {
    for (let j = i + 1; j < rawNodes.length; j++) {
      const dx = Math.abs(Number(a.position?.x || 0) - Number(rawNodes[j].position?.x || 0));
      const dy = Math.abs(Number(a.position?.y || 0) - Number(rawNodes[j].position?.y || 0));
      if (dx < 260 && dy < 170) return Math.min(best, dx + dy);
    }
    return best;
  }, 9999);

  if (minDist > 180 && Math.max(...xs) - Math.min(...xs) >= 350 && Math.max(...ys) - Math.min(...ys) >= 260) {
    return rawNodes.map((n, i) => ({
      id: String(n.id || `node_${i}`),
      type: String(n.type || 'agentNode'),
      position: { x: Number(n.position.x), y: Number(n.position.y) },
      data: n.data || {},
    }));
  }

  const edgesList = Array.isArray(rawEdges) ? rawEdges : [];
  const startNode = rawNodes.find((n) => n.type === 'startCall' || n.id === 'startCall') || rawNodes[0];
  const depthMap = new Map<string, number>();
  depthMap.set(String(startNode.id), 0);

  const queue = [String(startNode.id)];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curD = depthMap.get(cur) || 0;
    for (const e of edgesList) {
      if (String(e.source) === cur) {
        const tgt = String(e.target);
        const targetNode = rawNodes.find((n) => String(n.id) === tgt);
        if (targetNode?.type === 'endCall') continue;
        if (!depthMap.has(tgt) || (depthMap.get(tgt) || 0) < curD + 1) {
          depthMap.set(tgt, curD + 1);
          queue.push(tgt);
        }
      }
    }
  }

  const maxStageDepth = Math.max(1, ...Array.from(depthMap.values()));
  const layerBuckets = new Map<number, any[]>();

  for (const n of rawNodes) {
    const id = String(n.id);
    if (n.type === 'globalNode') continue;
    const d = n.type === 'endCall' ? maxStageDepth + 1 : depthMap.get(id) ?? 1;
    const bucket = layerBuckets.get(d) || [];
    bucket.push(n);
    layerBuckets.set(d, bucket);
  }

  const CENTER_X = 600;
  const posById = new Map<string, { x: number; y: number }>();

  for (const [depth, bucket] of Array.from(layerBuckets.entries())) {
    const spacing = 320;
    const totalW = (bucket.length - 1) * spacing;
    bucket.forEach((n, idx) => {
      posById.set(String(n.id), {
        x: Math.round(CENTER_X - totalW / 2 + idx * spacing - NODE_W / 2),
        y: 36 + depth * 225,
      });
    });
  }

  const globalNode = rawNodes.find((n) => n.type === 'globalNode');
  if (globalNode) {
    posById.set(String(globalNode.id), { x: 60, y: 265 });
  }

  return rawNodes.map((n, i) => ({
    id: String(n.id || `node_${i}`),
    type: String(n.type || 'agentNode'),
    position: posById.get(String(n.id)) || { x: 300 + i * 180, y: 200 },
    data: n.data || {},
  }));
}

export const WorkflowCanvasStudio: React.FC<WorkflowCanvasStudioProps> = ({
  agent,
  options,
  onBack,
  onSave,
  saving,
}) => {
  const initialNodes = useMemo(
    () => layoutTreeNodes(agent.nodes || [], agent.edges || [], agent.name || '', agent.callType || 'outbound', agent.prompt || agent.activityDescription || ''),
    [agent]
  );

  const [nodes, setNodes] = useState<CanvasNode[]>(initialNodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(() =>
    Array.isArray(agent.edges) && agent.edges.length > 0
      ? agent.edges.map((e: any, i: number) => ({
          id: String(e.id || `edge_${i}`),
          source: String(e.source),
          target: String(e.target),
          data: { label: String(e.data?.label || 'Next'), condition: String(e.data?.condition || '') },
        }))
      : buildDefaultFiveNodeGraph(agent.name || '', agent.callType || 'outbound', agent.prompt || '').edges
  );

  const [settings, setSettings] = useState<Record<string, any>>({
    name: agent.name || '',
    callType: agent.callType || 'outbound',
    useCase: agent.useCase || 'Customer Support',
    activityDescription: agent.activityDescription || agent.prompt || '',
    ttsVoice: agent.ttsVoice || 'aditya_hi_conversational',
    ttsLanguage: agent.ttsLanguage || 'hi-IN',
    ttsSpeed: String(agent.ttsSpeed || '1'),
    maxCallDuration: Number(agent.maxCallDuration || 300),
    voicemailDetection: Boolean(agent.voicemailDetection),
    ambientNoiseEnabled: Boolean(agent.ambientNoiseEnabled),
    appointmentBooking: Boolean(agent.appointmentBooking),
    transferPhoneNumber: agent.transferPhoneNumber || '',
    businessPolicy: agent.businessPolicy || '',
    toolUuids: Array.isArray(agent.toolUuids) ? agent.toolUuids : [],
    documentUuids: Array.isArray(agent.documentUuids) ? agent.documentUuids : [],
  });

  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.84);
  const [pan, setPan] = useState({ x: 80, y: 20 });
  const [locked, setLocked] = useState(false);

  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [nodeDraft, setNodeDraft] = useState<Record<string, any> | null>(null);
  const [edgeDraft, setEdgeDraft] = useState<{ label: string; condition: string } | null>(null);

  const [showToolsModal, setShowToolsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const nodeDragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number; moved: boolean } | null>(null);
  const nodeWasDraggedRef = useRef(false);
  const canvasWasDraggedRef = useRef(false);

  const fitView = useCallback(
    (targetNodes: CanvasNode[] = nodes) => {
      const el = canvasViewportRef.current;
      if (!el || targetNodes.length === 0) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) return;

      const minX = Math.min(...targetNodes.map((n) => n.position.x));
      const maxX = Math.max(...targetNodes.map((n) => n.position.x + NODE_W));
      const minY = Math.min(...targetNodes.map((n) => n.position.y));
      const maxY = Math.max(...targetNodes.map((n) => n.position.y + NODE_H));

      const contentW = Math.max(300, maxX - minX + 120);
      const contentH = Math.max(300, maxY - minY + 100);
      const fitZoom = Math.min(0.96, Math.max(0.45, Math.min((rect.width - 60) / contentW, (rect.height - 40) / contentH)));
      const centeredX = (rect.width - (maxX - minX) * fitZoom) / 2 - minX * fitZoom;
      const centeredY = Math.max(18, (rect.height - (maxY - minY) * fitZoom) / 2 - minY * fitZoom);
      setZoom(Number(fitZoom.toFixed(3)));
      setPan({ x: Math.round(centeredX), y: Math.round(centeredY) });
    },
    [nodes]
  );

  useEffect(() => {
    const t = setTimeout(() => fitView(initialNodes), 40);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.id]);

  // Smooth wheel zoom toward mouse cursor (no scrollbars anywhere)
  useEffect(() => {
    const el = canvasViewportRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.09 : 0.915;

      setZoom((prevZoom) => {
        const nextZoom = Math.min(1.85, Math.max(0.38, Number((prevZoom * factor).toFixed(3))));
        const scaleRatio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: Math.round(cursorX - (cursorX - prevPan.x) * scaleRatio),
          y: Math.round(cursorY - (cursorY - prevPan.y) * scaleRatio),
        }));
        return nextZoom;
      });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const onNodeMouseDown = (e: React.MouseEvent, node: CanvasNode) => {
    if (locked) return;
    e.stopPropagation();
    nodeWasDraggedRef.current = false;
    nodeDragRef.current = {
      id: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.position.x,
      origY: node.position.y,
      moved: false,
    };
  };

  const onCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    canvasWasDraggedRef.current = false;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
  };

  const onCanvasMouseMove = (e: React.MouseEvent) => {
    const nd = nodeDragRef.current;
    if (nd) {
      const dx = (e.clientX - nd.startX) / zoom;
      const dy = (e.clientY - nd.startY) / zoom;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        nd.moved = true;
        nodeWasDraggedRef.current = true;
      }
      setNodes((prev) =>
        prev.map((n) => (n.id === nd.id ? { ...n, position: { x: Math.round(nd.origX + dx), y: Math.round(nd.origY + dy) } } : n))
      );
      return;
    }
    const pd = panDragRef.current;
    if (pd) {
      const dx = e.clientX - pd.startX;
      const dy = e.clientY - pd.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        pd.moved = true;
        canvasWasDraggedRef.current = true;
      }
      setPan({ x: pd.origPanX + dx, y: pd.origPanY + dy });
    }
  };

  const onCanvasMouseUp = () => {
    nodeDragRef.current = null;
    panDragRef.current = null;
    setTimeout(() => {
      nodeWasDraggedRef.current = false;
      canvasWasDraggedRef.current = false;
    }, 60);
  };

  const openNodePopup = (node: CanvasNode) => {
    setEditingNodeId(node.id);
    setNodeDraft({ ...node.data });
  };

  const applyNodeDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNodeId || !nodeDraft) return;
    setNodes((p) => p.map((n) => (n.id === editingNodeId ? { ...n, data: { ...n.data, ...nodeDraft } } : n)));
    setEditingNodeId(null);
    setNodeDraft(null);
  };

  const openEdgePopup = (edge: CanvasEdge) => {
    setEditingEdgeId(edge.id);
    setEdgeDraft({ label: edge.data?.label || '', condition: edge.data?.condition || '' });
  };

  const applyEdgeDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEdgeId || !edgeDraft) return;
    setEdges((p) => p.map((ed) => (ed.id === editingEdgeId ? { ...ed, data: { ...edgeDraft } } : ed)));
    setEditingEdgeId(null);
    setEdgeDraft(null);
  };

  const handleAddStep = () => {
    const stepIdx = nodes.filter((n) => n.type === 'agentNode').length + 1;
    const newId = `agentNode${Date.now().toString().slice(-4)}`;
    const prevStage = [...nodes].reverse().find((n) => n.type === 'agentNode') || nodes.find((n) => n.type === 'startCall');
    const endNode = nodes.find((n) => n.type === 'endCall');
    const newNode: CanvasNode = {
      id: newId,
      type: 'agentNode',
      position: {
        x: (prevStage?.position.x ?? 460) + 220,
        y: (prevStage?.position.y ?? 245) + 185,
      },
      data: {
        name: `Stage ${stepIdx}`,
        prompt: 'Describe what the AI agent should say, verify, or handle during this stage.',
        allow_interrupt: true,
        add_global_prompt: true,
        tool_uuids: [...settings.toolUuids],
        document_uuids: [...settings.documentUuids],
      },
    };
    const newEdges: CanvasEdge[] = [...edges];
    if (prevStage) {
      newEdges.push({
        id: `e_${prevStage.id}_${newId}`,
        source: prevStage.id,
        target: newId,
        data: { label: `Step ${stepIdx}`, condition: 'Continue to this stage when customer requests or agrees.' },
      });
    }
    if (endNode) {
      newEdges.push({
        id: `e_${newId}_${endNode.id}`,
        source: newId,
        target: endNode.id,
        data: { label: 'Complete or Decline', condition: 'Finish the call once resolved or user declines.' },
      });
    }
    setNodes((p) => [...p, newNode]);
    setEdges(newEdges);
    openNodePopup(newNode);
  };

  const handleDeleteNode = (id: string) => {
    setNodes((p) => p.filter((n) => n.id !== id));
    setEdges((p) => p.filter((e) => e.source !== id && e.target !== id));
    setEditingNodeId(null);
    setNodeDraft(null);
  };

  const handleTriggerSave = async () => {
    const startNode = nodes.find((n) => n.type === 'startCall');
    const globalNode = nodes.find((n) => n.type === 'globalNode');
    const endNode = nodes.find((n) => n.type === 'endCall');
    const stages = nodes
      .filter((n) => n.type === 'agentNode')
      .map((n) => {
        const outEdge = edges.find((e) => e.source === n.id);
        return {
          id: n.id,
          name: String(n.data?.name || 'Agent Stage'),
          prompt: String(n.data?.prompt || ''),
          transitionLabel: String(outEdge?.data?.label || 'Continue'),
          transitionCondition: String(outEdge?.data?.condition || ''),
          allowInterrupt: n.data?.allow_interrupt !== false,
          addGlobalPrompt: n.data?.add_global_prompt !== false,
          toolUuids: Array.isArray(n.data?.tool_uuids) ? n.data.tool_uuids : [],
          documentUuids: Array.isArray(n.data?.document_uuids) ? n.data.document_uuids : [],
        };
      });

    await onSave({
      id: agent.id,
      name: settings.name,
      callType: settings.callType,
      useCase: settings.useCase,
      activityDescription: settings.activityDescription || startNode?.data?.prompt || '',
      prompt: String(startNode?.data?.prompt || settings.activityDescription || ''),
      globalPrompt: String(globalNode?.data?.prompt || ''),
      greetingType: String(startNode?.data?.greeting_type || 'text'),
      greeting: String(startNode?.data?.greeting || ''),
      allowInterrupt: startNode?.data?.allow_interrupt !== false,
      endCallPrompt: String(endNode?.data?.prompt || ''),
      ttsVoice: settings.ttsVoice,
      ttsLanguage: settings.ttsLanguage,
      ttsSpeed: settings.ttsSpeed,
      maxCallDuration: Number(settings.maxCallDuration || 300),
      voicemailDetection: Boolean(settings.voicemailDetection),
      ambientNoiseEnabled: Boolean(settings.ambientNoiseEnabled),
      appointmentBooking: Boolean(settings.appointmentBooking),
      transferPhoneNumber: settings.transferPhoneNumber || null,
      businessPolicy: settings.businessPolicy || '',
      toolUuids: settings.toolUuids,
      documentUuids: settings.documentUuids,
      stages,
      workflowNodes: nodes,
      workflowEdges: edges,
      publishNow: true,
    });
  };

  const editingNode = nodes.find((n) => n.id === editingNodeId) || null;
  const editingEdge = edges.find((e) => e.id === editingEdgeId) || null;

  const nodeStyle = (type: string) => {
    if (type === 'startCall') {
      return {
        cardBg: 'bg-gradient-to-b from-[#ecfdf5]/85 via-white to-white',
        border: 'border-emerald-300/90 hover:border-emerald-400',
        badgeBg: 'bg-emerald-100/90 text-emerald-800',
        tag: 'Start Node',
        sub: 'Call Initiation',
        sectionLabel: 'Initial Prompt Instructions',
        icon: <Play className="w-3.5 h-3.5 text-white fill-white" />,
        iconBg: 'bg-emerald-500 shadow-xs shadow-emerald-500/30',
        dotRing: 'border-emerald-500',
        color: '#10b981',
      };
    }
    if (type === 'globalNode') {
      return {
        cardBg: 'bg-gradient-to-b from-[#f5f3ff]/85 via-white to-white',
        border: 'border-purple-300/90 hover:border-purple-400',
        badgeBg: 'bg-purple-100/90 text-[#6d28d9]',
        tag: 'Global Node',
        sub: 'Global Context & Behavior',
        sectionLabel: 'Shared Persona & Rules',
        icon: <Globe2 className="w-3.5 h-3.5 text-white" />,
        iconBg: 'bg-[#7c3aed] shadow-xs shadow-purple-500/30',
        dotRing: 'border-[#7c3aed]',
        color: '#7c3aed',
      };
    }
    if (type === 'endCall') {
      return {
        cardBg: 'bg-gradient-to-b from-[#fff1f2]/85 via-white to-white',
        border: 'border-rose-300/90 hover:border-rose-400',
        badgeBg: 'bg-rose-100/90 text-rose-700',
        tag: 'End Node',
        sub: 'Call Termination',
        sectionLabel: 'Closing Remarks & Wrap Up',
        icon: <PhoneOff className="w-3.5 h-3.5 text-white" />,
        iconBg: 'bg-rose-500 shadow-xs shadow-rose-500/30',
        dotRing: 'border-rose-500',
        color: '#f43f5e',
      };
    }
    return {
      cardBg: 'bg-gradient-to-b from-[#f0f9ff]/85 via-white to-white',
      border: 'border-sky-300/90 hover:border-sky-400',
      badgeBg: 'bg-sky-100/90 text-sky-800',
      tag: 'Agent Node',
      sub: 'Conversation Stage',
      sectionLabel: 'System Prompt & Guidelines',
      icon: <Cpu className="w-3.5 h-3.5 text-white" />,
      iconBg: 'bg-sky-500 shadow-xs shadow-sky-500/30',
      dotRing: 'border-sky-500',
      color: '#0ea5e9',
    };
  };

  const toggleId = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="bg-white rounded-2xl border border-[#e6e9f2] shadow-theme-card overflow-hidden flex flex-col h-[calc(100vh-106px)] min-h-[590px]">
      <style>{`
        @keyframes lpFlowWire {
          from { stroke-dashoffset: 22; }
          to { stroke-dashoffset: 0; }
        }
        .lp-flow-edge {
          animation: lpFlowWire 0.95s linear infinite;
        }
      `}</style>

      {/* CLEAN SINGLE STUDIO HEADER */}
      <div className="px-4 py-2.5 border-b border-slate-100 bg-white/95 backdrop-blur flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#334155] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Agents
          </button>
          <span className="text-[14.5px] font-bold text-[#0f172a] tracking-tight">{settings.name || 'Voice Agent'}</span>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#475569] text-[11px] font-semibold capitalize">
            {settings.callType}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold">
            Active
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleAddStep}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-[#0f172a] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add Step
          </button>
          <button
            type="button"
            onClick={() => setShowToolsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-[#0f172a] transition-colors"
          >
            <Wrench className="w-3.5 h-3.5 text-[#6d28d9]" /> Tools &amp; KB ({settings.toolUuids.length + settings.documentUuids.length})
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-[#0f172a] transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" /> Settings
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleTriggerSave}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Changes
          </button>
        </div>
      </div>

      {/* FULL-HEIGHT ANIMATED FLOWCHART CANVAS */}
      <div
        ref={canvasViewportRef}
        onMouseDown={onCanvasMouseDown}
        onMouseMove={onCanvasMouseMove}
        onMouseUp={onCanvasMouseUp}
        onMouseLeave={onCanvasMouseUp}
        className="relative flex-1 overflow-hidden select-none cursor-grab active:cursor-grabbing"
        style={{
          backgroundColor: '#fbfcfe',
          backgroundImage: 'radial-gradient(#d5dce6 1.05px, transparent 1.05px)',
          backgroundSize: `${Math.max(12, Math.round(22 * zoom))}px ${Math.max(12, Math.round(22 * zoom))}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {/* DOUBLE-LAYER ANIMATED MARCHING CURVED ARROWS */}
          <svg className="absolute top-0 left-0 pointer-events-none" width="2600" height="1800" style={{ overflow: 'visible' }}>
            <defs>
              <marker id="lpFlowArrow" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#7c3aed" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const src = nodes.find((n) => n.id === edge.source);
              const tgt = nodes.find((n) => n.id === edge.target);
              if (!src || !tgt) return null;
              const x1 = src.position.x + NODE_W / 2;
              const y1 = src.position.y + NODE_H;
              const x2 = tgt.position.x + NODE_W / 2;
              const y2 = tgt.position.y;
              const dy = y2 - y1;
              const ctrl = Math.max(48, Math.abs(dy) * 0.52);
              const d = `M ${x1} ${y1} C ${x1} ${y1 + ctrl}, ${x2} ${y2 - ctrl}, ${x2} ${y2}`;
              const isSel = editingEdgeId === edge.id;
              return (
                <g key={edge.id}>
                  <path d={d} fill="none" stroke="#8b5cf6" strokeOpacity={isSel ? 0.28 : 0.1} strokeWidth={5} />
                  <path
                    d={d}
                    fill="none"
                    stroke={isSel ? '#6d28d9' : '#8b5cf6'}
                    strokeWidth={isSel ? 2.4 : 1.75}
                    strokeDasharray="6 5"
                    className="lp-flow-edge"
                    markerEnd="url(#lpFlowArrow)"
                  />
                </g>
              );
            })}
          </svg>

          {/* INTERACTIVE TRANSITION PILL LABELS */}
          {edges.map((edge) => {
            const src = nodes.find((n) => n.id === edge.source);
            const tgt = nodes.find((n) => n.id === edge.target);
            if (!src || !tgt) return null;
            const mx = (src.position.x + tgt.position.x) / 2 + NODE_W / 2;
            const my = (src.position.y + NODE_H + tgt.position.y) / 2;
            const isSel = editingEdgeId === edge.id;
            return (
              <button
                key={edge.id + '_lbl'}
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  openEdgePopup(edge);
                }}
                style={{ left: mx, top: my, transform: 'translate(-50%, -50%)' }}
                className={`absolute z-10 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border shadow-xs whitespace-nowrap transition-all ${
                  isSel
                    ? 'bg-[#6d28d9] text-white border-[#6d28d9] shadow-md'
                    : 'bg-white/95 backdrop-blur text-[#334155] border-purple-200/80 hover:border-[#6d28d9] hover:text-[#6d28d9] hover:shadow-sm'
                }`}
              >
                {edge.data?.label || 'Transition'}
              </button>
            );
          })}

          {/* SLEEK HIERARCHICAL NODE BOXES (FIXED HEIGHT FOR PIXEL-EXACT WIRES) */}
          {nodes.map((node) => {
            const st = nodeStyle(node.type);
            const isSel = editingNodeId === node.id;
            return (
              <div
                key={node.id}
                onMouseDown={(e) => onNodeMouseDown(e, node)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (nodeWasDraggedRef.current) {
                    nodeWasDraggedRef.current = false;
                    return;
                  }
                  openNodePopup(node);
                }}
                style={{
                  left: node.position.x,
                  top: node.position.y,
                  width: NODE_W,
                  height: NODE_H,
                }}
                className={`group absolute z-20 rounded-2xl border-[1.5px] ${st.cardBg} ${st.border} transition-all flex flex-col justify-between p-3 ${
                  locked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                } ${isSel ? 'ring-4 ring-[#6d28d9]/20 shadow-2xl -translate-y-0.5' : 'shadow-[0_6px_22px_-8px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(109,40,217,0.18)]'}`}
              >
                {/* TOP CONNECTOR PORT */}
                {node.type !== 'startCall' && node.type !== 'globalNode' && (
                  <span className={`absolute -top-[5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 ${st.dotRing} shadow-xs`} />
                )}

                {/* CARD HEADER */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${st.iconBg}`}>
                      {st.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-[#0f172a] truncate leading-tight">
                        {node.data?.name || node.id}
                      </div>
                      <div className="text-[10px] text-[#64748b] truncate mt-0.5">{st.sub}</div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${st.badgeBg}`}>
                    {st.tag}
                  </span>
                </div>

                {/* INSTRUCTION SECTION PREVIEW */}
                <div className="flex-1 mt-2 rounded-xl bg-white/85 border border-slate-200/75 p-2 flex flex-col justify-start overflow-hidden">
                  <div className="flex items-center gap-1 text-[9.5px] font-semibold text-[#64748b] mb-0.5">
                    <FileText className="w-2.5 h-2.5 text-slate-400" />
                    <span>{st.sectionLabel}</span>
                  </div>
                  <p className="text-[10.5px] text-[#334155] leading-[1.35] line-clamp-2">
                    {node.data?.prompt || 'Click to configure node instructions...'}
                  </p>
                </div>

                {/* BOTTOM STATUS TAG */}
                <div className="mt-1.5 flex items-center justify-between text-[9.5px]">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100/90 text-[#475569] font-semibold">
                    {node.type === 'globalNode'
                      ? 'Applies to all active steps'
                      : node.type === 'endCall'
                        ? 'Ends conversation'
                        : node.data?.allow_interrupt === false
                          ? 'Strict Turn'
                          : 'Interruptible'}
                  </span>
                </div>

                {/* BOTTOM CONNECTOR PORT */}
                {node.type !== 'endCall' && node.type !== 'globalNode' && (
                  <span className={`absolute -bottom-[5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 ${st.dotRing} shadow-xs`} />
                )}
              </div>
            );
          })}
        </div>

        {/* MINIMALIST FLOATING ZOOM CONTROLS (LEFT) */}
        <div className="absolute bottom-4 left-4 z-30 flex flex-col items-center gap-2" onMouseDown={(e) => e.stopPropagation()}>
          <div className="bg-white/95 backdrop-blur rounded-xl border border-slate-200/90 shadow-lg flex flex-col divide-y divide-slate-100 overflow-hidden">
            <button type="button" onClick={() => setZoom((z) => Math.min(1.85, Number((z * 1.15).toFixed(2))))} className="p-2 hover:bg-slate-50 text-slate-600" title="Zoom In">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.38, Number((z * 0.85).toFixed(2))))} className="p-2 hover:bg-slate-50 text-slate-600" title="Zoom Out">
              <ZoomOut className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => fitView()} className="p-2 hover:bg-slate-50 text-slate-600" title="Fit Canvas">
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLocked((p) => !p)}
              className={`p-2 hover:bg-slate-50 ${locked ? 'text-[#6d28d9] bg-purple-50' : 'text-slate-600'}`}
              title="Lock/Unlock Drag"
            >
              {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-white/90 border border-slate-200/80 shadow-xs text-[10px] font-bold text-[#475569] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
        </div>

        {/* MINIMAP OVERVIEW BOX (OFFSET LEFT OF FLOATING AI MASCOT) */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="hidden sm:block absolute bottom-4 right-24 z-30 w-40 h-24 rounded-xl bg-white/90 backdrop-blur-sm border border-slate-200/90 shadow-lg p-2"
        >
          <div className="relative w-full h-full">
            {nodes.map((n) => {
              const st = nodeStyle(n.type);
              const leftPct = Math.min(82, Math.max(2, (n.position.x / 1140) * 100));
              const topPct = Math.min(76, Math.max(4, (n.position.y / 680) * 100));
              return (
                <div
                  key={n.id + '_mm'}
                  style={{ left: `${leftPct}%`, top: `${topPct}%`, backgroundColor: st.color }}
                  className="absolute w-3.5 h-2 rounded-[2px] opacity-90 shadow-xs"
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* CLICK BOX -> CENTERED POPUP MODAL */}
      {editingNode &&
        nodeDraft &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={applyNodeDraft}
              className="bg-white rounded-2xl border border-slate-200/90 max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-bold text-[#0f172a]">Edit {nodeDraft.name || editingNode.id}</h3>
                  <p className="text-[12px] text-[#64748b] mt-0.5">Configure the settings for this node in your workflow.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingNodeId(null);
                    setNodeDraft(null);
                  }}
                  className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-100 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">
                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Name <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">Short identifier shown in the canvas and call logs.</p>
                  <input
                    required
                    value={nodeDraft.name || ''}
                    onChange={(e) => setNodeDraft((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px] text-[#0f172a] focus:outline-none focus:border-[#6d28d9]"
                  />
                </div>

                {editingNode.type === 'startCall' && (
                  <div>
                    <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">Greeting Text</label>
                    <p className="text-[11px] text-[#64748b] mb-1.5">
                      Text spoken via TTS at start of call. Supports &#123;&#123;template_variables&#125;&#125;. Leave empty to skip fixed greeting.
                    </p>
                    <textarea
                      rows={2}
                      value={nodeDraft.greeting || ''}
                      onChange={(e) => setNodeDraft((p) => ({ ...p, greeting: e.target.value }))}
                      placeholder="Namaste {{customer_name}}, main GlobalInch se bol rahi hu..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#6d28d9]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[12px] font-semibold text-[#1e293b] mb-1">
                    Prompt <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-[11px] text-[#64748b] mb-1.5">
                    Agent system instructions for this node. Supports &#123;&#123;template_variables&#125;&#125;.
                  </p>
                  <textarea
                    required
                    rows={7}
                    value={nodeDraft.prompt || ''}
                    onChange={(e) => setNodeDraft((p) => ({ ...p, prompt: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 p-3 text-[13px] leading-relaxed focus:outline-none focus:border-[#6d28d9]"
                  />
                </div>

                {editingNode.type !== 'globalNode' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                      <span className="font-semibold text-[#334155]">Allow Interrupt</span>
                      <input
                        type="checkbox"
                        checked={nodeDraft.allow_interrupt !== false}
                        onChange={(e) => setNodeDraft((p) => ({ ...p, allow_interrupt: e.target.checked }))}
                        className="accent-[#6d28d9]"
                      />
                    </label>
                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                      <span className="font-semibold text-[#334155]">Include Global Rules</span>
                      <input
                        type="checkbox"
                        checked={nodeDraft.add_global_prompt !== false}
                        onChange={(e) => setNodeDraft((p) => ({ ...p, add_global_prompt: e.target.checked }))}
                        className="accent-[#6d28d9]"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                {editingNode.type === 'agentNode' ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(editingNode.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Step
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNodeId(null);
                      setNodeDraft(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#334155]"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-semibold shadow-sm">
                    Apply Step
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* CLICK EDGE PILL -> CENTERED POPUP MODAL */}
      {editingEdge &&
        edgeDraft &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-4">
            <form onSubmit={applyEdgeDraft} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#6d28d9]" />
                  <h4 className="text-sm font-bold text-[#0f172a]">Edit Transition Pathway</h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEdgeId(null);
                    setEdgeDraft(null);
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#1e293b] mb-1">Pathway Label *</label>
                <input
                  required
                  value={edgeDraft.label}
                  onChange={(e) => setEdgeDraft((p) => (p ? { ...p, label: e.target.value } : p))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#1e293b] mb-1">Transition Condition</label>
                <textarea
                  rows={4}
                  value={edgeDraft.condition}
                  onChange={(e) => setEdgeDraft((p) => (p ? { ...p, condition: e.target.value } : p))}
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-[12.5px]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEdgeId(null);
                    setEdgeDraft(null);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">
                  Apply Pathway
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* TOOLS & KB PORTAL MODAL */}
      {showToolsModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[86vh] overflow-y-auto p-5 space-y-4 shadow-2xl text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#6d28d9]" />
                  <h4 className="text-sm font-bold text-[#0f172a]">Attach Tools &amp; Knowledge Base</h4>
                </div>
                <button type="button" onClick={() => setShowToolsModal(false)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-[#334155]">Live AiTeleMate Tools ({options.tools.length})</div>
                {options.tools.map((t: any) => {
                  const checked = settings.toolUuids.includes(t.id);
                  return (
                    <label key={t.id} className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer ${checked ? 'bg-purple-50/70 border-purple-300' : 'border-slate-200'}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSettings((p) => ({ ...p, toolUuids: toggleId(p.toolUuids, t.id) }))}
                        className="mt-0.5 accent-[#6d28d9]"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[#0f172a]">{t.name}</div>
                        <div className="text-[11px] text-[#64748b] line-clamp-2">{t.description || t.type}</div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 font-bold text-[#334155]">
                  <BookOpen className="w-3.5 h-3.5 text-[#6d28d9]" /> Knowledge Base Documents ({options.knowledgeDocs.length})
                </div>
                {options.knowledgeDocs.map((d: any) => {
                  const checked = settings.documentUuids.includes(d.id);
                  return (
                    <label key={d.id} className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer ${checked ? 'bg-emerald-50/60 border-emerald-300' : 'border-slate-200'}`}>
                      <span className="flex items-center gap-2 font-semibold text-[#0f172a]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSettings((p) => ({ ...p, documentUuids: toggleId(p.documentUuids, d.id) }))}
                          className="accent-[#6d28d9]"
                        />
                        {d.name}
                      </span>
                      <span className="text-[10.5px] text-[#64748b]">{d.vectorChunks || 1} chunks</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setShowToolsModal(false)} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* VOICE & CALL SETTINGS PORTAL MODAL */}
      {showSettingsModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[86vh] overflow-y-auto p-5 space-y-3.5 shadow-2xl text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h4 className="text-sm font-bold text-[#0f172a]">Voice &amp; Behavior Settings</h4>
                <button type="button" onClick={() => setShowSettingsModal(false)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">Agent Name</label>
                <input
                  value={settings.name}
                  onChange={(e) => setSettings((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">Voice</label>
                  <select
                    value={settings.ttsVoice}
                    onChange={(e) => setSettings((p) => ({ ...p, ttsVoice: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white"
                  >
                    {options.voices.map((v: any) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">Language</label>
                  <select
                    value={settings.ttsLanguage}
                    onChange={(e) => setSettings((p) => ({ ...p, ttsLanguage: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white"
                  >
                    {options.languages.map((l: any) => (
                      <option key={l.code} value={l.code}>{l.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">Speed ({settings.ttsSpeed}x)</label>
                  <input
                    type="range"
                    min="0.8"
                    max="1.2"
                    step="0.05"
                    value={Number(settings.ttsSpeed || 1)}
                    onChange={(e) => setSettings((p) => ({ ...p, ttsSpeed: e.target.value }))}
                    className="w-full accent-[#6d28d9]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">Max Duration (Sec)</label>
                  <input
                    type="number"
                    min={60}
                    max={1800}
                    value={settings.maxCallDuration}
                    onChange={(e) => setSettings((p) => ({ ...p, maxCallDuration: Number(e.target.value || 300) }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-semibold text-[#334155]">Voicemail Detection</span>
                  <input type="checkbox" checked={settings.voicemailDetection} onChange={(e) => setSettings((p) => ({ ...p, voicemailDetection: e.target.checked }))} className="accent-[#6d28d9]" />
                </label>
                <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-semibold text-[#334155]">Ambient Office Noise</span>
                  <input type="checkbox" checked={settings.ambientNoiseEnabled} onChange={(e) => setSettings((p) => ({ ...p, ambientNoiseEnabled: e.target.checked }))} className="accent-[#6d28d9]" />
                </label>
                <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-semibold text-[#334155]">Appointment Booking</span>
                  <input type="checkbox" checked={settings.appointmentBooking} onChange={(e) => setSettings((p) => ({ ...p, appointmentBooking: e.target.checked }))} className="accent-[#6d28d9]" />
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">Human Transfer Fallback Phone</label>
                <input
                  value={settings.transferPhoneNumber}
                  onChange={(e) => setSettings((p) => ({ ...p, transferPhoneNumber: e.target.value }))}
                  placeholder="+919310256515"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setShowSettingsModal(false)} className="px-4 py-2 rounded-xl bg-[#6d28d9] text-white font-semibold">
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
