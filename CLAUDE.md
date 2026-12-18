# Space Kharagpur — Flutter Reimplementation

## Objective
Reimplement the Space Kharagpur devotional community app in **Flutter** (`apps/flutter/`), preserving all Supabase integrations, user journeys, and spiritual identity while unifying the design system, accessibility, responsiveness, and code quality.

## Isolation & Step-Back Safety
- All Flutter work lives strictly inside `apps/flutter/`, `.agent/`, and this `CLAUDE.md`.
- **Never modify or delete** `apps/mobile/` (working Expo React Native app), `packages/`, or `supabase/` unless explicitly asked.
- To step back completely at any time: delete `apps/flutter/`, `.agent/`, and root `CLAUDE.md`. Existing Expo app, git history, and Supabase remain untouched.

## Persistent Memory (Source of Truth)
- `.agent/STATE.md` — Read first every session (<50 lines). Current status, next task, blockers.
- `.agent/PLAN.md` — Dependency-aware milestone roadmap with stable IDs and acceptance criteria.
- `.agent/SPEC.md` — Screen inventory, design system, Supabase schema contract, and architecture.

## "Next" Workflow
When the user says **"Next"**:
1. Read `.agent/STATE.md` and the active section of `.agent/PLAN.md` (consult `.agent/SPEC.md` only as needed).
2. Resume unfinished/unverified work or start the next dependency-ready milestone.
3. Implement completely (real Supabase integration, loading/empty/error/success states, theme support).
4. Run checks in `apps/flutter/`:
   - `dart format --output=none --set-exit-if-changed lib test`
   - `flutter analyze`
   - `flutter test`
5. Fix any defects and re-verify. Never mark a task `verified` without passing check output.
6. Update `.agent/STATE.md` and `.agent/PLAN.md` immediately before replying.
7. Respond with the standard brief report ending in `Type Next to continue`.

## Essential Commands (run from `apps/flutter/`)
```powershell
flutter pub get
dart format lib test
flutter analyze
flutter test
flutter run --dart-define-from-file=.env.json
flutter build apk --release --dart-define-from-file=.env.json
```

## Engineering Rules
- Use `flutter_riverpod` for state, `go_router` for navigation, `supabase_flutter` for backend.
- Every color must come from `Theme.of(context)` / `AppColorTokens` (zero hardcoded colors on screens so all 6 themes work consistently).
- Never invent unseen design details from inaccessible URLs; never commit `.env` or secrets.
- Check `.agent/reference/` if the user provides exported HTML/screenshots of the Claude Artifact.
