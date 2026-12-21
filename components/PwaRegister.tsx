"use client";

import { useEffect } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __asnetInstallPrompt?: InstallPromptEvent | null;
  }
}

/** Nama event internal saat ketersediaan install PWA berubah. */
export const PWA_EVENT = "asnet:pwa";

export default function PwaRegister() {
  useEffect(() => {
    const onLoad = () => {
      if (!("serviceWorker" in navigator)) return;
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      window.__asnetInstallPrompt = event as InstallPromptEvent;
      window.dispatchEvent(new Event(PWA_EVENT));
    };
    const onInstalled = () => {
      window.__asnetInstallPrompt = null;
      window.dispatchEvent(new Event(PWA_EVENT));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("load", onLoad);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
}
