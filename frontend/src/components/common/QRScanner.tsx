import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QRScannerProps {
  onScan: (decodedText: string) => void;
}

export function QRScanner({ onScan }: QRScannerProps) {
  const reactId = useId().replace(/:/g, "");
  const containerId = `sealtrace-qr-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopScanner = async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors
      }
      scannerRef.current = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  const startScanner = async () => {
    setError(null);
    try {
      const instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;
      setIsScanning(true);
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void stopScanner();
          onScan(decodedText);
        },
        () => {
          // Suppress per-frame decode misses
        }
      );
    } catch {
      setIsScanning(false);
      scannerRef.current = null;
      setError(
        "Camera access unavailable. Allow camera permissions on HTTPS/localhost, or use manual shipment ID entry below."
      );
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        id={containerId}
        className="relative flex min-h-[240px] w-full max-w-sm items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50"
      >
        {!isScanning ? (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#0B1220] text-[#14B8A6]">
              <Camera className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-[#0B1220]">
              Ready to scan SealTrace QR
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Point your camera at a shipment label to verify authenticity.
            </p>
          </div>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex w-full max-w-sm items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex gap-2">
        {!isScanning ? (
          <Button type="button" variant="teal" onClick={() => void startScanner()}>
            <Camera className="h-4 w-4" />
            Start Camera Scanner
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={() => void stopScanner()}>
            <CameraOff className="h-4 w-4" />
            Stop Scanner
          </Button>
        )}
      </div>
    </div>
  );
}
