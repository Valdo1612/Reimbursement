import "server-only";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

/** Kirim status terbaru ke Convex agar dashboard user ter-update realtime. */
export async function pushStatus(input: {
  username: string;
  requestId: string;
  nomor: string;
  status: string;
  note: string;
}): Promise<void> {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL?.replace(/\/+$/, "");
  if (!url) return;
  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(api.status.push, input);
  } catch (err) {
    console.error("Convex push gagal:", err);
  }
}
