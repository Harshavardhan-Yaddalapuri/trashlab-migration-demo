import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TrashLab Migration Cockpit",
  description: "Bring a hauler's old records into TrashLab: tidy them, merge duplicates, and check what needs a decision.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  );
}
