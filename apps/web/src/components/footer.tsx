import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-cyan/10 px-4 py-8 text-sm text-mist">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <p className="max-w-2xl leading-relaxed">
          StarGlobe is an unofficial fan project and is not affiliated with, endorsed by, or associated with SpaceX.
          Launch records come from the Launch Library 2 API. Headlines are linked from the Spaceflight News API.
          Earth imagery, topography, and the Milky Way (NASA SVS Deep Star Maps 2020) are NASA public-domain releases. Borders are Natural Earth.
          Same-day clouds: NASA GIBS (NOAA-20/21 VIIRS). Aurora strength: NOAA SWPC Kp index. Deep-zoom imagery: EOxCloudless 2024 by EOX IT
          Services GmbH (CC BY-NC-SA 4.0, modified Copernicus Sentinel data) and USDA NAIP. Terrain near launch sites: Mapzen Terrain Tiles on
          AWS Open Data (SRTM, USGS 3DEP, GMTED2010, ETOPO1 and other sources), heights exaggerated.
        </p>
        <div className="flex gap-4 font-mono text-xs tracking-wide">
          <Link href="/app" className="text-cyan hover:text-white">
            Get the app
          </Link>
          <Link href="/embed" className="text-cyan hover:text-white">
            Embed
          </Link>
          <Link href="/records" className="hover:text-white">
            Records
          </Link>
        </div>
      </div>
    </footer>
  );
}
