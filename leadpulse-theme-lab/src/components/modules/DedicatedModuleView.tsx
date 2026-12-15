'use client';

import React from 'react';
import { NavigationModule } from '../../lib/types';
import { AutomationHubView } from './automation/AutomationHubView';
import { CustomerListView } from './customers/CustomerListView';
import { LeadManagementView } from './leads/LeadManagementView';
import { NoPaymentLeadsView } from './leads/NoPaymentLeadsView';
import { RazorpayPaymentsView } from './razorpay/RazorpayPaymentsView';
import { MarketingView } from './marketing/MarketingView';
import { ReportsCentreView } from './reports/ReportsCentreView';
import { LandingPageAnalyticsView } from './landing-pages/LandingPageAnalyticsView';
import { IntegrationHealthView } from './integration-health/IntegrationHealthView';
import { UserManagementView } from './users/UserManagementView';
import { AuditLogsView } from './audit/AuditLogsView';
import { SettingsView } from './settings/SettingsView';
import { CorporateAccountsView } from './gateway/CorporateAccountsView';
import { WatiView } from './wati/WatiView';
import { AiTelemateSuiteView } from './ai-voice/AiTelemateSuiteView';
import { AiWhatsappMateView } from './ai-whatsapp/AiWhatsappMateView';
import { TestingAiView } from './testing-ai/TestingAiView';
import { AnalyticsSuiteView } from './analytics/AnalyticsSuiteView';
import { EnterpriseDateRangePicker } from '../ui/EnterpriseDateRangePicker';
import { useApp } from '../../context/AppContext';
import { ArrowLeft } from 'lucide-react';

const DATE_FILTERED_MODULES = new Set<NavigationModule>([
  'analytics',
  'leads',
  'customers',
  'razorpay',
  'meta-ads',
  'ai-voice',
  'ai-crm-calls',
  'wa-dashboard',
  'wa-crm',
]);

interface DedicatedModuleViewProps {
  module: NavigationModule;
  onBackToDashboard: () => void;
}

