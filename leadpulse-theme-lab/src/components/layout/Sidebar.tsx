'use client';

import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  BarChart3,
  Users,
  UserX,
  UserCheck,
  Building2,
  UserPlus,
  CreditCard,
  Video,
  FileText,
  Zap,
  Globe,
  PhoneCall,
  MessageSquare,
  ShieldCheck,
  Webhook,
  Lock,
  ScrollText,
  Settings,
  ChevronRight,
  ChevronDown,
  Rocket,
  Megaphone,
  ArrowRightLeft,
  FlaskConical,
  Bot,
  BookOpen,
} from 'lucide-react';
import { NavigationModule } from '../../lib/types';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../lib/api';

interface SidebarProps {
  activeModule: NavigationModule;
  onSelectModule: (module: NavigationModule) => void;
  collapsed?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  collapsed = false,
}) => {
  const { selectedCompany, selectedVertical, selectedCategories, setAppStage, isAdminOrOwner } = useApp();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  apiClient.setWorkspaceScope(selectedCompany, selectedVertical, selectedCategories);
  const hasLive = apiClient.isWorkspaceActiveWithData();

  const compName =
    selectedCompany === 'ALL'
      ? 'All Companies'
      : selectedCompany === 'VASTU_SHIKHAR'
        ? 'Vastu Shikhar'
        : selectedCompany === 'MANGO_TREE'
          ? 'Mango Tree Tech'
          : 'GlobalInch';
  const catName =
    selectedVertical === 'VASTU_REPORT'
      ? 'Vastu Wheel Report'
      : selectedVertical === 'VASTU'
        ? 'Vastu Architecture'
        : selectedVertical === 'ALL'
          ? 'All Categories'
          : selectedVertical;

  const compInitial = compName.charAt(0).toUpperCase();

  const primaryItems = [
    { id: 'dashboard' as NavigationModule, label: 'Dashboard', icon: LayoutGrid },
    { id: 'analytics' as NavigationModule, label: 'Analytics', icon: BarChart3 },
  ];

  const navGroups = [
    {
      id: 'crm',
      group: 'Leads & CRM',
      groupIcon: Rocket,
      items: [
        { id: 'leads' as NavigationModule, label: 'Lead Management', icon: Users },
        { id: 'no-payment-leads' as NavigationModule, label: 'No Payment Lead Management', icon: UserX },
        { id: 'customers' as NavigationModule, label: 'Customer 360 CRM', icon: UserCheck },
        { id: 'accounts' as NavigationModule, label: 'Accounts', icon: Building2 },
        ...(isAdminOrOwner ? [{ id: 'team' as NavigationModule, label: 'Team & Roles', icon: UserPlus }] : []),
        { id: 'automation' as NavigationModule, label: 'Automation Hub', icon: Zap },
      ],
    },
    {
      id: 'growth',
      group: 'Revenue & Channels',
      groupIcon: Megaphone,
      items: [
        { id: 'razorpay' as NavigationModule, label: 'Razorpay Gateway', icon: CreditCard },
        { id: 'meta-ads' as NavigationModule, label: 'Meta Video Ads', icon: Video },
        { id: 'reports' as NavigationModule, label: 'Revenue & Reports', icon: FileText },
        { id: 'landing-pages' as NavigationModule, label: 'Landing Pages', icon: Globe },
        { id: 'wati' as NavigationModule, label: 'WhatsApp QR & Groq', icon: MessageSquare },
      ],
    },
    {
      id: 'ai-suite',
      group: 'AI Voice & Telemate',
      groupIcon: PhoneCall,
      items: [
        { id: 'ai-voice' as NavigationModule, label: 'AI Dashboard', icon: Bot },
        { id: 'ai-campaigns' as NavigationModule, label: 'Campaigns', icon: Megaphone },
        { id: 'ai-agents' as NavigationModule, label: 'Voice Agents', icon: PhoneCall },
        { id: 'ai-knowledge' as NavigationModule, label: 'Knowledge Base', icon: BookOpen },
        { id: 'ai-crm-calls' as NavigationModule, label: 'AI CRM & Calls', icon: Users },
        { id: 'testing-ai' as NavigationModule, label: 'Testing AI', icon: FlaskConical },
      ],
    },
    {
      id: 'ai-wa-suite',
      group: 'AI WhatsApp Mate',
      groupIcon: MessageSquare,
      items: [
        { id: 'wa-dashboard' as NavigationModule, label: 'WA Dashboard', icon: Bot },
        { id: 'wa-accounts' as NavigationModule, label: 'WA Accounts (QR & API)', icon: ShieldCheck },
        { id: 'wa-campaigns' as NavigationModule, label: 'WA Campaigns', icon: Megaphone },
        { id: 'wa-agents' as NavigationModule, label: 'WA Bots, KB & Rules', icon: BookOpen },
        { id: 'wa-crm' as NavigationModule, label: 'WA CRM & Inbox', icon: Users },
      ],
    },
    {
      id: 'system',
      group: 'System & Access',
      groupIcon: ShieldCheck,
      items: [
        { id: 'health' as NavigationModule, label: 'Integration Health', icon: ShieldCheck },
        { id: 'webhooks' as NavigationModule, label: 'Webhooks & APIs', icon: Webhook },
        ...(isAdminOrOwner
          ? [
              { id: 'rbac' as NavigationModule, label: 'Team & Access', icon: Lock },
              { id: 'audit' as NavigationModule, label: 'Audit Logs', icon: ScrollText },
            ]
          : []),
        { id: 'settings' as NavigationModule, label: 'Settings', icon: Settings },
      ],
    },
  ];

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Automatically expand parent group & scroll active menu item cleanly into view (e.g. clicking dashboard AI Queue card)
  useEffect(() => {
    const parentGroup = navGroups.find((g) => g.items.some((it) => it.id === activeModule));
    if (parentGroup && collapsedGroups[parentGroup.id]) {
      setCollapsedGroups((prev) => ({ ...prev, [parentGroup.id]: false }));
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`sidebar-nav-${activeModule}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }, 65);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModule]);

  return (
    <aside
      className={`${
        collapsed ? 'w-[78px]' : 'w-[244px] lg:w-[260px]'
      } flex-shrink-0 h-full bg-white border-r border-slate-200/90 flex flex-col overflow-hidden transition-all duration-200 select-none`}
    >
      {/* Independent Scrollable Nav Region with Crisp Prominent Scrollbar */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scrollbar">
        <div className={`${collapsed ? 'px-2.5 py-3 space-y-2' : 'px-3 py-3.5 space-y-2.5'}`}>
          {/* Top-Level Executive Anchors (Dashboard + Analytics — No Cluttered Box Header) */}
          <div className="space-y-1">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  id={`sidebar-nav-${item.id}`}
                  type="button"
                  title={item.label}
                  onMouseEnter={() => apiClient.prefetchModule(item.id)}
                  onClick={() => onSelectModule(item.id)}
                  className={`group w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer ${
                    collapsed
                      ? 'justify-center px-0 py-1.5'
                      : 'justify-between gap-2.5 px-2.5 py-2 text-left'
                  } ${
                    isActive
                      ? collapsed
                        ? 'bg-violet-50'
                        : 'bg-[#f5f3ff] text-[#5b21b6] border border-violet-200/80 shadow-2xs'
                      : 'text-[#1e293b] hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span className={`flex items-center min-w-0 ${collapsed ? '' : 'gap-3'}`}>
                    <span
                      className={`flex items-center justify-center rounded-full shrink-0 transition-all duration-150 ${
                        collapsed ? 'w-10 h-10' : 'w-9 h-9'
                      } ${
                        isActive
                          ? 'bg-gradient-to-br from-[#7c3aed] to-[#6d28d9] text-white shadow-sm shadow-violet-500/30'
                          : 'bg-slate-100 text-[#475569] group-hover:bg-violet-100/80 group-hover:text-[#6d28d9]'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] stroke-[2]" />
                    </span>

                    {!collapsed && (
                      <span
                        className={`text-[14px] truncate ${
                          isActive ? 'font-bold text-[#5b21b6]' : 'font-semibold text-[#0f172a]'
                        }`}
                      >
                        {item.label}
                      </span>
                    )}
                  </span>

                  {!collapsed && isActive && (
                    <ChevronRight className="w-4 h-4 text-[#6d28d9] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Collapsible Section Groups with Vertical Tree Guide Line */}
          {navGroups.map((sec) => {
            const GroupIcon = sec.groupIcon;
            const isGroupCollapsed = Boolean(collapsedGroups[sec.id]);
            const hasActiveChild = sec.items.some((it) => it.id === activeModule);

            return (
              <div key={sec.id} className="pt-1.5">
                {collapsed ? (
                  <div className="mx-3 my-2 border-t border-slate-200/80" />
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleGroup(sec.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-full transition-colors cursor-pointer ${
                      hasActiveChild
                        ? 'bg-slate-100/90 text-[#0f172a]'
                        : 'hover:bg-slate-100/80 text-[#0f172a]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GroupIcon className="w-[17px] h-[17px] text-[#334155] stroke-[1.9] shrink-0" />
                      <span className="text-[13.5px] font-bold text-[#0f172a] tracking-tight truncate">
                        {sec.group}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#475569] transition-transform duration-150 shrink-0 ${
                        isGroupCollapsed ? '-rotate-90' : ''
                      }`}
                    />
                  </button>
                )}

                {(!isGroupCollapsed || collapsed) && (
                  <div
                    className={
                      collapsed
                        ? 'space-y-1.5'
                        : 'mt-1.5 ml-[21px] pl-3 border-l border-slate-200/90 space-y-1'
                    }
                  >
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          id={`sidebar-nav-${item.id}`}
                          type="button"
                          title={item.label}
                          onMouseEnter={() => apiClient.prefetchModule(item.id)}
                          onClick={() => onSelectModule(item.id)}
                          className={`group w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer ${
                            collapsed
                              ? 'justify-center px-0 py-1'
                              : 'justify-between gap-2 px-2 py-1.5 text-left'
                          } ${
                            isActive
                              ? collapsed
                                ? 'bg-violet-50'
                                : 'bg-[#f5f3ff] text-[#5b21b6] border border-violet-200/80'
                              : 'text-[#334155] hover:text-[#0f172a] hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <span className={`flex items-center min-w-0 ${collapsed ? '' : 'gap-2.5'}`}>
                            <span
                              className={`flex items-center justify-center rounded-full shrink-0 transition-all duration-150 ${
                                collapsed ? 'w-9 h-9' : 'w-8 h-8'
                              } ${
                                isActive
                                  ? 'bg-[#6d28d9] text-white shadow-xs'
                                  : 'bg-slate-100 text-[#475569] group-hover:bg-violet-100/80 group-hover:text-[#6d28d9]'
                              }`}
                            >
                              <Icon className="w-[16px] h-[16px] stroke-[1.9]" />
                            </span>

                            {!collapsed && (
                              <span
                                className={`text-[13.5px] truncate ${
                                  isActive
                                    ? 'font-bold text-[#5b21b6]'
                                    : 'font-medium text-[#334155] group-hover:text-[#0f172a]'
                                }`}
                              >
                                {item.label}
                              </span>
                            )}
                          </span>

                          {!collapsed && isActive && (
                            <ChevronRight className="w-4 h-4 text-[#6d28d9] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Grounded Executive Workspace Footer */}
      <div className={`${collapsed ? 'p-2' : 'p-3'} shrink-0 bg-white border-t border-slate-200/80`}>
        <button
          type="button"
          onClick={() => setAppStage('COMPANY_SELECT')}
          title={`${compName} · ${catName}`}
          className={`w-full rounded-xl hover:bg-slate-50 transition-colors cursor-pointer ${
            collapsed
              ? 'p-1.5 flex items-center justify-center'
              : 'flex items-center justify-between gap-2.5 px-2 py-1.5 text-left'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7c3aed] to-[#6d28d9] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
              {compInitial}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#0f172a] truncate">{compName}</div>
                <div className="text-[11px] font-medium text-[#64748b] truncate">
                  {hasLive ? `${catName} · Live` : `${catName} · Switch`}
                </div>
              </div>
            )}
          </div>
          {!collapsed && <ArrowRightLeft className="w-4 h-4 text-slate-400 shrink-0" />}
        </button>
      </div>
    </aside>
  );
};
