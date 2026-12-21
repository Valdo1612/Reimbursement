import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ASNET Reimb.&Budget.",
    short_name: "ASNET Reimb.&Budget.",
    description:
      "Aplikasi Reimburse & Budgeting PT. Usaha Adi Sanggoro (ASNET). Ajukan, setujui, dan pantau status klaim secara realtime.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#050403",
    theme_color: "#050403",
    lang: "id",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
