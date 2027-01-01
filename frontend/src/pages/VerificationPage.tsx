import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Package,
  Loader2,
  CheckCircle2,
  Info,
  ClipboardCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { QRScanner } from "@/components/common/QRScanner";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { InspectionBadge, ShipmentStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTime, getEventLabel, ROLE_LABELS } from "@/lib/utils";
import { publicService } from "@/services/publicService";
import { ApiError } from "@/services/api";
import type { PublicVerificationResult } from "@/types";

function extractVerificationIdentifier(rawValue: string): {
  kind: "code" | "token" | "invalid";
  value: string;
} {
  const cleaned = rawValue.trim();
  if (!cleaned) return { kind: "invalid", value: "" };

  // Full URL containing /verify/<token>
  const urlMatch = cleaned.match(/\/verify\/([A-Za-z0-9_-]{4,128})/);
  if (urlMatch) {
    const extracted = urlMatch[1];
    if (/^STL?-\d{4}-\d+$/i.test(extracted)) {
      return { kind: "code", value: extracted.toUpperCase() };
    }
    return { kind: "token", value: extracted };
  }

  // Reject arbitrary URLs from unrelated QR codes
  if (/^https?:\/\//i.test(cleaned)) {
    return { kind: "invalid", value: "" };
  }

  // Human-readable shipment code (e.g. ST-2027-0001 or STL-2027-0001)
  if (/^STL?-\d{4}-\d+$/i.test(cleaned)) {
    return { kind: "code", value: cleaned.toUpperCase() };
  }

  // Opaque URL-safe public token
  if (/^[A-Za-z0-9_-]{6,128}$/.test(cleaned)) {
    return { kind: "token", value: cleaned };
  }

  return { kind: "invalid", value: "" };
}

