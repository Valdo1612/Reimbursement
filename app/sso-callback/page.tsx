"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

export default function SsoCallbackPage() {
  const router = useRouter();

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 text-center">
      <div className="glass-strong rounded-3xl px-8 py-10">
        <p className="font-display text-lg font-semibold text-gold-soft">Menyelesaikan login GitHub…</p>
        <p className="mt-2 text-xs text-white/50">Mohon tunggu sebentar.</p>
        <HandleSSOCallback
          navigateToApp={({ session, decorateUrl }) => {
            if (session?.currentTask) return;
            const url = decorateUrl("/dashboard");
            if (url.startsWith("http")) window.location.href = url;
            else router.push(url);
          }}
          navigateToSignIn={() => router.push("/sign-in")}
          navigateToSignUp={() => router.push("/sign-up")}
        />
      </div>
    </main>
  );
}
