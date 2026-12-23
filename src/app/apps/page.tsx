import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Flip7Preview, ProducePreview } from "@/components/AppPreviews";
import { OTHER_APPS, type OtherAppHref } from "@/lib/apps";

export const metadata: Metadata = {
  title: "Other Apps",
  description: "Smaller apps built by Robert Grassian.",
  alternates: { canonical: "/apps" },
};

// Record over the href union: an app added without a preview fails to compile.
const PREVIEWS: Record<OtherAppHref, ReactNode> = {
  "/produce": <ProducePreview />,
  "/flip7": <Flip7Preview />,
};

export default function AppsPage() {
  return (
    <main className="mx-auto max-w-3xl pt-16 pb-[calc(4rem+var(--safe-bottom))] pl-[calc(1.5rem+var(--safe-left))] pr-[calc(1.5rem+var(--safe-right))]">
      <h1 className="text-3xl font-bold text-foreground">Other Apps</h1>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2">
        {OTHER_APPS.map((app) => (
          <li key={app.href}>
            <Link
              href={app.href}
              className="group block h-full overflow-hidden rounded-lg border border-divider transition-colors duration-150 hover:border-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
            >
              <div className="h-40 border-b border-divider">{PREVIEWS[app.href]}</div>
              <div className="p-4">
                <h2 className="font-semibold text-foreground transition-colors duration-150 group-hover:text-link">
                  {app.title}
                </h2>
                <p className="mt-1 text-sm text-muted">{app.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