export function VerificationPage() {
  const { token } = useParams<{ token: string }>();
  const [manualInput, setManualInput] = useState(token ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [invalidReason, setInvalidReason] = useState<string | null>(null);
  const [result, setResult] = useState<PublicVerificationResult | null>(null);

  const performVerification = async (rawValue: string) => {
    setError(null);
    setInvalidReason(null);
    setResult(null);

    const parsed = extractVerificationIdentifier(rawValue);
    if (parsed.kind === "invalid") {
      setInvalidReason(
        "This QR code or identifier is not a valid SealTrace shipment code or verification link."
      );
      toast.error("Invalid QR code or identifier");
      return;
    }

    setIsLoading(true);
    try {
      const liveResult =
        parsed.kind === "code"
          ? await publicService.lookupByShipmentCode(parsed.value)
          : await publicService.verifyByToken(parsed.value);
      setResult(liveResult);
      if (liveResult.verification_status === "VERIFIED") {
        toast.success(`${liveResult.shipment_code} verified.`);
      } else if (liveResult.verification_status === "WARNING") {
        toast.warning(`${liveResult.shipment_code} has a verification warning.`);
      } else {
        toast.error(`${liveResult.shipment_code} failed integrity verification.`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setInvalidReason(
          "INVALID — Unknown or expired shipment verification identifier. No matching shipment was found."
        );
      } else {
        setError(err);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      void performVerification(token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const bannerStyles =
    result?.verification_status === "VERIFIED"
      ? "bg-[#0B1220] text-white"
      : result?.verification_status === "WARNING"
      ? "bg-amber-600 text-white"
      : "bg-rose-700 text-white";

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <PublicHeader />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1220] sm:text-3xl">
            Public Shipment Verification
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Scan a SealTrace QR label or enter a shipment code to verify
            recorded custody and SHA-256 audit-chain integrity. No login required.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>QR Camera Scanner</CardTitle>
              <CardDescription>
                Requests camera permission to scan SealTrace QR codes on mobile or desktop
              </CardDescription>
            </CardHeader>
            <CardContent>
              <QRScanner onScan={(decoded) => void performVerification(decoded)} />
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader>
              <CardTitle>Manual Shipment Code Fallback</CardTitle>
              <CardDescription>
                Enter a shipment code (e.g., `ST-2027-0001`) or public QR token.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void performVerification(manualInput);
                }}
                className="space-y-3"
              >
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    aria-label="Shipment code or QR token"
                    placeholder="ST-2027-0001"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    className="pl-9 font-mono-tabular"
                  />
                </div>
                <Button type="submit" variant="teal" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    "Verify Shipment"
                  )}
                </Button>
              </form>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-[#64748B]">
                Privacy notice: Public verification never displays user email
                addresses, internal credentials, or private organizational notes.
              </div>
            </CardContent>
          </Card>
        </div>

        {/* INVALID Status Card for unknown/invalid QR codes */}
        {invalidReason ? (
          <Card role="alert" className="overflow-hidden border-rose-200">
            <div className="flex items-center gap-3 bg-rose-700 px-6 py-4 text-white">
              <XCircle className="h-6 w-6 shrink-0" />
              <div>
                <p className="text-sm font-bold tracking-wide">STATUS: INVALID</p>
                <p className="text-xs text-rose-100">{invalidReason}</p>
              </div>
            </div>
          </Card>
        ) : null}

        {error ? (
          <ApiErrorState
            title="Unable to reach verification service"
            error={error}
            onRetry={() => void performVerification(manualInput)}
          />
        ) : null}

        {result ? (
          <Card className="overflow-hidden">
            {/* Verification Status Banner */}
            <div className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 ${bannerStyles}`}>
              <div className="flex items-center gap-3">
                {result.verification_status === "VERIFIED" ? (
                  <ShieldCheck className="h-7 w-7 text-[#14B8A6]" />
                ) : result.verification_status === "WARNING" ? (
                  <AlertTriangle className="h-7 w-7 text-white" />
                ) : (
                  <ShieldAlert className="h-7 w-7 text-white" />
                )}
                <div>
                  <p className="text-sm font-bold tracking-wide">
                    STATUS: {result.verification_status}
                  </p>
                  <p className="text-xs opacity-90">{result.verification_message}</p>
                </div>
              </div>
              <ShipmentStatusBadge status={result.status} />
            </div>

            <CardContent className="space-y-6 p-6">
              {/* Physical Authenticity Disclaimer */}
              <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-[#64748B]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                <p>{result.disclaimer}</p>
              </div>

              {/* 1–9: Shipment & Custodian Details */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="lg:col-span-2">
                  <p className="text-xs text-[#64748B]">Product Name</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1220]">
                    <Package className="h-4 w-4 text-[#14B8A6]" />
                    {result.product_name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Shipment Code</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-[#0B1220]">
                    {result.shipment_code}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Seal ID</p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-[#0B1220]">
                    {result.seal_id}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Origin</p>
                  <p className="mt-1 text-sm font-medium text-[#0B1220]">{result.origin}</p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Destination</p>
                  <p className="mt-1 text-sm font-medium text-[#0B1220]">{result.destination}</p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Quantity</p>
                  <p className="mt-1 text-sm font-medium text-[#0B1220]">
                    {result.quantity} units
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Weight</p>
                  <p className="mt-1 text-sm font-medium text-[#0B1220]">
                    {result.weight_kg} kg
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-[#64748B]">Current Custodian</p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1220]">
                    {result.current_custodian_name}{" "}
                    <span className="font-normal text-[#64748B]">
                      ({ROLE_LABELS[result.current_custodian_role]} ·{" "}
                      {result.current_custodian_country})
                    </span>
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-[#64748B]">Audit Integrity Result</p>
                  <p
                    className={`mt-1 text-sm font-semibold ${
                      result.integrity.is_valid ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {result.integrity.is_valid
                      ? `VALID (${result.integrity.total_events_checked} events checked)`
                      : `INVALID at event #${result.integrity.first_invalid_sequence}`}
                  </p>
                </div>
              </div>

              {/* 11: Inspection Records */}
              <div className="border-t border-slate-200 pt-5">
                <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-[#0B1220]">
                  <ClipboardCheck className="h-4 w-4 text-[#14B8A6]" />
                  Inspection Records
                </h2>
                {result.inspections.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    No inspection records have been filed for this shipment yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {result.inspections.map((insp, idx) => (
                      <div
                        key={`${insp.inspected_at}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <InspectionBadge outcome={insp.result} />
                          <span className="font-medium text-[#0B1220]">
                            Qty: {insp.observed_quantity}/{insp.expected_quantity}
                          </span>
                          <span className="font-mono-tabular text-[#64748B]">
                            Seal: {insp.observed_seal} (expected {insp.expected_seal})
                          </span>
                        </div>
                        <span className="text-[#64748B]">
                          {ROLE_LABELS[insp.inspector_role]} ·{" "}
                          {formatDateTime(insp.inspected_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 10: Complete Custody History */}
              <div className="border-t border-slate-200 pt-5">
                <h2 className="mb-3 text-sm font-semibold text-[#0B1220]">
                  Complete Custody History
                </h2>
                <div className="space-y-2.5">
                  {result.custody_history.map((step) => (
                    <div
                      key={step.sequence_number}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
                        <span className="font-semibold text-[#0B1220]">
                          #{step.sequence_number} · {getEventLabel(step.event_type)}
                        </span>
                        <span className="text-[#64748B]">
                          ({ROLE_LABELS[step.actor_role]})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[#64748B]">
                        <span className="font-mono-tabular">{step.event_hash_short}</span>
                        <span>{formatDateTime(step.event_timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </main>
    </div>
  );
}
