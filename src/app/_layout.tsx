import { ClerkProvider, useUser } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import "../../global.css";

import { useEffect, useRef } from "react";
import { Appearance, Platform } from "react-native";
import { Stack, usePathname } from "expo-router";
import { DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PostHogErrorBoundary, PostHogProvider, usePostHog } from "posthog-react-native";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { posthog } from "@/config/posthog";
import { fontFamilies, useThemeColors } from "@/theme";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

if (!publishableKey) {
  throw new Error(
    "Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY. Add your key to .env.local.\nRun: 1) clerk auth login  2) clerk link  3) clerk env pull, then restart the dev server.",
  );
}

SplashScreen.preventAutoHideAsync();

if (Platform.OS !== "web" && typeof Appearance.setColorScheme === "function") {
  Appearance.setColorScheme("light");
}

function PostHogScreenTracking() {
  const posthogClient = usePostHog();
  const pathname = usePathname();
  const previousPathname = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (previousPathname.current === pathname) {
      return;
    }

    posthogClient.screen(pathname, {
      previous_screen: previousPathname.current ?? null,
    });
    previousPathname.current = pathname;
  }, [pathname, posthogClient]);

  return null;
}

function PostHogIdentity() {
  const posthogClient = usePostHog();
  const { isLoaded, user } = useUser();
  const identifiedUserId = useRef<string | undefined>(undefined);
  const hasResolvedIdentity = useRef(false);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    if (!user) {
      if (!hasResolvedIdentity.current || identifiedUserId.current) {
        posthogClient.reset();
        identifiedUserId.current = undefined;
      }
      hasResolvedIdentity.current = true;
      return;
    }

    if (identifiedUserId.current === user.id) {
      hasResolvedIdentity.current = true;
      return;
    }

    if (identifiedUserId.current) {
      posthogClient.reset();
    }

    const email = user.primaryEmailAddress?.emailAddress;
    const name = user.fullName;

    posthogClient.identify(user.id, {
      $set: {
        ...(email ? { email } : {}),
        ...(name ? { name } : {}),
      },
    });
    identifiedUserId.current = user.id;
    hasResolvedIdentity.current = true;
  }, [isLoaded, posthogClient, user]);

  return null;
}

export default function RootLayout() {
  const colors = useThemeColors();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  const navigator = (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontFamily: fontFamilies.bold,
          color: colors.textPrimary,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.appBackground },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(app)" options={{ headerShown: false }} />
      <Stack.Screen name="design-system" options={{ title: "Roam Design System" }} />
    </Stack>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={DefaultTheme}>
        <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
          {posthog ? (
            <PostHogProvider client={posthog}>
              <PostHogScreenTracking />
              <PostHogIdentity />
              <PostHogErrorBoundary>{navigator}</PostHogErrorBoundary>
            </PostHogProvider>
          ) : (
            navigator
          )}
        </ClerkProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
