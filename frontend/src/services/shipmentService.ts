import { apiRequest } from "./api";
import type { CreateShipmentRequest, Shipment, ShipmentStatus } from "@/types";

export interface ShipmentListParams {
  status?: ShipmentStatus | "ALL";
  q?: string;
}

export const shipmentService = {
  async list(params: ShipmentListParams = {}): Promise<Shipment[]> {
    const search = new URLSearchParams();
    if (params.status && params.status !== "ALL") {
      search.set("status", params.status);
    }
    if (params.q?.trim()) {
      search.set("q", params.q.trim());
    }
    const qs = search.toString();
    return apiRequest<Shipment[]>(`/shipments${qs ? `?${qs}` : ""}`);
  },

  async getById(shipmentId: string): Promise<Shipment> {
    return apiRequest<Shipment>(`/shipments/${encodeURIComponent(shipmentId)}`);
  },

  async create(payload: CreateShipmentRequest): Promise<Shipment> {
    return apiRequest<Shipment>("/shipments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async markDelivered(shipmentId: string): Promise<Shipment> {
    return apiRequest<Shipment>(
      `/shipments/${encodeURIComponent(shipmentId)}/deliver`,
      { method: "POST" }
    );
  },
};
