"use client";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";

import "leaflet/dist/leaflet.css";

const RiderIcon = L.divIcon({
	className: "",
	html: `<svg width="32" height="32" viewBox="0 0 24 24" fill="#EAB308" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="white"/></svg>`,
	iconSize: [32, 32],
	iconAnchor: [16, 32],
});

function FollowRider({ latitude, longitude }: { latitude: number; longitude: number }) {
	const map = useMap();
	useEffect(() => {
		map.panTo([latitude, longitude]);
	}, [map, latitude, longitude]);
	return null;
}

interface RiderMapProps {
	latitude: number;
	longitude: number;
	/** The position is old, so the pin is dimmed. */
	stale?: boolean;
}

export function RiderMap({ latitude, longitude, stale = false }: RiderMapProps) {
	return (
		<div className="relative isolate h-56 rounded overflow-hidden border border-gray-100">
			<MapContainer
				center={[latitude, longitude]}
				zoom={14}
				scrollWheelZoom={false}
				className="h-full w-full"
			>
				<TileLayer
					attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
				/>
				<Marker
					position={[latitude, longitude]}
					icon={RiderIcon}
					opacity={stale ? 0.4 : 1}
				/>
				<FollowRider latitude={latitude} longitude={longitude} />
			</MapContainer>
		</div>
	);
}
