import { redirect } from "next/navigation";
import AdminRealtimeSync from "@/components/admin/orders/AdminRealtimeSync";
import ExpiryBackupBanner from "@/components/admin/ExpiryBackupBanner";
import AppHeader from "@/components/layout/AppHeader";
import type { TabItem } from "@/components/layout/TabNav";
import { fetchPendingReviewCount } from "@/lib/queries/admin";
import { getAuthContext } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getAuthContext();

  if (!auth) {
    redirect("/login");
  }

  if (auth.role === "employee") {
    redirect("/employee/orders");
  }

  if (auth.role !== "admin") {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const in7DaysIso = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [reviewCount, expiringRes] = await Promise.all([
    fetchPendingReviewCount(supabase),
    supabase
      .from("orders")
      .select("expires_at")
      .gt("expires_at", nowIso)
      .lte("expires_at", in7DaysIso)
      .order("expires_at", { ascending: true }),
  ]);

  const expiringOrders = expiringRes.data ?? [];
  const expiringCount = expiringOrders.length;
  const earliestExpiryIso =
    expiringCount > 0 ? (expiringOrders[0] as any).expires_at : null;

  const adminTabs: TabItem[] = [
    {
      label: "All Orders",
      href: "/admin/orders",
      matchPrefix: "/admin/orders",
    },
    {
      label: "Review Orders",
      href: "/admin/review",
      matchPrefix: "/admin/review",
      badge: reviewCount,
    },
    {
      label: "Closed Orders",
      href: "/admin/submissions",
      matchPrefix: "/admin/submissions",
    },
    {
      label: "Status",
      href: "/admin/status",
      matchPrefix: "/admin/status",
    },
    {
      label: "Managers",
      href: "/admin/managers",
      matchPrefix: "/admin/managers",
    },
    {
      label: "Employees",
      href: "/admin/employees",
      matchPrefix: "/admin/employees",
    },
    {
      label: "Buyers Log",
      href: "/admin/buyers-log",
      matchPrefix: "/admin/buyers-log",
    },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppHeader
        userDisplay={auth.userDisplay}
        userEmail={auth.email}
        roleLabel="Admin"
        tabs={adminTabs}
        hideThemeToggle
        iconOnlySettings
      />
      <ExpiryBackupBanner
        expiringCount={expiringCount}
        earliestExpiryIso={earliestExpiryIso}
      />
      <AdminRealtimeSync />
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {children}
      </main>
    </div>
  );
}
