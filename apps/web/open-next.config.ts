import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * Default OpenNext cache (no R2 bucket). The committed Launch Library snapshot
 * still serves the site. See DEPLOY.md if you later want a shared Cloudflare cache.
 */
export default defineCloudflareConfig({});
