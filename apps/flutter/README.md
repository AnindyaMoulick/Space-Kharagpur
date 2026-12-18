# Space Kharagpur — Flutter App

Side-by-side Flutter reimplementation of the Space Kharagpur devotional community app.
The existing Expo React Native app in `apps/mobile/` remains completely untouched.

## Setup

1. Install Flutter SDK (3.24+ / Dart 3.5+):
   ```powershell
   winget install Google.Flutter
   ```
   Restart your terminal and run `flutter doctor`.
2. Copy `.env.example.json` to `.env.json` and fill in your Supabase credentials (never commit `.env.json`).
3. Bootstrap platform folders (if running on Android/iOS/Web for the first time):
   ```powershell
   cd apps/flutter
   flutter create . --org org.spacekharagpur --project-name space_kharagpur
   flutter pub get
   ```
4. Verify:
   ```powershell
   dart format lib test
   flutter analyze
   flutter test
   ```
5. Run:
   ```powershell
   flutter run --dart-define-from-file=.env.json
   ```

## Stepping Back
To revert completely to the Expo-only workspace, delete `apps/flutter/`, `.agent/`, and root `CLAUDE.md`.
