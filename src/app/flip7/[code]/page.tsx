import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Scoreboard } from "@/components/flip7/Scoreboard";
import { gamePath, isCode } from "@/lib/flip7";

// Next 15 hands params over as a Promise.
type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return {
    title: isCode(code) ? `Flip 7 game ${code.toUpperCase()}` : "Flip 7",
    description: "Join this game's scoreboard.",
    // Games are temporary, and the code is all it takes to edit one.
    robots: { index: false },
  };
}

// The game itself is fetched in the browser, which has to poll it anyway.
export default async function Flip7GamePage({ params }: Props) {
  const { code } = await params;
  if (!isCode(code)) notFound();
  const upper = code.toUpperCase();
  // A hand-typed /flip7/bcdf ends up at the URL everyone else is sharing.
  if (code !== upper) redirect(gamePath(upper));
  // The key gives each game its own state when the URL changes from one to another.
  return <Scoreboard key={upper} code={upper} />;
}
