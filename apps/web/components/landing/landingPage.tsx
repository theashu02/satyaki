import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Code2,
  Columns3,
  Globe,
  ImagePlus,
  Sparkles,
  Zap,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { GeminiSparkleIcon } from "@/components/gemini/geminiIcons";
import { APP_ROUTES } from "@/common/config/routes";
import {
  LANDING_FEATURES,
  LANDING_HIGHLIGHTS,
  type LandingFeatureItem,
} from "./landingData";
import { LandingThemeToggle } from "./landingThemeToggle";

function renderFeatureIcon(icon: LandingFeatureItem["icon"]): ReactNode {
  const cls = "size-5 text-gemini-accent";
  switch (icon) {
    case "models":
      return <Columns3 className={cls} />;
    case "search":
      return <Globe className={cls} />;
    case "canvas":
      return <Code2 className={cls} />;
    case "image":
      return <ImagePlus className={cls} />;
    case "gems":
      return <Sparkles className={cls} />;
    case "speed":
      return <Zap className={cls} />;
  }
}

export function LandingPage() {
  return (
    <div className="relative min-h-dvh bg-gemini-bg text-gemini-text">
      <div
        aria-hidden="true"
        className="lm-glow-backdrop pointer-events-none fixed inset-0"
      />

      <header className="relative z-10 border-b border-gemini-border/60 bg-gemini-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={APP_ROUTES.landing}
            className="flex items-center gap-2.5 rounded-full px-2 py-1 text-lg font-medium tracking-[-0.02em] text-gemini-text transition-colors hover:bg-gemini-surface-hover"
          >
            <GeminiSparkleIcon className="size-6" />
            <span>Satyaki</span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-sm text-gemini-text-muted md:flex"
          >
            <a
              href="#features"
              className="transition-colors hover:text-gemini-text"
            >
              Features
            </a>
            <Link
              href={APP_ROUTES.chat}
              className="transition-colors hover:text-gemini-text"
            >
              Chat Workspace
            </Link>
            <Link
              href={APP_ROUTES.image}
              className="transition-colors hover:text-gemini-text"
            >
              Image Studio
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <LandingThemeToggle />
            <Link
              href={APP_ROUTES.chat}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gemini-accent px-4 text-xs font-medium text-gemini-accent-fg transition-colors hover:bg-gemini-accent-hover sm:text-sm"
            >
              <span>Open App</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20">
        <section className="mx-auto max-w-3xl text-center">
          <Badge
            variant="outline"
            className="mb-5 h-7 gap-1.5 border-gemini-border bg-gemini-surface/80 px-3.5 text-xs font-medium text-gemini-text-muted"
          >
            <Sparkles className="size-3.5 text-gemini-accent" />
            <span>AI Chat · Web Search · Image Studio</span>
          </Badge>

          <h1 className="text-4xl font-normal leading-[1.12] tracking-[-0.03em] text-gemini-text sm:text-5xl md:text-6xl">
            Think, research, and build in one focused AI workspace
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-gemini-text-muted sm:text-lg">
            Satyaki combines fast single-model chat, MCP connectors, PDF
            workflows, live Parallel web search, an interactive HTML &amp; code
            Canvas, and dedicated image generation at{" "}
            <code className="rounded-md border border-gemini-border bg-gemini-surface px-1.5 py-0.5 font-mono text-xs text-gemini-text sm:text-sm">
              /app
            </code>
            .
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={APP_ROUTES.chat}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-gemini-accent px-6 text-sm font-medium text-gemini-accent-fg shadow-gemini-composer transition-colors hover:bg-gemini-accent-hover"
            >
              <span>Launch Chat Workspace</span>
              <ArrowRight className="size-4" />
            </Link>

            <Link
              href={APP_ROUTES.image}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-gemini-border bg-gemini-surface/80 px-6 text-sm font-medium text-gemini-text transition-colors hover:bg-gemini-surface-hover"
            >
              <ImagePlus className="size-4 text-gemini-accent" />
              <span>Open Image Studio</span>
            </Link>
          </div>

          <dl className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LANDING_HIGHLIGHTS.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-gemini-border/80 bg-gemini-surface/70 px-4 py-3 text-left"
              >
                <dt className="text-xs text-gemini-text-subtle">{item.label}</dt>
                <dd className="mt-1 text-sm font-medium text-gemini-text">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          id="features"
          aria-labelledby="features-heading"
          className="mt-20 space-y-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="features-heading"
                className="text-2xl font-normal tracking-tight text-gemini-text sm:text-3xl"
              >
                Built for real-time research and creation
              </h2>
              <p className="mt-1.5 text-sm text-gemini-text-muted sm:text-base">
                Start a conversation in{" "}
                <Link
                  href={APP_ROUTES.chat}
                  className="text-gemini-accent underline decoration-gemini-accent/40 underline-offset-4 hover:decoration-gemini-accent"
                >
                  /app
                </Link>{" "}
                and every thread gets its own dedicated workspace URL.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_FEATURES.map((feature) => (
              <article
                key={feature.id}
                className="flex flex-col justify-between rounded-3xl border border-gemini-border/80 bg-gemini-surface/65 p-6 shadow-xs transition-colors hover:border-gemini-outline/50 hover:bg-gemini-surface"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span className="flex size-10 items-center justify-center rounded-2xl bg-gemini-surface-elevated">
                      {renderFeatureIcon(feature.icon)}
                    </span>
                    <Badge
                      variant="secondary"
                      className="bg-gemini-surface-elevated text-xs font-medium text-gemini-text-muted"
                    >
                      {feature.badge}
                    </Badge>
                  </div>
                  <h3 className="text-base font-medium text-gemini-text">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-gemini-text-muted">
                    {feature.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-gemini-border/60 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-gemini-text-subtle sm:px-6">
          <span>Satyaki AI Workspace</span>
          <div className="flex items-center gap-4">
            <Link
              href={APP_ROUTES.chat}
              className="transition-colors hover:text-gemini-text"
            >
              Chat (/app)
            </Link>
            <Link
              href={APP_ROUTES.image}
              className="transition-colors hover:text-gemini-text"
            >
              Images (/app/image)
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
