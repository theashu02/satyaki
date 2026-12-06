import { cn } from "./utils";

const sizeVariants = {
  xs: {
    container: "gap-1.5 text-[10px]",
    spinner: "size-3.5 border-[1.5px]",
  },
  sm: {
    container: "gap-2 text-xs",
    spinner: "size-4 border-2",
  },
  md: {
    container: "gap-3 text-sm",
    spinner: "size-6 border-2",
  },
  lg: {
    container: "gap-3.5 text-base",
    spinner: "size-8 border-[3px]",
  },
  xl: {
    container: "gap-4 text-lg",
    spinner: "size-11 border-[3px]",
  },
} as const;

const colorVariants = {
  muted: "text-muted-foreground",
  default: "text-foreground",
  primary: "text-primary",
  success: "text-primary",
  warning: "text-accent-foreground",
  danger: "text-destructive",
  info: "text-secondary-foreground",
} as const;

export type LoaderSize = keyof typeof sizeVariants;
export type LoaderColor = keyof typeof colorVariants;

type LoaderProps = {
  className?: string;
  spinnerClassName?: string;
  label?: string;
  size?: LoaderSize;
  color?: LoaderColor;
};

export function Loader({
  className,
  spinnerClassName,
  label = "Loading...",
  size = "md",
  color = "muted",
}: LoaderProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center justify-center tracking-wider uppercase",
        sizeVariants[size].container,
        colorVariants[color],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "animate-spin rounded-full border-current border-r-transparent motion-reduce:animate-none",
          sizeVariants[size].spinner,
          spinnerClassName,
        )}
      />
      {label ? <span>{label}</span> : null}
    </span>
  );
}
