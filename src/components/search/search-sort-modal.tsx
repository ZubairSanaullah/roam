import { Modal, Pressable, View } from "react-native";
import Check from "lucide-react-native/icons/check";
import { AppIcon, AppText } from "@/components/ui";
import type { StaySort } from "@/data/stays";
import { radius } from "@/theme";

export const SORT_OPTIONS: readonly { value: StaySort; label: string; description: string }[] = [
  {
    value: "recommended",
    label: "Best match",
    description: "Semantic relevance paired with guest ratings",
  },
  {
    value: "rating_desc",
    label: "Top rated",
    description: "Highest guest rating and review count first",
  },
  {
    value: "price_asc",
    label: "Lowest price",
    description: "Most affordable nightly rates first",
  },
] as const;

interface SearchSortModalProps {
  visible: boolean;
  value: StaySort;
  onClose: () => void;
  onSelect: (next: StaySort) => void;
}

export function SearchSortModal({ visible, value, onClose, onSelect }: SearchSortModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close sort menu"
        className="flex-1 items-center justify-center bg-black/40 px-xl"
        onPress={onClose}
      >
        <Pressable
          onPress={(event) => event.stopPropagation()}
          className="w-full rounded-2xl bg-surface-white p-lg shadow-raised dark:bg-surface-elevated-dark"
          style={{ maxWidth: 384, width: "100%", borderRadius: radius["2xl"] }}
        >
          <AppText variant="title" className="pb-md">
            Sort stays
          </AppText>

          <View className="gap-sm">
            {SORT_OPTIONS.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  className={[
                    "flex-row items-center justify-between gap-md rounded-xl p-md",
                    selected
                      ? "bg-lavender-tint dark:bg-lavender-tint-dark"
                      : "bg-surface-gray dark:bg-surface-subtle-dark",
                  ].join(" ")}
                  style={{ borderRadius: radius.md }}
                >
                  <View className="flex-1 gap-xs">
                    <AppText variant="body" className="font-sans-semibold">
                      {option.label}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {option.description}
                    </AppText>
                  </View>
                  {selected ? <AppIcon icon={Check} size="md" tone="primary" /> : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
