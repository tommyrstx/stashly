/** Stashly's mark: a black inbox tray on mint. Used for the app icon and in the app. */
export const TRAY_BODY = "M16 50l10-30h48l10 30v24a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8z";
export const TRAY_NOTCH = "M16 50h20l5 9h18l5-9h20";

export function LogoMark({ size = 26, radius = 8 }: { size?: number; radius?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center bg-accent"
      style={{ width: size, height: size, borderRadius: radius }}
    >
      <svg width={size} height={size} viewBox="0 0 100 100">
        <path d={TRAY_BODY} fill="#000" />
        <path d={TRAY_NOTCH} fill="none" stroke="#34D399" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
