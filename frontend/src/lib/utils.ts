import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { OrgRole } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function truncateHash(hash: string, prefix = 10, suffix = 8): string {
  if (!hash) return "—";
  if (hash.length <= prefix + suffix + 3) return hash;
  return `${hash.slice(0, prefix)}...${hash.slice(-suffix)}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export const ROLE_LABELS: Record<OrgRole, string> = {
  MANUFACTURER: "Manufacturer",
  EXPORTER: "Exporter",
  LOGISTICS_PARTNER: "Logistics Partner",
  CUSTOMS_AUTHORITY: "Customs Authority",
  IMPORTER: "Importer",
  DISTRIBUTOR: "Distributor",
};

export function getEventLabel(eventType: string): string {
  return eventType
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
