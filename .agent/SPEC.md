# Space Kharagpur — Flutter Application Specification

## 1. Reference Sources & Audit Notes
- **Primary audited source**: Existing monorepo (`apps/mobile/`, `packages/api/`, `packages/ui/`, `supabase/`).
- **External reference URL**: `https://claude.ai/artifact/9RHTdSAAQh89dWzVxfzvE2#page-6d4f8b3703d1`
  - **Status**: Inaccessible to automated tools (private/Cloudflare-gated Claude Artifact).
  - **Action**: If the user exports the artifact HTML/code or drops screenshots into `.agent/reference/`, align visual details to it in a dedicated UI polish pass. Until then, follow the audited Space Kharagpur design language and fix its documented inconsistencies.

## 2. Inconsistencies Identified in Existing Expo App (Fixed in Flutter)
1. **Mixed color systems**: `packages/ui/src/theme.ts` defines a warm peach/bronze/coral palette (`#FCE9DA` / `#8B5E2F` / `#E8622C`) while `apps/mobile/src/theme/themes.ts` defines 6 switchable themes (`nitai`, `nimai`, `caitanya`, `radharani`, `krishna`, `radha-shyamsundar`). Several screens (Profile, Yatras, Forms, Seva) hardcode `colors.background` / `colors.card` instead of using the active `AppTheme`, causing broken contrast on dark themes (`Krishna`, `Radha Shyamsundar`).
   - **Flutter fix**: Single Material 3 `ThemeData` + `ThemeExtension<AppColorTokens>` powering every widget automatically across all 6 themes.
2. **Inconsistent loading/empty/error UX**: Some screens use raw `Text("Loading…")`, others use `ActivityIndicator`, some have no retry button.
   - **Flutter fix**: Shared `AppLoadingView`, `AppEmptyView`, `AppErrorView` (with retry) used everywhere.
3. **Web vs Native Alert divergence**: Expo `Alert.alert` is a no-op on web, requiring ad-hoc `notify()` helpers duplicated in 10+ files.
   - **Flutter fix**: Centralized `AppFeedback` (`SnackBar` / adaptive `AlertDialog`) working identically on Android, iOS, and Web.
4. **Navigation chrome drift**: Repeated manual `HomeButton` components across nested stacks.
   - **Flutter fix**: Unified `GoRouter` shell with persistent Drawer and consistent `AppBar` actions.

## 3. Design System
### Themes (6 selectable in Settings, persisted locally + `devotees.theme`)
| ID | Name | Mode | Header | Background | Surface | Accent / Primary |
|---|---|---|---|---|---|---|
| `nitai` (default) | Nitai / Balarama | Light | `#3D84FF` | `#FFFFFF` | `#FFFFFF` | `#1F5FD1` |
| `nimai` | Nimai | Light | `#F5CB1A` | `#FCEFAA` | `#FFFBEA` | `#7A5800` |
| `caitanya` | Caitanya Mahaprabhu | Light | `#FF9933` | `#FCEFAA` | `#FFFBEA` | `#9C4400` |
| `radharani` | Radharani | Light | `#6CB0FF` | `#FCEFAA` | `#FFFBEA` | `#1F5FB0` |
| `krishna` | Krishna | Dark | `#F5CB1A` | `#22252B` | `#2A2E35` | `#F5CB1A` |
| `radha-shyamsundar` | Radha Shyamsundar | Dark | `#6CB0FF` | `#22252B` | `#2A2E35` | `#6CB0FF` |

- Header text is always `#1A1A1A` (passes WCAG AA 4.9:1–13.6:1 on all 6 headers).
- Vaishnava Calendar semantic tag colors (`festival`, `appearance`, `disappearance`, `ekadasi`, `breakfast`, `other`) adapt cleanly to light/dark themes.

### Typography
- **Display / Section Headers**: `Cormorant Garamond` (SemiBold 22–32px)
- **UI / Cards / Body / Labels**: `Inter` (Regular/Medium/SemiBold/Bold 12–17px)
- **Scripture / Inspirations**: `Lora` (Regular 18px)
- **Numeric / Stats**: Tabular figures (`FontFeature.tabularFigures()`)

