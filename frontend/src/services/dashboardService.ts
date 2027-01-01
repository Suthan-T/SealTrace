import { apiRequest } from "./api";
import type { DashboardSummary } from "@/types";

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    return apiRequest<DashboardSummary>("/dashboard/summary");
  },
};
