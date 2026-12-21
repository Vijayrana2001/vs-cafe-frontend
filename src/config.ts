const env = import.meta.env;

function normalizeApiBase(value: string | undefined): string {
  return (value?.trim() || "").replace(/\/+$/, "");
}

export const appConfig = {
  apiBaseUrl: normalizeApiBase(env.VITE_API_BASE_URL),
  defaultCafeSlug: env.VITE_DEFAULT_CAFE_SLUG?.trim() || "",
};

function getOrderHubUrl(): string {
  if (!appConfig.apiBaseUrl) return "";
  try {
    return `${new URL(appConfig.apiBaseUrl).origin}/hubs/orders`;
  } catch {
    return "";
  }
}

export const orderHubUrl = getOrderHubUrl();
