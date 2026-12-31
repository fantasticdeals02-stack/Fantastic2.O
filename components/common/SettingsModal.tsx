"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Database,
  Download,
  LogOut,
  Mail,
  Monitor,
  Palette,
  RefreshCw,
  Settings,
  Type,
  UploadCloud,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import {
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type ThemePreference,
  useThemeSettings,
} from "@/lib/theme";

interface SheetSyncReport {
  checkedAt: string;
  websiteTotal: number;
  sheetTotal: number;
  matchedCount: number;
  missingOrders: Array<{
    order_id: string;
    asin: string;
    brand: string;
    buyer_name: string;
    status: string;
  }>;
  mismatchedOrders: Array<{
    order_id: string;
    asin: string;
    brand: string;
    buyer_name: string;
    status: string;
    diffs: string[];
  }>;
  sheetOnlyCount: number;
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  userDisplay?: string;
  userEmail?: string;
  roleLabel?: "Admin" | "Employee" | "Buyer";
}

const THEME_PREVIEW_SWATCHES: Record<
  Exclude<ThemePreference, "system">,
  { bg: string; surface: string; border: string; accent: string; text: string }
> = {
  light: {
    bg: "#F4F2EE",
    surface: "#FBFAF8",
    border: "#E4E0D8",
    accent: "#1F6F5F",
    text: "#1F1D1A",
  },
  dark: {
    bg: "#141311",
    surface: "#1C1B18",
    border: "#2E2C27",
    accent: "#5BC0A8",
    text: "#ECE8E0",
  },
  sage: {
    bg: "#EFF3EE",
    surface: "#F8FAF7",
    border: "#D5E0D4",
    accent: "#2D6A4F",
    text: "#1A221B",
  },
  slate: {
    bg: "#11151B",
    surface: "#181D25",
    border: "#2B3442",
    accent: "#5EA8D6",
    text: "#E6ECF5",
  },
};

