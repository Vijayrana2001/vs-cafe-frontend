import type { AuthClaims } from "../types";

const TOKEN_KEY = "vs-cafe.access-token";
const guestTokenKey = (orderId: string) => `vs-cafe.guest-token.${orderId}`;

export function getAccessToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getGuestAccessToken(orderId: string): string | null {
  const key = guestTokenKey(orderId);
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as { token: string; expiresAt?: string };
    if (
      typeof stored.token !== "string" ||
      !stored.token ||
      (stored.expiresAt &&
        (!Number.isFinite(Date.parse(stored.expiresAt)) ||
          Date.parse(stored.expiresAt) <= Date.now()))
    ) {
      sessionStorage.removeItem(key);
      return null;
    }
    return stored.token;
  } catch {
    sessionStorage.removeItem(key);
    return null;
  }
}

export function storeGuestAccessToken(
  orderId: string,
  token: string,
  expiresAt?: string,
): void {
  sessionStorage.setItem(
    guestTokenKey(orderId),
    JSON.stringify({ token, expiresAt }),
  );
}

export function setAccessToken(token: string | null): void {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

function decodeClaims(token: string): AuthClaims | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    const claims = JSON.parse(decoded) as Record<string, unknown>;
    const role =
      claims.role ??
      claims.roles ??
      claims["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"];
    const subject =
      claims.sub ??
      claims["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];

    return {
      subject: typeof subject === "string" ? subject : "",
      role: Array.isArray(role) ? String(role[0] ?? "") : String(role ?? ""),
      cafeId: typeof claims.cafeId === "string" ? claims.cafeId : undefined,
    };
  } catch {
    return null;
  }
}

export function getAuthClaims(): AuthClaims | null {
  const token = getAccessToken();
  return token ? decodeClaims(token) : null;
}
