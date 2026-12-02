"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function NativeBackHandler() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;

    let active = true;
    let listener;
    App.addListener("backButton", ({ canGoBack }) => {
      const backEvent = new Event("maxpay:back", { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) return;

      if (canGoBack && window.history.length > 1) {
        router.back();
      } else {
        App.exitApp().catch((error) => {
          console.error("Unable to close MaxPay:", error);
        });
      }
    })
      .then((handle) => {
        if (active) {
          listener = handle;
        } else {
          handle.remove();
        }
      })
      .catch((error) => {
        console.error("Unable to register Android back navigation:", error);
      });

    return () => {
      active = false;
      listener?.remove();
    };
  }, [router]);

  return null;
}
