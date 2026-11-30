import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import FileText from "lucide-react-native/icons/file-text";
import MessageSquare from "lucide-react-native/icons/message-square";
import { StayAskAnswerCard } from "@/components/stay/stay-ask-answer-card";
import { StayPoliciesModal } from "@/components/stay/stay-policies-modal";
import { AppIcon, AppText, Chip, PressableScale } from "@/components/ui";
import {
  ASK_TOPIC_CHIPS,
  buildInitialAskMessages,
  buildSampleAskReply,
  type AskChatMessage,
  type AskTopicChip,
} from "@/data/stay-ask-samples";
import { useLiveStay } from "@/hooks/use-stays";
import { fontFamilies, radius, spacing, useThemeColors } from "@/theme";

export default function StayAskScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { stay } = useLiveStay(id);

  const [extraMessages, setExtraMessages] = useState<AskChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const [policiesModalOpen, setPoliciesModalOpen] = useState(false);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextTurnRef = useRef(1);

  const messages = useMemo(
    () => [...buildInitialAskMessages(stay), ...extraMessages],
    [stay, extraMessages],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [messages.length]);

  const handleBack = () => {
    Haptics.selectionAsync();
    if (router.canGoBack()) {
      router.back();
    } else if (id) {
      router.navigate({ pathname: "/stay/[id]", params: { id } });
    } else {
      router.navigate("/home");
    }
  };

  const appendQuestionAndReply = (
    questionText: string,
    topicId?: AskTopicChip["id"],
  ) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;

    const turn = nextTurnRef.current;
    nextTurnRef.current += 1;

    const guestMessage: AskChatMessage = {
      id: `guest-${turn}`,
      role: "guest",
      text: trimmed,
    };

    const replyCards = buildSampleAskReply(trimmed, stay, topicId, `reply-${turn}`);
    const stayReply: AskChatMessage = {
      id: `stay-${turn}`,
      role: "stay",
      cards: replyCards,
    };

    setExtraMessages((prev) => [...prev, guestMessage, stayReply]);
  };

  const handleTopicChipPress = (chip: AskTopicChip) => {
    Haptics.selectionAsync();
    appendQuestionAndReply(chip.question, chip.id);
  };

  const handleSendDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDraft("");
    appendQuestionAndReply(trimmed);
  };

  const canSend = draft.trim().length > 0;
  const subtitle = stay ? `${stay.title} · ${stay.location}` : "Policies and stay details";

  return (
    <View className="flex-1 bg-surface-white dark:bg-surface-dark">
      <StatusBar style="dark" />

      {/* Top Navigation Header */}
      <View
        className="flex-row items-center gap-md border-b border-border-gray bg-surface-white px-xl pb-md dark:border-border-dark dark:bg-surface-elevated-dark"
        style={{ paddingTop: Math.max(insets.top + spacing.sm, spacing.base) }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleBack}
          hitSlop={6}
          className="h-10 w-10 items-center justify-center rounded-full bg-surface-gray dark:bg-surface-subtle-dark"
          style={({ pressed }) => ({
            borderRadius: radius.full,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <AppIcon icon={ChevronLeft} size="md" tone="primary" />
        </Pressable>

        <View className="flex-1 gap-0.5">
          <AppText variant="title">Ask about this stay</AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>

        {stay ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all policies"
            onPress={() => {
              Haptics.selectionAsync();
              setPoliciesModalOpen(true);
            }}
            hitSlop={6}
            className="h-10 w-10 items-center justify-center rounded-full bg-lavender-tint dark:bg-lavender-tint-dark"
            style={({ pressed }) => ({
              borderRadius: radius.full,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <AppIcon icon={FileText} size="sm" tone="lavender" />
          </Pressable>
        ) : null}
      </View>

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Chat Thread */}
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.base,
            gap: spacing.base,
          }}
        >
          <View
            className="rounded-lg bg-surface-gray px-md py-sm dark:bg-surface-subtle-dark"
            style={{ borderRadius: radius.lg, borderCurve: "continuous" }}
          >
            <AppText variant="label" tone="secondary" className="text-center">
              Sample preview. Answers show one card per topic with its source instead of a written paragraph.
            </AppText>
          </View>

          {messages.map((message) => {
            if (message.role === "guest") {
              return (
                <View
                  key={message.id}
                  className="max-w-[84%] self-end rounded-xl bg-lavender px-base py-md"
                  style={{ borderRadius: radius.xl, borderCurve: "continuous" }}
                >
                  <AppText variant="caption" tone="onAccent" className="font-sans-semibold">
                    {message.text}
                  </AppText>
                </View>
              );
            }

            return (
              <View key={message.id} className="gap-sm">
                {message.cards.map((card) => (
                  <StayAskAnswerCard
                    key={card.id}
                    card={card}
                    onViewPolicies={stay ? () => setPoliciesModalOpen(true) : undefined}
                  />
                ))}
              </View>
            );
          })}
        </ScrollView>

        {/* Pinned Topic Chips + Message Input Composer */}
        <View
          className="gap-sm border-t border-border-gray bg-surface-white pt-sm dark:border-border-dark dark:bg-surface-elevated-dark"
          style={{ paddingBottom: Math.max(insets.bottom, spacing.md) }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: spacing.xl,
              gap: spacing.sm,
            }}
          >
            {ASK_TOPIC_CHIPS.map((chip) => (
              <Chip
                key={chip.id}
                size="sm"
                icon={chip.icon}
                label={chip.label}
                onPress={() => handleTopicChipPress(chip)}
              />
            ))}
          </ScrollView>

          <View className="px-xl">
            <View
              className={[
                "min-h-13 flex-row items-center gap-sm rounded-full pl-base pr-xs",
                focused
                  ? "border-2 border-lavender bg-lavender-tint/40 dark:bg-lavender-tint-dark/60"
                  : "border border-border-gray bg-surface-gray dark:border-border-dark dark:bg-surface-subtle-dark",
              ].join(" ")}
              style={{ borderRadius: radius.full }}
            >
              <AppIcon
                icon={MessageSquare}
                size="md"
                tone={focused ? "lavender" : "secondary"}
              />

              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={handleSendDraft}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="Ask about pets, check-in, rules..."
                placeholderTextColor={colors.textSecondary}
                selectionColor={colors.lavenderAccent}
                returnKeyType="send"
                autoCorrect
                className="type-caption flex-1 py-md text-text-primary dark:text-text-primary-dark"
                style={{
                  fontFamily: fontFamilies.regular,
                  color: colors.textPrimary,
                }}
                accessibilityLabel="Ask a question about this stay"
              />

              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Send question"
                disabled={!canSend}
                onPress={handleSendDraft}
                hitSlop={6}
                pressedScale={0.94}
                className={[
                  "h-10 w-10 items-center justify-center rounded-full",
                  canSend
                    ? "bg-primary-yellow"
                    : "bg-border-gray dark:bg-border-dark",
                ].join(" ")}
                style={{
                  borderRadius: radius.full,
                  opacity: canSend ? 1 : 0.6,
                }}
              >
                <AppIcon
                  icon={ArrowUp}
                  size="md"
                  tone={canSend ? "onAccent" : "secondary"}
                />
              </PressableScale>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      {stay ? (
        <StayPoliciesModal
          visible={policiesModalOpen}
          stayTitle={stay.title}
          checkInTime={stay.checkInTime}
          checkOutTime={stay.checkOutTime}
          policies={stay.policies}
          staySpecificNotes={stay.staySpecificNotes}
          focusCategory="all"
          onClose={() => setPoliciesModalOpen(false)}
        />
      ) : null}
    </View>
  );
}
