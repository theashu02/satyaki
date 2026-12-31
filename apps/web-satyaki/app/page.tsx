import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { ArrowRight, Sparkles } from "lucide-react";
import { HOME_PAGE_STYLES } from "@/css/layout.styles";
import { getCurrentSession } from "@/lib/authSession";

async function AuthActions() {
  const session = await getCurrentSession();

  if (session) {
    return (
      <div className={HOME_PAGE_STYLES.actionsRow}>
        <Button
          render={<Link href="/dashboard" />}
          nativeButton={false}
          size="lg"
          className={HOME_PAGE_STYLES.primaryAction}
        >
          <span>Open dashboard</span>
          <ArrowRight className={HOME_PAGE_STYLES.actionIcon} />
        </Button>
      </div>
    );
  }

  return (
    <div className={HOME_PAGE_STYLES.actionsRow}>
      <Button
        render={<Link href="/auth/login" />}
        nativeButton={false}
        size="lg"
        className={HOME_PAGE_STYLES.primaryAction}
      >
        Sign in
      </Button>
      <Button
        render={<Link href="/auth/signup" />}
        nativeButton={false}
        variant="outline"
        size="lg"
        className={HOME_PAGE_STYLES.secondaryAction}
      >
        Create account
      </Button>
    </div>
  );
}

export default function Home() {
  return (
    <div className={HOME_PAGE_STYLES.root}>
      <div className={HOME_PAGE_STYLES.backdrop} />
      <main className={HOME_PAGE_STYLES.main}>
        <div className={HOME_PAGE_STYLES.brandPill}>
          <Sparkles className={HOME_PAGE_STYLES.brandIcon} />
          <span>Satyaki AI</span>
        </div>

        <h1 className={HOME_PAGE_STYLES.heading}>Welcome to Satyaki</h1>
        <p className={HOME_PAGE_STYLES.subtitle}>
          Compare models side by side, run live web search, and create in Canvas and Image Studio.
        </p>

        <div className={HOME_PAGE_STYLES.actionsWrap}>
          <Suspense fallback={<Skeleton className={HOME_PAGE_STYLES.actionsSkeleton} />}>
            <AuthActions />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
