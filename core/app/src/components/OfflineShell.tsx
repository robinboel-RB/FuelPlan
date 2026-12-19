"use client";

import { useEffect } from "react";

// Installing from Home must not require push consent or starting a real run.
export function OfflineShell() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // An unavailable worker must not block the online app.
      });
    }
  }, []);
  return null;
}
