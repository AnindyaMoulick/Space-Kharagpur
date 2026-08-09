import type { Href } from "expo-router";

export interface QuickAction {
  key: string;
  label: string;
  href: Href;
  icon: string;
  /** Hex without '#' — circle background. */
  color: string;
  /** Only shown to admins (Approvals) — every other action is visible to everyone. */
  adminOnly?: boolean;
}

/** The single-row, horizontally-scrolling icon strip at the top of the home screen. */
export const QUICK_ACTIONS: QuickAction[] = [
  { key: "seva", label: "Seva", href: "/seva", icon: "🙏", color: "E67E22" },
  { key: "classes", label: "Classes", href: "/classes", icon: "📚", color: "C96B1D" },
  { key: "darshan", label: "Darshan", href: "/darshan", icon: "🪔", color: "B3922C" },
  { key: "notifications", label: "Notices", href: "/notifications", icon: "🔔", color: "D4AF37" },
  { key: "yatras", label: "Yatras", href: "/yatras", icon: "🗺️", color: "A8591A" },
  { key: "devotees", label: "Devotees", href: "/devotees", icon: "👥", color: "8C7222" },
  { key: "contact-admin", label: "Contact", href: "/contact-admin", icon: "✉️", color: "877665" },
  { key: "profile", label: "Profile", href: "/profile", icon: "👤", color: "655749" },
  { key: "approvals", label: "Approvals", href: "/approvals", icon: "✅", color: "4F2B0D", adminOnly: true },
];

export interface Inspiration {
  key: string;
  name: string;
  role: string;
  glories: string;
  /** Placeholder avatar until real photos are added — see the note in index.tsx. */
  photoUrl: string;
}

/**
 * "Our Inspiration" — replace photoUrl with real photographs before
 * shipping; placehold.co is a stand-in the same way the rest of this app's
 * icon tiles use it (see classes/index.tsx, the old home tile grid).
 */
export const INSPIRATIONS: Inspiration[] = [
  {
    key: "srila-prabhupada",
    name: "A.C. Bhaktivedanta Swami Prabhupada",
    role: "Founder-Ācārya, ISKCON",
    glories: "Carried Krishna consciousness from Vrindavan to the entire world at age 69, crossing the ocean alone with nothing but a trunk of books — those books now stand as the foundation everything in this movement, and this app, rests on.",
    photoUrl: "https://placehold.co/200x200/E67E22/FFFFFF?text=Srila+Prabhupada",
  },
  {
    key: "radhanath-swami",
    name: "Radhanath Swami",
    role: "Author & Spiritual Teacher",
    glories: "Walked barefoot across the Himalayas in search of truth before dedicating his life to sharing it — his teachings and the temples he's inspired continue to bring this same journey within reach of devotees everywhere.",
    photoUrl: "https://placehold.co/200x200/C96B1D/FFFFFF?text=Radhanath+Swami",
  },
];

export interface MediaLink {
  key: string;
  label: string;
  icon: string;
  url: string;
}

/**
 * "Our Medium" — placeholder URLs, replace with the real channel/community
 * links before shipping (flagged again at the end of the change that added
 * this file).
 */
export const MEDIA_LINKS: MediaLink[] = [
  { key: "youtube", label: "YouTube Channel", icon: "▶️", url: "https://youtube.com/@spacekharagpur" },
  { key: "whatsapp", label: "WhatsApp Community", icon: "💬", url: "https://chat.whatsapp.com/" },
];
