import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Package, Shield, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { ShipmentStatusBadge } from "@/components/common/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { shipmentService } from "@/services/shipmentService";
import { auditService } from "@/services/auditService";
import { formatDateTime, getEventLabel, ROLE_LABELS, truncateHash } from "@/lib/utils";

export function TrackingPage() {
  const { id } = useParams<{ id: string }>();
  const [selectedId, setSelectedId] = useState(id ?? "");

  const shipmentsQuery = useQuery({
    queryKey: ["shipments"],
    queryFn: () => shipmentService.list(),
  });

  useEffect(() => {
    if (!selectedId && shipmentsQuery.data && shipmentsQuery.data.length > 0) {
      setSelectedId(shipmentsQuery.data[0].id);
    }
  }, [selectedId, shipmentsQuery.data]);

  const activeShipment = (shipmentsQuery.data ?? []).find((s) => s.id === selectedId);

  const auditQuery = useQuery({
    queryKey: ["audit-shipment", selectedId],
    queryFn: () => auditService.listByShipment(selectedId),
    enabled: Boolean(selectedId),
  });

  return (
    <AppShell
      title="Shipment Tracking"
      subtitle="Live custody timeline and journey events from PostgreSQL"
    >
      {shipmentsQuery.isError ? (
        <ApiErrorState error={shipmentsQuery.error} onRetry={() => void shipmentsQuery.refetch()} />
      ) : null}

      {shipmentsQuery.isLoading ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : (shipmentsQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon={Package}
          title="No shipments to track"
          description="Create or receive a shipment to inspect its live journey timeline."
        />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="track-select" className="text-sm font-medium">
                Select Shipment
              </label>
              <select
                id="track-select"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm sm:w-96"
              >
                {(shipmentsQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shipment_code} — {s.product_name}
                  </option>
                ))}
              </select>
            </CardContent>
          </Card>

          {activeShipment ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs text-[#64748B]">Current Custodian</p>
                    <p className="mt-1.5 text-sm font-semibold">{activeShipment.current_custodian_org.name}</p>
                    <p className="text-xs text-[#0D9488]">{ROLE_LABELS[activeShipment.current_custodian_org.org_type]}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs text-[#64748B]">Route</p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold">
                      <MapPin className="h-4 w-4 text-[#14B8A6]" />
                      {activeShipment.origin} → {activeShipment.destination}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs text-[#64748B]">Quantity & Weight</p>
                    <p className="mt-1.5 text-sm font-semibold">
                      {activeShipment.quantity} units · {activeShipment.weight_kg} kg
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs text-[#64748B]">Seal ID</p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono-tabular text-sm font-semibold">
                      <Shield className="h-4 w-4 text-[#14B8A6]" />
                      {activeShipment.seal_id}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Custody Journey Timeline</CardTitle>
                    <CardDescription>{activeShipment.shipment_code}</CardDescription>
                  </div>
                  <ShipmentStatusBadge status={activeShipment.status} />
                </CardHeader>
                <CardContent>
                  <div className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-slate-200">
                    {(auditQuery.data ?? []).map((event) => (
                      <div key={event.id} className="relative flex gap-4 pl-10">
                        <span className="absolute left-0 top-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#14B8A6] text-white">
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                        <div className="flex-1 rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                              #{event.sequence_number} · {getEventLabel(event.event_type)}
                            </p>
                            <span className="text-xs text-[#64748B]">{formatDateTime(event.event_timestamp)}</span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            Role: {ROLE_LABELS[event.actor_role]} · Hash: {truncateHash(event.event_hash)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
