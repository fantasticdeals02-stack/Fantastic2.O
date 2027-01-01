"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  LayoutDashboard,
  Plus,
  X,
} from "lucide-react";

interface BuyerWelcomeSlidesProps {
  userId: string;
  buyerName: string;
  ordersCount: number;
}

function useTypewriter(text: string, speedMs = 22, resetKey = 0) {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDisplayed("");
    setDone(false);
    let idx = 0;
    const chars = Array.from(text); // Handles emojis cleanly without splitting surrogate pairs
    const interval = setInterval(() => {
      idx++;
      setDisplayed(chars.slice(0, idx).join(""));
      if (idx >= chars.length) {
        setDone(true);
        clearInterval(interval);
      }
    }, speedMs);
    return () => clearInterval(interval);
  }, [text, speedMs, resetKey]);

  return { displayed, done };
}

const HOW_IT_WORKS_STEPS = [
  {
    emoji: "📝",
    title: "Step 1 — Submit Your Order (Phase 1)",
    desc: "Select the Brand, Product, and open ASIN, enter your unique Order ID & order amount, and upload a clear Order Screenshot.",
  },
  {
    emoji: "🔍",
    title: "Step 2 — Phase 1 Verification",
    desc: "Our team reviews your submission. Once verified, your order moves to Approved Phase 1 and unlocks Phase 2.",
  },
  {
    emoji: "📦",
    title: "Step 3 — Post-Delivery Proof (Phase 2)",
    desc: "After your product is delivered, open your order and upload your Delivered, Live Review, and Seller Feedback screenshots along with the Live Review Link.",
  },
  {
    emoji: "💸",
    title: "Step 4 — Approval & Payout",
    desc: "Once Phase 2 is approved, your payout is processed and your order status updates to Paid ✅ on your dashboard.",
  },
];

const QUICK_RULES = [
  {
    emoji: "🔑",
    title: "Unique Order ID Only",
    desc: "Every order must have a valid, unique marketplace Order ID. Duplicate Order IDs are automatically blocked.",
  },
  {
    emoji: "📸",
    title: "Clear Full-Screen Screenshots",
    desc: "Make sure the Order ID, product name, amount, and order status are clearly readable (no blurry or cropped images).",
  },
  {
    emoji: "🏪",
    title: "Approved Seller Only",
    desc: "Always place orders strictly with the approved seller mentioned for the deal.",
  },
  {
    emoji: "⏰",
    title: "Submit Phase 2 on Time",
    desc: "Complete Phase 2 promptly after delivery so your payout isn't delayed.",
  },
  {
    emoji: "📩",
    title: "Check Your Email & Rejected Tab",
    desc: "If an order ever needs attention or gets rejected, you'll see the exact reason in your Rejected tab and via email.",
  },
];

