import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SplitMax — Multi-Card Checkout Split Optimizer",
  description:
    "Split a big purchase across credit cards, debit cards and merchant gift cards to beat bonus caps and earn the most cash back.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
