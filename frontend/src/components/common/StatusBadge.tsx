import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Package,
  Truck,
  ShieldCheck,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { InspectionResult, ShipmentStatus, TransferStatus } from "@/types";

export function ShipmentStatusBadge({ status }: { status: ShipmentStatus }) {
  switch (status) {
    case "CREATED":
      return (
        <Badge variant="default">
          <Package className="h-3 w-3" />
          Created
        </Badge>
      );
    case "IN_CUSTODY":
      return (
        <Badge variant="teal">
          <Truck className="h-3 w-3" />
          In Custody
        </Badge>
      );
    case "PENDING_HANDOVER":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          Pending Handover
        </Badge>
      );
    case "FLAGGED":
      return (
        <Badge variant="danger">
          <AlertTriangle className="h-3 w-3" />
          Flagged
        </Badge>
      );
    case "DELIVERED":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Delivered
        </Badge>
      );
  }
}

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  switch (status) {
    case "PENDING":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          Pending
        </Badge>
      );
    case "ACCEPTED":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Accepted
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="danger">
          <XCircle className="h-3 w-3" />
          Rejected
        </Badge>
      );
    case "CANCELLED":
      return (
        <Badge variant="outline">
          <XCircle className="h-3 w-3" />
          Cancelled
        </Badge>
      );
  }
}

export function IntegrityBadge({ valid }: { valid: boolean }) {
  return valid ? (
    <Badge variant="success">
      <ShieldCheck className="h-3 w-3" />
      Chain Valid
    </Badge>
  ) : (
    <Badge variant="danger">
      <ShieldAlert className="h-3 w-3" />
      Tamper Alert
    </Badge>
  );
}

export function InspectionBadge({ outcome }: { outcome: InspectionResult }) {
  if (outcome === "PASS") {
    return <Badge variant="success">PASS</Badge>;
  }
  if (outcome === "FLAGGED") {
    return <Badge variant="warning">FLAGGED</Badge>;
  }
  return (
    <Badge variant="danger">{outcome.replace("_", " ")}</Badge>
  );
}
