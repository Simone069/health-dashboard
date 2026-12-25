import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Health Dashboard", template: "%s · Health Dashboard" },
  description: "Persönliches Gesundheits-Dashboard auf Basis der Google Health API",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b0b0c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de-CH">
      <body>{children}</body>
    </html>
  );
}
