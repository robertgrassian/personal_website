import type { Metadata } from "next";
import { StartOrJoin } from "@/components/flip7/StartOrJoin";

export const metadata: Metadata = {
  title: "Flip 7 scoreboard",
  description: "Keep score for a game of Flip 7, shared between everyone's phones.",
};

export default function Flip7Page() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Flip 7 scoreboard</h1>
      <StartOrJoin />
    </>
  );
}
