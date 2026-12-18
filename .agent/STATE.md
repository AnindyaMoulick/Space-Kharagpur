# Project State

- **Active milestone**: `M1` (Foundation: Project Shell, Design System, Auth & Navigation)
- **Last completed work**: Scaffolded `apps/flutter/` side-by-side with `apps/mobile/` (zero edits to Expo app), built 6-theme Material 3 design system, core widgets, Supabase auth/permissions, GoRouter Drawer shell, Login, Settings, Home shell, and tests.
- **Unfinished / Unverified**: `M1` requires `flutter pub get`, `dart format`, `flutter analyze`, and `flutter test` once Flutter SDK is installed.
- **Next task**: Run Flutter verification on `M1` (if SDK installed) and mark `M1` verified, then implement `M2` (Home live data + full Profile screen with Aadhaar & avatar upload).
- **Progress**: 0 / 8 milestones verified (`M1` implemented, pending SDK verification).
- **Relevant files**:
  - `CLAUDE.md`, `.agent/PLAN.md`, `.agent/SPEC.md`
  - `apps/flutter/pubspec.yaml`, `apps/flutter/lib/main.dart`, `apps/flutter/lib/app.dart`
  - `apps/flutter/lib/core/theme/`, `apps/flutter/lib/core/auth/`, `apps/flutter/lib/core/routing/`, `apps/flutter/lib/core/widgets/`
  - `apps/flutter/lib/features/auth/`, `apps/flutter/lib/features/home/`, `apps/flutter/lib/features/settings/`
  - `apps/flutter/test/theme_and_models_test.dart`
- **Verification results**: Not yet run (`flutter` and `dart` CLI not installed on this machine).
- **Blockers**:
  1. **Flutter SDK missing**: Install Flutter (`winget install Google.Flutter` or flutter.dev) and restart terminal so `flutter` & `dart` are on PATH.
  2. **Reference URL gated**: `https://claude.ai/artifact/9RHTdSAAQh89dWzVxfzvE2#page-6d4f8b3703d1` is behind Claude login/Cloudflare. Drop exported HTML/code or screenshots into `.agent/reference/` to align to that specific visual mockup.
- **Step-back option**: Existing Expo app (`apps/mobile/`, `packages/`, `supabase/`) is 100% untouched. Delete `apps/flutter/`, `.agent/`, and `CLAUDE.md` to revert completely.
