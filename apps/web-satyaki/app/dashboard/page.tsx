import { Suspense } from "react";
import type { Metadata } from "next";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Card, CardContent, CardHeader } from "@repo/ui/card";
import { Separator } from "@repo/ui/separator";
import { Skeleton } from "@repo/ui/skeleton";
import { ShieldCheck } from "lucide-react";
import { DASHBOARD_PAGE_STYLES } from "@/css/dashboard.styles";
import { requireAuth } from "@/lib/authSession";

export const metadata: Metadata = {
  title: "Dashboard | Satyaki",
  description: "Your authenticated Satyaki workspace.",
};

async function DashboardProfile() {
  // Memoized via React.cache() — shares the single DB lookup with DashboardLayout
  const session = await requireAuth("/dashboard");
  const { user } = session;
  const initials = (user.name ?? user.email).slice(0, 1).toUpperCase();

  return (
    <Card className={DASHBOARD_PAGE_STYLES.card}>
      <CardHeader className={DASHBOARD_PAGE_STYLES.cardHeader}>
        <div className={DASHBOARD_PAGE_STYLES.profileRow}>
          <Avatar size="lg" className={DASHBOARD_PAGE_STYLES.avatar}>
            {user.image ? (
              <AvatarImage src={user.image} alt={user.name ?? user.email} />
            ) : null}
            <AvatarFallback className={DASHBOARD_PAGE_STYLES.avatarFallback}>
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className={DASHBOARD_PAGE_STYLES.identityWrap}>
            <Badge variant="secondary" className={DASHBOARD_PAGE_STYLES.badge}>
              <ShieldCheck
                className={DASHBOARD_PAGE_STYLES.badgeIcon}
              />
              <span>Verified database session</span>
            </Badge>
            <h1 className={DASHBOARD_PAGE_STYLES.userName}>
              {user.name ?? "Signed in"}
            </h1>
            <p className={DASHBOARD_PAGE_STYLES.userEmail}>{user.email}</p>
          </div>
        </div>
      </CardHeader>

      <div className={DASHBOARD_PAGE_STYLES.separatorWrap}>
        <Separator className={DASHBOARD_PAGE_STYLES.separator} />
      </div>

      <CardContent className={DASHBOARD_PAGE_STYLES.cardContent}>
        <dl className={DASHBOARD_PAGE_STYLES.detailsGrid}>
          <div className={DASHBOARD_PAGE_STYLES.detailTile}>
            <dt className={DASHBOARD_PAGE_STYLES.detailLabel}>User ID</dt>
            <dd className={DASHBOARD_PAGE_STYLES.detailValue}>{user.id}</dd>
          </div>
          <div className={DASHBOARD_PAGE_STYLES.detailTile}>
            <dt className={DASHBOARD_PAGE_STYLES.detailLabel}>
              Session expires
            </dt>
            <dd className={DASHBOARD_PAGE_STYLES.detailValuePlain}>
              {new Date(session.expires).toUTCString()}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={<Skeleton className={DASHBOARD_PAGE_STYLES.pageSkeleton} />}
    >
      <DashboardProfile />
    </Suspense>
  );
}
