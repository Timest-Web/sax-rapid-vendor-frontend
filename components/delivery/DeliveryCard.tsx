"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, MessageSquare, PackageCheck, RefreshCw, Truck } from "lucide-react";
import dynamic from "next/dynamic";
import React, { useEffect, useState } from "react";

import { RiderChatModal } from "@/components/delivery/RiderChatModal";
import { Button } from "@/components/ui/Button";
import {
	getDeliveryTracking,
	markReadyForPickup,
	type DeliveryStatusInfo,
} from "@/lib/api/services/delivery";
import { getNotifications } from "@/lib/api/services/notifications";
import { isTerminalDeliveryStatus } from "@/lib/api/types/delivery.types";
import type { OrderResponseDTO } from "@/lib/api/types/orders.types";
import { PaymentStatus } from "@/lib/api/types/orders.types";
import { useToast } from "@/lib/context/ToastContext";
import { formatCurrency } from "@/lib/utils/currency";
import { formatDateTime } from "@/lib/utils/date";
import {
	canMarkReady,
	describeDeliveryStatus,
	findPickupCode,
	findTracking,
	hasRiderChat,
	isActiveDelivery,
	isAwaitingCollection,
	isClosedOrder,
	isLegacyShipment,
} from "@/lib/utils/delivery";
import { getErrorMessage } from "@/lib/utils/errors";

const RiderMap = dynamic(
	() => import("@/components/delivery/RiderMap").then((m) => m.RiderMap),
	{ ssr: false },
);

const TRACKING_POLL_MS = 12_000;
const PICKUP_CODE_POLL_MS = 15_000;

interface DeliveryCardProps {
	order: OrderResponseDTO;
	delivery: DeliveryStatusInfo | null;
	loading: boolean;
	/** The delivery failed to load (not simply "none yet"). */
	loadError: boolean;
	currency: string;
	onRefresh: () => void;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs font-bold text-gray-500">{label}</dt>
			<dd className="text-sm font-bold text-black wrap-break-word mt-0.5">{children}</dd>
		</div>
	);
}

