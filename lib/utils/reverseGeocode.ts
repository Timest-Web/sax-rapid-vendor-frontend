/**
 * Turns the device's coordinates into an area, city and state.
 *
 * Uses BigDataCloud's free client-side API: no key, account or card. Its fair
 * use rules: call it from the browser only (never from a server or API route)
 * and only with the device's current location, not stored coordinates.
 * https://www.bigdatacloud.com/docs/api/free-reverse-geocode-to-city-api
 */
const ENDPOINT = "https://api.bigdatacloud.net/data/reverse-geocode-client";
const TIMEOUT_MS = 15_000;

export interface ReverseGeocodedAddress {
  /** Area-level address, e.g. "Allen, Ikeja, Lagos, Nigeria". No street. */
  address: string;
  city: string;
  state: string;
  /** ISO 3166-1 alpha-2, e.g. "NG". Empty if unknown. */
  countryCode: string;
}

interface BigDataCloudResponse {
  locality?: string;
  city?: string;
  principalSubdivision?: string;
  countryName?: string;
  countryCode?: string;
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodedAddress> {
  const query = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    localityLanguage: "en",
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let data: BigDataCloudResponse;
  try {
    const res = await fetch(`${ENDPOINT}?${query}`, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Address lookup returned HTTP ${res.status}`);
    data = (await res.json()) as BigDataCloudResponse;
  } finally {
    clearTimeout(timer);
  }

  const countryCode = data.countryCode?.toUpperCase() ?? "";
  const subdivision = data.principalSubdivision?.trim() ?? "";
  // "Lagos State" -> "Lagos". Nigeria only: South Africa has a "Free State".
  const state =
    countryCode === "NG" ? subdivision.replace(/ State$/i, "") : subdivision;
  const locality = data.locality?.trim() ?? "";
  const city = data.city?.trim() || locality || state;

  // Join the parts, skipping blanks and repeats such as "Lagos, Lagos".
  const parts = [locality, city, state, data.countryName?.trim() ?? ""];
  const address = [...new Set(parts.filter(Boolean))].join(", ");

  return { address, city, state, countryCode };
}