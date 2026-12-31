export const AUTH_LAYOUT_STYLES = {
  root: "relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-background",
  main: "relative isolate flex min-h-dvh w-full flex-col justify-center sm:min-h-0 sm:w-[480px] sm:max-w-[480px]",
  footer:
    "fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 text-xs text-gemini-text-subtle sm:bottom-8",
  footerLink:
    "transition-colors hover:text-gemini-text focus-visible:text-gemini-text focus-visible:outline-none",
} as const;

export const AUTH_BACKGROUND_STYLES = {
  tile: "pointer-events-none absolute z-10 hidden size-[240px] transition-[transform,opacity,background-color] duration-[1800ms] ease-in-out motion-reduce:transition-none sm:block",
  trail:
    "absolute transition-transform duration-[1800ms] ease-in-out motion-reduce:transition-none",
} as const;

export const AUTH_FORM_STYLES = {
  section:
    "animate-gemini-enter relative z-30 flex min-h-dvh w-full flex-col justify-center bg-card px-8 pt-8 pb-20 sm:min-h-0 sm:px-12 sm:pt-12 sm:pb-24",
  brandLink: "w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
  brandMark: "size-10",
  heading: "mt-5 font-heading text-[32px] leading-10 font-medium tracking-tight text-gemini-text",
  subtitle: "mt-3 text-md text-gemini-text-muted font-light",
  errorAlert: "mt-6",
  form: "mt-9 flex w-full flex-col",
  labelRow: "mb-1.5 flex items-center justify-between gap-3",
  label: "text-sm font-normal text-gemini-text",
  forgotButton:
    "h-auto cursor-pointer p-0 text-sm font-normal text-gemini-text-subtle hover:text-gemini-text hover:no-underline",
  input:
    "h-12 rounded-lg border-gemini-composer-border bg-gemini-composer px-3.5 text-base font-light text-gemini-text shadow-none placeholder:text-gemini-text-subtle focus-visible:border-gemini-outline focus-visible:ring-0 md:text-base dark:bg-gemini-surface/60",
  continueButton: "mt-4 h-10 self-end rounded-lg px-5 font-light",
  continueSpinner: "size-4 animate-spin",
  sentEmail: "font-medium text-gemini-text",
  sentActions: "mt-8 flex items-center justify-between gap-3",
  resendButton: "h-10 rounded-lg px-4 font-light",
  providersGrid: "mt-6 grid w-full grid-cols-3 gap-2",
  providerButton:
    "h-11 w-full rounded-lg border-0 bg-muted text-gemini-text transition-[background-color,transform] duration-75 hover:bg-gemini-surface-hover active:scale-[0.98] dark:bg-gemini-surface dark:hover:bg-gemini-surface-hover",
  providerSpinner: "size-4.5 animate-spin text-primary",
  providerIcon: "size-[18px]",
  switchText: "mt-8 text-center text-[13px] text-gemini-text-subtle font-light",
  switchLink:
    "font-light text-gemini-text underline-offset-4 transition-colors hover:underline text-[13px]",
  skeletonSection:
    "relative z-30 flex min-h-dvh w-full flex-col justify-center bg-card px-8 pt-8 pb-20 sm:min-h-0 sm:px-12 sm:pt-12 sm:pb-24",
  skeletonLogo: "size-10 rounded-lg",
  skeletonHeading: "mt-5 h-9 w-60",
  skeletonSubtitle: "mt-3 h-4 w-44",
  skeletonLabel: "mt-9 h-4 w-16",
  skeletonInput: "mt-2 h-12 w-full rounded-lg",
  skeletonProvidersGrid: "mt-6 grid grid-cols-3 gap-2",
  skeletonProviderButton: "h-11 rounded-lg",
} as const;

export const SIGN_OUT_BUTTON_STYLES = {
  button:
    "rounded-full border-gemini-border bg-gemini-surface-elevated px-3.5 text-gemini-text hover:bg-gemini-surface-hover",
  spinner: "size-3.5 animate-spin",
  icon: "size-3.5",
} as const;
