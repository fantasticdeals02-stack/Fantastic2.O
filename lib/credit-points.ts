import type { ActivityAction, ActivityLogItem } from "@/types/db";

export const CREDIT_POINTS_PER_FORM = 2;

export const CREDIT_EARNING_ACTIONS = new Set<ActivityAction>([
  "approve_phase1",
  "approve_phase2",
  "reject_order",
]);

export function isCreditEarningAction(action: ActivityAction): boolean {
  return CREDIT_EARNING_ACTIONS.has(action);
}

/**
 * Returns "YYYY-MM" in Asia/Kolkata timezone so monthly credit points
 * automatically reset to 0 on the 1st of every calendar month.
 */
export function getIstMonthKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  return `${year}-${month}`;
}

export function getCurrentIstMonthLabel(now = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(now);
}

export interface ActorCreditStats {
  totalPoints: number;
  monthlyPoints: number;
  totalForms: number;
  monthlyForms: number;
}

export interface CreditLogAward {
  points: number;
  alreadyCredited: boolean;
}

export interface CreditSummaryResult {
  currentMonthKey: string;
  byActorId: Map<string, ActorCreditStats>;
  byActorEmail: Map<string, ActorCreditStats>;
  logAwards: Map<string, CreditLogAward>;
}

/**
 * Computes Credit Points for all staff from activity_logs:
 * - Only `approve_phase1`, `approve_phase2`, and `reject_order` earn points.
 * - Strictly 2 Credit Points per unique order form per employee (if the same
 *   employee performs multiple actions on the same order_id, only the first
 *   action awards +2 pts).
 * - Tracks both all-time Total Credit Points and current-month Monthly Credit Points.
 */
export function computeCreditPointsSummary(
  logs: Pick<
    ActivityLogItem,
    "id" | "actor_id" | "actor_email" | "action" | "order_id" | "created_at"
  >[],
  now = new Date()
): CreditSummaryResult {
  const currentMonthKey = getIstMonthKey(now);
  const byActorId = new Map<string, ActorCreditStats>();
  const byActorEmail = new Map<string, ActorCreditStats>();
  const logAwards = new Map<string, CreditLogAward>();

  // Track credited (actorKey + orderKey) globally for all-time & monthly
  const creditedOverall = new Set<string>();
  const creditedMonthly = new Set<string>();

  // Process oldest-first so the earliest action on an order receives the +2 pts badge
  const chronological = [...logs].sort((a, b) =>
    (a.created_at ?? "").localeCompare(b.created_at ?? "")
  );

  const ensureStats = (map: Map<string, ActorCreditStats>, key: string) => {
    let s = map.get(key);
    if (!s) {
      s = { totalPoints: 0, monthlyPoints: 0, totalForms: 0, monthlyForms: 0 };
      map.set(key, s);
    }
    return s;
  };

  for (const log of chronological) {
    if (!isCreditEarningAction(log.action)) {
      logAwards.set(log.id, { points: 0, alreadyCredited: false });
      continue;
    }

    const actorId = log.actor_id || "";
    const actorEmail = (log.actor_email || "").trim().toLowerCase();
    const actorKey = actorId || actorEmail;
    if (!actorKey) {
      logAwards.set(log.id, { points: 0, alreadyCredited: false });
      continue;
    }

    const formKey = log.order_id || log.id;
    const overallKey = `${actorKey}::${formKey}`;
    const isThisMonth = getIstMonthKey(log.created_at) === currentMonthKey;

    if (creditedOverall.has(overallKey)) {
      logAwards.set(log.id, { points: 0, alreadyCredited: true });
      continue;
    }

    creditedOverall.add(overallKey);
    logAwards.set(log.id, {
      points: CREDIT_POINTS_PER_FORM,
      alreadyCredited: false,
    });

    if (actorId) {
      const s = ensureStats(byActorId, actorId);
      s.totalPoints += CREDIT_POINTS_PER_FORM;
      s.totalForms += 1;
      if (isThisMonth && !creditedMonthly.has(overallKey)) {
        s.monthlyPoints += CREDIT_POINTS_PER_FORM;
        s.monthlyForms += 1;
      }
    }

    if (actorEmail) {
      const s = ensureStats(byActorEmail, actorEmail);
      s.totalPoints += CREDIT_POINTS_PER_FORM;
      s.totalForms += 1;
      if (isThisMonth && !creditedMonthly.has(overallKey)) {
        s.monthlyPoints += CREDIT_POINTS_PER_FORM;
        s.monthlyForms += 1;
      }
    }

    if (isThisMonth) {
      creditedMonthly.add(overallKey);
    }
  }

  return { currentMonthKey, byActorId, byActorEmail, logAwards };
}
