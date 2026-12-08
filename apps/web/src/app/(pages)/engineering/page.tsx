import type { Metadata } from "next";
import Link from "next/link";
import { EngineeringPanel } from "@/components/app-globe/hub-panels";

export const metadata: Metadata = {
  title: "Starship engineering",
  description: "Blueprint diagrams, Starship and Super Heavy specs, Raptor 1/2/3, Block 1/2/3 evolution, development steps and hardware/software updates per flight.",
};

export default function EngineeringPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">ENGINEERING</p>
      <h1 className="mt-2 text-4xl tracking-tight md:text-6xl">How Starship works</h1>
      <p className="mt-3 max-w-2xl text-mist">
        Blueprint-style diagrams drawn for StarGlobe, the current V3 specs, engine and block evolution, and what changed flight by flight. See the{" "}
        <Link href="/starship" className="text-flare underline">
          Starship hub
        </Link>{" "}
        for every flight.
      </p>
      <div className="mt-8">
        <EngineeringPanel />
      </div>
    </main>
  );
}
