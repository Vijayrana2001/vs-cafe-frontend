import { normalizeOrderStatus } from "../utils/format";
import type { Order, OrderStatusChanged } from "../types";

export function applyOrderEvent(order: Order, event: OrderStatusChanged): Order {
  if (event.orderId !== order.id) return order;
  return {
    ...order,
    status: normalizeOrderStatus(event.status, order.status),
    estimatedReadyAt: event.estimatedReadyAt,
    updatedAt: event.updatedAt,
  };
}

export function mergeManagerEvent(orders: Order[], event: OrderStatusChanged): Order[] {
  return orders.map((order) => applyOrderEvent(order, event));
}
