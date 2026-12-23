"use client";

import { useEffect, type RefObject } from "react";
import { scrollToReveal } from "@/lib/flip7";

// Smaller changes are a browser toolbar sliding, not a keyboard.
const KEYBOARD_MIN_PX = 120;

/** Keep an element that opens a keyboard in view above it.
 *
 *  The browser only reveals the focused field, which leaves the buttons under it covered. Some
 *  browsers shrink the page for a keyboard and others slide it (docs/mobile-viewport.md), so this
 *  measures the visible band itself rather than relying on scrollIntoView. */
export function useRevealAboveKeyboard(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport;

    const reveal = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      // The sticky nav covers the top of the band, unless the band has slid below it.
      const navBottom = document.querySelector("nav")?.getBoundingClientRect().bottom ?? 0;
      const bandTop = viewport?.offsetTop ?? 0;
      const delta = scrollToReveal(box, {
        top: Math.max(bandTop, navBottom),
        bottom: bandTop + (viewport?.height ?? window.innerHeight),
      });
      if (delta !== 0) window.scrollBy(0, delta);
    };

    // For a keyboard already up from another player's row, which fires no resize.
    reveal();
    if (!viewport) return;

    let tallest = viewport.height;
    let following = true;
    const onChange = () => {
      tallest = Math.max(tallest, viewport.height);
      if (tallest - viewport.height > KEYBOARD_MIN_PX) {
        if (following) reveal();
      } else {
        // No keyboard up, so follow the next one that opens.
        following = true;
      }
    };
    // From here the user is scrolling on purpose. Don't pull them back.
    const stopFollowing = () => {
      following = false;
    };

    // Both events: a browser that slides the band reports the slide as a scroll.
    viewport.addEventListener("resize", onChange);
    viewport.addEventListener("scroll", onChange);
    window.addEventListener("touchmove", stopFollowing, { passive: true });
    return () => {
      viewport.removeEventListener("resize", onChange);
      viewport.removeEventListener("scroll", onChange);
      window.removeEventListener("touchmove", stopFollowing);
    };
  }, [ref]);
}
