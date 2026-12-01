import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-mono text-xs tracking-[0.28em] text-cyan">NO SIGNAL</p>
        <h1 className="mt-3 text-4xl">That page is not on the map.</h1>
        <Link href="/" className="mt-4 inline-block text-cyan">
          Back to the globe
        </Link>
      </div>
    </main>
  );
}
