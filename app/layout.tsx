import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Sora } from "next/font/google";
import "./globals.css";
import AuroraBackground from "@/components/AuroraBackground";
import PwaRegister from "@/components/PwaRegister";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ASNET — Reimburse & Budgeting",
    template: "%s | ASNET",
  },
  description:
    "Aplikasi Reimburse & Budgeting PT. Usaha Adi Sanggoro (ASNET). Ajukan, setujui, dan pantau status klaim secara realtime.",
  applicationName: "ASNET",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ASNET",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#050403",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${jakarta.variable} ${sora.variable}`}>
      <body className="min-h-screen font-sans">
        <AuroraBackground />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
