import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";
import { useThemeColors } from "@/theme";

export default function ProtectedAppLayout() {
  const colors = useThemeColors();
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  if (!isSignedIn) {
    return <Redirect href="/" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.surface },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="stay/[id]"
        options={{
          presentation: "card",
          headerShown: false,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <Stack.Screen
        name="stay/[id]/ask"
        options={{
          presentation: "card",
          headerShown: false,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
    </Stack>
  );
}
