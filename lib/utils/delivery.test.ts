import { describe, expect, it } from "vitest";

import type { RiderChatMessage } from "../api/types/delivery.types";
import type { NotificationResponse } from "../api/types/notifications.types";
import { OrderStatus, PaymentStatus } from "../api/types/orders.types";

import {
	canMarkReady,
	describeDeliveryStatus,
	findPickupCode,
	findTracking,
	isAwaitingCollection,
	isLegacyShipment,
	mergeRiderMessages,
} from "./delivery";

const paidOrder = {
	status: OrderStatus.Confirmed,
	paymentStatus: PaymentStatus.Paid,
};
const pending = { id: "s1", status: "Pending", providerCode: "SAXRAPID" };

describe("canMarkReady", () => {
	it("shows only for a paid order whose shipment is Pending", () => {
		expect(canMarkReady(paidOrder, pending)).toBe(true);
		expect(canMarkReady(paidOrder, { ...pending, status: "Requested" })).toBe(false);
		expect(canMarkReady(paidOrder, null)).toBe(false);
		expect(
			canMarkReady({ ...paidOrder, paymentStatus: PaymentStatus.Pending }, pending),
		).toBe(false);
	});

	it("hides for cancelled orders and older couriers", () => {
		expect(canMarkReady({ ...paidOrder, status: OrderStatus.Cancelled }, pending)).toBe(false);
		expect(canMarkReady(paidOrder, { ...pending, providerCode: "BOBGO" })).toBe(false);
	});
});

describe("isLegacyShipment", () => {
	it("recognises Sax Rapid however it is written", () => {
		expect(isLegacyShipment({ providerCode: "SAXRAPID" })).toBe(false);
		expect(isLegacyShipment({ provider: "Sax Rapid" })).toBe(false);
		expect(isLegacyShipment({ provider: "Shipbubble" })).toBe(true);
		expect(isLegacyShipment({})).toBe(false);
	});
});

const notification = (o: Partial<NotificationResponse>): NotificationResponse => ({
	id: "n",
	title: "Sax Rapid pickup code",
	body: "Order #123456 : give code 482913 to the Sax Rapid rider only when they collect the parcel.",
	type: "Order",
	referenceType: "Order",
	referenceId: "o1",
	isRead: true,
	createdAt: "2026-12-22T10:00:00Z",
	...o,
});

describe("findPickupCode", () => {
	it("reads the code, not six digits from the order number", () => {
		expect(findPickupCode([notification({})], "O1")?.code).toBe("482913");
	});

	it("uses the newest code and ignores other orders and the buyer's code", () => {
		const list = [
			notification({}),
			notification({
				createdAt: "2026-12-22T11:00:00Z",
				body: "Order #1 : give code 111222 to the rider. This replaces any earlier code.",
			}),
			notification({ referenceId: "o2", createdAt: "2026-12-22T12:00:00Z" }),
			notification({ title: "Sax Rapid delivery code", createdAt: "2026-12-22T13:00:00Z" }),
		];
		expect(findPickupCode(list, "o1")?.code).toBe("111222");
	});

	it("falls back to the message when there is no code in it", () => {
		expect(findPickupCode([notification({ body: "Open the app" })], "o1")).toEqual({
			code: null,
			body: "Open the app",
		});
		expect(findPickupCode([], "o1")).toBeNull();
	});
});

describe("isAwaitingCollection", () => {
	it("hides an old code when the rider drops the job", () => {
		expect(isAwaitingCollection("RiderAssigned", true)).toBe(true);
		expect(isAwaitingCollection("Requested", false)).toBe(false);
		expect(isAwaitingCollection("PickedUp", true)).toBe(false);
	});
});

describe("findTracking", () => {
	it("matches by shipment and never guesses between several", () => {
		const a = { shipmentId: "a" };
		const b = { shipmentId: "b" };
		expect(findTracking([a, b], "b")).toBe(b);
		expect(findTracking([a, b], "c")).toBeNull();
		expect(findTracking([a], undefined)).toBe(a);
	});
});

describe("mergeRiderMessages", () => {
	it("drops repeats, keeps updates and sorts oldest first", () => {
		const m = (id: string, minute: string, readByRider = false): RiderChatMessage => ({
			id,
			from: "seller",
			text: id,
			createdAt: `2026-12-22T10:${minute}:00Z`,
			readByRider,
		});
		const merged = mergeRiderMessages([m("2", "02"), m("1", "01")], [m("2", "02", true), m("3", "03")]);
		expect(merged.map((x) => x.id)).toEqual(["1", "2", "3"]);
		expect(merged[1].readByRider).toBe(true);
	});
});

describe("describeDeliveryStatus", () => {
	it("explains when no rider has accepted", () => {
		expect(describeDeliveryStatus("Requested")).toBe("Finding a rider");
		expect(describeDeliveryStatus("Requested", "NO_DRIVER")).toMatch(/still searching/);
	});
});
