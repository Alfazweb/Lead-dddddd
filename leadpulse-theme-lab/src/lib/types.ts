export type NavigationModule =
  | 'dashboard'
  | 'analytics'
  | 'leads'
  | 'no-payment-leads'
  | 'customers'
  | 'accounts'
  | 'team'
  | 'automation'
  | 'razorpay'
  | 'meta-ads'
  | 'reports'
  | 'landing-pages'
  | 'ai-voice'
  | 'ai-campaigns'
  | 'ai-agents'
  | 'ai-knowledge'
  | 'ai-crm-calls'
  | 'wa-dashboard'
  | 'wa-accounts'
  | 'wa-campaigns'
  | 'wa-agents'
  | 'wa-crm'
  | 'testing-ai'
  | 'wati'
  | 'health'
  | 'webhooks'
  | 'rbac'
  | 'audit'
  | 'settings';

export interface DashboardKPIs {
  grossCapturedRevenue: {
    amount: number;
    formatted: string;
    changePercentage: number;
    isPositive: boolean;
    trendBars: number[];
  };
  paymentSuccessRate: {
    rate: number;
    formatted: string;
    changePercentage: number;
    isPositive: boolean;
    trendBars: number[];
  };
  totalCustomers: {
    count: number;
    formatted: string;
    changePercentage: number;
    isPositive: boolean;
    trendBars: number[];
  };
}

export interface RevenueDailyPoint {
  date: string;
  dayLabel: string;
  capturedRevenue: number;
  refundAmount: number;
  netRevenue: number;
  failedAmount?: number;
  metaSpend?: number;
  tooltipLabel?: string;
  isHourly?: boolean;
}

export interface PlanRevenueItem {
  planName: string;
  revenue: number;
  percentage: number;
  heightPercentage: number;
}

export interface FunnelData {
  totalLeads: number;
  ordersCreated: number;
  paymentsCaptured: number;
  leadToOrderRate: number;
  orderToPaymentRate: number;
  leadToPaymentRate: number;
}

export interface PaymentDistributionData {
  totalPayments: number;
  capturedCount: number;
  capturedRate: number;
  failedCount: number;
  failedRate: number;
  refundedCount: number;
  refundedRate: number;
}

export interface LeadItem {
  id: string;
  customerId?: string;
  leadCode?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  company: string;
  businessUnit: string;
  productName: string;
  landingPageSlug: string;
  reportLanguage?: string;
  uniqueCustomerId?: string;
  entranceDirection?: string;
  propertyType?: string;
  leadStatus: string;
  score: number;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent?: string;
  utmTerm?: string;
  utmAdSet?: string;
  adCreativeName?: string;
  telephonyStatus?: string;
  capturedRevenue: number;
  createdAt: string;
}

export interface DashboardFilterState {
  company: string;
  category: string;
  landingPage: string;
  reportLanguage: string;
  metaCampaign: string;
  adCreative: string;
  paymentStatus: string;
  utmSource: string;
  utmMedium: string;
  datePreset: 'MTD' | 'YTD' | '6M' | 'Custom';
  startDate?: string;
  endDate?: string;
  searchQuery: string;
}

export interface JourneyAttemptItem {
  paymentId: string;
  orderId: string | null;
  status: string;
  amountInr: number;
  product: string;
  paymentType: string | null;
  method: string | null;
  vpaOrBank: string | null;
  feeInr: number;
  taxInr: number;
  errorCode: string | null;
  errorDescription: string | null;
  createdAt: string;
  notes: any;
}

export interface CustomerJourneyItem {
  id: string;
  journey_key: string;
  unique_customer_id: string | null;
  customer_name: string;
  phone_number: string | null;
  email_id: string | null;
  is_internal_test: boolean;
  landing_funnel: string | null;
  report_language: string | null;
  property_type: string | null;
  entrance_direction: string | null;
  product_plan: string | null;
  base_report_status: string | null;
  base_report_amount_inr: string | number;
  upgrade_status: string | null;
  upgrade_amount_inr: string | number;
  addon_name: string | null;
  total_attempts_count: number;
  captured_attempts_count: number;
  failed_attempts_count: number;
  final_status: 'CAPTURED' | 'FAILED';
  last_attempt_status: 'CAPTURED' | 'FAILED';
  recovered_after_failure: boolean;
  last_failure_reason: string | null;
  total_captured_revenue_inr: string | number;
  total_fee_inr: string | number;
  total_tax_inr: string | number;
  total_net_revenue_inr: string | number;
  refund_amount_inr: string | number;
  refund_status: string | null;
  payment_method: string | null;
  payment_vpa_or_bank: string | null;
  latest_razorpay_order_id: string | null;
  latest_razorpay_payment_id: string | null;
  all_payment_ids: string[];
  attribution_status: string | null;
  utm_source: string | null;
  placement: string | null;
  meta_campaign_id: string | null;
  meta_campaign_name: string | null;
  meta_adset_id: string | null;
  meta_adset_name: string | null;
  meta_ad_id: string | null;
  meta_ad_name: string | null;
  meta_creative_id: string | null;
  meta_creative_name: string | null;
  meta_thumbnail_url: string | null;
  ad_day_spend_inr: string | number;
  ad_day_impressions: number;
  ad_day_clicks: number;
  raw_utm_campaign: string | null;
  first_attempt_at: string;
  last_attempt_at: string;
  captured_at: string | null;
  attempts_timeline: JourneyAttemptItem[];
  ai_call_status: string;
  ai_call_attempts: number;
  ai_call_duration_sec: number;
  ai_call_outcome: string | null;
  ai_call_summary: string | null;
  ai_call_recording_url: string | null;
  ai_last_called_at: string | null;
  ai_recovery_link_sent: boolean;
  ai_recovered_revenue_inr: string | number;
  ai_sentiment?: string | null;
  ai_lead_category?: string | null;
  ai_lead_score?: number | null;
  ai_next_action?: string | null;
  ai_transcript?: string | null;
  ai_call_provider?: string | null;
  ai_recordings_count?: number;
}

export interface JourneySummary {
  totalJourneys: number;
  capturedJourneys: number;
  failedOnlyJourneys: number;
  recoveredJourneys: number;
  upgradedJourneys: number;
  testJourneys: number;
  grossRevenueInr: number;
  totalFeeInr: number;
  totalTaxInr: number;
  netRevenueInr: number;
  refundInr: number;
  totalFailedAttempts: number;
  aiCalledJourneys: number;
  aiRecoveredJourneys: number;
  refundedJourneys?: number;
  aiTelematePipelineInr?: number;
  totalMetaSpendInr: number;
}

export interface JourneyFilterState {
  quickTab: 'ALL' | 'CAPTURED' | 'FAILED_ONLY' | 'RECOVERED' | 'UPGRADED';
  finalStatus: string;
  recoveredOnly: boolean;
  upgradeStatus: string;
  minFailedCount: number;
  landingFunnel: string;
  reportLanguage: string;
  metaCampaignId: string;
  metaAdsetId: string;
  metaAdId: string;
  placement: string;
  attributionStatus: string;
  paymentMethod: string;
  propertyType: string;
  aiCallStatus: string;
  aiCallOutcome: string;
  aiSentiment?: string;
  aiRecoveryLink?: string;
  excludeTests: boolean;
  search: string;
}
