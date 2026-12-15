'use client';

import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import {
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Star,
  Lock,
  Hand,
  Compass,
  Award,
  AlertCircle,
  Loader2,
  FileText,
  MessageCircle,
  RotateCcw,
  ChevronDown,
  Heart,
  TrendingUp,
  Sun,
  Check,
  X,
  UserCheck,
  CreditCard,
} from 'lucide-react';

declare global {
  interface Window {
    Razorpay: any;
  }
}

function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.localStorage.getItem('gi_palm_visitor_id');
    if (existing) return existing;
    const fresh = `vis_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    window.localStorage.setItem('gi_palm_visitor_id', fresh);
    return fresh;
  } catch {
    return `vis_${Date.now().toString(36)}`;
  }
}

export default function PalmistryLandingPage() {
  const [config, setConfig] = useState({
    brandName: 'GlobalInch AI Palmistry',
    productPlan: 'AI Palm Reading & Destiny Blueprint',
    amountInr: 999,
    razorpayKeyId: '',
    razorpayReady: false,
    languages: ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati'],
    concerns: ['Full Life Destiny Map', 'Career & Wealth Growth', 'Marriage & Relationship', 'Health & Longevity'],
  });

  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    email: '',
    dob: '',
    palmHand: 'Right Hand',
    primaryConcern: 'Full Life Destiny Map',
    reportLanguage: 'English',
  });

  const [step, setStep] = useState<'FORM' | 'PAID' | 'FAILED'>('FORM');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<{ paymentId?: string; orderId?: string; reason?: string } | null>(null);
  const [previewTab, setPreviewTab] = useState<'career' | 'marriage' | 'health' | 'remedies'>('career');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const visitorIdRef = useRef<string>('');
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    visitorIdRef.current = getOrCreateVisitorId();
    fetch(`${API_BASE_URL}/public/palmistry/config`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setConfig((prev) => ({ ...prev, ...j.data }));
      })
      .catch(() => null);
  }, []);

  const getUtms = () => {
    if (typeof window === 'undefined') return {};
    const p = new URLSearchParams(window.location.search);
    return {
      utmSource: p.get('utm_source') || 'direct',
      utmMedium: p.get('utm_medium') || 'landing_page',
      metaCampaignName: p.get('utm_campaign') || 'GlobalInch Palmistry Direct',
    };
  };

  // Real-time background lead sync: creates & updates ONE single row in No Payment Lead Management as user types
  useEffect(() => {
    if (step !== 'FORM') return;
    const d10 = form.phone.replace(/\D/g, '').slice(-10);
    const hasPhone = d10.length === 10;
    const hasEmail = form.email.trim().includes('@') && form.email.trim().includes('.');
    if (!hasPhone && !hasEmail) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      const utms = getUtms();
      fetch(`${API_BASE_URL}/public/palmistry/capture-lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyCode: 'GLOBALINCH',
          categoryCode: 'PALMISTRY',
          visitorId: visitorIdRef.current,
          customerName: form.customerName.trim() || 'Website Visitor',
          phone: d10,
          email: form.email.trim(),
          landingFunnel: 'palmistry',
          reportLanguage: form.reportLanguage,
          palmHand: form.palmHand,
          dob: form.dob,
          primaryConcern: form.primaryConcern,
          productPlan: config.productPlan,
          quotedAmountInr: config.amountInr,
          ...utms,
        }),
      }).catch(() => null);
    }, 650);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [form, step, config.productPlan, config.amountInr]);

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  // FIRST & PRIMARY BUTTON: Directly creates Razorpay Order & opens Razorpay Checkout Popup
  const handleDirectPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const d10 = form.phone.replace(/\D/g, '').slice(-10);
    if (form.customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (d10.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp mobile number.');
      return;
    }

    setSubmitting(true);
    const utms = getUtms();

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error('Failed to load Razorpay payment gateway. Check internet connection.');
      }

      const orderRes = await fetch(`${API_BASE_URL}/public/palmistry/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: visitorIdRef.current,
          customerName: form.customerName.trim(),
          phone: d10,
          email: form.email.trim(),
          reportLanguage: form.reportLanguage,
          palmHand: form.palmHand,
          dob: form.dob,
          primaryConcern: form.primaryConcern,
          amountInr: config.amountInr,
          ...utms,
        }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson?.orderId) {
        throw new Error(orderJson?.error || 'Could not initiate Razorpay order.');
      }

      let outcomeRecorded = false;
      const recordOutcome = async (payload: any) => {
        if (outcomeRecorded) return;
        outcomeRecorded = true;
        await fetch(`${API_BASE_URL}/public/palmistry/payment-result`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: form.customerName.trim(),
            phone: d10,
            email: form.email.trim(),
            amountInr: config.amountInr,
            reportLanguage: form.reportLanguage,
            palmHand: form.palmHand,
            primaryConcern: form.primaryConcern,
            ...utms,
            ...payload,
          }),
        }).catch(() => null);
      };

      const rzp = new window.Razorpay({
        key: orderJson.keyId,
        amount: orderJson.amountPaise,
        currency: orderJson.currency || 'INR',
        name: config.brandName,
        description: `${config.productPlan} (${form.reportLanguage})`,
        order_id: orderJson.orderId,
        prefill: {
          name: orderJson.customer.name,
          email: orderJson.customer.email,
          contact: orderJson.customer.contact,
        },
        theme: { color: '#6d28d9' },
        handler: async (response: any) => {
          await recordOutcome({
            status: 'CAPTURED',
            razorpayOrderId: response.razorpay_order_id || orderJson.orderId,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          setPaymentReceipt({
            paymentId: response.razorpay_payment_id,
            orderId: response.razorpay_order_id || orderJson.orderId,
          });
          setStep('PAID');
        },
        modal: {
          ondismiss: async () => {
            await recordOutcome({
              status: 'FAILED',
              razorpayOrderId: orderJson.orderId,
              failureReason: 'Checkout modal closed before payment completion',
            });
            setPaymentReceipt({
              orderId: orderJson.orderId,
              reason: 'Payment was not completed. You can retry safely below.',
            });
            setStep('FAILED');
          },
        },
      });

      rzp.on('payment.failed', async (resp: any) => {
        const desc = resp?.error?.description || resp?.error?.reason || 'Payment failed at gateway';
        await recordOutcome({
          status: 'FAILED',
          razorpayOrderId: orderJson.orderId,
          razorpayPaymentId: resp?.error?.metadata?.payment_id,
          failureReason: desc,
        });
        setPaymentReceipt({
          orderId: orderJson.orderId,
          paymentId: resp?.error?.metadata?.payment_id,
          reason: desc,
        });
        setStep('FAILED');
      });

      rzp.open();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Payment initiation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToForm = () => {
    if (typeof document !== 'undefined') {
      document.getElementById('palm-checkout-form')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const previewData = {
    career: {
      title: 'Career, Business & Financial Timing Analysis',
      badge: 'Pages 4–9 of Blueprint',
      points: [
        'Exact Fate Line strength & age-by-age wealth peak markers (Ages 26–55)',
        'Entrepreneurship vs Executive Leadership compatibility score',
        'Money Triangle & Sun Line wealth accumulation windows',
        'Specific 2026–2028 planetary transit action plan for income acceleration',
      ],
    },
    marriage: {
      title: 'Marriage, Love & Partnership Compatibility',
      badge: 'Pages 10–14 of Blueprint',
      points: [
        'Heart Line curvature, emotional resonance & loyalty indicators',
        'Union Line placement & auspicious relationship/marriage timing',
        'Venus Mount vitality & partner temperament profile',
        'Communication remedies to eliminate recurring relationship friction',
      ],
    },
    health: {
      title: 'Vitality, Life Line & Stress Resilience',
      badge: 'Pages 15–18 of Blueprint',
      points: [
        'Life Line depth, recovery capacity & energy cycle mapping',
        'Head Line focus patterns, burnout alerts & decision clarity',
        'Travel, overseas settlement & relocation mount indicators',
        'Preventive lifestyle alignment tailored to your dominant palm',
      ],
    },
    remedies: {
      title: 'Personalized Vedic & Hast-Rekha Remedies',
      badge: 'Pages 19–22 of Blueprint',
      points: [
        'Zero-superstition, practical weekly habits aligned with weak mounts',
        'Lucky days, signature colors & directional desk alignment',
        'Specific mantra & gemstone suitability (only if genuinely needed)',
        '12-month milestone checklist delivered directly on WhatsApp PDF',
      ],
    },
  }[previewTab];

  const faqs = [
    {
      q: 'How is my 22-page Palmistry Blueprint prepared?',
      a: 'Our senior Hast-Rekha analysts combine classical Samudrika Shastra principles with your birth details, dominant palm, and primary life focus to generate a deeply personalized 22-page illustrated blueprint.',
    },
    {
      q: 'How fast will I receive my report after payment?',
      a: 'Your report is processed immediately after Razorpay confirmation and delivered straight to your WhatsApp and Email within 15 minutes in your chosen language.',
    },
    {
      q: 'Which languages are supported?',
      a: 'You can receive your full PDF report in English, Hindi, Hinglish, Marathi, or Gujarati.',
    },
    {
      q: 'Is my payment and personal data 100% secure?',
      a: 'Yes. All payments run through 256-bit SSL encrypted Razorpay Checkout supporting UPI (GPay, PhonePe, Paytm), Cards, and NetBanking. Your personal details remain strictly confidential.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#070612] text-white selection:bg-violet-500 selection:text-white">
      {/* Top Announcement Ribbon */}
      <div className="bg-gradient-to-r from-[#4c1d95] via-[#6d28d9] to-[#4c1d95] text-center py-2 px-4 text-[11.5px] font-semibold tracking-wide">
        ✨ Special Launch Privilege: Complete 22-Page Hast-Rekha &amp; Destiny Blueprint at ₹{config.amountInr} (Save 60% Today) · Instant WhatsApp &amp; Email Delivery
      </div>

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#070612]/85 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-amber-400 flex items-center justify-center shadow-lg shadow-violet-600/30">
              <Hand className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight">GlobalInch Palmistry</div>
              <div className="text-[10.5px] text-violet-200/75">Vedic Hast-Rekha Research Institute</div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold text-slate-300">
            <a href="#palm-lines" className="hover:text-white transition-colors">6 Lines Decoded</a>
            <a href="#blueprint-preview" className="hover:text-white transition-colors">Sample Blueprint</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#reviews" className="hover:text-white transition-colors">Reviews (4.9★)</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
          </nav>

          <button
            type="button"
            onClick={scrollToForm}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-[#0f172a] text-xs font-extrabold shadow-lg shadow-amber-500/20"
          >
            Get Blueprint · ₹{config.amountInr}
          </button>
        </div>
      </header>

      {/* SECTION 1: HERO + DIRECT RAZORPAY CHECKOUT FORM */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(109,40,217,0.28),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(245,158,11,0.14),_transparent_50%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start relative">
          {/* Left 7 Cols */}
          <div className="lg:col-span-7 space-y-6 pt-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Trusted by 14,800+ Founders, Professionals &amp; Families
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.1]">
              Decode Your{' '}
              <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-violet-300 bg-clip-text text-transparent">
                Palm Lines, Wealth Windows &amp; Life Destiny
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Stop guessing your next career move or relationship milestone. Get an exhaustive <strong>22-Page Personalized Hast-Rekha Blueprint</strong> mapping your Fate Line, Money Triangles, Marriage Window, and practical Vedic remedies — delivered straight to your WhatsApp in 15 minutes.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                { label: '14,800+ Clients', sub: 'Verified Reports Sent' },
                { label: '4.9 / 5 Rating', sub: '98.4% Satisfaction' },
                { label: '15-Min Delivery', sub: 'WhatsApp + Email PDF' },
              ].map((stat) => (
                <div key={stat.label} className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="text-lg font-extrabold text-amber-300">{stat.label}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{stat.sub}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-2 text-sm text-slate-200">
              {[
                'Pinpoints peak wealth, business & career breakthrough periods (2026–2031)',
                'Reveals marriage compatibility, timing & relationship stability markers',
                'Includes 5-language support (English, Hindi, Hinglish, Marathi, Gujarati)',
              ].map((pt) => (
                <div key={pt} className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <ShieldCheck className="w-4 h-4" /> Razorpay Verified Merchant
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-violet-300" /> 100% Confidential Readings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-300 fill-amber-300" /> Instant UPI / Card / NetBanking
              </span>
            </div>
          </div>

          {/* Right 5 Cols: Single-Step Live Checkout Form (Direct Pay Button -> Razorpay Popup) */}
          <div id="palm-checkout-form" className="lg:col-span-5">
            <div className="bg-white text-[#0f172a] rounded-3xl p-6 sm:p-7 shadow-2xl shadow-violet-950/50 border border-violet-200/40 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-violet-100 text-[#6d28d9] text-[10.5px] font-bold uppercase tracking-wider">
                    Limited Privilege Offer
                  </span>
                  <h2 className="text-lg font-extrabold text-[#0f172a] mt-1.5">{config.productPlan}</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">22-Page Custom PDF + Vedic Remedies</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-slate-400 line-through font-semibold">₹2,499</div>
                  <div className="text-2xl font-black text-[#6d28d9]">₹{config.amountInr}</div>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {step === 'FORM' && (
                <form onSubmit={handleDirectPay} className="space-y-3.5 text-xs">
                  <div>
                    <label className="font-bold text-[#1e293b] block mb-1">Full Name *</label>
                    <input
                      required
                      value={form.customerName}
                      onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#6d28d9] focus:outline-none text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">WhatsApp Number *</label>
                      <input
                        required
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="10-digit mobile"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#6d28d9] focus:outline-none text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">Email Address</label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="you@email.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#6d28d9] focus:outline-none text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">Date of Birth</label>
                      <input
                        type="date"
                        value={form.dob}
                        onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#6d28d9] focus:outline-none text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">Dominant Palm</label>
                      <select
                        value={form.palmHand}
                        onChange={(e) => setForm((f) => ({ ...f, palmHand: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#6d28d9] focus:outline-none text-sm"
                      >
                        <option value="Right Hand">Right Hand</option>
                        <option value="Left Hand">Left Hand</option>
                        <option value="Both Palms">Both Palms</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">Primary Focus</label>
                      <select
                        value={form.primaryConcern}
                        onChange={(e) => setForm((f) => ({ ...f, primaryConcern: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#6d28d9] focus:outline-none text-sm"
                      >
                        {config.concerns.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-[#1e293b] block mb-1">Report Language</label>
                      <select
                        value={form.reportLanguage}
                        onChange={(e) => setForm((f) => ({ ...f, reportLanguage: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#6d28d9] focus:outline-none text-sm"
                      >
                        {config.languages.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* PRIMARY FIRST BUTTON: Opens Razorpay Checkout Popup directly */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full mt-2 py-4 px-5 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                    Pay ₹{config.amountInr} &amp; Unlock Palm Blueprint
                  </button>

                  <div className="flex items-center justify-center gap-4 pt-1 text-[11px] text-slate-500 font-medium">
                    <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3 text-emerald-600" /> Razorpay 256-Bit SSL</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-violet-600" /> 15m Delivery</span>
                    <span className="inline-flex items-center gap-1"><MessageCircle className="w-3 h-3 text-emerald-600" /> WhatsApp PDF</span>
                  </div>
                </form>
              )}

              {step === 'PAID' && (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-extrabold text-emerald-900">Payment Confirmed!</h3>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Thank you, <strong>{form.customerName}</strong>! Your ₹{config.amountInr} payment for <strong>{config.productPlan}</strong> is verified. Your personalized PDF blueprint is being prepared and will arrive shortly on WhatsApp &amp; Email.
                  </p>
                  {paymentReceipt?.paymentId && (
                    <div className="text-[11px] font-mono text-emerald-700 bg-white px-3 py-1.5 rounded-lg border border-emerald-200 inline-block">
                      Payment ID: {paymentReceipt.paymentId}
                    </div>
                  )}
                </div>
              )}

              {step === 'FAILED' && (
                <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
                  <AlertCircle className="w-11 h-11 text-rose-600 mx-auto" />
                  <h3 className="text-base font-extrabold text-rose-900">Payment Not Completed</h3>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    {paymentReceipt?.reason || 'Your payment attempt could not be completed. You can retry safely below.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep('FORM')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry Payment (₹{config.amountInr})
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: 6 SACRED LINES & MOUNTS DECODED */}
      <section id="palm-lines" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-300">Deep Vedic &amp; Samudrika Analysis</span>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            6 Sacred Palm Lines &amp; Mounts Decoded
          </h2>
          <p className="text-sm text-slate-300">
            Every ridge, fork, triangle, and mount on your palm holds measurable clues about your finances, health, and relationships.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { icon: TrendingUp, title: 'Fate Line (Bhagya Rekha)', desc: 'Pinpoints career inflection ages, sudden promotions, entrepreneurial breakthroughs & income stability.' },
            { icon: Heart, title: 'Heart & Union Lines (Vivah Rekha)', desc: 'Maps emotional depth, partner compatibility, marriage timing windows & harmony triggers.' },
            { icon: Sun, title: 'Sun Line & Apollo Mount (Surya)', desc: 'Reveals public recognition, authority, creative magnetism & leadership growth potential.' },
            { icon: Compass, title: 'Head Line (Mastishk Rekha)', desc: 'Analyzes strategic clarity, analytical vs intuitive decision-making & stress resilience.' },
            { icon: Award, title: 'Money Triangle & Rahu Zone', desc: 'Evaluates wealth retention capacity, asset building, property yoga & passive income luck.' },
            { icon: Hand, title: 'Life Line & Vitality Arc (Jeevan)', desc: 'Assesses physical stamina, life transitions, foreign travel indicators & protective energy shields.' },
          ].map((item) => (
            <div
              key={item.title}
              className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-violet-400/50 transition-all space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-amber-300">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">{item.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: INTERACTIVE 22-PAGE BLUEPRINT PREVIEW */}
      <section id="blueprint-preview" className="bg-white/[0.025] border-y border-white/10 py-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-violet-300">Inside Your Report</span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">Preview Your 22-Page Blueprint</h2>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {[
              { id: 'career', label: 'Career & Wealth' },
              { id: 'marriage', label: 'Marriage & Love' },
              { id: 'health', label: 'Health & Vitality' },
              { id: 'remedies', label: 'Vedic Remedies' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewTab(t.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  previewTab === t.id
                    ? 'bg-gradient-to-r from-[#6d28d9] to-indigo-600 text-white shadow-lg shadow-violet-600/30'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#13102b] to-[#0b0a1a] border border-violet-500/30 p-7 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-4">
              <span className="inline-block px-3 py-1 rounded-full bg-amber-400/15 text-amber-300 border border-amber-300/30 text-[11px] font-bold">
                {previewData.badge}
              </span>
              <h3 className="text-2xl font-extrabold">{previewData.title}</h3>
              <ul className="space-y-3 pt-1">
                {previewData.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-sm text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0f172a] text-xs font-extrabold"
                >
                  Unlock Full 22-Page Report · ₹{config.amountInr}
                </button>
              </div>
            </div>

            <div className="md:col-span-5">
              <div className="rounded-2xl bg-white text-[#0f172a] p-6 shadow-2xl space-y-4 border border-violet-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="text-xs font-extrabold text-[#6d28d9] uppercase tracking-wider">GlobalInch Dossier</div>
                  <FileText className="w-4 h-4 text-[#6d28d9]" />
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-violet-50 font-semibold text-[#1e1b4b]">
                    Fate Line Stability Index: <span className="text-emerald-700 font-bold">88 / 100</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 font-semibold text-amber-900">
                    Peak Wealth Window: <span className="font-bold">Q3 2026 – Q4 2028</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 text-slate-700">
                    Includes personalized directional alignment, career decision timing &amp; 12-month checklist.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: HOW IT WORKS IN 3 STEPS */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-300">Simple 15-Minute Process</span>
          <h2 className="text-2xl sm:text-4xl font-extrabold">How It Works</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Share Palm & Birth Details',
              desc: 'Enter your name, WhatsApp number, birth date, dominant hand & language preference in 30 seconds.',
            },
            {
              step: '02',
              title: 'Complete Secure Razorpay Checkout',
              desc: 'Pay ₹999 safely via UPI (GPay, PhonePe, Paytm), Debit/Credit Card, or NetBanking.',
            },
            {
              step: '03',
              title: 'Receive Blueprint on WhatsApp',
              desc: 'Your personalized 22-page Hast-Rekha PDF report arrives on WhatsApp & Email within 15 minutes.',
            },
          ].map((s) => (
            <div key={s.step} className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
              <div className="text-xs font-black px-2.5 py-1 rounded-lg bg-violet-500/25 text-violet-200 inline-block">
                STEP {s.step}
              </div>
              <h3 className="text-lg font-bold">{s.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 5: COMPARISON + CLIENT TESTIMONIALS */}
      <section id="reviews" className="bg-white/[0.025] border-y border-white/10 py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          {/* Comparison */}
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#0e0c22] border border-white/10 overflow-hidden">
            <div className="p-6 border-b border-white/10 text-center">
              <h3 className="text-xl font-extrabold">Why Clients Upgrade From Generic Apps to GlobalInch</h3>
            </div>
            <div className="grid grid-cols-3 text-xs font-bold bg-white/5 px-6 py-3 text-slate-300">
              <span>Feature</span>
              <span className="text-center text-emerald-300">GlobalInch Blueprint</span>
              <span className="text-center text-slate-400">Generic Horoscope Apps</span>
            </div>
            {[
              ['16-Point Palm Line + Mount Mapping', true, false],
              ['Exact Career & Wealth Timing Windows', true, false],
              ['Actionable Zero-Superstition Remedies', true, false],
              ['5 Regional & English Languages', true, false],
              ['WhatsApp + Email Instant PDF Dossier', true, false],
            ].map(([label, ours, theirs]) => (
              <div key={String(label)} className="grid grid-cols-3 items-center px-6 py-3.5 border-t border-white/10 text-xs">
                <span className="font-semibold text-slate-200">{label}</span>
                <span className="flex justify-center">
                  {ours ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-rose-400" />}
                </span>
                <span className="flex justify-center">
                  {theirs ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-slate-500" />}
                </span>
              </div>
            ))}
          </div>

          {/* Testimonials */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: 'Rohan Malhotra',
                city: 'Bengaluru · Startup Founder',
                quote: 'The Fate Line & timing breakdown was uncannily accurate about my 2026 transition. Best ₹999 clarity investment I made this year.',
              },
              {
                name: 'Priya Deshmukh',
                city: 'Pune · Product Manager',
                quote: 'Received my Hindi + English blueprint on WhatsApp in 12 minutes. The marriage & career remedies were practical and completely grounded.',
              },
              {
                name: 'Vikramaditya Nair',
                city: 'Mumbai · Architect',
                quote: 'Far deeper than generic kundali software. The 22-page PDF breaks down every mount clearly with zero fluff.',
              },
            ].map((rev) => (
              <div key={rev.name} className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="flex items-center gap-1 text-amber-300">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-3.5 h-3.5 fill-amber-300" />
                  ))}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">&ldquo;{rev.quote}&rdquo;</p>
                <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-xs">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="font-bold text-white">{rev.name}</div>
                    <div className="text-[11px] text-slate-400">{rev.city}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: FAQ + FINAL CTA + FOOTER */}
      <section id="faq" className="max-w-4xl mx-auto px-5 sm:px-8 py-16 space-y-6">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-center">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqs.map((item, idx) => (
            <div key={item.q} className="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full px-5 py-4 flex items-center justify-between text-left text-sm font-bold"
              >
                <span>{item.q}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${openFaq === idx ? 'rotate-180 text-amber-300' : ''}`} />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-xs text-slate-300 leading-relaxed">{item.a}</div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-10 p-8 rounded-3xl bg-gradient-to-r from-[#4c1d95] via-[#6d28d9] to-[#4338ca] text-center space-y-4">
          <h3 className="text-2xl font-extrabold">Ready to Unlock Your Personalized Palm Blueprint?</h3>
          <p className="text-xs sm:text-sm text-violet-100 max-w-xl mx-auto">
            Order today for ₹{config.amountInr} and receive your 22-page Hast-Rekha dossier directly on WhatsApp &amp; Email.
          </p>
          <button
            type="button"
            onClick={scrollToForm}
            className="px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0f172a] text-sm font-extrabold shadow-xl"
          >
            Get My Blueprint Now · ₹{config.amountInr}
          </button>
        </div>
      </section>

      <footer className="border-t border-white/10 py-6 px-5 text-center text-[11px] text-slate-400">
        © 2026 GlobalInch Technologies · AI Palmistry &amp; Vedic Hast-Rekha Research · 256-Bit Razorpay Protected Checkout
      </footer>
    </div>
  );
}
