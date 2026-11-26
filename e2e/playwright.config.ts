import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'
import { SITES, assertSiteTable } from './sites.ts'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
assertSiteTable()

const siteEnv = {
  NUXT_API_BASE: 'http://localhost:3101',
  NUXT_GATEWAY_URL: 'http://localhost:3102/gateway',
  NUXT_GATEWAY_ENV: 'live',
  NUXT_CATALOG_TTL_SECONDS: '3600',
}

const projects = SITES.map(site => {
  const use = { ...devices['Desktop Chrome'], baseURL: `http://localhost:${site.port}` }
  if (site.slug === 'beauty') {
    return { name: 'beauty', testIgnore: ['**/sites.spec.ts', '**/lux-parfum.spec.ts', '**/limans.spec.ts'], use }
  }
  const extraSpec = (
    { 'lux-parfum': '**/lux-parfum.spec.ts', limans: '**/limans.spec.ts' } as Record<string, string | undefined>
  )[site.slug]
  const testMatch = extraSpec ? ['**/sites.spec.ts', extraSpec] : '**/sites.spec.ts'
  const customerUse = { ...use, extraHTTPHeaders: { 'X-Forwarded-For': `10.0.0.${SITES.indexOf(site) + 1}` } }
  return { name: site.slug, testMatch, use: customerUse }
})

const siteServers = SITES.map(site => ({
  command: `node sites/${site.slug}/.output/server/index.mjs`,
  cwd: repoRoot,
  url: `http://localhost:${site.port}/_nuxt/builds/latest.json`,
  reuseExistingServer: false,
  env: { ...siteEnv, PORT: String(site.port) },
}))

export default defineConfig({
  testDir: '.',
  retries: 0,
  workers: 1,
  projects,
  webServer: [
    {
      command: 'node e2e/fake-services.ts',
      cwd: repoRoot,
      url: 'http://localhost:3102/control/health',
      reuseExistingServer: false,
    },
    {
      command: 'node e2e/reset-db.ts && node apps/api/src/index.ts',
      cwd: repoRoot,
      url: 'http://localhost:3101/health',
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'production',
        PORT: '3101',
        DATABASE_URL: 'postgresql://limans:limans@localhost:5432/limans_e2e',
        IMAGES_DIR: join(tmpdir(), 'limans-e2e-images'),
        OPENCART_STOCK_URL: 'http://localhost:3102/stock',
        STOCK_TTL_SECONDS: '1',
        GATEWAY_URL: 'http://localhost:3102/gateway',
        GATEWAY_LIVE: 'true',
      },
    },
    ...siteServers,
  ],
})
