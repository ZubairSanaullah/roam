import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Award from "lucide-react-native/icons/award";
import BedDouble from "lucide-react-native/icons/bed-double";
import CheckCircle2 from "lucide-react-native/icons/check-circle-2";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Clock from "lucide-react-native/icons/clock";
import FileText from "lucide-react-native/icons/file-text";
import Heart from "lucide-react-native/icons/heart";
import MapPin from "lucide-react-native/icons/map-pin";
import MessageSquareMore from "lucide-react-native/icons/message-square-more";
import ShareIcon from "lucide-react-native/icons/share";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Star from "lucide-react-native/icons/star";
import Users from "lucide-react-native/icons/users";
import { StayHostModal } from "@/components/stay/stay-host-modal";
import { StayPoliciesModal } from "@/components/stay/stay-policies-modal";
import {
  Alert,
  AppIcon,
  AppText,
  Badge,
  Button,
  Card,
  PressableScale,
} from "@/components/ui";
import { posthog } from "@/config/posthog";
import { useLiveStay } from "@/hooks/use-stays";
import { palette, radius, spacing, useThemeColors } from "@/theme";

const HERO_HEIGHT = 336;
const ESTIMATED_NIGHTS = 3;

export default function StayDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { width: windowWidth } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const { stay, loading, error, reload } = useLiveStay(id);
  const [saved, setSaved] = useState(false);
  const [bookingNotice, setBookingNotice] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [policiesModalFocus, setPoliciesModalFocus] = useState<"all" | "cancellation" | null>(
    null,
  );
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [galleryWidth, setGalleryWidth] = useState(0);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const trackedStayIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!stay || trackedStayIdRef.current === stay.id) return;
    trackedStayIdRef.current = stay.id;
    posthog?.capture("stay_opened", {
      stay_id: stay.id,
      stay_category: stay.category,
      price_per_night: stay.pricePerNight,
      policy_count: stay.policies.length,
      is_superhost: Boolean(stay.host?.isSuperhost),
    });
  }, [stay]);

  const handleBack = () => {
    Haptics.selectionAsync();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.navigate("/home");
    }
  };

  const handleGalleryScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const pageWidth = galleryWidth > 0 ? galleryWidth : windowWidth;
    if (pageWidth <= 0) return;
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    if (nextIndex !== activePhotoIndex) {
      setActivePhotoIndex(nextIndex);
    }
  };

  const handleShare = async () => {
    if (!stay) return;
    Haptics.selectionAsync();
    const message = `${stay.title} in ${stay.location} · $${stay.pricePerNight}/night on Roam`;

    try {
      if (Platform.OS === "web") {
        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
          await navigator.share({ title: stay.title, text: message });
          return;
        }
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          setShareNotice("Listing link summary copied to clipboard.");
          return;
        }
      }
      await Share.share({ title: stay.title, message });
    } catch {
      // User dismissed share sheet or share API unavailable.
    }
  };

  const handleToggleFavorite = () => {
    if (!stay) return;
    const nextSaved = !saved;
    Haptics.selectionAsync();
    setSaved(nextSaved);
    posthog?.capture("stay_favorite_toggled", {
      stay_id: stay.id,
      saved: nextSaved,
      source: "stay_detail",
    });
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-md bg-surface-white px-xl dark:bg-surface-dark">
        <StatusBar style="dark" />
        <ActivityIndicator color={colors.textPrimary} />
        <AppText variant="caption" tone="secondary">
          Loading stay details...
        </AppText>
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 justify-center gap-md bg-surface-white px-xl dark:bg-surface-dark">
        <StatusBar style="dark" />
        <Alert variant="error" message={error} />
        <View className="flex-row gap-sm">
          <Button variant="primary" size="md" title="Try again" className="flex-1" onPress={reload} />
          <Button variant="subtle" size="md" title="Go back" onPress={handleBack} />
        </View>
      </View>
    );
  }

  if (!stay) {
    return (
      <View className="flex-1 justify-center bg-surface-white px-xl dark:bg-surface-dark">
        <StatusBar style="dark" />
        <Card padding="lg" className="items-center gap-md">
          <AppText variant="title">Stay not found</AppText>
          <AppText variant="caption" tone="secondary" className="text-center">
            This listing may have been unpublished or moved.
          </AppText>
          <Button variant="primary" size="md" title="Go back" onPress={handleBack} />
        </Card>
      </View>
    );
  }

  const pageWidth = galleryWidth > 0 ? galleryWidth : windowWidth;
  const topAmenities = stay.amenities.slice(0, 4);
  const cancellationPolicy =
    stay.policies.find((policy) => policy.category === "cancellation") ?? stay.policies[0];
  const houseRulePolicies = stay.policies.filter(
    (policy) => policy._id !== cancellationPolicy?._id,
  );
  const bedroomLabel = stay.bedrooms === 0 ? "Studio" : `${stay.bedrooms} bd`;
  const hostInitial = stay.host?.name.charAt(0).toUpperCase() || "R";
  const estimatedTotal = stay.pricePerNight * ESTIMATED_NIGHTS;

  return (
    <View className="flex-1 bg-surface-white dark:bg-surface-dark">
      <StatusBar style="light" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing["2xl"] }}
      >
        {/* Full-bleed Hero Gallery */}
        <View
          onLayout={(event) => setGalleryWidth(event.nativeEvent.layout.width)}
          className="relative w-full bg-surface-gray dark:bg-surface-subtle-dark"
          style={{ height: HERO_HEIGHT }}
        >
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleGalleryScroll}
            onScroll={handleGalleryScroll}
            scrollEventThrottle={32}
          >
            {stay.images.map((image) => (
              <View key={image._key} style={{ width: pageWidth, height: HERO_HEIGHT }}>
                <Image
                  source={{ uri: image.url }}
                  contentFit="cover"
                  transition={200}
                  style={StyleSheet.absoluteFill}
                  accessibilityLabel={image.alt}
                />
              </View>
            ))}
          </ScrollView>

          {/* Floating Back, Share, and Favorite Controls */}
          <View
            className="absolute left-0 right-0 flex-row items-center justify-between px-xl"
            style={{ top: Math.max(insets.top + spacing.sm, spacing.base) }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={handleBack}
              hitSlop={6}
              className="h-11 w-11 items-center justify-center rounded-full bg-surface-white shadow-raised"
              style={({ pressed }) => ({
                borderRadius: radius.full,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <AppIcon icon={ChevronLeft} size="lg" tone="onAccent" />
            </Pressable>

            <View className="flex-row items-center gap-sm">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share stay"
                onPress={handleShare}
                hitSlop={6}
                className="h-11 w-11 items-center justify-center rounded-full bg-surface-white shadow-raised"
                style={({ pressed }) => ({
                  borderRadius: radius.full,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <AppIcon icon={ShareIcon} size="md" tone="onAccent" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={saved ? "Remove from saved stays" : "Save stay"}
                accessibilityState={{ selected: saved }}
                onPress={handleToggleFavorite}
                hitSlop={6}
                className="h-11 w-11 items-center justify-center rounded-full bg-surface-white shadow-raised"
                style={({ pressed }) => ({
                  borderRadius: radius.full,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Heart
                  size={20}
                  strokeWidth={1.85}
                  color={saved ? colors.errorFg : palette.textPrimary}
                  fill={saved ? colors.errorFg : "transparent"}
                />
              </Pressable>
            </View>
          </View>

          {/* Bottom-right Photo Counter Pill */}
          {stay.images.length > 0 ? (
            <View
              className="absolute bottom-base right-base rounded-full bg-card-scrim px-md py-xs"
              style={{ borderRadius: radius.full }}
            >
              <AppText variant="label" tone="onOverlay" className="font-sans-semibold">
                {Math.min(activePhotoIndex + 1, stay.images.length)} / {stay.images.length}
              </AppText>
            </View>
          ) : null}
        </View>

        {/* Main Content */}
        <View className="gap-lg px-xl pt-lg">
          {/* Title, Location & Rating Box */}
          <View className="flex-row items-start justify-between gap-md">
            <View className="flex-1 gap-xs">
              <AppText variant="heading" className="font-sans-extrabold">
                {stay.title}
              </AppText>

              <View className="flex-row items-center gap-xs pt-xs">
                <AppIcon icon={MapPin} size="sm" tone="primary" />
                <AppText variant="caption" tone="secondary" numberOfLines={1} className="flex-1">
                  {stay.location}
                </AppText>
              </View>
            </View>

            <View
              className="items-center justify-center rounded-lg bg-surface-gray px-md py-sm dark:bg-surface-subtle-dark"
              style={{ borderRadius: radius.lg, borderCurve: "continuous", minWidth: 74 }}
            >
              <View className="flex-row items-center gap-xs">
                <Star
                  size={15}
                  strokeWidth={1.85}
                  color={colors.primary}
                  fill={colors.primary}
                />
                <AppText variant="body" className="font-sans-bold">
                  {stay.rating}
                </AppText>
              </View>
              <AppText variant="label" tone="secondary">
                ({stay.reviewCount})
              </AppText>
            </View>
          </View>

          {/* 4-Column Amenity Highlights Strip */}
          {topAmenities.length > 0 ? (
            <View className="flex-row items-start justify-between gap-sm">
              {topAmenities.map((amenity) => (
                <View key={amenity.label} className="flex-1 items-center gap-xs px-xs">
                  <AppIcon icon={amenity.icon} size={22} tone="primary" strokeWidth={1.75} />
                  <AppText
                    variant="label"
                    className="text-center font-sans-medium"
                    numberOfLines={2}
                  >
                    {amenity.label}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}

          {/* Lavender Policy Cards */}
          <View className="gap-md">
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Ask about policies"
              onPress={() => {
                Haptics.selectionAsync();
                router.push({ pathname: "/stay/[id]/ask", params: { id: stay.id } });
              }}
              pressedScale={0.985}
              className="flex-row items-center gap-md rounded-xl bg-lavender-tint px-base py-md dark:bg-lavender-tint-dark"
              style={{ borderRadius: radius.xl, borderCurve: "continuous" }}
            >
              <View
                className="h-11 w-11 items-center justify-center rounded-md bg-lavender-badge dark:bg-lavender-badge-dark"
                style={{ borderRadius: radius.md, borderCurve: "continuous" }}
              >
                <AppIcon icon={MessageSquareMore} size="md" tone="lavender" />
              </View>
              <View className="flex-1 gap-0.5">
                <AppText variant="body" className="font-sans-bold">
                  Ask about policies
                </AppText>
                <AppText variant="caption" tone="secondary">
                  Cancellation, house rules, pets, check-in and more.
                </AppText>
              </View>
              <AppIcon icon={ChevronRight} size="md" tone="lavender" />
            </PressableScale>

            {cancellationPolicy ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`View ${cancellationPolicy.title}`}
                onPress={() => {
                  Haptics.selectionAsync();
                  setPoliciesModalFocus("cancellation");
                }}
                pressedScale={0.985}
                className="flex-row items-center gap-md rounded-xl bg-lavender-tint px-base py-md dark:bg-lavender-tint-dark"
                style={{ borderRadius: radius.xl, borderCurve: "continuous" }}
              >
                <View
                  className="h-11 w-11 items-center justify-center rounded-md bg-lavender-badge dark:bg-lavender-badge-dark"
                  style={{ borderRadius: radius.md, borderCurve: "continuous" }}
                >
                  <AppIcon icon={FileText} size="md" tone="lavender" />
                </View>
                <View className="flex-1 gap-0.5">
                  <AppText variant="body" className="font-sans-bold">
                    {cancellationPolicy.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary" numberOfLines={2}>
                    {cancellationPolicy.summary}
                  </AppText>
                </View>
                <AppIcon icon={ChevronRight} size="md" tone="lavender" />
              </PressableScale>
            ) : null}
          </View>

          {/* Host Row */}
          {stay.host ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Hosted by ${stay.host.name}`}
              onPress={() => {
                Haptics.selectionAsync();
                setHostModalOpen(true);
              }}
              pressedScale={0.985}
              className="flex-row items-center gap-md border-b border-t border-border-gray py-base dark:border-border-dark"
            >
              <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-badge-yellow-bg">
                {stay.host.avatarUrl ? (
                  <Image
                    source={{ uri: stay.host.avatarUrl }}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                    accessibilityLabel={stay.host.avatarAlt || stay.host.name}
                  />
                ) : (
                  <AppText variant="title" tone="onAccent">
                    {hostInitial}
                  </AppText>
                )}
              </View>

              <View className="flex-1 gap-0.5">
                <AppText variant="body" className="font-sans-bold">
                  Hosted by {stay.host.name}
                </AppText>
                <View className="flex-row items-center gap-xs">
                  {stay.host.isSuperhost ? (
                    <>
                      <AppIcon icon={Award} size={14} tone="secondary" />
                      <AppText variant="caption" tone="secondary">
                        Superhost
                      </AppText>
                    </>
                  ) : (
                    <AppText variant="caption" tone="secondary">
                      {stay.host.responseTime
                        ? `Responds ${stay.host.responseTime}`
                        : "Verified host"}
                    </AppText>
                  )}
                </View>
              </View>

              <AppIcon icon={ChevronRight} size="md" tone="primary" />
            </PressableScale>
          ) : null}

          {/* Below-the-fold Live Sanity Content */}
          <View className="gap-sm">
            <View className="flex-row flex-wrap items-center gap-md">
              <View className="flex-row items-center gap-xs">
                <AppIcon icon={Users} size="sm" tone="secondary" />
                <AppText variant="caption" tone="secondary">
                  Up to {stay.maxGuests} guests
                </AppText>
              </View>
              <View className="flex-row items-center gap-xs">
                <AppIcon icon={BedDouble} size="sm" tone="secondary" />
                <AppText variant="caption" tone="secondary">
                  {bedroomLabel} · {stay.beds} {stay.beds === 1 ? "bed" : "beds"} ·{" "}
                  {stay.bathrooms} {stay.bathrooms === 1 ? "bath" : "baths"}
                </AppText>
              </View>
            </View>

            {stay.tagline ? (
              <AppText variant="title" className="pt-xs font-sans-semibold">
                {stay.tagline}
              </AppText>
            ) : null}

            <AppText variant="body" tone="secondary">
              {stay.description}
            </AppText>
          </View>

          {stay.highlights.length > 0 ? (
            <Card variant="subtle" padding="md" className="gap-sm">
              <AppText variant="caption" className="font-sans-bold">
                Highlights
              </AppText>
              {stay.highlights.map((highlight) => (
                <View key={highlight} className="flex-row items-start gap-sm">
                  <AppIcon icon={CheckCircle2} size="sm" tone="success" />
                  <AppText variant="caption" tone="secondary" className="flex-1">
                    {highlight}
                  </AppText>
                </View>
              ))}
            </Card>
          ) : null}

          {stay.amenities.length > 4 ? (
            <View className="gap-sm">
              <AppText variant="title">All amenities</AppText>
              <View className="flex-row flex-wrap gap-sm">
                {stay.amenities.map((amenity) => (
                  <Badge
                    key={amenity.label}
                    label={amenity.label}
                    variant="neutral"
                    icon={amenity.icon}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {stay.sleepingArrangements.length > 0 ? (
            <View className="gap-sm">
              <AppText variant="title">Where you will sleep</AppText>
              <View className="flex-row flex-wrap gap-sm">
                {stay.sleepingArrangements.map((room) => (
                  <Card key={room._key} padding="md" className="min-w-36 flex-1 gap-xs">
                    <AppIcon icon={BedDouble} size="sm" tone="primary" />
                    <AppText variant="caption" className="font-sans-bold">
                      {room.roomName}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {room.bedDetails}
                    </AppText>
                  </Card>
                ))}
              </View>
            </View>
          ) : null}

          {stay.neighborhoodOverview ? (
            <View className="gap-xs">
              <AppText variant="title">Neighborhood</AppText>
              <AppText variant="body" tone="secondary">
                {stay.neighborhoodOverview}
              </AppText>
            </View>
          ) : null}

          {/* House Rules & Cancellation Policy Section */}
          <View className="gap-sm">
            <AppText variant="title">House rules & cancellation policy</AppText>

            <Card padding="md" className="flex-row items-center gap-sm">
              <AppIcon icon={Clock} size="sm" tone="primary" />
              <AppText variant="caption" className="font-sans-medium">
                Check-in {stay.checkInTime} · Check-out {stay.checkOutTime}
              </AppText>
            </Card>

            {cancellationPolicy ? (
              <Card variant="lavender" padding="md" className="gap-xs">
                <View className="flex-row items-center gap-sm">
                  <AppIcon icon={FileText} size="sm" tone="lavender" />
                  <AppText variant="caption" className="flex-1 font-sans-bold">
                    {cancellationPolicy.title}
                  </AppText>
                </View>
                <AppText variant="caption" className="font-sans-medium">
                  {cancellationPolicy.summary}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {cancellationPolicy.exactText}
                </AppText>
              </Card>
            ) : null}

            {houseRulePolicies.map((policy) => (
              <Card key={policy._id} padding="md" className="gap-xs">
                <View className="flex-row items-center gap-sm">
                  <AppIcon icon={ShieldCheck} size="sm" tone="primary" />
                  <AppText variant="caption" className="flex-1 font-sans-bold">
                    {policy.title}
                  </AppText>
                </View>
                <AppText variant="caption" className="font-sans-medium">
                  {policy.summary}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {policy.exactText}
                </AppText>
              </Card>
            ))}

            {stay.staySpecificNotes.map((note) => (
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
        </View>
      </ScrollView>

      {/* Sticky Bottom Booking Bar */}
      <View
        className="gap-sm border-t border-border-gray bg-surface-white px-xl pt-md dark:border-border-dark dark:bg-surface-elevated-dark"
        style={{ paddingBottom: Math.max(insets.bottom, spacing.base) }}
      >
        {bookingNotice ? (
          <Alert
            variant="info"
            message="Booking is coming soon. Reservations and payments are not available yet."
            onDismiss={() => setBookingNotice(false)}
          />
        ) : null}

        {shareNotice ? (
          <Alert
            variant="success"
            message={shareNotice}
            onDismiss={() => setShareNotice(null)}
          />
        ) : null}

        <View className="flex-row items-center justify-between gap-md">
          <View>
            <View className="flex-row items-baseline gap-xs">
              <AppText variant="heading" className="font-sans-extrabold">
                ${stay.pricePerNight}
              </AppText>
              <AppText variant="caption" tone="primary">
                / night
              </AppText>
            </View>
            <AppText variant="caption" tone="secondary">
              ${estimatedTotal} total · {ESTIMATED_NIGHTS} nights
            </AppText>
          </View>

          <Button
            variant="primary"
            size="lg"
            title="Book this stay"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setBookingNotice(true);
            }}
          />
        </View>
      </View>

      <StayPoliciesModal
        visible={policiesModalFocus !== null}
        stayTitle={stay.title}
        checkInTime={stay.checkInTime}
        checkOutTime={stay.checkOutTime}
        policies={stay.policies}
        staySpecificNotes={stay.staySpecificNotes}
        focusCategory={policiesModalFocus ?? "all"}
        onClose={() => setPoliciesModalFocus(null)}
      />

      <StayHostModal
        visible={hostModalOpen}
        host={stay.host}
        onClose={() => setHostModalOpen(false)}
      />
    </View>
  );
}
