"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { AlertCircle, Loader2 } from "lucide-react";
import { signInWithGoogleAction } from "@/app/auth/actions";
import { AUTH_PROVIDERS, BrandMark, type AuthProviderId } from "@/components/auth/authProviders";
import { AUTH_FORM_STYLES } from "@/css/auth.styles";
import { DEFAULT_AUTH_REDIRECT } from "@/lib/authSecurity";

export type AuthMode = "login" | "signup";

export interface AuthFormProps {
  mode: AuthMode;
  callbackUrl: string;
  errorMessage?: string | null;
}

const COPY = {
  login: {
    heading: "Let's start building",
    subtitle: "Login or signup below",
    providerVerb: "Sign in with",
    switchPrompt: "New to Satyaki?",
    switchLabel: "Create an account",
    switchHref: "/auth/signup",
  },
  signup: {
    heading: "Create your account",
    subtitle: "Get started with Satyaki below",
    providerVerb: "Sign up with",
    switchPrompt: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: "/auth/login",
  },
} as const;

export function AuthFormClient({ mode, callbackUrl, errorMessage }: AuthFormProps) {
  const emailId = useId();
  const [email, setEmail] = useState("");
  const [activeProvider, setActiveProvider] = useState<AuthProviderId | null>(null);
  const [isPending, startTransition] = useTransition();

  const content = COPY[mode];
  const hasEmail = email.trim().length > 0;
  const switchHref =
    callbackUrl !== DEFAULT_AUTH_REDIRECT
      ? `${content.switchHref}?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : content.switchHref;

  function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  function handleProviderClick(providerId: AuthProviderId) {
    if (providerId !== "google" || isPending) {
      return;
    }

    setActiveProvider("google");
    startTransition(async () => {
      const formData = new FormData();
      formData.set("callbackUrl", callbackUrl);
      try {
        await signInWithGoogleAction(formData);
      } finally {
        setActiveProvider(null);
      }
    });
  }

  return (
    <section className={AUTH_FORM_STYLES.section}>
      <Link href="/" className={AUTH_FORM_STYLES.brandLink}>
        <BrandMark className={AUTH_FORM_STYLES.brandMark} />
      </Link>

      <h1 className={AUTH_FORM_STYLES.heading}>{content.heading}</h1>
      <p className={AUTH_FORM_STYLES.subtitle}>{content.subtitle}</p>

      {errorMessage ? (
        <Alert variant="destructive" className={AUTH_FORM_STYLES.errorAlert}>
          <AlertCircle />
          <AlertTitle>Unable to sign in</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={handleEmailSubmit} noValidate className={AUTH_FORM_STYLES.form}>
        <div className={AUTH_FORM_STYLES.labelRow}>
          <Label htmlFor={emailId} className={AUTH_FORM_STYLES.label}>
            Email
          </Label>
          {mode === "login" ? (
            <Button
              variant="link"
              onClick={() => {}}
              className={AUTH_FORM_STYLES.forgotButton}
            >
              Forgot password?
            </Button>
          ) : null}
        </div>

        <Input
          id={emailId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isPending}
          className={AUTH_FORM_STYLES.input}
        />

        {hasEmail ? (
          <Button
            size="lg"
            disabled={isPending}
            className={AUTH_FORM_STYLES.continueButton}
          >
            Continue
          </Button>
        ) : null}
      </form>

      <div className={AUTH_FORM_STYLES.providersGrid}>
        {AUTH_PROVIDERS.map(({ id, Icon }) => {
          const isLoading = isPending && activeProvider === id;
          return (
            <Button
              key={id}
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => handleProviderClick(id)}
              className={AUTH_FORM_STYLES.providerButton}
            >
              {isLoading ? (
                <Loader2 className={AUTH_FORM_STYLES.providerSpinner} />
              ) : (
                <Icon className={AUTH_FORM_STYLES.providerIcon} />
              )}
            </Button>
          );
        })}
      </div>

      <p className={AUTH_FORM_STYLES.switchText}>
        {content.switchPrompt}{" "}
        <Link href={switchHref} className={AUTH_FORM_STYLES.switchLink}>
          {content.switchLabel}
        </Link>
      </p>
    </section>
  );
}
