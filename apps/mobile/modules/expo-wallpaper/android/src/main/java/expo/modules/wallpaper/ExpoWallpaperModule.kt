package expo.modules.wallpaper

import android.app.WallpaperManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream

// Backs apps/mobile/modules/expo-wallpaper/index.ts's setWallpaper() — see
// that file for the JS-facing contract (local file:// URI in, target
// "home"/"lock"/"both").
class ExpoWallpaperModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoWallpaper")

    AsyncFunction("setWallpaper") { localFileUri: String, target: String ->
      val context = appContext.reactContext ?: throw Exception("React context is not available")
      val path = Uri.parse(localFileUri).path ?: throw Exception("Invalid local file URI: $localFileUri")
      val file = File(path)
      if (!file.exists()) throw Exception("File does not exist at $path")

      val bitmap = FileInputStream(file).use { stream -> BitmapFactory.decodeStream(stream) }
        ?: throw Exception("Could not decode image at $path")

      val wallpaperManager = WallpaperManager.getInstance(context)

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        val which = when (target) {
          "home" -> WallpaperManager.FLAG_SYSTEM
          "lock" -> WallpaperManager.FLAG_LOCK
          else -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
        }
        wallpaperManager.setBitmap(bitmap, null, true, which)
      } else {
        // Pre-Nougat (API < 24) has no separate lock-screen wallpaper API —
        // setBitmap sets the single (home) wallpaper regardless of `target`.
        wallpaperManager.setBitmap(bitmap)
      }

      bitmap.recycle()
    }
  }
}
