import type { LucideIcon } from "lucide-react-native";
import Car from "lucide-react-native/icons/car";
import Clock from "lucide-react-native/icons/clock";
import FileText from "lucide-react-native/icons/file-text";
import HelpCircle from "lucide-react-native/icons/help-circle";
import PawPrint from "lucide-react-native/icons/paw-print";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import type { LiveStayDetail, LiveStayPolicy } from "@/lib/sanity";

export type AskTopicId =
  | "cancellation"
  | "pets"
  | "check_in"
  | "house_rules"
  | "safety_parking"
  | "support";

export interface AskTopicChip {
  id: Exclude<AskTopicId, "support">;
  label: string;
  question: string;
  icon: LucideIcon;
}

export interface AskAnswerCard {
  id: string;
  topicId: AskTopicId;
  topicLabel: string;
  sourceLabel: string;
  summary?: string;
  exactText: string;
  isFallback?: boolean;
}

export type AskChatMessage =
  | {
      id: string;
      role: "guest";
      text: string;
    }
  | {
      id: string;
      role: "stay";
      cards: AskAnswerCard[];
    };

export const ASK_TOPIC_CHIPS: readonly AskTopicChip[] = [
  {
    id: "cancellation",
    label: "Cancellation",
    question: "What is the cancellation policy for this stay?",
    icon: FileText,
  },
  {
    id: "pets",
    label: "Pets",
    question: "Are pets allowed, and are there any pet rules?",
    icon: PawPrint,
  },
  {
    id: "check_in",
    label: "Check-in",
    question: "What are the check-in and check-out times?",
    icon: Clock,
  },
  {
    id: "house_rules",
    label: "House rules",
    question: "What are the house rules and quiet hours?",
    icon: ShieldCheck,
  },
  {
    id: "safety_parking",
    label: "Parking & safety",
    question: "What should I know about parking and safety?",
    icon: Car,
  },
] as const;

const TOPIC_META: Record<AskTopicId, { label: string; icon: LucideIcon }> = {
  cancellation: { label: "Cancellation", icon: FileText },
  pets: { label: "Pets", icon: PawPrint },
  check_in: { label: "Check-in & Access", icon: Clock },
  house_rules: { label: "House Rules", icon: ShieldCheck },
  safety_parking: { label: "Parking & Safety", icon: Car },
  support: { label: "Roam Support", icon: HelpCircle },
};

export function getAskTopicMeta(topicId: AskTopicId): { label: string; icon: LucideIcon } {
  return TOPIC_META[topicId];
}

const SAMPLE_POLICY_FALLBACKS: Record<
  Exclude<AskTopicId, "support">,
  { sourceLabel: string; summary: string; exactText: string }
> = {
  cancellation: {
    sourceLabel: "Roam Flexible Cancellation Policy",
    summary: "Full refund up to 7 days before check-in.",
    exactText:
      "Guests receive a 100% refund if they cancel at least 7 days before the listed check-in time. Cancellations between 7 days and 48 hours before check-in receive a 50% nightly refund.",
  },
  pets: {
    sourceLabel: "Roam Pet Policy",
    summary: "Up to 2 dogs welcome with no extra pet fee.",
    exactText:
      "Up to 2 house-trained dogs are welcome on the property at no additional pet fee. Please keep pets off beds and upholstered furniture, and clean up all waste in outdoor areas.",
  },
  check_in: {
    sourceLabel: "Stay Check-in Details",
    summary: "Self check-in via smart keypad from 3:00 PM; check-out by 11:00 AM.",
    exactText:
      "Check-in begins at 3:00 PM with a private smart keypad code sent 24 hours before arrival. Check-out is 11:00 AM unless late check-out is confirmed in advance.",
  },
  house_rules: {
    sourceLabel: "Roam House Rules Policy",
    summary: "Quiet hours run 10:00 PM to 7:00 AM; no parties or indoor smoking.",
    exactText:
      "Quiet hours are observed nightly from 10:00 PM to 7:00 AM. Parties, events, and indoor smoking or vaping are not permitted anywhere on the property.",
  },
  safety_parking: {
    sourceLabel: "Roam Safety & Parking Policy",
    summary: "Dedicated driveway parking for 2 vehicles; exterior smoke and CO alarms.",
    exactText:
      "Private off-street driveway parking is available for up to 2 vehicles. Smoke alarms, carbon monoxide detectors, and a first-aid kit are installed on site.",
  },
};

function policyToCard(
  policy: LiveStayPolicy,
  topicId: Exclude<AskTopicId, "support">,
  cardId: string,
): AskAnswerCard {
  return {
    id: cardId,
    topicId,
    topicLabel: TOPIC_META[topicId].label,
    sourceLabel: policy.title,
    summary: policy.summary,
    exactText: policy.exactText,
  };
}

