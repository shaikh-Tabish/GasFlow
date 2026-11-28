import type { Metadata } from "next";
import "./globals.css";
import { GasFlowProvider } from "@/context/GasFlowContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "GasFlow | Commercial LPG Cylinder Supply Management",
  description:
    "Commercial LPG cylinder supply operations: purchases, dual-state inventory, orders, deliveries, invoicing, and collections.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <GasFlowProvider>
          <AppShell>{children}</AppShell>
        </GasFlowProvider>
      </body>
    </html>
  );
}
