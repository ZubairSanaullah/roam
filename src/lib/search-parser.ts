import type { StayCategory, StaySort } from "@/data/stays";
import { CATEGORY_TO_SANITY, type SanityCategory } from "@/lib/sanity";

export const FILTER_STANCES = ["wanted", "avoided", "not_mentioned"] as const;
export type FilterStance = (typeof FILTER_STANCES)[number];

export const STAY_TYPE_OPTIONS = ["cabins", "beach", "city", "villas"] as const;
export type StayTypeOption = (typeof STAY_TYPE_OPTIONS)[number];

export const STAY_AMENITY_OPTIONS = [
  "hot-tub",
  "dedicated-workspace",
  "free-parking",
  "fast-wifi",
  "fireplace",
  "firepit",
  "wood-stove",
  "pool",
  "infinity-pool",
  "beachfront",
  "chef-kitchen",
  "forest-trail",
  "city-skyline",
  "ev-charger",
  "patio-deck",
] as const;
export type StayAmenityOption = (typeof STAY_AMENITY_OPTIONS)[number];

export const AMENITY_DESCRIPTIONS: Record<StayAmenityOption, string> = {
  "hot-tub": "Hot tub, jacuzzi, or spa tub",
  "dedicated-workspace": "Dedicated workspace, desk, or remote work setup",
  "free-parking": "Free on-site parking, driveway, or garage",
  "fast-wifi": "Fast Wi-Fi or fiber internet",
  fireplace: "Indoor fireplace",
  firepit: "Outdoor firepit",
  "wood-stove": "Wood-burning stove",
  pool: "Swimming pool",
  "infinity-pool": "Infinity pool",
  beachfront: "Direct beachfront access",
  "chef-kitchen": "Chef kitchen or gourmet kitchen",
  "forest-trail": "Direct access to forest trails or hiking paths",
  "city-skyline": "City skyline view",
  "ev-charger": "Electric vehicle (EV) charger",
  "patio-deck": "Patio, deck, or outdoor terrace",
};

export const STAY_VIBE_OPTIONS = [
  "quiet",
  "secluded",
  "cozy",
  "modern",
  "romantic",
  "luxury",
  "rustic",
  "family_friendly",
  "lively",
] as const;
export type StayVibeOption = (typeof STAY_VIBE_OPTIONS)[number];

export const VIBE_SEMANTIC_TERMS: Record<StayVibeOption, string> = {
  quiet: "quiet peaceful calm tranquil",
  secluded: "secluded private tucked away remote",
  cozy: "cozy warm intimate",
  modern: "modern contemporary architectural sleek",
  romantic: "romantic intimate couples getaway",
  luxury: "luxury upscale designer high-end",
  rustic: "rustic timber woodsy cabin charm",
  family_friendly: "family friendly spacious yard kids",
  lively: "lively vibrant walkable downtown nightlife",
};

export const NUMBER_MEANING_OPTIONS = [
  "max_price_per_night",
  "min_price_per_night",
  "exact_price_per_night",
  "min_guests",
  "min_bedrooms",
  "min_beds",
  "min_bathrooms",
  "not_a_filter",
] as const;
export type NumberMeaningOption = (typeof NUMBER_MEANING_OPTIONS)[number];

export interface SearchRequestPayload {
  query?: string;
  category?: StayCategory;
  underThreeHundred?: boolean;
  maxPrice?: number | null;
  minGuests?: number | null;
  petFriendlyOnly?: boolean;
  hotTubOnly?: boolean;
  quietOnly?: boolean;
  sort?: StaySort;
}

export interface PlaceCandidate {
  key: string;
  label: string;
  queryValue: string;
}

export interface NumericCandidate {
  id: string;
  value: number;
  raw: string;
  snippet: string;
}

export interface OpenAISearchClassification {
  pets: FilterStance;
  type: Record<StayTypeOption, FilterStance>;
  amenities: Record<StayAmenityOption, FilterStance>;
  vibe: Record<StayVibeOption, FilterStance>;
  numberMeanings: { id: string; meaning: NumberMeaningOption }[];
  places: { key: string; stance: FilterStance }[];
}

