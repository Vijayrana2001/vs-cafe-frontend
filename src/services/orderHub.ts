import { HubConnectionBuilder, HttpTransportType, LogLevel, type HubConnection } from "@microsoft/signalr";
import { orderHubUrl } from "./config";
import { getAccessToken } from "./auth";
import type { OrderStatusChanged } from "../types";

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
