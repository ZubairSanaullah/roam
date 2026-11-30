import { createClerkClient } from "@clerk/backend";
import { createMCPClient, type CallToolResult } from "@ai-sdk/mcp";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { AskAnswerCard, AskTopicId } from "@/lib/ask-types";
import { getAskTopicMeta } from "@/lib/ask-types";
import {
  fetchLiveStayById,
  type LiveStayDetail,
  type LiveStayNote,
} from "@/lib/sanity";

const DEFAULT_ROAM_POLICIES_MCP_URL =
  "https://api.sanity.io/v2026-11-03/context/organizations/ozugnki1n/mcp/roam-policies";
const DEFAULT_KNOWLEDGE_BASE_ID = "kbubsGXyVJIx";
const DEFAULT_KB_PATHS = [
  "cancellation_and_refunds",
  "check_in_and_check_out",
  "house_rules",
];
const OPENAI_MODEL_ID = "gpt-4.1-mini";
const KB_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedKbEntries: {
  mcpUrl: string;
  entries: CandidateEntry[];
  expiresAt: number;
} | null = null;

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  publishableKey: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

interface AskRequestBody {
  stayId?: unknown;
  question?: unknown;
  topicId?: unknown;
}

interface CandidateEntry {
  id: string;
  origin: "stay_policy" | "stay_detail" | "stay_note" | "knowledge_base";
  topicId: Exclude<AskTopicId, "support">;
  topicLabel: string;
  sourceLabel: string;
  summary?: string;
  exactText: string;
}

interface ParsedKnowledgeEntry {
  knowledgeBaseId: string;
  path: string;
  title: string;
  body: string;
  tldrScope?: string;
}

const VALID_TOPICS = new Set<AskTopicId>([
  "cancellation",
  "pets",
  "check_in",
  "house_rules",
  "safety_parking",
]);

function normalizeTopicId(value: unknown): Exclude<AskTopicId, "support"> {
  if (typeof value === "string" && VALID_TOPICS.has(value as AskTopicId) && value !== "support") {
    return value as Exclude<AskTopicId, "support">;
  }
  return "house_rules";
}

function inferTopicFromText(
  text: string,
  fallback: Exclude<AskTopicId, "support"> = "house_rules",
): Exclude<AskTopicId, "support"> {
  const lower = text.toLowerCase();
  if (/\b(cancel|cancellation|refund|rebook)\b/.test(lower)) return "cancellation";
  if (/\b(pet|pets|dog|dogs|cat|cats|service animal)\b/.test(lower)) return "pets";
  if (/\b(check[- ]?in|check[- ]?out|keypad|door code|arrival|departure)\b/.test(lower)) {
    return "check_in";
  }
  if (/\b(park|parking|driveway|garage|ev|charger|safety|alarm|emergency|snow|awd)\b/.test(lower)) {
    return "safety_parking";
  }
  if (/\b(quiet|rule|party|parties|smoking|vaping|occupancy|hot tub)\b/.test(lower)) {
    return "house_rules";
  }
  return fallback;
}

function extractTextFromToolResult(result: CallToolResult): string {
  const parts = Array.isArray(result.content) ? result.content : [];
  return parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("\n");
}

