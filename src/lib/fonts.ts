import { Caveat, EB_Garamond } from "next/font/google";

export const caveat = Caveat({ weight: "700", subsets: ["latin"], display: "swap" });

// The produce page's one typeface. Exposed as a CSS variable rather than a class so produce.css,
// not each component, decides where it applies.
export const garamond = EB_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-produce",
});
