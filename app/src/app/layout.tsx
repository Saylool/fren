import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@solana/wallet-adapter-react-ui/styles.css";
import Providers from "@/components/Providers";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Fren — the brake for your Solana savings",
  description:
    "Anti-theft SOL vault on Solana devnet. Every withdrawal waits; your guardian key can cancel it or rescue the funds to your recovery address.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#070f1f" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-3xl px-4 pb-20 pt-6">{children}</main>
          <footer className="mx-auto max-w-3xl px-4 pb-10 text-center text-xs text-muted">
            Fren runs on Solana <b>devnet</b>. Unaudited hackathon code — do not use real funds.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
