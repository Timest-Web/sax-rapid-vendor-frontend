export type DeliveryStatus =
	| "Pending"
	| "Requested"
	| "RiderAssigned"
	| "PickedUp"
	| "InTransit"
	| "Delivered"
	| "Failed"
	| "Cancelled";

/** One shipment row as returned by GET /api/Delivery/{orderId}/status. */
export interface ShipmentInfo {
	id?: string | null;
	orderId?: string | null;
	provider?: string | null;
	providerCode?: string | null;
	providerDisplayName?: string | null;
	serviceName?: string | null;
	serviceType?: string | null;
	trackingCode?: string | null;
	riderName?: string | null;
	riderPhone?: string | null;
	estimatedCost?: number | null;
	currency?: string | null;
	status?: string | null;
	estimatedDeliveryAt?: string | null;
	pickedUpAt?: string | null;
	deliveredAt?: string | null;
	createdAt?: string | null;
	vendorId?: string | null;
	isQueued?: boolean;
	isBooked?: boolean;
	/** Raw Sax Rapid state, e.g. "NO_DRIVER". */
	providerStatus?: string | null;
}

/** Raw payload of GET /api/Delivery/{orderId}/status. */
export interface DeliveryStatusResponse {
	orderId?: string | null;
	shipments?: ShipmentInfo[] | null;
	legacyDelivery?: ShipmentInfo | null;
}

export const TERMINAL_DELIVERY_STATUSES = [
	"Delivered",
	"Failed",
	"Cancelled",
] as const;

export function isTerminalDeliveryStatus(status?: string | null): boolean {
	return (
		!!status &&
		(TERMINAL_DELIVERY_STATUSES as readonly string[]).includes(status)
	);
}

/**
 * Picks the shipment the UI should act on:
 * first non-terminal shipment, else the most recent shipment,
 * else the legacy delivery.
 */
export function pickActiveShipment(
	shipments: ShipmentInfo[] | null | undefined,
	legacy: ShipmentInfo | null | undefined,
): ShipmentInfo | null {
	const list = (shipments ?? []).filter(
		(shipment): shipment is ShipmentInfo => !!shipment,
	);
	const active = list.find((shipment) => !isTerminalDeliveryStatus(shipment.status));
	if (active) return active;
	if (list.length > 0) return list[list.length - 1];
	return legacy ?? null;
}

// ─── Sax Rapid ────────────────────────────────────────────────────────────────

/** POST /api/Delivery/{orderId}/ready */
export interface ReadyForPickupResponse {
	orderId?: string | null;
	shipmentId?: string | null;
	/** False when Sax Rapid couldn't be reached; the search then starts by itself. */
	dispatchStarted: boolean;
	status?: string | null;
	message?: string | null;
}

export interface TrackingArrival {
	/** "estimate" before pickup, "live" once it follows the rider. */
	source?: string | null;
	label?: string | null;
	minMinutes?: number | null;
	maxMinutes?: number | null;
}

export interface TrackingDriver {
	name?: string | null;
	vehicleType?: string | null;
	plate?: string | null;
}

export interface TrackingLocation {
	latitude: number;
	longitude: number;
}

export interface TrackingShipment {
	shipmentId?: string | null;
	status?: string | null;
	providerStatus?: string | null;
	isLive?: boolean;
	arrival?: TrackingArrival | null;
	driver?: TrackingDriver | null;
	location?: TrackingLocation | null;
	/** The rider's position is old. */
	stale?: boolean;
}

/** GET /api/Delivery/{orderId}/tracking */
export interface DeliveryTrackingResponse {
	orderId?: string | null;
	shipments?: TrackingShipment[] | null;
}

export interface RiderChatMessage {
	id: string;
	from: "rider" | "seller";
	text: string;
	createdAt: string;
	readByRider?: boolean;
}

/** GET /api/Delivery/{orderId}/chat */
export interface RiderChatResponse {
	orderId?: string | null;
	shipmentId?: string | null;
	canSend: boolean;
	messages: RiderChatMessage[];
}

/** POST /api/Delivery/{orderId}/chat */
export interface SendRiderMessageRequest {
	/** 1–800 characters. */
	text: string;
	/** One id per press of send; reuse it when retrying the same message. */
	clientMessageId: string;
}
