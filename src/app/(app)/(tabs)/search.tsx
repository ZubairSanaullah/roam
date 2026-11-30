import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import Search from "lucide-react-native/icons/search";
import SlidersHorizontal from "lucide-react-native/icons/sliders-horizontal";
import {
  SearchFiltersModal,
  type SearchFilterValues,
} from "@/components/search/search-filters-modal";
import { SORT_OPTIONS, SearchSortModal } from "@/components/search/search-sort-modal";
import { Alert, AppIcon, AppText, Button, Card, Chip, ListingCard } from "@/components/ui";
import { posthog } from "@/config/posthog";
import type { StayCategory, StaySort } from "@/data/stays";
import { useStaySearch, type SearchTriggerSource } from "@/hooks/use-stay-search";
import { fontFamilies, radius, spacing, useThemeColors } from "@/theme";

type QuickChipItem =
  | { kind: "category"; key: string; label: Exclude<StayCategory, "All Stays"> }
  | { kind: "under300"; key: string; label: string }
  | { kind: "petFriendly"; key: string; label: string }
  | { kind: "quiet"; key: string; label: string }
  | { kind: "hotTub"; key: string; label: string };

const QUICK_CHIPS: readonly QuickChipItem[] = [
  { kind: "category", key: "cabins", label: "Cabins" },
  { kind: "under300", key: "under300", label: "Under $300" },
  { kind: "petFriendly", key: "petFriendly", label: "Pet Friendly" },
  { kind: "quiet", key: "quiet", label: "Quiet" },
  { kind: "hotTub", key: "hotTub", label: "Hot Tub" },
  { kind: "category", key: "beach", label: "Beach" },
  { kind: "category", key: "city", label: "City" },
  { kind: "category", key: "villas", label: "Villas" },
] as const;

