import type { ReactNode } from "react";
import { AUTH_LAYOUT_STYLES } from "@/css/auth.styles";
import Link from "next/link";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={AUTH_LAYOUT_STYLES.root}>
      <main className={AUTH_LAYOUT_STYLES.main}>{children}</main>

      <footer className={AUTH_LAYOUT_STYLES.footer}>
        <Link href="#terms" className={AUTH_LAYOUT_STYLES.footerLink}>
          Terms of Service
        </Link>
        <Link href="#privacy" className={AUTH_LAYOUT_STYLES.footerLink}>
          Privacy Policy
        </Link>
      </footer>
    </div>
  );
}
