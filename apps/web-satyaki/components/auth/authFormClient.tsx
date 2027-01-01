"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { AlertCircle, Loader2 } from "lucide-react";
import { signInWithGoogleAction, signInWithMagicLinkAction } from "@/app/auth/actions";
import { AUTH_PROVIDERS, BrandMark, type AuthProviderId } from "@/components/auth/authProviders";
import { AUTH_FORM_STYLES } from "@/css/auth.styles";
import { DEFAULT_AUTH_REDIRECT, emailSchema } from "@/lib/authSecurity";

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
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<AuthProviderId | "email" | null>(null);
  const [isPending, startTransition] = useTransition();

  const content = COPY[mode];
  const hasEmail = email.trim().length > 0;
  const displayError = formError ?? errorMessage;
  const isSendingEmail = isPending && activeAction === "email";
  const switchHref =
    callbackUrl !== DEFAULT_AUTH_REDIRECT
      ? `${content.switchHref}?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : content.switchHref;

  function submitMagicLink(rawEmail: string) {
    if (isPending) return;

    const parsed = emailSchema.safeParse(rawEmail);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please enter a valid email address.");
      return;
    }

    setFormError(null);
    setActiveAction("email");
    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", parsed.data);
      formData.set("callbackUrl", callbackUrl);
      try {
        const result = await signInWithMagicLinkAction(formData);
        if (result.ok) setSentEmail(result.email);
        else setFormError(result.error);
      } finally {
        setActiveAction(null);
      }
    });
  }

  function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitMagicLink(email);
  }

  function handleProviderClick(providerId: AuthProviderId) {
    if (providerId !== "google" || isPending) return;

    setFormError(null);
    setActiveAction("google");
    startTransition(async () => {
      const formData = new FormData();
      formData.set("callbackUrl", callbackUrl);
      try {
        await signInWithGoogleAction(formData);
      } finally {
        setActiveAction(null);
      }
    });
  }

  return (
    <section className={AUTH_FORM_STYLES.section}>
      <Link href="/" className={AUTH_FORM_STYLES.brandLink}>
        <BrandMark className={AUTH_FORM_STYLES.brandMark} />
      </Link>

      <h1 className={AUTH_FORM_STYLES.heading}>
        {sentEmail ? "Check your email" : content.heading}
      </h1>
      <p className={AUTH_FORM_STYLES.subtitle}>
        {sentEmail ? (
          <>
            We sent a sign-in link to{" "}
            <strong className={AUTH_FORM_STYLES.sentEmail}>{sentEmail}</strong>. The link expires in
            15 minutes.
          </>
        ) : (
          content.subtitle
        )}
      </p>

      {displayError ? (
        <Alert variant="destructive" className={AUTH_FORM_STYLES.errorAlert}>
          <AlertCircle aria-hidden="true" />
          <AlertTitle>Unable to sign in</AlertTitle>
          <AlertDescription>{displayError}</AlertDescription>
        </Alert>
      ) : null}

      {sentEmail ? (
        <div className={AUTH_FORM_STYLES.sentActions}>
          <Button
            variant="link"
            disabled={isPending}
            onClick={() => {
              setSentEmail(null);
              setFormError(null);
            }}
            className={AUTH_FORM_STYLES.forgotButton}
          >
            Use a different email
          </Button>

          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => submitMagicLink(sentEmail)}
            className={AUTH_FORM_STYLES.resendButton}
          >
            {isSendingEmail ? (
              <Loader2 aria-hidden="true" className={AUTH_FORM_STYLES.continueSpinner} />
            ) : null}
            <span>{isSendingEmail ? "Sending…" : "Resend link"}</span>
          </Button>
        </div>
      ) : (
        <>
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
              onChange={(event) => {
                setEmail(event.target.value);
                if (formError) setFormError(null);
              }}
              disabled={isPending}
              className={AUTH_FORM_STYLES.input}
            />

            {hasEmail ? (
              <Button
                type="submit"
                size="lg"
                disabled={isPending}
                className={AUTH_FORM_STYLES.continueButton}
              >
                {isSendingEmail ? (
                  <Loader2 className={AUTH_FORM_STYLES.continueSpinner} />
                ) : null}
                <span>{isSendingEmail ? "Sending…" : "Continue"}</span>
              </Button>
            ) : null}
          </form>

          <div className={AUTH_FORM_STYLES.providersGrid}>
            {AUTH_PROVIDERS.map(({ id, Icon }) => {
              const isLoading = isPending && activeAction === id;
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
        </>
      )}
    </section>
  );
}
