import { requireOptionalNativeModule } from "expo-modules-core";

interface ExpoWallpaperNativeModule {
  setWallpaper(localFileUri: string, target: string): Promise<void>;
}

// requireOptionalNativeModule (not requireNativeModule) — this module only
// has an Android implementation (see expo-module.config.json), so on web,
// iOS, and Android without a native rebuild (Expo Go) there is no
// "ExpoWallpaper" native module registered at all. requireNativeModule
// throws *at import time* in that case, which would crash the whole app
// bundle the instant anything imports "expo-wallpaper" — including on web,
// where this file is still statically imported even though setWallpaper()
// is never called there. requireOptionalNativeModule returns null instead;
// the null check lives in index.ts's setWallpaper(), which only throws when
// someone actually tries to call it on an unsupported platform.
export default requireOptionalNativeModule<ExpoWallpaperNativeModule>("ExpoWallpaper");
