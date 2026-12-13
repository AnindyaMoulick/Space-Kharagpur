# App size

## Where the size comes from (biggest first)

Measurements are from `expo export --platform android` (the JS bundle plus
assets that ship inside every build and every OTA update) and from the
project config.

| # | Item | Before | Notes |
| - | --- | --- | --- |
| 1 | Native libraries (.so) for 4 CPU types | largest part of the APK | The preview profile builds a universal APK containing armeabi-v7a, arm64-v8a, x86 and x86_64. x86 and x86_64 are only for emulators. |
| 2 | On-device image cache (data, not app) | up to 250 MB | expo-image/Glide caches every darshan and inspiration image it shows, up to 250 MB on Android and with no limit on iOS. |
| 3 | Bundled fonts | 17.5 MB (86 files) | Each `@expo-google-fonts/*` package index `require()`s every weight, and Metro bundles all of them. Only 15 are used. |
| 4 | Unshrunk Java/Kotlin code and resources | several MB | R8 and resource shrinking were off. |
| 5 | JS bundle (Hermes bytecode) | 5.8 MB | Includes the offline Vaishnava calendar (kept on purpose). |
| 6 | Material Symbols font | 0.9 MB | Comes from expo-router through `expo-symbols`; it can't be removed. |
| 7 | Bundled images | 0.3 MB | Two inspiration JPGs plus small PNGs. Not worth converting. |

Is the ~300 MB app size or data? Android's "Storage" screen adds the app,
its data and its cache. The image cache (item 2) alone can reach 250 MB, so
most of the 300 MB is likely cache plus a universal APK, not the app code.
Check this in Settings → Apps → SPACE Kharagpur → Storage: "App size" versus
"Cache" versus "User data".

## Changes

| Step | File(s) | Before | After | Ships by |
| --- | --- | --- | --- | --- |
| Import only used font weights | `packages/ui/src/theme.ts` | export 25 MB, 119 assets | export 11 MB, 48 assets (−14 MB) | OTA and build |
| Cap the cache: iOS image cache 150 MB, Android Glide cache cleared above 150 MB, own temp files (darshan downloads, QR images) deleted after 7 days, checked at most once a day | `apps/mobile/src/utils/cacheLimit.ts`, `apps/mobile/src/app/_layout.tsx` | unbounded (iOS) / 250 MB (Android) | ≤150 MB plus about a week of temp files | OTA |
| Ship ARM CPUs only (`buildArchs`) | `apps/mobile/app.json` | 4 ABIs | 2 ABIs; native part of the universal APK roughly halves | new build |
| R8 minify and resource shrinking | `apps/mobile/app.json` (expo-build-properties) | off | on | new build |
| Play Store AAB | `eas.json` production | already `app-bundle` | unchanged | — |
| Hermes | default in RN 0.86 (Hermes V1) | on | unchanged | — |

Not changed, and why:

- **Offline calendar JSON:** it must stay bundled.
- **React Query offline snapshot:** already limited to 24 hours.
- **`@expo/ui`, `expo-glass-effect`, `expo-symbols`:** required dependencies of expo-router.
- **`react-dom` and `react-native-web`:** needed for the web form links.
- **No GIFs or videos are bundled.** Videos and darshans already come from the cloud.
- **Icon and splash PNGs:** used only at build time to generate launcher resources.

## Test checklist

- [ ] Every screen still uses the same fonts: home headings (Cormorant), body text (Inter), verses (Lora), and the Video section (Barlow, Barlow Condensed, IBM Plex Mono).
- [ ] After a new preview build, check the APK size in the EAS build page against the previous build.
- [ ] Release build smoke test with R8 on: sign-in, push notifications, darshan save/share/wallpaper, audio and video classes, QR check-in camera, forms, image picker, Supabase realtime, OTA update banner.
- [ ] Install on a 32-bit (armeabi-v7a) phone if one is available.
- [ ] Settings → Storage: browse darshans until the cache grows, relaunch the next day, and confirm the cache drops once it is over 150 MB.
- [ ] Offline: calendar, cached darshans and the home lists still open in airplane mode.
