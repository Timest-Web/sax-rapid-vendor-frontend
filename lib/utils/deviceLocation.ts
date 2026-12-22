/* eslint-disable prefer-const */
/** A fix this good is accepted immediately. */
const GOOD_ACCURACY_METERS = 30;
/** Anything worse than this is rejected (usually an IP-based guess). */
export const MAX_ACCURACY_METERS = 200;
/** After the first fix arrives, how long to keep waiting for a better one. */
const REFINE_WINDOW_MS = 10_000;
/** Safety net for browsers that never answer. Long, because it also covers
 *  the time the vendor spends reading the permission prompt. */
const WATCHDOG_MS = 60_000;

export interface DeviceLocation {
  lat: number;
  lng: number;
  /** Radius in metres, rounded. */
  accuracy: number;
}

/** Error whose message is safe to show to the vendor. */
export class LocationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocationError";
  }
}

/**
 * Asks for location permission (the browser shows its own prompt) and resolves
 * with the best GPS fix available. Call it from a click handler.
 */
export function captureDeviceLocation(
  signal?: AbortSignal,
): Promise<DeviceLocation> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      reject(
        new LocationError(
          "This browser can't share your location. Open this page on your phone and try again.",
        ),
      );
      return;
    }

    let best: DeviceLocation | null = null;
    let settled = false;
    let watchId: number | undefined;
    let refineTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanUp = () => {
      settled = true;
      if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
      clearTimeout(refineTimer);
      clearTimeout(watchdog);
      signal?.removeEventListener("abort", onAbort);
    };

    const fail = (message: string) => {
      if (settled) return;
      cleanUp();
      reject(new LocationError(message));
    };

    const finish = () => {
      if (settled) return;
      if (!best) {
        fail(
          "We couldn't get your location. Check that location is turned on for this device, then try again.",
        );
        return;
      }
      if (best.accuracy > MAX_ACCURACY_METERS) {
        fail(
          "Your location isn't precise enough. Use your phone, turn on GPS and precise location, move near a window or outdoors, then try again.",
        );
        return;
      }
      cleanUp();
      resolve(best);
    };

    const onAbort = () => fail("Location request cancelled.");

    const watchdog = setTimeout(finish, WATCHDOG_MS);
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort);

    watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (settled) return;
        const accuracy = Math.round(coords.accuracy);
        if (!best || accuracy < best.accuracy) {
          best = { lat: coords.latitude, lng: coords.longitude, accuracy };
        }
        if (best.accuracy <= GOOD_ACCURACY_METERS) {
          finish();
        } else if (refineTimer === undefined) {
          refineTimer = setTimeout(finish, REFINE_WINDOW_MS);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          fail(
            "Location access is blocked. Allow location for this site in your browser settings (and for the browser in your phone settings), then try again.",
          );
        } else {
          // Timeout / unavailable: use the best fix so far, if there is one.
          finish();
        }
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
    // A callback may already have settled this before watchId was assigned.
    if (settled) navigator.geolocation.clearWatch(watchId);
  });
}