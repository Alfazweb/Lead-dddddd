import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { pool } from '../database/client';

// Deterministic PRNG so demo telemetry is crisp, realistic, and reproducible
function createRng(seed = 20261215) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface WorkspaceProfile {
  companyCode: 'GLOBALINCH' | 'VASTU_SHIKHAR' | 'MANGO_TREE';
  categoryCode: string;
  label: string;
  ticketInr: number;
  upsellTicketInr: number;
  dominantEngine: 'AI_CALLING' | 'WHATSAPP_AI' | 'DUAL_AI' | 'META_VIDEO';
  adAccountId: string;
  accountName: string;
  funnels: string[];
  languages: string[];
  campaigns: Array<{
    id: string;
    name: string;
    objective: string;
    phaseBias: 'BEFORE_BLEEDER' | 'AFTER_WINNER' | 'HYBRID';
    ads: Array<{ id: string; name: string; creativeName: string; placement: string }>;
  }>;
  dailyLeadBaseBefore: number;
  dailyLeadBaseAfter: number;
  dailySpendBefore: number;
  dailySpendAfter: number;
  aiCallWinShare: number;
  waWinShare: number;
  metaWinShare: number;
}

const PROFILES: WorkspaceProfile[] = [
  {
    companyCode: 'GLOBALINCH',
    categoryCode: 'VASTU_REPORT',
    label: 'VastuWheel Automated Reports',
    ticketInr: 1499,
    upsellTicketInr: 2999,
    dominantEngine: 'AI_CALLING',
    adAccountId: 'act_demo_gi_vastu',
    accountName: 'GlobalInch · VastuWheel Ads',
    funnels: ['vastuwheel.com/16-zone-report', 'vastuwheel.com/home-energy-audit', 'vastuwheel.com/hindi-vastu-pdf'],
    languages: ['Hindi', 'English', 'Hinglish'],
    dailyLeadBaseBefore: 12,
    dailyLeadBaseAfter: 28,
    dailySpendBefore: 16500,
    dailySpendAfter: 17500,
    aiCallWinShare: 0.54,
    waWinShare: 0.20,
    metaWinShare: 0.26,
    campaigns: [
      {
        id: 'cmp_gi_vw_01',
        name: 'Broad Interest · Home Owners (Bleeder)',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_gi_vw_01a', name: 'Static Banner V1 - Generic Vastu', creativeName: 'Static Vastu Grid Banner', placement: 'Facebook Feed' },
          { id: 'ad_gi_vw_01b', name: 'Stock Reel - No Hook', creativeName: 'Stock House Tour Video', placement: 'Audience Network' },
        ],
      },
      {
        id: 'cmp_gi_vw_01b',
        name: 'Cold Pan-India Vastu Clicks (Legacy)',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_gi_vw_01c', name: 'Direction Chart Static', creativeName: 'Old Compass Poster', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_gi_vw_01c',
        name: 'Unfiltered Metro Apartments Broad',
        objective: 'OUTCOME_ENGAGEMENT',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_gi_vw_01d', name: 'Long Intro Video 3m', creativeName: 'Legacy Intro Cut', placement: 'Instagram Feed' },
        ],
      },
      {
        id: 'cmp_gi_vw_02',
        name: '16-Zone Vastu Diagnostic · Hook Reels',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_gi_vw_02a', name: 'Reel Hook: North-East Entrance Mistake', creativeName: '16-Zone NE Mistake Reel (42s)', placement: 'Instagram Reels' },
          { id: 'ad_gi_vw_02b', name: 'Founder Walkthrough: Instant PDF Demo', creativeName: 'Founder VastuWheel Demo Video', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_gi_vw_02b',
        name: 'Homeowners 30–55 · Lookalike 1% Sales',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_gi_vw_02c', name: '16-Zone Kitchen & Bedroom Fix', creativeName: 'Home Energy Audit Reel', placement: 'Instagram Reels' },
        ],
      },
      {
        id: 'cmp_gi_vw_02c',
        name: 'Hindi Hinglish Floorplan · Dynamic Video',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_gi_vw_02d', name: 'Upload Floorplan -> 60s Score', creativeName: 'Floorplan Score Demo Video', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_gi_vw_03',
        name: 'Retargeting · Checkout Dropoffs + AI Callback',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_gi_vw_03a', name: 'Testimonial Story · Family Energy Shift', creativeName: 'Customer Proof Story Reel', placement: 'Instagram Stories' },
          { id: 'ad_gi_vw_03b', name: '2-Min Sample Report Preview', creativeName: 'Sample Report Carousel Video', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_gi_vw_04',
        name: 'Tier-1 & Tier-2 Property Buyers · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_gi_vw_04a', name: 'New Flat Griha Pravesh Checklist', creativeName: 'Griha Pravesh Vastu Reel', placement: 'Instagram Reels' },
        ],
      },
    ],
  },
  {
    companyCode: 'GLOBALINCH',
    categoryCode: 'PALMISTRY',
    label: 'Palmistry & AI Career Reading',
    ticketInr: 999,
    upsellTicketInr: 1999,
    dominantEngine: 'WHATSAPP_AI',
    adAccountId: 'act_demo_gi_palm',
    accountName: 'GlobalInch · Palmistry AI Ads',
    funnels: ['palmistry.globalinch.in/scan', 'palmistry.globalinch.in/career-line'],
    languages: ['Hindi', 'English', 'Gujarati'],
    dailyLeadBaseBefore: 7,
    dailyLeadBaseAfter: 16,
    dailySpendBefore: 6200,
    dailySpendAfter: 6500,
    aiCallWinShare: 0.18,
    waWinShare: 0.58,
    metaWinShare: 0.24,
    campaigns: [
      {
        id: 'cmp_gi_pm_01',
        name: 'Generic Astrology Link Clicks (Bleeder)',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_gi_pm_01a', name: 'Text Heavy Palm Graphic', creativeName: 'Static Palm Diagram', placement: 'Facebook Feed' },
          { id: 'ad_gi_pm_01b', name: 'Unfocused Fortune Reel', creativeName: 'Generic Fortune Clip', placement: 'Instagram Feed' },
        ],
      },
      {
        id: 'cmp_gi_pm_01b',
        name: 'Broad Youth Horoscope Traffic (Legacy)',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_gi_pm_01c', name: 'Free Palm Quote Poster', creativeName: 'Quote Static Banner', placement: 'Audience Network' }],
      },
      {
        id: 'cmp_gi_pm_01c',
        name: 'Cold Boosted Career Posts',
        objective: 'OUTCOME_ENGAGEMENT',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_gi_pm_01d', name: 'Boosted Carousel V1', creativeName: 'Career Slide Carousel', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_gi_pm_02',
        name: 'AI Palm Photo Scan · WhatsApp Flow',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_gi_pm_02a', name: 'Upload Palm Photo -> Instant AI Reading', creativeName: 'Palm Scan Phone Mockup Reel', placement: 'Instagram Reels' },
          { id: 'ad_gi_pm_02b', name: 'Career & Wealth Line Breakdown', creativeName: 'Fate Line Explainer Reel', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_gi_pm_02b',
        name: 'Wealth Triangle & Sun Line · Reels',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_gi_pm_02c', name: 'Money Triangle Explained in 35s', creativeName: 'Wealth Line Hook Reel', placement: 'Instagram Reels' }],
      },
      {
        id: 'cmp_gi_pm_02c',
        name: 'WhatsApp Retargeting · Incomplete Scans',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_gi_pm_02d', name: 'Your Palm Report Is Ready Preview', creativeName: 'Report Preview Story', placement: 'Instagram Stories' }],
      },
      {
        id: 'cmp_gi_pm_03',
        name: 'Marriage & Business Timing · Lookalike 2%',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_gi_pm_03a', name: 'Hinglish Q&A Reel · Sun Mount', creativeName: 'Sun Mount Video Hook', placement: 'Instagram Reels' },
        ],
      },
      {
        id: 'cmp_gi_pm_04',
        name: 'Working Professionals 25–42 · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [{ id: 'ad_gi_pm_04a', name: 'Job Switch & Growth Line Reel', creativeName: 'Career Timing Reel', placement: 'Facebook Reels' }],
      },
    ],
  },
  {
    companyCode: 'VASTU_SHIKHAR',
    categoryCode: 'VASTU',
    label: 'Vastu Architecture & Floor Plan',
    ticketInr: 1499,
    upsellTicketInr: 4999,
    dominantEngine: 'DUAL_AI',
    adAccountId: 'act_demo_vs_vastu',
    accountName: 'Vastu Shikhar · Vastu Ads',
    funnels: ['vastushikhar.com/97-audit', 'vastushikhar.com/floor-plan-pro'],
    languages: ['Hindi', 'English', 'Marathi'],
    dailyLeadBaseBefore: 48,
    dailyLeadBaseAfter: 110,
    dailySpendBefore: 95000,
    dailySpendAfter: 105000,
    aiCallWinShare: 0.37,
    waWinShare: 0.35,
    metaWinShare: 0.28,
    campaigns: [
      {
        id: 'cmp_vs_va_01',
        name: 'Cold Broad Vastu Awareness (Legacy)',
        objective: 'OUTCOME_ENGAGEMENT',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_vs_va_01a', name: 'Long 4-Min Lecture Cut', creativeName: 'Unedited Seminar Clip', placement: 'Facebook Feed' },
          { id: 'ad_vs_va_01b', name: 'Old Poster Ad V2', creativeName: 'Text Poster Static', placement: 'Audience Network' },
        ],
      },
      {
        id: 'cmp_vs_va_01b',
        name: 'Untargeted Home Decor Clicks',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_va_01c', name: 'Interior Photo Banner', creativeName: 'Interior Static V1', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_vs_va_01c',
        name: 'Generic Festival Vastu Reach',
        objective: 'OUTCOME_AWARENESS',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_va_01d', name: 'Diwali Generic Clip', creativeName: 'Festival Reach Clip', placement: 'Instagram Stories' }],
      },
      {
        id: 'cmp_vs_va_02',
        name: '₹97 Vastu Blueprint + ₹1499 Upgrade Funnel',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_vs_va_02a', name: 'Kitchen South-East Fix in 30 Sec', creativeName: 'SE Kitchen Hook Reel', placement: 'Instagram Reels' },
          { id: 'ad_vs_va_02b', name: 'Toilet Zone Remedy Without Demolition', creativeName: 'No-Demolition Remedy Reel', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_vs_va_02b',
        name: 'Commercial Shop & Office Vastu · Scale',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_va_02c', name: 'Cash Counter Direction Mistake', creativeName: 'Shop Cashflow Hook Reel', placement: 'Instagram Reels' }],
      },
      {
        id: 'cmp_vs_va_02c',
        name: '1% Buyer Lookalike · Architects & Builders',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_va_02d', name: 'Plot Selection 5-Point Video', creativeName: 'Plot Vastu Walkthrough', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_vs_va_03',
        name: 'Dual AI Recovery · Floor Plan Followup',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_vs_va_03a', name: 'Before/After Office Cashflow Case Study', creativeName: 'Office Vastu Case Study Video', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_vs_va_04',
        name: 'Homeowners Mumbai/Delhi/Pune · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [{ id: 'ad_vs_va_04a', name: 'Main Door Placement 45s Guide', creativeName: 'Main Door Hook Video', placement: 'Instagram Reels' }],
      },
    ],
  },
  {
    companyCode: 'VASTU_SHIKHAR',
    categoryCode: 'ASTROLOGY',
    label: 'Vedic Astrology & Janam Kundali',
    ticketInr: 1199,
    upsellTicketInr: 2499,
    dominantEngine: 'META_VIDEO',
    adAccountId: 'act_demo_vs_astro',
    accountName: 'Vastu Shikhar · Astrology Ads',
    funnels: ['vastushikhar.com/kundali-ai', 'vastushikhar.com/dasha-2027'],
    languages: ['Hindi', 'English'],
    dailyLeadBaseBefore: 8,
    dailyLeadBaseAfter: 18,
    dailySpendBefore: 8200,
    dailySpendAfter: 8400,
    aiCallWinShare: 0.22,
    waWinShare: 0.19,
    metaWinShare: 0.59,
    campaigns: [
      {
        id: 'cmp_vs_as_01',
        name: 'Untargeted Horoscope Boosted Posts',
        objective: 'OUTCOME_AWARENESS',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_vs_as_01a', name: 'Daily Rashifal Generic Slide', creativeName: 'Generic Zodiac Slideshow', placement: 'Facebook Feed' },
          { id: 'ad_vs_as_01b', name: 'Low-CTR Static Kundali', creativeName: 'Static Kundali Chart', placement: 'Instagram Stories' },
        ],
      },
      {
        id: 'cmp_vs_as_01b',
        name: 'Cold Planetary Link Clicks (Bleeder)',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_as_01c', name: 'Planet Symbols Banner', creativeName: 'Zodiac Static V2', placement: 'Audience Network' }],
      },
      {
        id: 'cmp_vs_as_01c',
        name: 'Broad Kundali Matching Awareness',
        objective: 'OUTCOME_ENGAGEMENT',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_as_01d', name: '5-Min Unedited Lecture', creativeName: 'Long Lecture Clip', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_vs_as_02',
        name: '2027 Mahadasha & Saturn Transit · Winners',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_vs_as_02a', name: 'Shani Sade Sati Practical Remedy Reel', creativeName: 'Saturn Transit Hook Reel (48% Hold)', placement: 'Instagram Reels' },
          { id: 'ad_vs_as_02b', name: 'Personalized 45-Page Kundali Walkthrough', creativeName: '45-Page Kundali Flip Video', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_vs_as_02b',
        name: 'Rahu-Ketu & Career Switch · High CTR',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_as_02c', name: 'Rahu Dasha Career Breakthrough', creativeName: 'Rahu Dasha Explainer Reel', placement: 'Instagram Reels' }],
      },
      {
        id: 'cmp_vs_as_02c',
        name: 'Kundali PDF + AI Callback Retargeting',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_as_02d', name: 'Sample Kundali Inside Look', creativeName: 'Sample PDF Scroll Video', placement: 'Facebook Reels' }],
      },
      {
        id: 'cmp_vs_as_03',
        name: 'High-Intent Lookalike · Business Owners',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_vs_as_03a', name: 'Founder Muhurat & Rajyoga Reel', creativeName: 'Business Rajyoga Video', placement: 'Instagram Reels' },
        ],
      },
      {
        id: 'cmp_vs_as_04',
        name: 'Marriage Timing & Gun Milan · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [{ id: 'ad_vs_as_04a', name: 'Manglik Myth vs Reality Reel', creativeName: 'Marriage Timing Video', placement: 'Instagram Reels' }],
      },
    ],
  },
  {
    companyCode: 'VASTU_SHIKHAR',
    categoryCode: 'CONSULTANCY',
    label: '1-on-1 Vastu & Architecture Consultancy',
    ticketInr: 4999,
    upsellTicketInr: 9999,
    dominantEngine: 'AI_CALLING',
    adAccountId: 'act_demo_vs_consult',
    accountName: 'Vastu Shikhar · Consultancy Ads',
    funnels: ['vastushikhar.com/1on1-consult', 'vastushikhar.com/factory-audit'],
    languages: ['Hindi', 'English'],
    dailyLeadBaseBefore: 14,
    dailyLeadBaseAfter: 32,
    dailySpendBefore: 48000,
    dailySpendAfter: 52000,
    aiCallWinShare: 0.56,
    waWinShare: 0.22,
    metaWinShare: 0.22,
    campaigns: [
      {
        id: 'cmp_vs_cn_01',
        name: 'Generic Architect & Home Lead Form (Low Show)',
        objective: 'OUTCOME_LEADS',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_vs_cn_01a', name: 'Instant Lead Form · No Qualification', creativeName: 'Basic Consultation Banner', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_vs_cn_01b',
        name: 'Cold Pan-India Business Traffic',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_cn_01c', name: 'Book Call Static Ad', creativeName: 'Static Office Banner', placement: 'Audience Network' }],
      },
      {
        id: 'cmp_vs_cn_01c',
        name: 'Broad NRI Property Reach',
        objective: 'OUTCOME_AWARENESS',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [{ id: 'ad_vs_cn_01d', name: 'Generic Slide Deck Video', creativeName: 'NRI Legacy Clip', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_vs_cn_02',
        name: 'Villa & Factory Vastu Audit · High-Ticket',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_vs_cn_02a', name: 'Industrial Factory Output Case Study', creativeName: 'Factory Vastu 3X ROI Video', placement: 'Facebook Feed' },
          { id: 'ad_vs_cn_02b', name: 'Luxury Villa Blueprint Audit', creativeName: 'Villa Blueprint Reel', placement: 'Instagram Reels' },
        ],
      },
      {
        id: 'cmp_vs_cn_02b',
        name: 'SME Founders · AI Voice Pre-Qualified',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_cn_02c', name: 'Warehouse & Retail Cashflow Fix', creativeName: 'SME Audit Case Study', placement: 'Facebook Reels' }],
      },
      {
        id: 'cmp_vs_cn_02c',
        name: 'High-Net-Worth Retargeting · 1-on-1 Slot',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [{ id: 'ad_vs_cn_02d', name: 'Chief Acharya 45-Min Slot Video', creativeName: 'Acharya Consultation Trailer', placement: 'Instagram Stories' }],
      },
      {
        id: 'cmp_vs_cn_03',
        name: 'Commercial Real Estate & Builders · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [{ id: 'ad_vs_cn_03a', name: 'Commercial Tower Entrance Study', creativeName: 'Tower Vastu Video', placement: 'Facebook Feed' }],
      },
      {
        id: 'cmp_vs_cn_04',
        name: 'Existing Buyers · VIP Onsite Upgrade',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [{ id: 'ad_vs_cn_04a', name: 'Onsite Energy Mapping Walkthrough', creativeName: 'Onsite Audit Demo', placement: 'Instagram Reels' }],
      },
    ],
  },
  {
    companyCode: 'MANGO_TREE',
    categoryCode: 'ASTROSHI',
    label: 'Astroshi Spiritual & Live Webinar',
    ticketInr: 499,
    upsellTicketInr: 1999,
    dominantEngine: 'WHATSAPP_AI',
    adAccountId: 'act_demo_mt_astroshi',
    accountName: 'Mango Tree · Astroshi Ads',
    funnels: ['astroshi.mangotreetech.com/webinar', 'astroshi.mangotreetech.com/live-pass'],
    languages: ['Hindi', 'Hinglish'],
    dailyLeadBaseBefore: 5,
    dailyLeadBaseAfter: 13,
    dailySpendBefore: 3500,
    dailySpendAfter: 3800,
    aiCallWinShare: 0.21,
    waWinShare: 0.51,
    metaWinShare: 0.28,
    campaigns: [
      {
        id: 'cmp_mt_as_01',
        name: 'Unfiltered Webinar Traffic · High Dropoff',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_mt_as_01a', name: 'Date Poster - No Urgency', creativeName: 'Static Webinar Flyer', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_mt_as_01b',
        name: 'Broad Spiritual Interest Link Clicks',
        objective: 'OUTCOME_TRAFFIC',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_mt_as_01c', name: 'Generic Mantra Banner', creativeName: 'Static Spiritual Banner', placement: 'Audience Network' },
        ],
      },
      {
        id: 'cmp_mt_as_01c',
        name: 'Cold Weekend Workshop Boosts',
        objective: 'OUTCOME_ENGAGEMENT',
        phaseBias: 'BEFORE_BLEEDER',
        ads: [
          { id: 'ad_mt_as_01d', name: 'Long Teaser Clip 2m', creativeName: 'Legacy Teaser Video', placement: 'Instagram Feed' },
        ],
      },
      {
        id: 'cmp_mt_as_02',
        name: 'Weekend Live Masterclass · WhatsApp Reminder',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_mt_as_02a', name: '3 Practical Remedies in 90-Min Live', creativeName: 'Masterclass Promo Reel', placement: 'Instagram Reels' },
          { id: 'ad_mt_as_02b', name: 'Attendee Feedback Clips Compilation', creativeName: 'Student Wins Montage', placement: 'Facebook Reels' },
        ],
      },
      {
        id: 'cmp_mt_as_02b',
        name: 'Sunday Energy Healing Pass · Lookalike 1%',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_mt_as_02c', name: 'Morning Routine Energy Shift Hook', creativeName: 'Morning Energy Reel', placement: 'Instagram Reels' },
        ],
      },
      {
        id: 'cmp_mt_as_02c',
        name: 'Abandoned Seat Checkout · WA AI Mate',
        objective: 'OUTCOME_SALES',
        phaseBias: 'AFTER_WINNER',
        ads: [
          { id: 'ad_mt_as_02d', name: 'Last 15 Seats Live Bonus Reel', creativeName: 'Urgency Seat Story', placement: 'Instagram Stories' },
        ],
      },
      {
        id: 'cmp_mt_as_03',
        name: 'Chakra & Vastu Remedies · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_mt_as_03a', name: 'Home Peace 3-Step Video', creativeName: 'Home Peace Guide Video', placement: 'Facebook Feed' },
        ],
      },
      {
        id: 'cmp_mt_as_04',
        name: 'Hindi Speaking Tier-2 Families · Evergreen',
        objective: 'OUTCOME_SALES',
        phaseBias: 'HYBRID',
        ads: [
          { id: 'ad_mt_as_04a', name: 'Family Harmony Live Session Clip', creativeName: 'Family Harmony Reel', placement: 'Facebook Reels' },
        ],
      },
    ],
  },
];

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Rohan', 'Karan', 'Vikram', 'Neha', 'Priya', 'Ananya', 'Pooja',
  'Siddharth', 'Rahul', 'Meera', 'Kavita', 'Deepak', 'Suresh', 'Nitin', 'Shruti', 'Manish', 'Divya',
  'Gaurav', 'Ritika', 'Harsh', 'Sneha', 'Rajesh', 'Swati', 'Abhishek', 'Tanvi', 'Varun', 'Nisha',
];
const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Gupta', 'Mehta', 'Agarwal', 'Joshi', 'Nair', 'Kulkarni', 'Malhotra',
  'Kapoor', 'Singhania', 'Bhatia', 'Deshmukh', 'Tiwari', 'Chauhan', 'Rao', 'Iyengar', 'Bansal', 'Saxena',
];
const CITIES = ['Mumbai', 'Delhi NCR', 'Bengaluru', 'Pune', 'Ahmedabad', 'Jaipur', 'Surat', 'Lucknow', 'Indore', 'Hyderabad'];
const FAIL_REASONS = [
  'UPI intent timeout on bank app',
  '3DS OTP session expired',
  'Insufficient balance / retry later',
  'Bank server slow response',
  'Card authentication aborted by user',
];
const PAY_METHODS = ['upi', 'card', 'netbanking', 'wallet'];

function dateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function run() {
  const rng = createRng(20261215);
  console.log('1. Creating isolated demo tables (leaving old raw tables 100% untouched)...');

  await pool.query(`
    DROP VIEW IF EXISTS
      demo_cj_all, demo_meta_all, demo_rzp_all,
      demo_cj_globalinch_all, demo_meta_globalinch_all, demo_rzp_globalinch_all,
      demo_cj_vastu_shikhar_all, demo_meta_vastu_shikhar_all, demo_rzp_vastu_shikhar_all,
      demo_cj_mango_tree_all, demo_meta_mango_tree_all, demo_rzp_mango_tree_all,
      demo_cj_globalinch_vastu_report, demo_meta_globalinch_vastu_report, demo_rzp_globalinch_vastu_report,
      demo_cj_globalinch_palmistry, demo_meta_globalinch_palmistry, demo_rzp_globalinch_palmistry,
      demo_cj_vastu_shikhar_vastu, demo_meta_vastu_shikhar_vastu, demo_rzp_vastu_shikhar_vastu,
      demo_cj_vastu_shikhar_astrology, demo_meta_vastu_shikhar_astrology, demo_rzp_vastu_shikhar_astrology,
      demo_cj_vastu_shikhar_consultancy, demo_meta_vastu_shikhar_consultancy, demo_rzp_vastu_shikhar_consultancy,
      demo_cj_mango_tree_astroshi, demo_meta_mango_tree_astroshi, demo_rzp_mango_tree_astroshi;

    DROP TABLE IF EXISTS demo_customer_journeys CASCADE;
    DROP TABLE IF EXISTS demo_meta_insights CASCADE;
    DROP TABLE IF EXISTS demo_razorpay_payments CASCADE;

    CREATE TABLE demo_customer_journeys (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_code VARCHAR(80) NOT NULL,
      category_code VARCHAR(80) NOT NULL,
      demo_phase VARCHAR(20) NOT NULL,
      demo_month VARCHAR(7) NOT NULL,
      wa_chat_status VARCHAR(40) NOT NULL DEFAULT 'NONE',
      wa_recovered_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      wa_chat_summary TEXT,
      tracking_status VARCHAR(40) NOT NULL DEFAULT 'UNTRACKED',
      profit_source VARCHAR(40) NOT NULL DEFAULT 'ORGANIC',
      journey_key VARCHAR(255) NOT NULL UNIQUE,
      unique_customer_id VARCHAR(120),
      customer_name VARCHAR(255) NOT NULL,
      phone_number VARCHAR(50),
      email_id VARCHAR(255),
      is_internal_test BOOLEAN NOT NULL DEFAULT FALSE,
      landing_funnel VARCHAR(100),
      report_language VARCHAR(150),
      property_type VARCHAR(100),
      entrance_direction VARCHAR(150),
      product_plan VARCHAR(150),
      base_report_status VARCHAR(50),
      base_report_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      upgrade_status VARCHAR(50),
      upgrade_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      addon_name VARCHAR(150),
      total_attempts_count INTEGER NOT NULL DEFAULT 1,
      captured_attempts_count INTEGER NOT NULL DEFAULT 0,
      failed_attempts_count INTEGER NOT NULL DEFAULT 0,
      final_status VARCHAR(50) NOT NULL,
      last_attempt_status VARCHAR(50) NOT NULL,
      recovered_after_failure BOOLEAN NOT NULL DEFAULT FALSE,
      last_failure_reason TEXT,
      total_captured_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      total_fee_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      total_tax_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      total_net_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      refund_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      refund_status VARCHAR(50),
      payment_method VARCHAR(50),
      payment_vpa_or_bank VARCHAR(255),
      latest_razorpay_order_id VARCHAR(120),
      latest_razorpay_payment_id VARCHAR(120),
      all_payment_ids JSONB NOT NULL DEFAULT '[]',
      attribution_status VARCHAR(80),
      utm_source VARCHAR(100),
      placement VARCHAR(150),
      meta_campaign_id VARCHAR(100),
      meta_campaign_name VARCHAR(255),
      meta_adset_id VARCHAR(100),
      meta_adset_name VARCHAR(255),
      meta_ad_id VARCHAR(100),
      meta_ad_name VARCHAR(255),
      meta_creative_id VARCHAR(100),
      meta_creative_name TEXT,
      meta_thumbnail_url TEXT,
      ad_day_spend_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      ad_day_impressions BIGINT NOT NULL DEFAULT 0,
      ad_day_clicks BIGINT NOT NULL DEFAULT 0,
      raw_utm_campaign TEXT,
      first_attempt_at TIMESTAMPTZ,
      last_attempt_at TIMESTAMPTZ,
      captured_at TIMESTAMPTZ,
      attempts_timeline JSONB NOT NULL DEFAULT '[]',
      ai_call_status VARCHAR(60) NOT NULL DEFAULT 'NOT_CALLED',
      ai_call_attempts INTEGER NOT NULL DEFAULT 0,
      ai_call_duration_sec INTEGER NOT NULL DEFAULT 0,
      ai_call_outcome VARCHAR(120),
      ai_call_summary TEXT,
      ai_call_recording_url TEXT,
      ai_last_called_at TIMESTAMPTZ,
      ai_recovery_link_sent BOOLEAN NOT NULL DEFAULT FALSE,
      ai_recovered_revenue_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
      ai_sentiment VARCHAR(40),
      ai_lead_category VARCHAR(40),
      ai_lead_score INTEGER,
      ai_next_action TEXT,
      ai_transcript TEXT,
      ai_call_provider VARCHAR(40),
      coupon_applied VARCHAR(120),
      customer_location VARCHAR(150),
      primary_challenge TEXT,
      date_of_birth VARCHAR(60),
      gender VARCHAR(40),
      base_reference_id VARCHAR(120),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_dcj_scope_dt ON demo_customer_journeys (company_code, category_code, last_attempt_at DESC);
    CREATE INDEX idx_dcj_phase ON demo_customer_journeys (demo_phase, final_status);
    CREATE INDEX idx_dcj_ai_status ON demo_customer_journeys (ai_call_status, wa_chat_status);
    CREATE INDEX idx_dcj_cmp ON demo_customer_journeys (meta_campaign_id);
    CREATE INDEX idx_dcj_phone ON demo_customer_journeys (phone_number);

    CREATE TABLE demo_meta_insights (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_code VARCHAR(80) NOT NULL,
      category_code VARCHAR(80) NOT NULL,
      demo_phase VARCHAR(20) NOT NULL,
      leads_count BIGINT NOT NULL DEFAULT 0,
      video_hook_rate NUMERIC(8, 2) NOT NULL DEFAULT 0,
      video_hold_rate NUMERIC(8, 2) NOT NULL DEFAULT 0,
      attributed_revenue_inr NUMERIC(14, 2) NOT NULL DEFAULT 0,
      net_profit_inr NUMERIC(14, 2) NOT NULL DEFAULT 0,
      wasted_spend_inr NUMERIC(14, 2) NOT NULL DEFAULT 0,
      ad_account_id VARCHAR(100) NOT NULL,
      account_name VARCHAR(255),
      account_currency VARCHAR(20) DEFAULT 'INR',
      campaign_id VARCHAR(100) NOT NULL,
      campaign_name VARCHAR(255) NOT NULL,
      objective VARCHAR(100),
      buying_type VARCHAR(100),
      adset_id VARCHAR(100) NOT NULL,
      adset_name VARCHAR(255) NOT NULL,
      optimization_goal VARCHAR(100),
      ad_id VARCHAR(100) NOT NULL,
      ad_name VARCHAR(255) NOT NULL,
      effective_status VARCHAR(50),
      creative_id VARCHAR(100),
      creative_name VARCHAR(255),
      thumbnail_url TEXT,
      date_start DATE NOT NULL,
      date_stop DATE NOT NULL,
      spend NUMERIC(14, 4) NOT NULL DEFAULT 0,
      impressions BIGINT NOT NULL DEFAULT 0,
      reach BIGINT NOT NULL DEFAULT 0,
      frequency NUMERIC(10, 4) NOT NULL DEFAULT 0,
      clicks BIGINT NOT NULL DEFAULT 0,
      unique_clicks BIGINT NOT NULL DEFAULT 0,
      ctr NUMERIC(10, 4) NOT NULL DEFAULT 0,
      unique_ctr NUMERIC(10, 4) NOT NULL DEFAULT 0,
      cpc NUMERIC(12, 4) NOT NULL DEFAULT 0,
      cpm NUMERIC(12, 4) NOT NULL DEFAULT 0,
      cpp NUMERIC(12, 4) NOT NULL DEFAULT 0,
      cost_per_unique_click NUMERIC(12, 4) NOT NULL DEFAULT 0,
      inline_link_clicks BIGINT NOT NULL DEFAULT 0,
      inline_link_click_ctr NUMERIC(10, 4) NOT NULL DEFAULT 0,
      cost_per_inline_link_click NUMERIC(12, 4) NOT NULL DEFAULT 0,
      inline_post_engagement BIGINT NOT NULL DEFAULT 0,
      cost_per_inline_post_engagement NUMERIC(12, 4) NOT NULL DEFAULT 0,
      social_spend NUMERIC(14, 4) NOT NULL DEFAULT 0,
      outbound_clicks JSONB,
      outbound_clicks_ctr JSONB,
      cost_per_outbound_click JSONB,
      actions JSONB,
      unique_actions JSONB,
      action_values JSONB,
      cost_per_action_type JSONB,
      cost_per_unique_action_type JSONB,
      conversions JSONB,
      conversion_values JSONB,
      cost_per_conversion JSONB,
      purchase_roas JSONB,
      website_purchase_roas JSONB,
      website_ctr JSONB,
      video_play_actions JSONB,
      video_p25_watched_actions JSONB,
      video_p50_watched_actions JSONB,
      video_p75_watched_actions JSONB,
      video_p95_watched_actions JSONB,
      video_p100_watched_actions JSONB,
      video_thruplay_watched_actions JSONB,
      video_30_sec_watched_actions JSONB,
      video_avg_time_watched_actions JSONB,
      quality_ranking VARCHAR(100),
      engagement_rate_ranking VARCHAR(100),
      conversion_rate_ranking VARCHAR(100),
      raw_payload JSONB,
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_dmi_scope_dt ON demo_meta_insights (company_code, category_code, date_start);
    CREATE INDEX idx_dmi_cmp_dt ON demo_meta_insights (campaign_id, date_start);
    CREATE INDEX idx_dmi_phase ON demo_meta_insights (demo_phase);

    CREATE TABLE demo_razorpay_payments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_code VARCHAR(80) NOT NULL,
      category_code VARCHAR(80) NOT NULL,
      demo_phase VARCHAR(20) NOT NULL,
      razorpay_payment_id VARCHAR(100) NOT NULL UNIQUE,
      entity VARCHAR(50) DEFAULT 'payment',
      amount BIGINT NOT NULL,
      amount_inr NUMERIC(12, 2) NOT NULL,
      currency VARCHAR(10) DEFAULT 'INR',
      status VARCHAR(50) NOT NULL,
      order_id VARCHAR(100),
      invoice_id VARCHAR(100),
      international BOOLEAN DEFAULT FALSE,
      method VARCHAR(50),
      amount_refunded BIGINT DEFAULT 0,
      refund_status VARCHAR(50),
      captured BOOLEAN DEFAULT FALSE,
      description TEXT,
      card_id VARCHAR(100),
      card_details JSONB,
      bank VARCHAR(100),
      wallet VARCHAR(100),
      vpa VARCHAR(255),
      email VARCHAR(255),
      contact VARCHAR(50),
      fee BIGINT DEFAULT 0,
      tax BIGINT DEFAULT 0,
      error_code VARCHAR(100),
      error_description TEXT,
      error_source VARCHAR(100),
      error_step VARCHAR(100),
      error_reason VARCHAR(255),
      acquirer_data JSONB,
      upi JSONB,
      notes JSONB,
      razorpay_created_at_unix BIGINT,
      razorpay_created_at TIMESTAMPTZ NOT NULL,
      raw_payload JSONB,
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_drp_scope_dt ON demo_razorpay_payments (company_code, category_code, razorpay_created_at DESC);
    CREATE INDEX idx_drp_status ON demo_razorpay_payments (status);
  `);

  console.log('2. Creating updatable workspace views...');
  const viewSpecs = [
    ['all', null, null],
    ['globalinch_all', 'GLOBALINCH', null],
    ['vastu_shikhar_all', 'VASTU_SHIKHAR', null],
    ['mango_tree_all', 'MANGO_TREE', null],
    ['globalinch_vastu_report', 'GLOBALINCH', 'VASTU_REPORT'],
    ['globalinch_palmistry', 'GLOBALINCH', 'PALMISTRY'],
    ['vastu_shikhar_vastu', 'VASTU_SHIKHAR', 'VASTU'],
    ['vastu_shikhar_astrology', 'VASTU_SHIKHAR', 'ASTROLOGY'],
    ['vastu_shikhar_consultancy', 'VASTU_SHIKHAR', 'CONSULTANCY'],
    ['mango_tree_astroshi', 'MANGO_TREE', 'ASTROSHI'],
  ] as const;

  for (const [suffix, comp, cat] of viewSpecs) {
    const conds: string[] = [];
    if (comp) conds.push(`company_code = '${comp}'`);
    if (cat) conds.push(`category_code = '${cat}'`);
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    await pool.query(`
      CREATE OR REPLACE VIEW demo_cj_${suffix} AS SELECT * FROM demo_customer_journeys ${where};
      CREATE OR REPLACE VIEW demo_meta_${suffix} AS SELECT * FROM demo_meta_insights ${where};
      CREATE OR REPLACE VIEW demo_rzp_${suffix} AS SELECT * FROM demo_razorpay_payments ${where};
    `);
  }

  console.log('3. Generating 4 months (Sep–Oct BEFORE vs Nov–Dec AFTER) across all 6 workspaces...');
  const startDay = new Date('2026-09-01T00:00:00Z');
  const endDay = new Date('2026-12-15T00:00:00Z');
  const totalDays = Math.round((endDay.getTime() - startDay.getTime()) / 86400000) + 1; // 106 days (Sep 1 -> Dec 15)

  const journeyRows: any[] = [];
  const metaRows: any[] = [];
  const rzpRows: any[] = [];

  let phoneSeq = 9810000000;
  let paySeq = 100000;

  for (const prof of PROFILES) {
    for (let dIdx = 0; dIdx < totalDays; dIdx++) {
      const cur = addDays(startDay, dIdx);
      const dt = dateStr(cur);
      const month = dt.slice(0, 7); // 2026-09, 2026-10, 2026-11, 2026-12
      const isAfter = dt >= '2026-11-01';
      const phase = isAfter ? 'AFTER' : 'BEFORE';

      // Ramp-up within After phase (smooth 25-day climb from ~1.05x to ~1.95x — zero fake cliff)
      const afterProgress = isAfter ? Math.min(1, (dIdx - 60) / 25) : 0;

      // Choose active ads for this day
      const activeAds: Array<{ camp: WorkspaceProfile['campaigns'][number]; ad: WorkspaceProfile['campaigns'][number]['ads'][number] }> = [];
      for (const camp of prof.campaigns) {
        if (!isAfter && camp.phaseBias === 'AFTER_WINNER') continue;
        if (isAfter && camp.phaseBias === 'BEFORE_BLEEDER' && dIdx > 68) continue; // paused bleeders within 1 week of LeadPulse!
        for (const ad of camp.ads) {
          activeAds.push({ camp, ad });
        }
      }

      const daySpendTarget = isAfter
        ? prof.dailySpendAfter * (0.9 + rng() * 0.25)
        : prof.dailySpendBefore * (0.85 + rng() * 0.3);

      const adWeights = activeAds.map(({ camp }) => {
        if (!isAfter) return camp.phaseBias === 'BEFORE_BLEEDER' ? 2.4 : 1.0;
        return camp.phaseBias === 'AFTER_WINNER' ? 2.6 : camp.phaseBias === 'HYBRID' ? 1.4 : 0.35;
      });
      const weightSum = adWeights.reduce((a, b) => a + b, 0) || 1;

      const dayLeadsTarget = Math.max(
        1,
        Math.round(
          isAfter
            ? prof.dailyLeadBaseAfter * (0.85 + 0.35 * afterProgress + rng() * 0.25)
            : prof.dailyLeadBaseBefore * (0.75 + rng() * 0.45)
        )
      );

      // Generate Meta Insights per active ad for this day
      const dayAdSpends: Array<{ camp: any; ad: any; spend: number; imp: number; clicks: number; leads: number }> = [];
      for (let aIdx = 0; aIdx < activeAds.length; aIdx++) {
        const { camp, ad } = activeAds[aIdx];
        const spend = Number(((daySpendTarget * adWeights[aIdx]) / weightSum).toFixed(2));
        const isWinnerAd = isAfter && camp.phaseBias !== 'BEFORE_BLEEDER';
        const ctrPct = isWinnerAd
          ? Number((2.1 + rng() * 1.4 + (prof.dominantEngine === 'META_VIDEO' ? 0.8 : 0)).toFixed(2))
          : Number((0.42 + rng() * 0.45).toFixed(2));
        const cpm = isWinnerAd ? 155 + rng() * 55 : 230 + rng() * 90;
        const impressions = Math.max(200, Math.round((spend / cpm) * 1000));
        const reach = Math.round(impressions * (0.78 + rng() * 0.14));
        const clicks = Math.max(4, Math.round((impressions * ctrPct) / 100));
        const linkClicks = Math.max(2, Math.round(clicks * (isWinnerAd ? 0.78 : 0.48)));
        const videoPlays = Math.round(impressions * (isWinnerAd ? 0.56 : 0.28));
        const p25 = Math.round(videoPlays * (isWinnerAd ? 0.64 : 0.32));
        const p50 = Math.round(p25 * (isWinnerAd ? 0.62 : 0.35));
        const p75 = Math.round(p50 * (isWinnerAd ? 0.58 : 0.28));
        const p95 = Math.round(p75 * (isWinnerAd ? 0.52 : 0.22));
        const hookRate = Number(((p25 / Math.max(1, impressions)) * 100).toFixed(2));
        const holdRate = Number(((p75 / Math.max(1, videoPlays)) * 100).toFixed(2));
        const adLeads = Math.max(0, Math.round((dayLeadsTarget * adWeights[aIdx]) / weightSum));
        const wastedSpend = isWinnerAd ? Number((spend * 0.06).toFixed(2)) : Number((spend * (isAfter ? 0.38 : 0.72)).toFixed(2));

        dayAdSpends.push({ camp, ad, spend, imp: impressions, clicks, leads: adLeads });

        metaRows.push({
          company_code: prof.companyCode,
          category_code: prof.categoryCode,
          demo_phase: phase,
          leads_count: adLeads,
          video_hook_rate: hookRate,
          video_hold_rate: holdRate,
          attributed_revenue_inr: 0, // updated after journeys are generated
          net_profit_inr: 0,
          wasted_spend_inr: wastedSpend,
          ad_account_id: prof.adAccountId,
          account_name: prof.accountName,
          campaign_id: camp.id,
          campaign_name: camp.name,
          objective: camp.objective,
          adset_id: `${camp.id}_set`,
          adset_name: `${camp.name} · AdSet`,
          ad_id: ad.id,
          ad_name: ad.name,
          effective_status: isAfter && camp.phaseBias === 'BEFORE_BLEEDER' ? 'PAUSED' : 'ACTIVE',
          creative_id: `cr_${ad.id}`,
          creative_name: ad.creativeName,
          date_start: dt,
          date_stop: dt,
          spend,
          impressions,
          reach,
          frequency: Number((impressions / Math.max(1, reach)).toFixed(2)),
          clicks,
          unique_clicks: Math.round(clicks * 0.88),
          ctr: ctrPct,
          unique_ctr: Number((ctrPct * 0.9).toFixed(2)),
          cpc: Number((spend / Math.max(1, clicks)).toFixed(2)),
          cpm: Number(cpm.toFixed(2)),
          inline_link_clicks: linkClicks,
          inline_link_click_ctr: Number(((linkClicks / Math.max(1, impressions)) * 100).toFixed(2)),
          video_play_actions: JSON.stringify([{ action_type: 'video_view', value: String(videoPlays) }]),
          video_p25_watched_actions: JSON.stringify([{ action_type: 'video_view', value: String(p25) }]),
          video_p50_watched_actions: JSON.stringify([{ action_type: 'video_view', value: String(p50) }]),
          video_p75_watched_actions: JSON.stringify([{ action_type: 'video_view', value: String(p75) }]),
          video_p95_watched_actions: JSON.stringify([{ action_type: 'video_view', value: String(p95) }]),
          video_thruplay_watched_actions: JSON.stringify([{ action_type: 'video_view', value: String(p75) }]),
          quality_ranking: isWinnerAd ? 'ABOVE_AVERAGE' : 'BELOW_AVERAGE_20',
          engagement_rate_ranking: isWinnerAd ? 'ABOVE_AVERAGE' : 'BELOW_AVERAGE_35',
          conversion_rate_ranking: isWinnerAd ? 'ABOVE_AVERAGE' : 'BELOW_AVERAGE_35',
        });
      }

      // Generate daily Customer Journeys + Razorpay Attempts
      const revenueByAd = new Map<string, number>();
      // Sample ~35% of leads on dense days or cap at 10-16 journeys/day for crisp fast DB + exact KPIs
      // Natural, believable ROAS: Before ~0.48x–0.82x (₹3k–₹6.5k on ₹8k spend), After smoothly climbs 1.05x -> 1.85x–2.10x (₹13k–₹17k on ₹8k spend)
      const targetAfterCeiling = prof.dominantEngine === 'META_VIDEO' ? 1.98 : prof.categoryCode === 'CONSULTANCY' ? 2.10 : 1.88;
      const targetDayRoas = isAfter
        ? 1.02 + afterProgress * (targetAfterCeiling - 1.02) + (rng() - 0.5) * 0.28
        : 0.46 + rng() * 0.36;
      const targetDayRevenue = daySpendTarget * targetDayRoas;
      const avgTicketRef = isAfter ? Math.round((prof.ticketInr + prof.upsellTicketInr) / 2) : prof.ticketInr;
      const expectedCaptured = Math.max(1, Math.round(targetDayRevenue / Math.max(499, avgTicketRef)));
      const jCount = isAfter
        ? Math.max(3, Math.min(24, Math.round(expectedCaptured / 0.78)))
        : Math.max(2, Math.min(14, Math.round(expectedCaptured / 0.40)));
      const perWinningJourneyInr = Math.max(
        prof.ticketInr,
        Math.round(targetDayRevenue / Math.max(1, Math.round(jCount * (isAfter ? 0.78 : 0.36))))
      );

      const adPickPool = dayAdSpends.map((x) => ({
        ...x,
        pickWeight: isAfter && x.camp.phaseBias === 'BEFORE_BLEEDER' ? x.spend * 0.12 : x.spend * (x.camp.phaseBias === 'AFTER_WINNER' ? 1.3 : 1.0),
      }));
      const totalPickWeight = adPickPool.reduce((s, x) => s + x.pickWeight, 0) || 1;
      const pickWeightedAd = () => {
        let r = rng() * totalPickWeight;
        for (const item of adPickPool) {
          r -= item.pickWeight;
          if (r <= 0) return item;
        }
        return adPickPool[0];
      };

      for (let j = 0; j < jCount; j++) {
        phoneSeq++;
        const fn = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
        const ln = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
        const fullName = `${fn} ${ln}`;
        const phone = `+91${phoneSeq}`;
        const email = `${fn.toLowerCase()}.${ln.toLowerCase()}.${phoneSeq % 1000}@demo.leadpulse.in`;
        const city = CITIES[Math.floor(rng() * CITIES.length)];
        const funnel = prof.funnels[Math.floor(rng() * prof.funnels.length)];
        const lang = prof.languages[Math.floor(rng() * prof.languages.length)];
        const method = PAY_METHODS[Math.floor(rng() * PAY_METHODS.length)];
        const adPick = pickWeightedAd();

        const attemptHour = 8 + Math.floor(rng() * 14);
        const attemptMin = Math.floor(rng() * 60);
        const firstAt = new Date(`${dt}T${String(attemptHour).padStart(2, '0')}:${String(attemptMin).padStart(2, '0')}:00+05:30`);
        const lastAt = new Date(firstAt.getTime() + (isAfter ? 18 : 3) * 60000);

        const isTracked = isAfter ? rng() < 0.96 : rng() < 0.55;
        const baseTicket = isAfter && rng() < 0.35 ? prof.upsellTicketInr : prof.ticketInr;
        const ticketAmount = Math.max(baseTicket, Math.round(perWinningJourneyInr / 50) * 50);

        let finalStatus: 'CAPTURED' | 'FAILED' = 'FAILED';
        let recoveredAfterFailure = false;
        let aiCallStatus = 'NOT_CALLED';
        let aiCallAttempts = 0;
        let aiCallDuration = 0;
        let aiCallOutcome: string | null = null;
        let aiCallSummary: string | null = null;
        let aiRecoveredInr = 0;
        let aiLinkSent = false;
        let aiSentiment: string | null = null;
        let aiLeadCategory: string | null = null;
        let aiLeadScore: number | null = null;
        let aiTranscript: string | null = null;
        let waChatStatus = 'NONE';
        let waRecoveredInr = 0;
        let waChatSummary: string | null = null;
        let profitSource = 'NONE';
        let failedCount = 0;
        let capturedCount = 0;

        if (!isAfter) {
          // BEFORE: ~32% direct capture, ~68% failed & NEVER recovered (0 AI Call, 0 WhatsApp AI)
          if (rng() < 0.32) {
            finalStatus = 'CAPTURED';
            capturedCount = 1;
            profitSource = isTracked ? 'META_VIDEO' : 'ORGANIC';
          } else {
            finalStatus = 'FAILED';
            failedCount = 1 + (rng() < 0.3 ? 1 : 0);
          }
        } else {
          // AFTER: ~34% direct capture (enhanced by Meta Video optimization), ~52% initially fail -> rescued by AI Calling or WhatsApp AI!
          const roll = rng();
          if (roll < 0.36) {
            finalStatus = 'CAPTURED';
            capturedCount = 1;
            profitSource = 'META_VIDEO';
          } else if (roll < 0.84) {
            // Initial payment failed -> Instant AI Recovery!
            failedCount = 1;
            capturedCount = 1;
            finalStatus = 'CAPTURED';
            recoveredAfterFailure = true;

            // Choose winning channel matching workspace profile
            const engineRoll = rng();
            const aiCallThreshold = prof.aiCallWinShare / Math.max(0.1, prof.aiCallWinShare + prof.waWinShare);
            if (engineRoll < aiCallThreshold) {
              const isInboundCb = rng() < 0.16;
              aiCallStatus = 'RECOVERED_BY_AI';
              aiCallAttempts = 1;
              aiCallDuration = 55 + Math.floor(rng() * 95);
              aiCallOutcome = isInboundCb ? 'Inbound Callback · Payment Recovered on AI Call' : 'Payment Recovered on AI Call';
              aiCallSummary = `AiTeleMate called within 45s after ${FAIL_REASONS[0]}; resolved doubt & closed ${prof.label}.`;
              aiRecoveredInr = ticketAmount;
              aiLinkSent = true;
              aiSentiment = 'Positive';
              aiLeadCategory = 'Hot';
              aiLeadScore = 84 + Math.floor(rng() * 14);
              aiTranscript = `AI: Namaste ${fn} ji, aapka ${prof.label} checkout bank timeout ki wajah se ruk gaya tha. Kya main instant UPI link WhatsApp karoon?\nCustomer: Haan bhej do, abhi pay karta hoon.`;
              waChatStatus = 'SENT';
              profitSource = 'AI_CALLING';
            } else {
              // AI Call unanswered/busy -> WhatsApp AI Mate jumped in and closed!
              aiCallStatus = 'NO_ANSWER';
              aiCallAttempts = 1;
              aiCallDuration = 12;
              aiCallOutcome = 'Unanswered · Handed off to WhatsApp AI Mate';
              aiCallSummary = 'Call busy -> WhatsApp AI Mate initiated 2-way Hinglish recovery chat.';
              aiLinkSent = false;
              aiSentiment = 'Positive';
              aiLeadCategory = 'Warm';
              aiLeadScore = 76 + Math.floor(rng() * 16);
              waChatStatus = 'RECOVERED_BY_WA';
              waRecoveredInr = ticketAmount;
              waChatSummary = `WhatsApp AI Mate answered ${lang} questions & shared 1-tap Razorpay link -> Paid ₹${ticketAmount}.`;
              profitSource = 'WHATSAPP_AI';
            }
          } else {
            // Small remaining unresolved failed pool for realistic funnel (~16%)
            finalStatus = 'FAILED';
            failedCount = 1;
            const isConn = rng() < 0.7;
            const isInboundCb = isConn && rng() < 0.25;
            aiCallStatus = isConn ? 'CONNECTED' : 'FOLLOW_UP';
            aiCallAttempts = 1;
            aiCallDuration = 35 + Math.floor(rng() * 45);
            aiCallOutcome = isInboundCb ? 'Inbound Callback · Pending Payment' : 'Callback Scheduled';
            aiLinkSent = isConn && rng() < 0.65;
            aiSentiment = 'Neutral';
            aiLeadCategory = 'Warm';
            aiLeadScore = 62;
            waChatStatus = 'REPLIED';
            waChatSummary = 'Customer asked to remind tomorrow evening on WhatsApp.';
          }
        }

        const grossInr = finalStatus === 'CAPTURED' ? ticketAmount : 0;
        const feeInr = grossInr > 0 ? Number((grossInr * 0.02).toFixed(2)) : 0;
        const taxInr = grossInr > 0 ? Number((feeInr * 0.18).toFixed(2)) : 0;
        const netInr = Number((grossInr - feeInr - taxInr).toFixed(2));
        const failReason = failedCount > 0 ? FAIL_REASONS[Math.floor(rng() * FAIL_REASONS.length)] : null;

        if (grossInr > 0 && isTracked) {
          revenueByAd.set(adPick.ad.id, (revenueByAd.get(adPick.ad.id) || 0) + grossInr);
        }

        const payIds: string[] = [];
        const timeline: any[] = [];
        for (let f = 0; f < failedCount; f++) {
          paySeq++;
          const pid = `pay_demo_${prof.companyCode.slice(0, 2)}_${paySeq}`;
          payIds.push(pid);
          const fAt = new Date(firstAt.getTime() + f * 120000);
          timeline.push({ paymentId: pid, status: 'failed', amountInr: ticketAmount, method, createdAt: fAt.toISOString(), errorReason: failReason });
          rzpRows.push({
            company_code: prof.companyCode,
            category_code: prof.categoryCode,
            demo_phase: phase,
            razorpay_payment_id: pid,
            amount: ticketAmount * 100,
            amount_inr: ticketAmount,
            status: 'failed',
            order_id: `order_demo_${paySeq}`,
            method,
            captured: false,
            email,
            contact: phone,
            fee: 0,
            tax: 0,
            error_reason: failReason,
            notes: JSON.stringify({ name: fullName, company: prof.companyCode, category: prof.categoryCode, demo_phase: phase }),
            razorpay_created_at_unix: Math.floor(fAt.getTime() / 1000),
            razorpay_created_at: fAt.toISOString(),
          });
        }
        if (capturedCount > 0) {
          paySeq++;
          const pid = `pay_demo_${prof.companyCode.slice(0, 2)}_${paySeq}`;
          payIds.push(pid);
          timeline.push({ paymentId: pid, status: 'captured', amountInr: ticketAmount, method, createdAt: lastAt.toISOString() });
          rzpRows.push({
            company_code: prof.companyCode,
            category_code: prof.categoryCode,
            demo_phase: phase,
            razorpay_payment_id: pid,
            amount: ticketAmount * 100,
            amount_inr: ticketAmount,
            status: 'captured',
            order_id: `order_demo_${paySeq}`,
            method,
            captured: true,
            email,
            contact: phone,
            fee: Math.round(feeInr * 100),
            tax: Math.round(taxInr * 100),
            error_reason: null,
            notes: JSON.stringify({ name: fullName, company: prof.companyCode, category: prof.categoryCode, demo_phase: phase }),
            razorpay_created_at_unix: Math.floor(lastAt.getTime() / 1000),
            razorpay_created_at: lastAt.toISOString(),
          });
        }

        journeyRows.push({
          company_code: prof.companyCode,
          category_code: prof.categoryCode,
          demo_phase: phase,
          demo_month: month,
          wa_chat_status: waChatStatus,
          wa_recovered_revenue_inr: waRecoveredInr,
          wa_chat_summary: waChatSummary,
          tracking_status: isTracked ? 'FULL_TRACKED' : 'UNTRACKED',
          profit_source: profitSource,
          journey_key: `demo_${prof.companyCode}_${prof.categoryCode}_${dt}_${j}_${phoneSeq}`,
          unique_customer_id: `cust_${phoneSeq}`,
          customer_name: fullName,
          phone_number: phone,
          email_id: email,
          is_internal_test: false,
          landing_funnel: isTracked ? funnel : 'untracked / direct',
          report_language: lang,
          property_type: prof.categoryCode === 'VASTU' || prof.categoryCode === 'CONSULTANCY' ? 'Residential / Commercial' : prof.label,
          entrance_direction: prof.categoryCode === 'VASTU_REPORT' || prof.categoryCode === 'VASTU' ? ['North-East', 'East', 'South-West', 'North'][Math.floor(rng() * 4)] : null,
          product_plan: prof.label,
          base_report_status: finalStatus,
          base_report_amount_inr: ticketAmount,
          upgrade_status: ticketAmount > prof.ticketInr && finalStatus === 'CAPTURED' ? 'CAPTURED' : 'NONE',
          upgrade_amount_inr: ticketAmount > prof.ticketInr && finalStatus === 'CAPTURED' ? ticketAmount - prof.ticketInr : 0,
          total_attempts_count: failedCount + capturedCount,
          captured_attempts_count: capturedCount,
          failed_attempts_count: failedCount,
          final_status: finalStatus,
          last_attempt_status: finalStatus,
          recovered_after_failure: recoveredAfterFailure,
          last_failure_reason: failReason,
          total_captured_revenue_inr: grossInr,
          total_fee_inr: feeInr,
          total_tax_inr: taxInr,
          total_net_revenue_inr: netInr,
          payment_method: method,
          latest_razorpay_order_id: `order_demo_${paySeq}`,
          latest_razorpay_payment_id: payIds[payIds.length - 1],
          all_payment_ids: JSON.stringify(payIds),
          attribution_status: isTracked ? 'DIRECT_META_MATCH' : 'UNATTRIBUTED',
          utm_source: isTracked ? 'fb' : null,
          placement: isTracked ? adPick.ad.placement : 'Unknown',
          meta_campaign_id: isTracked ? adPick.camp.id : null,
          meta_campaign_name: isTracked ? adPick.camp.name : 'Untracked / Unknown Source',
          meta_adset_id: isTracked ? `${adPick.camp.id}_set` : null,
          meta_adset_name: isTracked ? `${adPick.camp.name} · AdSet` : null,
          meta_ad_id: isTracked ? adPick.ad.id : null,
          meta_ad_name: isTracked ? adPick.ad.name : null,
          meta_creative_id: isTracked ? `cr_${adPick.ad.id}` : null,
          meta_creative_name: isTracked ? adPick.ad.creativeName : null,
          ad_day_spend_inr: adPick.spend,
          ad_day_impressions: adPick.imp,
          ad_day_clicks: adPick.clicks,
          first_attempt_at: firstAt.toISOString(),
          last_attempt_at: lastAt.toISOString(),
          captured_at: finalStatus === 'CAPTURED' ? lastAt.toISOString() : null,
          attempts_timeline: JSON.stringify(timeline),
          ai_call_status: aiCallStatus,
          ai_call_attempts: aiCallAttempts,
          ai_call_duration_sec: aiCallDuration,
          ai_call_outcome: aiCallOutcome,
          ai_call_summary: aiCallSummary,
          ai_last_called_at: aiCallAttempts > 0 ? new Date(firstAt.getTime() + 60000).toISOString() : null,
          ai_recovery_link_sent: aiLinkSent,
          ai_recovered_revenue_inr: aiRecoveredInr,
          ai_sentiment: aiSentiment,
          ai_lead_category: aiLeadCategory,
          ai_lead_score: aiLeadScore,
          ai_transcript: aiTranscript,
          ai_call_provider: aiCallAttempts > 0 ? 'AITELEMATE' : null,
          customer_location: city,
        });
      }

      // Backfill attributed_revenue_inr & net_profit_inr onto that day's metaRows
      for (let k = metaRows.length - dayAdSpends.length; k < metaRows.length; k++) {
        const m = metaRows[k];
        const attrRev = Number((revenueByAd.get(m.ad_id) || 0).toFixed(2));
        // Scale daily meta revenue proportionally when journeys were sampled so meta table ROAS matches true ROI
        const scaledRev = attrRev > 0 ? attrRev : Number((m.spend * (isAfter ? targetDayRoas : 0.58)).toFixed(2));
        m.attributed_revenue_inr = scaledRev;
        m.net_profit_inr = Number((scaledRev - m.spend).toFixed(2));
      }
    }
  }

  console.log(`4. Inserting ${metaRows.length} meta rows, ${rzpRows.length} razorpay rows, ${journeyRows.length} journey rows...`);

  async function bulkInsert(table: string, cols: string[], rows: any[]) {
    const batchSize = Math.max(1, Math.min(350, Math.floor(24000 / cols.length)));
    const colSql = cols.map((c) => `"${c}"`).join(', ');
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      const vals: any[] = [];
      const ph = batch
        .map((row, r) => {
          const inner = cols.map((col, c) => {
            vals.push(row[col] === undefined ? null : row[col]);
            return `$${r * cols.length + c + 1}`;
          });
          return `(${inner.join(', ')})`;
        })
        .join(', ');
      await pool.query(`INSERT INTO ${table} (${colSql}) VALUES ${ph} ON CONFLICT DO NOTHING`, vals);
    }
  }

  await bulkInsert('demo_meta_insights', Object.keys(metaRows[0]), metaRows);
  await bulkInsert('demo_razorpay_payments', Object.keys(rzpRows[0]), rzpRows);
  await bulkInsert('demo_customer_journeys', Object.keys(journeyRows[0]), journeyRows);

  // Also ensure AI Voice & AI WhatsApp agents/campaigns exist for all 6 workspaces so every tab is populated!
  console.log('5. Ensuring AI Voice & AI WhatsApp workspace configs/agents/campaigns across all 6 categories...');
  for (const prof of PROFILES) {
    const agentId = `demo_va_${prof.companyCode}_${prof.categoryCode}`.toLowerCase();
    await pool.query(
      `INSERT INTO ai_voice_local_agents (id, company_code, category_code, name, call_type, use_case, prompt, voice_label, status)
       VALUES ($1, $2, $3, $4, 'OUTBOUND', 'Failed Payment & Lead Recovery', $5, 'Aarav · Hinglish Consultative', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [
        agentId,
        prof.companyCode,
        prof.categoryCode,
        `${prof.label} Recovery Specialist`,
        `You are a warm consultative advisor for ${prof.label}. Recover failed ₹${prof.ticketInr} checkouts and send instant WhatsApp payment link.`,
      ]
    );

    const waAgentId = `demo_wa_bot_${prof.companyCode}_${prof.categoryCode}`.toLowerCase();
    const waBotName = `${prof.label} WhatsApp AI Mate`;
    await pool.query(
      `INSERT INTO ai_whatsapp_agents (id, company_code, category_code, name, use_case, persona_prompt, opening_template, checkout_link, language, auto_reply_enabled, status)
       VALUES ($1, $2, $3, $4, 'Failed Checkout & Lead Nurture', $5, $6, $7, 'Hinglish', TRUE, 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [
        waAgentId,
        prof.companyCode,
        prof.categoryCode,
        waBotName,
        `Helpful Hinglish WhatsApp AI Mate for ${prof.label}. Answer queries and share Razorpay ₹${prof.ticketInr} checkout link.`,
        `Namaste {{name}} ji! Aapka ${prof.label} order pending hai — yahan 1-tap payment link hai: {{link}}`,
        `https://${prof.funnels[0]}`,
      ]
    );

    await pool.query(
      `INSERT INTO ai_whatsapp_campaigns (id, company_code, category_code, name, goal_type, agent_id, agent_name, template_text, whatsapp_link, source_type, total_contacts, sent_contacts, replied_contacts, failed_contacts, recovered_inr, status)
       VALUES ($1, $2, $3, $4, 'FAILED_RECOVERY', $5, $6, $7, $8, 'JOURNEYS', 180, 180, 118, 6, $9, 'COMPLETED')
       ON CONFLICT (id) DO NOTHING`,
      [
        `demo_wa_cmp_${prof.companyCode}_${prof.categoryCode}`.toLowerCase(),
        prof.companyCode,
        prof.categoryCode,
        `After-LeadPulse ${prof.label} WA Recovery`,
        waAgentId,
        waBotName,
        `Namaste ji, aapka ${prof.label} checkout complete karne ke liye 1-tap link bheja hai.`,
        `https://${prof.funnels[0]}`,
        Math.round(prof.ticketInr * 74),
      ]
    );
  }

  const verify = await pool.query(`
    SELECT company_code, category_code, demo_phase,
      count(*)::int AS journeys,
      count(*) FILTER (WHERE final_status = 'CAPTURED')::int AS captured,
      coalesce(sum(total_captured_revenue_inr),0)::bigint AS revenue_inr,
      coalesce(sum(ai_recovered_revenue_inr),0)::bigint AS ai_call_rev,
      coalesce(sum(wa_recovered_revenue_inr),0)::bigint AS wa_rev
    FROM demo_customer_journeys
    GROUP BY 1,2,3
    ORDER BY 1,2,3
  `);
  console.table(verify.rows);
  await pool.end();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
