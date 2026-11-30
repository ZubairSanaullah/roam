import Constants from "expo-constants";
import { Platform } from "react-native";
import type { AskAnswerCard, AskTopicId } from "@/lib/ask-types";
import {
  hydrateSummary,
  type LiveStaySummary,
  type LiveStaySummaryDto,
} from "@/lib/sanity";
import type { SearchRequestPayload } from "@/lib/search-parser";

export interface SearchApiResponse {
  stays: LiveStaySummary[];
  totalCount: number;
  usedOpenAI: boolean;
  usedContextEndpoint: boolean;
  usedEmbeddings: boolean;
}

export interface AskStayRequestPayload {
  stayId: string;
  question: string;
  topicId?: Exclude<AskTopicId, "support">;
}

export interface AskStayApiResponse {
  cards: AskAnswerCard[];
  stayTitle: string | null;
  usedOpenAI: boolean;
  usedKnowledgeBase: boolean;
  matchedEntryIds: string[];
}

const API_TIMEOUT_MS = 45000;

function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (Platform.OS === "web") {
    return "";
  }

  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri ??
    Constants.linkingUri?.replace(/^[a-zA-Z]+:\/\//, "").split("/")[0];

  if (hostUri) {
    const cleanHost = hostUri.split("/")[0];
    const [host, explicitPort] = cleanHost.split(":");
    if (host.endsWith(".exp.direct") || host.includes("ngrok")) {
      return `https://${host}`;
    }
    return `http://${host}:${explicitPort || "8081"}`;
  }

  return "http://localhost:8081";
}

async function postAuthenticatedJson<TResponse>(
  path: string,
  payload: unknown,
  token: string | null,
  actionLabel: string,
  signal?: AbortSignal,
): Promise<TResponse> {
  if (!token) {
    throw new Error(`Sign in required to ${actionLabel}.`);
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, API_TIMEOUT_MS);

  const forwardAbort = () => timeoutController.abort();
  signal?.addEventListener("abort", forwardAbort);

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: timeoutController.signal,
    });

    if (response.status === 401) {
      throw new Error("Session expired. Please sign in again.");
    }

    if (!response.ok) {
      const errorPayload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(
        errorPayload?.error || `Request failed with status ${response.status}`,
      );
    }

    return (await response.json()) as TResponse;
  } catch (error) {
    if (timedOut && !signal?.aborted) {
      throw new Error("Request timed out. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

export async function searchStaysApi(
  payload: SearchRequestPayload,
  token: string | null,
  signal?: AbortSignal,
): Promise<SearchApiResponse> {
  const payloadData = await postAuthenticatedJson<{
    stays: LiveStaySummaryDto[];
    totalCount: number;
    usedOpenAI: boolean;
    usedContextEndpoint: boolean;
    usedEmbeddings: boolean;
  }>("/api/search", payload, token, "search stays", signal);

  return {
    ...payloadData,
    stays: (payloadData.stays ?? []).map(hydrateSummary),
  };
}

export async function askStayPolicyApi(
  payload: AskStayRequestPayload,
  token: string | null,
  signal?: AbortSignal,
): Promise<AskStayApiResponse> {
  return postAuthenticatedJson<AskStayApiResponse>(
    "/api/ask",
    payload,
    token,
    "ask about stay policies",
    signal,
  );
}
