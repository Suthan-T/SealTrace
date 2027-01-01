import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, AlertCircle, Loader2, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { shipmentService } from "@/services/shipmentService";
import { ApiError } from "@/services/api";

export function CreateShipmentPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    product_name: "",
    category: "Pharmaceuticals",
    quantity: "100",
    weight_kg: "10",
    origin: "",
    destination: "",
    seal_id: "",
    product_description: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const qty = Number(form.quantity);
    const wt = Number(form.weight_kg);
    if (!form.product_name.trim() || !form.origin.trim() || !form.destination.trim() || !form.seal_id.trim()) {
      setError("Product name, origin, destination, and seal ID are required.");
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (Number.isNaN(wt) || wt < 0) {
      setError("Weight must be a non-negative number.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await shipmentService.create({
        product_name: form.product_name.trim(),
        category: form.category.trim() || "General",
        quantity: qty,
        weight_kg: wt,
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        seal_id: form.seal_id.trim(),
        product_description: form.product_description.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["shipments"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      toast.success(`Shipment ${created.shipment_code} created.`);
      navigate(`/shipments/${created.id}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Unable to create shipment.";
      setError(msg);
      toast.error("Shipment creation failed", { description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Create Shipment"
      subtitle="Register a new shipment in PostgreSQL and generate its SHA-256 genesis event"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link to="/shipments">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </Button>
      }
    >
      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <CardTitle>Shipment Details</CardTitle>
          <CardDescription>
            Current custodian and creator are assigned automatically by the server from your authenticated JWT.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {error ? (
              <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="product_name">Product Name *</Label>
                <Input id="product_name" value={form.product_name} onChange={(e) => handleChange("product_name", e.target.value)} placeholder="Cold-Chain Vaccine Batch A12" required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Category *</Label>
                <Input id="category" value={form.category} onChange={(e) => handleChange("category", e.target.value)} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="seal_id">Tamper-Evident Seal ID *</Label>
                <Input id="seal_id" value={form.seal_id} onChange={(e) => handleChange("seal_id", e.target.value)} placeholder="SEAL-88412" required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="quantity">Quantity *</Label>
                <Input id="quantity" type="number" min={1} step={1} value={form.quantity} onChange={(e) => handleChange("quantity", e.target.value)} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="weight_kg">Weight (kg) *</Label>
                <Input id="weight_kg" type="number" min={0} step="0.1" value={form.weight_kg} onChange={(e) => handleChange("weight_kg", e.target.value)} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="origin">Origin *</Label>
                <Input id="origin" value={form.origin} onChange={(e) => handleChange("origin", e.target.value)} placeholder="Hyderabad, India" required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="destination">Destination *</Label>
                <Input id="destination" value={form.destination} onChange={(e) => handleChange("destination", e.target.value)} placeholder="Hamburg, Germany" required />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="product_description">Description / Handling Notes</Label>
                <Textarea id="product_description" value={form.product_description} onChange={(e) => handleChange("product_description", e.target.value)} placeholder="Storage conditions, packaging notes..." />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-5">
              <Button variant="outline" type="button" asChild>
                <Link to="/shipments">Cancel</Link>
              </Button>
              <Button variant="teal" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registering...
                  </>
                ) : (
                  <>
                    <PackagePlus className="h-4 w-4" />
                    Create Shipment
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </AppShell>
  );
}
