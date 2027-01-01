"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  HelpCircle,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";

type FaqCategory =
  | "All"
  | "Getting Started"
  | "Order Form & Screenshots"
  | "Phase 2 & Payouts"
  | "Rejections & Rules"
  | "Account & Portal";

interface FaqItem {
  id: number;
  category: Exclude<FaqCategory, "All">;
  question: string;
  answer: string;
}

const CATEGORIES: FaqCategory[] = [
  "All",
  "Getting Started",
  "Order Form & Screenshots",
  "Phase 2 & Payouts",
  "Rejections & Rules",
  "Account & Portal",
];

const BUYER_FAQS: FaqItem[] = [
  {
    id: 1,
    category: "Getting Started",
    question: "How does the 2-phase order process work?",
    answer:
      "Every order has two steps:\n• Phase 1 (Order Details): Submit your order details, unique Order ID, and order screenshot right after placing the order.\n• Phase 2 (Post-Delivery Proof): Once our team approves Phase 1 and your item is delivered, open the order and submit your Delivered, Review, and Seller Feedback screenshots along with the Live Review link.",
  },
  {
    id: 2,
    category: "Account & Portal",
    question: "Why is my Profile Name locked in the order form?",
    answer:
      "Your Profile Name is automatically locked to the name you registered with so all your orders, reviews, and payouts stay accurately linked to your buyer account.",
  },
  {
    id: 3,
    category: "Order Form & Screenshots",
    question: "Why are Product Ordered, Product Wanted, and ASIN disabled at first?",
    answer:
      "You must select a Brand first. As soon as you pick a Brand, its available products and open ASINs load automatically.",
  },
  {
    id: 4,
    category: "Order Form & Screenshots",
    question: 'Why does it say "Sorry, this Order ID already exists"?',
    answer:
      "Every marketplace Order ID can only be submitted once across the entire platform. Double-check your order history and make sure you didn't mistype or reuse an older Order ID.",
  },
  {
    id: 5,
    category: "Order Form & Screenshots",
    question: 'Why is an ASIN missing or showing "Submission limit reached"?',
    answer:
      "Each ASIN deal has a fixed slot limit. Once all slots are filled, the ASIN closes automatically. If a slot frees up later, it reopens automatically for new submissions.",
  },
  {
    id: 6,
    category: "Order Form & Screenshots",
    question: "What makes a good screenshot (to avoid rejection)?",
    answer:
      "Upload clear, full-screen JPEG, PNG, or WEBP images (up to 5 MB). Make sure the Order ID, product name, order amount, seller name, and order status are clearly visible — avoid blurry or tightly cropped screenshots.",
  },
  {
    id: 7,
    category: "Phase 2 & Payouts",
    question: "When can I submit Phase 2?",
    answer:
      "Phase 2 unlocks automatically as soon as our team approves your Phase 1 submission (your order status changes to Approved Phase 1). Open the order from your dashboard and click Submit Phase 2.",
  },
  {
    id: 8,
    category: "Phase 2 & Payouts",
    question: "What happens if I forget to submit Phase 2?",
    answer:
      "If 20 days pass after Phase 1 without a Phase 2 submission, we'll send you an automatic reminder email so you don't miss your payout.",
  },
  {
    id: 9,
    category: "Rejections & Rules",
    question: "My order was rejected — where can I see the reason and what should I do?",
    answer:
      "Check the Rejected tab on your dashboard (and your email inbox) to read the exact rejection note from our reviewer. Review the issue (such as wrong Order ID, blurry screenshot, invalid seller, or incorrect form details) before placing or submitting a fresh order.",
  },
  {
    id: 10,
    category: "Phase 2 & Payouts",
    question: "How do I know when my payment is sent?",
    answer:
      "Once your Phase 2 submission is approved, your order status becomes Completed and you'll receive a confirmation email. As soon as your payout is processed, your order updates to Paid and appears in your Paid tab and Total Paid summary.",
  },
  {
    id: 11,
    category: "Account & Portal",
    question: "Can I change the theme or text size of the portal?",
    answer:
      "Yes! Open Settings anytime (gear icon in the top-right header) to switch between 5 themes (Warm Paper, Charcoal, Sage, Midnight Slate, System) and adjust the font size (Compact, Default, Comfortable).",
  },
  {
    id: 12,
    category: "Order Form & Screenshots",
    question: 'What is the difference between "Product Ordered" and "Product Wanted"?',
    answer:
      "• Product Ordered: The exact item or variant you purchased on the marketplace.\n• Product Wanted: The target deal product linked to the open ASIN you are submitting for. In most deals both are the same; choose carefully when a deal specifies a variant or bundle.",
  },
  {
    id: 13,
    category: "Order Form & Screenshots",
    question: 'What should I choose under "Deliverables" (Review, Rating, Only Order)?',
    answer:
      "Select the exact deliverable mentioned in your deal instructions:\n• Review: Written review + star rating required in Phase 2.\n• Rating: Star rating only (no written review required).\n• Only Order: No review or rating required — just the delivered order proof.",
  },
  {
    id: 14,
    category: "Order Form & Screenshots",
    question: "Which Manager should I select in the form?",
    answer:
      "Always select the exact Manager name and code (e.g. Priya Sharma - MN98) who shared the deal with you. Selecting the wrong manager can delay verification and payout tracking.",
  },
  {
    id: 15,
    category: "Rejections & Rules",
    question: 'What does "Invalid Seller Detected" mean?',
    answer:
      "Each deal only applies to a specific approved seller on the marketplace. If you accidentally order from a different seller, the order is not eligible and will be rejected. Always verify the 'Sold by' seller name before checkout.",
  },
  {
    id: 16,
    category: "Rejections & Rules",
    question: "Can I edit my order form after submitting Phase 1 or Phase 2?",
    answer:
      "Once submitted, Phase 1 and Phase 2 forms are locked for review so our team can verify accurate records. Always double-check your Order ID, Amount, ASIN, Manager, and Screenshots before clicking Submit.",
  },
  {
    id: 17,
    category: "Rejections & Rules",
    question: "Can I submit the same ASIN twice?",
    answer:
      "No — each buyer can only have one active submission per ASIN. If a previous submission on that ASIN was rejected, you may submit a fresh order only if slots are still open and you use a new unique Order ID.",
  },
  {
    id: 18,
    category: "Phase 2 & Payouts",
    question: 'What link should I paste in "Live Review Link" during Phase 2?',
    answer:
      "Open your published review on Amazon/Flipkart, copy the direct URL (starting with https://) of your live review page, and paste it in the Live Review Link field so our team can verify it quickly.",
  },
  {
    id: 19,
    category: "Rejections & Rules",
    question: "What happens if I cancel or return an order after submitting?",
    answer:
      "Cancelled or returned orders are not eligible for payout and will be rejected during review. Only submit Phase 2 proof once the product is delivered and kept.",
  },
  {
    id: 20,
    category: "Getting Started",
    question: "Where can I view the Welcome Guide again?",
    answer:
      "You can replay the 4-slide Welcome Guide anytime by clicking the Welcome Guide button at the top-right of your Orders dashboard.",
  },
];

