export function dateOnly(raw: string | undefined) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return undefined
  }
  const date = new Date(`${raw}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw ? raw : undefined
}

export function useOrdersFilters(kinds: readonly string[] = []) {
  const sites = useSitesStore()

  const filters = useUrlFilters({
    from: dateOnly,
    to: dateOnly,
    status: raw => (raw === 'forwarded' || raw === 'not_forwarded' ? raw : undefined),
    kind: raw => (raw && kinds.includes(raw) ? raw : undefined),
    q: raw => raw?.trim() || undefined,
    page: raw => (raw && /^[1-9]\d*$/.test(raw) && raw !== '1' ? raw : undefined),
  })

  const search = useUrlText(
    computed(() => filters.values.value.q),
    value => filters.update({ q: value, page: undefined })
  )

  const page = computed(() => Number(filters.values.value.page ?? 1))

  const exportQuery = computed(() => ({
    sites: sites.selected.length === sites.sites.length ? undefined : sites.selected.join(','),
    from: filters.values.value.from,
    to: filters.values.value.to,
    status: filters.values.value.status,
    kind: filters.values.value.kind,
    q: filters.values.value.q,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }))

  const query = computed(() => ({ ...exportQuery.value, page: page.value }))
  const noSites = computed(() => sites.selected.length === 0)

  const hasFilters = computed(() =>
    Object.entries(filters.values.value).some(([key, value]) => key !== 'page' && value !== undefined)
  )

  function resetFilters() {
    search.value = ''
    filters.update({
      from: undefined,
      to: undefined,
      status: undefined,
      kind: undefined,
      q: undefined,
      page: undefined,
    })
  }

  watch(
    () => sites.selected,
    () => filters.update({ page: undefined })
  )

  return { filters, search, page, query, exportQuery, noSites, hasFilters, resetFilters }
}
