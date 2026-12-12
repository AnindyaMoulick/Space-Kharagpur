import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { Platform } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
// The package is typed with `export =`, so a default import is the right form.
// eslint-disable-next-line import/no-named-as-default
import qrcode from "qrcode-generator";

export type QrCodeHandle = {
  /**
   * The QR as a base64 image (no "data:" prefix) and its file type: a PNG
   * on Android/iOS (react-native-svg renders it), a GIF on web, where
   * react-native-svg can't rasterise.
   */
  toBase64: () => Promise<{ base64: string; mimeType: "image/png" | "image/gif" }>;
};

/**
 * A QR code drawn with react-native-svg from qrcode-generator's matrix. Pure
 * JavaScript on top of what the app already ships, so it updates over the air.
 * Error correction "M" survives a little poster damage and stays scannable
 * from a phone screen; a 4-module quiet zone is the spec minimum.
 */
export const QrCode = forwardRef<QrCodeHandle, { value: string; size: number }>(function QrCode(
  { value, size },
  ref,
) {
  const svgRef = useRef<Svg>(null);

  const { path, count } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const modules = qr.getModuleCount();
    let d = "";
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) d += `M${col + 4},${row + 4}h1v1h-1z`;
      }
    }
    return { path: d, count: modules + 8 };
  }, [value]);

  useImperativeHandle(
    ref,
    () => ({
      toBase64: () =>
        new Promise((resolve, reject) => {
          if (Platform.OS === "web") {
            const qr = qrcode(0, "M");
            qr.addData(value);
            qr.make();
            const dataUrl = qr.createDataURL(10, 40);
            resolve({ base64: dataUrl.split(",")[1] ?? "", mimeType: "image/gif" });
            return;
          }
          const svg = svgRef.current as unknown as {
            toDataURL?: (cb: (base64: string) => void, options?: { width: number; height: number }) => void;
          } | null;
          if (!svg?.toDataURL) {
            reject(new Error("QR image export isn't available on this device."));
            return;
          }
          svg.toDataURL((base64) => resolve({ base64, mimeType: "image/png" }), { width: 1024, height: 1024 });
        }),
    }),
    [value],
  );

  return (
    <Svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${count} ${count}`}>
      <Rect x={0} y={0} width={count} height={count} fill="#FFFFFF" />
      <Path d={path} fill="#000000" />
    </Svg>
  );
});
