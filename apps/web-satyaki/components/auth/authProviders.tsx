import type { SVGProps } from "react";

export type AuthProviderId = "apple" | "google" | "microsoft";

export interface AuthProviderOption {
  id: AuthProviderId;
  name: string;
  Icon: (props: SVGProps<SVGSVGElement>) => React.JSX.Element;
}

export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 40 40" fill="none" {...props}>
      <rect x="4" y="6" width="8" height="8" rx="1.5" fill="var(--gemini-brand-yellow)" />
      <rect x="28" y="6" width="8" height="8" rx="1.5" fill="var(--gemini-brand-yellow)" />
      <rect x="4" y="14" width="16" height="8" rx="1" fill="var(--gemini-brand-blue)" />
      <rect x="20" y="14" width="16" height="8" rx="1" fill="var(--gemini-brand-cyan)" />
      <rect x="12" y="22" width="16" height="6" rx="1" fill="var(--gemini-brand-purple)" />
      <rect x="4" y="28" width="10" height="6" rx="1.5" fill="var(--gemini-brand-rose)" />
      <rect x="26" y="28" width="10" height="6" rx="1.5" fill="var(--gemini-brand-rose)" />
    </svg>
  );
}

export function AppleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export function GoogleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" {...props}>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function MicrosoftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg focusable="false" viewBox="0 0 21 21" {...props}>
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

export const AUTH_PROVIDERS: readonly AuthProviderOption[] = [
  { id: "apple", name: "Apple", Icon: AppleIcon },
  { id: "google", name: "Google", Icon: GoogleIcon },
  { id: "microsoft", name: "Microsoft", Icon: MicrosoftIcon },
];
