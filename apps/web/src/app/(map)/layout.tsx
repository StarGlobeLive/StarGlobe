import { Suspense } from "react";
import { Header, HeaderShell } from "@/components/header";

export default function MapLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-dvh overflow-hidden">
      <Suspense fallback={<HeaderShell />}>
        <Header />
      </Suspense>
      {children}
    </div>
  );
}
