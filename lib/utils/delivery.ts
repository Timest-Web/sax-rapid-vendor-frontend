import {
	isTerminalDeliveryStatus,
	type RiderChatMessage,
	type ShipmentInfo,
	type TrackingShipment,
} from "../api/types/delivery.types";
import type { NotificationResponse } from "../api/types/notifications.types";
import { OrderStatus, PaymentStatus } from "../api/types/orders.types";

const CLOSED_ORDER_STATUSES: OrderStatus[] = [
	OrderStatus.Delivered,
	OrderStatus.Completed,
	OrderStatus.Cancelled,
	OrderStatus.Refunded,
	OrderStatus.Failed,
];

export function isClosedOrder(status: OrderStatus): boolean {
	return CLOSED_ORDER_STATUSES.includes(status);
}

function providerOf(shipment: ShipmentInfo): string {
	return (
		shipment.providerCode ||
		shipment.provider ||
		shipment.providerDisplayName ||
		""
	);
}

/** Booked with a courier used before Sax Rapid became the only provider. */
export function isLegacyShipment(
	shipment: ShipmentInfo | null | undefined,
): boolean {
	if (!shipment) return false;
	const provider = providerOf(shipment).toLowerCase().replace(/[\s_\-.]+/g, "");
	return provider !== "" && !provider.includes("saxrapid");
}

/** Whether the vendor should see "Ready for pickup". */
export function canMarkReady(
	order: { status: OrderStatus; paymentStatus: PaymentStatus },
	shipment: ShipmentInfo | null | undefined,
): boolean {
	return (
		order.paymentStatus === PaymentStatus.Paid &&
		!isClosedOrder(order.status) &&
		shipment?.status === "Pending" &&
		!isLegacyShipment(shipment)
	);
}

/** Delivery status in the vendor's words. */
export function describeDeliveryStatus(
	status: string | null | undefined,
	providerStatus?: string | null,
): string {
	switch (status) {
		case "Pending":
			return "Waiting for you to pack this order";
		case "Requested":
			return providerStatus === "NO_DRIVER"
				? "No rider has accepted yet. We're still searching"
				: "Finding a rider";
		case "RiderAssigned":
			return "Rider on the way to you";
		case "PickedUp":
			return "Parcel collected";
		case "InTransit":
			return "On the way to the buyer";
		case "Delivered":
			return "Delivered";
		case "Failed":
			return "There was a problem with this delivery";
		case "Cancelled":
			return "Delivery cancelled";
		default:
			return status || "Unknown";
	}
}

/** The pickup code is only useful after a rider accepts and before they collect. */
export function isAwaitingCollection(
	status: string | null | undefined,
	hasDriver: boolean,
): boolean {
	return status === "RiderAssigned" || (status === "Requested" && hasDriver);
}

/** The vendor can open the rider chat once a rider has been assigned. */
export function hasRiderChat(
	status: string | null | undefined,
	hasDriver: boolean,
): boolean {
	return (
		isAwaitingCollection(status, hasDriver) ||
		status === "PickedUp" ||
		status === "InTransit" ||
		status === "Delivered"
	);
}

/** Finds this shipment's live tracking; one order can hold several shipments. */
export function findTracking(
	tracking: TrackingShipment[] | null | undefined,
	shipmentId: string | null | undefined,
): TrackingShipment | null {
	if (!tracking?.length) return null;
	const match = tracking.find((t) => t.shipmentId === shipmentId);
	if (match) return match;
	return tracking.length === 1 ? tracking[0] : null;
}

export interface PickupCode {
	/** Null if the message didn't contain a six-digit code; show `body` instead. */
	code: string | null;
	body: string;
}

/**
 * The current pickup code for an order. There is no endpoint for it: it arrives
 * as a notification, and a newer one replaces any earlier code.
 */
export function findPickupCode(
	notifications: NotificationResponse[] | null | undefined,
	orderId: string,
): PickupCode | null {
	const latest = (notifications ?? [])
		.filter(
			(n) =>
				n.referenceId?.toLowerCase() === orderId.toLowerCase() &&
				n.title?.trim().toLowerCase() === "sax rapid pickup code",
		)
		.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
	if (!latest) return null;

	// Match "code 482913", never six digits from the order number.
	const code = /\bcode\s*:?\s*(\d{6})\b/i.exec(latest.body)?.[1] ?? null;
	return { code, body: latest.body };
}

/** Merges by id, so a message is never shown twice. Oldest first. */
export function mergeRiderMessages(
	previous: RiderChatMessage[],
	incoming: RiderChatMessage[],
): RiderChatMessage[] {
	const byId = new Map(previous.map((m) => [m.id, m]));
	incoming.forEach((m) => byId.set(m.id, m));
	return [...byId.values()].sort(
		(a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
	);
}

export function isActiveDelivery(status: string | null | undefined): boolean {
	return !!status && !isTerminalDeliveryStatus(status);
}
