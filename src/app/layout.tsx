import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/ui/Sidebar";

export const metadata: Metadata = {
  title: "Ops Console",
  description:
    "Internal operations platform for payment investigation and support",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-50 text-gray-900 antialiased">
        <Sidebar />
        <div className="lg:pl-64">
          <header className="sticky top-0 z-20 flex h-16 items-center border-b border-gray-200 bg-white px-6 shadow-sm">
            {/* Spacer for mobile hamburger button */}
            <div className="w-10 lg:hidden" aria-hidden="true" />
            <div className="flex flex-1 items-center justify-end gap-4">
              <span className="text-sm text-gray-600">Support Engineer</span>
            </div>
          </header>
          <main className="p-6" id="main-content">
            {children}
          </main>
        </div>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-100 focus:rounded-md focus:bg-blue-700 focus:px-4 focus:py-2 focus:text-white focus:outline-none"
        >
          Skip to main content
        </a>
      </body>
    </html>
  );
}
