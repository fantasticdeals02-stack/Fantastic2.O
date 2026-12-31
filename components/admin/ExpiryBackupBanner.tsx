"use client";

import { useState } from "react";
import { AlertTriangle, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ExpiryBackupBannerProps {
  expiringCount: number;
  earliestExpiryIso: string | null;
}

export default function ExpiryBackupBanner({
  expiringCount,
  earliestExpiryIso,
}: ExpiryBackupBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (dismissed || expiringCount <= 0) return null;

  const formattedDate = earliestExpiryIso
    ? new Date(earliestExpiryIso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "within 7 days";

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await fetch("/api/admin/backup/xlsx?scope=all");
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fantastic-offline-backup-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="alert"
      className="bg-warning-soft border-b border-warning/30 text-warning"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-sm">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong>6-Month Backup Reminder:</strong> {expiringCount} order
            {expiringCount === 1 ? "" : "s"} will reach the 6-month archive mark
            starting <strong>{formattedDate}</strong>. Download an offline Excel
            backup (with embedded screenshots — no links).
          </span>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={downloading}
            onClick={handleDownload}
          >
            {!downloading && <Download className="w-3.5 h-3.5" />}
            {downloading ? "Building .xlsx..." : "Download Backup (.xlsx)"}
          </Button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss reminder"
            className="p-1.5 rounded-md hover:bg-warning/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
