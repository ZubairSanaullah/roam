import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  fetchGroq,
  hydrateSummary,
  mapSummary,
  type LiveStaySummary,
  type LiveStaySummaryDto,
  type RawSanityStaySummary,
} from "@/lib/sanity";
import {
  buildSanitySearchQuery,
  mergeConstraints,
  parseDeterministicHints,
  type SearchRequestPayload,
} from "@/lib/search-parser";

export interface SearchApiResponse {
  stays: LiveStaySummary[];
  totalCount: number;
  usedJev: boolean;
  usedEmbeddings: boolean;
}

const API_TIMEOUT_MS = 8000;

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

async function searchSanityDirectly(
  payload: SearchRequestPayload,
  signal?: AbortSignal,
): Promise<SearchApiResponse> {
  const rawQuery = typeof payload.query === "string" ? payload.query.slice(0, 300) : "";
  const hints = parseDeterministicHints(rawQuery);
  const constraints = mergeConstraints({ ...payload, query: rawQuery }, hints);
  const { groq, params, usesEmbeddings } = buildSanitySearchQuery(constraints);

  const rows = await fetchGroq<RawSanityStaySummary[]>(groq, params, signal, {
    useCdn: !usesEmbeddings,
  });
  const stays = (rows ?? []).map(mapSummary);

  return {
    stays,
    totalCount: stays.length,
    usedJev: false,
    usedEmbeddings: usesEmbeddings,
  };
}

export async function searchStaysApi(
  payload: SearchRequestPayload,
  token: string | null,
  signal?: AbortSignal,
): Promise<SearchApiResponse> {
  if (!token) {
    throw new Error("Sign in required to search stays.");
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
    const response = await fetch(`${getApiBaseUrl()}/api/search`, {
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
      if (response.status === 404 || response.status >= 502) {
        return await searchSanityDirectly(payload, signal);
      }
      const message = await response.text().catch(() => "");
      throw new Error(message || `Search failed with status ${response.status}`);
    }

    const payloadData = (await response.json()) as {
      stays: LiveStaySummaryDto[];
      totalCount: number;
      usedJev: boolean;
      usedEmbeddings: boolean;
    };

    return {
      ...payloadData,
      stays: (payloadData.stays ?? []).map(hydrateSummary),
    };
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    if (
      timedOut ||
      error instanceof TypeError ||
      (error instanceof Error &&
        /network request failed|failed to fetch|aborted/i.test(error.message))
    ) {
      return await searchSanityDirectly(payload, signal);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
