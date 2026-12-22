/** Turns coordinates into an address with the Google Maps JavaScript Geocoder. */

// Use the same key variable that GoogleAddressAutocomplete uses.
const MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

export interface ReverseGeocodedAddress {
  address: string;
  city: string;
  state: string;
  /** ISO 3166-1 alpha-2, e.g. "NG". Empty if unknown. */
  countryCode: string;
}

interface AddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}
interface GeocoderResult {
  formatted_address: string;
  types: string[];
  address_components: AddressComponent[];
}
interface GeocoderLibrary {
  Geocoder: new () => {
    geocode(request: {
      location: { lat: number; lng: number };
    }): Promise<{ results: GeocoderResult[] }>;
  };
}
interface MapsWindow {
  google?: {
    maps?: Partial<GeocoderLibrary> & {
      importLibrary?: (name: string) => Promise<unknown>;
    };
  };
  __onboardingMapsReady?: () => void;
}

const mapsWindow = () => window as unknown as MapsWindow;

let scriptPromise: Promise<void> | null = null;

function loadMapsScript(): Promise<void> {
  if (mapsWindow().google?.maps) return Promise.resolve();
  if (!MAPS_API_KEY) {
    return Promise.reject(new Error("Google Maps API key is not configured"));
  }
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    mapsWindow().__onboardingMapsReady = () => resolve();
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_API_KEY)}&loading=async&callback=__onboardingMapsReady`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      scriptPromise = null; // let the next attempt retry
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

async function getGeocoder() {
  await loadMapsScript();
  const maps = mapsWindow().google?.maps;
  if (maps?.importLibrary) {
    const lib = (await maps.importLibrary("geocoding")) as GeocoderLibrary;
    return new lib.Geocoder();
  }
  if (maps?.Geocoder) return new maps.Geocoder();
  throw new Error("Google Maps Geocoder is unavailable");
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodedAddress> {
  const geocoder = await getGeocoder();
  const { results } = await geocoder.geocode({ location: { lat, lng } });

  // Results run from most to least specific, so the first match wins.
  const components = results.flatMap((r) => r.address_components);
  const find = (...types: string[]) => {
    for (const type of types) {
      const match = components.find((c) => c.types.includes(type));
      if (match) return match;
    }
    return undefined;
  };

  // Prefer a street address over a bare plus code such as "JC2X+8Q Ikeja".
  const best =
    results.find((r) => !r.types.includes("plus_code")) ?? results[0];
  const state = find("administrative_area_level_1")?.long_name ?? "";

  return {
    address: best?.formatted_address ?? "",
    city:
      find(
        "locality",
        "postal_town",
        "sublocality",
        "administrative_area_level_2",
      )?.long_name ?? state,
    state,
    countryCode: find("country")?.short_name ?? "",
  };
}