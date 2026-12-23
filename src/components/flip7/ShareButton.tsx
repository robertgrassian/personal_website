"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** The phone's share sheet where there is one, otherwise copies the link. */
export function ShareButton() {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Flip 7", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      // Closing the share sheet rejects too, so this is usually not a failure. The code is on
      // screen either way.
    }
  }

  return <Button onClick={share}>{copied ? "Link copied" : "Share link"}</Button>;
}