function buildTopicCard(
  topicId: Exclude<AskTopicId, "support">,
  stay: LiveStayDetail | null | undefined,
  cardId: string,
): AskAnswerCard {
  if (stay) {
    const matchingPolicy = stay.policies.find((policy) => policy.category === topicId);

    if (topicId === "check_in") {
      if (matchingPolicy) {
        return {
          id: cardId,
          topicId,
          topicLabel: TOPIC_META.check_in.label,
          sourceLabel: `${matchingPolicy.title} · Stay Details`,
          summary: `Check-in ${stay.checkInTime} · Check-out ${stay.checkOutTime}`,
          exactText: matchingPolicy.exactText,
        };
      }
      return {
        id: cardId,
        topicId,
        topicLabel: TOPIC_META.check_in.label,
        sourceLabel: `${stay.title} · Stay Details`,
        exactText: `Check-in is ${stay.checkInTime} and check-out is ${stay.checkOutTime}.`,
      };
    }

    if (topicId === "pets" && !stay.petFriendly && !matchingPolicy) {
      return {
        id: cardId,
        topicId,
        topicLabel: TOPIC_META.pets.label,
        sourceLabel: `${stay.title} · Stay Details`,
        exactText: "Pets are not permitted at this stay.",
      };
    }

    if (matchingPolicy) {
      return policyToCard(matchingPolicy, topicId, cardId);
    }

    const noteMatch = stay.staySpecificNotes.find((note) => {
      const text = `${note.title} ${note.detail}`.toLowerCase();
      if (topicId === "safety_parking") {
        return /\b(park|driveway|car|ev|charger|snow|awd|safety|alarm|gate)\b/.test(text);
      }
      if (topicId === "house_rules") {
        return /\b(quiet|rule|smoke|party|noise|hot tub|fire)\b/.test(text);
      }
      if (topicId === "pets") {
        return /\b(pet|dog|cat|leash|yard)\b/.test(text);
      }
      return false;
    });

    if (noteMatch) {
      return {
        id: cardId,
        topicId,
        topicLabel: TOPIC_META[topicId].label,
        sourceLabel: `Host Note · ${noteMatch.title}`,
        exactText: noteMatch.detail,
      };
    }
  }

  const fallback = SAMPLE_POLICY_FALLBACKS[topicId];
  return {
    id: cardId,
    topicId,
    topicLabel: TOPIC_META[topicId].label,
    sourceLabel: fallback.sourceLabel,
    summary: fallback.summary,
    exactText: fallback.exactText,
  };
}

function detectTopicsFromQuestion(question: string): Exclude<AskTopicId, "support">[] {
  const normalized = question.toLowerCase();
  const matched: Exclude<AskTopicId, "support">[] = [];

  if (/\b(cancel|cancellation|refund|rebook|reschedule)\b/.test(normalized)) {
    matched.push("cancellation");
  }
  if (/\b(pet|pets|dog|dogs|cat|cats|animal|pup)\b/.test(normalized)) {
    matched.push("pets");
  }
  if (
    /\b(check[- ]?in|check[- ]?out|arrival|arrive|depart|departure|early|late|key|keypad|lock|access)\b/.test(
      normalized,
    )
  ) {
    matched.push("check_in");
  }
  if (
    /\b(rule|rules|quiet|noise|party|parties|event|smoke|smoking|vape|curfew|music)\b/.test(
      normalized,
    )
  ) {
    matched.push("house_rules");
  }
  if (
    /\b(park|parking|car|driveway|garage|ev|charger|safety|alarm|camera|snow|awd|lockbox|pool|hot tub)\b/.test(
      normalized,
    )
  ) {
    matched.push("safety_parking");
  }

  return matched;
}

/**
 * Builds the initial sample conversation shown when opening the Ask chat screen.
 */
export function buildInitialAskMessages(stay?: LiveStayDetail | null): AskChatMessage[] {
  return [
    {
      id: "sample-guest-1",
      role: "guest",
      text: "Can I bring my dog, and what is the cancellation policy?",
    },
    {
      id: "sample-stay-1",
      role: "stay",
      cards: [
        buildTopicCard("pets", stay, "sample-card-pets"),
        buildTopicCard("cancellation", stay, "sample-card-cancellation"),
      ],
    },
  ];
}

/**
 * Resolves a tapped topic chip or guest question into one answer card per
 * matched topic with its source label, or a support fallback card if no policy applies.
 */
export function buildSampleAskReply(
  question: string,
  stay?: LiveStayDetail | null,
  topicId?: Exclude<AskTopicId, "support">,
  replyPrefix = "reply",
): AskAnswerCard[] {
  if (topicId) {
    return [buildTopicCard(topicId, stay, `${replyPrefix}-${topicId}`)];
  }

  const matchedTopics = detectTopicsFromQuestion(question);

  if (matchedTopics.length > 0) {
    return matchedTopics.map((matchedId) =>
      buildTopicCard(matchedId, stay, `${replyPrefix}-${matchedId}`),
    );
  }

  return [
    {
      id: `${replyPrefix}-support`,
      topicId: "support",
      topicLabel: TOPIC_META.support.label,
      sourceLabel: "Roam Support",
      exactText:
        "No stay detail or policy on file covers that question yet. Review the full policies list or contact Roam support for confirmation before booking.",
      isFallback: true,
    },
  ];
}
