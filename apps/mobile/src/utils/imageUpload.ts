import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { UploadImage } from "@space-kharagpur/api";

/** Longest side after resizing. */
const MAX_DIMENSION = 1600;
/** Upload target; quality steps down until the file fits. */
const MAX_BYTES = 500 * 1024;
const QUALITY_STEPS = [0.82, 0.7, 0.58, 0.46, 0.35];

export type PickedImage = { uri: string; width: number; height: number };

/**
 * Pick from the gallery or take a photo. Null if cancelled or permission
 * was refused (the devotee is told which).
 */
export async function pickImage(source: "library" | "camera"): Promise<PickedImage | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera permission needed", "Allow camera access in Settings to take a photo.");
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    const asset = result.canceled ? null : result.assets[0];
    return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
  }
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert("Photo access needed", "Allow photo library access in Settings to pick an image.");
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/**
 * Resize so the long side is at most 1600px and encode as WebP, lowering
 * quality until it is under 500 KB. Uses the SDK 57 context API
 * (manipulate().resize().renderAsync().saveAsync()), as darshan/upload.tsx does.
 */
export async function compressToWebp(image: PickedImage): Promise<UploadImage> {
  const longSide = Math.max(image.width, image.height);
  let context = ImageManipulator.manipulate(image.uri);
  if (longSide > MAX_DIMENSION) {
    context = context.resize(image.width >= image.height ? { width: MAX_DIMENSION } : { height: MAX_DIMENSION });
  }
  const rendered = await context.renderAsync();

  let data: ArrayBuffer | null = null;
  for (const compress of QUALITY_STEPS) {
    const saved = await rendered.saveAsync({ format: SaveFormat.WEBP, compress });
    // ArrayBuffer rather than Blob: React Native's Blob can reach Supabase
    // Storage as an empty file.
    data = await (await fetch(saved.uri)).arrayBuffer();
    if (data.byteLength <= MAX_BYTES) break;
  }
  if (!data) throw new Error("Couldn't prepare the image.");
  return { data, contentType: "image/webp", extension: "webp" };
}

const AVATAR_SIZE = 256;
const AVATAR_MAX_BYTES = 30 * 1024;
const AVATAR_QUALITY_STEPS = [0.78, 0.65, 0.52, 0.4];

/**
 * Center-crop to square (if needed), resize to 256×256, and encode as WebP
 * targeting <= 30 KB so 10k+ devotee avatars stay around ~150–250 MB total.
 */
export async function compressAvatarToWebp(image: PickedImage): Promise<UploadImage> {
  let context = ImageManipulator.manipulate(image.uri);
  if (image.width > 0 && image.height > 0 && image.width !== image.height) {
    const side = Math.min(image.width, image.height);
    context = context.crop({
      originX: Math.floor((image.width - side) / 2),
      originY: Math.floor((image.height - side) / 2),
      width: side,
      height: side,
    });
  }
  context = context.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  const rendered = await context.renderAsync();

  let data: ArrayBuffer | null = null;
  for (const compress of AVATAR_QUALITY_STEPS) {
    const saved = await rendered.saveAsync({ format: SaveFormat.WEBP, compress });
    data = await (await fetch(saved.uri)).arrayBuffer();
    if (data.byteLength <= AVATAR_MAX_BYTES) break;
  }
  if (!data) throw new Error("Couldn't prepare the avatar photo.");
  return { data, contentType: "image/webp", extension: "webp" };
}
