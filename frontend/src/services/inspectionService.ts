import { apiRequest } from "./api";
import type { Inspection, InspectionCreate } from "@/types";

export const inspectionService = {
  async listByShipment(shipmentId: string): Promise<Inspection[]> {
    return apiRequest<Inspection[]>(
      `/inspections/shipments/${encodeURIComponent(shipmentId)}`
    );
  },

  async create(
    shipmentId: string,
    payload: InspectionCreate
  ): Promise<Inspection> {
    return apiRequest<Inspection>(
      `/inspections/shipments/${encodeURIComponent(shipmentId)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },
};
