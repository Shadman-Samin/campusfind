import { places } from "../network/places";
import { beaconZoneFor, zonesForPlace } from "../network/zones";

export type PublicMapLocation = {
  lat: number;
  lng: number;
  precision: "exact" | "approximate";
  radiusMeters: number;
  source: "report" | "zone" | "venue";
};

type MapLocatedItem = {
  mapLatitude?: number | null;
  mapLongitude?: number | null;
  mapPrecision?: string | null;
  mapRadiusMeters?: number | null;
  mapLocationHidden?: boolean | null;
  zone: string;
  publicSubplace?: string | null;
};

const venueAliases: Record<string, string> = {
  "farmgate": "metro-farmgate", "farmgate metro": "metro-farmgate", "farmgate metro station": "metro-farmgate",
  "agargaon": "metro-agargaon", "agargaon metro": "metro-agargaon", "agargaon metro station": "metro-agargaon",
  "uttara center": "metro-uttara-center", "uttara center metro area": "metro-uttara-center",
  "bashundhara city": "bashundhara", "dhaka medical college hospital": "hospital",
  "diu": "diu", "daffodil international university": "diu", "daffodil smart city": "diu", "ab4": "diu",
};

// Only explicit map coordinates and identified source-backed places are eligible.
// Three.js x/z scene positions are intentionally never consulted here.
const zonePoints: Record<string, { lat: number; lng: number; aliases: string[] }> = {
  "diu-cafeteria": { lat: 23.87512, lng: 90.32146, aliases: ["diu cafeteria", "cafeteria"] },
  "basketball-ground": { lat: 23.87554, lng: 90.3211, aliases: ["basketball ground", "basketball"] },
  "ab4-knowledge-tower": { lat: 23.8768, lng: 90.31998, aliases: ["knowledge tower", "knowledge tower / ab-4", "ab4-knowledge-tower"] },
};

const areaCenter: Record<string, { lat: number; lng: number }> = {
  "metro-farmgate": { lat: 23.758, lng: 90.390 },
  "metro-agargaon": { lat: 23.779, lng: 90.380 },
  "metro-uttara-center": { lat: 23.875, lng: 90.398 },
  bashundhara: { lat: 23.751, lng: 90.390 },
  hospital: { lat: 23.726, lng: 90.397 },
  diu: { lat: 23.8768, lng: 90.31998 },
};

function norm(value: string) { return value.trim().toLocaleLowerCase().replace(/\s+/g, " "); }

export function publicMapLocation(item: MapLocatedItem): PublicMapLocation | null {
  if (item.mapLocationHidden) return null;
  if (Number.isFinite(item.mapLatitude) && Number.isFinite(item.mapLongitude) && (item.mapPrecision === "exact" || item.mapPrecision === "approximate")) {
    return { lat: Number(item.mapLatitude), lng: Number(item.mapLongitude), precision: item.mapPrecision, radiusMeters: item.mapPrecision === "exact" ? 0 : Number(item.mapRadiusMeters || 100), source: "report" };
  }
  const full = norm(item.zone);
  const standaloneZone = Object.values(zonePoints).find(point => point.aliases.some(alias => norm(alias) === full));
  if (standaloneZone) return { lat: standaloneZone.lat, lng: standaloneZone.lng, precision: "approximate", radiusMeters: 100, source: "zone" };
  const [parent, ...areaParts] = full.split("·");
  const placeId = venueAliases[parent.trim()];
  if (!placeId) return null;
  const area = areaParts.join("·").trim();
  const supported = zonesForPlace(placeId);
  const knownZone = supported.find(zone => [norm(zone.name), norm(zone.id)].includes(area))
    || (placeId === "diu" ? beaconZoneFor(area) && supported.find(zone => zone.id === beaconZoneFor(area)) : undefined);
  const point = knownZone ? zonePoints[knownZone.id] : undefined;
  if (point) return { lat: point.lat, lng: point.lng, precision: "approximate", radiusMeters: 100, source: "zone" };
  const center = areaCenter[placeId];
  if (!center) return null;
  return { ...center, precision: "approximate", radiusMeters: 500, source: "venue" };
}

export function distanceMeters(a: Pick<PublicMapLocation, "lat" | "lng">, b: Pick<PublicMapLocation, "lat" | "lng">): number {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(b.lat - a.lat), dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function validPlaceCoordinates() {
  return new Map(places.filter(place => Number.isFinite(place.lat) && Number.isFinite(place.lng)).map(place => [place.id, { lat: place.lat!, lng: place.lng! }]));
}