export default function SearchTabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { q } = useLocalSearchParams<{ q?: string }>();

  const initialQuery = typeof q === "string" ? q : "";
  const [prevParamQ, setPrevParamQ] = useState(q);
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<StayCategory>("All Stays");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [minGuests, setMinGuests] = useState<number | null>(null);
  const [petFriendlyOnly, setPetFriendlyOnly] = useState(false);
  const [hotTubOnly, setHotTubOnly] = useState(false);
  const [quietOnly, setQuietOnly] = useState(false);
  const [sort, setSort] = useState<StaySort>("recommended");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [searchSource, setSearchSource] = useState<SearchTriggerSource>(
    initialQuery.trim() ? "home" : "initial",
  );
  const [triggerId, setTriggerId] = useState(1);

  if (q !== prevParamQ) {
    setPrevParamQ(q);
    if (typeof q === "string") {
      setDraftQuery(q);
      setSubmittedQuery(q);
      setSearchSource(q.trim() ? "home" : "initial");
      setTriggerId((id) => id + 1);
    }
  }

  const underThreeHundred = maxPrice !== null && maxPrice <= 299;

  const { stays, loading, error, activeFilterCount, reload } = useStaySearch({
    query: submittedQuery,
    category: selectedCategory,
    underThreeHundred,
    maxPrice,
    minGuests,
    petFriendlyOnly,
    hotTubOnly,
    quietOnly,
    sort,
    source: searchSource,
    triggerId,
  });

  const bumpFilterSearch = () => {
    setSearchSource("filter");
    setTriggerId((id) => id + 1);
  };

  const handleSubmitQuery = () => {
    const query = draftQuery.trim();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSubmittedQuery(query);
    setSearchSource("search");
    setTriggerId((id) => id + 1);
    posthog?.capture("stay_search_submitted", {
      has_query: Boolean(query),
      active_filter_count: activeFilterCount,
    });
  };

  const handleClearFilters = () => {
    Haptics.selectionAsync();
    setDraftQuery("");
    setSubmittedQuery("");
    setSelectedCategory("All Stays");
    setMaxPrice(null);
    setMinGuests(null);
    setPetFriendlyOnly(false);
    setHotTubOnly(false);
    setQuietOnly(false);
    setSort("recommended");
    bumpFilterSearch();
  };

  const handleQuickChipPress = (chip: QuickChipItem) => {
    Haptics.selectionAsync();
    if (chip.kind === "category") {
      const nextCategory: StayCategory =
        selectedCategory === chip.label ? "All Stays" : chip.label;
      setSelectedCategory(nextCategory);
      posthog?.capture("stay_search_filter_changed", {
        filter_name: "category",
        filter_value: nextCategory,
      });
    } else if (chip.kind === "under300") {
      const nextValue = !underThreeHundred;
      setMaxPrice(nextValue ? 299 : null);
      posthog?.capture("stay_search_filter_changed", {
        filter_name: "under_three_hundred",
        filter_value: nextValue,
      });
    } else if (chip.kind === "petFriendly") {
      const nextValue = !petFriendlyOnly;
      setPetFriendlyOnly(nextValue);
      posthog?.capture("stay_search_filter_changed", {
        filter_name: "pet_friendly",
        filter_value: nextValue,
      });
    } else if (chip.kind === "quiet") {
      const nextValue = !quietOnly;
      setQuietOnly(nextValue);
      posthog?.capture("stay_search_filter_changed", {
        filter_name: "quiet",
        filter_value: nextValue,
      });
    } else if (chip.kind === "hotTub") {
      const nextValue = !hotTubOnly;
      setHotTubOnly(nextValue);
      posthog?.capture("stay_search_filter_changed", {
        filter_name: "hot_tub",
        filter_value: nextValue,
      });
    }
    bumpFilterSearch();
  };

  const isChipSelected = (chip: QuickChipItem): boolean => {
    switch (chip.kind) {
      case "category":
        return selectedCategory === chip.label;
      case "under300":
        return underThreeHundred;
      case "petFriendly":
        return petFriendlyOnly;
      case "quiet":
        return quietOnly;
      case "hotTub":
        return hotTubOnly;
    }
  };

  const toggleFavorite = (id: string) => {
    const isSaved = favoriteIds.includes(id);
    Haptics.selectionAsync();
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    posthog?.capture("stay_favorite_toggled", {
      stay_id: id,
      saved: !isSaved,
      source: "search_results",
    });
  };

  const handleApplyFilters = (next: SearchFilterValues) => {
    Haptics.selectionAsync();
    setSelectedCategory(next.category);
    setMaxPrice(next.maxPrice);
    setMinGuests(next.minGuests);
    setPetFriendlyOnly(next.petFriendlyOnly);
    setHotTubOnly(next.hotTubOnly);
    setQuietOnly(next.quietOnly);
    bumpFilterSearch();
  };

  const activeSortLabel =
    SORT_OPTIONS.find((option) => option.value === sort)?.label ?? "Best match";

  const hasExtraModalFilters =
    minGuests !== null || (maxPrice !== null && maxPrice !== 299);

  return (
    <View className="flex-1 bg-surface-white dark:bg-surface-dark">
      <StatusBar style="dark" />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + spacing.sm,
          paddingBottom: insets.bottom + 112,
        }}
      >
        {/* Top Back + Search Pill Header */}
        <View className="flex-row items-center gap-sm px-xl pb-md">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => {
              Haptics.selectionAsync();
              if (router.canGoBack()) {
                router.back();
              } else {
                router.navigate("/home");
              }
            }}
            className="h-12 w-12 items-center justify-center rounded-full bg-surface-gray dark:bg-surface-subtle-dark"
            style={({ pressed }) => ({
              borderRadius: radius.full,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <AppIcon icon={ChevronLeft} size="lg" tone="primary" />
          </Pressable>

          <View className="flex-1">
            <View
              className="flex-row items-center gap-sm rounded-full bg-surface-gray pl-base pr-sm dark:bg-surface-subtle-dark"
              style={{ height: 48, borderRadius: radius.full }}
            >
              <AppIcon icon={Search} size="md" tone="primary" />
              <TextInput
                value={draftQuery}
                onChangeText={setDraftQuery}
                onSubmitEditing={handleSubmitQuery}
                returnKeyType="search"
                placeholder="Search stays, places, vibes..."
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Search stays"
                className="type-body flex-1 py-0 text-text-primary dark:text-text-primary-dark"
                style={{
                  fontFamily: fontFamilies.regular,
                  color: colors.textPrimary,
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open filters"
                onPress={() => {
                  Haptics.selectionAsync();
                  setFiltersModalOpen(true);
                }}
                hitSlop={6}
                className="relative h-9 w-9 items-center justify-center rounded-full"
                style={({ pressed }) => ({
                  borderRadius: radius.full,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <AppIcon icon={SlidersHorizontal} size="md" tone="primary" />
                {hasExtraModalFilters ? (
                  <View
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-lavender-accent"
                    style={{ borderRadius: radius.full }}
                  />
                ) : null}
              </Pressable>
            </View>
          </View>
        </View>

        {/* Single Horizontal Quick-Filter Chip Row */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            gap: spacing.sm,
          }}
        >
          {QUICK_CHIPS.map((chip) => (
            <Chip
              key={chip.key}
              label={chip.label}
              size="sm"
              accent="lavender"
              selected={isChipSelected(chip)}
              onPress={() => handleQuickChipPress(chip)}
            />
          ))}
        </ScrollView>

        {/* Count & Inline Sort Selector */}
        <View className="flex-row items-center justify-between px-xl pb-md pt-base">
          <AppText variant="caption" className="font-sans-medium">
            {loading && stays.length === 0
              ? "Searching stays..."
              : `${stays.length} ${stays.length === 1 ? "stay" : "stays"}`}
          </AppText>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${activeSortLabel}`}
            onPress={() => {
              Haptics.selectionAsync();
              setSortModalOpen(true);
            }}
            hitSlop={6}
            className="flex-row items-center gap-xs"
            style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
          >
            <AppText variant="caption" tone="secondary">
              Sort by
            </AppText>
            <AppText variant="caption" className="font-sans-bold">
              {activeSortLabel}
            </AppText>
            <AppIcon icon={ChevronDown} size="sm" tone="primary" />
          </Pressable>
        </View>

        {/* Results, Loading, Error, or Empty State */}
        <View className="gap-md px-xl">
          {error ? (
            <Card padding="lg" className="gap-md">
              <Alert variant="error" message={error} />
              <Button variant="primary" size="md" title="Try again" onPress={reload} />
            </Card>
          ) : loading && stays.length === 0 ? (
            <Card padding="lg" className="items-center gap-md py-2xl">
              <ActivityIndicator color={colors.textPrimary} />
              <AppText variant="caption" tone="secondary">
                Finding the best matching stays...
              </AppText>
            </Card>
          ) : stays.length === 0 ? (
            <Card padding="lg" className="items-center gap-md py-2xl">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-lavender-tint dark:bg-lavender-tint-dark">
                <AppIcon icon={Search} size="lg" tone="lavender" />
              </View>
              <View className="items-center gap-xs">
                <AppText variant="title">No matching stays</AppText>
                <AppText variant="caption" tone="secondary" className="text-center">
                  Try adjusting your price limit, location, or active filters.
                </AppText>
              </View>
              <Button
                variant="primary"
                size="md"
                title="Clear filters"
                onPress={handleClearFilters}
              />
            </Card>
          ) : (
            <View className="gap-md" style={{ opacity: loading ? 0.65 : 1 }}>
              {stays.map((stay) => (
                <ListingCard
                  key={stay.id}
                  title={stay.title}
                  location={stay.location}
                  rating={stay.rating}
                  reviewCount={stay.reviewCount}
                  pricePerNight={`$${stay.pricePerNight}`}
                  imageUri={stay.imageUri}
                  amenities={stay.amenities.slice(0, 2)}
                  favorited={favoriteIds.includes(stay.id)}
                  onToggleFavorite={() => toggleFavorite(stay.id)}
                  onPress={() => {
                    posthog?.capture("stay_selected", {
                      stay_id: stay.id,
                      stay_category: stay.category,
                      source: "search_results",
                    });
                    router.push({
                      pathname: "/stay/[id]",
                      params: { id: stay.id },
                    });
                  }}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <SearchFiltersModal
        visible={filtersModalOpen}
        values={{
          category: selectedCategory,
          maxPrice,
          minGuests,
          petFriendlyOnly,
          hotTubOnly,
          quietOnly,
        }}
        onClose={() => setFiltersModalOpen(false)}
        onApply={handleApplyFilters}
        onReset={handleClearFilters}
      />

      <SearchSortModal
        visible={sortModalOpen}
        value={sort}
        onClose={() => setSortModalOpen(false)}
        onSelect={(nextSort) => {
          Haptics.selectionAsync();
          setSort(nextSort);
          posthog?.capture("stay_search_filter_changed", {
            filter_name: "sort",
            filter_value: nextSort,
          });
          bumpFilterSearch();
        }}
      />
    </View>
  );
}
