import { Suspense } from "react";
import { Skeleton } from "@repo/ui/skeleton";
import {
  AuthFormClient,
  type AuthFormProps,
  type AuthMode,
} from "@/components/auth/authFormClient";
import { AuthGridBackground } from "@/components/auth/authGridBackground";
import { AUTH_FORM_STYLES } from "@/css/auth.styles";
import { mapAuthErrorMessage, sanitizeRelativeCallbackUrl } from "@/lib/authSecurity";
import { redirectIfAuthenticated } from "@/lib/authSession";

export type { AuthMode };

export type AuthSearchParams = Promise<{
  callbackUrl?: string | string[];
  error?: string | string[];
}>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function AuthForm(props: AuthFormProps) {
  return <AuthFormClient {...props} />;
}

async function ResolvedAuthForm({
  mode,
  searchParams,
}: {
  mode: AuthMode;
  searchParams: AuthSearchParams;
}) {
  const params = await searchParams;
  const safeCallbackUrl = sanitizeRelativeCallbackUrl(firstParam(params.callbackUrl));
  await redirectIfAuthenticated(safeCallbackUrl);

  return (
    <AuthFormClient
      mode={mode}
      callbackUrl={safeCallbackUrl}
      errorMessage={mapAuthErrorMessage(firstParam(params.error))}
    />
  );
}

export function AuthScreen({
  mode,
  searchParams,
}: {
  mode: AuthMode;
  searchParams: AuthSearchParams;
}) {
  return (
    <>
      <AuthGridBackground />
      <Suspense
        fallback={
          <section className={AUTH_FORM_STYLES.skeletonSection}>
            <Skeleton className={AUTH_FORM_STYLES.skeletonLogo} />
            <Skeleton className={AUTH_FORM_STYLES.skeletonHeading} />
            <Skeleton className={AUTH_FORM_STYLES.skeletonSubtitle} />
            <Skeleton className={AUTH_FORM_STYLES.skeletonLabel} />
            <Skeleton className={AUTH_FORM_STYLES.skeletonInput} />
            <div className={AUTH_FORM_STYLES.skeletonProvidersGrid}>
              <Skeleton className={AUTH_FORM_STYLES.skeletonProviderButton} />
              <Skeleton className={AUTH_FORM_STYLES.skeletonProviderButton} />
              <Skeleton className={AUTH_FORM_STYLES.skeletonProviderButton} />
            </div>
          </section>
        }
      >
        <ResolvedAuthForm mode={mode} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
