/**
 * Centralized typed API client for SealTrace.
 *
 * TOKEN STORAGE STRATEGY:
 * - The FastAPI backend issues short-lived Bearer JWTs (60-minute expiry).
 * - Tokens are stored in `sessionStorage` so they are cleared automatically
 *   when the browser tab closes (narrower exposure than `localStorage`).
 * - Any HTTP 401 on an authenticated call triggers the registered
 *   `onUnauthorized` handler to clear state and redirect to `/login`.
 * - Never store secrets, passwords, or private keys in `VITE_*` env vars.
 */

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000/api/v1";

export const PUBLIC_APP_URL =
  (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.replace(/\/$/, "") ||
  window.location.origin;

const TOKEN_STORAGE_KEY = "sealtrace_access_token";
const DEFAULT_TIMEOUT_MS = 15_000;

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  isNetworkError: boolean;
  isTimeout: boolean;

  constructor(
    message: string,
    status = 0,
    code?: string,
    isNetworkError = false,
    isTimeout = false
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore privacy-mode storage errors
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    auth = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers,
    ...rest
  } = options;
  const reqHeaders = new Headers(headers);

  if (!reqHeaders.has("Content-Type") && rest.body) {
    reqHeaders.set("Content-Type", "application/json");
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      reqHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: reqHeaders,
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    throw new ApiError(
      isTimeout
        ? "The SealTrace backend took too long to respond. It may be waking up from a cold start — please retry."
        : `Cannot reach SealTrace backend at ${API_BASE_URL}. Confirm FastAPI is running and CORS is configured.`,
      0,
      isTimeout ? "BACKEND_TIMEOUT" : "BACKEND_UNREACHABLE",
      true,
      isTimeout
    );
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    let code: string | undefined;
    try {
      const payload = (await response.json()) as {
        detail?: string | { msg?: string }[];
        code?: string;
      };
      if (typeof payload.detail === "string") {
        detail = payload.detail;
      } else if (Array.isArray(payload.detail) && payload.detail[0]?.msg) {
        detail = payload.detail.map((item) => item.msg).join(" ");
      }
      if (payload.code) code = payload.code;
    } catch {
      // Non-JSON response
    }

    if (response.status === 401 && auth && unauthorizedHandler) {
      setStoredToken(null);
      unauthorizedHandler();
    }

    throw new ApiError(detail, response.status, code, false, false);
  }

  return (await response.json()) as T;
}