export interface DeterministicSearchHints {
  parsedMaxPrice: number | null;
  parsedMinGuests: number | null;
  placeCandidates: PlaceCandidate[];
  numericCandidates: NumericCandidate[];
  categoryHint: SanityCategory | null;
  petFriendlyHint: boolean;
  amenityHints: StayAmenityOption[];
  hasPoolHint: boolean;
  wantsQuietHint: boolean;
}

const REGION_ALIASES: Record<string, { label: string; code: string }> = {
  california: { label: "California", code: "CA" },
  "new york": { label: "New York", code: "NY" },
  "british columbia": { label: "British Columbia", code: "BC" },
  colorado: { label: "Colorado", code: "CO" },
  oregon: { label: "Oregon", code: "OR" },
  wyoming: { label: "Wyoming", code: "WY" },
  arizona: { label: "Arizona", code: "AZ" },
  "north carolina": { label: "North Carolina", code: "NC" },
  hawaii: { label: "Hawaii", code: "HI" },
  washington: { label: "Washington", code: "WA" },
  texas: { label: "Texas", code: "TX" },
  illinois: { label: "Illinois", code: "IL" },
  massachusetts: { label: "Massachusetts", code: "MA" },
};

const KNOWN_CITIES = [
  "Lake Arrowhead",
  "Whistler",
  "Malibu",
  "Big Bear",
  "Carmel",
  "New York",
  "Aspen",
  "Palm Springs",
  "South Lake Tahoe",
  "Hood River",
  "Wilson",
  "Sedona",
  "Asheville",
  "Big Sur",
  "Santa Barbara",
  "Cannon Beach",
  "Hanalei",
  "Duck",
  "Laguna Beach",
  "Seattle",
  "Portland",
  "Austin",
  "San Francisco",
  "Chicago",
  "Boston",
  "St. Helena",
  "Scottsdale",
  "Healdsburg",
  "Wailea",
] as const;

