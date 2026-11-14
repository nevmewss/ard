import { readdirSync } from 'node:fs'
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'
import { createNodeResolver } from 'eslint-plugin-import-x'

const sites = readdirSync(new URL('./sites', import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)

export default createConfigForNuxt({
  features: { stylistic: false },
  dirs: {
    src: [
      'packages/storefront/app',
      'apps/admin/app',
      ...sites.map(site => `sites/${site}/app`),
      'stands/*/files/sites/*/app',
    ],
  },
}).append(
  { ignores: ['gateway/**'] },
  {
    settings: {
      'import-x/resolver-next': [createNodeResolver({ extensions: ['.ts', '.vue', '.js', '.mjs'] })],
    },
    rules: {
      curly: ['error', 'all'],
      'vue/html-self-closing': ['warn', { html: { void: 'always' } }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@limans/site-*'],
              message: 'A site is never imported, neither by shared code nor by another site',
            },
          ],
        },
      ],
      'import/no-restricted-paths': [
        'error',
        {
          basePath: import.meta.dirname,
          zones: [
            { target: './packages', from: ['./sites', './apps'] },
            { target: './apps', from: './sites' },
            { target: './sites', from: './apps' },
            ...sites.map(site => ({ target: `./sites/${site}`, from: './sites', except: [`./${site}`] })),
          ],
        },
      ],
    },
  }
)
