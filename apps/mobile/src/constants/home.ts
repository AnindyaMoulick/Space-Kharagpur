import type { ImageSourcePropType } from "react-native";
import type { Href } from "expo-router";
import type { PermissionKey } from "@space-kharagpur/api";
import type { SocialGlyphName } from "../components/icons/SocialGlyphs";

export interface QuickAction {
  key: string;
  label: string;
  href: Href;
  icon: string;
  /**
   * Kept for call sites that still tint per action. The home strip no
   * longer uses it — every quick-action circle is `colors.primaryDark`, and
   * the glyph is what tells them apart (see QuickActionCircle).
   */
  color: string;
  /**
   * Shown only to devotees holding at least one of these permissions
   * (admins hold all). Left out = visible to everyone.
   */
  requires?: readonly PermissionKey[];
}

/** The single-row, horizontally-scrolling icon strip at the top of the home screen. */
export const QUICK_ACTIONS: QuickAction[] = [
  { key: "seva", label: "Seva", href: "/seva", icon: "🙏", color: "E67E22" },
  // Sits next to Seva: the two are the same subject seen differently — Seva
  // is the open-ended opportunity list, Daily Seva is today's shift schedule.
  { key: "daily-seva", label: "Daily Seva", href: "/daily-seva", icon: "🗓️", color: "D2761F" },
  // Event entry and prasad check-in. Near the front so volunteers at the
  // gate don't have to scroll the strip to find it.
  { key: "check-in", label: "Check-in", href: "/check-in", icon: "📷", color: "C96B1D", requires: ["manage_attendance", "manage_prasadam"] },
  { key: "classes", label: "Classes", href: "/classes", icon: "📚", color: "C96B1D" },
  { key: "darshan", label: "Darshan", href: "/darshan", icon: "🪔", color: "B3922C" },
  { key: "notifications", label: "Notices", href: "/notifications", icon: "🔔", color: "D4AF37" },
  // Vaishnava calendar: festivals, Ekadasis, break-fast times for Kharagpur.
  { key: "calendar", label: "Events", href: "/calendar", icon: "📅", color: "D4AF37" },
  { key: "yatras", label: "Yatras", href: "/yatras", icon: "🗺️", color: "A8591A" },
  { key: "devotees", label: "Devotees", href: "/devotees", icon: "👥", color: "8C7222" },
  { key: "contact-admin", label: "Contact", href: "/contact-admin", icon: "✉️", color: "877665" },
  { key: "profile", label: "Profile", href: "/profile", icon: "👤", color: "655749" },
  { key: "approvals", label: "Approvals", href: "/approvals", icon: "✅", color: "4F2B0D", requires: ["manage_seva"] },
  // Forms & Attendance admin area. Labelled "Forms" so it isn't confused
  // with the devotee-facing "Events" calendar tile above.
  { key: "events", label: "Forms", href: "/events", icon: "📋", color: "4F2B0D", requires: ["manage_events", "view_event_reports"] },
];

export interface Inspiration {
  key: string;
  name: string;
  role: string;
  glories: string;
  /** Bundled photograph — see the note on INSPIRATIONS. */
  photo: ImageSourcePropType;
}

/**
 * "Our Inspiration".
 *
 * The photographs are bundled under `assets/images/inspirations/` rather
 * than hotlinked: the source pages they came from (a temple site and an X
 * post) can rename or drop a file at any time, and a card whose image 404s
 * looks broken. Replacing a photo means dropping a new file at the same
 * path — nothing here needs to change.
 */
export const INSPIRATIONS: Inspiration[] = [
  {
    key: "srila-prabhupada",
    name: "A.C. Bhaktivedanta Swami Prabhupada",
    role: "Founder-Ācārya, ISKCON",
    glories: "Carried Krishna consciousness from Vrindavan to the entire world at age 69, crossing the ocean alone with nothing but a trunk of books — those books now stand as the foundation everything in this movement, and this app, rests on.",
    photo: require("../../assets/images/inspirations/srila-prabhupada.jpg"),
  },
  {
    key: "radhanath-swami",
    name: "Radhanath Swami",
    role: "Author & Spiritual Teacher",
    glories: "Walked barefoot across the Himalayas in search of truth before dedicating his life to sharing it — his teachings and the temples he's inspired continue to bring this same journey within reach of devotees everywhere.",
    photo: require("../../assets/images/inspirations/radhanath-swami.jpg"),
  },
];

