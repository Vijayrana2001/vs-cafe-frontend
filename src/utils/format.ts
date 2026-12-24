import { appConfig } from "../services/config";
import type { CafeSettings, OrderStatus } from "../types";

export function money(amount: number, currency?: string): string {
  try {
    if (!currency) return new Intl.NumberFormat().format(amount);
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return currency ? `${currency} ${amount.toFixed(2)}` : amount.toFixed(2);
  }
}

export function settingsPayload(settings: CafeSettings): CafeSettings {
  return {
    name: settings.name.trim(),
    currency: settings.currency.trim().toUpperCase(),
    timeZone: settings.timeZone.trim(),
    isActive: settings.isActive,
    description: settings.description?.trim() || null,
    logoUrl: settings.logoUrl?.trim() || null,
    coverImageUrl: settings.coverImageUrl?.trim() || null,
    promotionalText: settings.promotionalText?.trim() || null,
  };
}

export const orderStatuses: OrderStatus[] = [
  "PendingPayment", "Placed", "Preparing", "Ready", "Completed", "Cancelled", "PaymentFailed",
];

export function normalizeOrderStatus(value: unknown, fallback?: OrderStatus): OrderStatus {
  if (typeof value === "string" && orderStatuses.includes(value as OrderStatus)) return value as OrderStatus;
  if (typeof value === "number" && value >= 0 && value < orderStatuses.length) return orderStatuses[value];
  return fallback ?? "Placed";
}

export function statusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    PendingPayment: "Payment pending",
    Placed: "Order received",
    Preparing: "Being prepared",
    Ready: "Ready for you",
    Completed: "Completed",
    Cancelled: "Cancelled",
    PaymentFailed: "Payment failed",
  };
  return labels[normalizeOrderStatus(status)] ?? "Order update";
}

export function formatTime(value: string, timeZone?: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not available";
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
}

export function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function mediaUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, appConfig.apiBaseUrl || window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

