import type { EventLocationType, EventStatus, QuestionType } from "@space-kharagpur/api";

// Labels for the Forms & Attendance screens. One list each, so every screen
// shows the same words in the same order.

export const EVENT_STATUS_LABEL: Record<EventStatus, { label: string; tone: "good" | "muted" | "warn" | "bad" }> = {
  draft: { label: "Draft", tone: "muted" },
  published: { label: "Published", tone: "good" },
  canceled: { label: "Canceled", tone: "bad" },
  completed: { label: "Completed", tone: "warn" },
};

export const EVENT_STATUS_OPTIONS = (["draft", "published", "completed", "canceled"] as const).map((value) => ({
  value,
  label: EVENT_STATUS_LABEL[value].label,
}));

export const LOCATION_OPTIONS: readonly { value: EventLocationType; label: string }[] = [
  { value: "physical", label: "Physical" },
  { value: "virtual", label: "Virtual" },
  { value: "hybrid", label: "Hybrid" },
];

export const QUESTION_TYPES: readonly { value: QuestionType; label: string; hasOptions: boolean }[] = [
  { value: "short_text", label: "Short answer", hasOptions: false },
  { value: "long_text", label: "Paragraph", hasOptions: false },
  { value: "single_choice", label: "Multiple choice", hasOptions: true },
  { value: "multi_choice", label: "Checkboxes", hasOptions: true },
  { value: "dropdown", label: "Dropdown", hasOptions: true },
  { value: "number", label: "Number", hasOptions: false },
  { value: "date", label: "Date", hasOptions: false },
  { value: "rating", label: "Rating 1–5", hasOptions: false },
];

export const questionTypeHasOptions = (type: QuestionType) =>
  QUESTION_TYPES.find((t) => t.value === type)?.hasOptions ?? false;

/** The fixed fields every registration form asks, before the custom questions. */
export const FIXED_REGISTRATION_FIELDS = [
  "Name",
  "Email",
  "Phone",
  "Roll No",
  "Hall",
  "Year",
  "Position",
  "Category",
] as const;
