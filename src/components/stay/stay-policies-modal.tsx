import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Clock from "lucide-react-native/icons/clock";
import FileText from "lucide-react-native/icons/file-text";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import X from "lucide-react-native/icons/x";
import { AppIcon, AppText, Button, Card } from "@/components/ui";
import type { LiveStayNote, LiveStayPolicy } from "@/lib/sanity";
import { radius, spacing } from "@/theme";

interface StayPoliciesModalProps {
  visible: boolean;
  stayTitle: string;
  checkInTime: string;
  checkOutTime: string;
  policies: readonly LiveStayPolicy[];
  staySpecificNotes: readonly LiveStayNote[];
  focusCategory?: "all" | "cancellation";
  onClose: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  cancellation: "Cancellation",
  house_rules: "House Rules",
  pets: "Pets",
  check_in: "Check-in & Access",
  safety_parking: "Safety & Parking",
};

/**
 * Bottom-sheet modal presenting canonical word-for-word Sanity policies,
 * check-in/out times, and stay-specific rules, plus a coming-soon Q&A note.
 */
export function StayPoliciesModal({
  visible,
  stayTitle,
  checkInTime,
  checkOutTime,
  policies,
  staySpecificNotes,
  focusCategory = "all",
  onClose,
}: StayPoliciesModalProps) {
  const insets = useSafeAreaInsets();

  const orderedPolicies =
    focusCategory === "cancellation"
      ? [
          ...policies.filter((p) => p.category === "cancellation"),
          ...policies.filter((p) => p.category !== "cancellation"),
        ]
      : policies;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close policies backdrop"
          className="flex-1"
          onPress={onClose}
        />
        <View
          className="w-full rounded-t-2xl bg-surface-white dark:bg-surface-elevated-dark"
          style={{
            width: "100%",
            maxHeight: "86%",
            borderTopLeftRadius: radius["2xl"],
            borderTopRightRadius: radius["2xl"],
            paddingBottom: Math.max(insets.bottom, spacing.lg),
          }}
        >
          <View className="flex-row items-center justify-between border-b border-border-gray px-xl py-base dark:border-border-dark">
            <View className="flex-1 pr-md">
              <AppText variant="title">
                {focusCategory === "cancellation"
                  ? "Cancellation & policies"
                  : "Policies & house rules"}
              </AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={1}>
                {stayTitle}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close policies"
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
              gap: spacing.base,
            }}
          >
            <Card padding="md" className="flex-row items-center gap-sm">
              <AppIcon icon={Clock} size="sm" tone="primary" />
              <AppText variant="caption" className="font-sans-medium">
                Check-in {checkInTime} · Check-out {checkOutTime}
              </AppText>
            </Card>

            {orderedPolicies.map((policy) => {
              const isHighlighted =
                focusCategory === "cancellation" && policy.category === "cancellation";
              const categoryLabel = CATEGORY_LABELS[policy.category] ?? "Policy";

              return (
                <Card
                  key={policy._id}
                  variant={isHighlighted ? "lavender" : "default"}
                  padding="md"
                  className="gap-xs"
                >
                  <View className="flex-row items-center justify-between gap-sm">
                    <View className="flex-1 flex-row items-center gap-sm">
                      <AppIcon
                        icon={policy.category === "cancellation" ? FileText : ShieldCheck}
                        size="sm"
                        tone={isHighlighted ? "lavender" : "primary"}
                      />
                      <AppText variant="caption" className="flex-1 font-sans-bold">
                        {policy.title}
                      </AppText>
                    </View>
                    <AppText variant="label" tone="secondary">
                      {categoryLabel}
                    </AppText>
                  </View>

                  <AppText variant="caption" className="font-sans-medium">
                    {policy.summary}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {policy.exactText}
                  </AppText>
                </Card>
              );
            })}

            {staySpecificNotes.length > 0 ? (
              <View className="gap-sm pt-xs">
                <AppText variant="caption" className="font-sans-bold">
                  Stay-specific notes
                </AppText>
                {staySpecificNotes.map((note) => (
                  <Card key={note._key} variant="subtle" padding="md" className="gap-xs">
                    <AppText variant="caption" className="font-sans-bold">
                      {note.title}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {note.detail}
                    </AppText>
                  </Card>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View className="border-t border-border-gray px-xl pt-base dark:border-border-dark">
            <Button variant="primary" size="md" title="Done" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
