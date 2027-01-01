import { apiRequest, setStoredToken } from "./api";
import type {
  LoginRequest,
  RegisterRequest,
  TokenResponse,
  UserProfile,
} from "@/types";

export const authService = {
  async register(payload: RegisterRequest): Promise<UserProfile> {
    return apiRequest<UserProfile>("/auth/register", {
      method: "POST",
      auth: false,
      body: JSON.stringify(payload),
    });
  },

  async login(payload: LoginRequest): Promise<TokenResponse> {
    const result = await apiRequest<TokenResponse>("/auth/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify(payload),
    });
    setStoredToken(result.access_token);
    return result;
  },

  async me(): Promise<UserProfile> {
    return apiRequest<UserProfile>("/auth/me");
  },

  logout(): void {
    setStoredToken(null);
  },
};
