import type { ImageInspirationCard } from "./imageTemplates";

export function CardMotifArt({ card }: { card: ImageInspirationCard }) {
  switch (card.motif) {
    case "poster":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute inset-x-7 top-12 bottom-16 rounded-xl border border-amber-400/35 bg-linear-to-b from-amber-500/20 via-orange-600/15 to-transparent" />
          <div className="absolute left-1/2 top-16 size-24 -translate-x-1/2 rounded-full bg-amber-400/25 blur-xl" />
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-lg font-bold tracking-[0.2em] text-amber-200/75">
            CINEMA
          </span>
        </div>
      );
    case "grid":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 grid grid-cols-2 grid-rows-2 gap-1.5 opacity-60"
        >
          <div className="rounded-lg bg-white/15" />
          <div className="rounded-lg bg-white/8" />
          <div className="rounded-lg bg-white/8" />
          <div className="rounded-lg bg-white/15" />
        </div>
      );
    case "bloom":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                "repeating-conic-gradient(from 0deg at 50% 42%, rgba(251,146,60,0.28) 0deg 12deg, transparent 12deg 24deg)",
            }}
          />
          <div className="absolute bottom-0 inset-x-0 h-20 bg-linear-to-t from-sky-500/25 to-transparent" />
        </div>
      );
    case "flash":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute left-1/2 top-1/3 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/25 blur-xl" />
          <div className="absolute left-1/2 top-1/3 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35 bg-white/15" />
        </div>
      );
    case "typographic":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 flex flex-col justify-center gap-2 opacity-75"
        >
          <div className="h-14 w-14 rounded-full bg-blue-300/35" />
          <div className="h-3 w-4/5 rounded-full bg-white/30" />
          <div className="h-3 w-3/5 rounded-full bg-white/20" />
        </div>
      );
    case "ceramic":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="h-24 w-16 rounded-t-3xl rounded-b-xl border border-amber-200/30 bg-linear-to-b from-amber-100/25 to-amber-900/20 shadow-lg" />
        </div>
      );
    case "atrium":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 rounded-t-full border border-emerald-300/30 bg-linear-to-b from-emerald-300/20 to-transparent"
        />
      );
    case "isometric":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="size-20 rotate-45 rounded-2xl border border-violet-300/35 bg-violet-400/20 shadow-md" />
        </div>
      );
  }
}
