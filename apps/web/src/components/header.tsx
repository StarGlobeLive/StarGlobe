"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const NAV = [
  ["/", "Globe"],
  ["/launches", "Launches"],
  ["/starship", "Starship"],
  ["/starship/registry", "Registry"],
  ["/vehicles", "Vehicles"],
  ["/news", "News"],
  ["/media", "Media"],
  ["/records", "Records"],
  ["/app", "App"],
] as const;

export function HeaderShell() {
  return <div className="h-14 border-b border-white/5 bg-ink/70" />;
}

export function Header() {
  const pathname = usePathname();
  const overlay = pathname === "/";
  return (
    <header className={cn("fixed inset-x-0 top-0 z-40", overlay ? "bg-gradient-to-b from-ink via-ink/80 to-transparent" : "border-b border-cyan/10 bg-ink/85 backdrop-blur-md")}>
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-3 md:px-5">
        <Link href="/" className="shrink-0 leading-none">
          <span className="block font-mono text-[10px] tracking-[0.32em] text-cyan/80">LIVE ORBITAL MAP</span>
          <span className="text-lg font-semibold tracking-tight">StarGlobe</span>
        </Link>
        <nav className="flex flex-1 gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV.map(([href, label]) => {
            const active = href === "/" ? pathname === "/" : href === "/starship" ? pathname === "/starship" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "hud-pop shrink-0 rounded-full px-3 py-1 text-sm text-mist transition duration-200 hover:text-white hover:shadow-[0_0_14px_rgba(126,240,255,0.25)]",
                  active && "bg-white/10 text-white",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
