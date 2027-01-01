import { apiRequest } from "./api";
import type { PublicVerificationResult } from "@/types";

export const publicService = {
  async verifyByToken(publicToken: string): Promise<PublicVerificationResult> {
    return apiRequest<PublicVerificationResult>(
      `/verification/token/${encodeURIComponent(publicToken)}`,
      { auth: false, timeoutMs: 25_000 }
    );
  },

  async lookupByShipmentCode(
    shipmentCode: string
  ): Promise<PublicVerificationResult> {
    return apiRequest<PublicVerificationResult>(
      `/verification/code/${encodeURIComponent(shipmentCode)}`,
      { auth: false, timeoutMs: 25_000 }
    );
  },
};
