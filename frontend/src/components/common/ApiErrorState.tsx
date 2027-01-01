import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api";

interface ApiErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ApiErrorState({
  error,
  onRetry,
  title = "Unable to load live data",
}: ApiErrorStateProps) {
  const isApiErr = error instanceof ApiError;
  const isOffline = isApiErr && (error.isNetworkError || error.isTimeout);
  const message =
    error instanceof Error
      ? error.message
      : "An unexpected error occurred while contacting the SealTrace API.";

  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/80 p-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        {isOffline ? (
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        ) : (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        )}
        <div>
          <p className="text-sm font-semibold text-rose-900">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-rose-800">{message}</p>
        </div>
      </div>

      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0 bg-white">
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}
