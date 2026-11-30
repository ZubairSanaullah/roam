import type { StayCategory, StaySort } from "@/data/stays";
import { CATEGORY_TO_SANITY, type SanityCategory } from "@/lib/sanity";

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

export interface DeterministicSearchHints {
  parsedMaxPrice: number | null;
  parsedMinGuests: number | null;
  placeCandidates: PlaceCandidate[];
  categoryHint: SanityCategory | null;
  petFriendlyHint: boolean;
  amenityHints: string[];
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

  const inPlaceMatch = query.match(/\b(?:in|near|around)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (inPlaceMatch) {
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
  const amenityHints: string[] = [];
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
    categoryHint,
    petFriendlyHint,
    amenityHints,
    hasPoolHint,
    wantsQuietHint,
  };
}

export interface ResolvedSearchConstraints {
  category: SanityCategory | null;
  maxPrice: number | null;
  minGuests: number | null;
  petFriendly: boolean;
  requiredAmenities: string[];
  requiresPool: boolean;
  place: string | null;
  semanticQuery: string | null;
  sort: StaySort;
}

export function mergeConstraints(
  payload: SearchRequestPayload,
  hints: DeterministicSearchHints,
  overrides?: {
    jevCategory?: SanityCategory | null;
    jevPets?: boolean;
    jevAmenities?: string[];
    jevRequiresPool?: boolean;
    jevPlace?: string | null;
    jevWantsQuiet?: boolean;
  },
): ResolvedSearchConstraints {
  const uiCategory =
    payload.category && payload.category !== "All Stays"
      ? CATEGORY_TO_SANITY[payload.category]
      : null;

  const category = uiCategory ?? overrides?.jevCategory ?? hints.categoryHint ?? null;

  const priceCandidates = [
    payload.underThreeHundred ? 299 : null,
    typeof payload.maxPrice === "number" && payload.maxPrice > 0 ? payload.maxPrice : null,
    hints.parsedMaxPrice,
  ].filter((v): v is number => v !== null);
  const maxPrice = priceCandidates.length > 0 ? Math.min(...priceCandidates) : null;

  const guestCandidates = [
    typeof payload.minGuests === "number" && payload.minGuests >= 1 ? payload.minGuests : null,
    hints.parsedMinGuests,
  ].filter((v): v is number => v !== null);
  const minGuests = guestCandidates.length > 0 ? Math.max(...guestCandidates) : null;

  const petFriendly = Boolean(
    payload.petFriendlyOnly || overrides?.jevPets || hints.petFriendlyHint,
  );

  const amenitySet = new Set<string>([
    ...hints.amenityHints,
    ...(overrides?.jevAmenities ?? []),
  ]);
  if (payload.hotTubOnly) {
    amenitySet.add("hot-tub");
  }

  const requiresPool = Boolean(overrides?.jevRequiresPool || hints.hasPoolHint);

  const place =
    overrides?.jevPlace ??
    (hints.placeCandidates.length === 1 ? hints.placeCandidates[0].queryValue : null) ??
    hints.placeCandidates[0]?.queryValue ??
    null;

  const trimmedQuery = payload.query?.trim() ?? "";
  const quietSuffix =
    payload.quietOnly || overrides?.jevWantsQuiet || hints.wantsQuietHint
      ? "quiet peaceful secluded"
      : "";
  const semanticParts = [trimmedQuery, quietSuffix].filter(Boolean);
  const semanticQuery = semanticParts.length > 0 ? semanticParts.join(" ") : null;

  return {
    category,
    maxPrice,
    minGuests,
    petFriendly,
    requiredAmenities: Array.from(amenitySet),
    requiresPool,
    place,
    semanticQuery,
    sort: payload.sort ?? "recommended",
  };
}

export function buildSanitySearchQuery(constraints: ResolvedSearchConstraints): {
  groq: string;
  params: Record<string, string | number | boolean>;
  usesEmbeddings: boolean;
} {
  const filters: string[] = ['_type == "stay"', '!(_id in path("drafts.**"))'];
  const params: Record<string, string | number | boolean> = {};

  if (constraints.category) {
    filters.push("category == $category");
    params.category = constraints.category;
  }

  if (constraints.maxPrice !== null) {
    filters.push("pricePerNight <= $maxPrice");
    params.maxPrice = constraints.maxPrice;
  }

  if (constraints.minGuests !== null) {
    filters.push("maxGuests >= $minGuests");
    params.minGuests = constraints.minGuests;
  }

  if (constraints.petFriendly) {
    filters.push("petFriendly == true");
  }

  if (constraints.requiresPool) {
    filters.push('("pool" in amenities || "infinity-pool" in amenities)');
  }

  constraints.requiredAmenities.forEach((slug, index) => {
    const paramKey = `amenity${index}`;
    filters.push(`$${paramKey} in amenities`);
    params[paramKey] = slug;
  });

  if (constraints.place) {
    filters.push(
      "(location.city match $place || location.region match $place || location.display match $place || location.country match $place)",
    );
    params.place = constraints.place;
  }

  const filterExpr = filters.join(" && ");
  const usesEmbeddings =
    constraints.sort === "recommended" && Boolean(constraints.semanticQuery);

  let pipeline = `*[${filterExpr}]`;
  if (usesEmbeddings && constraints.semanticQuery) {
    params.semanticQuery = constraints.semanticQuery;
    pipeline += ` | score(text::semanticSimilarity($semanticQuery)) | order(_score desc, rating desc, reviewCount desc, title asc)`;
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
    params,
    usesEmbeddings,
  };
}
