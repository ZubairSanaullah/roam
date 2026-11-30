import { createClerkClient } from "@clerk/backend";
import { createMCPClient, type CallToolResult } from "@ai-sdk/mcp";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { z } from "zod";
import { mapSummaryDto, type RawSanityStaySummary } from "@/lib/sanity";
import {
  AMENITY_DESCRIPTIONS,
  FILTER_STANCES,
  NUMBER_MEANING_OPTIONS,
  STAY_AMENITY_OPTIONS,
  STAY_TYPE_OPTIONS,
  STAY_VIBE_OPTIONS,
  buildSanitySearchQuery,
  mergeConstraints,
  parseDeterministicHints,
  type FilterStance,
  type NumericCandidate,
  type OpenAISearchClassification,
  type PlaceCandidate,
  type SearchRequestPayload,
} from "@/lib/search-parser";

const DEFAULT_ROAM_SEARCH_MCP_URL =
  "https://api.sanity.io/v2026-11-03/context/organizations/ozugnki1n/mcp/roam-search";

const OPENAI_MODEL_ID = "gpt-4.1-mini";

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  publishableKey: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

function buildStanceRecordSchema<T extends readonly string[]>(keys: T) {
  const shape = {} as Record<T[number], z.ZodEnum<Record<FilterStance, FilterStance>>>;
  for (const key of keys) {
    shape[key as T[number]] = z.enum(FILTER_STANCES);
  }
  return z.object(shape);
}

const SEARCH_CLASSIFICATION_SCHEMA = z.object({
  pets: z.enum(FILTER_STANCES),
  type: buildStanceRecordSchema(STAY_TYPE_OPTIONS),
  amenities: buildStanceRecordSchema(STAY_AMENITY_OPTIONS),
  vibe: buildStanceRecordSchema(STAY_VIBE_OPTIONS),
  numbers: z.array(
    z.object({
      id: z.string(),
      meaning: z.enum(NUMBER_MEANING_OPTIONS),
    }),
  ),
  places: z.array(
    z.object({
      key: z.string(),
      stance: z.enum(FILTER_STANCES),
    }),
  ),
});

async function classifySearchSentenceWithOpenAI(
  query: string,
  numericCandidates: NumericCandidate[],
  placeCandidates: PlaceCandidate[],
): Promise<{ classification: OpenAISearchClassification | null; usedOpenAI: boolean }> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.OPENAI_AI_API_KEY;
  if (!query.trim() || !apiKey) {
    return { classification: null, usedOpenAI: false };
  }

  try {
    const openai = createOpenAI({ apiKey });

    const amenityGuide = STAY_AMENITY_OPTIONS.map(
      (slug) => `- ${slug}: ${AMENITY_DESCRIPTIONS[slug]}`,
    ).join("\n");

    const numberGuide =
      numericCandidates.length > 0
        ? numericCandidates
            .map((c) => `- ${c.id}: value=${c.value}, context="${c.snippet}"`)
            .join("\n")
        : "None (return an empty array for numbers)";

    const placeGuide =
      placeCandidates.length > 0
        ? placeCandidates.map((p) => `- ${p.key}: "${p.label}"`).join("\n")
        : "None (return an empty array for places)";

    const system = [
      "You classify a guest's vacation rental search sentence into fixed options provided by code.",
      "Rules:",
      '- Mark each option in pets, type, amenities, and vibe strictly as "wanted", "avoided", or "not_mentioned".',
      '- Use "avoided" only when the guest explicitly excludes or says they do not want something (e.g., "no pets", "not a villa", "without a hot tub", "not lively").',
      '- Use "not_mentioned" whenever an option is not clearly requested or avoided.',
      "- Never invent numbers, places, or option keys outside the provided lists.",
      "- For numbers, return one entry per extracted number ID mapping it to the single filter meaning it represents based on its context (or [] if None).",
      "- For places, return one entry per extracted candidate key with its stance (or [] if None).",
      "- Amenity option meanings:",
      amenityGuide,
    ].join("\n");

    const prompt = [
      `Guest sentence: ${JSON.stringify(query)}`,
      "",
      "Extracted numbers to classify:",
      numberGuide,
      "",
      "Extracted candidate places to classify:",
      placeGuide,
    ].join("\n");

    const { output } = await generateText({
      model: openai(OPENAI_MODEL_ID),
      output: Output.object({ schema: SEARCH_CLASSIFICATION_SCHEMA }),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(15000),
      system,
      prompt,
    });

    const numberMeaningById = new Map(output.numbers.map((item) => [item.id, item.meaning]));
    const placeStanceByKey = new Map(output.places.map((item) => [item.key, item.stance]));

    const numberMeanings = numericCandidates.map((candidate) => ({
      id: candidate.id,
      meaning: numberMeaningById.get(candidate.id) ?? "not_a_filter",
    }));

    const places = placeCandidates.map((candidate) => ({
      key: candidate.key,
      stance: placeStanceByKey.get(candidate.key) ?? "not_mentioned",
    }));

    return {
      usedOpenAI: true,
      classification: {
        pets: output.pets,
        type: output.type,
        amenities: output.amenities,
        vibe: output.vibe,
        numberMeanings,
        places,
      },
    };
  } catch (error) {
    console.warn("OpenAI search classification fallback:", error);
    return { classification: null, usedOpenAI: false };
  }
}

