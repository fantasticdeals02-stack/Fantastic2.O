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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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
      className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <Card className="w-full max-w-2xl overflow-hidden shadow-xl border-border">
        {/* Top Progress Bar + Skip */}
        <div className="px-6 py-4 border-b border-border bg-surface-2/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Go to page ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === step
                    ? "w-8 bg-accent"
                    : idx < step
                      ? "w-3 bg-accent/50"
                      : "w-3 bg-border-strong"
                }`}
              />
            ))}
            <span className="ml-2 text-xs font-mono text-muted">
              {step + 1} / 4
            </span>
          </div>

          <button
            type="button"
            onClick={handleCloseToDashboard}
            aria-label="Skip welcome guide"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-foreground px-2 py-1 rounded-md hover:bg-surface-2 transition-colors"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Animated Slide Viewport */}
        <div className="p-6 sm:p-8 min-h-[380px] flex flex-col justify-center">
          {/* Typewriter Headline */}
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground min-h-[2.25rem]">
            {typedHeadline}
            <span
              aria-hidden="true"
              className={`inline-block w-0.5 h-6 ml-1 align-middle bg-accent ${
                headlineDone ? "animate-pulse" : ""
              }`}
            />
          </h2>

          {/* Slide Body */}
          <div
            key={step}
            className="mt-5 transition-all duration-300 ease-out animate-in fade-in slide-in-from-right-4"
          >
            {step === 0 && (
              <div className="space-y-5">
                <p className="text-base text-foreground font-medium">
                  🎉 Your buyer account is ready!
                </p>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  Submit your orders, track approvals in real time, and monitor
                  your payouts — all from one simple dashboard.
                </p>
                <div className="rounded-lg border border-border bg-accent-soft/50 p-4 text-sm text-foreground">
                  Take 30 seconds to slide through how orders work and the quick
                  rules so your submissions get approved smoothly on the first
                  try!
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-lg border border-border bg-surface-2/50 p-4 space-y-1.5"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {item.emoji} {item.title}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-2.5">
                {QUICK_RULES.map((rule) => (
                  <div
                    key={rule.title}
                    className="rounded-lg border border-border bg-surface-2/50 px-4 py-3 flex items-start gap-3"
                  >
                    <span className="text-base leading-none mt-0.5 flex-shrink-0">
                      {rule.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {rule.title}
                      </p>
                      <p className="text-xs text-muted mt-0.5 leading-relaxed">
                        {rule.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6 py-4 text-center">
                <p className="text-sm sm:text-base text-muted max-w-md mx-auto leading-relaxed">
                  You&apos;re all set! We&apos;ve also sent a copy of this guide
                  to your email for quick reference anytime. Choose where
                  you&apos;d like to start:
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleStartFirstOrder}
                    className="h-11 px-6 text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Place My First Order
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCloseToDashboard}
                    className="h-11 px-6 text-sm"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Go to My Dashboard
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Slide Controls */}
        <div className="px-6 py-4 border-t border-border bg-surface-2/60 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>

          {step < 3 ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(3, s + 1))}
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <span className="text-xs text-muted">Ready to go 🚀</span>
          )}
        </div>
      </Card>
    </div>
  );
}
