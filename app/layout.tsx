import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Sora } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import AuroraBackground from "@/components/AuroraBackground";
import PwaRegister from "@/components/PwaRegister";
import Providers from "@/components/app/Providers";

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
  applicationName: "ASNET Reimb.&Budget.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ASNET Reimb.&Budget.",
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

/** Host Clerk frontend (dari publishable key) untuk preconnect agar Clerk cepat siap. */
function clerkFrontendHost(): string | null {
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  const parts = pk.split("_");
  if (parts.length >= 3) {
    try {
      const host = Buffer.from(parts[2], "base64").toString("utf8").replace(/\$$/, "");
      if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) return host;
    } catch {
      // abaikan
    }
  }
  return null;
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const clerkHost = clerkFrontendHost();
  return (
    <ClerkProvider>
      <html lang="id" className={`${jakarta.variable} ${sora.variable}`} suppressHydrationWarning>
        <head>
          {clerkHost ? (
            <>
              <link rel="preconnect" href={`https://${clerkHost}`} crossOrigin="anonymous" />
              <link rel="dns-prefetch" href={`https://${clerkHost}`} />
            </>
          ) : null}
          <script
            dangerouslySetInnerHTML={{
              __html: `try{var t=localStorage.getItem('asnet-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}`,
            }}
          />
        </head>
        <body className="min-h-screen font-sans">
          <Providers>
            <AuroraBackground />
            {children}
            <PwaRegister />
          </Providers>
        </body>
      </html>
    </ClerkProvider>
  );
}
