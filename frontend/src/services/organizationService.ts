import { apiRequest } from "./api";
import type { Organization, OrgRole } from "@/types";

export const organizationService = {
  async list(orgType?: OrgRole): Promise<Organization[]> {
    const qs = orgType ? `?org_type=${encodeURIComponent(orgType)}` : "";
    return apiRequest<Organization[]>(`/organizations${qs}`);
  },
};
