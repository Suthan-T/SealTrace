import { apiRequest } from "./api";
import type {
  CustodyTransfer,
  TransferDecision,
  TransferRequestCreate,
} from "@/types";

export const transferService = {
  async listPending(direction: "incoming" | "outgoing"): Promise<CustodyTransfer[]> {
    return apiRequest<CustodyTransfer[]>(`/custody/pending?direction=${direction}`);
  },

  async listByShipment(shipmentId: string): Promise<CustodyTransfer[]> {
    return apiRequest<CustodyTransfer[]>(
      `/custody/shipments/${encodeURIComponent(shipmentId)}/transfers`
    );
  },

  async requestTransfer(
    shipmentId: string,
    payload: TransferRequestCreate
  ): Promise<CustodyTransfer> {
    return apiRequest<CustodyTransfer>(
      `/custody/shipments/${encodeURIComponent(shipmentId)}/transfers`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  async accept(
    transferId: string,
    payload: TransferDecision
  ): Promise<CustodyTransfer> {
    return apiRequest<CustodyTransfer>(
      `/custody/transfers/${encodeURIComponent(transferId)}/accept`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  async reject(
    transferId: string,
    payload: TransferDecision
  ): Promise<CustodyTransfer> {
    return apiRequest<CustodyTransfer>(
      `/custody/transfers/${encodeURIComponent(transferId)}/reject`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },
};
