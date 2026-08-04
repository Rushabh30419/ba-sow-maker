import type { Metadata } from "next";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./globals.css";
import Navbar from "@/components/Navbar";
import ThemeProvider from "@/components/ThemeProvider";
import ScrollToTop from "@/components/ScrollToTop";

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_APP_NAME || "BA SOW Maker",
  description:
    "Senior-BA-grade Technical Questions, SOW and Milestones from your project requirements.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          {/* Not a <main>: every page renders its own, and two on a page is
              invalid. This is only the skip link's landing point, so it takes
              focus programmatically. */}
          <div id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </div>
        </div>
        <ScrollToTop />
      </body>
    </html>
  );
}