function extractTextFromToolResult(result: CallToolResult): string {
  const parts = Array.isArray(result.content) ? result.content : [];
  return parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("\n");
}

function parseGroqToolResult(result: CallToolResult): RawSanityStaySummary[] {
  if (result.isError) {
    const errorText = extractTextFromToolResult(result) || "roam-search groq_query failed";
    throw new Error(errorText);
  }

  const structured = result.structuredContent as
    | { result?: RawSanityStaySummary[] }
    | RawSanityStaySummary[]
    | undefined;
  if (Array.isArray(structured)) {
    return structured;
  }
  if (structured && Array.isArray(structured.result)) {
    return structured.result;
  }

  const rawText = extractTextFromToolResult(result).trim();
  if (!rawText) {
    return [];
  }

  const parsed = JSON.parse(rawText) as
    | { result?: RawSanityStaySummary[]; error?: string }
    | RawSanityStaySummary[];

  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed.error === "string") {
    throw new Error(parsed.error);
  }
  return Array.isArray(parsed?.result) ? parsed.result : [];
}

async function runGroqThroughRoamSearchContext(
  groq: string,
  signal?: AbortSignal,
): Promise<RawSanityStaySummary[]> {
  const mcpUrl =
    process.env.SANITY_CONTEXT_MCP_URL ||
    process.env.SANITY_cONTEXT_MCP_URL ||
    DEFAULT_ROAM_SEARCH_MCP_URL;
  const contextToken =
    process.env.SANITY_CONTEXT_TOKEN || process.env.SANITY_ORGANIZATION_TOKEN;

  if (!contextToken) {
    throw new Error("Missing SANITY_CONTEXT_TOKEN for roam-search context endpoint.");
  }

  const mcpClient = await createMCPClient({
    transport: {
      type: "http",
      url: mcpUrl,
      headers: {
        Authorization: `Bearer ${contextToken}`,
      },
    },
  });

  try {
    const result = await mcpClient.callTool({
      name: "groq_query",
      arguments: { query: groq },
      options: { signal, timeout: 12000 },
    });
    return parseGroqToolResult(result);
  } finally {
    await mcpClient.close();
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
    const { classification, usedOpenAI } = await classifySearchSentenceWithOpenAI(
      rawQuery,
      hints.numericCandidates,
      hints.placeCandidates,
    );

    const constraints = mergeConstraints(
      { ...body, query: rawQuery },
      hints,
      classification ?? undefined,
    );
    const { groq, usesEmbeddings } = buildSanitySearchQuery(constraints);

    const rows = await runGroqThroughRoamSearchContext(groq, request.signal);
    const stays = rows.map(mapSummaryDto);

    return Response.json({
      stays,
      totalCount: stays.length,
      usedOpenAI,
      usedContextEndpoint: true,
      usedEmbeddings: usesEmbeddings,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search request failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
