import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VantiQ TrustLock | Command Center",
  description:
    "Live booking guardrails, resource capacity, and agent decisions.",
  icons: { icon: "/trustlock.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