export default function BuyerWelcomeSlides({
  userId,
  buyerName,
  ordersCount,
}: BuyerWelcomeSlidesProps) {
  const router = useRouter();
  const storageKey = `f2o_buyer_welcomed_${userId}`;

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0); // 0..3
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const seen = localStorage.getItem(storageKey);
      if (!seen && ordersCount === 0) {
        setOpen(true);
      }
    } catch {
      // ignore storage errors
    }
    setReady(true);
  }, [storageKey, ordersCount]);

  const markSeen = () => {
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
  };

  const handleCloseToDashboard = () => {
    markSeen();
    setOpen(false);
  };

  const handleStartFirstOrder = () => {
    markSeen();
    setOpen(false);
    router.push("/dashboard/orders/new");
  };

  const safeName = buyerName?.trim() || "Buyer";

  const slideHeadlines = [
    `👋 Welcome to Fantastic_2.O, ${safeName}!`,
    "🚀 How It Works (4 Easy Steps)",
    "⚠️ Quick Rules to Avoid Order Rejection",
    `✨ Let's Get Started, ${safeName}!`,
  ];

  const { displayed: typedHeadline, done: headlineDone } = useTypewriter(
    slideHeadlines[step],
    22,
    open ? step + 1 : 0
  );

  if (!ready) return null;

  if (!open) {
    return (
      <div className="flex justify-end -mt-4">
        <button
          type="button"
          onClick={() => {
            setStep(0);
            setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground hover:bg-surface-2 transition-colors"
        >
          <BookOpen className="w-3.5 h-3.5 text-accent" />
          Welcome Guide
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Fantastic 2.0"
      className="fixed inset-0 z-[100] bg-[#FAF8F5] text-[#1F1D1A] flex flex-col justify-between overflow-y-auto"
    >
      {/* Top Progress Bar + Skip (full-screen, no site header) */}
      <div className="w-full max-w-3xl mx-auto px-6 sm:px-10 pt-6 sm:pt-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {[0, 1, 2, 3].map((idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Go to page ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === step
                  ? "w-9 bg-[#1F6F5F]"
                  : idx < step
                    ? "w-3 bg-[#1F6F5F]/45"
                    : "w-3 bg-[#D8D3C8]"
              }`}
            />
          ))}
          <span className="ml-2 text-xs font-mono text-[#6B655D]">
            {step + 1} / 4
          </span>
        </div>

        <button
          type="button"
          onClick={handleCloseToDashboard}
          aria-label="Skip welcome guide"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6B655D] hover:text-[#1F1D1A] px-2.5 py-1.5 rounded-md hover:bg-[#EFECE6] transition-colors"
        >
          <span>Skip</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Centered Full-Screen Slide Content */}
      <div className="w-full max-w-3xl mx-auto px-6 sm:px-10 py-10 flex-1 flex flex-col justify-center">
        {/* Typewriter Headline */}
        <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#1F1D1A] min-h-[2.75rem] sm:min-h-[3.25rem]">
          {typedHeadline}
          <span
            aria-hidden="true"
            className={`inline-block w-0.5 h-7 sm:h-9 ml-1 align-middle bg-[#1F6F5F] ${
              headlineDone ? "animate-pulse" : ""
            }`}
          />
        </h1>

        {/* Slide Body */}
        <div
          key={step}
          className="mt-6 sm:mt-8 transition-all duration-300 ease-out"
        >
          {step === 0 && (
            <div className="space-y-5 max-w-2xl">
              <p className="text-lg sm:text-xl text-[#1F1D1A] font-medium">
                🎉 Your buyer account is ready!
              </p>
              <p className="text-base sm:text-lg text-[#57524B] leading-relaxed">
                Submit your orders, track approvals in real time, and monitor
                your payouts — all from one simple dashboard.
              </p>
              <div className="rounded-xl border border-[#E4E0D8] bg-white p-5 text-sm sm:text-base text-[#3D3934] shadow-sm">
                Take 30 seconds to slide through how orders work and the quick
                rules so your submissions get approved smoothly on the first
                try!
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#E4E0D8] bg-white p-5 space-y-2 shadow-sm"
                >
                  <p className="text-sm sm:text-base font-semibold text-[#1F1D1A]">
                    {item.emoji} {item.title}
                  </p>
                  <p className="text-xs sm:text-sm text-[#57524B] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              {QUICK_RULES.map((rule) => (
                <div
                  key={rule.title}
                  className="rounded-xl border border-[#E4E0D8] bg-white px-5 py-4 flex items-start gap-3.5 shadow-sm"
                >
                  <span className="text-lg leading-none mt-0.5 flex-shrink-0">
                    {rule.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-[#1F1D1A]">
                      {rule.title}
                    </p>
                    <p className="text-xs sm:text-sm text-[#57524B] mt-0.5 leading-relaxed">
                      {rule.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8 py-4">
              <p className="text-base sm:text-lg text-[#57524B] max-w-xl leading-relaxed">
                You&apos;re all set! We&apos;ve also sent a copy of this guide
                to your email for quick reference anytime. Choose where
                you&apos;d like to start:
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={handleStartFirstOrder}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1F6F5F] hover:bg-[#18594C] text-white font-semibold h-12 px-7 text-sm sm:text-base transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  Place My First Order
                </button>
                <button
                  type="button"
                  onClick={handleCloseToDashboard}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D8D3C8] bg-white hover:bg-[#F2EFE9] text-[#1F1D1A] font-semibold h-12 px-7 text-sm sm:text-base transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Go to My Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Slide Navigation */}
      <div className="w-full max-w-3xl mx-auto px-6 sm:px-10 pb-6 sm:pb-8 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium text-[#57524B] hover:text-[#1F1D1A] hover:bg-[#EFECE6] disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(3, s + 1))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6F5F] hover:bg-[#18594C] text-white font-semibold px-6 py-2.5 text-sm transition-colors shadow-sm"
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <span className="text-xs font-medium text-[#6B655D]">
            Ready to go 🚀
          </span>
        )}
      </div>
    </div>
  );
}
