"use client";

import { useRef, useState } from "react";

/**
 * The Simpliskool video. Shows the cover until someone presses play, so the 7 MB video only loads
 * for people who want to watch it (kind to mobile data). Plays with sound and normal controls.
 */
export function PromoVideo({ src, poster, title, seconds }: { src: string; poster: string; title: string; seconds: number }) {
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const len = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[24px] bg-[#0F2A52] shadow-[0_40px_80px_-40px_rgba(15,42,82,0.55)]">
      {playing ? (
        <video
          ref={video}
          src={src}
          poster={poster}
          controls
          autoPlay
          playsInline
          preload="auto"
          className="absolute inset-0 h-full w-full"
          aria-label={title}
          onEnded={() => {
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => null);
          }}
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 h-full w-full cursor-pointer" aria-label={`Play the video: ${title} (${len})`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          <span aria-hidden="true" className="absolute inset-0 bg-[#0F2A52]/0 transition-colors group-hover:bg-[#0F2A52]/10" />
          <span aria-hidden="true" className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#0F2A52] shadow-[0_18px_40px_-12px_rgba(15,42,82,0.6)] transition-transform group-hover:scale-110 sm:h-24 sm:w-24">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
              <path d="M7 4.5v15l12.5-7.5z" />
            </svg>
          </span>
          <span aria-hidden="true" className="absolute bottom-4 right-4 rounded-full bg-[#0F2A52]/85 px-3 py-1 text-sm font-bold text-white">
            {len}
          </span>
        </button>
      )}
    </div>
  );
}
