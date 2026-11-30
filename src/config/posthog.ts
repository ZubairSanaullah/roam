import Constants from "expo-constants";
import PostHog, { type PostHogCustomStorage } from "posthog-react-native";

const projectToken = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;

function createSafeStorage(): PostHogCustomStorage {
  const memoryStorage = new Map<string, string>();

  const getWebStorage = (): Storage | undefined => {
    try {
      if (typeof globalThis.localStorage !== "undefined") {
        return globalThis.localStorage;
      }
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
    return undefined;
  };

  return {
    getItem(key: string) {
      const webStorage = getWebStorage();
      if (webStorage) {
        try {
          return webStorage.getItem(key);
        } catch {
          // Fall back to in-memory storage if localStorage is blocked.
        }
      }
      return memoryStorage.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      const webStorage = getWebStorage();
      if (webStorage) {
        try {
          webStorage.setItem(key, value);
          return;
        } catch {
          // Fall back to in-memory storage if localStorage is full or blocked.
        }
      }
      memoryStorage.set(key, value);
    },
  };
}

function createPostHogClient(): PostHog | undefined {
  if (!projectToken || !host) {
    return undefined;
  }

  try {
    return new PostHog(projectToken, {
      host,
      customStorage: createSafeStorage(),
      logs: {
        serviceName: "roam",
        environment: __DEV__ ? "development" : "production",
      },
    });
  } catch (error) {
    if (__DEV__) {
      console.error("Failed to initialize PostHog:", error);
    }
    return undefined;
  }
}

if (__DEV__) {
  if (!projectToken) {
    console.error(
      "POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured",
    );
  }

  if (!host) {
    console.error(
      "POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_HOST is configured",
    );
  }
}

export const posthog = createPostHogClient();
