"use client";

import { useEffect, useState } from "react";

const APP_CACHE_NAME = "maxpay-app-shell-v2";
const OFFLINE_COLLECTIONS_KEY = "/__maxpay_offline__/users-collections";
const OFFLINE_SESSION_KEY = "/__maxpay_offline__/session";

async function cacheOfflineCollectionsShell() {
  if (!navigator.onLine || !("caches" in window)) return;

  const response = await fetch("/users-collections", {
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "text/html",
    },
  });
  if (
    !response.ok ||
    response.redirected ||
    new URL(response.url).pathname === "/sign-in"
  ) {
    return;
  }

  const cache = await caches.open(APP_CACHE_NAME);
  await cache.put(OFFLINE_COLLECTIONS_KEY, response.clone());

  const html = await response.text();
  const document = new DOMParser().parseFromString(html, "text/html");
  const assetUrls = new Set();
  for (const element of document.querySelectorAll(
    "script[src], link[rel='stylesheet'][href], link[rel='preload'][href]",
  )) {
    const url = new URL(
      element.getAttribute("src") || element.getAttribute("href"),
      window.location.origin,
    );
    if (
      url.origin === window.location.origin &&
      url.pathname.startsWith("/_next/static/")
    ) {
      assetUrls.add(url.href);
    }
  }

  await Promise.all(
    [...assetUrls].map(async (assetUrl) => {
      try {
        const assetResponse = await fetch(assetUrl, {
          cache: "force-cache",
          credentials: "same-origin",
        });
        if (!assetResponse.ok) {
          throw new Error(`Request failed with status ${assetResponse.status}.`);
        }
        await cache.put(assetUrl, assetResponse.clone());
      } catch (error) {
        console.error(`Unable to cache offline asset ${assetUrl}:`, error);
      }
    }),
  );
}

function waitForServiceWorkerControl() {
  if (navigator.serviceWorker.controller) return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange,
      );
      resolve();
    }, 5000);
    function handleControllerChange() {
      window.clearTimeout(timeout);
      resolve();
    }
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange,
      { once: true },
    );
  });
}

export default function OfflineSupport() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const updateStatus = () => setOffline(!navigator.onLine);
    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      async function prepareOfflineApp() {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        await waitForServiceWorkerControl();
        if (navigator.serviceWorker.controller && navigator.onLine) {
          try {
            const response = await fetch("/api/auth/session", {
              cache: "no-store",
            });
            if (!response.ok) {
              throw new Error(
                `Session cache warm-up failed with status ${response.status}.`,
              );
            }
            const cache = await caches.open(APP_CACHE_NAME);
            await cache.put(OFFLINE_SESSION_KEY, response.clone());
          } catch (error) {
            console.error("Unable to warm the offline session cache:", error);
          }
        }
        await cacheOfflineCollectionsShell();
      }

      prepareOfflineApp().catch((error) => {
        console.error("Unable to prepare offline app data:", error);
      });

      const prepareAfterReconnect = () => {
        if (navigator.onLine) {
          prepareOfflineApp().catch((error) => {
            console.error("Unable to refresh offline app data:", error);
          });
        }
      };
      window.addEventListener("online", prepareAfterReconnect);
      return () => {
        window.removeEventListener("online", updateStatus);
        window.removeEventListener("offline", updateStatus);
        window.removeEventListener("online", prepareAfterReconnect);
      };
    }

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-3 right-3 z-50 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-lg"
      role="status"
    >
      Offline · saved payments will sync later
    </div>
  );
}
