import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Self-healing shop",
  description: "Demo app whose live errors are fixed by AI",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
