import apiClient from "../apiClient";
import type { ApiResponse } from "../types/auth.types";
import {
  pickActiveShipment,
  type DeliveryStatusResponse,
  type DeliveryTrackingResponse,
  type ReadyForPickupResponse,
  type RiderChatResponse,
  type SendRiderMessageRequest,
  type ShipmentInfo,
  type TrackingShipment,
} from "../types/delivery.types";

const BASE = "/Delivery";

/**
 * Normalized view of GET /api/Delivery/{orderId}/status:
 * the active shipment flattened to the top level, plus the full model.
 */
export interface DeliveryStatusInfo extends ShipmentInfo {
  deliveryId?: string | null;
  orderId?: string | null;
  shipments?: ShipmentInfo[];
  legacyDelivery?: ShipmentInfo | null;
}

/**
 * GET /api/Delivery/{orderId}/status
 * Get delivery status for an order. Throws 404 when no delivery requested yet.
 */
export async function getDeliveryStatus(
  orderId: string,
): Promise<DeliveryStatusInfo | null> {
  const response = await apiClient.get<ApiResponse<unknown>>(
    `${BASE}/${orderId}/status`,
  );
  const raw = response.data.data;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  const hasModel =
    Array.isArray(record.shipments) || "legacyDelivery" in record;
  if (!hasModel) {
    // Older flat payload: the shipment itself.
    return raw as DeliveryStatusInfo;
  }

  const model = raw as DeliveryStatusResponse;
  const shipments = (model.shipments ?? []).filter(
    (shipment): shipment is ShipmentInfo => !!shipment,
  );
  const legacy = model.legacyDelivery ?? null;
  const active = pickActiveShipment(shipments, legacy);
  if (!active) return null;

  return {
    ...active,
    deliveryId: active.id ?? null,
    orderId: model.orderId ?? active.orderId ?? orderId,
    shipments,
    legacyDelivery: legacy,
  };
}

/**
 * POST /api/Delivery/{orderId}/ready
 * Tells Sax Rapid the order is packed, so it starts looking for a rider.
 */
export async function markReadyForPickup(
  orderId: string,
): Promise<ReadyForPickupResponse> {
  const response = await apiClient.post<ApiResponse<ReadyForPickupResponse>>(
    `${BASE}/${orderId}/ready`,
  );
  return response.data.data;
}

/**
 * GET /api/Delivery/{orderId}/tracking
 * Live arrival time, rider and position. A vendor sees only their own shipments.
 */
export async function getDeliveryTracking(
  orderId: string,
): Promise<TrackingShipment[]> {
  const response = await apiClient.get<ApiResponse<DeliveryTrackingResponse>>(
    `${BASE}/${orderId}/tracking`,
  );
  return response.data.data?.shipments ?? [];
}

/**
 * GET /api/Delivery/{orderId}/chat
 * Messages between this vendor and their rider.
 */
export async function getRiderChat(orderId: string): Promise<RiderChatResponse> {
  const response = await apiClient.get<ApiResponse<RiderChatResponse>>(
    `${BASE}/${orderId}/chat`,
  );
  const chat = response.data.data;
  return {
    ...chat,
    canSend: chat?.canSend ?? false,
    messages: chat?.messages ?? [],
  };
}

/**
 * POST /api/Delivery/{orderId}/chat
 * Sends a message to the rider.
 */
export async function sendRiderMessage(
  orderId: string,
  request: SendRiderMessageRequest,
): Promise<void> {
  await apiClient.post(`${BASE}/${orderId}/chat`, request);
}
