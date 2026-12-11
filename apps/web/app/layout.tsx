import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Ubuntu } from "next/font/google";
import { cn } from "@repo/ui/utils";

const ubuntu = Ubuntu({
  subsets: ["latin"],
  variable: "--font-google-sans",
  weight: ["400", "500", "700"],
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
      className={cn(
        "font-sans antialiased",
        ubuntu.variable
      )}
      suppressHydrationWarning
    >
      <body className="bg-background text-foreground selection:bg-gemini-surface-active selection:text-gemini-surface-active-fg">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
