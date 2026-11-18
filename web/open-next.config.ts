// OpenNext adapter config for Cloudflare Workers (docs/deploy-cloudflare.md).
// No incremental cache: every app page is dynamic (data is per request, from D1), so there is
// nothing for ISR to cache and no R2 bucket is needed.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
