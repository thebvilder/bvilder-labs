import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * OpenNext Cloudflare adapter configuration for BVILDER LABS.
 * Keeps Next.js 16.5.0 build output identical between Vercel Staging and
 * Cloudflare Production while enabling edge asset & Worker delivery.
 */
export default defineCloudflareConfig();