function cleanCitationTokens(text: string): string {
  return text
    .replace(/\[\^[a-zA-Z0-9_-]+\]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleFromPath(path: string): string {
  return path
    .split(/[_/-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function parseOutlineFromInitialContext(rawText: string): {
  knowledgeBaseId: string;
  paths: string[];
} {
  const kbMatch = rawText.match(/\b(kb[A-Za-z0-9]{6,})\b/);
  const knowledgeBaseId = kbMatch?.[1] ?? DEFAULT_KNOWLEDGE_BASE_ID;

  const paths = new Set<string>();
  try {
    const parsed = JSON.parse(rawText) as {
      knowledgeBases?: {
        id?: string;
        publicId?: string;
        entries?: { path?: string }[];
      }[];
    };
    if (Array.isArray(parsed.knowledgeBases)) {
      for (const kb of parsed.knowledgeBases) {
        if (Array.isArray(kb.entries)) {
          for (const entry of kb.entries) {
            if (typeof entry.path === "string" && entry.path.trim()) {
              paths.add(entry.path.trim());
            }
          }
        }
      }
    }
  } catch {
    const pathMatches = rawText.matchAll(/(?:^|\s|`|"|')([a-z0-9]+(?:[_/-][a-z0-9]+)+)(?:`|"|'|\s|$|:)/gm);
    for (const match of pathMatches) {
      const candidate = match[1]?.trim();
      if (
        candidate &&
        !candidate.startsWith("http") &&
        !candidate.includes("v2026") &&
        candidate.length <= 80
      ) {
        paths.add(candidate);
      }
    }
  }

  return {
    knowledgeBaseId,
    paths: paths.size > 0 ? [...paths] : DEFAULT_KB_PATHS,
  };
}

function parseKnowledgeBaseReadResult(
  result: CallToolResult,
  fallbackKbId: string,
): ParsedKnowledgeEntry[] {
  if (result.isError) {
    const errorText = extractTextFromToolResult(result) || "roam-policies knowledge_base_read failed";
    throw new Error(errorText);
  }

  const structured = result.structuredContent as
    | { entries?: Record<string, unknown>[]; result?: Record<string, unknown>[] }
    | Record<string, unknown>[]
    | undefined;

  const rawText = extractTextFromToolResult(result).trim();
  const entries: ParsedKnowledgeEntry[] = [];

  const pushRawEntry = (item: Record<string, unknown>) => {
    const path = typeof item.path === "string" ? item.path.trim() : "";
    const body =
      typeof item.body === "string"
        ? item.body
        : typeof item.content === "string"
          ? item.content
          : "";
    if (!path || !body.trim()) return;

    const title =
      typeof item.title === "string" && item.title.trim()
        ? item.title.trim()
        : titleFromPath(path);
    const tldr = item.tldr as { scope?: string } | undefined;

    entries.push({
      knowledgeBaseId:
        typeof item.knowledgeBaseId === "string" ? item.knowledgeBaseId : fallbackKbId,
      path,
      title,
      body: cleanCitationTokens(body),
      tldrScope: typeof tldr?.scope === "string" ? tldr.scope.trim() : undefined,
    });
  };

  if (Array.isArray(structured)) {
    for (const item of structured) pushRawEntry(item);
  } else if (structured && Array.isArray(structured.entries)) {
    for (const item of structured.entries) pushRawEntry(item);
  } else if (structured && Array.isArray(structured.result)) {
    for (const item of structured.result) pushRawEntry(item);
  }

  if (entries.length > 0) {
    return entries;
  }

  if (!rawText) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawText) as
      | { entries?: Record<string, unknown>[]; result?: Record<string, unknown>[]; path?: string }
      | Record<string, unknown>[];

    if (Array.isArray(parsed)) {
      for (const item of parsed) pushRawEntry(item);
    } else if (parsed && Array.isArray(parsed.entries)) {
      for (const item of parsed.entries) pushRawEntry(item);
    } else if (parsed && Array.isArray(parsed.result)) {
      for (const item of parsed.result) pushRawEntry(item);
    } else if (parsed && typeof parsed.path === "string") {
      pushRawEntry(parsed as Record<string, unknown>);
    }
    if (entries.length > 0) {
      return entries;
    }
  } catch {
    // Parse formatted text/markdown blocks returned by MCP knowledge_base_read
  }

  const blockRegex =
    /(?:^|\n)(?:##?\s+|Entry:\s*|Path:\s*)([^\n]+)\n([\s\S]*?)(?=\n(?:Entry:\s*|Path:\s*|---\n)|\s*$)/g;
  const pathBlocks = rawText.split(/\n(?=(?:Path|path)\s*:\s*)/);

  if (pathBlocks.length > 1) {
    for (const block of pathBlocks) {
      const pathMatch = block.match(/^(?:Path|path)\s*:\s*([^\n\s]+)/);
      if (!pathMatch) continue;
      const path = pathMatch[1].trim();
      const titleMatch = block.match(/(?:Title|title)\s*:\s*([^\n]+)/);
      const title = titleMatch?.[1]?.trim() || titleFromPath(path);
      const body = block
        .replace(/^(?:Path|path)\s*:[^\n]*\n?/, "")
        .replace(/^(?:Title|title)\s*:[^\n]*\n?/, "")
        .trim();
      if (body) {
        entries.push({
          knowledgeBaseId: fallbackKbId,
          path,
          title,
          body: cleanCitationTokens(body),
        });
      }
    }
  }

  if (entries.length === 0) {
    const match = blockRegex.exec(rawText);
    if (match) {
      entries.push({
        knowledgeBaseId: fallbackKbId,
        path: "roam_policies",
        title: "Roam Policies",
        body: cleanCitationTokens(rawText),
      });
    } else {
      entries.push({
        knowledgeBaseId: fallbackKbId,
        path: "roam_policies",
        title: "Roam Policies",
        body: cleanCitationTokens(rawText),
      });
    }
  }

  return entries;
}

function splitKbEntryIntoCandidates(entry: ParsedKnowledgeEntry): CandidateEntry[] {
  const sectionMatches = [...entry.body.matchAll(/^##\s+(.+)$/gm)];
  if (sectionMatches.length === 0) {
    const topicId = inferTopicFromText(`${entry.title} ${entry.path} ${entry.body}`);
    return [
      {
        id: `kb:${entry.path}`,
        origin: "knowledge_base",
        topicId,
        topicLabel: getAskTopicMeta(topicId).label,
        sourceLabel: `Roam Policies · ${entry.title}`,
        summary: entry.tldrScope,
        exactText: entry.body,
      },
    ];
  }

  const candidates: CandidateEntry[] = [];
  for (let i = 0; i < sectionMatches.length; i += 1) {
    const current = sectionMatches[i];
    const heading = current[1].trim();
    const startIndex = (current.index ?? 0) + current[0].length;
    const endIndex =
      i + 1 < sectionMatches.length
        ? (sectionMatches[i + 1].index ?? entry.body.length)
        : entry.body.length;
    const sectionBody = entry.body.slice(startIndex, endIndex).trim();
    if (!sectionBody) continue;

    const topicId = inferTopicFromText(`${entry.title} ${heading} ${sectionBody}`);
    const sectionSlug = slugifyHeading(heading) || `section-${i}`;

    candidates.push({
      id: `kb:${entry.path}#${sectionSlug}`,
      origin: "knowledge_base",
      topicId,
      topicLabel: getAskTopicMeta(topicId).label,
      sourceLabel: `Roam Policies · ${entry.title} (${heading})`,
      exactText: sectionBody,
    });
  }

  return candidates;
}

function normalizeMcpUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return DEFAULT_ROAM_POLICIES_MCP_URL;
  return trimmed.replace(/\/initial-context\/?$/i, "").replace(/\/+$/, "");
}

async function fetchInitialOutlineHttp(
  mcpUrl: string,
  contextToken: string,
): Promise<{ knowledgeBaseId: string; paths: string[] }> {
  try {
    const response = await fetch(`${mcpUrl}/initial-context`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${contextToken}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return { knowledgeBaseId: DEFAULT_KNOWLEDGE_BASE_ID, paths: DEFAULT_KB_PATHS };
    }
    const outlineText = await response.text();
    return parseOutlineFromInitialContext(outlineText);
  } catch {
    return { knowledgeBaseId: DEFAULT_KNOWLEDGE_BASE_ID, paths: DEFAULT_KB_PATHS };
  }
}

async function fetchRoamPoliciesKnowledgeBase(
  question: string,
): Promise<CandidateEntry[]> {
  const mcpUrl = normalizeMcpUrl(
    process.env.SANITY_CONTEXT_KB_URL || process.env.SANITY_POLICIES_MCP_URL,
  );
  const contextToken = (
    process.env.SANITY_CONTEXT_TOKEN || process.env.SANITY_ORGANIZATION_TOKEN
  )?.trim();

  if (!contextToken) {
    throw new Error("Missing SANITY_ORGANIZATION_TOKEN or SANITY_CONTEXT_TOKEN for roam-policies.");
  }

  if (
    cachedKbEntries &&
    cachedKbEntries.mcpUrl === mcpUrl &&
    cachedKbEntries.expiresAt > Date.now()
  ) {
    return cachedKbEntries.entries;
  }

  const outline = await fetchInitialOutlineHttp(mcpUrl, contextToken);
  const knowledgeBaseId = outline.knowledgeBaseId;
  let paths = outline.paths;

  const mcpClient = await createMCPClient({
    initializationOptions: { timeout: 8000 },
    transport: {
      type: "http",
      url: mcpUrl,
      terminateSessionOnClose: false,
      headers: {
        Authorization: `Bearer ${contextToken}`,
      },
    },
  });

  try {
    if (paths.length > 20) {
      try {
        const searchResult = await mcpClient.callTool({
          name: "knowledge_base_search",
          arguments: { knowledgeBaseId, query: question },
          options: { timeout: 8000 },
        });
        if (!searchResult.isError) {
          const searchOutline = parseOutlineFromInitialContext(
            extractTextFromToolResult(searchResult),
          );
          if (searchOutline.paths.length > 0) {
            paths = searchOutline.paths;
          }
        }
      } catch {
        // Fall back to reading the first 20 outline paths
      }
    }

    const targetPaths = paths.slice(0, 20);
    const readResult = await mcpClient.callTool({
      name: "knowledge_base_read",
      arguments: { knowledgeBaseId, paths: targetPaths },
      options: { timeout: 12000 },
    });

    const parsedEntries = parseKnowledgeBaseReadResult(readResult, knowledgeBaseId);
    const candidates = parsedEntries.flatMap(splitKbEntryIntoCandidates);

    if (candidates.length > 0 && paths.length <= 20) {
      cachedKbEntries = {
        mcpUrl,
        entries: candidates,
        expiresAt: Date.now() + KB_CACHE_TTL_MS,
      };
    }

    return candidates;
  } finally {
    await mcpClient.close().catch(() => undefined);
  }
}

function buildStayCandidates(stay: LiveStayDetail | null): CandidateEntry[] {
  if (!stay) return [];

  const candidates: CandidateEntry[] = [];

  for (const policy of stay.policies) {
    const topicId = normalizeTopicId(policy.category);
    candidates.push({
      id: `policy:${policy._id}`,
      origin: "stay_policy",
      topicId,
      topicLabel: getAskTopicMeta(topicId).label,
      sourceLabel: `${policy.title} · ${stay.title}`,
      summary: policy.summary,
      exactText: policy.exactText,
    });
  }

  candidates.push({
    id: "stay:check_in_times",
    origin: "stay_detail",
    topicId: "check_in",
    topicLabel: getAskTopicMeta("check_in").label,
    sourceLabel: `${stay.title} · Stay Details`,
    exactText: `Check-in is ${stay.checkInTime} and check-out is ${stay.checkOutTime}.`,
  });

  const hasPetPolicy = stay.policies.some((policy) => policy.category === "pets");
  if (!hasPetPolicy) {
    candidates.push({
      id: "stay:pet_status",
      origin: "stay_detail",
      topicId: "pets",
      topicLabel: getAskTopicMeta("pets").label,
      sourceLabel: `${stay.title} · Stay Details`,
      exactText: stay.petFriendly
        ? "This stay is pet friendly."
        : "Pets are not permitted at this stay.",
    });
  }

  for (const note of stay.staySpecificNotes as LiveStayNote[]) {
    const topicId = inferTopicFromText(`${note.title} ${note.detail}`);
    candidates.push({
      id: `note:${note._key}`,
      origin: "stay_note",
      topicId,
      topicLabel: getAskTopicMeta(topicId).label,
      sourceLabel: `Host Note · ${note.title}`,
      exactText: note.detail,
    });
  }

  return candidates;
}

async function selectEntriesWithOpenAI(
  question: string,
  candidates: CandidateEntry[],
  stayTitle?: string,
  topicId?: string,
): Promise<{ selectedIds: string[]; usedOpenAI: boolean }> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.OPENAI_AI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY for policy entry selection.");
  }

  if (candidates.length === 0) {
    return { selectedIds: [], usedOpenAI: false };
  }

  const openai = createOpenAI({ apiKey });
  const candidateIds = candidates.map((c) => c.id) as [string, ...string[]];
  const selectionSchema = z.object({
    selectedIds: z.array(z.enum(candidateIds)),
  });

  const catalogText = candidates
    .map((c) =>
      [
        `ID: ${c.id}`,
        `Origin: ${c.origin}`,
        `Topic: ${c.topicLabel}`,
        `Source: ${c.sourceLabel}`,
        c.summary ? `Summary: ${c.summary}` : null,
        `ExactText: ${c.exactText}`,
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n---\n");

  const system = [
    "You pick which stored stay policies, stay details, host notes, and Roam Policies knowledge base entries directly answer a guest's question.",
    "Rules:",
    "- Return ONLY candidate IDs from the provided list in selectedIds. Never rewrite or summarize text.",
    "- Prefer stay-specific entries (origin: stay_policy, stay_detail, stay_note) over general knowledge_base entries whenever a knowledge_base entry only lists multiple competing tiers (for example Flexible vs Moderate vs Firm cancellation, or Dog-friendly vs No-pet) and the stay-specific entry already specifies which rule applies to this stay.",
    "- Include knowledge_base entries when they directly answer the question or add helpful general Roam policy details that do not conflict with the stay's own policies.",
    "- If the guest asks something not covered by any entry (such as cribs, local weather, pool temperature, or unrelated topics), return an empty selectedIds array.",
  ].join("\n");

  const prompt = [
    stayTitle ? `Stay: ${stayTitle}` : "Stay: General Roam stay",
    topicId ? `Selected topic chip hint: ${topicId}` : null,
    `Guest question: ${JSON.stringify(question)}`,
    "",
    "Candidate entries:",
    catalogText,
  ]
    .filter(Boolean)
    .join("\n");

  const { output } = await generateText({
    model: openai(OPENAI_MODEL_ID),
    output: Output.object({ schema: selectionSchema }),
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(20000),
    system,
    prompt,
  });

  const validIdSet = new Set(candidateIds);
  const deduped: string[] = [];
  for (const id of output.selectedIds) {
    if (validIdSet.has(id) && !deduped.includes(id)) {
      deduped.push(id);
    }
  }

  return { selectedIds: deduped, usedOpenAI: true };
}

function buildSupportFallbackCard(replyId: string): AskAnswerCard {
  return {
    id: `${replyId}-support`,
    topicId: "support",
    topicLabel: getAskTopicMeta("support").label,
    sourceLabel: "Roam Support",
    exactText:
      "No stay detail or policy on file covers that question yet. Review the full policies list or contact Roam support for confirmation before booking.",
    isFallback: true,
  };
}

export async function POST(request: Request) {
  try {
    const requestState = await clerk.authenticateRequest(request);
    if (!requestState.isAuthenticated) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as AskRequestBody;
    const rawQuestion = typeof body.question === "string" ? body.question.trim() : "";
    const question = rawQuestion.slice(0, 500);
    const stayId = typeof body.stayId === "string" ? body.stayId.trim().slice(0, 128) : "";
    const topicId = typeof body.topicId === "string" ? body.topicId.trim() : undefined;

    if (!question) {
      return Response.json({ error: "Question is required." }, { status: 400 });
    }

    const [stay, kbCandidates] = await Promise.all([
      stayId
        ? fetchLiveStayById(stayId, AbortSignal.timeout(10000), { useCdn: false })
        : Promise.resolve(null),
      fetchRoamPoliciesKnowledgeBase(question),
    ]);

    const stayCandidates = buildStayCandidates(stay);
    const allCandidates = [...stayCandidates, ...kbCandidates];

    const { selectedIds, usedOpenAI } = await selectEntriesWithOpenAI(
      question,
      allCandidates,
      stay?.title,
      topicId,
    );

    const candidateById = new Map(allCandidates.map((entry) => [entry.id, entry]));
    const cards: AskAnswerCard[] = selectedIds
      .map((entryId, index): AskAnswerCard | null => {
        const entry = candidateById.get(entryId);
        if (!entry) return null;
        return {
          id: `card-${index}-${entry.id}`,
          topicId: entry.topicId,
          topicLabel: entry.topicLabel,
          sourceLabel: entry.sourceLabel,
          summary: entry.summary,
          exactText: entry.exactText,
        };
      })
      .filter((card): card is AskAnswerCard => card !== null);

    const finalCards = cards.length > 0 ? cards : [buildSupportFallbackCard("ask")];

    return Response.json({
      cards: finalCards,
      stayTitle: stay?.title ?? null,
      usedOpenAI,
      usedKnowledgeBase: kbCandidates.length > 0,
      matchedEntryIds: selectedIds,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to answer policy question";
    return Response.json({ error: message }, { status: 500 });
  }
}
