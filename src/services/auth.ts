export type Shift = '00-08' | '08-16' | '16-24';

export interface AuthUser {
  userId: string;
  shift: Shift;
  role: 'controller' | 'admin';
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

const API_URL = (import.meta as any).env?.VITE_API_URL || 'http://localhost:3001';
const TOKEN_KEY = 'ir_controller_token';

export class AuthService {
  /**
   * POST /api/auth/login — exchange credentials + shift window for a JWT.
   */
  async login(userId: string, password: string, shift: Shift): Promise<LoginResponse> {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password, shift }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Login failed: ${res.status}`);
    }
    const data: LoginResponse = await res.json();
    this.setToken(data.token);
    return data;
  }

  /**
   * GET /api/auth/me — verify the stored token and return the user.
   */
  async me(): Promise<AuthUser> {
    const token = this.getToken();
    if (!token) throw new Error('No session token stored');
    const res = await fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Session invalid: ${res.status}`);
    const data = await res.json();
    return data.user as AuthUser;
  }

  /**
   * Attach the stored JWT to a fetch request (for operational endpoints).
   */
  async authenticatedFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const token = this.getToken();
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${API_URL}${path}`, { ...init, headers });
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  setToken(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export const authService = new AuthService();
