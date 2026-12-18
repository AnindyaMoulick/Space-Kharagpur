// Hand-written types mirroring supabase/schema.sql.
// Kept in sync manually since this environment has no Supabase CLI to
// generate them (see docs/follow-up.md).

export type ServiceType = "open" | "closed";
export type VolunteerStatus = "confirmed" | "pending" | "rejected";
export type NotificationType = "general" | "reminder";
export type DevoteeGender = "male" | "female";
/** Strip spaces/hyphens so Aadhaar is stored as 12 plain digits. */
export function normalizeAadhaarNumber(value: string): string {
  return value.replace(/[\s-]+/g, "");
}

/** True when the input is exactly 12 digits (ignoring spaces/hyphens). */
export function isValidAadhaarNumber(value: string): boolean {
  return /^\d{12}$/.test(normalizeAadhaarNumber(value));
}

/** Format a 12-digit Aadhaar as "1234 5678 9012" for display. */
export function formatAadhaarNumber(value: string | null | undefined): string {
  if (!value) return "";
  const digits = normalizeAadhaarNumber(value);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

/**
 * Private Aadhaar card number stored separately from `devotees` so RLS can
 * restrict reads to the owner, admins and Yatra organisers (`manage_yatras`).
 */
export type DevoteeIdProof = {
  devotee_id: string;
  aadhaar_number: string | null;
  updated_at: string;
};
export type PushPlatform = "ios" | "android" | "web";
export type SevaShift = "morning" | "midday" | "evening";
export type SevaCategory = "altar" | "kitchen_prep" | "kitchen_cleaning" | "maintenance";
export type SevaEligibility = "open_to_all" | "experienced_only" | "pujari_approval";

// `type` (not `interface`) throughout: interfaces have no implicit index
// signature, so they fail the `Record<string, unknown>` constraint
// supabase-js's GenericTable requires — that mismatch silently degrades
// every table to `never` instead of raising a clear error.
export type Devotee = {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  appsheet_id: string | null;
  gender: DevoteeGender | null;
  age: number | null;
  /** YYYY-MM-DD; optional, filled in from Profile. */
  date_of_birth: string | null;
  /** Free text; optional, filled in from Profile. */
  spiritual_guide: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  /** Set when an admin removed this devotee (soft remove; restorable). */
  removed_at: string | null;
  removed_by: string | null;
  /** Chosen app theme id (apps/mobile/src/theme/themes.ts); null = default. */
  theme: string | null;
  /** Opt-in for the "new Darshan published" push. */
  darshan_notifications_enabled: boolean;
  /** Opt-in for the "new class on the channel" push. */
  class_notifications_enabled: boolean;
  created_at: string;
};

export type Service = {
  id: string;
  title: string;
  description: string | null;
  type: ServiceType;
  capacity: number | null;
  deadline: string | null;
  created_at: string;
};

export type ServiceVolunteer = {
  id: string;
  service_id: string;
  devotee_id: string;
  status: VolunteerStatus;
  /** When the row became confirmed (null while pending or rejected). */
  confirmed_at?: string | null;
  /** Set by the devotee to stop further deadline reminders for this assignment. */
  completed_at: string | null;
  reminder_24h_sent: boolean;
  reminder_12h_sent: boolean;
  reminder_5h_sent: boolean;
  reminder_1h_sent: boolean;
  created_at: string;
};

/**
 * One seva slot on one calendar day. Separate from Service on purpose: a
 * Service is an open-ended opportunity you apply to, a DailySeva is a slot
 * that's either free or taken the moment it's tapped.
 */
export type DailySeva = {
  id: string;
  /** ISO date string ("YYYY-MM-DD"), not a timestamp — a slot belongs to a day. */
  seva_date: string;
  shift: SevaShift;
  title: string;
  category: SevaCategory;
  /**
   * The line under the title on the card. Usually the category's own label,
   * but sometimes narrower than the fixed category list can express ("Next
   * Day Prep", "Night Closure"). Null falls back to the category label.
   */
  subcategory: string | null;
  /** Postgres `time` — "05:00:00", not a full timestamp. */
  start_time: string;
  end_time: string;
  capacity: number;
  eligibility: SevaEligibility;
  /**
   * Devotees who signed up at the temple desk instead of in the app. They
   * occupy real slots, so they count toward capacity, but have no booking
   * row. Never returned to the client — it's folded into slots_booked.
   */
  offline_booked: number;
  /** Drives the "URGENT NEED" tag — a temple-side judgement, not a fill ratio. */
  is_urgent: boolean;
  created_by: string | null;
  created_at: string;
};

/**
 * What the schedule screen actually renders: a DailySeva with its occupancy
 * resolved. `slots_booked` counts everyone (offline_booked + booking rows),
 * which only daily_sevas_for_date() can see — RLS hides other devotees'
 * bookings from a client-side count.
 */
export type ScheduledSeva = Omit<DailySeva, "offline_booked"> & {
  slots_booked: number;
  is_booked_by_me: boolean;
};

/** A ScheduledSeva the caller has booked, carrying the booking row's own id. */
export type BookedSeva = ScheduledSeva & {
  booking_id: string;
  booked_at: string;
};

export type DailySevaBooking = {
  id: string;
  seva_id: string;
  devotee_id: string;
  created_at: string;
};

export type ServiceComment = {
  id: string;
  service_id: string;
  devotee_id: string;
  message: string;
  parent_comment_id: string | null;
  created_at: string;
};

/** Where a class or audio track came from — an admin's own entry, or the YouTube channel sync. */
export type ContentSource = "manual" | "youtube";

/**
 * The Video tab's top-level grouping. Add one here and it appears
 * everywhere — the section manager's picker, the add-class form, the
 * browse screen — with no migration: `classes.category` and
 * `class_sections.category` are plain text columns precisely so this list
 * is the only place a category is declared.
 *
 * "other" is the catch-all and should stay last; unfiled synced videos
 * (category null) are shown under it.
 */
export const CLASS_CATEGORIES = [
  { key: "bhagavad_gita", label: "Bhagavad Gita" },
  { key: "bhagavatam", label: "Bhagavatam" },
  { key: "other", label: "Other" },
] as const;

export type ClassCategory = (typeof CLASS_CATEGORIES)[number]["key"];

/** Display name for a stored category slug, tolerant of one added after this build shipped. */
export function classCategoryLabel(key: string | null | undefined): string {
  if (!key) return "Other";
  const known = CLASS_CATEGORIES.find((category) => category.key === key);
  if (known) return known.label;
  return key
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** A section of the Video tab — "Chapter 1" under Bhagavad Gita, say. */
export type ClassSection = {
  id: string;
  name: string;
  category: string;
  /** Sort order within its category; ties fall back to name. */
  position: number;
  /**
   * Set when this section mirrors a YouTube playlist: the sync files that
   * playlist's items into this section. Null = a manual-only section.
   */
  youtube_playlist_id: string | null;
  /**
   * "youtube" for a section the sync created from a channel playlist,
   * "manual" for one an admin typed. Only a "youtube" section ever follows
   * a playlist rename, and only until an admin edits it.
   */
  source: "manual" | "youtube";
  created_at: string;
  updated_at: string;
};

/** A point in a video the scrubber can be divided at. `t` is seconds in. */
export type Chapter = {
  t: number;
  label: string;
};

/**
 * An admin's chapters win outright when they exist — null (not []) is what
 * "nobody has overridden this" looks like, which is why the column is
 * nullable and this is a coalesce rather than a merge.
 */
export function resolveChapters(item: {
  chapters_manual: Chapter[] | null;
  chapters_auto: Chapter[];
}): Chapter[] {
  return item.chapters_manual ?? item.chapters_auto ?? [];
}

export type SchoolClass = {
  id: string;
  title: string;
  /** Mirrors the section's category when one is set; null = not filed yet. */
  category: string | null;
  section_id: string | null;
  /** Manual sort order within the section; equal values fall back to created_at desc. */
  position: number;
  youtube_id: string;
  source: ContentSource;
  /**
   * Synced rows can't be hard-deleted — the video is still on the channel,
   * so the next sync would re-insert it. Admin delete hides them instead;
   * every listing filters on hidden = false.
   */
  hidden: boolean;
  /**
   * Which admin added it. Null on YouTube-synced rows and on anything
   * predating the column — record-keeping only, since every write to this
   * table is admin-only.
   */
  created_by: string | null;
  /** For synced rows this is the video's YouTube publish time, not the insert time. */
  created_at: string;
  /**
   * Equality with created_at is the sync's "no human has edited this row"
   * test, which is why the metadata refresh never stamps it.
   */
  updated_at: string;

  // ---- videos.list metadata, refreshed on every sync -----------------

  description: string;
  /** Null on rows that predate the metadata sync — distinct from a real 0. */
  duration_s: number | null;
  thumb_url: string | null;
  view_count: number;
  published_at: string | null;
  /** duration_s <= 60. Filtered out of listings; never conflated with hidden. */
  is_short: boolean;
  /** Whether the "new class" push has already gone out for this row. */
  notified: boolean;
  /** Parsed from the description by the sync. See resolveChapters(). */
  chapters_auto: Chapter[];
  /** An admin's override, authored in the app. Null = no override. */
  chapters_manual: Chapter[] | null;
  /**
   * Set when the channel stopped listing this video. Distinct from
   * `hidden`, which means an admin deleted it here — the app should be
   * able to tell "YouTube lost it" from "we removed it".
   */
  removed_at: string | null;
};

/** One row per section (plus a `section_id: null` row for unsorted videos) from class_section_overview(). */
export type ClassSectionOverview = {
  section_id: string | null;
  video_count: number;
  latest_youtube_id: string | null;
  latest_created_at: string | null;
};

export type AudioFolder = {
  id: string;
  name: string;
  source: ContentSource;
  /** Set only on the folder mirroring the synced YouTube audio playlist. */
  youtube_playlist_id: string | null;
  created_at: string;
};

export type AudioTrack = {
  id: string;
  title: string;
  /** null = ungrouped — not in any folder. */
  folder_id: string | null;
  /**
   * Path within the "audio" storage bucket, not a full URL — see
   * getAudioPublicUrl(). Null on synced tracks, which stream from YouTube
   * instead of having a file of their own (exactly one of this and
   * youtube_id is set — the DB enforces it).
   */
  storage_path: string | null;
  youtube_id: string | null;
  source: ContentSource;
  /** Same soft-delete reasoning as SchoolClass.hidden. */
  hidden: boolean;
  created_at: string;
};

/** Single-row bookkeeping the sync-youtube edge function writes after each run. */
export type YoutubeSyncState = {
  id: number;
  uploads_playlist_id: string | null;
  last_run_at: string | null;
  last_success_at: string | null;
  last_status: string | null;
  last_error: string | null;
  videos_added: number;
  audio_added: number;
};

export type DevicePushToken = {
  id: string;
  devotee_id: string;
  expo_push_token: string;
  platform: PushPlatform;
  created_at: string;
  updated_at: string;
};

export type YatraStatus = "open" | "closed" | "completed";

export type Yatra = {
  id: string;
  name: string;
  /** Left over from the AppSheet app; no longer shown. */
  appsheet_deep_link: string | null;
  place: string | null;
  /** YYYY-MM-DD */
  start_date: string | null;
  end_date: string | null;
  fee_per_person: number;
  status: YatraStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

/** A family member: an existing devotee, or a basic member with no login. */
export type FamilyLink = {
  id: string;
  user_id: string;
  member_devotee_id: string | null;
  name: string | null;
  gender: DevoteeGender | null;
  date_of_birth: string | null;
  relation: string | null;
  aadhaar_number: string | null;
  created_at: string;
};

export type PaymentMode = "cash" | "upi" | "other";
export type PaymentStatus = "paid" | "partial" | "pending";

export type YatraRegistration = {
  id: string;
  yatra_id: string;
  /** Exactly one of devotee_id / family_link_id is set. */
  devotee_id: string | null;
  family_link_id: string | null;
  family_head_id: string | null;
  registered_by: string | null;
  amount_due: number;
  amount_paid: number;
  payment_mode: PaymentMode | null;
  /** Set by the database from the amounts. */
  payment_status: PaymentStatus;
  created_at: string;
};

export type YatraRoomType = "male" | "female" | "family";

export type YatraRoom = {
  id: string;
  yatra_id: string;
  room_name: string;
  place: string | null;
  capacity: number;
  type: YatraRoomType;
  created_at: string;
};

export type RoomAssignment = {
  id: string;
  room_id: string;
  registration_id: string;
  created_at: string;
};

export type TrainTicket = {
  id: string;
  yatra_id: string;
  journey: string;
  train_name: string | null;
  train_number: string | null;
  travel_date: string | null;
  pnr: string | null;
  booked_by: string | null;
  created_at: string;
};

export type TicketPassenger = {
  id: string;
  ticket_id: string;
  registration_id: string;
  coach: string | null;
  seat: string | null;
  created_at: string;
};

/** A home-screen announcement poster (announcements table). */
export type Announcement = {
  id: string;
  /** Optional poster; a text-only announcement has none. */
  image_url: string | null;
  image_path: string | null;
  title: string | null;
  text: string | null;
  /** "#RRGGBB" background for a text-only card; null = theme colour. */
  card_color: string | null;
  /** YYYY-MM-DD, last IST day it shows on home. */
  show_until: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * A temple program under "Program Information" on home (programs table).
 * Repeats weekly on `weekday` (0 = Sunday … 6 = Saturday) or happens once
 * on `program_date`; exactly one is set. No images.
 */
export type Program = {
  id: string;
  title: string;
  weekday: number | null;
  /** YYYY-MM-DD (IST). */
  program_date: string | null;
  /** "HH:MM", IST. */
  start_time: string;
  end_time: string | null;
  venue: string | null;
  details: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** An admin-added event on the home "Events" shelf (home_events table). */
export type HomeEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DD. */
  event_date: string;
  /** "HH:MM" IST, optional. */
  event_time: string | null;
  short_description: string;
  full_description: string;
  image_url: string | null;
  image_path: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** A festival or curated Deity Darshan album backed by a Google Drive folder (darshan_albums table). */
export type DarshanAlbum = {
  id: string;
  /** Optional festival slug/key (e.g. "radhastami-2026"). */
  festival_id: string | null;
  title: string;
  description: string;
  /** Optional YYYY-MM-DD festival date. */
  festival_date: string | null;
  /** Public Google Drive folder ID containing this album's darshan photos. */
  drive_folder_id: string;
  /** Optional Google Drive file ID for the card cover; null = first photo in drive_folder_id. */
  cover_drive_file_id: string | null;
  badge_label: string;
  is_featured: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Optional per-date Google Drive folder mapping / caption override (darshan_daily_links table). */
export type DarshanDailyLink = {
  /** YYYY-MM-DD (IST) calendar date. */
  darshan_date: string;
  /** Public Google Drive folder ID containing that day's darshan photos. */
  drive_folder_id: string;
  title: string | null;
  caption: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Per-devotee like / favorite on a Google Drive darshan photo (darshan_likes table). */
export type DarshanLike = {
  devotee_id: string;
  drive_file_id: string;
  darshan_date: string | null;
  album_id: string | null;
  photo_name: string | null;
  created_at: string;
};

/** Vaishnava calendar categories — see vaishnava_events.category. */
export type VaishnavaCategory = "festival" | "appearance" | "disappearance" | "ekadasi" | "breakfast" | "other";

/** A vaishnava_events row, as stored. */
export type VaishnavaEventRow = {
  id: string;
  /** YYYY-MM-DD, the IST calendar date. */
  date: string;
  title: string;
  category: VaishnavaCategory;
  /** "HH:MM" IST, break-fast entries only. */
  parana_start: string | null;
  parana_end: string | null;
  period_id: string | null;
  sort_order: number;
  updated_at: string;
};

export type Notification = {
  id: string;
  type: NotificationType;
  message: string;
  service_id: string | null;
  yatra_id: string | null;
  /** null = system-generated (e.g. an automated deadline reminder). */
  sent_by: string | null;
  /** null = broadcast to everyone; set = personal, visible only to that devotee + admins. */
  recipient_devotee_id: string | null;
  send_at: string | null;
  created_at: string;
};

export type NotificationComment = {
  id: string;
  notification_id: string;
  devotee_id: string;
  message: string;
  parent_comment_id: string | null;
  created_at: string;
};

/** One shared thread per devotee with the admin team — not 1:1 with a specific admin. */
export type AdminMessage = {
  id: string;
  devotee_id: string;
  sender_id: string;
  message: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Permissions (supabase/migrations/2026-12-12-devotee-permissions.sql)
// ---------------------------------------------------------------------------

/**
 * Feature-level permissions an admin grants to devotees. Admins hold all of
 * them. The database's `permissions` table is the real list; this union
 * mirrors it so screens get type-checked keys. Adding one: insert a row in
 * the migration, add the key here, then gate the screen with useCan().
 */
export type PermissionKey =
  | "manage_prasadam"
  | "manage_attendance"
  | "manage_events"
  | "view_event_reports"
  | "manage_seva"
  | "manage_classes"
  | "manage_darshan"
  | "manage_announcements"
  | "manage_yatras";

export type PermissionDef = { key: PermissionKey; label: string; description: string | null; sort_order: number };

export type DevoteePermission = {
  devotee_id: string;
  permission: PermissionKey;
  granted_by: string | null;
  granted_at: string;
};

// ---------------------------------------------------------------------------
// Forms & Attendance (supabase/migrations/2026-12-12-forms-and-attendance.sql)
// ---------------------------------------------------------------------------

/** Legacy: what app_role() returns, now derived from permissions. Use my_permissions(). */
export type AppRole = "admin" | "scanner" | "viewer";
export type EventStatus = "draft" | "published" | "canceled" | "completed";
export type EventLocationType = "physical" | "virtual" | "hybrid";
export type FormKind = "registration" | "feedback";
export type FormStatus = "open" | "closed";
export type QuestionType =
  | "short_text"
  | "long_text"
  | "single_choice"
  | "multi_choice"
  | "dropdown"
  | "number"
  | "date"
  | "rating";
export type PrasadChoice = "normal" | "phalahar";
/** Standard registration fields an admin may leave out of a form. */
export type OptionalRegistrationField = "phone" | "roll_no" | "hall" | "year" | "position" | "category";
export type RegistrationStatus = "valid" | "duplicate";
export type CheckInType = "event" | "prasad";
export type EventVolunteerStatus = "pending" | "approved" | "assigned";

export type AppEvent = {
  id: string;
  name: string;
  description: string | null;
  location_type: EventLocationType;
  venue: string | null;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  reg_charge: number;
  status: EventStatus;
  is_hidden: boolean;
  created_by: string | null;
  created_at: string;
};

export type FormQuestion = {
  id: string;
  type: QuestionType;
  label: string;
  required: boolean;
  /** Choice, dropdown and multi-choice questions only. */
  options?: string[];
};

export type EventForm = {
  id: string;
  slug: string;
  event_id: string | null;
  kind: FormKind;
  title: string;
  description: string | null;
  questions: FormQuestion[];
  source_form_id: string | null;
  status: FormStatus;
  deadline: string | null;
  ask_seva: boolean;
  ask_prasad: boolean;
  /** Standard fields this form leaves out (Name and Email are always asked). */
  hidden_fields: OptionalRegistrationField[];
  /** This form's Category options (saved in registrations.position). */
  positions: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type FormAnswer = { id: string; label: string; value: string | number | string[] | null };

export type Registration = {
  id: string;
  code: string;
  form_id: string;
  event_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  roll_no: string | null;
  hall: string | null;
  year: string | null;
  position: string | null;
  category: string | null;
  /** Family members coming along (0–10); always 0 for students. */
  family_count: number;
  prasad: PrasadChoice | null;
  seva_type_ids: string[];
  answers: FormAnswer[];
  status: RegistrationStatus;
  duplicate_of: string | null;
  /** The signed-in devotee who submitted, if any. */
  devotee_id?: string | null;
  submitted_at: string;
};

export type CheckIn = {
  id: string;
  registration_id: string;
  event_id: string | null;
  type: CheckInType;
  scanned_by: string | null;
  scanned_at: string;
};

export type SevaType = { id: string; name: string; active: boolean; sort_order: number; created_at: string };
export type EventSeva = { event_id: string; seva_type_id: string; people_needed: number };
export type EventVolunteer = {
  id: string;
  registration_id: string;
  event_id: string | null;
  seva_type_id: string;
  status: EventVolunteerStatus;
  created_at: string;
};
export type AppSetting = { key: string; value: unknown; updated_by: string | null; updated_at: string };
export type FeedbackResponse = {
  id: string;
  form_id: string;
  event_id: string | null;
  answers: FormAnswer[];
  submitted_at: string;
};

/** get_public_form(): everything the public form page needs. */
export type PublicForm = {
  slug: string;
  kind: FormKind;
  title: string;
  description: string | null;
  questions: FormQuestion[];
  ask_seva: boolean;
  ask_prasad: boolean;
  /** Missing on forms served before the column existed. */
  hidden_fields?: OptionalRegistrationField[];
  deadline: string | null;
  accepting: boolean;
  event: { name: string; venue: string | null; starts_at: string; ends_at: string } | null;
  seva_options: { id: string; name: string }[];
  halls: string[];
  years: string[];
  positions: string[];
  categories: string[];
};

export type SubmitFormResult =
  | { result: "created" | "duplicate"; code: string; name: string }
  | { result: "created"; code?: undefined; name?: undefined };

export type CheckInResult = {
  result: "checked_in" | "already" | "invalid" | "form_link" | "not_allowed" | "wrong_event";
  name?: string;
  event?: string;
  /** Student, Staff, Others… as entered on the form. */
  position?: string | null;
  prasad?: PrasadChoice | null;
  /** Family members coming along (0 for students). */
  family_count?: number;
  scanned_at?: string;
};

export type EventSummary = {
  registrations: number;
  duplicates: number;
  /** Sum of (1 + family members) over valid registrations. */
  total_people?: number;
  by_position: Record<string, number>;
  by_category: Record<string, number>;
  by_prasad: Record<string, number>;
  checked_in: number;
  prasad_served: number;
  checked_in_by_position: Record<string, number>;
  feedback: number;
};

// Every Table entry needs `Relationships` and the schema needs `Views`/
// `Functions` for it to structurally satisfy supabase-js's GenericSchema —
// without these it silently falls back to `never` row/insert/update types.
type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      devotees: Table<Devotee, Partial<Devotee> & { id: string; name: string; email: string }>;
      devotee_id_proofs: Table<DevoteeIdProof, Partial<DevoteeIdProof> & { devotee_id: string }>;
      services: Table<Service, Partial<Service> & { title: string; type: ServiceType }>;
      service_volunteers: Table<
        ServiceVolunteer,
        Partial<ServiceVolunteer> & { service_id: string; devotee_id: string; status: VolunteerStatus }
      >;
      daily_sevas: Table<
        DailySeva,
        Partial<DailySeva> & {
          seva_date: string;
          shift: SevaShift;
          title: string;
          category: SevaCategory;
          start_time: string;
          end_time: string;
          capacity: number;
        }
      >;
      daily_seva_bookings: Table<
        DailySevaBooking,
        Partial<DailySevaBooking> & { seva_id: string; devotee_id: string }
      >;
      service_comments: Table<
        ServiceComment,
        Partial<ServiceComment> & { service_id: string; devotee_id: string; message: string }
      >;
      classes: Table<SchoolClass, Partial<SchoolClass> & { title: string; youtube_id: string }>;
      class_sections: Table<ClassSection, Partial<ClassSection> & { name: string; category: string }>;
      audio_folders: Table<AudioFolder, Partial<AudioFolder> & { name: string }>;
      audio_tracks: Table<AudioTrack, Partial<AudioTrack> & { title: string }>;
      youtube_sync_state: Table<YoutubeSyncState, Partial<YoutubeSyncState> & { id: number }>;
      device_push_tokens: Table<
        DevicePushToken,
        Partial<DevicePushToken> & { devotee_id: string; expo_push_token: string; platform: PushPlatform }
      >;
      yatras: Table<Yatra, Partial<Yatra> & { name: string }>;
      family_links: Table<FamilyLink, Partial<FamilyLink> & { user_id: string }>;
      yatra_registrations: Table<YatraRegistration, Partial<YatraRegistration> & { yatra_id: string }>;
      yatra_rooms: Table<YatraRoom, Partial<YatraRoom> & { yatra_id: string; room_name: string }>;
      room_assignments: Table<RoomAssignment, Partial<RoomAssignment> & { room_id: string; registration_id: string }>;
      train_tickets: Table<TrainTicket, Partial<TrainTicket> & { yatra_id: string }>;
      ticket_passengers: Table<
        TicketPassenger,
        Partial<TicketPassenger> & { ticket_id: string; registration_id: string }
      >;
      announcements: Table<Announcement, Partial<Announcement>>;
      home_events: Table<
        HomeEvent,
        Partial<HomeEvent> & { title: string; event_date: string; short_description: string; full_description: string }
      >;
      darshan_albums: Table<DarshanAlbum, Partial<DarshanAlbum> & { title: string; drive_folder_id: string }>;
      darshan_daily_links: Table<
        DarshanDailyLink,
        Partial<DarshanDailyLink> & { darshan_date: string; drive_folder_id: string }
      >;
      darshan_likes: Table<DarshanLike, Partial<DarshanLike> & { drive_file_id: string }>;
      programs: Table<Program, Partial<Program> & { title: string; start_time: string }>;
      vaishnava_events: Table<
        VaishnavaEventRow,
        Partial<VaishnavaEventRow> & { id: string; date: string; title: string; category: VaishnavaCategory }
      >;
      notifications: Table<
        Notification,
        Partial<Notification> & { type: NotificationType; message: string; sent_by: string }
      >;
      notification_comments: Table<
        NotificationComment,
        Partial<NotificationComment> & { notification_id: string; devotee_id: string; message: string }
      >;
      admin_messages: Table<
        AdminMessage,
        Partial<AdminMessage> & { devotee_id: string; sender_id: string; message: string }
      >;
      events: Table<AppEvent, Partial<AppEvent> & { name: string; starts_at: string; ends_at: string }>;
      forms: Table<EventForm, Partial<EventForm> & { title: string }>;
      registrations: Table<Registration, Partial<Registration> & { code: string; form_id: string; name: string; email: string }>;
      check_ins: Table<CheckIn, Partial<CheckIn> & { registration_id: string; type: CheckInType }>;
      seva_types: Table<SevaType, Partial<SevaType> & { name: string }>;
      event_seva: Table<EventSeva, EventSeva>;
      event_volunteers: Table<
        EventVolunteer,
        Partial<EventVolunteer> & { registration_id: string; seva_type_id: string }
      >;
      app_settings: Table<AppSetting, Partial<AppSetting> & { key: string; value: unknown }>;
      feedback_responses: Table<FeedbackResponse, Partial<FeedbackResponse> & { form_id: string }>;
      permissions: Table<PermissionDef, PermissionDef>;
      devotee_permissions: Table<
        DevoteePermission,
        Partial<DevoteePermission> & { devotee_id: string; permission: PermissionKey }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      yatra_registration_counts: {
        Args: Record<string, never>;
        Returns: { yatra_id: string; registered: number }[];
      };
      mark_service_volunteer_completed: {
        Args: { volunteer_id: string };
        Returns: ServiceVolunteer;
      };
      apply_to_service: {
        Args: { p_service_id: string };
        Returns: ServiceVolunteer;
      };
      service_confirmed_count: {
        Args: { p_service_id: string };
        Returns: number;
      };
      daily_sevas_for_date: {
        Args: { p_date: string };
        Returns: ScheduledSeva[];
      };
      my_daily_seva_bookings: {
        Args: Record<string, never>;
        Returns: BookedSeva[];
      };
      book_daily_seva: {
        Args: { p_seva_id: string };
        Returns: DailySevaBooking;
      };
      class_section_overview: {
        Args: Record<string, never>;
        Returns: ClassSectionOverview[];
      };
      search_classes: {
        Args: { q: string };
        Returns: SchoolClass[];
      };
      app_role: { Args: Record<string, never>; Returns: AppRole | null };
      get_public_form: { Args: { form_slug: string }; Returns: PublicForm | null };
      submit_form: { Args: { form_slug: string; payload: Record<string, unknown> }; Returns: SubmitFormResult };
      check_in: { Args: { scanned: string; scan_type: CheckInType; for_event?: string | null }; Returns: CheckInResult };
      event_summary: { Args: { for_event: string }; Returns: EventSummary };
      my_permissions: { Args: Record<string, never>; Returns: PermissionKey[] };
      reset_devotee_access: { Args: { target: string }; Returns: null };
      remove_devotee: { Args: { target: string }; Returns: null };
      restore_devotee: { Args: { target: string }; Returns: null };
      set_devotee_admin: { Args: { target: string; make_admin: boolean }; Returns: null };
      set_devotee_permission: { Args: { target: string; perm: PermissionKey; grant_it: boolean }; Returns: null };
      darshan_like_counts: {
        Args: { file_ids: string[] };
        Returns: { drive_file_id: string; likes_count: number }[];
      };
      cleanup_old_notifications: {
        Args: Record<string, never>;
        Returns: number;
      };
      cleanup_past_daily_sevas: {
        Args: Record<string, never>;
        Returns: number;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
