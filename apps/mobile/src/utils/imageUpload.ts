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
