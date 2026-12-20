import type { Metadata } from "next";
import { ClientMotion } from "@/components/ClientMotion";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "NoGuess — Verified Project Brief Review",
  description:
    "Turn vague client requests into an editable, evidence-backed project brief. Nothing assumed.",
  openGraph: {
    title: "NoGuess — Verified Project Brief Review",
    description:
      "Turn vague client requests into an editable, evidence-backed project brief. Nothing assumed.",
    images: [{ url: "/noguess-icon.png", alt: "NoGuess" }],
  },
  twitter: {
    card: "summary",
    title: "NoGuess — Verified Project Brief Review",
    description:
      "Turn vague client requests into an editable, evidence-backed project brief. Nothing assumed.",
    images: ["/noguess-icon.png"],
  },
  icons: {
    icon: "/noguess-icon.png",
    apple: "/noguess-icon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body><ClientMotion>{children}</ClientMotion></body>
    </html>
  );
}
