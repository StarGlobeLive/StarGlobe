import type { Metadata } from "next";
import { AppQrBlock } from "@/components/app-globe/app-experience";

export const metadata: Metadata = {
  title: "Get the StarGlobe app",
  description: "Open the StarGlobe app preview on your iPhone or Android phone with Expo Go.",
};

export default function GetAppPage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <div>
        <p className="font-mono text-[11px] tracking-[0.3em] text-cyan/80">PREVIEW BUILD</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Get the StarGlobe app</h1>
        <p className="mt-2 max-w-xl text-mist">
          The full-screen globe with the real-time sun, day and night, and the next-launch countdown, on your phone. This is a preview that runs in the free Expo Go app.
        </p>
      </div>
      <AppQrBlock />
    </main>
  );
}
