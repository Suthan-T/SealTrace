import { apiRequest } from "./api";
import type { AuditEvent, IntegrityReport } from "@/types";

export const auditService = {
  async listRecent(limit = 25): Promise<AuditEvent[]> {
    return apiRequest<AuditEvent[]>(`/audit/recent?limit=${limit}`);
  },

  async listByShipment(shipmentId: string): Promise<AuditEvent[]> {
    return apiRequest<AuditEvent[]>(
      `/audit/shipments/${encodeURIComponent(shipmentId)}/events`
    );
  },

  async verifyIntegrity(shipmentId: string): Promise<IntegrityReport> {
    return apiRequest<IntegrityReport>(
      `/audit/shipments/${encodeURIComponent(shipmentId)}/verify`
    );
  },
};
