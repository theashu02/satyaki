export const NOT_FOUND_STYLES = {
  root: "relative flex min-h-dvh w-full flex-col overflow-hidden bg-[#f5f5f5] px-6 py-8 text-[#0a0a0a] md:block md:p-0 dark:bg-background dark:text-foreground",
  stage: "pointer-events-none absolute inset-0 overflow-hidden",
  glyphs:
    "absolute top-0 left-0 origin-top-left overflow-visible will-change-transform",
  eyes: "pointer-events-none absolute right-[15vh] bottom-[37vh] h-auto w-20 will-change-transform md:right-[33.33vw] md:bottom-[30vh] md:w-28",
  content:
    "relative z-10 mt-auto flex w-full flex-col items-start gap-6 md:mt-0 md:px-14 md:pt-20",
  brand: "inline-flex items-center gap-2 text-sm font-medium tracking-tight opacity-85 transition-opacity hover:opacity-100",
  brandIcon: "size-5",
  title:
    "m-0 font-heading text-[56px] leading-[0.94] font-bold tracking-[-0.02em] sm:text-[64px] md:text-[72px]",
  name: "font-normal text-lg tracking-wider",
  cta: "inline-flex h-12 items-center justify-center rounded-xl bg-[#0a0a0a] px-6 text-base font-normal text-white sm:h-14 sm:text-lg dark:bg-foreground dark:text-background",
} as const;
