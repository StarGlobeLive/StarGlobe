# StarGlobe

Unofficial SpaceX launch tracker: a holographic orbital map, launch files, a Starship hub, and a booster fleet. Not affiliated with, endorsed by, or associated with SpaceX.

## Run locally

Requires Node 20.9+ and pnpm 10.

```bash
pnpm install
pnpm dev
```

The site listens on [http://127.0.0.1:4317](http://127.0.0.1:4317).

Optional environment variables, in `apps/web/.env.local`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Absolute URL used in the sitemap, share cards, and embed snippet. |
| `DVIDS_API_KEY` | DVIDS search key. When it is unset, military-mission pages skip DVIDS and say so. |
| `SPACEX_FLICKR_ENABLED` | `true` by default. Set to `false` to hide SpaceX Flickr links and embeds. |

Data comes from the free Launch Library 2 and Spaceflight News APIs. Next.js caches those responses for 15 minutes. A Launch Library 429, or any failed refresh, serves the snapshot in `packages/data/snapshot`. Nothing is stored on local disk.

```bash
pnpm test
pnpm --filter @starglobe/web build
pnpm --filter @starglobe/web start
```

## Starship flight registry

`/starship/registry` lists every flown integrated Starship flight in Launch Library 2 (Flight 1 through the latest, currently Flight 15). Hopper prototypes are excluded. The scoreboard counts successes, partials, and failures from those records. Selecting a flight highlights Starbase on the globe, draws a red approximate track, lists orbit numbers only when the record states them, and names overflown countries.

## iPhone app

```bash
pnpm --filter @starglobe/mobile exec expo install react-dom react-native-web @expo/metro-runtime
pnpm --filter @starglobe/mobile web
pnpm --filter @starglobe/mobile export:web
```

The Expo app reads the shared data package. It defaults to `https://star-globe.vercel.app` and falls back to the snapshots in the package if that feed is down. Override it with `EXPO_PUBLIC_API_BASE` (no trailing slash).

The home screen is a holographic globe (Starship in red, Falcon in cyan) rendered with Expo GL and React Three Fiber. If WebGL is unavailable, the screen shows a flat pad map instead. Alerts schedules local T-1 hour and T-10 minute reminders, including a switch for every upcoming Starship. There is no push server. Store steps are in [APP-STORE.md](APP-STORE.md).

Open it in Expo Go with `pnpm --filter @starglobe/mobile start`.

The website is an installable PWA. Production registers `public/sw.js`, which keeps an offline shell after the first visit.

## Deploy

Public hosting steps, including why this Origin repo cannot be imported by Vercel directly, are in [DEPLOY.md](DEPLOY.md).

## Media and credits

StarGlobe does not rehost publisher files. Each flight page links or embeds the original URL and prints a credit and a license.

| Source | What we use | License and credit |
| --- | --- | --- |
| NASA Image and Video Library (`images-api.nasa.gov`) | Mission photos and video matched to the flight name. Items whose photographer credit is SpaceX, and not a NASA photographer, are left out so they are not labeled public domain by mistake. | **NASA / public domain**, with the photographer line when NASA provides one. |
| NASA images credited to ESA inside that library | Shown when the credit names ESA. | **CC BY-SA IGO**, credit ESA. |
| ESA multimedia search (`www.esa.int/api/search`) | Images and video when the mission or customer is ESA (Euclid, Hera, Juice, EarthCARE, Sentinel, and similar). | **CC BY-SA IGO**. Credit: ESA. Linked on esa.int, not copied into this repo. |
| DVIDS (`api.dvidshub.net/search`) | Still and video for NROL, USSF, Space Force, NRO, and SDA flights, only when `DVIDS_API_KEY` is set. Assets whose text names a third-party copyright (for example Reuters library material) are skipped. The API key is never placed in a playback URL. | **U.S. Space Force / DVIDS**, or the unit and branch DVIDS names. |
| SpaceX Flickr | Only URLs already on the launch record that point at Flickr. Embeds are the original Flickr URL, with a visible **CC BY-NC (non-commercial)** label and credit **SpaceX**. Set `SPACEX_FLICKR_ENABLED=false` to remove them. | CC BY-NC 2.0. Not a NASA or DVIDS license. |
| SpaceX press kits and mission pages | Outbound links taken from Launch Library `info_urls` on spacex.com. | The page is not copied or mirrored. The link is labeled **Mission press kit**. |
| Launch Library 2 and Spaceflight News API | Launch facts, patches, and headlines. | Their hosted image URLs, credited on the page. The Space Devs. |
| Earth imagery | NASA Blue Marble and NASA topography in `apps/web/public/textures`. | NASA, public domain. |
| Milky Way | NASA SVS Deep Star Maps 2020 (Gaia-based), tone-mapped for the sky sphere. | NASA Scientific Visualization Studio, public domain. |
| Borders | Natural Earth 110m countries and US states. | Natural Earth, public domain. |

The SpaceX name is used only to describe launches. The SpaceX logo is not used as StarGlobe branding.