export default function SettingsModal({
  open,
  onClose,
  userDisplay,
  userEmail,
  roleLabel,
}: SettingsModalProps) {
  const router = useRouter();
  const supabase = createClient();
  const { theme, fontSize, setTheme, setFontSize } = useThemeSettings();
  const [loggingOut, setLoggingOut] = useState(false);

  // Admin-only Google Sheet Backup Sync & Offline Excel Backup state
  const [checkingSync, setCheckingSync] = useState(false);
  const [repairingSync, setRepairingSync] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [syncReport, setSyncReport] = useState<SheetSyncReport | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const handleDownloadOfflineBackup = async () => {
    setDownloadingBackup(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/admin/backup/xlsx?scope=all");
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setSyncError(json.error ?? "Failed to generate offline Excel backup.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fantastic-full-offline-backup-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSyncNotice(
        "Offline Excel backup (.xlsx) with embedded screenshots downloaded."
      );
    } catch {
      setSyncError("Network error while generating offline Excel backup.");
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleCheckSync = async () => {
    setCheckingSync(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/admin/sheet-sync/check", {
        method: "GET",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.report) {
        setSyncError(json.error ?? "Failed to check Google Sheet sync.");
      } else {
        setSyncReport(json.report as SheetSyncReport);
      }
    } catch {
      setSyncError("Network error while checking Google Sheet sync.");
    } finally {
      setCheckingSync(false);
    }
  };

  const handlePushMissingAndFix = async () => {
    setRepairingSync(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/admin/sheet-sync/check", {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSyncError(json.error ?? "Failed to push orders to Google Sheet.");
      } else {
        if (json.report) setSyncReport(json.report as SheetSyncReport);
        setSyncNotice(
          `Pushed ${json.pushed ?? 0} order${json.pushed === 1 ? "" : "s"} to Google Sheet${json.failed ? ` (${json.failed} failed)` : ""}.`
        );
      }
    } catch {
      setSyncError("Network error while syncing orders to Google Sheet.");
    } finally {
      setRepairingSync(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await supabase.auth.signOut();
    onClose();
    router.push("/login");
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy="settings-modal-title"
      className="max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-6 py-5 sm:px-7 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-md bg-accent-soft text-accent inline-flex items-center justify-center">
            <Settings className="w-4 h-4" />
          </span>
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-foreground leading-tight"
            >
              Settings
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Personalize your appearance and account preferences
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="p-2 rounded-md text-muted hover:text-foreground hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 sm:p-7 space-y-7 overflow-y-auto flex-1">
        {/* Account */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-muted" />
            <h3 className="text-sm font-semibold text-foreground">Account</h3>
          </div>

          <div className="rounded-lg border border-border bg-surface-2/60 p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-accent-soft text-accent font-semibold text-sm flex items-center justify-center flex-shrink-0 border border-border">
              {(userDisplay || userEmail || "U").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 space-y-0.5">
              {userDisplay && userDisplay !== userEmail && (
                <p className="text-sm font-semibold text-foreground truncate">
                  {userDisplay}
                </p>
              )}
              <p className="text-xs text-muted inline-flex items-center gap-1.5 truncate max-w-full">
                <Mail className="w-3.5 h-3.5 flex-shrink-0 text-faint" />
                <span className="truncate">
                  {userEmail || userDisplay || "Signed in"}
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Themes */}
        <section className="space-y-3.5 border-t border-border pt-6">
          <div className="flex items-start gap-2">
            <Palette className="w-4 h-4 text-muted mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">Theme</h3>
              <p className="text-xs text-muted mt-0.5">
                Choose a color palette. Saved automatically in this browser.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.value;
              const preview =
                opt.value !== "system"
                  ? THEME_PREVIEW_SWATCHES[opt.value]
                  : null;

              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTheme(opt.value)}
                  aria-pressed={active}
                  className={`group flex flex-col gap-3 rounded-lg border p-3.5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "border-accent bg-accent-soft/60 ring-1 ring-accent/25"
                      : "border-border bg-surface hover:border-border-strong hover:bg-surface-2/60"
                  }`}
                >
                  {/* Mini theme preview bar */}
                  {preview ? (
                    <div
                      className="w-full h-10 rounded-md border p-2 flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: preview.bg,
                        borderColor: preview.border,
                      }}
                    >
                      <div
                        className="h-full flex-1 rounded-sm border flex items-center gap-1.5 px-2"
                        style={{
                          backgroundColor: preview.surface,
                          borderColor: preview.border,
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: preview.accent }}
                        />
                        <span
                          className="h-1.5 w-10 rounded-full opacity-70"
                          style={{ backgroundColor: preview.text }}
                        />
                      </div>
                      <span
                        className="h-4 w-8 rounded-sm flex-shrink-0"
                        style={{ backgroundColor: preview.accent }}
                      />
                    </div>
                  ) : (
                    <div className="w-full h-10 rounded-md border border-border bg-surface-2 flex items-center justify-center gap-2 text-xs font-medium text-muted">
                      <Monitor className="w-4 h-4 text-accent" />
                      <span>Follows OS light / dark</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {opt.label}
                      </p>
                      <p className="text-xs text-muted truncate">
                        {opt.description}
                      </p>
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-accent text-accent-fg inline-flex items-center justify-center flex-shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Font Size */}
        <section className="space-y-3.5 border-t border-border pt-6">
          <div className="flex items-start gap-2">
            <Type className="w-4 h-4 text-muted mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Font size
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Adjust base reading size across tables and forms.
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Font size"
            className="grid grid-cols-3 gap-1.5 rounded-md bg-surface-2 p-1.5 border border-border"
          >
            {FONT_SIZE_OPTIONS.map((opt) => {
              const active = fontSize === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFontSize(opt.value)}
                  className={`rounded-md py-2.5 px-3 text-center transition-all min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "bg-surface text-foreground border border-border shadow-sm font-semibold"
                      : "border border-transparent text-muted hover:text-foreground font-medium"
                  }`}
                >
                  <span className="block text-xs">{opt.label}</span>
                  <span className="block text-[11px] font-mono text-faint mt-0.5">
                    {opt.px}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Admin-only Google Sheet Sync & Local Offline Backup */}
        {roleLabel === "Admin" && (
          <section className="space-y-3.5 border-t border-border pt-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <Database className="w-4 h-4 text-muted mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Backup &amp; Google Sheet Sync
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Verify your Google Sheet ledger (push-only) or download a
                    local Excel backup (<code>.xlsx</code>) with all text &amp;
                    embedded screenshots — zero links required.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={checkingSync}
                  disabled={repairingSync || downloadingBackup}
                  onClick={handleCheckSync}
                >
                  {!checkingSync && <RefreshCw className="w-3.5 h-3.5" />}
                  {checkingSync ? "Checking..." : "Check Sync"}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={downloadingBackup}
                  disabled={checkingSync || repairingSync}
                  onClick={handleDownloadOfflineBackup}
                >
                  {!downloadingBackup && <Download className="w-3.5 h-3.5" />}
                  {downloadingBackup ? "Building..." : "Backup (.xlsx)"}
                </Button>
              </div>
            </div>

            {syncError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{syncError}</span>
              </div>
            )}

            {syncNotice && (
              <div className="flex items-start gap-2 rounded-md bg-success-soft border border-success/30 px-3.5 py-2.5 text-xs text-success">
                <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{syncNotice}</span>
              </div>
            )}

            {syncReport && (
              <div className="rounded-lg border border-border bg-surface-2/50 p-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-md bg-surface border border-border px-2.5 py-2">
                    <p className="text-[11px] text-muted">Website</p>
                    <p className="text-base font-semibold font-mono text-foreground">
                      {syncReport.websiteTotal}
                    </p>
                  </div>
                  <div className="rounded-md bg-success-soft border border-success/25 px-2.5 py-2">
                    <p className="text-[11px] text-success">Matched</p>
                    <p className="text-base font-semibold font-mono text-success">
                      {syncReport.matchedCount}
                    </p>
                  </div>
                  <div className="rounded-md bg-warning-soft border border-warning/25 px-2.5 py-2">
                    <p className="text-[11px] text-warning">Missing</p>
                    <p className="text-base font-semibold font-mono text-warning">
                      {syncReport.missingOrders.length}
                    </p>
                  </div>
                  <div className="rounded-md bg-danger-soft border border-danger/25 px-2.5 py-2">
                    <p className="text-[11px] text-danger">Mismatched</p>
                    <p className="text-base font-semibold font-mono text-danger">
                      {syncReport.mismatchedOrders.length}
                    </p>
                  </div>
                </div>

                {syncReport.sheetOnlyCount > 0 && (
                  <p className="text-[11px] text-muted">
                    + {syncReport.sheetOnlyCount} archived row
                    {syncReport.sheetOnlyCount === 1 ? "" : "s"} in Google Sheet
                    not in active website DB (preserved).
                  </p>
                )}

                {syncReport.missingOrders.length === 0 &&
                syncReport.mismatchedOrders.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-success">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span>
                      All {syncReport.websiteTotal} website orders match your
                      Google Sheet backup!
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                      {syncReport.missingOrders.map((o) => (
                        <div
                          key={o.order_id}
                          className="rounded-md bg-surface border border-warning/30 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-foreground">
                              {o.asin || o.order_id.slice(0, 8)}
                            </span>
                            <span className="text-warning font-semibold">
                              Missing in Sheet
                            </span>
                          </div>
                          <p className="text-muted truncate">
                            {o.brand} · {o.buyer_name} · {o.status}
                          </p>
                        </div>
                      ))}

                      {syncReport.mismatchedOrders.map((m) => (
                        <div
                          key={m.order_id}
                          className="rounded-md bg-surface border border-danger/30 px-3 py-2 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-foreground">
                              {m.asin || m.order_id.slice(0, 8)}
                            </span>
                            <span className="text-danger font-semibold">
                              {m.diffs.length} diff
                              {m.diffs.length === 1 ? "" : "s"}
                            </span>
                          </div>
                          <p className="text-muted truncate">
                            {m.brand} · {m.buyer_name}
                          </p>
                          <ul className="list-disc list-inside text-[11px] text-danger space-y-0.5">
                            {m.diffs.map((d, i) => (
                              <li key={i} className="truncate">
                                {d}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={repairingSync}
                      disabled={checkingSync}
                      onClick={handlePushMissingAndFix}
                      className="w-full"
                    >
                      {!repairingSync && <UploadCloud className="w-3.5 h-3.5" />}
                      {repairingSync
                        ? "Pushing to Sheet..."
                        : `Push ${syncReport.missingOrders.length + syncReport.mismatchedOrders.length} Missing / Mismatched to Sheet`}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Separated Footer: Logout on left, Done on right */}
      <div className="px-6 py-4 sm:px-7 border-t border-border bg-surface-2/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 flex-shrink-0">
        <Button
          variant="destructive"
          size="sm"
          loading={loggingOut}
          onClick={handleLogout}
          className="w-full sm:w-auto"
        >
          {!loggingOut && <LogOut className="w-3.5 h-3.5" />}
          {loggingOut ? "Signing out..." : "Sign out"}
        </Button>

        <Button
          variant="primary"
          size="sm"
          onClick={onClose}
          className="w-full sm:w-auto"
        >
          Done
        </Button>
      </div>
    </Dialog>
  );
}
