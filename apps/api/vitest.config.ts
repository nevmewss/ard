import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from 'vitest/config'

const allSitesFiles = [
  'test/admin-product-card-create.test.ts',
  'test/admin-import.test.ts',
  'test/admin-import-create.test.ts',
  'test/admin-opencart.test.ts',
  'test/admin-opencart-unknown.test.ts',
  'test/admin-import-opencart.test.ts',
  'test/admin-import-opencart-unknown.test.ts',
]

export default defineConfig({
  test: {
    env: {
      PORT: '3001',
      DATABASE_URL: 'postgresql://limans:limans@localhost:5432/limans_test',
      IMAGES_DIR: join(tmpdir(), 'limans-test-images'),
      OPENCART_STOCK_URL: 'http://127.0.0.1:3190/stock',
      STOCK_TTL_SECONDS: '0',
      GATEWAY_URL: 'http://127.0.0.1:3191/gateway',
      GATEWAY_LIVE: 'true',
      GATEWAY_TIMEOUT_MS: '300',
    },
    globalSetup: './test/global-setup.ts',
    projects: [
      {
        extends: true,
        test: {
          name: 'parallel',
          include: ['test/**/*.test.ts'],
          exclude: [
            'test/admin-settings.test.ts',
            'test/admin-hits.test.ts',
            'test/orders-rates.test.ts',
            ...allSitesFiles,
          ],
          sequence: { groupOrder: 1 },
        },
      },
      // Common site settings (fees, FOP discount) and the common hits order are global rows, so changing them in parallel with the files that read them makes those files flaky
      {
        extends: true,
        test: {
          name: 'global-state',
          include: ['test/admin-settings.test.ts', 'test/admin-hits.test.ts', 'test/orders-rates.test.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
      // These files use routes that rely on every product having a row on every site, while the parallel files add their own sites and products to the shared database
      {
        extends: true,
        test: {
          name: 'all-sites',
          include: allSitesFiles,
          fileParallelism: false,
          sequence: { groupOrder: 3 },
        },
      },
    ],
  },
})