export interface SocialLink {
  key: string;
  label: string;
  glyph: SocialGlyphName;
  url: string;
}

/**
 * The Social Media card at the bottom of home.
 *
 * Only the two real SPACE Kharagpur channels. Facebook, Instagram, X and
 * Telegram rows existed here but pointed at each service's homepage rather
 * than a verified handle, so they were removed — add a row back only with a
 * URL that is actually ours.
 */
export const SOCIAL_LINKS: SocialLink[] = [
  { key: "youtube", label: "YouTube", glyph: "youtube", url: "https://www.youtube.com/@SPACE_KHARAGPUR" },
  {
    key: "whatsapp",
    label: "WhatsApp",
    glyph: "whatsapp",
    url: "https://whatsapp.com/channel/0029VafZ5ELEQIap8cabEj0w",
  },
];

// ---------------------------------------------------------------------
// Placeholder content
// ---------------------------------------------------------------------
// Everything below has no table behind it yet. It's stand-in data so the
// home screen's layout is real and reviewable now — same approach
// INSPIRATIONS above already takes with placehold.co portraits. Each block
// notes what it would be fetched from once there's a backend for it.

export interface Announcement {
  key: string;
  title: string;
  imageUrl: string;
  /** Optional outbound link — tapping the poster opens it. */
  url?: string;
}

/** Poster carousel under the quick actions. Would come from an `announcements` table. */
export const ANNOUNCEMENTS: Announcement[] = [
  {
    key: "janmashtami",
    title: "Sri Krishna Janmashtami",
    imageUrl: "https://placehold.co/1280x720/E8622C/FFFFFF.png?text=Sri+Krishna+Janmashtami",
  },
  {
    key: "gita-course",
    title: "Bhagavad Gita Course — new batch",
    imageUrl: "https://placehold.co/1280x720/8B5E2F/FFFFFF.png?text=Bhagavad+Gita+Course",
  },
  {
    key: "sunday-feast",
    title: "Sunday Love Feast",
    imageUrl: "https://placehold.co/1280x720/C8952F/FFFFFF.png?text=Sunday+Love+Feast",
  },
];

export interface StatusBanner {
  title: string;
  /** The pill under the title — the next state change. */
  pill: string;
}

/**
 * "Darshan is Open Now!" banner. Static for now; the real version reads
 * today's aarti timings and works out the next open/close from the clock.
 */
export const DARSHAN_STATUS: StatusBanner = {
  title: "Darshan is Open Now!",
  pill: "Next: Darshan will close at 09:30 AM",
};

/** "Programs Near You" banner. Would key off the devotee's locality. */
export const PROGRAMS_BANNER: StatusBanner = {
  title: "Programs Near You",
  pill: "3 programs happening in Kharagpur this week",
};

export interface EventItem {
  key: string;
  title: string;
  subtitle: string;
  imageUrl: string;
}

/** Events shelf. Would come from an `events` table (or fold into yatras). */
export const EVENTS: EventItem[] = [
  {
    key: "kirtan-mela",
    title: "Kirtan Mela",
    subtitle: "An evening of continuous kirtan · 17 August",
    imageUrl: "https://placehold.co/800x450/E8622C/FFFFFF.png?text=Kirtan+Mela",
  },
  {
    key: "gita-quiz",
    title: "Gita Quiz",
    subtitle: "Campus-wide quiz on Bhagavad Gita · 24 August",
    imageUrl: "https://placehold.co/800x450/8B5E2F/FFFFFF.png?text=Gita+Quiz",
  },
];

export interface Panorama {
  label: string;
  subtitle: string;
  imageUrl: string;
  /** Opened in the browser — there's no in-app panorama viewer yet. */
  url: string;
}

/** Temple 360° card. Needs a real panorama URL and, ideally, an in-app viewer. */
export const TEMPLE_360: Panorama = {
  label: "Temple 360° Darshan",
  subtitle: "Tap to view full screen",
  imageUrl: "https://placehold.co/1200x675/6B4423/FFFFFF.png?text=Temple+360",
  url: "https://www.google.com/maps",
};
