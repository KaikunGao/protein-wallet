// Build for Cloudflare without baking local secrets into the Worker.
//
// OpenNext reads every .env* file at build time and inlines the values into
// .open-next/cloudflare/next-env.mjs, so a plain `opennextjs-cloudflare build`
// would ship .env.local (API keys) inside the uploaded bundle. We hide the
// local-only env files while the build runs and restore them afterwards;
// production values come from `wrangler secret put` / wrangler.jsonc `vars`.
import { existsSync, renameSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";

// Start from a cold Turbopack cache. On 2026-12-01 a Cloudflare build reused a cached, older
// compile of app/globals.css together with a fresh scan of the components: the deployed
// stylesheet had the previous palette and none of the new colour tokens, while the Vercel
// build of the same commit was correct. These builds are rare; a cold one costs seconds.
rmSync(".next/cache/turbopack", { recursive: true, force: true });

const localOnly = [".env.local", ".env.development.local", ".env.production.local"].filter(existsSync);
for (const f of localOnly) renameSync(f, `${f}.cf-hidden`);
try {
  const r = spawnSync("npx", ["opennextjs-cloudflare", "build"], {
    stdio: "inherit",
    env: { ...process.env, CF_BUILD: "1" },
  });
  process.exitCode = r.status ?? 1;
} finally {
  for (const f of localOnly) renameSync(`${f}.cf-hidden`, f);
}
