"use client";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

export default function SsoCallbackPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 text-center">
      <div className="glass-strong rounded-3xl px-8 py-10">
        <p className="font-display text-lg font-semibold text-gold-soft">Menyelesaikan login GitHub…</p>
        <p className="mt-2 text-xs text-white/50">Mohon tunggu sebentar.</p>
        <AuthenticateWithRedirectCallback
          signInForceRedirectUrl="/dashboard"
          signInFallbackRedirectUrl="/dashboard"
          signUpForceRedirectUrl="/dashboard"
          signUpFallbackRedirectUrl="/dashboard"
        />
      </div>
    </main>
  );
}
