"""Generate the app icon assets from the master artwork.

Usage (from apps/mobile):
    python scripts/generate-app-icons.py [path/to/master.png]

Defaults to assets/icon-source/space-kharagpur-icon-master.png.
Needs Pillow, numpy and opencv-python.

Outputs:
  assets/images/icon.png                     1024x1024 full-bleed square. Expo
                                             resizes it into the legacy
                                             mipmap-*/ic_launcher(_round) icons.
  assets/images/android-icon-foreground.png  1024x1024 adaptive foreground (108dp
                                             canvas). Flag, temple, lotus and diya
                                             fit inside the 66dp safe circle.
  assets/images/android-icon-background.png  1024x1024 adaptive background: the
                                             artwork's own colors, blurred.
  assets/store/play-store-icon-512.png       512x512 Play Console icon.

Expo prebuild turns these into every density (mdpi..xxxhdpi), writes
mipmap-anydpi-v26/ic_launcher.xml and ic_launcher_round.xml, and sets
android:icon / android:roundIcon in AndroidManifest.xml.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = ROOT / "assets" / "icon-source" / "space-kharagpur-icon-master.png"

# Key points of the artwork, in pixels of the 2048x2048 master. These must
# all stay inside the adaptive icon's safe circle.
MASTER_SIZE = 2048
KEY_POINTS = [
    (1023, 191),   # finial above the flag
    (1323, 345),   # tail of the flag
    (694, 1161),   # left eave of the temple
    (1352, 1161),  # right eave of the temple
    (530, 1580),   # leftmost lotus petal
    (1532, 1468),  # rightmost lotus petal
    (551, 1696),   # lower-left petal
    (1510, 1696),  # lower-right petal
    (678, 1738),
    (1367, 1738),
    (1023, 1791),  # bottom of the lotus
]

CANVAS = 1024
# Android adaptive icons: 108dp canvas, 72dp viewport, 66dp safe circle.
SAFE_RADIUS = CANVAS * (33 / 108)
MARGIN = 0.97


def fill_rounded_corners(img: Image.Image) -> Image.Image:
    """The master has white rounded corners: repaint them so the art is a
    full-bleed square. Every mask (circle, squircle, Play's rounded square)
    hides these corners, so a smooth fill is enough."""
    rgb = np.array(img.convert("RGB"))
    h, w = rgb.shape[:2]
    mask = np.zeros((h + 2, w + 2), np.uint8)
    flags = 4 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8)
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        cv2.floodFill(rgb, mask, seed, (0, 0, 0), (40, 40, 40), (40, 40, 40), flags)
    mask = mask[1:-1, 1:-1]
    # The generator's watermark sparkle sits on the bottom-right corner's edge.
    s = w / MASTER_SIZE
    cv2.circle(mask, (round(1918 * s), round(1918 * s)), round(40 * s), 255, -1)
    # Take in the anti-aliased rim as well.
    mask = cv2.dilate(mask, np.ones((15, 15), np.uint8))

    # Push-pull fill: each hole pixel takes the mean of the nearest real
    # pixels, from fine to coarse scales. Smooth, with no streaks.
    img = rgb.astype(np.float32)
    valid = (mask == 0).astype(np.float32)
    filled = img.copy()
    todo = mask > 0
    for sigma in (6, 12, 24, 48, 96, 192, 384):
        num = cv2.GaussianBlur(img * valid[..., None], (0, 0), sigma)
        den = cv2.GaussianBlur(valid, (0, 0), sigma)
        ok = todo & (den > 0.15)
        filled[ok] = num[ok] / den[ok, None]
        todo &= ~ok
    # Blend the seam over a few pixels.
    alpha = cv2.GaussianBlur((mask > 0).astype(np.float32), (0, 0), 3)[..., None]
    alpha = np.maximum(alpha, (mask > 0)[..., None])
    out = img * (1 - alpha) + filled * alpha
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def adaptive_foreground(art: Image.Image) -> Image.Image:
    pts = np.array(KEY_POINTS, np.float32) * (art.width / MASTER_SIZE)
    (cx, cy), r = cv2.minEnclosingCircle(pts)
    scale = SAFE_RADIUS * MARGIN / r
    size = round(art.width * scale)
    resized = art.resize((size, size), Image.LANCZOS)
    left = round(CANVAS / 2 - cx * scale)
    top = round(CANVAS / 2 - cy * scale)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.paste(resized.convert("RGBA"), (left, top))
    viewport = CANVAS * 18 / 108
    covers = left <= viewport and top <= viewport and \
        left + size >= CANVAS - viewport and top + size >= CANVAS - viewport
    print(f"foreground: art {size}px at ({left},{top}); "
          f"covers 72dp viewport: {covers}")
    return canvas


def adaptive_background(art: Image.Image) -> Image.Image:
    bg = art.resize((CANVAS, CANVAS), Image.LANCZOS)
    return bg.filter(ImageFilter.GaussianBlur(48))


def main() -> None:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
    master = Image.open(source)
    art = fill_rounded_corners(master)

    images = ROOT / "assets" / "images"
    store = ROOT / "assets" / "store"
    store.mkdir(parents=True, exist_ok=True)

    art.resize((1024, 1024), Image.LANCZOS).save(images / "icon.png", optimize=True)
    art.resize((512, 512), Image.LANCZOS).save(store / "play-store-icon-512.png", optimize=True)
    adaptive_foreground(art).save(images / "android-icon-foreground.png", optimize=True)
    adaptive_background(art).save(images / "android-icon-background.png", optimize=True)
    splash_icon(art).save(images / "splash-icon.png", optimize=True)
    print("done")


def splash_icon(art: Image.Image) -> Image.Image:
    """Native splash image: the artwork cropped to a circle. Android 12+
    masks the splash icon to a circle anyway; doing it here makes older
    Android and iOS match. WelcomeOverlay starts from this same circle and
    grows it, so the handover is seamless."""
    size = 1024
    icon = art.resize((size, size), Image.LANCZOS).convert("RGBA")
    scale = 4  # supersample the mask for a smooth edge
    mask = Image.new("L", (size * scale, size * scale), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * scale - 1, size * scale - 1), fill=255)
    icon.putalpha(mask.resize((size, size), Image.LANCZOS))
    return icon


if __name__ == "__main__":
    main()