export default function BuyerFaqView() {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<FaqCategory>("All");
  const [openIds, setOpenIds] = useState<Set<number>>(() => new Set([1]));

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BUYER_FAQS.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [search, activeCategory]);

  const toggleItem = (id: number) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () =>
    setOpenIds(new Set(filteredFaqs.map((item) => item.id)));
  const collapseAll = () => setOpenIds(new Set());

  return (
    <div className="space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Orders
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-accent-soft text-accent inline-flex items-center justify-center flex-shrink-0">
              <HelpCircle className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                Frequently Asked Questions
              </h1>
              <p className="text-sm text-muted mt-0.5">
                Everything you need to know about submitting orders, Phase 2
                proof, approvals, and payouts.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 rounded-md border border-border bg-surface text-muted hover:text-foreground hover:bg-surface-2 transition-colors font-medium"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="px-3 py-1.5 rounded-md border border-border bg-surface text-muted hover:text-foreground hover:bg-surface-2 transition-colors font-medium"
          >
            Collapse all
          </button>
        </div>
      </div>

      {/* Search + Category Pills */}
      <div className="bg-surface rounded-lg border border-border p-5 space-y-4">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search questions (e.g. Order ID, Phase 2, screenshot, seller, paid)..."
          aria-label="Search FAQs"
          leftIcon={<Search className="w-4 h-4" />}
        />

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                  active
                    ? "bg-accent text-accent-fg border-accent font-semibold"
                    : "bg-surface-2/60 text-muted border-border hover:text-foreground hover:bg-surface-2"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accordion List */}
      {filteredFaqs.length === 0 ? (
        <div className="bg-surface rounded-lg border border-border p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-foreground">
            No matching questions found
          </p>
          <p className="text-xs text-muted">
            Try clearing your search or switching to All categories.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFaqs.map((item) => {
            const isOpen = openIds.has(item.id);
            return (
              <div
                key={item.id}
                className="bg-surface rounded-lg border border-border overflow-hidden transition-colors hover:border-border-strong"
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isOpen}
                  className="w-full text-left px-5 py-4 flex items-start justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.04em] text-accent">
                      {item.category}
                    </span>
                    <p className="text-sm sm:text-base font-semibold text-foreground">
                      {item.id}. {item.question}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-muted flex-shrink-0 mt-1 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-accent" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-1 border-t border-border/60 bg-surface-2/30">
                    <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                      {item.answer}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
