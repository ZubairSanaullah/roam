import { createClerkClient } from "@clerk/backend";
import { typeSafeAi } from "@ai-sdk/typesafe-ai";
import { experimental_evaluate } from "ai";
import {
  fetchGroq,
  mapSummaryDto,
  type RawSanityStaySummary,
  type SanityCategory,
} from "@/lib/sanity";
import {
  buildSanitySearchQuery,
  mergeConstraints,
  parseDeterministicHints,
  type SearchRequestPayload,
} from "@/lib/search-parser";

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  publishableKey: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

interface JevSearchOverrides {
  jevCategory?: SanityCategory | null;
  jevPets?: boolean;
  jevAmenities?: string[];
  jevRequiresPool?: boolean;
  jevPlace?: string | null;
  jevWantsQuiet?: boolean;
}

async function evaluateSearchQueryWithJev(
  query: string,
  placeCandidates: ReturnType<typeof parseDeterministicHints>["placeCandidates"],
): Promise<{ overrides: JevSearchOverrides; usedJev: boolean }> {
  if (!query.trim() || !process.env.TYPESAFE_AI_API_KEY) {
    return { overrides: {}, usedJev: false };
  }

  try {
    const placeCriteria: Record<string, string> = {
      none: "No specific city, state, region, or destination from the candidates applies.",
    };
    for (const candidate of placeCandidates) {
      placeCriteria[candidate.key] = `The guest wants a stay in or near ${candidate.label}.`;
    }

    const result = await experimental_evaluate({
      model: typeSafeAi.decisionModel("jev-latest"),
      abortSignal: AbortSignal.timeout(5000),
      state: [{ type: "text", text: query }],
      questions: {
        categoryIntent: {
          type: "choice",
          instructions: "Which stay category does the guest explicitly want, if any?",
          criteria: {
            none: "No specific property category is requested.",
            cabins: "Cabin, chalet, A-frame, or mountain cabin.",
            beach: "Beach house, coastal home, or oceanfront cottage.",
            city: "City loft, urban apartment, or downtown studio.",
            villas: "Villa, estate, or resort home.",
          },
        },
        requiresPets: {
          type: "boolean",
          instructions: "Does the guest ask for a pet-friendly or dog-friendly stay?",
        },
        requiresHotTub: {
          type: "boolean",
          instructions: "Does the guest ask for a hot tub, jacuzzi, or spa tub?",
        },
        requiresPool: {
          type: "boolean",
          instructions: "Does the guest ask for a swimming pool or infinity pool?",
        },
        requiresFireplace: {
          type: "boolean",
          instructions: "Does the guest ask for a fireplace?",
        },
        requiresBeachfront: {
          type: "boolean",
          instructions: "Does the guest explicitly ask for beachfront access?",
        },
        requiresWorkspace: {
          type: "boolean",
          instructions: "Does the guest ask for a dedicated workspace or desk?",
        },
        wantsQuietOrSecluded: {
          type: "boolean",
          instructions:
            "Does the guest express a soft preference for quiet, peaceful, or secluded surroundings?",
        },
        ...(placeCandidates.length > 0
          ? {
              placeIntent: {
                type: "choice" as const,
                instructions:
                  "Which candidate location from the extracted list does the guest want?",
                criteria: placeCriteria,
              },
            }
          : {}),
      },
    });

    const answers = result.answers;
    const categoryChoice =
      answers.categoryIntent?.type === "choice" && answers.categoryIntent.choice !== "none"
        ? (answers.categoryIntent.choice as SanityCategory)
        : null;

    const jevAmenities: string[] = [];
    if (answers.requiresHotTub?.type === "boolean" && answers.requiresHotTub.probability >= 0.7) {
      jevAmenities.push("hot-tub");
    }
    if (
      answers.requiresFireplace?.type === "boolean" &&
      answers.requiresFireplace.probability >= 0.7
    ) {
      jevAmenities.push("fireplace");
    }
    if (
      answers.requiresBeachfront?.type === "boolean" &&
      answers.requiresBeachfront.probability >= 0.7
    ) {
      jevAmenities.push("beachfront");
    }
    if (
      answers.requiresWorkspace?.type === "boolean" &&
      answers.requiresWorkspace.probability >= 0.7
    ) {
      jevAmenities.push("dedicated-workspace");
    }

    let jevPlace: string | null = null;
    if (
      placeCandidates.length > 0 &&
      answers.placeIntent?.type === "choice" &&
      answers.placeIntent.choice !== "none"
    ) {
      const placeChoice = answers.placeIntent.choice;
      const matched = placeCandidates.find((c) => c.key === placeChoice);
      jevPlace = matched?.queryValue ?? null;
    }

    return {
      usedJev: true,
      overrides: {
        jevCategory: categoryChoice,
        jevPets:
          answers.requiresPets?.type === "boolean" && answers.requiresPets.probability >= 0.7,
        jevAmenities,
        jevRequiresPool:
          answers.requiresPool?.type === "boolean" && answers.requiresPool.probability >= 0.7,
        jevPlace,
        jevWantsQuiet:
          answers.wantsQuietOrSecluded?.type === "boolean" &&
          answers.wantsQuietOrSecluded.probability >= 0.65,
      },
    };
  } catch (error) {
    console.warn("Jev search evaluation fallback:", error);
    return { overrides: {}, usedJev: false };
  }
}

export async function POST(request: Request) {
  try {
    const requestState = await clerk.authenticateRequest(request);
    if (!requestState.isAuthenticated) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as SearchRequestPayload;
    const rawQuery = typeof body.query === "string" ? body.query.slice(0, 300) : "";

    const hints = parseDeterministicHints(rawQuery);
    const { overrides, usedJev } = await evaluateSearchQueryWithJev(
      rawQuery,
      hints.placeCandidates,
    );

    const constraints = mergeConstraints(
      { ...body, query: rawQuery },
      hints,
      usedJev ? overrides : undefined,
    );
    const { groq, params, usesEmbeddings } = buildSanitySearchQuery(constraints);

    const rows = await fetchGroq<RawSanityStaySummary[]>(groq, params, request.signal, {
      useCdn: !usesEmbeddings,
    });
    const stays = (rows ?? []).map(mapSummaryDto);

    return Response.json({
      stays,
      totalCount: stays.length,
      usedJev,
      usedEmbeddings: usesEmbeddings,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search request failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
