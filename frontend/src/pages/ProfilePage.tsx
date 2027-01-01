import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, LogOut, Mail, ShieldCheck, UserCircle } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime, ROLE_LABELS } from "@/lib/utils";

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setConfirmOpen(false);
    toast.success("Signed out.");
    navigate("/login");
  };

  return (
    <AppShell
      title="Profile"
      subtitle="Authenticated user identity and organization details"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0B1220] text-[#14B8A6]">
                <UserCircle className="h-8 w-8" />
              </div>
              <div>
                <CardTitle className="text-lg">{user?.full_name}</CardTitle>
                <CardDescription className="mt-1 inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {user?.email}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-[#64748B]">Assigned Role</p>
              <div className="mt-1.5">
                <Badge variant="teal">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {user ? ROLE_LABELS[user.role] : "—"}
                </Badge>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Session Type</p>
              <p className="mt-1 text-sm font-medium">Short-lived JWT (sessionStorage)</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Last Login</p>
              <p className="mt-1 text-sm font-medium">{formatDateTime(user?.last_login_at)}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Account Status</p>
              <div className="mt-1.5">
                <Badge variant="success">{user?.is_active ? "Active" : "Inactive"}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="inline-flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#14B8A6]" />
              Organization
            </CardTitle>
            <CardDescription>Verified supply-chain entity</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs text-[#64748B]">Organization Name</p>
              <p className="mt-1 text-sm font-semibold">{user?.organization.name}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-[#64748B]">Code</p>
                <p className="mt-1 font-mono-tabular text-sm font-medium">{user?.organization.code}</p>
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Country</p>
                <p className="mt-1 text-sm font-medium">{user?.organization.country}</p>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <Button
                variant="outline"
                className="w-full text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                onClick={() => setConfirmOpen(true)}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sign out of SealTrace?</DialogTitle>
            <DialogDescription>Your JWT session token will be cleared from sessionStorage.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleLogout}>Sign Out</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
