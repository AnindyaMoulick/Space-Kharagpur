// Hand-written types mirroring supabase/schema.sql.
// Kept in sync manually since this environment has no Supabase CLI to
// generate them (see docs/follow-up.md).

export type ServiceType = "open" | "closed";
export type VolunteerStatus = "confirmed" | "pending" | "rejected";
export type NotificationType = "general" | "reminder";
export type DevoteeGender = "male" | "female";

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
  created_at: string;
};

/**
 * What one devotee is allowed to see about another: the `devotee_directory`
 * view's columns. email/mobile/age/appsheet_id are deliberately absent —
 * the column grant on `devotees` withholds them from a normal session, so
 * they are not merely hidden here, they never reach the client. Own-row
 * detail comes from `my_devotee_profile()` and the admin view of the
 * directory from `admin_devotee_directory()`, both of which return a full
 * `Devotee`.
 */
export type DirectoryDevotee = Pick<
  Devotee,
  "id" | "name" | "gender" | "avatar_url" | "is_admin" | "created_at"
>;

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

/** Which tab of the Classes screen a class belongs to. */
export type ClassKind = "video" | "audio";

/** 'manual' = added through the Add class form; 'youtube' = picked up by the sync. */
export type ClassSource = "manual" | "youtube";

export type SchoolClass = {
  id: string;
  title: string;
  tag: string | null;
  youtube_id: string;
  kind: ClassKind;
  source: ClassSource;
  /**
   * When YouTube published the video. Null only for rows that predate the
   * sync and were never backfilled — order by this with created_at as the
   * fallback.
   */
  youtube_published_at: string | null;
  created_at: string;
};

/**
 * Config and last-run state for the YouTube sync (single row, id = true).
 * Deliberately holds no credentials — the YouTube API key lives in the
 * edge function's environment, which is why this is readable by any
 * signed-in devotee.
 */
export type YoutubeSyncState = {
  id: boolean;
  /** Channel ID ("UC...") or handle ("@name"). Null = sync not configured yet. */
  channel_id: string | null;
  /** Case-insensitive regex on the video title; a match makes the class audio. */
  audio_title_pattern: string;
  /** [[pattern, tag], ...] — first match supplies the class's tag. */
  tag_rules: [string, string][];
  /** Uploads older than this are ignored, so the back catalogue stays out. */
  sync_since: string;
  last_run_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  last_inserted_count: number;
  updated_at: string;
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
      youtube_sync_state: Table<YoutubeSyncState, Partial<YoutubeSyncState>>;
      audio_folders: Table<AudioFolder, Partial<AudioFolder> & { name: string }>;
      audio_tracks: Table<AudioTrack, Partial<AudioTrack> & { title: string; storage_path: string }>;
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
    Views: {
      devotee_directory: { Row: DirectoryDevotee; Relationships: [] };
    };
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
      // `devotees.is_admin` is not a client-writable column — the grant is
      // withheld so no policy edit can ever re-open self-promotion — so
      // admin standing changes only through this RPC.
      set_devotee_admin: {
        Args: { p_devotee_id: string; p_is_admin: boolean };
        Returns: Devotee;
      };
      // Both return `setof devotees`, so both come back as arrays.
      my_devotee_profile: {
        Args: Record<string, never>;
        Returns: Devotee[];
      };
      admin_devotee_directory: {
        Args: Record<string, never>;
        Returns: Devotee[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
