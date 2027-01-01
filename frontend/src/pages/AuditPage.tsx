import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, Copy, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime, getEventLabel, ROLE_LABELS, truncateHash } from "@/lib/utils";
import { auditService } from "@/services/auditService";
import { shipmentService } from "@/services/shipmentService";
import { ApiError } from "@/services/api";
import type { IntegrityReport } from "@/types";

export function AuditPage() {
  const [selectedShipmentId, setSelectedShipmentId] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [checkResult, setCheckResult] = useState<IntegrityReport | null>(null);

  const shipmentsQuery = useQuery({
    queryKey: ["shipments"],
    queryFn: () => shipmentService.list(),
  });

  const auditQuery = useQuery({
    queryKey: ["audit", "recent"],
    queryFn: () => auditService.listRecent(50),
  });

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      toast.success("SHA-256 hash copied.");
    } catch {
      toast.error("Unable to copy hash.");
    }
  };

  const runIntegrityCheck = async () => {
    const targetId = selectedShipmentId || shipmentsQuery.data?.[0]?.id;
    if (!targetId) {
      toast.error("No shipments available to verify.");
      return;
    }
    setIsVerifying(true);
    try {
      const report = await auditService.verifyIntegrity(targetId);
      setCheckResult(report);
      if (report.is_valid) {
        toast.success(`Integrity valid for ${report.shipment_code}.`);
      } else {
        toast.error(`Tampering detected on ${report.shipment_code}!`);
      }
    } catch (err) {
      toast.error("Verification failed", {
        description: err instanceof ApiError ? err.message : "Unexpected error",
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const events = auditQuery.data ?? [];

  return (
    <AppShell
      title="Security Audit"
      subtitle="Append-only SHA-256 hash-linked event ledger from PostgreSQL"
    >
      {auditQuery.isError ? (
        <ApiErrorState error={auditQuery.error} onRetry={() => void auditQuery.refetch()} />
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Verify Hash Chain Integrity</CardTitle>
            <CardDescription>
              Recomputes every SHA-256 link chronologically on the backend.
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              aria-label="Select shipment to verify"
              value={selectedShipmentId || shipmentsQuery.data?.[0]?.id || ""}
              onChange={(e) => setSelectedShipmentId(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              {(shipmentsQuery.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shipment_code} — {s.product_name}
                </option>
              ))}
            </select>
            <Button
              variant="teal"
              onClick={() => void runIntegrityCheck()}
              disabled={isVerifying || (shipmentsQuery.data ?? []).length === 0}
            >
              {isVerifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Verify Chain
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        {checkResult ? (
          <CardContent>
            <div
              className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
                checkResult.is_valid
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-rose-200 bg-rose-50 text-rose-900"
              }`}
            >
              {checkResult.is_valid ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0">
                <p className="font-semibold">
                  {checkResult.is_valid
                    ? `VALID — ${checkResult.total_events_checked} events verified for ${checkResult.shipment_code}`
                    : `INVALID — First broken event #${checkResult.first_invalid_sequence}`}
                </p>
                {checkResult.reason ? (
                  <p className="mt-1 text-xs">{checkResult.reason}</p>
                ) : null}
                {!checkResult.is_valid && checkResult.expected_hash ? (
                  <p className="mt-1 break-all font-mono-tabular text-[11px]">
                    Expected: {checkResult.expected_hash} | Stored: {checkResult.stored_hash}
                  </p>
                ) : null}
              </div>
            </div>
          </CardContent>
        ) : null}
      </Card>

      {events.length === 0 && !auditQuery.isLoading ? (
        <EmptyState
          icon={ShieldCheck}
          title="No audit events yet"
          description="Events will appear automatically as shipments are created, transferred, and inspected."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Audit Event History</CardTitle>
            <CardDescription>Immutable read-only event log</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="px-6 py-3">Seq</th>
                  <th className="px-6 py-3">Event & Role</th>
                  <th className="px-6 py-3">Previous Hash</th>
                  <th className="px-6 py-3">Event Hash</th>
                  <th className="px-6 py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((event) => (
                  <tr key={event.id} className="hover:bg-slate-50/80">
                    <td className="px-6 py-4">
                      <span className="rounded bg-[#0B1220] px-2 py-0.5 font-mono-tabular text-xs text-white">
                        #{event.sequence_number}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs font-semibold">{getEventLabel(event.event_type)}</p>
                      <p className="text-[11px] text-[#64748B]">{ROLE_LABELS[event.actor_role]}</p>
                    </td>
                    <td className="px-6 py-4 font-mono-tabular text-xs text-[#64748B]">
                      {truncateHash(event.previous_hash, 8, 6)}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => void handleCopyHash(event.event_hash)}
                        className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-1 font-mono-tabular text-xs hover:bg-[#14B8A6]/15 hover:text-[#0D9488]"
                      >
                        {truncateHash(event.event_hash, 10, 8)}
                        <Copy className="h-3 w-3" />
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-[#64748B]">
                      {formatDateTime(event.event_timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
