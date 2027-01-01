import type { Metadata } from "next";
import Link from "next/link";
import { NotFoundScene } from "@/components/satyaki/notFound/notFoundScene";
import { SatyakiSparkleIcon } from "@/components/satyaki/workspace/satyakiIcons";
import { NOT_FOUND_STYLES as s } from "@/css/notFound.styles";

export const metadata: Metadata = {
  title: "404 Page Not Found | Satyaki",
  description: "The page you are looking for could not be found.",
};

export default function NotFound() {
  return (
    <main className={s.root}>
      <NotFoundScene />

      <div className={s.content}>
        <Link href="/" className={s.brand}>
          <SatyakiSparkleIcon className={s.brandIcon} />
          <span className={s.name}>Satyaki</span>
        </Link>
        <h1 className={s.title}>Page not found</h1>
        <Link href="/" className={s.cta}>
          Take me home
        </Link>
      </div>
    </main>
  );
}