export function parseMaxPrice(query: string): number | null {
  const normalized = query.toLowerCase();
  const match =
    normalized.match(/(?:under|below|less than|max(?:imum)?|up to|<=?)\s*\$?\s*(\d{2,5})\b/) ??
    normalized.match(/\$\s*(\d{2,5})\s*(?:or less|max|maximum|and under|under)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function parseMinGuests(query: string): number | null {
  const normalized = query.toLowerCase();
  const match =
    normalized.match(/\b(?:for|sleeps|fits|party of)\s+(\d{1,2})\b(?:\s*(?:guests?|people|adults?))?/) ??
    normalized.match(/\b(\d{1,2})\s*(?:guests?|people)\b/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

export function extractNumericCandidates(query: string): NumericCandidate[] {
  const candidates: NumericCandidate[] = [];
  const regex = /\$?\b(\d+(?:,\d{3})*(?:\.\d+)?)\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(query)) !== null) {
    const raw = match[0];
    const numericString = match[1].replace(/,/g, "");
    const value = Number(numericString);
    if (!Number.isFinite(value) || value <= 0) {
      continue;
    }
    const start = Math.max(0, match.index - 20);
    const end = Math.min(query.length, match.index + raw.length + 20);
    const snippet = query.slice(start, end).trim();

    candidates.push({
      id: `n${candidates.length}`,
      value,
      raw,
      snippet,
    });
  }

  return candidates;
}

export function extractPlaceCandidates(query: string): PlaceCandidate[] {
  const normalized = query.toLowerCase();
  const candidates: PlaceCandidate[] = [];
  const seen = new Set<string>();

  const addCandidate = (key: string, label: string, queryValue: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ key, label, queryValue });
  };

  for (const city of KNOWN_CITIES) {
    if (normalized.includes(city.toLowerCase())) {
      addCandidate(`city_${city.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, city, city);
    }
  }

  for (const [name, info] of Object.entries(REGION_ALIASES)) {
    if (normalized.includes(name)) {
      addCandidate(`region_${info.code.toLowerCase()}`, info.label, info.code);
    }
  }

  const codeMatches = query.match(/\b(CA|BC|NY|CO|OR|WY|AZ|NC|HI|WA|TX|IL|MA)\b/g);
  for (const code of codeMatches ?? []) {
    addCandidate(`region_${code.toLowerCase()}`, code, code);
  }

  const inPlaceRegex =
    /\b(?:in|near|around|outside|except|excluding)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g;
  let inPlaceMatch: RegExpExecArray | null;
  while ((inPlaceMatch = inPlaceRegex.exec(query)) !== null) {
    const rawPlace = inPlaceMatch[1].trim();
    const alias = REGION_ALIASES[rawPlace.toLowerCase()];
    if (alias) {
      addCandidate(`region_${alias.code.toLowerCase()}`, alias.label, alias.code);
    } else if (rawPlace.length >= 3) {
      addCandidate(
        `phrase_${rawPlace.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        rawPlace,
        rawPlace,
      );
    }
  }

  return candidates;
}

export function parseDeterministicHints(query: string): DeterministicSearchHints {
  const normalized = query.toLowerCase();

  let categoryHint: SanityCategory | null = null;
  if (/\b(cabin|cabins|a-frame|chalet)\b/.test(normalized)) {
    categoryHint = "cabins";
  } else if (/\b(villa|villas)\b/.test(normalized)) {
    categoryHint = "villas";
  } else if (/\b(beach|coastal|oceanfront|seaside)\b/.test(normalized)) {
    categoryHint = "beach";
  } else if (/\b(city|loft|downtown|urban|apartment|studio)\b/.test(normalized)) {
    categoryHint = "city";
  }

  const petFriendlyHint = /\b(pet|pets|dog|dogs|pet-friendly|pet friendly)\b/.test(normalized);
  const amenityHints: StayAmenityOption[] = [];
  if (/\b(hot tub|hottub|jacuzzi|spa)\b/.test(normalized)) amenityHints.push("hot-tub");
  if (/\b(fireplace)\b/.test(normalized)) amenityHints.push("fireplace");
  if (/\b(beachfront)\b/.test(normalized)) amenityHints.push("beachfront");
  if (/\b(workspace|remote work|desk|office)\b/.test(normalized)) {
    amenityHints.push("dedicated-workspace");
  }
  if (/\b(parking|driveway|garage)\b/.test(normalized)) amenityHints.push("free-parking");

  const hasPoolHint = /\b(pool|infinity pool|swim)\b/.test(normalized);
  const wantsQuietHint = /\b(quiet|peaceful|secluded|private|serene|calm|tranquil)\b/.test(
    normalized,
  );

  return {
    parsedMaxPrice: parseMaxPrice(query),
    parsedMinGuests: parseMinGuests(query),
    placeCandidates: extractPlaceCandidates(query),
    numericCandidates: extractNumericCandidates(query),
    categoryHint,
    petFriendlyHint,
    amenityHints,
    hasPoolHint,
    wantsQuietHint,
  };
}

export interface ResolvedSearchConstraints {
  wantedTypes: StayTypeOption[];
  avoidedTypes: StayTypeOption[];
  petsStance: FilterStance;
  wantedAmenities: StayAmenityOption[];
  avoidedAmenities: StayAmenityOption[];
  wantedVibes: StayVibeOption[];
  avoidedVibes: StayVibeOption[];
  maxPrice: number | null;
  minPrice: number | null;
  exactPrice: number | null;
  minGuests: number | null;
  minBedrooms: number | null;
  minBeds: number | null;
  minBathrooms: number | null;
  wantedPlaces: string[];
  avoidedPlaces: string[];
  semanticQuery: string | null;
  sort: StaySort;
}

export function mergeConstraints(
  payload: SearchRequestPayload,
  hints: DeterministicSearchHints,
  classification?: OpenAISearchClassification,
): ResolvedSearchConstraints {
  const uiCategory =
    payload.category && payload.category !== "All Stays"
      ? CATEGORY_TO_SANITY[payload.category]
      : null;

  let wantedTypes: StayTypeOption[] = [];
  let avoidedTypes: StayTypeOption[] = [];

  if (uiCategory) {
    wantedTypes = [uiCategory];
  } else if (classification) {
    wantedTypes = STAY_TYPE_OPTIONS.filter((opt) => classification.type[opt] === "wanted");
    avoidedTypes = STAY_TYPE_OPTIONS.filter((opt) => classification.type[opt] === "avoided");
  } else if (hints.categoryHint) {
    wantedTypes = [hints.categoryHint];
  }
  avoidedTypes = avoidedTypes.filter((opt) => !wantedTypes.includes(opt));

  let petsStance: FilterStance = "not_mentioned";
  if (payload.petFriendlyOnly) {
    petsStance = "wanted";
  } else if (classification) {
    petsStance = classification.pets;
  } else if (hints.petFriendlyHint) {
    petsStance = "wanted";
  }

  const wantedAmenitySet = new Set<StayAmenityOption>();
  const avoidedAmenitySet = new Set<StayAmenityOption>();

  if (classification) {
    for (const slug of STAY_AMENITY_OPTIONS) {
      const stance = classification.amenities[slug];
      if (stance === "wanted") wantedAmenitySet.add(slug);
      else if (stance === "avoided") avoidedAmenitySet.add(slug);
    }
  } else {
    for (const slug of hints.amenityHints) {
      wantedAmenitySet.add(slug);
    }
    if (hints.hasPoolHint) {
      wantedAmenitySet.add("pool");
    }
  }

  if (payload.hotTubOnly) {
    wantedAmenitySet.add("hot-tub");
    avoidedAmenitySet.delete("hot-tub");
  }
  for (const wanted of wantedAmenitySet) {
    avoidedAmenitySet.delete(wanted);
  }

  const wantedVibeSet = new Set<StayVibeOption>();
  const avoidedVibeSet = new Set<StayVibeOption>();

  if (classification) {
    for (const vibe of STAY_VIBE_OPTIONS) {
      const stance = classification.vibe[vibe];
      if (stance === "wanted") wantedVibeSet.add(vibe);
      else if (stance === "avoided") avoidedVibeSet.add(vibe);
    }
  } else if (hints.wantsQuietHint) {
    wantedVibeSet.add("quiet");
  }

  if (payload.quietOnly) {
    wantedVibeSet.add("quiet");
    avoidedVibeSet.delete("quiet");
  }
  for (const wanted of wantedVibeSet) {
    avoidedVibeSet.delete(wanted);
  }

  const maxPriceValues: number[] = [];
  const minPriceValues: number[] = [];
  let exactPrice: number | null = null;
  const minGuestsValues: number[] = [];
  const minBedroomValues: number[] = [];
  const minBedValues: number[] = [];
  const minBathroomValues: number[] = [];

  if (payload.underThreeHundred) {
    maxPriceValues.push(299);
  }
  if (typeof payload.maxPrice === "number" && payload.maxPrice > 0) {
    maxPriceValues.push(payload.maxPrice);
  }
  if (typeof payload.minGuests === "number" && payload.minGuests >= 1) {
    minGuestsValues.push(payload.minGuests);
  }

  if (classification) {
    const candidateById = new Map(hints.numericCandidates.map((c) => [c.id, c]));
    for (const item of classification.numberMeanings) {
      const candidate = candidateById.get(item.id);
      if (!candidate) continue;
      switch (item.meaning) {
        case "max_price_per_night":
          maxPriceValues.push(candidate.value);
          break;
        case "min_price_per_night":
          minPriceValues.push(candidate.value);
          break;
        case "exact_price_per_night":
          exactPrice = candidate.value;
          break;
        case "min_guests":
          minGuestsValues.push(candidate.value);
          break;
        case "min_bedrooms":
          minBedroomValues.push(candidate.value);
          break;
        case "min_beds":
          minBedValues.push(candidate.value);
          break;
        case "min_bathrooms":
          minBathroomValues.push(candidate.value);
          break;
        case "not_a_filter":
          break;
      }
    }
  } else {
    if (hints.parsedMaxPrice !== null) maxPriceValues.push(hints.parsedMaxPrice);
    if (hints.parsedMinGuests !== null) minGuestsValues.push(hints.parsedMinGuests);
  }

  const maxPrice = maxPriceValues.length > 0 ? Math.min(...maxPriceValues) : null;
  const minPrice = minPriceValues.length > 0 ? Math.max(...minPriceValues) : null;
  const minGuests = minGuestsValues.length > 0 ? Math.max(...minGuestsValues) : null;
  const minBedrooms = minBedroomValues.length > 0 ? Math.max(...minBedroomValues) : null;
  const minBeds = minBedValues.length > 0 ? Math.max(...minBedValues) : null;
  const minBathrooms = minBathroomValues.length > 0 ? Math.max(...minBathroomValues) : null;

  const wantedPlacesSet = new Set<string>();
  const avoidedPlacesSet = new Set<string>();

  if (classification) {
    const placeByKey = new Map(hints.placeCandidates.map((p) => [p.key, p]));
    for (const item of classification.places) {
      const candidate = placeByKey.get(item.key);
      if (!candidate) continue;
      if (item.stance === "wanted") wantedPlacesSet.add(candidate.queryValue);
      else if (item.stance === "avoided") avoidedPlacesSet.add(candidate.queryValue);
    }
  } else if (hints.placeCandidates.length > 0) {
    wantedPlacesSet.add(hints.placeCandidates[0].queryValue);
  }

  for (const place of wantedPlacesSet) {
    avoidedPlacesSet.delete(place);
  }

  const trimmedQuery = payload.query?.trim() ?? "";
  const vibeTerms = Array.from(wantedVibeSet).map((v) => VIBE_SEMANTIC_TERMS[v]);
  const semanticParts = [trimmedQuery, ...vibeTerms].filter(Boolean);
  const semanticQuery = semanticParts.length > 0 ? semanticParts.join(" ") : null;

  return {
    wantedTypes,
    avoidedTypes,
    petsStance,
    wantedAmenities: Array.from(wantedAmenitySet),
    avoidedAmenities: Array.from(avoidedAmenitySet),
    wantedVibes: Array.from(wantedVibeSet),
    avoidedVibes: Array.from(avoidedVibeSet),
    maxPrice,
    minPrice,
    exactPrice,
    minGuests,
    minBedrooms,
    minBeds,
    minBathrooms,
    wantedPlaces: Array.from(wantedPlacesSet),
    avoidedPlaces: Array.from(avoidedPlacesSet),
    semanticQuery,
    sort: payload.sort ?? "recommended",
  };
}

function groqString(value: string): string {
  return JSON.stringify(value);
}

function placeMatchExpr(placeLiteral: string): string {
  return `(location.city match ${placeLiteral} || location.region match ${placeLiteral} || location.display match ${placeLiteral} || location.country match ${placeLiteral})`;
}

export function buildSanitySearchQuery(constraints: ResolvedSearchConstraints): {
  groq: string;
  usesEmbeddings: boolean;
} {
  const filters: string[] = ['_type == "stay"', '!(_id in path("drafts.**"))'];

  if (constraints.wantedTypes.length === 1) {
    filters.push(`category == ${groqString(constraints.wantedTypes[0])}`);
  } else if (constraints.wantedTypes.length > 1) {
    const list = constraints.wantedTypes.map(groqString).join(", ");
    filters.push(`category in [${list}]`);
  }

  if (constraints.avoidedTypes.length === 1) {
    filters.push(`category != ${groqString(constraints.avoidedTypes[0])}`);
  } else if (constraints.avoidedTypes.length > 1) {
    const list = constraints.avoidedTypes.map(groqString).join(", ");
    filters.push(`!(category in [${list}])`);
  }

  if (constraints.maxPrice !== null && Number.isFinite(constraints.maxPrice)) {
    filters.push(`pricePerNight <= ${constraints.maxPrice}`);
  }
  if (constraints.minPrice !== null && Number.isFinite(constraints.minPrice)) {
    filters.push(`pricePerNight >= ${constraints.minPrice}`);
  }
  if (constraints.exactPrice !== null && Number.isFinite(constraints.exactPrice)) {
    filters.push(`pricePerNight == ${constraints.exactPrice}`);
  }

  if (constraints.minGuests !== null && Number.isFinite(constraints.minGuests)) {
    filters.push(`maxGuests >= ${constraints.minGuests}`);
  }
  if (constraints.minBedrooms !== null && Number.isFinite(constraints.minBedrooms)) {
    filters.push(`bedrooms >= ${constraints.minBedrooms}`);
  }
  if (constraints.minBeds !== null && Number.isFinite(constraints.minBeds)) {
    filters.push(`beds >= ${constraints.minBeds}`);
  }
  if (constraints.minBathrooms !== null && Number.isFinite(constraints.minBathrooms)) {
    filters.push(`bathrooms >= ${constraints.minBathrooms}`);
  }

  if (constraints.petsStance === "wanted") {
    filters.push("petFriendly == true");
  } else if (constraints.petsStance === "avoided") {
    filters.push("petFriendly != true");
  }

  const wantsInfinityPool = constraints.wantedAmenities.includes("infinity-pool");
  const avoidsInfinityPool = constraints.avoidedAmenities.includes("infinity-pool");
  const avoidsPool = constraints.avoidedAmenities.includes("pool");

  for (const slug of constraints.wantedAmenities) {
    if (slug === "pool" && !wantsInfinityPool && !avoidsInfinityPool) {
      filters.push('("pool" in amenities || "infinity-pool" in amenities)');
    } else {
      filters.push(`${groqString(slug)} in amenities`);
    }
  }

  for (const slug of constraints.avoidedAmenities) {
    if (slug === "pool" && !wantsInfinityPool) {
      filters.push('!("pool" in amenities) && !("infinity-pool" in amenities)');
    } else if (!(slug === "infinity-pool" && avoidsPool && !wantsInfinityPool)) {
      filters.push(`!(${groqString(slug)} in amenities)`);
    }
  }

  if (constraints.wantedPlaces.length === 1) {
    filters.push(placeMatchExpr(groqString(constraints.wantedPlaces[0])));
  } else if (constraints.wantedPlaces.length > 1) {
    const anyWanted = constraints.wantedPlaces
      .map((place) => placeMatchExpr(groqString(place)))
      .join(" || ");
    filters.push(`(${anyWanted})`);
  }

  for (const place of constraints.avoidedPlaces) {
    filters.push(`!${placeMatchExpr(groqString(place))}`);
  }

  const filterExpr = filters.join(" && ");
  const usesEmbeddings =
    constraints.sort === "recommended" && Boolean(constraints.semanticQuery);

  let pipeline = `*[${filterExpr}]`;
  if (usesEmbeddings && constraints.semanticQuery) {
    pipeline += ` | score(text::semanticSimilarity(${groqString(constraints.semanticQuery)})) | order(_score desc, rating desc, reviewCount desc, title asc)`;
  } else if (constraints.sort === "price_asc") {
    pipeline += " | order(pricePerNight asc, rating desc, title asc)";
  } else {
    pipeline += " | order(rating desc, reviewCount desc, title asc)";
  }

  const projection = `{
    _id,
    "slug": slug.current,
    title,
    "location": location.display,
    category,
    rating,
    reviewCount,
    pricePerNight,
    petFriendly,
    amenities,
    tagline,
    "imageUrl": images[0].asset->url
  }`;

  return {
    groq: `${pipeline} ${projection}`,
    usesEmbeddings,
  };
}
