"use client";

import { useEffect, useState } from "react";

export default function OfflineSupport() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const updateStatus = () => setOffline(!navigator.onLine);
    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
        console.error("Unable to register the offline app shell:", error);
      });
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
