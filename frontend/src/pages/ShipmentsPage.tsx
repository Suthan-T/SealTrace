import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Package, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { ShipmentStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { shipmentService } from "@/services/shipmentService";
import { useAuth } from "@/context/AuthContext";
import { formatShortDate, ROLE_LABELS } from "@/lib/utils";
import type { ShipmentStatus } from "@/types";

const STATUS_FILTERS: { label: string; value: ShipmentStatus | "ALL" }[] = [
  { label: "All", value: "ALL" },
  { label: "Created", value: "CREATED" },
  { label: "In Custody", value: "IN_CUSTODY" },
  { label: "Pending Handover", value: "PENDING_HANDOVER" },
  { label: "Flagged", value: "FLAGGED" },
  { label: "Delivered", value: "DELIVERED" },
];

export function ShipmentsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | "ALL">("ALL");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["shipments", statusFilter, search],
    queryFn: () => shipmentService.list({ status: statusFilter, q: search }),
  });

  const shipments = data ?? [];

  return (
    <AppShell
      title="Shipments"
      subtitle="Live database list of shipments accessible to your organization"
      actions={
        user?.role === "MANUFACTURER" ? (
          <Button variant="teal" size="sm" asChild>
            <Link to="/shipments/new">
              <Plus className="h-4 w-4" />
              Create Shipment
            </Link>
          </Button>
        ) : null
      }
    >
      {isError ? (
        <ApiErrorState error={error} onRetry={() => void refetch()} />
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search shipments"
              placeholder="Search by code, product, or seal ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setStatusFilter(filter.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === filter.value
                    ? "border-[#0B1220] bg-[#0B1220] text-white"
                    : "border-slate-200 bg-white text-[#64748B] hover:border-slate-300 hover:text-[#0B1220]"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      ) : shipments.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No shipments found"
          description={
            user?.role === "MANUFACTURER"
              ? "Register your first shipment to generate a QR identity and genesis audit event."
              : "Shipments transferred to your organization will appear here."
          }
          action={
            user?.role === "MANUFACTURER" ? (
              <Button variant="teal" size="sm" asChild>
                <Link to="/shipments/new">Create Shipment</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="px-6 py-3.5">Shipment Code</th>
                  <th className="px-6 py-3.5">Product & Category</th>
                  <th className="px-6 py-3.5">Current Custodian</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Updated</th>
                  <th className="px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shipments.map((shipment) => (
                  <tr key={shipment.id} className="hover:bg-slate-50/80">
                    <td className="px-6 py-4">
                      <Link
                        to={`/shipments/${shipment.id}`}
                        className="font-mono-tabular text-xs font-semibold text-[#0B1220] hover:text-[#0D9488] hover:underline"
                      >
                        {shipment.shipment_code}
                      </Link>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#64748B]">
                        {shipment.seal_id}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium text-[#0B1220]">{shipment.product_name}</p>
                      <p className="text-xs text-[#64748B]">
                        {shipment.category} · {shipment.quantity} units · {shipment.weight_kg} kg
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs font-medium text-[#0B1220]">
                        {shipment.current_custodian_org.name}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {ROLE_LABELS[shipment.current_custodian_org.org_type]}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <ShipmentStatusBadge status={shipment.status} />
                    </td>
                    <td className="px-6 py-4 text-xs text-[#64748B]">
                      {formatShortDate(shipment.updated_at)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link to={`/shipments/${shipment.id}`}>
                          Details
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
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
