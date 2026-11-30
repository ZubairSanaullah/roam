import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import X from "lucide-react-native/icons/x";
import { AppIcon, AppText, Button, Chip, Stepper, Toggle } from "@/components/ui";
import { STAY_CATEGORIES, type StayCategory } from "@/data/stays";
import { radius, spacing } from "@/theme";

export interface SearchFilterValues {
  category: StayCategory;
  maxPrice: number | null;
  minGuests: number | null;
  petFriendlyOnly: boolean;
  hotTubOnly: boolean;
  quietOnly: boolean;
}

interface SearchFiltersModalProps {
  visible: boolean;
  values: SearchFilterValues;
  onClose: () => void;
  onApply: (next: SearchFilterValues) => void;
  onReset: () => void;
}

const PRICE_PRESETS: readonly { label: string; value: number | null }[] = [
  { label: "Any price", value: null },
  { label: "Under $200", value: 199 },
  { label: "Under $300", value: 299 },
  { label: "Under $450", value: 449 },
] as const;

export function SearchFiltersModal({
  visible,
  values,
  onClose,
  onApply,
  onReset,
}: SearchFiltersModalProps) {
  const insets = useSafeAreaInsets();
  const [prevVisible, setPrevVisible] = useState(visible);
  const [draft, setDraft] = useState<SearchFilterValues>(values);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setDraft(values);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close filters backdrop"
          className="flex-1"
          onPress={onClose}
        />
        <View
          className="w-full rounded-t-2xl bg-surface-white dark:bg-surface-elevated-dark"
          style={{
            width: "100%",
            maxHeight: "82%",
            borderTopLeftRadius: radius["2xl"],
            borderTopRightRadius: radius["2xl"],
            paddingBottom: Math.max(insets.bottom, spacing.lg),
          }}
        >
          <View className="flex-row items-center justify-between border-b border-border-gray px-xl py-base dark:border-border-dark">
            <AppText variant="title">Filters</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              onPress={onClose}
              className="h-9 w-9 items-center justify-center rounded-full bg-surface-gray dark:bg-surface-subtle-dark"
              style={{ borderRadius: radius.full }}
            >
              <AppIcon icon={X} size="sm" tone="primary" />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: spacing.xl,
              paddingVertical: spacing.lg,
              gap: spacing.xl,
            }}
          >
            <View className="gap-sm">
              <AppText variant="title">Stay type</AppText>
              <View className="flex-row flex-wrap gap-sm">
                {STAY_CATEGORIES.map((category) => (
                  <Chip
                    key={category}
                    label={category}
                    size="sm"
                    selected={draft.category === category}
                    onPress={() => setDraft((prev) => ({ ...prev, category }))}
                  />
                ))}
              </View>
            </View>

            <View className="gap-sm">
              <AppText variant="title">Price per night</AppText>
              <View className="flex-row flex-wrap gap-sm">
                {PRICE_PRESETS.map((preset) => (
                  <Chip
                    key={preset.label}
                    label={preset.label}
                    size="sm"
                    selected={draft.maxPrice === preset.value}
                    onPress={() => setDraft((prev) => ({ ...prev, maxPrice: preset.value }))}
                  />
                ))}
              </View>
            </View>

            <View className="flex-row items-center justify-between gap-base">
              <View className="flex-1 gap-xs">
                <AppText variant="title">Guests</AppText>
                <AppText variant="caption" tone="secondary">
                  Minimum number of guests the stay accommodates
                </AppText>
              </View>
              <Stepper
                value={draft.minGuests ?? 1}
                min={1}
                max={12}
                label="Minimum guests"
                onChange={(next) =>
                  setDraft((prev) => ({ ...prev, minGuests: next <= 1 ? null : next }))
                }
              />
            </View>

            <View className="gap-base">
              <AppText variant="title">Amenities & vibe</AppText>

              <View className="flex-row items-center justify-between gap-base">
                <View className="flex-1">
                  <AppText variant="body" className="font-sans-medium">
                    Pet Friendly
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Stays that welcome dogs and pets
                  </AppText>
                </View>
                <Toggle
                  value={draft.petFriendlyOnly}
                  accessibilityLabel="Pet Friendly"
                  onValueChange={(next) =>
                    setDraft((prev) => ({ ...prev, petFriendlyOnly: next }))
                  }
                />
              </View>

              <View className="flex-row items-center justify-between gap-base">
                <View className="flex-1">
                  <AppText variant="body" className="font-sans-medium">
                    Hot Tub
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Private hot tub or spa on site
                  </AppText>
                </View>
                <Toggle
                  value={draft.hotTubOnly}
                  accessibilityLabel="Hot Tub"
                  onValueChange={(next) =>
                    setDraft((prev) => ({ ...prev, hotTubOnly: next }))
                  }
                />
              </View>

              <View className="flex-row items-center justify-between gap-base">
                <View className="flex-1">
                  <AppText variant="body" className="font-sans-medium">
                    Quiet & Secluded
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Prioritize peaceful, private surroundings
                  </AppText>
                </View>
                <Toggle
                  value={draft.quietOnly}
                  accessibilityLabel="Quiet & Secluded"
                  onValueChange={(next) =>
                    setDraft((prev) => ({ ...prev, quietOnly: next }))
                  }
                />
              </View>
            </View>
          </ScrollView>

          <View className="flex-row items-center justify-between gap-md border-t border-border-gray px-xl pt-base dark:border-border-dark">
            <Button
              variant="ghost"
              size="md"
              title="Reset all"
              onPress={() => {
                onReset();
                onClose();
              }}
            />
            <Button
              variant="primary"
              size="md"
              title="Show stays"
              className="flex-1"
              onPress={() => {
                onApply(draft);
                onClose();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
