export function useIsNarrow() {
  const query = window.matchMedia('(max-width: 767px)')
  const isNarrow = ref(query.matches)
  const update = (event: MediaQueryListEvent) => {
    isNarrow.value = event.matches
  }
  query.addEventListener('change', update)
  onScopeDispose(() => query.removeEventListener('change', update))
  return isNarrow
}
