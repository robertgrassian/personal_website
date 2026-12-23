// The apps listed on /apps. The game library is left out on purpose: it has its own nav link and
// home tile. A new entry also needs a preview in src/app/apps/page.tsx, which the type enforces.
export const OTHER_APPS = [
  {
    href: "/produce",
    title: "Produce Tracker",
    description: "What's growing near you this month",
  },
  {
    href: "/flip7",
    title: "Flip 7 Scoreboard",
    description: "Keep score together, from everyone's phones",
  },
] as const;

export type OtherAppHref = (typeof OTHER_APPS)[number]["href"];
