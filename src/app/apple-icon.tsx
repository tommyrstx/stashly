import { ImageResponse } from "next/og";
import { TRAY_BODY, TRAY_NOTCH } from "@/components/Logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Full-bleed mint square; iOS and Android round the corners themselves. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#34D399", display: "flex" }}>
        <svg width="180" height="180" viewBox="0 0 100 100">
          <path d={TRAY_BODY} fill="#000" />
          <path d={TRAY_NOTCH} fill="none" stroke="#34D399" strokeWidth="5" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
