import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, ExternalLink, Printer } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PUBLIC_APP_URL } from "@/services/api";

interface QRCodeCardProps {
  trackingCode: string;
  publicToken: string;
  productName: string;
  batchNumber: string;
}

export function QRCodeCard({
  trackingCode,
  publicToken,
  productName,
  batchNumber,
}: QRCodeCardProps) {
  const svgWrapperRef = useRef<HTMLDivElement | null>(null);
  const verifyPath = `/verify/${publicToken}`;
  const verifyUrl = `${PUBLIC_APP_URL}${verifyPath}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      toast.success("Public verification URL copied.");
    } catch {
      toast.error("Unable to copy link in this browser context.");
    }
  };

  const handleDownloadPng = () => {
    const svg = svgWrapperRef.current?.querySelector("svg");
    if (!svg) {
      toast.error("QR code is not ready for download.");
      return;
    }

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      const size = 512;
      const padding = 48;
      const canvas = document.createElement("canvas");
      canvas.width = size + padding * 2;
      canvas.height = size + padding * 2 + 56;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, padding, padding, size, size);
      ctx.fillStyle = "#0B1220";
      ctx.font = "bold 24px monospace";
      ctx.textAlign = "center";
      ctx.fillText(trackingCode, canvas.width / 2, size + padding + 32);

      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = `${trackingCode}-sealtrace-qr.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${trackingCode}-sealtrace-qr.png`);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("Failed to export QR image.");
    };

    img.src = url;
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-sm font-semibold text-[#0B1220]">
          Public QR Identity
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center text-center">
        <div
          ref={svgWrapperRef}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <QRCodeSVG
            value={verifyUrl}
            size={176}
            level="M"
            fgColor="#0B1220"
            bgColor="#FFFFFF"
          />
        </div>
        <p className="mt-4 font-mono-tabular text-sm font-semibold text-[#0B1220]">
          {trackingCode}
        </p>
        <p className="mt-0.5 text-xs text-[#64748B]">
          {productName} · {batchNumber}
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          Encodes only an opaque public verification ID. No auth tokens or
          confidential data are stored in this QR code.
        </p>

        <div className="mt-4 flex w-full flex-col gap-2">
          <Button variant="default" size="sm" onClick={handleDownloadPng}>
            <Download className="h-3.5 w-3.5" />
            Download QR (PNG)
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
              <Copy className="h-3.5 w-3.5" />
              Copy URL
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
          </div>
          <Button variant="teal" size="sm" asChild>
            <Link to={verifyPath}>
              <ExternalLink className="h-3.5 w-3.5" />
              Open Public Verification
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