export const DedicatedModuleView: React.FC<DedicatedModuleViewProps> = ({
  module,
  onBackToDashboard,
}) => {
  const { selectedCompany, selectedVertical } = useApp();
  const activeWorkspaceLabel =
    selectedCompany === 'VASTU_SHIKHAR'
      ? `Vastu Shikhar · ${selectedVertical === 'VASTU' ? 'Vastu Architecture' : selectedVertical}`
      : selectedCompany === 'MANGO_TREE'
        ? `Mango Tree Technology · ${selectedVertical}`
        : selectedCompany === 'ALL'
          ? 'All Companies Combined'
          : `GlobalInch · ${selectedVertical === 'VASTU_REPORT' ? 'VastuWheel' : selectedVertical}`;
  const activeAdAccountLabel =
    selectedCompany === 'VASTU_SHIKHAR' && (selectedVertical === 'VASTU' || selectedVertical === 'ALL')
      ? 'act_1562212263863701'
      : selectedCompany === 'GLOBALINCH'
        ? 'act_845822215217013'
        : `${selectedCompany} ad account`;
  const renderModuleContent = () => {
    switch (module) {
      case 'automation':
        return <AutomationHubView />;
      case 'leads':
        return <LeadManagementView />;
      case 'no-payment-leads':
        return <NoPaymentLeadsView />;
      case 'customers':
        return <CustomerListView />;
      case 'razorpay':
        return <RazorpayPaymentsView />;
      case 'meta-ads':
        return <MarketingView />;
      case 'reports':
        return <ReportsCentreView />;
      case 'landing-pages':
        return <LandingPageAnalyticsView />;
      case 'health':
        return <IntegrationHealthView />;
      case 'team':
      case 'rbac':
        return <UserManagementView />;
      case 'accounts':
        return <CorporateAccountsView />;
      case 'webhooks':
        return <SettingsView initialTab="webhooks" />;
      case 'audit':
        return <AuditLogsView />;
      case 'settings':
        return <SettingsView initialTab="api-keys" />;
      case 'wati':
        return <WatiView />;
      case 'ai-voice':
        return <AiTelemateSuiteView initialTab="overview" />;
      case 'ai-campaigns':
        return <AiTelemateSuiteView initialTab="campaigns" />;
      case 'ai-agents':
        return <AiTelemateSuiteView initialTab="agents" />;
      case 'ai-knowledge':
        return <AiTelemateSuiteView initialTab="knowledge" />;
      case 'ai-crm-calls':
        return <AiTelemateSuiteView initialTab="crm" />;
      case 'wa-dashboard':
        return <AiWhatsappMateView initialTab="overview" />;
      case 'wa-accounts':
        return <AiWhatsappMateView initialTab="accounts" />;
      case 'wa-campaigns':
        return <AiWhatsappMateView initialTab="campaigns" />;
      case 'wa-agents':
        return <AiWhatsappMateView initialTab="agents" />;
      case 'wa-crm':
        return <AiWhatsappMateView initialTab="crm" />;
      case 'testing-ai':
        return <TestingAiView />;
      case 'analytics':
        return <AnalyticsSuiteView />;
      default:
        return null;
    }
  };

  const getHeaderMeta = () => {
    switch (module) {
      case 'analytics':
        return {
          section: 'Overview',
          title: 'Analytics & Growth Intelligence',
          desc: 'Revenue vs Meta ad spend, ROAS matrix, funnel yield, failure root causes, and audience insights.',
        };
      case 'leads':
        return {
          section: 'Lead & Customers',
          title: 'Lead Management & Journey Explorer',
          desc: 'Unified 1-row-per-customer journeys combining Razorpay attempts, upgrades, Meta ads, and AI Telemate status.',
        };
      case 'no-payment-leads':
        return {
          section: 'Lead & Customers',
          title: 'No Payment Lead Management',
          desc: 'Form-filled leads who never clicked Pay (excluded from Razorpay). Auto AI Call in 4–5m & AI WhatsApp check in 10m.',
        };
      case 'customers':
        return {
          section: 'Lead & Customers',
          title: 'Customer 360 CRM',
          desc: 'Deduplicated customer directory ranked by lifetime value and checkout history.',
        };
      case 'accounts':
        return {
          section: 'Lead & Customers',
          title: 'Operating Entity & Accounts',
          desc: `Isolated ${activeWorkspaceLabel} payment gateway, Meta Ad account, and analytics store configuration.`,
        };
      case 'team':
        return {
          section: 'Lead & Customers',
          title: 'Team & Roles',
          desc: 'Manage team member roles and workspace permissions.',
        };
      case 'automation':
        return {
          section: 'Lead & Customers',
          title: 'Automation Hub',
          desc: 'Event-driven recovery triggers, AI Telemate workflows, and notification schedules.',
        };
      case 'razorpay':
        return {
          section: 'Business & Growth',
          title: 'Razorpay Gateway Ledger',
          desc: 'Captured settlements, gateway fees, GST deductions, and failed payment diagnostics.',
        };
      case 'meta-ads':
        return {
          section: 'Business & Growth',
          title: 'Meta Video Ads & Creatives',
          desc: `Campaign ROAS, video ad attribution, and daily delivery insights for ${activeAdAccountLabel}.`,
        };
      case 'reports':
        return {
          section: 'Business & Growth',
          title: 'Revenue & Reports Center',
          desc: 'Download verified Excel (.xlsx) and CSV exports across P&L, journeys, campaigns, and taxes.',
        };
      case 'landing-pages':
        return {
          section: 'Business & Growth',
          title: 'Landing Pages & Funnels',
          desc: 'Conversion efficiency, upgrade attach rate, and language distribution across landing routes.',
        };
      case 'ai-voice':
        return {
          section: '',
          title: 'AI Telemate',
          desc: '',
        };
      case 'ai-campaigns':
        return {
          section: 'AI Voice & Telemate',
          title: 'Calling Campaigns',
          desc: '4-Step guided customer selection, script verification & confirmation dispatch.',
        };
      case 'ai-agents':
        return {
          section: 'AI Voice & Telemate',
          title: 'Voice Agents',
          desc: 'Configure AI voice scripts & prompt flows for your workspace.',
        };
      case 'ai-knowledge':
        return {
          section: 'AI Voice & Telemate',
          title: 'Knowledge Base',
          desc: 'Product FAQs & objection scripts.',
        };
      case 'ai-crm-calls':
        return {
          section: 'AI Voice & Telemate',
          title: 'AI CRM & Customer Journeys',
          desc: '',
        };
      case 'wa-dashboard':
        return {
          section: 'AI WhatsApp Mate',
          title: 'WA Dashboard',
          desc: 'Campaign outreach telemetry, 2-way Groq AI recovery funnel & auto Thank-You tracking.',
        };
      case 'wa-accounts':
        return {
          section: 'AI WhatsApp Mate',
          title: 'WA Accounts (QR & Business API)',
          desc: 'Connect Free WhatsApp QR or Official Meta WABA per workspace, with Live Gate OFF by default.',
        };
      case 'wa-campaigns':
        return {
          section: 'AI WhatsApp Mate',
          title: 'WA Campaigns',
          desc: 'Target Failed, Unpaid, or Voice-Uncoverted leads with Cards, Calendar & confirmed dispatch.',
        };
      case 'wa-agents':
        return {
          section: 'AI WhatsApp Mate',
          title: 'WA Bots, KB & Rules',
          desc: 'Configure AI Personas, Product Knowledge Base & Keyword / Payment Thank-You triggers.',
        };
      case 'wa-crm':
        return {
          section: 'AI WhatsApp Mate',
          title: 'WA CRM & Team Inbox',
          desc: '2-way WhatsApp conversations with AI Active vs Human Handoff & conversion stages.',
        };
      case 'testing-ai':
        return {
          section: 'Business & Growth',
          title: 'Testing AI — 3-Scenario Sandbox & WhatsApp Automation',
          desc: 'Payment Failed, Bump ₹1,799 Offer & Full-Paid Thank You rows with custom AI prompts & live WhatsApp QR links (Zero CRM DB writes).',
        };
      case 'wati':
        return {
          section: 'Business & Growth',
          title: 'WhatsApp QR & Groq AI Studio',
          desc: 'Scan QR via Baileys to link WhatsApp, configure Groq AI auto-replies, and monitor live dispatches.',
        };
      case 'health':
        return {
          section: 'System & RBAC',
          title: 'Integration Health',
          desc: 'Live diagnostics across Fastify API, PostgreSQL 16, Razorpay, and Meta Graph endpoints.',
        };
      case 'webhooks':
        return {
          section: 'System & RBAC',
          title: 'Webhooks & APIs',
          desc: 'Incoming Razorpay webhook ingress endpoints, signatures, and verification status.',
        };
      case 'rbac':
        return {
          section: 'System & RBAC',
          title: 'Team & Access Control (RBAC)',
          desc: 'Workspace roles, operator permissions, and access scopes.',
        };
      case 'audit':
        return {
          section: 'System & RBAC',
          title: 'Audit Logs',
          desc: 'Chronological operational and security activity trail.',
        };
      case 'settings':
        return {
          section: 'System & RBAC',
          title: 'Workspace Settings',
          desc: 'API keys, credentials, webhook parameters, and system configuration.',
        };
      default:
        return {
          section: 'Workspace',
          title: 'LeadPulse Module',
          desc: 'Operational workspace view.',
        };
    }
  };

  const meta = getHeaderMeta();
  const hidePageHeader = module === 'ai-agents' || module === 'wa-crm';

  return (
    <div key={module} className={hidePageHeader ? 'min-w-0 w-full animate-tab-switch' : 'space-y-5 min-w-0 w-full animate-tab-switch'}>
      {!hidePageHeader && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1">
          <div>
            {meta.section && (
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569]">
                <span>{meta.section}</span>
                <span>/</span>
                <span className="text-[#1e293b]">{meta.title}</span>
              </div>
            )}
            <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[#0f172a] mt-0.5">
              {meta.title}
            </h1>
            {meta.desc && <p className="text-[13px] font-medium text-[#334155] mt-0.5">{meta.desc}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto relative z-40">
            {DATE_FILTERED_MODULES.has(module) && (
              <div className="bg-white rounded-xl p-1 border border-slate-200/90 shadow-xs flex items-center gap-2">
                <span className="pl-2 text-[10.5px] font-bold uppercase tracking-wider text-[#64748b]">
                  Period
                </span>
                <EnterpriseDateRangePicker align="right" />
              </div>
            )}
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 hover:text-[#0f172a] hover:border-slate-300 shadow-xs transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#475569]" />
              <span>Dashboard</span>
            </button>
          </div>
        </div>
      )}

      {/* Direct Module Workspace */}
      <div className="min-w-0 w-full">{renderModuleContent()}</div>
    </div>
  );
};
