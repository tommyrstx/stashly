"use client";

import { useState } from "react";

const TINTS = ["#1E2A22", "#22222A", "#26222E", "#2A241A", "#1A2229", "#28231E", "#2A1F24"];

function tintFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** The link's preview image, loaded straight from the source site. Falls back to a tinted tile with a letter. */
export function Thumb({ src, seed, className = "size-14 rounded-[10px]" }: { src: string | null; seed: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 bg-raised object-cover`}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center text-lg font-semibold text-soft`}
      style={{ background: tintFor(seed) }}
    >
      {seed.replace(/^www\./, "").charAt(0).toUpperCase()}
    </div>
  );
}