### Spacing & Radii
- Spacing scale: `4 / 8 / 12 / 16 / 24 / 32 / 48`
- Radii: `sm 6`, `md 10`, `lg 16`, `xl 24`, `pill 999`

## 4. Complete Screen & Feature Inventory (Supabase Backend Contract)
1. **Auth & Onboarding**: Email/password sign-in & sign-up (`name`, `gender`), auto-provision `devotees` row, removed-devotee lockout screen.
2. **Home Dashboard**: Sticky greeting header (`Hare Krishna!`, `FirstName Prabhu/Mataji`), Settings & Profile avatar buttons, permission-filtered Quick Actions strip, Announcements carousel, Darshan status banner (open/closed schedule), Program Information shelf, Latest Daily Darshan carousel (Google Drive), Home Events shelf, Our Inspirations (Srila Prabhupada, Radhanath Swami), Temple 360°, Social links (YouTube, Instagram).
3. **Profile & Settings**:
   - Profile: Avatar upload (256×256 WebP ≤ 30 KB to `avatars` bucket), Name, Phone (`mobile`), Date of Birth, Spiritual Guide, Gender, private 12-digit **Aadhaar Card Number** (`devotee_id_proofs.aadhaar_number`, no ID photo upload).
   - Settings: 6-theme picker synced to `devotees.theme`, notification preferences.
4. **Seva & Daily Seva**:
   - Seva opportunities list, detail, volunteer apply/cancel, comments thread, admin create/edit, Approvals (`manage_seva`), Seva Report CSV.
   - Daily Seva date ribbon, shift schedule (`morning`/`midday`/`evening`), booking/cancelling, My Bookings tab, admin add/manage seva.
5. **Classes (YouTube-only)**:
   - Channel playlists home, playlist detail, YouTube video watch screen. (Audio upload tab intentionally removed.)
6. **Deity Darshan (Google Drive Archive)**:
   - Featured festival albums (`darshan_albums`), daily darshan date picker (`darshan_daily_links`), album gallery with full-screen zoom viewer, favorites/likes (`darshan_likes`), Darshan schedule viewer/editor (`darshan_schedule`).
7. **Vaishnava Calendar ("Events" tile)**:
   - Monthly/list view of Kharagpur festivals, Ekadasi, appearance/disappearance days, break-fast times (`vaishnava_calendar` / bundled JSON).
8. **Yatras**:
   - Yatra hub, Yatra list & create/edit (`manage_yatras`), My Yatras (registrations, room, train seats), Multi-step Registration (with single 12-digit Aadhaar card number field, no Gov ID photos), My Family (`family_links` with optional 12-digit Aadhaar), Registration List & Payments (`yatra_registrations`), Room Allocation (`yatra_rooms`, `room_assignments`), Train Tickets & Seats (`train_tickets`, `ticket_passengers`), Reports (Devotee-wise incl. Aadhaar, Family-wise, Rooms, Tickets, Payments, Gender; WhatsApp/CSV/Print).
9. **Forms & Attendance (Admin + Public)**:
   - Events & Forms management (`events`, `forms`), Form builder (standard field switches, custom questions, categories), Share link/QR, Form Responses viewer (Cards/Table, search, CSV export, green prasad indicator), QR Check-in scanner (`check_in` RPC for event & prasad, `manage_attendance` / `manage_prasadam`).
10. **Community & Admin**:
    - Devotees directory + admin permission manager (`devotee_permissions`, `manage_devotees`), Notices & comment replies (`notifications`, `notification_comments`), Contact Admin messaging (`admin_messages`).

## 5. Architecture (`apps/flutter/lib/`)
- `core/config/` — Runtime `--dart-define` environment config.
- `core/theme/` — `AppThemeId`, `AppColorTokens`, `AppTypography`, `AppTheme`, `themeControllerProvider`.
- `core/auth/` — Supabase client, `Devotee`, `PermissionKey`, auth/profile/permission Riverpod providers.
- `core/routing/` — `GoRouter` with auth & permission guards and Drawer shell.
- `core/widgets/` — Shared design system components (`AppCard`, `AppSectionHeader`, `AppLoadingView`, `AppEmptyView`, `AppErrorView`, `AppAvatar`, `StatusPill`).
- `features/<domain>/` — Feature-first folders (`data/`, `presentation/`) keeping UI thin and testable.
