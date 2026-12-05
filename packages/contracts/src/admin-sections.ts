// parts - a combined section, it shows the products of these sections and has none of its own
export type AdminSection = { slug: string; title: string; parts?: string[] }

export type AdminSiteSection = {
  section: string
  enabled: boolean
  menuTitle: string
  menuVolume: string
  menuNote: string
  pageTitle: string
}

export type AdminSiteSections = { site: string; items: AdminSiteSection[] }

export type AdminSectionsList = {
  sections: AdminSection[]
  sites: AdminSiteSections[] // only sites whose sections are switched in the admin
  noPhoto: Record<string, number> // active products of a section without a photo, by section slug
}

// PUT /admin/sections - the whole list of one site in its new order
export type AdminSiteSectionsRequest = AdminSiteSections
// POST /admin/sections - a new section for all sites, it is off everywhere until a site switches it on
export type AdminNewSectionRequest = AdminSection
// POST /admin/sections/prune - products of a section without a photo leave the catalog, as the delete button of a card does
export type AdminPruneRequest = { section: string }

export type AdminSectionsProblem =
  | 'unknown_site'
  | 'unknown_section'
  | 'duplicate_section'
  | 'slug_format'
  | 'slug_taken'
  | 'title_empty'
  | 'title_too_long'

export type AdminSectionsResponse =
  | AdminSectionsList
  | { removed: number; skus: string[] }
  | { error: 'invalid_request' | 'unauthorized' | 'not_found' }
  | { error: 'invalid_sections'; problem: AdminSectionsProblem; section?: string }
