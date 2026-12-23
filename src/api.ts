import {
  HubConnectionBuilder,
  HttpTransportType,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import { appConfig, orderHubUrl } from "./config";
import type {
  AuthClaims,
  Cafe,
  CafeHelpResponse,
  CafeSettings,
  CafeSummary,
  CafeTable,
  CafeTableContext,
  PublicTable,
  AdminMenuItem,
  CreateOrderRequest,
  MenuResponse,
  Order,
  OrderStatus,
  OrderStatusChanged,
  PaymentMethod,
  PaymentProvider,
  PaymentSession,
  UpiPaymentIntent,
  StaffLoginResponse,
  StaffAccount,
  StaffApplicationResult,
} from "./types";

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

async function request<T>(
  path: string,
  init: RequestInit = {},
  accessToken?: string | null,
): Promise<T> {
  if (!appConfig.apiBaseUrl) {
    throw new Error("Set VITE_API_BASE_URL to connect to the cafe backend.");
  }
  const token = accessToken === undefined ? getAccessToken() : accessToken;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${appConfig.apiBaseUrl}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<StaffLoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }, null),
  submitStaffApplication: (body: {
    cafeId: string;
    email: string;
    displayName: string;
    mobileNumber: string;
    password: string;
  }) =>
    request<StaffApplicationResult>("/auth/staff-applications", {
      method: "POST",
      body: JSON.stringify(body),
    }, null),
  getPublicCafes: () => request<CafeSummary[]>("/public/cafes", {}, null),
  getCafe: (slug: string) =>
    request<Cafe>(`/public/cafes/${encodeURIComponent(slug)}`),
  getMenu: (slug: string) =>
    request<MenuResponse>(`/public/cafes/${encodeURIComponent(slug)}/menu`),
  getActiveTables: (slug: string) =>
    request<PublicTable[]>(`/public/cafes/${encodeURIComponent(slug)}/tables`, {}, null),
  getTableContext: (slug: string, tableCode: string) =>
    request<CafeTableContext>(
      `/public/cafes/${encodeURIComponent(slug)}/tables/${encodeURIComponent(tableCode)}`,
    ),
  getCafeHelp: (slug: string) =>
    request<CafeHelpResponse>(`/public/cafes/${encodeURIComponent(slug)}/help`),
  createOrder: (slug: string, body: CreateOrderRequest) =>
    request<Order>(`/cafes/${encodeURIComponent(slug)}/orders`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  lookupOrder: (orderNumber: string, phone: string) =>
    request<Order>("/public/orders/lookup", {
      method: "POST",
      body: JSON.stringify({ orderNumber, phone }),
    }, null),
  getOrder: (orderId: string) =>
    request<Order>(
      `/orders/${encodeURIComponent(orderId)}`,
      {},
      getGuestAccessToken(orderId) ?? undefined,
    ),
  getManagerOrders: (status?: OrderStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<Order[]>(`/manager/orders${query}`);
  },
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    estimatedReadyAt?: string,
  ) =>
    request<Order>(`/manager/orders/${encodeURIComponent(orderId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, estimatedReadyAt }),
    }),
  getManagerTables: () => request<CafeTable[]>("/manager/tables"),
  createManagerTable: (body: Pick<CafeTable, "code" | "number">) =>
    request<CafeTable>("/manager/tables", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getAdminCafes: () => request<CafeSummary[]>("/admin/cafes"),
  getAdminCafeTables: (cafeId: string) =>
    request<CafeTable[]>(`/admin/cafes/${encodeURIComponent(cafeId)}/tables`),
  createAdminCafeTable: (cafeId: string, body: Pick<CafeTable, "code" | "number">) =>
    request<CafeTable>(`/admin/cafes/${encodeURIComponent(cafeId)}/tables`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getAdminCategories: (cafeId: string) =>
    request<{ id: string; name: string; sortOrder: number }[]>(
      `/admin/cafes/${encodeURIComponent(cafeId)}/categories`,
    ),
  createAdminCategory: (
    cafeId: string,
    body: { name: string; sortOrder: number },
  ) =>
    request<{ id: string; name: string; sortOrder: number }>(
      `/admin/cafes/${encodeURIComponent(cafeId)}/categories`,
      { method: "POST", body: JSON.stringify(body) },
    ),
  getAdminMenuItems: (cafeId: string) =>
    request<AdminMenuItem[]>(
      `/admin/cafes/${encodeURIComponent(cafeId)}/menu-items`,
    ),
  createAdminMenuItem: (
    cafeId: string,
    body: Omit<AdminMenuItem, "id">,
  ) =>
    request<AdminMenuItem>(`/admin/cafes/${encodeURIComponent(cafeId)}/menu-items`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getAdminStaff: () => request<StaffAccount[]>("/admin/staff"),
  getPendingStaff: () => request<StaffAccount[]>("/admin/staff/pending"),
  updateStaffAccount: (
    userId: string,
    body: Pick<StaffAccount, "role" | "cafeId" | "isActive">,
  ) =>
    request<StaffAccount>(`/admin/staff/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  getCafeSettings: (cafeId: string) =>
    request<CafeSettings>(`/admin/cafes/${encodeURIComponent(cafeId)}/settings`),
  saveCafeSettings: (cafeId: string, body: CafeSettings) =>
    request<CafeSettings>(`/admin/cafes/${encodeURIComponent(cafeId)}/settings`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  createCafe: (body: Pick<CafeSettings, "name" | "currency" | "timeZone">) =>
    request<CafeSummary>("/admin/cafes", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  createPaymentSession: (
    orderId: string,
    provider: PaymentProvider,
    guestAccessToken?: string,
  ) =>
    request<PaymentSession>(`/orders/${encodeURIComponent(orderId)}/payments`, {
      method: "POST",
      body: JSON.stringify({ provider }),
    }, guestAccessToken),

  getUpiIntent: (orderId: string) =>
    request<UpiPaymentIntent>(
      `/manager/orders/${encodeURIComponent(orderId)}/payments/upi-intent`,
      { method: "GET" },
    ),

  confirmCounterPayment: (
    orderId: string,
    body: { method: PaymentMethod; amount?: number; transactionReference?: string; note?: string },
  ) =>
    request<Order>(`/manager/orders/${encodeURIComponent(orderId)}/payments/confirm`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

export async function connectToOrderHub(
  guestAccessToken?: string | null,
): Promise<HubConnection> {
  if (!orderHubUrl) {
    throw new Error("Set VITE_API_BASE_URL to connect to the cafe backend.");
  }
  const connection = new HubConnectionBuilder()
    .withUrl(orderHubUrl, {
      accessTokenFactory: () => guestAccessToken ?? getAccessToken() ?? "",
      transport: HttpTransportType.WebSockets | HttpTransportType.ServerSentEvents,
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();
  await connection.start();
  return connection;
}

export async function subscribeToOrder(
  connection: HubConnection,
  orderId: string,
  onChange: (event: OrderStatusChanged) => void,
): Promise<void> {
  connection.on("OrderStatusChanged", onChange);
  await connection.invoke("JoinOrder", orderId);
}

export async function subscribeToCafe(
  connection: HubConnection,
  cafeId: string,
  onChange: (event: OrderStatusChanged) => void,
): Promise<void> {
  connection.on("OrderStatusChanged", onChange);
  await connection.invoke("JoinCafe", cafeId);
}
