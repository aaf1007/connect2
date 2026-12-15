import "@fontsource/instrument-serif/latin-400.css";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";

export const metadata = { title: "Connect2" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={GeistSans.className}>
      <body>{children}</body>
    </html>
  );
}
