import { Link } from "react-router-dom";
import {
  ArrowRight,
  ShieldCheck,
  QrCode,
  ArrowLeftRight,
  Lock,
  Eye,
  FileCheck2,
  CheckCircle2,
  Layers,
  ScanLine,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const STEPS = [
  {
    step: "01",
    title: "Mint Shipment Identity",
    description:
      "Manufacturers register batch metadata, seal numbers, and receive an unguessable QR identity card.",
    icon: QrCode,
  },
  {
    step: "02",
    title: "Two-Phase Custody Handover",
    description:
      "Transfers never happen unilaterally. The intended receiving organization must inspect and explicitly accept.",
    icon: ArrowLeftRight,
  },
  {
    step: "03",
    title: "Customs Inspection & Auth",
    description:
      "Authorities record PASS, FAIL, or FLAGGED outcomes with seal integrity status tied to the ledger.",
    icon: FileCheck2,
  },
  {
    step: "04",
    title: "Instant Public Verification",
    description:
      "Anyone can scan the QR code to confirm provenance and live SHA-256 hash-chain integrity.",
    icon: ScanLine,
  },
];

const FEATURES = [
  {
    title: "Multi-Level Custody Roles",
    description:
      "Purpose-built workflows for Manufacturer, Exporter, Logistics Partner, Customs Authority, Importer, and Distributor.",
    icon: Layers,
  },
  {
    title: "Hash-Linked Audit Trail",
    description:
      "Every event cryptographically links to the previous event using SHA-256, making silent tampering immediately detectable.",
    icon: Lock,
  },
  {
    title: "Transactional Safety",
    description:
      "PostgreSQL row-level locking prevents double-handovers and race conditions during simultaneous accept/reject actions.",
    icon: ShieldCheck,
  },
  {
    title: "Privacy-First Verification",
    description:
      "Public QR scans expose product provenance and verification status while stripping all internal emails and private notes.",
    icon: Eye,
  },
];

const SECURITY_PILLARS = [
  {
    title: "SHA-256 Hash Chaining",
    detail:
      "Each shipment maintains an independent, ordered sequence of canonical JSON events linked by previous_hash.",
  },
  {
    title: "Append-Only Ledger",
    detail:
      "No update or delete endpoints exist for audit events, backed by a PostgreSQL immutability trigger.",
  },
  {
    title: "Argon2id & JWT RBAC",
    detail:
      "Passwords are salted and hashed with Argon2id; every API endpoint enforces role and organization ownership checks.",
  },
  {
    title: "Zero Blockchain Overhead",
    detail:
      "Enterprise-grade tamper evidence powered by standard PostgreSQL ACID transactions — fast, auditable, and free to deploy.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <PublicHeader />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0B1220] text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-28">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#14B8A6]/40 bg-[#14B8A6]/10 px-3 py-1 text-xs font-medium text-[#14B8A6]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Secure Multi-Level Custody & Authentication Network
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Verifiable custody for every link in your{" "}
              <span className="text-[#14B8A6]">supply chain.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              SealTrace eliminates blind handovers, counterfeit risk, and silent
              record tampering with receiver-verified transfers, QR product
              identities, and SHA-256 hash-linked audit trails.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button variant="teal" size="lg" asChild>
                <Link to="/verify">
                  <QrCode className="h-4 w-4" />
                  Track Shipment
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="border-slate-700 bg-transparent text-white hover:bg-slate-800 hover:text-white"
              >
                <Link to="/login">
                  Login to Console
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          {/* Right-side Custody Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-[#152036] p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/80 pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Active Chain Snapshot
                  </p>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
                    STL-2027-0001
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Chain Verified
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {[
                  { role: "Manufacturer", org: "Apex Pharma Labs", status: "Created", done: true },
                  { role: "Exporter", org: "Meridian Export Co.", status: "Accepted", done: true },
                  { role: "Logistics Partner", org: "NordicFreight Global", status: "Accepted", done: true },
                  { role: "Customs Authority", org: "Rotterdam Port Customs", status: "Passed", done: true },
                  { role: "Importer", org: "EuroMed Imports B.V.", status: "Pending", done: false },
                ].map((node, index) => (
                  <div key={node.role} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`mt-1 h-2.5 w-2.5 rounded-full ${
                          node.done ? "bg-[#14B8A6]" : "bg-amber-400"
                        }`}
                      />
                      {index < 4 ? (
                        <span className="mt-1 h-6 w-px bg-slate-700" />
                      ) : null}
                    </div>
                    <div className="flex flex-1 items-center justify-between gap-2 pb-1">
                      <div>
                        <p className="text-sm font-medium text-white">{node.org}</p>
                        <p className="text-xs text-slate-400">{node.role}</p>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          node.done ? "text-[#14B8A6]" : "text-amber-400"
                        }`}
                      >
                        {node.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
            How It Works
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1220]">
            Accountability built into every handover
          </h2>
          <p className="mt-3 text-base text-[#64748B]">
            Four simple stages ensure physical custody and digital records stay
            synchronized across international supply chains.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ step, title, description, icon: Icon }) => (
            <Card key={step} className="relative">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B1220] text-[#14B8A6]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                    {step}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold text-[#0B1220]">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                  {description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1220]">
              Designed for enterprise logistics teams
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {FEATURES.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="flex gap-4 rounded-xl border border-slate-200 bg-[#F5F7FA]/60 p-6"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#14B8A6]/15 text-[#0D9488]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0B1220]">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section id="security" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#0B1220] p-8 text-white sm:p-12">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#14B8A6]">
                Security Architecture
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">
                Cryptographic integrity without blockchain complexity
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                Every mutation on a shipment is recorded as an immutable,
                hash-linked audit event. Any unauthorized edit directly in the
                database breaks the chain and surfaces immediately in integrity
                verification.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="teal" asChild>
                  <Link to="/audit">Explore Audit View</Link>
                </Button>
                <Button
                  variant="outline"
                  asChild
                  className="border-slate-700 bg-transparent text-white hover:bg-slate-800 hover:text-white"
                >
                  <Link to="/dashboard">Open Dashboard Scaffold</Link>
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {SECURITY_PILLARS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-800 bg-[#152036] p-5"
                >
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
          <BrandLogo size="sm" />
          <p className="text-xs text-[#64748B]">
            SealTrace — Secure Multi-Level Custody & Authentication Prototype
          </p>
          <div className="flex items-center gap-4 text-xs font-medium text-[#64748B]">
            <Link to="/verify" className="hover:text-[#0B1220]">
              Verify
            </Link>
            <Link to="/login" className="hover:text-[#0B1220]">
              Login
            </Link>
            <Link to="/dashboard" className="hover:text-[#0B1220]">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
