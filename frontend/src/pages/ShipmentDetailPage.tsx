import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowLeftRight,
  ClipboardCheck,
  CheckCircle2,
  Hash,
  Loader2,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { QRCodeCard } from "@/components/common/QRCodeCard";
import { InspectionBadge, ShipmentStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { useAuth } from "@/context/AuthContext";
import { shipmentService } from "@/services/shipmentService";
import { organizationService } from "@/services/organizationService";
import { transferService } from "@/services/transferService";
import { inspectionService } from "@/services/inspectionService";
import { auditService } from "@/services/auditService";
import { ApiError } from "@/services/api";
import { formatDateTime, getEventLabel, ROLE_LABELS, truncateHash } from "@/lib/utils";

export function ShipmentDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [transferOpen, setTransferOpen] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [toOrgId, setToOrgId] = useState("");
  const [handoverLocation, setHandoverLocation] = useState("");
  const [initNotes, setInitNotes] = useState("");
  const [obsQty, setObsQty] = useState("");
  const [obsSeal, setObsSeal] = useState("");
  const [inspNotes, setInspNotes] = useState("");
  const [isMutating, setIsMutating] = useState(false);

  const shipmentQuery = useQuery({
    queryKey: ["shipment", id],
    queryFn: () => shipmentService.getById(id),
    enabled: Boolean(id),
  });

  const auditQuery = useQuery({
    queryKey: ["audit-shipment", id],
    queryFn: () => auditService.listByShipment(id),
    enabled: Boolean(id),
  });

  const inspectionsQuery = useQuery({
    queryKey: ["inspections", id],
    queryFn: () => inspectionService.listByShipment(id),
    enabled: Boolean(id),
  });

  const orgsQuery = useQuery({
    queryKey: ["organizations"],
    queryFn: () => organizationService.list(),
    enabled: transferOpen,
  });

  const shipment = shipmentQuery.data;
  const isCustodian = Boolean(
    shipment && user && shipment.current_custodian_org.id === user.organization.id
  );
  const canInspect = Boolean(
    isCustodian || user?.role === "CUSTOMS_AUTHORITY"
  );
  const canDeliver = Boolean(
    isCustodian && user?.role === "DISTRIBUTOR" && shipment?.status !== "DELIVERED"
  );

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["shipment", id] }),
      queryClient.invalidateQueries({ queryKey: ["shipments"] }),
      queryClient.invalidateQueries({ queryKey: ["audit-shipment", id] }),
      queryClient.invalidateQueries({ queryKey: ["inspections", id] }),
      queryClient.invalidateQueries({ queryKey: ["transfers"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
    ]);
  };

  const handleRequestTransfer = async () => {
    if (!shipment || !toOrgId) {
      toast.error("Select an intended recipient organization.");
      return;
    }
    setIsMutating(true);
    try {
      await transferService.requestTransfer(shipment.id, {
        to_org_id: toOrgId,
        handover_location: handoverLocation.trim() || undefined,
        seal_id: shipment.seal_id,
        initiation_notes: initNotes.trim() || undefined,
      });
      await invalidateAll();
      toast.success("Custody transfer request created. Awaiting receiver acceptance.");
      setTransferOpen(false);
    } catch (err) {
      toast.error("Transfer request failed", {
        description: err instanceof ApiError ? err.message : "Unexpected error",
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleRecordInspection = async () => {
    if (!shipment) return;
    setIsMutating(true);
    try {
      const result = await inspectionService.create(shipment.id, {
        observed_quantity: Number(obsQty),
        observed_seal: obsSeal.trim(),
        notes: inspNotes.trim() || undefined,
      });
      await invalidateAll();
      toast.success(`Inspection recorded: ${result.result.replace("_", " ")}`);
      setInspectOpen(false);
    } catch (err) {
      toast.error("Inspection failed", {
        description: err instanceof ApiError ? err.message : "Unexpected error",
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeliver = async () => {
    if (!shipment) return;
    setIsMutating(true);
    try {
      await shipmentService.markDelivered(shipment.id);
      await invalidateAll();
      toast.success("Shipment marked as delivered.");
    } catch (err) {
      toast.error("Action failed", {
        description: err instanceof ApiError ? err.message : "Unexpected error",
      });
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <AppShell
      title={shipment?.shipment_code ?? "Shipment Detail"}
      subtitle={shipment?.product_name}
      actions={
        <div className="flex flex-wrap gap-2">
          {shipment ? (
            <Button variant="outline" size="sm" asChild>
              <Link to={`/tracking/${shipment.id}`}>
                <MapPin className="h-3.5 w-3.5" />
                Track
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" size="sm" asChild>
            <Link to="/shipments">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Link>
          </Button>
        </div>
      }
    >
      {shipmentQuery.isError ? (
        <ApiErrorState error={shipmentQuery.error} onRetry={() => void shipmentQuery.refetch()} />
      ) : shipmentQuery.isLoading || !shipment ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>{shipment.product_name}</CardTitle>
                  <CardDescription>{shipment.category}</CardDescription>
                </div>
                <ShipmentStatusBadge status={shipment.status} />
              </CardHeader>
              <CardContent className="space-y-5 border-t border-slate-100 pt-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <p className="text-xs text-[#64748B]">Quantity</p>
                    <p className="mt-1 text-sm font-semibold">{shipment.quantity} units</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Weight</p>
                    <p className="mt-1 text-sm font-semibold">{shipment.weight_kg} kg</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Seal ID</p>
                    <p className="mt-1 font-mono-tabular text-sm font-semibold">{shipment.seal_id}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Origin</p>
                    <p className="mt-1 text-sm font-medium">{shipment.origin}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Destination</p>
                    <p className="mt-1 text-sm font-medium">{shipment.destination}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Current Custodian</p>
                    <p className="mt-1 text-sm font-semibold">{shipment.current_custodian_org.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {ROLE_LABELS[shipment.current_custodian_org.org_type]}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  {isCustodian && shipment.status !== "PENDING_HANDOVER" && shipment.status !== "DELIVERED" ? (
                    <Button variant="teal" size="sm" onClick={() => setTransferOpen(true)}>
                      <ArrowLeftRight className="h-4 w-4" />
                      Initiate Transfer
                    </Button>
                  ) : null}
                  {canInspect ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setObsQty(String(shipment.quantity));
                        setObsSeal(shipment.seal_id);
                        setInspNotes("");
                        setInspectOpen(true);
                      }}
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Record Inspection
                    </Button>
                  ) : null}
                  {canDeliver ? (
                    <Button
                      variant="default"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => void handleDeliver()}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Delivered
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            {/* Inspections */}
            <Card>
              <CardHeader>
                <CardTitle>Inspections</CardTitle>
                <CardDescription>Quantity and seal verification checks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(inspectionsQuery.data ?? []).length === 0 ? (
                  <p className="text-sm text-[#64748B]">No inspections recorded yet.</p>
                ) : (
                  (inspectionsQuery.data ?? []).map((insp) => (
                    <div key={insp.id} className="rounded-lg border border-slate-200 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <InspectionBadge outcome={insp.result} />
                          <span className="font-semibold text-[#0B1220]">
                            {insp.inspector_org.name}
                          </span>
                        </div>
                        <span className="text-[#64748B]">{formatDateTime(insp.inspected_at)}</span>
                      </div>
                      <p className="mt-2 text-[#64748B]">
                        Qty: {insp.observed_quantity}/{insp.expected_quantity} · Seal: {insp.observed_seal} (expected {insp.expected_seal})
                      </p>
                      {insp.notes ? <p className="mt-1 text-[#0B1220]">{insp.notes}</p> : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Audit Chain */}
            <Card>
              <CardHeader>
                <CardTitle>Audit Chain</CardTitle>
                <CardDescription>Append-only SHA-256 hash-linked events</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(auditQuery.data ?? []).map((event) => (
                  <div key={event.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#0B1220] px-2 py-0.5 font-mono-tabular text-[11px] text-white">
                          #{event.sequence_number}
                        </span>
                        <span className="text-sm font-semibold text-[#0B1220]">
                          {getEventLabel(event.event_type)}
                        </span>
                      </div>
                      <span className="text-xs text-[#64748B]">{formatDateTime(event.event_timestamp)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono-tabular text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Hash className="h-3 w-3 text-[#14B8A6]" />
                        {truncateHash(event.event_hash)}
                      </span>
                      <span>Prev: {truncateHash(event.previous_hash, 8, 6)}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <QRCodeCard
              trackingCode={shipment.shipment_code}
              publicToken={shipment.public_token}
              productName={shipment.product_name}
              batchNumber={shipment.category}
            />
          </div>
        </div>
      )}

      {/* Initiate Transfer Dialog */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Initiate Custody Transfer</DialogTitle>
            <DialogDescription>
              Custody remains with your organization until the intended recipient accepts.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="to_org">Recipient Organization *</Label>
              <select
                id="to_org"
                value={toOrgId}
                onChange={(e) => setToOrgId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="">Select organization...</option>
                {(orgsQuery.data ?? [])
                  .filter((o) => o.id !== user?.organization.id)
                  .map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} ({ROLE_LABELS[org.org_type]})
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loc">Handover Location</Label>
              <Input id="loc" value={handoverLocation} onChange={(e) => setHandoverLocation(e.target.value)} placeholder="Mumbai Port Gate 2" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="init_notes">Notes</Label>
              <Textarea id="init_notes" value={initNotes} onChange={(e) => setInitNotes(e.target.value)} placeholder="Optional handover remarks..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferOpen(false)}>Cancel</Button>
            <Button variant="teal" disabled={isMutating} onClick={() => void handleRequestTransfer()}>
              {isMutating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Send Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record Inspection Dialog */}
      <Dialog open={inspectOpen} onOpenChange={setInspectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Inspection</DialogTitle>
            <DialogDescription>
              Any quantity or seal mismatch automatically flags the shipment.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="obs_qty">Observed Quantity *</Label>
              <Input id="obs_qty" type="number" min={0} value={obsQty} onChange={(e) => setObsQty(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="obs_seal">Observed Seal ID *</Label>
              <Input id="obs_seal" value={obsSeal} onChange={(e) => setObsSeal(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="insp_notes">Inspection Notes</Label>
              <Textarea id="insp_notes" value={inspNotes} onChange={(e) => setInspNotes(e.target.value)} placeholder="Physical condition, observations..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectOpen(false)}>Cancel</Button>
            <Button variant="teal" disabled={isMutating} onClick={() => void handleRecordInspection()}>
              {isMutating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Submit Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
