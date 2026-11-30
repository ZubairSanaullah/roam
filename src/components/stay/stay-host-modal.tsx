import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Award from "lucide-react-native/icons/award";
import X from "lucide-react-native/icons/x";
import { AppIcon, AppText, Badge, Button, Card } from "@/components/ui";
import type { LiveStayHost } from "@/lib/sanity";
import { radius, spacing } from "@/theme";

interface StayHostModalProps {
  visible: boolean;
  host: LiveStayHost | undefined;
  onClose: () => void;
}

/**
 * Bottom-sheet modal showing host details, Superhost status, response time, and bio.
 */
export function StayHostModal({ visible, host, onClose }: StayHostModalProps) {
  const insets = useSafeAreaInsets();
  if (!host) return null;

  const hostInitial = host.name.charAt(0).toUpperCase() || "R";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close host details backdrop"
          className="flex-1"
          onPress={onClose}
        />
        <View
          className="w-full rounded-t-2xl bg-surface-white dark:bg-surface-elevated-dark"
          style={{
            width: "100%",
            borderTopLeftRadius: radius["2xl"],
            borderTopRightRadius: radius["2xl"],
            paddingBottom: Math.max(insets.bottom, spacing.lg),
          }}
        >
          <View className="flex-row items-center justify-between border-b border-border-gray px-xl py-base dark:border-border-dark">
            <AppText variant="title">About your host</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close host details"
              onPress={onClose}
              className="h-9 w-9 items-center justify-center rounded-full bg-surface-gray dark:bg-surface-subtle-dark"
              style={{ borderRadius: radius.full }}
            >
              <AppIcon icon={X} size="sm" tone="primary" />
            </Pressable>
          </View>

          <View className="gap-base px-xl py-lg">
            <View className="flex-row items-center gap-md">
              <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-badge-yellow-bg">
                {host.avatarUrl ? (
                  <Image
                    source={{ uri: host.avatarUrl }}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                    accessibilityLabel={host.avatarAlt || host.name}
                  />
                ) : (
                  <AppText variant="title" tone="onAccent">
                    {hostInitial}
                  </AppText>
                )}
              </View>

              <View className="flex-1 gap-xs">
                <View className="flex-row flex-wrap items-center gap-sm">
                  <AppText variant="title">{host.name}</AppText>
                  {host.isSuperhost ? (
                    <Badge label="Superhost" variant="yellow" icon={Award} />
                  ) : null}
                </View>
                <AppText variant="caption" tone="secondary">
                  {host.responseTime ? `Responds ${host.responseTime}` : "Verified host"}
                  {host.memberSince ? ` · Hosting since ${host.memberSince}` : ""}
                </AppText>
              </View>
            </View>

            {host.bio ? (
              <Card variant="subtle" padding="md">
                <AppText variant="body" tone="secondary">
                  {host.bio}
                </AppText>
              </Card>
            ) : null}

            <Button variant="primary" size="md" title="Close" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
