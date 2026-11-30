import { Pressable, View } from "react-native";
import BookOpen from "lucide-react-native/icons/book-open";
import { AppIcon, AppText, Card } from "@/components/ui";
import { getAskTopicMeta, type AskAnswerCard } from "@/data/stay-ask-samples";
import { radius } from "@/theme";

export interface StayAskAnswerCardProps {
  card: AskAnswerCard;
  onViewPolicies?: () => void;
}

/**
 * Renders one structured answer card per topic with its source label and
 * verbatim stay or policy text instead of a written conversational paragraph.
 */
export function StayAskAnswerCard({ card, onViewPolicies }: StayAskAnswerCardProps) {
  const { icon } = getAskTopicMeta(card.topicId);
  const isFallback = Boolean(card.isFallback);

  return (
    <Card
      variant={isFallback ? "subtle" : "default"}
      padding="md"
      elevated={!isFallback}
      className="gap-sm"
    >
      <View className="flex-row flex-wrap items-center justify-between gap-sm">
        <View className="flex-row items-center gap-sm">
          <View
            className={[
              "h-8 w-8 items-center justify-center rounded-md",
              isFallback
                ? "bg-surface-white dark:bg-surface-elevated-dark"
                : "bg-lavender-tint dark:bg-lavender-tint-dark",
            ].join(" ")}
            style={{ borderRadius: radius.md, borderCurve: "continuous" }}
          >
            <AppIcon
              icon={icon}
              size="sm"
              tone={isFallback ? "secondary" : "lavender"}
            />
          </View>
          <AppText variant="caption" className="font-sans-bold">
            {card.topicLabel}
          </AppText>
        </View>

        <View
          className={[
            "flex-row items-center gap-xs rounded-full px-sm py-xs",
            isFallback
              ? "bg-surface-white dark:bg-surface-elevated-dark"
              : "bg-lavender-tint dark:bg-lavender-tint-dark",
          ].join(" ")}
          style={{ borderRadius: radius.full }}
        >
          <AppIcon
            icon={BookOpen}
            size={12}
            tone={isFallback ? "secondary" : "lavender"}
          />
          <AppText
            variant="label"
            tone={isFallback ? "secondary" : "lavender"}
            className="font-sans-semibold"
            numberOfLines={1}
          >
            Source: {card.sourceLabel}
          </AppText>
        </View>
      </View>

      {card.summary ? (
        <AppText variant="caption" className="font-sans-semibold">
          {card.summary}
        </AppText>
      ) : null}

      <AppText variant="caption" tone="secondary">
        {card.exactText}
      </AppText>

      {isFallback && onViewPolicies ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View full policies"
          onPress={onViewPolicies}
          className="self-start pt-xs"
        >
          <AppText variant="label" tone="lavender" className="font-sans-bold">
            View full policies
          </AppText>
        </Pressable>
      ) : null}
    </Card>
  );
}
