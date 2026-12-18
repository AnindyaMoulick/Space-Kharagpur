# Space Kharagpur — Flutter Implementation Roadmap

Statuses: `pending` | `in progress` | `verified` | `blocked`

## M1 — Foundation: Project Shell, Design System, Auth & Navigation
- **ID**: `M1`
- **Status**: `in progress` *(code implemented; verification blocked on Flutter SDK installation)*
- **Depends on**: None
- **Scope**:
  - `apps/flutter/` project configuration (`pubspec.yaml`, `analysis_options.yaml`, `.env.example.json`, `README.md`)
  - Centralized 6-theme Material 3 design system (`AppColorTokens`, `AppTypography`, `AppTheme`, `ThemeController`)
  - Shared UI primitives (`AppCard`, `AppSectionHeader`, `AppStateViews`, `AppAvatar`, `StatusPill`)
  - Supabase initialization, `Devotee` & `PermissionKey` models, Auth controller, removed-devotee guard
  - `GoRouter` with permission-gated Drawer shell & auth redirect
  - Working Login/Sign-Up screen, Settings (6-theme switcher) screen, and Home dashboard shell
  - Unit & widget tests for themes, models, Aadhaar helpers, and Settings
- **Acceptance criteria**:
  - `flutter pub get`, `dart format`, `flutter analyze`, and `flutter test` all pass with zero issues.
  - All 6 themes render with zero hardcoded screen colors and WCAG AA contrast.

## M2 — Home Dashboard Live Data & Profile (with Aadhaar)
- **ID**: `M2`
- **Status**: `pending`
- **Depends on**: `M1`
- **Scope**:
  - Live Supabase repositories & Riverpod providers for Home: Announcements, Darshan Schedule status banner, Programs, Home Events, Latest Google Drive Darshan carousel
  - Full Profile screen: avatar picker + 256×256 WebP compression upload to `avatars` bucket, Name, Phone, DOB, Spiritual Guide, Gender, private 12-digit Aadhaar Card Number (`devotee_id_proofs`), sign-out
  - Home sub-screens: Announcements list/edit, Programs list/edit, Home Events list/detail/edit, Darshan Schedule screen
- **Acceptance criteria**:
  - Home renders live Supabase data with pull-to-refresh, loading/empty/error states.
  - Profile updates persist to `devotees` and `devotee_id_proofs` and pass widget/unit tests.

## M3 — Seva, Daily Seva & Approvals
- **ID**: `M3`
- **Status**: `pending`
- **Depends on**: `M1`
- **Scope**:
  - Seva list, detail, apply/cancel, comments thread, admin create/edit, Approvals (`manage_seva`), Seva Report CSV export
  - Daily Seva date ribbon, shift schedule, bookings, My Bookings, admin add seva
- **Acceptance criteria**:
  - Devotee apply/book and admin approve/create flows work against Supabase with tests.

## M4 — Yatra Management (Full Module)
- **ID**: `M4`
- **Status**: `pending`
- **Depends on**: `M2`
- **Scope**:
  - Yatra Hub, Yatra List & Admin Create/Edit, My Yatras, Multi-step Registration (with single 12-digit Aadhaar Card Number, no Gov ID photos), My Family (`family_links` + optional Aadhaar)
  - Organiser screens: Registration List & Payments, Rooms & Assignments, Train Tickets & Seats, Live Reports (Devotee-wise incl. Aadhaar, Family-wise, Rooms, Tickets, Payments, Gender; Share/CSV/Print)
- **Acceptance criteria**:
  - Complete end-to-end Yatra registration, family management, logistics, and CSV/text/print export verified with tests.

## M5 — Classes (YouTube) & Deity Darshan (Google Drive)
- **ID**: `M5`
- **Status**: `pending`
- **Depends on**: `M2`
- **Scope**:
  - Classes: YouTube Data API playlist home, playlist detail, embedded YouTube video player (YouTube-only, no audio upload)
  - Darshan: Google Drive daily folders & featured festival albums (`darshan_albums`, `darshan_daily_links`, `darshan_likes`), zoomable photo viewer, save to gallery, favorites
- **Acceptance criteria**:
  - Playlists and Drive galleries load with caching, offline fallback, and unit/widget tests.

## M6 — Events, Forms, Responses & QR Check-in
- **ID**: `M6`
- **Status**: `pending`
- **Depends on**: `M1`
- **Scope**:
  - Vaishnava Calendar ("Events" tile) with Kharagpur festival/Ekadasi data & category tag filters
  - Admin Events & Forms management, Form editor, QR/link sharing, Form Responses viewer (Cards/Table, search, CSV export, prasad indicator)
  - Camera QR scanner Check-in (`check_in` RPC for event & prasad)
- **Acceptance criteria**:
  - Calendar filters, form CRUD, response export, and check-in RPC flows pass analysis and tests.

## M7 — Community: Devotees Directory, Notices & Contact Admin
- **ID**: `M7`
- **Status**: `pending`
- **Depends on**: `M1`
- **Scope**:
  - Devotees directory & admin Manage Devotee permissions modal (`devotee_permissions`, remove/restore)
  - Notices list, detail, comment replies, admin compose
  - Contact Admin 1:1 thread (`admin_messages`)
- **Acceptance criteria**:
  - Permission toggles, notices, and messaging work with RLS and pass tests.

## M8 — Visual Polish, Claude Artifact Alignment & Final Audit
- **ID**: `M8`
- **Status**: `pending`
- **Depends on**: `M2`, `M3`, `M4`, `M5`, `M6`, `M7`
- **Scope**:
  - Align visual details with any reference screenshots/HTML added to `.agent/reference/`
  - Responsive tablet/web & mobile layout polish, animations, accessibility semantics, performance review
  - Full `dart format`, `flutter analyze`, `flutter test`, and Android/Web release build verification
- **Acceptance criteria**:
  - All screens verified visually and functionally; zero critical defects; complete setup/build docs.
