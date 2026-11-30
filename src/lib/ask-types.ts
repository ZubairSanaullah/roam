import type { LucideIcon } from "lucide-react-native";
import Car from "lucide-react-native/icons/car";
import Clock from "lucide-react-native/icons/clock";
import FileText from "lucide-react-native/icons/file-text";
import HelpCircle from "lucide-react-native/icons/help-circle";
import PawPrint from "lucide-react-native/icons/paw-print";
import ShieldCheck from "lucide-react-native/icons/shield-check";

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
      role: "loading";
      question: string;
    }
  | {
      id: string;
      role: "stay";
      cards: AskAnswerCard[];
    }
  | {
      id: string;
      role: "error";
      question: string;
      topicId?: Exclude<AskTopicId, "support">;
      error: string;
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
  return TOPIC_META[topicId] ?? TOPIC_META.support;
}
