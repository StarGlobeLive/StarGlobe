import { Suspense } from "react";
import { Footer } from "@/components/footer";
import { Header, HeaderShell } from "@/components/header";

export default function PagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="hud-grid min-h-dvh">
      <Suspense fallback={<HeaderShell />}>
        <Header />
      </Suspense>
      <div className="pt-14">{children}</div>
      <Footer />
    </div>
  );
}
