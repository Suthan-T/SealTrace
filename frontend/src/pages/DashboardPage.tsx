import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { dashboardService } from "@/services/dashboardService";
import { formatDateTime, getEventLabel, ROLE_LABELS, truncateHash } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  CREATED: "#64748B",
  IN_CUSTODY: "#14B8A6",
  PENDING_HANDOVER: "#F59E0B",
  DELIVERED: "#10B981",
  FLAGGED: "#E11D48",
};

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: dashboardService.getSummary,
  });

  const kpis = data
    ? [
        { label: "Total Shipments", value: data.total_shipments, icon: Package, accent: "bg-[#0B1220] text-white" },
        { label: "Active Shipments", value: data.active_shipments, icon: Truck, accent: "bg-[#14B8A6]/15 text-[#0D9488]" },
        { label: "Delivered", value: data.delivered_shipments, icon: CheckCircle2, accent: "bg-emerald-50 text-emerald-700" },
        { label: "Pending Transfers", value: data.pending_transfers, icon: Clock, accent: "bg-amber-50 text-amber-700" },
        { label: "Flagged Shipments", value: data.flagged_shipments, icon: AlertTriangle, accent: "bg-rose-50 text-rose-700" },
      ]
    : [];

  return (
    <AppShell
      title="Dashboard"
      subtitle="Live PostgreSQL metrics for your supply-chain custody network"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      }
    >
      {isError ? (
        <ApiErrorState error={error} onRetry={() => void refetch()} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-3 h-8 w-16" />
                </CardContent>
              </Card>
            ))
          : kpis.map(({ label, value, icon: Icon, accent }) => (
              <Card key={label}>
                <CardContent className="flex items-start justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">{label}</p>
                    <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#0B1220]">
                      {value}
                    </p>
                  </div>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${accent}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            ))}
      </div>

      {data ? (
        <>
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Shipments by Status</CardTitle>
                <CardDescription>Live distribution from PostgreSQL</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.shipments_by_status} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", fontSize: "12px" }} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={52}>
                      {data.shipments_by_status.map((entry) => (
                        <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? "#0B1220"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Custody Overview</CardTitle>
                <CardDescription>Shipments currently held by role</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                {data.custody_by_role.length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title="No shipments yet"
                    description="Create a shipment as a Manufacturer to populate custody analytics."
                    className="h-full border-0 bg-transparent py-6"
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.custody_by_role} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="role" width={110} tick={{ fill: "#0B1220", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", fontSize: "12px" }} />
                      <Bar dataKey="count" fill="#0B1220" radius={[0, 6, 6, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent Activities</CardTitle>
                <CardDescription>Latest append-only SHA-256 audit events</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/audit">
                  Full Audit
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            {data.recent_events.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={Clock}
                  title="No audit events yet"
                  description="Shipment creation, transfers, and inspections will appear here."
                />
              </CardContent>
            ) : (
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="px-6 py-3">Shipment</th>
                      <th className="px-6 py-3">Event</th>
                      <th className="px-6 py-3">Actor Role</th>
                      <th className="px-6 py-3">Hash</th>
                      <th className="px-6 py-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recent_events.map((event) => (
                      <tr key={event.id} className="hover:bg-slate-50/80">
                        <td className="px-6 py-3.5 font-mono-tabular text-xs font-semibold text-[#0B1220]">
                          <Link to={`/shipments/${event.shipment_id}`} className="hover:text-[#0D9488] hover:underline">
                            {event.shipment_code || `#${event.sequence_number}`}
                          </Link>
                        </td>
                        <td className="px-6 py-3.5 text-xs font-medium text-[#0B1220]">
                          {getEventLabel(event.event_type)}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-[#64748B]">
                          {ROLE_LABELS[event.actor_role]}
                        </td>
                        <td className="px-6 py-3.5 font-mono-tabular text-xs text-slate-500">
                          {truncateHash(event.event_hash)}
                        </td>
                        <td className="px-6 py-3.5 text-right text-xs text-[#64748B]">
                          {formatDateTime(event.event_timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            )}
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}
