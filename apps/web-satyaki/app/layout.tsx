import type { Metadata, Viewport } from "next";
import { Ubuntu } from "next/font/google";
import { cn } from "@repo/ui/utils";
import { ROOT_LAYOUT_STYLES } from "@/css/layout.styles";
import "./globals.css";
import { Providers } from "./providers";

const ubuntu = Ubuntu({
  subsets: ["latin"],
  variable: "--font-google-sans",
  weight: ["300", "400", "500", "700"],
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "Satyaki ai",
  description:
    "Compare models side by side, run live web search, and create in Canvas and Image Studio.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn(ROOT_LAYOUT_STYLES.html, ubuntu.variable)}
      suppressHydrationWarning
    >
      <body className={ROOT_LAYOUT_STYLES.body}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
