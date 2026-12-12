// expo-camera, loaded only if this build has its native module.
//
// The app ships JS updates over EAS Update. Builds installed before
// expo-camera was added have no ExpoCamera native module, and importing the
// package there throws at load time ("Cannot find native module
// 'ExpoCamera'"). Requiring it inside try/catch lets the check-in screen fall
// back to typed codes on those builds instead of crashing the whole app.

type ExpoCamera = typeof import("expo-camera");

let loaded: ExpoCamera | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  loaded = require("expo-camera") as ExpoCamera;
} catch {
  loaded = null;
}

export const expoCamera = loaded;
