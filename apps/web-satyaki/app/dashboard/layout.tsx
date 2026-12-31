import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Skeleton } from "@repo/ui/skeleton";
import { Sparkles } from "lucide-react";
import { signOutAction } from "@/app/auth/actions";
import { SignOutButton } from "@/components/auth/signOutButton";
import { DASHBOARD_LAYOUT_STYLES } from "@/css/dashboard.styles";
import { requireAuth } from "@/lib/authSession";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const session = await requireAuth("/dashboard");

  return (
    <div className={DASHBOARD_LAYOUT_STYLES.root}>
      <header className={DASHBOARD_LAYOUT_STYLES.header}>
        <div className={DASHBOARD_LAYOUT_STYLES.headerInner}>
          <Link href="/dashboard" className={DASHBOARD_LAYOUT_STYLES.brandLink}>
            <Sparkles
              className={DASHBOARD_LAYOUT_STYLES.brandIcon}
            />
            <span>Satyaki</span>
          </Link>

          <div className={DASHBOARD_LAYOUT_STYLES.headerActions}>
            <span className={DASHBOARD_LAYOUT_STYLES.userEmail}>
              {session.user.email}
            </span>
            <form action={signOutAction}>
              <SignOutButton />
            </form>
          </div>
        </div>
      </header>

      <main className={DASHBOARD_LAYOUT_STYLES.main}>{children}</main>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className={DASHBOARD_LAYOUT_STYLES.fallbackRoot}>
          <Skeleton className={DASHBOARD_LAYOUT_STYLES.fallbackSkeleton} />
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
