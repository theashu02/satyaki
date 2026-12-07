import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Google_Sans, Google_Sans_Code, Ubuntu } from "next/font/google";
import { cn } from "@repo/ui/utils";

const ubuntu = Ubuntu({
  subsets: ["latin"],
  variable: "--font-google-sans",
  weight: ["300", "400", "500", "700"],
  adjustFontFallback: false,
});

// const googleSansCode = Google_Sans_Code({
//   subsets: ["latin"],
//   variable: "--font-google-sans-code",
//   weight: ["400", "500", "600"],
//   adjustFontFallback: false,
// });

// const googleSans = Google_Sans({
//   subsets: ["latin"],
//   variable: "--font-google-sans",
//   weight: ["400", "500", "600", "700"],
//   adjustFontFallback: false,
// });

export const metadata: Metadata = {
  title: "Google Gemini",
  description: "Chat with Gemini AI — fast, multimodal, responsive workspace",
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
