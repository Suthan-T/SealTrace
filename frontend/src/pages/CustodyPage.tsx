import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Check, X, MapPin, Shield, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { TransferStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime, ROLE_LABELS } from "@/lib/utils";
import { transferService } from "@/services/transferService";
import { ApiError } from "@/services/api";
import type { CustodyTransfer } from "@/types";

export function CustodyPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const [decision, setDecision] = useState<{
    transfer: CustodyTransfer;
    action: "accept" | "reject";
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const incomingQuery = useQuery({
    queryKey: ["transfers", "incoming"],
    queryFn: () => transferService.listPending("incoming"),
  });

  const outgoingQuery = useQuery({
    queryKey: ["transfers", "outgoing"],
    queryFn: () => transferService.listPending("outgoing"),
  });

  const activeQuery = tab === "incoming" ? incomingQuery : outgoingQuery;
  const activeList = activeQuery.data ?? [];

  const confirmDecision = async () => {
    if (!decision) return;
    setIsProcessing(true);
    try {
      const payload = { response_notes: notes.trim() || undefined };
      if (decision.action === "accept") {
        await transferService.accept(decision.transfer.id, payload);
        toast.success("Custody transfer accepted.");
      } else {
        await transferService.reject(decision.transfer.id, payload);
        toast.success("Custody transfer rejected. Sender retains custody.");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transfers"] }),
        queryClient.invalidateQueries({ queryKey: ["shipments"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["audit"] }),
      ]);
      setDecision(null);
    } catch (err) {
      toast.error("Action not completed", {
        description: err instanceof ApiError ? err.message : "Unexpected error",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <AppShell
      title="Custody Transfers"
      subtitle="Pending incoming and outgoing handovers from PostgreSQL"
    >
      {activeQuery.isError ? (
        <ApiErrorState error={activeQuery.error} onRetry={() => void activeQuery.refetch()} />
      ) : null}

      <div className="flex gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("incoming")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === "incoming" ? "bg-[#0B1220] text-white" : "text-[#64748B] hover:bg-white hover:text-[#0B1220]"
          }`}
        >
          Pending Incoming ({incomingQuery.data?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("outgoing")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === "outgoing" ? "bg-[#0B1220] text-white" : "text-[#64748B] hover:bg-white hover:text-[#0B1220]"
          }`}
        >
          Pending Outgoing ({outgoingQuery.data?.length ?? 0})
        </button>
      </div>

      {activeQuery.isLoading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : activeList.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title={`No pending ${tab} transfers`}
          description="Handover requests involving your organization will appear here."
        />
      ) : (
        <div className="grid gap-4">
          {activeList.map((transfer) => (
            <Card key={transfer.id}>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#0B1220]">
                      Shipment {transfer.shipment_id.slice(0, 8)}...
                    </span>
                    <TransferStatusBadge status={transfer.status} />
                  </div>
                  <CardTitle className="mt-2 text-base">
                    {transfer.from_org.name} → {transfer.to_org.name}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Requested {formatDateTime(transfer.created_at)}
                  </CardDescription>
                </div>

                {transfer.status === "PENDING" && tab === "incoming" ? (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setNotes("");
                        setDecision({ transfer, action: "reject" });
                      }}
                    >
                      <X className="h-3.5 w-3.5 text-rose-600" />
                      Reject
                    </Button>
                    <Button
                      variant="teal"
                      size="sm"
                      onClick={() => {
                        setNotes("");
                        setDecision({ transfer, action: "accept" });
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept Transfer
                    </Button>
                  </div>
                ) : null}
              </CardHeader>

              <CardContent className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#64748B]">From</p>
                  <p className="mt-0.5 text-sm font-medium">{transfer.from_org.name}</p>
                  <p className="text-[11px] text-[#64748B]">{ROLE_LABELS[transfer.from_org.org_type]}</p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Intended Receiver</p>
                  <p className="mt-0.5 text-sm font-medium">{transfer.to_org.name}</p>
                  <p className="text-[11px] text-[#64748B]">{ROLE_LABELS[transfer.to_org.org_type]}</p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Handover Location</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium">
                    <MapPin className="h-3.5 w-3.5 text-[#14B8A6]" />
                    {transfer.handover_location || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Seal ID</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 font-mono-tabular text-sm font-medium">
                    <Shield className="h-3.5 w-3.5 text-[#14B8A6]" />
                    {transfer.seal_id || "—"}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(decision)} onOpenChange={(open) => !open && setDecision(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decision?.action === "accept" ? "Accept Custody Transfer" : "Reject Custody Transfer"}
            </DialogTitle>
            <DialogDescription>
              {decision?.action === "accept"
                ? "Custody will atomically transfer to your organization inside a PostgreSQL transaction."
                : "Rejecting leaves custody with the sender and records your reason in the audit chain."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-2">
            <Label htmlFor="decision-notes">Notes</Label>
            <Textarea
              id="decision-notes"
              placeholder={decision?.action === "accept" ? "Seal verified intact..." : "Reason for rejection..."}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecision(null)} disabled={isProcessing}>
              Cancel
            </Button>
            <Button
              variant={decision?.action === "accept" ? "teal" : "destructive"}
              onClick={() => void confirmDecision()}
              disabled={isProcessing}
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {decision?.action === "accept" ? "Confirm Accept" : "Confirm Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
