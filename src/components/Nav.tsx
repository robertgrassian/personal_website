"use client";

// usePathname is a Next.js App Router hook — reads the current URL path on the client.
// It re-renders this component whenever the route changes, keeping the active link in sync.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { OTHER_APPS } from "../lib/apps";
import { caveat } from "../lib/fonts";

// `activePaths` exists because the link target and the page you end up on are
// not always the same URL. /library is a redirect-only resolver (it sends you
// to /video-games or /video-games/u/{you}), so matching the active state
// against its own href would never highlight it. Defaults to [href] for the
// ordinary links.
//
// Two entries cover the library now that per-user pages are nested: matching is
// startsWith, so /video-games also catches /video-games/u/{username} and
// /video-games/start. A third entry for /u/ was needed while those pages lived
// at the top level.
// `shortLabel` replaces the label on phones narrower than 340px, where the full row of four
// does not fit.
const links: { href: string; label: string; shortLabel?: string; activePaths?: string[] }[] = [
  { href: "/about", label: "About" },
  { href: "/resume", label: "Resume" },
  { href: "/library", label: "Game Library", activePaths: ["/library", "/video-games"] },
  {
    href: "/apps",
    label: "Other Apps",
    shortLabel: "Apps",
    activePaths: ["/apps", ...OTHER_APPS.map((a) => a.href)],
  },
];

export function Nav() {
  const pathname = usePathname();

  // The homepage has its own tile-based navigation, so the nav bar would be redundant there.
  if (pathname === "/") return null;

  return (
    // sticky top-0 keeps the nav visible while scrolling.
    // backdrop-blur-sm + bg-background/90 = frosted glass that lets a hint of page content show through.
    // z-50 ensures the nav sits above all page content, including sticky filter bars (z-20).
    <nav className="sticky top-0 z-50 border-b border-divider bg-background/90 backdrop-blur-sm pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)]">
      {/* Everything scales down only below `sm`, from when the auth control
          still lived here and pushed the row past a phone's width. Kept after
          it moved into the library: the smaller phone type reads fine and
          leaves room for the fourth link, Other Apps. The bar's height is fixed by
          --nav-height, so type size changes nothing for GameShelves/StatsPanel,
          which offset their sticky position by --nav-offset: that height plus
          the safe-area padding above it. */}
      <div className="px-4 sm:px-6 h-[var(--nav-height)] flex items-center justify-between gap-2 sm:gap-3">
        {/* Site name — two-line display with Caveat, links back to home */}
        <Link
          href="/"
          className={`${caveat.className} text-xl sm:text-2xl leading-tight text-foreground hover:text-link transition-colors duration-150 whitespace-nowrap`}
        >
          {/* Two separate spans so each word sits on its own line */}
          <span className="block">Robert</span>
          <span className="block">Grassian</span>
        </Link>

        {/* Page links — active route gets the accent color */}
        {/* gap-2 below sm: with four links, gap-3 overflowed a 320px phone by 12px. */}
        <ul className="flex items-center gap-2 sm:gap-6 list-none">
          {links.map(({ href, label, shortLabel, activePaths }) => (
            <li key={href}>
              <Link
                href={href}
                // Names the link in full for screen readers whichever span is showing.
                aria-label={shortLabel ? label : undefined}
                // startsWith handles nested routes (e.g. /video-games/start)
                className={`text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 ${
                  (activePaths ?? [href]).some((p) => pathname.startsWith(p))
                    ? "text-link font-semibold"
                    : "text-subtle hover:text-link"
                }`}
              >
                {shortLabel ? (
                  <>
                    <span className="min-[340px]:hidden">{shortLabel}</span>
                    <span className="hidden min-[340px]:inline">{label}</span>
                  </>
                ) : (
                  label
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
