import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api";
import { ROLE_LABELS } from "@/lib/utils";
import type { OrgRole } from "@/types";

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE !== "false";
const DEMO_ACCOUNTS: { roleLabel: string; orgName: string; email: string }[] = [
  { roleLabel: "Manufacturer", orgName: "Shenzhen Manufacturing Ltd", email: "manufacturer@sealtrace.demo" },
  { roleLabel: "Exporter", orgName: "China Export Solutions", email: "exporter@sealtrace.demo" },
  { roleLabel: "Logistics Partner", orgName: "Global Transit Logistics", email: "logistics@sealtrace.demo" },
  { roleLabel: "Customs Authority", orgName: "Port Inspection Authority", email: "customs@sealtrace.demo" },
  { roleLabel: "Importer", orgName: "Chennai Import Technologies", email: "importer@sealtrace.demo" },
  { roleLabel: "Distributor", orgName: "South India Distribution", email: "distributor@sealtrace.demo" },
];
const DEMO_PASSWORD_LABEL = "SealTraceDemo!2027";

const ROLES: OrgRole[] = [
  "MANUFACTURER",
  "EXPORTER",
  "LOGISTICS_PARTNER",
  "CUSTOMS_AUTHORITY",
  "IMPORTER",
  "DISTRIBUTOR",
];

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register } = useAuth();
  const redirectTo =
    (location.state as { from?: string } | null)?.from || "/dashboard";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<OrgRole>("MANUFACTURER");
  const [orgName, setOrgName] = useState("");
  const [orgCode, setOrgCode] = useState("");
  const [orgCountry, setOrgCountry] = useState("India");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError("Email and password are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email: email.trim().toLowerCase(), password });
        toast.success("Signed in successfully.");
      } else {
        if (!fullName.trim() || !orgName.trim() || !orgCode.trim()) {
          setFormError("Full name, organization name, and code are required.");
          setIsSubmitting(false);
          return;
        }
        await register({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          organization_name: orgName.trim(),
          organization_code: orgCode.trim().toUpperCase(),
          organization_country: orgCountry.trim() || "India",
        });
        toast.success("Account registered and signed in.");
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Authentication request failed.";
      setFormError(message);
      toast.error(mode === "login" ? "Sign in failed" : "Registration failed", {
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setFormError(null);
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD_LABEL);
    setIsSubmitting(true);
    try {
      await login({ email: demoEmail, password: DEMO_PASSWORD_LABEL });
      toast.success("Signed into demo account.");
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Demo sign-in failed. Ensure the backend is running and seeded.";
      setFormError(message);
      toast.error("Demo login unavailable", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <div className="hidden flex-col justify-between bg-[#0B1220] p-12 text-white lg:col-span-5 lg:flex">
        <Link to="/">
          <BrandLogo variant="light" size="lg" />
        </Link>

        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#14B8A6]/30 bg-[#14B8A6]/10 px-3 py-1 text-xs font-medium text-[#14B8A6]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected Custody Console
          </span>
          <h1 className="mt-6 text-3xl font-bold leading-tight">
            Sign in or register your organization to manage verified custody.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Access is strictly enforced via JWT bearer authentication and
            role-based access control on the FastAPI backend.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          Short-lived access tokens are held in sessionStorage and cleared
          automatically when the tab closes or on any 401 response.
        </p>
      </div>

      <div className="flex flex-col items-center justify-center bg-[#F5F7FA] px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="mb-6 lg:hidden">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-3 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setFormError(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  mode === "login"
                    ? "bg-white text-[#0B1220] shadow-sm"
                    : "text-[#64748B]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setFormError(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  mode === "register"
                    ? "bg-white text-[#0B1220] shadow-sm"
                    : "text-[#64748B]"
                }`}
              >
                Register Account
              </button>
            </div>
            <CardTitle className="text-xl">
              {mode === "login" ? "Welcome back" : "Create SealTrace account"}
            </CardTitle>
            <CardDescription>
              {mode === "login"
                ? "Enter your credentials to connect to the live backend."
                : "Register your user and supply-chain organization."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              ) : null}

              {mode === "register" ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="full_name">Full Name</Label>
                    <Input
                      id="full_name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Elena Vance"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="role">Organization Role</Label>
                    <select
                      id="role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as OrgRole)}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#0B1220] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="org_name">Organization Name</Label>
                      <Input
                        id="org_name"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="Apex Pharma"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="org_code">Org Code</Label>
                      <Input
                        id="org_code"
                        value={orgCode}
                        onChange={(e) => setOrgCode(e.target.value)}
                        placeholder="APEX-MFG"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="org_country">Country</Label>
                    <Input
                      id="org_country"
                      value={orgCountry}
                      onChange={(e) => setOrgCountry(e.target.value)}
                      placeholder="India"
                      required
                    />
                  </div>
                </>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="email">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@organization.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={
                    mode === "login" ? "Enter your password" : "Minimum 8 characters"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === "register" ? 8 : 1}
                  required
                />
              </div>

              <Button
                type="submit"
                variant="teal"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === "login" ? "Signing in..." : "Creating account..."}
                  </>
                ) : (
                  <>
                    {mode === "login" ? "Sign In" : "Create Account"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-4 border-t border-slate-100 pt-4 text-center">
              <Link
                to="/verify"
                className="text-xs font-medium text-[#0D9488] hover:underline"
              >
                Verify a shipment QR publicly (no login required)
              </Link>
            </div>
          </CardContent>
        </Card>

        {DEMO_MODE ? (
          <Card className="mt-5 w-full max-w-md border-[#14B8A6]/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Demo Environment Accounts</CardTitle>
              <CardDescription className="text-xs">
                Dedicated hackathon demo only (do not use in production). Password:{" "}
                <span className="font-mono-tabular font-semibold text-[#0B1220]">
                  {DEMO_PASSWORD_LABEL}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleDemoLogin(acct.email)}
                  className="flex flex-col items-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-[#14B8A6] hover:bg-[#14B8A6]/5 disabled:opacity-60"
                >
                  <span className="text-xs font-semibold text-[#0B1220]">
                    {acct.roleLabel}
                  </span>
                  <span className="truncate text-[11px] text-[#64748B]">
                    {acct.orgName}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
