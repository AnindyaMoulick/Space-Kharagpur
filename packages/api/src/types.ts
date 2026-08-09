// Hand-written types mirroring supabase/schema.sql.
// Kept in sync manually since this environment has no Supabase CLI to
// generate them (see docs/follow-up.md).

export type ServiceType = "open" | "closed";
export type VolunteerStatus = "confirmed" | "pending" | "rejected";
export type NotificationType = "general" | "reminder";
export type DevoteeGender = "male" | "female";
export type DarshanSlot =
  | "mangala_aarti"
  | "shringar"
  | "raj_bhoga"
  | "dhoop"
  | "sandhya"
  | "shayana"
  | "special";
export type PushPlatform = "ios" | "android" | "web";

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
  avatar_url: string | null;
  is_admin: boolean;
  darshan_notifications_enabled: boolean;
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
  /** Set by the devotee to stop further deadline reminders for this assignment. */
  completed_at: string | null;
  reminder_24h_sent: boolean;
  reminder_12h_sent: boolean;
  reminder_5h_sent: boolean;
  reminder_1h_sent: boolean;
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

export type SchoolClass = {
  id: string;
  title: string;
  tag: string | null;
  youtube_id: string;
  created_at: string;
};

export type AudioFolder = {
  id: string;
  name: string;
  created_at: string;
};

export type AudioTrack = {
  id: string;
  title: string;
  /** null = ungrouped — not in any folder. */
  folder_id: string | null;
  /** Path within the "audio" storage bucket, not a full URL — see getAudioPublicUrl(). */
  storage_path: string;
  created_at: string;
};

export type Darshan = {
  id: string;
  /** ISO date string ("YYYY-MM-DD"), not a timestamp — a Darshan belongs to a calendar day, not a moment. */
  darshan_date: string;
  slot: DarshanSlot;
  title: string | null;
  caption: string | null;
  /** Path within the "darshan-images" storage bucket — see getDarshanImageUrl(). */
  image_path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  /** Who added this — any signed-in devotee, not just admin. Null if that account was later deleted. */
  created_by: string | null;
  is_published: boolean;
  created_at: string;
};

export type DarshanFavorite = {
  devotee_id: string;
  darshan_id: string;
  created_at: string;
};

export type DevicePushToken = {
  id: string;
  devotee_id: string;
  expo_push_token: string;
  platform: PushPlatform;
  created_at: string;
  updated_at: string;
};

export type Yatra = {
  id: string;
  name: string;
  appsheet_deep_link: string | null;
  created_at: string;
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
      services: Table<Service, Partial<Service> & { title: string; type: ServiceType }>;
      service_volunteers: Table<
        ServiceVolunteer,
        Partial<ServiceVolunteer> & { service_id: string; devotee_id: string; status: VolunteerStatus }
      >;
      service_comments: Table<
        ServiceComment,
        Partial<ServiceComment> & { service_id: string; devotee_id: string; message: string }
      >;
      classes: Table<SchoolClass, Partial<SchoolClass> & { title: string; youtube_id: string }>;
      audio_folders: Table<AudioFolder, Partial<AudioFolder> & { name: string }>;
      audio_tracks: Table<AudioTrack, Partial<AudioTrack> & { title: string; storage_path: string }>;
      darshans: Table<Darshan, Partial<Darshan> & { darshan_date: string; slot: DarshanSlot; image_path: string }>;
      darshan_favorites: Table<DarshanFavorite, Partial<DarshanFavorite> & { devotee_id: string; darshan_id: string }>;
      device_push_tokens: Table<
        DevicePushToken,
        Partial<DevicePushToken> & { devotee_id: string; expo_push_token: string; platform: PushPlatform }
      >;
      yatras: Table<Yatra, Partial<Yatra> & { name: string }>;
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
    };
    Views: Record<string, never>;
    Functions: {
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
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
