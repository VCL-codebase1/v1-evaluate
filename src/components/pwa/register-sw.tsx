"use client";

import { useEffect } from "react";
import { playNotificationSound } from "@/lib/notifications/sound";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
  return output;
}

async function syncPushSubscription(registration: ServiceWorkerRegistration) {
  try {
    const keyResponse = await fetch("/api/notifications/vapid-public-key", { cache: "no-store" });
    const keyPayload = (await keyResponse.json().catch(() => null)) as { configured?: boolean; publicKey?: string } | null;
    if (!keyPayload?.configured || !keyPayload.publicKey) return;

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;

    const existing = await registration.pushManager.getSubscription();
    const subscription = existing
      || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyPayload.publicKey),
      });

    await fetch("/api/notifications/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    });
  } catch {
    // Push is optional; ignore subscription failures.
  }
}

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; payload?: { playSound?: boolean }; url?: string } | null;
      if (!data?.type) return;
      if (data.type === "v11-notification") {
        if (data.payload?.playSound !== false) playNotificationSound();
        return;
      }
      if (data.type === "v11-notification-click" && data.url) {
        window.location.assign(data.url);
      }
    };

    navigator.serviceWorker.addEventListener("message", onMessage);

    const register = () => {
      // Register in all environments so local PWA notification testing works.
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(async (registration) => {
          await registration.update().catch(() => undefined);
          if (document.visibilityState === "visible") {
            void syncPushSubscription(registration);
          }
        })
        .catch(() => undefined);
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  return null;
}
