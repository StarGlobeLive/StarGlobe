# Deploy StarGlobe

The public site is the Next.js app in `apps/web`. It is set up for the **Vercel Hobby** plan. Cloudflare is a fallback, not the default.

No paid APIs are required. Launch Library, NASA, ESA, and the news API are called server-side. If Launch Library answers **429**, the site keeps serving the snapshot committed in `packages/data/snapshot`.

## Why Vercel cannot import this repo directly

This project’s git remote is Cursor Origin (`origin.cursor.com`). Vercel’s Git integration only connects **GitHub, GitLab, and Bitbucket**. There is no “Import from Cursor Origin” button, and pasting an `origin.cursor.com` URL will not connect.

You need a GitHub copy of `main`, then you connect **that** repository to Vercel. Cloudflare’s Git connection has the same limit. The Vercel CLI can deploy a local checkout without GitHub, but pushes to Origin will not redeploy until you push the same commits to the GitHub repo Vercel watches.

Do the GitHub mirror once. After that, `git push` to GitHub is what publishes.

## 1. Accounts you need

Create these yourself. This repo does not create them.

1. A free [GitHub](https://github.com/signup) account.
2. A free [Vercel](https://vercel.com/signup) account. Sign up **with GitHub** so the import step can see your repos.

Skip Cloudflare unless you are using the fallback in section 4.

## 2. Mirror `main` to GitHub

On GitHub: **New repository**. Name it `starglobe`. Leave it empty (no README, no `.gitignore`, no license). Public or private both work on the Hobby plan.

On a computer that already has this project (the Cursor checkout is enough):

```bash
git remote add github https://github.com/YOUR_GITHUB_USER/starglobe.git
git push -u github main
```

Replace `YOUR_GITHUB_USER`. If GitHub asks you to sign in, use the browser prompt or a personal access token. Later updates are:

```bash
git push github main
```

## 3. Import the GitHub repo into Vercel

1. Open [vercel.com/new](https://vercel.com/new).
2. **Import** the `starglobe` GitHub repository. If it is missing, click **Adjust GitHub App Permissions** and grant Vercel access to that repo.
3. Expand **Root Directory** → **Edit** → set it to `apps/web` → **Continue**.
4. If Vercel shows **Include source files outside of the Root Directory**, leave it **on**. The app builds with `packages/data`, which lives outside `apps/web`. The install and build commands in `apps/web/vercel.json` run from the workspace root for that reason.
5. Framework preset: **Next.js**. Do not change the install or build command unless the log says the config file was ignored. Expected commands (already in `apps/web/vercel.json`):
   - Install: `cd ../.. && pnpm install --frozen-lockfile`
   - Build: `cd ../.. && pnpm --filter @starglobe/web build`
6. **Environment Variables**. Add these before the first deploy if you want, or add them after and redeploy.

   | Name | Value | Required |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | Leave blank for the first deploy. After Vercel shows a URL such as `https://starglobe-xxxx.vercel.app`, set this to that exact URL with no trailing slash, then **Redeploy**. | Yes, after the first deploy. Sitemap, share cards, and the embed snippet use it. |
   | `SPACEX_FLICKR_ENABLED` | `true` | No. This is the default. Set `false` to hide SpaceX Flickr embeds. |
   | `DVIDS_API_KEY` | Your key from [api.dvidshub.net](https://api.dvidshub.net/) after you sign up and create a key. | No. Leave it unset and NROL / USSF / Space Force pages skip DVIDS. |

   Do not set `STARGLOBE_CACHE_DIR`. The app does not use a disk cache.

7. Click **Deploy**. The first build can serve the committed snapshot if Launch Library returns 429. That is expected and the site still works.
8. Open the `*.vercel.app` URL. Check `/`, `/starship/registry`, and one launch page such as `/launches/falcon-9-block-5-crew-5`.
9. Settings → Environment Variables → set `NEXT_PUBLIC_SITE_URL` to that URL → Deployments → **Redeploy**.

Production branch is `main`. Each `git push github main` redeploys.

Hobby limits that matter: the catalog refresh only asks Launch Library for upcoming launches, the latest page of past launches, and two news queries. It does not re-download the full history on every request. Pages are cached for 15 minutes (`stale` 5 minutes, `revalidate` 15 minutes, `expire` 6 hours) with Next.js `use cache`. A 429 during that refresh does not blank the site.

## 4. Cloudflare fallback

Use this only if you do not want Vercel. Classic **Cloudflare Pages “Next.js” import** does not run this server app. The fallback is [OpenNext for Cloudflare](https://opennext.js.org/cloudflare), which publishes a Worker. The free Cloudflare plan covers one Worker of this size. The config in the repo does **not** require an R2 bucket. Cache across the network is weaker than on Vercel: a cold worker still renders from the committed snapshot, then tries the same small live refresh.

You still need the GitHub mirror only if you want Cloudflare to pull from Git. The CLI path below deploys from your checkout and does not need GitHub.

1. Create a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
2. From the project root, after `pnpm install`:

   ```bash
   cd apps/web
   pnpm cf:deploy
   ```

   The first time, Wrangler opens a browser to log in. Approve it. Do not paste API tokens into the repo.

3. Wrangler prints a `*.workers.dev` URL. Set `NEXT_PUBLIC_SITE_URL` to that URL and deploy once more:

   ```bash
   # apps/web/.dev.vars is gitignored
   printf 'NEXT_PUBLIC_SITE_URL=https://starglobe.YOUR_SUBDOMAIN.workers.dev\nSPACEX_FLICKR_ENABLED=true\n' > .dev.vars
   pnpm exec wrangler secret bulk .dev.vars
   pnpm cf:deploy
   ```

   For a real secret such as `DVIDS_API_KEY`, prefer `pnpm exec wrangler secret put DVIDS_API_KEY` so it is not stored in `.dev.vars`.

`apps/web/open-next.config.ts` and `apps/web/wrangler.jsonc` are the Cloudflare config. `@opennextjs/cloudflare` is a dev dependency of `apps/web`.

## 5. What you should see when it is live

- `/` globe, next launch, and ticker.
- `/starship/registry` with 15 integrated flights and an approximate red track.
- A launch page with a Mission media section. NASA frames are labeled public domain. DVIDS appears only after `DVIDS_API_KEY` is set.

The Expo app is not deployed by these steps. Point `EXPO_PUBLIC_API_BASE` at the same site URL when you run it.