export function DeliveryCard({
	order,
	delivery,
	loading,
	loadError,
	currency,
	onRefresh,
}: DeliveryCardProps) {
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const [isChatOpen, setIsChatOpen] = useState(false);

	const isLegacy = isLegacyShipment(delivery);
	const canTrack =
		!!delivery && !isLegacy && isActiveDelivery(delivery.status) && delivery.status !== "Pending";

	const { data: trackingData, isError: trackingFailed } = useQuery({
		queryKey: ["delivery-tracking", order.id],
		queryFn: () => getDeliveryTracking(order.id),
		enabled: canTrack,
		// Stops at Delivered, Failed or Cancelled.
		refetchInterval: (query) => {
			const latest = findTracking(query.state.data, delivery?.id)?.status;
			return isTerminalDeliveryStatus(latest) ? false : TRACKING_POLL_MS;
		},
	});
	const tracking = canTrack ? findTracking(trackingData, delivery?.id) : null;

	const status = tracking?.status || delivery?.status;
	const providerStatus = tracking?.providerStatus ?? delivery?.providerStatus;
	const driver = tracking?.driver ?? null;
	const awaitingCollection = !isLegacy && isAwaitingCollection(status, !!driver);
	const showChat = !isLegacy && hasRiderChat(status, !!driver);

	// Tracking is polled more often than the order, so pass its news on.
	const trackedStatus = tracking?.status;
	const loadedStatus = delivery?.status;
	useEffect(() => {
		if (!trackedStatus || trackedStatus === loadedStatus) return;
		queryClient.invalidateQueries({ queryKey: ["delivery-status", order.id] });
		queryClient.invalidateQueries({ queryKey: ["order", order.id] });
	}, [trackedStatus, loadedStatus, order.id, queryClient]);

	// Reads read notifications too: opening the code must not make it vanish.
	const { data: notifications } = useQuery({
		queryKey: ["notifications"],
		queryFn: () => getNotifications(1, 100),
		enabled: awaitingCollection,
		staleTime: 0,
		refetchInterval: PICKUP_CODE_POLL_MS,
	});
	const pickupCode = awaitingCollection ? findPickupCode(notifications, order.id) : null;

	const readyMutation = useMutation({
		mutationFn: () => markReadyForPickup(order.id),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["delivery-status", order.id] });
			queryClient.invalidateQueries({ queryKey: ["order", order.id] });
		},
		onError: (err) => toast("Not Ready Yet", getErrorMessage(err), "error"),
	});
	const readyResult = readyMutation.data;
	// If Sax Rapid couldn't be reached the status can stay Pending for a few
	// minutes. The request is saved, so don't offer the button again.
	const showReady = canMarkReady(order, delivery) && !readyMutation.isSuccess;
	const showReadyMessage =
		readyMutation.isSuccess && (status === "Pending" || status === "Requested");

	const liveUnavailable =
		canTrack && (trackingFailed || (!!tracking && tracking.isLive === false));

	let emptyMessage = "There is no delivery for this order.";
	if (order.paymentStatus !== PaymentStatus.Paid && !isClosedOrder(order.status)) {
		emptyMessage = "The delivery is created once the buyer has paid.";
	} else if (!isClosedOrder(order.status)) {
		emptyMessage = "The delivery is being created. This page updates by itself.";
	}

	const heading =
		showReadyMessage && status === "Pending"
			? "Marked as ready for pickup"
			: describeDeliveryStatus(status, providerStatus);

	return (
		<section
			aria-label="Delivery"
			className="bg-white border border-gray-100 rounded p-6 sm:p-8 space-y-6"
		>
			<div className="flex items-start gap-4">
				<div className="w-10 h-10 rounded bg-black text-gold flex items-center justify-center shrink-0">
					<Truck size={18} />
				</div>
				<div className="min-w-0">
					<h3 className="text-xs font-bold text-gray-500">Delivery</h3>
					{loading ? (
						<div className="h-6 w-48 bg-gray-50 rounded animate-pulse mt-1" />
					) : (
						<p className="text-lg font-black text-black tracking-tight" aria-live="polite">
							{delivery ? heading : loadError ? "Delivery unavailable" : "No delivery yet"}
						</p>
					)}
					{!loading && !delivery && !loadError && (
						<p className="text-sm font-medium text-gray-500 mt-1">{emptyMessage}</p>
					)}
				</div>
			</div>

			{!loading && loadError && !delivery && (
				<div className="flex flex-wrap items-center gap-4 p-4 bg-red-50 rounded">
					<AlertTriangle size={18} className="text-red-500 shrink-0" />
					<p className="text-sm font-bold text-red-600 flex-1">
						We couldn&apos;t load the delivery details.
					</p>
					<Button variant="outline" size="sm" onClick={onRefresh}>
						<RefreshCw size={14} />
						Try again
					</Button>
				</div>
			)}

			{showReady && (
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-gold/10 border border-gold/30 rounded">
					<p className="text-sm font-medium text-black">
						Press this when the order is packed and ready for the rider to
						collect. No rider is sent until you do.
					</p>
					<Button
						size="sm"
						onClick={() => readyMutation.mutate()}
						loading={readyMutation.isPending}
						className="shrink-0"
					>
						<PackageCheck size={16} />
						Ready for pickup
					</Button>
				</div>
			)}

			{showReadyMessage && (
				<p className="text-sm font-medium text-black p-4 bg-green-50 rounded" role="status">
					{readyResult?.message || "Thank you. We're finding a rider for this order."}
				</p>
			)}

			{pickupCode && (
				<div className="p-5 bg-black text-white rounded">
					<p className="text-xs font-bold text-gold">Pickup code</p>
					{pickupCode.code ? (
						<>
							<p className="text-4xl font-black tracking-[0.2em] mt-1">{pickupCode.code}</p>
							<p className="text-sm font-medium text-gray-300 mt-2">
								Give this code to the rider only when they collect the parcel.
							</p>
						</>
					) : (
						<p className="text-sm font-medium mt-1">{pickupCode.body}</p>
					)}
				</div>
			)}

			{delivery && (driver || tracking?.arrival?.label || showChat) && (
				<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
					<dl className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-10 gap-y-4 min-w-0">
						{tracking?.arrival?.label && (
							<Detail
								label={tracking.arrival.source === "live" ? "Arrival (live)" : "Arrival (estimated)"}
							>
								{tracking.arrival.label}
							</Detail>
						)}
						{driver?.name && <Detail label="Rider">{driver.name}</Detail>}
						{driver?.vehicleType && (
							<Detail label="Vehicle">
								<span className="capitalize">{driver.vehicleType}</span>
							</Detail>
						)}
						{driver?.plate && <Detail label="Plate">{driver.plate}</Detail>}
					</dl>
					{showChat && (
						<Button
							variant="black"
							size="sm"
							onClick={() => setIsChatOpen(true)}
							className="shrink-0"
						>
							<MessageSquare size={14} />
							{status === "Delivered" ? "View rider messages" : "Message the rider"}
						</Button>
					)}
				</div>
			)}

			{tracking?.location && (
				<RiderMap
					latitude={tracking.location.latitude}
					longitude={tracking.location.longitude}
					stale={tracking.stale}
				/>
			)}

			{liveUnavailable && (
				<p className="text-xs font-medium text-gray-500">Live updates unavailable</p>
			)}

			{delivery && (
				<dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4 pt-6 border-t border-gray-100">
					{(delivery.providerDisplayName || delivery.provider) && (
						<Detail label="Provider">
							{delivery.providerDisplayName || delivery.provider}
						</Detail>
					)}
					{(delivery.serviceName || delivery.serviceType) && (
						<Detail label="Service">{delivery.serviceName || delivery.serviceType}</Detail>
					)}
					{typeof delivery.estimatedCost === "number" && (
						<Detail label="Delivery cost">
							{formatCurrency(delivery.estimatedCost, delivery.currency || currency)}
						</Detail>
					)}
					{delivery.trackingCode && (
						<Detail label="Tracking code">
							<span className="break-all">{delivery.trackingCode}</span>
						</Detail>
					)}
					{delivery.pickedUpAt && (
						<Detail label="Collected">{formatDateTime(delivery.pickedUpAt)}</Detail>
					)}
					{delivery.deliveredAt && (
						<Detail label="Delivered">{formatDateTime(delivery.deliveredAt)}</Detail>
					)}
				</dl>
			)}

			<RiderChatModal
				isOpen={isChatOpen}
				onClose={() => setIsChatOpen(false)}
				orderId={order.id}
			/>
		</section>
	);
}
