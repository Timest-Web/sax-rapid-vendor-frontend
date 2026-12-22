import { describe, expect, it } from "vitest";

import { isTerminalDeliveryStatus, pickActiveShipment } from "./delivery.types";
import type { ShipmentInfo } from "./delivery.types";

const shipment = (
	overrides: Partial<ShipmentInfo> & { id: string; status: string },
): ShipmentInfo => ({ ...overrides });

describe("isTerminalDeliveryStatus", () => {
	it("treats Delivered, Failed and Cancelled as terminal", () => {
		expect(isTerminalDeliveryStatus("Delivered")).toBe(true);
		expect(isTerminalDeliveryStatus("Failed")).toBe(true);
		expect(isTerminalDeliveryStatus("Cancelled")).toBe(true);
	});

	it("treats in-flight statuses as non-terminal", () => {
		expect(isTerminalDeliveryStatus("Pending")).toBe(false);
		expect(isTerminalDeliveryStatus("Requested")).toBe(false);
		expect(isTerminalDeliveryStatus("InTransit")).toBe(false);
		expect(isTerminalDeliveryStatus(null)).toBe(false);
		expect(isTerminalDeliveryStatus("")).toBe(false);
	});
});

describe("pickActiveShipment", () => {
	it("prefers the first non-terminal shipment", () => {
		const done = shipment({ id: "a", status: "Delivered" });
		const active = shipment({ id: "b", status: "InTransit" });
		const later = shipment({ id: "c", status: "Requested" });
		expect(pickActiveShipment([done, active, later], null)).toBe(active);
	});

	it("falls back to the most recent shipment when all are terminal", () => {
		const first = shipment({ id: "a", status: "Failed" });
		const last = shipment({ id: "b", status: "Cancelled" });
		expect(pickActiveShipment([first, last], null)).toBe(last);
	});

	it("uses the legacy delivery when there are no shipments", () => {
		const legacy = shipment({ id: "legacy", status: "Pending" });
		expect(pickActiveShipment([], legacy)).toBe(legacy);
		expect(pickActiveShipment(undefined, legacy)).toBe(legacy);
	});

	it("returns null when nothing exists", () => {
		expect(pickActiveShipment([], null)).toBeNull();
		expect(pickActiveShipment(null, null)).toBeNull();
		expect(pickActiveShipment(undefined, undefined)).toBeNull();
	});
});
