import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Code2, Columns3, Globe, ImagePlus, Sparkles, Zap } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { APP_ROUTES } from "@/common/config/routes";
import { GeminiSparkleIcon } from "@/components/gemini/workspace/geminiIcons";
import { LANDING_FEATURES, LANDING_HIGHLIGHTS, type LandingFeatureItem } from "./landingData";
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
    <div className="bg-gemini-bg text-gemini-text relative min-h-dvh">
      <div className="lm-glow-backdrop pointer-events-none fixed inset-0" />

      <header className="border-gemini-border/60 bg-gemini-bg/80 relative z-10 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={APP_ROUTES.landing}
            className="text-gemini-text hover:bg-gemini-surface-hover flex items-center gap-2.5 rounded-full px-2 py-1 text-lg font-medium tracking-[-0.02em] transition-colors"
          >
            <GeminiSparkleIcon className="size-6" />
            <span>Satyaki</span>
          </Link>

          <nav className="text-gemini-text-muted hidden items-center gap-6 text-sm md:flex">
            <a href="#features" className="hover:text-gemini-text transition-colors">
              Features
            </a>
            <Link href={APP_ROUTES.chat} className="hover:text-gemini-text transition-colors">
              Chat Workspace
            </Link>
            <Link href={APP_ROUTES.image} className="hover:text-gemini-text transition-colors">
              Image Studio
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <LandingThemeToggle />
            <Link
              href={APP_ROUTES.chat}
              className="bg-gemini-accent text-gemini-accent-fg hover:bg-gemini-accent-hover inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition-colors sm:text-sm"
            >
              <span>Open App</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-14 pb-20 sm:px-6 sm:pt-20">
        <section className="mx-auto max-w-3xl text-center">
          <Badge
            variant="outline"
            className="border-gemini-border bg-gemini-surface/80 text-gemini-text-muted mb-5 h-7 gap-1.5 px-3.5 text-xs font-medium"
          >
            <Sparkles className="text-gemini-accent size-3.5" />
            <span>AI Chat · Web Search · Image Studio</span>
          </Badge>

          <h1 className="text-gemini-text text-4xl leading-[1.12] font-normal tracking-[-0.03em] sm:text-5xl md:text-6xl">
            Think, research, and build in one focused AI workspace
          </h1>

          <p className="text-gemini-text-muted mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
            Satyaki combines fast single-model chat, MCP connectors, live Parallel web search, an
            interactive HTML &amp; code Canvas, and dedicated image generation at{" "}
            <code className="border-gemini-border bg-gemini-surface text-gemini-text rounded-md border px-1.5 py-0.5 font-mono text-xs sm:text-sm">
              /app
            </code>
            .
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={APP_ROUTES.chat}
              className="bg-gemini-accent text-gemini-accent-fg shadow-gemini-composer hover:bg-gemini-accent-hover inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium transition-colors"
            >
              <span>Launch Chat Workspace</span>
              <ArrowRight className="size-4" />
            </Link>

            <Link
              href={APP_ROUTES.image}
              className="border-gemini-border bg-gemini-surface/80 text-gemini-text hover:bg-gemini-surface-hover inline-flex h-11 items-center gap-2 rounded-full border px-6 text-sm font-medium transition-colors"
            >
              <ImagePlus className="text-gemini-accent size-4" />
              <span>Open Image Studio</span>
            </Link>
          </div>

          <dl className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LANDING_HIGHLIGHTS.map((item) => (
              <div
                key={item.label}
                className="border-gemini-border/80 bg-gemini-surface/70 rounded-2xl border px-4 py-3 text-left"
              >
                <dt className="text-gemini-text-subtle text-xs">{item.label}</dt>
                <dd className="text-gemini-text mt-1 text-sm font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="features" aria-labelledby="features-heading" className="mt-20 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-gemini-text text-2xl font-normal tracking-tight sm:text-3xl">
                Built for real-time research and creation
              </h2>
              <p className="text-gemini-text-muted mt-1.5 text-sm sm:text-base">
                Start a conversation in{" "}
                <Link
                  href={APP_ROUTES.chat}
                  className="text-gemini-accent decoration-gemini-accent/40 hover:decoration-gemini-accent underline underline-offset-4"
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
                className="border-gemini-border/80 bg-gemini-surface/65 hover:border-gemini-outline/50 hover:bg-gemini-surface flex flex-col justify-between rounded-3xl border p-6 shadow-xs transition-colors"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span className="bg-gemini-surface-elevated flex size-10 items-center justify-center rounded-2xl">
                      {renderFeatureIcon(feature.icon)}
                    </span>
                    <Badge
                      variant="secondary"
                      className="bg-gemini-surface-elevated text-gemini-text-muted text-xs font-medium"
                    >
                      {feature.badge}
                    </Badge>
                  </div>
                  <h3 className="text-gemini-text text-base font-medium">{feature.title}</h3>
                  <p className="text-gemini-text-muted mt-2 text-sm leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-gemini-border/60 relative z-10 border-t py-6">
        <div className="text-gemini-text-subtle mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6">
          <span>Satyaki AI Workspace</span>
          <div className="flex items-center gap-4">
            <Link href={APP_ROUTES.chat} className="hover:text-gemini-text transition-colors">
              Chat (/app)
            </Link>
            <Link href={APP_ROUTES.image} className="hover:text-gemini-text transition-colors">
              Images (/app/image)
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
