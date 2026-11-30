import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/expo";
import { posthog } from "@/config/posthog";
import type { StayCategory, StaySort } from "@/data/stays";
import { searchStaysApi } from "@/lib/api";
import type { LiveStaySummary } from "@/lib/sanity";

export type SearchTriggerSource = "initial" | "home" | "search" | "filter";

export interface UseStaySearchParams {
  query: string;
  category: StayCategory;
  underThreeHundred: boolean;
  maxPrice: number | null;
  minGuests: number | null;
  petFriendlyOnly: boolean;
  hotTubOnly: boolean;
  quietOnly: boolean;
  sort: StaySort;
  source: SearchTriggerSource;
  triggerId: number;
}

interface SearchState {
  key: string;
  stays: LiveStaySummary[];
  error: string | null;
}

export function useStaySearch({
  query,
  category,
  underThreeHundred,
  maxPrice,
  minGuests,
  petFriendlyOnly,
  hotTubOnly,
  quietOnly,
  sort,
  source,
  triggerId,
}: UseStaySearchParams) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState<SearchState>({
    key: "",
    stays: [],
    error: null,
  });
  const trackedTriggerRef = useRef<string | null>(null);

  const requestKey = `${triggerId}:${reloadTick}`;
  const activeFilterCount = [
    category !== "All Stays",
    underThreeHundred || maxPrice !== null,
    minGuests !== null,
    petFriendlyOnly,
    hotTubOnly,
    quietOnly,
  ].filter(Boolean).length;

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      try {
        const token = await getTokenRef.current();
        const data = await searchStaysApi(
          {
            query,
            category,
            underThreeHundred,
            maxPrice,
            minGuests,
            petFriendlyOnly,
            hotTubOnly,
            quietOnly,
            sort,
          },
          token,
          controller.signal,
        );

        if (controller.signal.aborted) {
          return;
        }

        setState({
          key: requestKey,
          stays: data.stays,
          error: null,
        });

        const shouldTrackOutcome =
          source !== "initial" || Boolean(query.trim()) || activeFilterCount > 0;

        if (shouldTrackOutcome && trackedTriggerRef.current !== requestKey) {
          trackedTriggerRef.current = requestKey;
          const eventName =
            data.stays.length > 0 ? "stay_search_results_returned" : "stay_search_empty";
          posthog?.capture(eventName, {
            result_count: data.stays.length,
            has_query: Boolean(query.trim()),
            active_filter_count: activeFilterCount,
            category,
            sort,
            source,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setState((prev) => ({
          key: requestKey,
          stays: prev.stays,
          error: "Unable to load stays right now. Check your connection and try again.",
        }));
      }
    })();

    return () => {
      controller.abort();
    };
  }, [
    activeFilterCount,
    category,
    hotTubOnly,
    isLoaded,
    isSignedIn,
    maxPrice,
    minGuests,
    petFriendlyOnly,
    query,
    quietOnly,
    requestKey,
    sort,
    source,
    underThreeHundred,
  ]);

  const reload = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  const loading = !isLoaded || !isSignedIn || state.key !== requestKey;

  return {
    stays: state.stays,
    loading,
    error: state.key === requestKey ? state.error : null,
    activeFilterCount,
    reload,
  };
}
