import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware();

export const config = {
  matcher: [
    // Lewati file statis Next.js dan aset publik
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|svg|ico|mjs|js|css|txt|json)$).*)",
    "/(api|trpc)(.*)",
  ],
};
