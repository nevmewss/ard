type Normalizer = (raw: string | undefined) => string | undefined

// A normalizer returns the canonical string, or undefined when the value is missing, invalid or the default,
// so defaults and junk never stay in the URL.
export function useUrlFilters<K extends string>(normalizers: Record<K, Normalizer>) {
  const route = useRoute()
  const router = useRouter()
  const path = route.path
  const keys = Object.keys(normalizers) as K[]

  function raw(key: K) {
    const value = route.query[key]
    return typeof value === 'string' ? value : undefined
  }

  const values = computed(
    () => Object.fromEntries(keys.map(key => [key, normalizers[key](raw(key))])) as Record<K, string | undefined>
  )

  function update(patch: Partial<Record<K, string | undefined>>) {
    // replace() with only a query lands on whatever route is current, which may already be another page
    if (router.currentRoute.value.path !== path) {
      return
    }
    const own = new Set<string>(keys)
    const next = Object.fromEntries(Object.entries(route.query).filter(([key]) => !own.has(key)))
    for (const key of keys) {
      const value = normalizers[key](key in patch ? patch[key] : values.value[key])
      if (value !== undefined) {
        next[key] = value
      }
    }
    return router.replace({ query: next })
  }

  watch(
    () => route.query,
    () => {
      if (keys.some(key => key in route.query && route.query[key] !== values.value[key])) {
        update({})
      }
    },
    { immediate: true }
  )

  return { values, update }
}

export function useUrlText(urlValue: Ref<string | undefined>, write: (value: string | undefined) => unknown) {
  const input = ref(urlValue.value ?? '')
  let written = urlValue.value

  let leaving = false
  onBeforeRouteLeave(() => {
    leaving = true
  })
  watch(input, () => {
    leaving = false
  })

  const debounced = useDebounced(input, 300)
  watch(debounced, value => {
    if (leaving) {
      return
    }
    const next = value.trim() || undefined
    if (next !== written) {
      written = next
      write(next)
    }
  })

  watch(urlValue, value => {
    if (value !== written) {
      written = value
      input.value = value ?? ''
    }
  })

  return input
}
